// "One app, two areas" promo (~28 s) cut from the real screen recording of StarBo.
// Shows that parents and kids use the SAME app on one family device:
//   Parent Area (PIN) → add kids & tasks → Kids Area (kid's PIN) → tick tasks → Parent Area → crown the winner.
// usage (needs sharp + ffmpeg-static + git):
//   node store-assets/generate-one-app-video.js            → store-assets/social/videos/starbo-one-app-two-areas.mp4
//   node store-assets/generate-one-app-video.js --frame <seconds> <out.png>
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const ffmpeg = require("ffmpeg-static");
const C = require("./generate-cartoon-video.js");
const { W, H, FPS, FONT, YELLOW, INK, clamp, prog, lerp, easeOut, easeOutBack, easeOutBounce, hop, blinking, starPath } = C;

const ROOT = path.join(__dirname, "..");
const REC = path.join(ROOT, "ScreenRecording_10-23-2026 11-57-03_1 (1).MP4");
const OUT = path.join(__dirname, "social/videos/starbo-one-app-two-areas.mp4");
const WORK = path.join(require("os").tmpdir(), "starbo-one-app-clips");
// The recording predates the logo fix: this commit has the old logo, used to find and repaint it.
const OLD_LOGO_COMMIT = "b2345a8";

// Recording is 1206×2622; drop the iOS status bar (time, recording dot).
const RW = 1206, RH = 2622, CROP_TOP = 165;
const SW = 600, SH = Math.round((SW * (RH - CROP_TOP)) / RW);
const PX = (W - SW) / 2, PY = 615, BEZEL = 16;
const XW = Math.round(SW * 1.25); // extracted frame width

const PARENT = { label: "Parent Area", color: "#F28C28", icon: "lock" };
const KIDS = { label: "Kids Area", color: "#6C63FF", icon: "star" };
// start/len in recording seconds; speed = how much faster than real time. Never use 0:20–1:30 (personal email).
const CLIPS = [
  { start: 92.8, len: 4.6, speed: 1.8, area: "both", title: "One app, two areas", sub: "Parents start in Parent Area", logo: true },
  { start: 138, len: 12, speed: 4, area: PARENT, title: "Add your kids", sub: "Each kid gets their own PIN" },
  { start: 160, len: 24, speed: 8, area: PARENT, title: "Add tasks &amp; stars", sub: "Morning routine, homework…" },
  { start: 223.3, len: 8, speed: 3, area: KIDS, title: "Kids open Kids Area", sub: "Same app: tap picture + PIN", logo: true },
  { start: 238, len: 12, speed: 2.4, area: KIDS, title: "Tick tasks, earn stars!", sub: "Every task gets a celebration" },
  { start: 264.3, len: 3.6, speed: 1.4, area: PARENT, title: "Parents check progress", sub: "Back to Parent Area", logo: true },
  { start: 303, len: 8, speed: 2.3, area: PARENT, title: "End the challenge", sub: "…and crown the winner!" },
];
const INTRO = 2.2, OUTRO = 3.6, SWAP = 0.4;
for (const c of CLIPS) c.dur = c.len / c.speed;
const TOTAL = INTRO + CLIPS.reduce((a, c) => a + c.dur, 0) + OUTRO;

