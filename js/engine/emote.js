// 動態表情特效：Google「Noto Emoji Animation」的 Lottie 動畫（CC BY 4.0，vendor/noto-anim/License.txt），
// 煙火原檔有黑色夜空底（bg 圖層），已刪掉。用 lottie-web 的 canvas 播放器（vendor/lottie/，MIT）畫進一張小畫布，再貼到角色頭上或天空。
// 每一格直接跳到「特效開始後經過的時間」那一格（goToAndStop），同一個時間點畫出來永遠一樣，匯出影片也一致。
// 劇本用到的表情才下載；還沒載入（或在 Node 測試裡）就畫成文字表情符號。

/** 特效 → [Noto 代碼, 表情符號, 位置]。head：角色頭的右上方；sky：角色上方的天空，畫得比較大 */
export const EMOTE_FX = {
  question: ['2753', '❓', 'head'],
  exclaim: ['2757', '❗', 'head'],
  hearts: ['1f496', '💖', 'head'],
  idea: ['1f4a1', '💡', 'head'],
  music: ['1f3b6', '🎶', 'head'],
  fire: ['1f525', '🔥', 'head'],
  star: ['1f31f', '🌟', 'head'],
  love: ['1f60d', '😍', 'head'],
  cry: ['1f62d', '😭', 'head'],
  lol: ['1f923', '🤣', 'head'],
  shock: ['1f631', '😱', 'head'],
  thinking: ['1f914', '🤔', 'head'],
  mindblown: ['1f92f', '🤯', 'head'],
  party: ['1f973', '🥳', 'head'],
  clap: ['1f44f', '👏', 'head'],
  strong: ['1f4aa', '💪', 'head'],
  angry: ['1f621', '😡', 'head'],
  ghost: ['1f47b', '👻', 'head'],
  hundred: ['1f4af', '💯', 'head'],
  fireworks: ['1f386', '🎆', 'sky'],
  rainbow: ['1f308', '🌈', 'sky'],
  lightning: ['26a1', '⚡', 'sky'],
};

const BASE = new URL('../../vendor/', import.meta.url).href;
const N = 320; // 播放畫布的邊長（像素）
let lib = null, libLoading = null, onLoad = null;
const data = {}, pending = {}, players = {};

function loadLib() {
  if (libLoading) return libLoading;
  if (typeof document === 'undefined') return (libLoading = Promise.resolve(null));
  // UMD 檔：載入後掛在 globalThis.lottie
  libLoading = import(BASE + 'lottie/lottie_light_canvas.min.js').then(() => (lib = globalThis.lottie ?? null)).catch((e) => { console.warn('Lottie 載入失敗', e); return null; });
  return libLoading;
}

function want(code) {
  if (data[code]) return Promise.resolve(true);
  if (typeof document === 'undefined') return Promise.resolve(false);
  return (pending[code] ??= Promise.all([loadLib(), fetch(`${BASE}noto-anim/${code}.json`).then((r) => r.json())])
    .then(([L, json]) => { if (!L) return false; data[code] = json; onLoad?.(); return true; })
    .catch((e) => { console.warn('表情動畫載入失敗', code, e); return false; }));
}

/** 表情載入完成時呼叫（畫面重畫用） */
export const onEmoteLoaded = (fn) => { onLoad = fn; };
/** 匯出前：等劇本用到的表情都載入 */
export function prepareEmotes(script) {
  const codes = new Set((script?.effects ?? []).map((e) => EMOTE_FX[e.kind]?.[0]).filter(Boolean));
  return Promise.all([...codes].map(want));
}

function player(code) {
  if (players[code]) return players[code];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const anim = lib.loadAnimation({
    renderer: 'canvas', loop: false, autoplay: false,
    animationData: JSON.parse(JSON.stringify(data[code])),
    rendererSettings: { context: canvas.getContext('2d'), clearCanvas: true, preserveAspectRatio: 'xMidYMid meet' },
  });
  anim.resize?.(N, N);
  return (players[code] = { canvas, anim, frames: Math.max(1, (data[code].op ?? 60) - (data[code].ip ?? 0)), fps: data[code].fr ?? 60 });
}

const backOut = (x) => { const c = 1.7; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };

/**
 * 畫一個動態表情特效。ctx 是世界座標；at：角色頭的位置；u：0..1 的進度；age：特效開始後經過的秒數。
 * 回傳 false 表示不是表情特效。
 */
export function drawEmote(ctx, kind, at, u, age, facing = 1) {
  const fx = EMOTE_FX[kind];
  if (!fx) return false;
  const [code, ch, where] = fx;
  // 彈出、結尾縮小淡出
  const pop = u < 0.15 ? backOut(u / 0.15) : 1, out = u > 0.85 ? 1 - (u - 0.85) / 0.15 : 1;
  const sky = where === 'sky';
  const size = (kind === 'fireworks' ? 360 : sky ? 260 : 130) * Math.max(0, pop) * (0.6 + 0.4 * out);
  const x = sky ? at.x : at.x + 95 * facing, y = sky ? Math.max(170, at.y - 250) : at.y - 130 + Math.sin(age * 3) * 5;
  if (size <= 1) return true;
  ctx.save();
  ctx.globalAlpha *= Math.max(0, Math.min(1, out));
  if (data[code] && lib) {
    const p = player(code);
    p.anim.goToAndStop(Math.floor(age * p.fps) % p.frames, true);
    ctx.drawImage(p.canvas, x - size / 2, y - size / 2, size, size);
  } else {
    want(code);
    ctx.font = `${Math.round(size * 0.8)}px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ch, x, y);
  }
  ctx.restore();
  return true;
}
