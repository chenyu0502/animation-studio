// 道具與特效的形狀。
import { RNG, TAU, circlePts, ellipsePts, rectPts, roundRectPts, seg, shade, EZ, xform } from './core.js';
import { EXTRA_PROPS, fluentArt } from './fluent.js';
import { EMOTE_FX, drawEmote } from './emote.js';
import { propM, propPx2d } from './propsize.js';
import { drawDome, drawSandbox, drawSeesaw, drawSpringer, drawSlide, drawSwing } from './rides.js';

/**
 * 畫一個道具，(x, y) 是拿著的位置（手或嘴）或地上的位置。
 * real：s 是人物的縮放（CHAR_SCALE × sizeK），有真實大小（propsize.js）的道具照人物身高換算大小
 */
export function drawProp(pt, p, x, y, s = 1, facing = 1, spin = 0, real = false) {
  const k = p.id ?? p.kind, c = p.color;
  const eat = p.eatK ?? 0;
  const sz = s * (1 - eat * 0.6);
  const R = (P) => (spin ? xform(P, x, y, spin) : P);
  // 看書（手上的書帶著翻頁進度 flip）：畫成攤開、會翻頁的書；平常拿著的書照舊用書的圖
  if (p.kind === 'book' && p.flip != null) return drawOpenBook(pt, k, x, y, real && propM('openbook') ? propPx2d('openbook', sz) : 76 * sz, c ?? '#3b6fd4', p.flip);
  // 看報紙：畫成攤開、會翻頁的報紙（顏色照 Fluent 的報紙圖）
  if (p.kind === 'newspaper' && p.flip != null) return drawOpenBook(pt, k, x, y, real && propM('newspaper') ? propPx2d('newspaper', sz) : 82 * sz, null, p.flip, PAPER_LOOK);
  if (artProp(pt, p, x, y, sz, facing, spin, real)) return;
  switch (p.kind) {
    case 'ball': {
      const col = c ?? '#e0473c';
      pt.fill(R(circlePts(x, y - 2, 22 * sz, 24)), col, { key: k });
      pt.fill(R(ellipsePts(x, y - 2, 22 * sz, 7 * sz, 0.3, 18)), '#ffffff', { key: k + 's', outline: false });
      break;
    }
    case 'snowball': {
      // 滾過的雪球會變大：在地上時底部貼地，舉在頭上時在手的上方
      const r = 20 * sz * (p.scale ?? 1), cy = p.ground ? y - r + 8 * s : p.lift ? y - r * 0.8 : y;
      const P = (Q) => (p.spin && p.ground ? xform(Q, x, cy, p.spin) : R(Q));
      pt.fill(P(circlePts(x, cy, r, r > 40 ? 36 : 20)), '#ffffff', { key: k });
      if (r > 30) {
        // 大雪球：滾進去的紋路，滾動時跟著轉
        for (let i = 0; i < 3; i++) pt.line(P([[x - r * 0.5 + i * r * 0.35, cy - r * 0.55 + i * 0.3 * r], [x - r * 0.2 + i * r * 0.35, cy - r * 0.4 + i * 0.3 * r]]), '#cfdbe6', Math.max(2, r * 0.05), { key: k + 'l' + i, outline: false });
      }
      break;
    }
    case 'snowman': drawSnowman(pt, k, x, y, s, p.hat !== false); break;
    case 'sandcastle': drawSandcastle(pt, k, x, y + 6, s, p.build ?? 1); break;
    case 'hoop': drawHoop(pt, k, x, y, s, facing); break;
    case 'chair': case 'sofa': case 'bench': case 'beachmat': drawSeat(pt, p, k, x, y + 6, s, facing); break;
    case 'swing': drawSwing({ pt }, p, k, x, y + 6, s, facing, p.ang ?? 0); break;
    case 'dome': drawDome({ pt }, p, k, x, y + 6, s); break;
    case 'springer': drawSpringer({ pt }, p, k, x, y + 6, s, facing, p.ang ?? 0); break;
    case 'sandbox': drawSandbox({ pt }, p, k, x, y + 6, s, p.sand ?? 0.25); break;
    case 'seesaw': drawSeesaw({ pt }, p, k, x, y + 6, s, p.ang ?? 0); break;
    case 'slide': drawSlide({ pt }, p, k, x, y + 6, s, facing); break;
    case 'chest': drawChest(pt, p, k, x, y + 6, s); break;
    case 'dock': drawDock(pt, p, k, x, y + 6, s); break;
    case 'boat': drawBoat(pt, p, k, x, y + 6, s, facing); break;
    case 'snowhat': drawSnowHat(pt, k, x, y, s, R); break;
    case 'fish': {
      const col = c ?? '#7fb6d8', f = facing;
      pt.fill(R(ellipsePts(x + 6 * f * sz, y, 34 * sz, 15 * sz, 0, 22)), col, { key: k });
      pt.fill(R([[x - 24 * f * sz, y], [x - 46 * f * sz, y - 16 * sz], [x - 46 * f * sz, y + 16 * sz]]), shade(col, -0.15), { key: k + 't' });
      pt.fill(R(circlePts(x + 26 * f * sz, y - 4 * sz, 3.5 * sz, 8)), '#2b2730', { key: k + 'e', outline: false });
      break;
    }
    case 'bone':
      pt.fill(R(roundRectPts(x - 26 * sz, y - 6 * sz, 52 * sz, 12 * sz, 6 * sz)), '#f4f1ea', { key: k });
      for (const dx of [-26, 26]) for (const dy of [-7, 7]) pt.fill(R(circlePts(x + dx * sz, y + dy * sz, 9 * sz, 12)), '#f4f1ea', { key: k + dx + dy });
      break;
    case 'gift': {
      const col = c ?? '#e0473c';
      pt.fill(R(rectPts(x - 26 * sz, y - 40 * sz, 52 * sz, 42 * sz)), col, { key: k });
      pt.fill(R(rectPts(x - 5 * sz, y - 40 * sz, 10 * sz, 42 * sz)), '#f2c230', { key: k + 'r', outline: false });
      pt.fill(R(ellipsePts(x - 10 * sz, y - 46 * sz, 12 * sz, 7 * sz, -0.5, 12)), '#f2c230', { key: k + 'b1' });
      pt.fill(R(ellipsePts(x + 10 * sz, y - 46 * sz, 12 * sz, 7 * sz, 0.5, 12)), '#f2c230', { key: k + 'b2' });
      break;
    }
    case 'cake':
      pt.fill(R(roundRectPts(x - 34 * sz, y - 36 * sz, 68 * sz, 38 * sz, 8 * sz)), '#f6d0a8', { key: k });
      pt.fill(R(roundRectPts(x - 34 * sz, y - 40 * sz, 68 * sz, 14 * sz, 7 * sz)), '#ffffff', { key: k + 'c' });
      pt.fill(R(circlePts(x, y - 48 * sz, 8 * sz, 12)), '#e0473c', { key: k + 's' });
      break;
    case 'flower':
      pt.line(R([[x, y + 4 * sz], [x, y - 40 * sz]]), '#4fa35a', 5 * sz, { key: k + 'st' });
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; pt.fill(R(circlePts(x + Math.cos(a) * 11 * sz, y - 44 * sz + Math.sin(a) * 11 * sz, 9 * sz, 12)), c ?? '#f08bb0', { key: k + i }); }
      pt.fill(R(circlePts(x, y - 44 * sz, 7 * sz, 10)), '#f2c230', { key: k + 'c' });
      break;
    case 'balloon':
      pt.line([[x, y], [x + 4, y - 90 * sz]], '#5a5a5a', 2.5, { key: k + 'str' });
      pt.fill(ellipsePts(x + 4, y - 130 * sz, 32 * sz, 40 * sz, 0, 24), c ?? '#e0473c', { key: k });
      break;
    case 'star': {
      const P = [];
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, r = (i % 2 ? 11 : 26) * sz; P.push([x + Math.cos(a) * r, y - 20 * sz + Math.sin(a) * r]); }
      pt.fill(R(P), c ?? '#f2c230', { key: k });
      break;
    }
    case 'heart': pt.fill(R(heartPts(x, y - 20 * sz, 26 * sz)), c ?? '#e8506a', { key: k }); break;
    case 'book':
      pt.fill(R(rectPts(x - 28 * sz, y - 36 * sz, 56 * sz, 40 * sz)), c ?? '#3b6fd4', { key: k });
      pt.fill(R(rectPts(x - 22 * sz, y - 30 * sz, 44 * sz, 6 * sz)), '#ffffff', { key: k + 'l', outline: false });
      break;
    case 'apple':
      pt.fill(R(circlePts(x, y - 16 * sz, 20 * sz, 20)), c ?? '#e0473c', { key: k });
      pt.fill(R(ellipsePts(x + 8 * sz, y - 40 * sz, 9 * sz, 5 * sz, -0.6, 10)), '#4fa35a', { key: k + 'l' });
      break;
    case 'icecream':
      pt.fill(R([[x - 16 * sz, y - 30 * sz], [x + 16 * sz, y - 30 * sz], [x, y + 10 * sz]]), '#d9a35a', { key: k + 'cone' });
      pt.fill(R(circlePts(x, y - 40 * sz, 20 * sz, 18)), c ?? '#f8c8d8', { key: k });
      break;
    case 'umbrella':
      pt.line([[x, y + 10], [x, y - 120 * sz]], '#4a4a4a', 5, { key: k + 'h' });
      pt.fill([[x - 90 * sz, y - 110 * sz], [x, y - 170 * sz], [x + 90 * sz, y - 110 * sz]], c ?? '#3b6fd4', { key: k });
      break;
    default: pt.fill(circlePts(x, y, 18 * sz, 16), c ?? '#f2c230', { key: k });
  }
}

