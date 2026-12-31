// 自動導演：依劇本的動作決定每個鏡頭拍誰、怎麼拍（全景、中景、特寫、過肩、跟拍、雙人、低角度），
// 再算出每個時間點攝影機的位置、看的點、焦距與景深。全部只看劇本與時間，同一份劇本每次結果都一樣。
// 單位是公尺；角色沿 x 軸站，攝影機永遠在 z > 0 那一側（觀眾這邊）。
import { EZ, RNG, clamp, lerp, seg } from '../core.js';

/** 依劇本排出鏡頭清單 [{ t0, t1, type, on, with, side }] */
export function planShots(model) {
  const s = model.script, D = model.duration, R = RNG('director', s.title, s.scene);
  const acts = s.actions;
  const chars = s.characters.map((c) => c.id);
  const user = s.camera.filter((c) => c.t > 0 || c.shot !== 'wide' || c.on);
  const shots = [];
  // 劇本自己寫了三個以上鏡頭：照它拍，只把類型換成 3D 的拍法
  if (s.camera.length >= 3 && user.length >= 2) {
    s.camera.forEach((c, i) => {
      const t1 = s.camera[i + 1]?.t ?? D;
      const busy = c.on && acts.find((a) => a.who === c.on && a.t < t1 && a.t + a.dur > c.t);
      const type = c.shot === 'wide' ? (i === 0 ? 'establish' : 'wide') : c.shot === 'close' ? 'close' : busy && MOVES.has(busy.do) ? 'track' : 'medium';
      shots.push({ t0: c.t, t1, type, on: c.on, side: R.pick([-1, 1]) });
    });
    return finish(withMentions(shots, model, R), D);
  }
  // 自動分鏡：第一個鏡頭是開場全景，之後在「有事發生」的時間點切換
  const open = Math.min(D * 0.3, clamp((acts[0]?.t ?? 0) + 1.2, 1.8, 3));
  shots.push({ t0: 0, t1: open, type: 'establish', on: null, side: R.pick([-1, 1]) });
  let t = open;
  const end = D > 6 ? D - 1.8 : D;
  let last = 'establish', lastOn = null;
  while (t < end - 0.6) {
    // 這段時間最重要的動作：說話、互動、移動優先
    // 還在畫面外的角色（等著登場、在畫面外吼叫）不當主角；從畫面外追進來的，被追的人在畫面裡就可以（鏡頭先拍人，追的進來後一起拍）
    const inView = (id, tt) => { const x = model.placeAt?.(id, tt)?.x; return x == null || (x > 0 && x < 1920); };
    // 籃球比賽自動補的無球動作（amb）、快攻時從後面追的人（fbChase）不當主角，鏡頭跟著球
    const near0 = acts.filter((a) => a.t + a.dur > t + 0.2 && a.t < t + 2.2), real = near0.filter((a) => !a.amb && !a.fbChase);
    const near = (real.length ? real : near0)
      .filter((a) => inView(a.who, Math.max(a.t, t)) || (a.do === 'chase' && a.target && inView(a.target, Math.max(a.t, t))));
    const score = (a) => (a.do === 'chase' ? 5.5 : a.do === 'talk' ? 5 : a.do === 'photo' ? 4.6 : INTERACT.has(a.do) ? 4.5 : MOVES.has(a.do) ? 3 : BIG.has(a.do) ? 3.5 : a.do === 'idle' || a.do === 'look' ? 0 : 2) - Math.max(0, a.t - t) * 0.8;
    const main = near.sort((a, b) => score(b) - score(a))[0];
    // 籃球比賽（有籃框、三個人以上在打）：全景才看得到防守和跑位，只有說話時拍近
    const court = s.props.some((p) => p.kind === 'hoop') && new Set(acts.filter((a) => HOOPS.has(a.do) && a.t < t + 2 && a.t + a.dur > t - 1).map((a) => a.who)).size >= 3;
    let type = 'wide', on = null, other = null;
    if (main) {
      on = main.who;
      other = main.target ?? (typeof main.to === 'string' && chars.includes(main.to) ? main.to : null);
      // 拍照：全景，拍照的人和被拍的人都要在畫面裡（兩邊離很遠）
      // 投籃：全景，投籃的人和籃框都要在畫面裡
      if (main.do === 'photo' || main.do === 'shoot' || main.do === 'rebound' || main.do === 'block' || main.do === 'steal' || main.do === 'swing' || main.do === 'slide' || main.do === 'seesaw' || main.do === 'dome' || main.do === 'springer' || main.do === 'sandbox' || main.do === 'pushswing' || main.do === 'screen' || (court && main.do !== 'talk')) { type = 'wide'; on = null; other = null; }
      // 放風箏：拉遠、稍微往上拍，放風箏的人和天上的風箏都在畫面裡
      else if (main.do === 'flykite') { type = 'kite'; other = null; }
      else if (main.do === 'talk') {
        const listener = other ?? nearest(model, main.who, main.t);
        type = listener && last !== 'ots' && R.f() < 0.6 ? 'ots' : last === 'close' ? 'medium' : 'close';
        other = listener;
      } else if (INTERACT.has(main.do)) type = other ? 'two' : 'medium';
      else if (main.do === 'chase' && other) type = 'pair'; // 追人：追的和被追的一起拍
      else if (main.do === 'bananaboat' && main.boat) {
        // 香蕉船：坐最後面的人到前面開快艇的船長一起拍（整條船和快艇都在畫面裡）
        const g = model.bananas?.[main.boat], driver = acts.find((b) => b.do === 'tow' && b.boat === main.boat)?.who;
        const back = g ? Object.entries(g.seat).sort((p, q) => q[1] - p[1])[0][0] : main.who;
        if (driver) { type = 'pair'; on = back; other = driver; } else type = 'track';
      }
      else if (main.do === 'flee' && acts.some((b) => b.do === 'chase' && b.target === main.who && b.t < main.t + main.dur && b.t + b.dur > main.t)) {
        // 逃跑的人正被追（例如被暴龍追著跑）：後面追的也要拍到
        const c = acts.find((b) => b.do === 'chase' && b.target === main.who && b.t < main.t + main.dur && b.t + b.dur > main.t);
        type = 'pair'; on = c.who; other = main.who;
      }
      else if (MOVES.has(main.do)) type = 'track';
      else if (BIG.has(main.do)) type = R.f() < 0.6 ? 'low' : 'medium';
      else type = R.f() < 0.5 ? 'medium' : 'close';
      // 有人在放風箏（風箏已經飛起來）時，說話、互動這類拍近的鏡頭改成風箏鏡頭：放風箏的人、風箏和說話的人一起拍
      const kiteAct = acts.find((b) => b.do === 'flykite' && b.t + 1 < t + 0.5 && b.t + b.dur > t + 1);
      if (kiteAct && type !== 'kite' && ['ots', 'close', 'medium', 'two', 'low', 'wide'].includes(type)) { other = main.who !== kiteAct.who ? main.who : other !== kiteAct.who ? other : null; on = kiteAct.who; type = 'kite'; }
      if (type === last && on === lastOn && on !== null && type !== 'track' && type !== 'kite' && main.do !== 'photo') type = type === 'close' ? 'medium' : type === 'medium' ? 'wide' : 'medium';
    }
    // 鏡頭長度：跟著主要動作，1.5～4 秒
    let len = main ? Math.max(main.t + main.dur - t, 1.5) : 2.5;
    len = clamp(len + 0.3, 1.5, type === 'track' ? 4.5 : 4);
    if (t + len > end - 1) len = end - t;
    shots.push({ t0: t, t1: t + len, type, on, with: other, side: R.pick([-1, 1]) });
    last = type; lastOn = on; t += len;
  }
  if (end < D) shots.push({ t0: end, t1: D, type: 'outro', on: null, side: R.pick([-1, 1]) });
  return finish(withMentions(shots, model, R), D);
}

