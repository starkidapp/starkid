// Status / Stories promo cut from a real screen recording of the app.
// usage: node status.js [--frame <seconds> <out.png>]
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const ffmpeg = require("ffmpeg-static");
const C = require("./generate-cartoon-video.js");
const { W, H, FPS, FONT, YELLOW, clamp, prog, lerp, easeOut, easeOutBack, easeOutBounce, hop, blinking } = C;

const REC = path.join(__dirname, "../ScreenRecording_10-23-2026 11-57-03_1 (1).MP4");
const OUT = path.join(__dirname, "social/videos/starbo-status-promo.mp4");
const WORK = path.join(require("os").tmpdir(), "starbo-status-clips");

// Recording is 1206×2622; drop the iOS status bar (time, recording dot).
const RW = 1206, RH = 2622, CROP_TOP = 165;
const SW = 640, SH = Math.round((SW * (RH - CROP_TOP)) / RW);
const PX = (W - SW) / 2, PY = 500, BEZEL = 16;

// start/len in recording seconds; speed = how much faster than real time.
const CLIPS = [
  { start: 138, len: 15, speed: 1.8, title: "Add your kids", sub: "Name, avatar and a private PIN" },
  { start: 152, len: 36, speed: 3.2, title: "Create their tasks", sub: "Split into subtasks with stars" },
  { start: 235, len: 18, speed: 1.9, title: "Kids tick them off…", sub: "…and earn stars &amp; trophies!" },
  { start: 268, len: 4, speed: 1, title: "Family leaderboard", sub: "Who's the top star?" },
  { start: 279, len: 6, speed: 1.5, title: "Parents see everything", sub: "Full activity timeline" },
  { start: 303.8, len: 7, speed: 1.6, keepStill: true, title: "Crown the winner", sub: "Then start a fresh challenge" },
];
const INTRO = 2.6, OUTRO = 4, SWAP = 0.4, MIN_STEP = 2.5;
// Clip lengths are known only after extraction (still moments are squeezed out), so these are set in extract().
let TOTAL = 0;

function extract() {
  fs.mkdirSync(WORK, { recursive: true });
  CLIPS.forEach((c, i) => {
    const dir = path.join(WORK, `clip${i}-${c.start}-${c.len}-${c.speed}-${c.keepStill ? "still" : "dedup"}`);
    c.dir = dir;
    if (fs.existsSync(dir) && fs.readdirSync(dir).length) return;
    fs.mkdirSync(dir, { recursive: true });
    execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-ss", String(c.start), "-t", String(c.len), "-i", REC,
      // Squeeze out still moments (the recording pauses while typing / reading), so the app never looks stuck.
      // keepStill: the pause IS the content (e.g. the winner popup), so don't squeeze it.
      "-vf", `crop=${RW}:${RH - CROP_TOP}:0:${CROP_TOP},fps=${FPS},${c.keepStill ? "" : "mpdecimate=hi=768:lo=320:frac=0.33:max=11,"}` +
        `setpts=N/(${FPS}*${c.speed})/TB,fps=${FPS},scale=${SW * 1.25}:-2`,
      "-q:v", "3", path.join(dir, "%04d.jpg")]);
  });
  for (const c of CLIPS) {
    c.frames = fs.readdirSync(c.dir).filter((f) => f.endsWith(".jpg")).sort();
    // Every step stays on screen long enough to read its caption (short clips play a bit slower).
    c.dur = Math.max(c.frames.length / FPS, MIN_STEP);
  }
  TOTAL = INTRO + CLIPS.reduce((a, c) => a + c.dur, 0) + OUTRO;
}

const cache = new Map();
function frameHref(c, lt) {
  const f = c.frames[clamp(Math.floor((lt / c.dur) * c.frames.length), 0, c.frames.length - 1)];
  const key = c.dir + f;
  if (!cache.has(key)) {
    if (cache.size > 40) cache.delete(cache.keys().next().value);
    cache.set(key, "data:image/jpeg;base64," + fs.readFileSync(path.join(c.dir, f)).toString("base64"));
  }
  return cache.get(key);
}

function phone(c, lt, dx) {
  const [zx, zy, zs] = c.zoom || [RW / 2, RH / 2, 1];
  const zp = c.zoom ? easeOut(prog(lt, 0.8, 0.8)) : 0;
  const s = lerp(1, zs, zp) * (1 + 0.035 * clamp(lt / Math.max(c.dur, 0.1)));
  const k = SW / RW;
  const fx0 = PX + zx * k, fy0 = PY + (zy - CROP_TOP) * k;
  const fx = fx0 + dx, fy = lerp(fy0, 1150, zp);
  return `
  <g transform="translate(${fx} ${fy}) scale(${s}) translate(${-fx0} ${-fy0})">
    <rect x="${PX - BEZEL}" y="${PY - BEZEL}" width="${SW + BEZEL * 2}" height="${SH + BEZEL * 2}" rx="64" fill="#15122B" filter="url(#shadow)"/>
    <image href="${frameHref(c, lt)}" x="${PX}" y="${PY}" width="${SW}" height="${SH}" clip-path="url(#screen)" preserveAspectRatio="none"/>
  </g>`;
}

