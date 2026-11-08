// Renders a cartoon promo video for StarBo: 1080×1920, 30 fps, MP4.
// usage (needs sharp + ffmpeg-static): node store-assets/generate-cartoon-video.js <out.mp4> [--frame <seconds> <out.png>]
const sharp = require("sharp");
const fs = require("fs");
const { spawn } = require("child_process");
const ffmpeg = require("ffmpeg-static");

const W = 1080, H = 1920, FPS = 30, DURATION = 17;
const FONT = "Avenir Next", BG_TOP = "#3B1F8F", BG_BOTTOM = "#6C63FF", YELLOW = "#FFD166", INK = "#2D2250";
const LOGO = "data:image/png;base64," +
  fs.readFileSync(require("path").join(__dirname, "../assets/images/starbo-logo.png")).toString("base64");

// ── helpers ───────────────────────────────────────────────────────────────
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const prog = (t, start, dur) => clamp((t - start) / dur);
const lerp = (a, b, p) => a + (b - a) * p;
const easeOut = (p) => 1 - Math.pow(1 - p, 3);
const easeOutBack = (p) => { const c = 1.9; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };
function easeOutBounce(p) {
  const n = 7.5625, d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
}
// Short hop: 0 → 1 → 0 over `dur` seconds after `start`.
const hop = (t, start, dur = 0.35) => { const p = prog(t, start, dur); return p > 0 && p < 1 ? Math.sin(p * Math.PI) : 0; };
const blinking = (t, times) => times.some((b) => t >= b && t < b + 0.13);

function starPath(cx, cy, r, inner = 0.45) {
  const p = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2, rr = i % 2 ? r * inner : r;
    p.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `M${p.join("L")}Z`;
}

// Deterministic pseudo-random numbers so every render is identical.
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ── mascot ────────────────────────────────────────────────────────────────
function mascot(cx, cy, r, { rot = 0, squash = 0, blink = false, mouth = 1 } = {}) {
  const sx = 1 + squash, sy = 1 - squash;
  const eyeRy = blink ? 0.015 : 0.12;
  const m = 0.14 + 0.2 * mouth;
  return `
  <g transform="translate(${cx} ${cy}) rotate(${rot}) scale(${sx * r} ${sy * r})">
    <ellipse cx="0" cy="1.05" rx="${0.7 / sx}" ry="0.08" fill="#000" opacity="0.15"/>
    <path d="${starPath(0, 0, 1, 0.52)}" fill="url(#starFill)" stroke="#6B3410" stroke-width="0.11" stroke-linejoin="round"/>
    <path d="M-0.42,-0.22 L-0.16,-0.27 L-0.05,-0.62" fill="none" stroke="#fff" stroke-width="0.07" stroke-linecap="round" stroke-linejoin="round" opacity="0.65"/>
    <g transform="translate(0 0.1)">
      <ellipse cx="-0.24" cy="0" rx="0.09" ry="${eyeRy}" fill="#3A1A08"/>
      <ellipse cx="0.24" cy="0" rx="0.09" ry="${eyeRy}" fill="#3A1A08"/>
      ${blink ? "" : `<circle cx="-0.21" cy="-0.05" r="0.035" fill="#fff"/><circle cx="0.27" cy="-0.05" r="0.035" fill="#fff"/>`}
      <ellipse cx="-0.42" cy="0.17" rx="0.1" ry="0.065" fill="#FF6B8B" opacity="0.75"/>
      <ellipse cx="0.42" cy="0.17" rx="0.1" ry="0.065" fill="#FF6B8B" opacity="0.75"/>
      <path d="M-0.15,0.14 Q0,${0.14 + m * 1.6} 0.15,0.14 Z" fill="#5A1A0A" stroke="#5A1A0A" stroke-width="0.03" stroke-linejoin="round"/>
      <ellipse cx="0" cy="${0.14 + m * 0.62}" rx="0.07" ry="${m * 0.22}" fill="#FF7A8A"/>
    </g>
  </g>`;
}

