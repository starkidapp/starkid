// Status / Stories promo for the spin wheel: 1080×1920, 30 fps, MP4, ~23 s.
// usage (needs sharp + ffmpeg-static): node store-assets/generate-spin-wheel-video.js [--frame <seconds> <out.png>]
const sharp = require("sharp");
const path = require("path");
const { spawn } = require("child_process");
const C = require("./generate-cartoon-video.js");
const { W, H, FPS, FONT, YELLOW, INK, clamp, prog, lerp, easeOut, easeOutBack, easeOutBounce, hop, blinking, starPath, mascot, popText } = C;

const OUT = path.join(__dirname, "social/videos/starbo-spin-wheel.mp4");
const PURPLE = "#6C63FF";

// Scene starts (seconds).
const T_TASKS = 3, T_WHEEL = 6.4, T_WIN = 11.8, T_PARENTS = 15.2, T_END = 19.4, TOTAL = 23.4;

// ── prize icons (drawn, so they look the same on every machine) ───────────
const ICONS = {
  star: () => `<path d="${starPath(0, 0, 1)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="0.12" stroke-linejoin="round"/>`,
  icecream: () => `
    <path d="M-0.5,0.05 L0.5,0.05 L0,1.1 Z" fill="#E8A85C" stroke="#B9772F" stroke-width="0.09" stroke-linejoin="round"/>
    <circle cx="0" cy="-0.3" r="0.62" fill="#FF9FBF" stroke="#E0668F" stroke-width="0.09"/>
    <circle cx="0.12" cy="-0.95" r="0.17" fill="#EF4444"/>`,
  tv: () => `
    <path d="M-0.35,-1 L0,-0.62 L0.35,-1" fill="none" stroke="#2D2250" stroke-width="0.12" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="-0.95" y="-0.62" width="1.9" height="1.4" rx="0.25" fill="#2D2250"/>
    <rect x="-0.72" y="-0.4" width="1.44" height="0.96" rx="0.12" fill="#7DD3FC"/>
    <path d="M-0.15,-0.2 L0.3,0.08 L-0.15,0.36 Z" fill="#fff"/>`,
  book: () => `
    <path d="M0,-0.55 C-0.35,-0.8 -0.75,-0.8 -1,-0.65 L-1,0.7 C-0.75,0.55 -0.35,0.55 0,0.8 C0.35,0.55 0.75,0.55 1,0.7 L1,-0.65 C0.75,-0.8 0.35,-0.8 0,-0.55 Z"
      fill="#fff" stroke="#2468D1" stroke-width="0.13" stroke-linejoin="round"/>
    <line x1="0" y1="-0.55" x2="0" y2="0.8" stroke="#2468D1" stroke-width="0.11"/>
    <path d="M-0.72,-0.3 L-0.28,-0.2 M-0.72,0.05 L-0.28,0.15 M0.28,-0.2 L0.72,-0.3 M0.28,0.15 L0.72,0.05" stroke="#9DB8E8" stroke-width="0.09" stroke-linecap="round"/>`,
  pizza: () => `
    <path d="M-0.85,-0.6 L0.85,-0.6 L0,1.05 Z" fill="#FFC83D" stroke="#C97B2B" stroke-width="0.1" stroke-linejoin="round"/>
    <rect x="-0.98" y="-0.86" width="1.96" height="0.34" rx="0.17" fill="#C97B2B"/>
    <circle cx="-0.25" cy="-0.2" r="0.17" fill="#EF4444"/><circle cx="0.3" cy="-0.15" r="0.15" fill="#EF4444"/><circle cx="0.02" cy="0.38" r="0.14" fill="#EF4444"/>`,
};
const icon = (kind, x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${ICONS[kind]()}</g>`;

// Same prizes and colours as the app's ready-made wheel.
const PRIZES = [
  { label: "+2 stars", icon: "star", bg: "#6C63FF", fg: "#FFFFFF" },
  { label: "Ice cream", icon: "icecream", bg: "#FFC83D", fg: "#3A2A00" },
  { label: "+15 min cartoons", wheel: "Cartoons", icon: "tv", bg: "#2468D1", fg: "#FFFFFF" },
  { label: "+1 star", icon: "star", bg: "#FFA23A", fg: "#2B1600" },
  { label: "Extra bedtime story", wheel: "Story", icon: "book", bg: "#0F7F6C", fg: "#FFFFFF" },
  { label: "Pick dinner", wheel: "Dinner", icon: "pizza", bg: "#FF9FBF", fg: "#4A0F24" },
  { label: "+5 stars", icon: "star", bg: "#4B3FD6", fg: "#FFFFFF" },
];
const N = PRIZES.length, SLICE = 360 / N, WIN = 1;
const WX = 540, WY = 1060, WR = 440;
const SPIN_START = T_WHEEL + 0.9, SPIN_LEN = 3.7, SPIN_END = SPIN_START + SPIN_LEN;
// Five full turns, stopping with the winning slice under the pointer.
const FINAL_ROT = 360 * 5 - (WIN + 0.5) * SLICE;

const polar = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [r * Math.cos(a), r * Math.sin(a)]; };

function wheel(rot, glow) {
  const slices = PRIZES.map((p, i) => {
    const [x1, y1] = polar(i * SLICE, WR), [x2, y2] = polar((i + 1) * SLICE, WR);
    const mid = (i + 0.5) * SLICE;
    const [ix, iy] = polar(mid, WR * 0.76);
    const lit = i === WIN ? glow : 0;
    return `
      <path d="M0,0 L${x1.toFixed(1)},${y1.toFixed(1)} A${WR},${WR} 0 0 1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${p.bg}" stroke="#fff" stroke-width="6"/>
      ${lit > 0 ? `<path d="M0,0 L${x1.toFixed(1)},${y1.toFixed(1)} A${WR},${WR} 0 0 1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="#fff" opacity="${0.35 * lit}"/>` : ""}
      <g transform="translate(${ix.toFixed(1)} ${iy.toFixed(1)}) rotate(${mid})">
        <circle r="58" fill="#fff"/>${icon(p.icon, 0, 0, 36)}
      </g>
      <g transform="rotate(${mid - 90})">
        <text x="${WR * 0.41}" y="12" text-anchor="middle" font-family="${FONT}" font-size="34" font-weight="800" fill="${p.fg}">${p.wheel || p.label}</text>
      </g>`;
  }).join("");
  const pegs = Array.from({ length: N * 2 }, (_, i) => {
    const [x, y] = polar((i * SLICE) / 2, WR + 24);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" fill="${i % 2 ? "#fff" : YELLOW}"/>`;
  }).join("");
  return `
    <g transform="translate(${WX} ${WY})">
      <circle r="${WR + 48}" fill="#2A1570" filter="url(#shadow)"/>
      <circle r="${WR + 48}" fill="none" stroke="${YELLOW}" stroke-width="8"/>
      <g transform="rotate(${rot.toFixed(2)})">${slices}</g>
      ${pegs}
      <circle r="78" fill="#fff"/><circle r="60" fill="${YELLOW}" stroke="#E0A800" stroke-width="6"/>
      <path d="${starPath(0, 0, 36)}" fill="#fff"/>
    </g>`;
}

