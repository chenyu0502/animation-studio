// 可以玩的遊樂設施：鞦韆（swing）、溜滑梯（slide）、蹺蹺板（seesaw）、攀爬架（dome）、彈簧小馬（springer）、沙坑（sandbox）。2D、3D 動畫風、3D 電影風共用同一份尺寸與動作，人才會剛好坐在座墊、滑道上。
// 單位是 2D 像素（s = 1），用的時候乘 CHAR_SCALE；x 從道具中心往面向（f）的方向算，y 從地面往上算。
import { EZ, clamp, lerp } from './core.js';

export const RIDES = new Set(['swing', 'slide', 'seesaw', 'dome', 'springer', 'sandbox']);
/** 從側面看：A 字架，座墊往左右擺。top 橫桿高度、rope 繩長、foot A 字腳張開多少、amp 最大擺角、period 來回一次幾秒（繩長對應的真實週期） */
export const SWING = { top: 396, rope: 334, foot: 132, seat: 40, amp: 0.46, period: 2.6, on: 0.5, off: 0.5 };
/** 側面：梯子在後、滑道在前。deck 平台高度，ladder 梯子腳和梯子頂的 x，d0～d1 平台，c1 滑道尾端（高 low），out 溜完站起來的位置 */
export const SLIDE = { deck: 150, foot: -196, top: -150, d0: -142, d1: -66, c1: 150, low: 24, out: 196, sit: -78 };
/** 坐著時骨盆比座面高多少（大腿的厚度） */
export const HIP_UP = 14;
/** 道具左右各佔多寬（劇本的 0～100） */
export const RIDE_HALF = { swing: 20, slide: 24, seesaw: 19, dome: 20, springer: 9, sandbox: 23 };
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

/** 攀爬架：r 半圓半徑、sit 坐在頂端時離中間多遠、sit2 兩個人同爬時各坐在自己那半邊 */
export const DOME = { r: 165, sit: 44, sit2: 94 };
/** 攀爬架各階段：爬上去、轉身坐在頂端、站起來轉回去、爬下來（時間不夠長時每段等比例縮短） */
export function domePhases(dur) {
  const k = Math.min(1, dur / 5.2), up = clamp(dur * 0.32, 1.6 * k, 2.8), down = clamp(dur * 0.25, 1.3 * k, 2.2), turn = 0.7 * k;
  return { up, sit: up + turn, stand: dur - down - turn, down: dur - down };
}
/**
 * 攀爬架上的人在 tau 秒：x 離中間多遠（往自己那一側）、y 腳（或屁股）的高度、k 坐下了多少、
 * out 有沒有轉身面向外側、turn 轉身的進度、a 身體往架子靠多少、rungs 爬了幾階
 */
export function domeState(tau, dur, two = false) {
  const P = domePhases(dur), D = DOME, th0 = 0.06, th1 = two ? 0.72 : 1.3, n = 6, sit = two ? D.sit2 : D.sit; // two：兩個人同爬，爬低一點、身體直一點，頭才不會撞在一起
  const arc = (u) => { const w = clamp(u) * n, st = Math.floor(w), r = Math.min(1, (st + EZ.io(w - st)) / n), th = lerp(th0, th1, r); return { x: (D.r + 8) * Math.cos(th), y: D.r * Math.sin(th) * clamp(r / 0.08), a: lerp(two ? 0.12 : 0.3, two ? 0.14 : 1.0, r) * clamp(r / 0.12) * EZ.io(clamp((n - w) / 0.9)), rungs: w, th, dth: (th1 - th0) / n }; };
  if (tau < P.up || tau >= P.down) { const down = tau >= P.down, s = arc(down ? 1 - (tau - P.down) / (dur - P.down) : tau / P.up); return { ...s, phase: 'climb', down, k: 0, out: false, turn: 1 }; }
  const e = arc(1), u = tau < P.sit ? (tau - P.up) / (P.sit - P.up) : tau > P.stand ? (P.down - tau) / (P.down - P.stand) : 1;
  const k = EZ.io(clamp((u - 0.35) / 0.65)), tn = clamp(u / 0.5);
  return { phase: 'top', x: lerp(e.x, sit, EZ.io(u)), y: lerp(e.y, Math.sqrt(D.r ** 2 - sit ** 2) + 4, EZ.io(u)), a: e.a * (1 - EZ.io(clamp(u / 0.45))), rungs: n, k, out: tn > 0.5, turn: Math.abs(tn * 2 - 1) };
}

