// 可以玩的遊樂設施：鞦韆（swing）、溜滑梯（slide）、蹺蹺板（seesaw）。2D、3D 動畫風、3D 電影風共用同一份尺寸與動作，人才會剛好坐在座墊、滑道上。
// 單位是 2D 像素（s = 1），用的時候乘 CHAR_SCALE；x 從道具中心往面向（f）的方向算，y 從地面往上算。
import { EZ, clamp, lerp } from './core.js';

export const RIDES = new Set(['swing', 'slide', 'seesaw']);
/** 從側面看：A 字架，座墊往左右擺。top 橫桿高度、rope 繩長、foot A 字腳張開多少、amp 最大擺角、period 來回一次幾秒（繩長對應的真實週期） */
export const SWING = { top: 396, rope: 334, foot: 132, seat: 40, amp: 0.46, period: 2.6, on: 0.5, off: 0.5 };
/** 側面：梯子在後、滑道在前。deck 平台高度，ladder 梯子腳和梯子頂的 x，d0～d1 平台，c1 滑道尾端（高 low），out 溜完站起來的位置 */
export const SLIDE = { deck: 150, foot: -196, top: -150, d0: -142, d1: -66, c1: 150, low: 24, out: 196, sit: -78 };
/** 坐著時骨盆比座面高多少（大腿的厚度） */
export const HIP_UP = 14;
/** 道具左右各佔多寬（劇本的 0～100） */
export const RIDE_HALF = { swing: 20, slide: 24, seesaw: 19 };
/** 溜一次最少、最多幾秒；超過就再爬上去溜一次 */
export const SLIDE_MIN = 2.4, SLIDE_MAX = 5.2;

/** 滑道的高度：平台 → 尾端，頭尾平緩、中間陡 */
export const chuteY = (x) => { const u = clamp((x - SLIDE.d1) / (SLIDE.c1 - SLIDE.d1)); return lerp(SLIDE.deck, SLIDE.low, u * u * (3 - 2 * u)); };
/** 滑道往下的角度（弧度，往面向的方向低頭為正） */
export const chuteA = (x) => Math.atan2(chuteY(x - 6) - chuteY(x + 6), 12);

/**
 * 鞦韆的擺角（弧度，正的是往面向的方向）：tau 坐上去後幾秒、dur 整段多長。
 * 先往後退再往前盪，越盪越高，最後慢慢停下來才下來
 */
export function swingAngle(tau, dur) {
  const a = tau - SWING.on * 0.6, b = dur - SWING.off - tau;
  if (a <= 0 || b <= 0) return 0;
  const ramp = Math.min(2.6, dur * 0.35), k = Math.min(EZ.o(clamp(a / ramp)), EZ.io(clamp(b / Math.min(1.8, dur * 0.3))));
  return -SWING.amp * k * Math.sin((a * Math.PI * 2) / SWING.period);
}
/** 盪鞦韆的人：座墊的位置（x、y）、身體傾斜、坐下了多少（k）、腿往前伸多少（-1 往後收、1 往前踢） */
export function swingState(tau, dur) {
  const a = swingAngle(tau, dur), v = swingAngle(tau + 0.04, dur) - swingAngle(tau - 0.04, dur);
  const k = EZ.io(clamp(tau / SWING.on)) * EZ.io(clamp((dur - tau) / SWING.off));
  return { x: SWING.rope * Math.sin(a), y: SWING.top - SWING.rope * Math.cos(a), a, k, pump: clamp(v / 0.1, -1, 1) };
}

/** 溜滑梯各階段的長度：爬梯子、在平台坐下、溜下來、站起來 */
export function slidePhases(dur) {
  const up = 0.45, climb = clamp(dur * 0.42, 0.9, 2.3), sit = clamp(dur * 0.14, 0.35, 0.7), go = clamp(dur * 0.26, 0.7, 1.3), rest = Math.max(0, dur - climb - sit - go - up);
  return { climb, sit: climb + sit, go: climb + sit + go, up: climb + sit + go + up, rest };
}
/**
 * 溜滑梯的人在 tau 秒：phase 哪個階段、x、y（腳或屁股的高度）、a 身體傾斜、k 坐下了多少、u 階段進度、rungs 爬了幾階
 */
