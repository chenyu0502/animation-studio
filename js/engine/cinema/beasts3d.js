// 3D 電影風的其他動物：沒有授權可用的現成模型，所以和 cat3d.js 一樣用程式組成低多邊形 3D 動物，動作也由程式產生。
// 依身體結構分成幾類，共用骨架與動作：
//   quad   四腳動物（熊、熊貓、豬、兔子、大象、河馬、犀牛、長頸鹿、斑馬、羊、鱷魚、青蛙、猴子、大猩猩、樹懶、老虎、老鼠、松鼠、刺蝟、烏龜）
//   bird   鳥（小鳥、鴨子、雞、公雞、小雞、企鵝、貓頭鷹、鸚鵡、紅鶴、天鵝）
//   fish   魚（魚、鯊魚、海豚、河豚）
//   biped  用後腳的（袋鼠、暴龍）
//   其他   螃蟹、蝸牛、蛇、章魚、蝴蝶
// 介面和 three3d.js 的角色一樣：root、unit、bones.Head、bones.FistR（叼、拿東西的位置）、table（poseYaw 用）、pose(st, t, heightM, U)。
// 模型面向 +Z，花紋（條紋、斑點、熊貓）用每一面的頂點顏色畫，維持平面著色的低多邊形風格。
import { EZ, clamp, lerp } from '../core.js';

const MOVES = new Set(['walk', 'run', 'sneak', 'chase', 'flee']);
const FAST = new Set(['run', 'chase', 'flee']);
const HOPS = new Set(['jump', 'cheer', 'surprised', 'dance', 'laugh']);
const REACH = new Set(['wave', 'hug', 'give', 'point', 'throw', 'pickup']);
const TABLE = { idle: {}, spin: { spin: true }, dance: { dance: true } };

// ---------------------------------------------------------------- 各物種的外型
// h：從腳到最高點的高度（公尺，大小 = 1 時）。其餘尺寸是相對值，組好後整隻縮放到 h。
const Q = (o) => ({ plan: 'quad', ...o });
export const BEASTS = {
  bear: Q({ h: 1.15, fur: '#8a5a32', belly: '#b98a5e', body: [0.55, 0.36, 0.34], leg: [0.42, 0.11], neck: [0.12, 0.5], head: 0.22, snout: [0.13, 0.08, '#c9a07a'], ears: ['round', 0.07], tail: ['stub', 0.06] }),
  panda: Q({ h: 1.0, fur: '#f4f4f0', belly: '#f4f4f0', dark: '#26252b', body: [0.52, 0.36, 0.34], leg: [0.38, 0.11], neck: [0.1, 0.5], head: 0.24, snout: [0.1, 0.08, '#ffffff'], ears: ['round', 0.075], tail: ['stub', 0.05], pattern: 'panda' }),
  pig: Q({ h: 0.75, fur: '#f4a7b9', belly: '#f8c3cf', body: [0.45, 0.3, 0.3], leg: [0.22, 0.07], neck: [0.05, 0.2], head: 0.2, snout: [0.1, 0.085, '#f08aa2', 'disc'], ears: ['floppy', 0.09], tail: ['curl', 0.18] }),
  rabbit: Q({ h: 0.62, fur: '#e3e0dc', belly: '#ffffff', body: [0.26, 0.22, 0.2], leg: [0.14, 0.05], neck: [0.08, 0.7], head: 0.15, snout: [0.05, 0.05, '#ffffff'], ears: ['long', 0.2], tail: ['puff', 0.07], gait: 'hop' }),
  elephant: Q({ h: 2.2, fur: '#a9a9b0', belly: '#bdbdc4', body: [0.72, 0.5, 0.48], leg: [0.62, 0.17], neck: [0.06, 0.4], head: 0.36, snout: [0.62, 0.1, null, 'trunk'], ears: ['fan', 0.32], tail: ['thin', 0.4], tusks: true, gait: 'slow' }),
  hippo: Q({ h: 1.3, fur: '#8c8fb8', belly: '#c6a8c8', body: [0.75, 0.42, 0.45], leg: [0.3, 0.15], neck: [0.05, 0.25], head: 0.3, snout: [0.24, 0.2, '#b99ab8', 'wide'], ears: ['round', 0.05], tail: ['stub', 0.06], gait: 'slow' }),
  rhino: Q({ h: 1.6, fur: '#a7a39e', belly: '#bdb8b2', body: [0.7, 0.42, 0.4], leg: [0.42, 0.14], neck: [0.06, 0.25], head: 0.27, snout: [0.25, 0.14], ears: ['point', 0.08], tail: ['thin', 0.25], horn: 'rhino', gait: 'slow' }),
  giraffe: Q({ h: 3.2, fur: '#f2c14e', belly: '#f7deaa', dark: '#9a5b2a', body: [0.5, 0.3, 0.28], leg: [1.0, 0.07], neck: [1.25, 1.2], head: 0.15, snout: [0.16, 0.08, '#e8c27a'], ears: ['point', 0.08], tail: ['tuft', 0.5], horn: 'giraffe', pattern: 'spots', mane: true }),
  zebra: Q({ h: 1.7, fur: '#f7f7f5', belly: '#ffffff', dark: '#26252b', body: [0.55, 0.3, 0.26], leg: [0.62, 0.07], neck: [0.45, 0.95], head: 0.17, snout: [0.22, 0.09, '#3a3a40'], ears: ['point', 0.1], tail: ['tuft', 0.5], pattern: 'stripes', mane: true }),
  goat: Q({ h: 1.05, fur: '#d9c4a3', belly: '#efe3cf', body: [0.42, 0.24, 0.22], leg: [0.42, 0.06], neck: [0.25, 0.9], head: 0.15, snout: [0.14, 0.07], ears: ['side', 0.1], tail: ['stub', 0.05], horn: 'goat', beard: true }),
  sheep: Q({ h: 1.0, fur: '#f6f3ea', belly: '#f6f3ea', face: '#3a3236', body: [0.45, 0.32, 0.32], leg: [0.36, 0.055], neck: [0.12, 0.7], head: 0.15, snout: [0.12, 0.08], ears: ['side', 0.1], tail: ['stub', 0.06], wool: true, legColor: '#3a3236' }),
  crocodile: Q({ h: 0.55, fur: '#4f8f3a', belly: '#c7d98a', body: [0.8, 0.17, 0.27], leg: [0.14, 0.07], neck: [0.05, 0.05], head: 0.15, snout: [0.5, 0.1, null, 'long'], ears: ['none'], tail: ['thick', 1.1], spikes: true, gait: 'low' }),
  frog: Q({ h: 0.45, fur: '#5bbf4a', belly: '#d5ef9a', body: [0.26, 0.17, 0.26], leg: [0.12, 0.06], neck: [0.02, 0.4], head: 0.19, snout: [0.02, 0.15], ears: ['none'], tail: ['none'], eyesTop: true, gait: 'hop' }),
  monkey: Q({ h: 0.9, fur: '#8a5a36', belly: '#e6c49a', face: '#e6c49a', body: [0.3, 0.24, 0.2], leg: [0.32, 0.06], neck: [0.06, 0.8], head: 0.17, snout: [0.08, 0.08, '#e6c49a'], ears: ['side-round', 0.07], tail: ['curl', 0.6], frontLong: 1.15 }),
  gorilla: Q({ h: 1.55, fur: '#36343b', belly: '#4a4850', face: '#5a5560', body: [0.5, 0.42, 0.38], leg: [0.4, 0.13], neck: [0.04, 0.6], head: 0.21, snout: [0.1, 0.11, '#5a5560'], ears: ['side-round', 0.05], tail: ['none'], frontLong: 1.45, gait: 'slow' }),
  sloth: Q({ h: 0.8, fur: '#9a7a58', belly: '#c4a47e', face: '#e8d8b8', body: [0.36, 0.25, 0.24], leg: [0.3, 0.06], neck: [0.06, 0.5], head: 0.16, snout: [0.05, 0.08, '#e8d8b8'], ears: ['none'], tail: ['stub', 0.04], mask: true, gait: 'slow' }),
  tiger: Q({ h: 1.15, fur: '#f08a2c', belly: '#fff3e0', dark: '#2a2228', body: [0.6, 0.27, 0.25], leg: [0.42, 0.08], neck: [0.1, 0.45], head: 0.2, snout: [0.1, 0.1, '#fff3e0'], ears: ['round', 0.07], tail: ['thin', 0.8], pattern: 'stripes' }),
  mouse: Q({ h: 0.32, fur: '#a7a3ad', belly: '#e9e4ec', body: [0.22, 0.15, 0.15], leg: [0.07, 0.035], neck: [0.04, 0.3], head: 0.12, snout: [0.08, 0.05, '#f39aa8'], ears: ['big-round', 0.07], tail: ['thin', 0.5], gait: 'hop' }),
  chipmunk: Q({ h: 0.42, fur: '#c07a3e', belly: '#f3dcbc', dark: '#4a2e1e', body: [0.2, 0.16, 0.15], leg: [0.09, 0.035], neck: [0.06, 0.8], head: 0.12, snout: [0.05, 0.05], ears: ['round', 0.04], tail: ['bushy', 0.4], pattern: 'back', gait: 'hop' }),
  hedgehog: Q({ h: 0.35, fur: '#e0c49e', belly: '#f0dcc0', body: [0.24, 0.17, 0.2], leg: [0.06, 0.035], neck: [0.02, 0.2], head: 0.11, snout: [0.08, 0.04, null, 'long'], ears: ['round', 0.035], tail: ['none'], quills: '#6b4a32', gait: 'low' }),
  turtle: Q({ h: 0.42, fur: '#8fbf5a', belly: '#d8d29a', body: [0.3, 0.14, 0.24], leg: [0.08, 0.06], neck: [0.12, 0.25], head: 0.1, snout: [0.04, 0.07], ears: ['none'], tail: ['stub', 0.06], shell: '#5f8f3a', gait: 'slow' }),
  // 鳥
  bird: { plan: 'bird', h: 0.35, fur: '#8b6a4e', belly: '#e8c9a0', beak: '#f2b33d', size: 0.13, leg: 0.06 },
  duck: { plan: 'bird', h: 0.55, fur: '#ffd84d', belly: '#fff1a8', beak: '#f08a2c', size: 0.2, leg: 0.06, neck: 0.12, webbed: true, flatBeak: true },
  chicken: { plan: 'bird', h: 0.6, fur: '#f6f1e8', belly: '#ffffff', beak: '#f2b33d', size: 0.2, leg: 0.12, comb: '#e0473c' },
  rooster: { plan: 'bird', h: 0.75, fur: '#c8522c', belly: '#f2c14e', beak: '#f2b33d', size: 0.22, leg: 0.15, comb: '#e0473c', tailPlume: '#2f6b4a' },
  'baby-chick': { plan: 'bird', h: 0.26, fur: '#ffe066', belly: '#fff3a8', beak: '#f08a2c', size: 0.11, leg: 0.04, round: true },
  penguin: { plan: 'bird', h: 0.75, fur: '#26252b', belly: '#ffffff', beak: '#f2b33d', size: 0.24, leg: 0.03, upright: true, webbed: true },
  owl: { plan: 'bird', h: 0.55, fur: '#8a6a4a', belly: '#e8d8b8', beak: '#e0a33a', size: 0.2, leg: 0.05, upright: true, bigEyes: true, tufts: true },
  parrot: { plan: 'bird', h: 0.55, fur: '#3fbf5a', belly: '#f2d04a', beak: '#f2f0e8', size: 0.16, leg: 0.06, upright: true, wingColor: '#2f7fd4', longTail: '#e0473c' },
  flamingo: { plan: 'bird', h: 1.4, fur: '#f78fb3', belly: '#fbb3cc', beak: '#26252b', size: 0.2, leg: 0.7, neck: 0.55, legColor: '#f78fb3' },
  swan: { plan: 'bird', h: 0.95, fur: '#ffffff', belly: '#ffffff', beak: '#f08a2c', size: 0.28, leg: 0.06, neck: 0.42, webbed: true },
  // 魚
  'tropical-fish': { plan: 'fish', h: 0.45, fur: '#f08a2c', belly: '#ffd08a', dark: '#ffffff', len: 0.35, tall: 0.24, pattern: 'bands' },
  shark: { plan: 'fish', h: 0.9, fur: '#7d8fa3', belly: '#eef2f6', len: 1.0, tall: 0.24, bigFin: true },
  dolphin: { plan: 'fish', h: 0.8, fur: '#6f9cc8', belly: '#e8f2fa', len: 0.9, tall: 0.24, beakNose: true, flukes: true },
  blowfish: { plan: 'fish', h: 0.5, fur: '#f2d06a', belly: '#fff6d6', len: 0.28, tall: 0.28, round: true, quills: '#c9a03a' },
  // 用後腳的
  kangaroo: { plan: 'biped', h: 1.5, fur: '#c48a5a', belly: '#ecd0ae', size: 0.3, leg: 0.38, tail: 0.6, gait: 'hop', ears: 'long' },
  't-rex': { plan: 'biped', h: 2.3, fur: '#5f9a4a', belly: '#c8d98a', size: 0.4, leg: 0.6, tail: 1.2, bigHead: true, spikes: true },
  // 其他
  crab: { plan: 'crab', h: 0.3, fur: '#e0473c', belly: '#f6a08a' },
  snail: { plan: 'snail', h: 0.4, fur: '#cfc0a2', shell: '#c9774b' },
  snake: { plan: 'snake', h: 0.25, fur: '#5bbf4a', belly: '#d5ef9a', dark: '#2f7a3c' },
  octopus: { plan: 'octopus', h: 0.6, fur: '#e8607a', belly: '#f6a8b8' },
  butterfly: { plan: 'butterfly', h: 0.3, fur: '#2a2228', wing: '#f2903a', wing2: '#26252b' },
};
/** 狗的 2D 身體換頭的動物（species）與全身動物（critter）→ 3D 物種 */
export function beastOf(ch) {
  const b = `${ch.breed ?? ''} ${ch.name ?? ''}`.toLowerCase();
  if (ch.critter) {
    if (ch.critter === 'butterfly' && /蜜蜂|bee/.test(b)) return 'butterfly';
    return BEASTS[ch.critter] ? ch.critter : null;
  }
  if (ch.species === 'goat') return /綿羊|sheep|lamb|^羊$|小羊/.test(b) ? 'sheep' : 'goat';
  if (ch.species === 'buffalo') return null; // 用公牛的模型
  return ch.species && BEASTS[ch.species] ? ch.species : null;
}

