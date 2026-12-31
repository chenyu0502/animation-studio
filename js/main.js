// 動畫製作的頁面：提示詞 → 劇本（Gemini）→ 預覽 → 換畫風 → 下載。
import { normalizeScript, readPlays } from './engine/script.js';
import { compile } from './engine/compile.js';
import { renderFrame } from './engine/render.js';
import { buildScore } from './engine/music.js';
import { attachVoices, decodePcm, retimeForVoices, voiceLines } from './engine/voice.js';
import { FPS, W, H } from './engine/core.js';
import { SAMPLES } from './samples.js';
import { canExportMp4, downloadBlob, exportMp4 } from './exporter.js';
import { readKey, saveKey, waitForBridge } from './ai.js';
import { createPostFx } from './postfx.js';
import { loadVoice, saveVoice, voiceKey } from './voice-store.js';
import { loadAnimalHeads, loadPixelArt } from './engine/kenney.js';
import { loadFluent } from './engine/fluent.js';
import cozy from './styles/cozy.js';
import pixel from './styles/pixel.js';
import sketch from './styles/sketch.js';
import anim3d from './styles/anim3d.js';
import cinema3d from './styles/cinema3d.js';
import { onModelLoaded } from './engine/three3d.js';
import { onDinoLoaded, prepareDinos } from './engine/dino2d.js';
import { onEmoteLoaded, prepareEmotes } from './engine/emote.js';
import { castPrompt, castScript, initCreator } from './creator.js';
import { createCloud } from './cloud.js';
import { createEditor, jsonErrorAt } from './editor.js';

const STYLES = [cozy, pixel, sketch, anim3d, cinema3d];
/** 已刪除的畫風（3D 寫實風 real3d）：舊作品、記住的選擇改用 3D 電影風 */
const styleOf = (id) => STYLES.find((s) => s.id === (id === 'real3d' ? 'cinema3d' : id));
/** 需要另外下載 three.js 與 3D 模型的畫風：選到才載入 */
const is3d = (s) => s === anim3d || s === cinema3d;
const $ = (id) => document.getElementById(id);
const view = $('view'), vctx = view.getContext('2d');
const local = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 無痕模式等：不記也能用 */ } },
};
/** 作品與演員班底另外存到雲端（cloud.js）；其他設定只存在這台電腦 */
const cloud = createCloud({
  read: local.get, write: local.set,
  onPulled: (kind) => (kind === 'works' ? renderWorks() : creator.refresh()),
  onStatus: ({ mode, reason }) => {
    const text = mode === 'cloud' ? '已存到雲端，換電腦登入也看得到' : mode === 'syncing' ? '同步中…' : mode === 'error' ? `${reason}，先存在這台電腦` : '存在這台電腦';
    for (const id of ['worksWhere', 'castWhere']) { const e = $(id); if (e) { e.textContent = text; e.classList.toggle('warn', mode === 'error'); } }
  },
});
const store = {
  get: local.get,
  set(k, v) { local.set(k, v); cloud.changed(k, v); },
};

const state = {
  model: null, script: null, style: styleOf(store.get('animate-style', 'cozy')) ?? cozy,
  playing: true, frame: 0, start: performance.now(), offset: 0, lastDrawn: -1,
  sound: false, audio: null, audioSrc: null, buffers: new Map(), exporting: false, abort: null, bridge: null, uid: 'local',
  base: null, voicing: false, spoken: -1,
  fx: null, fxOn: true,
};
/** 電影感特效（postfx.js）載入成功且開著 */
const fxActive = () => !!state.fx && state.fxOn;
/** 目前顯示、要匯出的畫布：有特效時是 PixiJS 的畫布 */
const output = () => (fxActive() ? state.fx.canvas : view);
function paint(t) {
  renderFrame(vctx, state.model, state.style, t);
  if (fxActive()) state.fx.render(state.model, state.style.id, t);
}
const totalFrames = () => Math.round((state.model?.duration ?? 12) * FPS);
/** 劇本編輯器（editor.js）：按 ▶ 停在那個時間 */
const editor = createEditor({
  apply: (src) => applyEdit(src),
  seek: (t) => { state.playing = false; syncPlay(); stopAudio(); seek(Math.round(t * FPS)); },
  now: () => state.frame / FPS,
});

