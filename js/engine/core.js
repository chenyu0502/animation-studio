// 共用的小工具：亂數（固定種子，同一份劇本每次畫出來都一樣）、緩動、幾何。
export const TAU = Math.PI * 2;
export const W = 1920;
export const H = 1080;
export const FPS = 24;
/** 地面的世界座標 y */
export const GROUND = 900;
/** 投籃：球在動作的這個比例出手（2D 跳到最高點、3D 跳躍片段的最高點都對準這一刻） */
export const SHOT_REL = 0.55;
/** 角色整體放大倍數（1 = 骨架原始尺寸） */
export const CHAR_SCALE = 1.7;
/** 貓狗在 CHAR_SCALE 之外的倍數。原本 1.25 會讓一般大小的狗比小孩還高；0.9 時狗約大人的 6 成高。 */
export const ANIMAL_SCALE = 0.9;

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, u) => a + (b - a) * u;
export const seg = (t, a, b) => clamp((t - a) / (b - a || 1e-6));
export const EZ = {
  io: (u) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2),
  o: (u) => 1 - (1 - u) ** 3,
  i: (u) => u * u * u,
  back: (u) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2,
};

/** 字串雜湊 → 32 位元種子 */
export function hash(...parts) {
  let h = 2166136261;
  for (const p of parts.join('|')) h = Math.imul(h ^ p.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** mulberry32；RNG('樹', 3).f() 回傳 0..1 */
export function RNG(...key) {
  let a = hash(...key.map(String));
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { f, r: (lo, hi) => lo + (hi - lo) * f(), i: (lo, hi) => Math.floor(lo + (hi - lo + 1) * f()), pick: (arr) => arr[Math.floor(f() * arr.length)] };
}

// ---------- 幾何：所有形狀都轉成點列，畫風可以自由處理（抖動、像素化、陰影） ----------
export function ellipsePts(cx, cy, rx, ry, rot = 0, n = 40) {
  const c = Math.cos(rot), s = Math.sin(rot), out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
}
export const circlePts = (cx, cy, r, n = 36) => ellipsePts(cx, cy, r, r, 0, n);

/** 兩端圓頭的粗線（四肢、身體） */
export function capsulePts(x1, y1, x2, y2, r1, r2 = r1, n = 10) {
  const a = Math.atan2(y2 - y1, x2 - x1), out = [];
  for (let i = 0; i <= n; i++) {
    const t = a + Math.PI / 2 + (i / n) * Math.PI;
    out.push([x1 + Math.cos(t) * r1, y1 + Math.sin(t) * r1]);
  }
  for (let i = 0; i <= n; i++) {
    const t = a - Math.PI / 2 + (i / n) * Math.PI;
    out.push([x2 + Math.cos(t) * r2, y2 + Math.sin(t) * r2]);
  }
  return out;
}

export function roundRectPts(x, y, w, h, r, n = 6) {
  r = Math.min(r, w / 2, h / 2);
  const out = [], corners = [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]];
  for (const [cx, cy, a0] of corners) for (let i = 0; i <= n; i++) {
    const a = a0 + (i / n) * (Math.PI / 2);
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

export const rectPts = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

export function polyBBox(P) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of P) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

/** 以 (cx, cy) 為中心旋轉、縮放點列 */
export function xform(P, cx, cy, rot = 0, sx = 1, sy = sx, dx = 0, dy = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return P.map(([x, y]) => {
    const u = (x - cx) * sx, v = (y - cy) * sy;
    return [cx + u * c - v * s + dx, cy + u * s + v * c + dy];
  });
}

// ---------- 顏色 ----------
export function hexToRgb(h) {
  const m = /^#?([0-9a-f]{6})$/i.exec(h);
  if (!m) return [128, 128, 128];
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
export const rgbToHex = ([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, u) => { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A.map((v, i) => lerp(v, B[i], u))); };
export const shade = (c, k) => (k >= 0 ? mix(c, '#ffffff', k) : mix(c, '#1a1020', -k));

/** 立槳划一下的秒數（和 compile.js 的 SUP.stroke 一樣） */
export const SUP_STROKE = 1.6;
/** 立槳划槳的進度：0 是槳在前面剛插進水裡，1 是拉到身體後面；前 65% 的時間往後拉，之後提起來往前（2D、3D 同一個節奏） */
/** 立槳收槳（提起來往前）的程度：0 是槳葉在水裡，1 是提到最高 */
export function supLift(time) {
  const ph = (((time / SUP_STROKE) % 1) + 1) % 1;
  return ph < 0.65 ? 0 : Math.sin(Math.PI * (ph - 0.65) / 0.35);
}
export function supPull(time) {
  const ph = (((time / SUP_STROKE) % 1) + 1) % 1;
  return ph < 0.65 ? EZ.io(ph / 0.65) : 1 - EZ.io((ph - 0.65) / 0.35);
}

/** 腳踏船踩一圈的秒數（2D、3D 的腳和船尾的槳輪同一個節奏） */
export const PEDAL_STROKE = 0.9;

/**
 * 投籃的手（2D 的 rig.js、3D 的 three3d.js 共用）：角度從手臂自然下垂算起，往前抬為正；bend 是手肘彎曲。
 * 球先拿在胸前，起跳時投籃的手把球舉到額頭前上方（手肘在前、前臂朝上），另一手扶在球旁邊；
 * 出手時手肘伸直、手臂往前上方送出去，扶球的手稍微離開；停在出手姿勢一下再放下。
 */
/** 籃球胸前傳球（u：0～1，PASS_REL 出手）：先把球收到胸前（手肘彎、往後收一點蓄力），出手時雙手往前推直（擊地傳球往前下方），
 *  手腕往外翻、停在推出去的姿勢一下再放下。2D 與 3D 共用（上臂角度從下垂算起，bend 是手肘彎）。 */
export const PASS_REL = 0.5;
export function passArms(u, bounce = false) {
  const prep = EZ.io(seg(u, 0, 0.3)), load = EZ.io(seg(u, 0.3, 0.42)), push = EZ.o(seg(u, 0.42, PASS_REL + 0.04)), back = EZ.io(seg(u, 0.78, 1));
  const out = bounce ? 1.1 : 1.5;
  const f = (a, b, c2, d) => lerp(lerp(lerp(lerp(0.3, a, prep), b, load), c2, push), d, back);
  return { up: f(0.95, 0.85, out, 0.3), bend: f(1.75, 1.95, 0.08, 0.3), push, load, back };
}

/** 運球一拍（v：0 = 球碰地，往上 1）：球被往下推所以落地快、彈上來越來越慢；
 *  手在球快到頂時接住、跟著球往上緩衝，再壓著球往下推一段才放開，放開後手腕回到原處等球。
 *  回傳 ball、hand 都是 0（地面）到 1（手最高點）的高度比例。 */
export const DRIB_TOP = 0.55, DRIB_LET = 0.8;
export function dribbleCurve(v) {
  v = ((v % 1) + 1) % 1;
  const ball = v < DRIB_TOP ? 1 - (1 - v / DRIB_TOP) ** 2 : 1 - ((v - DRIB_TOP) / (1 - DRIB_TOP)) ** 2;
  const let0 = 1 - ((DRIB_LET - DRIB_TOP) / (1 - DRIB_TOP)) ** 2;
  if (v >= DRIB_TOP && v <= DRIB_LET) return { ball, hand: ball };
  const g = ((v - DRIB_LET + 1) % 1) / (1 - DRIB_LET + DRIB_TOP);
  return { ball, hand: Math.max(ball, lerp(let0, let0 + 0.1, EZ.io(clamp(g)))) };
}

export function shootArms(u) {
  const c = EZ.io(seg(u, 0, 0.12)), set = EZ.io(seg(u, 0.25, 0.47)), rel = EZ.o(seg(u, 0.47, SHOT_REL + 0.03)), down = EZ.io(seg(u, 0.8, 1));
  const f = (a, b, c2, d) => lerp(lerp(lerp(lerp(0.15, a, c), b, set), c2, rel), d, down);
  return { up: f(1.1, 2.45, 2.45, 0.15), bend: f(1.5, 0.95, 0.05, 0.2), gUp: f(1.0, 2.0, 1.85, 0.12), gBend: f(1.5, 1.3, 0.9, 0.2) };
}

/** 室內場景（家裡客廳、教室、超市）：沒有天空、太陽，雨雪只在窗外 */
export const isIndoor = (scene) => scene === 'room' || scene === 'classroom' || scene === 'supermarket';
