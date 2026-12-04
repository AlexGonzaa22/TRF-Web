(function () {
    "use strict";

    var statusEl = document.getElementById("status");
    var socket = null;
    var reconnectDelay = 1000;
    var token = null;
    var sessionId = null;
    var rawMode = new URLSearchParams(location.search).has("raw");
    var proxyInput = document.createElement("input");
    var proxyComposing = false;
    var proxyKeydownSentText = false;
    var latestScreen = null;
    var selectionListMode = false;
    var visualTheme = "dark";
    try {
        var savedTheme = localStorage.getItem("rf_visual_theme");
        if (savedTheme === "dark" || savedTheme === "light") visualTheme = savedTheme;
    } catch (e) {}
    document.documentElement.setAttribute("data-theme", visualTheme);

    // polish-2 F1: text scale — the single --rf-scale writer on this page.
    var TEXT_SCALE_STEPS = [0.8, 1, 1.25, 1.5];
    var textScaleIndex = 1;
    try {
        var savedScale = TEXT_SCALE_STEPS.indexOf(parseFloat(localStorage.getItem("rf_text_scale")));
        if (savedScale >= 0) textScaleIndex = savedScale;
    } catch (e) {}
    function applyTextScale(index) {
        textScaleIndex = Math.max(0, Math.min(TEXT_SCALE_STEPS.length - 1, index));
        var scale = TEXT_SCALE_STEPS[textScaleIndex];
        document.documentElement.style.setProperty("--rf-scale", String(scale));
        try { localStorage.setItem("rf_text_scale", String(scale)); } catch (e) {}
    }
    document.documentElement.style.setProperty("--rf-scale", String(TEXT_SCALE_STEPS[textScaleIndex]));

    function applyVisualTheme(theme) {
        if (theme !== "dark" && theme !== "light") return;
        visualTheme = theme;
        document.documentElement.setAttribute("data-theme", visualTheme);
        try { localStorage.setItem("rf_visual_theme", visualTheme); } catch (e) {}
    }


    if (typeof window.mostrarValorDebug === "function") {
        var originalMostrarValorDebug = window.mostrarValorDebug;
        window.mostrarValorDebug = function (screen, texto) {
            console.log("mostrarValorDebug:", texto);
            return originalMostrarValorDebug.apply(this, arguments);
        };
    }

    proxyInput.type = "text";
    proxyInput.id = "mobile-keyboard-proxy";
    proxyInput.setAttribute("autocapitalize", "off");
    proxyInput.setAttribute("autocomplete", "off");
    proxyInput.setAttribute("autocorrect", "off");
    proxyInput.spellcheck = false;
    proxyInput.setAttribute("aria-hidden", "true");
    proxyInput.style.position = "fixed";
    proxyInput.style.left = "-10000px";
    proxyInput.style.top = "0";
    proxyInput.style.opacity = "0";
    proxyInput.style.pointerEvents = "none";
    document.body.appendChild(proxyInput);

    var menuRoot = document.createElement("div");
    menuRoot.style.position = "fixed";
    menuRoot.style.top = "calc(12px + env(safe-area-inset-top, 0px))";
    menuRoot.style.right = "calc(12px + env(safe-area-inset-right, 0px))";
    menuRoot.style.zIndex = "10000";
    menuRoot.style.font = "inherit";

    var menuToggle = document.createElement("button");
    menuToggle.type = "button";
    menuToggle.textContent = "\u2630";
    menuToggle.setAttribute("aria-label", "Abrir menú");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.style.width = "44px";
    menuToggle.style.height = "44px";
    menuToggle.style.border = "0";
    menuToggle.style.borderRadius = "8px";
    menuToggle.style.background = "var(--surface)";
    menuToggle.style.color = "var(--text)";
    menuToggle.style.fontSize = "24px";
    menuToggle.style.boxShadow = "var(--menu-shadow)";

    var menuPanel = document.createElement("div");
    menuPanel.hidden = true;
    menuPanel.style.position = "absolute";
    menuPanel.style.top = "50px";
    menuPanel.style.right = "0";
    menuPanel.style.minWidth = "150px";
    menuPanel.style.padding = "6px";
    menuPanel.style.borderRadius = "8px";
    menuPanel.style.background = "var(--surface)";
    menuPanel.style.boxShadow = "var(--menu-shadow)";

    function createMenuItem(label) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "rf-menuitem";
        button.textContent = label;
        button.style.display = "block";
        button.style.width = "100%";
        button.style.padding = "10px 12px";
        button.style.border = "0";
        button.style.borderRadius = "4px";
        button.style.background = "transparent";
        button.style.color = "var(--text)";
        button.style.font = "inherit";
        button.style.textAlign = "left";
        return button;
    }

    var visualStyleButton = createMenuItem("");
    visualStyleButton.setAttribute("aria-expanded", "false");
    visualStyleButton.style.display = "flex";
    visualStyleButton.style.alignItems = "center";
    visualStyleButton.style.gap = "8px";
    var visualStyleChevron = document.createElement("span");
    visualStyleChevron.textContent = "\u25B8";
    visualStyleChevron.setAttribute("aria-hidden", "true");
    var visualStyleLabel = document.createElement("span");
    visualStyleLabel.textContent = "Estilo visual";
    visualStyleButton.appendChild(visualStyleChevron);
    visualStyleButton.appendChild(visualStyleLabel);
    var visualStyleSubmenu = document.createElement("div");
    visualStyleSubmenu.className = "rf-visual-submenu";
    visualStyleSubmenu.hidden = true;
    var darkThemeButton = createMenuItem("Oscuro");
    var lightThemeButton = createMenuItem("Claro");
    darkThemeButton.style.fontSize = "calc(14px * var(--rf-scale, 1))";
    lightThemeButton.style.fontSize = "calc(14px * var(--rf-scale, 1))";
    visualStyleSubmenu.appendChild(darkThemeButton);
    visualStyleSubmenu.appendChild(lightThemeButton);

    var modernButton = createMenuItem("Renderizador moderno");
    var keyboardButton = createMenuItem("Teclado");
    var rawButton = createMenuItem("Ver bruto");
    var fullscreenButton = createMenuItem("Pantalla completa");
    var textSmallerButton = createMenuItem("Texto −");
    var textLargerButton = createMenuItem("Texto +");
    var textNormalButton = createMenuItem("Texto normal");
    var copyButton = createMenuItem("Copiar pantalla");
    var alertButton = createMenuItem(alertLabel());
    menuPanel.appendChild(visualStyleButton);
    menuPanel.appendChild(visualStyleSubmenu);
    menuPanel.appendChild(modernButton);
    menuPanel.appendChild(keyboardButton);
    menuPanel.appendChild(rawButton);
    menuPanel.appendChild(fullscreenButton);
    menuPanel.appendChild(textSmallerButton);
    menuPanel.appendChild(textLargerButton);
    menuPanel.appendChild(textNormalButton);
    menuPanel.appendChild(copyButton);
    menuPanel.appendChild(alertButton);
    menuRoot.appendChild(menuToggle);
    menuRoot.appendChild(menuPanel);

    // polish-2 F2: connection-status dot — display only. Reads connState, frame
    // arrival and server "error" messages; never starts or alters a connection.
    var connDot = document.createElement("span");
    connDot.className = "rf-conn-dot";
    connDot.setAttribute("aria-hidden", "true");
    menuRoot.appendChild(connDot);
    document.body.appendChild(menuRoot);
    var hostError = false;

    function setConnDot() {
        connDot.classList.remove("is-reconnecting", "is-error");
        if (connState !== "connected") connDot.classList.remove("is-live");
        if (hostError || connState === "error") connDot.classList.add("is-error");
        else if (connState === "reconnecting") connDot.classList.add("is-reconnecting");
    }

    function pulseConnDot() {
        hostError = false;
        setConnDot();
        connDot.classList.remove("is-live");
        void connDot.offsetWidth; // restart the CSS animation
        connDot.classList.add("is-live");
    }

    // polish-2 F3: brief notice + the single clipboard path on this page.
    var toastEl = document.createElement("div");
    toastEl.className = "rf-toast";
    toastEl.setAttribute("role", "status");
    toastEl.hidden = true;
    document.body.appendChild(toastEl);
    var toastTimer = null;

    function showToast(text) {
        toastEl.textContent = text;
        toastEl.hidden = false;
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toastEl.hidden = true; }, 1600);
    }

    function copyScreen() {
        var rows = latestScreen && latestScreen.rows;
        if (!rows || !rows.length) { showToast("Sin pantalla aún"); return; }
        var text = rows.map(function (r) { return String(r).replace(/\s+$/, ""); }).join("\n");
        function fallbackCopy() {
            var ta = document.createElement("textarea");
            ta.value = text;
            ta.setAttribute("readonly", "");
            ta.style.position = "fixed";
            ta.style.left = "-10000px";
            ta.style.top = "0";
            document.body.appendChild(ta);
            ta.select();
            var ok = false;
            try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
            document.body.removeChild(ta);
            showToast(ok ? "Copiado ✓" : "Error al copiar");
        }
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(function () {
                showToast("Copiado ✓");
            }, fallbackCopy);
        } else {
            fallbackCopy();
        }
    }

    menuToggle.addEventListener("click", function () {
        menuPanel.hidden = !menuPanel.hidden;
        if (menuPanel.hidden) {
            visualStyleSubmenu.hidden = true;
            visualStyleSubmenu.classList.remove("is-open");
            visualStyleChevron.textContent = "\u25B8";
            visualStyleButton.setAttribute("aria-expanded", "false");
        }
        menuToggle.setAttribute("aria-expanded", String(!menuPanel.hidden));
    });
    visualStyleButton.addEventListener("click", function () {
        visualStyleSubmenu.hidden = !visualStyleSubmenu.hidden;
        visualStyleSubmenu.classList.toggle("is-open", !visualStyleSubmenu.hidden);
        visualStyleChevron.textContent = visualStyleSubmenu.hidden ? "\u25B8" : "\u25BE";
        visualStyleButton.setAttribute("aria-expanded", String(!visualStyleSubmenu.hidden));
    });
    darkThemeButton.addEventListener("click", function () {
        applyVisualTheme("dark");
        menuPanel.hidden = true;
        visualStyleSubmenu.hidden = true;
        visualStyleSubmenu.classList.remove("is-open");
        visualStyleChevron.textContent = "\u25B8";
        visualStyleButton.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-expanded", "false");
    });
    lightThemeButton.addEventListener("click", function () {
        applyVisualTheme("light");
        menuPanel.hidden = true;
        visualStyleSubmenu.hidden = true;
        visualStyleSubmenu.classList.remove("is-open");
        visualStyleChevron.textContent = "\u25B8";
        visualStyleButton.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-expanded", "false");
    });
    modernButton.addEventListener("click", function () {
        location.href = "/modern" + location.search;
    });
    keyboardButton.addEventListener("click", function () {
        menuPanel.hidden = true;
        visualStyleSubmenu.hidden = true;
        visualStyleSubmenu.classList.remove("is-open");
        visualStyleChevron.textContent = "\u25B8";
        visualStyleButton.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-expanded", "false");
        if (document.activeElement === proxyInput) proxyInput.blur();
        else proxyInput.focus();
    });
    rawButton.addEventListener("click", function () {
        rawMode = !rawMode;
        menuPanel.hidden = true;
        visualStyleSubmenu.hidden = true;
        visualStyleSubmenu.classList.remove("is-open");
        visualStyleChevron.textContent = "\u25B8";
        visualStyleButton.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-expanded", "false");
        if (latestScreen) renderScreen(latestScreen);
    });

    textSmallerButton.addEventListener("click", function () { applyTextScale(textScaleIndex - 1); });
    textLargerButton.addEventListener("click", function () { applyTextScale(textScaleIndex + 1); });
    textNormalButton.addEventListener("click", function () { applyTextScale(1); });
    function alertLabel() { return "Aviso de error: " + (RFAlert.isEnabled() ? "Sí" : "No"); }
    alertButton.addEventListener("click", function () {
        RFAlert.setEnabled(!RFAlert.isEnabled());
        alertButton.textContent = alertLabel();
    });
    copyButton.addEventListener("click", function () {
        menuPanel.hidden = true;
        visualStyleSubmenu.hidden = true;
        visualStyleSubmenu.classList.remove("is-open");
        visualStyleChevron.textContent = "▸";
        visualStyleButton.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-expanded", "false");
        copyScreen();
    });

    fullscreenButton.addEventListener("click", function () {
        menuPanel.hidden = true;
        visualStyleSubmenu.hidden = true;
        visualStyleSubmenu.classList.remove("is-open");
        visualStyleChevron.textContent = "\u25B8";
        visualStyleButton.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-expanded", "false");
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(function (err) {
                console.warn("Fullscreen failed:", err);
            });
        } else {
            document.exitFullscreen();
        }
    });

    proxyInput.addEventListener("compositionstart", function () {
        proxyComposing = true;
    });
    proxyInput.addEventListener("compositionend", function () {
        proxyComposing = false;
        if (!proxyKeydownSentText) {
            if (proxyInput.value) RF.send({ type: "text", text: proxyInput.value });
        }
        proxyKeydownSentText = false;
        proxyInput.value = "";
    });
    proxyInput.addEventListener("input", function () {
        if (proxyComposing) return;
        if (proxyKeydownSentText) {
            // Character already sent by keydown; suppress its duplicate input event.
            proxyKeydownSentText = false;
        } else if (proxyInput.value) {
            RF.send({ type: "text", text: proxyInput.value });
        }
        proxyInput.value = "";
    });
    window.setInterval(function () {
        if (!proxyComposing) proxyInput.value = "";
    }, 1000);

    function setStatus(text, ok) {
        statusEl.textContent = text;
        statusEl.className = ok ? "ok" : "err";
        statusEl.hidden = !!ok;
    }

    // T005 connection state machine (plan §3, AC3/AC4/AC7). States:
    // connecting | connected | reconnecting | error. `connected` is the only
    // state that sends. setState is idempotent (same state is a no-op) and adds
    // no timers — the existing onclose backoff stays the sole retry chain.
    var connState = "connecting";

    function toggleHostControls(enabled) {
        var screenRoot = document.getElementById("screen");
        if (!screenRoot) return;
        var fields = screenRoot.querySelectorAll("input.rf-field");
        for (var i = 0; i < fields.length; i++) fields[i].readOnly = !enabled;
        var buttons = screenRoot.querySelectorAll("button");
        for (var j = 0; j < buttons.length; j++) buttons[j].disabled = !enabled;
        if (!enabled && document.activeElement && document.activeElement.classList &&
            document.activeElement.classList.contains("rf-field")) {
            document.activeElement.blur();
        }
    }

    function setState(next) {
        if (next === connState) return; // idempotent
        connState = next;
        var connected = (next === "connected");
        if (connected) {
            setStatus(rawMode ? "Conectado (bruto), esperando pantalla…" : "Conectado", true);
        } else if (next === "connecting") {
            setStatus("Conectando…", false);
        } else { // reconnecting | error — session may be lost; host re-entry
            setStatus("Conexión perdida — reconectando…", false);
        }
        if (typeof RF !== "undefined" && RF.sendGate) RF.sendGate(connected);
        toggleHostControls(connected);
        setConnDot();
    }

    function getToken() {
        if (token) return token;
        var fromUrl = new URLSearchParams(location.search).get("token");
        if (fromUrl) {
            token = fromUrl;
            try { localStorage.setItem("rf_token", token); } catch (e) {}
            history.replaceState(null, "", location.pathname);
        } else {
            try { token = localStorage.getItem("rf_token"); } catch (e) {}
        }
        return token;
    }

    function getSessionId() {
        if (sessionId) return sessionId;
        try { sessionId = sessionStorage.getItem("rf_session_id"); } catch (e) {}
        if (!sessionId) {
            sessionId = window.crypto && crypto.randomUUID
                ? crypto.randomUUID()
                : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
                    var r = Math.random() * 16 | 0;
                    return (c === "x" ? r : (r & 3 | 8)).toString(16);
                });
            try { sessionStorage.setItem("rf_session_id", sessionId); } catch (e) {}
        }
        return sessionId;
    }

    function connect() {
        var activeSessionId = getSessionId();
        console.info("RF session: connecting", activeSessionId);
        var proto = location.protocol === "https:" ? "wss://" : "ws://";
        var url = proto + location.host + "/ws";
        var params = new URLSearchParams();
        params.set("sid", activeSessionId);
        var t = getToken();
        if (t) params.set("token", t);
        socket = new WebSocket(url + "?" + params.toString());
        window.rfSocket = socket;

        socket.onopen = function () {
            console.info("RF session: websocket open", activeSessionId);
            setState("connected");
            reconnectDelay = 1000;
        };
        socket.onmessage = function (ev) {
            var msg;
            try { msg = JSON.parse(ev.data); } catch (e) { return; }
            if (msg.type === "screen") { pulseConnDot(); RFAlert.onSnapshot(msg.rows); renderScreen(msg); }
            else if (msg.type === "error") { hostError = true; setConnDot(); setStatus(msg.text, false); }
        };
        socket.onclose = function (ev) {
            console.warn("RF session: websocket closed", activeSessionId, ev.code, ev.reason);
            setState("reconnecting");
            setTimeout(connect, reconnectDelay);
            reconnectDelay = Math.min(reconnectDelay * 2, 10000);
        };
        socket.onerror = function () {
            socket.close();
        };
    }

    var renderFallbackShown = false;
    var latestRows = null; // rows of the last rendered snapshot (RFDraft screen identity)
    var RENDER_FALLBACK_TEXT = "Error al pintar la pantalla: vista en bruto";

    function renderScreen(msg) {
        latestScreen = msg;
        console.debug("screen snapshot:", msg);
        if (rawMode) {
            renderRaw(msg);
            return;
        }
        var draft = RFDraft.capture(document.getElementById("screen"), latestRows);
        latestRows = msg.rows || [];
        var screen = new WebScreen(msg.rows || [], msg.cursor || [0, 0]);
        if (!WLEvent.emit("ParseScreen", screen)) {
            // The Velocity script threw: never leave a blank or half-built screen.
            renderRaw(msg);
            setStatus(RENDER_FALLBACK_TEXT, false);
            renderFallbackShown = true;
            return;
        }
        if (renderFallbackShown) {
            renderFallbackShown = false;
            // Clear only our own notice; a reconnect or host error shown since stays.
            if (statusEl.textContent === RENDER_FALLBACK_TEXT) setStatus("Conectado", true);
        }
        var footerText = (msg.rows && msg.rows[11] || "").trim();
        var screenRoot = document.getElementById("screen");
        var footerAlreadyRendered = Array.prototype.some.call(
            screenRoot.querySelectorAll(".rf-footer"),
            function (footer) { return !!footer.textContent.trim(); }
        );
        if (footerText && !footerAlreadyRendered && !screenRoot.querySelector(".rf-button")) {
            Array.prototype.forEach.call(screenRoot.querySelectorAll(".rf-footer"), function (footer) {
                if (!footer.querySelector(".rf-button, input") && !footer.textContent.trim()) {
                    footer.remove();
                }
            });
            var footerNotice = document.createElement("div");
            footerNotice.className = "rf-footer-message";
            footerNotice.textContent = footerText;
            screenRoot.appendChild(footerNotice);
        }
        var cur = msg.cursor || [0, 0];
        selectionListMode = /^L[23]#/.test(String((msg.rows && msg.rows[0]) || "").slice(0, 3).trim());
        if (selectionListMode) {
            adaptSelectionList(screenRoot, Number(cur[0]));
            return;
        }
        // A half-typed field on the same screen keeps its text and focus.
        if (RFDraft.restore(screenRoot, latestRows, draft)) return;
        if (!RF.focusAt(cur[0], cur[1])) {
            RF.applyPendingFocus();
        }
    }

    // L2/L3 lists: Velocity renders each row as a {focus} field. In the browser
    // those fields must not be edited or submitted as text: the host owns the
    // selection. Rows become read-only, the host cursor row is highlighted, and
    // a tap moves the host cursor with arrow keys (tap on the highlighted row = Enter).
    function adaptSelectionList(screenRoot, cursorRow) {
        var selected = null;
        Array.prototype.forEach.call(screenRoot.querySelectorAll("input.rf-field"), function (field) {
            var row = Number(field.dataset.row);
            field.readOnly = true;
            field.classList.add("rf-list-row");
            if (row === cursorRow) {
                field.classList.add("is-selected");
                field.setAttribute("aria-current", "true");
                selected = field;
            }
            field.addEventListener("click", function () {
                sendListMove(cursorRow, row);
            });
        });
        if (selected && selected.scrollIntoView) selected.scrollIntoView({ block: "nearest" });
    }

    function sendListMove(fromRow, toRow) {
        if (fromRow === toRow) {
            RF.send({ type: "key", name: "ENTER" });
            return;
        }
        var name = toRow > fromRow ? "DOWN" : "UP";
        for (var i = Math.abs(toRow - fromRow); i > 0; i--) RF.send({ type: "key", name: name });
    }

    function renderRaw(msg) {
        var root = document.getElementById("screen");
        root.innerHTML = "";
        var pre = document.createElement("pre");
        pre.className = "rf-raw";
        pre.textContent = (msg.rows || []).join("\n");
        root.appendChild(pre);
        setStatus("Conectado (bruto) | " + (msg.rows || []).length + " filas", true);
    }

    document.addEventListener("keydown", function (ev) {
        var tag = ev.target && ev.target.tagName;
        var isProxyInput = ev.target && ev.target.id === "mobile-keyboard-proxy";

        // Function keys and Escape always go to the RF host.
        if (/^F[1-8]$/.test(ev.key) || ev.key === "Escape") {
            ev.preventDefault();
            ev.stopPropagation();
            ev.stopImmediatePropagation();
            RF.send({ type: "key", name: ev.key === "Escape" ? "ESC" : ev.key });
            return;
        }

        // L2/L3 lists: the host owns the selection. Up/Down/Enter go to Telnet
        // (capture phase, so the list field's own Enter-submits-text never runs).
        var inMenu = ev.target && ev.target.nodeType === 1 && menuRoot.contains(ev.target);
        if (selectionListMode && !inMenu &&
            (ev.key === "ArrowUp" || ev.key === "ArrowDown" || ev.key === "Enter")) {
            ev.preventDefault();
            ev.stopPropagation();
            ev.stopImmediatePropagation();
            RF.send({ type: "key", name: ev.key === "Enter" ? "ENTER" : ev.key.replace("Arrow", "").toUpperCase() });
            return;
        }

        var isTextInput = (tag === "INPUT" && !isProxyInput) || tag === "TEXTAREA";
        if (isTextInput && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
            ev.preventDefault();
            ev.stopPropagation();
            ev.stopImmediatePropagation();
            var focusableFields = document.querySelectorAll("#screen input.rf-field:not([readonly])");
            if (focusableFields.length) {
                var currentIndex = Array.prototype.indexOf.call(focusableFields, ev.target);
                var nextIndex;
                if (ev.key === "ArrowDown") {
                    nextIndex = currentIndex < 0 ? 0 : Math.min(currentIndex + 1, focusableFields.length - 1);
                } else {
                    nextIndex = currentIndex < 0 ? focusableFields.length - 1 : Math.max(currentIndex - 1, 0);
                }
                focusableFields[nextIndex].focus();
                if (focusableFields[nextIndex].select) focusableFields[nextIndex].select();
            }
            return;
        }

        // Preserve native caret movement for Left/Right while editing a field.
        if (isTextInput && (ev.key === "ArrowLeft" || ev.key === "ArrowRight")) return;

        if (!isTextInput && (ev.key === "ArrowUp" || ev.key === "ArrowDown" ||
            ev.key === "ArrowLeft" || ev.key === "ArrowRight")) {
            ev.preventDefault();
            ev.stopPropagation();
            ev.stopImmediatePropagation();
            RF.send({ type: "key", name: ev.key.replace("Arrow", "").toUpperCase() });
            return;
        }

        if ((tag === "INPUT" && !isProxyInput) || tag === "BUTTON" || tag === "TEXTAREA") return;
        if (isProxyInput) {
            proxyKeydownSentText = false;
            if (proxyComposing || ev.isComposing || ev.keyCode === 229) return;
        }
        if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
        var msg = null;
        if (ev.key === "Enter") msg = { type: "key", name: "ENTER" };
        else if (ev.key === "Backspace") msg = { type: "key", name: "BACKSPACE" };
        else if (ev.key === "Tab") msg = { type: "key", name: "TAB" };
        else if (ev.key === "Escape") msg = { type: "key", name: "ESC" };
        else if (/^F[1-9]$/.test(ev.key)) msg = { type: "key", name: ev.key };
        else if (ev.key.length === 1) msg = { type: "text", text: ev.key };
        if (msg) {
            ev.preventDefault();
            RF.send(msg);
            if (isProxyInput && msg.type === "text") proxyKeydownSentText = true;
        }
    }, true);

    connect();
})();