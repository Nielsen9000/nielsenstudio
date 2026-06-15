/* Capture the NAS film at specific frames (it's scroll-scrubbed over 400svh).
   Scrolls to the progress where each frame is centred, then screenshots. */
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const BASE = "http://localhost:5000";
await mkdir("screenshots", { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  reducedMotion: "no-preference",
});
const page = await ctx.newPage();
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(2000);

// progress → which frame is centred (4 frames). Frame 3 is the docs pair.
const shots = [
  ["film-frame1", 0.1],
  ["film-frame3-docs", 0.62],
];
for (const [name, p] of shots) {
  await page.evaluate((p) => {
    const film = document.querySelector(".case--primary .casefilm");
    const rectTop = film.getBoundingClientRect().top + window.scrollY;
    const travel = film.offsetHeight - window.innerHeight;
    window.scrollTo(0, Math.round(rectTop + p * travel));
  }, p);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `screenshots/${name}.png` });
  console.log("· screenshots/" + name + ".png");
}
await ctx.close();
await browser.close();
