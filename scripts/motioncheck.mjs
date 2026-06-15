/* Prove the animated experience works WITH motion: libraries loaded, the case
   films switch on, and the hero + About 3D canvases mount. Captures a hero shot. */
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const BASE = "http://localhost:5000";
await mkdir("screenshots", { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  reducedMotion: "no-preference", // motion ON
});
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(2500); // let GSAP/Three boot

// Hero shot (3D should be visible).
await page.screenshot({ path: "screenshots/proof-hero.png" });

const report = await page.evaluate(() => ({
  gsap: typeof window.gsap !== "undefined",
  scrolltrigger: typeof window.ScrollTrigger !== "undefined",
  filmsOn: document.querySelectorAll(".casefilm--on").length,
  filmsTotal: document.querySelectorAll("[data-casefilm]").length,
  heroCanvas: !!document.querySelector("[data-hero-canvas] canvas"),
}));

// Figure3D lazy-mounts as About approaches — scroll there then check.
await page.locator("#about").scrollIntoViewIfNeeded();
await page.waitForTimeout(2500);
report.figureCanvas = await page.evaluate(
  () => !!document.querySelector("[data-figure-canvas] canvas")
);
await page.screenshot({ path: "screenshots/proof-about.png" });

console.log(JSON.stringify(report, null, 2));
console.log("console errors:", errors.length ? errors : "none");

await ctx.close();
await browser.close();
