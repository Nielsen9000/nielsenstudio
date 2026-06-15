/* One-off: source the self-hosted fonts from Google Fonts' latin woff2 subset
   (download-to-self-host — NOT a runtime CDN, per fonts/FONTS.md) and save them
   under /fonts with the exact filenames base.css references.

   Ranges (300..600 etc.) make Google serve the VARIABLE font; a single weight
   (400) serves a static instance — which matches the spec (Mono is static 400). */
import { writeFile } from "node:fs/promises";

// A modern Chrome UA so Google returns woff2 (not ttf for legacy UAs).
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const FONTS = [
  {
    out: "Fraunces-Variable.woff2",
    css: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300..600&display=swap",
  },
  {
    out: "Inter-Variable.woff2",
    css: "https://fonts.googleapis.com/css2?family=Inter:wght@300..600&display=swap",
  },
  {
    out: "JetBrainsMono-Regular.woff2",
    css: "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400&display=swap",
  },
];

/** Pull the woff2 URL from the `/* latin *\/` @font-face block. */
function latinWoff2(css) {
  // Google emits a `/* latin */` comment immediately before each latin block.
  const idx = css.indexOf("/* latin */");
  const scope = idx >= 0 ? css.slice(idx) : css;
  const m = scope.match(/src:\s*url\((https:[^)]+\.woff2)\)/);
  return m ? m[1] : null;
}

for (const f of FONTS) {
  const cssRes = await fetch(f.css, { headers: { "User-Agent": UA } });
  if (!cssRes.ok) throw new Error(`CSS fetch failed for ${f.out}: ${cssRes.status}`);
  const css = await cssRes.text();
  const url = latinWoff2(css);
  if (!url) throw new Error(`No latin woff2 URL found for ${f.out}`);
  const fontRes = await fetch(url, { headers: { "User-Agent": UA } });
  if (!fontRes.ok) throw new Error(`Font fetch failed for ${f.out}: ${fontRes.status}`);
  const buf = Buffer.from(await fontRes.arrayBuffer());
  await writeFile(`fonts/${f.out}`, buf);
  console.log(`· fonts/${f.out}  ${(buf.length / 1024).toFixed(1)} KB`);
}
console.log("done.");
