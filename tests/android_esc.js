// node tests/android_esc.js [base_url] — the Android app's Back = ESC injection
// (ESC_JS in android/.../MainActivity.kt) must make every view send {type:"key",name:"ESC"}.
// Needs a running backend (e.g. against tests/fakehost.py) and Playwright.
"use strict";
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const kt = fs.readFileSync(path.join(__dirname, "../android/app/src/main/java/com/trfweb/terminal/MainActivity.kt"), "utf8");
const block = kt.match(/const val ESC_JS = ([\s\S]*?)\n\n/)[1];
const ESC_JS = [...block.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse('"' + m[1] + '"')).join("");
const BASE = process.argv[2] || "http://127.0.0.1:8077";

(async () => {
    const browser = await chromium.launch();
    let failed = 0;
    for (const view of ["/", "/modern", "/modern2"]) {
        for (const focus of ["body", "input"]) { // operators usually have a field focused
            const page = await browser.newPage();
            const sent = [];
            page.on("websocket", (ws) => ws.on("framesent", (f) => sent.push(f.payload)));
            await page.goto(BASE + view);
            await page.waitForFunction(() => window.rfSocket && window.rfSocket.readyState === 1);
            await page.waitForTimeout(500);
            if (focus === "input") {
                const ok = await page.evaluate(() => {
                    var i = document.querySelector("#screen input") || document.querySelector("input");
                    if (i) i.focus();
                    return !!i && document.activeElement === i;
                });
                if (!ok) { console.log("FAIL " + view + " (no input to focus)"); failed++; await page.close(); continue; }
            }
            const before = sent.length; // only frames caused by the injection count
            await page.evaluate(ESC_JS);
            await page.waitForTimeout(300);
            const esc = sent.slice(before).some((s) => { const m = JSON.parse(s); return m.type === "key" && m.name === "ESC"; });
            console.log((esc ? "OK  " : "FAIL") + " " + view + " [" + focus + "]");
            if (!esc) failed++;
            await page.close();
        }
    }
    await browser.close();
    process.exit(failed ? 1 : 0);
})();
