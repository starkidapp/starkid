// Simple, big-text cartoon videos for Status / Reels (1080×1920), in English and Arabic.
// usage (needs sharp + ffmpeg-static): node store-assets/generate-cartoon-stories-2.js [name|all] [--frame <seconds> <out.png>]
//   names: steps-en steps-ar kindness-en kindness-ar family-en family-ar
const sharp = require("sharp");
const C = require("./generate-cartoon-video.js");
const S = require("./generate-cartoon-stories.js");
const { W, H, FONT, YELLOW, INK, clamp, prog, lerp, easeOut, easeOutBack, hop, blinking, starPath, mascot, popText } = C;
const { kid, counterBadge, flyingStar, confetti, checkBox, endCard, frameSvg, render, SARA, ADAM } = S;
const LINA = { girl: true, hair: "#1E1410", shirt: "#4ADE80", skin: "#D9A27A" };

const T = {
  en: {
    font: FONT,
    end: { a: "Turn tasks", b: "into stars", btn: "Free on iOS &amp; Android", scan: "Scan or visit" },
    steps: { s1: "Parent adds a task", task: "Brush teeth", add: "Add task", s2: "Kid does it", s3: "Kid gets stars!" },
    kind: { a: "Lina helped", b: "without being asked!", c: "Mom gives", d: "+5 bonus stars!", title: "Give Bonus", name: "Lina", btn: "Give", e: "Kindness = Stars!" },
    fam: { a: "1 app", b: "All your kids", names: ["Lina", "Adam", "Sara"], tasks: ["Tidy toys", "Feed the cat", "Homework"],
      c: "Each kid has their own", d: "tasks &amp; stars", e: "Everyone's a star!" },
  },
  ar: {
    font: "Geeza Pro",
    end: { a: "حوّل المهام", b: "إلى نجوم", btn: "مجاني على iOS و Android", scan: "امسح الرمز أو زُر" },
    steps: { s1: "الأب يضيف مهمة", task: "تنظيف الأسنان", add: "إضافة", s2: "الطفل ينجزها", s3: "ويحصل على نجوم!" },
    kind: { a: "لينا ساعدت", b: "دون أن يطلب منها أحد!", c: "ماما تعطيها", d: "مكافأة 5 نجوم!", title: "منح مكافأة", name: "لينا", btn: "منح", e: "اللطف = نجوم!" },
    fam: { a: "تطبيق واحد", b: "لكل أطفالك", names: ["لينا", "آدم", "سارة"], tasks: ["ترتيب الألعاب", "إطعام القطة", "الواجب"],
      c: "لكل طفل مهامه", d: "ونجومه الخاصة", e: "الكل نجوم!" },
  },
};

// popText in the language's font (Avenir has no Arabic glyphs).
const AR = 'font-family="Geeza Pro" direction="rtl"';
const fontAttr = (font) => (font === "Geeza Pro" ? AR : `font-family="${font}"`);
const say = (L) => (t, start, x, y, size, fill, str, w = 800) =>
  popText(t, start, x, y, size, fill, str, w).replace(`font-family="${FONT}"`, fontAttr(L.font));

function phone(cx, cy, w, h, inner) {
  return `<g filter="url(#shadow)"><rect x="${cx - w / 2 - 22}" y="${cy - h / 2 - 22}" width="${w + 44}" height="${h + 44}" rx="70" fill="#1F1640"/></g>
    <rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="52" fill="#fff"/>
    <rect x="${cx - 60}" y="${cy - h / 2 + 18}" width="120" height="16" rx="8" fill="#1F1640"/>${inner}`;
}
function finger(x, y, press) {
  return `<g transform="translate(${x} ${y}) scale(${1 - 0.15 * press})"><circle r="${50 + 40 * press}" fill="#6C63FF" opacity="${0.3 * press}"/>
    <circle r="38" fill="#FFD9C2" stroke="${INK}" stroke-width="6"/></g>`;
}
function stepBadge(t, start, n, x = 540, y = 190) {
  const p = easeOutBack(prog(t, start, 0.4));
  return p > 0 ? `<g transform="translate(${x} ${y}) scale(${p})"><circle r="85" fill="${YELLOW}" stroke="#fff" stroke-width="10"/>
    <text y="40" text-anchor="middle" font-family="${FONT}" font-size="120" font-weight="900" fill="${INK}">${n}</text></g>` : "";
}
const txt = (x, y, size, fill, str, font, anchor = "middle", w = 800) =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" ${fontAttr(font)} font-size="${size}" font-weight="${w}" fill="${fill}">${str}</text>`;

