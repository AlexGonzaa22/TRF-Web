/*
 * Browser shim for the Velocity (Wavelink) screen API.
 *
 * Implements the subset of the API used by ModernScreen.js:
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
            this.row = row;
            this.col = col;
            var width = len > 0 ? len : 1;
            this.el.type = "text";
            this.el.maxLength = width;
            this.el.style.width = width + "ch";
            this.el.dataset.row = row;
            this.el.dataset.col = col;
			this.el.readOnly = true; // editable only once a {focus:...} command is set
            var field = this;
            this.el.addEventListener("keydown", function (ev) {
                if (ev.key === "Enter") {
                    ev.preventDefault();
                    RF.send({
                        type: "text",
                        text: field.el.value,
                        row: field.row,
                        col: field.col,
                        submit: true
                    });
                    field.el.blur();
                }
            });
        }
    }

    class Button extends Component {
        constructor(row, col, caption, action) {
            super("button", "rf-button", caption);
            this.el.addEventListener("click", function () {
                if (action) RF.sendCommand(action);
            });
        }
    }

    class MenuItem extends Component {
        constructor(row, col, caption, command) {
            super("button", "rf-menuitem", caption);
            this.el.addEventListener("click", function () {
                if (command) RF.send({ type: "text", text: String(command) });
            });
        }
    }

    class Footer extends Component {
        constructor(row, col) {
            super("div", "rf-footer");
        }
        add(c) { this.el.appendChild(c.el); }
    }

    class Table extends Component {
        constructor(row, col, rows, cols) {
            super("div", "rf-table");
            rows = Math.max(1, rows || 1);
            cols = Math.max(1, cols || 1);
            this.el.style.display = "grid";
            this.el.style.gridTemplateColumns = "repeat(" + cols + ", minmax(0, 1fr))";
            this.el.style.alignItems = "center";
            this.el.style.gridTemplateRows = "repeat(" + rows + ", auto)";
        }
        add(c) { this.el.appendChild(c.el); }
        addToCell(c, r, col) {
            c.el.style.gridRowStart = String(r + 1);
            c.el.style.gridColumnStart = String(col + 1);
            this.el.appendChild(c.el);
        }
    }

    class SpanGroup extends Component {
        constructor() {
            super("div", "rf-spangroup");
        }
        add(c) { this.el.appendChild(c.el); }
        alignRight() { this.el.style.justifyContent = "flex-end"; return this; }
        alignLeft() { this.el.style.justifyContent = "flex-start"; return this; }
        alignCenter() { this.el.style.justifyContent = "center"; return this; }
    }

    function WebScreen(grid, cursor) {
        this.grid = grid || [];
        this.cursor = cursor || [0, 0];
        this.root = document.getElementById("screen");
        this.root.innerHTML = "";
    }
    WebScreen.prototype.getTextAt = function (row, col, len) {
        var line = this.grid[row] || "";
        if (len === undefined || len === null) len = line.length;
        return line.substring(col, col + len);
    };
    WebScreen.prototype.createHeader = function (row, col, text) {
        return new Component("div", "rf-header", text);
    };
    WebScreen.prototype.createDataLabel = function (row, col, text) {
        return new DataLabel(row, col, text);
    };
    WebScreen.prototype.createField = function (row, col, len) {
        var field = new Field(row, col, len);
        var text = this.getTextAt(row, col, len).replace(/\s+$/, "");
        if (text) field.el.value = text;
        return field;
    };
    WebScreen.prototype.createButton = function (row, col, caption, action) {
        return new Button(row, col, caption, action);
    };
    WebScreen.prototype.createMenuItem = function (row, col, caption, command) {
        return new MenuItem(row, col, caption, command);
    };
    WebScreen.prototype.createFooter = function (row, col) {
        return new Footer(row, col);
    };
    WebScreen.prototype.createTable = function (row, col, rows, cols) {
        return new Table(row, col, rows, cols);
    };
    WebScreen.prototype.createSpanGroup = function () {
        return new SpanGroup();
    };
    WebScreen.prototype.createEmpty = function () {
        return new Component("span", "rf-empty");
    };
    WebScreen.prototype.add = function (c) {
        if (c && c.el) this.root.appendChild(c.el);
    };

    global.WebScreen = WebScreen;

    global.RF = {
        send: function (msg) {
            // Gate (state) AND socket-open: both must hold or the frame is dropped
            // silently — nothing on the wire, nothing queued (plan §3, AC4).
            if (gateActive && global.rfSocket && global.rfSocket.readyState === 1) {
                global.rfSocket.send(JSON.stringify(msg));
            }
        },
        sendGate: function (active) {
            gateActive = !!active;
        },
        sendCommand: function (cmd) {
            if (!cmd) return;
            var m;
            if ((m = /^\{hex:([0-9A-Fa-f]+)\}$/.exec(cmd))) {
                this.send({ type: "raw", data: m[1] });
            } else if ((m = /^\{([A-Za-z][A-Za-z0-9]*)\}$/.exec(cmd))) {
                this.send({ type: "key", name: m[1] });
            } else if (/^\{focus:\d+,\d+\}$/.test(cmd)) {
                // handled by the Field command setter (pendingFocus)
            } else {
                this.send({ type: "text", text: cmd });
            }
        },
        focusAt: function (row, col) {
            var inputs = document.querySelectorAll("#screen input.rf-field");
            for (var i = 0; i < inputs.length; i++) {
                if (inputs[i].dataset.row == row && inputs[i].dataset.col == col) {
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
                var inputs = document.querySelectorAll("#screen input.rf-field:not([readonly])");
                if (inputs.length) inputs[0].focus();
            }
            pendingFocus = null;
        }
    };

    global.WLEvent = {
        handlers: {},
        on: function (name, fn) {
            (this.handlers[name] = this.handlers[name] || []).push(fn);
        },
        emit: function (name) {
            var args = Array.prototype.slice.call(arguments, 1);
            var list = this.handlers[name] || [];
            for (var i = 0; i < list.length; i++) list[i].apply(null, args);
        }
    };

    global.Keyboard = { toggleVisible: function () {} };
    global.ModernScreen = { disablePredictive: function () {} };
})(window);