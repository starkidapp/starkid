// "How StarBo works" — the full family journey as a cartoon + real app screens.
// Download → sign up → add kids → add tasks → kid does the task & ticks it → parent sees it live on
// their own phone → family challenge → end challenge & reward the winner.
// 1080×1920 (9:16), 30 fps, MP4.
// usage (needs sharp + ffmpeg-static):
//   node store-assets/generate-journey-video.js store-assets/social/starbo-how-it-works-1080x1920.mp4
//   node store-assets/generate-journey-video.js x --frame <seconds> <out.png>
const sharp = require("sharp");
const path = require("path");
const { spawn } = require("child_process");
const C = require("./generate-cartoon-video.js");
const F = require("./generate-family-story-video.js");
const { W, H, FPS, FONT, YELLOW, INK, BG_TOP, clamp, prog, lerp, easeOut, easeOutBack, hop, blinking, starPath, mascot, background, defs, popText, sceneEnd } = C;
const { P, MOM, DAD, LEO, MIA, PURPLE, room, bubble, caption, flyingStar } = F;

const DURATION = 48;
const ROOT = path.join(__dirname, "..");
const DEMO = (n) => path.join(ROOT, `screenshots/demo/IMG_${n}.png`);
const SAM = { s: 5.8, skin: "#F1C39B", hair: "#C68B4E", style: "tuft", shirt: "#FBBF24", pants: "#38BDF8", legLen: 28, torso: 24, headR: 15, tw: 23 };

// Real app screenshots (1206×2622), pre-shrunk once so each frame renders fast.
const SHOTS = {
  home: "2851", kidPicker: "2853", kidScreen: "2854", kidStar: "2855", kidDone: "2856",
  dashboard: "2858", leaderboard: "2859", addTask: "2860", addKid: "2861",
};
const IMG = {};
async function loadImages() {
  for (const [k, n] of Object.entries(SHOTS)) {
    const buf = await sharp(DEMO(n)).resize(600).jpeg({ quality: 88 }).toBuffer();
    IMG[k] = "data:image/jpeg;base64," + buf.toString("base64");
  }
  const icon = await sharp(path.join(ROOT, "assets/images/starbo-icon.png")).resize(220).jpeg({ quality: 90 }).toBuffer();
  IMG.icon = "data:image/jpeg;base64," + icon.toString("base64");
  for (const n of [1, 2, 3]) {
    const f = ["", "1-home", "2-celebrate", "3-kid-tasks"][n];
    const b = await sharp(path.join(ROOT, `store-assets/screenshots/png/android-phone/${f}.png`)).resize(180).jpeg({ quality: 85 }).toBuffer();
    IMG["store" + n] = "data:image/jpeg;base64," + b.toString("base64");
  }
}

// ── devices ───────────────────────────────────────────────────────────────
const RATIO = 2622 / 1206;
let clipId = 0;
/**
 * Phone frame with screen content. `layers` = [{ img, opacity }] or raw SVG via `extra(sx, sy, sw, sh)`.
 * Returns { svg, at(nx, ny) } where `at` maps normalised screen coords to canvas coords.
 */
