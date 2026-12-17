/*
 * RFScanner — camera barcode reader for /modern.
 *
 * Uses the browser's native BarcodeDetector (Chrome/Edge on Android, ChromeOS,
 * macOS). No external library: warehouses often have no Internet access.
 * getUserMedia only works in a secure context (HTTPS or http://localhost);
 * on plain http://<LAN-IP> the camera is blocked by the browser itself.
 *
 * Hardware scanners (keyboard wedge) need nothing from this file: they type
 * into the focused field and end with Enter, which the renderer already sends.
 */
(function (global) {
    "use strict";

    var stream = null;
    var timer = null;
    var active = false;
    var ui = null;

    function supported() {
        return !!(global.isSecureContext && "BarcodeDetector" in global &&
            navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    }

    function whyUnsupported() {
        if (!global.isSecureContext) return "La cámara necesita HTTPS (o abrir en localhost).";
        if (!("BarcodeDetector" in global)) return "Este navegador no lee códigos. Usa Chrome en Android.";
        return "No hay cámara disponible.";
    }

    function stop() {
        active = false;
        if (timer) { clearTimeout(timer); timer = null; }
        if (stream) {
            stream.getTracks().forEach(function (t) { t.stop(); });
            stream = null;
        }
        if (ui) {
            ui.video.srcObject = null;
            ui.root.hidden = true;
        }
    }

    // open(elements, onCode, onError): elements = {root, video, hint}
    function open(elements, onCode, onError) {
        ui = elements;
        if (!supported()) { onError(whyUnsupported()); return; }
        stop();
        active = true;
        ui.root.hidden = false;
        ui.hint.textContent = "Apunta al código de barras";

        var formatsPromise = global.BarcodeDetector.getSupportedFormats
            ? global.BarcodeDetector.getSupportedFormats() : Promise.resolve(undefined);

        Promise.all([
            navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }),
            formatsPromise
        ]).then(function (res) {
            if (!active) { res[0].getTracks().forEach(function (t) { t.stop(); }); return; }
            stream = res[0];
            var detector = res[1] && res[1].length
                ? new global.BarcodeDetector({ formats: res[1] })
                : new global.BarcodeDetector();
            ui.video.srcObject = stream;
            return ui.video.play().then(function () { loop(detector, onCode); });
        }).catch(function (err) {
            stop();
            onError(err && err.name === "NotAllowedError"
                ? "Permiso de cámara denegado." : "No se pudo abrir la cámara.");
        });
    }

    function loop(detector, onCode) {
        if (!active) return;
        detector.detect(ui.video).then(function (codes) {
            if (!active) return;
            var code = codes && codes.length ? String(codes[0].rawValue || "") : "";
            if (code) { stop(); onCode(code); return; }
            timer = setTimeout(function () { loop(detector, onCode); }, 120);
        }, function () {
            timer = setTimeout(function () { loop(detector, onCode); }, 250);
        });
    }

    global.RFScanner = {
        supported: supported,
        whyUnsupported: whyUnsupported,
        open: open,
        close: stop,
        isOpen: function () { return active; }
    };
})(window);
