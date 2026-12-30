// 衣服圖案（looks.js 的 PATTERNS）：2D 和 3D 共用同一份圖樣，畫在小畫布上。
// - 滿版（條紋、格紋、圓點…）：一塊可以無縫重複的方形，2D 用 createPattern 填、3D 當重複貼圖。
// - 胸前（星星、愛心…）：一個置中的圖。
// 2D 只畫圖案本身（底色透明，衣服原本的明暗留著）；3D 的貼圖連底色一起畫（底色就是衣服主色）。
import { PATTERNS, printOf } from './looks.js';
import { shade } from './core.js';

const SIZE = 128, cache = new Map(), TAU = Math.PI * 2;
export const isEmblem = (kind) => PATTERNS[kind]?.[1] === 'chest';

const canvasOf = (n) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : typeof document !== 'undefined' && document.createElement ? Object.assign(document.createElement('canvas'), { width: n, height: n }) : null);
const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
/** 靠近邊緣的圖形在對邊也畫一次，重複時才接得起來 */
const wrap = (x, y, r, fn) => { for (const dx of [-SIZE, 0, SIZE]) for (const dy of [-SIZE, 0, SIZE]) if (x + dx > -r && x + dx < SIZE + r && y + dy > -r && y + dy < SIZE + r) fn(x + dx, y + dy); };
const flower = (g, x, y, r, col, mid) => { g.fillStyle = col; for (let i = 0; i < 5; i++) dot(g, x + Math.cos((i / 5) * TAU) * r * 0.62, y + Math.sin((i / 5) * TAU) * r * 0.62, r * 0.46); g.fillStyle = mid; dot(g, x, y, r * 0.34); };

const DRAW = {
  stripes(g) { g.fillRect(0, 0, SIZE, SIZE * 0.25); g.fillRect(0, SIZE * 0.5, SIZE, SIZE * 0.25); },
  pinstripe(g) { for (let i = 0; i < 4; i++) g.fillRect((i + 0.4) * SIZE / 4, 0, SIZE * 0.07, SIZE); },
  plaid(g) {
    g.globalAlpha = 0.5; g.fillRect(0, SIZE * 0.1, SIZE, SIZE * 0.36); g.fillRect(SIZE * 0.1, 0, SIZE * 0.36, SIZE);
    g.globalAlpha = 0.9; g.fillRect(0, SIZE * 0.7, SIZE, SIZE * 0.06); g.fillRect(SIZE * 0.7, 0, SIZE * 0.06, SIZE);
  },
  dots(g) { for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]]) dot(g, x * SIZE, y * SIZE, SIZE * 0.15); },
  floral(g, col) {
    for (const [x, y, r] of [[0.25, 0.27, 0.19], [0.76, 0.7, 0.21]]) wrap(x * SIZE, y * SIZE, r * SIZE, (a, b) => flower(g, a, b, r * SIZE, col, '#f7d060'));
    g.fillStyle = '#5f9a55'; for (const [x, y] of [[0.72, 0.2], [0.24, 0.76]]) { g.beginPath(); g.ellipse(x * SIZE, y * SIZE, SIZE * 0.1, SIZE * 0.045, 0.7, 0, TAU); g.fill(); }
  },
  camo(g, col) {
    const blobs = [[0.2, 0.2, 0.17], [0.36, 0.28, 0.13], [0.75, 0.42, 0.18], [0.92, 0.5, 0.12], [0.35, 0.78, 0.18], [0.2, 0.7, 0.11], [0.85, 0.9, 0.13]];
    blobs.forEach(([x, y, r], i) => { g.fillStyle = i % 4 < 2 ? col : shade(col, -0.35); wrap(x * SIZE, y * SIZE, r * SIZE * 1.4, (a, b) => { g.beginPath(); g.ellipse(a, b, r * SIZE * 1.3, r * SIZE * 0.75, i * 0.9, 0, TAU); g.fill(); }); });
  },
  star(g) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 23 : 56; g.lineTo(64 + Math.cos(a) * r, 68 + Math.sin(a) * r); } g.closePath(); g.fill(); },
  heart(g) { g.beginPath(); g.moveTo(64, 114); g.bezierCurveTo(-14, 62, 22, 2, 64, 38); g.bezierCurveTo(106, 2, 142, 62, 64, 114); g.fill(); },
  bolt(g) { g.beginPath(); for (const [x, y] of [[76, 8], [26, 72], [58, 72], [48, 120], [102, 50], [68, 50]]) g.lineTo(x, y); g.closePath(); g.fill(); },
  smile(g, col, ink) { dot(g, 64, 64, 54); g.fillStyle = ink; dot(g, 46, 50, 7); dot(g, 82, 50, 7); g.strokeStyle = ink; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.arc(64, 62, 30, 0.45, Math.PI - 0.45); g.stroke(); },
  flower(g, col) { flower(g, 64, 64, 56, col, '#f7d060'); },
  badge(g, col, ink) { dot(g, 64, 64, 56); g.strokeStyle = ink; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 42, 0, TAU); g.stroke(); g.fillStyle = ink; g.fillRect(38, 55, 52, 18); },
};