// ---------------------------------------------------------------- 共用的小工具
function kit(THREE, seed) {
  let s = (seed * 9301 + 49297) % 233280;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const mats = new Map();
  const vc = () => { if (!mats.has('vc')) mats.set('vc', new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 })); return mats.get('vc'); };
  const C = (c) => new THREE.Color(c);
  /** 幾何上色：fn(中心點) → 顏色；每一面一個顏色，花紋才會是一塊一塊的 */
  const paint = (geo, fn) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      v.set(0, 0, 0);
      for (let k = 0; k < 3; k++) v.x += p.getX(i + k) / 3, v.y += p.getY(i + k) / 3, v.z += p.getZ(i + k) / 3;
      const c = fn(v);
      for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  };
  const jitter = (geo, a) => {
    const p = geo.attributes.position, off = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      if (!off.has(k)) off.set(k, [(rnd() - 0.5) * a, (rnd() - 0.5) * a, (rnd() - 0.5) * a]);
      const [dx, dy, dz] = off.get(k);
      p.setXYZ(i, p.getX(i) + dx, p.getY(i) + dy, p.getZ(i) + dz);
    }
    return geo;
  };
  /** 一塊身體：geo 先縮放成實際大小再上色（花紋依實際位置） */
  const part = (geo, color, parent, pos = [0, 0, 0], scale = [1, 1, 1], o = {}) => {
    geo.scale(...scale);
    if (o.jit !== false) jitter(geo, Math.min(...scale.map(Math.abs)) * (o.jit ?? 0.08));
    const fn = typeof color === 'function' ? color : () => C(color);
    const m = new THREE.Mesh(paint(geo, fn), vc());
    m.position.set(...pos); parent.add(m); return m;
  };
  const ball = (r, color, parent, pos, scale = [1, 1, 1], o = {}) => part(new THREE.IcosahedronGeometry(r, o.detail ?? 1), color, parent, pos, scale, o);
  const cyl = (r0, r1, h, color, parent, pos, o = {}) => { const g = new THREE.CylinderGeometry(r1, r0, h, o.seg ?? 6); g.translate(0, h / 2 * (o.down ? -1 : 1), 0); return part(g, color, parent, pos, [1, 1, 1], { jit: o.jit ?? 0.04 }); };
  const cone = (r, h, color, parent, pos, o = {}) => { const g = new THREE.ConeGeometry(r, h, o.seg ?? 5); g.translate(0, h / 2, 0); return part(g, color, parent, pos, [1, 1, 1], { jit: 0.02 }); };
  const G = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  return { rnd, C, paint, part, ball, cyl, cone, G };
}

/** 一對眼睛（黑眼珠加白色反光），回傳眼睛的群組（眨眼用） */
function eyes(THREE, K, head, x, y, z, r, o = {}) {
  const out = [];
  for (const sx of [-1, 1]) {
    const e = K.G(head, sx * x, y, z);
    if (o.white) K.ball(r * 1.5, o.white, e, [0, 0, -r * 0.3], [1, 1, 0.6], { jit: 0 });
    K.ball(r, '#1c1a22', e, [0, 0, 0], [1, 1.1, 0.65], { jit: 0 });
    const sh = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    sh.position.set(r * 0.3, r * 0.4, r * 0.55); e.add(sh);
    out.push(e);
  }
  return out;
}

const envOf = (act, tau, dur) => (act === 'idle' ? 1 : EZ.io(clamp(tau / 0.25)) * (1 - EZ.io(clamp((tau - dur + 0.25) / 0.25))));
/** 跳起來的高度曲線（先蹲再彈） */
function hopCurve(u, n = 1) {
  const tt = (u * n) % 1;
  return { crouch: tt < 0.2 ? Math.sin((tt / 0.2) * Math.PI) : 0, air: tt >= 0.2 ? Math.sin(((tt - 0.2) / 0.8) * Math.PI) : 0 };
}

