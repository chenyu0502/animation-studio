// 一格畫面：鏡頭 → 場景三層 → 地上的道具 → 角色 → 飛行的道具 → 特效 → 天氣 → 色調 → 對話框與字幕 → 畫風的後製。
import { RIDES } from './rides.js';
import { critterLift } from './critters.js';
import { dinoSize, drawDinos, ownsDino } from './dino2d.js';
import { ANIMAL_SCALE, CHAR_SCALE, FPS, GROUND, H, RNG, W, clamp, lerp, seg, EZ } from './core.js';
import { DRIVES, NOSE, SEATS, sizeK } from './script.js';
import { BANANA, TOW, SEA_K, SEA_Y, charState, flying, groundProps, halfWidth, stageX } from './compile.js';
import { KAYAK_STROKE, PEDAL_STROKE, drawCharacter, supLift } from './rig.js';
import { sceneLayers, skyColors, weatherParticles } from './scene.js';
import { drawEffect, drawProp, fxDuration } from './things.js';
import { propM } from './propsize.js';
import { BALLS3D } from './cinema/balls3d.js';
import { captionRect, drawBubble, drawCaption, makePainter } from './painter.js';

const ZOOM = { wide: 1, medium: 1.45, close: 2.15 };
/** 交通工具的圖原本車頭朝哪邊（1 右、-1 左）：開動時依行進方向翻轉 */

/**
 * 鏡頭：位置（世界座標中心）與縮放。
 * style.charHeight（3D 動畫風）：角色在畫面上的實際身高。3D 人物比 2D 矮（200 對 270）、頭比較小，
 * 照 2D 的身高對焦會對到頭頂上方，頭掉到畫面最下緣；所以改用實際身高對焦，中景與特寫的放大倍數也依身高比例補回來，
 * 人物在畫面上和 2D 一樣大。
 */
/** 角色在畫面上的大小 { h 身高, len 身長 }（世界座標像素）：3D 動畫風照 3D 模型、恐龍照算圖的大小，其他照 2D 的畫法 */
function frameSize(model, ch, style) {
  const cast = model.script.characters;
  const z = style?.charSize?.(ch, cast) ?? dinoSize(ch, cast);
  if (z) return z;
  const S = sizeK(ch) * CHAR_SCALE;
  return { h: (ch.kind === 'person' ? 270 : 125 * ANIMAL_SCALE) * S, len: halfWidth(ch) * 2 };
}
/** 鏡頭放大倍數的上限：整個角色（含頭、尾巴）都放得進畫面 */
const fitZoom = (h, len) => Math.min((H * 0.8) / h, (W * 0.86) / len);

export function cameraAt(model, t, style = null) {
  const cams = model.script.camera;
  let i = 0;
  for (let k = 0; k < cams.length; k++) if (t >= cams[k].t) i = k;
  const shot = cams[i], next = cams[i + 1];
  const tEnd = next ? next.t : model.duration;
  const push = 1 + 0.05 * EZ.io(seg(t, shot.t, tEnd));
  let cx = W / 2, cy = H / 2, z = ZOOM[shot.shot] * push;
  if (shot.on && model.byId[shot.on]) {
    const ch = model.byId[shot.on];
    const S = sizeK(ch) * CHAR_SCALE;
    const tall2d = (ch.kind === 'person' ? 270 : 125 * ANIMAL_SCALE) * S;
    const real = style?.charHeight?.(ch, model.script.characters) ?? null;
    const tall = real ?? tall2d;
    // 3D 人物：放大到和 2D 一樣大（最多 1.5 倍）；頭的中心約在身高的 0.88，特寫讓頭落在畫面上方三分之一
    if (real && shot.shot !== 'wide') z *= clamp(tall2d / real, 1, 1.5);
    /** 某個時間點鏡頭想對準的位置：身體位置，加上跌倒、躺下時頭偏離身體的補位 */
    const aim = (tt) => {
      const st = charState(model, shot.on, tt);
      const rot = Math.abs(st.pose.rot ?? 0);
      // 頭的高度：躺下（rot）時頭貼近地面
      const lift = st.lift ?? 0;
      const headY = GROUND - lift - tall * Math.cos(rot) - (st.pose.bodyY ?? 0) * S - 20;
      const x = st.x + Math.sin(rot) * tall * 0.8 * -st.facing * EZ.io(clamp((rot - 0.1) / 0.4));
      if (real) {
        const head = GROUND - lift - tall * 0.88 * Math.cos(rot) - (st.pose.bodyY ?? 0) * S;
        return [x, shot.shot === 'close' ? head + 150 / z : lerp(head, GROUND - 40, 0.5)];
      }
      return [x, shot.shot === 'close' ? headY + 40 : lerp(headY, GROUND - 60, 0.5)];
    };
    // 跟拍：取前後 0.35 秒的加權平均。跌倒動作約 0.15 秒就倒下去，特寫若緊盯頭部，
    // 整個畫面會在一兩格內甩動 300px 以上；平均之後鏡頭會平順地跟過去。
    let sx = 0, sy = 0, sw = 0;
    for (const d of [-0.35, -0.23, -0.12, 0, 0.12, 0.23, 0.35]) {
      const w = 1 - Math.abs(d) * 1.6;
      const [x, y] = aim(clamp(t + d, shot.t, tEnd));
      sx += x * w; sy += y * w; sw += w;
    }
    cx = sx / sw; cy = sy / sw;
    // 大型角色（恐龍、大象…）：中景、特寫放不下整隻時退到放得下的倍數，對準身體中間，不會只拍到身體、看不到頭
    if (shot.shot !== 'wide' && ch.kind !== 'person') {
      const sz = frameSize(model, ch, style), zf = fitZoom(sz.h, sz.len);
      if (z > zf) {
        z = Math.max(1, zf);
        const lift = ch.critter ? critterLift(ch.critter) * S : 0;
        cy = GROUND - lift - sz.h / 2;
      }
    }
  }
  // 台詞提到別的角色：說這句話時，說話的人和被提到的角色都完整拍進來（全景本來就看得到全部，不用換）
  const men = shot.shot !== 'wide' && model.mentions?.find((m) => t >= m.t0 && t < m.t1);
  if (men) {
    let L = Infinity, R = -Infinity, top = 0;
    for (const id of [men.who, men.on]) {
      const ch = model.byId[id], sz = frameSize(model, ch, style);
      let x = 0;
      for (const d of [-0.2, 0, 0.2]) x += charState(model, id, clamp(t + d, men.t0, men.t1 - 1e-3)).x / 3;
      L = Math.min(L, x - sz.len / 2); R = Math.max(R, x + sz.len / 2); top = Math.max(top, sz.h + (ch.critter ? critterLift(ch.critter) * sizeK(ch) * CHAR_SCALE : 0));
    }
    z = clamp(Math.min((W * 0.86) / (R - L), (H * 0.8) / (top + 80)), 1, ZOOM.medium);
    cx = (L + R) / 2; cy = GROUND - top / 2 - 20;
  }
  const hw = W / 2 / z, hh = H / 2 / z;
  cx = clamp(cx, hw - 60, W - hw + 60);
  cy = clamp(cy, hh, H - hh);
  // 撞擊時晃動
  let shake = 0;
  for (const e of model.effects) if (e.shake && t >= e.t && t < e.t + 0.3) shake = Math.max(shake, e.shake * (1 - (t - e.t) / 0.3));
  for (const r of model.rumbles ?? []) if (t >= r.t && t < r.t + r.dur) shake = Math.max(shake, r.k * Math.sin(Math.PI * Math.min(1, (t - r.t) / (r.dur * 0.3))) * (1 - (t - r.t) / r.dur));
  if (shake) { const R = RNG('shake', Math.floor(t * FPS)); cx += R.r(-1, 1) * 16 * shake; cy += R.r(-1, 1) * 12 * shake; }
  return { cx, cy, z, shot: shot.shot, cut: i };
}

