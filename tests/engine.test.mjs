// node --test tests/：劇本檢查與時間軸（不需要瀏覽器）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPlays, normalizeScript, isBigProp } from '../js/engine/script.js';
import { buildK, compile, charState, flying, groundProps, halfWidth, minGap, reach, stageX, touchGap, HOOP } from '../js/engine/compile.js';
import { cameraAt } from '../js/engine/render.js';
import { placeBubble } from '../js/engine/painter.js';
import { sceneLayers, skyColors } from '../js/engine/scene.js';
import { heldProp } from '../js/engine/cinema/props3d.js';
import { SCENES, TIMES, guessVoice } from '../js/engine/script.js';
import { decodePcm, retimeForVoices, voiceLines, attachVoices } from '../js/engine/voice.js';
import { pickJingles, JINGLES } from '../js/engine/sfx.js';
import { SHOT_REL, shootArms, dribbleCurve, CHAR_SCALE } from '../js/engine/core.js';
import { shoulderOf } from '../js/engine/rig.js';
import { sizeK } from '../js/engine/script.js';
import { critterOf } from '../js/engine/critters.js';
import { ballPattern } from '../js/engine/cinema/balls3d.js';
import { SPECIES } from '../js/engine/species.js';
import { speciesOf } from '../js/engine/script.js';
import { SAMPLES } from '../js/samples.js';

const finite = (v) => typeof v !== 'number' || Number.isFinite(v);
function sweep(model) {
  for (let f = 0; f < model.duration * 24; f++) {
    const t = f / 24;
    for (const c of model.script.characters) {
      const st = charState(model, c.id, t);
      assert.ok(Number.isFinite(st.x), `${c.id} x @${t}`);
      for (const [k, v] of Object.entries(st.pose)) assert.ok(Array.isArray(v) ? v.every(finite) : finite(v), `${c.id}.${k} @${t}`);
    }
    for (const p of flying(model, t)) assert.ok(Number.isFinite(p.wx) && Number.isFinite(p.wy));
    groundProps(model, t);
    const cam = cameraAt(model, t);
    assert.ok(Number.isFinite(cam.cx) && Number.isFinite(cam.cy) && cam.z >= 1);
  }
}

test('範例劇本全部時間點都算得出來', () => {
  for (const s of SAMPLES) { const { script, notes } = normalizeScript(s.script); assert.deepEqual(notes, []); sweep(compile(script)); }
});

test('AI 常見的寫法：中文名稱、別名、不認得的東西都能處理並說明', () => {
  const raw = {
    title: '兔子與烏龜', duration: '12', mood: '開心', scene: '海邊', time: 'night',
    characters: [
      { id: 'r', kind: 'rabbit', name: '小兔', color: '白' },
      { id: 't', kind: 'turtle', name: '阿龜', color: '#4fa35a' },
      { id: 'k', kind: 'boy', name: '小明', size: 'small', hair: 'curly' },
    ],
    props: [{ id: 'c', kind: 'spaceship' }],
    actions: [
      { t: 0.5, who: '小兔', do: 'hop' }, { t: 1, who: 'r', do: '跑到', to: 80 }, { t: 2, who: 't', do: 'crawl', to: 70 },
      { t: 3, who: 'k', do: 'say', text: '加油！這是一句很長很長很長很長很長很長的台詞' }, { t: 4, who: 'k', do: 'toss', target: 'r' },
      { t: 5, who: 'nobody', do: 'jump' }, { t: 99, who: 'r', do: 'sleep' }, { t: 6, who: 'r', do: 'eat', prop: 'apple' },
    ],
    camera: [{ t: 1, shot: 'close', on: 'r' }, { t: 2, shot: 'close' }],
    captions: [{ t: 0, text: '' }, { t: 1, text: '比賽開始' }],
    effects: [{ t: 2, kind: 'boom' }, { t: 3, kind: 'sparkle', at: 't' }],
  };
  const { script, notes } = normalizeScript(raw);
  assert.equal(script.duration, 12);
  assert.equal(script.scene, 'beach');
  assert.deepEqual(script.characters.map((c) => c.kind), ['dog', 'dog', 'person']);
  assert.equal(script.characters[1].critter, 'turtle'); // 烏龜是全身動物
  // 兔子是支援的動物：狗的身體＋兔子頭，身體顏色跟著兔子頭，不算「替換」
  assert.equal(script.characters[0].species, 'rabbit');
  assert.equal(script.characters[0].color, SPECIES.rabbit.color);
  assert.ok(!notes.some((n) => n.includes('rabbit')));
  assert.ok(!notes.some((n) => n.includes('turtle')), '烏龜是支援的全身動物，不算替換');
  assert.ok(notes.some((n) => n.includes('spaceship')));
  assert.ok(notes.some((n) => n.includes('crawl')));
  assert.equal(script.actions.find((a) => a.who === 'r' && a.t === 0.5).do, 'jump');
  assert.ok(script.actions.every((a) => a.t <= 12));
  assert.equal(script.actions.filter((a) => a.who === 'nobody').length, 0);
  assert.equal(script.camera[0].t, 0);
  assert.equal(script.camera.length, 2, '沒有對象的特寫要被丟掉');
  assert.equal(script.captions.length, 1);
  assert.equal(script.effects.length, 1);
  sweep(compile(script));
});

test('空劇本也能播放', () => {
  const { script, notes } = normalizeScript({});
  assert.equal(script.characters.length, 1);
  assert.ok(notes.length > 0);
  sweep(compile(script));
});

test('同一顆雪球丟兩次會變成兩顆', () => {
  const { script } = normalizeScript({
    characters: [{ id: 'a', kind: 'person', x: 20 }, { id: 'b', kind: 'person', x: 80 }],
    actions: [{ t: 1, who: 'a', do: 'throw', prop: 'snowball', target: 'b' }, { t: 3, who: 'b', do: 'throw', prop: 'snowball', target: 'a' }],
  });
  assert.equal(script.props.filter((p) => p.kind === 'snowball').length, 2);
  const m = compile(script);
  assert.equal(m.projectiles.length, 2);
  assert.ok(m.projectiles.every((p) => Number.isFinite(p.t1) && Number.isFinite(p.x0)));
});

// ---- 站位：角色不能疊成一團（實測 AI 劇本常把角色擠在同一點） ----
const xAt = (m, id, t) => charState(m, id, t).x;
const build = (raw) => compile(normalizeScript({ duration: 12, scene: 'park', ...raw }).script);

test('貓狗的身體寬度合理：比人寬，但不會大到像馬', () => {
  const kid = { kind: 'person', size: 'small' }, adult = { kind: 'person', size: 'normal' }, dog = { kind: 'dog', size: 'normal' };
  assert.ok(halfWidth(dog) > halfWidth(kid), '狗身體橫躺，比人寬');
  assert.ok(halfWidth(dog) < halfWidth(adult) * 2.2, '狗不能大到像馬');
});

test('一開始擠在一起的角色會被拉開', () => {
  const m = build({ characters: [{ id: 'a', kind: 'dog', x: 50 }, { id: 'b', kind: 'cat', x: 52 }, { id: 'c', kind: 'person', x: 54 }], actions: [{ t: 0, who: 'a', do: 'idle' }] });
  const xs = ['a', 'b', 'c'].map((id) => xAt(m, id, 0)).sort((p, q) => p - q);
  assert.ok(xs[1] - xs[0] >= 200 && xs[2] - xs[1] >= 200, `間距不足：${xs.map(Math.round)}`);
});

test('走過去擁抱時站在碰得到的距離，不會疊在一起', () => {
  const m = build({
    characters: [{ id: 'kid', kind: 'person', size: 'small', x: 10 }, { id: 'dog', kind: 'dog', x: 80 }],
    actions: [{ t: 0.5, who: 'kid', do: 'run', to: 'dog', dur: 1.5 }, { t: 2.2, who: 'kid', do: 'hug', target: 'dog' }],
  });
  const d = Math.abs(xAt(m, 'kid', 2.5) - xAt(m, 'dog', 2.5));
  const { kid, dog } = m.byId;
  assert.ok(d >= touchGap(kid, dog) * 0.95 && d <= minGap(kid, dog), `擁抱距離 ${Math.round(d)}`);
});

test('走到數字位置後要互動：會停在對方旁邊，不會停在對方身上', () => {
  const m = build({
    characters: [{ id: 'a', kind: 'person', x: 10 }, { id: 'b', kind: 'cat', x: 60 }],
    actions: [{ t: 0.5, who: 'a', do: 'walk', to: 60, dur: 2 }, { t: 2.6, who: 'a', do: 'give', prop: 'flower', target: 'b' }],
  });
  const d = Math.abs(xAt(m, 'a', 2.6) - xAt(m, 'b', 2.6));
  assert.ok(d >= touchGap(m.byId.a, m.byId.b) * 0.95, `給東西時距離 ${Math.round(d)}`);
});

test('好幾個角色同時跑到同一點：大家都有移動，而且各自分開', () => {
  const ids = ['k1', 'k2', 'k3', 'c', 'd'];
  const m = build({
    characters: [...['k1', 'k2', 'k3'].map((id, i) => ({ id, kind: 'person', size: 'small', x: 30 + i * 10 })), { id: 'c', kind: 'cat', x: 20 }, { id: 'd', kind: 'dog', x: 70 }],
    actions: ids.map((who) => ({ t: 1, who, do: 'run', to: 80, dur: 2 })),
  });
  for (const id of ids) assert.ok(Math.abs(xAt(m, id, 3.5) - xAt(m, id, 0.5)) > 4 || xAt(m, id, 0.5) > 1300, `${id} 沒有移動`);
  const xs = ids.map((id) => [id, xAt(m, id, 3.5)]).sort((p, q) => p[1] - q[1]);
  for (let i = 1; i < xs.length; i++) {
    const need = (halfWidth(m.byId[xs[i - 1][0]]) + halfWidth(m.byId[xs[i][0]])) * 0.7;
    assert.ok(xs[i][1] - xs[i - 1][1] >= need, `${xs[i - 1][0]} 與 ${xs[i][0]} 疊在一起：${Math.round(xs[i][1] - xs[i - 1][1])}`);
  }
});

test('走過去撿東西：就算旁邊有人，也會站到道具旁邊', () => {
  const m = build({
    characters: [{ id: 'boy', kind: 'person', size: 'small', x: 30 }, { id: 'dog', kind: 'dog', x: 60 }],
    props: [{ id: 'bone', kind: 'bone', x: 32 }],
    actions: [{ t: 1, who: 'dog', do: 'run', to: 33, dur: 0.6 }, { t: 1.7, who: 'dog', do: 'pickup', prop: 'bone' }],
  });
  // 量狗嘴（頭在身體前面）到骨頭的距離，不是身體中心
  const bone = groundProps(m, 1.6).find((p) => p.id === 'bone');
  const st = charState(m, 'dog', 1.7), mouth = st.x + st.facing * reach(m.byId.dog);
  assert.ok(Math.abs(mouth - bone.wx) <= 70, `狗嘴離骨頭 ${Math.round(Math.abs(mouth - bone.wx))}`);
});

test('對方等一下要來找我：我移動時會停在對方碰得到的地方', () => {
  const m = build({
    characters: [{ id: 'dog', kind: 'dog', x: 80 }, { id: 'kid', kind: 'person', x: 60 }],
    actions: [{ t: 1, who: 'dog', do: 'run', to: 45, dur: 1.5 }, { t: 1.5, who: 'kid', do: 'run', to: 20, dur: 1.3 }, { t: 3, who: 'dog', do: 'give', prop: 'ball', target: 'kid' }],
  });
  const d = Math.abs(xAt(m, 'dog', 3) - xAt(m, 'kid', 3));
  assert.ok(d <= minGap(m.byId.dog, m.byId.kid) * 1.1, `給東西時相距 ${Math.round(d)}`);
});

// ---- 對話框與字幕 ----
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('對話框預設放在頭頂上', () => {
  const b = placeBubble(300, 120, 900, 600);
  assert.ok(b.y + b.h <= 600 - 12 && Math.abs(b.x + 150 - 900) < 1);
});

test('對話框避開上方字幕', () => {
  const cap = { x: 560, y: 42, w: 800, h: 156 };
  const b = placeBubble(300, 120, 960, 260, [cap]);
  assert.ok(!hit(b, cap), JSON.stringify(b));
});

test('特寫時頭頂貼近上緣：兩個對話框不互相重疊，也不壓到字幕', () => {
  const cap = { x: 460, y: 42, w: 1000, h: 156 };
  const a = placeBubble(500, 120, 1300, 60, [cap]);
  const b = placeBubble(500, 120, 1650, 150, [cap, a]);
  assert.ok(!hit(a, cap) && !hit(b, cap) && !hit(a, b), JSON.stringify({ a, b }));
});

// ---- 天氣 ----
test('下雨天的天空比晴天暗、偏灰', () => {
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11; };
  const sunny = skyColors('city', 'day', 'none'), rainy = skyColors('city', 'day', 'rain');
  assert.ok(lum(rainy.top) < lum(sunny.top) && rainy.tint, JSON.stringify(rainy));
});

// ---- 畫面外進出場 ----
test('角色可以從畫面外走進來，也可以走出畫面', () => {
  const m = build({
    characters: [{ id: 'kid', kind: 'person', x: 40 }, { id: 'cat', kind: 'cat', x: 110, facing: 'left' }],
    actions: [{ t: 1, who: 'cat', do: 'walk', to: 60, dur: 2 }, { t: 5, who: 'kid', do: 'run', to: -10, dur: 1.5 }],
  });
  assert.ok(xAt(m, 'cat', 0.5) > 1920 + halfWidth(m.byId.cat), '一開始貓在右邊畫面外');
  assert.ok(xAt(m, 'cat', 3.5) < 1800, '貓走進畫面');
  assert.ok(xAt(m, 'kid', 7) < -halfWidth(m.byId.kid), '小孩跑出左邊畫面');
});

test('不合理的位置：小於 0 當左邊畫面外、大於 100 當右邊畫面外', () => {
  const { script } = normalizeScript({ characters: [{ id: 'a', kind: 'dog', x: -50 }, { id: 'b', kind: 'cat', x: 300 }], actions: [{ t: 0, who: 'a', do: 'walk', to: 999 }] });
  assert.deepEqual(script.characters.map((c) => c.x), [-10, 110]);
  assert.equal(script.actions[0].to, 110);
});

// ---- 場景每一格都要一樣（不能每格重新抽亂數） ----
const recorder = () => {
  const shapes = {};
  return { shapes, fill: (P, col, o = {}) => { shapes[o.key ?? Object.keys(shapes).length] = P.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]); }, line: () => {} };
};
test('場景同一個時間點畫兩次結果一樣，相鄰兩格的雲、大樓、樹不會跳位', () => {
  for (const scene of Object.keys(SCENES)) for (const time of Object.keys(TIMES)) for (const weather of ['none', 'rain']) {
    const layers = sceneLayers(scene, time, '測試', weather);
    for (const [li, L] of layers.entries()) {
      const a = recorder(), b = recorder(), c = recorder();
      L.draw(a, 3); L.draw(b, 3); L.draw(c, 3 + 1 / 24);
      assert.deepEqual(a.shapes, b.shapes, `${scene}/${time}/${weather} 第 ${li} 層兩次不同`);
      for (const [k, P] of Object.entries(a.shapes)) {
        const Q = c.shapes[k];
        if (!Q) continue;
        const move = Math.max(...P.map(([x, y], i) => Math.hypot(x - Q[i][0], y - Q[i][1])));
        // 雲每秒最多飄 32px，一格約 1.3px；雲從右邊繞回左邊時會跳整個畫面寬，排除
        assert.ok(move < 5 || move > 1900, `${scene}/${time}/${weather} 第 ${li} 層 ${k} 一格移動 ${move.toFixed(1)}px`);
      }
    }
  }
});

// ---- 撿東西：手或嘴要碰得到道具，不能隔空撿 ----
/** 每個 pickup 開始時，角色的手／嘴到道具的距離 */
const pickupGaps = (m) => m.script.actions.filter((a) => a.do === 'pickup' && a.prop).map((a) => {
  const g = groundProps(m, a.t + a.dur * 0.45).find((p) => p.id === a.prop);
  if (!g) return null;
  const st = charState(m, a.who, a.t + a.dur * 0.45);
  return { who: a.who, t: a.t, gap: Math.abs(st.x + st.facing * reach(m.byId[a.who]) - g.wx) };
}).filter(Boolean);

test('範例劇本撿東西時都碰得到道具', () => {
  for (const s of SAMPLES) for (const p of pickupGaps(compile(normalizeScript(s.script).script))) assert.ok(p.gap <= 120, `${s.title ?? ''} ${p.who}@${p.t} 隔空 ${Math.round(p.gap)}px`);
});

test('丟出去的球還在空中時跑去撿：跑向落點，不會跑向丟的人', () => {
  const m = build({
    characters: [{ id: 'kid', kind: 'person', x: 20, facing: 'right' }, { id: 'dog', kind: 'dog', x: 32, facing: 'right' }],
    props: [{ id: 'ball', kind: 'ball', holder: 'kid' }],
    actions: [{ t: 1, who: 'kid', do: 'throw', prop: 'ball' }, { t: 1.6, who: 'dog', do: 'run', to: 'ball', dur: 1.3 }, { t: 3, who: 'dog', do: 'pickup', prop: 'ball' }],
  });
  assert.ok(xAt(m, 'dog', 2.9) > xAt(m, 'dog', 1.5), '狗要往球飛去的方向跑');
  for (const p of pickupGaps(m)) assert.ok(p.gap <= 120, `狗嘴離球 ${Math.round(p.gap)}px`);
});

// ---- 配音 ----
test('角色的配音類型：劇本有寫就用，沒寫或不合理就依外型推測', () => {
  const { script } = normalizeScript({ characters: [
    { id: 'a', kind: 'person', size: 'small', hair: 'pigtails' }, { id: 'b', kind: 'person', hair: 'short', voice: 'old-man' },
    { id: 'c', kind: 'dog', voice: 'girl' }, { id: 'd', kind: 'person', voice: 'cat', size: 'small', hair: 'spiky' },
  ], actions: [{ t: 0, who: 'a', do: 'idle' }] });
  assert.deepEqual(script.characters.map((c) => c.voice), ['girl', 'old-man', 'dog', 'boy']);
  assert.equal(guessVoice({ kind: 'person', size: 'normal', hair: 'long' }), 'woman');
});

test('配音後拉長說話時間，之後的動作、字幕、鏡頭一起往後移，說話中途開始的不動', () => {
  const { script } = normalizeScript({ duration: 10, characters: [{ id: 'a', kind: 'person', name: '小明' }, { id: 'b', kind: 'dog', name: '旺財' }],
    actions: [{ t: 1, who: 'a', do: 'talk', text: '旺財，去撿！', dur: 1 }, { t: 1.5, who: 'b', do: 'jump' }, { t: 2, who: 'b', do: 'run', to: 80 }, { t: 4, who: 'b', do: 'talk', text: '汪！', dur: 1 }],
    captions: [{ t: 6, dur: 1, text: '好狗狗' }], camera: [{ t: 0, shot: 'wide' }, { t: 3, shot: 'medium', on: 'b' }] });
  const lines = voiceLines(script);
  assert.deepEqual(lines.map((l) => [l.text, l.speaker]), [['旺財，去撿！', '小明'], ['汪！', '旺財']]);
  const s = retimeForVoices(script, lines, [2.0, 0.5]);
  const talk = s.actions.find((a) => a.text === '旺財，去撿！');
  const extra = talk.dur - 1;
  assert.ok(talk.dur >= 2.0, '說話時間要包住語音');
  assert.equal(s.actions.find((a) => a.do === 'jump').t, 1.5, '說話中途開始的動作不動');
  assert.equal(s.actions.find((a) => a.do === 'run').t, 2 + extra);
  assert.equal(s.captions[0].t, 6 + extra);
  assert.equal(s.camera[1].t, 3 + extra);
  assert.equal(s.duration, 10 + extra);
  assert.equal(s.actions.find((a) => a.text === '汪！').dur, 1, '語音比動作短就不改');
  assert.equal(script.actions[0].dur, 1, '不改動原本的劇本');
  const v = attachVoices(s, lines, [{ sampleRate: 24000, pcm: btoa('\x00\x40\x00\xc0') }, null]);
  assert.equal(v.length, 1);
  assert.ok(Math.abs(v[0].t - (talk.t + 0.08)) < 1e-9);
});

test('base64 的 16 位元 PCM 解成 -1～1', () => {
  assert.deepEqual([...decodePcm(btoa('\x00\x40\x00\xc0\xff\x7f'))].map((x) => Math.round(x * 1000) / 1000), [0.5, -0.5, 1]);
});

// ---- 動物頭（Kenney Animal Pack） ----
test('動物名稱：英文、中文、別名都認得，「熊貓」不會被當成「熊」，不支援的動物維持原本的替換', () => {
  const cases = { 熊貓: 'panda', 熊: 'bear', bunny: 'rabbit', 小兔子: 'rabbit', 長頸鹿寶寶: 'giraffe', 綿羊: 'goat', Elephant: 'elephant', 老虎: null, dog: null, cat: null };
  for (const [k, want] of Object.entries(cases)) assert.equal(speciesOf(k), want, k);
  const { script } = normalizeScript({ characters: [{ id: 'a', kind: '大象' }, { id: 'b', kind: 'rabbit', size: 'big' }, { id: 'c', kind: 'tiger' }], actions: [{ t: 0, who: 'a', do: 'idle' }] });
  assert.deepEqual(script.characters.map((c) => [c.kind, c.species ?? null, c.size]), [['dog', 'elephant', 'big'], ['dog', 'rabbit', 'big'], ['dog', null, 'normal']]);
  assert.equal(script.characters[2].critter, 'tiger');
});

test('全身動物：中文、英文、別名都認得，最長的別名優先，Kenney 頭像的動物不受影響', () => {
  const cases = { 小鳥: 'bird', 鴨子: 'duck', 小雞: 'baby-chick', 公雞: 'rooster', 雞: 'chicken', 松鼠: 'chipmunk', 袋鼠: 'kangaroo', 老鼠: 'mouse',
    金魚: 'tropical-fish', 鯊魚: 'shark', 恐龍: 't-rex', dolphin: 'dolphin', 獅子: null, 熊貓: null };
  for (const [k, want] of Object.entries(cases)) assert.equal(critterOf(k), want, k);
  const { script } = normalizeScript({ characters: [{ id: 'a', kind: '鱷魚' }, { id: 'b', kind: '小鴨' }, { id: 'c', kind: '袋鼠', voice: 'cat' }], actions: [{ t: 0, who: 'a', do: 'idle' }] });
  assert.deepEqual(script.characters.map((c) => [c.kind, c.species ?? null, c.critter ?? null, c.voice]),
    [['dog', 'crocodile', null, 'dog'], ['dog', null, 'duck', 'cat'], ['dog', null, 'kangaroo', 'cat']]);
});

test('音效：人走路有腳步聲（左右聲道跟位置），動物沒有；撿東西、特效、劇本寫的驚嘆號有音效', () => {
  const { script } = normalizeScript({
    characters: [{ id: 'a', kind: 'person', x: 20 }, { id: 'd', kind: 'dog', x: 80 }],
    props: [{ id: 'b', kind: 'ball', x: 50 }],
    actions: [{ t: 0.5, who: 'a', do: 'walk', to: 45, dur: 2 }, { t: 0.5, who: 'd', do: 'run', to: 60, dur: 1 }, { t: 3, who: 'a', do: 'pickup', prop: 'b' }],
    effects: [{ t: 5, kind: 'hearts' }, { t: 6, kind: 'exclaim', at: 'a' }],
  });
  const m = compile(script);
  const steps = m.sfx.filter((e) => e.kind === 'step');
  assert.ok(steps.length >= 3, '走 2 秒至少要有幾步');
  assert.ok(steps.every((e) => e.t >= 0.5 && e.t <= 2.5 && Math.abs(e.pan) <= 0.6));
  assert.ok(steps[0].pan < steps[steps.length - 1].pan, '往右走，聲音從左邊移到右邊');
  for (const k of ['pickup', 'hearts', 'pop']) assert.ok(m.sfx.some((e) => e.kind === k), k);
});

test('Open Peeps：髮型對應到存在的頭、爺爺奶奶用專屬款、同一個角色每次都一樣', async () => {
  const fs = await import('node:fs');
  const { peepHeadOf } = await import('../js/engine/peeps.js');
  for (const hair of ['short', 'long', 'spiky', 'bun', 'pigtails', 'bald', '???']) for (const id of ['a', 'b', 'c', 'kid']) {
    const h = peepHeadOf({ id, hair });
    assert.ok(fs.existsSync(new URL(`../vendor/openpeeps/head-${h}.svg`, import.meta.url)), h);
    assert.equal(h, peepHeadOf({ id, hair }));
  }
  assert.equal(peepHeadOf({ id: 'g', hair: 'bun', voice: 'old-woman' }), 'medium-bangs-2');
  assert.ok(['no-hair-2', 'no-hair-3'].includes(peepHeadOf({ id: 'g', hair: 'short', voice: 'old-man' })));
});

// ---- 海底場景 ----
test('海底：中文寫法都會對到 sea，而且預設沒有天氣', () => {
  for (const name of ['sea', '海底', '海裡', '珊瑚礁', 'underwater']) {
    const { script } = normalizeScript({ title: 't', scene: name, characters: [{ id: 'a', name: '小魚', type: 'fish' }], beats: [] });
    assert.equal(script.scene, 'sea', name);
    assert.equal(script.weather, 'none', name);
  }
});

test('沙漠、蘑菇森林、糖果王國：代號與中文寫法都對得到', () => {
  for (const [name, want] of [['desert', 'desert'], ['沙漠', 'desert'], ['蘑菇森林', 'mushroom'], ['香菇村', 'mushroom'], ['candy', 'candy'], ['糖果王國', 'candy'], ['甜點城堡', 'candy']]) {
    const { script } = normalizeScript({ title: 't', scene: name, characters: [{ id: 'a', name: '小美', type: 'girl' }], beats: [] });
    assert.equal(script.scene, want, name);
  }
});

test('片頭片尾：依情緒挑樂器，像素風用 8-bit，難過的片子用下行收尾，太短不加', () => {
  const base = { title: '小狗', mood: 'happy' };
  const a = pickJingles(base, 12);
  assert.ok(JINGLES.steel.intro.includes(a.intro) && JINGLES.steel.outro.includes(a.outro));
  assert.deepEqual(pickJingles(base, 12), a, '同一份劇本固定同一組');
  const p = pickJingles(base, 12, 'pixel');
  assert.ok(p.intro.startsWith('nes') && p.outro.startsWith('nes'));
  assert.ok(JINGLES.pizzi.sad.includes(pickJingles({ title: 'x', mood: 'sad' }, 10).outro));
  assert.ok(pickJingles({ title: 'x', mood: 'epic' }, 10).intro.startsWith('hit'));
  assert.equal(pickJingles(base, 3), null);
});

test('擴充道具：中文名、別名都對得到；大型道具不能撿，改成揮手', () => {
  const { script, notes } = normalizeScript({
    title: 't', scene: 'park', characters: [{ id: 'a', name: '小美', type: 'girl' }],
    props: [{ id: 'p1', kind: '漢堡', x: 30 }, { id: 'p2', kind: 'teddy bear', x: 40 }, { id: 'p3', kind: '汽車', x: 70, holder: 'a' }],
    actions: [{ t: 0.5, who: 'a', do: 'eat', prop: 'p1' }, { t: 2, who: 'a', do: 'pickup', prop: 'p3' }, { t: 3, who: 'a', do: 'pickup', prop: '風箏' }],
  });
  assert.deepEqual(script.props.map((p) => p.kind).slice(0, 3), ['burger', 'teddy', 'car']);
  assert.equal(script.props[2].holder, null);
  assert.equal(script.actions[0].prop, 'p1');
  assert.equal(script.actions[1].do, 'wave');
  assert.ok(notes.some((n) => n.includes('汽車')));
  assert.equal(script.props.find((p) => p.kind === 'kite')?.holder ?? null, null, '撿東西時自動建立的道具放在地上');
});

test('動態表情特效：英文代號與中文名稱都接受，每種都有對應的動畫檔', async () => {
  const { EMOTE_FX } = await import('../js/engine/emote.js');
  const { EFFECTS } = await import('../js/engine/script.js');
  const fs = await import('node:fs');
  const { script } = normalizeScript({ duration: 6, characters: [{ id: 'a', kind: 'person' }], effects: [{ t: 1, kind: 'idea', at: 'a' }, { t: 2, kind: '彩虹', at: 'a' }, { t: 3, kind: 'nope', at: 'a' }] });
  assert.deepEqual(script.effects.map((e) => e.kind), ['idea', 'rainbow']);
  for (const [kind, [code]] of Object.entries(EMOTE_FX)) {
    assert.ok(EFFECTS[kind], `${kind} 要在 EFFECTS 裡`);
    assert.ok(fs.existsSync(new URL(`../vendor/noto-anim/${code}.json`, import.meta.url)), `${code}.json 要存在`);
  }
});