// ---------------------------------------------------------------- 四腳動物
function buildQuad(THREE, K, P, seed) {
  const fur = K.C(P.fur), belly = K.C(P.belly ?? P.fur), dark = K.C(P.dark ?? '#26252b'), face = P.face ? K.C(P.face) : null;
  const [bl, bh, bw] = P.body, [legL, legR] = P.leg;
  // 花紋：依身體上的位置決定顏色
  const pattern = (p, base = fur) => {
    if (P.pattern === 'stripes') return Math.sin(p.z * 34 + Math.sin(p.y * 9) * 1.4) > 0.45 ? dark : base;
    if (P.pattern === 'spots') return (Math.sin(p.z * 22) * Math.sin(p.y * 21 + p.x * 9) > 0.3) ? dark.clone().lerp(base, 0.25) : base;
    if (P.pattern === 'back') return Math.abs(p.x) < bw * 0.25 && p.y > bh * 0.2 ? dark : base;
    return base;
  };
  const bodyCol = (p) => (p.y < -bh * 0.35 ? belly : P.pattern === 'panda' ? (Math.abs(p.z) < bl * 0.3 && p.y > -bh * 0.1 ? dark : fur) : pattern(p));
  const legCol = P.legColor ? K.C(P.legColor) : P.pattern === 'panda' ? dark : null;
  const root = new THREE.Group();
  const lift = legL + bh * 0.3 + legR * 0.4;
  const hips = K.G(root, 0, lift, 0), body = K.G(hips);
  if (P.wool) { for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; K.ball(bh * 0.5, fur, body, [Math.cos(a) * bw * 0.55, Math.sin(i * 2.3) * bh * 0.3 + bh * 0.1, Math.sin(a) * bl * 0.6], [1, 1, 1], { detail: 0 }); } }
  K.ball(1, bodyCol, body, [0, 0, 0], [bw, bh, bl], { jit: 0.06 });
  if (P.shell) { const sh = K.ball(1, (p) => (Math.sin(p.x * 30) * Math.sin(p.z * 30) > 0.2 ? K.C(P.shell).multiplyScalar(0.75) : K.C(P.shell)), body, [0, bh * 0.35, 0], [bw * 1.25, bh * 1.6, bl * 1.15], { detail: 1 }); sh.scale.y = 1; }
  if (P.quills) for (let i = 0; i < 40; i++) { const a = K.rnd() * Math.PI * 2, b = K.rnd() * 1.2; const c = K.cone(0.03, 0.12, P.quills, body, [Math.cos(a) * Math.sin(b) * bw * 0.9, Math.cos(b) * bh * 0.85, -Math.abs(Math.sin(a)) * bl * 0.3 + (K.rnd() - 0.6) * bl]); c.lookAt(c.position.clone().multiplyScalar(3)); c.rotateX(Math.PI / 2); }
  if (P.spikes) for (let i = 0; i < 7; i++) K.cone(0.035, 0.08, dark.clone().lerp(fur, 0.5), body, [0, bh * 0.9, bl * (0.7 - i * 0.22)]);
  if (P.mane) for (let i = 0; i < 6; i++) K.ball(0.05, dark, body, [0, bh * 0.95, bl * (0.75 + i * 0.02)], [0.4, 1, 1], { detail: 0 });
  // 頭與脖子：脖子往前上方伸，頭再轉回水平
  const neckAng = P.neck[1], neckLen = P.neck[0];
  const neck = K.G(body, 0, bh * 0.35, bl * 0.82);
  neck.rotation.x = Math.PI / 2 - neckAng;
  if (neckLen > 0.08) K.cyl(P.head * 0.55, P.head * 0.42, neckLen + P.head * 0.3, (p) => pattern({ ...p, z: p.y * 0.6 + 0.3, y: p.x }, fur), neck, [0, -P.head * 0.2, 0], { seg: 7 });
  if (P.mane) for (let i = 0; i < 6; i++) K.ball(0.06, dark, neck, [0, neckLen * (i / 6), -P.head * 0.45], [0.4, 1, 1.2], { detail: 0 });
  const head = K.G(neck, 0, neckLen, 0);
  const headTurn = K.G(head); headTurn.rotation.x = -(Math.PI / 2 - neckAng);
  const H = P.head, hc = face ?? fur;
  K.ball(H, P.pattern === 'panda' ? fur : (p) => (P.pattern === 'stripes' && p.y > H * 0.2 && Math.sin(p.x * 60) > 0.6 ? dark : hc), headTurn, [0, 0, 0], [1.05, P.eyesTop ? 0.7 : 0.92, 1]);
  if (P.mask) K.ball(H * 0.7, '#4a3a2c', headTurn, [0, H * 0.05, H * 0.45], [1.2, 0.5, 0.5], { detail: 0 });
  // 嘴巴
  const [sl, sr, scol, stype] = P.snout;
  const mouth = K.G(headTurn, 0, -H * 0.3, H * 0.8 + sl);
  let trunk = null;
  if (stype === 'trunk') {
    // 鼻子從臉的前方往下垂（固定的底座），每一節再各自彎；動作只轉各節，底座不動
    trunk = []; const base = K.G(headTurn, 0, -H * 0.15, H * 0.85);
    base.rotation.x = 2.75;
    let par = K.G(base);
    for (let i = 0; i < 6; i++) { K.cyl(sr * (1 - i * 0.1), sr * (0.92 - i * 0.1), sl / 6, fur, par, [0, 0, 0]); const nx = K.G(par, 0, sl / 6, 0); trunk.push(par); par = nx; }
    mouth.position.set(0, -H * 0.5, H * 0.9);
  } else if (stype === 'disc') {
    K.cyl(sr, sr, sl, scol, headTurn, [0, -H * 0.1, H * 0.85], { seg: 8 }).rotation.x = Math.PI / 2;
    for (const sx of [-1, 1]) K.ball(sr * 0.2, '#8a3a50', headTurn, [sx * sr * 0.4, -H * 0.1, H * 0.85 + sl + 0.005], [1, 1, 0.4], { jit: 0 });
  } else if (sl > 0.03) {
    const flat = stype === 'long' ? [0.7, 0.45, 1] : stype === 'wide' ? [1.3, 0.8, 1] : [0.9, 0.75, 1];
    K.ball(1, scol ?? hc, headTurn, [0, -H * 0.18, H * 0.7 + sl * 0.5], [sr * flat[0], sr * flat[1], sl * 0.65 + sr * 0.3], { detail: 1 });
    K.ball(Math.max(0.018, sr * 0.28), '#2a2228', headTurn, [0, -H * 0.12 + sr * 0.2, H * 0.72 + sl * 1.12], [1.2, 0.8, 0.8], { jit: 0, detail: 0 });
  }
  if (P.tusks) for (const sx of [-1, 1]) { const t = K.cone(0.04, 0.32, '#fbf6ea', headTurn, [sx * H * 0.35, -H * 0.55, H * 0.7]); t.rotation.x = Math.PI * 0.6; }
  if (P.beard) K.cone(0.035, 0.12, belly, headTurn, [0, -H * 0.55, H * 0.75 + sl * 0.6]).rotation.x = Math.PI;
  // 眼睛
  const eyeR = Math.max(0.022, H * 0.14) * (P.eyesTop ? 1.6 : 1);
  if (P.pattern === 'panda') for (const sx of [-1, 1]) K.ball(H * 0.26, dark, headTurn, [sx * H * 0.38, H * 0.05, H * 0.78], [1, 1.25, 0.5], { detail: 0 });
  const eyeY = P.eyesTop ? H * 0.62 : H * 0.12, eyeZ = P.eyesTop ? H * 0.45 : H * 0.85;
  if (P.eyesTop) for (const sx of [-1, 1]) K.ball(eyeR * 1.4, fur, headTurn, [sx * H * 0.5, H * 0.5, H * 0.4]);
  const eyeGs = eyes(THREE, K, headTurn, P.eyesTop ? H * 0.5 : H * 0.42, eyeY, eyeZ, eyeR, { white: P.eyesTop ? '#ffffff' : null });
  // 耳朵
  const [et, es = 0.08] = P.ears;
  const ears = [];
  for (const sx of [-1, 1]) {
    const ear = K.G(headTurn, sx * H * (et === 'fan' ? 0.85 : et.startsWith('side') ? 0.95 : 0.55), H * (et === 'fan' ? 0.1 : et.startsWith('side') ? 0.1 : 0.75), -H * 0.1);
    if (et === 'round' || et === 'side-round' || et === 'big-round') { K.ball(es, P.pattern === 'panda' ? dark : hc, ear, [0, es * 0.3, 0], [1, 1, 0.45]); K.ball(es * 0.6, '#f0b7b8', ear, [0, es * 0.3, es * 0.25], [1, 1, 0.3], { jit: 0 }); }
    else if (et === 'point') { const c = K.cone(es * 0.55, es * 1.6, fur, ear, [0, 0, 0], { seg: 4 }); c.rotation.z = -sx * 0.25; }
    else if (et === 'long') { const c = K.ball(1, hc, ear, [0, es * 0.5, 0], [es * 0.22, es * 0.6, es * 0.12]); K.ball(1, '#f0b7b8', ear, [0, es * 0.5, es * 0.06], [es * 0.12, es * 0.48, es * 0.06], { jit: 0 }); ear.rotation.z = -sx * 0.18; c.castShadow = true; }
    else if (et === 'floppy') { K.cone(es * 0.6, es * 1.2, hc, ear, [0, 0, 0], { seg: 3 }); ear.rotation.set(0.9, 0, -sx * 0.6); }
    else if (et === 'side') { const c = K.ball(1, hc, ear, [sx * es * 0.5, 0, 0], [es * 0.6, es * 0.18, es * 0.3]); ear.rotation.z = sx * 0.4; c.castShadow = true; }
    else if (et === 'fan') K.ball(1, fur.clone().multiplyScalar(0.92), ear, [sx * es * 0.15, 0, -es * 0.1], [es * 0.12, es * 0.9, es * 0.75]);
    ears.push(ear);
  }
  if (P.horn === 'rhino') { K.cone(sr * 0.6, sl * 1.1, '#e8e0d0', headTurn, [0, -H * 0.05 + sr * 0.5, H * 0.75 + sl * 0.7]).rotation.x = -0.3; K.cone(sr * 0.35, sl * 0.5, '#e8e0d0', headTurn, [0, H * 0.1 + sr * 0.6, H * 0.85]).rotation.x = -0.3; }
  if (P.horn === 'giraffe') for (const sx of [-1, 1]) { K.cyl(0.025, 0.02, 0.12, dark, headTurn, [sx * H * 0.3, H * 0.7, -H * 0.2]); K.ball(0.035, dark, headTurn, [sx * H * 0.3, H * 0.7 + 0.12, -H * 0.2]); }
  if (P.horn === 'goat') for (const sx of [-1, 1]) { const h = K.cone(0.04, 0.2, '#8a7a68', headTurn, [sx * H * 0.3, H * 0.6, -H * 0.1]); h.rotation.set(-0.7, 0, -sx * 0.15); }
  if (P.tufts) for (const sx of [-1, 1]) K.cone(0.03, 0.08, fur, headTurn, [sx * H * 0.5, H * 0.7, 0]).rotation.z = -sx * 0.4;
  // 腳
  const legs = [];
  const fl = P.frontLong ?? 1;
  for (const [x, z, front] of [[-1, 1, true], [1, 1, true], [-1, -1, false], [1, -1, false]]) {
    const L = legL * (front ? fl : 1) * (P.gait === 'hop' && !front ? 1.25 : 1);
    const hip = K.G(body, x * bw * 0.62, -bh * 0.3 + (front ? (fl - 1) * legL : 0) * 0.6, z * bl * 0.62);
    const lc = legCol ?? ((p) => pattern({ x: p.x, y: p.y, z: z * bl * 0.62 + p.y * 0.3 }, fur));
    K.cyl(legR, legR * 0.85, L * 0.55, lc, hip, [0, 0, 0], { down: true });
    const knee = K.G(hip, 0, -L * 0.55, 0);
    K.cyl(legR * 0.85, legR * 0.75, L * 0.45, legCol ?? fur, knee, [0, 0, 0], { down: true });
    K.ball(legR * 1.05, P.legColor ? K.C(P.legColor) : legCol ?? (P.gait === 'slow' && legR > 0.1 ? fur.clone().lerp(K.C('#ffffff'), 0.15) : belly), knee, [0, -L * 0.45, legR * 0.3], [1, 0.55, 1.3], { detail: 0 });
    legs.push({ hip, knee, front, side: x });
  }
  // 尾巴
  const [tt, tl = 0.1] = P.tail;
  const tail = [];
  if (tt !== 'none') {
    const n = tt === 'stub' || tt === 'puff' ? 1 : 6;
    let par = K.G(body, 0, bh * (tt === 'thick' ? 0 : 0.3), -bl * 0.95);
    for (let i = 0; i < n; i++) {
      const seg = tl / n;
      const r = tt === 'thick' ? bw * 0.7 * (1 - i / n) + 0.02 : tt === 'bushy' ? 0.07 + Math.sin((i / n) * Math.PI) * 0.06 : tt === 'stub' || tt === 'puff' ? tl * 0.8 : Math.max(0.012, legR * 0.45 * (1 - i / (n * 1.4)));
      if (tt === 'stub' || tt === 'puff') K.ball(r, tt === 'puff' ? '#ffffff' : fur, par, [0, 0, 0]);
      else if (tt === 'bushy') K.ball(1, i % 2 ? fur : dark, par, [0, seg / 2, 0], [r, seg * 0.8, r]);
      else K.cyl(r, r * 0.85, seg, tt === 'tuft' && i === n - 1 ? dark : (p) => pattern({ x: 0, y: 0, z: -bl - (i * seg) }, fur), par, [0, 0, 0], { seg: 5 });
      if (tt === 'tuft' && i === n - 1) K.ball(0.05, dark, par, [0, seg, 0], [0.8, 1.6, 0.8]);
      const nx = K.G(par, 0, seg, 0); tail.push(par); par = nx;
    }
  }
  return { root, hips, body, neck, head: headTurn, mouth, legs, tail, ears, eyes: eyeGs, trunk, lift, P };
}

