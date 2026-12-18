/*
 * Native renderer for /modern (v2): turns a terminal snapshot into a
 * touch-first warehouse UI. Pure DOM, no framework, no Velocity files.
 *
 * Host screen layout (shared with velocity_table_pares.js):
 *   row 0      header; the first 3 chars may be a screen prefix (MU#, L2#, ...)
 *   rows 1-10  body
 *   row 11     footer: "@text"/"#text" = message, otherwise F-key actions
 *
 * Screens WITHOUT a prefix (shell login, "Selecciona el branch" ...) do not
 * follow that layout; classify() picks a heuristic kind for them:
 *   pointer  — a block of rows marked with "->" (host-owned selection)
 *   prompt   — the cursor sits after "login:" / "Password:" / "Usuario:"
 *   form     — any [input] field in the body
 *   terminal — anything else: the text as-is plus a command box
 *
 * Contract kept from v1 (RFDraft / modern.js rely on it):
 *   editable inputs carry data-row, data-col, data-host-value
 *   Enter in a field sends submitMessage(value, hostValue): ENTER if unchanged, else the added text + submit
 *   lists never select locally: arrows/Enter go to the host
 */
(function (global) {
    "use strict";

    var COLS = 40;
    var HEADER_ROW = 0;
    var BODY_FIRST = 1;
    var BODY_LAST = 10;
    var FOOTER_ROW = 11;

    // Labels that ask for a number: the soft keyboard opens in numeric mode.
    var NUMERIC_LABEL = /\b(cant(idad)?|qty|uds?|unid(ades)?|bultos?|cajas?|peso|kg|kilos|pal(et)?s?|n[ºo°]|num(ero)?|número)\b/i;
    var PROMPT_RE = /(login|user(?:name)?|usuario|password|contrase(?:ñ|n)a|clave)\s*:\s*$/i;
    var SECRET_RE = /(password|contrase(?:ñ|n)a|clave)\s*:\s*$/i;
    var POINTER_RE = /^\s*->\s*\S/;

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined && text !== null) e.textContent = text;
        return e;
    }

    function rowText(rows, index, cols) {
        return String(rows[index] || "").slice(0, cols || COLS);
    }

    function screenPrefix(rows) {
        var p = rowText(rows, HEADER_ROW).slice(0, 3);
        return /^[A-Z0-9]{2}#$/.test(p) ? p : "";
    }

    function titleFromRow(text) {
        if (text.length >= 3 && text.charAt(2) === "#") text = text.slice(3);
        return text.trim();
    }

    // Splits a row into text runs, [input] fields and <data> fields. A field
    // whose closing delimiter is missing, or overwritten by the next field,
    // ends where the next field starts (same rule as the Velocity script).
    function tokenize(line) {
        var tokens = [];
        var i = 0;
        while (i < line.length) {
            var ch = line.charAt(i);
            if (ch === "[" || ch === "<") {
                var close = ch === "[" ? "]" : ">";
                var end = line.indexOf(close, i + 1);
                var nextSquare = line.indexOf("[", i + 1);
                var nextAngle = line.indexOf("<", i + 1);
                var nextOpen = nextSquare < 0 ? nextAngle :
                    (nextAngle < 0 ? nextSquare : Math.min(nextSquare, nextAngle));
                if (end < 0 || (nextOpen >= 0 && nextOpen < end)) end = nextOpen >= 0 ? nextOpen : line.length;
                var closed = end < line.length && line.charAt(end) === close;
                tokens.push({
                    type: ch === "[" ? "input" : "data",
                    start: i + 1,
                    value: line.slice(i + 1, end),
                    width: Math.max(1, end - i - 1),
                    visualStart: i,
                    visualWidth: Math.max(1, (closed ? end + 1 : end) - i)
                });
                i = closed ? end + 1 : end;
                continue;
            }
            var textStart = i;
            while (i < line.length && line.charAt(i) !== "[" && line.charAt(i) !== "<") i++;
            tokens.push({ type: "text", start: textStart, value: line.slice(textStart, i) });
        }
        return tokens;
    }

    // Groups a row's tokens into {label, field, suffix} pairs: each field takes
    // the text before it as its label; trailing text becomes the last suffix.
    function pairRow(tokens) {
        var pairs = [];
        var pending = "";
        tokens.forEach(function (t) {
            if (t.type === "text") { pending += t.value; return; }
            pairs.push({ label: cleanLabel(pending), field: t, suffix: "" });
            pending = "";
        });
        var rest = pending.trim();
        if (rest && pairs.length) {
            var last = pairs[pairs.length - 1];
            if (!last.label) last.label = cleanLabel(rest); // "[    ] Ubic" style
            else last.suffix = rest;
        }
        return pairs;
    }

    function cleanLabel(text) {
        return text.replace(/[:.\s]+$/, "").replace(/^[\s.]+/, "").trim();
    }

    function hasFields(rows, from, to) {
        for (var r = from; r <= to; r++) {
            if (/[\[<]/.test(rowText(rows, r)) && tokenize(rowText(rows, r)).some(function (t) {
                return t.type === "input";
            })) return true;
        }
        return false;
    }

    function lastRow(rows) {
        var n = rows.length - 1;
        while (n > 0 && !String(rows[n] || "").trim()) n--;
        return n;
    }

    // Picks a renderer for the snapshot. Pure (no DOM): see selfTest().
    function classify(rows, cursor) {
        var prefix = screenPrefix(rows);
        if (prefix === "MU#") return "menu";
        if (prefix === "L2#" || prefix === "L3#") return "list";
        if (prefix) return "form";
        var r;
        for (r = 0; r < rows.length; r++) if (POINTER_RE.test(String(rows[r] || ""))) return "pointer";
        var cRow = cursor && cursor.length ? Number(cursor[0]) : -1;
        var before = String(rows[cRow] || "").slice(0, cursor && cursor.length > 1 ? Number(cursor[1]) : undefined);
        if (PROMPT_RE.test(before)) return "prompt";
        if (hasFields(rows, BODY_FIRST, BODY_LAST)) return "form";
        return "terminal";
    }

    // Last body row that still holds content. Prefix screens keep the footer at
    // row 11, so the body is rows 1..10; without a footer the body can run to
    // the end of the screen (long lists must stay reachable, not truncated).
    function bodyLast(rows, hasFooter) {
        var max = hasFooter ? FOOTER_ROW - 1 : rows.length - 1;
        var n = Math.min(max, rows.length - 1);
        while (n > BODY_FIRST && !String(rows[n] || "").trim()) n--;
        return n;
    }

    function isNumericLabel(label) {
        return NUMERIC_LABEL.test(label || "");
    }

    // ------------------------------------------------------------------ fields
    // What to send for a submitted field. The host keeps its own copy of the
    // field and appends typed chars after it (log 2026-12-17: prefilled 000050
    // + resent 000050 = "Pedido no existe"), so send only what the user added.
    function submitMessage(value, hostValue) {
        var host = hostValue || "";
        if (value === host) return { type: "key", name: "ENTER" };
        // shortcut: an edited/replaced prefilled value is still sent whole (host appends it); add erase-first once host editing keys are verified.
        return { type: "text", text: value.indexOf(host) === 0 ? value.slice(host.length) : value, submit: true };
    }

    function createInput(token, rowIndex, label, ctx) {
        var field = el("input", "m-input");
        field.type = "text";
        field.value = token.value.replace(/\s+$/, "");
        field.dataset.hostValue = field.value; // RFDraft: what the host sent
        field.maxLength = token.width;
        field.autocomplete = "off";
        field.spellcheck = false;
        field.setAttribute("autocapitalize", "off");
        field.setAttribute("autocorrect", "off");
        field.setAttribute("enterkeyhint", "send");
        field.dataset.row = String(rowIndex);
        field.dataset.col = String(token.start);
        field.style.setProperty("--chars", String(token.width));
        if (label) field.setAttribute("aria-label", label);
        if (ctx.numericKeyboard && isNumericLabel(label)) field.inputMode = "numeric";
        if (ctx.cursorRow === rowIndex && ctx.cursorCol >= token.start - 1 &&
            ctx.cursorCol <= token.start + token.width) {
            field.classList.add("is-active");
        }
        field.addEventListener("keydown", function (event) {
            if (event.key !== "Enter") return;
            event.preventDefault();
            ctx.send(submitMessage(field.value, field.dataset.hostValue));
            field.blur();
        });
        return field;
    }

    function createPair(pair, rowIndex, ctx) {
        var box = el("div", "m-pair");
        if (pair.label) box.appendChild(el("span", "m-label", pair.label));
        var line = el("div", "m-pair-line");
        if (pair.field.type === "data") {
            line.appendChild(el("div", "m-value", pair.field.value.trim() || "—"));
            box.classList.add("is-data");
        } else {
            var input = createInput(pair.field, rowIndex, pair.label, ctx);
            line.appendChild(input);
            if (ctx.onScan) {
                var scan = el("button", "m-scan-btn");
                scan.type = "button";
                scan.title = "Escanear con la cámara";
                scan.setAttribute("aria-label", "Escanear " + (pair.label || "código"));
                scan.innerHTML = ICON_SCAN;
                scan.addEventListener("click", function () { ctx.onScan(input); });
                line.appendChild(scan);
            }
        }
        if (pair.suffix) line.appendChild(el("span", "m-suffix", pair.suffix));
        box.appendChild(line);
        // Label and field side by side; pairs share the row by the columns
        // they take on the terminal (label + field + suffix).
        box.style.flexGrow = String((pair.label || "").length + pair.field.visualWidth + (pair.suffix || "").length);
        box.style.setProperty("--chars", String(pair.field.width)); // .m-value width
        return box;
    }

    // A text row without fields: "Clave: valor" becomes a key/value line.
    function createInfoLine(text) {
        var trimmed = text.trim();
        var kv = /^([^:]{1,20}):\s*(\S.*)$/.exec(trimmed);
        if (kv) {
            var line = el("div", "m-kv");
            line.appendChild(el("span", "m-kv-key", kv[1].trim()));
            line.appendChild(el("span", "m-kv-val", kv[2].trim()));
            return line;
        }
        return el("p", "m-text", trimmed);
    }

    function renderForm(body, rows, ctx) {
        var card = el("section", "m-card m-form");
        for (var r = BODY_FIRST; r <= BODY_LAST; r++) {
            var line = rowText(rows, r);
            var trimmed = line.trim();
            if (!trimmed) continue;
            if (/^[-=_*]{4,}$/.test(trimmed)) { card.appendChild(el("hr", "m-sep")); continue; }
            var pairs = pairRow(tokenize(line));
            if (!pairs.length) { card.appendChild(createInfoLine(line)); continue; }
            var row = el("div", "m-row");
            row.dataset.row = String(r);
            pairs.forEach(function (pair) { row.appendChild(createPair(pair, r, ctx)); });
            card.appendChild(row);
        }
        body.appendChild(card);
    }

    // ------------------------------------------------------------------ menus
    // MU menus: one tile per body row; a tap sends the option's first character
    // (same behaviour as v1 / Velocity).
    function renderMenu(body, rows, ctx) {
        var grid = el("nav", "m-menu");
        grid.setAttribute("aria-label", "Opciones");
        for (var i = BODY_FIRST; i <= BODY_LAST; i++) {
            var text = rowText(rows, i).trim();
            if (!text || /^[-=_*]{4,}$/.test(text)) continue;
            var m = /^(\S)[\s.\-)]+(.+)$/.exec(text);
            var tile = el("button", "m-tile");
            tile.type = "button";
            tile.appendChild(el("span", "m-tile-key", m ? m[1] : text.charAt(0)));
            tile.appendChild(el("span", "m-tile-label", m ? m[2].trim() : text));
            tile.addEventListener("click", sendFn(ctx, { type: "text", text: text.charAt(0) }));
            grid.appendChild(tile);
        }
        body.appendChild(grid);
    }

    function sendFn(ctx, msg) {
        return function () { ctx.send(msg); };
    }

    // ------------------------------------------------------------------ lists
    // Host owns the selection: tap = arrows until the row, tap on the selected
    // row = Enter. The next snapshot moves the highlight.
    function listTap(target, selected, ctx) {
        return function () {
            if (target === selected || selected < 0) {
                ctx.send({ type: "key", name: "ENTER" });
                return;
            }
            var name = target > selected ? "DOWN" : "UP";
            for (var i = Math.abs(target - selected); i > 0; i--) ctx.send({ type: "key", name: name });
        };
    }

    function listRow(text, isSelected, onTap) {
        var item = el("button", "m-list-row" + (isSelected ? " is-selected" : ""));
        item.type = "button";
        item.appendChild(el("span", "m-list-text", text));
        if (isSelected) item.setAttribute("aria-current", "true");
        item.addEventListener("click", onTap);
        return item;
    }

    function renderSelectionList(body, rows, cursor, ctx) {
        var list = el("div", "m-list");
        list.setAttribute("role", "listbox");
        var cursorRow = cursor && cursor.length > 0 ? Number(cursor[0]) : -1;
        // Lists may run past the default 10-row body when the host fills the
        // screen: render every populated row so long lists scroll, not truncate.
        var last = Math.max(BODY_LAST, bodyLast(rows, false));
        for (var r = BODY_FIRST; r <= last; r++) {
            var text = rowText(rows, r);
            if (!text.trim()) continue;
            list.appendChild(listRow(text.replace(/\s+$/, ""), r === cursorRow, listTap(r, cursorRow, ctx)));
        }
        body.appendChild(list);
    }

    // Prefix-less "->" menus (shell scripts): rows around the marker are items.
    function renderPointer(body, rows, ctx) {
        var last = lastRow(rows);
        var marker = -1;
        var r;
        for (r = 0; r <= last; r++) if (POINTER_RE.test(String(rows[r] || ""))) { marker = r; break; }
        var first = marker;
        while (first - 1 >= 0 && /^ {2,3}\S/.test(String(rows[first - 1] || ""))) first--;
        var end = marker;
        while (end + 1 <= last && /^( {2,3}|\s*->\s*)\S/.test(String(rows[end + 1] || ""))) end++;

        var intro = [];
        for (r = 0; r < first; r++) if (String(rows[r] || "").trim()) intro.push(String(rows[r]).trim());
        if (intro.length) body.appendChild(el("p", "m-lead", intro.join(" ")));

        var list = el("div", "m-list");
        list.setAttribute("role", "listbox");
        for (r = first; r <= end; r++) {
            var text = String(rows[r] || "").replace(/^\s*(->)?\s*/, "").replace(/\s+$/, "");
            list.appendChild(listRow(text, r === marker, listTap(r - first, marker - first, ctx)));
        }
        body.appendChild(list);

        var tail = [];
        for (r = end + 1; r <= last; r++) if (String(rows[r] || "").trim()) tail.push(String(rows[r]).replace(/\s+$/, ""));
        if (tail.length) body.appendChild(el("pre", "m-terminal", tail.join("\n")));
    }

    // ------------------------------------------------- terminal / prompt text
    function terminalText(rows, upto) {
        var out = [];
        for (var r = 0; r <= upto; r++) out.push(String(rows[r] || "").replace(/\s+$/, ""));
        while (out.length && !out[0]) out.shift();
        return out.join("\n").replace(/\n{3,}/g, "\n\n");
    }

    function commandBox(label, secret, cursor, ctx) {
        var box = el("form", "m-card m-command");
        box.setAttribute("autocomplete", "off");
        var id = "m-cmd-" + (secret ? "s" : "t");
        var lab = el("label", "m-label", label);
        lab.htmlFor = id;
        var line = el("div", "m-pair-line");
        var input = el("input", "m-input m-command-input");
        input.id = id;
        input.type = secret ? "password" : "text";
        input.autocomplete = secret ? "current-password" : "off";
        input.spellcheck = false;
        input.setAttribute("autocapitalize", "off");
        input.setAttribute("autocorrect", "off");
        input.setAttribute("enterkeyhint", "send");
        input.dataset.row = String(cursor[0]);
        input.dataset.col = String(cursor[1]);
        input.dataset.hostValue = "";
        var go = el("button", "m-btn m-btn-primary", "Enviar");
        go.type = "submit";
        line.appendChild(input);
        line.appendChild(go);
        box.appendChild(lab);
        box.appendChild(line);
        box.addEventListener("submit", function (event) {
            event.preventDefault();
            ctx.send({ type: "text", text: input.value, submit: true });
            input.value = "";
        });
        return box;
    }

    function renderPrompt(body, rows, cursor, ctx) {
        var cRow = Number(cursor[0]);
        var before = String(rows[cRow] || "").slice(0, Number(cursor[1]));
        var secret = SECRET_RE.test(before);
        var shown = terminalText(rows, cRow);
        if (shown) body.appendChild(el("pre", "m-terminal", shown));
        var label = secret ? "Contraseña" : (/usuario|user|login/i.test(before) ? "Usuario" : cleanLabel(before));
        body.appendChild(commandBox(label, secret, cursor, ctx));
    }

    function renderTerminal(body, rows, cursor, ctx) {
        var text = terminalText(rows, lastRow(rows));
        body.appendChild(el("pre", "m-terminal", text || " "));
        var box = commandBox("Escribir en el terminal", false, cursor, ctx);
        box.classList.add("is-secondary");
        box.querySelector("input").classList.add("m-no-autofocus");
        body.appendChild(box);
    }

    // ------------------------------------------------------------------ footer
    // Footer row: "@"/"#" marks a host message (never parsed for keys, so a
    // digit inside "Ubicacion 3 no existe" does not become an F3 button).
    // Otherwise "F1-Todas ESC-Salir" style blocks become action buttons; a
    // footer with no recognisable action is shown as plain text.
    function parseFooterActions(text) {
        var re = /\b(F?[1-8]|ESC)\s*([.\-,])?/gi;
        var matches = [];
        var match;
        while ((match = re.exec(text)) !== null) {
            matches.push({ index: match.index, key: match[1].toUpperCase(), separator: match[2] || "" });
        }
        var actions = [];
        matches.forEach(function (item, index) {
            var next = matches[index + 1];
            var block = text.slice(item.index, next ? next.index : text.length).trim();
            var description = block.slice((item.key + item.separator).length)
                .replace(/^[.\-,]+|[.\-,]+$/g, "").trim();
            if (!description) return;
            var isEsc = item.key === "ESC";
            var number = item.key.replace(/\D/g, "");
            actions.push({ key: isEsc ? "ESC" : "F" + number, label: description });
        });
        return actions;
    }

    function renderFooter(footerEl, messageEl, text, ctx) {
        text = text.trim();
        if (!text) return;
        if (/^[@#]/.test(text)) {
            messageEl.textContent = text.slice(1).trim();
            messageEl.hidden = !messageEl.textContent;
            return;
        }
        var actions = parseFooterActions(text);
        if (!actions.length) {
            messageEl.textContent = text;
            messageEl.classList.add("is-info");
            messageEl.hidden = false;
            return;
        }
        actions.forEach(function (a) {
            var button = el("button", "m-action" + (a.key === "ESC" ? " is-back" : ""));
            button.type = "button";
            button.dataset.key = a.key;
            button.appendChild(el("span", "m-action-key", a.key));
            button.appendChild(el("span", "m-action-label", a.label));
            button.addEventListener("click", sendFn(ctx, { type: "key", name: a.key }));
            footerEl.appendChild(button);
        });
        footerEl.hidden = false;
    }

    // ------------------------------------------------------------------ entry
    function renderRawFallback(root, rows) {
        root.replaceChildren();
        root.appendChild(el("pre", "rf-raw", rows.join("\n")));
    }

    /**
     * render(root, snapshot, options)
     *   options.send(msg)          — required, the WebSocket sender
     *   options.onScan(input)      — optional, adds a camera button per field
     *   options.numericKeyboard    — numeric soft keyboard for quantity labels
     *   options.titleEl            — element that receives the screen title
     * Returns the screen kind ("form", "menu", "list", "pointer", "prompt",
     * "terminal") or false when it fell back to raw text.
     */
    function render(root, snapshot, options) {
        var rows = (snapshot && snapshot.rows) || [];
        var cursor = (snapshot && snapshot.cursor) || [0, 0];
        options = options || {};
        var ctx = {
            send: options.send || function () {},
            onScan: options.onScan || null,
            numericKeyboard: options.numericKeyboard !== false,
            cursorRow: Number(cursor[0]),
            cursorCol: Number(cursor[1])
        };
        try {
            var kind = classify(rows, cursor);
            var prefixed = !!screenPrefix(rows);
            var title = prefixed ? titleFromRow(rowText(rows, HEADER_ROW)) : "";
            if (options.titleEl) options.titleEl.textContent = title || "Terminal RF";

            root.replaceChildren();
            root.dataset.kind = kind;
            var body = el("div", "m-body");
            var message = el("div", "m-message");
            message.setAttribute("role", "alert");
            message.hidden = true;
            var footer = el("div", "m-actions");
            footer.hidden = true;

            if (kind === "menu") renderMenu(body, rows, ctx);
            else if (kind === "list") renderSelectionList(body, rows, cursor, ctx);
            else if (kind === "pointer") renderPointer(body, rows, ctx);
            else if (kind === "prompt") renderPrompt(body, rows, cursor, ctx);
            else if (kind === "terminal") renderTerminal(body, rows, cursor, ctx);
            else renderForm(body, rows, ctx);

            if (prefixed) renderFooter(footer, message, rowText(rows, FOOTER_ROW), ctx);
            root.appendChild(body);
            root.appendChild(message);
            root.appendChild(footer);
            return kind;
        } catch (err) {
            // Never leave a blank or half-built screen: show the terminal text.
            console.error("WebTRFParser.render failed:", err);
            renderRawFallback(root, rows);
            return false;
        }
    }

    var ICON_SCAN = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" ' +
        'stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3' +
        'M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/></svg>';

    global.WebTRFParser = {
        render: render,
        tokenize: tokenize,
        classify: classify,
        pairRow: pairRow,
        parseFooterActions: parseFooterActions,
        isNumericLabel: isNumericLabel,
        submitMessage: submitMessage,
        ICON_SCAN: ICON_SCAN
    };
})(typeof window !== "undefined" ? window : globalThis);
