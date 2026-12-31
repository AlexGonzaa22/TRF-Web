/*
 * /modern page controller (v2): WebSocket/session lifecycle, top bar,
 * quick-key bar, settings sheet, camera scanner, wake lock and keyboard.
 * Rendering of each snapshot is WebTRFParser's job (web_trf_parser.js).
 *
 * Invariants (constitution 6/8/14/15, AGENTS.md):
 *   - wire: sends only {type:"text"|"key"|"raw"}; key names match KEYMAP
 *   - one retained Telnet session per tab: sid in sessionStorage rf_session_id
 *   - the send gate is closed unless the socket is "connected"
 *   - render only on host snapshots, never per keystroke
 *   - proxy keyboard focus and requestFullscreen run inside the click handler
 */
(function () {
    "use strict";

    var $ = function (id) { return document.getElementById(id); };
    var root = $("screen");
    var titleEl = $("title");
    var connEl = $("conn");
    var connText = connEl.querySelector(".m-conn-text");
    var offlineEl = $("offline");
    var keybar = $("keybar");
    var sheet = $("settings");
    var backdrop = $("sheet-backdrop");
    var flashEl = $("flash");
    var toastEl = $("toast");

    var socket = null;
    var reconnectDelay = 1000;
    var lastTraffic = Date.now(); // F2 — last host/ws frame received
    var token = null;
    var sessionId = null;
    var latestSnapshot = null;
    var screenKind = "";
    // N4 — screen history (breadcrumb): the host prints a title row on
    // prefix screens ("MU#MENU PRINCIPAL", "RE#REC. PEDIDO"); we keep the
    // titles visited in this session and show the route under the topbar.
    // Tapping an earlier crumb sends ESC (the host decides where it goes).
    var history = [];       // [{title, kind}] most recent last
    var MAX_CRUMBS = 2;     // mobile-first: max 2 parents visible, older ones ellipsis
    var rawMode = new URLSearchParams(location.search).has("raw");

    // ------------------------------------------------------------ preferences
    function load(key, fallback) {
        try { var v = localStorage.getItem(key); return v === null ? fallback : v; } catch (e) { return fallback; }
    }
    function save(key, value) {
        try { localStorage.setItem(key, value); } catch (e) {}
    }

    var prefs = {
        theme: ["dark", "light", "sun"].indexOf(load("rf_visual_theme", "dark")) >= 0
            ? load("rf_visual_theme", "dark") : "dark",
        wakeLock: load("rf_wakelock", "on") !== "off",
        numeric: load("rf_numeric_kb", "on") !== "off",
        scanField: load("rf_scan_field", "on") !== "off",
        swipe: load("rf_swipe", "on") !== "off"
    };

    var THEME_COLORS = { dark: "#14171a", light: "#f4f5f2", sun: "#ffffff" };
    function applyTheme() {
        document.documentElement.setAttribute("data-theme", prefs.theme);
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.content = THEME_COLORS[prefs.theme] || "#14171a";
        sheet.querySelectorAll("[data-theme-value]").forEach(function (b) {
            b.setAttribute("aria-pressed", String(b.dataset.themeValue === prefs.theme));
        });
    }

    // Text scale — the single --rf-scale writer on this page (shared key with "/").
    var TEXT_SCALE_STEPS = [0.85, 1, 1.15, 1.3, 1.5];
    var textScaleIndex = Math.max(0, TEXT_SCALE_STEPS.indexOf(parseFloat(load("rf_text_scale", "1"))));
    if (TEXT_SCALE_STEPS.indexOf(parseFloat(load("rf_text_scale", "1"))) < 0) textScaleIndex = 1;
    function applyTextScale(index) {
        textScaleIndex = Math.max(0, Math.min(TEXT_SCALE_STEPS.length - 1, index));
        var scale = TEXT_SCALE_STEPS[textScaleIndex];
        document.documentElement.style.setProperty("--rf-scale", String(scale));
        $("text-size").textContent = Math.round(scale * 100) + "%";
        save("rf_text_scale", String(scale));
    }

    // -------------------------------------------------- hidden keyboard proxy
    var proxyInput = document.createElement("input");
    var proxyComposing = false;
    var proxyKeydownSentText = false;
    proxyInput.type = "text";
    proxyInput.id = "mobile-keyboard-proxy";
    proxyInput.setAttribute("autocapitalize", "off");
    proxyInput.setAttribute("autocomplete", "off");
    proxyInput.setAttribute("autocorrect", "off");
    proxyInput.spellcheck = false;
    proxyInput.setAttribute("aria-label", "Teclado del terminal"); // A4: focusable, so never aria-hidden
    proxyInput.tabIndex = -1;
    proxyInput.className = "m-proxy";
    keybar.appendChild(proxyInput); // inside a landmark (position: fixed, off-screen)

    // ------------------------------------------------------- send + conn state
    var gateActive = false; // fail-safe: only "connected" opens it
    var connState = "connecting";

    function send(msg) {
        if (gateActive && socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify(msg));
            window.RFOperator.noteSend();
            return true;
        }
        return false;
    }

    function toggleHostControls(enabled) {
        root.querySelectorAll("input").forEach(function (f) { f.readOnly = !enabled; });
        root.querySelectorAll("button").forEach(function (b) { b.disabled = !enabled || "offCursor" in b.dataset; });
        keybar.querySelectorAll("button[data-key]").forEach(function (b) { b.disabled = !enabled; });
        if (!enabled && document.activeElement && root.contains(document.activeElement)) {
            document.activeElement.blur();
        }
    }

    var CONN_TEXT = {
        connecting: "Conectando…",
        connected: "Conectado",
        reconnecting: "Reconectando…",
        error: "Sin terminal"
    };

    function setState(next, detail) {
        connEl.dataset.state = next;
        connText.textContent = detail || CONN_TEXT[next] || next;
        if (next === connState) return; // idempotent for gate/controls
        connState = next;
        var connected = next === "connected";
        gateActive = connected;
        offlineEl.hidden = connected || next === "connecting";
        toggleHostControls(connected);
        if (connected) { lastTraffic = Date.now(); updateFresh(); }
    }

    // F2 — traffic pulse: the connection dot is bright green while the host
    // has sent something recently (<30s) and dims after, so a long idle shift
    // is visibly "alive but quiet" instead of looking broken. Runs off the
    // same data-state the WS lifecycle already maintains.
    function updateFresh() {
        if (connState !== "connected") { connEl.classList.remove("is-fresh"); return; }
        connEl.classList.toggle("is-fresh", Date.now() - lastTraffic < 30000);
    }
    setInterval(updateFresh, 5000);

    // ------------------------------------------------------------- session id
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
            save("rf_token", token);
            window.history.replaceState(null, "", location.pathname + (rawMode ? "?raw" : ""));
        } else {
            token = load("rf_token", null);
        }
        return token;
    }

    // ----------------------------------------------------------- feedback UI
    var toastTimer = null;
    function showToast(text) {
        toastEl.textContent = text;
        toastEl.hidden = false;
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toastEl.hidden = true; }, 2200);
    }

    function flash(kind) {
        flashEl.className = "m-flash is-" + kind;
        void flashEl.offsetWidth; // restart the animation
        flashEl.classList.add("is-on");
    }

    // ----------------------------------------------------------------- render
    function editableInputs() {
        return root.querySelectorAll("input:not([readonly])");
    }

    function focusTarget(snapshot) {
        var active = root.querySelector("input.is-active:not([readonly])");
        if (active) return active;
        if (root.querySelector(".m-sn.is-active")) return null; // the host waits for S/N: typing goes straight to it
        var c = snapshot.cursor || [0, 0];
        var field = root.querySelector('input[data-row="' + c[0] + '"][data-col]:not(.m-no-autofocus)');
        if (field && !field.readOnly) return field;
        return root.querySelector("input:not([readonly]):not(.m-no-autofocus)");
    }

    function render(snapshot) {
        var draft = rawMode ? null : RFDraft.capture(root, latestSnapshot && latestSnapshot.rows);
        latestSnapshot = snapshot;
        var rows = snapshot.rows || [];
        if (rawMode) {
            root.replaceChildren();
            root.dataset.kind = "raw";
            var pre = document.createElement("pre");
            pre.className = "rf-raw";
            pre.textContent = rows.join("\n");
            root.appendChild(pre);
            screenKind = "raw";
            updateKeybar();
            return;
        }
        screenKind = window.WebTRFParser.render(root, snapshot, {
            send: send,
            titleEl: titleEl,
            numericKeyboard: prefs.numeric,
            onScan: prefs.scanField && RFScanner.supported() ? openScanner : null
        }) || "raw";
        document.title = titleEl.textContent + " · Terminal RF";
        // A6: announce the screen once per change, not every repaint.
        var announce = "Pantalla: " + titleEl.textContent;
        if ($("sr-status").textContent !== announce) $("sr-status").textContent = announce;
        updateKeybar();
        updateCrumbs(titleEl.textContent);
        if (!gateActive) toggleHostControls(false);
        // The repaint resets the scroll: keep the host's selected row in view.
        var selectedRow = root.querySelector(".m-list-row.is-selected");
        if (selectedRow) selectedRow.scrollIntoView({ block: "nearest" });
        // A half-typed field on the same screen keeps its text and focus.
        if (RFDraft.restore(root, rows, draft)) return;
        var field = focusTarget(snapshot);
        if (field && !sheetOpen()) {
            field.focus({ preventScroll: false });
            if (field.select) field.select();
        }
    }

    // N4 — breadcrumb (screen history). The host paints a title on prefixed
    // screens ("MU#MENU PRINCIPAL" -> "MENU PRINCIPAL"); we track the titles
    // visited this session and show the route in a thin bar under the topbar.
    // Mobile-first: at most MAX_CRUMBS visible (oldest collapses to "…"),
    // single-line with ellipsis. Tapping an earlier crumb sends ESC — the
    // host decides where "back" lands; we never guess the navigation graph.
    var crumbBar = null;
    function ensureCrumbBar() {
        if (crumbBar) return crumbBar;
        crumbBar = document.createElement("nav");
        crumbBar.className = "m-crumbs";
        crumbBar.setAttribute("aria-label", "Ruta de pantallas");
        crumbBar.hidden = true;
        // N4: the page body is a 3-row grid (topbar / screen / keybar); an
        // extra bar between topbar and screen would become its own row and
        // squeeze the screen. Instead the crumb bar lives INSIDE the topbar
        // row, under the title: the topbar becomes a 2-row subgrid-free flex
        // column wrapper. See .m-topbar-wrap in modern.css.
        var topbar = document.querySelector(".m-topbar");
        var wrap = document.createElement("div");
        wrap.className = "m-topbar-wrap";
        topbar.parentNode.insertBefore(wrap, topbar);
        wrap.appendChild(topbar);
        wrap.appendChild(crumbBar);
        return crumbBar;
    }

    // Login/prompt screens are not navigation steps: "TRF-WMB login:" is the
    // row text, not a painted title. Never record them in the route.
    function isPromptTitle(title) {
        return /login|password|contrase|usuario|clave/i.test(title || "");
    }

    function updateCrumbs(title) {
        title = (title || "").trim();
        // V1: only host screens are navigation steps — not the shell banner,
        // the "->" branch picker or a login prompt.
        if (!title || title === "Terminal RF" || isPromptTitle(title) ||
            ["pointer", "prompt", "terminal", "raw", "message"].indexOf(screenKind) >= 0) return;
        var last = history.length ? history[history.length - 1] : null;
        if (!last || last.title !== title) {
            // Host went back? Truncate to the matching entry instead of piling up.
            var idx = -1;
            for (var i = history.length - 1; i >= 0; i--) {
                if (history[i].title === title) { idx = i; break; }
            }
            if (idx >= 0) history = history.slice(0, idx + 1);
            else history.push({ title: title });
            if (history.length > 12) history = history.slice(-12); // bounded memory
        }
        renderCrumbs();
    }

    function renderCrumbs() {
        var bar = ensureCrumbBar();
        bar.replaceChildren();
        // V1: the current screen is the <h1> right above; the bar shows only
        // where "Volver" leads, so the names get the width.
        var parents = history.slice(0, -1);
        if (!parents.length) { bar.hidden = true; return; }
        bar.hidden = false;
        var visible = parents.slice(-MAX_CRUMBS);
        var offset = parents.length - visible.length;
        if (offset > 0) {
            var more = document.createElement("span");
            more.className = "m-crumb m-crumb-more";
            more.textContent = "…";
            more.title = history.slice(0, offset).map(function (h) { return h.title; }).join(" › ");
            bar.appendChild(more);
        }
        visible.forEach(function (entry) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "m-crumb";
            btn.textContent = entry.title;
            btn.addEventListener("click", function () {
                // The host owns navigation: ESC is its "back".
                if (!send({ type: "key", name: "ESC" })) showToast("Sin conexión con el terminal");
            });
            bar.appendChild(btn);
            var sep = document.createElement("span");
            sep.className = "m-crumb-sep";
            sep.setAttribute("aria-hidden", "true");
            sep.textContent = "›";
            bar.appendChild(sep);
        });
    }

    function isListMode() {
        return screenKind === "list" || screenKind === "pointer";
    }

    // Up/Down keys scroll the screen instead of going to the host whenever the
    // content overflows: long lists must be reachable by touch/scroll without
    // forcing the operator to send arrow keys to the host.
    function canScrollVertically() {
        return root.scrollHeight > root.clientHeight + 1;
    }

    function scrollByPixels(delta) {
        root.scrollBy({ top: delta, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        return true;
    }

    function updateKeybar() {
        keybar.classList.toggle("is-list", isListMode());
    }

    // ---------------------------------------------------------------- scanner
    var scannerUi = { root: $("scanner"), video: $("scanner-video"), hint: $("scanner-hint") };

    function deliverScan(code, target) {
        flash("ok");
        if (window.navigator.vibrate) { try { navigator.vibrate(60); } catch (e) {} }
        if (target && root.contains(target) && !target.readOnly) {
            target.value = code.slice(0, target.maxLength > 0 ? target.maxLength : code.length);
            send(WebTRFParser.submitMessage(target.value, target.dataset.hostValue));
            return;
        }
        // No field on screen: behave like a keyboard-wedge scanner.
        send({ type: "text", text: code, submit: true });
    }

    function openScanner(target) {
        if (connState !== "connected") { showToast("Sin conexión con el terminal"); return; }
        var field = target || root.querySelector("input.is-active") || editableInputs()[0] || null;
        RFScanner.open(scannerUi, function (code) { deliverScan(code, field); }, showToast);
        if (!scannerUi.root.hidden) $("scanner-close").focus(); // A5
    }

    $("scanner-close").addEventListener("click", function () { RFScanner.close(); });
    var scanTop = $("scan-top");
    scanTop.innerHTML = window.WebTRFParser.ICON_SCAN;
    scanTop.hidden = false;
    scanTop.addEventListener("click", function () {
        if (!RFScanner.supported()) { showToast(RFScanner.whyUnsupported()); return; }
        openScanner(null);
    });

    // -------------------------------------------------------------- wake lock
    var wakeLock = null;
    function requestWakeLock() {
        if (!prefs.wakeLock || !("wakeLock" in navigator) || document.visibilityState !== "visible") return;
        if (wakeLock) return;
        navigator.wakeLock.request("screen").then(function (lock) {
            wakeLock = lock;
            lock.addEventListener("release", function () { wakeLock = null; });
        }).catch(function () { wakeLock = null; });
    }
    function releaseWakeLock() {
        if (wakeLock) { wakeLock.release().catch(function () {}); wakeLock = null; }
    }
    document.addEventListener("visibilitychange", requestWakeLock);
    // Browsers grant it more reliably after a gesture.
    document.addEventListener("pointerdown", requestWakeLock, { once: true });

    // ---------------------------------------------------------- settings sheet
    function sheetOpen() { return !sheet.hidden; }
    // A5 — modal: everything behind the sheet is inert while it is open, and
    // closing returns focus to where it was (the field) or to the opener.
    var sheetReturn = null;
    function setSheet(open) {
        sheet.hidden = !open;
        backdrop.hidden = !open;
        $("settings-open").setAttribute("aria-expanded", String(open));
        [document.querySelector(".m-topbar"), root, keybar].forEach(function (n) { n.inert = open; });
    }
    function openSheet() {
        // A tap focuses the opener first: then fall back to the host's active field.
        sheetReturn = document.activeElement === $("settings-open") ? null : document.activeElement;
        setSheet(true);
        $("settings-close").focus();
    }
    function closeSheet() {
        if (!sheetOpen()) return;
        setSheet(false);
        var back = sheetReturn && sheetReturn.isConnected && sheetReturn !== document.body
            ? sheetReturn : (latestSnapshot && focusTarget(latestSnapshot)) || $("settings-open");
        back.focus();
    }
    $("settings-open").addEventListener("click", function () { sheetOpen() ? closeSheet() : openSheet(); });
    $("settings-close").addEventListener("click", closeSheet);
    backdrop.addEventListener("click", closeSheet);

    sheet.querySelectorAll("[data-key]").forEach(function (b) {
        b.addEventListener("click", function () {
            closeSheet();
            if (!send({ type: "key", name: b.dataset.key })) showToast("Sin conexión con el terminal");
        });
    });
    sheet.querySelectorAll("[data-theme-value]").forEach(function (b) {
        b.addEventListener("click", function () {
            prefs.theme = b.dataset.themeValue;
            save("rf_visual_theme", prefs.theme);
            applyTheme();
        });
    });
    $("text-smaller").addEventListener("click", function () { applyTextScale(textScaleIndex - 1); });
    $("text-larger").addEventListener("click", function () { applyTextScale(textScaleIndex + 1); });

    // F6 — "Modo lectura" preset: one tap sets text scale 1.3 + light theme
    // (gloved, low-light reading). Persisted through the same localStorage
    // keys as the individual controls, so it survives sessions and the Ajustes
    // segments reflect the new state immediately.
    $("preset-reading").addEventListener("click", function () {
        var readingIndex = TEXT_SCALE_STEPS.indexOf(1.3);
        if (readingIndex >= 0) applyTextScale(readingIndex);
        prefs.theme = "light";
        save("rf_visual_theme", prefs.theme);
        applyTheme();
        showToast("Modo lectura activado");
    });

    function bindToggle(id, getter, setter, note) {
        var box = $(id);
        box.checked = getter();
        if (note) box.parentNode.querySelector("span").insertAdjacentHTML("beforeend", note);
        box.addEventListener("change", function () { setter(box.checked); });
    }
    bindToggle("opt-alert", function () { return RFAlert.isEnabled(); }, function (v) { RFAlert.setEnabled(v); });
    bindToggle("opt-wakelock", function () { return prefs.wakeLock; }, function (v) {
        prefs.wakeLock = v;
        save("rf_wakelock", v ? "on" : "off");
        if (v) requestWakeLock(); else releaseWakeLock();
    }, "wakeLock" in navigator ? "" : ' <small>(requiere HTTPS)</small>');
    bindToggle("opt-numeric", function () { return prefs.numeric; }, function (v) {
        prefs.numeric = v;
        save("rf_numeric_kb", v ? "on" : "off");
        if (latestSnapshot) render(latestSnapshot);
    });
    bindToggle("opt-scanfield", function () { return prefs.scanField; }, function (v) {
        prefs.scanField = v;
        save("rf_scan_field", v ? "on" : "off");
        if (latestSnapshot) render(latestSnapshot);
    }, RFScanner.supported() ? "" : ' <small>(' + RFScanner.whyUnsupported() + ')</small>');
    bindToggle("opt-swipe", function () { return prefs.swipe; }, function (v) {
        prefs.swipe = v;
        save("rf_swipe", v ? "on" : "off");
    });

    $("fullscreen").addEventListener("click", function () {
        closeSheet();
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(function (err) {
                console.warn("Fullscreen failed:", err);
            });
        } else {
            document.exitFullscreen();
        }
    });
    function rawLabel() { return rawMode ? "Ver pantalla normal" : "Ver texto del terminal"; }
    $("raw-toggle").textContent = rawLabel();
    $("raw-toggle").addEventListener("click", function () {
        rawMode = !rawMode;
        $("raw-toggle").textContent = rawLabel();
        closeSheet();
        if (latestSnapshot) render(latestSnapshot);
    });
    // View switches keep ?token/?raw; the per-tab session ID keeps the same Telnet session.
    document.querySelectorAll("#settings a.m-row-btn[href]").forEach(function (link) {
        link.addEventListener("click", function (event) {
            event.preventDefault();
            location.href = link.getAttribute("href") + location.search;
        });
    });

    function copyScreen() {
        var rows = latestSnapshot && latestSnapshot.rows;
        if (!rows || !rows.length) { showToast("Sin pantalla aún"); return; }
        var text = rows.map(function (r) { return String(r).replace(/\s+$/, ""); }).join("\n").replace(/\n+$/, "");
        function fallbackCopy() {
            var ta = document.createElement("textarea");
            ta.value = text;
            ta.setAttribute("readonly", "");
            ta.className = "m-proxy";
            document.body.appendChild(ta);
            ta.select();
            var ok = false;
            try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
            document.body.removeChild(ta);
            showToast(ok ? "Pantalla copiada" : "No se pudo copiar");
        }
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(function () { showToast("Pantalla copiada"); }, fallbackCopy);
        } else {
            fallbackCopy();
        }
    }
    $("copy-screen").addEventListener("click", function () { closeSheet(); copyScreen(); });

    // ---------------------------------------------------------- quick-key bar
    keybar.querySelectorAll("button[data-key]").forEach(function (b) {
        b.addEventListener("click", function () {
            // ENTER with a typed field submits that field, like pressing Enter in it.
            var focused = document.activeElement;
            if (b.dataset.key === "ENTER" && !isListMode()) {
                var field = (focused && root.contains(focused) && focused.tagName === "INPUT")
                    ? focused : root.querySelector("input.is-active");
                if (field && !field.readOnly) {
                    var form = field.closest("form");
                    if (form) { form.requestSubmit(); return; }
                    send(WebTRFParser.submitMessage(field.value, field.dataset.hostValue));
                    return;
                }
            }
            send({ type: "key", name: b.dataset.key });
        });
    });
    // Keep the field focused when tapping the bar (so Aceptar sees it).
    keybar.addEventListener("pointerdown", function (event) {
        if (event.target.closest("button[data-key]")) event.preventDefault();
    });
    $("keyboard-toggle").addEventListener("click", function () {
        // Must stay synchronous inside the click: mobile browsers only open the
        // soft keyboard from a direct user gesture.
        if (document.activeElement === proxyInput) proxyInput.blur();
        else proxyInput.focus();
    });

    // N3 — swipe horizontal = teclas del host. The TRF function keys are
    // host-internal; the web only maps the gesture to a key press. Right
    // swipe → ESC (volver), left swipe → ENTER (aceptar). Configurable in
    // Ajustes (default ON). Only fires on empty areas of .m-body: never
    // over inputs, lists, tiles or buttons, so text selection and taps keep
    // working. Threshold 80px, mostly-horizontal movement.
    var swipeStart = null;
    root.addEventListener("touchstart", function (event) {
        if (!prefs.swipe || event.touches.length !== 1) { swipeStart = null; return; }
        var t = event.target;
        if (t.closest("input, button, a, .m-list, .m-sn, .m-tile")) { swipeStart = null; return; }
        swipeStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }, { passive: true });
    root.addEventListener("touchend", function (event) {
        if (!swipeStart) return;
        var t = event.changedTouches[0];
        var dx = t.clientX - swipeStart.x;
        var dy = t.clientY - swipeStart.y;
        swipeStart = null;
        if (Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        send({ type: "key", name: dx > 0 ? "ESC" : "ENTER" });
    }, { passive: true });

    // -------------------------------------------------------------- websocket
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
            if (msg.type === "ping") {
                // F2 — backend keepalive: answer so the socket stays warm.
                try { socket.send(JSON.stringify({ type: "pong" })); } catch (e) {}
                lastTraffic = Date.now();
                return;
            }
            if (msg.type === "screen") {
                window.__rfSnap = msg;
                lastTraffic = Date.now();
                if (connState === "connected") setState("connected");
                if (RFAlert.onSnapshot(msg.rows)) flash("error");
                render(msg);
            } else if (msg.type === "error") {
                setState("error", "Sin terminal");
                showToast(msg.text || "Error del terminal");
            }
        };
        socket.onclose = function (event) {
            if (event && event.code === 4401) {
                setState("error", "Acceso denegado");
                showToast("Token de acceso no válido");
                return; // retrying with the same token cannot succeed
            }
            if (connState !== "error") {
                setState("reconnecting");
                // F2 — haptic feedback when the connection drops mid-shift:
                // the operator is not watching the top bar dot.
                if (navigator.vibrate) { try { navigator.vibrate([150, 80, 150]); } catch (e) {} }
            }
            window.setTimeout(connect, reconnectDelay);
            reconnectDelay = Math.min(reconnectDelay * 2, 10000);
        };
        socket.onerror = function () { socket.close(); };
    }

    // --------------------------------------------------------------- keyboard
    ["focus", "blur"].forEach(function (type) {
        proxyInput.addEventListener(type, function () {
            $("keyboard-toggle").querySelector("small").textContent = type === "focus" ? "cerrar" : "abrir";
        });
    });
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
        var inUi = target && target.closest && target.closest("#settings, #scanner");
        var isTextField = target && target.tagName === "INPUT" && !isProxy && !inUi;

        if (event.key === "Escape" && RFScanner.isOpen()) { RFScanner.close(); event.preventDefault(); return; }
        if (event.key === "Escape" && sheetOpen()) { closeSheet(); event.preventDefault(); return; }
        if (/^F[1-8]$/.test(event.key) || event.key === "Escape") {
            event.preventDefault();
            event.stopImmediatePropagation();
            send({ type: "key", name: event.key === "Escape" ? "ESC" : event.key });
            return;
        }
        if (inUi) return;
        // Up/Down scroll the screen when the content overflows (long lists),
        // instead of always forwarding the arrow to the host.
        // Not on lists: there the host owns the selection and needs the arrow.
        if ((event.key === "ArrowUp" || event.key === "ArrowDown") && !isTextField && !isListMode()) {
            if (canScrollVertically()) {
                event.preventDefault();
                event.stopImmediatePropagation();
                scrollByPixels(event.key === "ArrowDown" ? 80 : -80);
                return;
            }
        }
        if (isListMode() && !isTextField &&
            (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "Enter")) {
            event.preventDefault();
            event.stopImmediatePropagation();
            send({ type: "key", name: event.key === "Enter" ? "ENTER" : event.key.replace("Arrow", "").toUpperCase() });
            return;
        }
        if (isTextField && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
            event.preventDefault();
            event.stopImmediatePropagation();
            var fields = editableInputs();
            var index = Array.prototype.indexOf.call(fields, target);
            var next = event.key === "ArrowDown"
                ? (index < 0 ? 0 : Math.min(index + 1, fields.length - 1))
                : (index < 0 ? fields.length - 1 : Math.max(index - 1, 0));
            if (fields.length) fields[next].focus();
            return;
        }
        if (isTextField && (event.key === "ArrowLeft" || event.key === "ArrowRight")) return;
        if (!isTextField && /^Arrow(Up|Down|Left|Right)$/.test(event.key)) {
            if (target && target.tagName === "BUTTON" && !isListMode()) return; // native focus moves
            event.preventDefault();
            event.stopImmediatePropagation();
            send({ type: "key", name: event.key.replace("Arrow", "").toUpperCase() });
            return;
        }
        if (isProxy) {
            proxyKeydownSentText = false;
            if (proxyComposing || event.isComposing || event.keyCode === 229) return;
        }
        if (isTextField) return;
        if (target && target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ")) return;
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

    // -------------------------------------------------------------- about box
    function loadInfo() {
        var t = getToken();
        fetch("/api/info" + (t ? "?token=" + encodeURIComponent(t) : ""), { cache: "no-store" })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (info) {
                if (!info) return;
                $("about").textContent = "Terminal RF v" + info.version + " · " + info.telnet +
                    " · sesión " + getSessionId().slice(0, 8);
            }).catch(function () {});
    }

    // ---------------------------------------------------- always full screen
    // The mobile app must never show the browser chrome: enter fullscreen on
    // the first user gesture (browsers only allow it from one). Best-effort —
    // iOS Safari and uninstalled pages can refuse; settings button covers that.
    function enterFullscreen() {
        var el = document.documentElement;
        if (!el.requestFullscreen || document.fullscreenElement) return;
        // Installed app (manifest display:fullscreen) is already full screen: the API
        // fullscreen would make the browser swallow ESC, which the host uses as "back".
        if (window.matchMedia && matchMedia("(display-mode: fullscreen)").matches) return;
        el.requestFullscreen({ navigationUI: "hide" }).catch(function () {});
    }
    function onFirstGesture() {
        document.removeEventListener("pointerdown", onFirstGesture);
        document.removeEventListener("keydown", onFirstGesture);
        enterFullscreen();
    }
    document.addEventListener("pointerdown", onFirstGesture);
    document.addEventListener("keydown", onFirstGesture);

    applyTheme();
    applyTextScale(textScaleIndex);
    setState("connecting");
    loadInfo();
    connect();
})();