function poseQuad(R, st, t, heightM, U, seed) {
  const { hips, body, neck, head, legs, tail, ears, eyes: eyeGs, trunk, lift, P } = R;
  const act = st.act ?? 'idle', tau = st.tau ?? 0, dur = Math.max(0.3, st.dur ?? 1), u = clamp(tau / dur), env = envOf(act, tau, dur);
  hips.position.set(0, lift, 0); hips.rotation.set(0, 0, 0); body.rotation.set(0, 0, 0); head.parent.rotation.set(0, 0, 0);
  const baseNeck = Math.PI / 2 - P.neck[1]; neck.rotation.set(baseNeck, 0, 0);
  for (const L of legs) { L.hip.rotation.set(0, 0, 0); L.knee.rotation.set(0, 0, 0); }
  // 鼻子：自然下垂，末端稍微往前捲
  if (trunk) trunk.forEach((g, i) => g.rotation.set(i >= 4 ? -0.22 : 0, 0, 0));
  body.scale.setScalar(1 + Math.sin(t * 2.4 + seed) * 0.012);
  let tailUp = P.tail[0] === 'thick' ? -0.05 : P.tail[0] === 'curl' ? 0.9 : P.tail[0] === 'bushy' ? 1.6 : 0.3, wag = Math.sin(t * 2 + seed) * 0.15;
  let blink = (t * 0.31 + seed * 0.17) % 1 < 0.035 ? 0.15 : 1;
  const hop = P.gait === 'hop', slow = P.gait === 'slow', low = P.gait === 'low';
  if (MOVES.has(act)) {
    const fast = FAST.has(act);
    const stride = heightM * (hop ? 1.6 : fast ? 1.4 : slow ? 0.6 : 0.8) * (low ? 1.4 : 1);
    const ph = ((st.dist ?? 0) / U / stride) * Math.PI * 2;
    if (hop) {
      // 跳著走：每一步跳一下，後腳一起蹬
      const a = Math.abs(Math.sin(ph / 2));
      hips.position.y += a * heightM * 0.35;
      body.rotation.x = -Math.cos(ph) * 0.25;
      legs.forEach((L) => { L.hip.rotation.x = (L.front ? -0.5 : 0.9) * Math.cos(ph); L.knee.rotation.x = (L.front ? 0.2 : -0.8) * (1 - a); });
    } else {
      const amp = fast ? 0.7 : slow ? 0.3 : low ? 0.6 : 0.42;
      legs.forEach((L, i) => {
        const off = fast ? (L.front ? 0 : Math.PI) + (L.side > 0 ? 0.35 : 0) : [0, Math.PI, Math.PI * 1.5, Math.PI * 0.5][i];
        const a = Math.sin(ph + off);
        if (low) { L.hip.rotation.z = L.side * (0.6 + a * 0.2); L.hip.rotation.x = a * amp; }
        else L.hip.rotation.x = a * amp;
        L.knee.rotation.x = (L.front ? -1 : 1) * Math.max(0, Math.cos(ph + off)) * amp * 0.8;
      });
      hips.position.y += Math.abs(Math.sin(ph * (fast ? 1 : 2))) * heightM * (fast ? 0.05 : 0.015);
      if (fast) body.rotation.x = Math.sin(ph) * 0.06;
      if (low) body.rotation.y = Math.sin(ph) * 0.12;
      if (slow) body.rotation.z = Math.sin(ph) * 0.04;
      if (trunk) trunk.forEach((g, i) => (g.rotation.z += Math.sin(ph + i * 0.5) * 0.08));
    }
    if (act === 'sneak') { hips.position.y -= lift * 0.2; neck.rotation.x += 0.3; }
    wag = Math.sin(ph) * 0.2;
  } else if (act === 'sit' || act === 'think') {
    const k = act === 'sit' ? env : 0;
    body.rotation.x = -0.5 * k; hips.position.y -= lift * 0.25 * k;
    legs.forEach((L) => { if (L.front) L.hip.rotation.x = 0.5 * k; else { L.hip.rotation.x = -0.9 * k; L.knee.rotation.x = 1.5 * k; } });
    neck.rotation.x += 0.45 * k;
    if (act === 'think') head.parent.rotation.z = 0.3 * env;
  } else if (act === 'sleep') {
    hips.position.y -= lift * 0.55 * env;
    legs.forEach((L) => { L.hip.rotation.x = (L.front ? -1.2 : 1.2) * env; });
    neck.rotation.x += 0.4 * env; head.parent.rotation.z = 0.2 * env;
    body.scale.y *= 1 + Math.sin(t * 1.5) * 0.03; blink = lerp(1, 0.12, env);
  } else if (HOPS.has(act)) {
    const { crouch, air } = hopCurve(u, act === 'cheer' || act === 'dance' ? 2 : 1);
    const h = (act === 'surprised' ? 0.25 : act === 'laugh' ? 0.06 : 0.4) * heightM * (slow ? 0.35 : 1);
    hips.position.y += air * h - crouch * lift * 0.12;
    legs.forEach((L) => { L.hip.rotation.x = (L.front ? -0.5 : 0.5) * air + (L.front ? 0.3 : -0.4) * crouch; L.knee.rotation.x = (L.front ? 0.2 : -0.6) * crouch; });
    body.rotation.x = -0.15 * air;
    if (trunk) trunk.forEach((g) => (g.rotation.x += -0.35 * air));
    if (act === 'laugh') { head.parent.rotation.x = Math.sin(t * 14) * 0.1 * env; blink = 0.3; }
    tailUp += 0.4 * air;
  } else if (act === 'eat') {
    neck.rotation.x += 0.7 * env; head.parent.rotation.x = (0.15 + Math.sin(t * 10) * 0.1) * env;
    if (trunk) trunk.forEach((g) => (g.rotation.x += -0.4 * env * Math.sin(t * 5)));
  } else if (act === 'angry') {
    body.scale.y *= 1 + 0.1 * env; neck.rotation.x += 0.3 * env; tailUp += 0.5;
    legs.forEach((L) => (L.knee.rotation.x = Math.sin(t * 12 + (L.front ? 0 : 2)) * 0.12 * env));
    hips.position.y += Math.abs(Math.sin(t * 12)) * 0.02 * env;
  } else if (act === 'cry') {
    neck.rotation.x += 0.5 * env; blink = 0.25; tailUp = 0;
  } else if (act === 'fall') {
    const k = EZ.io(clamp(u / 0.25)) * (1 - EZ.io(clamp((u - 0.75) / 0.25)));
    hips.rotation.z = 1.35 * k; hips.position.y -= lift * 0.35 * k;
    legs.forEach((L) => (L.hip.rotation.x = Math.sin(t * 18 + L.side) * 0.4 * k)); blink = lerp(1, 0.2, k);
  } else if (REACH.has(act)) {
    const L = legs[1];
    if (trunk) trunk.forEach((g, i) => (g.rotation.x += -(act === 'wave' ? 0.3 + Math.sin(tau * 8) * 0.25 : 0.25) * env * (i + 1) / 3));
    else { L.hip.rotation.x = -1.2 * env; L.knee.rotation.x = (act === 'wave' ? 0.6 + Math.sin(tau * 12) * 0.45 : 0.2) * env; }
    body.rotation.x = -0.12 * env;
    if (act === 'hug') { legs[0].hip.rotation.x = -1.0 * env; body.rotation.x = -0.3 * env; }
    if (act === 'pickup') { neck.rotation.x += 0.7 * env * Math.sin(u * Math.PI); L.hip.rotation.x = 0; }
  } else if (act === 'talk') {
    head.parent.rotation.x = Math.sin(t * 9) * 0.07;
    if (trunk) trunk.forEach((g, i) => (g.rotation.z += Math.sin(t * 4 + i) * 0.1));
  } else if (act === 'look') {
    head.parent.rotation.y = 0.5 * env;
  } else {
    head.parent.rotation.y = Math.sin(t * 0.6 + seed) * 0.25;
    if (trunk) trunk.forEach((g, i) => (g.rotation.z += Math.sin(t * 1.2 + i * 0.6) * 0.06));
  }
  for (const e of eyeGs) e.scale.y = blink;
  for (const [i, e] of ears.entries()) e.rotation.x = P.ears[0] === 'fan' ? Math.sin(t * 3 + i) * 0.15 : P.ears[0] === 'long' ? Math.sin(t * 2.5 + i) * 0.08 : 0;
  if (tail.length) {
    tail[0].rotation.x = P.tail[0] === 'stub' || P.tail[0] === 'puff' ? 0 : -0.4 - tailUp * 0.9;
    tail.forEach((g, i) => { if (i) g.rotation.x = P.tail[0] === 'curl' ? 0.5 : P.tail[0] === 'bushy' ? 0.35 : P.tail[0] === 'thick' ? 0.02 : 0.15 * tailUp; g.rotation.z = wag * (0.5 + i * 0.25); });
    if (P.tail[0] === 'thick') tail[0].rotation.x = -Math.PI / 2 - 0.05;
  }
}

