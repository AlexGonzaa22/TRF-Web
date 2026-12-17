#!/usr/bin/env node
/* Batch structural analysis of WMB templates against the modern2 parser.
 *
 * For each tests/plantillas/wmb/*.vN:
 *   - classify() the screen
 *   - tokenize every body row, count inputs/datas/text tokens
 *   - flag shapes the renderer may be mishandling:
 *       MANY_DASHES  — more readonly <dato> pairs than inputs (value noise)
 *       NO_LABEL     — inputs without any label text on their row
 *       DATE_FIELDS  — labels/values that look like dates (F. Caducidad, / /)
 *       NUMERIC      — labels matching NUMERIC_LABEL
 *       S/N          — (S/N) confirmations
 *       DH           — D[ ] / H[ ] editable pairs
 *       RANGE        — Al/Ps/Es/Tr/El/Pr readonly grids
 *       MENU_ROWS    — numbered menu rows
 *       LIST_CAND    — many text-only rows, no fields (list candidate)
 *       EMPTY        — screen with no tokens at all
 *
 * Usage: node tests/analyze_templates.js [template-substring-filter]
 */
"use strict";
const fs = require("fs");
const path = require("path");

// Minimal DOM stub so the parser loads in Node.
global.document = {
    createElement: (tag) => ({
        tag, className: "", textContent: "", children: [],
        appendChild(c) { this.children.push(c); return c; },
        setAttribute() {}, style: { setProperty() {} },
        classList: { add() {}, remove() {} },
        dataset: {}, addEventListener() {}, closest() { return null; },
    }),
};
require("../frontend/modern2/web_trf_parser.js");
const P = globalThis.WebTRFParser;

const DIR = path.join(__dirname, "plantillas", "wmb");
const filter = (process.argv[2] || "").toLowerCase();
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".v1") || f.endsWith(".v6") || f.endsWith(".v7")).sort();

const NUMERIC = P.isNumericLabel;
const DATE_RE = /(fecha|caduc|lot|exped|fec\.)/i;
const DATE_VAL = /\/\s*\//;           // "  /  /    " date placeholders
const SN_RE = /\(\s*s\s*\/\s*n\s*\)/i;
const DH_RE = /\bD\s*\[\s*\]?\s*\/\s*H\s*\[\s*\]/i;
const RANGE_PREFIX = /^(desde|hasta|al|ps|es|tr|el|pr)$/i;
const MENU_ROW = /^\s*\d{1,2}\s*[-.)]?\s+\S/;

function tokenizeRow(line) {
    return P.tokenize(line);
}

function analyze(name) {
    const raw = fs.readFileSync(path.join(DIR, name), "latin1");
    const rows = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    const grid = [];
    for (let i = 0; i < 25; i++) grid.push((rows[i] || "").slice(0, 40).padEnd(40));

    const kind = P.classify(grid, [0, 0]);
    const flags = [];
    let inputs = 0, datas = 0, textRows = 0, sn = 0, dh = 0, range = 0, menuRows = 0, dates = 0, numerics = 0;
    let unlabeledInputs = 0;
    const bodyEnd = Math.min(10, grid.length - 1);

    for (let r = 0; r <= bodyEnd; r++) {
        const line = grid[r];
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (/^[-=_*]{4,}$/.test(trimmed)) continue;
        const toks = tokenizeRow(line);
        const rowInputs = toks.filter((t) => t.type === "input");
        const rowDatas = toks.filter((t) => t.type === "data");
        inputs += rowInputs.length;
        datas += rowDatas.length;
        if (rowInputs.length === 0 && rowDatas.length === 0) textRows++;
        if (SN_RE.test(line)) sn++;
        if (DH_RE.test(line)) dh++;
        if (MENU_ROW.test(trimmed)) menuRows++;
        // range detection: >=2 datas, texts only range prefixes
        if (rowDatas.length >= 2) {
            const ok = toks.every((t) => {
                if (t.type === "data") return true;
                const parts = (t.value || "").trim().split(":").map((s) => s.trim()).filter(Boolean);
                if (!parts.length) return true;
                return parts.every((p) => RANGE_PREFIX.test(p));
            });
            if (ok) range++;
        }
        rowInputs.forEach((t) => {
            // label = text tokens before this input on the row
            const idx = toks.indexOf(t);
            const before = toks.slice(0, idx).filter((x) => x.type === "text").map((x) => x.value.trim()).join(" ");
            if (!before.trim()) unlabeledInputs++;
            if (DATE_RE.test(before)) dates++;
            else if (NUMERIC(before)) numerics++;
        });
        rowDatas.forEach((t) => {
            if (DATE_VAL.test(t.value)) dates++;
        });
    }

    if (inputs > 0 && datas > inputs * 2) flags.push("MANY_DASHES");
    if (unlabeledInputs > 0) flags.push(`NO_LABEL(${unlabeledInputs})`);
    if (dates > 0) flags.push(`DATES(${dates})`);
    if (numerics > 0) flags.push(`NUM(${numerics})`);
    if (sn > 0) flags.push(`SN(${sn})`);
    if (dh > 0) flags.push(`DH(${dh})`);
    if (range > 0) flags.push(`RANGE(${range})`);
    if (menuRows >= 2) flags.push(`MENU(${menuRows})`);
    if (inputs === 0 && datas === 0 && textRows >= 3) flags.push(`LIST_CAND(${textRows})`);
    if (inputs === 0 && datas === 0 && textRows === 0) flags.push("EMPTY");

    return { name, kind, inputs, datas, textRows, flags };
}

let printed = 0;
for (const f of files) {
    if (filter && !f.toLowerCase().includes(filter)) continue;
    const a = analyze(f);
    printed++;
    console.log(
        `${a.name.padEnd(20)} kind=${String(a.kind).padEnd(8)} in=${String(a.inputs).padStart(2)} da=${String(a.datas).padStart(2)} tx=${String(a.textRows).padStart(2)}  ${a.flags.join(" ")}`
    );
}
console.log(`\n${printed} templates analyzed`);