test('3D 電影風：自動分鏡從 0 秒排到片尾、鏡頭不重疊，攝影機永遠在舞台前方', async () => {
  const { planShots, shotCamera } = await import('../js/engine/cinema/director.js');
  const TYPES = new Set(['establish', 'outro', 'wide', 'medium', 'close', 'ots', 'two', 'track', 'low', 'pair']);
  for (const s of SAMPLES) {
    const m = compile(normalizeScript(s.script).script);
    const shots = planShots(m);
    assert.equal(shots[0].t0, 0);
    assert.equal(shots.at(-1).t1, m.duration);
    shots.forEach((sh, i) => {
      assert.ok(TYPES.has(sh.type), sh.type);
      assert.ok(sh.t1 > sh.t0);
      if (i) assert.equal(sh.t0, shots[i - 1].t1);
      if (!['establish', 'outro', 'wide'].includes(sh.type)) assert.ok(m.byId[sh.on], `${sh.type} 要有拍攝對象`);
    });
    // 同一份劇本排出來的鏡頭每次都一樣
    assert.deepEqual(planShots(m), shots);
    const who = () => ({ p: [0, 0, 0], h: 1.55, facing: 1 });
    for (const sh of shots) for (const k of [0, 0.5, 0.99]) {
      const c = shotCamera({ ...sh, with: sh.with ?? sh.on }, sh.t0 + (sh.t1 - sh.t0) * k, who, () => ({ cx: 0, span: 4 }));
      assert.ok(c.pos.every(Number.isFinite) && c.look.every(Number.isFinite));
      assert.ok(c.pos[2] > 0.5, `${sh.type} 的攝影機跑到舞台後面`);
    }
  }
});

test('3D 電影風：19 種換頭動物與全身動物都有對應的 3D 動物（Quaternius 模型或程式組的）；「蝸牛」不會被當成牛', async () => {
  const { BEASTS, beastOf } = await import('../js/engine/cinema/beasts3d.js');
  const { CRITTERS } = await import('../js/engine/critters.js');
  const { CREATURES } = await import('../js/engine/creatures3d.js');
  const modelled = new Set(Object.values(CREATURES).map((c) => c.critter));
  for (const c of Object.keys(CRITTERS)) assert.ok(BEASTS[c] || modelled.has(c), `少了 ${c}`);
  const QUATERNIUS = new Set(['cow', 'horse', 'moose', 'buffalo']); // 這些用現成模型
  for (const sp of Object.keys(SPECIES)) if (!QUATERNIUS.has(sp)) assert.ok(beastOf({ species: sp }), `少了 ${sp}`);
  const ch = (k) => normalizeScript({ characters: [{ id: 'a', name: k, kind: k }], actions: [] }).script.characters[0];
  assert.equal(ch('蝸牛').critter, 'snail');
  assert.equal(ch('牛').species, 'cow');
  assert.equal(beastOf(ch('綿羊')), 'sheep');
  assert.equal(beastOf(ch('山羊')), 'goat');
});

test('角色建立：外觀整理、套到劇本、演員依名字或順序上場', async () => {
  const { normalizeLook, OUTFITS, OUTFIT_SLOTS, lookModel } = await import('../js/engine/looks.js');
  const { castScript } = await import('../js/creator.js');
  const L = normalizeLook({ gender: 'female', age: 'child', height: 'tall', build: 'sturdy', hair: 'pigtails', eyes: '#3F8F5A', outfit: 'nope', main: 'red' });
  assert.equal(L.outfit, 'casual');
  assert.equal(L.eyes, '#3f8f5a');
  assert.equal(L.main, OUTFITS.casual[3][0]); // 不合法的顏色改回預設
  assert.equal(L.hk, +(0.78 * 1.08).toFixed(3));
  assert.equal(lookModel(L), 'casual_female');
  assert.equal(lookModel({ ...L, hair: 'short' }), 'casual_female'); // 模型依性別，髮型另外組
  assert.equal(lookModel({ ...L, gender: 'male' }), 'casual_male');
  for (const k of Object.keys(OUTFITS)) assert.ok(OUTFIT_SLOTS[k], k);
  // 劇本帶 look：種類、配色、配音都跟著外觀
  const { script } = normalizeScript({ characters: [{ id: 'a', name: '小美', kind: 'cat', look: L }, { id: 'b', name: '路人' }], actions: [] });
  const a = script.characters[0];
  assert.equal(a.kind, 'person'); assert.equal(a.voice, 'girl'); assert.equal(a.hair, 'pigtails'); assert.equal(a.look.skin, L.skin);
  assert.equal(script.characters[1].look, undefined);
  compile(script);
  // 演員：名字對得上就套用；對不上的依序頂替人物，動作裡用舊名字的也一起換
  const cast = [{ id: 'c1', name: '阿勇', look: normalizeLook({}) }, { id: 'c2', name: '小美', look: L }];
  const raw = { characters: [{ id: 'x', name: '小美' }, { id: 'y', name: '男孩', kind: 'person' }, { id: 'z', name: '狗狗', kind: 'dog' }], actions: [{ t: 1, who: '男孩', do: 'talk', text: '我是男孩' }] };
  castScript(raw, cast);
  assert.deepEqual(raw.characters.map((c) => c.name), ['小美', '阿勇', '狗狗']);
  assert.equal(raw.actions[0].who, '阿勇'); assert.equal(raw.actions[0].text, '我是阿勇');
  const n = normalizeScript(raw).script;
  assert.equal(n.actions.length, 1);
  assert.equal(n.characters[2].kind, 'dog');
});

test('角色建立：服裝依性別區分，女生的裙裝', async () => {
  const { normalizeLook, outfitsFor, outfitName, skirtOf, OUTFITS } = await import('../js/engine/looks.js');
  const f = outfitsFor('female'), m = outfitsFor('male');
  for (const k of ['dress', 'skirt', 'office']) { assert.ok(f.includes(k), k); assert.ok(!m.includes(k), k); }
  assert.ok(m.includes('suit') && !f.includes('suit'));
  assert.notEqual(outfitName('classy', 'female'), outfitName('classy', 'male'));
  // 切換性別時，另一性別限定的服裝換成對應款式，配色用那套的原色
  const L = normalizeLook({ gender: 'female', outfit: 'suit', main: '#123456' });
  assert.equal(L.outfit, 'office');
  assert.equal(L.main, OUTFITS.office[3][0]);
  assert.equal(normalizeLook({ gender: 'male', outfit: 'dress' }).outfit, 'tuxedo');
  assert.ok(skirtOf(normalizeLook({ gender: 'female', outfit: 'classy' })));
  assert.equal(skirtOf(normalizeLook({ gender: 'male', outfit: 'classy' })), null);
});

test('照故事演：蹲下閃開打飛雪人帽子、滾雪球變大、舉起砸中兩人、坐著大笑', () => {
  const { script, notes } = normalizeScript({
    duration: 20, scene: 'snow',
    characters: [
      { id: 'a', name: '大哥', kind: 'person', x: 30, facing: 'right' },
      { id: 'b', name: '二哥', kind: 'person', x: 60, facing: 'left' },
      { id: 'c', name: '妹妹', kind: 'person', x: 90, facing: 'left' },
    ],
    props: [{ id: 'sm', kind: 'snowman', x: 10 }],
    actions: [
      { t: 0, who: 'c', do: 'roll', prop: 'snowball', dur: 11 },
      { t: 0.5, who: 'a', do: 'throw', prop: 'snowball', target: 'b' },
      { t: 2, who: 'b', do: 'throw', prop: 'snowball', target: 'a' },
      { t: 2.2, who: 'a', do: '蹲下', dur: 1.2 },
      { t: 11.2, who: 'c', do: 'lift', prop: 'snowball' },
      { t: 12.4, who: 'c', do: 'throw', prop: 'snowball', target: ['a', 'b'] },
      { t: 15, who: 'a', do: 'sit', dur: 1 },
      { t: 16, who: 'a', do: 'laugh', dur: 3 },
    ],
  });
  assert.deepEqual(notes, []);
  assert.equal(script.actions.find((x) => x.who === 'a' && x.t === 2.2).do, 'duck');
  const m = compile(script);
  sweep(m);
  // 丟大哥的雪球落空，打飛後面雪人的帽子；帽子落在地上
  const miss = m.projectiles.find((p) => p.from === 'b');
  assert.equal(miss.hit, 'snowman');
  assert.ok(m.hatOff.sm > 2 && m.hatOff.sm < 4);
  const after = groundProps(m, 6);
  assert.equal(after.find((p) => p.id === 'sm').hat, false);
  assert.ok(after.some((p) => p.kind === 'snowhat'));
  assert.notEqual(groundProps(m, 1).find((p) => p.id === 'sm').hat, false);
  // 大家丟的是別顆雪球，妹妹的雪球越滾越大
  const own = script.actions.find((x) => x.do === 'roll').prop;
  assert.ok(!m.projectiles.some((p) => p.prop === own && p.from !== 'c'));
  const size = (t) => groundProps(m, t).find((p) => p.id === own).scale;
  assert.ok(size(1) < size(5) && size(5) < size(10.5) && size(10.5) > 4);
  // 舉起後雙手在頭上，一次砸中兩個人
  assert.ok(charState(m, 'c', 12.2).hold?.lift);
  const big = m.projectiles.find((p) => p.prop === own);
  assert.ok(big.big);
  assert.equal(m.effects.filter((e) => e.kind === 'impact' && Math.abs(e.t - big.t1) < 1e-6 && ['a', 'b'].includes(e.at)).length, 2);
  // 坐下後接著笑：繼續坐著
  const st = charState(m, 'a', 17);
  assert.equal(st.pose.sitK, 1);
  assert.equal(st.pose.expr, 'laugh');
  assert.equal(st.act, 'sit');
});

test('雲端儲存：雲端有資料時覆蓋這台電腦、沒有時把這台電腦的搬上去、變動後存回雲端', async () => {
  const { createCloud, CLOUD_KINDS } = await import('../js/cloud.js');
  const mem = new Map(), saved = [], statuses = [], pulled = [];
  const read = (k, d) => (mem.has(k) ? mem.get(k) : d), write = (k, v) => mem.set(k, v);
  mem.set(CLOUD_KINDS.cast('u1'), [{ id: 'old' }]);
  const cloudData = { works: [{ at: 1, prompt: 'p', script: { title: '雪球' } }], cast: null };
  const bridge = {
    uid: 'u1',
    loadData: async (kind) => ({ ok: true, value: cloudData[kind] }),
    saveData: async (kind, value) => { saved.push([kind, value]); return { ok: true }; },
  };
  const c = createCloud({ read, write, onPulled: (k) => pulled.push(k), onStatus: (s) => statuses.push(s.mode), delay: 5 });
  assert.equal(await c.start(bridge), true);
  assert.deepEqual(read(CLOUD_KINDS.works('u1')), cloudData.works);
  assert.deepEqual(pulled, ['works']);
  assert.deepEqual(saved, [['cast', [{ id: 'old' }]]]);
  assert.equal(statuses.at(-1), 'cloud');
  // 連續修改只存最後一次；其他設定不上雲端
  c.changed(CLOUD_KINDS.works('u1'), [1]); c.changed(CLOUD_KINDS.works('u1'), [2]); c.changed('animate-style', 'cozy');
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(saved.at(-1), ['works', [2]]);
  assert.equal(saved.length, 2);
  // 雲端無法使用（例如規則尚未發布）：只存在這台電腦，不會存上去
  const bad = createCloud({ read, write, onPulled() {}, onStatus: (s) => statuses.push(s), delay: 5 });
  assert.equal(await bad.start({ uid: 'u1', loadData: async () => ({ ok: false, reason: '雲端儲存尚未開放' }), saveData: async () => assert.fail() }), false);
  bad.changed(CLOUD_KINDS.works('u1'), [3]);
  assert.equal(statuses.at(-1).reason, '雲端儲存尚未開放');
  assert.equal(await createCloud({ read, write, onPulled() {}, onStatus() {} }).start({ uid: 'u1' }), false);
});

test('角色建立：配件可以同時選好幾個（眼鏡、墨鏡、耳機、帽子、圍巾、項鍊、背包、手錶、手提包）', async () => {
  const { normalizeLook, accessoriesOf, describeLook, ACCESSORIES } = await import('../js/engine/looks.js');
  assert.deepEqual(normalizeLook({}).accessories, []);
  assert.deepEqual(normalizeLook({ accessories: ['tiara', 'none'] }).accessories, []);
  // 舊資料的單選 accessory 也認得
  assert.deepEqual(normalizeLook({ accessory: 'scarf' }).accessories, ['scarf']);
  // 多選：順序照選單、重複拿掉；眼鏡和墨鏡只留後選的
  const L = normalizeLook({ accessories: ['backpack', 'glasses', 'scarf', 'backpack'], accent: '#d88a2c' });
  assert.deepEqual(L.accessories, ['glasses', 'scarf', 'backpack']);
  assert.deepEqual(normalizeLook({ accessories: ['glasses', 'sunglasses'] }).accessories, ['sunglasses']);
  assert.deepEqual(normalizeLook({ accessories: ['sunglasses', 'glasses'] }).accessories, ['glasses']);
  assert.deepEqual(accessoriesOf(L).map((a) => [a.kind, a.where, a.color]), [['glasses', 'head', '#2b2730'], ['scarf', 'body', '#d88a2c'], ['backpack', 'body', '#d88a2c']]);
  assert.match(describeLook(L), /戴眼鏡、圍巾，揹背包/);
  // 耳機、棒球帽、毛帽都戴在頭頂，只留後選的那個
  assert.deepEqual(normalizeLook({ accessories: ['cap', 'headphones'] }).accessories, ['headphones']);
  assert.deepEqual(normalizeLook({ accessories: ['headphones', 'beanie', 'cap', 'watch'] }).accessories, ['cap', 'watch']);
  const W = normalizeLook({ accessories: ['handbag', 'watch', 'beanie'], accent: '#3a7bd0' });
  assert.deepEqual(accessoriesOf(W).map((a) => [a.kind, a.where, a.color]), [['beanie', 'head', '#3a7bd0'], ['watch', 'body', '#2b2730'], ['handbag', 'body', '#3a7bd0']]);
  assert.match(describeLook(W), /戴毛帽、手錶，提著手提包/);
  // 戴帽子的服裝不戴耳機、棒球帽、毛帽，其他配件照戴
  assert.deepEqual(accessoriesOf(normalizeLook({ accessories: ['headphones', 'necklace'], outfit: 'cowboy' })).map((a) => a.kind), ['necklace']);
  assert.deepEqual(accessoriesOf(normalizeLook({ accessories: ['cap', 'watch'], outfit: 'knight' })).map((a) => a.kind), ['watch']);
  // 2D 全部配件一起戴也畫得出來
  const { script } = normalizeScript({ duration: 5, characters: [{ id: 'a', name: '小明', look: { accessories: Object.keys(ACCESSORIES) } }], actions: [{ t: 0, who: 'a', do: 'walk', to: 70 }] });
  // 眼鏡／墨鏡、耳機／耳罩／棒球帽／毛帽各留一個，其他全戴：墨鏡、毛帽、圍巾、項鍊、背包、手錶、手提包、手套
  assert.deepEqual(script.characters[0].look.accessories, ['sunglasses', 'crown', 'scarf', 'necklace', 'backpack', 'watch', 'handbag', 'mittens']);
  sweep(compile(script));
});

test('角色建立：捲髮、波浪捲（3D 做法、AI 劇本認得、2D 畫得出來）', async () => {
  const { normalizeLook, hairPlan, describeLook, HAIR_STYLES } = await import('../js/engine/looks.js');
  assert.equal(HAIR_STYLES.curly, '捲髮');
  assert.equal(HAIR_STYLES.wavy, '波浪捲');
  // 捲髮：藏起原本的頭髮，鋪一層貼頭短髮再加小捲；波浪捲：借長髮再做成波浪，模型本身是長髮就直接用
  assert.deepEqual(hairPlan(normalizeLook({ gender: 'male', hair: 'curly' })), { own: false, donor: null, extra: 'curls' });
  assert.deepEqual(hairPlan(normalizeLook({ gender: 'female', hair: 'wavy' }), 'casual_female'), { own: false, donor: 'casual3_female', extra: 'waves' });
  assert.deepEqual(hairPlan(normalizeLook({ gender: 'female', hair: 'wavy' }), 'casual3_female'), { own: true, donor: null, extra: 'waves' });
  assert.match(describeLook(normalizeLook({ gender: 'female', hair: 'wavy' })), /波浪捲/);
  const { script } = normalizeScript({ duration: 5, characters: [
    { id: 'a', name: '阿捲', hair: 'curly', accessories: ['glasses'] },
    { id: 'b', name: '小波', hair: 'wavy', look: { gender: 'female', hair: 'wavy', accessories: ['glasses', 'necklace'] } },
  ], actions: [{ t: 0, who: 'a', do: 'walk', to: 70 }] });
  assert.deepEqual(script.characters.map((c) => c.hair), ['curly', 'wavy']);
  assert.equal(script.characters[1].voice, 'woman');
  sweep(compile(script));
});

test('角色建立：雙馬尾、辮子、雙辮子', async () => {
  const { normalizeLook, hairPlan, describeLook, HAIR_STYLES } = await import('../js/engine/looks.js');
  assert.deepEqual(['twintails', 'braid', 'braids'].map((h) => HAIR_STYLES[h]), ['雙馬尾', '辮子', '雙辮子']);
  // 3D：往後梳的頭髮（kimono_female）＋程式做的馬尾、麻花辮
  for (const h of ['twintails', 'braid', 'braids']) assert.deepEqual(hairPlan(normalizeLook({ gender: 'female', hair: h }), 'casual_female'), { own: false, donor: 'kimono_female', extra: h });
  assert.match(describeLook(normalizeLook({ gender: 'female', hair: 'braids' })), /雙辮子/);
  // AI 劇本認得，配音依髮型猜女生；2D 走路、跳躍、側身都畫得出來
  const { script } = normalizeScript({ duration: 5, characters: [
    { id: 'a', name: '小馬', hair: 'twintails' }, { id: 'b', name: '小辮', hair: 'braid' },
    { id: 'c', name: '雙雙', look: { gender: 'female', hair: 'braids', accessories: ['cap'] } },
  ], actions: [{ t: 0, who: 'a', do: 'walk', to: 70 }, { t: 1, who: 'b', do: 'jump' }] });
  assert.deepEqual(script.characters.map((c) => c.hair), ['twintails', 'braid', 'braids']);
  assert.ok(script.characters.every((c) => c.voice === 'woman' || c.voice === 'girl'));
  sweep(compile(script));
});

test('角色建立：運動服、睡衣與冬季服裝（高領毛衣、羽絨外套、長大衣）、耳罩、手套', async () => {
  const { normalizeLook, outfitsFor, outfitName, extrasOf, skirtOf, hairPlan, accessoriesOf, describeLook, OUTFIT_HIDE } = await import('../js/engine/looks.js');
  for (const g of ['male', 'female']) for (const k of ['sport', 'pajamas', 'sweater', 'puffer', 'coat']) assert.ok(outfitsFor(g).includes(k), g + k);
  assert.equal(outfitName('sport', 'female'), '運動服');
  assert.equal(outfitName('pajamas', 'male'), '睡衣');
  // 用 oldclassy 的長袖長褲當底：拿掉高帽，也不用它帶鬍子的頭髮
  assert.deepEqual(OUTFIT_HIDE.coat, ['Hat']);
  assert.equal(hairPlan(normalizeLook({ gender: 'male', hair: 'short', outfit: 'sweater' })).own, false);
  const kinds = (o) => extrasOf(normalizeLook({ gender: 'female', outfit: o })).map((e) => e[0]);
  assert.deepEqual(kinds('sport'), ['stripes', 'zip']);
  assert.deepEqual(kinds('puffer'), ['puffer', 'furcollar']);
  // 長大衣的下擺：裡面還是褲子（2D 不換成膚色）
  assert.equal(skirtOf(normalizeLook({ gender: 'male', outfit: 'coat' })).coat, true);
  // 耳罩和耳機、帽子只能擇一
  assert.deepEqual(normalizeLook({ accessories: ['earmuffs', 'beanie', 'mittens'] }).accessories, ['beanie', 'mittens']);
  const L = normalizeLook({ gender: 'female', outfit: 'puffer', accessories: ['earmuffs', 'mittens'] });
  assert.deepEqual(accessoriesOf(L).map((a) => [a.kind, a.where]), [['earmuffs', 'head'], ['mittens', 'body']]);
  assert.match(describeLook(L), /羽絨外套.*耳罩、手套/);
  // 2D 每一套都畫得出來
  const looks = ['sport', 'pajamas', 'sweater', 'puffer', 'coat'].map((o, i) => ({ gender: i % 2 ? 'female' : 'male', outfit: o, accessories: i === 3 ? ['earmuffs', 'mittens'] : [] }));
  const { script } = normalizeScript({ duration: 5, characters: looks.map((look, i) => ({ id: 'c' + i, name: '人' + i, look })), actions: [{ t: 0, who: 'c0', do: 'walk', to: 70 }] });
  sweep(compile(script));
});

test('3D 全身動物：依名稱挑 Quaternius 模型（恐龍、魚…），每個動作用到的片段在模型裡都有', async () => {
  const fs = await import('node:fs');
  const { assign } = await import('../js/engine/three3d.js');
  const { CREATURES, clipKey } = await import('../js/engine/creatures3d.js');
  const names = { 恐龍: 'dinosaurs/trex', 暴龍: 'dinosaurs/trex', 迅猛龍: 'dinosaurs/velociraptor', 三角龍: 'dinosaurs/triceratops', 劍龍: 'dinosaurs/stegosaurus',
    鴨嘴龍: 'dinosaurs/parasaurolophus', 腕龍: 'dinosaurs/apatosaurus', 甲龍: 'dinosaurs/stegosaurus', 棘龍: 'dinosaurs/trex', 恐龍寶寶: 'dinosaurs/trex', 禽龍: 'dinosaurs/parasaurolophus', 蛇頸龍: 'dinosaurs/apatosaurus', spinosaurus: 'dinosaurs/trex', 老鼠: 'enemies/rat', 蛇: 'enemies/snake', 眼鏡蛇: 'enemies/snake_angry',
    蜘蛛: 'enemies/spider', 黃蜂: 'enemies/wasp', 蜜蜂: 'enemies/wasp', 青蛙: 'enemies/frog', 蝙蝠: 'monsters/bat', 噴火龍: 'monsters/dragon', 骷髏: 'monsters/skeleton', 史萊姆: 'monsters/slime', 小丑魚: 'fish/clownfish', 斑馬小丑魚: 'fish/zebraclownfish', 金魚: 'fish/goldfish',
    錦鯉: 'fish/koi', 鯊魚: 'fish/shark', 河豚: 'fish/puffer', 鮪魚: 'fish/tuna', 翻車魚: 'fish/sunfish', 食人魚: 'fish/piranha' };
  for (const [k, want] of Object.entries(names)) { // 劇本一次最多幾個角色，一隻一隻試
    const { script } = normalizeScript({ characters: [{ id: 'd', species: k }], actions: [{ t: 0, who: 'd', do: 'idle' }] });
    assert.ok(script.characters[0].critter || script.characters[0].species, k);
    assert.equal(assign(script.characters, true).get('d')?.file, want, k);
  }
  // 只寫「魚」：幾種常見的魚輪流
  const { script } = normalizeScript({ characters: [{ id: 'a', species: '魚' }, { id: 'b', species: '魚' }], actions: [{ t: 0, who: 'a', do: 'idle' }] });
  const r = assign(script.characters, true);
  assert.notEqual(r.get('a').file, r.get('b').file);
  for (const [k, c] of Object.entries(CREATURES)) {
    const buf = fs.readFileSync(new URL(`../vendor/quaternius/${c.dir}/${k}.glb`, import.meta.url));
    const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
    const clips = new Set(json.animations.map((a) => clipKey(a.name)));
    for (const [act, C] of Object.entries(c.table)) assert.ok(clips.has(C.clip), `${k} ${act} ${C.clip}`);
  }
});

test('食物道具：新食物的中文、英文都認得，3D 模型檔都在，2D 圖也在', async () => {
  const fs = await import('node:fs');
  const { PROPS3D, props3dFiles } = await import('../js/engine/cinema/props3d.js');
  const { EXTRA_PROPS } = await import('../js/engine/fluent.js');
  const { script } = normalizeScript({ characters: [{ id: 'a', kind: 'boy' }],
    props: [{ id: 'p1', kind: '熱狗' }, { id: 'p2', kind: 'french fries' }, { id: 'p3', kind: '雞腿' }, { id: 'p4', kind: '湯' }, { id: 'p5', kind: '柳丁' }],
    actions: [{ t: 0, who: 'a', do: 'eat', prop: 'p1' }] });
  assert.deepEqual(script.props.map((p) => p.kind), ['hotdog', 'fries', 'chicken', 'soup', 'orange']);
  assert.deepEqual(props3dFiles(script.props), ['food/hotdog', 'food/fries', 'food/chickenleg', 'food/cookingpot_soup', 'food/orange']);
  for (const [k, P] of Object.entries(PROPS3D)) {
    if (!P.gen) assert.ok(fs.existsSync(new URL(`../vendor/quaternius/${P.m}.glb`, import.meta.url)), P.m);
    if (EXTRA_PROPS[k]) assert.ok(fs.existsSync(new URL(`../vendor/${(await import('../js/engine/fluent.js')).artFile(EXTRA_PROPS[k][0])}`, import.meta.url)), k);
  }
});

test('交通道具：計程車、救護車、校車、電車、紅綠燈、停車標誌、三角錐是大型道具，3D 用交通模型', async () => {
  const { props3dFiles } = await import('../js/engine/cinema/props3d.js');
  const { script } = normalizeScript({ characters: [{ id: 'a', kind: 'boy' }],
    props: ['計程車', '救護車', '校車', '火車', '紅綠燈', '停車標誌', '三角錐', '公車'].map((k, i) => ({ id: 'p' + i, kind: k })), actions: [{ t: 0, who: 'a', do: 'idle' }] });
  assert.deepEqual(script.props.map((p) => p.kind), ['taxi', 'ambulance', 'schoolbus', 'tram', 'trafficlight', 'stopsign', 'cone', 'bus']);
  assert.ok(script.props.every((p) => isBigProp(p.kind)));
  assert.equal(props3dFiles(script.props).length, 8);
});

test('背景音樂：每種情緒都有錄音檔，同一份劇本固定同一首，music: none 不放', async () => {
  const { BGM, pickBgm } = await import('../js/engine/sfx.js');
  const { existsSync } = await import('node:fs');
  for (const mood of ['happy', 'playful', 'epic', 'calm', 'tense', 'sad']) {
    assert.ok(BGM[mood]?.length >= 3, mood);
    for (const n of BGM[mood]) assert.ok(existsSync(new URL(`../vendor/opengameart/bgm/${n}.mp3`, import.meta.url)), n);
  }
  const s = normalizeScript({ title: '去公園', mood: 'playful', characters: [{ id: 'a', name: '小明' }], actions: [] }).script;
  assert.equal(pickBgm(s), pickBgm(s));
  assert.ok(BGM.playful.includes(pickBgm(s)));
  const picked = new Set(['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛'].map((t) => pickBgm({ ...s, title: t })));
  assert.ok(picked.size >= 3, '不同劇本會分到不同的曲子');
  const off = normalizeScript({ title: 'x', music: 'none', characters: [], actions: [] }).script;
  assert.equal(off.music, 'none'); assert.equal(pickBgm(off), null);
});

test('環境音：依場景、時間、天氣挑錄音，ambience: none 不放', async () => {
  const { AMBIENCE, pickAmbience } = await import('../js/engine/sfx.js');
  const { existsSync } = await import('node:fs');
  for (const n of AMBIENCE) assert.ok(existsSync(new URL(`../vendor/opengameart/ambience/${n}.mp3`, import.meta.url)), n);
  const names = (r) => pickAmbience(normalizeScript({ title: 'x', characters: [], actions: [], ...r }).script).map((a) => a.name);
  assert.deepEqual(names({ scene: 'park' }), ['birds']);
  assert.deepEqual(names({ scene: 'park', time: 'night' }), ['crickets']);
  assert.deepEqual(names({ scene: 'beach' }), ['waves']);
  assert.deepEqual(names({ scene: 'sea' }), ['bubbles']);
  assert.deepEqual(names({ scene: 'city', weather: 'rain' }), ['rain', 'city']);
  assert.deepEqual(names({ scene: 'room' }), []);
  assert.deepEqual(names({ scene: 'room', weather: 'rain' }), ['rain']);
  assert.deepEqual(names({ scene: 'classroom' }), []);
  assert.deepEqual(names({ scene: 'classroom', weather: 'rain' }), ['rain']);
  assert.deepEqual(names({ scene: 'snow' }), ['wind']);
  assert.deepEqual(names({ scene: 'park', ambience: 'none' }), []);
  for (const scene of ['snow', 'beach', 'city', 'forest', 'park', 'room', 'sea', 'desert', 'mushroom', 'candy'])
    for (const time of ['day', 'sunset', 'night']) for (const n of names({ scene, time })) assert.ok(AMBIENCE.includes(n), `${scene}/${time}: ${n}`);
});

test('RPG 音效：客廳進出開關門、坐下、拿書；錄音檔都在', async () => {
  const { existsSync } = await import('node:fs');
  for (const [n, k] of [['book', 3], ['cloth', 4], ['creak', 3], ['door-open', 2], ['door-close', 2]])
    for (let i = 0; i < k; i++) assert.ok(existsSync(new URL(`../vendor/kenney/sfx/${n}-${i}.mp3`, import.meta.url)), `${n}-${i}`);
  const mk = (scene) => {
    const s = normalizeScript({ title: 'x', scene, characters: [{ id: 'a', name: '小明', x: -10 }, { id: 'b', name: '小美' }], props: [{ id: 'bk', kind: 'book', x: 50 }],
      actions: [{ t: 0, who: 'a', do: 'walk', to: 40 }, { t: 0, who: 'b', do: 'sit', dur: 2 }, { t: 2, who: 'a', do: 'pickup', prop: 'bk' }, { t: 3, who: 'a', do: 'walk', to: 120 }] }).script;
    s.characters[0].x = -10;
    return compile(s).sfx.map((e) => e.kind).filter((k) => k !== 'step');
  };
  assert.deepEqual(mk('room'), ['door-open', 'creak', 'book', 'door-close']);
  assert.deepEqual(mk('classroom'), ['door-open', 'creak', 'book', 'door-close']);
  assert.deepEqual(mk('park'), ['creak', 'book'], '公園坐在長椅上也是吱嘎聲');
});