const extraDefs = `
  <defs>
    <clipPath id="screen"><rect x="${PX}" y="${PY}" width="${SW}" height="${SH}" rx="50"/></clipPath>
    <linearGradient id="band" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3B1F8F" stop-opacity="0.97"/><stop offset="0.8" stop-color="#3D2196" stop-opacity="0.92"/>
      <stop offset="1" stop-color="#3F2399" stop-opacity="0"/>
    </linearGradient>
  </defs>`;

// Captions sit between ~280 and ~470 px: below the status/stories header, above the phone.
function caption(c, lt) {
  const p1 = easeOutBack(prog(lt, 0.1, 0.45)), p2 = easeOutBack(prog(lt, 0.3, 0.45));
  return `
    <rect width="${W}" height="520" fill="url(#band)"/>
    <g transform="translate(540 370) scale(${p1})" opacity="${clamp(p1 * 3)}">
      <text text-anchor="middle" font-family="${FONT}" font-size="78" font-weight="800" fill="#fff">${c.title}</text></g>
    <g transform="translate(540 450) scale(${p2})" opacity="${clamp(p2 * 3)}">
      <text text-anchor="middle" font-family="${FONT}" font-size="44" font-weight="700" fill="${YELLOW}">${c.sub}</text></g>`;
}

// Thin progress bar of "steps" so viewers know it's short.
function steps(i, lt, c) {
  const n = CLIPS.length, gap = 12, w = (600 - gap * (n - 1)) / n;
  return CLIPS.map((_, j) => {
    const x = 240 + j * (w + gap);
    const fill = j < i ? 1 : j === i ? clamp(lt / c.dur) : 0;
    return `<rect x="${x}" y="1850" width="${w}" height="10" rx="5" fill="#fff" opacity="0.25"/>
      <rect x="${x}" y="1850" width="${w * fill}" height="10" rx="5" fill="${YELLOW}"/>`;
  }).join("");
}

function frame(t) {
  let body;
  if (t < INTRO) {
    const drop = easeOutBounce(prog(t, 0, 0.9));
    body = `${C.mascot(540, lerp(-300, 800, drop), 250, { rot: 7 * Math.sin(t * 5), blink: blinking(t, [1.8]), mouth: 0.8 + 0.2 * Math.sin(t * 9) })}
      ${[["Chores?", "#fff", 1300, 150], ["Make them fun!", YELLOW, 1450, 120]].map(([s, col, y, fs], i) => {
        const p = easeOutBack(prog(t, 0.6 + i * 0.35, 0.45));
        return `<g transform="translate(540 ${y}) scale(${p})" opacity="${clamp(p * 3)}">
          <text text-anchor="middle" font-family="${FONT}" font-size="${fs}" font-weight="800" fill="${col}">${s}</text></g>`;
      }).join("")}`;
  } else if (t >= TOTAL - OUTRO) {
    body = C.sceneEnd(13 + (t - (TOTAL - OUTRO)));
  } else {
    let start = INTRO, i = 0;
    while (t >= start + CLIPS[i].dur) start += CLIPS[i++].dur;
    const c = CLIPS[i], lt = t - start;
    const inP = easeOut(prog(lt, 0, SWAP));
    let phones = "";
    if (i > 0 && lt < SWAP) phones += phone(CLIPS[i - 1], CLIPS[i - 1].dur - 0.01, -W * inP);
    phones += phone(c, lt, i === 0 ? 0 : W * (1 - inP));
    if (i === 0) phones = `<g opacity="${clamp(lt / 0.3)}">${phones}</g>`;
    const j = hop(lt, 0.05, 0.4);
    const guide = C.mascot(975, 1720 - 60 * j, 80, { rot: 8 * Math.sin(t * 3.5), squash: -0.08 * j, blink: blinking(lt, [1.7]), mouth: lt < 1 ? 0.7 + 0.3 * Math.sin(t * 12) : 0.5 });
    body = phones + caption(c, lt) + guide + steps(i, lt, c);
  }
  const fade = Math.max(0, ...[INTRO, TOTAL - OUTRO].map((x) => 1 - Math.abs(t - x) / 0.18));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    ${C.defs}${extraDefs}${C.background(t)}${body}
    ${fade > 0 ? `<rect width="${W}" height="${H}" fill="${C.BG_TOP}" opacity="${fade}"/>` : ""}</svg>`;
}

(async () => {
  extract();
  const [flag, sec, png] = process.argv.slice(2);
  if (flag === "--frame") return sharp(Buffer.from(frame(Number(sec)))).png().toFile(png);
  console.log(`total ${TOTAL.toFixed(1)} s`);
  const ff = spawn(ffmpeg, [
    "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-",
    "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "21", "-preset", "medium", "-maxrate", "4M", "-bufsize", "8M",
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
