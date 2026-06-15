/* Diagnostic: inspect layout/height/reveal state under both motion settings. */
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const PORT = 5051;
const BASE = `http://localhost:${PORT}`;

function startServer() {
  const proc = spawn("npx", ["serve", "-l", String(PORT), "--no-clipboard"], {
    cwd: process.cwd(),
    shell: true,
    stdio: "ignore",
  });
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + 20000;
    const poll = async () => {
      try {
        const r = await fetch(BASE, { method: "HEAD" });
        if (r.status < 500) return resolve(proc);
      } catch {}
      if (Date.now() > deadline) return reject(new Error("no server"));
      setTimeout(poll, 250);
    };
    poll();
  });
}

async function inspect(browser, reduced) {
  const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500); // let JS init run
  const data = await page.evaluate(() => {
    const out = {
      docHeight: document.documentElement.scrollHeight,
      vh: window.innerHeight,
      casefilms: [...document.querySelectorAll(".casefilm")].map((el) => ({
        on: el.classList.contains("casefilm--on"),
        h: Math.round(el.offsetHeight),
        frames: el.querySelectorAll("[data-frame]").length,
      })),
      hiddenReveals: 0,
      hiddenSamples: [],
    };
    const revealSel =
      "[data-reveal],[data-reveal-wipe],[data-reveal-stagger],[data-reveal-statement],[data-step-reveal]";
    for (const el of document.querySelectorAll(revealSel)) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if ((+cs.opacity === 0 || cs.visibility === "hidden") && r.width > 0) {
        out.hiddenReveals++;
        if (out.hiddenSamples.length < 8) {
          out.hiddenSamples.push(
            (el.tagName + "." + (el.className || "")).slice(0, 60) +
              " op=" + cs.opacity
          );
        }
      }
    }
    return out;
  });
  await ctx.close();
  return data;
}

const server = await startServer();
const browser = await chromium.launch();
try {
  for (const reduced of [true, false]) {
    const d = await inspect(browser, reduced);
    console.log(`\n=== reducedMotion: ${reduced} ===`);
    console.log(`docHeight: ${d.docHeight}px  (~${(d.docHeight / d.vh).toFixed(1)} screens)`);
    console.log(`casefilms:`, JSON.stringify(d.casefilms));
    console.log(`hidden reveals still at opacity 0: ${d.hiddenReveals}`);
    if (d.hiddenSamples.length) console.log(`  samples:`, d.hiddenSamples);
  }
} finally {
  await browser.close();
  server.kill();
}