function phone(cx, top, sw, layers, extra = null, label = null) {
  const sh = sw * RATIO, bez = sw * 0.035, x = cx - sw / 2 - bez, y = top - bez;
  const id = `scr${clipId++}`;
  const r = sw * 0.12;
  const imgs = layers.filter((l) => l.opacity > 0.001).map((l) =>
    `<image href="${l.img}" x="${cx - sw / 2}" y="${top}" width="${sw}" height="${sh}" opacity="${l.opacity}" preserveAspectRatio="none"/>`).join("");
  const svg = `
    <defs><clipPath id="${id}"><rect x="${cx - sw / 2}" y="${top}" width="${sw}" height="${sh}" rx="${r}"/></clipPath></defs>
    <g filter="url(#shadow)"><rect x="${x}" y="${y}" width="${sw + 2 * bez}" height="${sh + 2 * bez}" rx="${r + bez}" fill="#1E1B3A"/></g>
    <g clip-path="url(#${id})"><rect x="${cx - sw / 2}" y="${top}" width="${sw}" height="${sh}" fill="#FBF7F0"/>${imgs}${extra ? extra(cx - sw / 2, top, sw, sh) : ""}</g>
    ${label ? `<g transform="translate(${cx} ${y - 46})"><rect x="-150" y="-36" width="300" height="72" rx="36" fill="#fff" opacity="0.95"/>
      <text x="0" y="14" text-anchor="middle" font-family="${FONT}" font-size="38" font-weight="800" fill="${INK}">${label}</text></g>` : ""}`;
  return { svg, at: (nx, ny) => [cx - sw / 2 + nx * sw, top + ny * sh], sw, sh };
}
/** Crossfade between screenshots. steps = [[startTime, imageKey], ...]. */
function screens(t, steps, fade = 0.3) {
  const shown = steps.filter(([at]) => t >= at);
  if (!shown.length) return [];
  const [at, key] = shown[shown.length - 1], prev = shown[shown.length - 2];
  const o = prev ? clamp((t - at) / fade) : 1;
  return [...(prev && o < 1 ? [{ img: IMG[prev[1]], opacity: 1 }] : []), { img: IMG[key], opacity: o }];
}
function tapAt(t, when, [x, y]) {
  const p = prog(t, when - 0.45, 0.7);
  if (p <= 0 || p >= 1) return "";
  const press = hop(t, when - 0.1, 0.3);
  const appear = clamp(p * 4) * clamp((1 - p) * 4);
  return `<g transform="translate(${x + 30} ${y + 40})" opacity="${appear}">
    <circle cx="-30" cy="-40" r="${30 + 50 * press}" fill="#fff" opacity="${0.5 * press}"/>
    <path transform="scale(${1 - 0.12 * press})" d="M-30,-40 C-30,-52 -12,-52 -12,-40 L-12,0 C-12,-10 6,-10 6,0 C6,-8 22,-8 22,2 C22,-4 38,-4 38,6 L38,40 C38,64 20,80 -4,80 C-24,80 -36,70 -46,52 L-62,22 C-68,10 -54,2 -46,12 L-30,30 Z"
      fill="#FFD9C2" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/></g>`;
}

// ── scene 1: download (0–5) ───────────────────────────────────────────────
function sceneDownload(t) {
  const installed = t > 3.4, installing = t > 2.1 && !installed;
  const ring = prog(t, 2.1, 1.3);
  const ph = phone(560, 470, 560, [], (sx, sy, sw) => {
    const btn = installing
      ? `<circle cx="${sx + sw - 90}" cy="${sy + 330}" r="34" fill="none" stroke="#E6E2FF" stroke-width="8"/>
         <circle cx="${sx + sw - 90}" cy="${sy + 330}" r="34" fill="none" stroke="${PURPLE}" stroke-width="8" stroke-dasharray="${2 * Math.PI * 34}" stroke-dashoffset="${2 * Math.PI * 34 * (1 - ring)}" transform="rotate(-90 ${sx + sw - 90} ${sy + 330})"/>`
      : `<rect x="${sx + sw - 170}" y="${sy + 302}" width="150" height="58" rx="29" fill="${PURPLE}"/>
         <text x="${sx + sw - 95}" y="${sy + 342}" text-anchor="middle" font-family="${FONT}" font-size="30" font-weight="800" fill="#fff">${installed ? "OPEN" : "INSTALL"}</text>`;
    return `<rect x="${sx}" y="${sy}" width="${sw}" height="1300" fill="#fff"/>
      <rect x="${sx + 24}" y="${sy + 90}" width="${sw - 48}" height="70" rx="35" fill="#F1F0F7"/>
      <text x="${sx + 70}" y="${sy + 136}" font-family="${FONT}" font-size="32" font-weight="600" fill="#8A84B8">starbo</text>
      <circle cx="${sx + 50}" cy="${sy + 124}" r="11" fill="none" stroke="#8A84B8" stroke-width="4"/>
      <defs><clipPath id="icn"><rect x="${sx + 24}" y="${sy + 220}" width="160" height="160" rx="36"/></clipPath></defs>
      <image href="${IMG.icon}" x="${sx + 24}" y="${sy + 220}" width="160" height="160" clip-path="url(#icn)"/>
      <text x="${sx + 204}" y="${sy + 268}" font-family="${FONT}" font-size="38" font-weight="800" fill="${INK}">StarBo</text>
      <text x="${sx + 204}" y="${sy + 306}" font-family="${FONT}" font-size="24" font-weight="600" fill="#8A84B8">Kids Tasks &amp; Rewards</text>
      ${btn}
      <text x="${sx + 24}" y="${sy + 440}" font-family="${FONT}" font-size="26" font-weight="700" fill="#8A84B8">Free · English &amp; العربية</text>
      ${[1, 2, 3].map((n, i) => `<image href="${IMG["store" + n]}" x="${sx + 24 + i * 176}" y="${sy + 470}" width="164" height="292" preserveAspectRatio="xMidYMid slice"/>`).join("")}`;
  });
  const mom = P(MOM, { x: 150, y: 1890, s: 6.2, armL: [20, 10], armR: [100, 100], mouth: "smile", blink: blinking(t, [1.4, 4.2]) });
  return `${background(t)}${ph.svg}${tapAt(t, 2.0, ph.at(0.83, 0.12))}${tapAt(t, 4.3, ph.at(0.83, 0.12))}${mom.svg}
    ${caption(t, 0.15, "1. Download StarBo", "free on iOS & Android".replace("&", "&amp;"))}`;
}