const HOOPS = new Set(['shoot', 'dribble', 'guard', 'getopen', 'steal', 'rebound', 'block', 'throw', 'boxout', 'screen']);
const MOVES = new Set(['walk', 'run', 'sneak', 'chase', 'flee']);
const INTERACT = new Set(['hug', 'give', 'throw', 'kick', 'point']); // 踢球傳給人也拍兩個人（看得到球滾到對方腳下）
const BIG = new Set(['jump', 'cheer', 'dance', 'spin', 'fall', 'surprised', 'angry']);

function nearest(model, id, t) {
  const me = model.placeAt?.(id, t)?.x;
  let best = null, bd = Infinity;
  for (const c of model.script.characters) {
    if (c.id === id) continue;
    const x = model.placeAt?.(c.id, t)?.x;
    const d = me != null && x != null ? Math.abs(x - me) : 0;
    if (d < bd) { bd = d; best = c.id; }
  }
  return best;
}

/**
 * 台詞提到別的角色（compile.js 的 mentions）：說這句話的期間插一個 pair 鏡頭，說話的人和被提到的角色都完整拍進來。
 * 開場、結尾的全景不插（本來就看得到全部）
 */
function withMentions(shots, model, R) {
  let out = shots.map((s) => ({ ...s, t1: s.t1 ?? model.duration }));
  for (const m of model.mentions ?? []) {
    const cur = out.filter((s) => s.t0 < m.t1 && s.t1 > m.t0);
    if (cur.some((s) => s.type === 'establish' || s.type === 'outro')) continue;
    const next = [];
    for (const s of out) {
      if (s.t1 <= m.t0 || s.t0 >= m.t1) { next.push(s); continue; }
      if (s.t0 < m.t0) next.push({ ...s, t1: m.t0 });
      if (s.t1 > m.t1) next.push({ ...s, t0: m.t1 });
    }
    next.push({ t0: m.t0, t1: m.t1, type: 'pair', on: m.who, with: m.on, side: R.pick([-1, 1]) });
    out = next.sort((a, b) => a.t0 - b.t0);
  }
  return out;
}