/** 雪人的大小（倍數）；compile.js 算帽子、打中的高度也用它 */
export const SNOWMAN_K = 1.05;
/** 雪人：三顆雪球、紅蘿蔔鼻子、笑咪咪的眼睛與嘴；hat 為 false 時帽子已經被打飛 */
/**
 * 椅子、沙發、長椅（gy 是地面）。椅面在 SEAT_H 下面一點，坐下的人骨盆在 SEAT_H，屁股剛好壓在椅面上。
 * 椅子是側面（椅背在 facing 的反方向），沙發、長椅是正面，坐的位子見 script.js 的 SEATS。
 */
function drawSeat(pt, p, k, x, gy, s, facing) {
  const top = gy - 47 * s, R = (X, Y, w, h, r) => roundRectPts(X, Y, w, h, r);
  if (p.kind === 'chair') {
    const wood = p.color ?? '#a8703f', dark = shade(wood, -0.22), f = facing || 1, back = x - 30 * s * f;
    // 後腳、椅背（在人的背後），前腳、椅面
    pt.fill(rectPts(back - 3.5 * s, top - 64 * s, 7 * s, 64 * s + (gy - top)), dark, { key: k + 'b' });
    pt.fill(R(back - (f > 0 ? 2 : 10) * s, top - 60 * s, 12 * s, 40 * s, 4 * s), wood, { key: k + 'bp' });
    pt.fill(rectPts(x + 22 * s * f - 3.5 * s, top, 7 * s, gy - top), dark, { key: k + 'f' });
    pt.fill(R(x - 34 * s, top - 3 * s, 64 * s, 9 * s, 3 * s).map(([X, Y]) => [x + (X - x) * f, Y]), wood, { key: k + 's' });
    return;
  }
  if (p.kind === 'sofa') {
    const col = p.color ?? '#5a7ac4', dark = shade(col, -0.18), hw = 228 * s;
    for (const dx of [-hw + 14 * s, hw - 20 * s]) pt.fill(rectPts(x + dx, gy - 8 * s, 6 * s, 8 * s), '#4a3a30', { key: k + 'l' + Math.sign(dx) });
    pt.fill(R(x - hw + 18 * s, top - 58 * s, 2 * hw - 36 * s, 64 * s, 16 * s), dark, { key: k + 'bk' });
    pt.fill(R(x - hw + 18 * s, top - 4 * s, 2 * hw - 36 * s, gy - 8 * s - top + 4 * s, 8 * s), col, { key: k + 'base' });
    for (let i = 0; i < 3; i++) pt.fill(R(x - hw + 24 * s + i * (2 * hw - 48 * s) / 3, top - 8 * s, (2 * hw - 48 * s) / 3 - 4 * s, 14 * s, 6 * s), shade(col, 0.1), { key: k + 'c' + i });
    for (const sx of [-1, 1]) pt.fill(R(sx < 0 ? x - hw : x + hw - 30 * s, top - 26 * s, 30 * s, gy - 8 * s - top + 26 * s, 12 * s), dark, { key: k + 'a' + sx });
    return;
  }
  if (p.kind === 'beachmat') {
    // 沙灘墊：遮陽傘（傘柱在人的背後，紅白相間的傘面）＋ 鋪在沙上的條紋墊子（從側面看是一條有厚度的墊子，上面露出一點）
    const hw = 290 * s, col = p.color ?? '#4fa3e8', px = x - 6 * s, ph = 420 * s, cw = 250 * s, ty = gy - ph;
    pt.fill(rectPts(px - 4 * s, ty, 8 * s, ph + 4 * s), '#f4f4f4', { key: k + 'pole' });
    // 傘面：從傘尖往下的 6 片，外緣越往兩邊越低，每片中間往上凹一點
    const edge = (u) => ty + 40 * s + 70 * s * Math.abs(u / cw) ** 1.6;
    for (let i = 0; i < 6; i++) {
      const a0 = -cw + (i * 2 * cw) / 6, a1 = a0 + (2 * cw) / 6, am = (a0 + a1) / 2;
      pt.fill([[px, ty - 22 * s], [px + a1, edge(a1)], [px + am, edge(am) - 9 * s], [px + a0, edge(a0)]], i % 2 ? '#ffffff' : '#ef5a4a', { key: k + 'u' + i });
    }
    pt.fill(circlePts(px, ty - 24 * s, 7 * s, 10), '#f4f4f4', { key: k + 'tip' });
    pt.fill([[x - hw, gy + 2 * s], [x + hw, gy + 2 * s], [x + hw - 16 * s, gy - 10 * s], [x - hw + 16 * s, gy - 10 * s]], col, { key: k + 'mat' });
    for (let i = 0; i < 5; i++) { const cx = x - hw + 40 * s + i * (2 * hw - 80 * s) / 4; pt.fill(rectPts(cx - 7 * s, gy - 10 * s, 14 * s, 12 * s), '#ffffff', { key: k + 'st' + i, outline: false }); }
    return;
  }
  // 長椅：木條椅面、椅背，兩端鐵腳
  const wood = p.color ?? '#9a6a3f', iron = '#3c3f46', hw = 160 * s;
  for (const sx of [-1, 1]) {
    pt.fill(rectPts(x + sx * (hw - 12 * s) - 4 * s, top - 50 * s, 8 * s, 50 * s + (gy - top)), iron, { key: k + 'leg' + sx });
  }
  for (let i = 0; i < 2; i++) pt.fill(R(x - hw, top - 50 * s + i * 20 * s, 2 * hw, 12 * s, 3 * s), wood, { key: k + 'bk' + i });
  pt.fill(R(x - hw, top - 2 * s, 2 * hw, 10 * s, 3 * s), wood, { key: k + 's' });
}

