// Open Peeps（Pablo Stanley，CC0，vendor/openpeeps/License.txt）的頭與臉：手繪繪本風的人物用。
// 身體仍是程式畫的骨架，只把頭換成 Open Peeps 的手繪頭（頭髮＋臉型），臉依表情換圖，
// 說話時在「閉嘴」與「張嘴」兩張臉之間切換，嘴巴就會動。
// 頭的圖是面向右的四分之三側臉；面向左時鏡射。膚色換成和身體、手一樣的顏色。
import { hash } from './core.js';

const HEADS = {
  buzz: ['shaved-2', 'flat-top'],
  short: ['short-1', 'short-2', 'short-3', 'short-4', 'short-5', 'pomp', 'flat-top', 'shaved-2'],
  spiky: ['twists', 'twists-2', 'mohawk', 'dreads-2'],
  sidepart: ['short-2'], fringe: ['short-5'], bowl: ['short-1'], slick: ['pomp'], curlytop: ['shaved-2'], mohawk: ['mohawk'],
  long: ['long', 'long-bangs', 'medium-straight', 'bangs', 'bangs-2', 'long-curly', 'medium-bangs'],
  bob: ['bangs', 'bangs-2', 'medium-straight'],
  ponytail: ['long-bangs', 'medium-bangs'],
  bun: ['bun', 'bun-2'],
  pigtails: ['buns', 'bantu-knots'],
  curly: ['twists', 'twists-2'],
  wavy: ['long-curly'],
  // 素材沒有馬尾與辮子，用最接近的：雙馬尾、辮子用綁起來的長髮，雙辮子用兩側綁結
  twintails: ['buns'],
  braid: ['long-bangs', 'medium-bangs'],
  braids: ['bantu-knots'],
  bald: ['no-hair-1', 'no-hair-2', 'no-hair-3'],
  'old-man': ['no-hair-2', 'no-hair-3'],
  'old-woman': ['medium-bangs-2'], // 素材的頭髮和輪廓線同一種黑色不能換色，奶奶用淺色捲髮那款
};
/** 表情 → [閉嘴的臉, 張嘴的臉] */
const FACES = {
  neutral: ['calm', 'explaining'], happy: ['smile', 'smile-big'], laugh: ['smile-big', 'smile-teeth-gap'], angry: ['very-angry', 'rage'],
  scared: ['concerned-fear', 'fear'], focus: ['driven', 'serious'], sly: ['cheeky', 'cheeky'], cry: ['solemn', 'concerned'],
  wow: ['awe', 'awe'], think: ['suspicious', 'suspicious'], dizzy: ['hectic', 'hectic'], sleep: ['eyes-closed', 'eyes-closed'],
  yum: ['eating-happy', 'eating-happy'], love: ['loving-grin-1', 'loving-grin-1'],
};
// 臉在頭圖裡的位置（Sketch 元件「a person」量出來的，頭 473×567、臉 289×293）
export const PEEP = { headW: 473, headH: 567, faceX: 159, faceY: 186, faceW: 289, faceH: 293, mouthX: 0.55, mouthY: 0.75 }; // mouthX、mouthY：嘴巴在臉圖裡的位置（比例）
const SKIN_SRC = '#d08b5b';
const RES = 0.5; // 點陣化解析度（相對 Sketch 的單位）；頭在畫面上大約 200 像素寬，夠用

const heads = {}, faces = {};
let started = null;

function raster(file, svgText, store, key, measure) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = Math.round(img.naturalWidth * RES), h = Math.round(img.naturalHeight * RES);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
      const out = { img: c, w: img.naturalWidth, h: img.naturalHeight };
      if (measure) Object.assign(out, measureSkin(g, w, h));
      store[key] = out;
      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText);
  });
}

/** 找出膚色區域：臉型的寬度與中心、最下方（脖子）的中心，換算回 Sketch 單位 */
function measureSkin(g, w, h) {
  const px = g.getImageData(0, 0, w, h).data;
  let x0 = w, x1 = -1, y0 = h, y1 = -1, sx = 0, n = 0;
  const isSkin = (i) => px[i + 3] > 200 && Math.abs(px[i] - 0xff) < 30 && Math.abs(px[i + 1] - 0xd9) < 30 && Math.abs(px[i + 2] - 0xbf) < 30;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isSkin((y * w + x) * 4)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  // 脖子：膚色最下面 6% 高度的平均 x
  const yn = y1 - (y1 - y0) * 0.06;
  for (let y = Math.floor(yn); y <= y1; y++) for (let x = x0; x <= x1; x++) if (isSkin((y * w + x) * 4)) { sx += x; n++; }
  return { skinW: (x1 - x0) / RES, skinCx: (x0 + x1) / 2 / RES, skinCy: (y0 + y1) / 2 / RES, neckX: (n ? sx / n : (x0 + x1) / 2) / RES, neckY: y1 / RES };
}

/** 載入全部頭和臉（約 270 KB 的 SVG）；膚色換成 skin */
export function loadPeeps(skin = '#ffd9bf') {
  if (started) return started;
  if (typeof Image === 'undefined' || typeof fetch === 'undefined') return (started = Promise.resolve(false));
  const get = (n) => fetch(new URL(`../../vendor/openpeeps/${n}.svg`, import.meta.url)).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))));
  const headNames = [...new Set(Object.values(HEADS).flat())], faceNames = [...new Set(Object.values(FACES).flat())];
  const jobs = [
    ...headNames.map((n) => get('head-' + n).then((t) => raster(n, t.split(SKIN_SRC).join(skin), heads, n, true)).catch(() => false)),
    ...faceNames.map((n) => get('face-' + n).then((t) => raster(n, t, faces, n, false)).catch(() => false)),
  ];
  return (started = Promise.all(jobs).then((r) => r.every(Boolean)));
}

/** 這個角色用哪一款頭髮：依髮型（爺爺奶奶用白髮）挑一組，再依角色代號固定挑一款 */
export function peepHeadOf(ch) {
  const pool = ch.voice === 'old-man' || ch.voice === 'old-woman' ? HEADS[ch.voice] : HEADS[ch.hair] ?? HEADS.short;
  return pool[hash(String(ch.id), 'peep') % pool.length];
}

/** 頭與臉的圖；還沒載入時回傳 null（改用程式畫的頭）。mouth > 0.45 時用張嘴的臉 */
export function peepArt(ch, expr, mouth) {
  const head = heads[peepHeadOf(ch)];
  const pair = FACES[expr] ?? FACES.neutral;
  const face = faces[pair[(mouth ?? 0) > 0.45 ? 1 : 0]];
  return head && face ? { head, face } : null;
}
