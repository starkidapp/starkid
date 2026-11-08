// Replaces personal names / task names in the app screenshots with demo content.
const sharp = require("sharp");
const opentype = require("opentype.js");
const fs = require("fs");
const path = require("path");

const SRC = path.join(__dirname, "../screenshots");
const OUT = path.join(__dirname, "../screenshots/demo");
const FONT_DIR = path.dirname(require.resolve("@expo-google-fonts/nunito/package.json"));
const fonts = {};
const font = (w) => {
  if (!fonts[w]) {
    const dir = fs.readdirSync(FONT_DIR).find((d) => d.startsWith(String(w)) && !d.includes("Italic"));
    const buf = fs.readFileSync(path.join(FONT_DIR, dir, `Nunito_${dir}.ttf`));
    fonts[w] = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  }
  return fonts[w];
};

class Img {
  constructor(data, info) { this.d = data; this.w = info.width; this.h = info.height; }
  px(x, y) { const i = (y * this.w + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2]]; }
  set(x, y, c) { const i = (y * this.w + x) * 4; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = 255; }
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const lerpC = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");

// Background for (x, y) inside box: interpolate between pixels just outside the left/right edges.
const bgAt = (img, [x0, , x1], x, y) => lerpC(img.px(x0, y), img.px(x1, y), (x - x0) / (x1 - x0));

// Find the tight bbox of "ink" (pixels far from the background) inside an approximate box.
function inkBox(img, box, thr) {
  const [x0, y0, x1, y1] = box;
  let L = 1e9, T = 1e9, R = -1, B = -1, best = 0, color = [0, 0, 0];
  for (let y = y0; y <= y1; y++) for (let x = x0 + 1; x < x1; x++) {
    const d = dist(img.px(x, y), bgAt(img, box, x, y));
    if (d > thr) { L = Math.min(L, x); R = Math.max(R, x); T = Math.min(T, y); B = Math.max(B, y); }
    if (d > best) { best = d; color = img.px(x, y); }
  }
  return { L, T, R, B, color };
}

function erase(img, [x0, y0, x1, y1]) {
  for (let y = y0; y <= y1; y++) {
    const a = img.px(x0, y), b = img.px(x1, y);
    for (let x = x0 + 1; x < x1; x++) img.set(x, y, lerpC(a, b, (x - x0) / (x1 - x0)));
  }
}

// Size/baseline so that `str` in `weight` covers the measured ink box vertically.
function fit(str, weight, ink, fixedSize) {
  const bb = font(weight).getPath(str, 0, 0, 100).getBoundingBox();
  const size = fixedSize ?? ((ink.B - ink.T + 1) / (bb.y2 - bb.y1)) * 100;
  return { size, baseline: ink.T - (bb.y1 * size) / 100, left: ink.L - (bb.x1 * size) / 100 };
}

function textSvg(str, weight, x, y, size, color) {
  return font(weight).getPath(str, x, y, size).toSVG(2).replace("<path", `<path fill="${color}"`);
}

// One text replacement. `old` = the original string (to measure font size), `box` = approx region.
function replace(img, svg, { box, old, text, weight = 600, thr = 90, strike = false, pad = 6, sizeFrom }) {
  const ink = inkBox(img, box, thr);
  if (ink.R < 0) throw new Error(`no ink found for "${old}"`);
  const f = fit(old, weight, ink, sizeFrom && fit(sizeFrom.old, weight, sizeFrom.ink).size);
  const w = font(weight).getAdvanceWidth(text, f.size);
  const oldW = ink.R - ink.L;
  const eraseBox = [Math.max(box[0], ink.L - pad), box[1], Math.min(box[2], Math.max(ink.R + pad, Math.round(f.left + w + pad))), box[3]];
  erase(img, eraseBox);
  const color = hex(ink.color);
  svg.push(textSvg(text, weight, f.left, f.baseline, f.size, color));
  if (strike) {
    const y = f.baseline - f.size * 0.3;
    svg.push(`<rect x="${f.left - 2}" y="${y}" width="${w + 4}" height="${Math.max(3, f.size * 0.06)}" fill="${color}"/>`);
  }
  return { ink, f, w, oldW };
}

// ── demo content ──────────────────────────────────────────────────────────
const KIDS = { Zahi: "Leo", Emin: "Mia", Hadi: "Sam" };
const HEADER_ZAHI = { box: [500, 215, 700, 300], old: "Zahi", text: "Leo", weight: 600 };

