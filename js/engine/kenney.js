// Kenney「Animal Pack Remastered」的動物頭（CC0，vendor/kenney/animals/License.txt，所有畫風都用）。
import { SPECIES } from './species.js';
import { loadCritters } from './critters.js';

const heads = {};
let headsStarted = null;

/** 動物頭，連同全身動物（critters.js 的 Fluent 圖）一起載入 */
export function loadAnimalHeads() {
  if (headsStarted) return headsStarted;
  if (typeof Image === 'undefined') return (headsStarted = Promise.resolve(false));
  return (headsStarted = Promise.all([loadCritters(), ...Object.keys(SPECIES).map((name) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { heads[name] = img; resolve(true); };
    img.onerror = () => resolve(false);
    img.src = new URL(`../../vendor/kenney/animals/${name}.png`, import.meta.url).href;
  }))]).then((r) => r.every(Boolean)));
}

/** 動物頭的圖；還沒載入時回傳 null（先畫成狗頭） */
export const animalHead = (species) => heads[species] ?? null;

// ---------------------------------------------------------------- 像素風素材
// 背景零件：Kenney「Platformer Art Deluxe (Pixel Redux)」（vendor/kenney/pixel/License.txt）
// 表情泡泡：Kenney「Emotes Pack」的像素版（vendor/kenney/emotes/License.txt）
// 只有像素風用（styles/pixel.js 的 bgArt、emoteArt）；其他畫風照原本程式畫的形狀與 Noto 動態表情。
const PIXEL_BG = ['treePine', 'treePineSnow', 'bush', 'cloud', 'fence', 'house', 'plat_cactus', 'plat_rock', 'plat_plant', 'plat_plant_purple', 'plat_sign',
  'plat_shroom_tall_red', 'plat_shroom_tall_brown', 'plat_shroom_tall_tan', 'plat_shroom_tiny_red', 'plat_shroom_tiny_brown', 'plat_shroom_tiny_tan',
  'plat_lollipop_orange', 'plat_lollipop_green', 'plat_lollipop_yellow', 'plat_lollipop_swirl', 'plat_lollipop_swirl2', 'plat_cane_small'];
/** 場景裡的名稱 → 像素圖（同一張圖可以代替好幾種） */
const PIXEL_ALIAS = { bush1: 'bush', bushAlt1: 'bush', plat_bush: 'bush', plat_bush_big: 'bush', houseAlt1: 'house',
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((i) => ['cloud' + i, 'cloud'])) };
/** 特效 → 表情泡泡 */
export const PIXEL_EMOTE = { question: 'question', exclaim: 'exclamation', hearts: 'hearts', idea: 'idea', music: 'music', star: 'star', love: 'heart',
  cry: 'drops', lol: 'laugh', shock: 'exclamations', thinking: 'dots3', angry: 'anger', mindblown: 'swirl', party: 'stars', zzz: 'sleeps', sweat: 'drop' };
const pix = {}, pixTone = new Map();
let pixStarted = null;

export function loadPixelArt() {
  if (pixStarted) return pixStarted;
  if (typeof Image === 'undefined') return (pixStarted = Promise.resolve(false));
  const one = (key, src) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { img.pixel = true; pix[key] = img; resolve(true); };
    img.onerror = () => resolve(false);
    img.src = new URL(`../../vendor/kenney/${src}.png`, import.meta.url).href;
  });
  return (pixStarted = Promise.all([...PIXEL_BG.map((n) => one(n, 'pixel/' + n)), ...[...new Set(Object.values(PIXEL_EMOTE))].map((n) => one('emote_' + n, 'emotes/' + n))])
    .then((r) => r.every(Boolean)));
}

/** 像素背景零件；tone 是夜晚、黃昏、雨天的 CSS filter（調好色的圖會快取）。沒有對應的圖回傳 null */
export function pixelBg(name, tone) {
  const img = pix[PIXEL_ALIAS[name] ?? name];
  if (!img || !PIXEL_BG.includes(PIXEL_ALIAS[name] ?? name)) return null;
  if (!tone) return img;
  const k = name + tone;
  if (!pixTone.has(k)) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.filter = tone; g.drawImage(img, 0, 0);
    c.pixel = true; pixTone.set(k, c);
  }
  return pixTone.get(k);
}
/** 特效對應的表情泡泡圖；沒有對應或還沒載入回傳 null */
export const pixelEmote = (kind) => (PIXEL_EMOTE[kind] ? pix['emote_' + PIXEL_EMOTE[kind]] ?? null : null);