// ── shared layers ─────────────────────────────────────────────────────────
function background(t) {
  const twinkles = [[0.08, 0.1, 22], [0.9, 0.07, 28], [0.94, 0.42, 18], [0.06, 0.55, 20], [0.12, 0.92, 26], [0.88, 0.88, 22], [0.5, 0.04, 16]]
    .map(([x, y, r], i) => `<path d="${starPath(x * W, y * H, r * (1 + 0.15 * Math.sin(t * 3 + i)))}" fill="${YELLOW}" opacity="${0.25 + 0.2 * Math.sin(t * 2.5 + i * 1.7)}"/>`)
    .join("");
  return `
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <circle cx="${W * 1.02}" cy="${H * 0.12}" r="${W * 0.45}" fill="#fff" opacity="0.06"/>
    <circle cx="${W * 0.85}" cy="${H * 0.95}" r="${W * 0.5}" fill="${YELLOW}" opacity="0.08"/>
    <circle cx="${-W * 0.05}" cy="${H * 0.55}" r="${W * 0.35}" fill="#fff" opacity="0.05"/>
    ${twinkles}`;
}

const defs = `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0" stop-color="${BG_TOP}"/><stop offset="1" stop-color="${BG_BOTTOM}"/>
    </linearGradient>
    <linearGradient id="starFill" x1="0" y1="-1" x2="0" y2="1" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#FFF06A"/><stop offset="1" stop-color="#FFB81C"/>
    </linearGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="130%">
      <feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="#120A3A" flood-opacity="0.35"/>
    </filter>
  </defs>`;

// Text that pops in with a springy scale.
function popText(t, start, x, y, size, fill, str, weight = 800) {
  const p = prog(t, start, 0.45);
  if (p <= 0) return "";
  const s = easeOutBack(p);
  return `<g transform="translate(${x} ${y}) scale(${s})" opacity="${clamp(p * 3)}">
    <text x="0" y="0" text-anchor="middle" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}">${str}</text></g>`;
}

// ── scene 1: hello (0–3 s) ────────────────────────────────────────────────
function sceneHello(t) {
  const drop = easeOutBounce(prog(t, 0.1, 1.1));
  const cy = lerp(-400, 820, drop);
  const landed = t > 1.2;
  const rot = landed ? 8 * Math.sin((t - 1.2) * 6) * Math.exp(-(t - 1.2) * 0.6) : 0;
  const squash = 0.12 * hop(t, 0.5, 0.2) + 0.08 * hop(t, 0.85, 0.15);
  const bubbleP = easeOutBack(prog(t, 1.2, 0.5));
  const bubble = bubbleP > 0 ? `
    <g transform="translate(540 1330) scale(${bubbleP})" filter="url(#shadow)">
      <path d="M-40,-150 L0,-200 L40,-150 Z" fill="#fff"/>
      <rect x="-430" y="-150" width="860" height="200" rx="100" fill="#fff"/>
      <text x="0" y="-15" text-anchor="middle" font-family="${FONT}" font-size="92" font-weight="800" fill="${INK}">Hi! I'm <tspan fill="#6C63FF">StarBo</tspan>!</text>
    </g>` : "";
  return `${mascot(540, cy, 270, { rot, squash, blink: blinking(t, [2.1]), mouth: 0.8 + 0.2 * Math.sin(t * 8) })}
    ${bubble}
    ${popText(t, 1.9, 540, 1560, 62, "#fff", "I turn tasks into stars ✦", 700)}`;
}

// ── scene 2: tasks (3–10 s) ───────────────────────────────────────────────
const TASKS = [
  { label: "Brush teeth", at: 4.6 },
  { label: "Pack school bag", at: 6.4 },
  { label: "Tidy up toys", at: 8.2 },
];
const ROW_Y = (i) => 860 + i * 250;
const COUNTER = [640, 545];