// ---------------------------------------------------------------- 載入劇本
/** 原本寫的劇本（給編輯器改）：拿掉上一次整理時系統自動補的動作 */
function sourceOf(raw) {
  const src = structuredClone(raw ?? {});
  if (Array.isArray(src.actions)) src.actions = src.actions.filter((a) => !(a?.gen === true || a?.amb === true || a?.auto === true));
  return src;
}
/** keep：編輯後套用，停在目前的時間、不從頭播 */
function load(raw, { prompt = '', save = true, keep = false } = {}) {
  const src = readPlays(sourceOf(raw), prompt);
  const { script, notes } = normalizeScript(structuredClone(src));
  state.src = src;
  state.base = script; // 配音前的劇本：重新配音時從這份開始調整時間軸
  state.prompt = prompt;
  const f = state.frame, playing = state.playing;
  setScript(script);
  syncVoice('');
  seek(keep ? f : 0);
  state.playing = keep ? playing : true; syncPlay();
  showScript(script, notes, keep);
  renderThumbs();
  if (save) saveWork(script, prompt, src);
  if (state.sound && state.playing) startAudio();
}

/** 換上一份劇本（配音後時間軸會變）：重建時間軸、清掉聲音快取 */
function setScript(script, voices = []) {
  state.script = script;
  state.model = compile(script);
  state.model.voices = voices;
  prepareEmotes(script); // 劇本用到的動態表情先下載，載完會重畫
  state.buffers.clear();
  stopAudio();
  $('scrub').max = String(totalFrames() - 1);
}

function showScript(s, notes, keep = false) {
  $('scriptCard').hidden = false;
  $('scriptTitle').textContent = s.title;
  const L = { snow: '雪地公園', beach: '海邊', city: '城市街道', forest: '森林', park: '草地公園', playground: '遊樂場', room: '家裡客廳', classroom: '教室', supermarket: '超市', sea: '海底', desert: '沙漠', mushroom: '蘑菇森林', candy: '糖果王國' }[s.scene];
  const T = { day: '白天', sunset: '黃昏', night: '晚上' }[s.time];
  const M = { happy: '歡樂', playful: '俏皮', epic: '熱血', calm: '溫馨', tense: '緊張', sad: '感傷' }[s.mood];
  $('scriptMeta').textContent = `${L}・${T}・${M}・${s.duration} 秒`;
  $('cast').replaceChildren(...s.characters.filter((c) => !c.extra).map((c) => {
    const el = document.createElement('span');
    el.className = 'chip cast';
    el.textContent = `${{ person: '🧒', cat: '🐱', dog: '🐶' }[c.kind]} ${c.name}`;
    return el;
  }));
  $('notes').replaceChildren(...notes.map((n) => Object.assign(document.createElement('li'), { textContent: n })));
  $('json').value = JSON.stringify(state.src, null, 1);
  $('jsonMsg').textContent = '';
  editor.load(structuredClone(state.src), s, { keep });
}

