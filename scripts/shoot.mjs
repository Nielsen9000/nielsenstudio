/* ==========================================================================
   shoot.mjs — render the site headlessly and capture screenshots.

   What it does:
   1. Starts a static server (`serve`) on the project root.
   2. Launches headless Chromium (Playwright).
   3. For each viewport (desktop / laptop / tablet / mobile) it loads the page,
      scrolls through to trigger lazy images + scroll-reveals, and saves a
      full-page PNG to /screenshots.

   Usage:
     npm run shoot                 # all viewports, reduced-motion (clean layout)
     node scripts/shoot.mjs --motion   # allow animations + 3D (less deterministic)
     node scripts/shoot.mjs --only=mobile

   Reduced-motion is the default: GSAP reveals resolve to their final state and
   the page is deterministic, which is what you want for a layout/gap review.
   (Note: the hero + About 3D objects are intentionally skipped under reduced
   motion, so pass --motion if you specifically want to see them.)
   ========================================================================== */

import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const PORT = 5000;
const BASE = `http://localhost:${PORT}`;
const OUT = "screenshots";

const args = process.argv.slice(2);
const motion = args.includes("--motion");
const only = args.find((a) => a.startsWith("--only="))?.split("=")[1];

const VIEWPORTS = [
  { name: "desktop-1920", width: 1920, height: 1080, isMobile: false },
  { name: "laptop-1440", width: 1440, height: 900, isMobile: false },
  { name: "tablet-768", width: 768, height: 1024, isMobile: false },
  { name: "mobile-390", width: 390, height: 844, isMobile: true },
].filter((v) => !only || v.name.includes(only));

/** Start `serve` and resolve once it answers. */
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
        if (r.ok || r.status < 500) return resolve(proc);
      } catch {
        /* not up yet */
      }
      if (Date.now() > deadline) return reject(new Error("server didn't start"));
      setTimeout(poll, 250);
    };
    poll();
  });
}

/** Scroll top→bottom so lazy images + IntersectionObserver reveals fire. */
async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let y = 0;
      const step = window.innerHeight * 0.8;
      const timer = setInterval(() => {
        window.scrollTo(0, y);
        y += step;
        if (y >= document.body.scrollHeight) {
          clearInterval(timer);
          window.scrollTo(0, 0);
          resolve();
        }
      }, 120);
    });
  });
  // Lazy images only start loading once scrolled into view (after networkidle),
  // so explicitly wait for every <img> to finish decoding before the capture.
  await page.evaluate(async () => {
    const imgs = [...document.images].filter((i) => !i.complete);
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise((res) => {
            img.addEventListener("load", res, { once: true });
            img.addEventListener("error", res, { once: true });
          })
      )
    );
    if (document.fonts?.ready) await document.fonts.ready;
  });
  await page.waitForTimeout(500);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  console.log("· starting static server…");
  const server = await startServer();
  console.log(`· server up at ${BASE}`);

  const browser = await chromium.launch();
  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 2,
        isMobile: vp.isMobile,
        hasTouch: vp.isMobile,
        reducedMotion: motion ? "no-preference" : "reduce",
      });
      const page = await context.newPage();
      await page.goto(BASE, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts?.ready);
      await autoScroll(page);
      const file = `${OUT}/${vp.name}${motion ? "-motion" : ""}.png`;
      await page.screenshot({ path: file, fullPage: true });
      console.log(`· saved ${file}`);
      await context.close();
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log("done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
