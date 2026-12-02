// Microsoft Fluent Emoji（MIT，vendor/fluent/License.txt、vendor/fluent3d/License.txt）：插畫角色風（平面版）與 3D 黏土風（立體版）的道具、客廳家具、城市建築。
// SVG 先點陣化成固定大小的 canvas（道具 256、場景 512），再依調色（晚上、黃昏、雨天）各做一份快取：
// 每次畫都套 ctx.filter 或重畫 SVG 都很慢。
const PROPS = ['volleyball', 'fish', 'bone', 'wrapped-gift', 'birthday-cake', 'tulip', 'balloon', 'star', 'red-heart', 'closed-book',
  'red-apple', 'soft-ice-cream', 'umbrella'];
const SCENE = ['couch-and-lamp', 'framed-picture', 'potted-plant', 'office-building', 'department-store', 'convenience-store', 'hotel',
  'hospital', 'school', 'post-office', 'bank', 'house', 'classical-building', 'church'];

import { hash } from './core.js';

// 兩套圖：flat 平面版（SVG，插畫角色風）、3d 立體版（256×256 PNG，3D 黏土風，vendor/fluent3d/）
const SETS = {
  flat: { src: (n) => `../../vendor/fluent/${n}.svg`, art: {}, started: null },
  '3d': { src: (n) => `../../vendor/fluent3d/${n}.png`, art: {}, started: null },
};
const cache = new Map();

function raster(set, name, size) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = size / Math.max(img.naturalWidth || size, img.naturalHeight || size);
      const c = document.createElement('canvas');
      c.width = Math.round((img.naturalWidth || size) * k); c.height = Math.round((img.naturalHeight || size) * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      SETS[set].art[name] = c;
      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = new URL(SETS[set].src(name), import.meta.url).href;
  });
}

export function loadFluent(set = 'flat') {
  const S = SETS[set];
  if (S.started) return S.started;
  if (typeof Image === 'undefined') return (S.started = Promise.resolve(false));
  const big = set === 'flat' ? 512 : 256; // PNG 原本就是 256，不放大
  return (S.started = Promise.all([...PROPS.map((n) => raster(set, n, 256)), ...SCENE.map((n) => raster(set, n, big))]).then((r) => r.every(Boolean)));
}

/** 圖片；mirror 左右翻轉，tone 是 CSS filter（調色後快取）。還沒載入時回傳 null */
export function fluentArt(name, tone = '', mirror = false, set = 'flat') {
  const img = SETS[set].art[name];
  if (!img) return null;
  if (!tone && !mirror) return img;
  const k = set + '|' + name + '|' + tone + '|' + (mirror ? 1 : 0);
  if (!cache.has(k)) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    if (mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
    if (tone) g.filter = tone;
    g.drawImage(img, 0, 0);
    cache.set(k, c);
  }
  return cache.get(k);
}

// ---------------------------------------------------------------- 晚上的窗戶亮燈
// 各建築圖裡窗戶的顏色（Fluent 的玻璃多半是淺藍色）；銀行、博物館的圖沒有窗戶
const WINDOW_COLORS = {
  'office-building': ['#83cbff'], 'convenience-store': ['#83cbff'], hotel: ['#83cbff'], school: ['#83cbff'], 'department-store': ['#50e2ff', '#3f5fff'],
  house: ['#83cbff'], hospital: ['#83cbff', '#bb1d80'], 'post-office': ['#83cbff'], church: ['#00a6ed'],
};
// 圖上沒畫窗戶的牆面，晚上補畫的窗戶（圖示原本的 32×32 座標：x, y, 寬, 高）：醫院的灰色高樓
const EXTRA_WINDOWS = {
  hospital: [[18.6, 4.4], [21.4, 4.4], [18.6, 7.4], [21.4, 7.4], [6, 13.8], [6, 17.4], [6, 21], [6, 24.6],
    ...[6, 9.2, 12.4, 15.6, 18.6, 21.4].flatMap((x) => [[x, 10.6]]), [21.4, 13.8]].map(([x, y]) => [x, y, 1.9, 2.2]),
};
const LIT = [255, 214, 120], DARK = [52, 62, 102];

/**
 * 晚上的建築：先整張調暗（tone），再把窗戶一扇一扇找出來（同色相連的區塊），
 * 依建築名稱固定挑大約六成亮燈（暖黃色加光暈）、其餘是暗藍色。結果快取，每格只是貼圖。
 */
