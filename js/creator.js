// 角色建立：像 RPG 開場建角色一樣設定外觀，存成「演員班底」，之後生成動畫時可以指定讓他們上場。
// 外觀資料與規則在 engine/looks.js；3D 預覽用 three3d.js 的同一套模型與換色，和動畫裡看到的一致。
import {
  ACCESSORIES, AGES, BEARDS, BUILDS, EYE_TONES, FABRICS, GENDERS, HAIR_STYLES, HAIR_TONES, HEIGHTS, OUTFITS, PALETTES, PATTERNS, SKIN_TONES,
  VOICE_PRESETS, describeLook, lookModel, normalizeLook, outfitName, outfitsFor, voiceOf,
} from './engine/looks.js';
import { decodePcm } from './engine/voice.js';
import { fixShoes, load3d, makeInstance, three, want } from './engine/three3d.js';
import { shapeBody } from './engine/hair3d.js';
import { normalizeScript } from './engine/script.js';
import { compile } from './engine/compile.js';
import { renderFrame } from './engine/render.js';
import cozy from './styles/cozy.js';
import { imageFrom, readPhoto } from './photo.js';

const $ = (id) => document.getElementById(id);
const MAX_CAST = 24;
const el = (tag, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/**
 * @param {{ store, uid: () => string, onChange: (cast) => void, speak?: (lines) => Promise<object>, readLook?: (image: string) => Promise<object> }} o
 *   readLook：Claude Flow 看圖片填外觀（ai.js 的 readLook），用來從圖片建立角色；沒登入時沒有
 *   speak：Claude Flow 的配音（ai.js 的 speak），用來試聽角色的聲音；沒登入時沒有
 */
export function initCreator({ store, uid, onChange, speak, readLook }) {
  const key = () => `animate-cast:${uid()}`;
  const list = () => store.get(key(), []);
  const S = { look: normalizeLook({}), name: '', editing: null, view: '3d', clip: 'Idle' };

  // ---------------------------------------------------------------- 表單
  const form = $('ccForm');
  const radios = (field, table, label = (v) => (Array.isArray(v) ? v[0] : v)) =>
    el('div', { className: 'seg', role: 'radiogroup' }, Object.entries(table).map(([k, v]) => {
      const b = el('button', { type: 'button', className: 'seg-opt', textContent: label(v) });
      b.dataset.field = field; b.dataset.value = k; b.setAttribute('role', 'radio');
      b.onclick = () => set({ [field]: k });
      return b;
    }));
  const swatches = (field, table) => {
    const box = el('div', { className: 'swatches' }, Object.entries(table).map(([name, c]) => {
      const b = el('button', { type: 'button', className: 'swatch', title: name, ariaLabel: name });
      b.style.background = c; b.dataset.field = field; b.dataset.value = c;
      b.onclick = () => set({ [field]: c });
      return b;
    }));
    const custom = el('input', { type: 'color', className: 'swatch-custom', title: '自訂顏色', ariaLabel: '自訂顏色' });
    custom.dataset.field = field;
    custom.oninput = () => set({ [field]: custom.value });
    box.append(custom);
    return box;
  };
  const colorPick = (field, label) => {
    const inp = el('input', { type: 'color' }); inp.dataset.field = field;
    inp.oninput = () => set({ [field]: inp.value });
    return el('label', { className: 'color-pick' }, [inp, el('span', { textContent: label })]);
  };
  const row = (label, ctl) => el('div', { className: 'cc-row' }, [el('span', { className: 'cc-label', textContent: label }), ctl]);
  const fieldset = (title, rows) => el('fieldset', { className: 'cc-group' }, [el('legend', { textContent: title }), ...rows]);

  // 服裝選單依性別列出（男生有西裝領帶，女生有洋裝、百褶裙、套裝窄裙），名稱也依性別換
  const outfitSel = el('select', { id: 'ccOutfit' });
  let outfitFor = '';
  const fillOutfits = (gender) => {
    if (outfitFor === gender) return;
    outfitFor = gender;
    outfitSel.replaceChildren(...outfitsFor(gender).map((k) => el('option', { value: k, textContent: outfitName(k, gender) })));
  };
  // 換服裝時，配色與材質改成那套衣服的原色（之後再自己改）
  outfitSel.onchange = () => { const o = OUTFITS[outfitSel.value]; set({ outfit: outfitSel.value, main: o[3][0], second: o[3][1], accent: o[3][2], fabric: o[4] }); };
  const fabricSel = el('select', { id: 'ccFabric' }, Object.entries(FABRICS).map(([k, f]) => el('option', { value: k, textContent: f[0] })));
  fabricSel.onchange = () => set({ fabric: fabricSel.value });
  // 配件：可以同時選好幾個（按一下戴上、再按一下拿掉）；「無」全部拿掉
  const accBox = el('div', { className: 'chips', id: 'ccAccessory', role: 'group', ariaLabel: '配件（可複選）' }, Object.entries(ACCESSORIES).map(([k, a]) => {
    const b = el('button', { type: 'button', className: 'chip' }, [a[0]]);
    b.dataset.acc = k;
    b.onclick = () => {
      const cur = S.look.accessories ?? [];
      // 後選的放最後：眼鏡和墨鏡同時選時留後選的
      set({ accessories: k === 'none' ? [] : cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] });
    };
    return b;
  }));
  // 配音：固定的聲音（Azure 台灣腔），沒選就依性別與年齡自動分配；試聽會用到一點配音額度
  const voiceSel = el('select', { id: 'ccVoice' }, [
    el('option', { value: '', textContent: '自動（依性別與年齡）' }),
    ...Object.entries(VOICE_PRESETS).map(([k, [name]]) => el('option', { value: k, textContent: name })),
  ]);
  voiceSel.onchange = () => set({ voice: voiceSel.value || null });
  const voiceTry = el('button', { type: 'button', className: 'btn small', textContent: '試聽' });
  const voiceMsg = el('span', { className: 'muted small' });
  voiceTry.onclick = async () => {
    if (!speak) { voiceMsg.textContent = '從 Claude Flow 登入後才能試聽'; return; }
    voiceTry.disabled = true; voiceMsg.textContent = '產生中…';
    try {
      const name = S.name || '我';
      const res = await speak([{ text: `你好，我是${name}，很高興認識你！`, speaker: name, voice: voiceOf(S.look) }]);
      if (!res?.available || !res.clips?.[0]) { voiceMsg.textContent = res?.reason ?? '試聽失敗'; return; }
      const c = res.clips[0], pcm = decodePcm(c.pcm), ac = new AudioContext(), b = ac.createBuffer(1, pcm.length, c.sampleRate);
      b.copyToChannel(pcm, 0);
      const src = ac.createBufferSource(); src.buffer = b; src.connect(ac.destination); src.start();
      src.onended = () => ac.close();
      voiceMsg.textContent = `${res.model ?? ''}${res.usage ? `（今天已用 ${res.usage.used}／${res.usage.limit} 字）` : ''}`;
    } catch (e) {
      console.error(e); voiceMsg.textContent = '試聽失敗';
    } finally { voiceTry.disabled = false; }
  };
  const paletteBox = el('div', { className: 'chips' }, Object.entries(PALETTES).map(([name, p]) => {
    const b = el('button', { type: 'button', className: 'chip palette' }, [
      el('span', { className: 'dots' }, p.map((c) => { const d = el('i'); d.style.background = c; return d; })), name]);
    b.onclick = () => set({ main: p[0], second: p[1], accent: p[2], shoes: p[3] });
    return b;
  }));

  form.replaceChildren(
    fieldset('基礎輪廓', [
      row('性別', radios('gender', GENDERS)),
      row('年齡', radios('age', AGES)),
      row('身高', radios('height', HEIGHTS)),
      row('體型', radios('build', BUILDS)),
      row('膚色', swatches('skin', SKIN_TONES)),
      row('髮型', radios('hair', HAIR_STYLES)),
      row('髮色', swatches('hairColor', HAIR_TONES)),
      row('鬍子', radios('beard', BEARDS)),
      row('瞳孔', swatches('eyes', EYE_TONES)),
      row('聲音', el('div', { className: 'voice-pick' }, [voiceSel, voiceTry, voiceMsg])),
    ]),
    fieldset('穿搭風格', [
      row('服裝', outfitSel),
      row('材質', fabricSel),
      row('圖案', radios('pattern', PATTERNS)),
      row('配件', accBox),
      row('配色偏好', paletteBox),
      row('細部配色', el('div', { className: 'color-picks' }, [colorPick('main', '主色'), colorPick('second', '輔色'), colorPick('accent', '點綴'), colorPick('shoes', '鞋子'), colorPick('patternColor', '圖案')])),
    ]),
  );

  function set(patch) {
    S.look = normalizeLook({ ...S.look, ...patch });
    sync();
  }
  function sync() {
    const L = S.look;
    for (const b of form.querySelectorAll('.seg-opt')) b.setAttribute('aria-checked', String(L[b.dataset.field] === b.dataset.value));
    for (const b of form.querySelectorAll('.swatch')) b.setAttribute('aria-pressed', String(L[b.dataset.field] === b.dataset.value));
    for (const i of form.querySelectorAll('input[type=color]')) i.value = L[i.dataset.field];
    fillOutfits(L.gender);
    outfitSel.value = L.outfit; fabricSel.value = L.fabric; voiceSel.value = L.voice ?? '';
    for (const b of accBox.children) b.setAttribute('aria-pressed', String(b.dataset.acc === 'none' ? !L.accessories.length : L.accessories.includes(b.dataset.acc)));
    $('ccSummary').textContent = describeLook(L) + `・${FABRICS[L.fabric][0]}`;
    draw();
  }

  // ---------------------------------------------------------------- 預覽
  const canvas = $('ccPreview');
  let P = null; // three.js 預覽：{ renderer, scene, camera, inst, yaw, drag }
  let lastSig = '', building = null;
  async function draw() {
    if (S.view === '2d') return draw2d();
    $('ccLoading').hidden = !!P?.inst;
    if (!(await load3d())) { $('ccLoading').textContent = '這個瀏覽器無法顯示 3D 預覽，改看 2D'; return; }
    const file = 'people/' + lookModel(S.look);
    const sig = JSON.stringify(S.look) + S.clip;
    if (sig === lastSig) return;
    lastSig = sig;
    const job = (building = (async () => {
      await want(file, S.look);
      if (job !== building) return; // 期間又改了設定
      setup3d();
      const inst = makeInstance({ file, look: S.look, order: 0 });
      inst.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      if (P.inst) P.scene.remove(P.inst.root);
      P.inst = inst;
      const ac = inst.actions[S.clip] ?? inst.actions.Idle;
      ac.enabled = true; ac.setEffectiveWeight(1);
      const h = 1.55 * S.look.hk;
      inst.root.scale.setScalar(h * inst.unit);
      inst.root.scale.x *= S.look.wk; inst.root.scale.z *= S.look.wk;
      P.scene.add(inst.root);
      $('ccLoading').hidden = true;
    })());
  }
  function setup3d() {
    if (P) return;
    const { THREE } = three();
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8a7a6a, 1.8));
    const sun = new THREE.DirectionalLight(0xffffff, 2.6);
    sun.position.set(2, 4, 3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0xbcd4ff, 1.2); rim.position.set(-3, 2, -3); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 48), new THREE.MeshStandardMaterial({ color: 0xe9dfcf, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    P = { THREE, renderer, scene, camera, inst: null, yaw: 0, drag: null, clock: new THREE.Clock() };
    canvas.onpointerdown = (e) => { P.drag = { x: e.clientX, yaw: P.yaw }; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = (e) => { if (P.drag) P.yaw = P.drag.yaw + (e.clientX - P.drag.x) * 0.012; };
    canvas.onpointerup = canvas.onpointercancel = () => { P.drag = null; };
    const loop = () => {
      requestAnimationFrame(loop);
      if (S.view !== '3d' || !$('castView') || $('castView').hidden) return;
      const dt = P.clock.getDelta();
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * renderer.getPixelRatio())) renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      const H = 1.55 * S.look.hk;
      camera.position.set(0, H * 0.62, 3.9); camera.lookAt(0, H * 0.48, 0);
      if (!P.drag) P.yaw += dt * 0.25;
      if (P.inst) { P.inst.mixer.update(dt); shapeBody(P.inst, S.look.gender); fixShoes(P.inst); P.inst.root.rotation.y = P.yaw; }
      renderer.render(scene, camera);
    };
    loop();
  }
  // 2D：用 Q 版小鎮風畫一格站著的樣子（眼睛睜開，看得到瞳色）
  function draw2d() {
    const c2 = $('ccPreview2d'), ctx = c2.getContext('2d');
    const { script } = normalizeScript({ duration: 5, scene: 'park', time: 'day', characters: [{ id: 'me', name: S.name || '角色', look: S.look, x: 50 }], actions: [{ t: 0, who: 'me', do: 'idle', dur: 4 }], camera: [{ t: 0, shot: 'medium', on: 'me' }] });
    const m = compile(script);
    renderFrame(ctx, m, cozy, 0.6);
  }
  for (const b of document.querySelectorAll('#ccView .seg-opt')) b.onclick = () => {
    S.view = b.dataset.value;
    for (const x of document.querySelectorAll('#ccView .seg-opt')) x.setAttribute('aria-checked', String(x === b));
    canvas.hidden = S.view !== '3d'; $('ccPreview2d').hidden = S.view !== '2d'; $('ccClips').hidden = S.view !== '3d';
    lastSig = ''; draw();
  };
  for (const b of document.querySelectorAll('#ccClips .chip')) b.onclick = () => {
    S.clip = b.dataset.clip;
    for (const x of document.querySelectorAll('#ccClips .chip')) x.setAttribute('aria-pressed', String(x === b));
    lastSig = ''; draw();
  };

  // ---------------------------------------------------------------- 從圖片建立
  let photoJob = 0; // 分析到一半又換圖、按「新角色」時，舊的結果不套用
  function photoNote(text, kind = '') { const n = $('ccPhotoMsg'); n.hidden = !text; n.textContent = text; n.className = `alert ${kind}`; }
  function clearPhoto() { photoJob++; $('ccPhotoBtn').disabled = false; $('ccRef').hidden = true; $('ccRefImg').removeAttribute('src'); photoNote(''); }
  async function fromPhoto(file) {
    const job = ++photoJob;
    $('ccPhotoBtn').disabled = true; photoNote('讀取圖片中…');
    try {
      const image = await readPhoto(file);
      if (job !== photoJob) return;
      $('ccRefImg').src = image; $('ccRef').hidden = false;
      photoNote('AI 正在看圖片，大約需要 10 秒…');
      const res = await readLook?.(image) ?? { available: false, reason: '從 Claude Flow 登入後才能從圖片建立角色。' };
      if (job !== photoJob) return;
      if (!res.available || !res.look) { photoNote(res.reason ?? '圖片分析失敗，請再試一次。', 'error'); return; }
      // 和「隨機」一樣當成新角色，不覆蓋正在編輯的那位（名字也清掉，免得和原本的重複）
      if (S.editing) { S.editing = null; S.name = ''; $('ccName').value = ''; }
      $('ccSave').textContent = '儲存角色'; note('');
      S.look = normalizeLook(res.look);
      if (P) P.yaw = -0.5; // 轉回正面，方便和參考圖對照
      sync();
      if (canvas.parentElement.getBoundingClientRect().top < 0) window.scrollTo({ top: 0, behavior: 'smooth' }); // 手機上預覽在表單上面
      photoNote(`已模擬成角色：${describeLook(S.look)}。${res.note ? `${res.note.replace(/[。\s]*$/, '')}。` : ''}可以和參考圖對照，用下面的欄位微調，取好名字再儲存。`, 'ok');
    } catch (e) {
      console.error(e);
      if (job === photoJob) photoNote(e.message || '圖片讀取失敗，請換一張。', 'error');
    } finally { if (job === photoJob) $('ccPhotoBtn').disabled = false; }
  }
  $('ccPhotoBtn').onclick = () => $('ccPhotoFile').click();
  $('ccPhotoFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) fromPhoto(f); }; // 清掉才能重選同一張
  $('ccRefClose').onclick = () => { $('ccRef').hidden = true; };
  // 拖放到整個角色建立頁都可以，不用對準
  const view = $('castView'), hot = (on) => $('ccPhoto').classList.toggle('drop', on);
  view.addEventListener('dragover', (e) => { if (![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); hot(true); });
  view.addEventListener('dragleave', (e) => { if (!view.contains(e.relatedTarget)) hot(false); });
  view.addEventListener('drop', (e) => {
    if (![...e.dataTransfer.types].includes('Files')) return;
    e.preventDefault(); hot(false);
    const f = imageFrom(e.dataTransfer);
    if (f) fromPhoto(f); else photoNote('這不是圖片檔，請選 JPG、PNG 或 WebP。', 'error');
  });
  window.addEventListener('paste', (e) => { const f = !view.hidden && imageFrom(e.clipboardData); if (f) { e.preventDefault(); fromPhoto(f); } });

  // ---------------------------------------------------------------- 儲存與班底
  $('ccName').oninput = () => { S.name = $('ccName').value.trim(); if (S.view === '2d') draw2d(); };
  $('ccSave').onclick = () => {
    const name = $('ccName').value.trim().slice(0, 12);
    if (!name) { note('先幫角色取個名字。', 'error'); $('ccName').focus(); return; }
    const all = list();
    if (all.some((c) => c.name === name && c.id !== S.editing)) { note(`班底裡已經有「${name}」了，換個名字吧。`, 'error'); return; }
    if (!S.editing && all.length >= MAX_CAST) { note(`班底最多 ${MAX_CAST} 位，先刪掉一些。`, 'error'); return; }
    const id = S.editing ?? `cast${Date.now().toString(36)}`;
    const entry = { id, name, look: S.look, at: Date.now() };
    const next = S.editing ? all.map((c) => (c.id === id ? entry : c)) : [entry, ...all];
    store.set(key(), next);
    note(S.editing ? `已更新「${name}」。` : `「${name}」加入演員班底了。生成動畫時，在故事欄下方點選就能讓這位角色上場。`, 'ok');
    S.editing = id; $('ccSave').textContent = '更新角色';
    renderList();
  };
  $('ccNew').onclick = () => { clearPhoto(); reset(); };
  $('ccRandom').onclick = () => {
    clearPhoto();
    const r = (o) => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; };
    const rv = (o) => o[r(o)];
    const gender = r(GENDERS), age = r(AGES), outs = outfitsFor(gender), outfit = outs[Math.floor(Math.random() * outs.length)];
    const pal = Math.random() < 0.5 ? rv(PALETTES) : OUTFITS[outfit][3];
    // 髮型：三分頭只抽給男生、單馬尾只抽給女生（手動選不限）
    const hairs = Object.keys(HAIR_STYLES).filter((h) => gender === 'female' ? !['buzz', 'sidepart', 'fringe', 'bowl', 'slick', 'curlytop', 'mohawk'].includes(h) : !['ponytail', 'twintails', 'braid', 'braids'].includes(h));
    // 隨機一律當成新角色，不覆蓋正在編輯的那位
    S.editing = null; $('ccSave').textContent = '儲存角色'; note('');
    S.look = normalizeLook({ gender, age, height: r(HEIGHTS), build: r(BUILDS), skin: rv(SKIN_TONES), beard: gender === 'male' && ['adult', 'elder'].includes(age) && Math.random() < 0.4 ? r(BEARDS) : 'none', pattern: Math.random() < 0.4 ? r(PATTERNS) : 'none', hair: hairs[Math.floor(Math.random() * hairs.length)], hairColor: rv(HAIR_TONES), eyes: rv(EYE_TONES), outfit, main: pal[0], second: pal[1], accent: pal[2], shoes: pal[3], accessories: Object.keys(ACCESSORIES).filter((k) => k !== 'none' && Math.random() < 0.12) });
    sync();
  };
  function reset() {
    S.editing = null; S.name = ''; S.look = normalizeLook({});
    $('ccName').value = ''; $('ccSave').textContent = '儲存角色'; note('');
    sync();
  }
  function note(text, kind = '') { const n = $('ccMsg'); n.hidden = !text; n.textContent = text; n.className = `alert ${kind}`; }
  function renderList() {
    const all = list();
    $('ccCount').textContent = `${all.length} / ${MAX_CAST}`;
    $('ccList').replaceChildren(...all.map((c) => {
      const L = normalizeLook(c.look);
      const dots = el('span', { className: 'dots' }, [L.skin, L.hairColor, L.main, L.second, L.accent].map((col) => { const d = el('i'); d.style.background = col; return d; }));
      const open = el('button', { type: 'button', className: 'open' }, [el('strong', { textContent: c.name }), el('span', { className: 'muted small', textContent: describeLook(L) }), dots]);
      open.onclick = () => { clearPhoto(); S.editing = c.id; S.name = c.name; S.look = L; $('ccName').value = c.name; $('ccSave').textContent = '更新角色'; note(''); sync(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
      const del = el('button', { type: 'button', className: 'btn ghost small', textContent: '刪除', ariaLabel: `刪除${c.name}` });
      del.onclick = () => {
        if (!confirm(`確定刪除「${c.name}」？`)) return;
        store.set(key(), list().filter((x) => x.id !== c.id));
        if (S.editing === c.id) reset();
        renderList();
      };
      return el('li', {}, [open, del]);
    }));
    onChange?.(all);
  }

  reset();
  renderList();
  return { refresh: renderList, show: () => { lastSig = ''; draw(); } };
}

/** 生成前：把選上場的演員寫進提示詞（讓 AI 用他們的名字） */
export function castPrompt(members) {
  if (!members.length) return '';
  return `\n登場角色（名字請照用）：${members.map((m) => `${m.name}（${describeLook(normalizeLook(m.look))}）`).join('、')}`;
}

/** 生成後：劇本裡的角色依名字對上演員，換成演員的外觀；名字對不上的演員依序頂替沒對上的人物 */
export function castScript(raw, members) {
  if (!members.length || !raw || !Array.isArray(raw.characters)) return raw;
  const chars = raw.characters;
  const free = new Set(chars.keys());
  const left = [];
  for (const m of members) {
    const i = chars.findIndex((c, j) => free.has(j) && (c?.name === m.name || String(c?.name ?? '').includes(m.name)));
    if (i >= 0) { free.delete(i); put(chars[i], m); } else left.push(m);
  }
  const isPerson = (c) => !c?.kind || /person|人|男|女|孩|boy|girl|man|woman|kid|child/i.test(String(c.kind));
  for (const m of left) {
    const i = [...free].find((j) => isPerson(chars[j]));
    if (i === undefined) break;
    free.delete(i);
    const old = String(chars[i].name ?? '');
    put(chars[i], m);
    if (!old || old === m.name) continue;
    // 動作、鏡頭、特效、道具用名字指到這個角色的，以及台詞裡提到原本名字的，一起換
    const swap = (o, k) => { if (o && o[k] === old) o[k] = m.name; };
    for (const a of raw.actions ?? []) { for (const k of ['who', 'target', 'to']) swap(a, k); if (typeof a?.text === 'string') a.text = a.text.split(old).join(m.name); }
    for (const c of raw.camera ?? []) swap(c, 'on');
    for (const e of raw.effects ?? []) swap(e, 'at');
    for (const p of raw.props ?? []) swap(p, 'holder');
    for (const c of raw.captions ?? []) if (typeof c?.text === 'string') c.text = c.text.split(old).join(m.name);
  }
  return raw;
  function put(c, m) { c.name = m.name; c.kind = 'person'; c.look = m.look; c.castId = m.id; delete c.species; delete c.voice; }
}
