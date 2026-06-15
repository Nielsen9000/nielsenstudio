/* Measure the case-film frame's real layout at a few viewports so we can size
   the media precisely (how much vertical room is free above/below it). */
import { chromium } from "playwright";

const BASE = "http://localhost:5000";
const browser = await chromium.launch();

for (const [w, h] of [[1920, 1080], [1536, 864], [1440, 900]]) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    reducedMotion: "no-preference",
  });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);

  // Scroll so the first NAS film frame is pinned/visible.
  await page.locator(".case--primary .casefilm").scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);

  const m = await page.evaluate(() => {
    const film = document.querySelector(".case--primary .casefilm");
    const stage = film.querySelector(".casefilm__stage");
    const frame = film.querySelector("[data-frame]");
    const media = frame.querySelector(".casefilm__media");
    const cap = frame.querySelector(".casefilm__cap");
    const r = (el) => {
      const b = el.getBoundingClientRect();
      return { top: Math.round(b.top), bottom: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) };
    };
    return {
      stage: r(stage),
      media: r(media),
      caption: r(cap),
      headerH: Math.round(document.querySelector(".site-header").getBoundingClientRect().height),
      vh: window.innerHeight,
    };
  });
  const gapMediaCaption = m.caption.top - m.media.bottom;
  const spaceAboveMedia = m.media.top; // from viewport top
  const spaceBelowCaption = m.vh - m.caption.bottom;
  console.log(`\n=== ${w}x${h} (header ${m.headerH}px) ===`);
  console.log(`  media:   ${m.media.w} x ${m.media.h}`);
  console.log(`  above media (top→media): ${spaceAboveMedia}  (header is ${m.headerH})`);
  console.log(`  media→caption gap:       ${gapMediaCaption}`);
  console.log(`  caption h:               ${m.caption.h}`);
  console.log(`  below caption→vh:        ${spaceBelowCaption}`);
  await ctx.close();
}
await browser.close();