// ---------------------------------------------------------------- 鳥
function buildBird(THREE, K, P) {
  const fur = K.C(P.fur), belly = K.C(P.belly), S = P.size;
  const root = new THREE.Group();
  const lift = P.leg + S * 0.85;
  const hips = K.G(root, 0, lift, 0), body = K.G(hips);
  if (P.upright) body.rotation.x = -1.1;
  // 直立的鳥（企鵝、貓頭鷹、鸚鵡）身體往後仰，原本的下方變成正面，肚子要畫在下方
  const col = (p) => (P.upright ? (p.y < -S * 0.15 && Math.abs(p.x) < S * 0.7 ? belly : fur) : p.z > S * 0.35 && p.y < S * 0.4 ? belly : fur);
  K.ball(1, col, body, [0, 0, 0], P.round ? [S, S, S] : [S * 0.85, S * 0.85, S * 1.25], { jit: 0.05 });
  // 尾巴
  const tailG = K.G(body, 0, S * 0.25, -S * 1.05);
  K.ball(1, P.tailPlume ?? fur, tailG, [0, S * 0.15, -S * 0.25], [S * 0.35, S * (P.tailPlume ? 0.9 : 0.2), S * 0.55], { detail: 0 });
  if (P.longTail) K.ball(1, P.longTail, tailG, [0, -S * 0.1, -S * 0.9], [S * 0.18, S * 0.08, S * 0.9], { detail: 0 });
  // 翅膀：肩膀為軸，往外拍
  const wings = [];
  for (const sx of [-1, 1]) {
    const w = K.G(body, sx * S * 0.75, S * 0.2, 0);
    K.ball(1, P.wingColor ?? fur.clone().multiplyScalar(0.9), w, [sx * S * 0.15, -S * 0.15, -S * 0.15], [S * 0.18, S * 0.55, S * 0.85], { detail: 1 });
    wings.push(w);
  }
  // 脖子、頭
  const nl = P.neck ?? 0.03;
  // 直立的鳥：身體往後仰 1.1 弧度，原本的前方（+Z）變成上方，脖子接在那裡
  const neck = P.upright ? K.G(body, 0, -S * 0.05, S * 0.95) : K.G(body, 0, S * 0.5, S * 0.9);
  if (P.upright) neck.rotation.x = 1.1;
  if (nl > 0.05) { let par = neck; for (let i = 0; i < 4; i++) { K.cyl(S * 0.22, S * 0.2, nl / 4, fur, par, [0, 0, 0]); const nx = K.G(par, 0, nl / 4, 0); nx.rotation.x = i < 2 ? -0.15 : 0.35; par = nx; } neck.userData.tip = par; }
  const hp = K.G(neck.userData.tip ?? neck, 0, nl > 0.05 ? 0 : S * 0.25, nl > 0.05 ? 0 : S * 0.1);
  const head = K.G(hp);
  const hr = S * (P.bigEyes ? 0.7 : P.round ? 0.7 : 0.55);
  K.ball(hr, P.bigEyes ? belly.clone().lerp(fur, 0.4) : fur, head, [0, 0, 0], [1, 0.95, 1]);
  const beak = K.G(head, 0, -hr * 0.1, hr * 0.85);
  if (P.flatBeak) K.ball(1, P.beak, beak, [0, 0, hr * 0.3], [hr * 0.4, hr * 0.12, hr * 0.5], { detail: 0 });
  else { const b = K.cone(hr * 0.25, hr * (nl > 0.3 ? 0.9 : 0.55), P.beak, beak, [0, 0, 0], { seg: 4 }); b.rotation.x = Math.PI / 2 + (nl > 0.3 ? 0.5 : 0); }
  if (P.comb) for (let i = 0; i < 3; i++) K.ball(hr * 0.22, P.comb, head, [0, hr * 0.95, hr * (0.3 - i * 0.3)], [0.6, 1, 1], { detail: 0 });
  if (P.tufts) for (const sx of [-1, 1]) K.cone(hr * 0.2, hr * 0.5, fur, head, [sx * hr * 0.6, hr * 0.7, 0]).rotation.z = -sx * 0.4;
  const eyeGs = eyes(THREE, K, head, hr * (P.bigEyes ? 0.38 : 0.6), hr * 0.2, hr * (P.bigEyes ? 0.85 : 0.65), hr * (P.bigEyes ? 0.24 : 0.16), { white: P.bigEyes ? '#fff4c8' : null });
  // 腳
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = K.G(hips, sx * S * 0.35, -S * 0.6, 0);
    K.cyl(Math.max(0.008, S * 0.06), Math.max(0.008, S * 0.05), P.leg + S * 0.25, P.legColor ?? P.beak, hip, [0, 0, 0], { down: true, seg: 4 });
    const foot = K.G(hip, 0, -(P.leg + S * 0.25), 0);
    if (P.webbed) K.ball(1, P.beak, foot, [0, 0, S * 0.15], [S * 0.22, S * 0.04, S * 0.3], { detail: 0 });
    else for (const a of [-0.5, 0, 0.5]) { const toe = K.cyl(0.006, 0.006, S * 0.25, P.legColor ?? P.beak, foot, [0, 0, 0], { seg: 3 }); toe.rotation.set(Math.PI / 2, 0, a); }
    legs.push({ hip, side: sx });
  }
  return { root, hips, body, neck, head, mouth: beak, wings, legs, tail: tailG, eyes: eyeGs, lift, P };
}