function sceneTasks(t) {
  const enter = easeOutBack(prog(t, 3.1, 0.6));
  const cardY = lerp(H, 0, enter);
  const flight = 0.6;
  const count = TASKS.filter((k) => t >= k.at + flight).length;
  const lastLand = TASKS.map((k) => k.at + flight).filter((x) => t >= x).pop() ?? -9;

  // Mascot jumps every time a star lands.
  const jump = TASKS.reduce((s, k) => s + hop(t, k.at + flight, 0.4), 0);
  const m = mascot(250, 545 - 70 * jump, 115, {
    rot: 6 * Math.sin(t * 4),
    squash: -0.08 * jump,
    blink: blinking(t, [5.5, 7.7, 9.4]),
    mouth: jump > 0 ? 1 : 0.55,
  });

  const pulse = 1 + 0.18 * hop(t, lastLand, 0.3);
  const counter = `
    <g transform="translate(${COUNTER[0] + 70} ${COUNTER[1]}) scale(${pulse})">
      <rect x="-230" y="-80" width="460" height="160" rx="80" fill="#fff" opacity="0.18"/>
      <path d="${starPath(-120, 0, 58)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="6" stroke-linejoin="round"/>
      <text x="40" y="36" text-anchor="middle" font-family="${FONT}" font-size="104" font-weight="800" fill="#fff">${count}</text>
      <text x="140" y="30" font-family="${FONT}" font-size="44" font-weight="700" fill="#fff" opacity="0.8">stars</text>
    </g>`;

  const rows = TASKS.map((k, i) => {
    const y = ROW_Y(i) + cardY;
    const p = easeOutBack(prog(t, k.at, 0.35));
    const done = t >= k.at;
    const strike = easeOut(prog(t, k.at + 0.1, 0.35));
    const textW = k.label.length * 33;
    return `
      <rect x="150" y="${y - 70}" width="140" height="140" rx="36" fill="${done ? "#22C55E" : "#fff"}" stroke="${done ? "#16A34A" : "#C9C3FF"}" stroke-width="10"/>
      ${done ? `<path transform="translate(220 ${y}) scale(${p})" d="M-36,2 L-10,28 L38,-26" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
      <text x="330" y="${y + 22}" font-family="${FONT}" font-size="62" font-weight="700" fill="${done ? "#9C97B8" : INK}">${k.label}</text>
      ${strike > 0 ? `<line x1="325" y1="${y + 2}" x2="${325 + textW * strike}" y2="${y + 2}" stroke="#9C97B8" stroke-width="8" stroke-linecap="round"/>` : ""}
      ${done ? "" : `<path d="${starPath(890, y, 34)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="4" stroke-linejoin="round"/>`}`;
  }).join("");

  // Stars flying from each ticked row up to the counter.
  const flyers = TASKS.map((k, i) => {
    const p = prog(t, k.at, flight);
    if (p <= 0 || p >= 1) return "";
    const e = easeOut(p);
    const x = lerp(890, COUNTER[0] - 50, e);
    const y = lerp(ROW_Y(i), COUNTER[1], e) - 120 * Math.sin(p * Math.PI);
    const s = 34 * (1 + 0.8 * Math.sin(p * Math.PI));
    return `<path transform="rotate(${p * 360} ${x} ${y})" d="${starPath(x, y, s)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="5" stroke-linejoin="round"/>`;
  }).join("");

  const tapHint = TASKS.find((k) => t >= k.at - 0.6 && t < k.at + 0.1);
  let finger = "";
  if (tapHint) {
    const i = TASKS.indexOf(tapHint);
    const press = hop(t, tapHint.at - 0.15, 0.3);
    finger = `<g transform="translate(250 ${ROW_Y(i) + 60 + cardY}) scale(${1 - 0.15 * press})">
      <circle r="${46 + 40 * press}" fill="#fff" opacity="${0.35 * press}"/>
      <circle r="36" fill="#FFD9C2" stroke="${INK}" stroke-width="6"/></g>`;
  }

  return `
    ${popText(t, 3.2, 540, 250, 96, "#fff", "Do your tasks…")}
    ${popText(t, 3.5, 540, 365, 96, YELLOW, "earn stars!")}
    ${m}
    ${counter}
    <g filter="url(#shadow)"><rect x="80" y="${700 + cardY}" width="920" height="780" rx="56" fill="#fff"/></g>
    <text x="150" y="${780 + cardY}" font-family="${FONT}" font-size="40" font-weight="800" fill="#6C63FF" letter-spacing="3">TODAY'S TASKS</text>
    ${rows}
    ${finger}
    ${flyers}
    ${popText(t, 4, 540, 1660, 58, "#fff", "Tap. Tick. Shine!", 700)}`;
}

// ── scene 3: celebration (10–13 s) ────────────────────────────────────────
const CONFETTI = Array.from({ length: 90 }, () => ({
  x: rand() * W, delay: rand() * 1.2, speed: 600 + rand() * 700, size: 16 + rand() * 22,
  spin: (rand() - 0.5) * 900, sway: rand() * 6.28,
  color: ["#FFD166", "#FF6B9D", "#4ADE80", "#38BDF8", "#FFFFFF", "#A78BFA"][Math.floor(rand() * 6)],
  star: rand() < 0.3,
}));

