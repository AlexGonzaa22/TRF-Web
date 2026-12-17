/*
 * Verifica que CADA plantilla wmb se parsea y renderiza en /modern sin errores.
 *
 * Carga cada tests/plantillas/wmb/*.v1, la emite como snapshot (prefijo XX# +
 * filas 1..10 + footer 11), y comprueba con el parser real (web_trf_parser.js)
 * que classify() da 'form' y render() construye DOM sin excepciones.
 *
 * No depende de jsdom: usa un stub minimo de document (el parser solo crea
 * elementos, pone className/textContent/dataset/style y addEventListener).
 *
 * Uso: node tests/template_check.js
 */
"use strict";
const fs = require("fs");
const path = require("path");

// ---- stub minimo de DOM (suficiente para web_trf_parser.js) ----
function makeEl(tag) {
    const el = {
        tagName: tag.toUpperCase(),
        className: "",
        children: [],
        dataset: {},
        style: { setProperty() {} },
        attrs: {},
        _text: "",
        classList: {
            _set: new Set(),
            add(...names) { names.forEach((n) => this._set.add(n)); },
            remove(...names) { names.forEach((n) => this._set.delete(n)); },
            contains(n) { return this._set.has(n); },
            toggle(n, force) {
                const has = this._set.has(n);
                const want = force === undefined ? !has : !!force;
                if (want) this._set.add(n); else this._set.delete(n);
                return want;
            },
        },
        get textContent() { return this._text; },
        set textContent(v) { this._text = String(v); },
        setAttribute(k, v) { this.attrs[k] = String(v); },
        getAttribute(k) { return this.attrs[k]; },
        addEventListener() {},
        appendChild(c) { this.children.push(c); return c; },
        replaceChildren() { this.children = []; },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        closest() { return null; },
        contains() { return false; },
        focus() {},
        blur() {},
        select() {},
    };
    return el;
}
global.document = {
    createElement: makeEl,
};
global.window = global;

const dir = path.join(__dirname, "plantillas", "wmb");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".v1")).sort();
require("../frontend/modern/web_trf_parser.js");
const P = globalThis.WebTRFParser;

const COLS = 40;
let ok = 0, fail = 0;
const problems = [];

function countInputs(el) {
    let n = 0;
    for (const c of el.children || []) {
        if (c.tagName === "INPUT") n++;
        if (c.className && String(c.className).split(" ").includes("m-value")) n++;
        n += countInputs(c);
    }
    return n;
}

for (const file of files) {
    const raw = fs.readFileSync(path.join(dir, file), "latin1")
        .replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n+$/, "");
    const lines = raw.split("\n");
    const name = file.replace(/\.v1$/, "");

    // Snapshot: prefijo XX# (cualquier prefijo -> form), filas 1..10 = cuerpo.
    const rows = new Array(25).fill("");
    rows[0] = "XX#" + name.toUpperCase().slice(0, 30);
    for (let i = 0; i < 10 && i < lines.length; i++) {
        rows[1 + i] = lines[i].slice(0, COLS);
    }
    rows[11] = "ESC-Volver";

    try {
        const kind = P.classify(rows, [1, 0]);
        if (kind !== "form") {
            problems.push(`${file}: classify dio '${kind}', esperado 'form'`);
            fail++;
            continue;
        }
        const root = makeEl("div");
        const result = P.render(root, { rows, cursor: [1, 0] }, { send() {} });
        if (result === false) {
            problems.push(`${file}: render devolvio false (fallback raw)`);
            fail++;
            continue;
        }
        const inputs = countInputs(root);
        // Plantillas sin campos (p.ej. s_modfrm "Progreso:") renderizan texto,
        // no inputs; basta con que render() no de error.
        if (inputs === 0 && root.children.length === 0) {
            problems.push(`${file}: renderizo nada (0 campos y sin hijos)`);
            fail++;
            continue;
        }
        ok++;
    } catch (err) {
        problems.push(`${file}: excepcion ${err.message}`);
        fail++;
    }
}

console.log(`plantillas OK: ${ok}/${files.length}  (fallidas: ${fail})`);
if (problems.length) {
    console.log("\nProblemas:");
    problems.forEach((p) => console.log("  - " + p));
    process.exit(1);
}
console.log("Todas las plantillas se parsean y renderizan correctamente.");