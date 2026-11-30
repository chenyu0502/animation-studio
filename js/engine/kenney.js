// Kenney「Toon Characters 1」的人物零件（CC0，vendor/kenney/License.txt）。
// 插畫角色風用這些零件畫人：骨架照常算關節，手臂、腿、身體、頭的圖片貼在對應的關節之間（rig.js 的 drawSpritePerson），
// 所以 27 個動作都能做，不受素材只有 45 張固定姿勢的限制。貓狗素材包裡沒有，仍用程式畫。
import { hash } from './core.js';
import { PIVOTS } from './kenney-pivots.js';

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
