// Generate the favicon set from the serif N monogram.
//
//   node scripts/favicons.mjs
//
// Writes to the site root: favicon.svg, favicon-48x48.png, favicon-96x96.png,
// favicon-192x192.png, apple-touch-icon.png (180x180) and favicon.ico
// (16 + 32 + 48 px, PNG-encoded entries).
//
// The glyph path is the same N as assets/logo-monogram.svg, but drawn on a
// solid page-background fill and scaled to ~74% of the tile so it stays
// legible at 16 px (Google crops search-result favicons to a small square,
// and Android/iOS mask them, so the background is full-bleed, no border).

import { writeFileSync } from "node:fs";
import { chromium } from "playwright";

const ROOT = new URL("../", import.meta.url);

// Brand tokens (css/tokens.css)
const BG = "#0d0d0f";
const INK = "#f4f2ec";

// N glyph outline in font units: bbox x 33..1318, y 0..1400 (y-up).
const GLYPH =
  "M434 6Q434 4 432.0 2.0Q430 0 426 0H42Q37 0 35.0 2.0Q33 4 33 6Q33 10 44 14L104 31Q148 45 178.0 76.0Q208 107 208 163V1179Q208 1193 206.5 1199.5Q205 1206 195 1221L102 1374Q98 1382 94.0 1388.0Q90 1394 90 1397Q90 1399 91.5 1399.5Q93 1400 98 1400H403Q409 1400 413.5 1395.0Q418 1390 425 1378L1139 187L1124 157V1237Q1124 1294 1094.0 1325.0Q1064 1356 1018 1369L928 1386Q918 1390 918 1394Q918 1396 920.0 1398.0Q922 1400 926 1400H1310Q1314 1400 1316.0 1398.0Q1318 1396 1318 1394Q1318 1390 1308 1386L1248 1369Q1204 1356 1174.0 1325.0Q1144 1294 1144 1237V196Q1144 184 1147.5 174.5Q1151 165 1156 157L1227 43Q1237 25 1241.0 17.0Q1245 9 1245 6Q1245 3 1242.5 1.5Q1240 0 1233 0H946Q932 0 932 14Q932 20 929.5 28.5Q927 37 922 43L186 1249H227V163Q227 107 257.5 75.5Q288 44 332 31L424 14Q434 10 434 6Z";

const BBOX = { x0: 33, x1: 1318, y0: 0, y1: 1400 };
const TARGET_H = 74; // of a 100-unit tile
const s = TARGET_H / (BBOX.y1 - BBOX.y0);
const w = (BBOX.x1 - BBOX.x0) * s;
const tx = (100 - w) / 2 - BBOX.x0 * s;
const ty = (100 + TARGET_H) / 2; // matrix flips y: y_svg = ty - s * y_font

const r = (n) => Number(n.toFixed(3));
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="Nielsen Studio">
<rect width="100" height="100" fill="${BG}"/>
<path transform="matrix(${r(s)} 0 0 ${r(-s)} ${r(tx)} ${r(ty)})" fill="${INK}" d="${GLYPH}"/>
</svg>
`;

const out = (name, data) => {
  writeFileSync(new URL(name, ROOT), data);
  console.log("wrote", name);
};

out("favicon.svg", SVG);

const browser = await chromium.launch();
const page = await browser.newPage({
  deviceScaleFactor: 1,
  viewport: { width: 512, height: 512 },
});
await page.setContent(
  `<!doctype html><html><head><style>
     html,body{margin:0;background:${BG}}
     svg{display:block}
   </style></head><body>${SVG}</body></html>`,
);

async function png(size) {
  await page.$eval(
    "svg",
    (el, px) => {
      el.setAttribute("width", px);
      el.setAttribute("height", px);
    },
    size,
  );
  return page.locator("svg").screenshot({ type: "png", omitBackground: false });
}

const sizes = [16, 32, 48, 96, 180, 192];
const pngs = {};
for (const size of sizes) pngs[size] = await png(size);
await browser.close();

out("favicon-48x48.png", pngs[48]);
out("favicon-96x96.png", pngs[96]);
out("favicon-192x192.png", pngs[192]);
out("apple-touch-icon.png", pngs[180]);

// ICO container with PNG-encoded entries (supported since Windows Vista and
// by every current browser that still asks for /favicon.ico).
function ico(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(entries.length, 4);
  const dir = Buffer.alloc(16 * entries.length);
  let offset = header.length + dir.length;
  entries.forEach(([size, buf], i) => {
    const o = i * 16;
    dir.writeUInt8(size === 256 ? 0 : size, o); // width
    dir.writeUInt8(size === 256 ? 0 : size, o + 1); // height
    dir.writeUInt8(0, o + 2); // palette
    dir.writeUInt8(0, o + 3); // reserved
    dir.writeUInt16LE(1, o + 4); // planes
    dir.writeUInt16LE(32, o + 6); // bpp
    dir.writeUInt32LE(buf.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += buf.length;
  });
  return Buffer.concat([header, dir, ...entries.map(([, b]) => b)]);
}

out("favicon.ico", ico([[16, pngs[16]], [32, pngs[32]], [48, pngs[48]]]));