// ── logo repaint ──────────────────────────────────────────────────────────
// Find where the logo sits on the home screen (navy text-plate bbox, then refine), then paste the
// fixed "B" over every extracted frame where the old "B" is clearly visible.
const raw = (b) => sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
async function navyBox(buf, maxY) {
  const { data, info } = await raw(buf);
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < Math.min(info.height, maxY); y++) for (let x = 0; x < info.width; x++) {
    const i = (y * info.width + x) * 4;
    if (data[i + 3] > 250 && Math.abs(data[i] - 0x16) < 14 && Math.abs(data[i + 1] - 0x24) < 14 && Math.abs(data[i + 2] - 0x6e) < 16) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  return { x0, y0, x1, y1 };
}
const B_REGION = { x: 345, y: 745, w: 155, h: 190 }; // the B, in 1024px logo coordinates
const B_PATCH = { x: 382, y: 787, w: 83, h: 107 };   // the repainted interior
let logoFix = null;
async function prepareLogoFix(refFrame) {
  let oldLogo;
  try { oldLogo = execFileSync("git", ["-C", ROOT, "show", `${OLD_LOGO_COMMIT}:assets/images/starbo-logo.png`], { maxBuffer: 1 << 26 }); }
  catch { console.warn("Old logo not found in git; skipping logo repaint."); return; }
  const newLogo = fs.readFileSync(path.join(ROOT, "assets/images/starbo-logo.png"));
  const ref = await sharp(refFrame).toBuffer();
  const h = (await sharp(ref).metadata()).height;
  const a = await navyBox(oldLogo, 1e9), b = await navyBox(ref, h * 0.6);
  if (b.x1 < 0) return;
  let s = (b.x1 - b.x0) / (a.x1 - a.x0), ox = b.x0 - a.x0 * s, oy = b.y0 - a.y0 * s;
  const L = await raw(oldLogo);
  const errAt = async (frameBuf, s, ox, oy) => {
    const T = await raw(frameBuf); let e = 0, n = 0;
    for (let y = B_REGION.y; y < B_REGION.y + B_REGION.h; y += 3) for (let x = B_REGION.x; x < B_REGION.x + B_REGION.w; x += 3) {
      const li = (y * L.info.width + x) * 4;
      if (L.data[li + 3] < 250) continue;
      const tx = Math.round(x * s + ox), ty = Math.round(y * s + oy);
      if (tx < 0 || ty < 0 || tx >= T.info.width || ty >= T.info.height) return 1e9;
      const ti = (ty * T.info.width + tx) * 4;
      for (let c = 0; c < 3; c++) e += Math.abs(L.data[li + c] - T.data[ti + c]); n++;
    }
    return e / n;
  };
  let best = [await errAt(ref, s, ox, oy), s, ox, oy];
  for (let ds = -0.01; ds <= 0.01; ds += 0.0025) for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) {
    const e = await errAt(ref, s + ds, ox + dx, oy + dy); if (e < best[0]) best = [e, s + ds, ox + dx, oy + dy];
  }
  [, s, ox, oy] = best;
  const pw = Math.round(B_PATCH.w * s), ph = Math.round(B_PATCH.h * s);
  const patch = await sharp(newLogo).extract({ left: B_PATCH.x, top: B_PATCH.y, width: B_PATCH.w, height: B_PATCH.h }).resize(pw, ph).png().toBuffer();
  logoFix = { s, ox, oy, patch, errAt, refErr: best[0] };
}
async function repaintLogo(file) {
  if (!logoFix) return;
  const buf = fs.readFileSync(file);
  const e = await logoFix.errAt(buf, logoFix.s, logoFix.ox, logoFix.oy);
  if (e > Math.max(18, logoFix.refErr * 2.5)) return; // logo hidden, dimmed or moving: leave frame alone
  const out = await sharp(buf).composite([{ input: logoFix.patch,
    left: Math.round(B_PATCH.x * logoFix.s + logoFix.ox), top: Math.round(B_PATCH.y * logoFix.s + logoFix.oy) }]).jpeg({ quality: 90 }).toBuffer();
  fs.writeFileSync(file, out);
}

async function extract() {
  fs.mkdirSync(WORK, { recursive: true });
  const vf = (speed) => `crop=${RW}:${RH - CROP_TOP}:0:${CROP_TOP},setpts=PTS/${speed},fps=${FPS},scale=${XW}:-2`;
  const ref = path.join(WORK, "logo-ref.jpg");
  execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-ss", "224.0", "-i", REC, "-frames:v", "1", "-vf", vf(1), "-q:v", "2", ref]);
  await prepareLogoFix(ref);
  for (const [i, c] of CLIPS.entries()) {
    const dir = path.join(WORK, `clip${i}-${c.start}-${c.len}-${c.speed}-${XW}`);
    c.dir = dir;
    if (!(fs.existsSync(dir) && fs.readdirSync(dir).length)) {
      fs.mkdirSync(dir, { recursive: true });
      execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-ss", String(c.start), "-t", String(c.len), "-i", REC, "-vf", vf(c.speed), "-q:v", "3", path.join(dir, "%04d.jpg")]);
      if (c.logo) for (const f of fs.readdirSync(dir)) await repaintLogo(path.join(dir, f));
    }
    c.frames = fs.readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort();
  }
}

