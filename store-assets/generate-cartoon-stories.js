// Renders three cartoon "status" videos (1080×1920, 30 fps) starring StarBo and cartoon kids.
// usage (needs sharp + ffmpeg-static): node store-assets/generate-cartoon-stories.js [nagging|morning|race|all] [--frame <seconds> <out.png>]
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const ffmpeg = require("ffmpeg-static");
const C = require("./generate-cartoon-video.js");
const { W, H, FPS, FONT, YELLOW, INK, BG_TOP, LOGO_HREF, clamp, prog, lerp, easeOut, easeOutBack, easeOutBounce, hop, blinking, starPath, mascot, background, defs, popText } = C;

const QR = "data:image/png;base64," + fs.readFileSync(path.join(__dirname, "starbo-download-qr.png")).toString("base64");
const LINK = "starkid-ce96b.web.app/download";
const OUT_DIR = path.join(__dirname, "social/videos");

// ── characters & props ────────────────────────────────────────────────────
// Cartoon kid; feet at local y≈245, head centre at local y=-170 (scaled by s).
function kid(cx, cy, s, o = {}) {
  const { skin = "#F5C6A0", hair = "#3B2A20", shirt = "#FF6B9D", pants = "#2D2250", mood = 1, blink = false, sleep = false,
    armL = 15, armR = 15, rot = 0, girl = false, crown = 0 } = o;
  const eyes = sleep
    ? `<path d="M-48,8 Q-35,20 -22,8 M22,8 Q35,20 48,8" fill="none" stroke="#3A1A08" stroke-width="6" stroke-linecap="round"/>`
    : `<ellipse cx="-35" cy="5" rx="12" ry="${blink ? 2 : 16}" fill="#3A1A08"/><ellipse cx="35" cy="5" rx="12" ry="${blink ? 2 : 16}" fill="#3A1A08"/>
       ${blink ? "" : `<circle cx="-31" cy="-1" r="4.5" fill="#fff"/><circle cx="39" cy="-1" r="4.5" fill="#fff"/>`}`;
  let mouth;
  if (sleep) mouth = `<ellipse cx="0" cy="50" rx="10" ry="8" fill="#5A1A0A"/>`;
  else if (mood > 0.5) mouth = `<path d="M-32,38 Q0,82 32,38 Z" fill="#5A1A0A"/><ellipse cx="0" cy="58" rx="13" ry="7" fill="#FF7A8A"/>`;
  else if (mood < -0.5) mouth = `<path d="M-26,62 Q0,38 26,62" fill="none" stroke="#5A1A0A" stroke-width="7" stroke-linecap="round"/>`;
  else mouth = `<path d="M-20,52 Q0,58 20,52" fill="none" stroke="#5A1A0A" stroke-width="7" stroke-linecap="round"/>`;
  const brows = mood < -0.5 ? `<path d="M-55,-28 L-18,-16 M55,-28 L18,-16" stroke="#3B2A20" stroke-width="8" stroke-linecap="round"/>` : "";
  const arm = (x, a) => `<g transform="translate(${x} -60) rotate(${a})">
      <line x1="0" y1="0" x2="0" y2="115" stroke="${shirt}" stroke-width="40" stroke-linecap="round"/>
      <circle cx="0" cy="125" r="22" fill="${skin}"/></g>`;
  const backHair = girl ? `<ellipse cx="0" cy="5" rx="112" ry="112" fill="${hair}"/><circle cx="-118" cy="25" r="40" fill="${hair}"/><circle cx="118" cy="25" r="40" fill="${hair}"/>` : "";
  const crownSvg = crown > 0 ? `<g transform="translate(0 ${lerp(-500, -122, easeOutBounce(crown))})">
      <path d="M-70,0 L-80,-80 L-38,-40 L0,-95 L38,-40 L80,-80 L70,0 Z" fill="${YELLOW}" stroke="#E0A800" stroke-width="8" stroke-linejoin="round"/>
      <circle cx="0" cy="-30" r="10" fill="#FF6B9D"/></g>` : "";
  return `<g transform="translate(${cx} ${cy}) rotate(${rot}) scale(${s})">
    <ellipse cx="0" cy="250" rx="110" ry="16" fill="#000" opacity="0.15"/>
    <rect x="-62" y="110" width="52" height="120" rx="22" fill="${pants}"/><rect x="10" y="110" width="52" height="120" rx="22" fill="${pants}"/>
    <ellipse cx="-40" cy="232" rx="42" ry="20" fill="#fff"/><ellipse cx="40" cy="232" rx="42" ry="20" fill="#fff"/>
    ${arm(-80, armL)}${arm(80, -armR)}
    <rect x="-85" y="-85" width="170" height="215" rx="60" fill="${shirt}"/>
    <path d="${starPath(0, 15, 34)}" fill="${YELLOW}" opacity="0.9"/>
    <g transform="translate(0 -170)">
      ${backHair}
      <circle cx="0" cy="0" r="95" fill="${skin}"/>
      <path d="M-97,-10 C-100,-90 -40,-118 0,-115 C50,-118 100,-90 97,-10 C80,-55 40,-70 0,-68 C-40,-70 -80,-55 -97,-10Z" fill="${hair}"/>
      ${brows}${eyes}
      <ellipse cx="-62" cy="35" rx="16" ry="10" fill="#FF6B8B" opacity="0.55"/><ellipse cx="62" cy="35" rx="16" ry="10" fill="#FF6B8B" opacity="0.55"/>
      ${mouth}${crownSvg}
    </g></g>`;
}
const SARA = { girl: true, hair: "#6B3A1E", shirt: "#FF6B9D" };
const ADAM = { hair: "#2A1C14", shirt: "#38BDF8", skin: "#E8B48E" };