// ---------------------------------------------------------------- 播放
function seek(f) {
  state.frame = Math.max(0, Math.min(totalFrames() - 1, f));
  state.spoken = state.frame; // 拖動時間軸不補念之前的台詞
  state.offset = state.frame; state.start = performance.now();
  draw(state.frame, true);
}
function draw(f, force = false) {
  if (!state.model || state.exporting) return;
  if (!force && f === state.lastDrawn) return;
  state.lastDrawn = f;
  try { paint(f / FPS); }
  catch (e) { console.error('[動畫] 繪製失敗', e); }
  $('scrub').value = String(f);
  editor.mark(f / FPS);
  $('time').textContent = `${(f / FPS).toFixed(1)} / ${state.model.duration.toFixed(1)} 秒`;
}
function tick() {
  if (state.playing && state.model && !state.exporting) {
    const f = Math.floor(state.offset + ((performance.now() - state.start) / 1000) * FPS) % totalFrames();
    if (f < state.frame && state.sound) startAudio(0); // 迴圈回到開頭，聲音也重來
    if (f < state.frame) state.spoken = -1;
    state.frame = f;
    browserSpeech(f);
    draw(f);
  }
  requestAnimationFrame(tick);
}
function syncPlay() {
  $('play').textContent = state.playing ? '❚❚' : '▶';
  $('play').setAttribute('aria-label', state.playing ? '暫停' : '播放');
}
$('play').onclick = () => {
  state.playing = !state.playing;
  if (state.playing) { state.offset = state.frame; state.start = performance.now(); if (state.sound) startAudio(); }
  else stopAudio();
  syncPlay();
};
$('scrub').oninput = (e) => { state.playing = false; syncPlay(); stopAudio(); seek(Number(e.target.value)); };
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement?.tagName ?? '')) { e.preventDefault(); $('play').click(); }
});

// ---------------------------------------------------------------- 聲音
async function scoreBuffer(ac) {
  const key = state.script.title + JSON.stringify(state.script).length + (state.style.id === 'pixel' ? 'nes' : ''); // 像素風的片頭片尾不同
  if (state.buffers.has(key)) return state.buffers.get(key);
  const s = await buildScore(state.model, ac.sampleRate, { style: state.style.id });
  const buf = ac.createBuffer(2, s.left.length, s.sampleRate);
  buf.copyToChannel(s.left, 0); buf.copyToChannel(s.right, 1);
  state.buffers.set(key, buf);
  return buf;
}
/**
 * 開始播放配樂。fromFrame 沒給時從「配樂準備好那一刻」的畫面接著播：
 * 合成配樂要花一點時間，原本會倒回按下聲音鍵的那一格，台詞就被念兩次。
 */
async function startAudio(fromFrame) {
  if (!state.model) return;
  state.audio ??= new AudioContext();
  if (state.audio.state === 'suspended') await state.audio.resume();
  const buf = await scoreBuffer(state.audio);
  stopSource();
  const from = fromFrame ?? state.frame;
  const src = state.audio.createBufferSource();
  src.buffer = buf; src.connect(state.audio.destination);
  src.start(0, from / FPS);
  state.audioSrc = src;
  state.offset = from; state.start = performance.now();
}
function stopSource() { try { state.audioSrc?.stop(); } catch { /* 已停止 */ } state.audioSrc = null; }
function stopAudio() {
  stopSource();
  try { speechSynthesis.cancel(); } catch { /* 沒有語音功能 */ }
  state.spoken = state.frame;
}

// ---------------------------------------------------------------- 配音
/** 瀏覽器內建語音的音高（沒有 AI 配音時的預覽備援） */
const SPEECH_PITCH = { boy: 1.4, girl: 1.6, man: 0.9, woman: 1.2, 'old-man': 0.7, 'old-woman': 1.05, cat: 1.9, dog: 1.25 };
/** 沒有 AI 配音時，播放到台詞就用瀏覽器內建語音念出來（只在預覽，匯出的 MP4 沒有） */
function browserSpeech(f) {
  if (!state.sound || state.model.voices?.length || !('speechSynthesis' in window)) return;
  const t0 = (state.spoken + 1) / FPS, t1 = f / FPS;
  if (state.spoken >= f) return;
  state.spoken = f;
  const byId = state.model.byId;
  for (const a of state.script.actions) {
    if (!a.text || a.t < t0 || a.t > t1) continue;
    const u = new SpeechSynthesisUtterance(a.text);
    u.lang = 'zh-TW';
    u.pitch = Math.min(2, SPEECH_PITCH[byId[a.who]?.voice] ?? 1.2);
    u.rate = 1.1;
    const zh = speechSynthesis.getVoices().find((v) => /zh[-_]TW/i.test(v.lang)) ?? speechSynthesis.getVoices().find((v) => /^zh/i.test(v.lang));
    if (zh) u.voice = zh;
    speechSynthesis.speak(u);
  }
}
function syncVoice(text) {
  const has = state.model?.voices?.length > 0;
  $('voiceBtn').textContent = has ? '重新 AI 配音' : 'AI 配音';
  $('voiceBtn').disabled = state.voicing || !voiceLines(state.base ?? { actions: [], characters: [] }).length;
  $('voiceState').textContent = text || (has ? `已配音 ${state.model.voices.length} 句` : voiceLines(state.base).length ? '預覽時用瀏覽器語音念台詞；按「AI 配音」才會產生語音（會用 AI 額度，下載的 MP4 才有語音）' : '這部動畫沒有台詞');
}
/**
 * 同一份劇本（配音前）只配一次音：配好的語音記在記憶體，也存進瀏覽器（voice-store.js 的 IndexedDB），
 * 重新整理網頁、改天重開作品都直接套用，省 AI 額度。
 */
