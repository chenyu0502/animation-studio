// Kenney「Impact Sounds」「Interface Sounds」「RPG Audio」的音效（CC0，vendor/kenney/sfx/License.txt），轉成單聲道 MP3。
// music.js 的 buildScore 有對應的錄音就用錄音，沒有（載入失敗、Node 測試）就用原本合成的音效。
// 每種音效有 2～3 個版本，依時間固定挑一個，連續的腳步聲、撞擊聲不會一模一樣。
import { hash, isIndoor } from './core.js';

export const FILES = {
  'step-grass': 3, 'step-snow': 3, 'step-wood': 3, 'step-concrete': 3, 'step-carpet': 3,
  hit: 3, thud: 3, pop: 2, pickup: 2, chime: 2, question: 2, sparkle: 2, hearts: 2, confetti: 2,
  // Kenney「RPG Audio」：翻書、衣服摩擦、椅子吱嘎、開門關門
  book: 3, cloth: 4, creak: 3, 'door-open': 2, 'door-close': 2,
};
// OpenGameArt rubberduck 的 CC0 錄音（vendor/opengameart/sfx/License.txt）：吼聲、恐龍腳步、咻、彈簧、咀嚼、水花、雷聲、煙火
export const OGA_FILES = { 'roar-big': 3, 'roar-small': 3, stomp: 3, whoosh: 3, boing: 3, munch: 3, splash: 2, thunder: 1, firework: 3 };
// Freesound 的 CC0 錄音（vendor/freesound/sfx/License.txt；tools/freesound.mjs 下載、freesound-picks.json 是挑選的編號）：
// 動物叫聲 voice-*、交通工具（引擎、喇叭、鳴笛、公車煞車、電車鈴）、人的反應聲（笑、驚呼、尖叫、歡呼、哭、嘆氣、嗯、哈欠、打呼、拍手）
export const FS_FILES = { 'voice-cat': 2, 'voice-dog': 2, 'voice-bird': 2, 'voice-duck': 2, 'voice-chicken': 2, 'voice-rooster': 2, 'voice-cow': 2, 'voice-pig': 2, 'voice-growl': 2, 'voice-horse': 2, 'voice-goat': 2, 'voice-frog': 2, 'voice-owl': 1, 'voice-elephant': 2, 'voice-monkey': 2, 'voice-mouse': 2, 'voice-bee': 2, 'voice-snake': 2, 'voice-dolphin': 2, engine: 2, horn: 2, siren: 2, 'bus-brake': 2, bell: 2, laugh: 2, gasp: 2, scream: 2, cheer: 2, cry: 2, sigh: 2, hmm: 2, yawn: 2, snore: 2, clap: 1 };
/** 各場景的地面 → 腳步聲 */
export const STEP_SURFACE = { park: 'grass', playground: 'carpet', forest: 'grass', snow: 'snow', room: 'wood', classroom: 'wood', supermarket: 'concrete', city: 'concrete', beach: 'carpet', sea: 'carpet', desert: 'carpet', mushroom: 'grass', candy: 'carpet' };

const clips = {};
let started = null;

/** 下載並解碼全部音效（約 2 MB）；不能解碼的環境回傳 false */
export function loadSfx() {
  if (started) return started;
  if (typeof fetch === 'undefined' || typeof OfflineAudioContext === 'undefined') return (started = Promise.resolve(false));
  const ac = new OfflineAudioContext(1, 1, 44100);
  const jobs = [];
  for (const [dir, files] of [['kenney/sfx', FILES], ['opengameart/sfx', OGA_FILES], ['freesound/sfx', FS_FILES]]) for (const [name, n] of Object.entries(files)) {
    for (let i = 0; i < n; i++) {
      jobs.push(fetch(new URL(`../../vendor/${dir}/${name}-${i}.mp3`, import.meta.url))
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
        .then((b) => ac.decodeAudioData(b))
        .then((buf) => { (clips[name] ??= [])[i] = { data: buf.getChannelData(0), rate: buf.sampleRate }; return true; })
        .catch(() => false));
    }
  }
  return (started = Promise.all(jobs).then((r) => r.every(Boolean)));
}