// ── 1. How it works in 3 steps (15.5 s) ───────────────────────────────────
function steps(L) {
  const s = L.steps, P = say(L);
  return (t) => {
    if (t < 4) {
      const typed = Math.floor(clamp((t - 1) / 1.2) * s.task.length);
      const added = t >= 2.9;
      const pop = easeOutBack(prog(t, 2.9, 0.4));
      return `${stepBadge(t, 0.1, 1)}${P(t, 0.3, 540, 380, 80, "#fff", s.s1)}
        ${phone(540, 1080, 640, 1080, `
          <rect x="270" y="700" width="540" height="120" rx="30" fill="#F1EFFF" stroke="#C9C3FF" stroke-width="5"/>
          ${txt(540, 778, 56, INK, s.task.slice(0, typed) + (t < 2.4 && Math.floor(t * 3) % 2 ? "|" : ""), L.font)}
          <path d="${starPath(470, 920, 40)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="5"/>${txt(560, 945, 72, INK, "3", FONT)}
          <rect x="300" y="1030" width="480" height="130" rx="65" fill="${added ? "#22C55E" : "#6C63FF"}"/>
          ${txt(540, 1115, 58, "#fff", added ? "✓" : s.add, added ? FONT : L.font)}
          ${pop > 0 ? `<g transform="translate(540 1330) scale(${pop})"><rect x="-250" y="-70" width="500" height="140" rx="40" fill="#FFF7DB" stroke="${YELLOW}" stroke-width="6"/>
            ${txt(0, 20, 54, INK, s.task, L.font)}</g>` : ""}`)}
        ${t > 2.2 && t < 3.3 ? finger(600, 1130, hop(t, 2.7, 0.35)) : ""}`;
    }
    if (t < 8.5) {
      const lt = t - 4, brushing = lt < 3, wig = brushing ? 25 * Math.sin(lt * 18) : 0;
      const done = lt >= 3.1, k = 1.45, cx = 400, cy = 1180;
      const brush = brushing ? `<g transform="translate(${cx} ${cy}) scale(${k})">
          <line x1="150" y1="-150" x2="${25 + wig}" y2="-118" stroke="#38BDF8" stroke-width="18" stroke-linecap="round"/>
          <rect x="${5 + wig}" y="-132" width="40" height="22" rx="6" fill="#fff" stroke="#38BDF8" stroke-width="5"/>
          ${[0, 1, 2].map((i) => { const p = ((lt * 1.4 + i / 3) % 1); return `<circle cx="${-30 + i * 30 + 20 * Math.sin(p * 9)}" cy="${-110 - p * 140}" r="${10 + p * 10}" fill="#fff" opacity="${1 - p}"/>`; }).join("")}
        </g>` : "";
      return `${stepBadge(t, 4.1, 2)}${P(t, 4.3, 540, 380, 84, "#fff", s.s2)}
        ${kid(cx, cy, k, { ...LINA, mood: 1, armR: brushing ? 150 : 150 * hop(t, 7.3, 0.5) + 20, armL: done ? 150 : 20, blink: blinking(t, [5.4]) })}
        ${brush}
        <g transform="translate(860 900) scale(${1.6})">${checkBox(0, 0, done, easeOutBack(prog(lt, 3.1, 0.35)))}</g>
        ${P(t, 4.6, 860, 1060, 52, "#fff", s.task, 700)}`;
    }
    if (t < 11.5) {
      const lt = t - 8.5, j = hop(lt, 1.2, 0.5) + hop(lt, 1.8, 0.5) + hop(lt, 2.4, 0.5);
      const stars = [0, 1, 2].map((i) => {
        const p = easeOutBack(prog(lt, 0.2 + i * 0.3, 0.45));
        return p > 0 ? `<path transform="translate(${300 + i * 240} 640) scale(${p}) rotate(${(1 - p) * 180})" d="${starPath(0, 0, 105)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="10" stroke-linejoin="round"/>` : "";
      }).join("");
      return `${stepBadge(t, 8.6, 3)}${P(t, 8.8, 540, 380, 84, "#fff", s.s3)}${stars}
        ${kid(540, 1250 - 110 * j, 1.4, { ...LINA, mood: 1, armL: 150, armR: 150 })}
        ${lt > 1.1 ? confetti(lt - 1.1) : ""}`;
    }
    return endCard(t, 11.5, L.end).replace(/font-family="Avenir Next"/g, (m) => (L === T.ar ? AR : m));
  };
}

