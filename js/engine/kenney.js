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