/** 某種音效在時間 t 用哪一個版本（salt：角色，同時發聲的不同角色挑不同版本）；沒有錄音時回傳 null */
export function sfxClip(name, t, salt = '') {
  const list = (clips[name] ?? []).filter(Boolean);
  if (!list.length) return null;
  const k = String(Math.round(t * 100));
  return list[(salt ? hash(name, k, salt) : hash(name, k)) % list.length];
}

// ---------------------------------------------------------------- 片頭片尾音樂
// Kenney「Music Jingles」（CC0，vendor/kenney/jingles/License.txt）。五種樂器的旋律大致平行，
// 依音高分析分成：上行（片頭）、平穩收尾或上行（片尾）、下行（難過的片尾）。
export const JINGLES = {
  steel: { intro: ['steel10'], outro: ['steel03', 'steel12', 'steel13'], sad: ['steel01', 'steel14'] },
  pizzi: { intro: ['pizzi02', 'pizzi10', 'pizzi15'], outro: ['pizzi03', 'pizzi12'], sad: ['pizzi01', 'pizzi14'] },
  sax: { intro: ['sax02', 'sax10'], outro: ['sax03', 'sax12'], sad: ['sax01', 'sax14'] },
  hit: { intro: ['hit03', 'hit10', 'hit11'], outro: ['hit04', 'hit05', 'hit15'], sad: ['hit09', 'hit15'] },
  nes: { intro: ['nes12', 'nes03', 'nes08'], outro: ['nes13', 'nes05'], sad: ['nes11', 'nes07'] },
};
/** 情緒 → 樂器；像素風一律用 8-bit */
const MOOD_JINGLE = { happy: 'steel', playful: 'pizzi', calm: 'sax', epic: 'hit', tense: 'hit', sad: 'pizzi' };

/** 依劇本挑片頭、片尾各一段（同一份劇本固定同一組）；太短的片子（4 秒以下）不加 */
export function pickJingles(script, duration, style = '') {
  if (duration < 4) return null;
  const fam = JINGLES[style === 'pixel' ? 'nes' : MOOD_JINGLE[script.mood] ?? 'steel'];
  const h = hash('jingle', script.title ?? '');
  const ends = script.mood === 'sad' ? fam.sad : fam.outro;
  return { intro: fam.intro[h % fam.intro.length], outro: ends[(h >>> 3) % ends.length] };
}

const jingleClips = {};
/** 下載並解碼指定的 jingle（只抓用到的兩段） */
export function loadJingles(names) {
  if (typeof fetch === 'undefined' || typeof OfflineAudioContext === 'undefined') return Promise.resolve(false);
  const ac = new OfflineAudioContext(1, 1, 44100);
  return Promise.all(names.map((n) => jingleClips[n] ? true : fetch(new URL(`../../vendor/kenney/jingles/${n}.mp3`, import.meta.url))
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
    .then((b) => ac.decodeAudioData(b))
    .then((buf) => { jingleClips[n] = { data: buf.getChannelData(0), rate: buf.sampleRate }; return true; })
    .catch(() => false))).then((r) => r.every(Boolean));
}
export const jingleClip = (name) => jingleClips[name] ?? null;

