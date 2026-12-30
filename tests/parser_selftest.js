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
assert.strictEqual(P2.classify(rows({ 0: "PR#ENTRADA", 3: "Pulse una tecla" }), [3, 0]), "message"); // a tag alone never means list

// ---- Real RF app screens (structure recorded on the test host 2026-12-29, data
// invented). Each one is checked twice: as the test environment sends it
// (tagged title "XX#", "ZZ" status bar) and as production will (no markers).
const REAL = [
    { kind: "menu", cursor: [11, 15], rows: ["MU#       Principal", "1. Entradas", "2. Salidas", "9. Salir", "", "", "", "", "", "", "", "ZZoperario1"] },
    { kind: "form", cursor: [3, 1], rows: ["L0#      Terminal RF", "", "Login operario :", "[                ]", "<                       >", "", "-------------------------", "Password:   [           ]", "-------------------------", "", "Confirmar ...  :      [ ]", "ZZ1Password"] },
    { kind: "form", cursor: [2, 14], rows: ["E2#  Seleccionar Albaran", "", "Su.Albaran   [          ]", "Pedido       [          ]", "", "Albaran      <          >", "", "", "", "", "Recepcionar(S/N)      [ ]", "ZZ1Buscar 2Listado"] },
    { kind: "form", cursor: [10, 24], rows: ["L1#       Impresora", "1.- Etiq01", "2.- Etiq02", "", "", "", "", "", "", "", "            Opcion   [  ]", "ZZEsc-Salir"] },
    { kind: "list", cursor: [1, 0], rows: ["L3# Seleccionar Inventario", " 000001 01/01/26", " 000002 02/01/26", "", "", "", "", "", "", "", "", "ZZEnter"] },
    { kind: "message", cursor: [1, 0], rows: ["M0#         Info", "No hay preparaciones", "pendientes", "", "", "", "", "", "", "", "", "ZZ"] },
    { kind: "message", cursor: [1, 0], rows: ["ME#         ERROR", "No se ha encontrado un", "constructor adecuado a", "los tipos [class", "java.lang.String] para la", "clase [class", "trf.procesos.Ejemplo", "", "", "", "", "ZZ"] },
    { kind: "list", cursor: [1, 0], rows: ["L3#    Reorganizacion", "000001 01/01/26 (1 MVD)", "", "", "", "", "", "", "", "", "", "ZZEnter-Selec Clear"] },
    { kind: "form", cursor: [1, 1], rows: ["W0#    Check terminal", "<                       >", "-------------------------", "", "", "", "", "", "", "", "-------------------------", "ZZ1Limpiar"] },
    { kind: "form", cursor: [2, 1], rows: ["A0#     Articulo Info", "Codigo:", "[                       ]", "Articulo SGA:", "<                       >", "Descripcion:", "<                       >", "", "", "", "", "ZZ1Fmt 2Dst 3Ubc 4Mas"] },
    { kind: "message", cursor: [1, 0], rows: ["L1#      Motivo", "No se puede salir sin", "seleccionar Motivo", "", "", "", "", "", "", "", "", "ZZEsc-Salir"] },
    { kind: "list", cursor: [2, 0], rows: ["L2#     Sel.Proveedor", " PROVEEDOR UNO", " PROVEEDOR DOS S A", " Tercer Proveedor", "", "", "", "", "", "", "", "ZZ"] },
    { kind: "list", cursor: [4, 0], rows: ["L2#     Sel.Alb Prov", " 0000000001 01/01/26", " 0000000002 02/01/26", " 0000000003 03/01/26", " 0000000004 04/01/26", " 0000000005 05/01/26", " 0000000006 06/01/26", " 0000000007 07/01/26", " 0000000008 08/01/26", " 0000000009 09/01/26", " 0000000010 10/01/26", "ZZ"] },
    { kind: "form", cursor: [2, 24], rows: ["E2#  Seleccionar Albaran", "", "Su.Albaran   [0000000004]", "Pedido       [000004    ]", "", "Albaran      <000004    >", "", "", "", "", "Recepcionar(S/N)      [ ]", "ZZ1Buscar 2Listado"] },
    { kind: "message", cursor: [1, 0], rows: ["M0#         Info", "No hay documentos", "", "", "", "", "", "", "", "", "", "ZZ"] },
    { kind: "form", cursor: [4, 14], rows: ["      Sel.Vehiculo", "", "", "", "Vehiculo:    [          ]", "", "Orden: [                ]", "", "", "", "", "ZZ1Seleccionar Esc-Salir"] },
];
// What production paints: no tag on the title, no "ZZ", keys as "F1-Texto".
const untag = (rows) => rows.map((r, i) => i === 0 ? r.replace(/^[A-Z0-9]{2}#/, "   ")
    : i === 11 ? r.replace(/^ZZ/, "").replace(/(^|\s)([1-8])(?=[A-Za-z])/g, "$1F$2-") : r);
for (const s of REAL) {
    const label = s.rows[0].trim();
    assert.strictEqual(P2.classify(rows(s.rows), s.cursor), s.kind, "tagged: " + label);
    assert.strictEqual(P2.classify(rows(untag(s.rows)), s.cursor), s.kind, "untagged: " + label);
    assert.strictEqual(P2.headerInfo(rows(s.rows)).isTitle, true, "title row: " + label);
    assert.strictEqual(P2.headerInfo(rows(untag(s.rows))).title, P2.headerInfo(rows(s.rows)).title, "same title: " + label);
}
// Brackets inside prose do not turn a message into a form.
for (const text of ["Cantidad < 5 y > 3", "Pulse <ENTER> para seguir", "Stock <0> insuficiente"]) {
    assert.strictEqual(P2.classify(rows(["M0#         Info", text]), [1, 0]), "message", text);
    assert.strictEqual(P2.classify(rows(["            Info", text]), [1, 0]), "message", text);
}
// Rows that are NOT a title bar: shell text and bare templates keep row 0 in the body.
assert.strictEqual(P2.headerInfo(rows({ 0: "Selecciona el branch:" })).isTitle, false);
assert.strictEqual(P2.headerInfo(rows({ 0: "         Cliente [      ]" })).isTitle, false);
// Status bar, both formats.
const keys = (t) => P2.parseFooter(t).actions.map((a) => a.key + ":" + a.label);
assert.deepStrictEqual(keys("ZZ1Buscar 2Listado"), ["F1:Buscar", "F2:Listado"]);
assert.deepStrictEqual(keys("F1-Buscar F2-Listado"), ["F1:Buscar", "F2:Listado"]);
assert.deepStrictEqual(keys("ZZ1Pend 3Abrir 4Cerrar"), ["F1:Pend", "F3:Abrir", "F4:Cerrar"]);
assert.deepStrictEqual(keys("ZZ1Seleccionar Esc-Salir"), ["F1:Seleccionar", "ESC:Salir"]);
assert.deepStrictEqual(keys("Esc-Salir"), ["ESC:Salir"]);
assert.strictEqual(P2.parseFooter("ZZEnter").kind, "none");
assert.strictEqual(P2.parseFooter("ZZ").kind, "none");
assert.strictEqual(P2.parseFooter("ZZoperario1 I:Etiq01").kind, "status");
assert.deepStrictEqual([P2.parseFooter("#Albaran no existe").kind, P2.parseFooter("@Guardado").kind], ["error", "info"]);
assert.strictEqual(P2.parseFooter("Quedan 3 bultos").kind, "status"); // a digit in a message is not a key
assert.strictEqual(P2.parseFooter("Ubicacion F2-01 llena").kind, "status"); // nor a key name inside a sentence
assert.strictEqual(P2.parseFooter("Quedan 3 bultos en ESC-01").kind, "status");
// Items that start with a number are a list, not a menu — tagged or not; any indent counts.
assert.strictEqual(P2.classify(rows(["L2# Ubicaciones", " 1 PALET A", " 2 PALET B"]), [1, 0]), "list");
assert.strictEqual(P2.classify(rows(["     Ubicaciones", " 1 PALET A", " 2 PALET B"]), [1, 0]), "list");
assert.strictEqual(P2.classify(rows(["     Ubicaciones", "  9 UD PALET A", "  3 UD PALET B"]), [2, 0]), "list");
console.log("parser2 selftest OK");