function poseBird(R, st, t, heightM, U, seed, flyer) {
  const { hips, body, head, wings, legs, tail, eyes: eyeGs, lift, P } = R;
  const act = st.act ?? 'idle', tau = st.tau ?? 0, dur = Math.max(0.3, st.dur ?? 1), u = clamp(tau / dur), env = envOf(act, tau, dur);
  hips.position.set(0, lift, 0); hips.rotation.set(0, 0, 0); head.rotation.set(0, 0, 0);
  let flap = 0.1 + Math.sin(t * 2) * 0.03, blink = (t * 0.33 + seed * 0.2) % 1 < 0.04 ? 0.15 : 1;
  legs.forEach((L) => (L.hip.rotation.x = 0));
  tail.rotation.x = Math.sin(t * 3) * 0.05;
  if (flyer) {
    // 會飛的：翅膀一直拍，身體上下浮動
    flap = 0.7 + Math.sin(t * 16) * 0.7;
    hips.position.y += Math.sin(t * 4 + seed) * heightM * 0.06;
    hips.rotation.x = MOVES.has(act) ? 0.2 : 0;
    legs.forEach((L) => (L.hip.rotation.x = 0.6));
  } else if (MOVES.has(act)) {
    const step = heightM * (FAST.has(act) ? 0.6 : 0.35);
    const ph = ((st.dist ?? 0) / U / step) * Math.PI * 2;
    if (P.webbed || P.upright) { hips.rotation.z = Math.sin(ph) * 0.18; legs.forEach((L) => (L.hip.rotation.x = Math.sin(ph + (L.side > 0 ? 0 : Math.PI)) * 0.4)); }
    else if (P.leg > 0.3) { legs.forEach((L) => (L.hip.rotation.x = Math.sin(ph + (L.side > 0 ? 0 : Math.PI)) * 0.5)); head.rotation.x = Math.sin(ph * 2) * 0.1; }
    else { hips.position.y += Math.abs(Math.sin(ph)) * heightM * 0.25; legs.forEach((L) => (L.hip.rotation.x = -Math.abs(Math.sin(ph)) * 0.6)); }
    head.rotation.x += Math.sin(ph * 2) * 0.12;
    if (FAST.has(act)) flap = 0.4 + Math.sin(t * 14) * 0.3;
  } else if (HOPS.has(act)) {
    const { crouch, air } = hopCurve(u, act === 'cheer' || act === 'dance' ? 2 : 1);
    hips.position.y += air * heightM * 0.35 - crouch * lift * 0.15;
    flap = 0.5 + Math.sin(t * 18) * 0.6 * Math.max(air, 0.3);
    if (act === 'laugh') blink = 0.3;
  } else if (act === 'eat' || act === 'pickup') {
    hips.rotation.x = 0.6 * env * (0.8 + Math.sin(t * 12) * 0.2);
  } else if (act === 'sleep') {
    hips.position.y -= lift * 0.4 * env; head.rotation.x = 0.4 * env; blink = lerp(1, 0.1, env);
  } else if (act === 'sit') {
    hips.position.y -= lift * 0.35 * env;
  } else if (act === 'fall') {
    const k = EZ.io(clamp(u / 0.25)) * (1 - EZ.io(clamp((u - 0.75) / 0.25)));
    hips.rotation.z = 1.4 * k; hips.position.y -= lift * 0.4 * k; flap = 0.9 * k;
  } else if (REACH.has(act) || act === 'angry') {
    flap = 0.5 + Math.sin(t * (act === 'angry' ? 20 : 10)) * 0.5 * env;
  } else if (act === 'talk') {
    head.rotation.x = Math.sin(t * 9) * 0.1;
  } else {
    head.rotation.y = Math.sin(t * 0.9 + seed) * 0.5 * (Math.sin(t * 0.4 + seed) > 0.3 ? 1 : 0.2);
  }
  wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * flap));
  for (const e of eyeGs) e.scale.y = blink;
}

// ---------------------------------------------------------------- 魚
function buildFish(THREE, K, P) {
  const fur = K.C(P.fur), belly = K.C(P.belly), L = P.len, T = P.tall;
  const root = new THREE.Group();
  const hips = K.G(root, 0, T, 0), body = K.G(hips);
  const col = (p) => (p.y < -T * 0.15 ? belly : P.pattern === 'bands' && Math.abs(Math.sin(p.z * 11)) > 0.85 ? K.C(P.dark) : fur);
  K.ball(1, col, body, [0, 0, 0], P.round ? [T, T, T] : [T * 0.55, T * 0.7, L * 0.6], { jit: 0.04 });
  if (P.quills) for (let i = 0; i < 30; i++) { const a = K.rnd() * 6.28, b = K.rnd() * 3.14; const v = new THREE.Vector3(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); const c = K.cone(0.015, 0.06, P.quills, body, v.clone().multiplyScalar(T * 0.95).toArray()); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); }
  // 尾鰭：可以左右擺的群組
  const tailG = K.G(body, 0, 0, -(P.round ? T : L * 0.55));
  const fin = K.ball(1, fur.clone().multiplyScalar(0.9), tailG, [0, 0, -L * 0.15], P.flukes ? [T * 0.7, 0.02, L * 0.15] : [0.02, T * 0.6, L * 0.17], { detail: 0 });
  fin.castShadow = true;
  if (P.bigFin) { const d = K.cone(T * 0.25, T * 0.9, fur, body, [0, T * 0.55, L * 0.05], { seg: 3 }); d.rotation.x = -0.4; d.scale.x = 0.25; }
  else K.ball(1, fur.clone().multiplyScalar(0.85), body, [0, T * 0.65, -L * 0.05], [0.02, T * 0.35, L * 0.22], { detail: 0 });
  const fins = [];
  for (const sx of [-1, 1]) { const f = K.G(body, sx * T * 0.5, -T * 0.2, L * 0.15); K.ball(1, fur.clone().multiplyScalar(0.85), f, [sx * T * 0.15, 0, -L * 0.05], [T * 0.25, 0.015, L * 0.1], { detail: 0 }); fins.push(f); }
  const head = K.G(body, 0, 0, P.round ? T * 0.6 : L * 0.45);
  if (P.beakNose) K.ball(1, fur, head, [0, -T * 0.15, L * 0.12], [T * 0.2, T * 0.15, L * 0.12], { detail: 0 });
  const eyeGs = eyes(THREE, K, head, T * 0.42, T * 0.1, -L * (P.round ? 0 : 0.05), Math.max(0.018, T * 0.1), { white: P.bigFin ? null : '#ffffff' });
  const mouth = K.G(head, 0, -T * 0.15, T * 0.2);
  return { root, hips, body, head, mouth, tail: tailG, fins, eyes: eyeGs, lift: T, P };
}

function poseFish(R, st, t, heightM, U, seed) {
  const { hips, body, tail, fins, eyes: eyeGs, lift } = R;
  const act = st.act ?? 'idle', tau = st.tau ?? 0, dur = Math.max(0.3, st.dur ?? 1), u = clamp(tau / dur);
  const moving = MOVES.has(act), sp = moving ? (FAST.has(act) ? 14 : 8) : 4;
  hips.position.set(0, lift + Math.sin(t * 1.8 + seed) * heightM * 0.08, 0); hips.rotation.set(0, 0, 0);
  body.rotation.y = Math.sin(t * sp) * 0.08;
  tail.rotation.y = Math.sin(t * sp - 0.8) * 0.5;
  fins.forEach((f, i) => (f.rotation.z = (i ? -1 : 1) * (0.3 + Math.sin(t * 6 + i) * 0.25)));
  if (HOPS.has(act)) { const { air } = hopCurve(u, act === 'cheer' || act === 'dance' ? 2 : 1); hips.position.y += air * heightM * 0.8; hips.rotation.x = -0.6 * Math.cos(Math.PI * clamp(u * 2)) * air; }
  if (act === 'fall' || act === 'sleep') hips.rotation.z = (act === 'fall' ? 1.5 : 0.6) * envOf(act, tau, dur);
  if (act === 'angry' || act === 'surprised') body.scale.setScalar(1 + 0.25 * envOf(act, tau, dur)); else body.scale.setScalar(1);
  const blink = act === 'sleep' ? 0.12 : (t * 0.3 + seed * 0.2) % 1 < 0.04 ? 0.15 : 1;
  for (const e of eyeGs) e.scale.y = blink;
}

// ---------------------------------------------------------------- 後腳站立（袋鼠、暴龍）
function buildBiped(THREE, K, P) {
  const fur = K.C(P.fur), belly = K.C(P.belly), S = P.size;
  const root = new THREE.Group();
  const lift = P.leg + S * 0.4;
  const hips = K.G(root, 0, lift, 0), body = K.G(hips);
  body.rotation.x = P.bigHead ? -0.25 : -0.85;
  K.ball(1, (p) => (p.z > S * 0.4 ? belly : P.spikes && p.y > S * 0.8 ? fur.clone().multiplyScalar(0.75) : fur), body, [0, S * 0.5, 0], [S * 0.8, S * 1.1, S * 1.0]);
  if (P.spikes) for (let i = 0; i < 6; i++) K.cone(S * 0.08, S * 0.2, fur.clone().multiplyScalar(0.7), body, [0, S * 1.45 - i * S * 0.1, -S * 0.3 - i * S * 0.12]);
  const neck = K.G(body, 0, S * 1.45, S * 0.25); neck.rotation.x = P.bigHead ? 0.25 : 0.85;
  const head = K.G(neck, 0, S * 0.2, P.bigHead ? S * 0.35 : 0);
  const hr = S * (P.bigHead ? 0.55 : 0.4);
  K.ball(1, fur, head, [0, 0, hr * 0.3], [hr, hr * 0.8, hr * (P.bigHead ? 1.6 : 1.3)]);
  if (P.bigHead) { const jaw = K.ball(1, belly, head, [0, -hr * 0.45, hr * 0.5], [hr * 0.85, hr * 0.25, hr * 1.3]); jaw.castShadow = true; for (let i = 0; i < 6; i++) K.cone(hr * 0.05, hr * 0.14, '#ffffff', head, [(i % 2 ? 1 : -1) * hr * 0.6, -hr * 0.3, hr * (1.4 - i * 0.12)]).rotation.x = Math.PI; }
  else K.ball(hr * 0.2, '#2a2228', head, [0, hr * 0.05, hr * 1.6]);
  const eyeGs = eyes(THREE, K, head, hr * 0.6, hr * 0.35, hr * 0.7, hr * 0.17);
  const ears = [];
  if (P.ears === 'long') for (const sx of [-1, 1]) { const e = K.G(head, sx * hr * 0.4, hr * 0.6, -hr * 0.1); K.ball(1, fur, e, [0, hr * 0.5, 0], [hr * 0.22, hr * 0.6, hr * 0.12]); e.rotation.z = -sx * 0.2; ears.push(e); }
  const arms = [];
  for (const sx of [-1, 1]) { const a = K.G(body, sx * S * 0.6, S * 0.95, S * 0.5); K.cyl(S * 0.09, S * 0.07, S * 0.5, fur, a, [0, 0, 0], { down: true }); a.rotation.x = -0.6; arms.push(a); }
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = K.G(hips, sx * S * 0.5, 0, 0);
    K.ball(1, fur, hip, [0, -P.leg * 0.2, 0], [S * 0.3, P.leg * 0.4, S * 0.45]);
    const knee = K.G(hip, 0, -P.leg * 0.5, -S * 0.1);
    K.cyl(S * 0.12, S * 0.1, P.leg * 0.5, fur, knee, [0, 0, 0], { down: true });
    K.ball(1, belly, knee, [0, -P.leg * 0.5, S * 0.3], [S * 0.16, S * 0.08, S * (P.ears ? 0.55 : 0.35)], { detail: 0 });
    legs.push({ hip, knee, side: sx });
  }
  const tail = [];
  let par = K.G(hips, 0, S * 0.1, -S * 0.6);
  for (let i = 0; i < 6; i++) { const r = S * 0.32 * (1 - i / 7); K.cyl(r, r * 0.85, P.tail / 6, fur, par, [0, 0, 0]); const nx = K.G(par, 0, P.tail / 6, 0); tail.push(par); par = nx; }
  return { root, hips, body, neck, neckBase: neck.rotation.x, head, mouth: K.G(head, 0, -hr * 0.4, hr * 1.4), arms, legs, tail, ears, eyes: eyeGs, lift, P, tailBase: -Math.PI / 2 + 0.15, tailCurve: 0.05 };
}

