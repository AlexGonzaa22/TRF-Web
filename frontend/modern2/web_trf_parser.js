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
 *   Enter in a field sends {type:"text", text, submit:true}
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
    // Dates and lots count too — WMB forms use them for fechas y lotes.
    var NUMERIC_LABEL = /\b(cant(idad)?|qty|uds?|unid(ades)?|bultos?|cajas?|peso|kg|kilos|pal(et)?s?|n[ºo°]|num(ero)?|número|fecha|lot(?:e)?|caducidad|expedicion)\b/i;
    // Action rows whose label mentions a container are not quantities:
    // "Volcar en Caja" (s_envcer) and "Cajas Compl." (s_calcajas) are
    // actions/status, not amounts — they must not pop a numeric keyboard.
    var NUMERIC_EXCLUDE = /volcar|compl/i;
    // F1 — data-format detection from the TEMPLATE value, not just the label.
    // A date field prints its shape: "  /  /    " (dd/mm/aaaa) in s_regula_lot,
    // s_tramer, s_saleje. A lot/code field is alphanumeric uppercase.
    var DATE_VALUE_RE = /^\s*\d{0,2}\s*\/\s*\d{0,2}\s*\/\s*\d{0,4}\s*$/;
    var DATE_LABEL_RE = /(fecha|caduc|exped|venc|fmte|f\.\s*cad)/i;
    var LOT_LABEL_RE = /\b(lo?te|l[óo]t(?:e)?)\b/i;
    // A lone "-" between two fields is a separator, not a label
    // ("<   >-<          >", "[   ]-[          ]" in s_envcon.v7).
    var PUNCT_LABEL_RE = /^[-–—.]+$/;
    var PROMPT_RE = /(login|user(?:name)?|usuario|password|contrase(?:ñ|n)a|clave)\s*:\s*$/i;
    var SECRET_RE = /(password|contrase(?:ñ|n)a|clave)\s*:\s*$/i;
    var POINTER_RE = /^\s*->\s*\S/;
    // "(S/N)" in a label marks a one-character confirmation field.
    var SN_LABEL_RE = /\(\s*s\s*\/\s*n\s*\)/i;
    // A menu.xml row: number, separator (space, -, ., ) or none), then text.
    // "1 Entradas", "2.- Salidas", "9) Salir". At least 2 such rows = menu.
    var MENU_ROW_RE = /^\s*(\d{1,2})\s*[-.)]?\s+(\S.*)$/;

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined && text !== null) e.textContent = text;
        return e;
    }

    // V4: a <dato> the host has not filled yet shows a muted dash.
    function valueEl(cls, value) {
        var text = String(value || "").trim();
        return el("div", cls + (text ? "" : " is-empty"), text || "—");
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

    // Row 0 of the RF app is its title bar. The test environment tags it
    // ("E2#  Seleccionar Albaran", control parameter TrfVelocity); production
    // paints only the centred caption. Either way it is the title, not body:
    //   tag      the 2-char screen id when present ("" otherwise) — a hint only
    //   isTitle  tagged, or a centred caption with no field on the row
    // Shell screens ("Selecciona el branch:") and bare templates start at
    // column 0 or carry fields, so their row 0 stays in the body.
    function headerInfo(rows) {
        var raw = rowText(rows, HEADER_ROW);
        var tag = /^[A-Z0-9]{2}#/.test(raw) ? raw.slice(0, 2) : "";
        var text = (tag ? raw.slice(3) : raw).trim();
        var centred = /^\s{2,}\S/.test(raw) && !/[\[\]<>]/.test(raw) && text.length <= 30 && !MENU_ROW_RE.test(text);
        return { tag: tag, title: text, isTitle: !!tag || centred };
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

    // "Zona      D" → {label:"Zona", sub:"D"}; " / H" → {label:"", sub:"H"}.
    // A trailing (or standalone) 1-3 letter alphabetic token is a sub-label
    // of the field — WMB inventory screens pair D/H ranges on one row — not
    // part of the main label. Punctuation-only heads ("/") are not labels.
    function splitSubLabel(text) {
        var m = /^(.*?)(?:^|\s)([A-Za-z]{1,3})\s*\/?\s*$/.exec(text);
        if (!m || !m[1]) return null; // nothing before the token: no main label to split
        var head = m[1].trim();
        var label = /[A-Za-z0-9]/.test(head) ? cleanLabel(m[1]) : "";
        return { label: label, sub: m[2] };
    }

    // Groups a row's tokens into {label, field, suffix} pairs: each field takes
    // the text before it as its label; trailing text becomes the last suffix.
    // Rows where the field starts the line ("[        ]", "Cantidad<10>") borrow
    // prevLabel, which is how the WMB layouts pair them. `kind` says where the
    // borrowed label came from: "standalone" (a "Codigo:" line above — show it
    // as the field's label) or "pair" (the previous row's own field label —
    // continuation, shown as a secondary value instead).
    // Input fields whose text ends in a short token ("Zona      D[ ] / H[ ]")
    // split it off as a sub-label.
    function pairRow(tokens, prevLabel, kind) {
        var pairs = [];
        var pending = "";
        tokens.forEach(function (t) {
            if (t.type === "text") { pending += t.value; return; }
            var inherited = false;
            if (!pairs.length && !pending.trim() && prevLabel) { pending = prevLabel; inherited = true; }
            var label = cleanLabel(pending);
            if (isPunctLabel(label)) label = ""; // "-" between fields is a separator
            var sub = "";
            if (t.type === "input") {
                // Sub-label before a field: "Zona D[ ]" splits off "D". Without
                // a pending label the field may still borrow one from the
                // previous row and split it too ("Zona" + "D" then "H" below).
                var split = splitSubLabel(pending);
                if (split) {
                    sub = split.sub;
                    if (label) label = split.label;
                    else { label = split.label; inherited = !!split.label; }
                }
            }
            pairs.push({
                label: label, field: t, suffix: "", sub: sub,
                inherited: inherited, borrowKind: inherited ? (kind || "pair") : ""
            });
            pending = "";
        });
        var rest = pending.trim();
        if (rest && pairs.length) {
            var last = pairs[pairs.length - 1];
            if (!last.label && !isPunctLabel(rest)) last.label = cleanLabel(rest); // "[    ] Ubic" style
            else last.suffix = rest;
        }
        return pairs;
    }

    function cleanLabel(text) {
        return text.replace(/[:.\s]+$/, "").replace(/^[\s.]+/, "").trim();
    }

    // A text run made only of punctuation ("-" between two fields) is a
    // separator, never a label.
    function isPunctLabel(text) {
        return PUNCT_LABEL_RE.test((text || "").trim());
    }

    function hasFields(rows, from, to) {
        for (var r = from; r <= to; r++) {
            // A field opens AND closes on its row: the stray "[class" of a
            // wrapped Java error message is prose, not an input.
            if (/\[[^\[\]]*\]/.test(rowText(rows, r)) && tokenize(rowText(rows, r)).some(function (t) {
                return t.type === "input";
            })) return true;
        }
        return false;
    }

    // Read-only screens still carry data worth showing: a "Codigo:" caption
    // followed by a <dato> (s_pass_camb "Antiguo Password:" + "<...>") is a
    // label/value form even though no [input] exists. classify() routes these
    // to the form renderer so every field of every line is parsed — a lone
    // bare <dato> with no caption (s_checkterminal) stays a terminal screen.
    function hasLabeledData(rows, from, to) {
        for (var r = from; r <= to; r++) {
            var line = String(rowText(rows, r) || "").trim();
            if (!line || /^[-=_*]{4,}$/.test(line)) continue;
            // A caption line ("...:") labels the next row's field.
            if (/:$/.test(line) && line.length <= 30) {
                var next = String(rowText(rows, r + 1) || "").trim();
                if (/<[^>]*>/.test(next) && tokenize(next).some(function (t) {
                    return t.type === "data";
                })) return true;
            }
        }
        return false;
    }

    function lastRow(rows) {
        var n = rows.length - 1;
        while (n > 0 && !String(rows[n] || "").trim()) n--;
        return n;
    }

    // Picks a renderer for the snapshot. Pure (no DOM): see selfTest().
    // modern2: the content decides, with one prefix kept from /modern: the
    // host marks selection lists with "L2#"/"L3#" in the header. Screens with
    // editable [fields] render as forms; menu.xml screens (numbered rows like
    // "1 Entradas") render as menus; the rest fall back to terminal.
    function classify(rows, cursor) {
        var r;
        var header = headerInfo(rows);
        for (r = 0; r < rows.length; r++) if (POINTER_RE.test(String(rows[r] || ""))) return "pointer";
        var cRow = cursor && cursor.length ? Number(cursor[0]) : -1;
        var before = String(rows[cRow] || "").slice(0, cursor && cursor.length > 1 ? Number(cursor[1]) : undefined);
        if (PROMPT_RE.test(before)) return "prompt";
        if (hasFields(rows, 0, BODY_LAST)) return "form";
        if (hasLabeledData(rows, 0, BODY_LAST)) return "form";
        // A titled screen that shows a <dato> is a read-only form (the scan
        // check "Check terminal"), never a message: its value must stay visible.
        if (header.isTitle && hasDataField(rows, BODY_FIRST, BODY_LAST)) return "form";
        // No fields: a selection list, a menu or a message. The L2/L3 tag
        // settles a list where the host sends one; without it the content
        // decides (see isListScreen). Lists go before menus: an item that
        // starts with a number (" 1 PALET A") is not a menu option.
        if (/^L[23]$/.test(header.tag) || isListScreen(rows, cursor)) return "list";
        if (isMenuScreen(rows)) return "menu";
        if (header.isTitle) return "message";
        return "terminal";
    }

    // A cursor-selection list, told without any tag (measured on the real
    // host, 2026-12-29/30). The cursor rests on column 0 of the selected
    // item, and one of two things holds:
    //   - the status bar offers Enter ("Enter", "Enter-Selec Clear"): the app
    //     only says so where Enter picks a row;
    //   - every item is painted indented (" 000001 01/01/26").
    // A message is prose from column 0 with an empty status bar.
    function isListScreen(rows, cursor) {
        if (!headerInfo(rows).isTitle) return false;
        var cRow = cursor && cursor.length ? Number(cursor[0]) : -1;
        if (Number(cursor && cursor[1]) !== 0 || cRow < BODY_FIRST || cRow > BODY_LAST ||
            !String(rows[cRow] || "").trim()) return false;
        if (/^(ZZ)?(enter|intro)\b/i.test(String(rows[FOOTER_ROW] || "").trim())) return true;
        for (var r = BODY_FIRST; r <= BODY_LAST; r++) {
            var text = String(rows[r] || "");
            if (text.trim() && !/^ +\S/.test(text)) return false;
        }
        return true;
    }

    // A row that holds ONLY <dato> fields. Prose that merely contains
    // brackets ("Stock <0> insuficiente", "Pulse <ENTER>") is still a message.
    function hasDataField(rows, from, to) {
        for (var r = from; r <= to; r++) {
            if (/^\s*(<[^<>]*>\s*)+$/.test(rowText(rows, r))) return true;
        }
        return false;
    }

    // menu.xml navigation screens: at least two numbered rows ("1 Entradas",
    // "9 Salir") and no editable fields (hasFields already returned false).
    // The title row and blanks are allowed around them.
    function isMenuScreen(rows) {
        var menuRows = 0;
        for (var r = 0; r < rows.length; r++) {
            var text = String(rows[r] || "").trim();
            if (!text || /^[-=_*]{4,}$/.test(text)) continue;
            if (MENU_ROW_RE.test(text)) menuRows++;
        }
        return menuRows >= 2;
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
        return NUMERIC_LABEL.test(label || "") && !NUMERIC_EXCLUDE.test(label || "");
    }

    // F1 — soft-keyboard hints per field. Three signals, in priority order:
    //   1. the TEMPLATE VALUE shape: "  /  /    " is a date (dd/mm/aaaa) —
    //      numeric keyboard, "/" separators typed by the operator;
    //   2. the LABEL: fecha/caducidad/expedición → numeric; lote → uppercase
    //      alphanumeric (lot codes are printed in caps);
    //   3. fall back to the generic numeric-label table (isNumericLabel).
    // Returns {inputMode, autocapitalize, placeholder} or {} when no hint.
    function fieldKeyboard(token, label) {
        var value = (token && token.value) || "";
        var hint = {};
        if (DATE_VALUE_RE.test(value) || (label && DATE_LABEL_RE.test(label))) {
            hint.inputMode = "numeric";
            hint.placeholder = "dd/mm/aaaa";
            return hint;
        }
        if (label && LOT_LABEL_RE.test(label)) {
            hint.autocapitalize = "characters";
            return hint;
        }
        if (label && isNumericLabel(label)) {
            hint.inputMode = "numeric";
            return hint;
        }
        return hint;
    }

    // ------------------------------------------------------------------ fields
    // A pair is a continuation value when its field is a <dato> that borrowed
    // a "pair" label — "Referencia[13]" with bare "<name>" rows below. Such
    // rows stack under the labeled pair instead of standing alone.
    function isContinuation(pair) {
        return pair.field.type === "data" && pair.inherited && pair.borrowKind === "pair";
    }

    // S/N confirmation: one character, S or N. Rendered as two buttons that
    // send the letter straight to the host — no keyboard, no ambiguity.
    // The host writes it at ITS cursor, so they work only while the cursor is
    // on this field; anywhere else "S" would land in another field.
    function createSNControl(pair, rowIndex, ctx) {
        var box = el("div", "m-sn");
        box.setAttribute("role", "group");
        box.setAttribute("aria-label", pair.label || "Confirmar");
        var here = cursorOn(pair.field, rowIndex, ctx);
        box.classList.toggle("is-active", here);
        ["S", "N"].forEach(function (letter) {
            var button = el("button", "m-sn-btn", letter);
            button.type = "button";
            button.classList.add(letter === "S" ? "is-yes" : "is-no");
            if (!here) {
                button.disabled = true;
                button.dataset.offCursor = ""; // reconnecting must not enable it
                button.title = "Avanza con Aceptar hasta este campo";
            }
            button.addEventListener("click", function () {
                ctx.send({ type: "text", text: letter, row: rowIndex, col: pair.field.start, submit: true });
            });
            box.appendChild(button);
        });
        return box;
    }

    // What to send for a submitted field. The host keeps its own copy of the
    // field and appends typed chars after it (log 2026-12-17: prefilled 000050
    // + resent 000050 = "Pedido no existe"), so send only what the user added.
    function submitMessage(value, hostValue) {
        var host = hostValue || "";
        if (value === host) return { type: "key", name: "ENTER" };
        // shortcut: an edited/replaced prefilled value is still sent whole (host appends it); add erase-first once host editing keys are verified.
        return { type: "text", text: value.indexOf(host) === 0 ? value.slice(host.length) : value, submit: true };
    }

    // Accessible name of a field: its label plus the range sub-label ("Zona H").
    function fieldName(label, sub) {
        return [label, sub].filter(Boolean).join(" ");
    }

    // Is the host cursor on this field?
    function cursorOn(token, rowIndex, ctx) {
        return ctx.cursorRow === rowIndex && ctx.cursorCol >= token.start - 1 &&
            ctx.cursorCol <= token.start + token.width;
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
        // A2: every field has an accessible name and an id its <label> points to.
        field.id = "f" + rowIndex + "_" + token.start;
        field.setAttribute("aria-label", label || "Campo fila " + (rowIndex + 1));
        // F1 — contextual soft keyboard: date shape / date or lot label →
        // numeric or uppercase keyboard; placeholder shows the expected shape.
        // The numeric hints obey the "Teclado numérico" setting; the date
        // placeholder and lot capitalization always apply (they are hints,
        // not keyboard takeover).
        var kb = fieldKeyboard(token, label);
        if (kb.inputMode && ctx.numericKeyboard !== false) field.inputMode = kb.inputMode;
        if (kb.autocapitalize) field.setAttribute("autocapitalize", kb.autocapitalize);
        // Placeholder only when empty: prefilled date fields carry the shape
        // ("  /  /") as their value, so the hint would never be visible.
        if (kb.placeholder && !field.value) field.setAttribute("placeholder", kb.placeholder);
        if (cursorOn(token, rowIndex, ctx)) field.classList.add("is-active");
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
        // A label borrowed from a standalone "Codigo:" line IS the field's
        // label; a label borrowed from the previous pair is a continuation
        // (Proveedor code + name) shown as a secondary value instead.
        var standalone = pair.inherited && pair.borrowKind === "standalone";
        // Show the label when the pair has its own, or when it was borrowed
        // from a standalone "Codigo:" line (continuations hide it instead).
        var showLabel = pair.label && (!pair.inherited || standalone);
        var isSN = pair.field.type === "input" && pair.field.width <= 2 &&
            SN_LABEL_RE.test(pair.label || "");
        // A2: a real <label for> on editable pairs — tapping it focuses the field.
        var lab = showLabel ? el(pair.field.type === "input" && !isSN ? "label" : "span", "m-label", pair.label) : null;
        if (lab) box.appendChild(lab);
        if (pair.sub) box.appendChild(el("span", "m-sub", pair.sub));
        var line = el("div", "m-pair-line");
        if (pair.field.type === "data") {
            if (pair.inherited && !standalone) {
                // Continuation row (the bare "<name>" under "Proveedor <code>"):
                // stacked under the labeled value, without repeating the label.
                line.appendChild(valueEl("m-value m-value-cont", pair.field.value));
                box.classList.add("is-data", "is-continuation");
            } else {
                line.appendChild(valueEl("m-value", pair.field.value));
                box.classList.add("is-data");
            }
        } else if (isSN) {
            line.appendChild(createSNControl(pair, rowIndex, ctx));
        } else {
            var input = createInput(pair.field, rowIndex, fieldName(pair.label, pair.sub), ctx);
            if (lab) lab.htmlFor = input.id;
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
        // ONE TEMPLATE ROW = label beside its field(s): a pair with its own
        // label lays out inline (label + field side by side, like the host).
        // Stacked pairs are only the exceptions: continuation values and
        // label-less record cells.
        if (showLabel) box.classList.add("is-inline");
        box.style.flexGrow = String(Math.max(4, pair.field.width));
        return box;
    }

    // A multi-row continuation group: "Referencia[13]" followed by several
    // bare <dato> rows. Instead of one "—" pair per row, the group renders
    // as a single card row: the labeled input on the left, its values stacked
    // on the right (empty rows stay as "—" to keep the layout stable when
    // the host fills them in).
    function createGroupRow(group, rowIndex, ctx) {
        var row = el("div", "m-row m-group-row");
        row.dataset.row = String(rowIndex);
        var head = null; // the labeled field that heads the group
        var conts = [];
        group.forEach(function (pair) {
            if (!head && pair.field.type === "input") head = pair;
            else conts.push(pair);
        });
        if (!head) head = group[0];
        var box = el("div", "m-pair" + (head.label ? "" : " is-bare"));
        if (head.label) box.appendChild(el("span", "m-label", head.label));
        var line = el("div", "m-pair-line");
        var input = createInput(head.field, rowIndex, head.label, ctx);
        line.appendChild(input);
        if (ctx.onScan) {
            var scan = el("button", "m-scan-btn");
            scan.type = "button";
            scan.title = "Escanear con la cámara";
            scan.setAttribute("aria-label", "Escanear " + (head.label || "código"));
            scan.innerHTML = ICON_SCAN;
            scan.addEventListener("click", function () { ctx.onScan(input); });
            line.appendChild(scan);
        }
        box.appendChild(line);
        row.appendChild(box);
        var values = el("div", "m-group-values");
        conts.forEach(function (pair) {
            values.appendChild(valueEl("m-value m-value-cont", pair.field.value));
        });
        row.appendChild(values);
        return row;
    }

    // A run of bare <dato> rows with no labeled field above (s_saleje rows
    // 3-5): render as one value block instead of separate "—" rows.
    function createBareGroup(conts, rowIndex) {
        var row = el("div", "m-row m-bare-group");
        row.dataset.row = String(rowIndex);
        var values = el("div", "m-group-values");
        conts.forEach(function (pair) {
            values.appendChild(valueEl("m-value m-value-cont", pair.field.value));
        });
        row.appendChild(values);
        return row;
    }

    // One cell of a label-less record row ("   :<dato>[input]" in s_entlin):
    // the host prints no caption, so the value and the input sit side by
    // side with their own width, as the terminal lays them out.
    function createRecordCell(pair, rowIndex, ctx) {
        var box = el("div", "m-pair m-record-cell");
        if (pair.field.type === "data") {
            box.appendChild(valueEl("m-value", pair.field.value));
            box.classList.add("is-data");
        } else {
            var input = createInput(pair.field, rowIndex, "", ctx);
            box.appendChild(input);
            if (ctx.onScan) {
                var scan = el("button", "m-scan-btn");
                scan.type = "button";
                scan.title = "Escanear con la cámara";
                scan.setAttribute("aria-label", "Escanear código");
                scan.innerHTML = ICON_SCAN;
                scan.addEventListener("click", function () { ctx.onScan(input); });
                box.appendChild(scan);
            }
        }
        box.style.flexGrow = String(Math.max(4, pair.field.width));
        return box;
    }

    // A text row without fields: "Clave: valor" becomes a key/value line.
    function createInfoLine(text, ctx) {
        var trimmed = text.trim();
        // Menu rows ("1.- Codigo EAN", "2.- Dif. Inventario") become tappable
        // options: a tap sends the option's number, the same as typing it in
        // the "Opcion: [ ]" field. Host keeps the selection; no local state.
        // The leading number is optional-prefix ("1.-", "1)", "1 "): split it
        // off the label instead of leaving the separator inside the text.
        var opt = /^(\d{1,2})\s*[-.)]*\s*(.+)$/.exec(trimmed);
        if (!opt) {
            // Reversed option rows ("Cubeta - 1" in s_config): text first,
            // option number last. Same tap contract — send the number.
            var rev = /^(.+?)\s*[-–]\s*(\d{1,2})$/.exec(trimmed);
            if (rev) opt = [null, rev[2], rev[1]];
        }
        if (opt) {
            var btn = el("button", "m-tile m-option");
            btn.type = "button";
            btn.appendChild(el("span", "m-tile-key", opt[1]));
            btn.appendChild(el("span", "m-tile-label", opt[2].trim()));
            btn.addEventListener("click", function () {
                this.parentNode && this.parentNode.removeChild(this);
                ctx.send({ type: "text", text: opt[1], submit: true });
            });
            return btn;
        }
        var kv = /^([^:]{1,20}):\s*(\S.*)$/.exec(trimmed);
        if (kv) {
            var line = el("div", "m-kv");
            line.appendChild(el("span", "m-kv-key", kv[1].trim()));
            line.appendChild(el("span", "m-kv-val", kv[2].trim()));
            return line;
        }
        return el("p", "m-text", trimmed);
    }

    // Range grids ("Desde:Al<   >Ps<  > Es< >" + "Tr<   > El<  > Pr< >",
    // s_invent_info): readonly <dato> cells labelled by the short prefixes
    // Al/Ps/Es/Tr/El/Pr. Rendered as a grid of cells keeping the terminal
    // proportions — never one "—" pair per cell. The block title and the
    // first cell prefix can share a token ("Desde:Al"), so split on ":".
    var RANGE_TITLE_RE = /^(desde|hasta)$/i;
    var RANGE_CELL_RE = /^(al|ps|es|tr|el|pr)$/i;

    function rangeTextParts(value) {
        // "Desde:Al" -> ["Desde", "Al"]; "Ps" -> ["Ps"]; " Es" -> ["Es"].
        return (value || "").trim().split(":").map(function (p) { return p.trim(); }).filter(Boolean);
    }

    function isRangeRow(tokens) {
        if (!tokens.length) return false;
        var datas = tokens.filter(function (t) { return t.type === "data"; });
        if (datas.length < 2) return false;
        // A real range row carries at least one title or cell token
        // ("Desde:", "Al", "Ps", "Es", "Tr", "El", "Pr"). Rows of bare
        // <dato> pairs ("       <   > <          >" in s_envsub) are NOT
        // ranges — they are value pairs that render as record rows.
        var hasRangeToken = tokens.some(function (t) {
            if (t.type === "data") return false;
            return rangeTextParts(t.value).some(function (p) {
                return RANGE_TITLE_RE.test(p) || RANGE_CELL_RE.test(p);
            });
        });
        if (!hasRangeToken) return false;
        return tokens.every(function (t) {
            if (t.type === "data") return true;
            // Trailing padding to 40 columns is an empty text token, not a label.
            var parts = rangeTextParts(t.value);
            if (!parts.length) return true;
            return parts.every(function (p) {
                return RANGE_TITLE_RE.test(p) || RANGE_CELL_RE.test(p);
            });
        });
    }

    function createRangeBlock(tokens) {
        var block = el("div", "m-range");
        var wrap = el("div", "m-range-block");
        var title = "";
        var cellLabel = "";
        tokens.forEach(function (t) {
            var text = (t.value || "").trim();
            if (t.type === "data") {
                var cell = el("div", "m-range-cell");
                if (cellLabel) cell.appendChild(el("span", "m-range-label", cellLabel));
                cell.appendChild(el("span", "m-range-value", t.value.trim() || "·"));
                wrap.appendChild(cell);
                cellLabel = "";
            } else {
                rangeTextParts(text).forEach(function (p) {
                    if (RANGE_TITLE_RE.test(p)) title = p;
                    else cellLabel = p;
                });
            }
        });
        if (title) {
            block.dataset.range = title.toLowerCase();
            var head = el("div", "m-range-title", title);
            block.appendChild(head);
        }
        block.appendChild(wrap);
        return block;
    }

    function renderForm(body, rows, ctx) {
        var card = el("section", "m-card m-form");
        // Label borrowing: an unlabeled field ("[...] / <...>") takes the
        // label of the previous text row. Two shapes exist in WMB layouts:
        //   "Codigo:" on its own line, field on the next row  → standalone:
        //     the label IS the field's label ("Login operario" + input)
        //   "Referencia[13]" + bare "<dato>" rows below      → pair:
        //     continuation values stacked in ONE group row
        // A separator or plain-text row resets the chain.
        var borrow = "";
        var borrowKind = "";
        var group = []; // pending continuation group: labeled field + <dato> rows

        function flushGroup() {
            if (!group.length) return;
            var inputs = group.filter(function (p) { return p.field.type === "input"; });
            var head = inputs[0];
            var conts = group.filter(function (p) { return p.field.type === "data"; });
            // ONE TEMPLATE ROW → ONE DISPLAY ROW, always. A buffered group
            // with no continuation values and a single input is just a plain
            // labeled row ("Numero  [     ]"): render it directly instead of
            // the group fallback (which invented its own row indices).
            if (!conts.length && inputs.length === 1) {
                var row = el("div", "m-row");
                row.dataset.row = String(Number(head.field.row || 0));
                row.appendChild(createPair(head, Number(head.field.row || 0), ctx));
                card.appendChild(row);
                group = [];
                return;
            }
            if (head && (conts.length || inputs.length > 1)) {
                // Labeled field + extra fields/values → ONE row. A row can
                // hold SEVERAL inputs ("Envase [   ]-[          ]" in
                // s_envint: tipo + envase, "Zona D[ ] / H[ ]" in s_invent).
                // Every input renders on the same line; only bare <dato>
                // pairs stack as continuation values. Widths follow the
                // template: each input grows in proportion to its columns
                // (CSS --w), the row never wraps and the card never
                // overflows (min-width:0 everywhere).
                var grp = el("div", "m-row m-group-row");
                grp.dataset.row = String(Number(head.field.row || 0));
                var glab = head.label ? el("label", "m-label", head.label) : null;
                if (glab) grp.appendChild(glab);
                if (head.sub) grp.appendChild(el("span", "m-sub", head.sub));
                var gline = el("div", "m-pair-line m-group-line");
                gline.style.setProperty("--w", String(head.field.width));
                var ginput = createInput(head.field, Number(head.field.row || 0), fieldName(head.label, head.sub), ctx);
                if (glab) glab.htmlFor = ginput.id;
                gline.appendChild(ginput);
                inputs.slice(1).forEach(function (pair) {
                    // Sibling input on the same row ("H[   ]", "-[      ]"):
                    // sub-label + input inline, width from the template.
                    var sib = el("span", "m-pair-line m-pair-line-sib");
                    sib.style.setProperty("--w", String(pair.field.width));
                    if (pair.sub) sib.appendChild(el("span", "m-sub", pair.sub));
                    sib.appendChild(createInput(pair.field, Number(head.field.row || 0), fieldName(pair.label || head.label, pair.sub), ctx));
                    gline.appendChild(sib);
                });
                grp.appendChild(gline);
                if (conts.length) {
                    var gvals = el("div", "m-group-values");
                    conts.forEach(function (pair) {
                        gvals.appendChild(valueEl("m-value m-value-cont", pair.field.value));
                    });
                    grp.appendChild(gvals);
                }
                card.appendChild(grp);
            } else if (conts.length) {
                // Bare <dato> run without a labeled field: one value block.
                card.appendChild(createBareGroup(conts, Number(conts[0].field.row || 0)));
            } else {
                group.forEach(function (pair, i) {
                    var r = el("div", "m-row");
                    r.dataset.row = String(Number(pair.field.row || i));
                    r.appendChild(createPair(pair, Number(pair.field.row || i), ctx));
                    card.appendChild(r);
                });
            }
            group = [];
        }

        // A run of bare continuation rows ("Referencia[13]" + "<desc>" +
        // "<ubic>"): the first row is the labeled field, the rest stack as
        // its values. The group opens on the labeled row and grows while
        // continuation rows follow; a new labeled row closes it.
        // A <dato> is a continuation value when it borrowed its label from
        // the previous row (pair or standalone). A <dato> with its OWN label
        // ("Articulo SGA:" + "<valor>" in s_articulos) is a standalone row,
        // not a continuation — it renders as its own labeled row.
        function isBareCont(p) {
            return p.field.type === "data" && p.inherited;
        }

        // modern2: prefix-less screens put content on row 0 too (e.g. the
        // order number of s_entsel.v1 sits on the very first row).
        for (var r = ctx.bodyFirst; r <= BODY_LAST; r++) {
            var line = rowText(rows, r);
            var trimmed = line.trim();
            if (!trimmed) continue;
            if (/^[-=_*]{4,}$/.test(trimmed)) {
                flushGroup();
                card.appendChild(el("hr", "m-sep"));
                borrow = ""; borrowKind = ""; // separator resets the label chain
                continue;
            }
            // "<ENTER>-Mas..." is the pager of an option list, not a <dato>:
            // a button that sends ENTER.
            var pager = /^<\s*(?:ENTER|INTRO)\s*>\s*-?\s*(.*)$/i.exec(trimmed);
            if (pager) {
                flushGroup();
                var more = el("button", "m-btn m-pager", pager[1] || "Mas...");
                more.type = "button";
                more.addEventListener("click", sendFn(ctx, { type: "key", name: "ENTER" }));
                card.appendChild(more);
                borrow = ""; borrowKind = "";
                continue;
            }
            var lineTokens = tokenize(line);
            var pairs = pairRow(lineTokens, borrow, borrowKind);
            // Range grid rows (readonly Al/Ps/Es cells) bypass pairs entirely.
            if (isRangeRow(lineTokens)) {
                flushGroup();
                card.appendChild(createRangeBlock(lineTokens));
                borrow = ""; borrowKind = "";
                continue;
            }
            if (!pairs.length) {
                flushGroup();
                // "Codigo:" / "Login operario :" — a short line ending in a
                // colon labels the next field row instead of standing alone.
                if (/:\s*$/.test(trimmed) && trimmed.length <= 30) {
                    borrow = cleanLabel(trimmed);
                    borrowKind = "standalone";
                    continue;
                }
                card.appendChild(createInfoLine(line, ctx));
                borrow = ""; borrowKind = "";
                continue;
            }
            // A labeled field row starts a continuation group; bare <dato>
            // rows that follow join it instead of rendering lone "—" pairs.
            var headInput = pairs.filter(function (p) { return p.field.type === "input" && !p.inherited; })[0];
            var hasOwnText = pairs.some(function (p) { return !p.inherited && cleanLabel(p.label); });
            // Label-less field pairs ("   :<dato>[input]" in s_entlin): the
            // host prints no caption, so value + input sit side by side in
            // ONE row. These rows never join a continuation group, and an
            // already-open group must NOT swallow their data cells (that
            // turned the group's input into a phantom "—" row).
            var allUnlabeled = pairs.every(function (p) {
                return !p.label && !p.sub && !p.suffix;
            });
            // Label-less rows are not group heads: they never join a
            // continuation group either, they render as record rows.
            var isRecordRow = allUnlabeled &&
                pairs.some(function (p) { return p.field.type === "input"; });
            // A standalone caption ("Codigo:") can label EITHER an input
            // (s_usuari: "Login operario:" + "[input]" — the bare <dato>
            // rows below are that input's continuation values and stack)
            // OR a read-only <dato> (s_articulos: "Articulo SGA:" + "<valor>"
            // — that <dato> IS its own labeled row, not a continuation).
            // Only the data-field case opts out of bare-cont stacking.
            var hasStandaloneLabel = pairs.some(function (p) {
                return p.borrowKind === "standalone" && cleanLabel(p.label) &&
                    p.field.type === "data";
            });
            if (isRecordRow) {
                var hasOwnInput = pairs.some(function (p) {
                    return p.field.type === "input" && !p.inherited;
                });
                if (hasOwnInput) flushGroup();
                var reg = el("div", "m-row m-record");
                reg.dataset.row = String(r);
                pairs.forEach(function (pair) {
                    reg.appendChild(createRecordCell(pair, r, ctx));
                });
                card.appendChild(reg);
            } else if (headInput && !group.length) {
                flushGroup();
                group = pairs.slice(); // buffered until the continuation run ends
                // Every pair of the group carries its real row (flushGroup
                // reads field.row off the head pair for dataset.row).
                group.forEach(function (p) { p.field.row = r; });
            } else if (!hasStandaloneLabel && pairs.every(isBareCont)) {
                // Continuation row: merge into the open group (or start a
                // bare group when no labeled field precedes it).
                if (!group.length) group = [];
                pairs.forEach(function (p) { group.push(p); });
                continue;
            } else {
                flushGroup();
                var row = el("div", "m-row");
                row.dataset.row = String(r);
                pairs.forEach(function (pair) { row.appendChild(createPair(pair, r, ctx)); });
                card.appendChild(row);
            }
            // A row with its own text labels resets the borrow chain.
            if (hasOwnText) {
                var labeled = pairs.filter(function (p) { return cleanLabel(p.label); });
                borrow = labeled.length ? cleanLabel(labeled[labeled.length - 1].label) : "";
                borrowKind = borrow ? "pair" : "";
            } else if (pairs.some(function (p) {
                // An input that consumed an inherited standalone label
                // ("Login operario:" + "[input]" in s_usuari) has USED that
                // caption: the bare <dato> rows below are its continuation
                // values, so the borrow chain downgrades to "pair" for them.
                return p.field.type === "input" && p.inherited &&
                    p.borrowKind === "standalone" && cleanLabel(p.label);
            })) {
                borrowKind = "pair";
            }
            // else: keep borrow alive for the next row
        }
        flushGroup();
        body.appendChild(card);
    }

    // ------------------------------------------------------------------ menus
    // menu.xml navigation screens: one tile per numbered row ("1 Entradas",
    // "9 Salir"); a tap sends the option's number key, same as typing it.
    // Touch-first: tiles are large buttons; the key hint is visual only.
    function renderMenu(body, rows, ctx) {
        var grid = el("nav", "m-menu");
        grid.setAttribute("aria-label", "Opciones");
        // Menu rows live in the body (rows 0..10). The host may repeat the
        // exit hint on the footer row (row 11) — stop before it to avoid a
        // duplicate tile.
        var last = Math.min(BODY_LAST, rows.length - 1);
        for (var i = 0; i <= last; i++) {
            var text = rowText(rows, i).trim();
            if (!text || /^[-=_*]{4,}$/.test(text)) continue;
            var m = MENU_ROW_RE.exec(text);
            if (!m) continue; // title row or non-option text: skip
            var tile = el("button", "m-tile");
            tile.type = "button";
            tile.appendChild(el("span", "m-tile-key", m[1]));
            tile.appendChild(el("span", "m-tile-label", m[2].trim()));
            tile.addEventListener("click", sendFn(ctx, { type: "text", text: m[1], submit: true }));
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
    // target/selected are positions in the rendered list (not screen rows): a
    // blank or footer row between two items must not count as an arrow.
    function listTap(target, selected, ctx) {
        return function () {
            // Host cursor is not on any item: we cannot know which one ENTER
            // would open, so a tap sends nothing (the arrow keys still work).
            if (selected < 0) return;
            if (target === selected) {
                ctx.send({ type: "key", name: "ENTER" });
                return;
            }
            var name = target > selected ? "DOWN" : "UP";
            for (var i = Math.abs(target - selected); i > 0; i--) ctx.send({ type: "key", name: name });
        };
    }

    // Footer of a list. Rows 1-10 are ALWAYS list rows (host convention: the
    // footer lives on row 11), so an item is never dropped. From row 11 on, a
    // row is footer only when it STARTS as one: a host message (@/#) or a key
    // hint with a worded label ("F3-Salir"). "F1-02-03 12 UD" or "PALET ESC 4"
    // stay list rows.
    function isListFooterRow(rowIndex, text) {
        text = String(text || "");
        // Row 11 IS the app's status bar, whatever it says: in production an
        // operator name or an error arrives there with no marker at all.
        if (rowIndex === FOOTER_ROW) return true;
        return rowIndex > FOOTER_ROW && /^\s*([@#]|(F[1-8]|ESC)\s*-\s*[A-Za-z\u00C0-\u017F])/i.test(text);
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
        list.setAttribute("role", "group"); // A6: buttons inside, not options
        list.setAttribute("aria-label", "Opciones");
        var cursorRow = cursor && cursor.length > 0 ? Number(cursor[0]) : -1;
        // Lists may run past the default 10-row body when the host fills the
        // screen: render every populated row so long lists scroll, not truncate.
        var last = Math.max(BODY_LAST, bodyLast(rows, false));
        var items = [];
        for (var r = BODY_FIRST; r <= last; r++) {
            var text = rowText(rows, r);
            if (!text.trim() || isListFooterRow(r, text)) continue; // key hints go to the footer
            items.push({ row: r, text: text.replace(/\s+$/, "") });
        }
        var selected = -1;
        items.forEach(function (item, i) { if (item.row === cursorRow) selected = i; });
        items.forEach(function (item, i) {
            list.appendChild(listRow(item.text, i === selected, listTap(i, selected, ctx)));
        });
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
        list.setAttribute("role", "group"); // A6: buttons inside, not options
        list.setAttribute("aria-label", "Opciones");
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

    // Host dialog (info / error / warning): a title and a few rows of wrapped
    // prose, no fields. The quick-key bar closes it (Aceptar / Volver).
    function renderMessage(body, rows, header, ctx) {
        var lines = [];
        for (var r = BODY_FIRST; r <= BODY_LAST; r++) {
            var text = rowText(rows, r).trim();
            if (text) lines.push(text);
        }
        var isError = header.tag === "ME" || /error/i.test(header.title);
        var card = el("section", "m-card m-dialog" + (isError ? " is-error" : ""));
        card.setAttribute("role", isError ? "alert" : "status");
        card.appendChild(el("p", "m-dialog-text", lines.join(" ")));
        var ok = el("button", "m-btn m-btn-primary", "Aceptar");
        ok.type = "button";
        ok.addEventListener("click", sendFn(ctx, { type: "key", name: "ENTER" }));
        card.appendChild(ok);
        body.appendChild(card);
    }

    // ------------------------------------------------------------------ footer
    // Row 11 is the app's status bar. What it holds, in both formats:
    //   test env (TrfVelocity on)   production (off)
    //   "ZZ1Buscar 2Listado"        "F1-Buscar F2-Listado"     -> keys
    //   "ZZEsc-Salir" / "ZZEnter"   "Esc-Salir" / "Enter"      -> keys / none
    //   "#texto"                    "texto"                    -> error
    //   "@texto"                    "texto"                    -> info
    //   "ZZoperario1"               "operario1"                -> status
    // Without the markers an error cannot be told from a status text: it is
    // shown as plain text either way.
    function parseFooter(text) {
        var t = String(text || "").trim();
        var tagged = /^ZZ/.test(t);
        if (tagged) t = t.slice(2).trim();
        if (!t || /^(enter|intro)$/i.test(t)) return { kind: "none", text: "", actions: [] };
        if (t.charAt(0) === "#") return { kind: "error", text: t.slice(1).trim(), actions: [] };
        if (t.charAt(0) === "@") return { kind: "info", text: t.slice(1).trim(), actions: [] };
        // "ZZ" footers drop the F and the dash of each key: "1Buscar" is F1-Buscar.
        if (tagged) t = t.replace(/(^|\s)([1-8])(?=[A-Za-z\u00C0-\u017F])/g, "$1F$2-");
        // Key hints START with a key and a worded label ("F1-Buscar ..."). A
        // sentence that merely mentions one ("Ubicacion F2-01 llena") is text.
        var actions = /^(F[1-8]|ESC|ENTER|INTRO)\s*[-.,]?\s*[A-Za-z\u00C0-\u017F]/i.test(t) ? parseFooterActions(t) : [];
        if (actions.length) return { kind: "keys", text: t, actions: actions };
        return { kind: "status", text: t, actions: [] };
    }

    // Footer row: "@"/"#" marks a host message (never parsed for keys, so a
    // digit inside "Ubicacion 3 no existe" does not become an F3 button).
    // Otherwise "F1-Todas ESC-Salir" style blocks become action buttons; a
    // footer with no recognisable action is shown as plain text.
    function parseFooterActions(text) {
        // The key is what the host shows ("F3", "ESC"); the separator after it
        // may be -, ., , or nothing. Comparing against the raw match matters
        // because "F3".length != "F3-".length once the key is uppercased.
        var re = /\b(F[1-8]|ESC)\s*(-|\.|,)?/gi;
        var matches = [];
        var match;
        while ((match = re.exec(text)) !== null) {
            matches.push({ index: match.index, key: match[1].toUpperCase() });
        }
        var actions = [];
        matches.forEach(function (item, index) {
            var next = matches[index + 1];
            var block = text.slice(item.index, next ? next.index : text.length);
            // Drop the key itself plus its separator, whatever the separator was.
            var description = block.replace(/^(?:F[1-8]|ESC)\s*(?:-|\.|,)?\s*/i, "").trim();
            if (!description) return;
            actions.push({ key: item.key === "ESC" ? "ESC" : "F" + item.key.replace(/\D/g, ""), label: description });
        });
        return actions;
    }

    function renderFooter(footerEl, messageEl, text, ctx) {
        var parsed = parseFooter(text);
        if (parsed.kind === "none") return;
        if (parsed.kind === "error" || parsed.kind === "info") {
            // The app marks errors with "#" and notices with "@" (StatusBar).
            var kind = parsed.kind;
            messageEl.textContent = parsed.text;
            messageEl.hidden = !messageEl.textContent;
            // C2 — host errors (@) also double-encode the field state: the
            // message banner turns danger-red (already) and every editable
            // input gets a red 3px border until the next clean snapshot, so
            // the error is visible even when the operator looks away from
            // the banner.
            messageEl.classList.toggle("is-error-msg", kind === "error");
            messageEl.classList.toggle("is-info", kind !== "error");
            if (ctx && ctx.root) {
                ctx.root.querySelectorAll("input.m-input").forEach(function (f) {
                    f.classList.toggle("is-error-field", kind === "error");
                });
            }
            return;
        }
        if (parsed.kind === "status") {
            // Neutral text of the status bar (operator, printer): a quiet line.
            messageEl.textContent = parsed.text;
            messageEl.classList.add("is-info", "is-status");
            messageEl.hidden = false;
            return;
        }
        parsed.actions.forEach(function (a) {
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
     * Returns the screen kind ("form", "menu", "list", "message", "pointer",
     * "prompt", "terminal") or false when it fell back to raw text.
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
            cursorCol: Number(cursor[1]),
            root: root // C2: footer error state marks the inputs of this screen
        };
        try {
            var kind = classify(rows, cursor);
            var header = headerInfo(rows);
            ctx.bodyFirst = header.isTitle ? BODY_FIRST : 0; // the title bar is not body
            if (options.titleEl) options.titleEl.textContent = header.title || "Terminal RF";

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
            else if (kind === "message") renderMessage(body, rows, header, ctx);
            else renderForm(body, rows, ctx);

            // Attach the body BEFORE rendering the footer: C2 marks the
            // screen's inputs from ctx.root when the host paints an error,
            // and that query needs the inputs to be in the tree already.
            root.appendChild(body);

            // Prefix-less screens have no footer convention, but the host
            // still paints key hints below row 10 ("F1-Todas ESC-Salir"):
            // render any text-only row there as a message/action line.
            var last = lastRow(rows);
            for (var f = BODY_LAST + 1; f <= last; f++) {
                var ftext = rowText(rows, f).trim();
                if (kind === "list" && !isListFooterRow(f, ftext)) continue; // a list row, already rendered
                if (ftext && !/[\\[<]/.test(ftext)) renderFooter(footer, message, ftext, ctx);
            }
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
        parseFooter: parseFooter,
        headerInfo: headerInfo,
        isNumericLabel: isNumericLabel,
        fieldKeyboard: fieldKeyboard,
        submitMessage: submitMessage,
        ICON_SCAN: ICON_SCAN
    };
})(typeof window !== "undefined" ? window : globalThis);
