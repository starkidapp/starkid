// Feature walkthrough videos built from the (anonymised) app screenshots.
// usage (needs sharp + ffmpeg-static): node store-assets/generate-walkthrough-videos.js <video-name|all> [--frame <video> <seconds> <out.png>]
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const ffmpeg = require("ffmpeg-static");
const C = require("./generate-cartoon-video.js");
const { W, H, FPS, FONT, YELLOW, clamp, prog, lerp, easeOut, easeOutBack, easeOutBounce, hop, blinking } = C;

const SHOTS = path.join(__dirname, "../screenshots/demo");
const OUT = path.join(__dirname, "social/videos");

// Screenshot space is 1206×2622 (iPhone). Shown at SW wide inside a phone frame.
const IW = 1206, IH = 2622, IMG_RES = 1000;
const SW = 620, SH = Math.round((SW * IH) / IW), BEZEL = 18;
const PX = (W - SW) / 2, PY = 430;
const k = SW / IW; // screenshot px → canvas px
const FOCUS = [540, 1130];

const imgCache = {};
async function shot(name) {
  if (!imgCache[name]) {
    const buf = await sharp(path.join(SHOTS, `${name}.png`)).resize(IMG_RES).jpeg({ quality: 90 }).toBuffer();
    imgCache[name] = "data:image/jpeg;base64," + buf.toString("base64");
  }
  return imgCache[name];
}

// ── slides ────────────────────────────────────────────────────────────────
// hi = highlight [x0,y0,x1,y1] in screenshot px; zoom = [cx, cy, scale] in screenshot px.
const S = {
  home:      { img: "IMG_2851", hi: [50, 1395, 1156, 1995], zoom: [603, 1500, 1.25] },
  arabic:    { img: "IMG_2852", hi: [655, 205, 1150, 352], zoom: [700, 700, 1.3] },
  pick:      { img: "IMG_2853", hi: [50, 790, 1156, 1395], zoom: [603, 1090, 1.35] },
  tick:      { img: "IMG_2855", hi: [50, 840, 1156, 2115], zoom: [603, 1250, 1.45] },
  done:      { img: "IMG_2856", hi: [280, 1455, 925, 1605], zoom: [500, 1350, 1.5] },
  stars:     { img: "IMG_2854", hi: [50, 1090, 1156, 1395] },
  bonuses:   { img: "IMG_2854", hi: [50, 1440, 1156, 2560], zoom: [603, 1900, 1.35] },
  board:     { img: "IMG_2859", hi: [50, 410, 1156, 1140], zoom: [603, 780, 1.35] },
  dashboard: { img: "IMG_2858", hi: [100, 780, 1156, 1175], zoom: [603, 1000, 1.35] },
  bonusBtns: { img: "IMG_2858", hi: [130, 1880, 720, 2160], zoom: [500, 1950, 1.45] },
  addTask:   { img: "IMG_2860", hi: [50, 800, 1156, 1815], zoom: [603, 1300, 1.3] },
  addKid:    { img: "IMG_2861", hi: [50, 450, 1156, 2180], zoom: [603, 1300, 1.15] },
};

const slide = (key, title, sub, dur = 3.4) => ({ ...S[key], title, sub, dur });

const VIDEOS = {
  "1-full-tour": {
    intro: ["Take a tour", "of StarBo!"],
    slides: [
      slide("home", "Welcome to StarBo", "One app for kids and parents"),
      slide("pick", "Kids pick their profile", "Each child has their own PIN"),
      slide("tick", "Tick off tasks", "Every task earns stars"),
      slide("done", "Celebrate every win!", "Trophies, cheers and bonus stars"),
      slide("stars", "Watch the stars grow", "Total stars for every child"),
      slide("board", "Family leaderboard", "Who's the top star this month?"),
      slide("dashboard", "Parents stay in control", "Your own PIN-protected dashboard"),
      slide("addTask", "Create tasks in seconds", "Add subtasks and star values"),
      slide("addKid", "Add all your kids", "Fun avatars and a private PIN"),
      slide("arabic", "English & العربية", "Switch language in one tap"),
    ],
  },
  "2-kids-view": {
    intro: ["What kids", "see in StarBo"],
    slides: [
      slide("pick", "Tap your picture", "Every child has a profile", 3.6),
      slide("tick", "Tick off your tasks", "Brush teeth, make bed, done!", 3.8),
      slide("done", "All done? Trophy time!", "Plus a bonus star", 3.8),
      slide("board", "Race to the top", "The monthly family leaderboard", 3.6),
    ],
  },
  "3-for-parents": {
    intro: ["Made for", "busy parents"],
    slides: [
      slide("dashboard", "Your parent dashboard", "Kids, tasks and stars at a glance", 3.6),
      slide("addTask", "Create any task", "Split it into subtasks with stars", 3.6),
      slide("addKid", "Add every child", "Avatar + private 4-digit PIN", 3.6),
      slide("bonusBtns", "Bonus stars & penalties", "Reward kindness, teach responsibility", 3.8),
      slide("bonuses", "See the full history", "Every bonus, every day", 3.6),
    ],
  },
  "4-leaderboard": {
    intro: ["Friendly family", "competition"],
    slides: [
      slide("pick", "Every child earns stars", "Each one on their own profile", 3.6),
      slide("board", "Monthly leaderboard", "Crown for the top star!", 4),
      slide("stars", "Every star counts", "Tasks and bonuses add up", 3.6),
    ],
  },
  "5-arabic": {
    rtl: true,
    intro: ["تعرّف على", "ستاربو!"],
    end: ["حوّل المهام", "إلى نجوم", "مجاني على iOS و Android"],
    slides: [
      slide("arabic", "بالعربية والإنجليزية", "غيّر اللغة بلمسة واحدة"),
      slide("pick", "يختار الطفل ملفه", "لكل طفل رمز سري خاص"),
      slide("tick", "أنجز المهام", "كل مهمة تمنحك نجوماً"),
      slide("done", "احتفل بكل إنجاز!", "كؤوس ونجوم إضافية"),
      slide("board", "لوحة صدارة العائلة", "من نجم الشهر؟"),
      slide("dashboard", "تحكّم كامل للوالدين", "لوحة خاصة محمية برمز سري"),
      slide("addTask", "أنشئ المهام بسهولة", "مهام فرعية وعدد النجوم"),
    ],
  },
};