/**
 * 沙堡（正面）：build 0～1 是堆好了多少。先堆出一小堆沙，再往上長出中間的高塔、兩邊的小塔，
 * 塔頂的城垛、城門，最後插上小紅旗。每個部分從底部往上長（SANDCASTLE_PARTS 和 3D 的 makeSandcastle 同一份）
 */
export const SANDCASTLE_PARTS = {
  mound: [0, 0.3], main: [0.3, 0.6], door: [0.58, 0.66], sides: [0.55, 0.82], crenel: [0.78, 0.9], flag: [0.9, 1],
};
export const partK = (b, name) => { const [a, z] = SANDCASTLE_PARTS[name]; return Math.max(0, Math.min(1, (b - a) / (z - a))); };
function drawSandcastle(pt, k, x, gy, s, b) {
  if (b <= 0.01) return;
  const sand = '#e9c98b', side = '#d7b274', dark = '#a9824a', K = (n) => partK(b, n);
  const box = (X0, X1, y0, h, c, key) => { if (h > 0.5 * s) pt.fill(rectPts(x + X0 * s, gy - (y0 + h) * s, (X1 - X0) * s, h * s), c, { key: k + key }); };
  // 一堆沙（梯形）
  const mh = 22 * K('mound');
  if (mh > 0.5) pt.fill([[x - 88 * s, gy], [x + 88 * s, gy], [x + 74 * s, gy - mh * s], [x - 74 * s, gy - mh * s]], side, { key: k + 'mound' });
  // 兩邊的小塔、中間的高塔
  const sh = 45 * K('sides'), mt = 70 * K('main');
  box(-76, -46, 22, sh, side, 'sl'); box(46, 76, 22, sh, side, 'sr');
  box(-28, 28, 22, mt, sand, 'main');
  // 城垛
  const ch = 11 * K('crenel');
  for (const [i, [c0, c1, base]] of [[-28, -16, 92], [-6, 6, 92], [16, 28, 92], [-76, -66, 67], [-56, -46, 67], [46, 56, 67], [66, 76, 67]].entries()) box(c0, c1, base, ch, i < 3 ? sand : side, 'cr' + i);
  // 城門
  const dh = 26 * K('door');
  if (dh > 0.5) pt.fill(roundRectPts(x - 10 * s, gy - (22 + dh) * s, 20 * s, dh * s, Math.min(10, dh / 2) * s), dark, { key: k + 'door' });
  // 小紅旗
  const fk = K('flag');
  if (fk > 0) {
    const top = gy - (103 + 34 * fk) * s;
    pt.fill(rectPts(x - 1.5 * s, top, 3 * s, 34 * fk * s), '#7a5a3a', { key: k + 'pole' });
    pt.fill([[x + 1.5 * s, top], [x + 1.5 * s + 24 * fk * s, top + 7 * s], [x + 1.5 * s, top + 14 * s]], '#e2463a', { key: k + 'flag' });
  }
}

