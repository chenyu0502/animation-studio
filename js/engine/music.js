// 配樂與音效：全部用 Web Audio 合成（OfflineAudioContext），依劇本的情緒選曲風，
// 角色丟東西、撞到、跳起來、說話時自動加上音效。同一份劇本每次合成的結果都一樣。
import { STEP_SURFACE, loadSfx, sfxClip, pickJingles, loadJingles, jingleClip, pickBgm, loadBgm, bgmClip, pickAmbience, loadAmbience, ambClip } from './sfx.js';
import { RNG } from './core.js';

const MOODS = {
  happy: { bpm: 120, root: 60, scale: [0, 2, 4, 7, 9], prog: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], drums: 'pop', lead: 'triangle', pad: 0.05 },
  playful: { bpm: 132, root: 65, scale: [0, 2, 4, 7, 9], prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], drums: 'tick', lead: 'square', pad: 0.03 },
  epic: { bpm: 100, root: 50, scale: [0, 2, 3, 7, 10], prog: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]], drums: 'toms', lead: 'sawtooth', pad: 0.08 },
  calm: { bpm: 84, root: 55, scale: [0, 2, 4, 7, 9], prog: [[0, 4, 7], [4, 7, 11], [5, 9, 12], [7, 11, 14]], drums: 'none', lead: 'sine', pad: 0.09 },
  tense: { bpm: 112, root: 57, scale: [0, 2, 3, 7, 8], prog: [[0, 3, 7], [0, 3, 7], [8, 12, 15], [7, 11, 14]], drums: 'pulse', lead: 'square', pad: 0.06 },
  sad: { bpm: 72, root: 57, scale: [0, 2, 3, 7, 10], prog: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]], drums: 'none', lead: 'triangle', pad: 0.09 },
};

/** 背景音樂錄音（-18 LUFS）在音樂匯流排上的音量，和合成旋律大致一樣大聲 */
const BGM_LEVEL = 0.9;
/** 環境音（-20 LUFS）的整體音量：比背景音樂小約 12 dB，聽得到但不搶戲 */
const AMB_LEVEL = 0.18;

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

/**
 * @param {object} model compile() 的結果
 * @param {number} sampleRate
 * @param {{style?: string, synth?: boolean}} [opt] 畫風代號（像素風的片頭片尾用 8-bit）；synth 強制用合成的旋律
 * @returns {Promise<{left: Float32Array, right: Float32Array, sampleRate: number}>}
 */