// ── scene 2: sign up (5–10) ───────────────────────────────────────────────
function sceneSignup(t) {
  const typed = (s, a, b) => s.slice(0, Math.round(s.length * prog(t, a, b - a)));
  const showHome = t > 8.8;
  const ph = phone(560, 470, 560, showHome ? [{ img: IMG.home, opacity: clamp((t - 8.8) / 0.3) }] : [], (sx, sy, sw) => {
    if (showHome && t > 9.1) return "";
    const field = (i, label, val, active) => `
      <text x="${sx + 40}" y="${sy + 360 + i * 150}" font-family="${FONT}" font-size="26" font-weight="700" fill="${INK}">${label}</text>
      <rect x="${sx + 34}" y="${sy + 378 + i * 150}" width="${sw - 68}" height="78" rx="20" fill="#fff" stroke="${active ? PURPLE : "#E6E2FF"}" stroke-width="4"/>
      <text x="${sx + 58}" y="${sy + 428 + i * 150}" font-family="${FONT}" font-size="32" font-weight="600" fill="${INK}">${val}</text>`;
    const press = hop(t, 8.35, 0.3);
    return `<rect x="${sx}" y="${sy}" width="${sw}" height="1300" fill="#FBF7F0" opacity="${showHome ? 1 - clamp((t - 8.8) / 0.3) : 1}"/>
      <g opacity="${showHome ? 1 - clamp((t - 8.8) / 0.3) : 1}">
      <text x="${sx + sw / 2}" y="${sy + 200}" text-anchor="middle" font-family="${FONT}" font-size="42" font-weight="800" fill="${INK}">Create Parent Account</text>
      <text x="${sx + sw / 2}" y="${sy + 250}" text-anchor="middle" font-family="${FONT}" font-size="24" font-weight="600" fill="#8A84B8">Register once to manage your kids,</text>
      <text x="${sx + sw / 2}" y="${sy + 282}" text-anchor="middle" font-family="${FONT}" font-size="24" font-weight="600" fill="#8A84B8">tasks and stars.</text>
      ${field(0, "Parent name", typed("Sara", 5.5, 6.1), t < 6.2)}
      ${field(1, "Email", typed("sara@email.com", 6.3, 7.3), t >= 6.2 && t < 7.4)}
      ${field(2, "Password", "•".repeat(Math.round(8 * prog(t, 7.4, 0.6))), t >= 7.4 && t < 8.1)}
      <g transform="translate(${sx + sw / 2} ${sy + 900}) scale(${1 - 0.06 * press})">
        <rect x="-${(sw - 68) / 2}" y="-44" width="${sw - 68}" height="88" rx="44" fill="${PURPLE}"/>
        <text x="0" y="12" text-anchor="middle" font-family="${FONT}" font-size="34" font-weight="800" fill="#fff">Create Account</text></g></g>`;
  });
  const mom = P(MOM, { x: 150, y: 1890, s: 6.2, armL: [20, 10], armR: [100, 100], mouth: t > 9 ? "open" : "smile", blink: blinking(t, [7.0]) });
  return `${background(t)}${ph.svg}${tapAt(t, 8.45, ph.at(0.5, 0.71))}${mom.svg}
    ${caption(t, 5.1, "2. Sign up", "in a minute")}`;
}

