// 立體的球與飛盤（程式產生，不用外部模型）：足球、籃球、排球、彩色球、飛盤。
// 球的花紋畫在等距長方投影的貼圖上（和 THREE.SphereGeometry 的 UV 對齊），1 單位 ＝ 半徑。
// anim3d（three3d.js）和 3D 電影風、真實 3D（render3d.js）共用

/** 做成 3D 的球類道具 */
export const BALLS3D = new Set(['soccer', 'basketball', 'volleyball', 'ball', 'frisbee']);

const PHI = (1 + Math.sqrt(5)) / 2;
const norm = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
// 足球：截角二十面體。12 個黑色五邊形在正二十面體的頂點方向，20 個白色六邊形在正十二面體的頂點方向；
// 球面上離哪個中心最近就屬於哪一塊，兩塊的交界就是縫線
const ICO = [[0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI], [1, PHI, 0], [-1, PHI, 0], [1, -PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [-PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, -1]].map(norm);
const DOD = [];
for (const a of [1, -1]) for (const b of [1, -1]) for (const c of [1, -1]) DOD.push(norm([a, b, c]));
for (const a of [1, -1]) for (const b of [1, -1]) DOD.push(norm([0, a / PHI, b * PHI]), norm([a / PHI, b * PHI, 0]), norm([a * PHI, 0, b / PHI]));
const CENTERS = [...ICO.map((v) => [v, 1]), ...DOD.map((v) => [v, 0])];

const BALL_COLORS = {
  soccer: ['#f7f7f4', '#26242a', '#9a9a9a'],
  basketball: ['#e8792b', '#2b2220'],
  volleyball: ['#f7f5ee', '#f2c230', '#2f6fd0', '#8a8a8a'],
};
const BEACH = ['#e0473c', '#ffffff', '#f2c230', '#ffffff', '#3b8fe0', '#ffffff'];

/**
 * 球面上方向 d（單位向量，+y 朝上）的花紋：回傳顏色的索引（0 底色）。
 * 足球：0 白、1 黑、2 縫線；籃球：0 橘、1 黑線；排球：0 白、1 黃、2 藍、3 縫線；彩色球：6 片瓜瓣、兩極白色圓蓋
 */
export function ballPattern(kind, d) {
  const [x, y, z] = d;
  if (kind === 'soccer') {
    let b1 = -2, b2 = -2, pent = 0;
    for (const [c, p] of CENTERS) {
      const dot = c[0] * x + c[1] * y + c[2] * z;
      if (dot > b1) { b2 = b1; b1 = dot; pent = p; } else if (dot > b2) b2 = dot;
    }
    return b1 - b2 < 0.012 ? 2 : pent;
  }
  if (kind === 'basketball') {
    // 兩條互相垂直的大圓，加上兩條彎曲的側線
    const w = 0.035;
    if (Math.abs(y) < w || Math.abs(x) < w) return 1;
    if (Math.abs(Math.abs(z) - 0.72 - 0.22 * y * y) < w * 0.9) return 1;
    return 0;
  }
  if (kind === 'volleyball') {
    // 像立方體的 6 面：每面 3 條平行的長條，相鄰兩面的條紋方向垂直
    const ax = [Math.abs(x), Math.abs(y), Math.abs(z)], m = ax.indexOf(Math.max(...ax));
    const along = m === 0 ? (x > 0 ? y : z) : m === 1 ? (y > 0 ? z : x) : (z > 0 ? x : y);
    const u = along / ax[m];
    if (Math.abs(Math.abs(u) - 0.36) < 0.035) return 3;
    return Math.abs(u) < 0.36 ? [1, 2, 0][m] : [0, 1, 2][m];
  }
  // 彩色球：瓜瓣
  if (Math.abs(y) > 0.9) return 1;
  const a = Math.atan2(z, x) + Math.PI;
  return Math.min(5, Math.floor((a / (2 * Math.PI)) * 6));
}

const texCache = new Map();
/** 花紋貼圖（等距長方投影，對齊 SphereGeometry 的 UV） */
function ballTexture(THREE, kind, color) {
  const key = kind + '|' + (color ?? '');
  if (texCache.has(key)) return texCache.get(key);
  const W = 512, Hh = 256, cv = document.createElement('canvas');
  cv.width = W; cv.height = Hh;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(W, Hh);
  let pal = kind === 'ball' ? [...BEACH] : [...BALL_COLORS[kind]];
  if (color && (kind === 'ball' || kind === 'basketball')) pal[0] = color;
  const rgb = pal.map((c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; });
  for (let j = 0; j < Hh; j++) {
    const th = (Math.PI * (j + 0.5)) / Hh, st = Math.sin(th), ct = Math.cos(th);
    for (let i = 0; i < W; i++) {
      const ph = (2 * Math.PI * (i + 0.5)) / W;
      const c = rgb[ballPattern(kind, [-Math.cos(ph) * st, ct, Math.sin(ph) * st])], o = (j * W + i) * 4;
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

/**
 * 做一顆球或一個飛盤（THREE.Group）。球：半徑 1、中心在原點。
 * 飛盤：半徑 1 的圓盤，中心在原點、正面朝 +y
 */
export function makeBall3d(THREE, kind, color) {
  const g = new THREE.Group();
  if (kind === 'frisbee') {
    const mat = new THREE.MeshStandardMaterial({ color: color ?? '#ef6a3a', roughness: 0.45 });
    // 側面輪廓：中間微微隆起，外緣往下捲成一圈邊
    const pts = [[0, 0.12], [0.55, 0.1], [0.88, 0.05], [1, -0.02], [0.99, -0.1], [0.93, -0.12], [0.9, -0.04], [0.55, 0.02], [0, 0.04]].map(([r, h]) => new THREE.Vector2(r, h));
    const disc = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), mat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 6, 40), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.115;
    g.add(disc, ring);
    return g;
  }
  const mat = new THREE.MeshStandardMaterial({ map: ballTexture(THREE, kind, color), roughness: kind === 'basketball' ? 0.75 : 0.45 });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), mat));
  return g;
}

/** 2D 圖裡球的半徑（像素，s = 1）與中心相對手／地面位置的偏移：和 things.js 的 ART_BOX（高 50、置中、往上 2）對齊 */
export const BALL_R = 23, BALL_DY = -2;
/** 飛盤：2D 圖高 50、底部在 y + 4 */
export const DISC_R = 24, DISC_DY = -18;
/** 飛盤的傾斜（看得到上面）與水平轉動 */
export const DISC_TILT = 0.38;