/**
 * 爬攀爬架時兩隻手抓在弧形橫桿的哪裡：左右手輪流，一隻抓牢、另一隻往上移兩階。
 * s 是 domeState 的結果、ahead 手比腳前面多少（弧度）；回傳 [前手, 後手]，各是 [離中間多遠、高度]
 */
export function domeGrips(s, ahead) {
  const step = (v) => { const n = Math.floor(v / 2); return 2 * n + 2 * EZ.io(clamp((v / 2 - n) * 2)); }, w = s.rungs, base = s.th - s.dth * w;
  return [step(w), step(w + 1) - 1].map((h) => { const a = base + s.dth * h + ahead; return [DOME.r * Math.cos(a), DOME.r * Math.sin(a) - 3]; });
}

/** 彈簧小馬：seat 座位高度、base 搖晃的支點高度、amp 最大搖幅、period 來回一次幾秒 */
export const SPRINGER = { seat: 84, base: 12, amp: 0.27, period: 1.25, on: 0.55 };
/** 彈簧小馬前後搖（弧度，正的是往前低頭）：坐上去慢慢越搖越大，下來後彈幾下就停 */
export function springNow(model, id, t) {
  for (const list of Object.values(model.segs)) for (const s of list) {
    if (s.act !== 'springer' || s.ride !== id || t < s.t0 || t > s.t1 + 1.2) continue;
    const k = t <= s.t1 ? EZ.io(clamp((t - s.t0 - SPRINGER.on * 0.6) / 1.4)) * lerp(0.35, 1, EZ.io(clamp((s.t1 - t) / 1.1))) : 0.35 * (1 - (t - s.t1) / 1.2) ** 2;
    return SPRINGER.amp * k * Math.sin(((t - s.t0) * Math.PI * 2) / SPRINGER.period);
  }
  return 0;
}

/** 沙坑：w 半寬、sand 沙面高度、spot 兩個人蹲的位置離中間多遠、pile 沙堆最高多高 */
export const SANDBOX = { w: 208, sand: 12, spot: 138, pile: 82 };
/** 沙坑中間的沙堆堆了多高（0～1）：有人在玩就慢慢變高 */
export function sandNow(model, id, t) {
  let v = 0.25;
  for (const list of Object.values(model.segs)) for (const s of list) if (s.act === 'sandbox' && s.ride === id) v += Math.max(0, Math.min(t, s.t1) - s.t0 - 0.6) / 9;
  return Math.min(1, v);
}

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