const voiceCache = new Map();
/** 先找記憶體，再找瀏覽器存的 */
async function cachedVoice(key, legacy) {
  if (voiceCache.has(key)) return voiceCache.get(key);
  let res = await loadVoice(await voiceKey(state.uid, key));
  if (!res?.clips?.length && legacy) res = await loadVoice(await voiceKey(state.uid, legacy));
  if (res?.clips?.length) voiceCache.set(key, res);
  return res?.clips?.length ? res : null;
}
/**
 * 配音的鑰匙：只看台詞（誰、用什麼聲音、說什麼），編輯器改時間、加別的動作都沿用同一份配音，不用再花額度。
 * legacy 是以前的鑰匙（整份劇本），舊作品配過的也找得到。
 */
const voiceKeyText = (lines) => JSON.stringify(lines.map((l) => [l.voice, l.speaker, l.text]));
const legacyKeyText = (base) => JSON.stringify(base, (k, v) => (k === 'gen' ? undefined : v));
/**
 * 整部動畫的台詞一次請 AI 配音；失敗時保留瀏覽器語音預覽。
 * 只有按「AI 配音」按鈕才會真的呼叫 AI（省額度）；生成動畫、打開作品、套用 JSON 時用 cacheOnly，
 * 配過同一份劇本（記憶體或瀏覽器存的）就直接套用，沒配過就不動。force（按「重新 AI 配音」）時不用存的。
 * 進行中的配音存在 state.voicing（Promise），下載 MP4 會先等它完成。
 */