export async function buildScore(model, sampleRate = 48000, opt = {}) {
  const s = model.script, M = MOODS[s.mood] ?? MOODS.happy;
  const dur = model.duration, len = Math.ceil((dur + 0.05) * sampleRate);
  const jingles = pickJingles(s, dur, opt.style);
  const bgmName = opt.synth ? null : pickBgm(s);
  const amb = pickAmbience(s);
  await Promise.all([loadSfx(), jingles && loadJingles([jingles.intro, jingles.outro]), loadBgm(bgmName), loadAmbience(amb.map((a) => a.name))]); // 錄音（第一次才下載，之後直接用）
  const ac = new OfflineAudioContext(2, len, sampleRate);
  const master = ac.createGain(); master.gain.value = 0.9;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
  master.connect(comp); comp.connect(ac.destination);
  const music = ac.createGain(); music.gain.value = 0.55; music.connect(master);
  const sfxBus = ac.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  const R = RNG('score', s.title, s.mood);
  const noise = (() => { const b = ac.createBuffer(1, sampleRate, sampleRate), d = b.getChannelData(0), r = RNG('noise'); for (let i = 0; i < d.length; i++) d[i] = r.f() * 2 - 1; return b; })();

  const tone = (t, f, d, { type = 'triangle', vol = 0.2, a = 0.01, rel = 0.15, bus = music, pan = 0, slideTo = null } = {}) => {
    if (t >= dur) return;
    const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.setValueAtTime(vol, t + Math.max(a, d - rel)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + rel);
    p.pan.value = pan;
    o.connect(g); g.connect(p); p.connect(bus);
    o.start(t); o.stop(Math.min(dur + 0.05, t + d + rel + 0.05));
  };
  const hiss = (t, d, { vol = 0.2, type = 'highpass', f = 6000, f2 = null, q = 1, bus = music } = {}) => {
    if (t >= dur) return;
    const src = ac.createBufferSource(), flt = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noise; flt.type = type; flt.frequency.setValueAtTime(f, t); flt.Q.value = q;
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(flt); flt.connect(g); g.connect(bus);
    src.start(t, R.r(0, 0.5)); src.stop(Math.min(dur + 0.05, t + d + 0.02));
  };

  // ---- 音樂 ----
  // 有背景音樂錄音（OpenGameArt 循環曲）就用錄音，比片長短時整首循環，最後 1.2 秒淡出；
  // 沒有（載入失敗、Node 測試、劇本寫 music: "none"）才用下面合成的旋律。
  const rec = bgmClip(bgmName);
  if (rec) {
    const b = ac.createBuffer(2, rec.left.length, rec.rate);
    b.copyToChannel(rec.left, 0); b.copyToChannel(rec.right, 1);
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = b; src.loop = b.duration < dur;
    g.gain.setValueAtTime(BGM_LEVEL, 0); g.gain.setValueAtTime(BGM_LEVEL, Math.max(0, dur - 1.2)); g.gain.linearRampToValueAtTime(0.0001, dur);
    src.connect(g); g.connect(music); src.start(0); src.stop(dur + 0.05);
  }
  // ---- 環境音 ----
  // 鳥叫、海浪、雨聲等循環錄音，開頭 1 秒淡入、結尾 1.2 秒淡出；不經過音樂匯流排，配音時不壓低。
  // 每層從不同位置開始播，同一段錄音不會每部片都從同一聲鳥叫開始。
  if (amb.length) {
    const ambBus = ac.createGain(); ambBus.gain.value = AMB_LEVEL; ambBus.connect(master);
    for (const { name, vol } of amb) {
      const clip = ambClip(name);
      if (!clip) continue;
      const b = ac.createBuffer(1, clip.data.length, clip.rate); b.copyToChannel(clip.data, 0);
      const src = ac.createBufferSource(), g = ac.createGain();
      src.buffer = b; src.loop = true;
      g.gain.setValueAtTime(0.0001, 0); g.gain.linearRampToValueAtTime(vol, Math.min(1, dur / 3));
      g.gain.setValueAtTime(vol, Math.max(1, dur - 1.2)); g.gain.linearRampToValueAtTime(0.0001, dur);
      src.connect(g); g.connect(ambBus); src.start(0, RNG('amb', s.title, name).r(0, b.duration)); src.stop(dur + 0.05);
    }
  }
  const beat = 60 / M.bpm, bar = beat * 4;
  const bars = rec ? 0 : Math.ceil(dur / bar);
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar, chord = M.prog[b % M.prog.length], last = b === bars - 1;
    // 和弦墊底
    for (const n of chord) tone(t0, hz(M.root + n), bar * 0.95, { type: 'sine', vol: M.pad, a: 0.3, rel: 0.4, pan: (n % 2) * 0.3 - 0.15 });
    // 低音
    for (let k = 0; k < (M.drums === 'none' ? 2 : 4); k++) tone(t0 + k * (M.drums === 'none' ? bar / 2 : beat), hz(M.root - 24 + chord[0]), beat * 0.8, { type: 'triangle', vol: 0.22, rel: 0.1 });
    // 旋律：八分音符，從和弦音與五聲音階挑
    if (!last) for (let k = 0; k < 8; k++) {
      if (R.f() < (M.bpm < 90 ? 0.45 : 0.3)) continue;
      const pool = R.f() < 0.6 ? chord : M.scale;
      const n = M.root + 12 + R.pick(pool) + (R.f() < 0.2 ? 12 : 0);
      tone(t0 + k * beat / 2, hz(n), beat * (R.f() < 0.3 ? 0.9 : 0.4), { type: M.lead, vol: M.lead === 'square' || M.lead === 'sawtooth' ? 0.06 : 0.13, rel: 0.12, pan: 0.15 });
    } else tone(t0, hz(M.root + 12), bar, { type: M.lead, vol: 0.12, rel: 0.6 });
    // 鼓
    for (let k = 0; k < 8; k++) {
      const t = t0 + k * beat / 2;
      if (M.drums === 'pop') {
        if (k % 4 === 0) tone(t, 120, 0.12, { type: 'sine', vol: 0.5, slideTo: 45, rel: 0.05 });
        if (k % 4 === 2) hiss(t, 0.14, { vol: 0.28, type: 'bandpass', f: 1800 });
        hiss(t, 0.04, { vol: 0.08 });
      } else if (M.drums === 'tick') {
        if (k % 2 === 0) tone(t, 900, 0.03, { type: 'square', vol: 0.05, rel: 0.02 });
        if (k % 4 === 0) tone(t, 110, 0.1, { type: 'sine', vol: 0.4, slideTo: 50, rel: 0.05 });
      } else if (M.drums === 'toms') {
        if (k % 4 === 0) tone(t, 90, 0.3, { type: 'sine', vol: 0.55, slideTo: 40, rel: 0.1 });
        if (k === 6 || k === 7) tone(t, 140, 0.15, { type: 'sine', vol: 0.3, slideTo: 70, rel: 0.05 });
      } else if (M.drums === 'pulse') {
        tone(t, hz(M.root - 12 + chord[0]), beat * 0.35, { type: 'sawtooth', vol: 0.05, rel: 0.03 });
        if (k % 2 === 1) hiss(t, 0.03, { vol: 0.07 });
      }
    }
  }

  // ---- 片頭片尾 ----
  // 片頭：開場播一段上行的短旋律，背景音樂先壓低、播完再慢慢進來。
  // 片尾：在最後 0.5 秒淡出之前收完，播的時候背景音樂壓低。沒有錄音（載入失敗、Node）就不加。
  if (jingles) {
    // 比背景音樂大聲一些；太大聲會把整體音量正規化往下拉，音樂就變小
    const jBus = ac.createGain(); jBus.gain.value = 0.4; jBus.connect(master);
    const base = music.gain.value, A = jingleClip(jingles.intro), B = jingleClip(jingles.outro);
    const put = (clip, t) => { const b = ac.createBuffer(1, clip.data.length, clip.rate); b.copyToChannel(clip.data, 0); const src = ac.createBufferSource(); src.buffer = b; src.connect(jBus); src.start(t); };
    if (A) {
      const end = 0.05 + A.data.length / A.rate * 0.6; // 錄音後段是殘響，音樂可以先回來
      put(A, 0.05); music.gain.setValueAtTime(base * 0.2, 0); music.gain.setTargetAtTime(base, end, 0.35);
    }
    if (B) {
      const L = B.data.length / B.rate, t = Math.max(1.5, dur - 0.5 - L * 0.85);
      put(B, t); music.gain.setTargetAtTime(base * 0.25, Math.max(0, t - 0.25), 0.08);
    }
  }

  // ---- 配音 ----
  // model.voices：[{ t, data: Float32Array, rate }]（見 voice.js 的 attachVoices）。
  // 有人說話時背景音樂降到約三分之一，說完再慢慢回來；配了音的台詞不再加「嗶嗶」的說話音效。
  const voices = [...(model.voices ?? [])].filter((v) => v.t < dur).sort((a, b) => a.t - b.t);
  if (voices.length) {
    const voiceBus = ac.createGain(); voiceBus.gain.value = 1.6; voiceBus.connect(master);
    const base = music.gain.value;
    for (const v of voices) {
      const b = ac.createBuffer(1, v.data.length, v.rate);
      b.copyToChannel(v.data, 0);
      const src = ac.createBufferSource(); src.buffer = b; src.connect(voiceBus); src.start(v.t);
      const end = v.t + v.data.length / v.rate;
      music.gain.setTargetAtTime(base * 0.35, Math.max(0, v.t - 0.12), 0.05);
      music.gain.setTargetAtTime(base, end + 0.05, 0.25);
    }
  }
  const voiced = (t) => voices.some((v) => Math.abs(v.t - t) < 0.3);

  // ---- 音效 ----
  // 有錄音的用錄音（Kenney），音量依種類調整；腳步聲很輕，只是讓走路有質感
  const LEVEL = { step: 0.3, hit: 0.75, thud: 0.7, pop: 0.45, pickup: 0.5, chime: 0.4, question: 0.4, sparkle: 0.35, hearts: 0.4, confetti: 0.45,
    book: 0.5, cloth: 0.35, creak: 0.4, 'door-open': 0.55, 'door-close': 0.55,
    // OpenGameArt 錄音
    'roar-big': 0.95, 'roar-small': 0.75, stomp: 0.8, whoosh: 0.45, boing: 0.4, munch: 0.5, splash: 0.6, thunder: 0.8, firework: 0.75,
    // Freesound 錄音：動物叫聲、交通工具、人的反應聲（不說話的聲音，比台詞小聲）
    call: 0.55, engine: 0.55, siren: 0.45, horn: 0.4, 'bus-brake': 0.45, bell: 0.45,
    laugh: 0.4, gasp: 0.4, scream: 0.35, cheer: 0.4, cry: 0.35, sigh: 0.35, hmm: 0.35, yawn: 0.35, snore: 0.3, clap: 0.4 };
  /** 叫聲各自的音量（大型動物大聲、小動物小聲） */
  const CALL_LEVEL = { 'voice-cow': 1.1, 'voice-elephant': 1.15, 'voice-growl': 1.15, 'voice-rooster': 1.05, 'voice-mouse': 0.75, 'voice-bee': 0.7, 'voice-snake': 0.7, 'voice-bird': 0.8 };
  // 同一種事件依情況選不同的錄音：暴龍、龍的吼聲低沉，迅猛龍、老虎尖一點；海邊、海底跌倒是水花聲
  // 動物的叫聲（call）依角色種類挑 voice-*（compile.js 的 voiceOf）
  const clipName = (e) => e.kind === 'step' ? 'step-' + surface : e.kind === 'roar' ? (e.big ? 'roar-big' : 'roar-small') : e.kind === 'call' ? e.voice
    : e.kind === 'thud' && e.fall && ['beach', 'sea'].includes(s.scene) ? 'splash' : e.kind;
  const surface = STEP_SURFACE[s.scene] ?? 'grass';
  const play = (clip, t, vol, pan = 0, rate = 1) => {
    if (t >= dur) return;
    const b = ac.createBuffer(1, clip.data.length, clip.rate); b.copyToChannel(clip.data, 0);
    const src = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner();
    src.buffer = b; src.playbackRate.value = rate; g.gain.value = vol; p.pan.value = pan;
    src.connect(g); g.connect(p); p.connect(sfxBus); src.start(t);
  };
  /** 引擎聲、鳴笛的錄音：聲道從 pan 移到 pan2（車子開過畫面），進場時漸弱停下、離場時漸強再遠去；比錄音長就循環 */
  const drive = (clip, e, t, vol) => {
    const d = Math.min(e.dur ?? 2, dur - t);
    if (d <= 0.05) return;
    const b = ac.createBuffer(1, clip.data.length, clip.rate); b.copyToChannel(clip.data, 0);
    const src = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner();
    src.buffer = b; src.loop = b.duration < d + 0.3; src.playbackRate.value = e.big && e.kind === 'engine' ? 0.8 : 1; // 公車、卡車的引擎低沉一點
    p.pan.setValueAtTime(e.pan ?? 0, t); p.pan.linearRampToValueAtTime(e.pan2 ?? 0, t + d);
    g.gain.setValueAtTime(0.0001, t);
    if (e.leaving) { g.gain.linearRampToValueAtTime(vol, t + d * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + d); }
    else { g.gain.linearRampToValueAtTime(vol, t + d * 0.25); g.gain.setValueAtTime(vol, t + d * 0.6); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.15); }
    src.connect(g); g.connect(p); p.connect(sfxBus); src.start(t); src.stop(Math.min(dur + 0.05, t + d + 0.2));
  };
  for (const e of model.sfx) {
    const t = e.t, bus = sfxBus;
    if ((e.kind === 'blip' || e.talk) && voiced(t)) continue; // 有配音的台詞：不加嗶嗶聲、也不加動物叫聲
    // 音量：種類的基準 × 輕聲（躡手躡腳）× 距離（e.vol：在畫面外的越遠越小聲，越走越近就越大聲）；左右聲道跟著角色在畫面的位置（e.pan）
    const name = clipName(e), clip = name && sfxClip(name, t, e.who);
    if (clip) {
      const vol = (LEVEL[name] ?? LEVEL[e.kind] ?? 0.5) * (CALL_LEVEL[name] ?? 1) * (e.soft ? 0.5 : 1) * (e.vol ?? 1);
      if (e.kind === 'engine' || e.kind === 'siren') { drive(clip, e, t, vol); continue; }
      play(clip, t, vol, e.pan ?? 0, e.big && (e.kind === 'horn' || e.kind === 'bus-brake') ? 0.82 : 1); // 公車的喇叭低一點
      // 大隻的吼聲：錄音底下再墊一層很低的聲音，聽起來更巨大
      if (name === 'roar-big') tone(t, 55, Math.min(dur - t, (e.dur ?? 1.3) * 0.9), { type: 'sine', vol: 0.18 * (e.vol ?? 1), slideTo: 38, a: 0.06, rel: 0.25, bus, pan: e.pan ?? 0 });
      continue;
    }
    switch (e.kind) {
      case 'pickup': case 'question': case 'sparkle': case 'hearts': case 'confetti': tone(t, 500, 0.08, { type: 'sine', vol: 0.25, slideTo: 1100, rel: 0.04, bus }); break;
      case 'whoosh': hiss(t, 0.3, { vol: 0.35, type: 'bandpass', f: 600, f2: 3000, q: 2, bus }); break;
      case 'hit': hiss(t, 0.18, { vol: 0.6, type: 'lowpass', f: 2500, bus }); tone(t, 160, 0.15, { type: 'sine', vol: 0.6, slideTo: 50, rel: 0.05, bus }); break;
      case 'roar': { // 吼叫：兩個鋸齒波，音高先升後降，經過低通濾波，再用 25 Hz 左右的顫動做出喉嚨的粗糙感；底下一層低頻雜訊。暴龍低沉、迅猛龍尖一點
        const d = e.dur ?? 1.3, f0 = e.big ? 75 : 210, end = Math.min(dur, t + d + 0.3);
        if (t >= dur) break;
        const flt = ac.createBiquadFilter(), g = ac.createGain(), am = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
        flt.type = 'lowpass'; flt.frequency.setValueAtTime(e.big ? 700 : 1800, t); flt.frequency.linearRampToValueAtTime(e.big ? 1300 : 3200, t + d * 0.3); flt.frequency.linearRampToValueAtTime(e.big ? 450 : 1200, t + d);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.24, t + 0.12); g.gain.setValueAtTime(0.24, t + d * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
        lfo.frequency.setValueAtTime(e.big ? 24 : 31, t); lg.gain.value = 0.45; am.gain.value = 0.6;
        lfo.connect(lg); lg.connect(am.gain);
        for (const det of [1, 1.013]) {
          const o = ac.createOscillator();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(f0 * det, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.7 * det, t + d * 0.3); o.frequency.exponentialRampToValueAtTime(f0 * 0.8 * det, t + d);
          o.connect(flt); o.start(t); o.stop(end);
        }
        flt.connect(am); am.connect(g); g.connect(bus);
        lfo.start(t); lfo.stop(end);
        hiss(t, d + 0.2, { vol: 0.22, type: 'lowpass', f: e.big ? 500 : 1500, f2: e.big ? 150 : 500, bus });
        tone(t, e.big ? 55 : 90, d, { type: 'sine', vol: 0.2, slideTo: e.big ? 38 : 60, a: 0.08, rel: 0.2, bus });
        break;
      }
      case 'stomp': tone(t, 70, 0.3, { type: 'sine', vol: 0.55 * (e.vol ?? 1), slideTo: 30, rel: 0.1, bus, pan: e.pan ?? 0 }); hiss(t, 0.12, { vol: 0.15 * (e.vol ?? 1), type: 'lowpass', f: 400, bus }); break;
      case 'thunder': hiss(t, 2.5, { vol: 0.45, type: 'lowpass', f: 800, f2: 120, bus }); tone(t, 50, 2, { type: 'sine', vol: 0.25, slideTo: 32, a: 0.05, rel: 0.6, bus }); break;
      case 'firework': tone(t, 300, 0.5, { type: 'sine', vol: 0.12, slideTo: 1400, rel: 0.05, bus }); hiss(t + 0.5, 0.4, { vol: 0.4, type: 'lowpass', f: 3000, f2: 600, bus }); break;
      case 'clank': tone(t, 620, 0.35, { type: 'triangle', vol: 0.35, rel: 0.3, bus }); tone(t, 930, 0.25, { type: 'sine', vol: 0.18, rel: 0.2, bus }); hiss(t, 0.05, { vol: 0.2, type: 'highpass', f: 2500, bus }); break; // 打框：金屬「鏘」
      case 'swish': hiss(t, 0.28, { vol: 0.45, type: 'bandpass', f: 3500, f2: 1800, q: 0.8, bus }); break; // 空心進籃：籃網刷的一聲
      case 'kick': tone(t, 150, 0.14, { type: 'sine', vol: 0.7, slideTo: 55, rel: 0.04, bus, pan: e.pan ?? 0 }); hiss(t, 0.06, { vol: 0.35, type: 'lowpass', f: 1800, bus }); break;
      case 'bounce': tone(t, 190, 0.12, { type: 'sine', vol: 0.45 * (e.vol ?? 1), slideTo: 110, rel: 0.04, bus, pan: e.pan ?? 0 }); hiss(t, 0.04, { vol: 0.1 * (e.vol ?? 1), type: 'lowpass', f: 1200, bus }); break;
      case 'thud': tone(t, 110, 0.2, { type: 'sine', vol: 0.6, slideTo: 40, rel: 0.05, bus }); hiss(t, 0.1, { vol: 0.2, type: 'lowpass', f: 900, bus }); break;
      case 'shutter': // 相機快門：兩下很短的喀嚓
        hiss(t, 0.035, { vol: 0.5, type: 'highpass', f: 2500, bus }); tone(t, 1900, 0.02, { type: 'square', vol: 0.08, rel: 0.01, bus });
        hiss(t + 0.07, 0.05, { vol: 0.4, type: 'bandpass', f: 3200, q: 1.5, bus });
        break;
      case 'boing': tone(t, 220, 0.22, { type: 'sine', vol: 0.3, slideTo: 660, rel: 0.05, bus }); break;
      case 'pop': tone(t, 500, 0.08, { type: 'sine', vol: 0.35, slideTo: 1100, rel: 0.04, bus }); break;
      case 'chime': [0, 4, 7, 12].forEach((n, i) => tone(t + i * 0.07, hz(M.root + 24 + n), 0.25, { type: 'sine', vol: 0.12, rel: 0.3, bus })); break;
      case 'caption': tone(t, hz(M.root + 24), 0.3, { type: 'sine', vol: 0.1, rel: 0.4, bus }); tone(t + 0.05, hz(M.root + 31), 0.3, { type: 'sine', vol: 0.08, rel: 0.4, bus }); break;
      case 'engine': case 'siren': {
        // 引擎：低沉的鋸齒波加濾過的噪音，進場時漸弱（減速停下）、離場時漸強再遠去；聲道從一邊移到另一邊
        const d = Math.min(e.dur ?? 2, dur - t), f0 = e.big ? 42 : 58;
        if (d <= 0.05) break;
        const g = ac.createGain(), p = ac.createStereoPanner(), lp = ac.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 520;
        p.pan.setValueAtTime(e.pan ?? 0, t); p.pan.linearRampToValueAtTime(e.pan2 ?? 0, t + d);
        const peak = e.big ? 0.34 : 0.26;
        g.gain.setValueAtTime(0.0001, t);
        if (e.leaving) { g.gain.linearRampToValueAtTime(peak, t + d * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + d); }
        else { g.gain.linearRampToValueAtTime(peak, t + d * 0.25); g.gain.setValueAtTime(peak, t + d * 0.6); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.15); }
        lp.connect(g); g.connect(p); p.connect(bus);
        const o = ac.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(f0 * (e.leaving ? 0.8 : 1.5), t); o.frequency.linearRampToValueAtTime(f0 * (e.leaving ? 1.6 : 0.75), t + d);
        o.connect(lp); o.start(t); o.stop(t + d + 0.2);
        const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; const ng = ac.createGain(); ng.gain.value = 0.35; n.connect(ng); ng.connect(lp); n.start(t); n.stop(t + d + 0.2);
        if (e.kind === 'siren') for (let k = 0; t + k * 0.45 < t + d; k++) tone(t + k * 0.45, k % 2 ? 660 : 880, 0.42, { type: 'triangle', vol: 0.12, rel: 0.03, bus });
        break;
      }
      case 'horn': // 兩聲喇叭：兩個音一起響的方波，公車比較低
        for (const k of [0, 0.22]) { const b = e.big ? 233 : 349; tone(t + k, b, 0.16, { type: 'square', vol: 0.09, rel: 0.03, bus }); tone(t + k, b * 1.26, 0.16, { type: 'square', vol: 0.07, rel: 0.03, bus }); }
        break;
      case 'bell': // 電車的噹噹
        for (const k of [0, 0.3]) { tone(t + k, 1568, 0.5, { type: 'sine', vol: 0.12, rel: 0.4, bus }); tone(t + k, 2349, 0.4, { type: 'sine', vol: 0.05, rel: 0.3, bus }); }
        break;
      case 'munch': for (let i = 0; i < 4; i++) hiss(t + i * 0.22, 0.07, { vol: 0.25, type: 'bandpass', f: 1200, bus }); break;
      case 'blip': {
        const n = Math.max(2, Math.floor((e.dur ?? 1) / 0.12 * 0.6));
        const r = RNG('blip', t);
        for (let i = 0; i < n; i++) tone(t + i * 0.12, hz(72 + r.pick([0, 2, 4, 7, 9])), 0.05, { type: 'square', vol: 0.035, rel: 0.02, bus });
        break;
      }
      default: break;
    }
  }

  const buf = await ac.startRendering();
  const L = buf.getChannelData(0), Rr = buf.getChannelData(1);
  // 音量：RMS 拉到約 -16 dBFS，再用 tanh 軟限幅；最後 0.5 秒淡出
  let sum = 0;
  for (let i = 0; i < L.length; i++) sum += (L[i] * L[i] + Rr[i] * Rr[i]) / 2;
  const k = 10 ** (-16 / 20) / Math.sqrt(sum / L.length || 1e-9);
  const fade = Math.floor(0.5 * sampleRate);
  const left = new Float32Array(L.length), right = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) {
    const f = i > L.length - fade ? (L.length - i) / fade : 1;
    left[i] = Math.tanh(L[i] * k) * 0.95 * f;
    right[i] = Math.tanh(Rr[i] * k) * 0.95 * f;
  }
  return { left, right, sampleRate };
}

export { MOODS };
