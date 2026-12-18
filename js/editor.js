// 劇本編輯器：動作一列一列改（時間、角色、動作、對象、道具、位置、台詞、秒數），也可以直接改 JSON。
// 編輯的是「原本寫的劇本」（AI 或使用者寫的），不是整理過的；系統自動補的動作（gen）只在勾選時淡淡地列出來看。
import { ACTIONS, ACTION_ALIASES, PROPS } from './engine/script.js';

const short = (desc) => desc.split(/[（(]/)[0].split('、')[0];
/** 下拉選單的動作（不含船長自動用的 tow） */
const ACTION_OPTS = Object.entries(ACTIONS).filter(([k]) => k !== 'tow').map(([k, v]) => [k, short(v[0])]);
const keyOf = (v) => {
  const s = String(v ?? '').trim().toLowerCase();
  return ACTIONS[s] ? s : ACTION_ALIASES[s] ?? null;
};
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const opt = (value, label, sel) => el('option', { value, textContent: label, selected: sel });
/** 動作會用到哪些欄位（看 ACTIONS 的說明寫了什麼） */
function fieldsOf(key) {
  const d = ACTIONS[key]?.[0] ?? '';
  return { target: /target|對象|填人/.test(d), prop: /prop/.test(d), to: !!ACTIONS[key]?.[2] || /寫 to/.test(d), text: true }; // 每個動作都可以帶台詞（做動作時說的話）
}
/** JSON.parse 的錯誤訊息 → 第幾行、第幾個字 */
export function jsonErrorAt(text, e) {
  const m = String(e?.message ?? '');
  let pos = null;
  const p = m.match(/position (\d+)/), lc = m.match(/line (\d+) column (\d+)/);
  if (p) pos = Number(p[1]);
  else if (lc) { const lines = text.split('\n'); pos = lines.slice(0, Number(lc[1]) - 1).reduce((s, l) => s + l.length + 1, 0) + Number(lc[2]) - 1; }
  else if (/end of (JSON|data)|Unexpected end/i.test(m)) pos = text.length;
  // 這版瀏覽器的訊息沒有位置：找常見的錯（最後一項多了逗號、兩項之間少了逗號、單引號）
  if (pos === null) {
    const r = [/,\s*[\]}]/, /["}\]\d]\s*\n\s*["{[]/, /'/].map((re) => text.search(re)).filter((i) => i >= 0);
    if (r.length) pos = Math.min(...r) + 1;
  }
  if (pos === null) return { pos: null, line: null, msg: '格式有誤，請檢查逗號、引號和括號是否成對' };
  const line = text.slice(0, pos).split('\n').length;
  return { pos, line, msg: `第 ${line} 行附近格式有誤（常見原因：少了逗號或引號、最後一項多了逗號、括號沒有成對）` };
}

/**
 * @param {{ apply: (src: object) => void, seek: (t: number) => void, now: () => number }} io
 */
export function createEditor(io) {
  const $ = (id) => document.getElementById(id);
  const list = $('edList'), dirtyMsg = $('edMsg');
  let src = null, script = null, rows = [], focus = -1, dirty = false;

  // 復原、重做：每次修改前的劇本（JSON 字串）。cur 是目前的樣子，snapshot 是上次套用的樣子
  const undo = [], redo = [], MAX_UNDO = 100;
  let cur = null;
  const syncUndo = () => {
    $('edUndo').disabled = !undo.length;
    $('edRedo').disabled = !redo.length;
  };
  const flag = (d) => {
    dirty = d;
    $('edApply').disabled = !d;
    dirtyMsg.textContent = d ? '有修改還沒套用' : '';
    dirtyMsg.classList.toggle('warn', d);
  };
  /** 改了劇本之後呼叫：和改之前不一樣就記一步（給復原用） */
  const setDirty = (d) => {
    if (d && src) {
      const now = JSON.stringify(src);
      if (now !== cur) { undo.push(cur); if (undo.length > MAX_UNDO) undo.shift(); redo.length = 0; cur = now; }
      d = now !== snapshot;
    }
    flag(d);
    syncUndo();
  };
  /** 復原（dir = -1）或重做（dir = 1） */
  function step(dir) {
    const from = dir < 0 ? undo : redo, to = dir < 0 ? redo : undo;
    if (!from.length) return;
    to.push(cur);
    cur = from.pop();
    src = JSON.parse(cur);
    $('edDur').value = String(src.duration ?? script.duration);
    focus = -1;
    flag(cur !== snapshot);
    syncUndo();
    render();
    dirtyMsg.textContent = `${dir < 0 ? '已復原上一步' : '已重做'}${cur !== snapshot ? '，按「套用」更新動畫' : ''}`;
  }

  function people() { return (script?.characters ?? []).filter((c) => !c.extra); }
  function propsList() { return script?.props ?? []; }
  const nameOf = (id) => people().find((c) => c.id === id)?.name ?? id;
  const propLabel = (p) => `${short(PROPS[p.kind] ?? p.kind)}（${p.id}）`;

  /** 角色、對象下拉：原本寫的不是 id（例如寫名字）也保留 */
  function whoSelect(value, { blank = false } = {}) {
    const s = el('select');
    if (blank) s.append(opt('', '（無）', !value));
    let found = !value;
    for (const c of people()) { const sel = c.id === value || (!found && c.name === value); if (sel) found = true; s.append(opt(c.id, c.name, sel)); }
    if (!found) s.append(opt(String(value), String(value), true));
    return s;
  }
  function propSelect(value) {
    const s = el('select');
    s.append(opt('', '（無）', !value));
    let found = !value;
    for (const p of propsList()) { const sel = p.id === value || (!found && p.kind === value); if (sel) found = true; s.append(opt(p.id, propLabel(p), sel)); }
    if (!found) s.append(opt(String(value), String(value), true));
    return s;
  }
  function doSelect(value) {
    const s = el('select');
    const k = keyOf(value);
    // 寫的是別名（灌籃、運球過人…）：保留原文，它帶著額外的意思
    if (value && !ACTIONS[String(value).toLowerCase()]) s.append(opt(String(value), k ? `${value}（${short(ACTIONS[k][0])}）` : `${value}（不認得）`, true));
    for (const [key, label] of ACTION_OPTS) s.append(opt(key, label, key === String(value).toLowerCase()));
    return s;
  }
  const num = (v, step, min) => el('input', { type: 'number', step, min, value: v ?? '', inputMode: 'decimal' });

  function field(label, input, cls = '') { return el('label', { className: `ed-f ${cls}` }, el('span', { textContent: label }), input); }

  function rowEl(a, i) {
    const k = keyOf(a.do) ?? 'idle', need = fieldsOf(k);
    const row = el('div', { className: 'ed-row' });
    row.dataset.i = i;
    const jump = el('button', { type: 'button', className: 'ed-jump', title: '跳到這個時間', textContent: '▶' });
    jump.onclick = () => io.seek(Number(a.t) || 0);
    const t = num(a.t, 0.1, 0); t.className = 'ed-t'; t.title = '開始時間（秒）';
    t.onchange = () => { a.t = Math.max(0, Number(t.value) || 0); setDirty(true); };
    const who = whoSelect(a.who); who.title = '誰';
    who.onchange = () => { a.who = who.value; setDirty(true); };
    const doS = doSelect(a.do); doS.title = '動作';
    doS.onchange = () => { a.do = doS.value; setDirty(true); render(); };
    const del = el('button', { type: 'button', className: 'ed-del', title: '刪除這個動作', textContent: '✕' });
    del.onclick = () => { src.actions.splice(src.actions.indexOf(a), 1); setDirty(true); render(); };
    // 複製：一樣的動作接在這個動作做完之後（片長不夠就放在同一個時間）
    const copy = el('button', { type: 'button', className: 'ed-copy', title: '複製這個動作（接在它後面）', textContent: '⧉' });
    copy.onclick = () => {
      const len = Number(a.dur) || ACTIONS[k][1], end = +((Number(a.t) || 0) + len).toFixed(1);
      const dupe = { ...structuredClone(a), t: end + 0.3 <= (Number(src.duration) || script.duration) ? end : Number(a.t) || 0 };
      src.actions.splice(src.actions.indexOf(a) + 1, 0, dupe);
      focus = src.actions.indexOf(dupe);
      setDirty(true); render();
      const r = list.querySelector(`.ed-row[data-i="${focus}"]`);
      r?.scrollIntoView({ block: 'nearest' }); r?.querySelector('.ed-t')?.focus();
      dirtyMsg.textContent = `已複製到 ${dupe.t} 秒，有修改還沒套用`;
    };
    // 拖曳換順序（手機用手指按住 ⠿ 拖；鍵盤在 ⠿ 上按 ↑↓）
    const grip = el('button', { type: 'button', className: 'ed-drag', title: '按住拖曳調整順序（或按 ↑↓）', textContent: '⠿' });
    grip.setAttribute('aria-label', '調整順序');
    grip.addEventListener('pointerdown', (e) => startDrag(e, row, a));
    grip.onkeydown = (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      if (reorder(a, order().indexOf(a) + (e.key === 'ArrowUp' ? -1 : 1))) list.querySelector(`.ed-row[data-i="${src.actions.indexOf(a)}"] .ed-drag`)?.focus();
    };
    const head = el('div', { className: 'ed-head' }, grip, jump, t, who, doS, copy, del);

    const more = el('div', { className: 'ed-more' });
    const dur = num(a.dur, 0.1, 0.3); dur.placeholder = String(ACTIONS[k][1]); dur.title = '持續秒數（空白用預設）';
    dur.onchange = () => { if (dur.value === '') delete a.dur; else a.dur = Math.max(0.3, Number(dur.value) || ACTIONS[k][1]); setDirty(true); };
    more.append(field('秒數', dur, 'ed-num'));
    if (need.target || a.target != null) {
      let inp;
      if (Array.isArray(a.target)) {
        inp = el('input', { type: 'text', value: a.target.join(','), placeholder: 'a,b' });
        inp.onchange = () => { const v = inp.value.split(/[,，、]/).map((x) => x.trim()).filter(Boolean); if (v.length) a.target = v; else delete a.target; setDirty(true); };
      } else {
        inp = whoSelect(a.target, { blank: true });
        inp.onchange = () => { if (inp.value) a.target = inp.value; else delete a.target; setDirty(true); };
      }
      more.append(field('對象', inp));
    }
    if (need.prop || a.prop != null) {
      const p = propSelect(a.prop);
      p.onchange = () => { if (p.value) a.prop = p.value; else delete a.prop; setDirty(true); };
      more.append(field('道具', p));
    }
    if (need.to || a.to != null) {
      const to = el('input', { type: 'text', value: a.to ?? '', placeholder: '0–100 或對象', title: '走到哪裡：0（最左）～100（最右），或填人、道具的 id' });
      to.setAttribute('list', 'edTargets');
      to.onchange = () => { const v = to.value.trim(); if (!v) delete a.to; else a.to = /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v; setDirty(true); };
      more.append(field('到', to, 'ed-to'));
    }
    if (need.text || a.text != null) {
      const tx = el('input', { type: 'text', value: a.text ?? '', maxLength: 40, placeholder: k === 'talk' ? '要說的話' : '做這個動作時說的話（可以空白）' });
      tx.onchange = () => { if (tx.value.trim()) a.text = tx.value.trim(); else delete a.text; setDirty(true); };
      more.append(field('台詞', tx, 'ed-text'));
    }
    row.append(head, more);
    // 正在改的那一列：下面顯示這個動作的說明（會用到哪些欄位、怎麼寫）
    const hint = () => el('p', { className: 'ed-hint', textContent: ACTIONS[k][0] === short(ACTIONS[k][0]) ? `${ACTIONS[k][0]}（${k}）` : ACTIONS[k][0] });
    if (i === focus) row.append(hint());
    row.addEventListener('focusin', () => {
      if (focus === i && row.querySelector('.ed-hint')) return;
      focus = i;
      for (const x of list.querySelectorAll('.ed-hint')) x.remove();
      row.append(hint());
    });
    return row;
  }

  /** 可以改的動作，照畫面上的順序（時間一樣的照原本先後） */
  const order = () => src.actions.map((a, i) => [a, i]).sort((p, q) => (Number(p[0].t) || 0) - (Number(q[0].t) || 0) || p[1] - q[1]).map((x) => x[0]);
  /**
   * 把動作 a 移到第 q 個。時間點不動，動作照新的順序填進去：
   * 例如 1 秒 A、3 秒 B、5 秒 C，把 C 拖到最前面 → 1 秒 C、3 秒 A、5 秒 B
   */
  function reorder(a, q) {
    const ord = order(), p = ord.indexOf(a);
    if (p < 0 || q < 0 || q >= ord.length || q === p) return false;
    const times = ord.map((x) => Number(x.t) || 0);
    ord.splice(p, 1); ord.splice(q, 0, a);
    ord.forEach((x, i) => { x.t = times[i]; });
    src.actions = ord;
    focus = q;
    setDirty(true); render();
    list.querySelector(`.ed-row[data-i="${q}"]`)?.scrollIntoView({ block: 'nearest' });
    dirtyMsg.textContent = `已移到第 ${q + 1} 個（${a.t} 秒），有修改還沒套用`;
    return true;
  }
  function startDrag(e, row, a) {
    if (e.button !== 0) return;
    e.preventDefault();
    const grip = e.currentTarget;
    grip.setPointerCapture?.(e.pointerId);
    const ed = [...list.querySelectorAll('.ed-row:not(.gen)')], others = ed.filter((r) => r !== row);
    const p = ed.indexOf(row), y0 = e.clientY, s0 = list.scrollTop;
    let q = p, y = y0, moved = false;
    row.classList.add('dragging');
    const place = () => {
      row.style.transform = `translateY(${y - y0 + list.scrollTop - s0}px)`;
      q = others.filter((r) => { const b = r.getBoundingClientRect(); return y > b.top + b.height / 2; }).length;
      for (const r of others) r.classList.remove('drop-before', 'drop-after');
      if (q === p) return;
      if (q < others.length) others[q].classList.add('drop-before'); else others.at(-1)?.classList.add('drop-after');
    };
    // 拖到清單上下邊緣：自動捲動
    const tick = setInterval(() => {
      const b = list.getBoundingClientRect();
      const d = y < b.top + 36 ? -10 : y > b.bottom - 36 ? 10 : 0;
      if (d && moved) { list.scrollTop += d; place(); }
    }, 30);
    const mv = (ev) => { y = ev.clientY; if (Math.abs(y - y0) > 3) moved = true; if (moved) place(); };
    const end = (ev) => {
      clearInterval(tick);
      grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end);
      row.classList.remove('dragging'); row.style.transform = '';
      for (const r of others) r.classList.remove('drop-before', 'drop-after');
      if (ev.type === 'pointerup' && moved && q !== p) reorder(a, q);
    };
    grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
  }

  /** 系統自動補的動作：淡淡地列出來，不能改 */
  function genEl(a) {
    const k = a.do, extra = a.target ? ` → ${nameOf(a.target)}` : typeof a.to === 'number' ? ` → ${Math.round(a.to)}` : '';
    const row = el('div', { className: 'ed-row gen', title: '系統自動補的動作（套用時會依劇本重新產生）' });
    const jump = el('button', { type: 'button', className: 'ed-jump', title: '跳到這個時間', textContent: '▶' });
    jump.onclick = () => io.seek(a.t);
    row.append(el('div', { className: 'ed-head' }, el('span'), jump, el('span', { className: 'ed-gen', textContent: `${a.t.toFixed(1)}　${nameOf(a.who)}　${short(ACTIONS[k]?.[0] ?? k)}${extra}　（自動）` })));
    row.dataset.t0 = a.t; row.dataset.t1 = a.t + a.dur; row.dataset.who = a.who;
    return row;
  }

  function render() {
    if (!src) return;
    const showGen = $('edGen').checked;
    const items = src.actions.map((a, i) => ({ a, i, t: Number(a.t) || 0 }));
    if (showGen) for (const a of script.actions.filter((x) => x.gen)) items.push({ a, gen: true, t: a.t });
    items.sort((p, q) => p.t - q.t || (p.gen ? 1 : 0) - (q.gen ? 1 : 0));
    rows = items.map((x) => {
      const r = x.gen ? genEl(x.a) : rowEl(x.a, x.i);
      if (!x.gen) { const n = script.actions.find((b) => !b.gen && Math.abs(b.t - x.t) < 0.05 && (b.who === x.a.who || nameOf(b.who) === x.a.who)); r.dataset.t0 = x.t; r.dataset.t1 = x.t + (Number(x.a.dur) || n?.dur || ACTIONS[keyOf(x.a.do) ?? 'idle'][1]); }
      return r;
    });
    list.replaceChildren(...rows);
    if (!src.actions.length) list.append(el('p', { className: 'muted small', textContent: '還沒有動作，按「＋ 加動作」新增。' }));
    $('edCount').textContent = `${src.actions.length} 個動作${script.actions.some((a) => a.gen) ? `，系統另外補了 ${script.actions.filter((a) => a.gen).length} 個` : ''}`;
    const dl = $('edTargets');
    dl.replaceChildren(...people().map((c) => opt(c.id, c.name)), ...propsList().map((p) => opt(p.id, propLabel(p))));
    mark(io.now(), true);
  }

  let lastT = -1;
  /** 播放到的時間：正在做的動作標亮 */
  function mark(t, force = false) {
    if (!force && (Math.abs(t - lastT) < 0.05 || !$('edBox').open)) return;
    lastT = t;
    for (const r of rows) r.classList.toggle('now', t >= Number(r.dataset.t0) && t < Number(r.dataset.t1));
  }

  $('edGen').onchange = render;
  $('edAdd').onclick = () => {
    const t = +io.now().toFixed(1);
    // 新動作預設給目前時間沒在做事的角色
    const busy = new Set(script.actions.filter((a) => a.t <= t && a.t + a.dur > t).map((a) => a.who));
    const who = people().find((c) => !busy.has(c.id))?.id ?? people()[0]?.id;
    if (!who) return;
    src.actions.push({ t, who, do: 'talk', text: '' });
    focus = src.actions.length - 1;
    setDirty(true); render();
    list.querySelector(`.ed-row[data-i="${focus}"] select`)?.focus();
  };
  $('edDur').onchange = () => { const v = Number($('edDur').value); if (v > 0) { src.duration = v; setDirty(true); } };
  $('edApply').onclick = () => {
    const acts = src.actions.filter((a) => a.do !== 'talk' || (a.text ?? '').trim());
    const dropped = src.actions.length - acts.length;
    src.actions = acts.sort((p, q) => (Number(p.t) || 0) - (Number(q.t) || 0));
    cur = JSON.stringify(src); // 排序、拿掉空台詞算在同一步
    flag(false);
    io.apply(src);
    if (dropped) dirtyMsg.textContent = `已套用（${dropped} 個沒有台詞的說話動作省略）`;
    else dirtyMsg.textContent = '已套用';
  };
  // 還原到上次套用的樣子（也是一步，可以再復原回來）
  $('edReset').onclick = () => { if (snapshot && snapshot !== cur) { src = JSON.parse(snapshot); $('edDur').value = String(src.duration ?? script.duration); focus = -1; setDirty(true); render(); } };
  $('edUndo').onclick = () => step(-1);
  $('edRedo').onclick = () => step(1);
  // 鍵盤：Ctrl／⌘+Z 復原，Ctrl／⌘+Shift+Z 或 Ctrl+Y 重做（在文字框裡打字時照瀏覽器原本的復原）
  document.addEventListener('keydown', (e) => {
    if (!$('edBox').open || !(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k !== 'z' && k !== 'y') return;
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'TEXTAREA' || (ae.tagName === 'INPUT' && !['checkbox', 'button'].includes(ae.type)))) return;
    if (ae && ae !== document.body && !$('edBox').contains(ae)) return;
    e.preventDefault();
    step(k === 'y' || e.shiftKey ? 1 : -1);
  });

  let snapshot = null;
  /** 換一份劇本：src 是原本寫的（會被編輯），sc 是整理過的（拿角色、道具清單和系統補的動作） */
  // keep：同一部作品套用修改後重新載入，保留復原紀錄（直接改 JSON 套用的也記一步）；換作品就清掉
  function load(s, sc, { keep = false } = {}) {
    const json = JSON.stringify(s);
    if (keep && cur !== null) { if (json !== cur) { undo.push(cur); if (undo.length > MAX_UNDO) undo.shift(); redo.length = 0; } }
    else { undo.length = 0; redo.length = 0; }
    src = s; script = sc; focus = -1;
    snapshot = cur = json;
    $('edDur').value = String(sc.duration);
    flag(false);
    syncUndo();
    render();
  }

  return { load, mark, isDirty: () => dirty };
}