// The pointer flicks as pegs pass under it.
function pointer(rot, spinning) {
  const flick = spinning ? -14 * Math.abs(Math.sin((rot / (SLICE / 2)) * Math.PI)) : 0;
  return `<g transform="translate(${WX} ${WY - WR - 62}) rotate(${flick})" filter="url(#shadow)">
    <path d="M-46,-34 L46,-34 L0,70 Z" fill="#FF5C8A" stroke="#fff" stroke-width="8" stroke-linejoin="round"/>
    <circle cy="-20" r="13" fill="#fff"/></g>`;
}

// ── scene 1: hook ─────────────────────────────────────────────────────────
function sceneHook(t) {
  const drop = easeOutBounce(prog(t, 0.1, 1));
  const spin = wheel(t * 70, 0);
  return `
    <g transform="translate(540 1020) scale(${0.62 * easeOutBack(prog(t, 0, 0.6))}) translate(${-WX} ${-WY})" opacity="0.95">${spin}</g>
    ${mascot(540, lerp(-300, 1020, drop), 170, { rot: 8 * Math.sin(t * 5), blink: blinking(t, [2]), mouth: 0.8 + 0.2 * Math.sin(t * 9) })}
    ${popText(t, 0.9, 540, 480, 120, "#fff", "Tasks done?")}
    ${popText(t, 1.3, 540, 620, 120, YELLOW, "Spin the wheel!")}
    ${popText(t, 1.8, 540, 1560, 60, "#fff", "The new way kids win rewards", 700)}`;
}

