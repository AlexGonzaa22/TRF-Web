// node tests/design_tokens_check.js — /modern2 design-system lint (no browser).
// 1) 8-point grid: every px length in a layout property is a multiple of 4
//    (8 base, 4 half-step). Hairlines 0-3px (borders, sr-only) are exempt.
// 2) Type scale: every font-size is a --fs-* token (root/terminal sizes exempt).
"use strict";
const fs = require("fs");
const css = fs.readFileSync(__dirname + "/../frontend/modern2/modern.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const LAYOUT = /^(margin|padding|gap|column-gap|row-gap|(min-|max-)?(width|height)|top|right|bottom|left|inset|border-radius|--(radius|gap-field|pad-card|tap|h-input|h-compact|sp-\d))/;
const FONT_EXEMPT = /^(calc|clamp)\(.*--rf-scale/; // html root, terminal fit-to-width, raw view: sized from the user text scale
const bad = [];
css.replace(/([\w-]+)\s*:\s*([^;{}]+)[;}]/g, (m, prop, value) => {
    if (LAYOUT.test(prop)) {
        (value.match(/-?\d*\.?\d+px/g) || []).forEach((px) => {
            const n = Math.abs(parseFloat(px));
            if (n > 3 && n !== 999 && n % 4 !== 0) bad.push(`grid: ${prop}: ${value.trim()}`);
        });
    }
    if (prop === "font-size" && !/^var\(--fs-\d\)$/.test(value.trim()) && !FONT_EXEMPT.test(value)) {
        bad.push(`type: ${prop}: ${value.trim()}`);
    }
    if (prop === "font" && /\d(px|rem|em)/.test(value)) bad.push(`type: font shorthand sets a size: ${value.trim()}`);
    return m;
});
if (bad.length) { console.log(bad.join("\n")); console.log(`\n${bad.length} off-system value(s)`); process.exit(1); }
console.log("design tokens OK (8-point grid + type scale)");