// ---------------------------------------------------------------- 背景音樂
// OpenGameArt 的 CC0 循環曲（vendor/opengameart/bgm/License.txt），每首取開頭最多 48 秒、響度統一。
// 依劇本的情緒挑一首：同一份劇本固定同一首（預覽和匯出一致），不同劇本隨機分配。
export const BGM = {
  happy: ['happy-adventure', 'summer-sunday', 'feel-good-island', 'green-hills'],
  playful: ['childrens-march-theme', 'gone-fishin', 'ice-cream-truck-theme', 'toy-soldiers', 'apple-cider'],
  epic: ['adventure-theme', 'determined-pursuit', 'winning-the-race'],
  calm: ['story-time', 'happy-lullaby', 'bossa-nova', 'good-morning'],
  tense: ['searching', 'i-swear-i-saw-it', 'mysterious-ambience', 'insistent'],
  sad: ['emotional-piano-loop', 'sadness', 'mirror-lake', 'what-is-left'],
};
/** 劇本 → 背景音樂檔名；劇本寫 music: "none" 時不放 */
export function pickBgm(script) {
  if (script.music === 'none') return null;
  const list = BGM[script.mood] ?? BGM.happy;
  return list[hash('bgm', script.title ?? '', JSON.stringify(script.characters?.map((c) => c.name) ?? [])) % list.length];
}
const bgmClips = {};
/** 下載並解碼一首背景音樂（立體聲）；失敗回傳 false，配樂改用合成的 */
export function loadBgm(name) {
  if (!name || typeof fetch === 'undefined' || typeof OfflineAudioContext === 'undefined') return Promise.resolve(false);
  if (bgmClips[name]) return Promise.resolve(true);
  const ac = new OfflineAudioContext(2, 1, 44100);
  return fetch(new URL(`../../vendor/opengameart/bgm/${name}.mp3`, import.meta.url))
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
    .then((b) => ac.decodeAudioData(b))
    .then((buf) => { bgmClips[name] = { left: buf.getChannelData(0), right: buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0), rate: buf.sampleRate }; return true; })
    .catch(() => false);
}
export const bgmClip = (name) => bgmClips[name] ?? null;

// ---------------------------------------------------------------- 場景環境音
// OpenGameArt 的 CC0 錄音（vendor/opengameart/ambience/License.txt），剪成約 24 秒的無縫循環、響度統一到 -20 LUFS（風、水泡約 -25）。
// 依場景、時間、天氣決定放哪幾層，例如公園白天是鳥叫、晚上是蟲鳴，下雨時換成雨聲。劇本寫 ambience: "none" 時不放。
export const AMBIENCE = ['birds', 'birds-bright', 'forest', 'crickets', 'city', 'wind', 'rain', 'bubbles', 'waves'];
/** 錄音之間的響度差補正 */
const AMB_GAIN = { wind: 1.6, bubbles: 1.5 };
/** 劇本 → [{ name, vol }]（vol 已含補正）；室內、不放時回傳空陣列 */
export function pickAmbience(script) {
  if (script.ambience === 'none') return [];
  const { scene, time, weather } = script, night = time === 'night';
  const L = [], add = (name, vol = 1) => L.push({ name, vol: vol * (AMB_GAIN[name] ?? 1) });
  if (scene === 'sea') { add('bubbles'); return L; }
  if (weather === 'rain') {
    add('rain', isIndoor(scene) ? 0.45 : 1); // 室內聽到的是窗外的雨
    if (scene === 'city') add('city', 0.5);
    if (scene === 'beach') add('waves', 0.6);
    return L;
  }
  if (isIndoor(scene)) return L;
  if (scene === 'beach') add('waves');
  else if (scene === 'city') add('city', night ? 0.6 : 1);
  else if (scene === 'snow' || scene === 'desert') add('wind');
  else if (night) add('crickets', 0.8);
  else if (scene === 'forest' || scene === 'mushroom') add('forest');
  else if (scene === 'candy') add('birds-bright');
  else add('birds', time === 'sunset' ? 0.7 : 1);
  if (weather === 'snow' && scene !== 'snow') add('wind', 0.6);
  return L;
}
const ambClips = {};
/** 下載並解碼環境音（只抓用到的）；失敗的那層就不放 */
export function loadAmbience(names) {
  if (!names.length || typeof fetch === 'undefined' || typeof OfflineAudioContext === 'undefined') return Promise.resolve(false);
  const ac = new OfflineAudioContext(1, 1, 44100);
  return Promise.all(names.map((n) => ambClips[n] ? true : fetch(new URL(`../../vendor/opengameart/ambience/${n}.mp3`, import.meta.url))
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
    .then((b) => ac.decodeAudioData(b))
    .then((buf) => { ambClips[n] = { data: buf.getChannelData(0), rate: buf.sampleRate }; return true; })
    .catch(() => false))).then((r) => r.every(Boolean));
}
export const ambClip = (name) => ambClips[name] ?? null;
