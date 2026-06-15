/* axe-core accessibility audit against the running site (localhost:5000).
   Assumes `npm run serve` (or the background server) is already up. */
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const BASE = process.env.URL || "http://localhost:5000";
const browser = await chromium.launch();
const results = [];
for (const [label, w, h] of [["desktop", 1440, 900], ["mobile", 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  results.push([label, r]);
  await ctx.close();
}
await browser.close();

for (const [label, r] of results) {
  console.log(`\n===== axe ${label} — ${r.violations.length} violations =====`);
  for (const v of r.violations) {
    console.log(`\n  [${v.impact}] ${v.id} — ${v.help}`);
    console.log(`    ${v.helpUrl}`);
    v.nodes.slice(0, 4).forEach((n) => {
      console.log(`    · ${n.target.join(" ")}`);
      console.log(`      ${n.html.slice(0, 120)}`);
    });
    if (v.nodes.length > 4) console.log(`    …and ${v.nodes.length - 4} more`);
  }
}