/**
 * 寶箱：木頭箱身、金色箍條與鎖頭，弧形箱蓋。p.open 0～1：打開時箱蓋往後掀起來（畫在箱身後面），露出裡面的金光
 */
function drawChest(pt, p, k, x, gy, s) {
  const wood = p.color ?? '#9a5b2e', dark = shade(wood, -0.25), gold = '#e8b93c', hw = 45 * s, bh = 34 * s, top = gy - bh, o = p.open ?? 0;
  const R = (X, Y, w, h, r) => roundRectPts(X, Y, w, h, r);
  if (o > 0) {
    // 掀起來的箱蓋（背面朝前、在箱身後面），裡面的金光
    const lh = 22 * s * o;
    pt.fill(R(x - hw, top - lh - 4 * s, 2 * hw, lh + 6 * s, 6 * s), dark, { key: k + 'lid' });
    pt.fill(rectPts(x - hw, top - lh - 4 * s, 2 * hw, 4 * s), gold, { key: k + 'lidg', outline: false });
    pt.fill(ellipsePts(x, top - 2 * s, hw * 0.9, 7 * s * o, 0, 20), '#ffe27a', { key: k + 'glow', outline: false });
  }
  pt.fill(R(x - hw, top, 2 * hw, bh, 4 * s), wood, { key: k });
  for (const dx of [-0.62, 0.62]) pt.fill(rectPts(x + dx * hw - 4 * s, top, 8 * s, bh), gold, { key: k + 'b' + dx, outline: false });
  pt.fill(rectPts(x - hw, gy - 6 * s, 2 * hw, 4 * s), dark, { key: k + 'base', outline: false });
  if (o <= 0) {
    // 關著的弧形箱蓋與鎖頭
    pt.fill(R(x - hw - 2 * s, top - 18 * s, 2 * hw + 4 * s, 22 * s, 11 * s), shade(wood, 0.06), { key: k + 'lid' });
    for (const dx of [-0.62, 0.62]) pt.fill(rectPts(x + dx * hw - 4 * s, top - 17 * s, 8 * s, 21 * s), gold, { key: k + 'lb' + dx, outline: false });
    pt.fill(R(x - 7 * s, top - 6 * s, 14 * s, 16 * s, 3 * s), gold, { key: k + 'lock' });
    pt.fill(circlePts(x, top + 1 * s, 2.2 * s, 8), '#4a3218', { key: k + 'kh', outline: false });
  } else pt.fill(rectPts(x - hw, top, 2 * hw, 4 * s), gold, { key: k + 'rim', outline: false });
}

/** 碼頭：木頭棧橋（木板平台、一排木樁、繫船的繩子），和 3D 的 dock_long 一樣寬 */
function drawDock(pt, p, k, x, gy, s) {
  const wood = p.color ?? '#a8703f', dark = shade(wood, -0.25), hw = 240 * s, top = gy - 46 * s;
  // 木樁：中間的比木板低，只有兩端的高出來繫繩子
  for (let i = 0; i < 5; i++) { const up = i === 0 || i === 4 ? 34 : 0; pt.fill(rectPts(x - hw + 10 * s + i * (2 * hw - 34 * s) / 4, top - up * s, 14 * s, gy - top + up * s), dark, { key: k + 'post' + i }); }
  pt.fill(rectPts(x - hw, top, 2 * hw, 16 * s), wood, { key: k + 'deck' });
  for (let i = 1; i < 12; i++) pt.line([[x - hw + i * (2 * hw) / 12, top + 2 * s], [x - hw + i * (2 * hw) / 12, top + 14 * s]], dark, 2 * s, { key: k + 'pl' + i, outline: false });
  for (const sx of [-1, 1]) pt.line([[x + sx * (hw - 17 * s), top - 26 * s], [x + sx * (hw - 60 * s), top]], '#d9c49a', 3 * s, { key: k + 'rope' + sx, outline: false });
}