// ── scene 3: add kids (10–15) ─────────────────────────────────────────────
function sceneAddKids(t) {
  const ph = phone(560, 470, 560, screens(t, [[10, "addKid"], [12.8, "kidPicker"]]));
  const kids = t > 13.2 ? [[MIA, 360, 0], [LEO, 600, 0.15], [SAM, 830, 0.3]].map(([b, x, d]) => {
    const p = easeOutBack(prog(t, 13.2 + d, 0.4));
    return p > 0 ? P(b, { x, y: 1910 + (1 - p) * 500, s: (b.s || 7) * 0.8, armL: [150, 165], armR: [150, 165], mouth: "open" }).svg : "";
  }).join("") : "";
  const mom = P(MOM, { x: 150, y: 1890, s: 6.2, armL: [20, 10], armR: [100, 100], mouth: "smile", blink: blinking(t, [11.2]) });
  return `${background(t)}${ph.svg}${tapAt(t, 11.2, ph.at(0.29, 0.535))}${tapAt(t, 12.5, ph.at(0.29, 0.778))}${mom.svg}${kids}
    ${caption(t, 10.1, "3. Add your kids", "each with a secret PIN")}`;
}

// ── scene 4: add tasks (15–20) ────────────────────────────────────────────
function sceneAddTasks(t) {
  const ph = phone(560, 470, 560, screens(t, [[15, "addTask"], [17.8, "dashboard"]]));
  const typed = "Make your bed".slice(0, Math.round(13 * prog(t, 15.5, 1.0)));
  const overlay = t < 17.8 ? (() => {
    const [x, y] = ph.at(0.06, 0.39), w = ph.sw * 0.82;
    return `<rect x="${x}" y="${y}" width="${w}" height="${ph.sh * 0.04}" fill="#fff"/>
      <text x="${x + 10}" y="${y + ph.sh * 0.03}" font-family="${FONT}" font-size="28" font-weight="600" fill="${INK}">${typed}</text>`;
  })() : "";
  const mom = P(MOM, { x: 150, y: 1890, s: 6.2, armL: [20, 10], armR: [100, 100], mouth: "smile", blink: blinking(t, [16.4]) });
  return `${background(t)}${ph.svg}${overlay}${tapAt(t, 17.5, ph.at(0.29, 0.641))}${mom.svg}
    ${caption(t, 15.1, "4. Add tasks", "and choose the stars")}`;
}

// ── scene 5: kid does the task, ticks it (20–27) ──────────────────────────
function bed(x, y, neat) {
  const n = easeOut(neat);
  const wobble = (1 - n) * 26;
  return `<g transform="translate(${x} ${y})">
    <rect x="-200" y="-150" width="40" height="230" rx="12" fill="#A86B3C" stroke="${INK}" stroke-width="6"/>
    <rect x="-190" y="-10" width="390" height="70" rx="16" fill="#C68B5A" stroke="${INK}" stroke-width="6"/>
    <rect x="-170" y="-60" width="360" height="60" rx="20" fill="#fff" stroke="${INK}" stroke-width="6"/>
    <g transform="translate(${-110 + (1 - n) * 60} ${-75 - (1 - n) * 10}) rotate(${(1 - n) * -25})"><rect x="-60" y="-32" width="120" height="56" rx="24" fill="#fff" stroke="${INK}" stroke-width="6"/></g>
    <path d="M-100,${-62 - wobble} Q-40,${-90 + wobble} 30,${-58 - wobble} Q110,${-80 + wobble} 195,${-60 - wobble * 0.5} L200,40 L${-100 + (1 - n) * 40},40 Z"
      fill="${PURPLE}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="${starPath(80, -10, 26)}" fill="${YELLOW}" opacity="${0.4 + 0.6 * n}"/></g>`;
}
function sceneKidDoes(t) {
  if (t < 23) {
    const neat = prog(t, 20.6, 1.6);
    const pull = Math.sin(t * 9) * (neat > 0 && neat < 1 ? 1 : 0);
    const leo = P(LEO, { x: 420, y: 1700, armL: [60 + 20 * pull, 80], armR: [60 - 20 * pull, 100], mouth: neat >= 1 ? "open" : "smile", blink: blinking(t, [21.4]),
      ...(neat >= 1 ? { armL: [150, 165], armR: [150, 165] } : {}) });
    return `${room()}${bed(780, 1560, neat)}${leo.svg}
      ${neat >= 1 ? bubble(t, 22.3, 360, 880, 420, 120, ["Bed done!"], "down") : ""}
      ${caption(t, 20.1, "5. Kids do their tasks", "in real life")}`;
  }
  // Kid ticks the task on the family tablet/phone.
  const ph = phone(540, 470, 560, screens(t, [[23, "kidScreen"], [24.4, "kidStar"], [25.6, "kidDone"]]));
  const burst = t > 24.4 ? Array.from({ length: 10 }, (_, i) => {
    const p = prog(t, 24.4, 0.9); if (p >= 1) return "";
    const a = (i / 10) * Math.PI * 2, d = 120 + 360 * easeOut(p);
    return `<path d="${starPath(540 + d * Math.cos(a), 1100 + d * Math.sin(a), 26 * (1 - p) + 6)}" fill="${YELLOW}" opacity="${1 - p}"/>`;
  }).join("") : "";
  const leo = P(LEO, { x: 150, y: 1900, s: 5.6, armL: [150, 165], armR: t > 24.4 ? [150, 170] : [110, 95], mouth: t > 24.4 ? "open" : "smile" });
  return `${background(t)}${ph.svg}${burst}${tapAt(t, 24.3, ph.at(0.82, 0.585))}${leo.svg}
    ${caption(t, 23.05, "…then tick them off", "and earn stars!")}`;
}