const RED = '#e0523f', GRN = '#4fa35a', YEL = '#f2c230', BLUE = '#3b8fe0', ORG = '#f08a2c', STEEL = '#8a969e', DARK = '#c56a1c', PUR = '#8a5cc7', SAND = '#f0d596', SAND2 = '#e3bf78', WOOD = '#b9804a';
/** 3D：鞦韆。原點在地面中央，面向 +x；userData.pivot 是會擺的繩子和座墊（setSwing） */
export function makeSwing(THREE, mat, color) {
  const g = new THREE.Group(), Y = new THREE.Vector3(0, 1, 0), D = 62;
  const pipe = (a, b, r, c, parent = g) => { const A = new THREE.Vector3(...a), V = new THREE.Vector3(...b).sub(A), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, V.length(), 12), mat(c)); o.position.copy(A).addScaledVector(V, 0.5); o.quaternion.setFromUnitVectors(Y, V.normalize()); parent.add(o); return o; };
  for (const z of [-D, D]) { for (const x of [-1, 1]) pipe([x * SWING.foot, 0, z], [0, SWING.top, z], 6, RED); }
  // 橫撐只有後面那一側有，才不會擋住坐在上面的人
  g.userData.bar = pipe([-SWING.foot * 0.62, SWING.top * 0.38, -D], [SWING.foot * 0.62, SWING.top * 0.38, -D], 4.5, RED);
  pipe([0, SWING.top, -D - 8], [0, SWING.top, D + 8], 7.5, YEL);
  const pv = new THREE.Group(); pv.position.y = SWING.top; g.add(pv);
  for (const z of [-ROPE_Z, ROPE_Z]) pipe([0, 0, z], [0, -SWING.rope + 2, z], 1.8, STEEL, pv);
  const st = new THREE.Mesh(new THREE.BoxGeometry(SWING.seat, 6, ROPE_Z * 2 + 10), mat(color ?? BLUE)); st.position.y = -SWING.rope - 3; pv.add(st);
  g.userData.pivot = pv;
  return g;
}
/** 兩條繩子離中間多遠 */
export const ROPE_Z = 34;
/**
 * 3D：鞦韆繩子的兩端 [上端, 座墊]，原點在鞦韆的地面中央，y 朝上（像素）。side 1 是靠鏡頭那條；yaw 是整座鞦韆轉多少（人不跟著轉，深度只算左右兩條的距離，繩子才不會陷進身體）。
 * rope：{ x, a, facing, scale }（compile.js 的 st.play.rope）
 */