const cache = new Map();
function frameHref(c, lt) {
  const f = c.frames[clamp(Math.floor(lt * FPS), 0, c.frames.length - 1)];
  const key = c.dir + f;
  if (!cache.has(key)) {
    if (cache.size > 40) cache.delete(cache.keys().next().value);
    cache.set(key, "data:image/jpeg;base64," + fs.readFileSync(path.join(c.dir, f)).toString("base64"));
  }
  return cache.get(key);
}

// ── layers ────────────────────────────────────────────────────────────────
function phone(c, lt, dx) {
  return `<g transform="translate(${dx} 0)">
    <rect x="${PX - BEZEL}" y="${PY - BEZEL}" width="${SW + BEZEL * 2}" height="${SH + BEZEL * 2}" rx="64" fill="#15122B" filter="url(#shadow)"/>
    <image href="${frameHref(c, lt)}" x="${PX}" y="${PY}" width="${SW}" height="${SH}" clip-path="url(#screen)" preserveAspectRatio="none"/></g>`;
}
const extraDefs = `<defs><clipPath id="screen"><rect x="${PX}" y="${PY}" width="${SW}" height="${SH}" rx="50"/></clipPath>
  <linearGradient id="band" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3B1F8F" stop-opacity="0.97"/><stop offset="1" stop-color="#3D2196" stop-opacity="0.9"/></linearGradient></defs>`;

