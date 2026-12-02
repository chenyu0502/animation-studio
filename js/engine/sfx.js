// Kenney「Impact Sounds」「Interface Sounds」的音效（CC0，vendor/kenney/sfx/License.txt），轉成單聲道 MP3。
// music.js 的 buildScore 有對應的錄音就用錄音，沒有（載入失敗、Node 測試）就用原本合成的音效。
// 每種音效有 2～3 個版本，依時間固定挑一個，連續的腳步聲、撞擊聲不會一模一樣。
import { hash } from './core.js';

const FILES = {
  'step-grass': 3, 'step-snow': 3, 'step-wood': 3, 'step-concrete': 3, 'step-carpet': 3,
  hit: 3, thud: 3, pop: 2, pickup: 2, chime: 2, question: 2, sparkle: 2, hearts: 2, confetti: 2,
};
/** 各場景的地面 → 腳步聲 */
export const STEP_SURFACE = { park: 'grass', forest: 'grass', snow: 'snow', room: 'wood', city: 'concrete', beach: 'carpet', sea: 'carpet', desert: 'carpet', mushroom: 'grass', candy: 'carpet' };

const clips = {};
let started = null;

/** 下載並解碼全部音效（約 180 KB）；不能解碼的環境回傳 false */
export function loadSfx() {
  if (started) return started;
  if (typeof fetch === 'undefined' || typeof OfflineAudioContext === 'undefined') return (started = Promise.resolve(false));
  const ac = new OfflineAudioContext(1, 1, 44100);
  const jobs = [];
  for (const [name, n] of Object.entries(FILES)) {
    for (let i = 0; i < n; i++) {
      jobs.push(fetch(new URL(`../../vendor/kenney/sfx/${name}-${i}.mp3`, import.meta.url))
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
        .then((b) => ac.decodeAudioData(b))
        .then((buf) => { (clips[name] ??= [])[i] = { data: buf.getChannelData(0), rate: buf.sampleRate }; return true; })
        .catch(() => false));
    }
  }
  return (started = Promise.all(jobs).then((r) => r.every(Boolean)));
}

/** 某種音效在時間 t 用哪一個版本；沒有錄音時回傳 null */
export function sfxClip(name, t) {
  const list = (clips[name] ?? []).filter(Boolean);
  if (!list.length) return null;
  return list[hash(name, String(Math.round(t * 100))) % list.length];
}