const EDITS = {
  "IMG_2853.PNG": [
    { box: [150, 1160, 350, 1245], old: "Zahi", text: KIDS.Zahi },
    { box: [560, 1160, 760, 1245], old: "Emin", text: KIDS.Emin },
    { box: [975, 1160, 1140, 1245], old: "Hadi", text: KIDS.Hadi },
    { box: [228, 1650, 800, 1740], old: "Prayers", text: "Morning routine" },
    { box: [228, 1870, 820, 1962], old: "Going mosque", text: "Tidy up toys" },
    { box: [228, 2093, 820, 2185], old: "Reciting Quran", text: "Feed the pet" },
    { box: [228, 2314, 820, 2405], old: "Friday task", text: "Weekend chores" },
  ],
  "IMG_2854.PNG": [
    HEADER_ZAHI,
    { box: [170, 795, 330, 885], old: "Zahi", text: KIDS.Zahi },
    { box: [570, 795, 740, 885], old: "Emin", text: KIDS.Emin },
    { box: [975, 795, 1140, 885], old: "Hadi", text: KIDS.Hadi },
    { box: [255, 1850, 870, 1928], old: "After bath dress in", text: "Helped little sister" },
    { box: [255, 1930, 870, 2004], old: "vattakotta", text: "get ready for school", sizeOld: "After bath dress in" },
    { box: [255, 2162, 870, 2234], old: "dish wash", text: "Washed the dishes" },
    { box: [255, 2394, 870, 2466], old: "hadis work", text: "Helped grandma" },
  ],
  "IMG_2855.PNG": [
    HEADER_ZAHI,
    { box: [240, 680, 700, 762], old: "Prayers", text: "Morning routine" },
    { box: [150, 1030, 340, 1100], old: "Subhi", text: "Brush teeth", strike: true, thr: 60 },
    { box: [150, 1265, 340, 1337], old: "Duhar", text: "Make bed", strike: true, thr: 60 },
    { box: [150, 1498, 420, 1568], old: "Asr", text: "Wash up" },
    { box: [150, 1730, 420, 1800], old: "Magrib", text: "Eat breakfast" },
    { box: [150, 1962, 480, 2030], old: "Isha", text: "Pack school bag" },
    { box: [240, 2272, 800, 2347], old: "Going mosque", text: "Tidy up toys" },
    { box: [240, 2492, 800, 2567], old: "Reciting Quran", text: "Feed the pet" },
  ],
  "IMG_2856.PNG": [
    HEADER_ZAHI,
    { box: [240, 346, 800, 417], old: "Going mosque", text: "Tidy up toys" },
    { box: [240, 569, 800, 643], old: "Reciting Quran", text: "Feed the pet" },
    { box: [240, 789, 800, 863], old: "Friday task", text: "Weekend chores" },
    { box: [240, 2116, 800, 2187], old: "Madrasa", text: "Music practice" },
  ],
  "IMG_2858.PNG": [
    { box: [245, 885, 492, 962], old: "Zahi · 156", text: "Leo · 156", weight: 800 },
    { box: [355, 1725, 600, 1815], old: "Zahi", text: KIDS.Zahi, weight: 800 },
  ],
  "IMG_2859.PNG": [
    { box: [375, 485, 600, 567], old: "Zahi", text: KIDS.Zahi },
    { box: [375, 740, 600, 820], old: "Emin", text: KIDS.Emin },
    { box: [375, 990, 600, 1070], old: "Hadi", text: KIDS.Hadi },
  ],
};

// Welcome pills: keep "Welcome," / the Arabic greeting and the 👋 emoji, swap "Queen👸" for "Sara".
async function pill(file, svg, img, layers) {
  const box = file === "IMG_2851.PNG" ? [362, 1252, 848, 1306] : [395, 1250, 810, 1308];
  const crop = (x0, x1) => sharp(path.join(SRC, file)).extract({ left: x0, top: box[1], width: x1 - x0, height: box[3] - box[1] }).toBuffer();
  if (file === "IMG_2851.PNG") {
    const welcome = inkBox(img, [362, 1252, 576, 1306], 90);
    const f = fit("Welcome,", 600, { ...welcome, R: welcome.R });
    const color = hex(welcome.color);
    const wave = await crop(770, 835);
    const welcomeImg = await crop(welcome.L - 2, welcome.R + 2);
    const space = f.size * 0.28;
    const nameW = font(600).getAdvanceWidth("Sara", f.size);
    const total = (welcome.R - welcome.L + 4) + space + nameW + space + 65;
    erase(img, box);
    let x = Math.round(603 - total / 2);
    layers.push({ input: welcomeImg, left: x, top: box[1] });
    x += welcome.R - welcome.L + 4 + space;
    svg.push(textSvg("Sara", 600, x, f.baseline, f.size, color));
    x += nameW + space;
    layers.push({ input: wave, left: Math.round(x), top: box[1] });
  } else {
    const arabic = inkBox(img, [670, 1250, 808, 1308], 90);
    const latin = inkBox(img, [535, 1250, 670, 1308], 90); // "Queen"
    const f = fit("Queen", 600, latin);
    const color = hex(latin.color);
    const wave = await crop(410, 475);
    const arabicImg = await crop(arabic.L - 2, arabic.R + 2);
    const space = f.size * 0.28;
    const nameW = font(600).getAdvanceWidth("Sara", f.size);
    const total = 65 + space + nameW + space + (arabic.R - arabic.L + 4);
    erase(img, box);
    let x = Math.round(603 - total / 2);
    layers.push({ input: wave, left: x, top: box[1] });
    x += 65 + space;
    svg.push(textSvg("Sara", 600, x, f.baseline, f.size, color));
    x += nameW + space;
    layers.push({ input: arabicImg, left: Math.round(x), top: box[1] });
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const files = fs.readdirSync(SRC).filter((f) => /\.png$/i.test(f)).sort();
  for (const file of files) {
    const { data, info } = await sharp(path.join(SRC, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const img = new Img(data, info);
    const svg = [], layers = [];
    const measured = {};
    if (file === "IMG_2851.PNG" || file === "IMG_2852.PNG") await pill(file, svg, img, layers);
    for (const e of EDITS[file] || []) {
      const sizeFrom = e.sizeOld ? measured[e.sizeOld] : undefined;
      const r = replace(img, svg, { ...e, sizeFrom });
      measured[e.old] = { old: e.old, ink: r.ink };
      console.log(file, `"${e.old}" → "${e.text}"`, `size ${r.f.size.toFixed(1)}`, `ink ${r.ink.L},${r.ink.T}-${r.ink.R},${r.ink.B}`);
    }
    const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}">${svg.join("")}</svg>`;
    await sharp(img.d, { raw: { width: info.width, height: info.height, channels: 4 } })
      .composite([...layers, { input: Buffer.from(overlay), left: 0, top: 0 }])
      .png().toFile(path.join(OUT, file.replace(/\.PNG$/, ".png")));
  }
})();
