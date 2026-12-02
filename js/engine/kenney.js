// Kenney「Toon Characters 1」的人物零件（CC0，vendor/kenney/License.txt），
// 「Background Elements Redux」的背景零件（CC0，vendor/kenney/bg/License.txt），
// 「Particle Pack」的粒子特效（CC0，vendor/kenney/fx/License.txt，縮小成 192×192），
// 「Fish Pack 2.0」的海底景物（CC0，vendor/kenney/sea/License.txt），
// 以及「Animal Pack Remastered」的動物頭（CC0，vendor/kenney/animals/License.txt，所有畫風都用）。
// 插畫角色風用這些零件畫人：骨架照常算關節，手臂、腿、身體、頭的圖片貼在對應的關節之間（rig.js 的 drawSpritePerson），
// 所以 27 個動作都能做，不受素材只有 45 張固定姿勢的限制。貓狗素材包裡沒有，仍用程式畫。
import { hash } from './core.js';
import { PIVOTS } from './kenney-pivots.js';
import { SPECIES } from './species.js';
import { loadCritters } from './critters.js';

const PARTS = ['arm', 'body', 'hand', 'head', 'headFocus', 'headShock', 'leg', 'legBend', 'back'];
const SETS = { female: ['female-person', 'female-adventurer'], male: ['male-person', 'male-adventurer'] };
const FEMALE = new Set(['girl', 'woman', 'old-woman']);

const loaded = {};
let started = null;

/** 載入全部零件，並各做一張左右鏡射的版本（面向左時用，關節點跟著鏡射） */
export function loadKenney() {
  if (started) return started;
  if (typeof Image === 'undefined') return (started = Promise.resolve(false));
  const jobs = [];
  for (const [set, parts] of Object.entries(PIVOTS)) {
    loaded[set] = {};
    for (const name of PARTS) {
      const piv = parts[name];
      if (!piv) continue;
      jobs.push(new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const [w, h] = piv.size;
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const g = c.getContext('2d'); g.translate(w, 0); g.scale(-1, 1); g.drawImage(img, 0, 0);
          loaded[set][name] = {
            right: { img, top: piv.top, bottom: piv.bottom, size: piv.size },
            left: { img: c, top: [w - piv.top[0], piv.top[1]], bottom: [w - piv.bottom[0], piv.bottom[1]], size: piv.size },
          };
          resolve(true);
        };
        img.onerror = () => resolve(false);
        img.src = new URL(`../../vendor/kenney/${set}/${name}.png`, import.meta.url).href;
      }));
    }
  }
  return (started = Promise.all(jobs).then((r) => r.every(Boolean)));
}

/** 這個角色用哪一套素材：女生、男生各兩套，依角色代號固定挑一套 */
export function kenneySetOf(ch) {
  const pool = FEMALE.has(ch.voice) ? SETS.female : SETS.male;
  return pool[hash(String(ch.id)) % pool.length];
}

/** 角色的零件；還沒載入完成時回傳 null（改用程式畫的人）。size 是零件圖的原始大小 */
export function kenneySprite(ch) {
  const set = loaded[kenneySetOf(ch)];
  if (!set || !set.body || !set.head || !set.arm || !set.leg) return null;
  return { part: (name, mirror) => set[name]?.[mirror ? 'left' : 'right'] ?? null };
}

// ---------------------------------------------------------------- 背景零件
const BG = ['tree', 'treeLong', 'treePine', 'treePineSnow', 'treeSnow', 'treePalm', 'treeOrange', 'bush1', 'bush2', 'bushAlt1', 'bushAlt2',
  'fence', 'house1', 'houseAlt1', 'houseAlt2', 'cloud1', 'cloud2', 'cloud3', 'cloud4', 'cloud5', 'cloud6', 'cloud7', 'cloud8', 'sun', 'moonFull',
  'hills', 'hillsLarge', 'mountains'];
const bg = {};
const tinted = new Map();
let bgStarted = null;

// 海底場景（「Fish Pack 2.0」，CC0，vendor/kenney/sea/License.txt）：向量圖，點陣化成 256×256，名稱前面加 sea_
const SEA = ['background_rock_a', 'background_rock_b', 'background_seaweed_a', 'background_seaweed_b', 'background_seaweed_c', 'background_seaweed_g',
  'background_seaweed_h', 'rock_a', 'rock_b', 'seaweed_green_a', 'seaweed_green_b', 'seaweed_green_d', 'seaweed_pink_a', 'seaweed_pink_b',
  'seaweed_orange_a', 'seaweed_orange_b', 'seaweed_grass_a', 'bubble_a', 'bubble_b', 'fish_blue', 'fish_green', 'fish_orange', 'fish_pink',
  'fish_red', 'fish_brown', 'fish_grey_long_a'];