test('像素風：背景零件與表情泡泡的對應都有圖檔', async () => {
  const { existsSync, readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../js/engine/kenney.js', import.meta.url), 'utf8');
  const bg = JSON.parse(src.match(/const PIXEL_BG = (\[[^\]]+\])/)[1].replace(/'/g, '"'));
  for (const n of bg) assert.ok(existsSync(new URL(`../vendor/kenney/pixel/${n}.png`, import.meta.url)), n);
  const { PIXEL_EMOTE } = await import('../js/engine/kenney.js');
  const { EMOTE_FX } = await import('../js/engine/emote.js');
  for (const [kind, n] of Object.entries(PIXEL_EMOTE)) {
    assert.ok(EMOTE_FX[kind] || ['zzz', 'sweat'].includes(kind), kind);
    assert.ok(existsSync(new URL(`../vendor/kenney/emotes/${n}.png`, import.meta.url)), n);
  }
});

test('王室：3D 不再戴騎士頭盔，自動穿王袍或禮服並戴皇冠', async () => {
  const { autoLook, assign } = await import('../js/engine/three3d.js');
  const { accessoriesOf } = await import('../js/engine/looks.js');
  const cast = normalizeScript({ title: 'x', characters: [{ id: 'k', name: '國王', voice: 'old-man' }, { id: 'p', name: '公主', voice: 'girl' }, { id: 'n', name: '騎士', voice: 'man' }, { id: 'm', name: '小明' }], actions: [] }).script.characters;
  const [k, p, n, m] = cast;
  assert.equal(autoLook(k).outfit, 'royal'); assert.equal(autoLook(p).outfit, 'gown');
  for (const c of [k, p]) assert.deepEqual(accessoriesOf(autoLook(c)).map((a) => a.kind), ['crown']);
  assert.equal(autoLook(n), null); assert.equal(autoLook(m), null);
  const a = assign(cast);
  assert.equal(a.get('k').model, 'suit_male'); assert.equal(a.get('p').model, 'oldclassy_female'); assert.equal(a.get('n').model, 'knight_golden_male');
});

test('鏡頭：畫風給實際身高（3D 動畫風）時，特寫對準較矮的 3D 人物並放大', async () => {
  const { cameraAt } = await import('../js/engine/render.js');
  const m = compile(normalizeScript({ title: 'x', duration: 4, characters: [{ id: 'a', name: '小明', voice: 'man' }], actions: [], camera: [{ t: 0, shot: 'close', on: 'a' }] }).script);
  const c2 = cameraAt(m, 1), c3 = cameraAt(m, 1, { charHeight: () => 184 });
  assert.ok(c3.z > c2.z, '3D 特寫放大');
  assert.ok(c3.cy > c2.cy, '3D 對焦點比較低（人比較矮）');
  const w = compile(normalizeScript({ title: 'x', duration: 4, characters: [{ id: 'a', name: '小明' }], actions: [], camera: [{ t: 0, shot: 'wide', on: 'a' }] }).script);
  assert.equal(cameraAt(w, 1, { charHeight: () => 180 }).z, cameraAt(w, 1).z, '全景不放大');
});

test('攤手：shrug 動作與別名（攤手、聳肩、無奈）', () => {
  for (const d of ['shrug', '攤手', '聳肩', 'shrugs']) {
    const s = normalizeScript({ title: 'x', characters: [{ id: 'a', name: '哥哥' }], actions: [{ t: 1, who: 'a', do: d, dur: 1.5 }] }).script;
    assert.equal(s.actions[0].do, 'shrug', d);
  }
});

test('交通工具：arrive／leave／from 讓車開進場、停下、再開走，並有引擎聲', async () => {
  const { driveAt } = await import('../js/engine/compile.js');
  const { script } = normalizeScript({ title: 'x', duration: 9, characters: [{ id: 'a', name: '小明' }], actions: [],
    props: [{ id: 'b', kind: 'bus', x: 60, arrive: 3, leave: 6 }, { id: 'c', kind: 'ambulance', x: 40, arrive: 2.5, from: '右邊' }, { id: 'd', kind: 'car', x: 20 }] });
  const bus = script.props.find((p) => p.id === 'b'), amb = script.props.find((p) => p.id === 'c');
  assert.deepEqual(bus.drive, { arrive: 3, leave: 6, from: 'left' });
  assert.equal(amb.drive.from, 'right');
  assert.equal(script.props.find((p) => p.id === 'd').drive, undefined, '沒寫 arrive／leave 的車照舊停著');
  const m = compile(script);
  const at = (id, t) => groundProps(m, t).find((p) => p.id === id);
  assert.ok(at('b', 0.2).wx < -500, '進場前在畫面左邊外面');
  assert.ok(at('b', 2).wx < at('b', 2.6).wx, '往右開');
  assert.equal(at('b', 4).wx, at('b', 5).wx, '停著');
  assert.equal(at('b', 4).bob, 0);
  assert.ok(at('b', 8.9).wx > 2400, '開出畫面右邊');
  assert.equal(at('b', 2).facing, 1); assert.equal(at('c', 2).facing, -1);
  assert.ok(at('c', 0.2).wx > 2000, '救護車從右邊進來');
  assert.equal(at('d', 1).facing, undefined);
  assert.equal(driveAt(bus, 3).moving, false);
  const kinds = m.sfx.map((e) => e.kind);
  assert.ok(kinds.includes('engine') && kinds.includes('siren') && kinds.includes('horn'));
});

test('坐著說話：坐下後接著說話、揮手，3D 用的狀態維持坐姿並帶坐著做的動作與時間', () => {
  const { script } = normalizeScript({ title: 'x', scene: 'room', duration: 8, characters: [{ id: 'a', name: '小明' }],
    actions: [{ t: 0.3, who: 'a', do: 'sit', dur: 1.5 }, { t: 1.8, who: 'a', do: 'talk', text: '好累喔', dur: 3 }, { t: 4.8, who: 'a', do: 'wave', dur: 1.5 }] });
  const m = compile(script);
  const st = charState(m, 'a', 3);
  assert.equal(st.act, 'sit'); assert.equal(st.seatedAct, 'talk');
  assert.ok(Math.abs(st.seatTau - 1.2) < 1e-6 && Math.abs(st.seatLeft - 1.8) < 1e-6);
  assert.ok(st.talking, '對話框照常出現');
  assert.equal(charState(m, 'a', 5).seatedAct, 'wave');
  assert.equal(charState(m, 'a', 1).seatedAct, undefined, '坐下的過程本身不是坐著做的動作');
});

test('坐下要有座位：先走到椅子、沙發、長椅再坐；沒有座位時一開始就放一張，不會憑空坐下', async () => {
  const { SEAT_H } = await import('../js/engine/script.js');
  const { CHAR_SCALE } = await import('../js/engine/core.js');
  // 客廳：劇本有沙發，兩個人坐同一張沙發要坐不同的位子；指定椅子的人坐椅子
  const r = normalizeScript({ title: 'x', scene: 'room', duration: 8, characters: [{ id: 'a', name: '小明', x: 10 }, { id: 'b', name: '小美', x: 90 }, { id: 'c', name: '阿華', x: 50 }],
    props: [{ id: 'so', kind: '沙發', x: 50 }, { id: 'ch', kind: 'chair', x: 80 }],
    actions: [{ t: 0.5, who: 'a', do: 'sit', dur: 3 }, { t: 0.5, who: 'c', do: 'sit', dur: 3 }, { t: 0.5, who: 'b', do: 'sit', to: 'ch', dur: 3 }] });
  assert.deepEqual(r.script.actions.map((a) => a.seat), ['so', 'so', 'ch']);
  const m = compile(r.script);
  const segA = m.segs.a;
  assert.equal(segA[0].act, 'walk', '離沙發遠：先走過去');
  assert.equal(segA[1].act, 'sit'); assert.equal(segA[1].seat, 'so');
  assert.notEqual(charState(m, 'a', 3).x, charState(m, 'c', 3).x, '同一張沙發坐不同位子');
  const st = charState(m, 'a', 3);
  assert.equal(st.pose.seatH, SEAT_H * CHAR_SCALE, '屁股在椅面的高度');
  assert.equal(st.seat, 'so');
  // 公園：劇本沒有座位，自動放一張長椅，從第 0 秒就在
  const p = normalizeScript({ title: 'x', scene: 'park', duration: 6, characters: [{ id: 'a', name: '小明', x: 30 }], actions: [{ t: 1, who: 'a', do: 'sit', dur: 2 }] });
  const bench = p.script.props.find((q) => q.kind === 'bench');
  assert.ok(bench, '自動放長椅');
  assert.equal(p.script.actions[0].seat, bench.id);
  assert.ok(groundProps(compile(p.script), 0).some((q) => q.id === bench.id), '一開始就在場景裡');
  // 動物坐下不用椅子
  const d = normalizeScript({ title: 'x', duration: 5, characters: [{ id: 'd', name: '小狗', kind: 'dog' }], actions: [{ t: 1, who: 'd', do: 'sit' }] });
  assert.equal(d.script.props.length, 0); assert.equal(d.script.actions[0].seat, undefined);
});

test('釣魚道具：釣竿、蟲拿得起來；小船、碼頭是大型道具；中文別名都認得', () => {
  const { script } = normalizeScript({ title: 'x', scene: 'beach', duration: 5, characters: [{ id: 'a', name: '阿公' }],
    props: [{ id: 'r', kind: '釣竿', holder: 'a' }, { id: 'w', kind: '魚餌' }, { id: 'b', kind: '船', x: 70 }, { id: 'd', kind: '碼頭', x: 40, holder: 'a' }], actions: [] });
  assert.deepEqual(script.props.map((p) => p.kind), ['fishingrod', 'worm', 'boat', 'dock']);
  assert.equal(script.props[0].holder, 'a');
  assert.ok(isBigProp('boat') && isBigProp('dock') && !isBigProp('fishingrod') && !isBigProp('worm'));
  assert.equal(script.props[3].holder, null, '碼頭拿不起來');
});

test('素材包新道具：食物、餐具（拿得起來）與家具（大型）都認得中文名', () => {
  const { script } = normalizeScript({ title: 'x', scene: 'room', duration: 5, characters: [{ id: 'a', name: '小明' }],
    props: [{ id: '1', kind: '可樂' }, { id: '2', kind: '香菇' }, { id: '3', kind: '筷子' }, { id: '4', kind: '南瓜' }, { id: '5', kind: '床' }, { id: '6', kind: '盆栽' }, { id: '7', kind: '垃圾桶' }], actions: [] });
  assert.deepEqual(script.props.map((p) => p.kind), ['soda', 'mushroom', 'chopsticks', 'pumpkin', 'bed', 'plant', 'trashcan']);
  assert.ok(isBigProp('bed') && isBigProp('door') && !isBigProp('soda') && !isBigProp('fork'));
});

test('第二批素材包：汽車、植物道具認得中文名，3D 有模型檔；農場動物對到模型', async () => {
  const { script } = normalizeScript({ title: 'x', scene: 'park', duration: 5,
    characters: [{ id: 'p', kind: '豬' }, { id: 's', kind: '綿羊' }, { id: 'z', kind: '斑馬' }, { id: 'd', kind: '巴哥' }],
    props: [{ id: '1', kind: '警車' }, { id: '2', kind: '跑車' }, { id: '3', kind: '休旅車' }, { id: '4', kind: '玉米' }, { id: '5', kind: '仙人掌' }, { id: '6', kind: '椰子樹' }, { id: '7', kind: '松樹' }, { id: '8', kind: '石頭' }], actions: [] });
  assert.deepEqual(script.props.map((p) => p.kind), ['policecar', 'racecar', 'suv', 'corn', 'cactus', 'palmtree', 'pinetree', 'rock']);
  assert.ok(isBigProp('policecar') && isBigProp('tree') && !isBigProp('corn'));
  const { DRIVES } = await import('../js/engine/script.js');
  assert.ok(DRIVES.has('policecar') && DRIVES.has('suv'));
  const { PROPS3D } = await import('../js/engine/cinema/props3d.js');
  const fs = await import('node:fs');
  for (const k of ['car', 'policecar', 'racecar', 'suv', 'watermelon', 'flower', 'corn', 'cactus', 'palmtree', 'tree', 'pinetree', 'rock'])
    assert.ok(fs.existsSync(new URL(`../vendor/quaternius/${PROPS3D[k].m}.glb`, import.meta.url)), k);
  const { assign } = await import('../js/engine/three3d.js');
  const a = assign(script.characters);
  assert.deepEqual(script.characters.map((c) => a.get(c.id)?.model), ['pig', 'sheep', 'zebra', 'pug']);
  for (const c of script.characters) assert.ok(fs.existsSync(new URL(`../vendor/quaternius/${a.get(c.id).file}.glb`, import.meta.url)), c.id);
});

test('戶外場景模型清單的檔案都存在', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../js/engine/cinema/render3d.js', import.meta.url), 'utf8');
  const n5 = (base, n = 5) => Array.from({ length: n }, (_, i) => `${base}_${i + 1}`);
  const list = eval(src.match(/export const SCENERY = (\[[\s\S]*?\]);/)[1]);
  assert.ok(list.length > 30);
  for (const n of list) assert.ok(fs.existsSync(new URL(n.startsWith('oga/') ? `../vendor/${n}.glb` : `../vendor/quaternius/${n}.glb`, import.meta.url)), n);
});

test('城市建築模型的檔案都存在', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../js/engine/cinema/render3d.js', import.meta.url), 'utf8');
  const list = eval(src.match(/export const CITY_BUILDINGS = (\[[^\]]*\])/)[1]);
  assert.equal(list.length, 7);
  for (const n of list) assert.ok(fs.existsSync(new URL(`../vendor/quaternius/buildings/${n}.glb`, import.meta.url)), n);
});

test('整理過的劇本再整理一次不變（「我的作品」重新打開時動物、恐龍不會變成小狗）', async () => {
  const { SAMPLES } = await import('../js/samples.js');
  const raw = { title: '動物園', scene: 'park', characters: [
    { id: 'a', kind: 't-rex', name: '暴暴' }, { id: 'b', kind: 'velociraptor', name: '迅迅' }, { id: 'c', species: '三角龍', name: '角角' },
    { id: 'd', kind: 'rabbit', name: '兔兔' }, { id: 'e', kind: 'penguin', name: '企企' }, { id: 'f', kind: '巴哥', name: '豬豬' }, { id: 'g', kind: 'shiba', name: '柴柴' }, { id: 'h', kind: 'cat', name: '咪咪' }],
    props: [{ id: 'p', kind: 'cake', x: 50 }, { id: 'bag', kind: 'backpack', holder: 'h' }], actions: [{ t: 0.5, who: 'a', do: 'walk', to: 60 }], effects: [{ t: 1, kind: 'sparkle' }] };
  for (const r of [raw, ...SAMPLES.map((s) => s.script ?? s)]) {
    const a = normalizeScript(r).script;
    assert.deepStrictEqual(normalizeScript(a).script, a, a.title);
  }
});

test('書包是揹的：一開始拿著、或只被撿起來的書包改成揹在背上；送人、丟出去的照舊是道具', () => {
  const { script } = normalizeScript({ characters: [{ id: 'a', name: '小明' }, { id: 'b', name: '小美' }, { id: 'c', name: '阿華', wear: ['書包'] }, { id: 'd', name: '小強' }],
    props: [{ id: 'b1', kind: 'backpack', holder: 'a' }, { id: 'b2', kind: '書包', x: 40, color: 'blue' }, { id: 'b3', kind: 'backpack', holder: 'd' }],
    actions: [{ t: 0.5, who: 'b', do: 'pickup', prop: 'b2' }, { t: 1, who: 'd', do: 'give', prop: 'b3', to: 'a' }] });
  const wear = Object.fromEntries(script.characters.map((c) => [c.id, c.wear?.map((w) => w.kind + w.color)]));
  assert.deepEqual(wear, { a: ['backpack#c94b4b'], b: ['backpack#3b6fd4'], c: ['backpack#c94b4b'], d: undefined });
  assert.deepEqual(script.props.map((p) => p.id), ['b3']);
  assert.ok(!script.actions.some((a) => a.do === 'pickup'));
});

test('坐下：沙發最多坐 4 人、坐滿了不再排人上去；別人指定的座位不搶', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  let { script } = normalizeScript({ scene: 'room', characters: ids.map((id, i) => ({ id, name: id, x: 15 + i * 17 })), actions: ids.map((who) => ({ t: 0.3, who, do: 'sit' })) });
  const kinds = script.actions.filter((a) => a.do === 'sit').map((a) => script.props.find((p) => p.id === a.seat).kind);
  assert.deepEqual(kinds, ['sofa', 'sofa', 'sofa', 'sofa', 'chair']);
  const [sofa, chair] = script.props;
  assert.equal(sofa.seats, 4);
  assert.ok(Math.abs(sofa.x - chair.x) > 20, '椅子不放在沙發上');
  ({ script } = normalizeScript({ scene: 'room', characters: ids.map((id, i) => ({ id, name: id, x: 15 + i * 17 })),
    props: [{ id: 's', kind: 'sofa', x: 40 }, { id: 'c', kind: 'chair', x: 85 }],
    actions: [...['a', 'b', 'c', 'd', 'e'].map((who) => ({ t: 0.3, who, do: 'sit', to: 's' })), { t: 0.3, who: 'e', do: 'sit', to: 'c' }].slice(0, 4).concat([{ t: 0.3, who: 'e', do: 'sit', to: 'c' }]) }));
  assert.deepEqual(script.actions.filter((a) => a.do === 'sit').map((a) => a.seat), ['s', 's', 's', 's', 'c']);
});

