// Generates social media profile images for StarBo:
//   node store-assets/generate-social-assets.js
// Output: store-assets/social/*
const sharp = require("sharp");
const path = require("path");
const fs = require("fs");
const ROOT = path.join(__dirname, "..");
const LOGO = path.join(ROOT, "assets/images/starbo-logo.png");
const OUT = path.join(ROOT, "store-assets/social");
const FONT = "Avenir Next", BG_TOP = "#3B1F8F", BG_BOTTOM = "#6C63FF", YELLOW = "#FFD166";
fs.mkdirSync(OUT, { recursive: true });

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
  const stars = [[0.05,0.25,4,0.45],[0.95,0.2,5,0.35],[0.92,0.6,3.5,0.3],[0.08,0.6,3,0.3]]
    .map(([x,y,r,o]) => `<path d="${starPath(x*w,y*h,r*u)}" fill="${YELLOW}" opacity="${o}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0" stop-color="${BG_TOP}"/><stop offset="1" stop-color="${BG_BOTTOM}"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <circle cx="${w*1.02}" cy="${h*0.12}" r="${Math.max(w,h)*0.32}" fill="#fff" opacity="0.06"/>
    <circle cx="${w*0.85}" cy="${h*0.95}" r="${Math.max(w,h)*0.3}" fill="${YELLOW}" opacity="0.08"/>
    ${stars}</svg>`;
}
const save = (img, f) => img.flatten({ background: BG_TOP }).removeAlpha().png().toFile(path.join(OUT, f));

// Square profile picture: logo kept inside the circle crop.
async function profile(size, f) {
  const logo = await sharp(LOGO).resize(Math.round(size * 0.82)).toBuffer();
  const off = Math.round(size * 0.09);
  await save(sharp(Buffer.from(bg(size, size).replace(/<path[^>]*\/>/g, ""))).composite([{ input: logo, left: off, top: off }]), f);
}

// Banner: logo + tagline, centred inside a safe box (sx, sy, sw, sh).
async function banner({ w, h, f, safe }) {
  const [sx, sy, sw, sh] = safe || [0, 0, w, h];
  const logoSize = Math.round(sh * 0.85);
  const fs1 = Math.round(sh * 0.2), fs2 = Math.round(fs1 * 0.42);
  const textW = fs1 * 5.6;
  const total = logoSize + sh * 0.08 + textW;
  const lx = Math.round(sx + (sw - total) / 2), ly = Math.round(sy + (sh - logoSize) / 2);
  const tx = lx + logoSize + sh * 0.08, ty = sy + sh / 2 - fs1 * 0.35;
  const logo = await sharp(LOGO).resize(logoSize).toBuffer();
  const text = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g font-family="${FONT}">
    <text x="${tx}" y="${ty}" font-size="${fs1}" font-weight="800" fill="#fff">Turn tasks</text>
    <text x="${tx}" y="${ty + fs1 * 1.05}" font-size="${fs1}" font-weight="800" fill="${YELLOW}">into stars</text>
    <text x="${tx + 4}" y="${ty + fs1 * 1.05 + fs2 * 2}" font-size="${fs2}" font-weight="600" fill="#fff" opacity="0.9">Fun rewards that help kids build good habits</text>
  </g></svg>`;
  await save(sharp(Buffer.from(bg(w, h))).composite([{ input: logo, left: lx, top: ly }, { input: Buffer.from(text), left: 0, top: 0 }]), f);
}

(async () => {
  await profile(1080, "profile-picture-1080.png");
  await profile(400, "profile-picture-400.png");
  // Facebook cover: mobile shows only the centre ~1230px; profile photo covers bottom-left on desktop.
  await banner({ w: 1640, h: 624, f: "facebook-cover-1640x624.png", safe: [300, 60, 1040, 420] });
  await banner({ w: 1500, h: 500, f: "x-twitter-header-1500x500.png", safe: [250, 60, 1000, 340] });
  await banner({ w: 1584, h: 396, f: "linkedin-banner-1584x396.png", safe: [350, 40, 1000, 316] });
  // YouTube: safe area is the centre 1546×423.
  await banner({ w: 2560, h: 1440, f: "youtube-banner-2560x1440.png", safe: [507, 508, 1546, 423] });
  // Pinterest / Instagram portrait post: logo + tagline stacked.
  const w = 1080, h = 1350, logo = await sharp(LOGO).resize(640).toBuffer();
  const t = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g font-family="${FONT}" text-anchor="middle">
    <text x="540" y="900" font-size="104" font-weight="800" fill="#fff">Turn tasks</text>
    <text x="540" y="1010" font-size="104" font-weight="800" fill="${YELLOW}">into stars</text>
    <text x="540" y="1100" font-size="40" font-weight="600" fill="#fff" opacity="0.9">Fun rewards that help kids build good habits</text>
    <text x="540" y="1220" font-size="36" font-weight="700" fill="#fff" opacity="0.8">Free on the App Store &amp; Google Play</text>
  </g></svg>`;
  await save(sharp(Buffer.from(bg(w, h))).composite([{ input: logo, left: 220, top: 110 }, { input: Buffer.from(t), left: 0, top: 0 }]), "launch-post-1080x1350.png");
  console.log(fs.readdirSync(OUT).join("\n"));
})();