const camMatrix = (cam, factor) => {
  const z = 1 + (cam.z - 1) * factor;
  const cx = lerp(W / 2, cam.cx, factor), cy = lerp(H / 2, cam.cy, factor);
  return [z, 0, 0, z, W / 2 - cx * z, H / 2 - cy * z];
};
export const toScreen = (cam, [x, y]) => { const m = camMatrix(cam, 1); return [x * m[0] + m[4], y * m[3] + m[5]]; };

const layerCache = new Map();

/**
 * @param {CanvasRenderingContext2D} ctx 1920×1080 的畫布
 * @param {object} model compile() 的結果
 * @param {object} style 畫風
 * @param {number} tReal 秒
 */
export function renderFrame(ctx, model, style, tReal) {
  // 3D 電影風自己畫整格（three.js 還沒載入時回傳 false，先照 2D 畫）
  if (style.render3d?.(ctx, model, tReal)) return;
  const frame = Math.round(tReal * FPS);
  // 畫風可以用「一拍二」（每秒 12 張）讓動作有定格動畫的感覺
  const t = style.onTwos ? Math.floor(frame / 2) * 2 / FPS : frame / FPS;
  const env = { t, frame, boil: Math.floor(frame / (style.boilEvery ?? 2)) };
  const s = model.script;
  // 劇本有沙發、長椅道具時，背景不畫原本那張（不然會有兩張）
  const sofa = s.props.some((p) => p.kind === 'sofa'), bench = s.props.some((p) => p.kind === 'bench'), beachmat = s.props.some((p) => p.kind === 'beachmat'), swing = s.props.some((p) => p.kind === 'swing'), slide = s.props.some((p) => p.kind === 'slide'), seesaw = s.props.some((p) => p.kind === 'seesaw'), [dome, springer, sandbox] = ['dome', 'springer', 'sandbox'].map((k) => s.props.some((p) => p.kind === k));
  const key = s.scene + s.time + s.weather + s.title + sofa + bench + beachmat + swing + slide + seesaw + dome + springer + sandbox;
  if (!layerCache.has(key)) { layerCache.clear(); layerCache.set(key, sceneLayers(s.scene, s.time, s.title, s.weather, { sofa, bench, beachmat, swing, slide, seesaw, dome, springer, sandbox })); }
  const layers = layerCache.get(key);
  const cam = cameraAt(model, t, style);
  const { ctx: c, finish, scale: k = 1 } = style.begin ? style.begin(ctx, env) : { ctx, finish: null };
  const setM = (m) => c.setTransform(m[0] * k, m[1] * k, m[2] * k, m[3] * k, m[4] * k, m[5] * k);
  const pt = makePainter(c, style, env);
  // 畫風可以用立體模型畫道具（3D 動畫風）：沒有模型或還沒載入時照舊畫 2D 圖
  // 球和飛盤是同一顆：拿在手上、運球、飛出去、落在地上都一樣大（地上、飛行中的大小 1，拿在手上不跟著角色放大）
  // 有真實大小的道具（propsize.js）：照人物大小換算。手上的 S 是拿的人的縮放；地上、飛行中的 S 是 1（照一般人物 CHAR_SCALE），
  // 天上的風箏這類另外給了縮放的照給的值
  const charS = (S, mode) => (mode !== 'hold' && S === 1 ? CHAR_SCALE : S);
  const prop = (p, x, y, S, f, spin, mode) => {
    const S0 = S;
    if (mode === 'hold' && BALLS3D.has(p.kind)) S = 1;
    if (style.prop3d?.(c, p, x, y, propM(p.kind) ? charS(S0, mode) : S, f, spin, mode)) return;
    if (propM(p.kind)) drawProp(pt, p, x, y, charS(S0, mode), f, spin, true);
    else drawProp(pt, p, x, y, S, f, spin);
  };

  c.save();
  c.setTransform(k, 0, 0, k, 0, 0);
  const sky = skyColors(s.scene, s.time, s.weather);
  style.sky(c, sky.top, sky.bottom, env);
  // 場景
  for (const L of layers) {
    setM(camMatrix(cam, L.factor));
    L.draw(pt, t);
  }
  setM(camMatrix(cam, 1));
  // 地上的道具
  // 城市的車子開在人行道後面的馬路上（scene.js 的 road，輪子落在 y ≈ 860），其他場景停在地上
  const roadY = (p) => (s.scene === 'city' && DRIVES.has(p.kind) ? 862 : GROUND - 6);
  // 上了車的人不畫（在車裡）
  const states = s.characters.map((ch) => ({ ch, st: charState(model, ch.id, t) })).filter(({ st }) => !st.gone);
  // 香蕉船在背景的海裡：船身（連同快艇）以第一個位子為中心縮小，坐在上面的人、船長和第一個位子的距離也跟著縮
  for (const { st } of states) if (st.banana && st.back) st.x = st.banana.x + (st.x - st.banana.x) * lerp(1, SEA_K, st.back);
  // 正在上車的人：往車門走、踏上一階（往上）；踏上去之後（後半段）畫在車子後面，看起來是走進車門
  const anchors = {};
  const boarding = [];
  for (const o of states) {
    const k = o.st.boardK ?? 0;
    if (!k || style.ownsCharacter?.(o.ch, s.characters)) continue;
    if (k < 0.55) { const bx = stageX(model.propById[o.st.boardOn].x); o.st = { ...o.st, x: o.st.x + Math.sign(bx - o.st.x) * 50 * CHAR_SCALE * k, pose: { ...o.st.pose, bodyY: (o.st.pose.bodyY ?? 0) + 34 * clamp(k / 0.5) } }; continue; }
    const bx = stageX(model.propById[o.st.boardOn].x);
    o.st = { ...o.st, x: o.st.x + Math.sign(bx - o.st.x) * 50 * CHAR_SCALE * k, pose: { ...o.st.pose, bodyY: (o.st.pose.bodyY ?? 0) + 34 * k } };
    boarding.push(o);
  }
  for (const { ch, st } of boarding) anchors[ch.id] = drawCharacter(pt, ch, { ...st, t }, (hold, x, y, S, f) => prop(hold, x, y, S, f, 0, 'hold'));
  for (const p of groundProps(model, t)) prop(p, p.wx2d ?? p.wx, roadY(p) - (p.bob ?? 0), worldSized(p) ? CHAR_SCALE : 1, p.facing ? p.facing * (NOSE[p.kind] ?? 1) : 1, 0, 'ground');
  // 角色（影子先畫）
  for (const { ch, st } of states.filter((o) => !boarding.includes(o) && !o.st.swim && !o.st.back)) style.shadow?.(c, st.x, GROUND, (ch.kind === 'person' ? 62 : 64 * ANIMAL_SCALE) * CHAR_SCALE * sizeK(ch), ((st.pose.bodyY ?? 0) + (ch.critter ? critterLift(ch.critter) + (ch.swimY ?? 0) : 0)) * CHAR_SCALE + (st.lift ?? 0), env);
  // 畫風可以自己畫某些角色（3D 動畫風用 three.js 畫人）：其他角色先用 2D 畫，再整批畫畫風自己的
  const cast = s.characters;
  // 2D 畫風的恐龍用 3D 模型算圖（dino2d.js）
  const dino2d = !style.ownsCharacter;
  const owns = (ch) => (dino2d ? ownsDino(ch, cast) : !!style.ownsCharacter(ch, cast));
  const draw3d = dino2d ? (cc, st, tt, held, cs) => drawDinos(cc, st, tt, held, cs, style) : style.drawPeople;
  const mine = states.filter(({ ch }) => owns(ch));
  const draw3dNow = () => { if (draw3d && mine.length) Object.assign(anchors, draw3d(c, mine, t, (hold, x, y, S, f) => prop(hold, x, y, S, f, 0, 'hold'), cast)); };
  // 2D 畫風的恐龍又大又長（尾巴、脖子），先畫在後面，人和小動物才不會被蓋住
  if (dino2d) draw3dNow();
  // 香蕉船：整條船、拖繩和前面的快艇先畫（坐在上面的人之後再畫）；跟著坐第一個位子的人一起移到背景的海裡
  for (const { ch, st } of states) if (st.banana?.seat === 0 && st.surf > 0) inSea(c, st, () => drawBananaTow(c, st, sizeK(ch) * CHAR_SCALE, t));
  // 海邊游泳的人在背景的海裡（比較遠）：先畫，其他人蓋在前面
  // 運球過人繞過對方時畫在前面（從防守的人前面切過去，不被擋住）
  const far = (o) => (o.st.back ? 0 : o.st.swerve?.k > 0.01 ? 2 : 1);
  for (const o of [...states].sort((p, q) => far(p) - far(q))) {
    const { ch, st } = o;
    if (owns(ch) || boarding.includes(o)) continue;
    anchors[ch.id] = inSea(c, st, () => {
      const S = sizeK(ch) * CHAR_SCALE;
      const an = onBoard(c, st, S, ch, () => mounted(c, st, () => drawCharacter(pt, ch, { ...st, t }, (hold, x, y, S, f) => prop(hold, x, y, S, f, 0, 'hold'))), 'all', t);
      if (st.back && !st.surf) drawSwimWater(c, st, S, t, true);
      if (st.surf) drawSurfWater(c, st, S, t, !!st.back);
      return an;
    });
  }
  // 3D 畫的人衝浪：衝浪板先畫（人站在上面蓋住板子），浪之後再畫
  if (!dino2d) for (const { ch, st } of mine) if (st.surf) inSea(c, st, () => onBoard(c, st, sizeK(ch) * CHAR_SCALE, ch, () => null, 'back', t));
  if (!dino2d) draw3dNow();
  // 3D 畫的人划獨木舟：船身（蓋住下半身）和槳畫在人前面
  if (!dino2d) for (const { ch, st } of mine) if (st.surf && st.ride === 'kayak') inSea(c, st, () => onBoard(c, st, sizeK(ch) * CHAR_SCALE, ch, () => null, 'front', t));
  for (const { ch, st } of mine) if (st.surf) inSea(c, st, () => drawSurfWater(c, st, sizeK(ch) * CHAR_SCALE, t, !!st.back));
  // 在水面游泳的人：身邊一片半透明的水，蓋住下半身，水面有波紋與浪花（海底場景本來就在水裡，不畫；海邊的在背景的海裡，上面畫過了）
  if (s.scene !== 'sea') for (const { ch, st } of states) if ((st.swim > 0 || st.back) && !st.surf && owns(ch)) inSea(c, st, () => drawSwimWater(c, st, sizeK(ch) * CHAR_SCALE, t, !!st.back));
  for (const { ch, st } of states) if (st.swim > 0 && !st.back && !owns(ch) && s.scene !== 'sea') drawSwimWater(c, st, sizeK(ch) * CHAR_SCALE, t);
  // 立槳：單頭長槳穿過兩隻手（上面的手握頂端握把），槳葉往下插進水裡
  for (const { ch, st } of states) {
    const h = anchors[ch.id]?.hands;
    if (st.ride !== 'sup' || !st.surf || !h) continue;
    const k = st.back ? lerp(1, SEA_K, st.back) : 1, y0 = GROUND - (GROUND - SEA_Y) * (st.back ?? 0);
    const S = sizeK(ch) * CHAR_SCALE * k, water = y0 + (9 - (st.surfUp ?? 0)) * sizeK(ch) * CHAR_SCALE * k;
    drawSupPaddle(c, h, S, water, t, st.surf);
  }
  // 放風箏：手到風箏的線（往下垂的弧線），再畫天上的風箏
  for (const { ch, st } of states) {
    const k = st.kite, h = anchors[ch.id]?.hand;
    if (!k) continue;
    if (h && k.up > 0.05) drawKiteString(c, h, k, sizeK(ch));
    prop(k, k.x, k.y, CHAR_SCALE * (0.6 + 0.2 * k.up), k.facing, k.tilt, 'fly');
  }
  // 飛行中的道具
  for (const f of flying(model, t)) prop(f, f.wx, f.wy, worldSized(f) ? CHAR_SCALE : 1, f.facing, f.spin, 'fly');
  // 特效
  for (const e of model.effects) {
    const d = fxDuration(e);
    if (t < e.t || t >= e.t + d) continue;
    let at = { x: W / 2, y: GROUND - 260 };
    if (typeof e.at === 'string' && anchors[e.at]) at = { x: anchors[e.at].head[0], y: anchors[e.at].head[1] };
    else if (typeof e.at === 'number') at = { x: 170 + e.at * 15.8, y: GROUND - 200 * CHAR_SCALE };
    if (e.kind === 'flash' && anchors[e.at]?.hand) at = { x: anchors[e.at].hand[0], y: anchors[e.at].hand[1] };
    if (e.kind === 'confetti') { c.setTransform(k, 0, 0, k, 0, 0); at = { x: W / 2, y: 0 }; }
    drawEffect(pt, e, at, (t - e.t) / d, t);
    setM(camMatrix(cam, 1));
  }
  // 天氣與時間色調（螢幕座標）
  c.setTransform(k, 0, 0, k, 0, 0);
  weatherParticles(pt, s.weather, t, s.scene);
  // 相機閃光：整個畫面亮一下
  for (const e of model.effects) if (e.kind === 'flash' && t >= e.t && t < e.t + 0.25) { c.save(); c.fillStyle = `rgba(255,255,255,${0.45 * (1 - (t - e.t) / 0.25)})`; c.fillRect(0, 0, W, H); c.restore(); }
  if (sky.tint) { c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = sky.tint[1]; c.fillStyle = sky.tint[0]; c.fillRect(0, 0, W, H); c.restore(); }
  // 對話框與字幕：低解析度的畫風（像素）在放大後才畫，文字才看得清楚
  const texts = (g) => {
    // 對話框避開正在顯示的字幕，以及先畫好的對話框
    const avoid = s.captions.map((cap) => captionRect(g, cap, t)).filter(Boolean);
    for (const { ch, st } of states) {
      if (!st.talking || !anchors[ch.id]) continue;
      const [x, y] = toScreen(cam, [anchors[ch.id].head[0], anchors[ch.id].top]);
      avoid.push(drawBubble(g, style, st.talking.text, x, y, st.talking.u, ch.id + st.talking.t0, avoid));
    }
    for (const cap of s.captions) drawCaption(g, style, cap, t);
  };
  if (!style.hiResText) texts(c);
  c.restore();
  if (finish) finish(env);
  if (style.hiResText) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); texts(ctx); ctx.restore(); }
  if (style.post) style.post(ctx, env);
}

