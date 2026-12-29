// node tests/parser_selftest.js — pure checks of frontend/modern/web_trf_parser.js (no DOM).
"use strict";
require("../frontend/modern/web_trf_parser.js");
const P = globalThis.WebTRFParser;
const assert = require("assert");
const blank = (n) => Array(n).fill("");

function rows(map, n = 25) { const r = blank(n); for (const k in map) r[k] = map[k]; return r; }

assert.strictEqual(P.classify(rows({ 0: "MU#MENU", 1: "1 Entradas" }), [1, 0]), "menu");
assert.strictEqual(P.classify(rows({ 0: "L2#LISTA", 1: "1 A" }), [1, 0]), "list");
assert.strictEqual(P.classify(rows({ 0: "PR#ENTRADA", 2: "Ubic:[    ]" }), [2, 6]), "form");
assert.strictEqual(P.classify(rows({ 0: "Selecciona:", 2: "-> V3", 3: "   V4" }), [5, 0]), "pointer");
assert.strictEqual(P.classify(rows({ 0: "Ubuntu", 1: "host login: " }), [1, 12]), "prompt");
assert.strictEqual(P.classify(rows({ 0: "Password: " }), [0, 10]), "prompt");
assert.strictEqual(P.classify(rows({ 0: "Bienvenido", 3: "Pulse una tecla" }), [3, 0]), "terminal");

const pairs = P.pairRow(P.tokenize("Cant:[     ] Lote:[        ] uds"));
assert.deepStrictEqual(pairs.map((p) => [p.label, p.field.width, p.suffix]), [["Cant", 5, ""], ["Lote", 8, "uds"]]);
assert.strictEqual(P.pairRow(P.tokenize("[    ] Ubic"))[0].label, "Ubic");
assert.strictEqual(P.pairRow(P.tokenize("Art:<123>"))[0].field.type, "data");

assert.deepStrictEqual(P.parseFooterActions("F3-Salir F5-Refresc ESC-Volver"),
    [{ key: "F3", label: "Salir" }, { key: "F5", label: "Refresc" }, { key: "ESC", label: "Volver" }]);
assert.deepStrictEqual(P.parseFooterActions("Pulse una tecla"), []);

assert.ok(P.isNumericLabel("Cant") && P.isNumericLabel("Uds") && !P.isNumericLabel("Ubic") && !P.isNumericLabel("Lote"));
// Host-prefilled field (F1 list -> Numero [000050]): accept = Enter only, never resend.
assert.deepStrictEqual(P.submitMessage("000050", "000050"), { type: "key", name: "ENTER" });
assert.deepStrictEqual(P.submitMessage("12345", ""), { type: "text", text: "12345", submit: true });
assert.deepStrictEqual(P.submitMessage("00005012", "000050"), { type: "text", text: "12", submit: true });
assert.deepStrictEqual(P.submitMessage("", ""), { type: "key", name: "ENTER" });
console.log("parser selftest OK");

// /modern2 parser: host lists (L2#/L3#) are selectable lists, not terminal text.
delete globalThis.WebTRFParser;
require("../frontend/modern2/web_trf_parser.js");
const P2 = globalThis.WebTRFParser;
assert.strictEqual(P2.classify(rows({ 0: "L2#UBICACIONES", 1: "UBIC A-01-01  12 uds" }), [1, 0]), "list");
assert.strictEqual(P2.classify(rows({ 0: "L3#LOTES", 1: "LOTE 1" }), [1, 0]), "list");
assert.strictEqual(P2.classify(rows({ 0: "Bienvenido", 3: "Pulse una tecla" }), [3, 0]), "terminal");
assert.strictEqual(P2.classify(rows({ 0: "PR#ENTRADA", 3: "Pulse una tecla" }), [3, 0]), "terminal"); // only L2#/L3# mean list
console.log("parser2 selftest OK");