// ── scene 6: parent sees it live on their own phone (27–33) ───────────────
function sceneLive(t) {
  const left = phone(270, 560, 330, [{ img: IMG.kidDone, opacity: 1 }], null, "Leo's tablet");
  const right = phone(810, 560, 330, [{ img: IMG.dashboard, opacity: 1 }], (sx, sy, sw, sh) => {
    const p = easeOutBack(prog(t, 29.3, 0.4)), glow = t > 29.3 ? 0.5 + 0.5 * Math.sin(t * 8) : 0;
    return p > 0 ? `<rect x="${sx + sw * 0.03}" y="${sy + sh * 0.6}" width="${sw * 0.94}" height="${sh * 0.2}" rx="20" fill="none" stroke="${YELLOW}" stroke-width="${6 + 4 * glow}"/>
      <g transform="translate(${sx + sw * 0.62} ${sy + sh * 0.77}) scale(${p})"><rect x="-70" y="-34" width="140" height="68" rx="34" fill="#22C55E"/>
      <text x="-12" y="12" text-anchor="middle" font-family="${FONT}" font-size="34" font-weight="800" fill="#fff">+1</text><path d="${starPath(36, 0, 20)}" fill="${YELLOW}"/></g>` : "";
  }, "Mum's phone");
  // Stars travel through the cloud from tablet to phone.
  const cloud = `<g transform="translate(540 470)" opacity="0.95"><path d="M-90,30 Q-110,-20 -60,-25 Q-50,-70 0,-60 Q40,-90 70,-40 Q120,-40 105,10 Q120,40 80,40 L-70,40 Q-100,45 -90,30 Z" fill="#fff"/>
    <text x="0" y="20" text-anchor="middle" font-family="${FONT}" font-size="30" font-weight="800" fill="${PURPLE}">sync</text></g>`;
  const flyers = [0, 1, 2].map((i) => {
    const p = prog(t, 27.8 + i * 0.25, 1.3); if (p <= 0 || p >= 1) return "";
    const x = lerp(270, 810, p), y = lerp(900, 900, p) - 470 * Math.sin(p * Math.PI);
    return flyingStar(x, y, 26 + 10 * Math.sin(p * Math.PI), p * 360);
  }).join("");
  const mom = P(MOM, { x: 860, y: 1900, s: 5.8, armL: t > 29.6 ? [150, 170] : [20, 10], armR: [25, 10], mouth: t > 29.4 ? "open" : "smile", blink: blinking(t, [31.5]) });
  const leo = P(LEO, { x: 230, y: 1900, s: 5.2, armL: [150, 165], armR: [150, 165], mouth: "open" });
  return `${background(t)}${left.svg}${right.svg}${cloud}${flyers}${leo.svg}${mom.svg}
    ${bubble(t, 29.8, 640, 1330, 420, 110, ["Well done, Leo!"], "down", 46)}
    ${caption(t, 27.1, "6. Parents see it live", "on their own phone")}`;
}

