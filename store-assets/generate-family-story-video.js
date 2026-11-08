// Cartoon "real-life" story video for social media: a family's evening, before & after StarBo.
// 1080×1920 (9:16), 30 fps, MP4 — for Reels, TikTok, YouTube Shorts, Stories, WhatsApp Status.
// usage (needs sharp + ffmpeg-static):
//   node store-assets/generate-family-story-video.js store-assets/social/starbo-family-story-1080x1920.mp4
//   node store-assets/generate-family-story-video.js x --frame <seconds> <out.png>   (preview a single frame)
const sharp = require("sharp");
const { spawn } = require("child_process");
const C = require("./generate-cartoon-video.js");
const { W, H, FPS, FONT, YELLOW, INK, BG_TOP, clamp, prog, lerp, easeOut, easeOutBack, hop, blinking, starPath, mascot, background, defs, popText, sceneEnd } = C;

const DURATION = 26;
const PURPLE = "#6C63FF", SKIN1 = "#F6C9A4", SKIN2 = "#E0A97E", OUT_W = 0.7; // outline width (body units)

// ── characters ────────────────────────────────────────────────────────────
// Front-facing cartoon person. Body units: feet at y=0, head top ≈ -100 (adult). Scaled by `s` px/unit.
// Arms: [upper, fore] angles in degrees from straight down; positive = outward, >90 = raised.
const limb = (x1, y1, x2, y2, w, color) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width="${w + OUT_W * 2}" stroke-linecap="round"/>` +
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
const rad = (d) => (d * Math.PI) / 180;

function person(o) {
  const { x, y, s, skin = SKIN1, hair = "#3B2416", style = "short", shirt, pants, dress = false,
    legLen = 42, torso = 34, headR = 12, tw = 28, armL = [12, 8], armR = [12, 8], mouth = "smile",
    blink = false, angry = false, lookX = 0, bow = null } = o;
  const hipY = -legLen, shY = hipY - torso, cy = shY - 3 - headR * 0.92, r = headR;
  const U = torso * 0.52, L = torso * 0.5, lw = tw * 0.3;
  const arm = (side, [a1, a2]) => {
    const sx = side * (tw / 2 - 2.5), sy = shY + 4;
    const ex = sx + side * U * Math.sin(rad(a1)), ey = sy + U * Math.cos(rad(a1));
    const hx = ex + side * L * Math.sin(rad(a2)), hy = ey + L * Math.cos(rad(a2));
    return { svg: limb(sx, sy, ex, ey, lw * 0.95, shirt) + limb(ex, ey, hx, hy, lw * 0.8, skin) +
      `<circle cx="${hx}" cy="${hy}" r="${lw * 0.55}" fill="${skin}" stroke="${INK}" stroke-width="${OUT_W}"/>`, hand: [hx, hy] };
  };
  const aL = arm(-1, armL), aR = arm(1, armR);
  let back = "", cap = "";
  const arcTop = (k) => `M${-r * k},${cy + r * 0.1} A${r * k},${r * k} 0 0 1 ${r * k},${cy + r * 0.1}`;
  if (style === "long") {
    back = `<path d="M${-r * 1.12},${cy} A${r * 1.12},${r * 1.12} 0 0 1 ${r * 1.12},${cy} L${r * 1.25},${cy + r * 1.95} Q0,${cy + r * 2.2} ${-r * 1.25},${cy + r * 1.95} Z" fill="${hair}" stroke="${INK}" stroke-width="${OUT_W}"/>`;
    cap = `<path d="${arcTop(1.06)} Q${r * 0.2},${cy - r * 0.55} ${-r * 0.75},${cy - r * 0.05} Z" fill="${hair}" stroke="${INK}" stroke-width="${OUT_W}"/>`;
  } else if (style === "pigtails") {
    back = [-1, 1].map((sd) => `<circle cx="${sd * r * 1.15}" cy="${cy + r * 0.15}" r="${r * 0.48}" fill="${hair}" stroke="${INK}" stroke-width="${OUT_W}"/>`).join("");
    cap = `<path d="${arcTop(1.05)} Q${r * 0.5},${cy - r * 0.3} 0,${cy - r * 0.45} Q${-r * 0.5},${cy - r * 0.3} ${-r * 1.05},${cy + r * 0.1} Z" fill="${hair}" stroke="${INK}" stroke-width="${OUT_W}"/>`;
    if (bow) cap += [-1, 1].map((sd) => `<path d="${starPath(sd * r * 1.05, cy - r * 0.45, r * 0.32)}" fill="${bow}" stroke="${INK}" stroke-width="${OUT_W * 0.8}" stroke-linejoin="round"/>`).join("");
  } else { // short (+ optional tuft)
    cap = `<path d="${arcTop(1.05)} Q${r * 0.6},${cy - r * 0.42} 0,${cy - r * 0.38} Q${-r * 0.6},${cy - r * 0.42} ${-r * 1.05},${cy + r * 0.1} Z" fill="${hair}" stroke="${INK}" stroke-width="${OUT_W}"/>`;
    if (style === "tuft") cap += `<path d="M${-r * 0.15},${cy - r * 1.0} Q${r * 0.1},${cy - r * 1.55} ${r * 0.45},${cy - r * 1.3} Q${r * 0.2},${cy - r * 1.2} ${r * 0.25},${cy - r * 0.95} Z" fill="${hair}" stroke="${INK}" stroke-width="${OUT_W}"/>`;
  }
  const ey = cy + r * 0.12, ex = r * 0.36, my = cy + r * 0.45;
  const eyes = [-1, 1].map((sd) => blink
    ? `<line x1="${sd * ex - r * 0.12 + lookX}" y1="${ey}" x2="${sd * ex + r * 0.12 + lookX}" y2="${ey}" stroke="${INK}" stroke-width="${r * 0.08}" stroke-linecap="round"/>`
    : `<ellipse cx="${sd * ex + lookX}" cy="${ey}" rx="${r * 0.11}" ry="${r * 0.14}" fill="${INK}"/><circle cx="${sd * ex + lookX + r * 0.04}" cy="${ey - r * 0.05}" r="${r * 0.04}" fill="#fff"/>`).join("");
  const brows = angry ? [-1, 1].map((sd) => `<line x1="${sd * (ex + r * 0.18)}" y1="${ey - r * 0.36}" x2="${sd * (ex - r * 0.12)}" y2="${ey - r * 0.22}" stroke="${INK}" stroke-width="${r * 0.08}" stroke-linecap="round"/>`).join("") : "";
  const cheeks = [-1, 1].map((sd) => `<ellipse cx="${sd * r * 0.58}" cy="${cy + r * 0.4}" rx="${r * 0.15}" ry="${r * 0.09}" fill="#FF8FA3" opacity="0.7"/>`).join("");
  const mouths = {
    smile: `<path d="M${-r * 0.24},${my} Q0,${my + r * 0.28} ${r * 0.24},${my}" fill="none" stroke="${INK}" stroke-width="${r * 0.08}" stroke-linecap="round"/>`,
    open: `<path d="M${-r * 0.26},${my - r * 0.02} Q0,${my + r * 0.5} ${r * 0.26},${my - r * 0.02} Z" fill="#7A1F2B" stroke="${INK}" stroke-width="${r * 0.06}" stroke-linejoin="round"/>`,
    frown: `<path d="M${-r * 0.2},${my + r * 0.14} Q0,${my - r * 0.08} ${r * 0.2},${my + r * 0.14}" fill="none" stroke="${INK}" stroke-width="${r * 0.08}" stroke-linecap="round"/>`,
    o: `<ellipse cx="0" cy="${my + r * 0.06}" rx="${r * 0.09}" ry="${r * 0.12}" fill="#7A1F2B" stroke="${INK}" stroke-width="${r * 0.05}"/>`,
    flat: `<line x1="${-r * 0.16}" y1="${my + r * 0.06}" x2="${r * 0.16}" y2="${my + r * 0.06}" stroke="${INK}" stroke-width="${r * 0.08}" stroke-linecap="round"/>`,
  };
  const skirt = dress ? `<path d="M${-tw / 2 + 1},${hipY - 6} L${-tw / 2 - 6},${hipY + legLen * 0.42} Q0,${hipY + legLen * 0.5} ${tw / 2 + 6},${hipY + legLen * 0.42} L${tw / 2 - 1},${hipY - 6} Z" fill="${shirt}" stroke="${INK}" stroke-width="${OUT_W}" stroke-linejoin="round"/>` : "";
  const svg = `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0" cy="1" rx="${tw * 0.75}" ry="3" fill="#000" opacity="0.12"/>
    ${back}
    ${limb(-tw * 0.18, hipY, -tw * 0.2, -2.5, lw * 1.05, pants)}${limb(tw * 0.18, hipY, tw * 0.2, -2.5, lw * 1.05, pants)}
    <ellipse cx="${-tw * 0.24}" cy="-1.5" rx="${lw * 0.85}" ry="${lw * 0.45}" fill="${INK}"/><ellipse cx="${tw * 0.24}" cy="-1.5" rx="${lw * 0.85}" ry="${lw * 0.45}" fill="${INK}"/>
    <rect x="-3" y="${shY - 5}" width="6" height="7" fill="${skin}" stroke="${INK}" stroke-width="${OUT_W}"/>
    <rect x="${-tw / 2}" y="${shY - 1}" width="${tw}" height="${torso + 3}" rx="${tw * 0.3}" fill="${shirt}" stroke="${INK}" stroke-width="${OUT_W}"/>
    ${skirt}
    ${aL.svg}${aR.svg}
    <circle cx="0" cy="${cy}" r="${r}" fill="${skin}" stroke="${INK}" stroke-width="${OUT_W}"/>
    ${cap}${brows}${eyes}${cheeks}${mouths[mouth]}
  </g>`;
  const toGlobal = ([hx, hy]) => [x + hx * s, y + hy * s];
  return { svg, handL: toGlobal(aL.hand), handR: toGlobal(aR.hand), chest: [x, y + (shY + 12) * s], headTop: y + (cy - r) * s };
}

// Cast
const MOM = { s: 9, skin: SKIN1, hair: "#5B3A29", style: "long", shirt: "#FF7AA2", pants: "#5B4B8A", dress: true };
const DAD = { s: 9.6, skin: SKIN2, hair: "#2B1B12", style: "short", shirt: "#38BDF8", pants: "#3A3F6B" };
const LEO = { s: 7, skin: SKIN2, hair: "#2B1B12", style: "tuft", shirt: "#4ADE80", pants: "#3B5BDB", legLen: 30, torso: 26, headR: 14, tw: 24 };
const MIA = { s: 7, skin: SKIN1, hair: "#7A4A2A", style: "pigtails", bow: YELLOW, shirt: "#A78BFA", pants: "#F472B6", dress: true, legLen: 30, torso: 26, headR: 14, tw: 24 };
const P = (base, o) => person({ ...base, ...o });

// ── props & scenery ───────────────────────────────────────────────────────
const FLOOR = 1390;
function room() {
  const planks = Array.from({ length: 7 }, (_, i) => `<line x1="0" y1="${FLOOR + 40 + i * 75}" x2="${W}" y2="${FLOOR + 40 + i * 75}" stroke="#C99A6B" stroke-width="3" opacity="0.5"/>`).join("");
  const windowStars = [[700, 560, 16], [860, 520, 11], [920, 650, 14], [760, 700, 9]].map(([x, y, r]) => `<path d="${starPath(x, y, r)}" fill="${YELLOW}"/>`).join("");
  return `
    <defs><linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6EA"/><stop offset="1" stop-color="#FBE3CC"/></linearGradient></defs>
    <rect width="${W}" height="${FLOOR}" fill="url(#wall)"/>
    <rect y="${FLOOR}" width="${W}" height="${H - FLOOR}" fill="#E5BE92"/>${planks}
    <rect y="${FLOOR - 22}" width="${W}" height="26" fill="#fff" stroke="#E9D3BC" stroke-width="3"/>
    <rect x="640" y="470" width="340" height="300" rx="20" fill="#2E2A6B" stroke="#fff" stroke-width="18"/>
    <line x1="810" y1="470" x2="810" y2="770" stroke="#fff" stroke-width="10"/>
    <circle cx="905" cy="560" r="34" fill="#FFF3B0"/>${windowStars}
    <rect x="110" y="520" width="190" height="150" rx="10" fill="#fff" stroke="#E9C29A" stroke-width="12"/>
    <path d="${starPath(205, 595, 46)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="5" stroke-linejoin="round"/>
    <ellipse cx="540" cy="1690" rx="470" ry="120" fill="#C9C3FF" opacity="0.55"/>`;
}
const toys = {
  block: (x, y, k, c, l) => `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-38" y="-38" width="76" height="76" rx="10" fill="${c}" stroke="${INK}" stroke-width="5"/><text x="0" y="20" text-anchor="middle" font-family="${FONT}" font-size="54" font-weight="800" fill="#fff">${l}</text></g>`,
  ball: (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><circle r="40" fill="#FF6B6B" stroke="${INK}" stroke-width="5"/><path d="M-40,0 Q0,-26 40,0" fill="none" stroke="#fff" stroke-width="9"/><path d="M-36,16 Q0,-6 36,16" fill="none" stroke="#FFD166" stroke-width="7"/></g>`,
  teddy: (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="${INK}" stroke-width="5"><circle cx="-26" cy="-58" r="14" fill="#B07A4F"/><circle cx="26" cy="-58" r="14" fill="#B07A4F"/><ellipse cx="0" cy="8" rx="38" ry="40" fill="#B07A4F"/><circle cx="0" cy="-40" r="32" fill="#C68B5A"/><ellipse cx="0" cy="-30" rx="13" ry="9" fill="#F3D3B0"/><circle cx="-11" cy="-46" r="4" fill="${INK}" stroke="none"/><circle cx="11" cy="-46" r="4" fill="${INK}" stroke="none"/></g>`,
  car: (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="${INK}" stroke-width="5"><path d="M-55,10 L-55,-14 Q-50,-22 -30,-24 L-18,-44 L24,-44 L38,-24 Q56,-22 58,-10 L58,10 Z" fill="#38BDF8" stroke-linejoin="round"/><rect x="-10" y="-38" width="26" height="14" rx="3" fill="#E0F7FF"/><circle cx="-30" cy="12" r="14" fill="#2D2250"/><circle cx="32" cy="12" r="14" fill="#2D2250"/></g>`,
};
const TOYS = [
  { draw: (x, y, k) => toys.block(x, y, k, "#FF7AA2", "A"), x: 170, y: 1730 },
  { draw: (x, y, k) => toys.ball(x, y, k), x: 590, y: 1790 },
  { draw: (x, y, k) => toys.car(x, y, k), x: 300, y: 1830 },
  { draw: (x, y, k) => toys.teddy(x, y, k), x: 660, y: 1660 },
  { draw: (x, y, k) => toys.block(x, y, k, "#4ADE80", "B"), x: 470, y: 1700 },
];
const toyBox = (x, y) => `<g transform="translate(${x} ${y})">
  <rect x="-140" y="-20" width="280" height="190" rx="18" fill="${PURPLE}" stroke="${INK}" stroke-width="7"/>
  <rect x="-155" y="-50" width="310" height="44" rx="14" fill="#8B85FF" stroke="${INK}" stroke-width="7"/>
  <path d="${starPath(0, 75, 46)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="5" stroke-linejoin="round"/></g>`;

function bubble(t, start, x, y, w, h, lines, tail = "down", size = 60, color = INK) {
  const p = easeOutBack(prog(t, start, 0.4));
  if (p <= 0) return "";
  const tailPath = tail === "down-left" ? `M${-w * 0.25},${h / 2 - 4} L${-w * 0.33},${h / 2 + 70} L${-w * 0.08},${h / 2 - 4} Z`
    : `M${w * 0.1},${h / 2 - 4} L${w * 0.28},${h / 2 + 70} L${w * 0.3},${h / 2 - 4} Z`;
  const txt = lines.map((l, i) => `<text x="0" y="${(i - (lines.length - 1) / 2) * size * 1.15 + size * 0.35}" text-anchor="middle" font-family="${FONT}" font-size="${size}" font-weight="800" fill="${color}">${l}</text>`).join("");
  return `<g transform="translate(${x} ${y}) scale(${p})" filter="url(#shadow)">
    <path d="${tailPath}" fill="#fff" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${Math.min(h / 2, 60)}" fill="#fff" stroke="${INK}" stroke-width="6"/>
    <path d="${tailPath}" fill="#fff"/>${txt}</g>`;
}

// Top caption card: line 1 ink, line 2 purple.
function caption(t, start, l1, l2, start2 = start + 0.35) {
  const p = easeOutBack(prog(t, start, 0.45));
  if (p <= 0) return "";
  return `<g transform="translate(540 250) scale(${p})" filter="url(#shadow)"><rect x="-480" y="-150" width="960" height="290" rx="60" fill="#fff"/></g>
    ${popText(t, start + 0.08, 540, 225, 80, INK, l1)}${popText(t, start2, 540, 335, 80, PURPLE, l2)}`;
}

const starCounter = (x, y, n, pulse = 1) => `<g transform="translate(${x} ${y}) scale(${pulse})" filter="url(#shadow)">
  <rect x="-130" y="-62" width="260" height="124" rx="62" fill="#fff"/>
  <path d="${starPath(-58, 0, 44)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="6" stroke-linejoin="round"/>
  <text x="40" y="28" text-anchor="middle" font-family="${FONT}" font-size="84" font-weight="800" fill="${INK}">${n}</text></g>`;

const flyingStar = (x, y, r, rot) => `<path transform="rotate(${rot} ${x} ${y})" d="${starPath(x, y, r)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="5" stroke-linejoin="round"/>`;

// ── scene 1: the nagging (0–4.5 s) ────────────────────────────────────────
function sceneNag(t) {
  const shake = t > 2.2 && t < 2.8 ? 6 * Math.sin(t * 60) : 0;
  const mom = P(MOM, {
    x: 290 + shake, y: 1640, armL: [38, -42], armR: t > 2.2 ? [150, 175 + 12 * Math.sin(t * 14)] : [38, -42],
    mouth: t > 0.6 ? "open" : "flat", angry: t > 2.2, blink: blinking(t, [1.6, 3.9]),
  });
  const leo = P(LEO, { x: 700, y: 1700, armL: [25, 40], armR: [50, 70 + 15 * Math.sin(t * 5)], mouth: "smile", lookX: 3, blink: blinking(t, [2.9]) });
  const toysSvg = TOYS.map((k) => k.draw(k.x, k.y, 1)).join("");
  // "x10" tally popping as mom repeats herself.
  const tally = t > 2.6 ? popText(t, 2.6, 900, 990, 100, "#FF5A6E", "×10") : "";
  return `${room()}${toysSvg}${toyBox(900, 1500)}${mom.svg}${leo.svg}
    ${bubble(t, 0.7, 660, 560, 560, 130, ["Tidy your toys!"], "down-left")}
    ${t > 2.2 ? bubble(t, 2.2, 680, 800, 640, 120, ["…for the 10th time!"], "down-left", 52, "#E11D48") : ""}
    ${tally}
    ${caption(t, 0.15, "Every evening…", "the same old battle")}`;
}

// ── scene 2: mom adds tasks in StarBo (4.5–9 s) ───────────────────────────
const NEW_TASKS = [
  { label: "Tidy up toys", stars: 3, at: 5.5 },
  { label: "Brush teeth", stars: 1, at: 6.6 },
  { label: "Make bed", stars: 1, at: 7.7 },
];
function scenePhone(t) {
  const lt = t - 4.5, enter = easeOutBack(prog(lt, 0, 0.6)), dy = lerp(900, 0, enter);
  const px = 230, py = 500 + dy, pw = 620, ph = 1250;
  const rows = NEW_TASKS.map((k, i) => {
    const p = easeOutBack(prog(t, k.at, 0.4));
    if (p <= 0) return "";
    const y = py + 330 + i * 170;
    return `<g transform="translate(${px + pw / 2} ${y + 65}) scale(${p})">
      <rect x="-260" y="-65" width="520" height="130" rx="30" fill="#fff" stroke="#E6E2FF" stroke-width="4"/>
      <circle cx="-200" cy="0" r="26" fill="none" stroke="#C9C3FF" stroke-width="6"/>
      <text x="-155" y="16" font-family="${FONT}" font-size="44" font-weight="700" fill="${INK}">${k.label}</text>
      <rect x="140" y="-30" width="96" height="60" rx="30" fill="${YELLOW}"/>
      <text x="168" y="16" text-anchor="middle" font-family="${FONT}" font-size="38" font-weight="800" fill="${INK}">${k.stars}</text>
      <path d="${starPath(208, 0, 18)}" fill="#fff"/></g>`;
  }).join("");
  const btnY = py + ph - 200;
  const tap = NEW_TASKS.find((k) => t >= k.at - 0.55 && t < k.at + 0.05);
  const press = tap ? hop(t, tap.at - 0.3, 0.3) : 0;
  const finger = tap ? `<g transform="translate(${px + pw / 2 + 120} ${btnY + 70})"><circle r="${50 + 40 * press}" fill="#fff" opacity="${0.4 * press}"/>
    <circle r="40" fill="${SKIN1}" stroke="${INK}" stroke-width="6"/></g>` : "";
  const wave = 14 * Math.sin(t * 6);
  return `
    <g filter="url(#shadow)"><rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="80" fill="#1E1B3A"/></g>
    <rect x="${px + 20}" y="${py + 20}" width="${pw - 40}" height="${ph - 40}" rx="62" fill="#FBF7F0"/>
    <rect x="${px + pw / 2 - 90}" y="${py + 40}" width="180" height="44" rx="22" fill="#1E1B3A"/>
    <text x="${px + pw / 2}" y="${py + 170}" text-anchor="middle" font-family="${FONT}" font-size="50" font-weight="800" fill="${INK}">Parent Area</text>
    <text x="${px + pw / 2}" y="${py + 240}" text-anchor="middle" font-family="${FONT}" font-size="36" font-weight="600" fill="#8A84B8">Tasks for Leo &amp; Mia</text>
    ${rows}
    <g transform="translate(${px + pw / 2} ${btnY + 70}) scale(${1 - 0.06 * press})">
      <rect x="-250" y="-62" width="500" height="124" rx="62" fill="${PURPLE}"/>
      <text x="0" y="16" text-anchor="middle" font-family="${FONT}" font-size="48" font-weight="800" fill="#fff">+ Add Task</text></g>
    ${finger}
    ${mascot(890, 520 + dy * 0.3, 95, { rot: wave, mouth: 1, blink: blinking(t, [7.2]) })}
    ${caption(t, 4.6, "Mum adds tasks", "with star rewards")}`;
}

// ── scene 3: Leo tidies up & earns stars (9–14.5 s) ───────────────────────
const TOY_AT = (i) => 9.5 + i * 0.55;
const BOX = [880, 1470];
function sceneTidy(t) {
  const toyHop = TOYS.reduce((s, _, i) => s + hop(t, TOY_AT(i), 0.45), 0);
  const tick = 12.6, holding = t > 12.0;
  const starsAt = (i) => tick + 0.25 + i * 0.3;
  const landed = [0, 1, 2].filter((i) => t >= starsAt(i) + 0.6).length;
  const celebrate = t > starsAt(2) + 0.6;
  const jump = toyHop * 0.6 + (celebrate ? hop(t, starsAt(2) + 0.6, 0.5) + hop(t, starsAt(2) + 1.2, 0.5) : 0);
  const leo = P(LEO, {
    x: 420, y: 1660 - 70 * jump,
    armL: holding && !celebrate ? [20, -75] : toyHop > 0 ? [150, 160] : [20, 15],
    armR: holding && !celebrate ? [20, -75] : celebrate || toyHop > 0 ? [150, 165] : [70, 120],
    mouth: celebrate || toyHop > 0 ? "open" : "smile", blink: blinking(t, [11.9]),
  });
  const toysSvg = TOYS.map((k, i) => {
    const p = prog(t, TOY_AT(i), 0.55);
    if (p >= 1) return "";
    const e = easeOut(p);
    const x = lerp(k.x, BOX[0], e), y = lerp(k.y, BOX[1], e) - 380 * Math.sin(p * Math.PI);
    return `<g transform="rotate(${p * 300} ${x} ${y})">${k.draw(x, y, 1 - 0.35 * p)}</g>`;
  }).join("");
  // Tablet between Leo's hands with the task being ticked.
  let tablet = "";
  if (holding && !celebrate) {
    const [cx, cy] = [420, leo.chest[1] + 10];
    const tp = easeOutBack(prog(t, 12.0, 0.3)), done = t >= tick, cp = easeOutBack(prog(t, tick, 0.3));
    tablet = `<g transform="translate(${cx} ${cy}) scale(${tp})">
      <rect x="-170" y="-110" width="340" height="220" rx="26" fill="#1E1B3A"/>
      <rect x="-155" y="-95" width="310" height="190" rx="18" fill="#FBF7F0"/>
      <rect x="-135" y="-45" width="270" height="90" rx="20" fill="${done ? "#DCFCE7" : "#fff"}" stroke="${done ? "#22C55E" : "#E6E2FF"}" stroke-width="4"/>
      <circle cx="-95" cy="0" r="24" fill="${done ? "#22C55E" : "#fff"}" stroke="${done ? "#16A34A" : "#C9C3FF"}" stroke-width="5"/>
      ${done ? `<path transform="translate(-95 0) scale(${cp})" d="M-12,0 L-3,10 L13,-10" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
      <text x="-55" y="11" font-family="${FONT}" font-size="30" font-weight="700" fill="${INK}">Tidy up toys</text></g>`;
  }
  const flyers = [0, 1, 2].map((i) => {
    const p = prog(t, starsAt(i), 0.6);
    if (p <= 0 || p >= 1) return "";
    const e = easeOut(p);
    return flyingStar(lerp(420, 420, e) + 160 * Math.sin(p * Math.PI) * (i - 1), lerp(leo.chest[1], 840, e), 36 * (1 + 0.7 * Math.sin(p * Math.PI)), p * 360);
  }).join("");
  const lastLand = landed ? starsAt(landed - 1) + 0.6 : -9;
  const counter = t > 12.4 ? starCounter(420, 840, landed, easeOutBack(prog(t, 12.4, 0.35)) * (1 + 0.2 * hop(t, lastLand, 0.3))) : "";
  return `${room()}${toyBox(BOX[0], 1500)}${leo.svg}${tablet}${toysSvg}${flyers}${counter}
    ${caption(t, 9.1, "Leo tidies up…", t < 12.4 ? "" : "and earns 3 stars!", 12.4)}`;
}

// ── scene 4: sibling leaderboard (14.5–18.5 s) ────────────────────────────
function sceneRace(t) {
  const lt = t - 14.5;
  const g = easeOut(prog(lt, 0.4, 2.4));
  const mia = Math.round(lerp(0, 15, g)), leo = Math.round(lerp(0, 13, g));
  const barH = (n) => 140 + n * 24, base = 1820;
  const kid = (base0, x, n, extra) => {
    const j = hop(lt % 0.7, 0.05, 0.45) * (lt > 0.4 && lt < 2.8 ? 1 : 0);
    return P(base0, { x, y: base - barH(n) - 4 - 40 * j, armL: [150, 165 + 10 * Math.sin(t * 10)], armR: [150, 165 - 10 * Math.sin(t * 10)], mouth: "open", ...extra });
  };
  const bar = (x, n, color, name) => `<g filter="url(#shadow)"><rect x="${x - 170}" y="${base - barH(n)}" width="340" height="${barH(n) + 200}" rx="30" fill="${color}"/></g>
    <path d="${starPath(x - 52, base - barH(n) + 70, 34)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="5" stroke-linejoin="round"/>
    <text x="${x + 30}" y="${base - barH(n) + 98}" text-anchor="middle" font-family="${FONT}" font-size="80" font-weight="800" fill="#fff">${n}</text>
    <text x="${x}" y="${base - 30}" text-anchor="middle" font-family="${FONT}" font-size="54" font-weight="800" fill="#fff" opacity="0.9">${name}</text>`;
  const m = kid(MIA, 300, mia, { blink: blinking(t, [16.1]) }), l = kid(LEO, 780, leo, { blink: blinking(t, [17.2]) });
  const crownP = easeOutBack(prog(lt, 2.9, 0.4));
  const crown = crownP > 0 ? `<g transform="translate(300 ${m.headTop - 30}) scale(${crownP})">
    <path d="M-60,20 L-70,-40 L-30,-10 L0,-55 L30,-10 L70,-40 L60,20 Z" fill="${YELLOW}" stroke="#B7791F" stroke-width="7" stroke-linejoin="round"/></g>` : "";
  return `${background(t)}${bar(300, mia, "#A78BFA", "Mia")}${bar(780, leo, "#4ADE80", "Leo")}${m.svg}${l.svg}${crown}
    ${caption(t, 14.6, "Siblings race", "to the top!")}`;
}

// ── scene 5: happy family (18.5–22 s) ─────────────────────────────────────
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const CONFETTI = Array.from({ length: 80 }, () => ({ x: rnd() * W, d: rnd() * 1.2, v: 550 + rnd() * 650, sz: 14 + rnd() * 20, spin: (rnd() - 0.5) * 800, star: rnd() < 0.35,
  c: ["#FFD166", "#FF6B9D", "#4ADE80", "#38BDF8", "#FFFFFF", "#A78BFA"][Math.floor(rnd() * 6)] }));
function sceneFamily(t) {
  const lt = t - 18.5;
  const j = (o) => hop((lt + o) % 0.8, 0.0, 0.5) * (lt > 0.3 ? 1 : 0);
  const up = (k) => [150, 165 + 10 * Math.sin(t * 9 + k)];
  const fam = [
    P(DAD, { x: 190, s: 8, y: 1700 - 50 * j(0.2), armL: [30, 10], armR: up(1), mouth: "open" }),
    P(MOM, { x: 890, s: 8, y: 1700 - 50 * j(0.6), armL: up(2), armR: [30, 10], mouth: "open", blink: blinking(t, [20.6]) }),
    P(LEO, { x: 400, y: 1760 - 70 * j(0.0), armL: up(3), armR: up(4), mouth: "open" }),
    P(MIA, { x: 660, y: 1760 - 70 * j(0.4), armL: up(5), armR: up(6), mouth: "open" }),
  ].map((p) => p.svg).join("");
  const confetti = CONFETTI.map((c) => {
    const a = lt - c.d; if (a < 0) return "";
    const y = -60 + a * c.v, x = c.x + 40 * Math.sin(a * 3 + c.x);
    if (y > H + 60) return "";
    const tr = `rotate(${a * c.spin} ${x} ${y})`;
    return c.star ? `<path transform="${tr}" d="${starPath(x, y, c.sz)}" fill="${c.c}"/>` : `<rect transform="${tr}" x="${x - c.sz / 2}" y="${y - c.sz / 4}" width="${c.sz}" height="${c.sz / 2}" rx="4" fill="${c.c}"/>`;
  }).join("");
  const mp = easeOutBack(prog(lt, 0.2, 0.5));
  return `${room()}${toyBox(880, 1500)}${fam}
    ${mp > 0 ? mascot(540, 640 - 30 * Math.abs(Math.sin(lt * 4)), 120 * mp, { rot: 8 * Math.sin(lt * 6), mouth: 1 }) : ""}
    ${confetti}${caption(t, 18.6, "No nagging.", "Just stars!")}`;
}

// ── compose ───────────────────────────────────────────────────────────────
const CUTS = [4.5, 9, 14.5, 18.5, 22];
function frameSvg(t) {
  let scene;
  if (t < 4.5) scene = sceneNag(t);
  else if (t < 9) scene = background(t) + scenePhone(t);
  else if (t < 14.5) scene = sceneTidy(t);
  else if (t < 18.5) scene = sceneRace(t);
  else if (t < 22) scene = sceneFamily(t);
  else scene = background(t) + sceneEnd(t - 22 + 13);
  const fade = Math.max(0, ...CUTS.map((c) => 1 - Math.abs(t - c) / 0.18));
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}">
    ${defs}${scene}${fade > 0 ? `<rect width="${W}" height="${H}" fill="${BG_TOP}" opacity="${fade}"/>` : ""}</svg>`;
}

async function main() {
  const [out, flag, sec, png] = process.argv.slice(2);
  if (flag === "--frame") return sharp(Buffer.from(frameSvg(Number(sec)))).png().toFile(png);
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
    if (f % 90 === 0) process.stderr.write(`frame ${f}/${total}\n`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
}
if (require.main === module) main();
module.exports = { person, P, MOM, DAD, LEO, MIA, SKIN1, SKIN2, PURPLE, room, toys, TOYS, toyBox, bubble, caption, starCounter, flyingStar, FLOOR };