/** 小船：木頭划船（和 3D 的 boat 一樣），側面，船頭朝 facing，船裡斜放一支槳 */
function drawBoat(pt, p, k, x, gy, s, facing) {
  const wood = p.color ?? '#8a5a3c', f = facing || 1, L = 190 * s, H = 52 * s;
  const X = (dx) => x + dx * f;
  pt.line([[X(-60 * s), gy - H - 30 * s], [X(70 * s), gy - 14 * s]], '#c9a060', 6 * s, { key: k + 'oar' });
  pt.fill([[X(-L), gy - H], [X(L + 26 * s), gy - H - 14 * s], [X(L - 30 * s), gy - 6 * s], [X(-L + 24 * s), gy - 6 * s]], wood, { key: k + 'hull' });
  pt.fill([[X(-L), gy - H], [X(L + 26 * s), gy - H - 14 * s], [X(L + 18 * s), gy - H - 2 * s], [X(-L + 4 * s), gy - H + 10 * s]], shade(wood, 0.25), { key: k + 'rim', outline: false });
  pt.line([[X(-L + 14 * s), gy - 26 * s], [X(L - 4 * s), gy - 30 * s]], shade(wood, -0.25), 3 * s, { key: k + 'plank', outline: false });
}

function drawSnowman(pt, k, x, y, s, hat) {
  const S = s * SNOWMAN_K;
  const ball = (cy, r, i) => pt.fill(circlePts(x, y - cy * S, r * S, 30), '#ffffff', { key: k + 'b' + i });
  ball(38, 42, 0); ball(102, 32, 1); ball(150, 24, 2);
  // 笑咪咪的眼睛（彎彎的線）
  for (const dx of [-9, 9]) pt.line([[x + (dx - 5) * S, y - 154 * S], [x + dx * S, y - 158 * S], [x + (dx + 5) * S, y - 154 * S]], '#2b2730', 3 * S, { key: k + 'e' + dx });
  pt.fill([[x + 1 * S, y - 149 * S], [x + 22 * S, y - 145 * S], [x + 1 * S, y - 142 * S]], '#f08a2c', { key: k + 'n' });
  pt.line([[x - 11 * S, y - 138 * S], [x - 4 * S, y - 133 * S], [x + 4 * S, y - 133 * S], [x + 11 * S, y - 138 * S]], '#2b2730', 3 * S, { key: k + 'm' });
  for (const [cy, i] of [[112, 0], [96, 1], [80, 2]]) pt.fill(circlePts(x, y - cy * S, 3.5 * S, 8), '#2b2730', { key: k + 'd' + i, outline: false });
  pt.line([[x - 30 * S, y - 108 * S], [x - 58 * S, y - 128 * S]], '#7a5232', 4 * S, { key: k + 'a1' });
  pt.line([[x + 30 * S, y - 108 * S], [x + 58 * S, y - 126 * S]], '#7a5232', 4 * S, { key: k + 'a2' });
  pt.fill(roundRectPts(x - 24 * S, y - 128 * S, 48 * S, 9 * S, 4 * S), '#d8473c', { key: k + 'sc' });
  if (hat) drawSnowHat(pt, k + 'h', x, y - 168 * S, s, (P) => P);
}
/** 雪人的黑色高帽（底部中心在 (x, y)） */
function drawSnowHat(pt, k, x, y, s, R) {
  const S = s * SNOWMAN_K;
  pt.fill(R(rectPts(x - 21 * S, y - 5 * S, 42 * S, 7 * S)), '#2b2730', { key: k + 'br' });
  pt.fill(R(rectPts(x - 13 * S, y - 32 * S, 26 * S, 28 * S)), '#2b2730', { key: k + 'tp' });
  pt.fill(R(rectPts(x - 13 * S, y - 12 * S, 26 * S, 5 * S)), '#d8473c', { key: k + 'bd', outline: false });
}

/**
 * 擴充道具貼 Fluent Emoji 圖；畫風也可以用 style.propArt 換掉基本道具的圖。
 * 每種道具的 [高度, 錨點在圖片高度的哪裡（1＝底部、0.5＝中心）, 錨點相對 y 的位移]，都是 sz 單位，
 * 大小和位置對齊程式畫的版本，拿在手上、丟出去、被吃掉縮小都不用另外處理。
 */
const ART_BOX = {
  ball: [50, 0.5, -2], fish: [64, 0.5, 0], bone: [54, 0.5, 0], gift: [58, 1, 2], cake: [66, 1, 2], flower: [66, 1, 2],
  balloon: [170, 1, 0], star: [56, 0.5, -20], heart: [54, 0.5, -20], book: [52, 1, 4], apple: [46, 1, 4], icecream: [70, 1, 10],
  umbrella: [190, 1, 10],
  ...Object.fromEntries(Object.entries(EXTRA_PROPS).map(([k, e]) => [k, [e[3], e[4], e[5]]])),
};
/**
 * 籃球架（側面，籃框朝 facing）：柱子、伸出去的橫桿、籃板（側面看是一片窄板，畫一點斜面）、
 * 橘色籃框（橢圓）和白色籃網。尺寸和 compile.js 的 HOOP 一致（s = CHAR_SCALE）。
 */