export function slideState(tau, dur) {
  const P = slidePhases(dur), L = SLIDE;
  if (tau < P.climb) {
    // 爬梯子：一階一階上（每階快慢一點），最後一小段跨上平台
    const u = clamp(tau / P.climb), c = clamp(u / 0.86), n = 5, w = c * n, st = Math.floor(w), r = Math.min(1, (st + EZ.io(w - st)) / n);
    const s = clamp((u - 0.86) / 0.14);
    return { phase: 'climb', x: lerp(lerp(L.foot - 14, L.top - 14, r), L.sit - 22, EZ.io(s)), y: L.deck * r, a: 0, k: 0, u, rungs: w, step: s };
  }
  if (tau < P.sit) { const u = (tau - P.climb) / (P.sit - P.climb); return { phase: 'sit', x: lerp(L.sit - 22, L.sit, EZ.io(u)), y: L.deck, a: 0, k: EZ.io(clamp(u / 0.85)), u }; }
  if (tau < P.go) {
    // 溜下來：慢慢起步、越溜越快，到尾端平緩的地方煞住一點
    const u = (tau - P.sit) / (P.go - P.sit), e = u < 0.8 ? 0.93 * (u / 0.8) ** 1.7 : lerp(0.93, 1, EZ.o((u - 0.8) / 0.2)), x = lerp(L.sit, L.c1 - 8, e);
    return { phase: 'go', x, y: chuteY(x), a: chuteA(x), k: 1, u };
  }
  const u = clamp((tau - P.go) / (P.up - P.go)), e = EZ.io(u);
  return { phase: 'up', x: lerp(L.c1 - 8, L.out, e), y: L.low * (1 - e), a: 0, k: 1 - e, u };
}

/** 鞦韆道具現在的擺角：看誰正在盪（沒有人時停著不動）。f：面向 */
export function swingNow(model, id, t) {
  for (const list of Object.values(model.segs)) for (const s of list) if (s.act === 'swing' && s.ride === id && t >= s.t0 && t < s.t1) return { a: swingAngle(t - s.t0, s.t1 - s.t0), f: s.facing };
  return { a: 0, f: 1 };
}

/** 蹺蹺板：h 支點上木板的高度、d 座位離中間多遠、amp 最大傾斜、period 來回一次幾秒、on 坐上去幾秒 */
export const SEESAW = { h: 56, d: 138, amp: 0.2, period: 2.2, on: 0.6, grip: 34 };
/** 坐上去了多少（0～1）：開頭坐下、結尾下來 */
const seated = (s, t) => EZ.io(clamp((t - s.t0) / SEESAW.on)) * EZ.io(clamp((s.t1 - t) / SEESAW.on));
/**
 * 蹺蹺板的傾斜（弧度，正的是 +x 那頭往下）：兩個人坐就輪流蹬地、一上一下；
 * 只有一個人時停在他那一頭，腳輕輕蹬一下再落下
 */
export function seesawNow(model, id, t) {
  const on = [];
  for (const list of Object.values(model.segs)) for (const s of list) if (s.act === 'seesaw' && s.ride === id && t >= s.t0 && t < s.t1) on.push(s);
  const R = on.find((s) => s.side > 0), L = on.find((s) => s.side < 0), r = R ? seated(R, t) : 0, l = L ? seated(L, t) : 0, w = r - l;
  const one = R && !L ? R : L && !R ? L : null, hop = one ? 0.45 * Math.max(0, Math.sin(((t - one.t0) * Math.PI * 2) / 1.7)) ** 2 : 0;
  const both = R && L ? r * l * Math.sin(((t - Math.max(R.t0, L.t0)) * Math.PI * 2) / SEESAW.period) : 0;
  return SEESAW.amp * (w * (1 - hop) + both);
}
/** 坐在 side 那頭的人：座位的 x、y（離地高度） */
export const seesawSeat = (side, a) => ({ x: side * SEESAW.d * Math.cos(a), y: SEESAW.h + 6 - side * SEESAW.d * Math.sin(a) });