test('模型、圖片的網址從程式檔的位置算，不從網頁算（網站在 /animate/ 底下）', async () => {
  const fs = await import('node:fs');
  for (const f of ['js/engine/cinema/render3d.js', 'js/engine/three3d.js']) {
    const src = fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.ok(!/loadAsync\(\s*[`'"]\.\.?\//.test(src), f);
  }
});

test('寶箱、禮物：裡面的道具打開時才跳出來，之前看不到；沒寫 in 的寶物推斷成在箱子裡；重新正規化結果一樣', () => {
  const raw = {
    title: '寶箱', scene: 'forest', duration: 9,
    characters: [{ id: 'a', name: '小明', x: 20 }],
    props: [{ id: 'box', kind: '寶箱', x: 60 }, { id: 'gem', kind: 'gem', x: 30 }, { id: 'cup', kind: '獎盃', x: 80 }],
    actions: [{ t: 0.5, who: 'a', do: '打開', prop: 'box', dur: 2 }, { t: 5, who: 'a', do: 'pickup', prop: 'cup' }],
  };
  const { script } = normalizeScript(raw);
  assert.equal(script.props[0].kind, 'chest');
  assert.deepEqual(script.props.filter((p) => p.in === 'box').map((p) => p.id).sort(), ['cup', 'gem']);
  assert.equal(script.actions[0].do, 'open');
  assert.deepEqual(normalizeScript(script).script, script);
  const m = compile(script);
  const kinds = (t) => groundProps(m, t).map((p) => p.kind).sort();
  assert.deepEqual(kinds(0.2), ['chest']);
  assert.equal(groundProps(m, 0.2)[0].open, 0);
  assert.deepEqual(kinds(4), ['chest', 'gem', 'trophy']);
  assert.equal(groundProps(m, 4).find((p) => p.kind === 'chest').open, 1);
  // 開箱的人走到箱子旁邊
  assert.ok(Math.abs(charState(m, 'a', 2.4).x - stageX(60)) < 300);
  // 寫明 in 的禮物：拆開後禮物不見，裡面的熊出來；沒寫 open 的劇本照舊（道具一開始就在）
  const g = normalizeScript({ title: 'x', characters: [{ id: 'a', name: '小明' }], props: [{ id: 'g', kind: 'gift', x: 50 }, { id: 't', kind: 'teddy', in: 'g' }, { id: 'b', kind: 'ball', x: 30 }], actions: [{ t: 1, who: 'a', do: 'open', prop: 'g' }] }).script;
  const gm = compile(g);
  assert.deepEqual(groundProps(gm, 0.5).map((p) => p.kind).sort(), ['ball', 'gift']);
  assert.deepEqual(groundProps(gm, 4).map((p) => p.kind).sort(), ['ball', 'teddy']);
  const plain = compile(normalizeScript({ title: 'x', characters: [{ id: 'a', name: '小明' }], props: [{ id: 'gem', kind: 'gem', x: 50 }], actions: [{ t: 1, who: 'a', do: 'cheer' }] }).script);
  assert.deepEqual(groundProps(plain, 0).map((p) => p.kind), ['gem']);
  // appear：到那一秒才出現
  const ap = compile(normalizeScript({ title: 'x', characters: [{ id: 'a', name: '小明' }], props: [{ id: 's', kind: 'star', x: 50, appear: 3 }], actions: [] }).script);
  assert.equal(groundProps(ap, 2).length, 0);
  assert.equal(groundProps(ap, 4).length, 1);
});

test('拍照：拍照的人站到隊伍另一端、面向大家、手上拿相機；其他人聚在一起；有快門聲與閃光；重新正規化結果一樣', () => {
  const raw = {
    title: '拍照', scene: 'park', duration: 7,
    characters: [{ id: 'a', name: '小明', x: 50 }, { id: 'b', name: '小美', x: 15 }, { id: 'c', name: '阿華', x: 85 }, { id: 'd', name: '小芳', x: 40 }],
    actions: [{ t: 1, who: 'a', do: '拍照' }, { t: 1, who: 'd', do: 'wave', dur: 3.5 }],
  };
  const { script } = normalizeScript(raw);
  const ph = script.actions.find((x) => x.do === 'photo');
  assert.ok(ph && ph.prop && script.props.find((p) => p.id === ph.prop).kind === 'camera');
  assert.deepEqual(normalizeScript(script).script, script);
  const m = compile(script);
  const end = ph.t + ph.dur - 0.1, xs = ['b', 'c', 'd'].map((id) => charState(m, id, end).x);
  const lo = Math.min(...xs), hi = Math.max(...xs), me = charState(m, 'a', end);
  // 被拍的人聚在一起（原本分散在兩邊），拍照的人在隊伍外面一段距離、面向隊伍
  assert.ok(hi - lo < 700, `${xs}`);
  assert.ok(me.x < lo - 300 || me.x > hi + 300, `${me.x} ${xs}`);
  assert.equal(me.facing, me.x < lo ? 1 : -1);
  assert.equal(me.act, 'photo');
  assert.equal(me.hold?.kind, 'camera');
  // 在做別的事的人（d 在揮手）留在原地
  assert.equal(charState(m, 'd', end).x, charState(m, 'd', 0.5).x);
  assert.ok(m.sfx.some((s) => s.kind === 'shutter'));
  assert.ok(m.effects.some((e) => e.kind === 'flash'));
  // 相機只在拍照時出現
  const cam = (t) => groundProps(m, t).some((p) => p.kind === 'camera') || !!charState(m, 'a', t).hold;
  assert.equal(cam(0.5), false);
  assert.equal(cam(end), true);
  // 指定被拍的人：只有他們會走過來
  const t2 = normalizeScript({ ...raw, actions: [{ t: 1, who: 'a', do: 'photo', target: ['b'] }] }).script;
  assert.deepEqual(t2.actions[0].targets, ['b']);
  const m2 = compile(t2);
  assert.equal(charState(m2, 'c', 3.5).x, charState(m2, 'c', 0).x);
});

test('鏡頭：台詞提到別的角色時，說話的人和被提到的角色都拍進來（2D 與 3D 自動導演）', async () => {
  const { cameraAt } = await import('../js/engine/render.js');
  const { planShots } = await import('../js/engine/cinema/director.js');
  const m = compile(normalizeScript({ title: 'x', duration: 8, characters: [{ id: 'a', name: '哥哥', x: 15 }, { id: 'b', name: '妹妹', x: 85 }],
    camera: [{ t: 0, shot: 'wide' }, { t: 1, shot: 'close', on: 'a' }],
    actions: [{ t: 3, who: 'a', do: 'talk', text: '妹妹你看！', dur: 2 }] }).script);
  assert.deepEqual(m.mentions.map((x) => [x.who, x.on]), [['a', 'b']]);
  const before = cameraAt(m, 2), during = cameraAt(m, 4);
  assert.ok(during.z < before.z, '提到妹妹時拉遠');
  const half = 960 / during.z, xs = ['a', 'b'].map((id) => m.placeAt(id, 4).x);
  for (const x of xs) assert.ok(x > during.cx - half && x < during.cx + half, '兩個人都在畫面裡');
  const shots = planShots(m);
  assert.ok(shots.some((s) => s.type === 'pair' && s.on === 'a' && s.with === 'b' && s.t0 === 3), '3D 插入雙人鏡頭');
});

test('猛獸登場：先自動吼一聲（畫面外只聽得到）、慢慢追進來，被追的人在牠露面時就開始逃', () => {
  const { script } = normalizeScript({ title: 'x', duration: 15, scene: 'forest',
    characters: [{ id: 'a', name: '哥哥', x: 40 }, { id: 'trex', name: '暴龍', kind: 'animal', species: '暴龍', x: -10 }],
    actions: [{ t: 8, who: 'trex', do: 'chase', to: 'a', dur: 1.5 }, { t: 10.5, who: 'a', do: 'flee', to: 110, dur: 2 }, { t: 3, who: 'a', do: '吼叫' }] });
  const roar = script.actions.filter((a) => a.roar);
  assert.ok(roar.some((a) => a.who === 'trex' && a.t < 8 && a.t >= 6.5), '登場前自動吼叫');
  assert.ok(roar.some((a) => a.who === 'a' && a.do === 'angry'), '吼叫的別名，動作照生氣');
  const chase = script.actions.find((a) => a.do === 'chase'), flee = script.actions.find((a) => a.do === 'flee');
  assert.ok(chase.dur >= 2.5, '慢慢追進來');
  assert.ok(flee.t < 10 && flee.t > chase.t, '露面時就逃');
  assert.ok(Math.abs(flee.t + flee.dur - 12.5) < 1e-6, '逃跑結束時間不變');
  const m = compile(script);
  assert.ok(m.sfx.some((e) => e.kind === 'roar' && e.big), '吼聲');
  assert.ok(m.rumbles.length >= 1, '畫面震動');
  assert.deepEqual(normalizeScript(script).script.actions, script.actions, '重新正規化結果一樣');
});

test('錄音音效第二批：檔案都在；恐龍腳步由遠而近、聲道跟著位置；閃電有雷聲', async () => {
  const { existsSync } = await import('node:fs');
  const { OGA_FILES } = await import('../js/engine/sfx.js');
  const { panOf, nearOf } = await import('../js/engine/compile.js');
  for (const [n, k] of Object.entries(OGA_FILES)) for (let i = 0; i < k; i++) assert.ok(existsSync(new URL(`../vendor/opengameart/sfx/${n}-${i}.mp3`, import.meta.url)), `${n}-${i}`);
  assert.ok(panOf(-300) < -0.8 && panOf(2300) > 0.8 && Math.abs(panOf(960)) < 0.01);
  assert.equal(nearOf(500), 1); assert.ok(nearOf(-500) < nearOf(-100) && nearOf(-5000) >= 0.3);
  const { script } = normalizeScript({ title: 'x', scene: 'forest', duration: 12,
    characters: [{ id: 'a', name: '哥哥', x: 40 }, { id: 'trex', name: '暴龍', kind: 'animal', species: '暴龍', x: -10 }, { id: 'rap', name: '迅猛龍', kind: 'animal', species: '迅猛龍', x: 90 }],
    actions: [{ t: 2, who: 'trex', do: 'walk', to: 30, dur: 4 }, { t: 2, who: 'rap', do: 'walk', to: 70, dur: 2 }], effects: [{ t: 8, kind: 'lightning' }, { t: 9, kind: 'fireworks' }] });
  const m = compile(script);
  const st = m.sfx.filter((e) => e.kind === 'stomp');
  assert.ok(st.length >= 4, '暴龍有重腳步');
  assert.ok(st[0].vol < st.at(-1).vol && st[0].pan < -0.5, '從左邊畫面外走進來，越來越大聲');
  assert.ok(m.rumbles.some((r) => r.t > 2 && r.t < 6 && r.k < 1), '暴龍在畫面內走路畫面微震');
  assert.ok(st.every((e) => e.pan < 0), '迅猛龍（在右邊）沒有重腳步');
  assert.ok(m.sfx.some((e) => e.kind === 'thunder') && m.sfx.some((e) => e.kind === 'firework'));
});

test('錄音音效第三批（Freesound）：檔案都在；動物說話用叫聲、人有反應聲、公車煞車、拍手', async () => {
  const { existsSync, readFileSync } = await import('node:fs');
  const { FS_FILES } = await import('../js/engine/sfx.js');
  const { voiceOf } = await import('../js/engine/compile.js');
  const lic = readFileSync(new URL('../vendor/freesound/sfx/License.txt', import.meta.url), 'utf8');
  for (const [n, k] of Object.entries(FS_FILES)) for (let i = 0; i < k; i++) {
    assert.ok(existsSync(new URL(`../vendor/freesound/sfx/${n}-${i}.mp3`, import.meta.url)), `${n}-${i}`);
    assert.match(lic, new RegExp(`^${n}-${i}\\.mp3 .*https://freesound\\.org/`, 'm'), `License.txt 記下 ${n}-${i}`);
  }
  // 每個 voice-* 都有錄音
  const { script } = normalizeScript({ title: 'x', scene: 'city', duration: 14,
    characters: [{ id: 'k', name: '小明', x: 30 }, { id: 'cat', name: '咪咪', kind: 'cat', x: 50 }, { id: 'cow', name: '牛', kind: 'animal', species: '乳牛', x: 70 }, { id: 'p', name: '企鵝', kind: 'animal', species: '企鵝', x: 85 }],
    props: [{ id: 'b', kind: 'bus', x: 60, arrive: 3 }],
    actions: [{ t: 0.5, who: 'cat', do: 'talk', text: '喵', dur: 1.5 }, { t: 0.5, who: 'p', do: 'talk', text: '嘎', dur: 1.5 },
      { t: 2, who: 'cow', do: 'surprised' }, { t: 3, who: 'k', do: 'laugh' }, { t: 4.5, who: 'k', do: 'surprised' }, { t: 5.5, who: 'k', do: 'flee', to: 90 },
      { t: 7, who: 'k', do: 'sleep', dur: 6 }],
    effects: [{ t: 6, kind: 'clap' }] });
  const ids = Object.fromEntries(script.characters.map((c) => [c.id, c]));
  assert.equal(voiceOf(ids.cat), 'voice-cat'); assert.equal(voiceOf(ids.cow), 'voice-cow'); assert.equal(voiceOf(ids.p), null); assert.equal(voiceOf(ids.k), null);
  for (const v of Object.keys(FS_FILES).filter((n) => n.startsWith('voice-'))) assert.ok(FS_FILES[v] >= 1);
  const m = compile(script), at = (k) => m.sfx.filter((e) => e.kind === k);
  assert.ok(at('call').some((e) => e.voice === 'voice-cat' && e.talk), '貓說話是喵');
  assert.equal(at('blip').length, 1, '只有沒有錄音的企鵝還是嗶嗶聲');
  assert.ok(at('call').some((e) => e.voice === 'voice-cow' && !e.talk), '牛嚇一跳也叫');
  for (const k of ['laugh', 'gasp', 'scream', 'yawn', 'snore', 'clap', 'bus-brake', 'engine']) assert.ok(at(k).length >= 1, k);
  assert.ok(at('scream')[0].pan < 0, '尖叫聲從角色的位置（左邊）傳來');
});

test('角色建立的固定聲音：存在外觀裡、劇本照用；清單和 Claude Flow 一致', async () => {
  const { VOICE_PRESETS, normalizeLook, voiceOf } = await import('../js/engine/looks.js');
  assert.equal(normalizeLook({ voice: 'tw-grandma' }).voice, 'tw-grandma');
  assert.equal(normalizeLook({ voice: 'alien' }).voice, null);
  assert.equal(voiceOf(normalizeLook({ gender: 'female', age: 'child' })), 'girl');
  assert.equal(voiceOf(normalizeLook({ gender: 'female', age: 'child', voice: 'cn-girl' })), 'cn-girl');
  const { script } = normalizeScript({ title: 'x', characters: [{ id: 'a', name: '小美', look: { gender: 'female', age: 'child', voice: 'tw-girl' } }, { id: 'b', name: '小明', voice: 'tw-boy' }, { id: 'c', name: '咪咪', kind: 'cat', voice: 'tw-girl' }] });
  assert.deepEqual(script.characters.map((c) => c.voice), ['tw-girl', 'tw-boy', 'cat']);
  const { readFileSync, existsSync } = await import('node:fs');
  const server = new URL('../../claude_flow/api/_lib/azure-voice.js', import.meta.url);
  if (existsSync(server)) {
    const src = readFileSync(server, 'utf8');
    for (const k of Object.keys(VOICE_PRESETS)) assert.ok(src.includes(`'${k}':`), `Claude Flow 也有 ${k}`);
  }
});

test('排隊：一起走向同一個地方時排成一列，走路途中不會疊在一起或穿過去', () => {
  const kids = ['a', 'b', 'c'];
  const m = build({
    scene: 'city',
    characters: kids.map((id, i) => ({ id, kind: 'person', size: 'small', x: 20 + i * 8 })),
    actions: kids.map((who, i) => ({ t: 1 + i * 0.2, who, do: 'walk', to: 60, dur: 2 })),
  });
  for (let t = 0.5; t <= 4.5; t += 0.25) {
    const xs = kids.map((id) => xAt(m, id, t));
    for (let i = 1; i < xs.length; i++) {
      assert.ok(xs[i] > xs[i - 1], `${t}s 順序亂了：${xs.map(Math.round)}`);
      assert.ok(xs[i] - xs[i - 1] >= (halfWidth(m.byId[kids[i]]) + halfWidth(m.byId[kids[i - 1]])) * 0.7, `${t}s 疊在一起：${xs.map(Math.round)}`);
    }
  }
});

test('上車：等車到站才上、一個接一個、上完車才開走，上車後不畫也不再做別的事', () => {
  const r = normalizeScript({
    duration: 10, scene: 'city',
    characters: [{ id: 'a', kind: 'person', x: 20 }, { id: 'b', kind: 'person', x: 30 }],
    props: [{ id: 'bus', kind: 'schoolbus', x: 70, arrive: 4, leave: 5, from: 'right' }],
    actions: [{ t: 1, who: 'a', do: 'board', prop: '校車' }, { t: 1, who: 'b', do: 'board' }, { t: 8, who: 'a', do: 'wave' }],
  });
  const boards = r.script.actions.filter((a) => a.do === 'board');
  assert.equal(boards.length, 2);
  assert.ok(boards.every((a) => a.prop === 'bus' && a.t >= 4), '車到站前就上車');
  assert.equal(boards[0].who, 'b', '離車近的先上');
  assert.ok(boards[1].t - boards[0].t >= 0.4);
  assert.ok(!r.script.actions.some((a) => a.who === 'a' && a.do === 'wave'), '上車後的動作沒拿掉');
  const leave = r.script.props[0].drive.leave, last = boards[1].t + boards[1].dur;
  assert.ok(leave >= last, `車在 ${leave} 秒就開走，最後一個人 ${last} 秒才上車`);
  const m = compile(r.script);
  assert.equal(charState(m, 'a', boards[1].t - 0.1).gone, false);
  assert.equal(charState(m, 'a', last + 0.1).gone, true);
  // 上車前站在車門旁（車頭那一端，車從右邊開來所以車頭朝左）
  const door = charState(m, 'b', boards[0].t + boards[0].dur - 0.05).x;
  assert.ok(door < stageX(70) && door > stageX(70) - 400, `車門位置 ${Math.round(door)}`);
});

test('城市的車開在人行道後面的馬路上', () => {
  const m = build({ scene: 'city', props: [{ id: 'bus', kind: 'bus', x: 60 }] });
  assert.ok(groundProps(m, 1).some((p) => p.kind === 'bus'));
});

test('AI 沒用 board：走到校車、車停著時走出畫面都改成上車；車開走後走出畫面照常走', () => {
  const r = normalizeScript({
    duration: 12, scene: 'city',
    characters: [{ id: 'a', kind: 'person', x: 20 }, { id: 'b', kind: 'person', x: 30 }, { id: 'm', kind: 'person', x: 10 }],
    props: [{ id: 'bus', kind: 'schoolbus', x: 70, arrive: 3, leave: 8 }],
    actions: [{ t: 4, who: 'a', do: 'walk', to: 'bus' }, { t: 4.5, who: 'b', do: 'walk', to: 120 }, { t: 10, who: 'm', do: 'walk', to: -20 }],
  });
  const acts = r.script.actions;
  assert.deepEqual(acts.filter((a) => a.do === 'board').map((a) => a.who).sort(), ['a', 'b']);
  assert.ok(acts.some((a) => a.who === 'm' && a.do === 'walk'), '車開走後的離場不該改成上車');
});

test('排隊上車：先在車門前排成一列、面向車門，前面的人上車後後面的人往前一格，不會一個一個從原位跑過去', () => {
  const r = normalizeScript({
    duration: 12, scene: 'city',
    characters: ['a', 'b', 'c', 'd'].map((id, i) => ({ id, kind: 'person', size: 'small', x: 15 + i * 10 })),
    props: [{ id: 'bus', kind: 'schoolbus', x: 55, arrive: 3, leave: 7 }],
    actions: ['a', 'b', 'c', 'd'].map((who, i) => ({ t: 4 + i * 0.3, who, do: 'board', prop: 'bus' })),
  });
  const m = compile(r.script);
  const boards = r.script.actions.filter((a) => a.do === 'board').sort((p, q) => p.t - q.t);
  const t0 = boards[0].t - 0.05;
  const xs = boards.map((a) => charState(m, a.who, t0));
  // 排成一列：一人一個身位，都面向車門（車從左邊來，車門在右邊）
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i - 1].x - xs[i].x > 120, `第 ${i} 和第 ${i + 1} 個太近：${xs[i - 1].x} ${xs[i].x}`);
  assert.ok(xs.every((s) => s.facing === 1), '排隊時沒有面向車門');
  // 每個人上車時都從車門出發（前面的人上車後往前移過來），不是從隊伍後面跑過去
  const door = xs[0].x;
  for (const a of boards) assert.ok(Math.abs(charState(m, a.who, a.t + 0.05).x - door) < 30, `${a.who} 上車時不在車門`);
  // 再整理一次（我的作品重新打開）結果一樣
  assert.deepEqual(normalizeScript(r.script).script.actions.map((a) => [a.t, a.who, a.do]), r.script.actions.map((a) => [a.t, a.who, a.do]));
});

test('球有彈性：落地後會再彈起來幾次、越彈越低，滾一小段才停；打到人會往回彈', () => {
  const r = normalizeScript({
    duration: 8, scene: 'park',
    characters: [{ id: 'a', kind: 'person', x: 25 }, { id: 'b', kind: 'person', x: 70 }],
    props: [{ id: 'ball', kind: 'ball', holder: 'a' }, { id: 's', kind: 'soccer', holder: 'b' }],
    actions: [{ t: 0.5, who: 'a', do: 'throw', prop: 'ball' }, { t: 3, who: 'b', do: 'throw', prop: 's', target: 'a', hit: true }],
  });
  const m = compile(r.script);
  const throwBall = m.projectiles.find((p) => p.prop === 'ball' && !p.bounce), b = m.projectiles.find((p) => p.prop === 'ball' && p.bounce);
  assert.ok(b && Math.abs(b.t0 - throwBall.t1) < 1e-9, '球落地後沒有彈跳');
  const hops = b.arcs.filter((a) => a.kind === 'hop');
  assert.ok(hops.length >= 2 && hops.every((a, i) => !i || a.h < hops[i - 1].h), '應該彈好幾下、一次比一次低');
  const ys = []; for (let t = b.t0; t < b.t1; t += 0.02) ys.push(flying(m, t).find((f) => f.prop === 'ball').wy);
  assert.ok(Math.min(...ys) < ys[0] - 50, '落地後沒有再彈起來');
  assert.ok(b.x1 > b.x0, '球應該繼續往前滾');
  const land = m.propEvents.ball.find((e) => e.type === 'land');
  assert.ok(Math.abs(land.t - b.t1) < 1e-9 && land.x === b.x1, '停下來的位置要接在彈跳之後');
  // 打到人：往回彈（往丟的人那邊）
  const s = m.projectiles.find((p) => p.prop === 's' && p.bounce);
  assert.ok(s.arcs[0].kind === 'fall' && s.x1 > s.x0, '打到人應該掉下來、往回彈');
});

test('足球用腳踢：丟足球改成踢；球在腳前的地上，踢出去從地面低低飛出；人先走到球後面', () => {
  const r = normalizeScript({
    duration: 6, scene: 'park',
    characters: [{ id: 'a', kind: 'person', x: 25 }, { id: 'b', kind: 'person', x: 75 }],
    props: [{ id: 's', kind: 'soccer', x: 40 }, { id: 'ball2', kind: 'ball', holder: 'b' }],
    actions: [{ t: 0.5, who: 'a', do: 'throw', prop: 's', target: 'b' }, { t: 3, who: 'b', do: '踢球' }],
  });
  const acts = r.script.actions;
  assert.equal(acts[0].do, 'kick', '丟足球應該改成踢');
  assert.equal(acts[1].do, 'kick'); assert.equal(acts[1].prop, 's', '沒寫踢什麼時踢場上的足球');
  const m = compile(r.script);
  const p = m.projectiles.find((q) => (q.kick || q.pass === 'ground') && q.from === 'a');
  const seg = m.segs.a.find((s) => s.act === 'kick');
  const st = charState(m, 'a', p.t0);
  assert.ok(Math.abs(p.x0 - st.x) < 80 && (p.x0 - st.x) * st.facing > 0, '球應該在踢的人腳前');
  assert.ok(m.segs.a.some((s) => s.move && s.t1 <= seg.t0 + 1e-9), '應該先走到球那邊');
  const f0 = flying(m, p.t0 + 0.01).find((f) => f.prop === 's');
  const top = Math.min(...[0.2, 0.4, 0.6, 0.8].map((k) => flying(m, p.t0 + (p.t1 - p.t0) * k).find((f) => f.prop === 's').wy));
  assert.ok(f0.wy > 900 - 30, '踢出去的球應該從地面出發');
  assert.ok(st.act === 'kick' && seg.t0 < p.t0 && p.t0 < seg.t1);
  assert.ok(top > 500, '踢的球應該飛得低');
});

test('籃球：拿著籃球走路會用手運球（球在身邊上下彈）；投籃會走到籃框前跳投，球進籃框後掉下來', () => {
  const r = normalizeScript({
    duration: 7, scene: 'park',
    characters: [{ id: 'a', kind: 'person', x: 15 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }],
    actions: [{ t: 0.3, who: 'a', do: 'walk', to: 45, dur: 2.2 }, { t: 2.8, who: 'a', do: '投籃' }],
  });
  const shoot = r.script.actions.find((a) => a.do === 'shoot');
  assert.ok(shoot && shoot.prop === 'bb', '投籃應該用籃球');
  const hoop = r.script.props.find((p) => p.id === shoot.hoop);
  assert.equal(hoop?.kind, 'hoop', '沒有籃框時要自動放一個');
  const m = compile(r.script);
  // 運球：走路時球不在手上，在腳邊上下彈，而且有碰地的聲音
  const ys = [];
  for (let t = 0.6; t < 2.2; t += 0.05) { const st = charState(m, 'a', t); assert.equal(st.hold, null); assert.ok(st.dribble, `${t.toFixed(2)} 秒沒有運球`); ys.push(st.dribble.y); }
  assert.ok(Math.max(...ys) - Math.min(...ys) > 60, '球應該上下彈');
  assert.ok(m.sfx.filter((e) => e.kind === 'bounce' && e.t < 2.5).length >= 3, '運球要有咚咚聲');
  // 運球的球路：往下比往上快，手只在上半段碰球（接住、推下去、放開），不跟著球到地面
  const dc = [...Array(100)].map((_, i) => dribbleCurve(i / 100));
  assert.ok(dc.every((d) => d.hand >= d.ball - 1e-9 && d.hand >= 0.65), '手要在球上面、不能甩到地上');
  assert.ok(dribbleCurve(0.95).ball > dribbleCurve(0.05).ball, '球被壓下去比彈上來快（落地前一刻離地比較高）');
  assert.ok(dc.filter((d) => Math.abs(d.hand - d.ball) < 1e-9).length >= 30, '手要跟球接觸一段時間');
  // 投籃：球的拋物線終點在籃框，之後從籃網掉下來彈幾下
  const shot = m.projectiles.find((p) => p.shot), fall = m.projectiles.find((p) => p.bounce && p.t0 === shot.t1);
  assert.ok(shot && Math.abs(shot.x1 - (stageX(hoop.x) + hoop.facing * 75 * 1.7)) < 1, '球應該投向籃框');
  assert.ok(fall && fall.arcs[0].kind === 'fall', '進籃後應該掉下來');
  const peak = Math.min(...[0.3, 0.5, 0.7].map((k) => flying(m, shot.t0 + (shot.t1 - shot.t0) * k).find((f) => f.prop === 'bb').wy));
  assert.ok(peak < shot.y1, '投籃要從上面落進籃框');
  assert.ok(m.sfx.some((e) => e.kind === 'swish'));
});

test('投籃會有投不進：打框彈出去、落地；投好幾次至少進一球也至少沒進一球；同一顆球不會同時出現兩顆', () => {
  const r = normalizeScript({
    duration: 9, scene: 'park',
    characters: [{ id: 'a', kind: 'person', x: 40 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }, { id: 'h', kind: 'hoop', x: 85 }],
    actions: [0.3, 3.3, 6.3].map((t) => ({ t, who: 'a', do: 'shoot' })),
  });
  const shots = r.script.actions.filter((a) => a.do === 'shoot');
  assert.ok(shots.some((a) => a.miss) && shots.some((a) => !a.miss), '投好幾次要有進有不進');
  const m = compile(r.script);
  assert.ok(m.sfx.some((e) => e.kind === 'clank') && m.sfx.some((e) => e.kind === 'swish'));
  // 寫明「沒進」就一定沒進
  const r2 = normalizeScript({ duration: 5, scene: 'park', characters: [{ id: 'a', kind: 'person', x: 40 }], props: [{ id: 'bb', kind: 'basketball', holder: 'a' }],
    actions: [{ t: 0.3, who: 'a', do: 'shoot', text: '投籃沒進' }] });
  assert.equal(r2.script.actions.find((a) => a.do === 'shoot').miss, true);
  for (let t = 0; t < 9; t += 0.05) assert.ok(flying(m, t).filter((f) => f.prop === 'bb').length <= 1, `${t.toFixed(2)} 秒出現兩顆籃球`);
});

test('一個人踢足球改成盤球（有時花式：挑起、胸口停球、顛球、凌空踢）；兩個人以上互相踢', () => {
  const r = normalizeScript({
    duration: 10, scene: 'park',
    characters: [{ id: 'a', kind: 'person', x: 20 }],
    props: [{ id: 's', kind: 'soccer', x: 28 }],
    actions: [0.5, 3.4, 7].map((t) => ({ t, who: 'a', do: 'kick', prop: 's' })),
  });
  const dos = r.script.actions.filter((a) => a.who === 'a').map((a) => a.do);
  assert.ok(!dos.includes('kick'), '一個人不該把球踢走');
  assert.ok(dos.includes('dribble') && dos.includes('trick'), '要有盤球，也要有花式');
  const m = compile(r.script);
  const trick = r.script.actions.find((a) => a.do === 'trick');
  // 花式途中球會到胸口高度
  const ys = [];
  for (let t = trick.t; t < trick.t + 2.5; t += 0.05) { const f = flying(m, t).find((x) => x.prop === 's'); if (f) ys.push(f.wy); }
  assert.ok(Math.min(...ys) < 900 - 150 * 1.7, '花式要把球挑到胸口以上');
  assert.ok(m.projectiles.some((p) => p.kick && p.prop === 's'), '花式最後要凌空踢出去');

  const d = normalizeScript({
    duration: 6, scene: 'park',
    characters: [{ id: 'a', kind: 'person', x: 25 }, { id: 'b', kind: 'person', x: 70 }],
    props: [{ id: 's', kind: 'soccer', x: 32 }],
    actions: [{ t: 0.5, who: 'a', do: 'kick', prop: 's' }, { t: 3, who: 'b', do: 'kick', prop: 's' }],
  });
  const kicks = d.script.actions.filter((a) => a.do === 'kick');
  assert.deepEqual(kicks.map((a) => a.target), ['b', 'a'], '兩個人要互相傳球');
});

test('服裝配合活動：踢足球穿球隊服、打籃球穿籃球背心、房間睡覺穿睡衣、下雪的戶外穿羽絨外套；指定的服裝照原樣', () => {
  const r = normalizeScript({
    duration: 8, scene: 'park',
    characters: [
      { id: 'a', name: '小明', voice: 'boy', color: 'blue', size: 'small', x: 15 },
      { id: 'b', name: '小華', voice: 'girl', color: 'green', size: 'small', x: 40 },
      { id: 'c', name: '阿傑', voice: 'man', color: 'purple', x: 62 },
      { id: 'd', name: '媽媽', voice: 'woman', color: 'pink', x: 85 },
      { id: 'e', name: '爸爸', voice: 'man', x: 70, outfit: '西裝' },
      { id: 'f', name: '演員', look: { gender: 'female', outfit: 'chef' }, x: 30 },
    ],
    props: [{ id: 's', kind: 'soccer', x: 22 }, { id: 'bb', kind: 'basketball', holder: 'c' }, { id: 'h', kind: 'hoop', x: 92 }],
    actions: [{ t: 0.5, who: 'a', do: 'kick', prop: 's' }, { t: 3, who: 'b', do: 'kick', prop: 's' }, { t: 0.5, who: 'c', do: 'shoot' }, { t: 5, who: 'f', do: 'kick', prop: 's' }],
  });
  const by = Object.fromEntries(r.script.characters.map((c) => [c.id, c]));
  assert.equal(by.a.look.outfit, 'soccer');
  assert.equal(by.b.look.outfit, 'soccer');
  assert.equal(by.c.look.outfit, 'basketball');
  assert.equal(by.d.look, undefined, '沒在運動的人不換');
  assert.equal(by.e.look.outfit, 'suit', '劇本指定的服裝照用');
  assert.equal(by.f.look.outfit, 'soccer', '班底踢足球也換球隊服');
  assert.equal(by.f.look.gender, 'female', '班底的外觀（性別）保留');
  const idle = normalizeScript({ duration: 3, scene: 'park', characters: [{ id: 'f', name: '演員', look: { gender: 'female', outfit: 'chef' }, x: 30 }], actions: [{ t: 0, who: 'f', do: 'talk', text: '你好' }] });
  assert.equal(idle.script.characters[0].look.outfit, 'chef', '班底沒在做特別的活動時維持原本的服裝');
  const cast = normalizeScript({ duration: 3, scene: 'beach', characters: [{ id: 'f', name: '演員', look: { gender: 'female', outfit: 'chef', main: '#7a3fd0' }, x: 30 }, { id: 'g', name: '演員2', look: { gender: 'male', outfit: 'suit', main: '#2a8a4a' }, x: 60 }], actions: [] });
  assert.deepEqual(cast.script.characters.map((c) => c.look.outfit), ['swimsuit', 'swimsuit'], '班底在海邊換泳裝');
  assert.deepEqual(cast.script.characters.map((c) => c.look.main), ['#7a3fd0', '#2a8a4a'], '泳裝用原本服裝的主色，分得出誰是誰');
  // 聲音、髮型、上衣顏色都保留；小孩的身高和原本寫 small 一樣
  assert.equal(by.a.voice, 'boy'); assert.equal(by.b.voice, 'girl'); assert.equal(by.b.look.gender, 'female');
  assert.notEqual(by.a.color, by.b.color, '同隊的人顏色還是分得出來');
  assert.equal(by.a.size, 'normal'); assert.equal(by.a.look.hk, 0.78);
  // 重新正規化結果一樣
  assert.deepEqual(normalizeScript(r.script).script.characters, r.script.characters);

  const snow = normalizeScript({ duration: 4, scene: 'snow', characters: [{ id: 'a', voice: 'boy', x: 30 }, { id: 'b', voice: 'girl', x: 60 }], actions: [] });
  assert.deepEqual(snow.script.characters.map((c) => c.look?.outfit), ['puffer', 'puffer']);
  assert.notEqual(snow.script.characters[0].color, snow.script.characters[1].color);
  const bed = normalizeScript({ duration: 4, scene: 'room', characters: [{ id: 'a', voice: 'boy', x: 30 }], actions: [{ t: 1, who: 'a', do: 'sleep' }] });
  assert.equal(bed.script.characters[0].look.outfit, 'pajamas');
});

test('游泳：一定換上泳裝（指定的服裝也換）、海邊與海底穿泳裝；游的時候身體趴平浮在水面，海底場景浮在水中間', () => {
  const r = normalizeScript({
    duration: 6, scene: 'park',
    characters: [{ id: 'a', voice: 'boy', size: 'small', x: 20, outfit: '西裝' }, { id: 'b', voice: 'woman', x: 70 }],
    actions: [{ t: 0.5, who: 'a', do: '游泳', to: 55, dur: 4 }],
  });
  const [a, b] = r.script.characters;
  assert.equal(r.script.actions[0].do, 'swim');
  assert.equal(a.look.outfit, 'swimsuit', '下水一定穿泳裝');
  assert.equal(a.look.shoes, a.look.skin, '打赤腳');
  assert.equal(b.look, undefined, '公園裡沒游泳的人不換');
  assert.deepEqual(normalizeScript(r.script).script.characters, r.script.characters);
  const m = compile(r.script);
  const mid = charState(m, 'a', 2.5);
  assert.equal(mid.swim, 1);
  assert.ok(Math.abs(mid.pose.rot - Math.PI / 2) < 1e-6, '身體趴平');
  assert.ok(mid.swimUp > 0 && mid.swimUp < 100, '浮在水面');
  assert.ok(mid.x > stageX(20) && mid.x < stageX(55), '邊游邊前進');
  assert.ok(charState(m, 'a', 0.55).swim < 1, '慢慢趴下去');
  assert.equal(charState(m, 'a', 5.5).swim, 0, '游完站起來');

  const beach = normalizeScript({ duration: 4, scene: 'beach', characters: [{ id: 'a', voice: 'man', x: 30 }, { id: 'b', voice: 'girl', x: 60 }], actions: [] });
  assert.deepEqual(beach.script.characters.map((c) => c.look.outfit), ['swimsuit', 'swimsuit']);
  assert.equal(beach.script.characters[1].look.gender, 'female');
  assert.equal(beach.script.characters[0].look.hair, 'short', '沒寫髮型的男生不會分到長髮');
  const sea = normalizeScript({ duration: 4, scene: 'sea', characters: [{ id: 'a', voice: 'boy', x: 30 }], actions: [{ t: 0.5, who: 'a', do: 'swim', to: 60, dur: 3 }] });
  assert.ok(charState(compile(sea.script), 'a', 2).swimUp > 120, '海底場景在水中間游');

  const bs = compile(normalizeScript({ duration: 8, scene: 'beach', characters: [{ id: 'a', voice: 'boy', x: 20 }], actions: [{ t: 0.5, who: 'a', do: 'swim', to: 55, dur: 6 }] }).script);
  const wade = charState(bs, 'a', 0.8), deep = charState(bs, 'a', 3.5);
  assert.equal(wade.act, 'walk', '海邊先走進海裡');
  assert.ok(wade.back > 0 && wade.back < 1);
  assert.equal(deep.back, 1, '游在背景的海裡，不在沙灘上');
  assert.equal(deep.swim, 1);
  assert.equal(charState(bs, 'a', 7.5).back, 0, '游完走回沙灘');
});

test('海邊坐下：坐在遮陽傘下的沙灘墊上，腿往前伸直，大家朝同一邊', () => {
  const r = normalizeScript({ duration: 6, scene: 'beach', characters: [{ id: 'a', voice: 'woman', x: 40 }, { id: 'b', voice: 'man', x: 90 }], actions: [{ t: 0.3, who: 'a', do: '坐下', dur: 5 }, { t: 0.3, who: 'b', do: 'sit', dur: 5 }] });
  const mats = r.script.props.filter((p) => p.kind === 'beachmat');
  assert.equal(mats.length, 1, '兩個人坐同一張沙灘墊');
  assert.equal(mats[0].x, 72, '放在背景洋傘的位置');
  const m = compile(r.script), a = charState(m, 'a', 4), b = charState(m, 'b', 4);
  assert.equal(a.seat, mats[0].id);
  assert.equal(a.pose.floor, 1);
  assert.ok(a.pose.seatH < 20, '坐在地上，不是椅子的高度');
  assert.ok(a.pose.legF[1] < 0.2, '膝蓋不彎');
  assert.equal(a.facing, b.facing, '並排朝同一邊，腳不會互相碰到');
  assert.ok(Math.abs(a.x - b.x) > 300);
  const alias = normalizeScript({ duration: 4, scene: 'beach', characters: [{ id: 'a', voice: 'boy', x: 30 }], props: [{ id: 'm', kind: '沙灘墊', x: 40 }], actions: [{ t: 0.3, who: 'a', do: 'sit', to: 'm', dur: 3 }] });
  assert.equal(alias.script.props[0].kind, 'beachmat');
  assert.equal(alias.script.actions[0].seat, 'm');
  const park = normalizeScript({ duration: 4, scene: 'park', characters: [{ id: 'a', voice: 'boy', x: 30 }], actions: [{ t: 0.3, who: 'a', do: 'sit', dur: 3 }] });
  assert.equal(park.script.props[0].kind, 'bench', '其他場景還是長椅');
});

test('排球用手打：兩人互相傳球（球在頭上飛來飛去，不落地），寫成踢也改成打；一個人自己托球', () => {
  const r = normalizeScript({ duration: 8, scene: 'beach', characters: [{ id: 'a', voice: 'boy', x: 30 }, { id: 'b', voice: 'girl', x: 70 }],
    props: [{ id: 'v', kind: '排球', x: 30, holder: 'a' }],
    actions: [{ t: 0.5, who: 'a', do: '踢', prop: 'v', target: 'b' }, { t: 1.8, who: 'b', do: '打排球', prop: 'v' }, { t: 3.1, who: 'a', do: 'volley', prop: 'v' }] });
  assert.equal(r.script.props[0].kind, 'volleyball');
  assert.deepEqual(r.script.actions.map((a) => a.do), ['volley', 'volley', 'volley']);
  assert.equal(r.script.actions[1].target, 'a', '沒寫對象就傳給最近的人');
  const m = compile(r.script);
  const vol = m.projectiles.filter((p) => p.vol && p.t1 - p.t0 > 0.5);
  assert.equal(vol.length, 3);
  assert.equal(m.projectiles.filter((p) => p.vol).length, 4, '發球先把球往上拋');
  assert.ok(vol[0].y0 < 900 - 250 && vol[0].y1 < 900 - 250, '從頭上打到對方頭上，不是貼地踢');
  assert.ok(Math.abs(vol[0].t1 - vol[1].t0) < 1e-6, '對方接著直接打回來');
  assert.equal(vol[2].floor, true, '最後一下沒人接，落地');
  const mid = flying(m, (vol[0].t0 + vol[0].t1) / 2)[0];
  assert.ok(mid.wy < vol[0].y0, '高高的弧線');
  assert.equal(charState(m, 'a', 0.5 + 1.2 * 0.45).act, 'volley');
  const solo = compile(normalizeScript({ duration: 5, scene: 'beach', characters: [{ id: 'a', voice: 'boy', x: 40 }], actions: [{ t: 0.5, who: 'a', do: 'volley' }, { t: 1.8, who: 'a', do: 'volley' }] }).script);
  const sv = solo.projectiles.filter((p) => p.vol && p.t1 - p.t0 > 0.5);
  assert.equal(sv.length, 2);
  assert.ok(Math.abs(sv[0].x1 - sv[0].x0) < 5, '自己往上托，落回自己手上');
});

test('飛盤用手丟、用手接：平平滑翔到對方手上，對方伸手接住，不會打中彈開', () => {
  const r = normalizeScript({ duration: 7, scene: 'beach', characters: [{ id: 'a', voice: 'boy', x: 25 }, { id: 'b', voice: 'girl', x: 70 }],
    props: [{ id: 'f', kind: '飛盤', x: 25, holder: 'a' }],
    actions: [{ t: 0.5, who: 'a', do: '踢', prop: 'f' }, { t: 1.6, who: 'b', do: '接住', prop: 'f' }, { t: 3, who: 'b', do: '丟', prop: 'f', target: 'a' }] });
  assert.equal(r.script.props[0].kind, 'frisbee');
  assert.equal(r.script.actions[0].do, 'throw', '飛盤不用腳踢');
  assert.equal(r.script.actions[0].target, 'b', '沒寫對象就丟給最近的人');
  assert.equal(r.script.actions[1].do, 'idle', '接住由丟的那一下自動處理');
  assert.equal(r.script.characters[1].facing, -1, '一開始面對丟飛盤的人');
  const m = compile(r.script), d = m.projectiles.filter((p) => p.disc);
  assert.equal(d.length, 2);
  assert.ok(!m.projectiles.some((p) => p.bounce), '不會彈開');
  assert.equal(charState(m, 'b', d[0].t1 + 0.05).hold?.kind, 'frisbee', '對方接在手上');
  assert.ok(charState(m, 'b', d[0].t1 - 0.05).catchK > 0.5, '伸手接');
  assert.equal(charState(m, 'a', d[1].t1 + 0.05).hold?.kind, 'frisbee');
  assert.ok(!m.autoFx?.some?.((f) => f.kind === 'impact'));
});

test('堆沙堡：蹲在沙堡兩邊用手拍，沙堡從平的沙慢慢堆成城堡；沒人堆的是堆好的沙堡', () => {
  const r = normalizeScript({ duration: 8, scene: 'beach', characters: [{ id: 'a', voice: 'boy', x: 35 }, { id: 'b', voice: 'woman', x: 75 }],
    actions: [{ t: 0.3, who: 'a', do: '堆沙堡', dur: 6 }, { t: 1.5, who: 'b', do: '玩沙', dur: 4.5 }] });
  const c = r.script.props.filter((p) => p.kind === 'sandcastle');
  assert.equal(c.length, 1, '兩個人堆同一座沙堡');
  assert.deepEqual(r.script.actions.map((a) => a.prop), [c[0].id, c[0].id]);
  const m = compile(r.script), id = c[0].id;
  assert.equal(buildK(m, id, 0), 0, '一開始還沒堆');
  assert.ok(buildK(m, id, 3) > 0.2 && buildK(m, id, 3) < 0.8, '慢慢堆高');
  assert.equal(buildK(m, id, 7), 1, '堆完是完整的城堡');
  const a = charState(m, 'a', 3), b = charState(m, 'b', 3), cx = stageX(c[0].x);
  assert.equal(a.act, 'build'); assert.equal(b.act, 'build');
  assert.ok((a.x - cx) * (b.x - cx) < 0, '一人一邊');
  assert.equal(a.facing, Math.sign(cx - a.x), '面向沙堡');
  assert.ok(a.pose.bodyY < -40, '蹲下來');
  const deco = normalizeScript({ duration: 3, scene: 'beach', characters: [{ id: 'a', voice: 'boy', x: 30 }], props: [{ id: 's', kind: '沙堡', x: 60 }], actions: [] });
  assert.equal(buildK(compile(deco.script), 's', 0), 1);
});

test('撿貝殼：沙灘上放一顆貝殼，走過去彎腰用手撿起來；再撿一顆時前一顆收起來', () => {
  const r = normalizeScript({ duration: 6, scene: 'beach', characters: [{ id: 'a', voice: 'girl', x: 30 }], actions: [{ t: 0.5, who: 'a', do: '撿貝殼', dur: 1.2 }, { t: 2.2, who: 'a', do: '撿起', prop: '貝殼', dur: 1.2 }] });
  assert.deepEqual(r.notes, []);
  const shells = r.script.props.filter((p) => p.kind === 'shell');
  assert.equal(shells.length, 2, '每撿一次一顆新的貝殼');
  assert.ok(shells.every((p) => p.holder === null), '一開始在地上');
  const m = compile(r.script);
  const bend = charState(m, 'a', 1.3);
  assert.equal(bend.act, 'pickup');
  assert.ok(bend.pose.lean > 0.6, '彎腰');
  assert.ok(Math.abs(bend.x - stageX(shells[0].x)) < 200, '走到貝殼旁邊');
  assert.equal(charState(m, 'a', 2.0).hold?.id, shells[0].id, '用手拿著');
  assert.equal(charState(m, 'a', 3.6).hold?.id, shells[1].id, '手上換成剛撿的那顆');
  assert.ok(!groundProps(m, 3.6).some((p) => p.id === shells[0].id), '前一顆收起來了');
});

test('放風箏：風箏飛到天上、手舉高拉線；每個人放自己的風箏，站著放不移動，邊走邊放風箏在後面', () => {
  const r = normalizeScript({ duration: 6, scene: 'beach', characters: [{ id: 'a', voice: 'girl', x: 30 }, { id: 'b', voice: 'boy', x: 70 }], props: [{ id: 'k1', kind: 'kite', holder: 'a' }],
    actions: [{ t: 0.2, who: 'a', do: '放風箏', prop: 'k1', dur: 5 }, { t: 0.5, who: 'b', do: '放風箏', to: 45, dur: 5 }] });
  const [fa, fb] = r.script.actions;
  assert.equal(fa.do, 'flykite');
  assert.equal(fb.do, 'flykite');
  assert.equal(fa.prop, 'k1');
  assert.notEqual(fb.prop, 'k1'); // b 拿到自己的風箏
  assert.equal(r.script.props.find((p) => p.id === fb.prop).kind, 'kite');
  const m = compile(r.script);
  const x0 = charState(m, 'a', 0.1).x;
  const sa = charState(m, 'a', 3);
  assert.equal(Math.round(sa.x), Math.round(x0)); // 站著放
  assert.equal(sa.hold, null); // 風箏不在手上，在天上
  assert.ok(sa.kite && sa.kite.y < 900 - 400, '風箏飛得很高');
  assert.ok((sa.kite.x - sa.x) * sa.facing > 0, '站著放：風箏在前方');
  assert.ok(sa.pose.armF[0] > 1.3, '前手舉高拉線');
  const sb = charState(m, 'b', 3);
  assert.ok((sb.kite.x - sb.x) * sb.facing < 0, '邊走邊放：風箏在後面');
  assert.equal(sb.pose.kiteB, 1);
  // 結束後收回手上
  assert.equal(charState(m, 'a', 5.6).hold?.id, 'k1');
  assert.equal(charState(m, 'a', 5.6).kite, null);
});

test('衝浪：海邊先走進海裡，再站在衝浪板上隨浪起伏；會換泳裝', () => {
  const r = normalizeScript({ duration: 6, scene: 'beach', characters: [{ id: 'a', voice: 'girl', x: 30 }], actions: [{ t: 0.2, who: 'a', do: '衝浪', to: 60, dur: 5 }] });
  assert.equal(r.script.actions[0].do, 'surf');
  assert.equal(r.script.characters[0].look.outfit, 'swimsuit');
  const m = compile(r.script);
  const wading = charState(m, 'a', 0.5);
  assert.equal(wading.surf, 0);
  assert.equal(wading.act, 'walk'); // 先走進海裡
  assert.ok(wading.back > 0);
  const riding = charState(m, 'a', 2.5);
  assert.equal(riding.surf, 1);
  assert.equal(riding.back, 1); // 在背景的海裡
  assert.equal(riding.swim, 0); // 站著，不是趴著游
  assert.ok(riding.surfUp > 0, '板子浮在浪上');
  assert.ok(riding.pose.legF[0] > 0.3 && riding.pose.legB[0] < -0.3, '兩腳前後張開站在板上');
  assert.equal(charState(m, 'a', 5.9).surf, 0);
});

test('潛水、浮潛：照游泳，換泳裝並戴上蛙鏡和呼吸管（換掉眼鏡）；一般游泳不戴', () => {
  const r = normalizeScript({ duration: 6, scene: 'beach', characters: [{ id: 'a', voice: 'girl', x: 30 }, { id: 'b', voice: 'boy', x: 60 }, { id: 'c', voice: 'boy', x: 80 }],
    actions: [{ t: 0.2, who: 'a', do: '潛水', dur: 4 }, { t: 0.2, who: 'b', do: '浮潛', dur: 4 }, { t: 0.2, who: 'c', do: '游泳', dur: 4 }] });
  const [a, b, c] = r.script.characters;
  assert.deepEqual(r.script.actions.map((x) => x.do), ['swim', 'swim', 'swim']);
  assert.ok(a.look.accessories.includes('snorkel'));
  assert.ok(b.look.accessories.includes('snorkel'));
  assert.ok(!c.look.accessories.includes('snorkel'));
  assert.equal(a.look.outfit, 'swimsuit');
  // 海底場景游泳也戴
  const sea = normalizeScript({ duration: 4, scene: 'sea', characters: [{ id: 'a', voice: 'girl', x: 30 }], actions: [{ t: 0.2, who: 'a', do: '游泳', dur: 3 }] });
  assert.ok(sea.script.characters[0].look.accessories.includes('snorkel'));
});

test('水上摩托車：海邊先走進海裡，再跨坐在車上（坐姿、座位高度），換泳裝', () => {
  const r = normalizeScript({ duration: 6, scene: 'beach', characters: [{ id: 'a', voice: 'girl', x: 30 }], actions: [{ t: 0.2, who: 'a', do: '騎水上摩托車', to: 60, dur: 5 }] });
  assert.equal(r.script.actions[0].do, 'jetski');
  assert.equal(r.script.characters[0].look.outfit, 'swimsuit');
  const m = compile(r.script);
  const w = charState(m, 'a', 0.5);
  assert.equal(w.act, 'walk');
  assert.equal(w.ride, null);
  const s = charState(m, 'a', 2.5);
  assert.equal(s.ride, 'jetski');
  assert.equal(s.back, 1);
  assert.equal(s.pose.sitK, 1); // 坐著，不是站著
  assert.ok(s.pose.seatH > 50);
  assert.ok(s.x > w.x, '往前開');
});

test('划獨木舟：海邊先走進海裡，再坐進獨木舟，雙手左右輪流划槳；換泳裝', () => {
  const r = normalizeScript({ duration: 7, scene: 'beach', characters: [{ id: 'a', voice: 'girl', x: 30 }], actions: [{ t: 0.2, who: 'a', do: '划獨木舟', to: 60, dur: 6 }] });
  assert.equal(r.script.actions[0].do, 'kayak');
  assert.equal(r.script.characters[0].look.outfit, 'swimsuit');
  const m = compile(r.script);
  assert.equal(charState(m, 'a', 0.5).act, 'walk');
  const s1 = charState(m, 'a', 3), s2 = charState(m, 'a', 3.65);
  assert.equal(s1.ride, 'kayak');
  assert.equal(s1.pose.sitK, 1);
  assert.ok(s1.pose.seatH < 40, '坐在船艙裡，座位很低');
  // 划槳：半個節奏後前後手交換
  assert.ok(Math.sign(s1.pose.armF[0] - s1.pose.armB[0]) !== Math.sign(s2.pose.armF[0] - s2.pose.armB[0]));
});

test('立槳：海邊先走進海裡，再站上立槳板，用單頭長槳往後划；換泳裝', () => {
  const r = normalizeScript({ duration: 7, scene: 'beach', characters: [{ id: 'a', voice: 'girl', x: 30 }], actions: [{ t: 0.2, who: 'a', do: '玩立槳', to: 60, dur: 6 }] });
  assert.equal(r.script.actions[0].do, 'sup');
  assert.equal(r.script.characters[0].look.outfit, 'swimsuit');
  const m = compile(r.script);
  assert.equal(charState(m, 'a', 0.5).act, 'walk');
  const s1 = charState(m, 'a', 3), s2 = charState(m, 'a', 3.8);
  assert.equal(s1.ride, 'sup');
  assert.ok(!s1.pose.sitK, '站著，不是坐著');
  assert.ok(s1.surf > 0.99);
  // 划槳：下面那隻手從前面往後拉，半個節奏後位置不一樣
  assert.ok(Math.abs(s1.pose.armF[0] - s2.pose.armF[0]) > 0.3);
  for (const w of ['SUP', 'paddleboard', '立槳', '划立槳']) assert.equal(normalizeScript({ characters: [{ id: 'a' }], actions: [{ who: 'a', do: w }] }).script.actions[0].do, 'sup');
  assert.equal(normalizeScript({ characters: [{ id: 'a' }], actions: [{ who: 'a', do: 'paddle' }] }).script.actions[0].do, 'kayak');
});

test('香蕉船：同時坐的人坐同一條船，依上船位置排位子，一起被拖到同一個地方；跨坐、換泳裝', () => {
  const r = normalizeScript({ duration: 8, scene: 'beach', characters: [{ id: 'a', x: 25 }, { id: 'b', x: 35 }, { id: 'c', x: 45 }], actions: [{ t: 0.2, who: 'a', do: '香蕉船', dur: 7 }, { t: 0.5, who: 'b', do: '坐香蕉船', dur: 6 }, { t: 0.3, who: 'c', do: 'banana boat', to: 80, dur: 6.5 }] });
  const acts = r.script.actions.filter((a) => a.do === 'bananaboat');
  assert.equal(acts.length, 3);
  assert.ok(acts.every((a) => a.boat === 'banana1' && a.t === 0.2 && a.dur === 7 && a.to === 80));
  assert.ok(r.script.characters.filter((c) => !c.extra).every((c) => c.look.outfit === 'swimsuit'));
  // 自動加一位開快艇的船長：在畫面外，開船的時間和香蕉船一樣；再整理一次不會多加
  const boss = r.script.characters.find((c) => c.extra === 'boat');
  assert.equal(boss.id, 'boatman1');
  assert.ok(boss.x < 0);
  assert.deepEqual(r.script.actions.filter((a) => a.do === 'tow').map((a) => [a.who, a.t, a.dur, a.boat]), [['boatman1', 0.2, 7, 'banana1']]);
  const again = normalizeScript(JSON.parse(JSON.stringify(r.script))).script;
  assert.equal(again.characters.length, 4);
  assert.equal(again.actions.filter((a) => a.do === 'tow').length, 1);
  const m = compile(r.script), g = m.bananas.banana1;
  assert.equal(g.n, 3);
  assert.equal(g.dir, 1);
  assert.deepEqual(g.seat, { c: 0, b: 1, a: 2 }); // 站最前面的人坐第一個
  const s = ['a', 'b', 'c'].map((id) => charState(m, id, 4));
  assert.ok(s.every((q) => q.ride === 'banana' && q.pose.sitK === 1 && q.banana.id === 'banana1'));
  // 一個接一個排好，間距一樣
  assert.ok(s[2].x > s[1].x && s[1].x > s[0].x);
  assert.ok(Math.abs((s[2].x - s[1].x) - (s[1].x - s[0].x)) < 1);
  // 被拖著往前走
  assert.ok(charState(m, 'c', 6).x > s[2].x + 50);
  // 船長坐在前面快艇的駕駛座，船開之前、開完之後都在畫面外
  const d = charState(m, 'boatman1', 4);
  assert.ok(d.ride === 'banana' && d.pose.sitK === 1 && d.x > s[2].x + 300);
  assert.ok(charState(m, 'boatman1', 0.3).x < 0 && charState(m, 'boatman1', 7.8).x < 0);
  // 第二條船：時間不重疊的人另外開一條
  const r2 = normalizeScript({ duration: 14, scene: 'beach', characters: [{ id: 'a' }, { id: 'b' }], actions: [{ t: 0, who: 'a', do: '香蕉船', dur: 5 }, { t: 7, who: 'b', do: '香蕉船', dur: 5 }] });
  assert.deepEqual(r2.script.actions.filter((a) => a.do === 'bananaboat').map((a) => a.boat), ['banana1', 'banana2']);
  assert.deepEqual(r2.script.actions.filter((a) => a.do === 'tow').map((a) => [a.who, a.boat]), [['boatman1', 'banana1'], ['boatman2', 'banana2']]);
});

test('騎腳踏船：海邊先走進海裡，再坐上腳踏船，兩腳輪流踩；換泳裝', () => {
  const r = normalizeScript({ duration: 7, scene: 'beach', characters: [{ id: 'a', voice: 'girl', x: 30 }], actions: [{ t: 0.2, who: 'a', do: '騎腳踏船', to: 60, dur: 6 }] });
  assert.equal(r.script.actions[0].do, 'pedalboat');
  assert.equal(r.script.characters[0].look.outfit, 'swimsuit');
  const m = compile(r.script);
  assert.equal(charState(m, 'a', 0.5).act, 'walk');
  const s1 = charState(m, 'a', 3), s2 = charState(m, 'a', 3.45);
  assert.equal(s1.ride, 'pedal');
  assert.equal(s1.pose.sitK, 1);
  // 踩踏板：半圈之後前後腳交換
  assert.ok(Math.sign(s1.pose.legF[1] - s1.pose.legB[1]) !== Math.sign(s2.pose.legF[1] - s2.pose.legB[1]));
  for (const w of ['天鵝船', 'pedal boat', '踩腳踏船']) assert.equal(normalizeScript({ characters: [{ id: 'a' }], actions: [{ who: 'a', do: w }] }).script.actions[0].do, 'pedalboat');
});

test('3D 球的花紋：足球 12 塊黑色五邊形、籃球有黑線、排球三色', () => {
  const P = (1 + Math.sqrt(5)) / 2, n = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
  // 正二十面體頂點方向是黑色五邊形中心，正十二面體頂點方向是白色六邊形中心
  for (const v of [[0, 1, P], [P, 0, -1], [-1, -P, 0]]) assert.equal(ballPattern('soccer', n(v)), 1);
  for (const v of [[1, 1, 1], [-1, 1, -1], [0, 1 / P, -P]]) assert.equal(ballPattern('soccer', n(v)), 0);
  assert.equal(ballPattern('basketball', [0, 0, 1]), 1);
  assert.equal(ballPattern('basketball', n([0.5, 0.5, 0.3])), 0);
  const vb = new Set([[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => ballPattern('volleyball', v)));
  assert.equal(vb.size, 3);
});

test('程式產生的 3D 道具：沒有模型檔、不會被當成要下載的模型', async () => {
  const { PROPS3D, props3dFiles } = await import('../js/engine/cinema/props3d.js');
  const gen = Object.entries(PROPS3D).filter(([, P]) => P.gen).map(([k]) => k).sort();
  for (const k of ['balloon', 'gift', 'guitar', 'kite', 'shell', 'skateboard', 'teddy', 'umbrella', 'drum', 'lantern', 'wand', 'scooter', 'xmastree', 'bouquet']) assert.ok(gen.includes(k), k);
  // 所有道具在 3D 畫風都是立體的：不是模型、程式產生、就是球類或雪人、座位這類特別處理的
  const { EXTRA_PROPS } = await import('../js/engine/fluent.js');
  const { BALLS3D } = await import('../js/engine/cinema/balls3d.js');
  const left = Object.keys(EXTRA_PROPS).filter((k) => !PROPS3D[k] && !BALLS3D.has(k));
  assert.deepEqual(left, []);
  assert.deepEqual(props3dFiles(gen.map((kind) => ({ kind }))), []);
});

test('鏡頭：放風箏時 3D 拉遠，放風箏的人、天上的風箏和旁邊說話的人一起拍', async () => {
  const { planShots, shotCamera } = await import('../js/engine/cinema/director.js');
  const m = compile(normalizeScript({ title: 'x', duration: 9, scene: 'park', characters: [{ id: 'a', name: '小美', x: 35 }, { id: 'b', name: '小明', x: 60 }],
    actions: [{ t: 0.5, who: 'a', do: '放風箏', dur: 7.5 }, { t: 3, who: 'b', do: 'talk', text: '好高喔！', dur: 2 }] }).script);
  const shots = planShots(m).filter((s) => s.t0 > 1 && s.t0 < 7);
  assert.ok(shots.length && shots.every((s) => s.type === 'kite' && s.on === 'a'), JSON.stringify(shots));
  assert.ok(shots.some((s) => s.with === 'b'), '說話的人也拍進來');
  // 風箏在 5 公尺高：攝影機要退到上下都拍得到的距離（比中景遠）
  const who = (id) => ({ p: [id === 'a' ? 0 : 2, 0, 0], h: 1.55, facing: 1, kite: id === 'a' ? [-1.5, 5] : null });
  const cam = shotCamera({ ...shots[0], t0: 0, t1: 1 }, 0.5, who, () => ({ cx: 0, span: 2 }));
  assert.ok(cam.pos[2] > 8, String(cam.pos[2]));
  assert.ok(cam.look[1] > 2, '往上看');
});

test('球拿在手上、運球、投出去都一樣大（2D 拿在手上不跟著角色放大）', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../js/engine/render.js', import.meta.url), 'utf8');
  assert.ok(/mode === 'hold' && BALLS3D\.has\(p\.kind\)\) S = 1/.test(src));
  const r3 = fs.readFileSync(new URL('../js/engine/cinema/render3d.js', import.meta.url), 'utf8');
  assert.ok(!/ball3d\([^)]*FK/.test(r3) && !/ball3d\([^)]*0\.7/.test(r3), '3D 的球不再依位置換大小');
});