function drawHoop(pt, k, x, y, s, f) {
  const rimY = y - 330 * s, rx = x + f * 75 * s, bx = x + f * 42 * s, top = rimY - 95 * s;
  pt.fill(rectPts(x - 7 * s, top - 10 * s, 14 * s, y - top + 10 * s), '#5b6470', { key: k + 'pole' });
  pt.fill(rectPts(x - 34 * s, y - 8 * s, 68 * s, 10 * s), '#3f4650', { key: k + 'base' });
  pt.fill([[x, top + 8 * s], [bx, top + 18 * s], [bx, top + 30 * s], [x, top + 22 * s]], '#5b6470', { key: k + 'arm' });
  // 籃板：側面稍微斜一點，看得到板面和紅框
  pt.fill([[bx - 6 * s, top], [bx + 6 * s, top - 8 * s], [bx + 6 * s, rimY + 6 * s], [bx - 6 * s, rimY + 14 * s]], '#f4f6f8', { key: k + 'board' });
  pt.line([[bx, top + 30 * s], [bx, rimY - 4 * s]], '#d8473c', 4 * s, { key: k + 'bl', outline: false });
  // 籃網：上寬下窄的幾條線
  const net = [];
  for (let i = 0; i <= 4; i++) { const a = -1 + i / 2; net.push([[rx + a * 28 * s, rimY], [rx + a * 16 * s, rimY + 42 * s]]); }
  net.forEach((P, i) => pt.line(P, '#ffffff', 2.2 * s, { key: k + 'n' + i, outline: false }));
  pt.line([[rx - 22 * s, rimY + 20 * s], [rx + 22 * s, rimY + 20 * s]], '#ffffff', 2 * s, { key: k + 'nh', outline: false });
  pt.line([[rx - 17 * s, rimY + 40 * s], [rx + 17 * s, rimY + 40 * s]], '#ffffff', 2 * s, { key: k + 'nh2', outline: false });
  // 籃框
  pt.line(ellipsePts(rx, rimY, 30 * s, 7 * s, 0, 24).concat([[rx + 30 * s, rimY]]), '#f07a2c', 5 * s, { key: k + 'rim' });
  pt.line([[bx, rimY], [rx - f * 30 * s, rimY]], '#f07a2c', 5 * s, { key: k + 'rb', outline: false });
}

/**
 * 攤開的書（正面朝鏡頭）：L 是攤開的總寬度，中心在手上面一點。後面是硬殼封面，左右兩頁往中間的書背微微往下凹，
 * 頁面上幾行字、左頁一張小插圖。翻頁（flip 0～1）：右頁那一張繞書背翻到左邊，寬度照 cos 變窄再變寬，翻到一半時抬高、顏色暗一點（翻起來的背光面）
 */
function drawOpenBook(pt, k, x, y, L, col, flip, look = BOOK_LOOK) {
  const w = L / 2, h = L * look.h, cx = x, top = y - h * 0.62, bot = top + h, sag = h * look.sag;
  const { ink, paper, back, pic } = look;
  // 一頁：從書背 (cx) 到外側 ex，外側高 lift；書背那邊往下凹 sag
  const page = (ex, lift = 0) => [[cx, top + sag], [ex, top - lift], [ex, bot - lift], [cx, bot + sag]];
  if (col) pt.fill([[cx - w - L * 0.03, top - h * 0.04], [cx + w + L * 0.03, top - h * 0.04], [cx + w + L * 0.03, bot + h * 0.06], [cx - w - L * 0.03, bot + h * 0.06]], col, { key: k + 'bc' });
  const lines = (ex, from, n, key, lift = 0) => {
    for (let i = from; i < n; i++) {
      const v = 0.18 + i * 0.11, x0 = cx + (ex - cx) * 0.14, x1 = cx + (ex - cx) * 0.86, y0 = top + sag + (bot - top) * v, y1 = top - lift + (bot - top) * v;
      pt.line([[x0, lerp2(y0, y1, 0.14)], [x1, lerp2(y0, y1, 0.86)]], ink, Math.max(1, L * 0.012), { key: k + key + i, outline: false });
    }
  };
  pt.fill(page(cx - w), paper, { key: k + 'bl' });
  pt.fill([[cx - w * 0.78, top + h * 0.12], [cx - w * 0.32, top + h * 0.11], [cx - w * 0.32, top + h * 0.33], [cx - w * 0.78, top + h * 0.34]], pic, { key: k + 'bp', outline: false });
  // 報紙：兩頁上方各一條粗標題
  if (look.head) for (const sd of [-1, 1]) pt.line([[cx + sd * w * 0.14, top + sag * 0.4 + h * 0.07], [cx + sd * w * 0.86, top + h * 0.07]], look.head, Math.max(2, L * 0.03), { key: k + 'bh' + sd, outline: false });
  lines(cx - w, 3, 8, 'll');
  pt.fill(page(cx + w), paper, { key: k + 'br' });
  lines(cx + w, 0, 8, 'lr');
  if (flip > 0 && flip < 0.97) {
    const a = flip * Math.PI, ex = cx + w * Math.cos(a), lift = Math.sin(a) * h * 0.08;
    pt.fill(page(ex, lift), flip < 0.5 ? paper : back, { key: k + 'bt' });
    if (Math.abs(Math.cos(a)) > 0.25) lines(ex, 0, 8, 'lt', lift);
  }
  pt.line([[cx, top + sag], [cx, bot + sag]], col ? shade(col, -0.25) : look.fold, Math.max(1.5, L * 0.015), { key: k + 'bs', outline: false });
}
const lerp2 = (a, b, t) => a + (b - a) * t;
/** 攤開的書、報紙的樣子：h 高寬比、sag 書背往下凹多少、紙和字的顏色、翻起來的背面、插圖（照片）、粗標題、摺線 */
const BOOK_LOOK = { h: 0.66, sag: 0.05, ink: '#9a8f80', paper: '#fbf6e8', back: '#ece4d0', pic: '#7fb0d8' };
const PAPER_LOOK = { h: 0.68, sag: 0.03, ink: '#998ea4', paper: '#f3eef8', back: '#ddd6e4', pic: '#a99fb3', head: '#6f6580', fold: '#b4acbc' };