// ── scene 7: friendly family challenge (33–38) ────────────────────────────
function sceneChallenge(t) {
  const ph = phone(540, 470, 470, [{ img: IMG.leaderboard, opacity: 1 }]);
  const lt = t - 33;
  const j = (o) => hop((lt + o) % 0.75, 0, 0.45);
  const kids = [[MIA, 260, 0.25], [SAM, 820, 0.5], [LEO, 540, 0]].map(([b, x, o]) =>
    P(b, { x, y: 1910 - 50 * j(o), s: (b.s || 7) * 0.8, armL: [150, 165 + 10 * Math.sin(t * 9)], armR: [150, 165 - 10 * Math.sin(t * 9)], mouth: "open" }).svg).join("");
  return `${background(t)}${ph.svg}${kids}${caption(t, 33.1, "7. A friendly challenge", "who'll be the top star?")}`;
}

// ── scene 8: end challenge & reward the winner (38–44) ────────────────────
const CONF = Array.from({ length: 70 }, (_, i) => ({ x: (i * 197) % W, d: (i % 7) * 0.15, v: 600 + (i * 53) % 500, sz: 14 + (i % 5) * 4, c: ["#FFD166", "#FF6B9D", "#4ADE80", "#38BDF8", "#A78BFA"][i % 5], star: i % 3 === 0 }));
function sceneReward(t) {
  if (t < 40.6) {
    const showModal = t > 39.2;
    const ph = phone(560, 470, 560, [{ img: IMG.dashboard, opacity: 1 }], (sx, sy, sw, sh) => {
      if (!showModal) return "";
      const p = easeOutBack(prog(t, 39.2, 0.35));
      return `<rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" fill="#000" opacity="${0.45 * clamp(p)}"/>
        <g transform="translate(${sx + sw / 2} ${sy + sh * 0.45}) scale(${p})">
          <rect x="-240" y="-200" width="480" height="400" rx="34" fill="#fff"/>
          <text x="0" y="-130" text-anchor="middle" font-family="${FONT}" font-size="31" font-weight="800" fill="${INK}">End Challenge &amp; Award Prize</text>
          <path d="M-50,-80 L50,-80 L42,-20 Q0,10 -42,-20 Z" fill="${YELLOW}" stroke="#B7791F" stroke-width="6"/><rect x="-12" y="-12" width="24" height="30" fill="${YELLOW}" stroke="#B7791F" stroke-width="5"/><rect x="-40" y="16" width="80" height="18" rx="6" fill="#B7791F"/>
          <text x="0" y="90" text-anchor="middle" font-family="${FONT}" font-size="40" font-weight="800" fill="${PURPLE}">Winner: Leo</text>
          <rect x="-200" y="120" width="400" height="60" rx="30" fill="${PURPLE}"/>
          <text x="0" y="160" text-anchor="middle" font-family="${FONT}" font-size="28" font-weight="800" fill="#fff">End Challenge</text></g>`;
    });
    const mom = P(MOM, { x: 150, y: 1890, s: 6.2, armL: [20, 10], armR: [100, 100], mouth: showModal ? "open" : "smile" });
    return `${background(t)}${ph.svg}${tapAt(t, 39.0, ph.at(0.78, 0.483))}${mom.svg}
      ${caption(t, 38.1, "8. End the challenge", "and crown the winner")}`;
  }
  // Real-life reward: mum gives Leo his prize, the family cheers.
  const lt = t - 40.6;
  const give = easeOut(prog(lt, 0.3, 1.0));
  const j = (o) => hop((lt + o) % 0.8, 0, 0.5) * (lt > 1.4 ? 1 : 0);
  const clap = Math.sin(t * 14) > 0;
  const dad = P(DAD, { x: 185, y: 1720, s: 8, armL: clap ? [40, -60] : [30, -30], armR: clap ? [40, -60] : [30, -30], mouth: "open" });
  const mom = P(MOM, { x: 885, y: 1720, s: 8, armL: lt < 1.3 ? [70, 80] : [30, 10], armR: [25, 10], mouth: "open", blink: blinking(t, [42.8]) });
  const leo = P(LEO, { x: 640, y: 1760 - 80 * j(0), armL: lt > 1.3 ? [150, 165] : [70, 90], armR: lt > 1.3 ? [150, 170] : [40, 20], mouth: "open" });
  const mia = P(MIA, { x: 400, y: 1790 - 50 * j(0.3), s: 6.2, armL: [150, 165], armR: [150, 165], mouth: "open" });
  const sam = P(SAM, { x: 300, y: 1830 - 50 * j(0.55), s: 5, armL: [150, 165], armR: [150, 165], mouth: "open" });
  // Gift box travels from mum's hand to Leo, then Leo holds it up.
  const gx = lt > 1.3 ? leo.handL[0] + 30 : lerp(mom.handL[0], 690, give), gy = lt > 1.3 ? leo.handL[1] - 50 : lerp(mom.handL[1], 1230, give) - 120 * Math.sin(give * Math.PI);
  const gift = `<g transform="translate(${gx} ${gy})"><rect x="-55" y="-45" width="110" height="90" rx="10" fill="#FF6B9D" stroke="${INK}" stroke-width="6"/>
    <rect x="-10" y="-45" width="20" height="90" fill="${YELLOW}"/><path d="M0,-45 Q-40,-90 -30,-50 Z M0,-45 Q40,-90 30,-50 Z" fill="${YELLOW}" stroke="${INK}" stroke-width="5"/></g>`;
  const crown = `<g transform="translate(640 ${leo.headTop - 20})"><path d="M-55,15 L-65,-35 L-28,-8 L0,-50 L28,-8 L65,-35 L55,15 Z" fill="${YELLOW}" stroke="#B7791F" stroke-width="6" stroke-linejoin="round"/></g>`;
  const confetti = CONF.map((c) => {
    const a = lt - 1.3 - c.d; if (a < 0) return "";
    const y = -60 + a * c.v, x = c.x + 40 * Math.sin(a * 3 + c.x); if (y > H) return "";
    return c.star ? `<path transform="rotate(${a * 300} ${x} ${y})" d="${starPath(x, y, c.sz)}" fill="${c.c}"/>` : `<rect transform="rotate(${a * 400} ${x} ${y})" x="${x}" y="${y}" width="${c.sz}" height="${c.sz / 2}" rx="3" fill="${c.c}"/>`;
  }).join("");
  return `${room()}${dad.svg}${mom.svg}${sam.svg}${mia.svg}${leo.svg}${crown}${gift}
    ${bubble(t, 41.0, 760, 880, 480, 110, ["So proud of you!"], "down", 48)}
    ${confetti}${caption(t, 40.65, "Proud parents,", "happy kids!")}`;
}