export { W, H, FPS };

/** 雪人、帽子、滾大的雪球用世界尺寸畫（跟角色一樣大小比例），其他小道具維持原本的大小 */
const worldSized = (p) => p.kind === 'chest' || p.kind === 'sandcastle' || p.kind === 'hoop' || p.kind === 'snowman' || p.kind === 'snowhat' || p.kind === 'dock' || p.kind === 'boat' || RIDES.has(p.kind) || SEATS[p.kind] || (p.scale ?? 1) > 1.05;

/**
 * 海邊游泳：走進背景的海裡時，以腳底為中心縮小（SEA_K）並往上移到海面（SEA_Y）。fn 裡畫的東西都跟著變換；
 * 回傳的錨點（頭、手）換算回畫面座標，對話框、特效才對得上。
 */
export function inSea(c, st, fn) {
  if (!st.back) return fn();
  const k = lerp(1, SEA_K, st.back), y0 = GROUND - (GROUND - SEA_Y) * st.back;
  c.save();
  c.translate(st.x, y0); c.scale(k, k); c.translate(-st.x, -GROUND);
  const an = fn();
  c.restore();
  if (!an) return an;
  const P = (q) => (Array.isArray(q) ? [st.x + (q[0] - st.x) * k, y0 + (q[1] - GROUND) * k] : q);
  return { ...an, head: P(an.head), hand: P(an.hand), mouth: P(an.mouth), hands: an.hands?.map(P), top: typeof an.top === 'number' ? y0 + (an.top - GROUND) * k : an.top, scale: (an.scale ?? 1) * k };
}