test('日常動作：澆水、播種、採收、講電話、推的中文說法都認得；講電話自動拿手機；推雪球照舊是滾雪球；Q 版 3D 每個動作的片段都在動畫檔裡', async () => {
  const fs = await import('node:fs');
  const said = { 澆花: 'water', 播種: 'plant', 拔蘿蔔: 'harvest', 講電話: 'phone', 推箱子: 'push', water: 'water', harvest: 'harvest' };
  const { script, notes } = normalizeScript({ duration: 8, scene: 'park', characters: [{ id: 'a', name: '小美' }, { id: 'b', name: '小明' }],
    props: [{ id: 's', kind: 'snowball', x: 60 }],
    actions: [...Object.keys(said).map((d, i) => ({ t: i * 0.8, who: 'a', do: d })), { t: 0, who: 'b', do: 'push', prop: 's' }] });
  assert.deepEqual(notes, []);
  const mine = script.actions.filter((a) => a.who === 'a');
  assert.deepEqual(mine.map((a) => a.do), Object.values(said));
  const call = mine.find((a) => a.do === 'phone');
  const ph = script.props.find((p) => p.id === call.prop);
  assert.ok(ph && ph.kind === 'phone' && ph.holder === 'a', '手上有手機');
  assert.equal(script.actions.find((a) => a.who === 'b').do, 'roll');
  assert.deepEqual(normalizeScript(script).script, script, '再正規化一次結果一樣');
  sweep(compile(script));
  // 手機、澆水壺只在講電話、澆水時拿在手上
  const m = compile(script), w = mine.find((x) => x.do === 'water');
  assert.ok(script.props.some((p) => p.id === w.prop && p.kind === 'wateringcan'), '澆水拿澆水壺');
  for (const x of [call, w]) {
    const end = Math.min(x.t + x.dur, mine.find((b) => b.t > x.t)?.t ?? Infinity);
    assert.equal(charState(m, 'a', (x.t + end) / 2).hold?.id, x.prop, x.do + ' 時拿著');
    assert.notEqual(charState(m, 'a', end + 0.5).hold?.id, x.prop, x.do + ' 完收起來');
  }
  const hv = mine.find((x) => x.do === 'harvest');
  assert.ok(!charState(m, 'a', hv.t + 0.05).hold, '採收時手上沒有手機、澆水壺');
  // 講電話中間說話：姿勢維持講電話、手機不收起來，對話框照常出現
  const m2 = compile(normalizeScript({ duration: 6, scene: 'park', characters: [{ id: 'a', name: '小美' }],
    actions: [{ t: 1, who: 'a', do: 'phone', dur: 3 }, { t: 1.5, who: 'a', do: 'talk', text: '喂？', dur: 1 }] }).script);
  const mid = charState(m2, 'a', 2);
  assert.ok(mid.act === 'phone' && mid.hold?.kind === 'phone' && mid.talking?.text === '喂？');
  assert.ok(charState(m2, 'a', 3).hold?.kind === 'phone' && !charState(m2, 'a', 0.5).hold && !charState(m2, 'a', 5).hold);
  // 說話開始、結束時動作不跳：動作時間（tau）接著講電話開始算，姿勢連續
  for (const tt of [1.5, 2.5]) {
    const A = charState(m2, 'a', tt - 0.01), B = charState(m2, 'a', tt + 0.01);
    assert.ok(Math.abs(B.tau - A.tau - 0.02) < 1e-6 && B.act === 'phone', '時間連續 ' + tt);
    assert.ok(Math.abs(B.pose.armF[0] - A.pose.armF[0]) < 0.02 && Math.abs(B.pose.armF[1] - A.pose.armF[1]) < 0.02, '手不重新舉 ' + tt);
  }
  const { PEOPLE_CLIPS } = await import('../js/engine/three3d.js');
  const names = new Set(['anims', 'anims_ual3', 'anims_daily'].flatMap((f) => {
    const buf = fs.readFileSync(new URL(`../vendor/quaternius/people/${f}.glb`, import.meta.url));
    return JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8')).animations.map((a) => a.name);
  }));
  for (const [act, C] of Object.entries(PEOPLE_CLIPS)) for (const c of [C.clip].flat().slice(0, 1)) assert.ok(names.has(c), `${act} ${c}`);
});

test('推東西：人和道具一起往前移，推完道具留在新位置；推箱子沒寫道具會放一個紙箱', () => {
  const { script, notes } = normalizeScript({ duration: 8, scene: 'park', characters: [{ id: 'a', kind: 'person', x: 20 }, { id: 'b', kind: 'person', x: 50 }], props: [{ id: 't', kind: 'trashcan', x: 62 }, { id: 'car1', kind: 'car', x: 85 }],
    actions: [{ t: 0.5, who: 'a', do: '推箱子', dur: 4 }, { t: 0.5, who: 'b', do: 'push', prop: 't', to: 90, dur: 4 }, { t: 5, who: 'b', do: 'push', prop: 'car1', dur: 2 }] });
  assert.deepEqual(notes, []);
  const box = script.props.find((p) => p.kind === 'package');
  assert.ok(box && box.holder === null);
  assert.equal(script.actions[0].prop, box.id);
  assert.equal(script.actions.find((x) => x.t === 5).prop, undefined, '車子不能推');
  assert.deepEqual(normalizeScript(script).script, script);
  const m = compile(script);
  const at = (id, t) => groundProps(m, t).find((p) => p.id === id);
  for (const [who, id] of [['a', box.id], ['b', 't']]) {
    const x0 = at(id, 0.2).wx, x1 = at(id, 6).wx;
    assert.ok(x1 - x0 > 150, `${id} 往前推了一段`);
    let last = -Infinity;
    for (let t = 1.3; t < 4.5; t += 0.1) {
      const st = charState(m, who, t), g = at(id, t);
      assert.equal(st.act, 'push');
      assert.ok(Math.abs(g.wx - st.x) < 200 && Math.sign(g.wx - st.x) === st.facing, '道具在推的人前面');
      assert.ok(g.wx >= last - 0.5, '道具只往前不往回'); last = g.wx;
    }
    assert.ok(Math.abs(at(id, 4.49).wx - at(id, 4.51).wx) < 2, '推完放下時位置接得上');
  }
  assert.ok(Math.abs(at('t', 6).wx - stageX(90)) < 5, '推到 to 的位置');
});