// ── compose ───────────────────────────────────────────────────────────────
const CUTS = [5, 10, 15, 20, 23, 27, 33, 38, 40.6, 44];
function frameSvg(t) {
  clipId = 0;
  let scene;
  if (t < 5) scene = sceneDownload(t);
  else if (t < 10) scene = sceneSignup(t);
  else if (t < 15) scene = sceneAddKids(t);
  else if (t < 20) scene = sceneAddTasks(t);
  else if (t < 27) scene = sceneKidDoes(t);
  else if (t < 33) scene = sceneLive(t);
  else if (t < 38) scene = sceneChallenge(t);
  else if (t < 44) scene = sceneReward(t);
  else scene = background(t) + sceneEnd(t - 44 + 13);
  const fade = Math.max(0, ...CUTS.map((c) => 1 - Math.abs(t - c) / 0.16));
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}">
    ${defs}${scene}${fade > 0 ? `<rect width="${W}" height="${H}" fill="${BG_TOP}" opacity="${fade}"/>` : ""}</svg>`;
}

async function main() {
  await loadImages();
  const [out, flag, sec, png] = process.argv.slice(2);
  if (flag === "--frame") {
    return sharp(Buffer.from(frameSvg(Number(sec)))).png().toFile(png);
  }
  const ffmpeg = require("ffmpeg-static");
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
    if (f % 150 === 0) process.stderr.write(`frame ${f}/${total}\n`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
}
main();
