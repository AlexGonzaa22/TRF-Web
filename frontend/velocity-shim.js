/*
 * Browser shim for the Velocity (Wavelink) screen API.
 *
 * Implements the subset of the API used by velocity_table_pares.js:
 *   screen.getTextAt / createHeader / createDataLabel / createField /
 *   createButton / createMenuItem / createFooter / createTable /
 *   createSpanGroup / createEmpty / add
 * plus the Velocity globals: WLEvent, Keyboard, ModernScreen.
 *
 * RF.send / RF.sendCommand (bottom of file) is the transport to the bridge.
 */
(function (global) {
    "use strict";

    var pendingFocus = null;
    // AC4 send gate: closed by default (fail-safe) so nothing reaches the host
    // until app.js opens it on the connected state. app.js flips it via RF.sendGate.
    var gateActive = false;

    function makeEl(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined && text !== null) e.textContent = text;
        return e;
    }

    // Velocity {hex:XXXX} encodes one character per 4 hex digits (001B = ESC).
    // The bridge's "raw" message takes bytes, so each character becomes one
    // byte; anything above 0xFF cannot be sent on this 8-bit link and becomes "?".
    // A string that is not a multiple of 4 digits is taken as plain bytes.
    function velocityHexToBytes(hex) {
        if (hex.length % 4 !== 0) return hex.length % 2 === 0 ? hex : "0" + hex;
        var out = "";
        for (var i = 0; i < hex.length; i += 4) {
            var code = parseInt(hex.substr(i, 4), 16);
            out += (code > 0xFF ? 0x3F : code).toString(16).padStart(2, "0");
        }
        return out;
    }

    class Component {
        constructor(tag, cls, text) {
            this.el = makeEl(tag, cls, text);
            this._command = null;
        }
        fontFamily(f) { this.el.style.fontFamily = f; return this; }
        fontSize(n) { this.el.style.fontSize = "calc(" + n + "px * var(--rf-scale, 1))"; return this; }
        backgroundColor(r, g, b, a) {
            this.el.style.backgroundColor =
                "rgba(" + r + "," + g + "," + b + "," + (a / 255) + ")";
            return this;
        }
        alignLeft() { this.el.style.textAlign = "left"; return this; }
        alignRight() { this.el.style.textAlign = "right"; return this; }
        alignCenter() { this.el.style.textAlign = "center"; return this; }
        get width() { return this.el.style.width; }
        set width(v) { this.el.style.width = v; }
        get command() { return this._command; }
        set command(cmd) {
            this._command = cmd;
            if (typeof cmd === "string" && cmd.indexOf("{focus:") === 0) {
                this.el.readOnly = false;
                if (!pendingFocus) pendingFocus = this;
            }
        }
    }

    class Container extends Component {
        add(c) { if (c && c.el) this.el.appendChild(c.el); }
    }

    class DataLabel extends Component {
        constructor(row, col, text) {
            super("span", "rf-label", text);
            this.row = row;
            this.col = col;
        }
    }

    class Field extends Component {
        constructor(row, col, len) {
            super("input", "rf-field");
            var width = len > 0 ? len : 1;
            this.row = row;
            this.col = col;
            this.el.type = "text";
            this.el.maxLength = width;
            this.el.style.width = width + "ch";
            this.el.dataset.row = row;
            this.el.dataset.col = col;
            this.el.readOnly = true; // editable only once a {focus:...} command is set
            var field = this;
            this.el.addEventListener("keydown", function (ev) {
                if (ev.key !== "Enter") return;
                ev.preventDefault();
                // The host appends typed chars to its own copy of the field: never resend
                // the prefilled value (same rule as WebTRFParser.submitMessage in /modern).
                var host = field.el.dataset.hostValue || "", value = field.el.value;
                if (value === host) RF.send({ type: "key", name: "ENTER" });
                else RF.send({ type: "text", text: value.indexOf(host) === 0 ? value.slice(host.length) : value,
                    row: field.row, col: field.col, submit: true });
                field.el.blur();
            });
        }
    }

    class Button extends Component {
        constructor(row, col, caption, action) {
            super("button", "rf-button", caption);
            this.el.type = "button";
            this.el.addEventListener("click", function () {
                if (action) RF.sendCommand(action);
            });
        }
    }

    class MenuItem extends Component {
        constructor(row, col, caption, command) {
            super("button", "rf-menuitem", caption);
            this.el.type = "button";
            this.el.addEventListener("click", function () {
                if (command) RF.send({ type: "text", text: String(command) });
            });
        }
    }

    class Footer extends Container {
        constructor() { super("div", "rf-footer"); }
    }

    class Table extends Container {
        constructor(row, col, rows, cols) {
            super("div", "rf-table");
            var s = this.el.style;
            s.display = "grid";
            s.gridTemplateColumns = "repeat(" + Math.max(1, cols || 1) + ", minmax(0, 1fr))";
            s.gridTemplateRows = "repeat(" + Math.max(1, rows || 1) + ", auto)";
            s.alignItems = "center";
        }
        addToCell(c, r, col) {
            if (!c || !c.el) return;
            c.el.style.gridRowStart = String(r + 1);
            c.el.style.gridColumnStart = String(col + 1);
            this.el.appendChild(c.el);
        }
    }

    class SpanGroup extends Container {
        constructor() { super("div", "rf-spangroup"); }
        alignRight() { this.el.style.justifyContent = "flex-end"; return this; }
        alignLeft() { this.el.style.justifyContent = "flex-start"; return this; }
        alignCenter() { this.el.style.justifyContent = "center"; return this; }
    }

    class WebScreen {
        constructor(grid, cursor) {
            this.grid = grid || [];
            this.cursor = cursor || [0, 0];
            this.root = document.getElementById("screen");
            if (this.root) this.root.replaceChildren();
            pendingFocus = null; // never carry focus over from a previous (possibly failed) render
        }
        getTextAt(row, col, len) {
            var line = String(this.grid[row] || "");
            if (len === undefined || len === null) len = line.length;
            return line.substring(col, col + Math.max(0, len));
        }
        createHeader(row, col, text) { return new Component("div", "rf-header", text); }
        createDataLabel(row, col, text) { return new DataLabel(row, col, text); }
        createField(row, col, len) {
            var field = new Field(row, col, len);
            var text = this.getTextAt(row, col, len).replace(/\s+$/, "");
            field.el.value = text;
            field.el.dataset.hostValue = text; // RFDraft: what the host sent
            return field;
        }
        createButton(row, col, caption, action) { return new Button(row, col, caption, action); }
        createMenuItem(row, col, caption, command) { return new MenuItem(row, col, caption, command); }
        createFooter(row, col) { return new Footer(row, col); }
        createTable(row, col, rows, cols) { return new Table(row, col, rows, cols); }
        createSpanGroup() { return new SpanGroup(); }
        createEmpty() { return new Component("span", "rf-empty"); }
        add(c) { if (this.root && c && c.el) this.root.appendChild(c.el); }
    }

    global.WebScreen = WebScreen;

    var RF = {
        send: function (msg) {
            // Gate (state) AND socket-open: both must hold or the frame is dropped
            // silently — nothing on the wire, nothing queued (plan §3, AC4).
            if (gateActive && global.rfSocket && global.rfSocket.readyState === 1) {
                global.rfSocket.send(JSON.stringify(msg));
                if (global.RFOperator) global.RFOperator.noteSend();
            }
        },
        sendGate: function (active) {
            gateActive = !!active;
        },
        sendCommand: function (cmd) {
            if (!cmd) return;
            var m;
            if ((m = /^\{hex:([0-9A-Fa-f]+)\}$/.exec(cmd))) {
                RF.send({ type: "raw", data: velocityHexToBytes(m[1]) });
            } else if ((m = /^\{([A-Za-z][A-Za-z0-9]*)\}$/.exec(cmd))) {
                RF.send({ type: "key", name: m[1] });
            } else if (/^\{focus:\d+,\d+\}$/.test(cmd)) {
                // handled by the Field command setter (pendingFocus)
            } else {
                RF.send({ type: "text", text: cmd });
            }
        },
        focusAt: function (row, col) {
            var inputs = document.querySelectorAll("#screen input.rf-field");
            for (var i = 0; i < inputs.length; i++) {
                if (Number(inputs[i].dataset.row) === Number(row) &&
                    Number(inputs[i].dataset.col) === Number(col)) {
                    inputs[i].focus();
                    if (inputs[i].select) inputs[i].select();
                    return true;
                }
            }
            return false;
        },
        applyPendingFocus: function () {
            if (pendingFocus && pendingFocus.el && document.contains(pendingFocus.el)) {
                pendingFocus.el.focus();
                if (pendingFocus.el.select) pendingFocus.el.select();
            } else {
                var first = document.querySelector("#screen input.rf-field:not([readonly])");
                if (first) first.focus();
            }
            pendingFocus = null;
        }
    };
    global.RF = RF;

    global.WLEvent = {
        handlers: {},
        on: function (name, fn) {
            (this.handlers[name] = this.handlers[name] || []).push(fn);
        },
        // Runs every handler even if one throws. Returns false when any handler
        // failed so the caller can fall back (app.js shows the raw screen).
        emit: function (name) {
            var args = Array.prototype.slice.call(arguments, 1);
            var list = this.handlers[name] || [];
            var ok = true;
            for (var i = 0; i < list.length; i++) {
                try {
                    list[i].apply(null, args);
                } catch (err) {
                    ok = false;
                    console.error("WLEvent '" + name + "' handler failed:", err);
                }
            }
            return ok;
        }
    };

    global.Keyboard = { toggleVisible: function () {} };
    global.ModernScreen = { disablePredictive: function () {} };
})(window);