function voiceUp({ force = false, cacheOnly = false } = {}) {
  const lines = voiceLines(state.base);
  if (!lines.length) return null;
  const base = state.base, key = voiceKeyText(lines), legacy = legacyKeyText(base);
  if (state.voicing && !cacheOnly) { state.voiceNext = state.base; return state.voicing; } // 正在配別部，配完再接著配這部
  const apply = (res) => {
    if (state.base !== base) return; // 配音期間換了別的劇本
    const secs = res.clips.map((c) => (c ? decodePcm(c.pcm).length / c.sampleRate : null));
    const script = retimeForVoices(base, lines, secs);
    const wasPlaying = state.playing;
    setScript(script, attachVoices(script, lines, res.clips));
    seek(0);
    state.playing = wasPlaying; syncPlay();
    $('scriptMeta').textContent = $('scriptMeta').textContent.replace(/[\d.]+ 秒$/, `${script.duration.toFixed(1)} 秒`);
    if (state.sound && state.playing) startAudio(0);
    syncVoice(res.saved ? `已套用先前的 AI 配音（${res.clips.filter(Boolean).length} 句，${res.model ?? 'Gemini'}）；要重配請按「重新 AI 配音」`
      : `AI 配音完成（${res.clips.filter(Boolean).length} 句，${res.model ?? 'Gemini'}${res.usage ? `，今天已用 ${res.usage.used}／${res.usage.limit} 字` : ''}）；已存在這個瀏覽器，下載的 MP4 也有語音`);
  };
  if (cacheOnly || !force) {
    const p = cachedVoice(key, legacy).then((res) => {
      if (res) { apply({ ...res, saved: true }); return true; }
      return false;
    });
    if (cacheOnly) return p;
    if (!state.voicing) {
      state.voicing = p.then((hit) => { state.voicing = null; return hit ? null : voiceUp({ force: true }); });
      return state.voicing;
    }
  }
  if (!state.bridge) { syncVoice('從 Claude Flow 登入後才能用 AI 配音；預覽時先用瀏覽器語音。'); return null; }
  syncVoice('AI 配音中…（約 5～15 秒）');
  $('voiceBtn').disabled = true;
  state.voicing = (async () => {
    try {
      const res = await state.bridge.speak(lines.map(({ text, speaker, voice }) => ({ text, speaker, voice })), { mood: base.mood, geminiKey: readKey(state.uid) });
      if (!res.available || !res.clips?.length) { if (state.base === base) syncVoice(res.reason ?? 'AI 配音失敗，預覽時先用瀏覽器語音。'); return; }
      voiceCache.set(key, res);
      apply(res);
      saveVoice(await voiceKey(state.uid, key), res);
    } catch (e) {
      console.error(e);
      if (state.base === base) syncVoice('AI 配音失敗，預覽時先用瀏覽器語音。');
    } finally {
      state.voicing = null;
      $('voiceBtn').disabled = false;
      const next = state.voiceNext; state.voiceNext = null;
      if (next && next === state.base && next !== base) voiceUp();
    }
  })();
  return state.voicing;
}
// 第一次按用快取（配過就直接套用）；已經有配音時按「重新 AI 配音」才重新請 AI 配
$('voiceBtn').onclick = () => voiceUp({ force: state.model?.voices?.length > 0 });
$('sound').onclick = () => {
  state.sound = !state.sound;
  $('sound').textContent = state.sound ? '🔊' : '🔇';
  $('sound').setAttribute('aria-pressed', String(state.sound));
  $('sound').setAttribute('aria-label', state.sound ? '關閉聲音' : '開啟聲音');
  if (state.sound && state.playing) startAudio(); else stopAudio();
};

// ---------------------------------------------------------------- 畫風
const thumbCanvases = new Map();
function buildStylePicker() {
  $('styles').replaceChildren(...STYLES.map((s) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'style-opt'; b.setAttribute('role', 'radio');
    const c = document.createElement('canvas'); c.width = 384; c.height = 216;
    thumbCanvases.set(s.id, c);
    b.append(c, Object.assign(document.createElement('strong'), { textContent: s.name }), Object.assign(document.createElement('span'), { textContent: s.blurb }));
    b.onclick = () => { if (state.exporting) return; state.style = s; store.set('animate-style', s.id); markStyle(); draw(state.frame, true); if (is3d(s)) load3dStyle(); };
    b.dataset.id = s.id;
    return b;
  }));
  markStyle();
}
/** 換畫風（範例可指定畫風） */
function pickStyle(id) { const s = styleOf(id); if (!s || state.exporting) return; state.style = s; store.set('animate-style', s.id); markStyle(); if (is3d(s)) load3dStyle(); }
function markStyle() { for (const b of $('styles').children) b.setAttribute('aria-checked', String(b.dataset.id === state.style.id)); }
/** 縮圖：每種畫風畫同一格（劇本 40% 的位置），先畫在全尺寸暫存畫布再縮小 */
function renderThumbs() {
  const tmp = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = tmp.getContext('2d');
  const t = Math.round(state.model.duration * 0.4 * FPS) / FPS;
  for (const s of STYLES) {
    try { renderFrame(g, state.model, s, t); } catch (e) { console.error(e); continue; }
    const c = thumbCanvases.get(s.id), cg = c.getContext('2d');
    cg.imageSmoothingQuality = 'high';
    cg.drawImage(tmp, 0, 0, c.width, c.height);
  }
}

