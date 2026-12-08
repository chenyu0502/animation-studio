// 2D 畫風（Q 版小鎮風、手繪繪本風、像素風）的恐龍：不用 Fluent 的暴龍、雷龍圖（每種恐龍都長一樣、整張圖搖擺），
// 改用 3D 畫風同一套 Quaternius 恐龍模型（creatures3d.js，暴龍、迅猛龍、三角龍、劍龍、副櫛龍、雷龍）當場算圖：
// 平塗三階的卡通著色（three3d.js 的 toonify），外圍加畫風的墨色描邊，走路、跑步、攻擊、跌倒都是模型的骨架動畫。
// 像素風畫在低解析度的畫布上，算出來自然就是像素點。
// 模型只在劇本有恐龍時才下載（three.js 約 0.7 MB、動畫 0.3 MB、每種恐龍約 0.2 MB）；下載好之前照舊畫 Fluent 的圖。
import { CREATURES, lenCap } from './creatures3d.js';
import { ANIMALS, assign, drawPeople3d, load3d, modelAspect, modelLoaded, ready3d, want } from './three3d.js';
import { sizeK } from './script.js';
import { CHAR_SCALE } from './core.js';

/** 2D 人物身高 270、3D 人物 200：恐龍照同樣比例放大，和 2D 的人站在一起大小才對 */
const K2D = 270 / 200;
const isDino = (ch) => !!ch.critter && Object.values(CREATURES).some((c) => c.dir === 'dinosaurs' && c.critter === ch.critter);
let onReady = null;
/** 模型下載好時呼叫（畫面重畫用） */
export const onDinoLoaded = (fn) => { onReady = fn; };

/** 這隻恐龍改由 3D 模型畫嗎？（還沒下載就開始下載，下載好之前回傳 false） */
export function ownsDino(ch, cast) {
  if (!isDino(ch)) return false;
  if (!ready3d()) { load3d().then((ok) => ok && onReady?.()); return false; }
  const a = assign(cast).get(ch.id);
  if (!a) return false;
  if (modelLoaded(a.file)) return true;
  want(a.file).then((ok) => ok && onReady?.());
  return false;
}

/** 匯出前：等劇本裡恐龍的模型都下載好（沒有恐龍就不下載 three.js） */
export async function prepareDinos(cast) {
  const dinos = (cast ?? []).filter(isDino);
  if (!dinos.length || !(await load3d())) return;
  const roles = assign(cast);
  await Promise.all(dinos.map((ch) => roles.get(ch.id) && want(roles.get(ch.id).file)));
}

/** 畫風的描邊：粗細（畫布像素，像素風的畫布比較小所以細一點）與顏色 */
const LINE = { cozy: [3, '#4a3240'], sketch: [2.6, '#3a3330'], pixel: [1, '#1e1a2a'] };
/** 手繪繪本風：蓋一層紙色，顏色淡一點像水彩 */
const TINT = { sketch: ['#f6efe1', 0.18] };
/** 2D 畫面上最高到這裡（雷龍 340 × 1.35 會超出遠景鏡頭的上緣） */
const MAX_H = 380;

export function drawDinos(ctx, states, t, drawHeld, cast, style) {
  const [w, ink] = LINE[style.id] ?? [3, style.ink ?? '#333'];
  return drawPeople3d(ctx, states, t, drawHeld, cast, { toon: true, scale: K2D, maxH: MAX_H, outline: w, ink, tint: TINT[style.id] });
}

/** 2D 畫面上恐龍的大小 { h 身高, len 身長 }（像素，和 drawDinos 畫出來的一樣大）；不是恐龍或模型還沒下載時回傳 null。鏡頭取景用 */
export function dinoSize(ch, cast) {
  if (!ownsDino(ch, cast)) return null;
  const a = assign(cast).get(ch.id);
  const h = Math.min(ANIMALS[a.model].h * K2D, MAX_H, lenCap(a.model, sizeK(ch) * CHAR_SCALE)) * sizeK(ch) * CHAR_SCALE;
  return { h, len: h * (CREATURES[a.model]?.len ?? modelAspect(a.file) ?? 1.5) };
}