/** 圖樣的小畫布；base 不給就是透明底。沒有畫布可用（測試環境）時回 null */
export function printTile(kind, color, base = null) {
  const k = `${kind}|${color}|${base}`;
  if (cache.has(k)) return cache.get(k);
  const c = DRAW[kind] ? canvasOf(SIZE) : null, g = c?.getContext('2d') ?? null;
  if (g) {
    if (base) { g.fillStyle = base; g.fillRect(0, 0, SIZE, SIZE); }
    g.fillStyle = color;
    DRAW[kind](g, color, base ?? shade(color, -0.6));
  }
  if (cache.size > 200) cache.clear(); // 調色盤拖來拖去會產生很多顏色
  cache.set(k, g ? c : null);
  return cache.get(k);
}

/**
 * 2D：把圖案印在一塊衣服上。P 是衣服的外形（畫面座標）；o、ex、ey 是圖案座標的原點與兩個方向各一單位的位置（畫面座標），
 * 所以衣服傾斜、鏡射、擠壓時圖案跟著變；size 是一塊圖樣（或胸前圖）的邊長。胸前的圖以 o 為中心。
 */
export function print2d(ctx, look, P, o, ex, ey, size) {
  const pr = printOf(look), tile = pr && printTile(pr.kind, pr.color);
  if (!tile || ![...o, ...ex, ...ey].every(Number.isFinite)) return;
  ctx.save();
  ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.clip();
  ctx.transform(ex[0] - o[0], ex[1] - o[1], ey[0] - o[0], ey[1] - o[1], o[0], o[1]);
  const k = size / SIZE; ctx.scale(k, k);
  if (isEmblem(pr.kind)) ctx.drawImage(tile, -SIZE / 2, -SIZE / 2);
  else { ctx.globalAlpha *= 0.92; ctx.fillStyle = ctx.createPattern(tile, 'repeat'); ctx.fillRect(-SIZE * 12, -SIZE * 12, SIZE * 24, SIZE * 24); }
  ctx.restore();
}

/* ---------------- 3D ---------------- */

const texture = (THREE, look) => {
  const { kind, color } = printOf(look), c = printTile(kind, color, look.main);
  if (!c) return null;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.wrapS = t.wrapT = isEmblem(kind) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  return t;
};

/**
 * 3D：把圖案印在衣服網格上（模型沒有貼圖座標，這裡依綁定姿勢的位置算）。
 * 每個三角形依朝向從正面、側面或上面投影；袖子改用手臂的方向當上下，條紋才會繞著手臂。
 * @param names 要印的材質名稱；skirt 是程式做的裙子（和上衣同色時一起印），可以沒有
 */