/** 道具的圖往 y 下面延伸多少（sz 單位）：球這類置中對齊的圖，放在地上時下半顆在 y 下面 */
export const propFoot = (kind) => { const b = ART_BOX[kind]; return b ? b[2] + b[0] * (1 - b[1]) : 0; };
function artProp(pt, p, x, y, sz, facing, spin, real) {
  const box = ART_BOX[p.kind];
  // 擴充道具沒有程式畫的版本：畫風沒有提供圖時一律用 Fluent 平面版
  const im = box && (pt.style?.propArt?.(p.kind, facing < 0) ?? (EXTRA_PROPS[p.kind] ? fluentArt(EXTRA_PROPS[p.kind][0], '', facing < 0) : null));
  if (!im || sz <= 0) return false;
  const asp = im.width / im.height;
  // 真實大小：圖的最長邊 ＝ 道具真實大小 ÷ 人物身高 × 人物的像素高度；偏移量跟著同比例縮放
  if (real && propM(p.kind)) sz = propPx2d(p.kind, sz) / Math.max(1, asp) / box[0];
  const [h, ay, dy] = box, H = h * sz, Wd = H * asp;
  const c = pt.ctx;
  c.save();
  c.translate(x, y); if (spin) c.rotate(spin);
  c.drawImage(im, -Wd / 2, dy * sz - H * ay, Wd, H);
  c.restore();
  return true;
}

export function heartPts(x, y, r) {
  const P = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU, hx = 16 * Math.sin(a) ** 3, hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
    P.push([x + (hx / 16) * r, y + (hy / 16) * r]);
  }
  return P;
}

const FX_DUR = { impact: 0.45, sparkle: 1.2, hearts: 1.8, confetti: 2.4, question: 1.6, exclaim: 1.2, zzz: 2.5, sweat: 1.2, smoke: 0.8, flash: 0.4, fireworks: 2.6, rainbow: 3, lightning: 1.4 };
export const fxDuration = (e) => e.dur ?? FX_DUR[e.kind] ?? (EMOTE_FX[e.kind] ? 2 : 1);

/**
 * 畫風提供粒子圖（style.fxArt，白色圖片上色）時，撞擊、閃亮、煙霧改用圖片。
 * 回傳 false 表示沒有圖片或不是這三種，照原本的形狀畫。
 */
function particleEffect(pt, e, at, u, t, R) {
  const c = pt.ctx;
  const blit = (name, color, x, y, size, alpha, rot = 0, glow = false) => {
    const im = pt.style?.fxArt?.(name, color);
    if (!im || size <= 0 || alpha <= 0) return !!im;
    c.save();
    c.globalAlpha *= Math.min(1, alpha);
    if (glow) c.globalCompositeOperation = 'lighter';
    c.translate(x, y); c.rotate(rot);
    c.drawImage(im, -size / 2, -size / 2, size, size);
    c.restore();
    return true;
  };
  switch (e.kind) {
    case 'impact': {
      // 光芒爆開＋向外擴散的衝擊波圈
      const g = EZ.o(u), a = 1 - u;
      if (!blit('star_09', '#fff2a0', at.x, at.y, 170 + g * 230, a * 1.2, u * 0.8, true)) return false;
      blit('circle_02', '#ffffff', at.x, at.y, 90 + g * 320, a * 0.9);
      return true;
    }
    case 'sparkle': {
      if (!pt.style?.fxArt?.('star_06', '#fff4a8')) return false;
      for (let i = 0; i < 7; i++) {
        const ph = seg(u, i * 0.07, i * 0.07 + 0.5), s = Math.sin(ph * Math.PI);
        if (s <= 0) continue;
        blit(['star_06', 'star_07', 'star_08'][i % 3], '#fff4a8', at.x + R.r(-120, 120), at.y + R.r(-140, 40), 80 * s, 1, t * 1.5 + i, true);
      }
      return true;
    }
    case 'smoke': {
      if (!pt.style?.fxArt?.('smoke_01', '#efe9df')) return false;
      const g = EZ.o(u);
      for (let i = 0; i < 6; i++) {
        blit(['smoke_01', 'smoke_02', 'smoke_04', 'smoke_07', 'smoke_08'][i % 5], '#efe9df', at.x + (i - 2.5) * 34 * (1 + g), at.y + 36 - g * 50 - Math.abs(i - 2.5) * 6,
          (110 + R.r(0, 50)) * (0.6 + g * 0.9), (1 - u) * 0.95, R.r(0, TAU) + u * 0.6);
      }
      return true;
    }
    default: return false;
  }
}