const lockIcon = (x, y, s, col) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-9,-2 L-9,-10 A9,9 0 0 1 9,-10 L9,-2" fill="none" stroke="${col}" stroke-width="4.5"/>
  <rect x="-13" y="-3" width="26" height="20" rx="5" fill="${col}"/></g>`;
const starIcon = (x, y, s, col) => `<path d="${starPath(x, y, 15 * s)}" fill="${col}"/>`;
// A pill like the app's own home buttons: purple Kids Area, orange Parent Area.
function areaPill(area, cx, cy, scale = 1, dim = false) {
  const w = 390;
  return `<g transform="translate(${cx} ${cy}) scale(${scale})" opacity="${dim ? 0.35 : 1}">
    <rect x="${-w / 2}" y="-40" width="${w}" height="80" rx="40" fill="${area.color}" stroke="#fff" stroke-width="5"/>
    ${area.icon === "lock" ? lockIcon(-w / 2 + 52, 2, 1.25, "#fff") : starIcon(-w / 2 + 52, 0, 1.45, "#fff")}
    <text x="30" y="14" text-anchor="middle" font-family="${FONT}" font-size="40" font-weight="800" fill="#fff">${area.label}</text></g>`;
}
function caption(c, lt, i) {
  const p1 = easeOutBack(prog(lt, 0.05, 0.4)), p2 = easeOutBack(prog(lt, 0.22, 0.4));
  const prevArea = i > 0 ? CLIPS[i - 1].area : null;
  const changed = c.area !== prevArea;
  const pp = changed ? easeOutBack(prog(lt, 0.1, 0.45)) : 1;
  let pills;
  if (c.area === "both") {
    const sel = lt > c.dur * 0.45; // Parent Area gets tapped
    pills = `${areaPill(KIDS, 315, 540, pp * 0.8, sel)}${areaPill(PARENT, 765, 540, pp * (0.8 + 0.08 * hop(lt, c.dur * 0.45, 0.35)), false)}`;
  } else {
    pills = areaPill(c.area, 540, 540, pp * (1 + 0.1 * (changed ? hop(lt, 0.45, 0.35) : 0)));
  }
  return `<rect width="${W}" height="500" fill="url(#band)"/>
    <g transform="translate(540 330) scale(${p1})" opacity="${clamp(p1 * 3)}"><text text-anchor="middle" font-family="${FONT}" font-size="80" font-weight="800" fill="#fff">${c.title}</text></g>
    <g transform="translate(540 412) scale(${p2})" opacity="${clamp(p2 * 3)}"><text text-anchor="middle" font-family="${FONT}" font-size="46" font-weight="700" fill="${YELLOW}">${c.sub}</text></g>
    ${pills}`;
}
function progressBar(i, lt, c) {
  const n = CLIPS.length, gap = 12, w = (600 - gap * (n - 1)) / n;
  return CLIPS.map((cl, j) => {
    const x = 240 + j * (w + gap), fill = j < i ? 1 : j === i ? clamp(lt / c.dur) : 0;
    const col = cl.area === KIDS ? "#A5A0FF" : YELLOW;
    return `<rect x="${x}" y="1862" width="${w}" height="10" rx="5" fill="#fff" opacity="0.25"/><rect x="${x}" y="1862" width="${w * fill}" height="10" rx="5" fill="${col}"/>`;
  }).join("");
}

function intro(t) {
  const drop = easeOutBounce(prog(t, 0, 0.8));
  const pills = easeOutBack(prog(t, 1.0, 0.45));
  return `${C.mascot(540, lerp(-300, 720, drop), 230, { rot: 7 * Math.sin(t * 5), blink: blinking(t, [1.6]), mouth: 0.8 + 0.2 * Math.sin(t * 9) })}
    ${[["One app", "#fff", 1150, 140], ["for the whole family", YELLOW, 1260, 76]].map(([s, col, y, fs], i) => {
      const p = easeOutBack(prog(t, 0.45 + i * 0.25, 0.4));
      return `<g transform="translate(540 ${y}) scale(${p})" opacity="${clamp(p * 3)}"><text text-anchor="middle" font-family="${FONT}" font-size="${fs}" font-weight="800" fill="${col}">${s}</text></g>`;
    }).join("")}
    ${pills > 0 ? areaPill(KIDS, 315, 1420, pills * 0.85) + areaPill(PARENT, 765, 1420, pills * 0.85) : ""}`;
}

function frame(t) {
  let body;
  if (t < INTRO) body = intro(t);
  else if (t >= TOTAL - OUTRO) body = C.sceneEnd(13 + (t - (TOTAL - OUTRO)));
  else {
    let start = INTRO, i = 0;
    while (t >= start + CLIPS[i].dur) start += CLIPS[i++].dur;
    const c = CLIPS[i], lt = t - start;
    const inP = easeOut(prog(lt, 0, SWAP));
    let phones = "";
    if (i > 0 && lt < SWAP) phones += phone(CLIPS[i - 1], CLIPS[i - 1].dur - 0.01, -W * inP);
    phones += phone(c, lt, i === 0 ? 0 : W * (1 - inP));
    if (i === 0) phones = `<g opacity="${clamp(lt / 0.3)}">${phones}</g>`;
    body = phones + caption(c, lt, i) + progressBar(i, lt, c);
  }
  const fade = Math.max(0, ...[INTRO, TOTAL - OUTRO].map((x) => 1 - Math.abs(t - x) / 0.18));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    ${C.defs}${extraDefs}${C.background(t)}${body}
    ${fade > 0 ? `<rect width="${W}" height="${H}" fill="${C.BG_TOP}" opacity="${fade}"/>` : ""}</svg>`;
}

(async () => {
  await extract();
  const [flag, sec, png] = process.argv.slice(2);
  if (flag === "--frame") return sharp(Buffer.from(frame(Number(sec)))).png().toFile(png);
  console.log(`total ${TOTAL.toFixed(1)} s, logo repaint ${logoFix ? "on" : "off"}`);
  const ff = spawn(ffmpeg, [
    "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-",
    "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-preset", "medium", "-maxrate", "5M", "-bufsize", "10M",
    "-c:a", "aac", "-shortest", "-movflags", "+faststart", OUT,
  ], { stdio: ["pipe", "ignore", "ignore"] });
  const n = Math.round(TOTAL * FPS);
  for (let f = 0; f < n; f++) {
    const buf = await sharp(Buffer.from(frame(f / FPS))).ensureAlpha().raw().toBuffer();
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log(`✅ ${OUT}`);
})();