/** 大型角色：身高超過 2.2 公尺或身長超過 2.8 公尺（恐龍、長頸鹿…），中景、特寫改成整隻拍進來 */
const isBig = (b) => b && (b.max[1] - b.min[1] > 2.2 || Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]) > 2.8);
/** 把外框 { min, max }（公尺）整個拍進畫面的攝影機：正前方稍微偏一側、略高 */
function fitBox(b, side, e) {
  const c = [0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2);
  const w = b.max[0] - b.min[0], h = b.max[1] - b.min[1], dz = b.max[2] - b.min[2];
  const fov = 34, tn = Math.tan((fov * Math.PI) / 360);
  const d = Math.max(h / (2 * tn), w / (2 * tn * (16 / 9))) * 1.25 + dz / 2 + 0.6;
  const at = (k, up) => [c[0] + side * d * k, c[1] + d * up, c[2] + d * (1 - k * k * 0.5)];
  return { pos: [0, 1, 2].map((i) => lerp(at(0.24, 0.12)[i], at(0.18, 0.1)[i], e)), look: c, fov, aperture: 0.0012 };
}
const union = (a, b) => ({ min: a.min.map((v, k) => Math.min(v, b.min[k])), max: a.max.map((v, k) => Math.max(v, b.max[k])) });

function finish(shots, D) {
  const out = shots.filter((s) => s.t1 - s.t0 > 0.05);
  out.forEach((s, i) => { s.t1 = out[i + 1]?.t0 ?? D; });
  return out;
}

/**
 * 某個時間點的攝影機。who(id, t) 回傳角色的 { p: [x, y, z], h: 身高（公尺）, facing }（已平滑）；
 * all(t) 回傳全部在場角色的 x 範圍與平均高度。
 * 回傳 { pos, look, fov, aperture }。
 */