// ---------------------------------------------------------------- 下載
const safeName = () => `${state.script.title}_${state.style.name}`.replace(/[\\/:*?"<>|\s]+/g, '');
$('png').onclick = () => {
  draw(state.frame, true);
  output().toBlob((b) => b && downloadBlob(b, `${safeName()}_${(state.frame / FPS).toFixed(1)}秒.png`), 'image/png');
};
$('mp4').onclick = async () => {
  if (!state.model || state.exporting) return;
  if (!canExportMp4()) { msg('exportMsg', '這個瀏覽器不支援在本機產生影片，請改用最新版 Chrome、Edge 或 Safari。', 'error'); return; }
  const wasPlaying = state.playing;
  state.playing = false; syncPlay(); stopAudio();
  state.exporting = true; setBusy(true);
  if (state.voicing) { msg('exportMsg', 'AI 配音還在進行，完成後就開始產生影片…', 'ok'); await state.voicing; } // 配音好了才匯出，MP4 才有語音
  await prepareEmotes(state.model.script); // 動態表情還沒下載完就先等
  await loadPixelArt();
  if (is3d(state.style)) await state.style.ready(state.model.script.characters, state.model.script.props, state.model.script.scene); // 3D 模型還沒下載完就先等，免得匯出成 2D 的人
  else await prepareDinos(state.model.script.characters); // 2D 畫風的恐龍也是 3D 模型算圖
  state.abort = new AbortController();
  $('progress').hidden = false; $('exportMsg').hidden = true;
  const t0 = performance.now();
  const [w, h] = $('res').value === '1080' ? [1920, 1080] : [1280, 720];
  try {
    const res = await exportMp4({
      draw: (t) => paint(t),
      source: output(), frames: totalFrames(), fps: FPS, width: w, height: h, signal: state.abort.signal,
      score: () => buildScore(state.model, 48000, { style: state.style.id }),
      onProgress: (pct, label) => { $('bar').style.width = pct + '%'; $('progressLabel').textContent = label; },
    });
    const name = `${safeName()}.mp4`;
    downloadBlob(res.blob, name);
    msg('exportMsg', `已下載 ${name}，${(res.blob.size / 1048576).toFixed(1)} MB，花了 ${((performance.now() - t0) / 1000).toFixed(0)} 秒${res.audio === 'none' ? '（這個瀏覽器無法編碼聲音，影片沒有配樂）' : ''}`, 'ok');
  } catch (e) {
    if (e?.name !== 'AbortError') { console.error(e); msg('exportMsg', e?.message ?? '匯出失敗', 'error'); }
  } finally {
    state.exporting = false; state.abort = null; setBusy(false);
    $('progress').hidden = true;
    draw(state.frame, true);
    if (wasPlaying) { state.playing = true; state.offset = state.frame; state.start = performance.now(); syncPlay(); }
  }
};
$('cancel').onclick = () => state.abort?.abort();
function setBusy(b) { for (const id of ['mp4', 'png', 'generate', 'applyJson', 'play', 'scrub']) $(id).disabled = b; }
function msg(id, text, kind) { const el = $(id); el.hidden = !text; el.textContent = text ?? ''; el.className = `alert ${kind ?? ''}`; }

// ---------------------------------------------------------------- 生成
$('generate').onclick = async () => {
  const prompt = $('prompt').value.trim();
  if (!prompt) { msg('genMsg', '先寫一兩句你想看的故事。', 'error'); $('prompt').focus(); return; }
  if (!state.bridge) { msg('genMsg', '要從 Claude Flow 登入後才能用 AI 生成；可以先試試下面的範例。', 'error'); return; }
  $('generate').disabled = true;
  msg('genMsg', '', '');
  screenMsg('<span class="spin"></span>正在寫劇本…（約 10～30 秒）');
  try {
    const members = [...state.castSel].map((id) => state.cast.find((c) => c.id === id)).filter(Boolean);
    const res = await state.bridge.writeScript(prompt + castPrompt(members), { duration: Number($('dur').value), geminiKey: readKey(state.uid) });
    if (!res.available) { msg('genMsg', res.reason ?? '生成失敗，請再試一次。', 'error'); return; }
    load(castScript(res.script, members), { prompt });
    if (res.note) $('notes').prepend(Object.assign(document.createElement('li'), { textContent: res.note }));
    msg('genMsg', `完成！用的模型：${res.model ?? 'Gemini'}`, 'ok');
    voiceUp({ cacheOnly: true }); // 不自動請 AI 配音（省額度），要配音按「AI 配音」
  } catch (e) {
    console.error(e);
    msg('genMsg', e?.message ?? '生成失敗，請再試一次。', 'error');
  } finally {
    $('generate').disabled = false;
    screenMsg(null);
  }
};
function screenMsg(html) { const el = $('screenMsg'); el.hidden = !html; el.innerHTML = html ?? ''; }

/** 編輯後套用：沿用原本的提示詞（作品清單裡是同一部，不另存一份） */
function applyEdit(src) {
  load(src, { prompt: state.prompt || '（手動編輯）', keep: true });
  voiceUp({ cacheOnly: true });
}
$('applyJson').onclick = () => {
  const box = $('json'), text = box.value;
  let raw;
  try { raw = JSON.parse(text); }
  catch (e) {
    const { pos, msg } = jsonErrorAt(text, e);
    $('jsonMsg').textContent = msg;
    if (pos !== null) { box.focus(); box.setSelectionRange(Math.max(0, pos - 1), Math.min(text.length, pos + 1)); }
    return;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { $('jsonMsg').textContent = '最外層要是一個 { … } 物件'; return; }
  applyEdit(raw);
  $('jsonMsg').textContent = '已套用';
};

// ---------------------------------------------------------------- 範例與作品
$('samples').replaceChildren(...SAMPLES.map((s) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'chip', textContent: s.prompt });
  b.onclick = () => { $('prompt').value = s.prompt; if (s.style) pickStyle(s.style); load(s.script, { prompt: s.prompt, save: false }); msg('genMsg', '這是事先寫好的範例劇本；按「生成動畫」會請 AI 重新寫一份。', 'ok'); };
  return b;
}));
const worksKey = () => `animate-works:${state.uid}`;
function saveWork(script, prompt, src) {
  const list = store.get(worksKey(), []).filter((w) => w.script.title !== script.title || w.prompt !== prompt);
  list.unshift({ at: Date.now(), prompt, script, ...(src ? { src } : {}) });
  store.set(worksKey(), list.slice(0, 12));
  renderWorks();
}
function renderWorks() {
  $('works').replaceChildren(...store.get(worksKey(), []).map((w, i) => {
    const li = document.createElement('li');
    const open = Object.assign(document.createElement('button'), { type: 'button', className: 'open', textContent: `${w.script.title}　${new Date(w.at).toLocaleDateString('zh-TW')}`, title: w.prompt });
    open.onclick = () => { $('prompt').value = w.prompt.startsWith('（') ? '' : w.prompt; load(w.src ?? w.script, { prompt: w.prompt, save: false }); voiceUp({ cacheOnly: true }); };
    const del = Object.assign(document.createElement('button'), { type: 'button', className: 'btn ghost small', textContent: '刪除' });
    del.onclick = () => { const l = store.get(worksKey(), []); l.splice(i, 1); store.set(worksKey(), l); renderWorks(); };
    li.append(open, del);
    return li;
  }));
}

