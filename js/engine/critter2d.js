// 2D 畫風（Q 版小鎮風、手繪繪本風、像素風）裡有 3D 模型的全身動物：不用 Fluent 的整張圖（整張圖搖擺、同類都長一樣），
// 改用 3D 畫風同一套 Quaternius 模型（creatures3d.js 的 CREATURES）當場算圖：
//   恐龍 6 種、魚 37 種（含鯊魚、河豚）、老鼠、蛇、蜘蛛、蜜蜂、蝙蝠、龍、骷髏、史萊姆。
// 平塗三階的卡通著色（three3d.js 的 toonify），外圍加畫風的墨色描邊，走路、游泳、飛、攻擊、跌倒都是模型的骨架動畫。
// 像素風畫在低解析度的畫布上，算出來自然就是像素點。
// 沒有現成模型的全身動物（小鳥、鴨子、雞、企鵝、貓頭鷹、鸚鵡、天鵝、紅鶴、烏龜、螃蟹、蝸牛、章魚、海豚、蝴蝶、老虎、
// 袋鼠、松鼠、刺蝟）用 3D 電影風那套程式組成的低多邊形動物（cinema/beasts3d.js），同樣平塗著色、描邊，大小沿用原本 2D 圖的身高。
// 19 種動物（原本是 Kenney 頭像接程式畫的身體）也一樣：乳牛、水牛、馬、麋鹿、青蛙、羊駝用 Quaternius 模型，
// 其他（熊、熊貓、豬、兔子、大象、河馬、犀牛、長頸鹿、斑馬、山羊、綿羊、鱷魚、猴子、大猩猩、樹懶）用程式組的動物，照真實身高。
// 模型只在劇本有這些動物時才下載（three.js 約 0.7 MB、動畫 0.3 MB、每個模型約 0.1～0.3 MB）；下載好之前照舊畫 Fluent 的圖。
import { CREATURES } from './creatures3d.js';
import { assign, beastFor, drawPeople3d, load3d, modelLoaded, ready3d, want } from './three3d.js';

/** 2D 人物身高 270、3D 人物 200：動物照同樣比例放大，和 2D 的人站在一起大小才對 */
const K2D = 270 / 200;
const MODELED = new Set(Object.values(CREATURES).map((c) => c.critter).filter(Boolean));
const isModeled = (ch) => !!ch.critter && MODELED.has(ch.critter);
let onReady = null;
/** 模型下載好時呼叫（畫面重畫用） */
export const onCritterLoaded = (fn) => { onReady = fn; };

/** 這隻全身動物改由 3D 模型畫嗎？（還沒下載就開始下載，下載好之前回傳 false） */
export function ownsCritter(ch, cast) {
  if (!isModeled(ch) && !beastFor(ch) && !(ch.species && assign(cast).get(ch.id))) return false;
  if (!ready3d()) { load3d().then((ok) => ok && onReady?.()); return false; }
  const a = assign(cast).get(ch.id);
  if (!a) return !!beastFor(ch); // 程式組的動物不用下載模型
  if (modelLoaded(a.file)) return true;
  want(a.file).then((ok) => ok && onReady?.());
  return false;
}

/** 匯出前：等劇本裡這些動物的模型都下載好（沒有就不下載 three.js） */
export async function prepareCritters(cast) {
  const list = (cast ?? []).filter((ch) => isModeled(ch) || beastFor(ch) || (ch.species && assign(cast).get(ch.id)));
  if (!list.length || !(await load3d())) return;
  const roles = assign(cast);
  await Promise.all(list.map((ch) => roles.get(ch.id) && want(roles.get(ch.id).file)));
}

/** 畫風的描邊：粗細（畫布像素，像素風的畫布比較小所以細一點）與顏色 */
const LINE = { cozy: [3, '#4a3240'], sketch: [2.6, '#3a3330'], pixel: [1, '#1e1a2a'] };
/** 手繪繪本風：蓋一層紙色，顏色淡一點像水彩 */
const TINT = { sketch: ['#f6efe1', 0.18] };
/** 2D 畫面上最高到這裡（雷龍 340 × 1.35 會超出遠景鏡頭的上緣） */
const MAX_H = 380;

export function drawCritters(ctx, states, t, drawHeld, cast, style) {
  const [w, ink] = LINE[style.id] ?? [3, style.ink ?? '#333'];
  return drawPeople3d(ctx, states, t, drawHeld, cast, { toon: true, scale: K2D, maxH: MAX_H, outline: w, ink, tint: TINT[style.id] });
}