/** 袋鼠：上身前傾的西洋梨形身體、長耳朵、長臉、短手、粗大的後腿與長腳掌，粗尾巴拖在後面撐地 */
function buildKangaroo(THREE, K, P) {
  const fur = K.C(P.fur), belly = K.C(P.belly), S = P.size;
  const root = new THREE.Group();
  const lift = S * 0.17 + P.leg * 0.6;
  const hips = K.G(root, 0, lift, 0), body = K.G(hips);
  body.rotation.x = 0.28;
  const col = (p) => (p.z > S * 0.3 ? belly : fur);
  K.ball(1, col, body, [0, S * 0.45, 0], [S * 0.85, S * 1.0, S * 0.85]);
  K.ball(1, col, body, [0, S * 1.25, S * 0.08], [S * 0.58, S * 0.7, S * 0.58]);
  const neck = K.G(body, 0, S * 1.78, S * 0.12);
  const neckBase = -0.35; neck.rotation.x = neckBase;
  const head = K.G(neck, 0, S * 0.15, 0);
  K.ball(1, fur, head, [0, 0, 0], [S * 0.3, S * 0.28, S * 0.32]);
  K.ball(1, fur, head, [0, -S * 0.07, S * 0.32], [S * 0.17, S * 0.15, S * 0.28]);
  K.ball(S * 0.06, '#2a2228', head, [0, -S * 0.02, S * 0.58], [1.2, 0.8, 0.8], { jit: 0, detail: 0 });
  const eyeGs = eyes(THREE, K, head, S * 0.16, S * 0.06, S * 0.24, S * 0.05);
  const ears = [];
  for (const sx of [-1, 1]) { const e = K.G(head, sx * S * 0.13, S * 0.2, -S * 0.08); K.ball(1, fur, e, [0, S * 0.22, 0], [S * 0.08, S * 0.25, S * 0.05]); K.ball(1, '#e8b4a0', e, [0, S * 0.22, S * 0.03], [S * 0.045, S * 0.18, S * 0.02], { jit: 0 }); e.rotation.z = -sx * 0.22; ears.push(e); }
  const arms = [];
  for (const sx of [-1, 1]) { const a = K.G(body, sx * S * 0.33, S * 1.3, S * 0.38); K.cyl(S * 0.07, S * 0.055, S * 0.42, fur, a, [0, 0, 0], { down: true }); K.ball(S * 0.07, belly, a, [0, -S * 0.43, 0]); a.rotation.x = -0.6; arms.push(a); }
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = K.G(hips, sx * S * 0.45, S * 0.2, 0);
    K.ball(1, fur, hip, [0, -S * 0.05, S * 0.05], [S * 0.3, S * 0.5, S * 0.5]);
    const knee = K.G(hip, 0, -S * 0.3, -S * 0.05);
    const shin = K.cyl(S * 0.1, S * 0.07, P.leg * 0.6, fur, knee, [0, 0, 0], { down: true }); shin.rotation.x = -0.25;
    K.ball(1, belly.clone().lerp(fur, 0.5), knee, [0, -P.leg * 0.6 - S * 0.02, S * 0.28], [S * 0.13, S * 0.07, S * 0.55], { detail: 0 });
    legs.push({ hip, knee, side: sx });
  }
  const tail = [];
  let par = K.G(hips, 0, S * 0.2, -S * 0.65);
  for (let i = 0; i < 6; i++) { const r = S * 0.3 * (1 - i / 7.5); K.cyl(r, r * 0.85, P.tail / 6, fur, par, [0, 0, 0]); const nx = K.G(par, 0, P.tail / 6, 0); tail.push(par); par = nx; }
  return { root, hips, body, neck, neckBase, head, mouth: K.G(head, 0, -S * 0.12, S * 0.5), arms, legs, tail, ears, eyes: eyeGs, lift, P, tailBase: -Math.PI / 2 - 0.55, tailCurve: 0.1 };
}

function poseBiped(R, st, t, heightM, U, seed) {
  const { hips, body, neck, head, arms, legs, tail, eyes: eyeGs, lift, P } = R;
  const act = st.act ?? 'idle', tau = st.tau ?? 0, dur = Math.max(0.3, st.dur ?? 1), u = clamp(tau / dur), env = envOf(act, tau, dur);
  hips.position.set(0, lift, 0); hips.rotation.set(0, 0, 0); head.rotation.set(0, 0, 0); neck.rotation.x = R.neckBase;
  arms.forEach((a) => a.rotation.set(-0.6, 0, 0));
  legs.forEach((L) => { L.hip.rotation.set(0, 0, 0); L.knee.rotation.set(0, 0, 0); });
  arms.forEach((a) => (a.rotation.z = 0));
  let blink = (t * 0.3 + seed * 0.2) % 1 < 0.04 ? 0.15 : 1, tailLift = 0;
  if (MOVES.has(act)) {
    const step = heightM * (P.gait === 'hop' ? 1.2 : FAST.has(act) ? 1.0 : 0.6);
    const ph = ((st.dist ?? 0) / U / step) * Math.PI * 2;
    if (P.gait === 'hop') {
      const a = Math.abs(Math.sin(ph / 2));
      hips.position.y += a * heightM * 0.3; hips.rotation.x = 0.5 * a;
      legs.forEach((L) => { L.hip.rotation.x = -0.6 * a + 0.3; L.knee.rotation.x = 0.8 * (1 - a); });
    } else {
      legs.forEach((L) => { const s = Math.sin(ph + (L.side > 0 ? 0 : Math.PI)); L.hip.rotation.x = s * 0.5; L.knee.rotation.x = Math.max(0, -Math.cos(ph + (L.side > 0 ? 0 : Math.PI))) * 0.6; });
      hips.position.y += Math.abs(Math.sin(ph)) * heightM * 0.03; hips.rotation.z = Math.sin(ph) * 0.06;
      head.rotation.x = Math.sin(ph * 2) * 0.06;
    }
  } else if (HOPS.has(act)) {
    const { crouch, air } = hopCurve(u, act === 'cheer' || act === 'dance' ? 2 : 1);
    hips.position.y += air * heightM * (P.gait === 'hop' ? 0.45 : 0.15) - crouch * lift * 0.12;
    arms.forEach((a, i) => (a.rotation.z = (i ? -1 : 1) * 0.8 * air));
    if (act === 'laugh' || act === 'angry') head.rotation.x = -0.4 * env + Math.sin(t * 14) * 0.08;
  } else if (act === 'angry') {
    head.rotation.x = -0.5 * env + Math.sin(t * 16) * 0.05; tailLift = 0.25;
  } else if (act === 'sleep' || act === 'sit') {
    hips.position.y -= lift * 0.4 * env; legs.forEach((L) => { L.hip.rotation.x = -1 * env; L.knee.rotation.x = 1.6 * env; });
    if (act === 'sleep') { head.rotation.x = 0.4 * env; blink = lerp(1, 0.1, env); }
  } else if (act === 'fall') {
    const k = EZ.io(clamp(u / 0.25)) * (1 - EZ.io(clamp((u - 0.75) / 0.25)));
    hips.rotation.z = 1.3 * k; hips.position.y -= lift * 0.5 * k;
  } else if (REACH.has(act)) {
    arms[1].rotation.x = -0.6 - 1.2 * env; arms[1].rotation.z = act === 'wave' ? -Math.sin(tau * 12) * 0.4 * env : 0;
    if (act === 'hug') arms[0].rotation.x = -0.6 - 1.1 * env;
  } else if (act === 'eat' || act === 'pickup') {
    neck.rotation.x = R.neckBase + 0.5 * env;
  } else if (act === 'talk') {
    head.rotation.x = Math.sin(t * 9) * 0.07;
  } else {
    head.rotation.y = Math.sin(t * 0.6 + seed) * 0.3;
  }
  if (!REACH.has(act)) arms.forEach((a) => (a.rotation.x = -0.6 + Math.sin(t * 2) * 0.05));
  tail.forEach((g, i) => { g.rotation.x = i ? R.tailCurve : R.tailBase + tailLift; g.rotation.z = Math.sin(t * 1.5 + i * 0.5) * 0.04; });
  for (const e of eyeGs) e.scale.y = blink;
}

