(function () {
    "use strict";

    var root = document.getElementById("screen");
    var statusEl = document.getElementById("status");
    var socket = null;
    var reconnectDelay = 1000;
    var token = null;
    var sessionId = null;
    var latestSnapshot = null;
    var proxyInput = document.createElement("input");
    var proxyComposing = false;
    var proxyKeydownSentText = false;
    var rawMode = new URLSearchParams(location.search).has("raw");
    var selectionListMode = false;
    var theme = "dark";

    try {
        var savedTheme = localStorage.getItem("rf_visual_theme");
        if (savedTheme === "dark" || savedTheme === "light") theme = savedTheme;
    } catch (e) {}
    document.documentElement.setAttribute("data-theme", theme);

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

    // T005 send gate: closed by default (fail-safe). Only the `connected` state
    // opens it, so no frame reaches the host during connecting/reconnecting.
    var gateActive = false;

    function send(msg) {
        if (gateActive && socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify(msg));
            window.RFOperator.noteSend();
        }
    }

    function setStatus(text, connected) {
        statusEl.textContent = text;
        statusEl.hidden = !!connected;
        statusEl.className = connected ? "ok" : "err";
    }

    // T005 connection state machine (plan §3, AC3/AC4/AC7), applied locally to
    // this client's socket (no shim, no new global). `connected` is the only
    // sending state; setState is idempotent and adds no timers — the existing
    // onclose backoff stays the sole retry chain.
    var connState = "connecting";

    function toggleHostControls(enabled) {
        var fields = root.querySelectorAll("input");
        for (var i = 0; i < fields.length; i++) fields[i].readOnly = !enabled;
        var buttons = root.querySelectorAll("button");
        for (var j = 0; j < buttons.length; j++) buttons[j].disabled = !enabled;
        if (!enabled && document.activeElement && document.activeElement.classList &&
            document.activeElement.classList.contains("modern-field")) {
            document.activeElement.blur();
        }
    }

    function setState(next) {
        if (next === connState) return; // idempotent
        connState = next;
        var connected = (next === "connected");
        if (connected) {
            setStatus("Conectado", true);
        } else if (next === "connecting") {
            setStatus("Conectando…", false);
        } else { // reconnecting | error — session may be lost; host re-entry
            setStatus("Conexión perdida — reconectando…", false);
        }
        gateActive = connected;
        toggleHostControls(connected);
        setConnDot();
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

    function getToken() {
        if (token) return token;
        var params = new URLSearchParams(location.search);
        token = params.get("token");
        if (token) {
            try { localStorage.setItem("rf_token", token); } catch (e) {}
            history.replaceState(null, "", location.pathname + (rawMode ? "?raw" : ""));
        } else {
            try { token = localStorage.getItem("rf_token"); } catch (e) {}
        }
        return token;
    }

    function setTheme(value) {
        theme = value;
        document.documentElement.setAttribute("data-theme", theme);
        try { localStorage.setItem("rf_visual_theme", theme); } catch (e) {}
    }

    var menuRoot = document.createElement("div");
    menuRoot.id = "modern-menu";
    menuRoot.style.position = "fixed";
    menuRoot.style.top = "calc(12px + env(safe-area-inset-top, 0px))";
    menuRoot.style.right = "calc(12px + env(safe-area-inset-right, 0px))";
    menuRoot.style.zIndex = "10000";

    var menuToggle = document.createElement("button");
    menuToggle.type = "button";
    menuToggle.textContent = "\u2630";
    menuToggle.setAttribute("aria-label", "Abrir menú");
    menuToggle.style.width = "44px";
    menuToggle.style.height = "44px";
    menuToggle.style.border = "0";
    menuToggle.style.borderRadius = "8px";
    menuToggle.style.background = "var(--surface)";
    menuToggle.style.color = "var(--text)";
    menuToggle.style.fontSize = "24px";

    var menuPanel = document.createElement("div");
    menuPanel.hidden = true;
    menuPanel.style.position = "absolute";
    menuPanel.style.top = "50px";
    menuPanel.style.right = "0";
    menuPanel.style.minWidth = "175px";
    menuPanel.style.padding = "6px";
    menuPanel.style.borderRadius = "8px";
    menuPanel.style.background = "var(--surface)";
    menuPanel.style.boxShadow = "var(--menu-shadow)";

    function menuItem(label) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "rf-menuitem";
        button.textContent = label;
        button.style.display = "block";
        button.style.width = "100%";
        button.style.marginBottom = "4px";
        return button;
    }

    var legacyButton = menuItem("Renderizador Velocity");
    var keyboardButton = menuItem("Teclado");
    var rawButton = menuItem("Ver bruto");
    var fullscreenButton = menuItem("Pantalla completa");
    var themeButton = menuItem("Tema: " + (theme === "dark" ? "Oscuro" : "Claro"));
    var textSmallerButton = menuItem("Texto −");
    var textLargerButton = menuItem("Texto +");
    var textNormalButton = menuItem("Texto normal");
    var copyButton = menuItem("Copiar pantalla");
    var alertButton = menuItem(alertLabel());
    menuPanel.appendChild(legacyButton);
    menuPanel.appendChild(keyboardButton);
    menuPanel.appendChild(rawButton);
    menuPanel.appendChild(fullscreenButton);
    menuPanel.appendChild(themeButton);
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
        var rows = latestSnapshot && latestSnapshot.rows;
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

    menuToggle.addEventListener("click", function () { menuPanel.hidden = !menuPanel.hidden; });
    legacyButton.addEventListener("click", function () {
        location.href = "/" + location.search;
    });
    keyboardButton.addEventListener("click", function () {
        menuPanel.hidden = true;
        if (document.activeElement === proxyInput) proxyInput.blur();
        else proxyInput.focus();
    });
    rawButton.addEventListener("click", function () {
        rawMode = !rawMode;
        menuPanel.hidden = true;
        if (latestSnapshot) render(latestSnapshot);
    });
    fullscreenButton.addEventListener("click", function () {
        menuPanel.hidden = true;
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(function (err) {
                console.warn("Fullscreen failed:", err);
            });
        } else {
            document.exitFullscreen();
        }
    });
    themeButton.addEventListener("click", function () {
        setTheme(theme === "dark" ? "light" : "dark");
        themeButton.textContent = "Tema: " + (theme === "dark" ? "Oscuro" : "Claro");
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
        copyScreen();
    });

    function render(snapshot) {
        var draft = rawMode ? null : RFDraft.capture(root, latestSnapshot && latestSnapshot.rows);
        latestSnapshot = snapshot;
        var screenRows = snapshot.rows || [];
        selectionListMode = /^L[23]#/.test(String(screenRows[0] || "").slice(0, 3).trim());
        if (rawMode) {
            root.replaceChildren();
            var pre = document.createElement("pre");
            pre.className = "rf-raw";
            pre.textContent = (snapshot.rows || []).join("\n");
            root.appendChild(pre);
            return;
        }
        window.WebTRFParser.render(root, snapshot, { send: send });
        // A half-typed field on the same screen keeps its text and focus.
        if (RFDraft.restore(root, screenRows, draft)) return;
        var focused = snapshot.cursor || [0, 0];
        var field = root.querySelector('input[data-row="' + focused[0] + '"][data-col]');
        if (!field || field.readOnly) field = root.querySelector("input:not([readonly])");
        if (field) {
            field.focus();
            if (field.select) field.select();
        }
    }

    function connect() {
        var params = new URLSearchParams();
        params.set("sid", getSessionId());
        var accessToken = getToken();
        if (accessToken) params.set("token", accessToken);
        var proto = location.protocol === "https:" ? "wss://" : "ws://";
        socket = new WebSocket(proto + location.host + "/ws?" + params.toString());
        window.rfSocket = socket;
        socket.onopen = function () {
            reconnectDelay = 1000;
            setState("connected");
        };
        socket.onmessage = function (event) {
            var msg;
            try { msg = JSON.parse(event.data); } catch (e) { return; }
            if (msg.type === "screen") { pulseConnDot(); RFAlert.onSnapshot(msg.rows); render(msg); }
            else if (msg.type === "error") { hostError = true; setConnDot(); setStatus(msg.text, false); }
        };
        socket.onclose = function () {
            setState("reconnecting");
            window.setTimeout(connect, reconnectDelay);
            reconnectDelay = Math.min(reconnectDelay * 2, 10000);
        };
        socket.onerror = function () { socket.close(); };
    }

    proxyInput.addEventListener("compositionstart", function () { proxyComposing = true; });
    proxyInput.addEventListener("compositionend", function () {
        proxyComposing = false;
        if (!proxyKeydownSentText && proxyInput.value) send({ type: "text", text: proxyInput.value });
        proxyKeydownSentText = false;
        proxyInput.value = "";
    });
    proxyInput.addEventListener("input", function () {
        if (proxyComposing) return;
        if (proxyKeydownSentText) proxyKeydownSentText = false;
        else if (proxyInput.value) send({ type: "text", text: proxyInput.value });
        proxyInput.value = "";
    });
    window.setInterval(function () {
        if (!proxyComposing) proxyInput.value = "";
    }, 1000);

    document.addEventListener("keydown", function (event) {
        var target = event.target;
        var isProxy = target === proxyInput;
        var isTextField = target && target.tagName === "INPUT" && !isProxy;
        if (/^F[1-8]$/.test(event.key) || event.key === "Escape") {
            event.preventDefault();
            event.stopImmediatePropagation();
            send({ type: "key", name: event.key === "Escape" ? "ESC" : event.key });
            return;
        }
        var inModernMenu = target && target.closest && target.closest("#modern-menu");
        if (selectionListMode && !inModernMenu &&
            (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "Enter")) {
            event.preventDefault();
            event.stopImmediatePropagation();
            var listKey = event.key === "Enter" ? "ENTER" : event.key.replace("Arrow", "").toUpperCase();
            send({ type: "key", name: listKey });
            return;
        }
        if (isTextField && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
            event.preventDefault();
            event.stopImmediatePropagation();
            var fields = root.querySelectorAll("input:not([readonly])");
            var index = Array.prototype.indexOf.call(fields, target);
            var next = event.key === "ArrowDown"
                ? (index < 0 ? 0 : Math.min(index + 1, fields.length - 1))
                : (index < 0 ? fields.length - 1 : Math.max(index - 1, 0));
            if (fields.length) fields[next].focus();
            return;
        }
        if (isTextField && (event.key === "ArrowLeft" || event.key === "ArrowRight")) return;
        if (!isTextField && /^Arrow(Up|Down|Left|Right)$/.test(event.key)) {
            event.preventDefault();
            event.stopImmediatePropagation();
            send({ type: "key", name: event.key.replace("Arrow", "").toUpperCase() });
            return;
        }
        if (isProxy) {
            proxyKeydownSentText = false;
            if (proxyComposing || event.isComposing || event.keyCode === 229) return;
        }
        if (isTextField || target === menuToggle || (target && target.closest && target.closest("#modern-menu"))) return;
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        var msg = null;
        if (event.key === "Enter") msg = { type: "key", name: "ENTER" };
        else if (event.key === "Backspace") msg = { type: "key", name: "BACKSPACE" };
        else if (event.key === "Tab") msg = { type: "key", name: "TAB" };
        else if (event.key.length === 1) msg = { type: "text", text: event.key };
        if (msg) {
            event.preventDefault();
            send(msg);
            if (isProxy && msg.type === "text") proxyKeydownSentText = true;
        }
    }, true);

    connect();
})();