export function ropeLine(rope, side, yaw = 0) {
  const C = rope.scale;
  const at = (l) => [(rope.facing * (l * Math.sin(rope.a) * Math.cos(yaw) + side * ROPE_Z * Math.sin(yaw))) * C, (SWING.top - l * Math.cos(rope.a)) * C, side * ROPE_Z * Math.cos(yaw) * C];
  return [at(0), at(SWING.rope)];
}
/** flip：整座轉過來（面向左）時，鞦韆的橫撐換到另一側，才會一直在人的後面 */
export const setSwing = (o, a, flip = false) => { o.userData.pivot.rotation.z = a; const b = o.userData.bar; if (b) b.position.z = Math.abs(b.position.z) * (flip ? 1 : -1); };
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
/** 3D：半圓攀爬架（前後壓扁一點，才不會擋到前面的人） */
export function makeDome(THREE, mat) {
  const g = new THREE.Group(), cols = [RED, YEL, BLUE, GRN], R = DOME.r;
  for (let i = 0; i < 4; i++) { const o = new THREE.Mesh(new THREE.TorusGeometry(R, 4.6, 10, 40, Math.PI), mat(cols[i])); o.rotation.y = (i * Math.PI) / 4; g.add(o); }
  [0.36, 0.7].forEach((h, i) => { const o = new THREE.Mesh(new THREE.TorusGeometry(Math.sqrt(1 - h * h) * R, 4, 10, 44), mat(cols[(i + 3) % 4])); o.position.y = h * R; o.rotation.x = Math.PI / 2; g.add(o); });
  g.scale.z = 0.7;
  const out = new THREE.Group(); out.add(g); return out;
}
/** 2D：半圓攀爬架 */
export function drawDome({ pt }, p, k, x, gy, s) {
  const R = DOME.r, cols = [BLUE, YEL, RED];
  const arc = (q, n) => Array.from({ length: n + 1 }, (_, j) => { const a = Math.PI * (1 + j / n); return [x + Math.cos(a) * R * q * s, gy + Math.sin(a) * R * s]; });
  const pipe = (P, c, w, key) => pt.line(P, c, w * s, { key: k + key, outline: false });
  pipe([[x, gy], [x, gy - R * s]], GRN, 7, 'm');
  [0.38, 0.72].forEach((q, i) => pipe(arc(q, 16), cols[i], 7, 'v' + i));
  [0.36, 0.7].forEach((h, i) => { const w = Math.sqrt(1 - h * h) * R; pipe(Array.from({ length: 11 }, (_, j) => { const u = (j / 10) * 2 - 1; return [x + u * w * s, gy - (h * R - (1 - u * u) * 9) * s]; }), GRN, 7, 'h' + i); });
  pipe(arc(1, 22), RED, 10, 'o');
}
/** 3D：彈簧小馬。userData.pivot 是會搖的部分（setSwing，傳 -搖晃角度） */
export function makeSpringer(THREE, mat, color) {
  const g = new THREE.Group(), pv = new THREE.Group(), S = SPRINGER, col = color ?? PUR, up = (y) => y - S.base;
  const add = (geo, c, x, y, z, p = pv) => { const o = new THREE.Mesh(geo, mat(c)); o.position.set(x, y, z); p.add(o); return o; };
  add(new THREE.CylinderGeometry(30, 34, 8, 24), STEEL, 0, 4, 0, g);
  pv.position.y = S.base; pv.scale.x = 1.22; g.add(pv); g.userData.pivot = pv;
  const coil = Array.from({ length: 81 }, (_, i) => new THREE.Vector3(Math.cos((i / 80) * Math.PI * 10) * 15, (i / 80) * 42 - 4, Math.sin((i / 80) * Math.PI * 10) * 15));
  pv.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 160, 3, 6), mat(STEEL)));
  const body = add(new THREE.SphereGeometry(27, 24, 16), col, 0, up(58), 0); body.scale.set(1.75, 0.86, 0.85);
  add(new THREE.BoxGeometry(44, 6, 40), YEL, -6, up(S.seat - 4), 0);
  const nk = add(new THREE.CylinderGeometry(11, 17, 62, 16), col, 50, up(92), 0); nk.rotation.z = -0.35;
  const hd = add(new THREE.SphereGeometry(17, 20, 14), col, 70, up(124), 0); hd.scale.set(1.5, 0.9, 0.85); hd.rotation.z = -0.2;
  const mn = add(new THREE.BoxGeometry(10, 62, 8), YEL, 40, up(102), 0); mn.rotation.z = -0.35;
  for (const z of [-1, 1]) { add(new THREE.SphereGeometry(2.8, 10, 8), '#2b2730', 76, up(129), z * 13.5); const e = add(new THREE.ConeGeometry(5, 14, 10), col, 58, up(143), z * 8); e.rotation.z = 0.2; }
  for (const [x, y, w] of [[36, 100, 50], [16, 34, 62]]) { const o = add(new THREE.CylinderGeometry(3, 3, w, 10), RED, x, up(y), 0); o.rotation.x = Math.PI / 2; }
  return g;
}
/** 2D：彈簧小馬（側面） */
export function drawSpringer({ pt }, p, k, x, gy, s, f, a) {
  const S = SPRINGER, c = Math.cos(a), n = Math.sin(a), col = p.color ?? PUR;
  const at = (u, y) => { const v = y - S.base; u *= 1.22; return [x + f * (u * c + v * n) * s, gy - (S.base + v * c - u * n) * s]; };
  const fill = (P, cl, key, o = {}) => pt.fill(P.map((q) => at(...q)), cl, { key: k + key, ...o }), oval = (u, y, rx, ry, m = 24) => Array.from({ length: m }, (_, i) => [u + Math.cos((i / m) * Math.PI * 2) * rx, y + Math.sin((i / m) * Math.PI * 2) * ry]);
  pt.fill([[x - 34 * s, gy], [x - 28 * s, gy - 8 * s], [x + 28 * s, gy - 8 * s], [x + 34 * s, gy]], STEEL, { key: k + 'base' });
  pt.line(Array.from({ length: 10 }, (_, i) => at(i % 2 ? 15 : -15, 8 + i * 4.2)), '#5a636e', 6 * s, { key: k + 'sp', outline: false });
  fill([[-44, 66], [-62, 78], [-66, 52], [-56, 44], [-46, 54]], YEL, 'tail');
  fill([[30, 78], [38, 138], [52, 134], [44, 76]], YEL, 'mane');
  fill([[34, 62], [46, 134], [52, 146], [58, 136], [96, 122], [98, 108], [92, 102], [70, 106], [60, 66]], col, 'neck');
  fill(oval(0, 58, 48, 23), col, 'body');
  fill(oval(70, 124, 3.4, 4, 10), '#2b2730', 'eye', { outline: false });
  fill([[-28, 78], [18, 78], [18, 85], [-28, 85]], YEL, 'seat');
  pt.line([at(30, 100), at(46, 100)], RED, 8 * s, { key: k + 'bar', outline: false }); pt.line([at(8, 34), at(26, 34)], RED, 8 * s, { key: k + 'foot', outline: false });
}
/** 3D：沙坑。userData.pile 是中間會變高的沙堆 */
export function makeSandbox(THREE, mat) {
  const g = new THREE.Group(), W = SANDBOX.w, D = 74, add = (geo, c, x, y, z) => { const o = new THREE.Mesh(geo, mat(c)); o.position.set(x, y, z); g.add(o); return o; };
  for (const z of [-D, D]) add(new THREE.BoxGeometry(W * 2 + 14, 22, 12), WOOD, 0, 11, z);
  for (const x of [-W, W]) add(new THREE.BoxGeometry(12, 22, D * 2), WOOD, x, 11, 0);
  add(new THREE.BoxGeometry(W * 2 - 8, SANDBOX.sand, D * 2 - 8), SAND, 0, SANDBOX.sand / 2, 0);
  const pile = add(new THREE.ConeGeometry(48, SANDBOX.pile, 20), SAND2, 0, 0, 0); pile.geometry.translate(0, SANDBOX.pile / 2, 0); pile.position.y = SANDBOX.sand - 2; g.userData.pile = pile;
  add(new THREE.CylinderGeometry(15, 11, 25, 18), RED, 46, SANDBOX.sand + 11, -46);
  const h = add(new THREE.CylinderGeometry(2.4, 2.4, 44, 8), BLUE, -48, SANDBOX.sand + 20, -44); h.rotation.z = 0.3;
  return g;
}
export function setSandbox(o, v) { const p = o.userData.pile; if (p) p.scale.set(lerp(0.75, 1, v), v, lerp(0.75, 1, v)); }
/** 2D：沙坑（從前上方看：後框、沙面、前框） */
export function drawSandbox({ pt }, p, k, x, gy, s, v) {
  const W = SANDBOX.w, P = (q, c, key, o = {}) => pt.fill(q.map(([a, b]) => [x + a * s, gy - b * s]), c, { key: k + key, ...o }), h = SANDBOX.pile * v, w = lerp(38, 58, v), y = SANDBOX.sand;
  P([[-W + 12, 34], [W - 12, 34], [W - 12, 20], [-W + 12, 20]], WOOD, 'back');
  P([[-W + 14, 24], [W - 14, 24], [W, -20], [-W, -20]], SAND, 'sand', { outline: false });
  P([[62, y + 34], [92, y + 34], [87, y + 6], [67, y + 6]], RED, 'pail'); pt.line([[x - 74 * s, gy - (y + 8) * s], [x - 88 * s, gy - (y + 52) * s]], BLUE, 6 * s, { key: k + 'sh', outline: false });
  P([[-w, y - 4], [-w * 0.55, y + h * 0.55], [-w * 0.14, y + h * 0.97], [w * 0.14, y + h * 0.97], [w * 0.6, y + h * 0.5], [w, y - 4]], SAND2, 'pile');
  P([[-W - 6, -15], [W + 6, -15], [W + 6, -37], [-W - 6, -37]], WOOD, 'front');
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
