/* Capture each section at viewport size (reliable on tall/pinned pages, unlike
   fullPage). Scrolls each target into view, waits for paint, shoots the viewport.
   Usage: node scripts/sections.mjs            (reduced-motion, desktop)
          node scripts/sections.mjs --mobile   (390px) */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const PORT = 5052;
const BASE = `http://localhost:${PORT}`;
const OUT = "screenshots/sections";
const mobile = process.argv.includes("--mobile");

const TARGETS = [
  "#intro",
  "#work",
  ".case--primary",
  ".case--royal",
  "#services",
  "#about",
  ".about__process",
  "#contact",
  ".site-footer",
];

function startServer() {
  const proc = spawn("npx", ["serve", "-l", String(PORT), "--no-clipboard"], {
    cwd: process.cwd(), shell: true, stdio: "ignore",
  });
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + 20000;
    const poll = async () => {
      try { const r = await fetch(BASE, { method: "HEAD" }); if (r.status < 500) return resolve(proc); } catch {}
      if (Date.now() > deadline) return reject(new Error("no server"));
      setTimeout(poll, 250);
    };
    poll();
  });
}

await mkdir(OUT, { recursive: true });
const server = await startServer();
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  console.log("· loading page…");
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.fonts?.ready);
  console.log("· loaded — pre-scrolling to trigger lazy images");

  // One full scroll pass FIRST so every lazy image starts (and finishes) loading.
  // Waiting per-section would hang forever on not-yet-in-view lazy images.
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let y = 0;
      const step = window.innerHeight * 0.8;
      const t = setInterval(() => {
        window.scrollTo(0, y);
        y += step;
        if (y >= document.body.scrollHeight) { clearInterval(t); resolve(); }
      }, 100);
    });
    // Bounded wait: race each pending image against a 4s cap so nothing stalls.
    const cap = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 4000))]);
    await Promise.all(
      [...document.images]
        .filter((i) => !i.complete)
        .map((img) => cap(new Promise((r) => { img.onload = img.onerror = r; })))
    );
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(400);
  console.log("· images loaded — capturing sections");

  let i = 0;
  for (const sel of TARGETS) {
    const el = page.locator(sel).first();
    if ((await el.count()) === 0) { console.log(`- skip ${sel} (not found)`); continue; }
    try {
      await el.scrollIntoViewIfNeeded({ timeout: 6000 });
    } catch {
      console.log(`- ${sel}: scroll timed out, using JS scroll`);
      await el.evaluate((n) => n.scrollIntoView({ block: "start" }));
    }
    await page.waitForTimeout(500);
    const tag = String(i).padStart(2, "0") + "-" + sel.replace(/[#.]/g, "");
    const file = `${OUT}/${tag}${mobile ? "-m" : ""}.png`;
    await page.screenshot({ path: file }); // viewport only
    console.log(`· ${file}`);
    i++;
  }
  await ctx.close();
} finally {
  await browser.close();
  server.kill();
}