/** 推鞦韆的人站在鞦韆後面多遠：坐的人盪到最後面的位置，再加上手臂的長度 */
export const PUSH_GAP = 100;
/** 推鞦韆：[推到的時間、站的位置（往後多遠）]。s 是盪鞦韆那一段，from～to 是推的人在旁邊的時間 */
export function pushPlan(s, from, to) {
  const dur = s.t1 - s.t0, out = [];
  for (let n = 0; ; n++) {
    const tau = SWING.on * 0.6 + SWING.period * (n + 0.25), t = s.t0 + tau;
    if (t > Math.min(to - 0.4, s.t1 - SWING.off - 1.2)) return out;
    if (t >= from + 0.35) out.push({ t, d: SWING.rope * Math.sin(Math.abs(swingAngle(tau, dur))) + PUSH_GAP });
  }
}
/** 推的人在 t 秒：站的位置 d、手往前推了多少 k（0 舉在胸前等、1 推到底）、有沒有在往後退 back */
export function pushState(plan, t) {
  if (!plan.length) return { d: SWING.rope * Math.sin(SWING.amp) + PUSH_GAP, k: 0, back: 0, ready: 0 };
  let d = plan[0].d, back = 0, k = 0;
  for (let i = 0; i < plan.length; i++) {
    const c = plan[i];
    // 鞦韆盪到最後面（t）開始往前時跟著推出去，再把手收回來
    k = Math.max(k, EZ.io(clamp((t - c.t + 0.05) / 0.38)) * (1 - EZ.io(clamp((t - c.t - 0.45) / 0.5))));
    if (i && t > plan[i - 1].t + 0.7) { const u = clamp((t - plan[i - 1].t - 0.7) / 1.1); d = lerp(plan[i - 1].d, c.d, EZ.io(u)); back = u > 0 && u < 1 ? c.d - plan[i - 1].d : 0; }
  }
  const last = plan[plan.length - 1].t;
  return { d, k, back, ready: 1 - EZ.io(clamp((t - last - 0.9) / 0.5)) };
}

const RED = '#e0523f', GRN = '#4fa35a', YEL = '#f2c230', BLUE = '#3b8fe0', ORG = '#f08a2c', STEEL = '#8a969e', DARK = '#c56a1c';
/** 3D：鞦韆。原點在地面中央，面向 +x；userData.pivot 是會擺的繩子和座墊（setSwing） */
export function makeSwing(THREE, mat, color) {
  const g = new THREE.Group(), Y = new THREE.Vector3(0, 1, 0), D = 62;
  const pipe = (a, b, r, c, parent = g) => { const A = new THREE.Vector3(...a), V = new THREE.Vector3(...b).sub(A), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, V.length(), 12), mat(c)); o.position.copy(A).addScaledVector(V, 0.5); o.quaternion.setFromUnitVectors(Y, V.normalize()); parent.add(o); return o; };
  for (const z of [-D, D]) { for (const x of [-1, 1]) pipe([x * SWING.foot, 0, z], [0, SWING.top, z], 6, RED); }
  // 橫撐只有後面那一側有，才不會擋住坐在上面的人
  pipe([-SWING.foot * 0.62, SWING.top * 0.38, -D], [SWING.foot * 0.62, SWING.top * 0.38, -D], 4.5, RED);
  pipe([0, SWING.top, -D - 8], [0, SWING.top, D + 8], 7.5, YEL);
  const pv = new THREE.Group(); pv.position.y = SWING.top; g.add(pv);
  for (const z of [-ROPE_Z, ROPE_Z]) pipe([0, 0, z], [0, -SWING.rope + 2, z], 1.8, STEEL, pv);
  const st = new THREE.Mesh(new THREE.BoxGeometry(SWING.seat, 6, ROPE_Z * 2 + 10), mat(color ?? BLUE)); st.position.y = -SWING.rope - 3; pv.add(st);
  g.userData.pivot = pv;
  return g;
}
/** 兩條繩子離中間多遠 */
export const ROPE_Z = 34;
export const setSwing = (o, a) => { o.userData.pivot.rotation.z = a; };
/** 3D：溜滑梯。原點在地面中央，滑道朝 +x */
export function makeSlide(THREE, mat, color) {
  const g = new THREE.Group(), Y = new THREE.Vector3(0, 1, 0), L = SLIDE, B = 36, col = color ?? ORG;
  const pipe = (a, b, r, c) => { const A = new THREE.Vector3(...a), V = new THREE.Vector3(...b).sub(A), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, V.length(), 12), mat(c)); o.position.copy(A).addScaledVector(V, 0.5); o.quaternion.setFromUnitVectors(Y, V.normalize()); g.add(o); return o; };
  // 梯子（扶手往上多伸一段）、平台、柱子、欄杆
  const dx = L.top - L.foot;
  for (const z of [-B, B]) { pipe([L.foot, 0, z], [L.top + dx * 0.3, L.deck * 1.3, z], 4.5, YEL); for (const x of [L.d0 + 6, L.d1 - 4]) pipe([x, 0, z], [x, L.deck, z], 5.5, BLUE); }
  for (let i = 1; i < 6; i++) pipe([L.foot + (dx * i) / 6, (L.deck * i) / 6, -B], [L.foot + (dx * i) / 6, (L.deck * i) / 6, B], 3.5, YEL);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(L.d1 - L.d0 + 8, 7, B * 2 + 10), mat(YEL)); deck.position.set((L.d0 + L.d1) / 2, L.deck - 3.5, 0); g.add(deck);
  for (const z of [-B, B]) { pipe([L.top + dx * 0.3, L.deck * 1.3, z], [L.d1 + 6, L.deck * 1.3, z], 4, RED); pipe([L.d1 + 6, L.deck, z], [L.d1 + 6, L.deck * 1.3, z], 4, RED); }
  // 滑道：U 形槽（底和兩邊矮牆），沿著 chuteY
  const N = 26, prof = [[B, 15], [B - 5, 0], [-B + 5, 0], [-B, 15]], pos = [], idx = [], end = L.c1 + 14;
  for (let i = 0; i <= N; i++) { const x = lerp(L.d1, end, i / N); for (const [z, y] of prof) pos.push(x, chuteY(x) + y - 1, z); }
  for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(idx); cg.computeVertexNormals();
  g.add(new THREE.Mesh(cg, mat(col, { side: THREE.DoubleSide, flatShading: false })));
  for (const s of [0, 3]) { const P = []; for (let i = 0; i <= N; i++) { const k = (i * 4 + s) * 3; P.push(new THREE.Vector3(pos[k], pos[k + 1], pos[k + 2])); } g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 40, 3.5, 8), mat(DARK))); }
  for (const x of [30, L.c1]) pipe([x, 0, 0], [x, chuteY(x) - 3, 0], 5.5, BLUE);
  return g;
}