test('購物推車：推車、推購物車沒寫道具會放一台，把手朝著推的人；推的時候車頭跟著推的方向，推完維持', () => {
  const { script, notes } = normalizeScript({ duration: 8, scene: 'park', characters: [{ id: 'a', kind: 'person', x: 20 }, { id: 'b', kind: 'person', x: 90 }],
    props: [{ id: 'k', kind: '購物車', x: 80 }], actions: [{ t: 0.5, who: 'a', do: '推購物車', dur: 4 }, { t: 0.5, who: 'b', do: '推', prop: 'k', to: 50, dur: 4 }] });
  assert.deepEqual(notes, []);
  const mine = script.props.find((p) => p.kind === 'cart' && p.id !== 'k');
  assert.ok(mine && mine.facing === 1 && mine.holder === null);
  assert.equal(script.actions.find((x) => x.who === 'a').prop, mine.id);
  assert.equal(script.actions.find((x) => x.who === 'b').prop, 'k');
  assert.deepEqual(normalizeScript(script).script, script);
  const m = compile(script);
  const at = (id, t) => groundProps(m, t).find((p) => p.id === id);
  assert.equal(at('k', 3).facing, -1);
  assert.equal(at('k', 6).facing, -1);
  assert.equal(at(mine.id, 3).facing, 1);
  assert.ok(at(mine.id, 6).wx - at(mine.id, 0.2).wx > 150);
  assert.ok(at('k', 0.2).wx - at('k', 6).wx > 150);
  assert.equal(charState(m, 'a', 3).act, 'push');
});

test('購物車裡放東西：in 填購物車，東西一直看得到，推的時候跟著車走；拿出來之後照常', () => {
  const { script, notes } = normalizeScript({ duration: 9, scene: 'park', characters: [{ id: 'a', kind: 'person', x: 20 }],
    props: [{ id: 'k', kind: 'cart', x: 30, facing: 1 }, { id: 'p1', kind: 'apple', in: 'k' }, { id: 'p2', kind: 'milk', in: '購物車' }],
    actions: [{ t: 0.5, who: 'a', do: 'push', prop: 'k', to: 65, dur: 4 }, { t: 6, who: 'a', do: 'pickup', prop: 'p1', dur: 1.5 }] });
  assert.deepEqual(notes, []);
  assert.equal(script.props.find((p) => p.id === 'p2').in, 'k');
  assert.deepEqual(normalizeScript(script).script, script);
  const m = compile(script);
  const at = (id, t) => groundProps(m, t).find((p) => p.id === id);
  for (const t of [0, 1, 2.5, 4, 5.5]) {
    const c = at('k', t);
    for (const id of ['p1', 'p2']) { const g = at(id, t); assert.ok(g, `${id} 在 ${t} 秒看得到`); assert.ok(Math.abs(g.wx - c.wx) < 40 && g.bob > 0, '在車子的籃子裡'); }
  }
  assert.ok(at('p1', 5.5).wx - at('p1', 0).wx > 150, '跟著車子往前');
  assert.equal(at('p1', 8), undefined, '拿出來之後在手上');
  assert.ok(at('p2', 8));
  assert.ok(Math.abs(charState(m, 'a', 7).x - at('k', 8).wx) < 160, '走到車子旁邊拿');
});

test('投籃：單手舉球到額頭前上方，出手時手肘伸直往前上方送；出手時間和球飛出去的時間一致', () => {
  const set = shootArms(0.47), rel = shootArms(SHOT_REL + 0.03), end = shootArms(1);
  assert.ok(set.up > 2.2 && set.bend > 0.8, '出手前：手肘在前上方、前臂彎著');
  assert.ok(rel.bend < 0.1 && rel.up > 2.2 && rel.up < 2.8, '出手：手臂伸直往前上方，不是往頭後面');
  assert.ok(rel.gUp < rel.up, '扶球的手比投籃的手低');
  assert.ok(end.up < 0.3 && end.gUp < 0.3, '最後放下');
  const { script } = normalizeScript({ duration: 5, scene: 'park', characters: [{ id: 'a', kind: 'person', x: 40 }], actions: [{ t: 0.3, who: 'a', do: 'shoot', dur: 2.4, made: true }] });
  const m = compile(script);
  const seg = m.segs.a.find((x) => x.act === 'shoot'), shot = m.projectiles.find((p) => p.shot);
  assert.ok(Math.abs(shot.t0 - (seg.t0 + (seg.t1 - seg.t0) * SHOT_REL)) < 1e-6);
});

test('運球過人：接近、晃一下、壓低換手、加速切過對方；被過的人自動防守、被晃開、轉身', () => {
  const r = normalizeScript({ title: '過人', scene: 'park', duration: 6,
    characters: [{ id: 'a', name: '小明', x: 15 }, { id: 'b', name: '小華', x: 55 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }],
    actions: [{ t: 0.3, who: 'a', do: '運球過人', prop: 'bb', target: 'b', dur: 3 }] });
  const dr = r.script.actions.find((a) => a.do === 'dribble');
  assert.equal(dr.beat, 'b', '被過的人是 target');
  assert.ok(dr.to > 55, '終點在對方身後');
  assert.ok(r.script.actions.some((a) => a.who === 'b' && a.do === 'guard' && a.target === 'a'), '被過的人自動防守');
  const hoop = r.script.props.find((p) => p.kind === 'hoop');
  assert.ok(hoop && hoop.x > 55, '自動放的籃框在衝過去的前方');
  const m = compile(r.script), segs = m.segs.a, ph = segs.map((s) => s.beatPh ?? null);
  for (const k of ['hesi', 'cross', 'burst']) assert.ok(ph.includes(k), `要有 ${k}`);
  const cross = segs.find((s) => s.beatPh === 'cross'), burst = segs.find((s) => s.beatPh === 'burst');
  // 換手從球在最高點開始，球被壓得比平常低，過了之後換左手
  const c0 = charState(m, 'a', cross.t0 + 0.01).dribble, low = charState(m, 'a', cross.t0 + 0.15).dribble;
  assert.ok(Math.abs(c0.phase - 0.55) < 0.05, '換手從最高點開始');
  assert.ok(low.amp < 0.7, '換手時運低球');
  assert.ok(charState(m, 'a', burst.t0 + 0.2).dribble.side < 0, '切過去時換左手運球');
  assert.ok(charState(m, 'a', cross.t1 - 0.02).swerve?.k > 0.8, '3D 往旁邊跨開');
  // 球的拍子連續：每一小段之間不會跳
  let last = null;
  for (let t = 0.4; t < burst.t1; t += 0.01) { const y = charState(m, 'a', t).dribble.y; if (last !== null) assert.ok(Math.abs(y - last) < 40, `${t.toFixed(2)} 秒球跳了一下`); last = y; }
  // 防守的人：對方換手時撲過去，被過之後轉身面向對方
  const bx = m.segs.b[0].x1;
  assert.ok(charState(m, 'b', cross.t0 + 0.2).guard.bite > 0.8, '被晃的時候撲過去');
  const after = charState(m, 'b', burst.t1 - 0.05);
  assert.ok(after.guard.passed && after.facing === 1, '被過之後轉身看對方');
  assert.ok(charState(m, 'a', burst.t1).x > bx + 100, '真的過到對方身後');
});

test('傳球：籃球胸前傳球、擊地傳球對方雙手接住；足球貼地滾到對方腳前停住；寫砸中才打到人彈開', () => {
  const r = normalizeScript({ title: '傳球', scene: 'park', duration: 7,
    characters: [{ id: 'a', name: '小明', x: 25 }, { id: 'b', name: '小華', x: 70 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }, { id: 'sb', kind: 'soccer', x: 40 }],
    actions: [{ t: 0.5, who: 'a', do: '傳球', prop: 'bb', target: 'b' }, { t: 2.4, who: 'b', do: '擊地傳球', prop: 'bb', target: 'a' }, { t: 4.2, who: 'a', do: '傳球', prop: 'sb', target: 'b' }] });
  const acts = r.script.actions;
  assert.deepEqual(acts.map((a) => a.do), ['throw', 'throw', 'kick'], '傳足球改成踢');
  assert.ok(acts[0].dur >= 1.2, '胸前傳球有準備、出手、收手的時間');
  assert.equal(acts[1].bouncePass, true);
  const m = compile(r.script), P = m.projectiles;
  const chest = P.find((p) => p.pass === 'chest'), bounce = P.find((p) => p.pass === 'bounce'), ground = P.find((p) => p.pass === 'ground');
  assert.ok(chest && bounce && ground);
  assert.ok(!P.some((p) => p.bounce), '傳球不會打到人彈開');
  // 胸前傳球：平平地飛（高低差不大），到對方手上
  const ys = [0.1, 0.5, 0.9].map((k) => flying(m, chest.t0 + (chest.t1 - chest.t0) * k).find((f) => f.prop === 'bb').wy);
  assert.ok(Math.max(...ys) - Math.min(...ys) < 80, '胸前傳球應該幾乎是直線');
  assert.ok(m.propEvents.bb.some((e) => e.type === 'hold' && e.who === 'b' && Math.abs(e.t - chest.t1) < 1e-9), '對方接住');
  const st = charState(m, 'b', chest.t1);
  assert.ok(st.catchArms?.two && st.catchArms.w > 0.8, '雙手接球');
  // 接球：對方一出手就準備（手舉到胸前、看著球），球到的時候手掌剛好在球的位置，接到後往身體收、之後放下
  const ready = charState(m, 'b', chest.t0 + 0.2);
  assert.ok(ready.catchArms?.w > 0.5 && ready.facing === -1, '出手後就轉向傳球的人、舉手準備');
  assert.ok(charState(m, 'b', chest.t0 - 0.5).catchArms === null, '對方還沒準備傳之前不舉手');
  const anc = (q) => { const S = 1.7; const p = q.pose; const lean = p.lean ?? 0; const legEnd = (l) => Math.cos(l[0]) * 54 + Math.cos(l[0] - l[1]) * 52; const hip = Math.max(legEnd(p.legF), legEnd(p.legB)) + (p.bodyY ?? 0);
    const sx = Math.sin(lean) * 92 * 0.86 + 4, sy = hip + Math.cos(lean) * 92 * 0.86; const [a, b] = p.armF; return [q.x + q.facing * S * (sx + Math.sin(a) * 46 + Math.sin(a + b) * 44), 900 - S * (sy - Math.cos(a) * 46 - Math.cos(a + b) * 44)]; };
  const atC = charState(m, 'b', chest.t1), hand = anc(atC);
  assert.ok(Math.hypot(hand[0] - chest.x1, hand[1] - chest.y1) < 45, `接到時手要在球的位置（差 ${Math.round(Math.hypot(hand[0] - chest.x1, hand[1] - chest.y1))}）`);
  const gave = charState(m, 'b', chest.t1 + 0.25);
  assert.ok(gave.pose.armF[1] > atC.pose.armF[1] + 0.3, '接到後手肘彎、往身體收');
  assert.equal(charState(m, 'b', chest.t1 + 1).catchArms, null, '之後放下');
  // 擊地傳球：中途碰地
  const low = Math.max(...[0.55, 0.62, 0.7].map((k) => flying(m, bounce.t0 + (bounce.t1 - bounce.t0) * k).find((f) => f.prop === 'bb').wy));
  assert.ok(low > 880, '擊地傳球要碰到地面');
  // 足球：貼地滾到對方腳前停下
  assert.ok([0.2, 0.5, 0.8].every((k) => flying(m, ground.t0 + (ground.t1 - ground.t0) * k).find((f) => f.prop === 'sb').wy > 880), '足球貼地滾');
  const land = m.propEvents.sb.find((e) => e.type === 'land');
  const bx = charState(m, 'b', land.t).x;
  assert.ok(Math.abs(land.x - bx) < 80, '球停在對方腳前');
  assert.ok(charState(m, 'b', land.t).legKick, '對方抬腳停球');
  // 寫明砸中：打到人彈開
  const h = normalizeScript({ duration: 5, scene: 'park', characters: [{ id: 'a', kind: 'person', x: 25 }, { id: 'b', kind: 'person', x: 70 }],
    props: [{ id: 'bb', kind: 'ball', holder: 'a' }], actions: [{ t: 0.5, who: 'a', do: '砸', prop: 'bb', target: 'b', hit: true }] });
  assert.ok(compile(h.script).projectiles.some((p) => p.bounce), '砸中會彈開');
});

test('搶籃板：那一球一定不進，搶的人先卡位、在最高點雙手抓到彈出來的球，球不落地；第二個人撲空', () => {
  const r = normalizeScript({ title: '籃板', scene: 'park', duration: 8,
    characters: [{ id: 'a', name: '阿明', x: 30 }, { id: 'b', name: '小華', x: 55 }, { id: 'c', name: '小美', x: 45 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }],
    actions: [{ t: 0.5, who: 'a', do: '投籃', prop: 'bb', miss: false }, { t: 2.2, who: 'b', do: '搶籃板' }, { t: 2.2, who: 'c', do: 'rebound' }, { t: 5, who: 'b', do: '投籃', prop: 'bb' }] });
  const acts = r.script.actions, shot = acts.find((a) => a.who === 'a');
  // 寫明投進就不硬改：沒有可以搶的籃，改成撿球、跳
  assert.equal(shot.miss, false);
  assert.deepEqual(acts.filter((a) => a.who !== 'a' && a.t < 5 && !a.amb).map((a) => a.do), ['pickup', 'jump']);
  const r2 = normalizeScript({ title: '籃板', scene: 'park', duration: 8,
    characters: [{ id: 'a', name: '阿明', x: 30 }, { id: 'b', name: '小華', x: 55 }, { id: 'c', name: '小美', x: 45 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }],
    actions: [{ t: 0.5, who: 'a', do: '投籃', prop: 'bb' }, { t: 2.2, who: 'b', do: '搶籃板' }, { t: 2.2, who: 'c', do: '搶籃板' }, { t: 5, who: 'b', do: '投籃', prop: 'bb' }] });
  const A = r2.script.actions;
  assert.equal(A.find((a) => a.who === 'a').miss, true, '有人搶籃板，那一球一定不進');
  assert.ok(A.find((a) => a.who === 'c' && a.do === 'rebound').rebLose, '第二個人撲空');
  const m = compile(r2.script), sb = m.segs.b.find((s) => s.act === 'rebound'), sc = m.segs.c.find((s) => s.act === 'rebound');
  assert.ok(sb && sc && sb.tc > 0);
  assert.ok(m.segs.b.some((s) => s.act === 'guard' && s.t1 <= sb.t0 + 0.01), '先卡位');
  // 球被 b 抓到，之前沒落地
  const ev = m.propEvents.bb;
  const hold = ev.find((e) => e.type === 'hold' && e.who === 'b');
  assert.ok(hold && Math.abs(hold.t - sb.tc) < 0.02);
  assert.ok(!ev.some((e) => e.type === 'land' && e.t < hold.t), '球沒有掉到地上');
  assert.ok(!ev.some((e) => e.type === 'hold' && e.who === 'c'), '撲空的人沒拿到球');
  // 最高點抓球：身體在空中、手舉高，手和球在 45 像素內
  const st = charState(m, 'b', sb.tc - 0.01), f = flying(m, sb.tc - 0.01).find((q) => q.prop === 'bb');
  assert.ok(st.pose.bodyY > 45, '跳起來');
  assert.ok(st.pose.armF[0] > 2.6 && st.pose.armF[1] < 0.5, '雙手往上伸直');
  assert.ok(f && Math.abs(f.wy - sb.by) < 45 && Math.abs(f.wx - sb.bx) < 45, '球到手上');
  assert.ok(st.catchArms?.two, '3D 也照同樣的手臂角度');
  // 起跳前蹲下、落地屈膝、之後護球在胸前（手肘彎）
  assert.ok(charState(m, 'b', sb.tc - 0.45).pose.bodyY < -15, '起跳前往下蹲');
  assert.ok(charState(m, 'b', sb.tc + 0.55).pose.bodyY < -8, '落地屈膝');
  const after = charState(m, 'b', sb.tc + 0.8);
  assert.equal(after.hold?.id, 'bb'); assert.ok(after.pose.armF[1] > 1.3, '球護在胸前');
  // 撲空的人也跳，但手放下來、沒拿球
  assert.ok(charState(m, 'c', sc.tc).pose.bodyY > 40);
  assert.equal(charState(m, 'c', sc.tc + 0.8).hold, null);
  // 兩個人沒疊在一起，也沒和投籃的人疊在一起
  const xb = m.placeAt('b', sb.tc).x, xc = m.placeAt('c', sc.tc).x, xa = m.placeAt('a', sb.tc).x;
  assert.ok(Math.abs(xb - xc) > 100 && Math.abs(xb - xa) > 100);
  // 之後 b 拿著球投籃（不用再撿）
  assert.ok(m.segs.b.some((s) => s.act === 'shoot' && s.t0 > sb.t1 - 0.01));
});

test('上籃：運球切入、收球跨兩步、單腳起跳抬膝，最高點單手把球擦板放進去，落地在籃框前', () => {
  const mk = (miss) => normalizeScript({ title: '上籃', scene: 'park', duration: 5,
    characters: [{ id: 'a', name: '阿明', x: 20 }], props: [{ id: 'bb', kind: 'basketball', holder: 'a' }, { id: 'h', kind: 'hoop', x: 92 }],
    actions: [{ t: 0.5, who: 'a', do: '切入上籃', prop: 'bb', miss }] });
  const r = mk(false), a = r.script.actions[0];
  assert.equal(a.do, 'shoot'); assert.equal(a.layup, true);
  const m = compile(r.script), segs = m.segs.a;
  const run = segs.find((s) => s.act === 'layupRun'), air = segs.find((s) => s.act === 'layup');
  assert.ok(segs[0].move && charState(m, 'a', segs[0].t0 + 0.2).dribble, '先運球切入');
  assert.ok(run && air && Math.abs(run.t1 - air.t0) < 1e-9 && run.tr === air.tr);
  const hoop = m.script.props.find((p) => p.kind === 'hoop'), side = hoop.facing ?? 1, rx = stageX(hoop.x) + side * 75 * 1;
  const tr = air.tr, S = Math.abs(run.x1 - run.x0) / 155;
  assert.ok(!charState(m, 'a', run.t0 + 0.2).dribble && charState(m, 'a', run.t0 + 0.2).hold?.id === 'bb', '收球：球拿在手上，不再運球');
  const up = charState(m, 'a', tr);
  assert.ok(up.pose.bodyY > 60 && up.pose.legF[0] > 1.1 && up.pose.armF[0] > 2.3, '最高點：跳起來、前腳膝蓋抬高、投籃的手往上伸');
  assert.ok(charState(m, 'a', tr - 0.4).pose.bodyY < -8, '第二步壓低');
  // 身體往籃框飛，落地後不再移動，停在籃框前（不會跑到籃板後面）
  const x0 = m.placeAt('a', air.t0).x, xa = m.placeAt('a', tr).x, xl = m.placeAt('a', air.mv).x;
  assert.ok((xa - x0) * -side > 20 && (xl - xa) * -side > 20 && Math.abs(m.placeAt('a', air.t1 - 0.01).x - xl) < 1);
  assert.ok((xl - stageX(hoop.x)) * side > 0, '落地在籃框前');
  // 擦板進：球先往籃板上去（比籃框高），再落進籃框
  const fl = m.projectiles.filter((p) => p.prop === 'bb' && !p.bounce && p.t0 >= tr - 1e-6 && p.t0 < tr + 0.5);
  assert.equal(fl.length, 2);
  assert.ok(fl[0].y1 < fl[1].y1 && Math.abs(fl[0].t0 - tr) < 1e-6, '先打板');
  assert.ok(m.sfx.some((e) => e.kind === 'swish') && m.sfx.some((e) => e.kind === 'thud' && Math.abs(e.t - fl[0].t1) < 1e-9));
  assert.equal(charState(m, 'a', air.t1 - 0.05).pose.expr, 'happy');
  // 沒進：打框彈出來
  const m2 = compile(mk(true).script);
  assert.ok(m2.sfx.some((e) => e.kind === 'clank') && !m2.sfx.some((e) => e.kind === 'swish'));
});

test('灌籃：切入收球跨兩步、單手把球舉到頭後面，飛到籃框前由上往下砸進去、掛在籃框上，落地；不會隨機不進', () => {
  const r = normalizeScript({ title: '灌籃', scene: 'park', duration: 5,
    characters: [{ id: 'a', name: '阿明', x: 20 }], props: [{ id: 'bb', kind: 'basketball', holder: 'a' }, { id: 'h', kind: 'hoop', x: 92 }],
    actions: [{ t: 0.5, who: 'a', do: '灌籃', prop: 'bb' }] });
  const a = r.script.actions[0];
  assert.equal(a.do, 'shoot'); assert.equal(a.dunk, true); assert.ok(!a.layup); assert.equal(a.miss, false);
  assert.equal(normalizeScript({ ...r.script, actions: [{ t: 0.5, who: 'a', do: '扣籃', prop: 'bb' }] }).script.actions[0].dunk, true);
  const m = compile(r.script), segs = m.segs.a;
  const run = segs.find((s) => s.act === 'layupRun'), air = segs.find((s) => s.act === 'dunk');
  assert.ok(run?.dunk && air && Math.abs(run.t1 - air.t0) < 1e-9 && air.mv === air.tr);
  const tr = air.tr, hoop = m.script.props.find((p) => p.kind === 'hoop'), side = hoop.facing ?? 1;
  assert.ok(charState(m, 'a', tr - 0.2).pose.armF[0] > 3.3, '起跳後把球舉到頭後面');
  // 扣下去：球從籃框正上方直直往下進籃框，「碰」一聲、畫面震一下、刷網
  const fl = m.projectiles.find((p) => p.prop === 'bb' && Math.abs(p.t0 - tr) < 1e-6);
  assert.ok(fl && fl.y0 < fl.y1 && Math.abs(fl.x1 - fl.x0) < 25 && fl.t1 - fl.t0 < 0.2);
  assert.ok(m.sfx.some((e) => e.kind === 'thud' && Math.abs(e.t - fl.t1) < 1e-9) && m.sfx.some((e) => e.kind === 'swish'));
  assert.ok(m.rumbles.some((u) => Math.abs(u.t - fl.t1) < 1e-9));
  // 掛在籃框上：前手搆到籃框（人在籃框前不動），之後落地
  const hang = charState(m, 'a', tr + 0.18);
  assert.ok(hang.pose.bodyY > 60 && hang.pose.armF[0] > 1.6 && hang.dunk3d.g === 1);
  assert.ok(Math.abs(m.placeAt('a', tr + 0.3).x - m.placeAt('a', tr).x) < 1 && (m.placeAt('a', tr).x - stageX(hoop.x)) * side > 0);
  assert.ok(charState(m, 'a', tr + 1.15).pose.bodyY < -5, '落地屈膝');
  assert.equal(charState(m, 'a', air.t1 - 0.05).pose.expr, 'happy');
});

test('快攻：抄到球後全速推進運球（球推在身體前面），接上籃；被抄的人從後面追，晚一步到、彎腰喘氣', async () => {
  const { planShots } = await import('../js/engine/cinema/director.js');
  const r = normalizeScript({ title: '快攻', scene: 'park', duration: 7,
    characters: [{ id: 'a', name: '阿明', x: 22 }, { id: 'b', name: '小華', x: 12 }], props: [{ id: 'bb', kind: 'basketball', holder: 'b' }, { id: 'h', kind: 'hoop', x: 93 }],
    actions: [{ t: 0.3, who: 'b', do: '運球', prop: 'bb', dur: 2 }, { t: 0.5, who: 'a', do: '抄截', target: 'b' }, { t: 2.4, who: 'a', do: '快攻', prop: 'bb' }] });
  const shot = r.script.actions.find((a) => a.who === 'a' && a.do === 'shoot');
  assert.ok(shot.fastbreak && shot.layup && !shot.dunk && shot.dur >= 3);
  const ch = r.script.actions.find((a) => a.who === 'b' && a.do === 'chase');
  assert.ok(ch && ch.fbChase === 'a' && ch.t > shot.t);
  assert.equal(normalizeScript({ ...r.script, actions: [{ t: 0.5, who: 'a', do: '快攻灌籃', prop: 'bb' }] }).script.actions.find((a) => a.do === 'shoot').dunk, true);
  const m = compile(r.script), sa = m.segs.a, sb = m.segs.b;
  const run = sa.find((s) => s.act === 'run' && s.fb), air = sa.find((s) => s.act === 'layup');
  assert.ok(run && run.lin && Math.abs(run.x1 - run.x0) / (run.t1 - run.t0) > 600, '全速衝刺');
  const d = charState(m, 'a', (run.t0 + run.t1) / 2);
  assert.ok(d.dribble && Math.abs(d.dribble.x - d.x) > 50 * 0.9 && d.pose.lean >= 0.3, '推進運球：球在身體前面、身體前傾');
  // 追的人：等速追、在對方出手之後才到，停在他後面（離籃框比較遠），彎腰喘氣
  const cs = sb.find((s) => s.act === 'chase'), wd = sb.find((s) => s.act === 'winded');
  assert.ok(cs && wd && cs.t1 > air.tr && Math.abs(cs.t1 - wd.t0) < 1e-9);
  const hoop = m.script.props.find((p) => p.kind === 'hoop'), side = hoop.facing ?? 1;
  assert.ok((m.placeAt('b', wd.t0 + 0.5).x - m.placeAt('a', wd.t0 + 0.5).x) * side > 150, '停在後面');
  const w = charState(m, 'b', wd.t0 + 0.8);
  assert.ok(w.pose.lean > 0.45 && w.crouch3d.lean < -0.3);
  // 劇本自己寫「追」：一樣換成快攻的追法，不會貼到灌籃的人身上
  const r3 = normalizeScript({ title: '快攻', scene: 'park', duration: 7, characters: [{ id: 'a', name: '阿明', x: 20 }, { id: 'b', name: '小華', x: 6 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }, { id: 'h', kind: 'hoop', x: 88 }],
    actions: [{ t: 0.4, who: 'a', do: '快攻灌籃', prop: 'bb' }, { t: 0.6, who: 'b', do: 'chase', target: 'a', dur: 2.5 }] });
  const c3 = r3.script.actions.filter((a) => a.do === 'chase'), m3 = compile(r3.script), w3 = m3.segs.b.find((s) => s.act === 'winded');
  assert.ok(c3.length === 1 && c3[0].fbChase === 'a' && w3);
  // 3D 電影風：扣籃、掛框時鏡頭拍全景（人和籃框），不會切去拍追的人
  const tr3 = m3.segs.a.find((s) => s.act === 'dunk').tr;
  for (const d of [0, 0.3, 0.8]) assert.ok(['establish', 'wide'].includes(planShots(m3).findLast((s) => s.t0 <= tr3 + d).type));
  assert.ok(m3.placeAt('a', w3.t0 + 0.3).x - m3.placeAt('b', w3.t0 + 0.3).x > 150);
  // 離籃框近：半場的距離直接運球衝刺（跨步、起跳照比例縮短）；籃下先運球拉開再衝，追的人等他開始衝才追
  for (const [x, act] of [[30, '快攻灌籃'], [30, '快攻'], [50, '快攻灌籃'], [70, '快攻'], [70, '快攻灌籃']]) {
    const r4 = normalizeScript({ title: '快攻', scene: 'park', duration: 8, characters: [{ id: 'a', name: '阿明', x }, { id: 'b', name: '小華', x: x - 14 }],
      props: [{ id: 'bb', kind: 'basketball', holder: 'a' }, { id: 'h', kind: 'hoop', x: 88 }], actions: [{ t: 0.4, who: 'a', do: act, prop: 'bb' }, { t: 0.5, who: 'b', do: 'chase', target: 'a', dur: 2 }] });
    const m4 = compile(r4.script), s4 = m4.segs.a, i = s4.findIndex((s) => s.fb), go = s4[i], step = s4[i + 1], v = (s) => (s.x1 - s.x0) / (s.t1 - s.t0);
    assert.ok(go && go.t1 - go.t0 > 0.4 && v(go) > 380 && Math.abs(v(step) - v(go)) < 90, `x ${x} ${act}：先運球衝刺，跨步速度接得上`);
    assert.equal(i > 0, x >= 50, `x ${x}：太近才先拉開`);
    const cb = m4.segs.b.find((s) => s.act === 'chase'), wb = m4.segs.b.find((s) => s.act === 'winded');
    assert.ok(wb && wb.t0 > go.t1 && (!cb || (cb.t0 >= go.t0 && cb.x1 > cb.x0)), `x ${x} ${act}：追的人等他開始衝才追、不倒著跑`);
    assert.ok(Math.abs(r4.script.actions.find((a) => a.do === 'shoot').dur + 0.4 - s4[i + 2].t1) < 0.15, `x ${x} ${act}：時間留得夠`);
  }
  // 沒有可以追的人：只有快攻
  const m2 = normalizeScript({ title: '快攻', scene: 'park', duration: 6, characters: [{ id: 'a', name: '阿明', x: 20 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }, { id: 'h', kind: 'hoop', x: 92 }], actions: [{ t: 0.5, who: 'a', do: 'fast break', prop: 'bb' }] });
  assert.ok(m2.script.actions[0].fastbreak && !m2.script.actions.some((a) => a.do === 'chase'));
  assert.ok(compile(m2.script).segs.a.some((s) => s.fb));
});

