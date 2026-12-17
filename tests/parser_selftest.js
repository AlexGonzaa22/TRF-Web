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
console.log("parser selftest OK");