/** 3D：蹺蹺板。userData.pivot 是會傾斜的木板（setSwing，傳 -傾斜） */
export function makeSeesaw(THREE, mat, color) {
  const g = new THREE.Group(), pv = new THREE.Group(), add = (geo, c, x, y, z, p = pv) => { const o = new THREE.Mesh(geo, mat(c)); o.position.set(x, y, z); p.add(o); return o; };
  const base = add(new THREE.CylinderGeometry(9, 34, SEESAW.h - 4, 4), BLUE, 0, (SEESAW.h - 4) / 2, 0, g); base.rotation.y = Math.PI / 4;
  pv.position.y = SEESAW.h; g.add(pv); g.userData.pivot = pv;
  add(new THREE.BoxGeometry(SEESAW.d * 2 + 50, 7, 30), color ?? GRN, 0, 0, 0);
  const axle = add(new THREE.CylinderGeometry(6, 6, 42, 14), YEL, 0, 0, 0); axle.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(44, 5, 38), YEL, s * SEESAW.d, 5, 0);
    const x = s * (SEESAW.d - SEESAW.grip); add(new THREE.CylinderGeometry(3, 3, 42, 10), RED, x, 22, 0); const bar = add(new THREE.CylinderGeometry(3.4, 3.4, 44, 10), RED, x, 43, 0); bar.rotation.x = Math.PI / 2;
  }
  return g;
}
/** 2D：蹺蹺板（側面） */
export function drawSeesaw({ pt }, p, k, x, gy, s, a) {
  const c = Math.cos(a), n = Math.sin(a), at = (u, v) => [x + (u * c + v * n) * s, gy - (SEESAW.h + v * c - u * n) * s], box = (u0, u1, v0, v1, col, key) => pt.fill([at(u0, v1), at(u1, v1), at(u1, v0), at(u0, v0)], col, { key: k + key });
  pt.fill([[x - 32 * s, gy], [x - 9 * s, gy - SEESAW.h * s], [x + 9 * s, gy - SEESAW.h * s], [x + 32 * s, gy]], BLUE, { key: k + 'base' });
  for (const d of [-1, 1]) {
    const g = d * (SEESAW.d - SEESAW.grip);
    pt.line([at(g, 4), at(g, 44)], RED, 7 * s, { key: k + 'h' + d, outline: false }); pt.line([at(g - 7, 44), at(g + 7, 44)], RED, 8 * s, { key: k + 'g' + d, outline: false });
    box(d * SEESAW.d - 22, d * SEESAW.d + 22, 3, 9, YEL, 's' + d);
  }
  box(-SEESAW.d - 25, SEESAW.d + 25, -5, 4, p.color ?? GRN, 'pl');
  const [cx, cy] = at(0, 0); pt.fill(Array.from({ length: 14 }, (_, i) => [cx + Math.cos((i * Math.PI) / 7) * 8 * s, cy + Math.sin((i * Math.PI) / 7) * 8 * s]), YEL, { key: k + 'c' });
}
/** 2D：鞦韆（側面）。ang 擺角、f 面向（1 右、-1 左）；h：painter 與圖形函式（things.js 傳進來） */
export function drawSwing({ pt, rect }, p, k, x, gy, s, f, ang) {
  const top = gy - SWING.top * s, line = (a, b, c, w, key) => pt.line([a, b], c, w * s, { key: k + key, outline: false }), G = SWING.foot * s;
  // 後面（遠的那一側）的 A 字架偏上一點、顏色深一點
  for (const [i, c, o, w] of [[0, '#b8402f', 9, 9], [1, RED, 0, 12]]) {
    const X = x + o * s, T = top - o * s * 0.5, B = gy - o * s;
    if (i === 1) line([x + 9 * s, top - 4 * s], [x, top], YEL, 15, 'beam');
    line([X - G, B], [X, T], c, w, 'l' + i); line([X + G, B], [X, T], c, w, 'r' + i);
    line([X - G * 0.62, B - SWING.top * 0.38 * s], [X + G * 0.62, B - SWING.top * 0.38 * s], c, w * 0.75, 'c' + i);
  }
  const at = (dx, d) => [x + f * (Math.sin(ang) * d + Math.cos(ang) * dx) * s, top + (Math.cos(ang) * d - Math.sin(ang) * dx) * s];
  line(at(0, 0), at(ROPE_2D, SWING.rope), STEEL, 4, 'rope');
  const w = SWING.seat * 0.62;
  pt.fill([at(-w, SWING.rope), at(w + 4, SWING.rope), at(w + 4, SWING.rope + 8), at(-w, SWING.rope + 8)], p.color ?? BLUE, { key: k + 'seat' });
}
/** 2D 的繩子接在座墊前面一點（手剛好握得到，不會和身體重疊） */
export const ROPE_2D = 22;
/** 2D：溜滑梯（側面） */
export function drawSlide({ pt }, p, k, x, gy, s, f) {
  const L = SLIDE, at = (dx, y) => [x + f * dx * s, gy - y * s], line = (a, b, c, w, key) => pt.line([at(...a), at(...b)], c, w * s, { key: k + key, outline: false }), col = p.color ?? ORG;
  const dx = L.top - L.foot;
  // 柱子、梯子、平台與欄杆
  for (const [i, px] of [[0, L.d0 + 8], [1, L.d1 - 6]]) line([px, 0], [px, L.deck], BLUE, 12, 'p' + i);
  for (let i = 1; i < 6; i++) { const u = i / 6; line([L.foot + dx * u - 5, L.deck * u], [L.foot + dx * u + 14, L.deck * u], YEL, 7, 'r' + i); }
  line([L.foot, 0], [L.top + dx * 0.3, L.deck * 1.3], YEL, 9, 'lad');
  line([L.top + dx * 0.3, L.deck * 1.3], [L.d1 + 4, L.deck * 1.3], RED, 8, 'rail'); line([L.d1 + 4, L.deck * 1.3], [L.d1 + 4, L.deck], RED, 8, 'rail2');
  line([32, 0], [32, chuteY(32) - 8], BLUE, 12, 's1'); line([L.c1, 0], [L.c1, L.low - 6], BLUE, 12, 's2');
  pt.fill([at(L.d0 - 4, L.deck), at(L.d1 + 2, L.deck), at(L.d1 + 2, L.deck - 11), at(L.d0 - 4, L.deck - 11)], YEL, { key: k + 'deck' });
  // 滑道：遠的那一側矮牆（深色）先畫，再畫滑道
  const P = [], Q = [], R = [];
  for (let i = 0; i <= 16; i++) { const X = lerp(L.d1, L.c1 + 14, i / 16), y = chuteY(X); P.push(at(X, y)); Q.unshift(at(X, y - 13)); R.unshift(at(X, y + 13)); }
  pt.fill([...P, ...R], DARK, { key: k + 'wall' });
  pt.fill([...P, ...Q], col, { key: k + 'chute' });
}
