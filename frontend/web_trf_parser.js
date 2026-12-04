/*
 * Native renderer for /modern: turns a terminal snapshot into HTML controls.
 *
 * Host screen layout (shared with velocity_table_pares.js):
 *   row 0      header; the first 3 chars may be a screen prefix (MU#, L2#, ...)
 *   rows 1-10  body
 *   row 11     footer: "@text"/"#text" = message, otherwise F-key actions
 */
(function (global) {
    "use strict";

    var COLS = 40;
    var HEADER_ROW = 0;
    var BODY_FIRST = 1;
    var BODY_LAST = 10;
    var FOOTER_ROW = 11;

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined && text !== null) e.textContent = text;
        return e;
    }

    function rowText(rows, index) {
        return String(rows[index] || "").slice(0, COLS);
    }

    function titleFromRow(text) {
        if (text.length >= 3 && text.charAt(2) === "#") text = text.slice(3);
        return text.trim() || "Terminal RF";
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

    function position(node, start, width) {
        node.style.gridColumn = (start + 1) + " / span " + Math.max(1, width);
    }

    function createField(token, rowIndex, send) {
        var field = el("input", "modern-field" + (token.type === "data" ? " is-readonly" : ""));
        field.type = "text";
        field.value = token.value.replace(/\s+$/, "");
        field.dataset.hostValue = field.value; // RFDraft: what the host sent
        field.maxLength = token.width;
        field.readOnly = token.type === "data";
        field.autocomplete = "off";
        field.spellcheck = false;
        field.dataset.row = String(rowIndex);
        field.dataset.col = String(token.start);
        field.style.width = "100%";
        position(field, token.visualStart, token.visualWidth);
        if (!field.readOnly) {
            field.addEventListener("keydown", function (event) {
                if (event.key !== "Enter") return;
                event.preventDefault();
                send({ type: "text", text: field.value, row: rowIndex, col: token.start, submit: true });
                field.blur();
            });
        }
        return field;
    }

    function renderRow(screen, line, rowIndex, columns, send) {
        var trimmed = line.trimEnd();
        if (!trimmed || /^-{4,}$/.test(trimmed.trim())) return;
        var row = el("div", "modern-row");
        row.style.gridTemplateColumns = "repeat(" + columns + ", minmax(0, 1fr))";

        tokenize(line).forEach(function (token) {
            if (token.type !== "text") {
                row.appendChild(createField(token, rowIndex, send));
                return;
            }
            if (!token.value.trim()) return;
            var label = el("span", "modern-label", token.value);
            position(label, token.start, token.value.length);
            row.appendChild(label);
        });
        screen.appendChild(row);
    }

    function footerMessage(screen, text) {
        if (text) screen.appendChild(el("div", "modern-footer-message", text));
    }

    // Footer row: "@"/"#" marks a host message (never parsed for keys, so a
    // digit inside "Ubicacion 3 no existe" does not become an F3 button).
    // Otherwise "F1-Todas ESC-Salir" style blocks become action buttons; a
    // footer with no recognisable action is shown as plain text.
    function renderFooter(screen, footerText, send) {
        var text = footerText.trim();
        if (!text) return;
        if (/^[@#]/.test(text)) {
            footerMessage(screen, text.slice(1).trim());
            return;
        }
        var footer = el("div", "modern-footer modern-menu-footer");
        var re = /\b(F?[1-8]|ESC)\s*([.\-,])?/gi;
        var matches = [];
        var match;
        while ((match = re.exec(text)) !== null) {
            matches.push({ index: match.index, key: match[1].toUpperCase(), separator: match[2] || "" });
        }
        matches.forEach(function (item, index) {
            var next = matches[index + 1];
            var block = text.slice(item.index, next ? next.index : text.length).trim();
            var description = block.slice((item.key + item.separator).length)
                .replace(/^[.\-,]+|[.\-,]+$/g, "").trim();
            if (!description) return;
            var isEsc = item.key === "ESC";
            var number = item.key.replace(/\D/g, "");
            var button = el("button", "modern-action", (isEsc ? "ESC" : number) + "-" + description);
            button.type = "button";
            button.addEventListener("click", function () {
                send({ type: "key", name: isEsc ? "ESC" : "F" + number });
            });
            footer.appendChild(button);
        });
        if (footer.children.length) screen.appendChild(footer);
        else footerMessage(screen, text);
    }

    // L2/L3 lists: the host owns the selection. Rows are text, the snapshot
    // cursor row is highlighted, and a tap moves the host cursor with arrows
    // (tap on the highlighted row = Enter). The next snapshot moves the highlight.
    function renderSelectionList(screen, rows, cursor, send) {
        var list = el("div", "modern-terminal-list");
        var cursorRow = cursor && cursor.length > 0 ? Number(cursor[0]) : -1;

        for (var rowIndex = BODY_FIRST; rowIndex <= BODY_LAST; rowIndex++) {
            var text = rowText(rows, rowIndex);
            if (!text.trim()) continue;
            var line = el("div", "modern-terminal-row", text);
            if (rowIndex === cursorRow) {
                line.classList.add("is-selected");
                line.setAttribute("aria-current", "true");
            }
            line.addEventListener("click", listTapHandler(rowIndex, cursorRow, send));
            list.appendChild(line);
        }
        screen.appendChild(list);
    }

    function listTapHandler(targetRow, cursorRow, send) {
        return function () {
            if (targetRow === cursorRow) {
                send({ type: "key", name: "ENTER" });
                return;
            }
            var name = targetRow > cursorRow ? "DOWN" : "UP";
            for (var i = Math.abs(targetRow - cursorRow); i > 0; i--) send({ type: "key", name: name });
        };
    }

    // MU menus: one button per body row; a tap sends the option's first character.
    function renderMenu(screen, rows, send) {
        for (var i = BODY_FIRST; i <= BODY_LAST; i++) {
            var text = rowText(rows, i).trim();
            if (!text) continue;
            var button = el("button", "modern-menu-choice", text);
            button.type = "button";
            button.addEventListener("click", sendText(text.charAt(0), send));
            screen.appendChild(button);
        }
    }

    function sendText(value, send) {
        return function () { send({ type: "text", text: value }); };
    }

    function renderForm(screen, rows, send) {
        var usedColumns = 1;
        for (var r = BODY_FIRST; r <= BODY_LAST; r++) {
            usedColumns = Math.max(usedColumns, rowText(rows, r).trimEnd().length);
        }
        var columns = Math.min(COLS, usedColumns);
        for (var row = BODY_FIRST; row <= BODY_LAST; row++) {
            renderRow(screen, rowText(rows, row), row, columns, send);
        }
    }

    function renderRawFallback(root, rows) {
        root.replaceChildren();
        root.appendChild(el("pre", "rf-raw", rows.join("\n")));
    }

    function render(root, snapshot, options) {
        var rows = (snapshot && snapshot.rows) || [];
        var send = options && options.send || function () {};
        try {
            var head = rowText(rows, HEADER_ROW);
            var prefix = head.slice(0, 3).trim();
            root.replaceChildren();
            root.appendChild(el("header", "modern-header", titleFromRow(head)));

            if (prefix === "MU#") renderMenu(root, rows, send);
            else if (prefix === "L2#" || prefix === "L3#") renderSelectionList(root, rows, snapshot.cursor || [0, 0], send);
            else renderForm(root, rows, send);

            renderFooter(root, rowText(rows, FOOTER_ROW), send);
            return true;
        } catch (err) {
            // Never leave a blank or half-built screen: show the terminal text.
            console.error("WebTRFParser.render failed:", err);
            renderRawFallback(root, rows);
            return false;
        }
    }

    global.WebTRFParser = { render: render, tokenize: tokenize };
})(window);