// ── scene 2: tasks earn a spin ────────────────────────────────────────────
const TASKS = [
  { label: "Brush teeth", at: T_TASKS + 0.8 },
  { label: "Homework", at: T_TASKS + 1.4 },
  { label: "Tidy up toys", at: T_TASKS + 2 },
];
function sceneTasks(t) {
  const lt = t - T_TASKS;
  const cardY = lerp(H, 0, easeOutBack(prog(lt, 0.1, 0.55)));
  const rows = TASKS.map((k, i) => {
    const y = 800 + i * 210 + cardY;
    const done = t >= k.at;
    const p = easeOutBack(prog(t, k.at, 0.3));
    const strike = easeOut(prog(t, k.at + 0.05, 0.3));
    return `
      <rect x="150" y="${y - 62}" width="124" height="124" rx="34" fill="${done ? "#22C55E" : "#fff"}" stroke="${done ? "#16A34A" : "#C9C3FF"}" stroke-width="9"/>
      ${done ? `<path transform="translate(212 ${y}) scale(${p})" d="M-32,2 L-9,25 L34,-23" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
      <text x="316" y="${y + 20}" font-family="${FONT}" font-size="60" font-weight="700" fill="${done ? "#9C97B8" : INK}">${k.label}</text>
      ${strike > 0 ? `<line x1="312" y1="${y + 2}" x2="${312 + k.label.length * 32 * strike}" y2="${y + 2}" stroke="#9C97B8" stroke-width="7" stroke-linecap="round"/>` : ""}`;
  }).join("");
  const bp = easeOutBack(prog(lt, 2.35, 0.45));
  const pulse = 1 + 0.05 * Math.sin(lt * 9);
  const badge = bp > 0 ? `
    <g transform="translate(540 1560) scale(${bp * pulse})" filter="url(#shadow)">
      <rect x="-400" y="-95" width="800" height="190" rx="95" fill="${YELLOW}"/>
      <g transform="translate(-290 0) scale(0.13) translate(${-WX} ${-WY})">${wheel(lt * 200, 0)}</g>
      <text x="60" y="24" text-anchor="middle" font-family="${FONT}" font-size="68" font-weight="800" fill="${INK}">1 spin earned!</text>
    </g>` : "";
  const jump = hop(lt, 2.4, 0.45);
  return `
    ${popText(t, T_TASKS + 0.1, 540, 330, 92, "#fff", "Finish today's tasks…")}
    ${popText(t, T_TASKS + 0.35, 540, 450, 92, YELLOW, "earn a spin!")}
    <g filter="url(#shadow)"><rect x="80" y="${610 + cardY}" width="920" height="720" rx="56" fill="#fff"/></g>
    <text x="150" y="${695 + cardY}" font-family="${FONT}" font-size="38" font-weight="800" fill="${PURPLE}" letter-spacing="3">TODAY'S TASKS</text>
    ${rows}
    ${badge}
    ${mascot(905, 1330 - 70 * jump + cardY, 95, { rot: 7 * Math.sin(t * 4), squash: -0.08 * jump, blink: blinking(lt, [1.2]), mouth: jump > 0 ? 1 : 0.6 })}`;
}

// ── scene 3: the spin ─────────────────────────────────────────────────────
function sceneWheel(t) {
  const lt = t - T_WHEEL;
  const p = prog(t, SPIN_START, SPIN_LEN);
  const rot = FINAL_ROT * (1 - Math.pow(1 - p, 4));
  const spinning = p > 0 && p < 1;
  const stopped = t >= SPIN_END;
  const glow = stopped ? 0.5 + 0.5 * Math.sin((t - SPIN_END) * 14) : 0;
  const enter = easeOutBack(prog(lt, 0, 0.6));
  // Tap on the spin button just before it starts.
  const press = hop(t, SPIN_START - 0.25, 0.3);
  const btnShow = clamp(1 - prog(t, SPIN_START + 0.1, 0.3));
  const button = btnShow > 0 ? `
    <g transform="translate(540 1690) scale(${enter * (1 - 0.08 * press)})" opacity="${btnShow}" filter="url(#shadow)">
      <rect x="-250" y="-80" width="500" height="160" rx="80" fill="#FF5C8A"/>
      <text y="26" text-anchor="middle" font-family="${FONT}" font-size="76" font-weight="800" fill="#fff">SPIN!</text>
      <circle cx="150" cy="40" r="${44 + 40 * press}" fill="#fff" opacity="${0.4 * press}"/>
      <circle cx="150" cy="40" r="34" fill="#FFD9C2" stroke="${INK}" stroke-width="6"/>
    </g>` : "";
  const title = stopped
    ? popText(t, SPIN_END, 540, 400, 120, YELLOW, "Ice cream!")
    : `${popText(t, T_WHEEL + 0.1, 540, 340, 100, "#fff", "Every spin")}${popText(t, T_WHEEL + 0.3, 540, 460, 100, YELLOW, "wins a prize")}`;
  return `
    ${title}
    <g transform="translate(${WX} ${WY}) scale(${enter}) translate(${-WX} ${-WY})">
      ${wheel(rot, glow)}${pointer(rot, spinning)}
    </g>
    ${button}
    ${spinning ? popText(t, SPIN_START + 0.4, 540, 1700, 64, "#fff", "What will it be…?", 700) : ""}`;
}

// ── scene 4: the win ──────────────────────────────────────────────────────
let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const CONFETTI = Array.from({ length: 110 }, () => ({
  x: rand() * W, delay: rand() * 1.4, speed: 620 + rand() * 700, size: 16 + rand() * 22,
  spin: (rand() - 0.5) * 900, sway: rand() * 6.28,
  color: ["#FFD166", "#FF6B9D", "#4ADE80", "#38BDF8", "#FFFFFF", "#A78BFA"][Math.floor(rand() * 6)],
  star: rand() < 0.3,
}));
function confetti(lt) {
  return CONFETTI.map((c) => {
    const a = lt - c.delay;
    if (a < 0) return "";
    const y = -60 + a * c.speed, x = c.x + 40 * Math.sin(a * 3 + c.sway);
    if (y > H + 60) return "";
    const tr = `rotate(${a * c.spin} ${x} ${y})`;
    return c.star
      ? `<path transform="${tr}" d="${starPath(x, y, c.size)}" fill="${c.color}"/>`
      : `<rect transform="${tr}" x="${x - c.size / 2}" y="${y - c.size / 4}" width="${c.size}" height="${c.size / 2}" rx="4" fill="${c.color}"/>`;
  }).join("");
}
function sceneWin(t) {
  const lt = t - T_WIN;
  const card = easeOutBack(prog(lt, 0.05, 0.55));
  const bp = easeOut(prog(lt, 0, 0.9));
  const burst = bp < 1 ? Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2, d = 160 + 520 * bp;
    return `<path d="${starPath(540 + d * Math.cos(a), 900 + d * Math.sin(a), 30 * (1 - bp) + 6)}" fill="${YELLOW}" opacity="${1 - bp}"/>`;
  }).join("") : "";
  const wobble = 6 * Math.sin(lt * 6);
  const jumps = hop(lt, 0.3, 0.45) + hop(lt, 1, 0.45) + hop(lt, 1.7, 0.45) + hop(lt, 2.4, 0.45);
  return `
    ${burst}
    ${popText(t, T_WIN + 0.15, 540, 400, 150, YELLOW, "You won!")}
    <g transform="translate(540 930) scale(${card})" filter="url(#shadow)">
      <rect x="-380" y="-380" width="760" height="760" rx="90" fill="#fff"/>
      <circle cy="-70" r="215" fill="#FFF3D0"/>
      <g transform="translate(0 -70) rotate(${wobble})">${icon("icecream", 0, 0, 150)}</g>
      <text y="270" text-anchor="middle" font-family="${FONT}" font-size="100" font-weight="800" fill="${INK}">Ice cream</text>
    </g>
    ${popText(t, T_WIN + 0.8, 540, 1480, 70, "#fff", "A little extra reward", 700)}
    ${popText(t, T_WIN + 1, 540, 1570, 70, "#fff", "for a job well done", 700)}
    ${mascot(540, 1760 - 90 * jumps, 105 * card, { rot: 10 * Math.sin(lt * 7), squash: -0.1 * jumps, mouth: 1, blink: blinking(lt, [1.9]) })}
    ${confetti(lt)}`;
}

// ── scene 5: parents choose ───────────────────────────────────────────────
const CHIPS = [0, 1, 2, 4, 5, 6].map((i) => PRIZES[i]);
function sceneParents(t) {
  const lt = t - T_PARENTS;
  const chips = CHIPS.map((p, i) => {
    const s = easeOutBack(prog(lt, 0.5 + i * 0.22, 0.4));
    if (s <= 0) return "";
    const y = 650 + i * 160;
    return `
      <g transform="translate(540 ${y}) scale(${s})" filter="url(#shadow)">
        <rect x="-400" y="-66" width="800" height="132" rx="66" fill="#fff"/>
        <circle cx="-325" r="50" fill="${p.bg}"/><circle cx="-325" r="40" fill="#fff"/>
        ${icon(p.icon, -325, 0, 26)}
        <text x="-250" y="17" font-family="${FONT}" font-size="48" font-weight="700" fill="${INK}">${p.label}</text>
        <rect x="262" y="-28" width="96" height="56" rx="28" fill="#22C55E"/><circle cx="330" r="21" fill="#fff"/>
      </g>`;
  }).join("");
  return `
    ${popText(t, T_PARENTS + 0.1, 540, 330, 96, "#fff", "Parents,")}
    ${popText(t, T_PARENTS + 0.3, 540, 450, 96, YELLOW, "you pick the prizes")}
    ${chips}
    ${popText(t, T_PARENTS + 2.1, 540, 1650, 58, "#fff", "Stars, treats or family time", 700)}`;
}

// ── compose ───────────────────────────────────────────────────────────────
const CUTS = [T_TASKS, T_WHEEL, T_WIN, T_PARENTS, T_END];
function frame(t) {
  let scene;
  if (t < T_TASKS) scene = sceneHook(t);
  else if (t < T_WHEEL) scene = sceneTasks(t);
  else if (t < T_WIN) scene = sceneWheel(t);
  else if (t < T_PARENTS) scene = sceneWin(t);
  else if (t < T_END) scene = sceneParents(t);
  else scene = C.sceneEnd(13 + (t - T_END));
  const fade = Math.max(0, ...CUTS.map((c) => 1 - Math.abs(t - c) / 0.18));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    ${C.defs}${C.background(t)}${scene}
    ${fade > 0 ? `<rect width="${W}" height="${H}" fill="${C.BG_TOP}" opacity="${fade}"/>` : ""}</svg>`;
}

(async () => {
  const [flag, sec, png] = process.argv.slice(2);
  if (flag === "--frame") return sharp(Buffer.from(frame(Number(sec)))).png().toFile(png);
  const ffmpeg = require("ffmpeg-static");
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
  console.log(`done ${OUT}`);
})();