const INTRO = 2.2, OUTRO = 4, SWAP = 0.45;

// ── drawing ───────────────────────────────────────────────────────────────
function phone(href, s, { dx = 0, zoomP = 0, hiP = 0, t = 0 }) {
  const [zx, zy, zs] = s.zoom || [IW / 2, IH / 2, 1];
  const scale = lerp(1, zs, zoomP);
  const fx0 = PX + zx * k, fy0 = PY + zy * k;
  const fx = lerp(fx0, FOCUS[0], zoomP) + dx, fy = lerp(fy0, FOCUS[1], zoomP);
  let hi = "";
  if (s.hi && hiP > 0) {
    const [x0, y0, x1, y1] = s.hi.map((v) => v * k);
    const grow = 14 * (1 - easeOutBack(hiP));
    const pulse = 0.55 + 0.45 * Math.sin(t * 6);
    hi = `<rect x="${PX + x0 - 10 - grow}" y="${PY + y0 - 10 - grow}" width="${x1 - x0 + 20 + grow * 2}" height="${y1 - y0 + 20 + grow * 2}"
      rx="${28 / scale}" fill="none" stroke="${YELLOW}" stroke-width="${9 / scale}" opacity="${clamp(hiP * 2) * pulse}"/>`;
  }
  return `
  <g transform="translate(${fx} ${fy}) scale(${scale}) translate(${-fx0} ${-fy0})">
    <rect x="${PX - BEZEL}" y="${PY - BEZEL}" width="${SW + BEZEL * 2}" height="${SH + BEZEL * 2}" rx="78" fill="#15122B" filter="url(#shadow)"/>
    <image href="${href}" x="${PX}" y="${PY}" width="${SW}" height="${SH}" clip-path="url(#screen)" preserveAspectRatio="none"/>
    ${hi}
  </g>`;
}

function captionBand(title, sub, lt, rtl) {
  const dir = rtl ? ` direction="rtl"` : "";
  const p1 = easeOutBack(prog(lt, 0.15, 0.45)), p2 = easeOutBack(prog(lt, 0.35, 0.45));
  return `
    <rect width="${W}" height="400" fill="url(#band)"/>
    <g transform="translate(540 190) scale(${p1})" opacity="${clamp(p1 * 3)}">
      <text text-anchor="middle"${dir} font-family="${FONT}" font-size="76" font-weight="800" fill="#fff">${title.replace(/&/g, "&amp;")}</text></g>
    <g transform="translate(540 285) scale(${p2})" opacity="${clamp(p2 * 3)}">
      <text text-anchor="middle"${dir} font-family="${FONT}" font-size="46" font-weight="700" fill="${YELLOW}">${sub.replace(/&/g, "&amp;")}</text></g>`;
}

const extraDefs = `
  <defs>
    <clipPath id="screen"><rect x="${PX}" y="${PY}" width="${SW}" height="${SH}" rx="62"/></clipPath>
    <linearGradient id="band" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3B1F8F" stop-opacity="0.97"/><stop offset="0.75" stop-color="#3D2196" stop-opacity="0.9"/>
      <stop offset="1" stop-color="#3F2399" stop-opacity="0"/>
    </linearGradient>
  </defs>`;

function slideState(s, lt) {
  return { zoomP: s.zoom ? easeOut(prog(lt, 1.1, 0.9)) : 0, hiP: prog(lt, 0.6, 0.5) };
}

