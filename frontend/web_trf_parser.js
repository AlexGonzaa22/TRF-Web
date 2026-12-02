(function (global) {
    "use strict";

    var COLS = 40;

    function rowText(rows, index) {
        return String(rows[index] || "").slice(0, COLS);
    }

    function titleFromRow(text) {
        if (text.length >= 3 && text.charAt(2) === "#") text = text.slice(3);
        return text.trim() || "Terminal RF";
    }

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
                var hasClosingDelimiter = end < line.length && line.charAt(end) === close;
                tokens.push({
                    type: ch === "[" ? "input" : "data",
                    start: i + 1,
                    value: line.slice(i + 1, end),
                    width: Math.max(1, end - i - 1),
                    visualStart: i,
                    visualWidth: Math.max(1, (hasClosingDelimiter ? end + 1 : end) - i)
                });
                i = hasClosingDelimiter ? end + 1 : end;
                continue;
            }
            var textStart = i;
            while (i < line.length && line.charAt(i) !== "[" && line.charAt(i) !== "<") i++;
            tokens.push({ type: "text", start: textStart, value: line.slice(textStart, i) });
        }
        return tokens;
    }

    function position(el, start, width) {
        el.style.gridColumn = (start + 1) + " / span " + Math.max(1, width);
    }

    function renderRow(screen, line, rowIndex, options) {
        var trimmed = line.trimEnd();
        if (!trimmed || /^-{4,}$/.test(trimmed.trim())) return;
        var row = document.createElement("div");
        row.className = "modern-row";
        var columns = Math.max(1, Math.min(COLS, options.columns || COLS));
        row.style.gridTemplateColumns = "repeat(" + columns + ", minmax(0, 1fr))";

        tokenize(line).forEach(function (token) {
            if (token.type === "text") {
                if (!token.value.trim()) return;
                var label = document.createElement("span");
                label.className = "modern-label";
                label.textContent = token.value;
                position(label, token.start, Math.max(token.value.length, 1));
                row.appendChild(label);
                return;
            }
            var field = document.createElement("input");
            field.className = "modern-field" + (token.type === "data" ? " is-readonly" : "");
            field.type = "text";
            field.value = token.value.replace(/\s+$/, "");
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
                    options.send({ type: "text", text: field.value, row: rowIndex, col: token.start, submit: true });
                    field.blur();
                });
            }
            row.appendChild(field);
        });
        screen.appendChild(row);
    }

    function menuFooter(screen, footerText, options) {
        var footer = document.createElement("div");
        footer.className = "modern-footer modern-menu-footer";
        var re = /\b(F?[1-8]|ESC)\s*([.\-,])?/gi;
        var matches = [];
        var match;
        while ((match = re.exec(footerText)) !== null) matches.push({ index: match.index, key: match[1], separator: match[2] || "" });
        matches.forEach(function (item, index) {
            var next = matches[index + 1];
            var block = footerText.slice(item.index, next ? next.index : footerText.length).trim();
            var description = block.slice((item.key + item.separator).length).replace(/^[.\-,]+|[.\-,]+$/g, "").trim();
            if (!description) return;
            var keyName = item.key.toUpperCase();
            var button = document.createElement("button");
            button.type = "button";
            button.className = "modern-action";
            button.textContent = (keyName === "ESC" ? "ESC" : keyName.replace("F", "")) + "-" + description;
            button.addEventListener("click", function () {
                options.send({ type: "key", name: keyName === "ESC" ? "ESC" : "F" + keyName.replace(/\D/g, "") });
            });
            footer.appendChild(button);
        });
        if (!footer.children.length && footerText.trim()) {
            var message = document.createElement("div");
            message.className = "modern-footer-message";
            message.textContent = footerText.replace(/^[@#]/, "").trim();
            footer.appendChild(message);
        }
        if (footer.children.length) screen.appendChild(footer);
    }

    function renderSelectionList(screen, rows, footerText, cursor, options) {
        var list = document.createElement("div");
        list.className = "modern-terminal-list";
        var cursorRow = cursor && cursor.length > 0 ? Number(cursor[0]) : -1;

        for (var rowIndex = 1; rowIndex <= 10; rowIndex++) {
            var text = rowText(rows, rowIndex);
            if (!text.trim()) continue;
            var line = document.createElement("div");
            line.className = "modern-terminal-row";
            line.textContent = text;
            if (rowIndex === cursorRow) {
                line.classList.add("is-selected");
                line.setAttribute("aria-current", "true");
            }
            // Tap moves the host cursor with arrows; tap on the highlighted row = Enter.
            // No local selection: the next host snapshot moves the highlight.
            line.addEventListener("click", function (targetRow) {
                return function () {
                    if (targetRow === cursorRow) {
                        options.send({ type: "key", name: "ENTER" });
                        return;
                    }
                    var name = targetRow > cursorRow ? "DOWN" : "UP";
                    for (var i = Math.abs(targetRow - cursorRow); i > 0; i--) options.send({ type: "key", name: name });
                };
            }(rowIndex));
            list.appendChild(line);
        }
        screen.appendChild(list);
        if (footerText.trim()) menuFooter(screen, footerText, options);
    }

    function renderMenu(screen, rows, footerText, options) {
        for (var i = 1; i <= 10; i++) {
            var text = rowText(rows, i).trim();
            if (!text) continue;
            var button = document.createElement("button");
            button.type = "button";
            button.className = "modern-menu-choice";
            button.textContent = text;
            button.addEventListener("click", function (value) {
                return function () { options.send({ type: "text", text: value }); };
            }(text.charAt(0)));
            screen.appendChild(button);
        }
        if (footerText.trim()) menuFooter(screen, footerText, options);
    }

    function render(root, snapshot, options) {
        var rows = snapshot.rows || [];
        var head = rowText(rows, 0);
        var prefix = head.slice(0, 3).trim();
        var footerText = rowText(rows, 11).trim();
        var usedColumns = 1;
        for (var bodyRow = 1; bodyRow <= 10; bodyRow++) {
            usedColumns = Math.max(usedColumns, rowText(rows, bodyRow).trimEnd().length);
        }
        root.replaceChildren();

        var title = document.createElement("header");
        title.className = "modern-header";
        title.textContent = titleFromRow(head);
        root.appendChild(title);

        if (prefix === "MU#") {
            renderMenu(root, rows, footerText, options);
            return;
        }
        if (prefix === "L2#" || prefix === "L3#") {
            renderSelectionList(root, rows, footerText, snapshot.cursor || [0, 0], options);
            return;
        }

        options.columns = Math.max(1, Math.min(COLS, usedColumns));
        for (var row = 1; row <= 10; row++) renderRow(root, rowText(rows, row), row, options);
        if (footerText) {
            if (/^[@#]/.test(footerText)) {
                var notice = document.createElement("div");
                notice.className = "modern-footer-message";
                notice.textContent = footerText.slice(1).trim();
                root.appendChild(notice);
            } else {
                menuFooter(root, footerText, options);
            }
        }
    }

    global.WebTRFParser = { render: render };
})(window);