test('球場：有籃球架時，人不會站到、跑到籃板後面（起始位置、跑到畫面邊、運球過人、卡位、兩個籃框）', () => {
  const P = (xs) => xs.map((x, i) => ({ id: 'abc'[i], name: ['阿明', '小華', '大雄'][i], x }));
  const cases = [
    { characters: P([96, 60]), acts: [{ t: 0.5, who: 'a', do: '投籃', prop: 'bb' }] },
    { characters: P([40, 60]), acts: [{ t: 0.5, who: 'b', do: 'run', to: 99 }] },
    { characters: P([60, 80]), acts: [{ t: 0.5, who: 'a', do: '運球過人', prop: 'bb', target: 'b' }] },
    { characters: P([40, 70, 80]), acts: [{ t: 0.5, who: 'a', do: '投籃', prop: 'bb', miss: true }, { t: 0.6, who: 'b', do: '卡位', target: 'c' }, { t: 0.6, who: 'c', do: '搶籃板' }] },
    { characters: P([40, 60]), acts: [{ t: 0.5, who: 'a', do: '上籃', prop: 'bb' }, { t: 4, who: 'b', do: 'run', to: 3 }], extra: [{ id: 'h2', kind: 'hoop', x: 8 }] },
  ];
  for (const c of cases) {
    const m = compile(normalizeScript({ title: 't', scene: 'park', duration: 8, characters: c.characters, props: [{ id: 'bb', kind: 'basketball', holder: 'a' }, { id: 'h', kind: 'hoop', x: 92 }, ...(c.extra ?? [])], actions: c.acts }).script);
    for (const h of m.script.props.filter((p) => p.kind === 'hoop')) {
      const f = h.facing ?? 1, bx = stageX(h.x) + f * HOOP.board * CHAR_SCALE;
      for (const ch of m.script.characters) for (let t = 0; t <= m.duration; t += 0.1) assert.ok((charState(m, ch.id, t).x - bx) * f > 0, `${ch.id}@${t.toFixed(1)} 在籃板後面`);
    }
  }
});

test('籃球比賽：沒寫動作的球員也會各自行動（防守持球的人、跑位要球、投籃時往籃下靠），不搶鏡頭、不干擾指定的互動', () => {
  const r = normalizeScript({ title: '籃球比賽', scene: 'park', duration: 12,
    characters: [{ id: 'a', name: '阿明', x: 20 }, { id: 'b', name: '小華', x: 35 }, { id: 'c', name: '小美', x: 45 }, { id: 'd', name: '大雄', x: 60 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }, { id: 'h', kind: 'hoop', x: 92 }],
    actions: [{ t: 0.5, who: 'a', do: '運球', prop: 'bb', dur: 2 }, { t: 2.6, who: 'a', do: '傳球', target: 'c', prop: 'bb' }, { t: 4, who: 'c', do: '運球過人', target: 'd', prop: 'bb' },
      { t: 7, who: 'c', do: '投籃', prop: 'bb', miss: true }, { t: 7.3, who: 'b', do: '搶籃板' }, { t: 10, who: 'a', do: '歡呼' }] });
  const acts = r.script.actions, amb = acts.filter((a) => a.amb);
  assert.ok(amb.length >= 6);
  // a 運球時：最近的人防守他，其他人跑位要球
  assert.ok(amb.some((a) => a.do === 'guard' && a.target === 'a' && a.t < 2.6));
  assert.ok(amb.some((a) => a.do === 'getopen' && a.target === 'a' && a.t < 2.6));
  // 被運球過人的 d 不補（他自己防守），投籃出手後有人面向籃框準備搶籃板
  assert.ok(!amb.some((a) => a.who === 'd' && a.t < 7 && a.t + a.dur > 4));
  assert.ok(amb.some((a) => a.do === 'getopen' && a.watch === 'h'));
  // 補的動作不和寫好的動作重疊
  for (const a of amb) assert.ok(!acts.some((b) => !b.amb && b.who === a.who && b.t < a.t + a.dur - 0.01 && b.t + b.dur > a.t + 0.01), `${a.who}@${a.t} ${a.do}`);
  // 2D：每個時間點至少有一半的人在做事（不是待機）
  const m = compile(r.script);
  for (let t = 1; t < 11; t += 0.5) assert.ok(['a', 'b', 'c', 'd'].filter((id) => !['idle', undefined].includes(charState(m, id, t).act)).length >= 3, `t=${t}`);
  assert.ok(m.segs.a.some((s) => s.act === 'getopen') || m.segs.b.some((s) => s.act === 'getopen'));
  // 只有一個球員：不補
  const solo = normalizeScript({ title: 't', scene: 'park', duration: 6, characters: [{ id: 'a', name: '阿明', x: 20 }, { id: 'b', name: '媽媽', x: 10 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }, { id: 'h', kind: 'hoop', x: 92 }], actions: [{ t: 0.5, who: 'a', do: '投籃', prop: 'bb' }, { t: 0.5, who: 'b', do: 'talk', text: '加油', dur: 1 }] });
  assert.ok(!solo.script.actions.some((a) => a.amb));
});

test('擋拆：擋拆的人站到防守的人旁邊擋住，持球的人運球切過去，防守的人轉身撞到被擋住，擋拆的人轉身切到籃框底下舉手要球', () => {
  const r = normalizeScript({ title: '擋拆', scene: 'park', duration: 7,
    characters: [{ id: 'a', name: '阿明', x: 15 }, { id: 'b', name: '小華', x: 28 }, { id: 'c', name: '小強', x: 42 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }, { id: 'h', kind: 'hoop', x: 92 }],
    actions: [{ t: 0.4, who: 'b', do: '擋拆', target: 'a' }] });
  const acts = r.script.actions, sc = acts.find((a) => a.who === 'b'), dr = acts.find((a) => a.who === 'a' && a.do === 'dribble');
  assert.equal(sc.do, 'screen'); assert.equal(sc.screenOn, 'c');
  assert.ok(dr && dr.beat === 'c', '持球的人自動運球過防守的人');
  assert.ok(acts.some((a) => a.who === 'c' && a.do === 'guard'), '防守的人自動防守');
  const m = compile(r.script), st = m.segs.b.find((s) => s.act === 'screen' && s.tc !== undefined), burst = m.segs.a.find((s) => s.beatPh === 'burst');
  assert.ok(st && burst && st.t0 < m.segs.a.find((s) => s.beatPh === 'hesi').t0, '持球的人晃之前就站好');
  const xc = m.placeAt('c', st.t0).x, xb = st.x0;
  assert.ok((xb - xc) * Math.sign(burst.x1 - burst.x0) > 120, '站在防守的人切過去的那一邊');
  assert.equal(st.facing, Math.sign(xc - xb), '面向防守的人');
  const p = charState(m, 'b', st.t0 + 0.5).pose;
  assert.ok(p.armF[1] > 1.6 && p.armB[1] > 1.6 && p.legF[0] > 0.3, '雙手交叉護在胸前、兩腳打開站穩');
  // 防守的人撞到擋拆的人：往前衝再被彈回來、嚇一跳
  const before = charState(m, 'c', st.tc - 0.01), after = charState(m, 'c', st.tc + 0.2);
  assert.ok(Math.abs(before.x - xb) < Math.abs(xc - xb) && after.pose.expr === 'wow' && after.pose.lean < 0);
  assert.ok(m.sfx.some((e) => e.kind === 'thud' && Math.abs(e.t - st.tc) < 0.01));
  // 切入：持球的人過去之後轉身跑到籃框底下，舉手要球
  const roll = m.segs.b.find((s) => s.roll), end = m.segs.b.find((s) => s.rolled);
  assert.ok(roll && roll.t0 >= st.t1 - 0.01 && roll.facing === Math.sign(burst.x1 - burst.x0));
  const hoop = m.script.props.find((q) => q.kind === 'hoop'), shooter = m.segs.a.find((s) => s.act === 'shoot');
  assert.ok(Math.abs(end.x0 - shooter.x0) > 150, '不會停在投籃的人旁邊');
  assert.ok(Math.abs(end.x0 - stageX(hoop.x)) < Math.abs(shooter.x0 - stageX(hoop.x)), '切到籃框底下');
  assert.ok(charState(m, 'b', end.t0 + 0.2).pose.armF[0] > 2.5, '舉手要球');
});

test('卡位：走到被擋的人和籃框之間，背對他（面向籃框）壓低、屁股往後頂，雙手撐開；被擋的人在後面推', () => {
  const r = normalizeScript({ title: '卡位', scene: 'park', duration: 5,
    characters: [{ id: 'a', name: '阿明', x: 35 }, { id: 'b', name: '小華', x: 62 }],
    props: [{ id: 'h', kind: 'hoop', x: 90 }],
    actions: [{ t: 0.5, who: 'b', do: '卡位', target: 'a', dur: 3 }] });
  assert.equal(r.script.actions[0].do, 'boxout');
  const m = compile(r.script), sb = m.segs.b.find((s) => s.act === 'boxout');
  const hoop = m.script.props.find((p) => p.kind === 'hoop'), t = sb.t0 + 1;
  const xa = m.placeAt('a', t).x, xb = m.placeAt('b', t).x, dir = Math.sign(stageX(hoop.x) - xa);
  assert.ok((xb - xa) * dir > 100 && (xb - xa) * dir < 260, '擋在他和籃框之間、貼著他（不疊在一起）');
  const st = charState(m, 'b', t), op = charState(m, 'a', t);
  assert.equal(st.facing, dir, '背對被擋的人（面向籃框）');
  assert.ok(st.pose.bodyY < -15 && st.pose.legF[0] > 0.4 && st.pose.legB[0] < -0.4, '兩腳張開、壓低');
  assert.ok(st.pose.armB[0] < 0, '後手往後伸貼著對方');
  assert.equal(op.facing, dir, '被擋的人在後面也面向籃框');
  assert.ok(op.pose.lean > 0.15 && op.pose.armF[0] > 1.4, '往前推');
  // 沒寫擋誰：擋最近的人；只有一個人：防守
  const r2 = normalizeScript({ title: '卡位', scene: 'park', duration: 4, characters: [{ id: 'a', name: '阿明', x: 35 }], actions: [{ t: 0.5, who: 'a', do: '卡位' }] });
  assert.equal(r2.script.actions[0].do, 'guard');
});

test('抄截：運球時走到對方面前防守，球剛彈起來時伸手撥掉、撿起來搶走；傳球時衝到中間截下來；之後被抄的人不會再拿這顆球', () => {
  const r = normalizeScript({ title: '抄截', scene: 'park', duration: 7,
    characters: [{ id: 'a', name: '阿明', x: 25 }, { id: 'b', name: '小華', x: 70 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }],
    actions: [{ t: 0.3, who: 'a', do: '運球', prop: 'bb', to: 60, dur: 3 }, { t: 1.0, who: 'b', do: '抄截', target: 'a' }, { t: 4, who: 'a', do: '投籃', prop: 'bb' }] });
  const acts = r.script.actions, dr = acts.find((a) => a.who === 'a' && a.do === 'dribble'), stl = acts.find((a) => a.who === 'b' && !a.amb);
  assert.equal(stl.do, 'steal'); assert.equal(dr.stealBy, 'b');
  assert.ok(!acts.some((a) => a.who === 'a' && a.do === 'shoot'), '被抄走之後不會再投這顆球（改成防守）');
  assert.ok(acts.some((a) => a.who === 'a' && a.do === 'guard' && a.target === 'b'));
  const m = compile(r.script), sb = m.segs.b.find((s) => s.act === 'steal');
  assert.ok(sb && m.segs.b.some((s) => s.act === 'guard' && s.t1 <= sb.t0 + 0.01), '先防守');
  const xa = m.placeAt('a', sb.tc).x, xb = m.placeAt('b', sb.tc).x;
  assert.ok(Math.abs(xb - xa) > 200, '和運球的人保持距離，沒有疊在一起');
  assert.equal(charState(m, 'b', sb.tc).facing, Math.sign(xa - xb), '面向運球的人');
  // 撥球：運球在那一下結束，球剛從地上彈起來（還沒回到手上），抄截的人前手往下伸到球的位置
  const before = charState(m, 'a', sb.tc - 0.01);
  assert.ok(before.dribble && before.dribble.phase < 0.4, '球剛從地上彈起來');
  assert.ok(Math.abs(before.dribble.x - sb.bx) < 20 && Math.abs(before.dribble.y - sb.by) < 20, '撥的是運球中的球');
  assert.ok(!charState(m, 'a', sb.tc + 0.05).dribble, '球被撥掉後運球的人手上沒有球');
  const poke = charState(m, 'b', sb.tc);
  assert.ok(poke.pose.bodyY < -25 && poke.pose.armF[0] < 1.4, '壓低、前手往下伸');
  assert.ok(Math.abs(poke.x - xb) > 30, '撥球時往前跨一步');
  // 球打到地上彈到抄截的人手上，他撿起來收到胸前
  assert.ok(m.sfx.some((e) => e.kind === 'hit' && Math.abs(e.t - sb.tc) < 0.01), '撥到球的聲音');
  const hold = m.propEvents.bb.find((e) => e.type === 'hold' && e.t > sb.tc);
  assert.equal(hold?.who, 'b');
  assert.ok(!m.propEvents.bb.some((e) => e.type === 'hold' && e.who === 'a' && e.t > sb.tc), '球不會再回到被抄的人手上');
  assert.ok(charState(m, 'b', hold.t - 0.1).pose.bodyY < -25, '蹲低撿球');
  const end = charState(m, 'b', sb.t1 - 0.05);
  assert.equal(end.hold?.id, 'bb'); assert.ok(end.pose.armF[1] > 1.3 && Math.abs(end.x - xb) < 2, '站起來護球、退回原位');
  assert.equal(charState(m, 'a', sb.tc + 0.4).pose.expr, 'wow', '被抄的人嚇一跳');
  // 截傳球：衝到兩人中間雙手把球抓下來，接球的人接不到
  const r2 = normalizeScript({ title: '截球', scene: 'park', duration: 5,
    characters: [{ id: 'a', name: '阿明', x: 20 }, { id: 'b', name: '小華', x: 80 }, { id: 'c', name: '小強', x: 60 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }],
    actions: [{ t: 0.8, who: 'a', do: '傳球', prop: 'bb', target: 'b' }, { t: 0.8, who: 'c', do: '抄截' }] });
  assert.equal(r2.script.actions.find((a) => a.who === 'c').do, 'steal');
  const m2 = compile(r2.script), sc = m2.segs.c.find((s) => s.act === 'steal');
  const h2 = m2.propEvents.bb.filter((e) => e.type === 'hold' && e.t > 1);
  assert.deepEqual(h2.map((e) => e.who), ['c'], '球被截走，接球的人沒拿到');
  assert.ok(Math.abs(h2[0].t - sc.tc) < 1e-9);
  const pa = m2.placeAt('a', sc.tc).x, pb = m2.placeAt('b', sc.tc).x, pc = m2.placeAt('c', sc.tc).x;
  assert.ok((pc - pa) * (pb - pc) > 0 && Math.abs(pc - pa) > 150 && Math.abs(pb - pc) > 150, '在兩人中間');
  assert.equal(charState(m2, 'c', sc.tc).facing, Math.sign(pa - pc), '面向傳球的人');
  assert.ok(m2.segs.c.some((s) => s.move && s.t1 <= sc.t0 + 0.01 && s.t1 > sc.tc - 0.3), '球出手後才衝進去');
  assert.ok(charState(m2, 'c', sc.tc).catchArms?.two, '雙手接');
  assert.equal(charState(m2, 'b', sc.tc + 0.4).pose.expr, 'wow', '接球的人嚇一跳');
  // 「截傳球」優先找傳球；找不到球可以抄：只是防守
  const r3 = normalizeScript({ title: '抄', scene: 'park', duration: 5, characters: [{ id: 'a', name: '阿明', x: 30 }, { id: 'b', name: '小華', x: 60 }], actions: [{ t: 0.5, who: 'b', do: '抄截', target: 'a' }] });
  assert.equal(r3.script.actions[0].do, 'guard');
});

test('蓋火鍋：擋在投籃的人和籃框之間，對方出手後跳起來在最高點一手拍到球，球往後飛落地，不會進', () => {
  const r = normalizeScript({ title: '火鍋', scene: 'park', duration: 7,
    characters: [{ id: 'a', name: '阿明', x: 30 }, { id: 'b', name: '小華', x: 55 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }],
    actions: [{ t: 0.5, who: 'a', do: '投籃', prop: 'bb' }, { t: 1.2, who: 'b', do: '蓋火鍋', target: 'a' }] });
  const shot = r.script.actions.find((a) => a.who === 'a'), blk = r.script.actions.find((a) => a.who === 'b');
  assert.equal(blk.do, 'block'); assert.equal(shot.miss, true);
  const m = compile(r.script), sb = m.segs.b.find((s) => s.act === 'block');
  assert.ok(sb && m.segs.b.some((s) => s.act === 'guard' && s.t1 <= sb.t0 + 0.01), '先防守');
  const hoop = m.script.props.find((p) => p.kind === 'hoop'), xa = m.placeAt('a', sb.tc).x, xb = m.placeAt('b', sb.tc).x;
  assert.ok((xb - xa) * (stageX(hoop.x) - xa) > 0 && Math.abs(xb - xa) > 120, '站在投籃的人和籃框之間，沒有疊在一起');
  assert.equal(charState(m, 'b', sb.tc).facing, Math.sign(xa - xb), '面向投籃的人');
  // 最高點一手伸直拍到球
  const st = charState(m, 'b', sb.tc - 0.01), f = flying(m, sb.tc - 0.01).find((q) => q.prop === 'bb');
  assert.ok(st.pose.bodyY > 45 && st.pose.armF[0] > 2.6 && st.pose.armF[1] < 0.5);
  assert.ok(f && Math.abs(f.wx - sb.bx) < 45 && Math.abs(f.wy - sb.by) < 45, '球到手上');
  assert.ok(charState(m, 'b', sb.tc + 0.1).pose.armF[0] < st.pose.armF[0] - 0.3, '手腕往下壓');
  assert.ok(charState(m, 'b', sb.tc - 0.45).pose.bodyY < -12, '起跳前往下蹲');
  // 球往投籃的人後面飛、落地，沒有進籃框
  const late = flying(m, sb.tc + 0.3).find((q) => q.prop === 'bb');
  assert.ok(late && (late.wx - xa) * (xa - xb) > -60, '球往投籃的人那邊（後面）飛');
  assert.ok(m.propEvents.bb.some((e) => e.type === 'land' && e.t > sb.tc));
  assert.ok(!m.sfx.some((e) => e.kind === 'swish'), '沒進');
  assert.ok(m.sfx.some((e) => e.kind === 'hit' && Math.abs(e.t - sb.tc) < 0.01), '拍到球的聲音');
  // 找不到投籃：只跳一下；之後搶籃板改成撿球
  const r2 = normalizeScript({ title: '火鍋', scene: 'park', duration: 6, characters: [{ id: 'a', name: '阿明', x: 30 }], actions: [{ t: 0.5, who: 'a', do: '蓋火鍋' }] });
  assert.equal(r2.script.actions[0].do, 'jump');
});

test('編輯劇本：系統自動補的動作標 gen；整理過的劇本再套用一次，結果一樣（不重複補、不丟掉過人、擊地傳球、多個對象、交通工具進出場）', () => {
  const raw = { title: '再套用', scene: 'park', duration: 12,
    characters: [{ id: 'a', name: '阿明', x: 20 }, { id: 'b', name: '小華', x: 35 }, { id: 'c', name: '小美', x: 45 }, { id: 'd', name: '大雄', x: 60 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'a' }, { id: 'h', kind: 'hoop', x: 92 }],
    actions: [{ t: 0.5, who: 'a', do: '運球', prop: 'bb', dur: 2 }, { t: 2.6, who: 'a', do: '擊地傳球', target: 'c', prop: 'bb' }, { t: 4, who: 'c', do: '運球過人', target: 'd', prop: 'bb' },
      { t: 7, who: 'c', do: '投籃', prop: 'bb', miss: true }, { t: 7.3, who: 'b', do: '搶籃板' }, { t: 10, who: 'a', do: '歡呼' }] };
  const one = normalizeScript(raw).script;
  assert.ok(one.actions.some((a) => a.gen && a.amb) && one.actions.some((a) => a.gen && a.auto));
  assert.equal(one.actions.filter((a) => !a.gen).length, raw.actions.length);
  const two = normalizeScript(structuredClone(one)).script;
  assert.deepEqual(two.actions, one.actions);
  assert.ok(two.actions.find((a) => a.who === 'c' && a.do === 'dribble').beat === 'd');
  assert.ok(two.actions.find((a) => a.do === 'throw').bouncePass);
  // 立槳沒寫 to：不會被當成 0 移到最左邊；丟中好幾個人；公車進出場
  const r2 = { duration: 12, scene: 'beach', characters: [{ id: 'a', x: 30 }, { id: 'b', x: 50 }, { id: 'c', x: 60 }],
    props: [{ id: 's', kind: 'snowball', holder: 'c' }, { id: 'bus', kind: 'bus', x: 70, arrive: 2, leave: 9, from: 'right' }],
    actions: [{ t: 0.5, who: 'a', do: 'sup', dur: 4 }, { t: 1, who: 'c', do: 'throw', prop: 's', target: ['a', 'b'], hit: true }] };
  const o1 = normalizeScript(r2).script, o2 = normalizeScript(structuredClone(o1)).script;
  assert.deepEqual(o2.actions, o1.actions);
  assert.deepEqual(o2.props, o1.props);
  assert.equal(o1.actions.find((a) => a.do === 'sup').to, null);
  assert.deepEqual(o1.actions.find((a) => a.do === 'throw').targets, ['a', 'b']);
  assert.deepEqual(o2.props.find((p) => p.id === 'bus').drive, { arrive: 2, leave: 9, from: 'right' });
});

test('每個動作都可以帶台詞：做動作時冒出對話框（太短的留到念得完），也會配音，但動作不會被拉長', () => {
  const { script } = normalizeScript({
    duration: 8, scene: 'park',
    characters: [{ id: 'a', name: '小明', kind: 'person' }, { id: 'b', name: '小華', kind: 'person' }],
    actions: [
      { t: 0.5, who: 'a', do: 'jump', text: '我跳得好高喔' },
      { t: 3, who: 'b', do: 'wave' },
      { t: 4, who: 'a', do: 'talk', text: '你好' },
    ],
  });
  const jump = script.actions.find((x) => x.do === 'jump');
  assert.equal(jump.text, '我跳得好高喔');
  const model = compile(script);
  assert.equal(charState(model, 'a', 0.7).talking?.text, '我跳得好高喔');
  // 跳只有不到一秒，對話框留到念得完
  assert.ok(jump.t + jump.dur < 1.8);
  assert.equal(charState(model, 'a', 1.8).talking?.text, '我跳得好高喔');
  assert.equal(charState(model, 'a', 3.5).talking, null);
  assert.equal(charState(model, 'b', 3.2).talking, null);
  assert.equal(charState(model, 'a', 4.3).talking?.text, '你好');
  const lines = voiceLines(script);
  assert.deepEqual(lines.map((l) => l.text), ['我跳得好高喔', '你好']);
  const s2 = retimeForVoices(script, lines, [3, 3]);
  assert.equal(s2.actions.find((x) => x.do === 'jump').dur, jump.dur);
  assert.ok(s2.actions.find((x) => x.do === 'talk').dur > 3);
});

test('片長最多 30 秒（超過截成 30），動作最多 90 個', () => {
  const chars = [{ id: 'a', name: '小明', kind: 'person' }];
  assert.equal(normalizeScript({ duration: 30, characters: chars, actions: [] }).script.duration, 30);
  assert.equal(normalizeScript({ duration: 45, characters: chars, actions: [] }).script.duration, 30);
  const many = Array.from({ length: 100 }, (_, i) => ({ t: i * 0.29, who: 'a', do: 'wave' }));
  const { script } = normalizeScript({ duration: 30, characters: chars, actions: many });
  assert.ok(script.actions.filter((x) => !x.gen && x.do === 'wave').length <= 90);
  assert.ok(script.actions.some((x) => x.t > 20));
});

test('看報紙、看書、玩呼拉圈：自動拿道具，只在做的時候拿出來；呼拉圈套在腰上轉', () => {
  const { script, notes } = normalizeScript({ duration: 14, scene: 'park', characters: [{ id: 'a', name: '小明' }, { id: 'b', name: '小美' }, { id: 'c', name: '阿華' }],
    props: [{ id: 'chair', kind: 'chair', x: 70 }],
    actions: [{ t: 0.5, who: 'a', do: '看報紙', dur: 4 }, { t: 1, who: 'b', do: '玩呼拉圈', dur: 4 }, { t: 6, who: 'a', do: '看書', dur: 3 },
      { t: 0.2, who: 'c', do: 'sit', prop: 'chair', dur: 1.5 }, { t: 1.7, who: 'c', do: 'read', dur: 3 }] });
  assert.ok(!(notes ?? []).some((n) => /還不會做|省略/.test(n)), String(notes));
  const kindOf = (a) => script.props.find((p) => p.id === a.prop)?.kind;
  const [rd, hu, bk, , rc] = ['a', 'b', 'a', 'c', 'c'].map((w, i) => script.actions.filter((x) => !x.gen && x.who === w)[[0, 0, 1, 0, 1][i]]);
  assert.equal(rd.do, 'read'); assert.equal(kindOf(rd), 'newspaper');
  assert.equal(hu.do, 'hula'); assert.equal(kindOf(hu), 'hulahoop');
  assert.equal(bk.do, 'read'); assert.equal(kindOf(bk), 'book');
  const m = compile(script);
  for (const [w, x] of [['a', rd], ['b', hu], ['a', bk]]) {
    assert.equal(charState(m, w, x.t + 1.5).hold?.id, x.prop, x.do + ' 時拿著');
    assert.notEqual(charState(m, w, x.t + x.dur + 0.6).hold?.id, x.prop, x.do + ' 完收起來');
    assert.notEqual(charState(m, w, x.t - 0.3).hold?.id, x.prop, x.do + ' 前還沒拿');
  }
  // 看報紙：雙手在胸前（前後手都往前抬），低頭
  const sr = charState(m, 'a', rd.t + 1.5);
  assert.ok(sr.pose.armF[0] > 0.4 && sr.pose.armB[0] > 0.4 && sr.pose.head > 0.1);
  // 翻頁：每 2.8 秒翻一頁，手上的報紙帶著翻到哪裡（3D 的報紙照這個翻）
  const flips = Array.from({ length: 40 }, (_, i) => charState(m, 'a', rd.t + 1 + i * 0.07).hold?.flip ?? 0);
  assert.ok(flips.some((f) => f > 0.3 && f < 0.7) && flips.some((f) => f === 0));
  // 看書：3D 換成攤開、會翻頁的書；平常拿著的書照舊是闔起來的
  const bh = charState(m, 'a', bk.t + 1.5).hold;
  assert.equal(heldProp(bh).kind, 'openbook');
  assert.equal(heldProp({ id: 'x', kind: 'book' }).kind, 'book');
  // 呼拉圈：相位一直轉、腰前後扭，雙手往前平舉
  const h1 = charState(m, 'b', hu.t + 1.5), h2 = charState(m, 'b', hu.t + 1.65);
  assert.ok(h1.pose.hula != null && h2.pose.hula > h1.pose.hula && h1.pose.hipX !== h2.pose.hipX && h1.pose.armF[0] > 1.2);
  // 坐在椅子上看報紙：下半身坐著，手照樣拿報紙
  const sc = charState(m, 'c', rc.t + 1.5);
  assert.ok(sc.act === 'sit' && sc.seatedAct === 'read' && sc.hold?.kind === 'newspaper');
});

test('考卷：考卷、試卷、作業單、一張紙都認得，大小像一張 A4 紙，看考卷只在看的時候拿出來', async () => {
  const { propM } = await import('../js/engine/propsize.js');
  const { script, notes } = normalizeScript({ duration: 8, scene: 'room', characters: [{ id: 'a', name: '小明' }],
    props: [{ id: 'p1', kind: '考卷', x: 50, holder: 'a' }, { id: 'p2', kind: '試卷', x: 40 }, { id: 'p3', kind: 'worksheet', x: 60 }],
    actions: [{ t: 1, who: 'a', do: 'read', prop: 'p1', dur: 3 }] });
  assert.ok(!(notes ?? []).some((n) => /省略/.test(n)), String(notes));
  assert.deepEqual(script.props.map((p) => p.kind), ['exam', 'exam', 'exam']);
  assert.ok(propM('exam') > propM('letter') * 2, '比信封大很多');
  const m = compile(script);
  assert.equal(charState(m, 'a', 2.5).hold?.id, 'p1');
  assert.ok(!charState(m, 'a', 0.5).hold && !charState(m, 'a', 5).hold);
});

test('教室場景：別名、坐椅子、雨雪只在窗外', () => {
  for (const w of ['classroom', '教室', '學校', 'school']) {
    const { script, notes } = normalizeScript({ scene: w, duration: 4, characters: [{ id: 'a', name: '小明' }], actions: [] });
    assert.equal(script.scene, 'classroom', w);
    assert.equal(notes.length, 0, w);
  }
  const { script } = normalizeScript({ scene: 'classroom', weather: 'snow', duration: 4, characters: [{ id: 'a', name: '小明' }], actions: [{ t: 0.3, who: 'a', do: 'sit' }] });
  assert.ok(script.props.some((p) => p.kind === 'chair'));
  assert.ok(!script.props.some((p) => p.kind === 'bench'));
  assert.notEqual(script.characters[0].outfit, 'puffer');
});

test('2D 教室、客廳、超市：雨雪畫在窗戶玻璃裡，不超出窗框', () => {
  const GLASS = { classroom: [[146, 226, 444, 484], [1576, 226, 1874, 484]], room: [[280, 240, 620, 500]], supermarket: [[146, 126, 444, 294], [1476, 126, 1774, 294]] };
  for (const [scene, panes] of Object.entries(GLASS)) for (const weather of ['none', 'rain', 'snow']) for (const t of [0, 1.7, 5.3]) {
    const pts = [];
    const add = (P, o) => { if (/^ww/.test(o?.key ?? '')) pts.push(...P); };
    const pt = { fill: (P, c, o) => add(P, o), line: (P, c, w, o) => add(P, o) };
    for (const L of sceneLayers(scene, 'day', '', weather)) L.draw(pt, t);
    assert.equal(pts.length > 0, weather !== 'none', `${scene} ${weather}`);
    assert.ok(pts.every(([x, y]) => panes.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)), `${scene} ${weather} ${t}`);
  }
});