// ---------------------------------------------------------------- 金鑰
function syncKey() {
  const k = readKey(state.uid);
  $('keyState').textContent = k ? '（使用你自己的金鑰）' : '（使用網站的金鑰）';
  $('key').value = '';
  $('key').placeholder = k ? `已儲存（…${k.slice(-4)}）` : 'AIza…';
}
$('saveKey').onclick = () => { const v = $('key').value.trim(); if (!v) return; saveKey(state.uid, v); syncKey(); };
$('clearKey').onclick = () => { saveKey(state.uid, ''); syncKey(); };

// ---------------------------------------------------------------- 啟動
buildStylePicker();
load(SAMPLES[0].script, { prompt: SAMPLES[0].prompt, save: false });
requestAnimationFrame(tick);
renderWorks(); syncKey();

// ---------------------------------------------------------------- 角色建立與演員班底
state.cast = []; state.castSel = new Set();
const creator = initCreator({ store, uid: () => state.uid, onChange: (cast) => { state.cast = cast; renderCastPick(); },
  speak: (lines) => (state.bridge ? state.bridge.speak(lines, { geminiKey: readKey(state.uid) }) : Promise.resolve({ available: false, reason: '從 Claude Flow 登入後才能試聽' })),
  readLook: async (image) => state.bridge?.readLook?.(image, { geminiKey: readKey(state.uid) }) });