// ---------------------------------------------------------------- 螃蟹、蝸牛、蛇、章魚、蝴蝶
function buildSmall(THREE, K, P) {
  const fur = K.C(P.fur), root = new THREE.Group();
  const R = { root, P, parts: [] };
  if (P.plan === 'crab') {
    const hips = K.G(root, 0, 0.12, 0), body = K.G(hips);
    K.ball(1, fur, body, [0, 0, 0], [0.2, 0.08, 0.14]);
    R.eyes = [];
    for (const sx of [-1, 1]) { const st = K.G(body, sx * 0.05, 0.06, 0.1); K.cyl(0.008, 0.008, 0.07, fur, st, [0, 0, 0]); R.eyes.push(...eyes(THREE, K, st, 0, 0.08, 0, 0.018)); }
    R.legs = [];
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const l = K.G(body, sx * 0.17, -0.02, 0.05 - i * 0.06); K.cyl(0.012, 0.01, 0.14, fur, l, [0, 0, 0]); l.rotation.z = sx * 2.2; R.legs.push({ l, sx, i }); }
    R.claws = [];
    for (const sx of [-1, 1]) { const c = K.G(body, sx * 0.14, 0.02, 0.12); K.ball(1, fur, c, [sx * 0.05, 0.03, 0.06], [0.06, 0.045, 0.07]); R.claws.push(c); }
    Object.assign(R, { hips, body, head: body, mouth: R.claws[1] });
  } else if (P.plan === 'snail') {
    const hips = K.G(root), body = K.G(hips);
    K.ball(1, fur, body, [0, 0.05, 0.02], [0.08, 0.05, 0.24]);
    const shell = K.G(body, 0, 0.17, -0.05);
    for (let i = 0; i < 4; i++) K.ball(0.13 - i * 0.03, i % 2 ? K.C(P.shell).multiplyScalar(0.8) : P.shell, shell, [0, (i * 0.03), -i * 0.02], [0.75, 1, 1]);
    const head = K.G(body, 0, 0.08, 0.2);
    R.eyes = [];
    for (const sx of [-1, 1]) { const s = K.G(head, sx * 0.03, 0, 0); K.cyl(0.008, 0.008, 0.1, fur, s, [0, 0, 0]); s.rotation.z = -sx * 0.25; R.eyes.push(...eyes(THREE, K, s, 0, 0.11, 0, 0.016)); }
    Object.assign(R, { hips, body, head, mouth: head, shell });
  } else if (P.plan === 'snake') {
    const hips = K.G(root), segs = [];
    let par = K.G(hips, 0, 0.07, -0.45);
    for (let i = 0; i < 12; i++) { const r = 0.06 * (0.5 + Math.sin((i / 12) * Math.PI) * 0.6); K.ball(1, (p) => (Math.sin(i * 1.7) > 0.3 && p.y > 0 ? K.C(P.dark) : p.y < -r * 0.3 ? K.C(P.belly) : fur), par, [0, 0, 0.04], [r, r * 0.9, 0.06]); const nx = K.G(par, 0, 0, 0.08); segs.push(par); par = nx; }
    const head = K.G(par, 0, 0.02, 0.04);
    K.ball(1, fur, head, [0, 0, 0.03], [0.07, 0.05, 0.09]);
    R.eyes = eyes(THREE, K, head, 0.045, 0.03, 0.06, 0.016);
    const tongue = K.cone(0.008, 0.07, '#e0473c', head, [0, -0.01, 0.1]); tongue.rotation.x = Math.PI / 2;
    Object.assign(R, { hips, body: hips, head, mouth: head, segs, tongue });
  } else if (P.plan === 'octopus') {
    const hips = K.G(root, 0, 0.2, 0), body = K.G(hips);
    K.ball(1, fur, body, [0, 0.18, -0.03], [0.17, 0.2, 0.17]);
    R.eyes = eyes(THREE, K, body, 0.07, 0.12, 0.14, 0.028, { white: '#ffffff' });
    R.arms = [];
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; let par = K.G(body, Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1); par.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); const chain = []; for (let i = 0; i < 4; i++) { K.cyl(0.035 - i * 0.007, 0.03 - i * 0.007, 0.07, i % 2 ? P.belly : fur, par, [0, 0, 0], { down: true }); const nx = K.G(par, 0, -0.07, 0); chain.push(par); par = nx; } R.arms.push({ chain, a }); }
    Object.assign(R, { hips, body, head: body, mouth: K.G(body, 0, 0.05, 0.16) });
  } else {
    // 蝴蝶
    const hips = K.G(root, 0, 0.2, 0), body = K.G(hips);
    K.ball(1, fur, body, [0, 0, 0], [0.02, 0.02, 0.09]);
    const head = K.G(body, 0, 0.01, 0.1); K.ball(0.025, fur, head, [0, 0, 0]);
    for (const sx of [-1, 1]) { const an = K.cyl(0.003, 0.003, 0.06, fur, head, [sx * 0.01, 0.01, 0]); an.rotation.set(0.6, 0, -sx * 0.4); }
    R.eyes = [];
    R.wings = [];
    for (const sx of [-1, 1]) { const w = K.G(body, sx * 0.015, 0.01, 0); K.ball(1, (p) => (Math.hypot(p.x - sx * 0.08, p.z - 0.03) < 0.04 ? K.C(P.wing2) : K.C(P.wing)), w, [sx * 0.08, 0, 0.03], [0.08, 0.005, 0.07], { detail: 1, jit: 0 }); K.ball(1, P.wing, w, [sx * 0.06, 0, -0.05], [0.055, 0.005, 0.05], { detail: 1, jit: 0 }); R.wings.push(w); }
    Object.assign(R, { hips, body, head, mouth: head });
  }
  return R;
}

function poseSmall(R, st, t, heightM, U, seed) {
  const act = st.act ?? 'idle', moving = MOVES.has(act), P = R.P, tau = st.tau ?? 0, u = clamp(tau / Math.max(0.3, st.dur ?? 1));
  const ph = moving ? ((st.dist ?? 0) / U / 0.2) * Math.PI * 2 : t * 1.5;
  R.hips.rotation.set(0, 0, 0);
  const hop = HOPS.has(act) ? hopCurve(u, act === 'cheer' || act === 'dance' ? 2 : 1).air : 0;
  if (P.plan === 'crab') {
    R.hips.position.y = 0.12 + hop * 0.15;
    R.legs.forEach(({ l, sx, i }) => (l.rotation.x = Math.sin(ph * 2 + i * 2 + (sx > 0 ? 1 : 0)) * (moving ? 0.5 : 0.08)));
    R.claws.forEach((c, i) => (c.rotation.x = -0.3 - Math.abs(Math.sin(t * (REACH.has(act) || act === 'angry' ? 10 : 2) + i)) * 0.5));
  } else if (P.plan === 'snail') {
    R.body.scale.z = 1 + (moving ? Math.sin(ph) * 0.12 : 0);
    R.hips.position.y = hop * 0.1;
    R.shell.rotation.z = Math.sin(t) * 0.05;
  } else if (P.plan === 'snake') {
    const k = moving ? 0.45 : 0.18;
    R.segs.forEach((g, i) => (g.rotation.y = Math.sin(ph * (moving ? 1 : 0.5) - i * 0.7) * k));
    R.hips.position.y = hop * 0.25;
    R.tongue.scale.setScalar((t * 0.8 + seed) % 1 < 0.15 ? 1 : 0.01);
  } else if (P.plan === 'octopus') {
    R.hips.position.y = 0.22 + Math.sin(t * 2) * 0.03 + hop * 0.3;
    R.arms.forEach(({ chain, a }, k) => chain.forEach((g, i) => (g.rotation.x = (i ? 1 : 0) * Math.sin(t * (moving ? 6 : 2.5) + k + i * 0.8) * 0.35)));
  } else {
    R.hips.position.y = 0.2 + Math.sin(t * 3 + seed) * 0.05 + hop * 0.2;
    R.wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * Math.sin(t * 22) * 0.9));
    R.hips.rotation.x = moving ? 0.2 : 0;
  }
  if (act === 'fall') R.hips.rotation.z = 1.4 * envOf(act, tau, st.dur ?? 1);
  const blink = act === 'sleep' ? 0.12 : (t * 0.3 + seed * 0.2) % 1 < 0.04 ? 0.15 : 1;
  for (const e of R.eyes ?? []) e.scale.y = blink;
}

// ---------------------------------------------------------------- 組裝
/** 會飛的 critter（貓頭鷹、鸚鵡、蝴蝶）飛在空中；這個高度另外由 render3d 依劇本的 lift 決定 */
const FLYERS = new Set(['owl', 'parrot', 'butterfly']);

export function makeBeast(THREE, id, seed = 1, color = null) {
  const P = { ...BEASTS[id] };
  const K = kit(THREE, seed + id.length * 7);
  const R = P.plan === 'quad' ? buildQuad(THREE, K, P, seed) : P.plan === 'bird' ? buildBird(THREE, K, P) : P.plan === 'fish' ? buildFish(THREE, K, P) : P.plan === 'biped' ? (id === 'kangaroo' ? buildKangaroo(THREE, K, P) : buildBiped(THREE, K, P)) : buildSmall(THREE, K, P);
  R.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  R.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(R.root);
  const unit = 1 / Math.max(0.05, box.max.y - Math.min(0, box.min.y));
  const fly = FLYERS.has(id);
  const pose = (st, t, heightM, U) => {
    if (P.plan === 'quad') poseQuad(R, st, t, heightM, U, seed);
    else if (P.plan === 'bird') poseBird(R, st, t, heightM, U, seed, fly);
    else if (P.plan === 'fish') poseFish(R, st, t, heightM, U, seed);
    else if (P.plan === 'biped') poseBiped(R, st, t, heightM, U, seed);
    else poseSmall(R, st, t, heightM, U, seed);
  };
  return { root: R.root, unit, pose, table: TABLE, bones: { Head: R.head, FistR: R.mouth }, h: P.h, plan: P.plan, ...(P.plan === 'quad' ? { quad: { legs: R.legs, tail: R.tail, nod: [R.neck, R.head.parent] } } : {}) };
}