function bubble(x, y, w, str, size = 56, p = 1, tail = "down", rot = 0) {
  if (p <= 0) return "";
  const h = size * 2;
  const tailPath = tail === "down" ? `M-30,${h / 2 - 4} L-5,${h / 2 + 40} L30,${h / 2 - 4} Z` : `M-30,${-h / 2 + 4} L0,${-h / 2 - 40} L30,${-h / 2 + 4} Z`;
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${easeOutBack(p)})" filter="url(#shadow)">
    <path d="${tailPath}" fill="#fff"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="#fff"/>
    <text x="0" y="${size * 0.36}" text-anchor="middle" font-family="${FONT}" font-size="${size}" font-weight="800" fill="${INK}">${str}</text></g>`;
}

function counterBadge(x, y, n, pulse = 1) {
  return `<g transform="translate(${x} ${y}) scale(${pulse})">
    <rect x="-150" y="-62" width="300" height="124" rx="62" fill="#fff" opacity="0.18"/>
    <path d="${starPath(-75, 0, 44)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="5" stroke-linejoin="round"/>
    <text x="45" y="30" text-anchor="middle" font-family="${FONT}" font-size="84" font-weight="800" fill="#fff">${n}</text></g>`;
}

function flyingStar(t, at, from, to, dur = 0.6) {
  const p = prog(t, at, dur);
  if (p <= 0 || p >= 1) return "";
  const e = easeOut(p), x = lerp(from[0], to[0], e), y = lerp(from[1], to[1], e) - 140 * Math.sin(p * Math.PI);
  return `<path transform="rotate(${p * 360} ${x} ${y})" d="${starPath(x, y, 34 * (1 + 0.8 * Math.sin(p * Math.PI)))}" fill="${YELLOW}" stroke="#E0A800" stroke-width="5" stroke-linejoin="round"/>`;
}

let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const CONFETTI = Array.from({ length: 90 }, () => ({
  x: rand() * W, delay: rand() * 1.2, speed: 600 + rand() * 700, size: 16 + rand() * 22, spin: (rand() - 0.5) * 900, sway: rand() * 6.28,
  color: ["#FFD166", "#FF6B9D", "#4ADE80", "#38BDF8", "#FFFFFF", "#A78BFA"][Math.floor(rand() * 6)], star: rand() < 0.3,
}));
function confetti(lt) {
  return CONFETTI.map((c) => {
    const a = lt - c.delay;
    if (a < 0) return "";
    const y = -60 + a * c.speed, x = c.x + 40 * Math.sin(a * 3 + c.sway);
    if (y > H + 60) return "";
    const tr = `rotate(${a * c.spin} ${x} ${y})`;
    return c.star ? `<path transform="${tr}" d="${starPath(x, y, c.size)}" fill="${c.color}"/>`
      : `<rect transform="${tr}" x="${x - c.size / 2}" y="${y - c.size / 4}" width="${c.size}" height="${c.size / 2}" rx="4" fill="${c.color}"/>`;
  }).join("");
}

function checkBox(x, y, done, p) {
  return `<rect x="${x - 60}" y="${y - 60}" width="120" height="120" rx="32" fill="${done ? "#22C55E" : "#fff"}" stroke="${done ? "#16A34A" : "#C9C3FF"}" stroke-width="9"/>
    ${done ? `<path transform="translate(${x} ${y}) scale(${p})" d="M-30,2 L-8,24 L32,-22" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>` : ""}`;
}

// End card with the download QR code; starts at `start`.
const END_EN = { a: "Turn tasks", b: "into stars", btn: "Free on iOS &amp; Android", scan: "Scan or visit" };
function endCard(t, start, txt = END_EN) {
  const lt = t - start;
  const lp = easeOutBack(prog(lt, 0.1, 0.6));
  const bob = 10 * Math.sin(lt * 3);
  const btn = easeOutBack(prog(lt, 0.9, 0.5));
  const qr = easeOutBack(prog(lt, 1.3, 0.5));
  return `
    <g transform="translate(540 ${480 + bob}) scale(${lp})"><image href="${LOGO_HREF}" x="-290" y="-290" width="580" height="580"/></g>
    ${popText(t, start + 0.4, 540, 940, 112, "#fff", txt.a)}
    ${popText(t, start + 0.6, 540, 1060, 112, YELLOW, txt.b)}
    ${btn > 0 ? `<g transform="translate(540 1210) scale(${btn})" filter="url(#shadow)">
      <rect x="-380" y="-70" width="760" height="140" rx="70" fill="#fff"/>
      <text x="0" y="20" text-anchor="middle" font-family="${FONT}" font-size="56" font-weight="800" fill="#6C63FF">${txt.btn}</text></g>` : ""}
    ${qr > 0 ? `<g transform="translate(540 1520) scale(${qr})" filter="url(#shadow)">
      <rect x="-170" y="-170" width="340" height="340" rx="36" fill="#fff"/>
      <image href="${QR}" x="-150" y="-150" width="300" height="300"/></g>` : ""}
    ${popText(t, start + 1.6, 540, 1760, 46, "#fff", txt.scan, 600)}
    ${popText(t, start + 1.7, 540, 1830, 50, YELLOW, LINK, 800)}`;
}

// ── video 1: "No more nagging" (15.5 s) ───────────────────────────────────
function nagging(t) {
  if (t < 6) {
    const surprised = t > 4.6;
    const k = kid(540, 1250, 1.35, { ...ADAM, mood: surprised ? 1 : -1, blink: blinking(t, [1.9, 5.3]),
      armL: surprised ? 140 : 15, armR: surprised ? 140 : 15, rot: surprised ? 0 : 2 * Math.sin(t * 9) });
    const nags = [["Clean your room!", 0.5, 330, 520, -6], ["Brush your teeth!", 1.2, 720, 680, 5], ["Homework!!", 1.9, 330, 840, -3]];
    const dim = clamp((t - 3.4) / 0.4);
    const bubbles = nags.map(([s, at, x, y, r]) =>
      bubble(x + 6 * Math.sin(t * 30) * (t > at && t < at + 0.4), y, s.length * 33 + 80, s, 54, prog(t, at, 0.4) * (1 - dim), "down", r)).join("");
    const drop = easeOutBounce(prog(t, 3.6, 1));
    const star = t > 3.6 ? mascot(540, lerp(-300, 560, drop), 190, { rot: 8 * Math.sin(t * 6), mouth: 0.8 + 0.2 * Math.sin(t * 8), blink: blinking(t, [5.6]) }) : "";
    return `${popText(t, 0.1, 540, 250, 84, "#fff", "Sound familiar?")}
      ${popText(t, 2.4, 540, 1840, 64, YELLOW, "Every. Single. Day.", 800)}
      ${k}${bubbles}${star}
      ${bubble(540, 850, 560, "Let me help!", 64, prog(t, 4.5, 0.4), "up")}`;
  }
  if (t < 11.5) {
    const TASKS = [{ label: "Clean my room", at: 7.3 }, { label: "Brush teeth", at: 8.7 }, { label: "Homework", at: 10.1 }];
    const enter = easeOutBack(prog(t, 6, 0.6)), dy = lerp(H, 0, enter);
    const count = TASKS.filter((k) => t >= k.at + 0.6).length;
    const jump = TASKS.reduce((s, k) => s + hop(t, k.at + 0.6, 0.4), 0);
    const rowY = (i) => 970 + i * 180;
    const rows = TASKS.map((k, i) => {
      const y = rowY(i) + dy, done = t >= k.at;
      return `${checkBox(220, y, done, easeOutBack(prog(t, k.at, 0.35)))}
        <text x="320" y="${y + 22}" font-family="${FONT}" font-size="60" font-weight="700" fill="${done ? "#9C97B8" : INK}">${k.label}</text>
        ${done ? "" : `<path d="${starPath(880, y, 32)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="4"/>`}`;
    }).join("");
    const lastLand = TASKS.map((k) => k.at + 0.6).filter((x) => t >= x).pop() ?? -9;
    return `${popText(t, 6.1, 540, 240, 84, "#fff", "Now they ask")}
      ${popText(t, 6.3, 540, 345, 84, YELLOW, "to do it!")}
      ${kid(260, 520 - 60 * jump, 0.62, { ...ADAM, mood: 1, armL: 15 + 120 * jump, armR: 15 + 120 * jump, blink: blinking(t, [8.1, 10.6]) })}
      ${counterBadge(760, 560, count, 1 + 0.18 * hop(t, lastLand, 0.3))}
      <g filter="url(#shadow)"><rect x="80" y="${770 + dy}" width="920" height="680" rx="56" fill="#fff"/></g>
      <text x="150" y="${845 + dy}" font-family="${FONT}" font-size="38" font-weight="800" fill="#6C63FF" letter-spacing="3">TODAY'S TASKS</text>
      ${rows}
      ${TASKS.map((k, i) => flyingStar(t, k.at, [880, rowY(i)], [700, 560])).join("")}
      ${mascot(860, 1560 - 30 * Math.abs(Math.sin(t * 4)), 120, { rot: 8 * Math.sin(t * 5), mouth: 1 })}
      ${popText(t, 6.8, 400, 1600, 62, "#fff", "No nagging.", 800)}
      ${popText(t, 7.2, 400, 1690, 62, YELLOW, "Just stars.", 800)}`;
  }
  return endCard(t, 11.5);
}

// ── video 2: "Morning routine" (17 s) ─────────────────────────────────────
const ICONS = {
  teeth: `<rect x="-90" y="-14" width="180" height="28" rx="14" fill="#38BDF8"/><rect x="40" y="-50" width="60" height="36" rx="8" fill="#fff" stroke="#38BDF8" stroke-width="8"/>`,
  shirt: `<path d="M-60,-70 L-110,-40 L-85,0 L-60,-15 L-60,80 L60,80 L60,-15 L85,0 L110,-40 L60,-70 Q0,-30 -60,-70Z" fill="#FF6B9D" stroke="#E04B7F" stroke-width="8" stroke-linejoin="round"/>`,
  bowl: `<path d="M-100,-10 L100,-10 Q95,80 0,80 Q-95,80 -100,-10Z" fill="#FFB347" stroke="#E08A1E" stroke-width="8"/><circle cx="-40" cy="-20" r="18" fill="#FF6B6B"/><circle cx="0" cy="-26" r="18" fill="#4ADE80"/><circle cx="40" cy="-20" r="18" fill="#FFD166"/>`,
  bag: `<rect x="-75" y="-70" width="150" height="160" rx="40" fill="#A78BFA" stroke="#7C5CE0" stroke-width="8"/><path d="M-35,-70 Q0,-120 35,-70" fill="none" stroke="#7C5CE0" stroke-width="12"/><rect x="-45" y="10" width="90" height="50" rx="14" fill="#7C5CE0"/>`,
};
function morning(t) {
  if (t < 3.5) {
    const awake = t > 2.4;
    const shake = t < 2.4 ? 8 * Math.sin(t * 50) : 0;
    const zz = awake ? "" : [0, 0.5, 1].map((d) => {
      const p = ((t + d) % 1.5) / 1.5;
      return `<text x="${700 + p * 90}" y="${830 - p * 200}" font-family="${FONT}" font-size="${50 + p * 30}" font-weight="800" fill="#fff" opacity="${1 - p}">Z</text>`;
    }).join("");
    const sun = easeOut(prog(t, 0, 2.5));
    return `<circle cx="540" cy="${lerp(1950, 1700, sun)}" r="420" fill="${YELLOW}" opacity="0.35"/>
      <g transform="translate(540 380) rotate(${shake})">
        <circle r="150" fill="#fff" stroke="#FF6B6B" stroke-width="18"/><circle cx="-110" cy="-120" r="45" fill="#FF6B6B"/><circle cx="110" cy="-120" r="45" fill="#FF6B6B"/>
        <text x="0" y="28" text-anchor="middle" font-family="${FONT}" font-size="84" font-weight="800" fill="${INK}">7:00</text></g>
      ${kid(540, 1150, 1.3, { ...SARA, sleep: !awake, mood: awake ? 1 : 0, rot: awake ? 0 : -4, armL: awake ? 150 : 10, armR: awake ? 150 : 10 })}
      ${zz}
      ${t > 1.4 ? mascot(860, lerp(2100, 1600, easeOutBack(prog(t, 1.4, 0.6))), 130, { rot: 10 * Math.sin(t * 6), mouth: 1 }) : ""}
      ${bubble(540, 700, 560, "Rise and shine!", 56, prog(t, 1.8, 0.4), "down")}`;
  }
  if (t < 12.5) {
    const STEPS = [["Brush teeth", "teeth"], ["Get dressed", "shirt"], ["Eat breakfast", "bowl"], ["Pack school bag", "bag"]];
    const lt = Math.max(0, t - 3.6), i = Math.min(3, Math.floor(lt / 2.2)), st = lt - i * 2.2;
    const doneCount = STEPS.filter((_, j) => lt >= j * 2.2 + 1.2).length;
    const barP = STEPS.reduce((s, _, j) => s + easeOut(prog(lt, j * 2.2 + 1.2, 0.4)), 0) / 4;
    const slideIn = easeOutBack(prog(st, 0, 0.5)), slideOut = i < 3 ? easeOut(prog(st, 1.9, 0.3)) : 0;
    const cx = 540 + lerp(900, 0, slideIn) - 1100 * slideOut;
    const checked = st >= 1.2;
    const jump = hop(lt, i * 2.2 + 1.6, 0.4);
    return `${popText(t, 3.6, 540, 230, 80, "#fff", "Our morning routine")}
      <rect x="140" y="320" width="800" height="50" rx="25" fill="#fff" opacity="0.2"/>
      <rect x="140" y="320" width="${Math.max(50, 800 * barP)}" height="50" rx="25" fill="${YELLOW}"/>
      <text x="540" y="430" text-anchor="middle" font-family="${FONT}" font-size="46" font-weight="700" fill="#fff">${doneCount} of 4 done</text>
      <g transform="translate(${cx} 760)" filter="url(#shadow)">
        <rect x="-360" y="-250" width="720" height="500" rx="56" fill="#fff"/>
        <g transform="translate(0 -70) scale(1.3)">${ICONS[STEPS[i][1]]}</g>
        <text x="0" y="150" text-anchor="middle" font-family="${FONT}" font-size="66" font-weight="800" fill="${INK}">${STEPS[i][0]}</text>
        ${checked ? `<g transform="translate(270 -190) scale(${easeOutBack(prog(st, 1.2, 0.35))})"><circle r="70" fill="#22C55E"/>
          <path d="M-30,2 L-8,24 L32,-22" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/></g>` : ""}
      </g>
      ${flyingStar(t, 3.6 + i * 2.2 + 1.2, [cx + 270, 570], [540, 345])}
      ${kid(540, 1390 - 80 * jump, 0.95, { ...SARA, mood: 1, armL: 20 + 130 * jump, armR: 20 + 130 * jump, blink: blinking(t, [5.1, 9.9]) })}
      ${mascot(170, 1700, 100, { rot: 10 * Math.sin(t * 4), mouth: 0.6 + 0.4 * jump })}`;
  }
  if (t < 14) {
    const lt = t - 12.5, j = hop(lt, 0.1, 0.5) + hop(lt, 0.7, 0.5);
    return `${popText(t, 12.6, 540, 420, 120, YELLOW, "Ready by 7:30!")}
      ${popText(t, 12.9, 540, 540, 60, "#fff", "+4 stars before school", 700)}
      ${kid(540, 1200 - 100 * j, 1.3, { ...SARA, mood: 1, armL: 150, armR: 150 })}
      ${confetti(lt)}`;
  }
  return endCard(t, 14);
}

// ── video 3: "Sibling showdown" (16.5 s) ──────────────────────────────────
const RACE = { sara: [3.4, 4.3, 5.3, 6.4, 7.1, 8.4, 9.2], adam: [3.8, 4.7, 5.0, 5.9, 7.6, 8.0] };
function race(t) {
  if (t < 3) {
    const vs = easeOutBack(prog(t, 1.2, 0.5));
    return `${popText(t, 0.1, 540, 260, 96, "#fff", "Sibling")}
      ${popText(t, 0.3, 540, 380, 110, YELLOW, "SHOWDOWN!")}
      ${kid(lerp(-300, 290, easeOutBack(prog(t, 0.4, 0.6))), 1050, 1.05, { ...SARA, mood: 1, armL: 120, blink: blinking(t, [2]) })}
      ${kid(lerp(1380, 790, easeOutBack(prog(t, 0.6, 0.6))), 1050, 1.05, { ...ADAM, mood: 1, armR: 120 })}
      ${vs > 0 ? `<g transform="translate(540 980) scale(${vs * (1 + 0.08 * Math.sin(t * 10))})"><circle r="95" fill="#FF6B6B" stroke="#fff" stroke-width="10"/>
        <text y="32" text-anchor="middle" font-family="${FONT}" font-size="88" font-weight="900" fill="#fff">VS</text></g>` : ""}
      ${popText(t, 1, 290, 1440, 64, "#fff", "Sara", 800)}${popText(t, 1.1, 790, 1440, 64, "#fff", "Adam", 800)}`;
  }
  const score = (k) => RACE[k].reduce((s, at) => s + easeOutBack(prog(t, at, 0.35)), 0);
  const whole = (k) => RACE[k].filter((at) => t >= at).length;
  const BASE = 1650, cols = [["sara", 300, SARA, "Sara", "#FF6B9D"], ["adam", 780, ADAM, "Adam", "#38BDF8"]];
  const lt = t - 10, won = t >= 10, end = t >= 12.5;
  if (end) return endCard(t, 12.5);
  const parts = cols.map(([k, x, look, name, color]) => {
    const h = 140 + score(k) * 85, top = BASE - h;
    const jump = RACE[k].reduce((s, at) => s + hop(t, at + 0.35, 0.35), 0) + (won && k === "sara" ? hop(lt, 0.4, 0.5) + hop(lt, 1, 0.5) : 0);
    const look2 = { ...look, mood: won && k === "adam" ? 0 : 1, crown: won && k === "sara" ? prog(lt, 0, 0.9) : 0,
      armL: 20 + 130 * Math.min(1, jump), armR: 20 + 130 * Math.min(1, jump), blink: blinking(t, [4.4, 7.9, 11.3]) };
    const stars = RACE[k].map((at) => flyingStar(t, at - 0.5, [540, 560], [x, top], 0.5)).join("");
    return `<rect x="${x - 120}" y="${top}" width="240" height="${h}" rx="30" fill="${color}"/>
      <rect x="${x - 120}" y="${top}" width="240" height="30" rx="15" fill="#fff" opacity="0.3"/>
      <text x="${x}" y="${top + 110}" text-anchor="middle" font-family="${FONT}" font-size="96" font-weight="900" fill="#fff">${whole(k)}</text>
      <text x="${x}" y="${BASE + 90}" text-anchor="middle" font-family="${FONT}" font-size="58" font-weight="800" fill="#fff">${name}</text>
      ${kid(x, top - 245 * 0.6 - 90 * jump, 0.6, look2)}${stars}`;
  }).join("");
  return `${won ? popText(t, 10.2, 540, 250, 92, YELLOW, "Sara wins!") + popText(t, 10.5, 540, 350, 56, "#fff", "Adam: \"Next month is mine!\"", 700)
      : popText(t, 3, 540, 260, 80, "#fff", "Race to the top!")}
    ${won ? "" : mascot(540, 560 + 20 * Math.sin(t * 5), 110, { rot: 12 * Math.sin(t * 6), mouth: 1 })}
    <rect x="80" y="${BASE}" width="920" height="12" rx="6" fill="#fff" opacity="0.5"/>
    ${parts}${won ? confetti(lt) : ""}`;
}

// ── render ────────────────────────────────────────────────────────────────
const VIDEOS = {
  nagging: { fn: nagging, dur: 15.5, cuts: [6, 11.5], out: "starbo-cartoon-no-nagging.mp4" },
  morning: { fn: morning, dur: 17, cuts: [3.5, 12.5, 14], out: "starbo-cartoon-morning-routine.mp4" },
  race: { fn: race, dur: 16.5, cuts: [3, 12.5], out: "starbo-cartoon-sibling-showdown.mp4" },
};
function frameSvg(v, t) {
  const fade = Math.max(0, ...v.cuts.map((c) => 1 - Math.abs(t - c) / 0.2));
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}">
    ${defs}${background(t)}${v.fn(t)}
    ${fade > 0 ? `<rect width="${W}" height="${H}" fill="${BG_TOP}" opacity="${fade}"/>` : ""}</svg>`;
}
async function render(v) {
  const out = path.join(v.dir || OUT_DIR, v.out);
  const ff = spawn(ffmpeg, ["-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-",
    "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium",
    "-c:a", "aac", "-shortest", "-movflags", "+faststart", out], { stdio: ["pipe", "ignore", "inherit"] });
  const total = Math.round(v.dur * FPS);
  for (let f = 0; f < total; f++) {
    const buf = await sharp(Buffer.from(frameSvg(v, f / FPS))).ensureAlpha().raw().toBuffer();
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log("wrote", out);
}
async function main() {
  const [which = "all", flag, sec, png] = process.argv.slice(2);
  if (flag === "--frame") return sharp(Buffer.from(frameSvg(VIDEOS[which], Number(sec)))).png().toFile(png);
  for (const k of which === "all" ? Object.keys(VIDEOS) : [which]) await render(VIDEOS[k]);
}
if (require.main === module) main();
module.exports = { kid, bubble, counterBadge, flyingStar, confetti, checkBox, endCard, frameSvg, render, SARA, ADAM };