function renderCastPick() {
  for (const id of [...state.castSel]) if (!state.cast.some((c) => c.id === id)) state.castSel.delete(id);
  $('castPick').hidden = !state.cast.length;
  $('castChips').replaceChildren(...state.cast.map((c) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'chip', textContent: c.name });
    b.setAttribute('aria-pressed', String(state.castSel.has(c.id)));
    b.onclick = () => {
      if (state.castSel.has(c.id)) state.castSel.delete(c.id);
      else if (state.castSel.size < 5) state.castSel.add(c.id);
      renderCastPick();
    };
    return b;
  }));
}
/** 頁面切換：#cast 是角色建立 */
function route() {
  const cast = location.hash === '#cast';
  $('studioView').hidden = cast; $('castView').hidden = !cast;
  $('tabStudio').toggleAttribute('aria-current', !cast); $('tabCast').toggleAttribute('aria-current', cast);
  (cast ? $('tabCast') : $('tabStudio')).setAttribute('aria-current', 'page');
  if (cast) { state.playing = false; syncPlay(); creator.show(); }
}
window.addEventListener('hashchange', route);
route();
// 擴充道具的圖與手繪繪本風的素材載入完成後，重畫縮圖與目前畫面
Promise.all([loadFluent(), sketch.ready()]).then(() => { renderThumbs(); draw(state.frame, true); });
/** 3D 動畫風：選到這個畫風才下載 three.js 與動畫（約 1 MB），角色模型依劇本再載；每載完一個就重畫 */
onEmoteLoaded(() => draw(state.frame, true));
onModelLoaded(() => draw(state.frame, true)); // 3D 畫風的角色、2D 畫風的恐龍模型
onDinoLoaded(() => draw(state.frame, true));
function load3dStyle() { return state.style.ready(state.model?.script.characters, state.model?.script.props, state.model?.script.scene).then(() => { renderThumbs(); draw(state.frame, true); }); }
if (is3d(state.style)) load3dStyle();
// 動物頭（兔子、熊貓…，所有畫風都用）載入完成後重畫（載入前先畫成狗頭）
loadAnimalHeads().then(() => { renderThumbs(); draw(state.frame, true); });
loadPixelArt().then(() => { renderThumbs(); draw(state.frame, true); }); // 像素風的背景零件與表情泡泡
// 電影感特效：動畫先畫出來，再在背景載入 PixiJS（約 1.1 MB）
state.fxOn = store.get('animate-fx', true);
function syncFx() {
  if (!state.fx) return;
  $('fxLabel').hidden = false;
  $('fxToggle').checked = state.fxOn;
  view.style.display = fxActive() ? 'none' : '';
  state.fx.canvas.style.display = fxActive() ? '' : 'none';
  draw(state.frame, true);
}
$('fxToggle').onchange = (e) => { state.fxOn = e.target.checked; store.set('animate-fx', state.fxOn); syncFx(); };
createPostFx(view).then((fx) => {
  if (!fx) return;
  state.fx = fx;
  fx.canvas.setAttribute('aria-label', '動畫預覽');
  view.after(fx.canvas);
  syncFx();
}).catch((e) => console.warn('[特效] 無法啟用', e));
waitForBridge(8000).then((b) => {
  if (!b) return;
  state.bridge = b; state.uid = b.uid ?? 'local';
  renderWorks(); syncKey(); creator.refresh();
  cloud.start(b);
});