function litVersion(name, tone, set) {
  const cols = WINDOW_COLORS[name];
  let img = SETS[set].art[name];
  if (EXTRA_WINDOWS[name]) {
    const a = document.createElement('canvas'); a.width = img.width; a.height = img.height;
    const ag = a.getContext('2d'), k = img.width / 32;
    ag.drawImage(img, 0, 0);
    ag.fillStyle = cols[0];
    for (const [x, y, w, h] of EXTRA_WINDOWS[name]) { ag.beginPath(); ag.roundRect(x * k, y * k, w * k, h * k, 0.3 * k); ag.fill(); }
    img = a;
  }
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  if (tone) g.filter = tone;
  g.drawImage(img, 0, 0);
  g.filter = 'none';
  if (!cols) return c;
  const W = c.width, H = c.height;
  const src = img.getContext('2d').getImageData(0, 0, W, H).data;
  const out = g.getImageData(0, 0, W, H), px = out.data;
  const rgb = cols.map((h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; });
  const isWin = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (src[i * 4 + 3] < 40) continue;
    // 3D 版的玻璃是漸層，改用「明顯偏藍」判斷
    if (set === '3d') { const r = src[i * 4], gg = src[i * 4 + 1], b = src[i * 4 + 2]; if (b > 140 && b > r + 45 && b > gg + 10) isWin[i] = 1; continue; }
    for (const [r, gg, b] of rgb) if (Math.abs(src[i * 4] - r) + Math.abs(src[i * 4 + 1] - gg) + Math.abs(src[i * 4 + 2] - b) < 60) { isWin[i] = 1; break; }
  }
  // 同色相連的區塊＝一扇窗；依名稱與編號固定決定亮不亮
  const glow = document.createElement('canvas'); glow.width = W; glow.height = H;
  const gg2 = glow.getContext('2d'), gd = gg2.createImageData(W, H);
  const seen = new Uint8Array(W * H), stack = [];
  let id = 0;
  for (let s = 0; s < W * H; s++) {
    if (!isWin[s] || seen[s]) continue;
    const on = hash(name, String(id++)) % 10 < 6, col = on ? LIT : DARK;
    stack.push(s); seen[s] = 1;
    while (stack.length) {
      const i = stack.pop(), x = i % W;
      const a = src[i * 4 + 3] / 255;
      px[i * 4] = col[0]; px[i * 4 + 1] = col[1]; px[i * 4 + 2] = col[2]; px[i * 4 + 3] = Math.round(255 * a);
      if (on) { gd.data[i * 4] = LIT[0]; gd.data[i * 4 + 1] = LIT[1]; gd.data[i * 4 + 2] = LIT[2]; gd.data[i * 4 + 3] = Math.round(255 * a); }
      for (const j of [i - 1, i + 1, i - W, i + W]) {
        if (j < 0 || j >= W * H || seen[j] || !isWin[j]) continue;
        if ((j === i - 1 && x === 0) || (j === i + 1 && x === W - 1)) continue;
        seen[j] = 1; stack.push(j);
      }
    }
  }
  g.putImageData(out, 0, 0);
  // 光暈：亮的窗戶模糊後疊上去（只做一次，之後走快取）
  gg2.putImageData(gd, 0, 0);
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.8; g.filter = `blur(${Math.round(W / 60)}px)`; g.drawImage(glow, 0, 0); g.restore();
  return c;
}

/** 晚上亮燈的建築圖（窗戶亮燈、整張調暗）；還沒載入時回傳 null */
export function fluentLit(name, tone = '', set = 'flat') {
  if (!SETS[set].art[name]) return null;
  const k = set + '|' + name + '|lit|' + tone;
  if (!cache.has(k)) cache.set(k, litVersion(name, tone, set));
  return cache.get(k);
}

/** 道具種類 → 圖片名稱（雪球維持程式畫） */
export const PROP_ART = {
  ball: 'volleyball', fish: 'fish', bone: 'bone', gift: 'wrapped-gift', cake: 'birthday-cake', flower: 'tulip', balloon: 'balloon',
  star: 'star', heart: 'red-heart', book: 'closed-book', apple: 'red-apple', icecream: 'soft-ice-cream', umbrella: 'umbrella',
};
export const isFluentScene = (name) => SCENE.includes(name);