// ── 2. Kindness bonus (15.5 s) ────────────────────────────────────────────
function kindness(L) {
  const s = L.kind, P = say(L);
  return (t) => {
    if (t < 4.5) {
      const cx = 380, cy = 1150, k = 1.2, g = easeOutBack(prog(t, 1.2, 2.2));
      const can = `<g transform="translate(${cx} ${cy}) scale(${k})"><g transform="translate(197 -17) rotate(${20 + 4 * Math.sin(t * 5)})">
          <rect x="0" y="-40" width="110" height="80" rx="16" fill="#FF8A3D"/><line x1="105" y1="-20" x2="180" y2="-60" stroke="#FF8A3D" stroke-width="16" stroke-linecap="round"/>
          <path d="M20,-40 Q55,-90 90,-40" fill="none" stroke="#E06A1E" stroke-width="10"/></g></g>`;
      const drops = [0, 1, 2, 3].map((i) => { const p = ((t * 1.6 + i / 4) % 1); return `<ellipse cx="${845 + 8 * Math.sin(i * 2)}" cy="${1150 + p * 170}" rx="9" ry="14" fill="#38BDF8" opacity="${1 - p * 0.5}"/>`; }).join("");
      const stemTop = 1330 - 220 * clamp(g, 0, 1.1);
      const petals = g > 0.3 ? [0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2; return `<circle cx="${860 + 42 * Math.cos(a) * g}" cy="${stemTop + 42 * Math.sin(a) * g}" r="${30 * g}" fill="#FF6B9D"/>`; }).join("") + `<circle cx="860" cy="${stemTop}" r="${28 * g}" fill="${YELLOW}"/>` : "";
      return `${P(t, 0.2, 540, 270, 100, "#fff", s.a)}${P(t, 2.2, 540, 400, 72, YELLOW, s.b)}
        <path d="M860,1330 L860,${stemTop}" stroke="#22C55E" stroke-width="14" stroke-linecap="round"/>
        <path d="M860,1290 q-50,-10 -60,-50 q50,5 60,50Z" fill="#22C55E"/>${petals}
        <path d="M780,1330 L940,1330 L915,1450 L805,1450 Z" fill="#C2693E"/><rect x="770" y="1315" width="180" height="35" rx="10" fill="#A9552F"/>
        ${kid(cx, cy, k, { ...LINA, mood: 1, armR: 70, blink: blinking(t, [1.7, 3.9]) })}${can}${drops}`;
    }
    if (t < 10) {
      const lt = t - 4.5, given = lt >= 2.2;
      const count = [0, 1, 2, 3, 4].filter((i) => lt >= 2.6 + i * 0.2 + 0.6).length;
      const jump = [0, 1, 2, 3, 4].reduce((a, i) => a + hop(lt, 3.2 + i * 0.2, 0.3), 0);
      return `${P(t, 4.6, 540, 220, 80, "#fff", s.c)}${P(t, 4.8, 540, 330, 88, YELLOW, s.d)}
        ${phone(540, 860, 600, 760, `
          ${txt(540, 590, 56, "#6C63FF", s.title, L.font)}
          ${txt(540, 670, 48, "#9C97B8", s.name, L.font, "middle", 700)}
          <path d="${starPath(430, 820, 80)}" fill="${YELLOW}" stroke="#E0A800" stroke-width="8" stroke-linejoin="round"/>
          ${txt(600, 862, 130, INK, "+5", FONT, "middle", 900)}
          <rect x="320" y="1000" width="440" height="130" rx="65" fill="${given ? "#22C55E" : "#6C63FF"}"/>
          ${txt(540, 1085, 60, "#fff", given ? "✓" : s.btn, given ? FONT : L.font)}`)}
        ${lt > 1.4 && lt < 2.6 ? finger(600, 1110, hop(lt, 1.9, 0.35)) : ""}
        ${[0, 1, 2, 3, 4].map((i) => flyingStar(t, 4.5 + 2.6 + i * 0.2, [430, 820], [760, 1640])).join("")}
        ${kid(260, 1600 - 60 * Math.min(1, jump), 0.6, { ...LINA, mood: 1, armL: 20 + 130 * Math.min(1, jump), armR: 20 + 130 * Math.min(1, jump) })}
        ${counterBadge(760, 1640, count, 1 + 0.15 * Math.min(1, jump))}`;
    }
    if (t < 11.5) {
      const lt = t - 10, j = hop(lt, 0.1, 0.5) + hop(lt, 0.7, 0.5);
      return `${P(t, 10.05, 540, 420, 110, YELLOW, s.e)}
        ${kid(540, 1180 - 100 * j, 1.35, { ...LINA, mood: 1, armL: 150, armR: 150 })}
        ${mascot(880, 1550, 120, { rot: 10 * Math.sin(t * 6), mouth: 1 })}${confetti(lt)}`;
    }
    return endCard(t, 11.5, L.end).replace(/font-family="Avenir Next"/g, (m) => (L === T.ar ? AR : m));
  };
}

