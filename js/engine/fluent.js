// Microsoft Fluent Emoji（平面版，MIT，vendor/fluent/License.txt）：插畫角色風的道具、客廳家具、城市建築。
// SVG 先點陣化成固定大小的 canvas（道具 256、場景 512），再依調色（晚上、黃昏、雨天）各做一份快取：
// 每次畫都套 ctx.filter 或重畫 SVG 都很慢。
const PROPS = ['volleyball', 'fish', 'bone', 'wrapped-gift', 'birthday-cake', 'tulip', 'balloon', 'star', 'red-heart', 'closed-book',
  'red-apple', 'soft-ice-cream', 'umbrella'];
const SCENE = ['couch-and-lamp', 'framed-picture', 'potted-plant', 'office-building', 'department-store', 'convenience-store', 'hotel',
  'hospital', 'school', 'post-office', 'bank', 'house', 'classical-building', 'church'];

const art = {};
const cache = new Map();
let started = null;

function raster(name, size) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = size / Math.max(img.naturalWidth || size, img.naturalHeight || size);
      const c = document.createElement('canvas');
      c.width = Math.round((img.naturalWidth || size) * k); c.height = Math.round((img.naturalHeight || size) * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      art[name] = c;
      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = new URL(`../../vendor/fluent/${name}.svg`, import.meta.url).href;
  });
}

export function loadFluent() {
  if (started) return started;
  if (typeof Image === 'undefined') return (started = Promise.resolve(false));
  return (started = Promise.all([...PROPS.map((n) => raster(n, 256)), ...SCENE.map((n) => raster(n, 512))]).then((r) => r.every(Boolean)));
}

/** 圖片；mirror 左右翻轉，tone 是 CSS filter（調色後快取）。還沒載入時回傳 null */
export function fluentArt(name, tone = '', mirror = false) {
  const img = art[name];
  if (!img) return null;
  if (!tone && !mirror) return img;
  const k = name + '|' + tone + '|' + (mirror ? 1 : 0);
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

/** 道具種類 → 圖片名稱（雪球維持程式畫） */
export const PROP_ART = {
  ball: 'volleyball', fish: 'fish', bone: 'bone', gift: 'wrapped-gift', cake: 'birthday-cake', flower: 'tulip', balloon: 'balloon',
  star: 'star', heart: 'red-heart', book: 'closed-book', apple: 'red-apple', icecream: 'soft-ice-cream', umbrella: 'umbrella',
};
export const isFluentScene = (name) => SCENE.includes(name);