export function shotCamera(shot, t, who, all, boxOf = () => null) {
  const u = seg(t, shot.t0, shot.t1), e = EZ.io(u), side = shot.side;
  // 外框：有 3D 模型的照實際外框，沒有的（2D 看板）照位置與身高估一個
  const box = (id) => { const b = boxOf(id); if (b) return b; const w = who(id, t); return { min: [w.p[0] - w.h * 0.4, w.p[1], w.p[2] - 0.3], max: [w.p[0] + w.h * 0.4, w.p[1] + w.h, w.p[2] + 0.3] }; };
  if (shot.type === 'pair' && shot.on && shot.with) {
    // 已經跑出畫面的那一個不算（boxOf 回傳 null），只拍還在的
    const bs = [boxOf(shot.on), boxOf(shot.with)].filter(Boolean);
    return fitBox(bs.length ? bs.reduce(union) : union(box(shot.on), box(shot.with)), side, e);
  }
  if (shot.on && ['medium', 'close', 'ots', 'track', 'low', 'two'].includes(shot.type)) {
    const bA = boxOf(shot.on), bB = shot.type === 'two' && shot.with ? boxOf(shot.with) : null;
    if (isBig(bA) || isBig(bB)) return fitBox(bB ? union(bA, bB) : bA, side, e);
  }
  const V = (x, y, z) => [x, y, z];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const A = shot.on ? who(shot.on, t) : null, Bc = shot.with ? who(shot.with, t) : null;
  const scene = all(t);
  const fit = (span) => Math.max(4.2, span * 0.85 + 3.2);
  switch (shot.type) {
    case 'establish': {
      // 開場：高處慢慢降下並推近，看整個舞台
      const d = fit(scene.span) + 1.5;
      const look = V(scene.cx, 1.0, 0);
      return { pos: lerp3(V(scene.cx + side * d * 0.55, 5.5, d * 1.05), V(scene.cx + side * d * 0.3, 2.0, d * 0.78), e), look: add(look, V(0, lerp(0.4, 0, e), 0)), fov: 38, aperture: 0.0006 };
    }
    case 'outro': {
      const d = fit(scene.span);
      return { pos: lerp3(V(scene.cx + side * 1.5, 1.8, d * 0.85), V(scene.cx + side * 3.5, 4.2, d * 1.25), e), look: V(scene.cx, 1.0, 0), fov: 36, aperture: 0.0006 };
    }
    case 'wide': {
      const d = fit(scene.span);
      return { pos: lerp3(V(scene.cx + side * 2.2, 2.0, d), V(scene.cx + side * 1.6, 1.8, d * 0.9), e), look: V(scene.cx, 0.95, 0), fov: 36, aperture: 0.0008 };
    }
    case 'medium': {
      // 中景：膝蓋以上，從角色面向的那一側拍
      const f = A.facing, d = 3.0 + A.h * 1.8 + Math.max(0, A.h - 1.2) * 1.5;
      const look = add(A.p, V(0, A.h * 0.62, 0));
      return { pos: lerp3(add(look, V(f * d * 0.35 + side * 0.2, 0.15, d * 0.92)), add(look, V(f * d * 0.3 + side * 0.2, 0.1, d * 0.82)), e), look, fov: 32, aperture: 0.0016 };
    }
    case 'close': {
      // 特寫：臉，從臉朝的方向斜前方拍，背景大幅模糊
      const f = A.facing, d = 2.6 + A.h * 1.3 + Math.max(0, A.h - 1.2) * 1.8; // 大象、長頸鹿等大型動物再退後一些
      const look = add(A.p, V(0, A.h * 0.86, 0));
      return { pos: lerp3(add(look, V(f * d * 0.32, 0.08, d * 0.95)), add(look, V(f * d * 0.28, 0.05, d * 0.85)), e), look, fov: 30, aperture: 0.003 };
    }
    case 'ots': {
      // 過肩：從聽的人肩膀後面拍說話的人
      if (!Bc) return shotCamera({ ...shot, type: 'close' }, t, who, all);
      const dir = Math.sign(Bc.p[0] - A.p[0]) || -A.facing;
      const shoulder = add(Bc.p, V(dir * 1.1, Bc.h * 0.95, 2.8));
      const look = add(A.p, V(0, A.h * 0.82, 0));
      return { pos: lerp3(shoulder, add(shoulder, V(-dir * 0.15, -0.03, -0.12)), e), look, fov: 30, aperture: 0.0035 };
    }
    case 'two': {
      // 雙人：兩人中間，稍微推近
      const B = Bc ?? A, cx = (A.p[0] + B.p[0]) / 2, span = Math.abs(A.p[0] - B.p[0]);
      const h = Math.max(A.h, B.h), d = 2.6 + span * 0.9 + h * 1.4;
      const look = V(cx, h * 0.6 + (A.p[1] + B.p[1]) / 2, 0);
      return { pos: lerp3(add(look, V(side * d * 0.32, 0.3, d)), add(look, V(side * d * 0.24, 0.2, d * 0.82)), e), look, fov: 32, aperture: 0.002 };
    }
    case 'track': {
      // 跟拍：跟著跑的人，鏡頭在他前方側面，留出前進方向的空間
      const f = A.facing, d = 3.6 + A.h * 1.8;
      const look = add(A.p, V(f * 0.6, A.h * 0.55, 0));
      return { pos: add(look, V(f * d * 0.35 + side * 0.3, 0.35 - A.h * 0.1, d * 0.88)), look, fov: 36, aperture: 0.0012 };
    }
    case 'kite': {
      // 放風箏：人和風箏的中間為中心，距離大到上下（地面到風箏上方）、左右都拍得進來；鏡頭低一點往上看。
      // 風箏還沒飛起來時（剛開始放）照人的高度，風箏升起時跟著慢慢拉遠
      const [kx, ky] = A.kite ?? [A.p[0], A.h * 1.2];
      // 一起拍的人（在旁邊說話的）也算進左右範圍
      const xs = [A.p[0], kx, ...(Bc ? [Bc.p[0]] : [])], lo = Math.min(...xs), hi = Math.max(...xs);
      const top = Math.max(ky + 0.9, A.h * 1.3), cx = (lo + hi) / 2, w = hi - lo + 2.4;
      const tanH = Math.tan((38 / 2) * Math.PI / 180), d = Math.max((top + 0.3) / (2 * tanH) * 1.05, w / (2 * tanH * 16 / 9));
      const look = V(cx, A.p[1] + top * 0.5, 0);
      return { pos: lerp3(V(cx + side * d * 0.22, A.p[1] + top * 0.28, d), V(cx + side * d * 0.18, A.p[1] + top * 0.3, d * 0.95), e), look, fov: 38, aperture: 0.0008 };
    }
    case 'low': {
      // 低角度：英雄式仰拍，跳、歡呼、跳舞
      const f = A.facing, d = 2.4 + A.h * 1.5;
      const look = add(A.p, V(0, A.h * 0.7, 0));
      return { pos: lerp3(add(A.p, V(f * d * 0.5, 0.25, d * 0.85)), add(A.p, V(f * d * 0.42, 0.2, d * 0.75)), e), look, fov: 34, aperture: 0.0018 };
    }
  }
  return { pos: V(scene.cx, 2, 10), look: V(scene.cx, 1, 0), fov: 36, aperture: 0.001 };
}