/** 特效（世界座標，at = 錨點 {x, y}，u = 0..1 的進度） */
export function drawEffect(pt, e, at, u, t) {
  const R = RNG('fx', e.kind, e.t);
  const k = 'fx' + e.kind + e.t;
  // 動態表情（問號、驚嘆號、愛心、燈泡、音符…）：Noto 的 Lottie 動畫；愛心另外保留飄上去的小愛心
  // 像素風：頭上的表情改成 Kenney 的像素泡泡（放大倍數取整數，一開始跳出來、最後縮小消失）
  const bubble = pt.style?.emoteArt?.(e.kind);
  if (bubble) {
    const n = u < 0.06 || u > 0.94 ? 1 : 2, s = bubble.height * 5 * n; // 5：像素風一個小畫布像素的世界座標寬
    const c = pt.ctx; c.save(); c.imageSmoothingEnabled = false;
    c.drawImage(bubble, at.x + 70 - s / 2, at.y - 150 - s / 2 + Math.round(Math.sin((t - e.t) * 3)) * 5, s, s);
    c.restore();
    if (e.kind !== 'hearts') return;
  } else if (EMOTE_FX[e.kind]) { drawEmote(pt.ctx, e.kind, at, u, t - e.t); if (e.kind !== 'hearts') return; }
  if (e.kind === 'flash') {
    // 相機閃光：相機的位置一團白光、四道光芒，很快消失
    const c = pt.ctx, a = (1 - u) ** 2, r = 40 + EZ.o(u) * 120;
    c.save(); c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(at.x, at.y, 0, at.x, at.y, r * 2);
    g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.35, `rgba(255,250,220,${a * 0.6})`); g.addColorStop(1, 'rgba(255,250,220,0)');
    c.fillStyle = g; c.fillRect(at.x - r * 2, at.y - r * 2, r * 4, r * 4);
    c.fillStyle = `rgba(255,255,255,${a})`;
    for (let i = 0; i < 4; i++) {
      const ang = i * Math.PI / 2 + Math.PI / 4, L = r * 2.2, w = 7;
      c.beginPath(); c.moveTo(at.x + Math.cos(ang) * L, at.y + Math.sin(ang) * L); c.lineTo(at.x + Math.cos(ang + Math.PI / 2) * w, at.y + Math.sin(ang + Math.PI / 2) * w);
      c.lineTo(at.x - Math.cos(ang) * L, at.y - Math.sin(ang) * L); c.lineTo(at.x - Math.cos(ang + Math.PI / 2) * w, at.y - Math.sin(ang + Math.PI / 2) * w); c.fill();
    }
    c.restore();
    return;
  }
  if (particleEffect(pt, e, at, u, t, R)) return;
  switch (e.kind) {
    case 'impact': {
      const g = EZ.o(u), a = 1 - u;
      const P = [];
      for (let i = 0; i < 16; i++) { const ang = (i / 16) * TAU + 0.2, r = (i % 2 ? 26 : 70) * (0.6 + g * 0.8); P.push([at.x + Math.cos(ang) * r, at.y + Math.sin(ang) * r]); }
      pt.fill(P, '#fff4a8', { key: k, alpha: a });
      for (let i = 0; i < 8; i++) { const ang = (i / 8) * TAU, r0 = 60 + g * 60, r1 = r0 + 40; pt.line([[at.x + Math.cos(ang) * r0, at.y + Math.sin(ang) * r0], [at.x + Math.cos(ang) * r1, at.y + Math.sin(ang) * r1]], '#ffffff', 7, { key: k + i, alpha: a }); }
      break;
    }
    case 'sparkle':
      for (let i = 0; i < 6; i++) {
        const ph = seg(u, i * 0.08, i * 0.08 + 0.5), s = Math.sin(ph * Math.PI) * 22;
        if (s <= 0) continue;
        const x = at.x + R.r(-120, 120), y = at.y + R.r(-130, 40);
        pt.fill([[x, y - s], [x + s * 0.28, y - s * 0.28], [x + s, y], [x + s * 0.28, y + s * 0.28], [x, y + s], [x - s * 0.28, y + s * 0.28], [x - s, y], [x - s * 0.28, y - s * 0.28]], '#fff4a8', { key: k + i, outline: false, glow: true });
      }
      break;
    case 'hearts':
      for (let i = 0; i < 5; i++) {
        const ph = seg(u, i * 0.1, i * 0.1 + 0.6);
        if (ph <= 0 || ph >= 1) continue;
        pt.fill(heartPts(at.x + R.r(-80, 80) + Math.sin(ph * 6) * 12, at.y - 20 - ph * 160, 18 * (1 - ph * 0.3)), '#e8506a', { key: k + i, alpha: 1 - ph * 0.6 });
      }
      break;
    case 'confetti':
      for (let i = 0; i < 70; i++) {
        const x = at.x + R.r(-700, 700) + Math.sin(t * 3 + i) * 20, y = -40 + (u * 1.3 + R.r(-0.3, 0)) * 1200;
        pt.fill(xform(rectPts(x - 7, y - 4, 14, 8), x, y, t * 4 + i), R.pick(['#e0473c', '#f2c230', '#3b6fd4', '#4fa35a', '#f08bb0', '#8a5cc7']), { key: k + i, outline: false });
      }
      break;
    case 'question': case 'exclaim': {
      const s = EZ.back(seg(u, 0, 0.25)) * (1 - seg(u, 0.8, 1));
      pt.text(e.kind === 'question' ? '?' : '!', at.x + 50, at.y - 70 + Math.sin(t * 8) * 4, 90 * s, { key: k, color: e.kind === 'question' ? '#3b6fd4' : '#e0473c', world: true });
      break;
    }
    case 'zzz':
      for (let i = 0; i < 3; i++) {
        const ph = (u * 3 + i / 3) % 1;
        pt.text('Z', at.x + 40 + ph * 70, at.y - 40 - ph * 120, (26 + i * 10) * (1 - ph * 0.3), { key: k + i, color: '#5a6ac4', world: true, alpha: 1 - ph });
      }
      break;
    case 'sweat':
      pt.fill(ellipsePts(at.x - 55, at.y - 30 + u * 30, 9, 14, 0.2, 14), '#8fd0f4', { key: k, alpha: 1 - u });
      break;
    case 'smoke':
      for (let i = 0; i < 7; i++) { const g = EZ.o(u); pt.fill(circlePts(at.x + (i - 3) * 30 * (1 + g), at.y + 40 - g * 40 - Math.abs(i - 3) * 6, (24 + R.r(0, 16)) * (0.6 + g * 0.6), 16), '#f4f1ea', { key: k + i, alpha: 1 - u, outline: false }); }
      break;
    default: break;
  }
}