export function print3d(THREE, root, bones, H, look, names, skirt = null) {
  const pr = printOf(look);
  if (!pr || (!names.length && !skirt)) return;
  const map = texture(THREE, look);
  if (!map) return;
  root.updateMatrixWorld(true);
  const chest = isEmblem(pr.kind), size = H * (chest ? 0.125 : 0.1);
  const V = () => new THREE.Vector3(), at = (n) => bones[n]?.getWorldPosition(V());
  const sL = at('UpperArmL'), sR = at('UpperArmR');
  if (!sL || !sR) return;
  const mid = sL.clone().add(sR).multiplyScalar(0.5); mid.y -= H * 0.075; // 胸口
  // 每段手臂的方向與垂直它的兩個方向
  const arms = {};
  for (const sd of ['L', 'R']) {
    const sh = at('UpperArm' + sd), el = at('LowerArm' + sd);
    if (!el) continue;
    const d = el.clone().sub(sh).normalize(), e1 = V().crossVectors(d, new THREE.Vector3(0, 0, 1)).normalize();
    arms[sd] = { o: sh, d, e1, e2: V().crossVectors(d, e1) };
  }
  const dress = (m) => { const c = m.clone(); c.map = map; c.color.set('#ffffff'); return c; };
  root.traverse((o) => {
    if (!o.isSkinnedMesh || Array.isArray(o.material) || !names.includes(o.material?.name)) return;
    const g = (o.geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    const n = g.attributes.position.count, uv = new Float32Array(n * 2), si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const p = [V(), V(), V()], a = V(), b = V(), q = V();
    const armOf = (i) => { let w = { L: 0, R: 0 }; for (let k = 0; k < 4; k++) { const m = /^(?:UpperArm|LowerArm|Fist|Hand|Wrist).*([LR])$/.exec(o.skeleton.bones[si.getComponent(i, k)]?.name ?? ''); if (m) w[m[1]] += sw.getComponent(i, k); } return w.L > 0.5 ? 'L' : w.R > 0.5 ? 'R' : null; };
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) { o.getVertexPosition(i + k, p[k]); o.localToWorld(p[k]); }
      const nor = a.subVectors(p[1], p[0]).cross(b.subVectors(p[2], p[0])).normalize();
      const sides = [0, 1, 2].map((k) => armOf(i + k)), arm = arms[sides.find((s) => s && sides.filter((x) => x === s).length > 1)];
      for (let k = 0; k < 3; k++) {
        let u, v;
        if (chest) {
          // 胸前的圖：只印在正面的三角形上，其他的都取貼圖角落（底色）
          const on = !arm && nor.z > 0.2;
          u = on ? (p[k].x - mid.x) / size + 0.5 : 0; v = on ? (p[k].y - mid.y) / size + 0.5 : 0;
        } else if (arm) {
          q.subVectors(p[k], arm.o); v = -q.dot(arm.d) / size;
          u = q.dot(Math.abs(nor.dot(arm.e1)) > Math.abs(nor.dot(arm.e2)) ? arm.e2 : arm.e1) / size;
        } else {
          const ax = Math.abs(nor.x), ay = Math.abs(nor.y), az = Math.abs(nor.z);
          u = (ax > az && ax > ay ? p[k].z - mid.z : p[k].x - mid.x) / size;
          v = (ay > 0.85 ? p[k].z - mid.z : p[k].y - mid.y) / size;
        }
        uv[(i + k) * 2] = u; uv[(i + k) * 2 + 1] = v;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    o.material = dress(o.material);
  });
  if (skirt && !chest) { // 裙子：繞一圈剛好整數塊，接縫才對得起來
    const uv = skirt.mesh.geometry.attributes.uv, around = Math.max(3, Math.round((Math.PI * (skirt.rx + skirt.rz) * (1 + skirt.flare) / 2) / size)), down = skirt.len / size;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, (uv.getY(i) - 1) * down);
    skirt.mesh.material = dress(skirt.mesh.material);
  }
}
