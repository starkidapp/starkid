// Generates paid-ad creatives for StarBo (Meta, Google App Campaigns, TikTok, Pinterest):
//   node store-assets/generate-ad-creatives.js
// Output: store-assets/social/ads/*
// Story/Reel ads (1080x1920) reuse store-assets/screenshots/png/android-phone/* as-is.
const sharp = require("sharp");
const path = require("path");
const fs = require("fs");
const ROOT = path.join(__dirname, "..");
const SHOTS = path.join(ROOT, "store-assets/screenshots/png/android-phone");
const LOGO = path.join(ROOT, "assets/images/starbo-logo.png");
const OUT = path.join(ROOT, "store-assets/social/ads");
const FONT = "Avenir Next", BG_TOP = "#3B1F8F", BG_BOTTOM = "#6C63FF", YELLOW = "#FFD166";
fs.mkdirSync(OUT, { recursive: true });

// Each ad: a parent-focused hook (line1 white, line2 yellow) + the matching screenshot.
const ADS = [
  { id: "1-no-nagging", shot: "2-celebrate.png", l1: "Chores done.", l2: "Zero nagging.", sub: "Kids earn stars for every task" },
  { id: "2-kids-ask", shot: "3-kid-tasks.png", l1: "Now my kids ask", l2: "for their chores", sub: "Turn routines into a star game" },
  { id: "3-parent-control", shot: "5-parent.png", l1: "You set the tasks.", l2: "They earn the stars.", sub: "PIN-protected parent dashboard" },
  { id: "4-leaderboard", shot: "6-leaderboard.png", l1: "Siblings competing", l2: "to do MORE chores?", sub: "Friendly monthly family leaderboard" },
  { id: "5-routines", shot: "1-home.png", l1: "Morning & bedtime", l2: "routines, sorted", sub: "Brush teeth ⭐ Make bed ⭐ Homework ⭐" },
];
// Phone frame inside the 1080x1920 store screenshots.
const PHONE = { left: 196, top: 389, width: 690, height: 1462 };

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
function starPath(cx, cy, r) {
  const p = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    p.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `M${p.join("L")}Z`;
}
function bg(w, h) {
  const u = Math.min(w, h) / 100;
  const stars = [[0.05,0.12,3,0.45],[0.93,0.08,3.5,0.35],[0.95,0.55,2.5,0.3],[0.04,0.7,2.5,0.3]]
    .map(([x,y,r,o]) => `<path d="${starPath(x*w,y*h,r*u)}" fill="${YELLOW}" opacity="${o}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0" stop-color="${BG_TOP}"/><stop offset="1" stop-color="${BG_BOTTOM}"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <circle cx="${w*1.02}" cy="${h*0.12}" r="${Math.max(w,h)*0.32}" fill="#fff" opacity="0.06"/>
    <circle cx="${w*0.1}" cy="${h*0.98}" r="${Math.max(w,h)*0.3}" fill="${YELLOW}" opacity="0.08"/>
    ${stars}</svg>`;
}
// Crop the phone and mask its rounded corners so the source background doesn't show.
const phone = (shot, height) => {
  const mask = `<svg xmlns="http://www.w3.org/2000/svg" width="${PHONE.width}" height="${PHONE.height}">
    <rect width="100%" height="100%" rx="92" fill="#fff"/></svg>`;
  return sharp(path.join(SHOTS, shot)).extract(PHONE).ensureAlpha()
    .composite([{ input: Buffer.from(mask), blend: "dest-in" }]).png().toBuffer()
    .then((b) => sharp(b).resize({ height }).png().toBuffer());
};
// Yellow pill "Free on iOS & Android" call-to-action.
function pill(x, y, fs, anchor = "middle") {
  const w = fs * 13.2, h = fs * 2, left = anchor === "middle" ? x - w / 2 : x;
  return `<rect x="${left}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${YELLOW}"/>
    <text x="${left + w / 2}" y="${y + h * 0.66}" font-size="${fs}" font-weight="800" fill="${BG_TOP}" text-anchor="middle">Free on iOS &amp; Android</text>`;
}
// White card with the download QR code (points at the platform-redirect page) and a caption.
const QR = path.join(ROOT, "store-assets/starbo-download-qr.png");
async function qrCard(size) {
  const pad = Math.round(size * 0.07), cap = Math.round(size * 0.16), w = size + pad * 2, h = size + pad * 2 + cap;
  const card = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <rect width="${w}" height="${h}" rx="${pad * 2}" fill="#fff"/>
    <text x="${w / 2}" y="${size + pad + cap * 0.78}" text-anchor="middle" font-family="${FONT}" font-size="${Math.round(cap * 0.62)}" font-weight="800" fill="${BG_TOP}">Scan to download</text></svg>`;
  return { input: await sharp(Buffer.from(card)).composite([{ input: await sharp(QR).resize(size).toBuffer(), left: pad, top: pad }]).png().toBuffer(), w, h };
}

const save = (img, f) => img.flatten({ background: BG_TOP }).removeAlpha().png().toFile(path.join(OUT, f));

// Vertical layout: headline on top, phone below (cropped by bottom edge).
async function portrait(ad, w, h, suffix) {
  const fs1 = Math.round(w * (h > w ? 0.085 : 0.075)), fs2 = Math.round(fs1 * 0.42);
  const top = Math.round(h * 0.075);
  const phoneTop = top + fs1 * 2.2 + fs2 * 1.6 + fs2 * 2.4;
  const ph = await phone(ad.shot, Math.round((h - phoneTop) * 1.12));
  const pw = (await sharp(ph).metadata()).width;
  const crop = await sharp(ph).extract({ left: 0, top: 0, width: pw, height: Math.round(h - phoneTop) }).toBuffer();
  const qr = await qrCard(Math.round(w * 0.19));
  const t = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g font-family="${FONT}" text-anchor="middle">
    <text x="${w/2}" y="${top + fs1}" font-size="${fs1}" font-weight="800" fill="#fff">${esc(ad.l1)}</text>
    <text x="${w/2}" y="${top + fs1 * 2.05}" font-size="${fs1}" font-weight="800" fill="${YELLOW}">${esc(ad.l2)}</text>
    <text x="${w/2}" y="${top + fs1 * 2.05 + fs2 * 1.7}" font-size="${fs2}" font-weight="600" fill="#fff" opacity="0.92">${esc(ad.sub)}</text>
    ${pill(w / 2, top + fs1 * 2.05 + fs2 * 2.6, Math.round(fs2 * 0.85))}
  </g></svg>`;
  await save(sharp(Buffer.from(bg(w, h))).composite([
    { input: Buffer.from(t), left: 0, top: 0 },
    { input: crop, left: Math.round((w - pw) / 2), top: Math.round(phoneTop) },
    { input: qr.input, left: w - qr.w - Math.round(w * 0.03), top: h - qr.h - Math.round(w * 0.03) },
  ]), `${ad.id}-${suffix}.png`);
}

// Landscape layout: text + logo on the left, phone on the right.
async function landscape(ad, w, h, suffix) {
  const fs1 = Math.round(h * 0.11), fs2 = Math.round(fs1 * 0.45);
  const ph = await phone(ad.shot, Math.round(h * 1.15));
  const pw = (await sharp(ph).metadata()).width;
  const crop = await sharp(ph).extract({ left: 0, top: 0, width: pw, height: Math.round(h * 0.9) }).toBuffer();
  const logoSize = Math.round(h * 0.2), x = Math.round(w * 0.06);
  const logo = await sharp(LOGO).resize(logoSize).toBuffer();
  const y0 = Math.round(h * 0.42);
  const qr = await qrCard(Math.round(h * 0.2));
  const t = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g font-family="${FONT}">
    <text x="${x}" y="${y0}" font-size="${fs1}" font-weight="800" fill="#fff">${esc(ad.l1)}</text>
    <text x="${x}" y="${y0 + fs1 * 1.08}" font-size="${fs1}" font-weight="800" fill="${YELLOW}">${esc(ad.l2)}</text>
    <text x="${x}" y="${y0 + fs1 * 1.08 + fs2 * 1.8}" font-size="${fs2}" font-weight="600" fill="#fff" opacity="0.92">${esc(ad.sub)}</text>
    ${pill(x, y0 + fs1 * 1.08 + fs2 * 2.8, Math.round(fs2 * 0.85), "start")}
  </g></svg>`;
  await save(sharp(Buffer.from(bg(w, h))).composite([
    { input: logo, left: x - Math.round(logoSize * 0.12), top: Math.round(h * 0.04) },
    { input: Buffer.from(t), left: 0, top: 0 },
    { input: crop, left: Math.round(w * 0.97 - pw), top: Math.round(h * 0.1) },
    { input: qr.input, left: Math.round(w * 0.97 - pw - qr.w - w * 0.03), top: Math.round(h * 0.04) },
  ]), `${ad.id}-${suffix}.png`);
}

(async () => {
  for (const ad of ADS) {
    await portrait(ad, 1080, 1350, "feed-1080x1350");   // Meta / Instagram feed (4:5), Pinterest
    await portrait(ad, 1080, 1080, "square-1080x1080"); // Meta, Google App Campaigns, X
    await landscape(ad, 1200, 628, "landscape-1200x628"); // Google App Campaigns, Facebook link ads
  }
  console.log(fs.readdirSync(OUT).sort().join("\n"));
})();
