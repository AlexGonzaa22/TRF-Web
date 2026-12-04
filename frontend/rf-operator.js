/*
 * Operator helpers shared by "/" (Velocity renderer) and "/modern".
 *
 * RFDraft — keeps what the operator is typing across host redraws. Every
 *   renderer rebuilds the DOM per snapshot; without this, a host redraw
 *   (clock, notice) wipes a half-typed field. Fields carry data-host-value
 *   (the value the host sent); a field is a draft when its value differs.
 *   The draft is restored only on the same screen (same header row), into an
 *   editable field at the same row/col whose host value did not change — if
 *   the host changed the field, the host wins. Anything sent to the host
 *   (Enter, ESC, F-keys...) also discards the draft: after input, the host's
 *   next screen wins, even if it looks the same.
 *
 * RFAlert — vibration + short beep when a new footer message ("@"/"#" on
 *   row 11) appears, like the beep of an RF terminal. The same message
 *   redrawn does not repeat, unless the operator sent input since the last
 *   snapshot (a second wrong entry gets the same error and beeps again).
 *   The first snapshot after page load only records.
 *   Toggle persisted in localStorage "rf_alert" ("on" default / "off").
 */
(function (global) {
    "use strict";

    var FOOTER_ROW = 11;
    var draftDiscarded = false; // input sent since the last render
    var inputSinceSnapshot = false; // input sent since the last snapshot

    var RFDraft = {
        capture: function (root, rows) {
            var discarded = draftDiscarded;
            draftDiscarded = false;
            if (discarded) return null;
            var el = document.activeElement;
            if (!el || el.tagName !== "INPUT" || el.readOnly || !root.contains(el)) return null;
            if (el.dataset.row === undefined || el.dataset.col === undefined) return null;
            var host = el.dataset.hostValue || "";
            if (el.value === host) return null;
            return {
                header: String((rows && rows[0]) || ""),
                row: el.dataset.row,
                col: el.dataset.col,
                host: host,
                value: el.value,
                start: el.selectionStart,
                end: el.selectionEnd
            };
        },
        restore: function (root, rows, draft) {
            if (!draft || String((rows && rows[0]) || "") !== draft.header) return false;
            var field = root.querySelector('input[data-row="' + draft.row + '"][data-col="' + draft.col + '"]');
            if (!field || field.readOnly || (field.dataset.hostValue || "") !== draft.host) return false;
            field.value = draft.value;
            field.focus();
            try { field.setSelectionRange(draft.start, draft.end); } catch (e) {}
            return true;
        }
    };

    var enabled = true;
    try { enabled = localStorage.getItem("rf_alert") !== "off"; } catch (e) {}
    var seenFirst = false;
    var lastMessage = "";
    var audio = null;

    // Browsers only start audio after a user gesture: create/resume on the first one.
    function unlockAudio() {
        if (!audio) {
            var Ctx = global.AudioContext || global.webkitAudioContext;
            if (!Ctx) return;
            try { audio = new Ctx(); } catch (e) { return; }
        }
        // "suspended" everywhere, "interrupted" on iOS Safari.
        if (audio.state !== "running" && audio.resume) audio.resume().catch(function () {});
    }
    document.addEventListener("pointerdown", unlockAudio, true);
    document.addEventListener("keydown", unlockAudio, true);

    function beep() {
        if (!audio || audio.state !== "running") return;
        var t = audio.currentTime;
        [0, 0.18].forEach(function (offset) {
            var osc = audio.createOscillator();
            var gain = audio.createGain();
            osc.type = "square";
            osc.frequency.value = 880;
            gain.gain.setValueAtTime(0.08, t + offset);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.12);
            osc.connect(gain);
            gain.connect(audio.destination);
            osc.start(t + offset);
            osc.stop(t + offset + 0.13);
        });
    }

    function footerMessage(rows) {
        var text = String((rows && rows[FOOTER_ROW]) || "").trim();
        return /^[@#]/.test(text) ? text.slice(1).trim() : "";
    }

    var RFAlert = {
        isEnabled: function () { return enabled; },
        setEnabled: function (value) {
            enabled = !!value;
            try { localStorage.setItem("rf_alert", enabled ? "on" : "off"); } catch (e) {}
        },
        // Call once per host snapshot. Returns true when it alerted.
        onSnapshot: function (rows) {
            var message = footerMessage(rows);
            var isNew = seenFirst && message !== "" && (message !== lastMessage || inputSinceSnapshot);
            seenFirst = true;
            inputSinceSnapshot = false;
            lastMessage = message;
            if (!isNew || !enabled) return false;
            if (navigator.vibrate) {
                try { navigator.vibrate([120, 60, 120]); } catch (e) {}
            }
            beep();
            return true;
        }
    };

    // Both pages call this for every frame actually sent to the host.
    global.RFOperator = {
        noteSend: function () {
            draftDiscarded = true;
            inputSinceSnapshot = true;
        }
    };
    global.RFDraft = RFDraft;
    global.RFAlert = RFAlert;
})(window);