// 沙漠、蘑菇森林、糖果王國（「Platformer Art Deluxe」，CC0，vendor/kenney/plat/License.txt）：
// 向量圖以 4 倍（蘑菇 12 倍）畫成 PNG 再裁切，名稱前面加 plat_
const PLAT = ['cactus', 'rock', 'plant', 'plant_purple', 'bush', 'bush_big', 'sign', 'cloud', 'cane_small', 'heart',
  'gumdrop_blue', 'gumdrop_green', 'gumdrop_orange', 'gumdrop_yellow', 'lollipop_green', 'lollipop_orange', 'lollipop_swirl', 'lollipop_swirl2', 'lollipop_yellow',
  'shroom_tall_brown', 'shroom_tall_red', 'shroom_tall_tan', 'shroom_tiny_brown', 'shroom_tiny_red', 'shroom_tiny_tan'];

export function loadKenneyBg() {
  if (bgStarted) return bgStarted;
  if (typeof Image === 'undefined') return (bgStarted = Promise.resolve(false));
  const one = (name, src, key, size) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (!size) { bg[key] = img; return resolve(true); }
      const c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(img, 0, 0, size, size);
      bg[key] = c; resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = new URL(src, import.meta.url).href;
  });
  return (bgStarted = Promise.all([
    ...BG.map((name) => one(name, `../../vendor/kenney/bg/${name}.png`, name)),
    ...SEA.map((name) => one(name, `../../vendor/kenney/sea/${name}.svg`, 'sea_' + name, 256)),
    ...PLAT.map((name) => one(name, `../../vendor/kenney/plat/${name}.png`, 'plat_' + name)),
  ]).then((r) => r.every(Boolean)));
}

/**
 * 背景零件；還沒載入時回傳 null（場景改用程式畫的形狀）。
 * tint：遠山、丘陵的素材是淺藍色剪影，給顏色時上色（保留原本的亮邊），結果會快取。
 */
export function kenneyBg(name, tint, tone) {
  const img = bg[name];
  if (!img) return null;
  if (!tint && !tone) return img;
  // 調色（晚上、黃昏、雨天的 CSS filter）也先做好快取：每次畫都套 filter 非常慢（實測黃昏每格 250 毫秒）
  const k = name + (tint ?? '') + (tone ?? '');
  if (!tinted.has(k)) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    if (tone) g.filter = tone;
    g.drawImage(img, 0, 0);
    g.filter = 'none';
    if (tint) {
      g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0);
    }
    tinted.set(k, c);
  }
  return tinted.get(k);
}

// ---------------------------------------------------------------- 粒子特效
const FX = ['star_09', 'circle_02', 'star_06', 'star_07', 'star_08', 'smoke_01', 'smoke_02', 'smoke_04', 'smoke_07', 'smoke_08'];
const fx = {};
let fxStarted = null;

export function loadKenneyFx() {
  if (fxStarted) return fxStarted;
  if (typeof Image === 'undefined') return (fxStarted = Promise.resolve(false));
  return (fxStarted = Promise.all(FX.map((name) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { fx[name] = img; resolve(true); };
    img.onerror = () => resolve(false);
    img.src = new URL(`../../vendor/kenney/fx/${name}.png`, import.meta.url).href;
  }))).then((r) => r.every(Boolean)));
}

/**
 * 粒子圖上色後的版本；還沒載入時回傳 null（特效改用程式畫）。
 * 粒子是灰階圖（煙霧裡有深灰色的紋理），直接畫在亮的背景上會變成黑煙：
 * 改成「顏色一律是 color、透明度＝原本的透明度 × 亮度」，暗的部分變透明，只留下亮的部分。
 */
export function kenneyFx(name, color) {
  const img = fx[name];
  if (!img) return null;
  const k = 'fx' + name + color;
  if (!tinted.has(k)) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
    const n = parseInt(color.slice(1), 16), r = (n >> 16) & 255, gr = (n >> 8) & 255, b = n & 255;
    for (let i = 0; i < px.length; i += 4) {
      const lum = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255;
      px[i + 3] = Math.round(px[i + 3] * lum); px[i] = r; px[i + 1] = gr; px[i + 2] = b;
    }
    g.putImageData(d, 0, 0);
    tinted.set(k, c);
  }
  return tinted.get(k);
}

// ---------------------------------------------------------------- 動物頭（所有畫風都用）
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