test('超市場景：別名、室內規則', () => {
  for (const w of ['supermarket', '超市', '便利商店', '大賣場', 'grocery store']) {
    const { script, notes } = normalizeScript({ scene: w, duration: 4, characters: [{ id: 'a', name: '小明' }], actions: [] });
    assert.equal(script.scene, 'supermarket', w);
    assert.equal(notes.length, 0, w);
  }
  assert.equal(normalizeScript({ scene: '糖果店', duration: 4, characters: [{ id: 'a' }] }).script.scene, 'candy');
  const { script } = normalizeScript({ scene: '超市', weather: 'snow', duration: 4, characters: [{ id: 'a', name: '小明' }], actions: [] });
  assert.notEqual(script.characters[0].outfit, 'puffer');
});

test('購物車沒寫方向：開始推之前車頭就朝著要推的方向，不會突然翻面', () => {
  for (const [x, cx, to, dir] of [[15, 24, 60, 1], [85, 76, 30, -1]]) {
    const { script } = normalizeScript({ duration: 8, scene: 'supermarket', characters: [{ id: 'a', name: '小明', x }], props: [{ id: 'c', kind: 'cart', x: cx }], actions: [{ t: 1, who: 'a', do: 'push', prop: 'c', to, dur: 4 }] });
    const m = compile(script);
    for (const t of [0, 0.9, 3, 7]) assert.equal(groundProps(m, t).find((p) => p.id === 'c').facing, dir, `${t}`);
  }
});

test('遊樂場場景：別名、腳步聲，有鳥叫聲（戶外）', async () => {
  for (const w of ['playground', '遊樂場', '兒童公園', 'school playground']) {
    const { script, notes } = normalizeScript({ scene: w, duration: 4, characters: [{ id: 'a', name: '小明' }], actions: [] });
    assert.equal(script.scene, 'playground', w);
    assert.equal(notes.length, 0, w);
  }
  const { pickAmbience, STEP_SURFACE } = await import('../js/engine/sfx.js');
  assert.deepEqual(pickAmbience({ scene: 'playground', time: 'day', weather: 'none' }).map((a) => a.name), ['birds']);
  for (const k of Object.keys(SCENES)) assert.ok(STEP_SURFACE[k], k);
});

test('盪鞦韆、溜滑梯：自動放設施、坐上去玩、輪流溜、背景不重複、整理兩次結果一樣', () => {
  const mk = (actions, characters, props = []) => normalizeScript({ title: 't', scene: 'playground', duration: 14, props, characters: characters ?? [{ id: 'a', kind: 'person', name: '小明', x: 20 }, { id: 'b', kind: 'person', name: '小美', x: 60 }], actions });
  const r = mk([{ t: 0.5, who: 'a', do: '盪鞦韆', dur: 8 }, { t: 3, who: 'a', do: 'talk', text: '好高喔', dur: 1.5 }, { t: 0.5, who: 'b', do: '溜滑梯', dur: 6 }]).script;
  assert.deepEqual(r.props.map((p) => p.kind).sort(), ['slide', 'swing']);
  assert.deepEqual(normalizeScript(r).script.props, r.props);
  assert.deepEqual(normalizeScript(r).script.actions.map((a) => [a.do, a.prop]), r.actions.map((a) => [a.do, a.prop]));
  const m = compile(r);
  const sw = [3, 3.5, 4, 4.5, 5, 5.5, 6].map((t) => charState(m, 'a', t));
  assert.ok(sw.every((s) => s.play?.kind === 'swing' && s.pose.sitK > 0.99), '說話時還坐在鞦韆上');
  assert.ok(Math.max(...sw.map((s) => s.x)) - Math.min(...sw.map((s) => s.x)) > 200, '有盪起來');
  assert.equal(charState(m, 'a', 3.6).talking?.text, '好高喔');
  assert.ok(charState(m, 'a', 9).lift === 0);
  // 溜滑梯：爬上平台、坐著溜下來、站在地上；位置連續
  let top = 0, went = false, prev = null;
  for (let t = 0; t < 14; t += 1 / 24) {
    const s = charState(m, 'b', t);
    top = Math.max(top, s.lift); went ||= s.play?.phase === 'go';
    if (prev) assert.ok(Math.abs(s.x - prev.x) < 45 && Math.abs(s.lift - prev.lift) < 40, `t=${t.toFixed(2)} 沒有瞬間移動`);
    prev = s;
  }
  assert.ok(top > 240 && went && prev.lift === 0);
  // 同時盪：各坐一座；同時溜：輪流，不會同時在梯子上
  const two = mk([{ t: 0, who: 'a', do: 'swing', dur: 6 }, { t: 0, who: 'b', do: 'swing', dur: 6 }]).script;
  assert.equal(two.props.filter((p) => p.kind === 'swing').length, 2);
  const sl = mk([{ t: 0, who: 'a', do: 'slide', dur: 10 }, { t: 0, who: 'b', do: 'slide', dur: 10 }]).script, ms = compile(sl);
  assert.equal(sl.props.length, 1);
  for (let t = 0; t < 10; t += 0.1) assert.ok(!['a', 'b'].every((id) => ['climb', 'sit'].includes(charState(ms, id, t).play?.phase)), '輪流溜');
  // 坐在鞦韆上 → 盪；大恐龍坐不上去；推鞦韆不會把整座推走
  assert.equal(mk([{ t: 0, who: 'a', do: 'sit', prop: 's' }], null, [{ id: 's', kind: '鞦韆', x: 50 }]).script.actions[0].do, 'swing');
  assert.equal(mk([{ t: 0, who: 'a', do: 'slide' }], [{ id: 'a', kind: '暴龍', name: '暴龍', x: 30 }]).script.actions[0].do, 'look');
  assert.equal(mk([{ t: 0, who: 'a', do: 'push', prop: 's' }], [{ id: 'a', kind: 'person', name: '小明', x: 30 }], [{ id: 's', kind: 'swing', x: 50 }]).script.actions[0].do, 'cheer');
  assert.ok(charState(compile(mk([{ t: 0, who: 'c', do: 'slide', dur: 6 }], [{ id: 'c', kind: 'dog', name: '小狗', x: 30 }]).script), 'c', 3).lift > 50, '小狗也能溜');
});

test('推鞦韆：站在後面，盪回來時推；蹺蹺板：兩人一上一下', () => {
  const mk = (actions, o = {}) => normalizeScript({ title: 't', scene: 'playground', duration: 12, props: [], characters: [{ id: 'a', kind: 'person', name: '小明', x: 30 }, { id: 'b', kind: 'person', name: '媽媽', x: 70 }], actions, ...o }).script;
  const same = (s) => { const n = normalizeScript(s).script; assert.deepEqual(n.props, s.props); assert.deepEqual(n.actions.map((a) => [a.who, a.do, a.prop, a.target]), s.actions.map((a) => [a.who, a.do, a.prop, a.target])); };
  // 對方沒寫 swing 也會坐上去；三種寫法都認得
  for (const act of [{ do: '推鞦韆', target: 'a' }, { do: 'push', prop: '鞦韆', target: 'a' }, { do: '推鞦韆' }]) {
    const s = mk([{ t: 0, who: 'b', dur: 10, ...act }, { t: 5, who: 'b', do: 'talk', text: '抓緊喔', dur: 2 }]);
    same(s);
    assert.deepEqual(s.actions.filter((a) => a.do !== 'talk').map((a) => a.do).sort(), ['pushswing', 'swing']);
    const m = compile(s), plan = m.segs.b.find((q) => q.act === 'pushswing').plan;
    assert.ok(plan.length >= 2);
    for (const c of plan) {
      const p = charState(m, 'b', c.t + 0.2), r = charState(m, 'a', c.t);
      assert.ok(p.pose.armF[1] < 0.9, '手往前推');
      assert.ok((r.x - p.x) * p.facing > 120 && (r.x - p.x) * p.facing < 200, '站在背後，手剛好碰得到');
    }
    assert.equal(charState(m, 'b', 5.5).talking?.text, '抓緊喔');
    let prev = null; for (let t = 0; t < 12; t += 1 / 24) { const x = charState(m, 'b', t).x; if (prev !== null) assert.ok(Math.abs(x - prev) < 45); prev = x; }
  }
  // 蹺蹺板：target 填一起玩的人就會自動坐另一頭
  const s = mk([{ t: 0, who: 'a', do: '蹺蹺板', target: 'b', dur: 10 }]);
  same(s);
  assert.deepEqual(s.actions.map((a) => a.do), ['seesaw', 'seesaw']);
  assert.equal(s.props.length, 1);
  const m = compile(s), at = [3, 3.5, 4, 4.5, 5, 5.5, 6].map((t) => [charState(m, 'a', t), charState(m, 'b', t)]);
  for (const [p, q] of at) { assert.equal(p.facing, -q.facing); assert.ok(p.pose.sitK > 0.99 && q.pose.sitK > 0.99); assert.ok(Math.abs(p.lift + q.lift - at[0][0].lift - at[0][1].lift) < 1, '一上一下'); }
  assert.ok(Math.max(...at.map(([p]) => p.lift)) - Math.min(...at.map(([p]) => p.lift)) > 50);
  for (const id of ['a', 'b']) { let prev = null; for (let t = 0; t < 12; t += 1 / 24) { const c = charState(m, id, t); if (prev) assert.ok(Math.abs(c.lift - prev.lift) < 20 && Math.abs(c.x - prev.x) < 45, `${id} ${t}`); prev = c; } assert.equal(prev.lift, 0); }
  // 第三個人放第二座；一個人也能玩
  const three = mk(['a', 'b', 'c'].map((who) => ({ t: 0, who, do: 'seesaw', dur: 8 })), { characters: ['a', 'b', 'c'].map((id, i) => ({ id, kind: 'person', name: id, x: 20 + i * 30 })) });
  assert.equal(three.props.length, 2);
  assert.ok(charState(compile(mk([{ t: 0, who: 'a', do: 'seesaw', dur: 8 }])), 'a', 4).lift > 40);
});

test('攀爬架、彈簧小馬、沙坑：自動放好、爬上去坐著再下來、前後搖、沙堆變高', () => {
  const people = (n) => Array.from({ length: n }, (_, i) => ({ id: 'abc'[i], kind: 'person', name: '小' + i, x: 25 + i * 25 }));
  const mk = (actions, n = 1, o = {}) => normalizeScript({ title: 't', scene: 'playground', duration: 12, props: [], characters: people(n), actions, ...o }).script;
  const same = (s) => { const n = normalizeScript(s).script; assert.deepEqual(n.props, s.props); assert.deepEqual(n.actions.map((a) => [a.who, a.do, a.prop]), s.actions.map((a) => [a.who, a.do, a.prop])); };
  const smooth = (m, id, dx = 45, dy = 28) => { let p = null; for (let t = 0; t < 12; t += 1 / 24) { const c = charState(m, id, t); for (const v of [c.x, c.lift, c.tilt]) assert.ok(Number.isFinite(v)); if (p) assert.ok(Math.abs(c.lift - p.lift) < dy && Math.abs(c.x - p.x) < dx, `${id} ${t} ${c.x - p.x} ${c.lift - p.lift}`); p = c; } assert.equal(p.lift, 0); };
  for (const [word, kind] of [['爬攀爬架', 'dome'], ['騎彈簧小馬', 'springer'], ['玩沙', 'sandbox']]) {
    for (const dur of [3, 10]) {
      const s = mk([{ t: 0, who: 'a', do: word, dur }]); same(s);
      assert.equal(s.actions[0].do, kind); assert.equal(s.props.find((p) => p.id === s.actions[0].prop).kind, kind);
      smooth(compile(s), 'a', dur < 5 ? 80 : 45, dur < 5 ? 60 : 28);
    }
    // 小動物也能玩；馬太大
    const dog = mk([{ t: 0, who: 'a', do: kind, dur: 8 }], 1, { characters: [{ id: 'a', kind: 'dog', name: '狗', x: 40 }] }); smooth(compile(dog), 'a');
    const two = mk(['a', 'b'].map((who) => ({ t: 0, who, do: kind, dur: 8 })), 2);
    assert.equal(two.props.length, kind === 'springer' ? 2 : 1);
    const m = compile(two), [p, q] = ['a', 'b'].map((id) => charState(m, id, 4.5)); assert.ok(q.x - p.x > 100, '左右分開');
    assert.equal(mk(['a', 'b', 'c'].map((who) => ({ t: 0, who, do: kind, dur: 8 })), 3).props.length, kind === 'springer' ? 3 : 2);
  }
  const d = compile(mk([{ t: 0, who: 'a', do: 'dome', dur: 10 }])), lifts = Array.from({ length: 100 }, (_, i) => charState(d, 'a', i / 10));
  assert.ok(Math.max(...lifts.map((c) => c.lift)) > 250); assert.ok(lifts.some((c) => c.pose.sitK > 0.99));
  const r = compile(mk([{ t: 0, who: 'a', do: 'springer', dur: 8 }])), tl = Array.from({ length: 60 }, (_, i) => charState(r, 'a', 2 + i / 15).tilt);
  assert.ok(Math.max(...tl) > 0.2 && Math.min(...tl) < -0.2);
  const b = compile(mk([{ t: 0, who: 'a', do: 'sandbox', dur: 8 }])), pile = (t) => groundProps(b, t).find((p) => p.kind === 'sandbox').sand;
  assert.ok(pile(8) > pile(3) && pile(3) > pile(0));
  // 兩個人同爬：整段都待在自己那半邊，頭不會交叉
  const w = compile(mk(['a', 'b'].map((who) => ({ t: 0, who, do: 'dome', dur: 10 })), 2)), mid = stageX(w.script.props[0].x);
  for (let t = 0; t < 10; t += 0.1) for (const [id, sd] of [['a', -1], ['b', 1]]) { const c = charState(w, id, t); if (c.play) assert.ok((c.x + Math.sin(c.tilt) * c.facing * 380 - mid) * sd > 20, `${id} ${t}`); }
  // 大人、小孩，一個人或兩個人爬：爬的時候兩隻手都落在橫桿上（用畫人的骨架算出手的位置）
  const dir = (a) => [Math.sin(a), Math.cos(a)];
  for (const n of [1, 2]) for (const size of ['small', undefined]) {
    const cs = people(n).map((c) => ({ ...c, size, voice: size ? 'boy' : 'man' })), g = compile(mk(cs.map((c) => ({ t: 0, who: c.id, do: 'dome', dur: 10 })), n, { characters: cs })), dx = stageX(g.script.props[0].x);
    let seen = 0;
    for (let t = 0; t < 10; t += 0.05) {
      const c = charState(g, 'a', t); if (!c.play?.grips || c.play.grip < 0.99) continue; seen++;
      const S = CHAR_SCALE * sizeK(g.script.characters[0]), [sx, sy] = shoulderOf(c.pose);
      for (const [arm, ox, oy] of [[c.pose.armF, 0, 0], [c.pose.armB, -14, -4]]) {
        const a = dir(arm[0]), b = dir(arm[0] + arm[1]), u = (sx + ox + a[0] * 46 + b[0] * 44) * S, v = (sy + oy - a[1] * 46 - b[1] * 44) * S;
        const X = c.x + c.facing * (u * Math.cos(c.tilt) + v * Math.sin(c.tilt)) - dx, Y = c.lift + v * Math.cos(c.tilt) - u * Math.sin(c.tilt);
        assert.ok(Math.abs(Math.hypot(X, Y) / CHAR_SCALE - 165) < 9, `${n} 人 ${size ?? '大人'} ${t.toFixed(2)} 手離橫桿 ${(Math.hypot(X, Y) / CHAR_SCALE - 165).toFixed(1)}`);
      }
    }
    assert.ok(seen > 20);
  }
  // 海邊的「玩沙」是堆沙堡
  assert.equal(mk([{ t: 0, who: 'a', do: '玩沙', dur: 6 }], 1, { scene: 'beach' }).actions[0].do, 'build');
});

test('盪鞦韆：3D 的繩子下端跟著座墊，兩條繩子在身體兩側', async () => {
  const { ropeLine, ROPE_Z } = await import('../js/engine/rides.js');
  for (const facing of [1, -1]) {
    const model = compile(normalizeScript({ scene: 'playground', duration: 10, props: [{ id: 's1', kind: 'swing', x: 40, facing }], characters: [{ id: 'a', name: '小明', voice: 'boy', x: 20 }], actions: [{ t: 0, who: 'a', do: 'swing', prop: 's1', dur: 8 }] }).script);
    let seen = 0;
    for (let t = 2; t < 7; t += 0.1) {
      const st = charState(model, 'a', t);
      if (st.play?.kind !== 'swing' || st.play.k < 1) continue;
      seen++;
      for (const side of [1, -1]) {
        const [top, seat] = ropeLine(st.play.rope, side);
        assert.ok([...top, ...seat].every(Number.isFinite));
        assert.ok(Math.abs(st.play.rope.x + seat[0] - st.x) < 1 && top[1] > seat[1]);
        assert.equal(Math.round(seat[2]), Math.round(side * ROPE_Z * CHAR_SCALE));
      }
    }
    assert.ok(seen > 20);
  }
});

test('動物爬溜滑梯、攀爬架：身體順著梯子和弧形頭朝上，到頂端放平', () => {
  for (const kind of ['slide', 'dome']) {
    const model = compile(normalizeScript({ scene: 'playground', duration: 10, props: [{ id: 's1', kind, x: 40, facing: 1 }], characters: [{ id: 'a', name: '小狗', kind: 'dog', x: 20 }], actions: [{ t: 0, who: 'a', do: kind, prop: 's1', dur: 8 }] }).script);
    let last = null, most = 0;
    for (let t = 0; t < 8; t += 1 / 24) {
      const pl = charState(model, 'a', t).play;
      if (pl?.phase === 'climb') { assert.ok(pl.slope >= 0 && pl.slope <= Math.PI / 2); most = Math.max(most, pl.slope); last = pl.slope; }
      else if (last !== null) { assert.ok(last < 0.25, `${kind} 到頂端還斜著 ${last}`); break; }
    }
    assert.ok(most > 1);
  }
});

test('從圖片建立：縮小時長邊不超過上限、不放大；只挑圖片檔', async () => {
  const { fitSize, imageFrom } = await import('../js/photo.js');
  assert.deepEqual(fitSize(4000, 3000, 1000), [1000, 750]);
  assert.deepEqual(fitSize(300, 500, 1000), [300, 500]);
  assert.deepEqual(fitSize(9000, 2, 1000), [1000, 1]);
  assert.equal(imageFrom({ files: [{ type: 'text/plain' }, { type: 'image/png', n: 1 }] }).n, 1);
  assert.equal(imageFrom({ files: [] }), null);
  assert.equal(imageFrom(null), null);
});

test('鬍子與衣服圖案：外觀欄位整理、描述、圖案顏色看得出來、換活動服裝時不印', async () => {
  const { BEARDS, PATTERNS, describeLook, normalizeLook, printOf } = await import('../js/engine/looks.js');
  const L = normalizeLook({ beard: 'full', pattern: 'plaid', main: '#202020', accent: '#222222' });
  assert.equal(L.beard, 'full'); assert.deepEqual(printOf(L), { kind: 'plaid', color: '#ffffff' });
  assert.equal(normalizeLook({ pattern: 'dots', main: '#ffffff', accent: '#f0f0f0' }).patternColor, '#3a4256');
  assert.match(describeLook(L), /落腮鬍，穿格紋/);
  const old = normalizeLook({ beard: 'toString', pattern: 'x' }); // 舊角色、不認得的值
  assert.equal(old.beard, 'none'); assert.equal(printOf(old), null); assert.equal(printOf(undefined), null);
  assert.ok(Object.keys(BEARDS).length > 3 && Object.values(PATTERNS).filter((p) => p[1]).length > 8);
  const { script } = normalizeScript({ scene: 'beach', duration: 8, characters: [{ id: 'a', name: '爸爸', x: 40, look: { pattern: 'stripes', beard: 'goatee' } }], actions: [{ t: 1, who: 'a', do: 'swim', dur: 4 }] });
  const look = script.characters[0].look;
  assert.equal(look.beard, 'goatee'); if (look.outfit === 'swimsuit') assert.equal(look.pattern, 'none');
});

test('男生短髮造型：每一款 3D 有做法、劇本認得、AI 沒填髮型時的預設不變', async () => {
  const { HAIR_STYLES, hairPlan, normalizeLook } = await import('../js/engine/looks.js');
  const { HAIRS } = await import('../js/engine/script.js');
  for (const h of Object.keys(HAIR_STYLES)) assert.ok(HAIRS.includes(h), h);
  for (const h of ['sidepart', 'fringe', 'bowl', 'slick', 'curlytop', 'mohawk']) {
    const p = hairPlan(normalizeLook({ hair: h }));
    assert.ok(p.donor || p.extra, h);
  }
  assert.equal(hairPlan(normalizeLook({ hair: 'short', outfit: 'chef' })).own, false); // 廚師模型的頭髮連著八字鬍
  assert.deepEqual(hairPlan(normalizeLook({ hair: 'slick', outfit: 'basketball' })), { own: true, donor: null, extra: null });
});

test('籃球比賽：故事或字幕說灌籃，投籃就演成灌籃（只補一次、沒說或說不會灌就不補）；整套動作演完才歡呼，不會先跑到籃下', () => {
  const src = () => ({ title: '籃球比賽', scene: 'park', duration: 12, characters: [{ id: 'a', name: '小明', x: 20 }, { id: 'b', name: '小華', x: 45 }],
    props: [{ id: 'h', kind: 'hoop', x: 80 }, { id: 'bb', kind: 'basketball', holder: 'a' }],
    actions: [{ t: 2.2, who: 'a', do: 'dribble', to: 40, dur: 1.8 }, { t: 4.2, who: 'a', do: 'run', to: 75, dur: 1.5 }, { t: 6, who: 'a', do: 'shoot', prop: 'bb' }, { t: 8, who: 'a', do: 'cheer', dur: 2 }],
    captions: [{ t: 6.5, text: '漂亮的灌籃得分！', pos: 'center' }] });
  const s = readPlays(src()), r = normalizeScript(s).script, shot = r.actions.find((a) => a.do === 'shoot');
  assert.ok(shot.dunk && shot.miss !== true && shot.dur >= 3.4, '灌籃，時間夠演完');
  assert.ok(r.actions.find((a) => a.who === 'a' && a.do === 'cheer').t >= shot.t + shot.dur - 0.01, '落地之後才歡呼');
  assert.equal(r.captions[0].pos, 'bottom', '字幕不擋住灌籃');
  assert.ok(compile(r).segs.a.some((g) => g.act === 'dunk'));
  assert.ok(!r.actions.some((a) => a.who === 'a' && a.t < shot.t && a.to > 45), '灌籃前不會先跑到籃框旁邊');
  // 使用者之後自己改回投籃：照他的
  delete s.actions[2].dunk; assert.ok(!readPlays(s).actions[2].dunk);
  const plain = { ...src(), captions: [] };
  assert.ok(!readPlays(structuredClone(plain)).actions[2].dunk, '沒說灌籃');
  assert.ok(!readPlays(structuredClone(plain), '小明不會灌籃，只好投籃').actions[2].dunk, '說不會灌籃');
  const fb = readPlays(structuredClone(plain), '小明快攻，最後來一個大灌籃').actions[2];
  assert.ok(fb.dunk && fb.fastbreak, '故事說的');
});

test('籃球比賽：分兩隊（球衣同色）、AI 沒寫動作的人也一對一防守、跑空檔，不會站著不動也不會疊在一起；場邊的人不下場；投籃用全景', () => {
  const r = normalizeScript({ title: '籃球比賽', scene: 'park', duration: 12, characters: [{ id: 'j', name: '小傑', x: 20 }, { id: 'm', name: '阿明', x: 45 }, { id: 'd1', name: '小強', x: 30 }, { id: 'd2', name: '大華', x: 75 }, { id: 'c', name: '教練', x: 5 }],
    props: [{ id: 'bb', kind: 'basketball', holder: 'j' }, { id: 'h', kind: 'hoop', x: 90 }],
    actions: [{ t: 0.5, who: 'j', do: 'dribble', dur: 2 }, { t: 2.5, who: 'j', do: 'throw', target: 'm', prop: 'bb' }, { t: 6, who: 'm', do: '灌籃', prop: 'bb' }, { t: 1, who: 'd2', do: 'idle', dur: 9 }],
    camera: [{ t: 0, shot: 'wide' }, { t: 5, shot: 'close', on: 'm' }] }).script;
  const col = Object.fromEntries(r.characters.map((c) => [c.id, c.color]));
  assert.equal(col.j, col.m); assert.equal(col.d1, col.d2); assert.notEqual(col.j, col.d1);
  assert.ok(!r.actions.some((a) => a.who === 'c' && a.amb), '教練不下場');
  for (const id of ['d1', 'd2']) assert.ok(r.actions.some((a) => a.who === id && a.do === 'guard' && a.t < 2.5), `${id} 防守`);
  assert.notEqual(r.actions.find((a) => a.who === 'd1' && a.do === 'guard').target, r.actions.find((a) => a.who === 'd2' && a.do === 'guard').target, '一人盯一個');
  assert.ok(r.camera.every((c) => c.shot === 'wide' || c.t > 9), '看得到籃框和所有人');
  const m = compile(r), at = (id, t) => m.placeAt(id, t).x;
  for (const id of ['j', 'm', 'd1', 'd2']) { const xs = []; for (let t = 0.4; t < 11; t += 0.2) xs.push(at(id, t)); assert.ok(Math.max(...xs) - Math.min(...xs) > 150, `${id} 有跑動`); }
  for (const t of [1.5, 2.2]) for (const [o, d] of [['j', 'd1'], ['m', 'd2']]) assert.ok(at(d, t) - at(o, t) > 100 && at(d, t) - at(o, t) < 420, `t=${t} ${d} 站在 ${o} 和籃框之間`);
  assert.ok(m.segs.m.some((g) => g.act === 'dunk'));
});

test('籃球比賽：快攻寫「跑到畫面外」也留在場內；打完之後走路離開的照演；抄截時對方剛運完球也抄得到；兩個籃框時大家跟著換邊', () => {
  const chars = [{ id: 'a', name: '小明', x: 20 }, { id: 'b', name: '小華', x: 45 }], ball = { id: 'bb', kind: 'basketball', holder: 'a' };
  for (const to of [110, -15]) for (const hoop of [[{ id: 'h', kind: 'hoop', x: 85 }], []]) {
    const r = normalizeScript({ title: '快攻', scene: 'park', duration: 10, characters: chars, props: [ball, ...hoop],
      actions: [{ t: 0.5, who: 'a', do: 'talk', text: '快攻！', dur: 1 }, { t: 1.6, who: 'a', do: 'run', to, dur: 2 }, { t: 1.8, who: 'b', do: 'chase', to: 'a', dur: 2 }, { t: 4, who: 'a', do: 'dribble', prop: 'bb', dur: 1 }] }).script, m = compile(r);
    for (const id of ['a', 'b']) for (let t = 0; t < 10; t += 0.1) { const x = m.placeAt(id, t).x; assert.ok(x > 60 && x < 1860, `to=${to} ${id} t=${t.toFixed(1)} x=${x | 0}`); }
  }
  const bye = compile(normalizeScript({ title: '回家', scene: 'park', duration: 10, characters: chars, props: [ball, { id: 'h', kind: 'hoop', x: 85 }],
    actions: [{ t: 0.5, who: 'a', do: 'shoot', prop: 'bb', dur: 2.4 }, { t: 6, who: 'a', do: 'walk', to: -12, dur: 3 }] }).script);
  assert.ok(bye.placeAt('a', 9.8).x < 0, '打完球走路離開');
  const st = normalizeScript({ title: '抄截', scene: 'park', duration: 12, characters: chars, props: [{ ...ball, holder: 'b' }, { id: 'h', kind: 'hoop', x: 90 }],
    actions: [{ t: 0.5, who: 'b', do: 'dribble', to: 55, dur: 1.5 }, { t: 2, who: 'a', do: 'steal', target: 'b' }, { t: 2.2, who: 'b', do: 'surprised' }, { t: 7, who: 'a', do: '灌籃', prop: 'bb' }] }).script;
  assert.ok(st.actions.some((a) => a.who === 'a' && a.do === 'steal'), '抄到球');
  assert.ok(!st.actions.some((a) => a.who === 'b' && a.do === 'dribble' && a.t > 4), '被抄走就沒有球了');
  const two = normalizeScript({ title: '兩個籃框', scene: 'park', duration: 14, characters: [{ id: 'a', name: '小明', x: 45 }, { id: 'b', name: '小華', x: 55 }, { id: 'c', name: '阿強', x: 65 }, { id: 'd', name: '大華', x: 30 }],
    props: [{ id: 'l', kind: 'hoop', x: 10 }, { id: 'r', kind: 'hoop', x: 90 }, ball], actions: [{ t: 5, who: 'a', do: 'dribble', prop: 'bb', dur: 2 }, { t: 8, who: 'a', do: 'shoot', prop: 'bb', target: 'l', dunk: true, fastbreak: true, dur: 3.5 }] }).script;
  const g = two.actions.filter((a) => a.do === 'guard' && a.t > 1 && a.t < 7), m2 = compile(two);
  assert.ok(g.length && g.some((a) => m2.placeAt(a.who, a.t + a.dur - 0.05).x < m2.placeAt(a.target, a.t + a.dur - 0.05).x), '守在進攻方向的籃框那一側');
});