// ── 3. One app, every child (16 s) ────────────────────────────────────────
function family(L) {
  const s = L.fam, P = say(L), rtl = L === T.ar;
  const X = (x) => (rtl ? W - x : x), start = "start";
  const LOOKS = [[LINA, 0.85], [ADAM, 1], [SARA, 1.1]];
  return (t) => {
    if (t < 3) {
      return `${P(t, 0.1, 540, 280, 120, "#fff", s.a)}${P(t, 0.4, 540, 410, 96, YELLOW, s.b)}
        ${LOOKS.map(([look, sz], i) => {
          const p = easeOutBack(prog(t, 0.6 + i * 0.25, 0.5)), x = X(220 + i * 320);
          return p > 0 ? `<g transform="translate(${x} 1150) scale(${p}) translate(${-x} -1150)">
            ${kid(x, 1150 + (1 - sz) * 250, 0.8 * sz, { ...look, mood: 1, armL: 20 + 120 * hop(t, 2 + i * 0.2, 0.5), armR: 20 + 120 * hop(t, 2 + i * 0.2, 0.5) })}
            ${txt(x, 1520, 60, "#fff", s.names[i], L.font)}</g>` : "";
        }).join("")}`;
    }
    if (t < 10.5) {
      const rows = LOOKS.map(([look, sz], i) => {
        const y = 620 + i * 360, at = 4.3 + i * 1.8, done = t >= at, enter = easeOutBack(prog(t, 3.1 + i * 0.2, 0.5));
        const dx = lerp(rtl ? -W : W, 0, enter);
        const jump = hop(t, at + 0.2, 0.4);
        return `<g transform="translate(${dx} 0)">
          <g filter="url(#shadow)"><rect x="70" y="${y - 150}" width="940" height="300" rx="48" fill="#fff"/></g>
          ${kid(X(200), y + 5 - 40 * jump, 0.42 * sz, { ...look, mood: 1, armL: 20 + 130 * jump, armR: 20 + 130 * jump })}
          ${txt(X(340), y - 30, 62, INK, s.names[i], L.font, start)}
          ${txt(X(340), y + 60, 50, done ? "#9C97B8" : "#6C63FF", s.tasks[i], L.font, start, 700)}
          <g transform="translate(${X(880)} ${y})">${checkBox(0, 0, done, easeOutBack(prog(t, at, 0.35)))}</g>
          ${done ? `<g transform="translate(${X(880)} ${y - 120}) scale(${easeOutBack(prog(t, at + 0.1, 0.4))})"><rect x="-75" y="-38" width="150" height="76" rx="38" fill="${YELLOW}"/>
            ${txt(0, 18, 48, INK, "+3 ★", FONT)}</g>` : ""}</g>`;
      }).join("");
      return `${rows}${P(t, 9.2, 540, 1720, 66, "#fff", s.c)}${P(t, 9.4, 540, 1810, 66, YELLOW, s.d)}`;
    }
    if (t < 12) {
      const lt = t - 10.5;
      return `${P(t, 10.55, 540, 420, 110, YELLOW, s.e)}
        ${LOOKS.map(([look, sz], i) => { const j = hop(lt, 0.1 + i * 0.15, 0.5) + hop(lt, 0.8 + i * 0.15, 0.5), x = X(220 + i * 320);
          return kid(x, 1150 + (1 - sz) * 250 - 90 * j, 0.8 * sz, { ...look, mood: 1, armL: 150, armR: 150 }); }).join("")}
        ${confetti(lt)}`;
    }
    return endCard(t, 12, L.end).replace(/font-family="Avenir Next"/g, (m) => (rtl ? AR : m));
  };
}

// ── render ────────────────────────────────────────────────────────────────
const VIDEOS = {};
for (const lang of ["en", "ar"]) {
  const L = T[lang];
  VIDEOS[`steps-${lang}`] = { fn: steps(L), dur: 15.5, cuts: [4, 8.5, 11.5], out: `starbo-easy-3-steps-${lang}.mp4` };
  VIDEOS[`kindness-${lang}`] = { fn: kindness(L), dur: 15.5, cuts: [4.5, 10, 11.5], out: `starbo-easy-kindness-bonus-${lang}.mp4` };
  VIDEOS[`family-${lang}`] = { fn: family(L), dur: 16, cuts: [3, 10.5, 12], out: `starbo-easy-every-child-${lang}.mp4` };
}
async function main() {
  const [which = "all", flag, sec, png] = process.argv.slice(2);
  if (flag === "--frame") return sharp(Buffer.from(frameSvg(VIDEOS[which], Number(sec)))).png().toFile(png);
  for (const k of which === "all" ? Object.keys(VIDEOS) : [which]) await render(VIDEOS[k]);
}
main();