function sceneParty(t) {
  const lt = t - 10;
  const confetti = CONFETTI.map((c) => {
    const a = lt - c.delay;
    if (a < 0) return "";
    const y = -60 + a * c.speed, x = c.x + 40 * Math.sin(a * 3 + c.sway);
    if (y > H + 60) return "";
    const tr = `rotate(${a * c.spin} ${x} ${y})`;
    return c.star
      ? `<path transform="${tr}" d="${starPath(x, y, c.size)}" fill="${c.color}"/>`
      : `<rect transform="${tr}" x="${x - c.size / 2}" y="${y - c.size / 4}" width="${c.size}" height="${c.size / 2}" rx="4" fill="${c.color}"/>`;
  }).join("");

  // Burst of stars from behind the mascot.
  const bp = easeOut(prog(lt, 0, 0.9));
  const burst = bp < 1 ? Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2, d = 120 + 420 * bp;
    return `<path d="${starPath(540 + d * Math.cos(a), 820 + d * Math.sin(a), 30 * (1 - bp) + 6)}" fill="${YELLOW}" opacity="${1 - bp}"/>`;
  }).join("") : "";

  const jumps = hop(lt, 0.1, 0.5) + hop(lt, 0.8, 0.5) + hop(lt, 1.5, 0.5) + hop(lt, 2.2, 0.5);
  const grow = easeOutBack(prog(lt, 0, 0.5));
  return `
    ${burst}
    ${mascot(540, 820 - 160 * jumps, 300 * grow, { rot: 10 * Math.sin(lt * 7), squash: -0.1 * jumps, mouth: 1, blink: blinking(t, [12.3]) })}
    ${popText(t, 10.3, 540, 1390, 150, YELLOW, "Great job!")}
    ${popText(t, 10.7, 540, 1510, 66, "#fff", "3 stars earned today", 700)}
    ${confetti}`;
}

// ── scene 4: end card (13–17 s) ───────────────────────────────────────────
function sceneEnd(t) {
  const lt = t - 13;
  const lp = easeOutBack(prog(lt, 0.1, 0.6));
  const bob = 12 * Math.sin(lt * 3);
  const btn = easeOutBack(prog(lt, 1.1, 0.5));
  const shine = 1 + 0.04 * Math.sin(lt * 6) * (lt > 1.6 ? 1 : 0);
  return `
    <g transform="translate(540 ${700 + bob}) scale(${lp})">
      <image href="${LOGO}" x="-380" y="-380" width="760" height="760"/>
    </g>
    ${popText(t, 13.5, 540, 1270, 124, "#fff", "Turn tasks")}
    ${popText(t, 13.7, 540, 1400, 124, YELLOW, "into stars")}
    ${btn > 0 ? `<g transform="translate(540 1600) scale(${btn * shine})" filter="url(#shadow)">
      <rect x="-400" y="-78" width="800" height="156" rx="78" fill="#fff"/>
      <text x="0" y="22" text-anchor="middle" font-family="${FONT}" font-size="62" font-weight="800" fill="#6C63FF">Free on iOS &amp; Android</text>
    </g>` : ""}
    ${popText(t, 14.4, 540, 1760, 50, "#fff", "Download StarBo today", 600)}`;
}

// ── compose ───────────────────────────────────────────────────────────────
const CUTS = [3, 10, 13];
function frameSvg(t) {
  let scene;
  if (t < 3) scene = sceneHello(t);
  else if (t < 10) scene = sceneTasks(t);
  else if (t < 13) scene = sceneParty(t);
  else scene = sceneEnd(t);
  // Quick dip to purple at each scene cut.
  const fade = Math.max(0, ...CUTS.map((c) => 1 - Math.abs(t - c) / 0.2));
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}">
    ${defs}${background(t)}${scene}
    ${fade > 0 ? `<rect width="${W}" height="${H}" fill="${BG_TOP}" opacity="${fade}"/>` : ""}
  </svg>`;
}

async function main() {
  const [out, flag, sec, png] = process.argv.slice(2);
  if (flag === "--frame") {
    await sharp(Buffer.from(frameSvg(Number(sec)))).png().toFile(png);
    return;
  }
  const ff = spawn(ffmpeg, [
    "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-",
    "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium",
    "-c:a", "aac", "-shortest", "-movflags", "+faststart", out,
  ], { stdio: ["pipe", "ignore", "inherit"] });
  const total = DURATION * FPS;
  for (let f = 0; f < total; f++) {
    const buf = await sharp(Buffer.from(frameSvg(f / FPS))).ensureAlpha().raw().toBuffer();
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    if (f % 60 === 0) process.stderr.write(`frame ${f}/${total}\n`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
}
if (require.main === module) main();
module.exports = { LOGO_HREF: LOGO, W, H, FPS, FONT, YELLOW, INK, BG_TOP, clamp, prog, lerp, easeOut, easeOutBack, easeOutBounce, hop, blinking, starPath, mascot, background, defs, popText, sceneEnd };