/** 游泳的人身邊的水：上緣是起伏的水面（在身體中線附近），下緣圓弧落到地面；白色浪花跟著划水 */
function drawSwimWater(c, st, S, t, sea = false) {
  // 走進海裡（還沒趴下）時，水面從腳慢慢升到腰
  const wade = sea ? clamp((st.back - 0.3) / 0.7) : 0, k = Math.max(st.swim, wade), w = (sea ? 240 : 290) * S;
  const top = GROUND - lerp(100 * S * wade, (st.swimUp ?? 0) * S - 6 * S, st.swim), x0 = st.x - w, x1 = st.x + w;
  c.save();
  c.globalAlpha = (sea ? 0.94 : 0.72) * k;
  c.beginPath();
  for (let i = 0; i <= 24; i++) { const x = lerp(x0, x1, i / 24), y = top + Math.sin(i * 1.3 + t * 5) * 4 * S; i ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.bezierCurveTo(x1 + 30 * S, GROUND + 10 * S, x1 - 40 * S, GROUND + 34 * S, st.x, GROUND + 34 * S);
  c.bezierCurveTo(x0 + 40 * S, GROUND + 34 * S, x0 - 30 * S, GROUND + 10 * S, x0, top);
  c.closePath();
  const g = c.createLinearGradient(0, top, 0, GROUND + 34 * S);
  // 背景的海裡：顏色和海一樣，看起來是身體泡在海裡
  if (sea) { g.addColorStop(0, '#3f9ad8'); g.addColorStop(1, '#2f8fd0'); } else { g.addColorStop(0, '#5ab8e8'); g.addColorStop(1, '#2f7fc4'); }
  c.fillStyle = g; c.fill();
  c.globalAlpha = 0.9 * k;
  c.strokeStyle = '#eaf8ff'; c.lineWidth = 4 * S; c.lineCap = 'round';
  c.beginPath();
  for (let i = 2; i <= 22; i++) { const x = lerp(x0, x1, i / 24), y = top + Math.sin(i * 1.3 + t * 5) * 4 * S; i > 2 ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.stroke();
  // 浪花：頭前面與腳後面幾顆白色水花，一閃一閃
  c.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? 1 : -1, ph = (t * 3 + i * 0.37) % 1;
    const x = st.x + st.facing * side * (120 + i % 3 * 26) * S, y = top - ph * 26 * S;
    c.globalAlpha = (1 - ph) * 0.85 * k;
    c.beginPath(); c.arc(x, y, (5 + (i % 3) * 2) * S * (1 - ph * 0.5), 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

/** 風箏線：從手拉到風箏下緣，中間往下垂（風箏越高垂越多），細細的深色線 */
function drawKiteString(c, [hx, hy], k, sk) {
  const tx = k.x - k.facing * 6, ty = k.y + 26 * CHAR_SCALE;
  const mx = (hx + tx) / 2, my = (hy + ty) / 2 + Math.abs(tx - hx) * 0.18 * k.up;
  c.save();
  c.strokeStyle = 'rgba(60,60,60,0.85)'; c.lineWidth = 2.2 * Math.max(0.7, sk); c.lineCap = 'round';
  c.beginPath(); c.moveTo(hx, hy); c.quadraticCurveTo(mx, my, tx, ty); c.stroke();
  c.restore();
}

/** 盪鞦韆、溜滑梯：整個人抬高 lift、繞屁股轉 tilt；回傳的錨點（頭、手）換算回畫面座標 */
function mounted(c, st, draw) {
  if (!st.lift && !st.tilt) return draw();
  const a = (st.tilt ?? 0) * st.facing, h = st.pose?.seatH ?? 0, px = st.x, py = GROUND - h, up = st.lift ?? 0, cs = Math.cos(a), sn = Math.sin(a);
  c.save();
  c.translate(px, py - up); c.rotate(a); c.translate(-px, -py);
  const an = draw();
  c.restore();
  if (!an) return an;
  const P = (q) => (Array.isArray(q) ? [px + (q[0] - px) * cs - (q[1] - py) * sn, py - up + (q[0] - px) * sn + (q[1] - py) * cs] : q);
  return { ...an, head: P(an.head), hand: P(an.hand), mouth: P(an.mouth), hands: an.hands?.map(P), top: typeof an.top === 'number' ? an.top - up : an.top };
}

/** 衝浪板的顏色：每個人一塊，依角色 id 挑 */
const BOARDS = [['#ffb703', '#fb5607'], ['#4cc9f0', '#ffffff'], ['#ff6b6b', '#ffe66d'], ['#80ed99', '#2b9348'], ['#f72585', '#ffffff']];
/** 衝浪：人和板子一起被浪抬高（surfUp）、繞腳底前後傾斜（surfTilt）；先畫腳下的衝浪板，再畫人（draw） */
function onBoard(c, st, S, ch, draw, part = 'all', t = 0) {
  if (!st.surf) return draw();
  const a = (st.surfTilt ?? 0) * st.facing, up = (st.surfUp ?? 0) * S, px = st.x, py = GROUND;
  c.save();
  c.translate(px, py - up); c.rotate(a); c.translate(-px, -py);
  const [col, stripe] = BOARDS[[...ch.id].reduce((n, q) => n + q.charCodeAt(0), 0) % BOARDS.length];
  if (st.ride === 'kayak') {
    // 獨木舟：人先畫（坐在船艙裡），船身蓋住下半身，槳畫在最前面
    const an = part === 'front' ? null : draw();
    if (part !== 'back') {
      c.globalAlpha = clamp(st.surf * 1.5);
      drawKayak(c, px, py, st.facing, S, col, stripe);
      drawPaddle(c, px, py, st.facing, S, st.pose?.seatH ?? 12 * S, t, st.surf);
      c.globalAlpha = 1;
    }
    c.restore();
    if (!an) return an;
    const cs = Math.cos(a), sn = Math.sin(a);
    const P = (q) => (Array.isArray(q) ? [px + (q[0] - px) * cs - (q[1] - py) * sn, py - up + (q[0] - px) * sn + (q[1] - py) * cs] : q);
    return { ...an, head: P(an.head), hand: P(an.hand), mouth: P(an.mouth), hands: an.hands?.map(P), top: typeof an.top === 'number' ? an.top - up : an.top };
  }
  if (part === 'front') { c.restore(); return null; }
  if (st.ride === 'jetski' || st.ride === 'banana' || st.ride === 'pedal') {
    // 香蕉船的船身（整條，連同前面的快艇）在 drawBananaTow 另外畫，這裡只畫人
    if (st.ride !== 'banana') {
      c.globalAlpha = clamp(st.surf * 1.5);
      if (st.ride === 'pedal') drawPedalBoat(c, px, py, st.facing, S, col, st.pose?.seatH ?? 60 * S, t, part !== 'back'); // 3D 畫的人腳的位置不一樣，不畫 2D 的踏板
      else drawJetski(c, px, py, st.facing, S, col, (st.pose?.seatH ?? 62 * S));
      c.globalAlpha = 1;
    }
    const an = draw();
    c.restore();
    if (!an) return an;
    const cs = Math.cos(a), sn = Math.sin(a);
    const P = (q) => (Array.isArray(q) ? [px + (q[0] - px) * cs - (q[1] - py) * sn, py - up + (q[0] - px) * sn + (q[1] - py) * cs] : q);
    return { ...an, head: P(an.head), hand: P(an.hand), mouth: P(an.mouth), hands: an.hands?.map(P), top: typeof an.top === 'number' ? an.top - up : an.top };
  }
  const sup = st.ride === 'sup'; // 立槳板：比衝浪板長、寬、厚
  const L = (sup ? 270 : 200) * S, T = (sup ? 18 : 14) * S, cx = px + st.facing * (sup ? 10 : 6) * S, cy = py + 5 * S, f = st.facing;
  c.globalAlpha = clamp(st.surf * 1.5);
  // 板子：尖的板頭朝前、圓的板尾在後，底下一片小舵
  c.fillStyle = '#2b2d42';
  c.beginPath(); c.moveTo(cx - f * L * 0.36, cy + T * 0.4); c.lineTo(cx - f * L * 0.3, cy + T * 1.5); c.lineTo(cx - f * L * 0.25, cy + T * 0.4); c.fill();
  c.beginPath();
  c.moveTo(cx + f * L * 0.5, cy - T * 0.35);
  c.quadraticCurveTo(cx + f * L * 0.3, cy - T * 0.55, cx, cy - T * 0.5);
  c.lineTo(cx - f * L * 0.42, cy - T * 0.5);
  c.quadraticCurveTo(cx - f * L * 0.52, cy, cx - f * L * 0.42, cy + T * 0.5);
  c.lineTo(cx, cy + T * 0.5);
  c.quadraticCurveTo(cx + f * L * 0.32, cy + T * 0.5, cx + f * L * 0.5, cy - T * 0.35);
  c.closePath();
  c.fillStyle = col; c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 2 * S; c.stroke();
  c.strokeStyle = stripe; c.lineWidth = 3.5 * S; c.lineCap = 'round';
  c.beginPath(); c.moveTo(cx - f * L * 0.38, cy - T * 0.05); c.lineTo(cx + f * L * 0.4, cy - T * 0.05); c.stroke();
  c.globalAlpha = 1;
  const an = draw();
  c.restore();
  if (!an) return an;
  const cs = Math.cos(a), sn = Math.sin(a);
  const P = (q) => (Array.isArray(q) ? [px + (q[0] - px) * cs - (q[1] - py) * sn, py - up + (q[0] - px) * sn + (q[1] - py) * cs] : q);
  return { ...an, head: P(an.head), hand: P(an.hand), mouth: P(an.mouth), hands: an.hands?.map(P), top: typeof an.top === 'number' ? an.top - up : an.top };
}

/**
 * 香蕉船和拖它的快艇（側面）：黃色的長香蕉管子（船頭往上翹、兩頭咖啡色的蒂頭），每個位子前面一個深色把手，
 * 底下兩側各一條小浮管；船頭一條繩子拉到前面快艇的船尾，快艇白色船身、彩色條紋、擋風玻璃、船尾的馬達，後面拖著白色水花。
 * st 是坐第一個位子的人（banana.x 是整條船的位置，第一個位子；後面的位子往船尾排）
 */
function drawBananaTow(c, st, S, t) {
  const b = st.banana, f = b.dir, gap = BANANA.gap * CHAR_SCALE, up = (st.surfUp ?? 0) * S, k = clamp(st.surf * 1.5);
  const bx = b.x, y0 = GROUND - up;
  const X = (dx) => bx + f * dx, Y = (dy) => y0 - dy * S;
  const tail = -((b.n - 1) * gap + 140 * S), nose = TOW.nose * S, h = 21, r = 18;
  c.save();
  c.globalAlpha = k; c.lineJoin = 'round'; c.lineCap = 'round';
  c.translate(bx, GROUND); c.rotate((st.surfTilt ?? 0) * f * 0.5); c.translate(-bx, -GROUND);
  // 快艇：在香蕉船前面一段繩子遠，自己也上下晃
  // 快艇照大人的大小畫（SB），和香蕉船一起起伏（船長跟著同一個節奏）
  const SB = CHAR_SCALE, rope = TOW.rope * SB, s0 = nose + rope, L = 230 * SB;
  const BX = (dx) => X(s0 + dx * SB), BY = (dy) => y0 - dy * SB;
  // 拖繩：從快艇船尾的拖架拉到香蕉船頭，中間微微下垂
  c.strokeStyle = '#f4f1e8'; c.lineWidth = 3.2 * S;
  c.beginPath(); c.moveTo(BX(4), BY(46)); c.quadraticCurveTo(X(nose + rope * 0.5), Y(h + 8) + 16 * S, X(nose + 6 * S), Y(h + r + 22)); c.stroke();
  // 快艇船尾的白色水花
  c.fillStyle = '#ffffff';
  for (let i = 0; i < 7; i++) {
    const ph = (t * 2.2 + i / 7) % 1;
    c.globalAlpha = k * (1 - ph) * 0.9;
    c.beginPath(); c.arc(BX(-10 - ph * 150), BY(4 + Math.sin(i * 2.1) * 6) - ph * 14 * S, (6 + ph * 10) * S, 0, Math.PI * 2); c.fill();
  }
  c.globalAlpha = k;
  // 馬達（船尾）
  c.fillStyle = '#2b2d42';
  c.beginPath(); c.moveTo(BX(4), BY(52)); c.lineTo(BX(-20), BY(52)); c.lineTo(BX(-24), BY(8)); c.lineTo(BX(-8), BY(-14)); c.lineTo(BX(4), BY(10)); c.closePath(); c.fill();
  // 船身：白色，往前翹的尖船頭，下半截一條紅色條紋
  const hull = [[0, 48], [230 * 0.62, 50], [230, 40], [230 * 0.9, 12], [230 * 0.55, -10], [0, -8]];
  c.beginPath(); hull.forEach(([dx, dy], i) => (i ? c.lineTo(BX(dx), BY(dy)) : c.moveTo(BX(dx), BY(dy)))); c.closePath();
  c.fillStyle = '#f7f9fc'; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 2.5 * S; c.stroke();
  c.fillStyle = '#e63946';
  c.beginPath(); c.moveTo(BX(0), BY(14)); c.lineTo(BX(230 * 0.88), BY(16)); c.lineTo(BX(230 * 0.82), BY(4)); c.lineTo(BX(0), BY(2)); c.closePath(); c.fill();
  // 擋風玻璃與駕駛座
  c.fillStyle = 'rgba(120,190,230,0.85)'; c.strokeStyle = '#2b2d42'; c.lineWidth = 2.5 * S;
  c.beginPath(); c.moveTo(BX(120), BY(50)); c.lineTo(BX(140), BY(84)); c.lineTo(BX(160), BY(50)); c.closePath(); c.fill(); c.stroke();
  // 駕駛座的椅背（船長坐在前面）
  c.fillStyle = '#2b2d42';
  c.beginPath(); c.moveTo(BX(30), BY(48)); c.lineTo(BX(36), BY(88)); c.lineTo(BX(48), BY(88)); c.lineTo(BX(50), BY(48)); c.closePath(); c.fill();
  // 方向盤：從船身伸出一根柱子，上面一個斜斜的圓盤（船長的手握在上面）
  c.strokeStyle = '#2b2d42'; c.lineWidth = 5 * S;
  c.beginPath(); c.moveTo(BX(112), BY(48)); c.lineTo(BX(106), BY(70)); c.stroke();
  c.lineWidth = 4 * S;
  c.beginPath(); c.ellipse(BX(104), BY(74), 5 * S, 13 * S, -0.3 * f, 0, Math.PI * 2); c.stroke();
  // 香蕉船底下兩側的小浮管（深一點的黃）
  c.fillStyle = '#e8b400';
  c.beginPath(); c.ellipse(X((tail + nose) / 2 - 10 * S), Y(7), Math.abs(nose - tail) / 2 - 10 * S, 9 * S, 0, 0, Math.PI * 2); c.fill();
  // 香蕉管子：長長的膠囊，船頭往上翹出一個尖尖的蒂頭
  c.beginPath();
  c.moveTo(X(tail), Y(h + r));
  c.lineTo(X(nose - 20 * S), Y(h + r));
  c.quadraticCurveTo(X(nose + 10 * S), Y(h + r + 2), X(nose + 18 * S), Y(h + r + 26));
  c.lineTo(X(nose + 30 * S), Y(h + r + 22));
  c.quadraticCurveTo(X(nose + 26 * S), Y(h - r + 2), X(nose - 20 * S), Y(h - r));
  c.lineTo(X(tail), Y(h - r));
  c.arc(X(tail), Y(h), r * S, Math.PI / 2, Math.PI * 1.5, f < 0);
  c.closePath();
  c.fillStyle = '#ffd23f'; c.fill(); c.strokeStyle = '#c99700'; c.lineWidth = 2.5 * S; c.stroke();
  // 亮面
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 4 * S;
  c.beginPath(); c.moveTo(X(tail + 10 * S), Y(h + r - 6)); c.lineTo(X(nose - 30 * S), Y(h + r - 6)); c.stroke();
  // 兩頭咖啡色的蒂頭
  c.fillStyle = '#6b4f2a';
  c.beginPath(); c.arc(X(nose + 24 * S), Y(h + r + 24), 6 * S, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(X(tail - r * S + 3 * S), Y(h), 5 * S, 0, Math.PI * 2); c.fill();
  // 每個位子前面一個把手
  c.strokeStyle = '#2b2d42'; c.lineWidth = 4 * S;
  for (let i = 0; i < b.n; i++) {
    const hx = -i * gap + 30 * S;
    c.beginPath(); c.moveTo(X(hx - 8 * S), Y(h + r)); c.quadraticCurveTo(X(hx), Y(h + r + 20), X(hx + 8 * S), Y(h + r)); c.stroke();
  }
  c.restore();
}

/**
 * 天鵝腳踏船（側面）：白色的船身、下半截角色的顏色，船頭一隻天鵝（彎彎的長脖子、橘色的嘴），
 * 騎的人後面一片椅背，腳前面一組踏板（曲柄跟著腳一起轉），船尾一個槳輪也跟著轉
 */
function drawPedalBoat(c, x, y, f, S, col, seatH, t, pedals = true) {
  const X = (dx) => x + f * dx * S, Y = (dy) => y - dy * S, deck = 38, sh = seatH / S;
  const w = t * Math.PI * 2 / PEDAL_STROKE;
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  // 船尾的槳輪：一圈槳片繞著輪軸轉，下半截在水裡
  const wx = X(-128), wy = Y(18), R = 30 * S;
  c.strokeStyle = '#8d6e4f'; c.lineWidth = 6 * S;
  for (let i = 0; i < 6; i++) {
    const a = w * 0.5 * f + (i * Math.PI) / 3;
    c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx + Math.cos(a) * R, wy + Math.sin(a) * R); c.stroke();
  }
  c.fillStyle = '#5c4632'; c.beginPath(); c.arc(wx, wy, 7 * S, 0, Math.PI * 2); c.fill();
  // 天鵝的脖子和頭（畫在船身後面，脖子從船頭長出來）
  c.strokeStyle = '#ffffff'; c.lineWidth = 20 * S;
  c.beginPath(); c.moveTo(X(92), Y(deck)); c.bezierCurveTo(X(150), Y(70), X(70), Y(110), X(112), Y(150)); c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.15)'; c.lineWidth = 2 * S;
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(X(116), Y(152), 15 * S, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#ff9f1c'; c.beginPath(); c.moveTo(X(126), Y(158)); c.lineTo(X(150), Y(148)); c.lineTo(X(126), Y(144)); c.closePath(); c.fill();
  c.fillStyle = '#1c1d2b'; c.beginPath(); c.arc(X(120), Y(157), 2.6 * S, 0, Math.PI * 2); c.fill();
  // 船身
  const hull = [[-122, deck + 6], [96, deck + 4], [128, deck - 4], [110, 2], [70, -10], [-100, -10], [-124, 6]];
  c.beginPath(); hull.forEach(([dx, dy], i) => (i ? c.lineTo(X(dx), Y(dy)) : c.moveTo(X(dx), Y(dy)))); c.closePath();
  c.fillStyle = '#f7f9fc'; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 2.5 * S; c.stroke();
  c.fillStyle = col;
  c.beginPath(); c.moveTo(X(-122), Y(14)); c.lineTo(X(116), Y(16)); c.lineTo(X(110), Y(2)); c.lineTo(X(70), Y(-10)); c.lineTo(X(-100), Y(-10)); c.lineTo(X(-124), Y(6)); c.closePath(); c.fill();
  // 天鵝的翅膀（船身側面的白色羽毛線）
  c.strokeStyle = 'rgba(160,170,190,0.7)'; c.lineWidth = 3 * S;
  for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(X(-90 + i * 26), Y(deck - 4)); c.quadraticCurveTo(X(-70 + i * 26), Y(22), X(-40 + i * 26), Y(24)); c.stroke(); }
  // 椅背（騎的人坐在前面）
  c.fillStyle = col;
  c.beginPath(); c.moveTo(X(-62), Y(deck)); c.lineTo(X(-58), Y(sh + 50)); c.quadraticCurveTo(X(-50), Y(sh + 58), X(-42), Y(sh + 50)); c.lineTo(X(-34), Y(deck)); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 2 * S; c.stroke();
  // 踏板：曲柄跟著腳一起轉（左右差半圈）
  if (!pedals) { c.restore(); return; }
  const cx = X(78), cy = Y(sh - 22), r = 13 * S;
  c.fillStyle = '#3a3d4d'; c.beginPath(); c.moveTo(X(70), Y(deck)); c.lineTo(X(74), Y(sh - 22)); c.lineTo(X(82), Y(sh - 22)); c.lineTo(X(86), Y(deck)); c.closePath(); c.fill();
  c.strokeStyle = '#2b2d42'; c.lineWidth = 4 * S;
  for (const ph of [0, Math.PI]) {
    const a = w * f + ph, px2 = cx + Math.cos(a) * r, py2 = cy + Math.sin(a) * r;
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(px2, py2); c.stroke();
    c.fillStyle = '#2b2d42'; c.fillRect(px2 - 7 * S, py2 - 2.5 * S, 14 * S, 5 * S);
  }
  c.restore();
}

/** 衝浪的浪：板子下面一片水（上緣在板子底下、跟著起伏），身後捲起白色浪頭，板尾拖出白色水花 */
function drawSurfWater(c, st, S, t, sea = false) {
  const k = st.surf, up = (st.surfUp ?? 0) * S, f = st.facing, w = 300 * S;
  const top = GROUND - up + 9 * S, x0 = st.x - w, x1 = st.x + w;
  c.save();
  // 身後的浪頭：比水面高一截的浪，頂上白色泡沫（衝浪才有；水上摩托車在平的海面上開）
  if (st.ride === 'surf') {
    c.globalAlpha = (sea ? 0.95 : 0.8) * k;
    const bx = st.x - f * 170 * S, crest = top - 70 * S;
    c.fillStyle = sea ? '#3a93d2' : '#4aaee2';
    c.beginPath();
    c.moveTo(bx - f * 130 * S, top + 10 * S);
    c.quadraticCurveTo(bx - f * 90 * S, crest - 6 * S, bx + f * 10 * S, crest);
    c.quadraticCurveTo(bx + f * 70 * S, crest + 4 * S, bx + f * 120 * S, top + 10 * S);
    c.closePath(); c.fill();
    c.strokeStyle = '#f4fbff'; c.lineWidth = 7 * S; c.lineCap = 'round';
    c.beginPath(); c.moveTo(bx - f * 95 * S, crest + 22 * S); c.quadraticCurveTo(bx - f * 60 * S, crest - 6 * S, bx + f * 10 * S, crest + 1 * S); c.quadraticCurveTo(bx + f * 40 * S, crest + 3 * S, bx + f * 52 * S, crest + 16 * S); c.stroke();
  }
  c.globalAlpha = (sea ? 0.95 : 0.8) * k;
  // 板子下的水
  c.beginPath();
  for (let i = 0; i <= 24; i++) { const x = lerp(x0, x1, i / 24), y = top + Math.sin(i * 1.3 + t * 5) * 3 * S; i ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.bezierCurveTo(x1 + 30 * S, GROUND + 10 * S, x1 - 40 * S, GROUND + 34 * S, st.x, GROUND + 34 * S);
  c.bezierCurveTo(x0 + 40 * S, GROUND + 34 * S, x0 - 30 * S, GROUND + 10 * S, x0, top);
  c.closePath();
  const g = c.createLinearGradient(0, top, 0, GROUND + 34 * S);
  if (sea) { g.addColorStop(0, '#3f9ad8'); g.addColorStop(1, '#2f8fd0'); } else { g.addColorStop(0, '#5ab8e8'); g.addColorStop(1, '#2f7fc4'); }
  c.fillStyle = g; c.fill();
  c.globalAlpha = 0.9 * k;
  c.strokeStyle = '#eaf8ff'; c.lineWidth = 4 * S;
  c.beginPath();
  for (let i = 2; i <= 22; i++) { const x = lerp(x0, x1, i / 24), y = top + Math.sin(i * 1.3 + t * 5) * 3 * S; i > 2 ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.stroke();
  // 板尾拖出的水花（水上摩托車噴得又高又遠）
  c.fillStyle = '#ffffff';
  const jet = st.ride === 'jetski';
  for (let i = 0; i < (jet ? 16 : 8); i++) {
    const ph = (t * (jet ? 3.4 : 2.6) + i * (jet ? 0.157 : 0.29)) % 1, x = st.x - f * ((jet ? 115 : 90) + ph * (jet ? 220 : 120) + (i % 3) * 14) * S, y = top - (14 + (i % 4) * 7) * (jet ? 2.2 : 1) * S * Math.sin(Math.PI * ph);
    c.globalAlpha = (1 - ph) * 0.9 * k;
    c.beginPath(); c.arc(x, y, (4 + (i % 3) * 2.5) * S, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

/**
 * 水上摩托車（側面）：白色船身、下半截是角色的顏色，尖尖的船頭朝前；深色座位在中間（上緣是 seatH），
 * 前面一根轉向柱和把手（騎的人雙手往前握著）。(x, y) 是騎的人腳底（水面）的位置
 */
function drawJetski(c, x, y, f, S, col, seatH) {
  const X = (dx) => x + f * dx * S, Y = (dy) => y - dy * S;
  const deck = Math.max(30, seatH / S - 26);
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  // 轉向柱與把手（畫在船身後面）
  c.strokeStyle = '#3a3d4d'; c.lineWidth = 9 * S;
  c.beginPath(); c.moveTo(X(50), Y(deck)); c.lineTo(X(64), Y(seatH / S + 64)); c.stroke();
  c.lineWidth = 7 * S; c.strokeStyle = '#2b2d42';
  c.beginPath(); c.moveTo(X(52), Y(seatH / S + 66)); c.lineTo(X(76), Y(seatH / S + 62)); c.stroke();
  // 船身
  const hull = [[-112, deck], [70, deck - 2], [118, deck - 10], [146, 6], [70, -10], [-112, -6]];
  c.beginPath(); hull.forEach(([dx, dy], i) => (i ? c.lineTo(X(dx), Y(dy)) : c.moveTo(X(dx), Y(dy)))); c.closePath();
  c.fillStyle = '#f7f9fc'; c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 2.5 * S; c.stroke();
  // 下半截的顏色
  const low = [[-112, 8], [128, 14], [146, 6], [70, -10], [-112, -6]];
  c.beginPath(); low.forEach(([dx, dy], i) => (i ? c.lineTo(X(dx), Y(dy)) : c.moveTo(X(dx), Y(dy)))); c.closePath();
  c.fillStyle = col; c.fill();
  // 船頭的擋風罩
  c.beginPath(); c.moveTo(X(62), Y(deck - 1)); c.quadraticCurveTo(X(72), Y(deck + 20), X(96), Y(deck - 6)); c.closePath();
  c.fillStyle = '#2b2d42'; c.fill();
  // 座位：圓角的深色長條
  const s0 = -82, s1 = 34, top = seatH / S;
  c.beginPath();
  c.moveTo(X(s0), Y(deck)); c.lineTo(X(s0), Y(top - 8)); c.quadraticCurveTo(X(s0), Y(top), X(s0 + 10), Y(top));
  c.lineTo(X(s1 - 12), Y(top)); c.quadraticCurveTo(X(s1), Y(top), X(s1 + 6), Y(deck)); c.closePath();
  c.fillStyle = '#2b2d42'; c.fill();
  c.restore();
}

/** 獨木舟（側面）：細長、兩頭尖尖翹起的船身，上半截角色的顏色、中間一條白線，騎的人腰部有一圈深色的船艙口 */
function drawKayak(c, x, y, f, S, col, stripe) {
  const X = (dx) => x + f * dx * S, Y = (dy) => y - dy * S, L = 165, top = 30;
  c.save();
  c.beginPath();
  c.moveTo(X(-L), Y(top + 8));
  c.quadraticCurveTo(X(-L * 0.55), Y(top - 2), X(0), Y(top));
  c.quadraticCurveTo(X(L * 0.55), Y(top - 2), X(L), Y(top + 8));
  c.quadraticCurveTo(X(L * 0.7), Y(-12), X(0), Y(-12));
  c.quadraticCurveTo(X(-L * 0.7), Y(-12), X(-L), Y(top + 8));
  c.closePath();
  c.fillStyle = col; c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 2.5 * S; c.stroke();
  c.strokeStyle = stripe === '#ffffff' ? '#ffffff' : 'rgba(255,255,255,0.85)'; c.lineWidth = 3.5 * S; c.lineCap = 'round';
  c.beginPath(); c.moveTo(X(-L * 0.85), Y(top * 0.45)); c.quadraticCurveTo(X(0), Y(top * 0.3), X(L * 0.85), Y(top * 0.45)); c.stroke();
  // 船艙口：腰部一圈深色的邊
  c.fillStyle = '#2b2d42';
  c.beginPath(); c.ellipse(X(-4), Y(top + 1), 46 * S, 7 * S, 0, 0, Math.PI * 2); c.fill();
  c.restore();
}

/**
 * 立槳的單頭長槳：桿子從上面的手穿過下面的手往下延伸，頂端一小截 T 字握把，底端一片長槳葉；
 * 槳葉低於水面時濺起水花（水面以下的部分畫淡一點，看起來插在水裡）
 */
function drawSupPaddle(c, hands, S, water, t, k) {
  const [a, b] = hands[0][1] < hands[1][1] ? hands : [hands[1], hands[0]];
  let dx = b[0] - a[0], dy = b[1] - a[1];
  const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
  if (dy < 0.35) { dy = 0.35; dx = Math.sign(dx || 1) * Math.sqrt(1 - dy * dy); } // 桿子不會比這更平
  // 長度：槳葉插到水面下一截；收槳時提起來離開水面
  const L = clamp((water + (24 - 60 * supLift(t)) * S - a[1]) / dy, 150 * S, 330 * S), top = [a[0] - dx * 14 * S, a[1] - dy * 14 * S], end = [a[0] + dx * L, a[1] + dy * L];
  const bl = 52 * S, bs = [end[0] - dx * bl, end[1] - dy * bl];
  c.save();
  c.globalAlpha = clamp(k * 1.5);
  c.lineCap = 'round';
  c.strokeStyle = '#3a3d4d'; c.lineWidth = 5.5 * S;
  c.beginPath(); c.moveTo(...top); c.lineTo(...bs); c.stroke();
  // T 字握把
  c.lineWidth = 6 * S;
  c.beginPath(); c.moveTo(top[0] - dy * 9 * S, top[1] + dx * 9 * S); c.lineTo(top[0] + dy * 9 * S, top[1] - dx * 9 * S); c.stroke();
  // 槳葉：細長的水滴形，水面下的部分淡一點
  const blade = () => {
    c.save(); c.translate(...bs); c.rotate(Math.atan2(dy, dx));
    c.beginPath(); c.moveTo(0, -5 * S); c.quadraticCurveTo(bl * 0.6, -13 * S, bl, -9 * S); c.quadraticCurveTo(bl + 6 * S, 0, bl, 9 * S); c.quadraticCurveTo(bl * 0.6, 13 * S, 0, 5 * S); c.closePath();
    c.fillStyle = '#ffb703'; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 2 * S; c.stroke();
    c.restore();
  };
  const R = 400 * S;
  c.save(); c.beginPath(); c.rect(end[0] - R, water - R, 2 * R, R); c.clip(); blade(); c.restore();
  c.save(); c.beginPath(); c.rect(end[0] - R, water, 2 * R, R); c.clip(); c.globalAlpha *= 0.4; blade(); c.restore();
  if (end[1] > water) {
    // 插進水裡的地方濺起水花
    const wx = a[0] + dx * ((water - a[1]) / dy);
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 5; i++) {
      const ph = (t * 2.6 + i * 0.2) % 1;
      c.globalAlpha = (1 - ph) * 0.85 * k;
      c.beginPath(); c.arc(wx + (i - 2) * 7 * S, water - 4 * S - ph * 22 * S, (2.5 + (i % 2) * 2) * S, 0, Math.PI * 2); c.fill();
    }
  }
  c.restore();
}

/**
 * 雙頭槳：桿子在胸前，跟著划水的節奏左右輪流往下斜（側面看是一頭往前下方插進水裡、再往後撥），
 * 插進水裡的那一頭濺起水花。KAYAK_STROKE 秒划一下（左右各一槳），和 rig.js 手臂的節奏一樣
 */
function drawPaddle(c, x, y, f, S, seatH, t, k) {
  const w = Math.sin(t * Math.PI * 2 / KAYAK_STROKE), L = 150 * S;
  const cx = x + f * (40 + 22 * w) * S, cy = y - seatH - 96 * S;
  const a = 0.62 * w; // 正的：前面那頭往下
  const dx = Math.cos(a) * L * f, dy = Math.sin(a) * L;
  const e1 = [cx + dx, cy + dy], e0 = [cx - dx, cy - dy];
  c.save();
  c.globalAlpha *= 1;
  c.strokeStyle = '#3a3d4d'; c.lineWidth = 6 * S; c.lineCap = 'round';
  c.beginPath(); c.moveTo(...e0); c.lineTo(...e1); c.stroke();
  for (const [e, s2] of [[e0, -1], [e1, 1]]) {
    c.save(); c.translate(...e); c.rotate(a * f + (f < 0 ? Math.PI : 0));
    c.fillStyle = '#ffb703'; c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 2 * S;
    c.beginPath(); c.ellipse(s2 * 16 * S, 0, 26 * S, 11 * S, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.restore();
  }
  // 插進水裡的那一頭濺起水花
  const low = e1[1] > e0[1] ? e1 : e0;
  if (low[1] > y - 30 * S) {
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 5; i++) {
      const ph = (t * 3 + i * 0.2) % 1;
      c.globalAlpha = (1 - ph) * 0.85 * k;
      c.beginPath(); c.arc(low[0] + (i - 2) * 8 * S, y - 22 * S - ph * 26 * S, (3 + (i % 2) * 2) * S, 0, Math.PI * 2); c.fill();
    }
  }
  c.restore();
}