async function frame(v, t) {
  const total = INTRO + v.slides.reduce((a, s) => a + s.dur, 0) + OUTRO;
  let body = "";
  if (t < INTRO) {
    // Intro: mascot drops in with the title.
    const drop = easeOutBounce(prog(t, 0, 0.9));
    const dir = v.rtl ? ` direction="rtl"` : "";
    body = `${C.mascot(540, lerp(-300, 760, drop), 240, { rot: 6 * Math.sin(t * 5), blink: blinking(t, [1.6]), mouth: 0.8 + 0.2 * Math.sin(t * 9) })}
      ${["#fff", YELLOW].map((c, i) => {
        const p = easeOutBack(prog(t, 0.7 + i * 0.2, 0.45));
        return `<g transform="translate(540 ${1260 + i * 140}) scale(${p})" opacity="${clamp(p * 3)}">
          <text text-anchor="middle"${dir} font-family="${FONT}" font-size="128" font-weight="800" fill="${c}">${v.intro[i]}</text></g>`;
      }).join("")}`;
  } else if (t >= total - OUTRO) {
    const lt = t - (total - OUTRO);
    if (v.end) {
      // Arabic end card.
      const lp = easeOutBack(prog(lt, 0.1, 0.6));
      body = `<g transform="translate(540 ${700 + 12 * Math.sin(lt * 3)}) scale(${lp})"><image href="${C.LOGO_HREF}" x="-380" y="-380" width="760" height="760"/></g>
        ${[[v.end[0], "#fff", 1280, 120], [v.end[1], YELLOW, 1420, 120]].map(([s, c, y, fs], i) => {
          const p = easeOutBack(prog(lt, 0.5 + i * 0.2, 0.45));
          return `<g transform="translate(540 ${y}) scale(${p})" opacity="${clamp(p * 3)}"><text text-anchor="middle" direction="rtl" font-family="${FONT}" font-size="${fs}" font-weight="800" fill="${c}">${s}</text></g>`;
        }).join("")}
        ${(() => { const b = easeOutBack(prog(lt, 1.1, 0.5)); return b > 0 ? `<g transform="translate(540 1620) scale(${b})" filter="url(#shadow)">
          <rect x="-420" y="-78" width="840" height="156" rx="78" fill="#fff"/>
          <text y="22" text-anchor="middle" direction="rtl" font-family="${FONT}" font-size="58" font-weight="800" fill="#6C63FF">${v.end[2]}</text></g>` : ""; })()}`;
    } else {
      body = C.sceneEnd(13 + lt);
    }
  } else {
    let start = INTRO, i = 0;
    while (t >= start + v.slides[i].dur) start += v.slides[i++].dur;
    const s = v.slides[i], lt = t - start;
    const inP = easeOut(prog(lt, 0, SWAP));
    let phones = "";
    if (i > 0 && lt < SWAP) {
      const prev = v.slides[i - 1];
      phones += phone(await shot(prev.img), prev, { dx: -W * inP, ...slideState(prev, prev.dur), t });
    }
    phones += phone(await shot(s.img), s, { dx: i === 0 && lt < SWAP ? 0 : W * (1 - inP), ...slideState(s, lt), t });
    if (i === 0) phones = `<g opacity="${clamp(lt / 0.3)}">${phones}</g>`;
    // Mascot guide in the corner: hops at every new slide.
    const j = hop(lt, 0.05, 0.4);
    const guide = C.mascot(982, 1790 - 60 * j, 80, { rot: 8 * Math.sin(t * 3.5), squash: -0.08 * j, blink: blinking(lt, [1.9]), mouth: lt < 1.2 ? 0.7 + 0.3 * Math.sin(t * 12) : 0.5 });
    body = phones + captionBand(s.title, s.sub, lt, v.rtl) + guide;
  }
  // Short dips between intro / slides / outro.
  const cuts = [INTRO, total - OUTRO];
  const fade = Math.max(0, ...cuts.map((c) => 1 - Math.abs(t - c) / 0.18));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    ${C.defs}${extraDefs}${C.background(t)}${body}
    ${fade > 0 ? `<rect width="${W}" height="${H}" fill="${C.BG_TOP}" opacity="${fade}"/>` : ""}</svg>`;
}

async function render(name) {
  const v = VIDEOS[name];
  const total = INTRO + v.slides.reduce((a, s) => a + s.dur, 0) + OUTRO;
  const out = path.join(OUT, `starbo-${name}.mp4`);
  const ff = spawn(ffmpeg, [
    "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-",
    "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "19", "-preset", "medium",
    "-c:a", "aac", "-shortest", "-movflags", "+faststart", out,
  ], { stdio: ["pipe", "ignore", "ignore"] });
  const n = Math.round(total * FPS);
  for (let f = 0; f < n; f++) {
    const buf = await sharp(Buffer.from(await frame(v, f / FPS))).ensureAlpha().raw().toBuffer();
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log(`✅ ${out} (${total.toFixed(1)} s)`);
}

(async () => {
  const [name, flag, sec, png] = process.argv.slice(2);
  fs.mkdirSync(OUT, { recursive: true });
  if (name === "--frame") {
    const [, vid, s, file] = process.argv.slice(2);
    await sharp(Buffer.from(await frame(VIDEOS[vid], Number(s)))).png().toFile(file);
    return;
  }
  for (const v of name === "all" ? Object.keys(VIDEOS) : [name]) await render(v);
})();
