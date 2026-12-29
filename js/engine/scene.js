// 六個場景。每個場景分成遠景、中景、地面三層（鏡頭移動時遠景移得慢，有景深感）。
// 只描述「有什麼形狀、什麼顏色」，怎麼上色、要不要描邊交給畫風。
import { GROUND, RNG, W, H, circlePts, ellipsePts, hash, isIndoor, rectPts, roundRectPts, mix, shade, TAU } from './core.js';

/**
 * 畫風提供背景圖（style.bgArt）時，樹、雲、房子等改貼圖片；目前只有像素風提供（Kenney 像素零件），沒有對應圖片的照樣用程式畫。
 * 圖片下緣中心對齊 (x, y)、高度 h（世界座標）；回傳 false 表示沒有圖片，呼叫端照原本的形狀畫。
 * pt.tone 是夜晚、黃昏、雨天的調色（CSS filter），由畫風先做成調好色的圖片快取（每次畫都套 filter 太慢）。
 */
function stamp(pt, name, x, y, h, o = {}) {
  const img = pt.style?.bgArt?.(name, o.tint, pt.tone, o);
  if (!img) return false;
  // 像素圖：放大倍數取整數（像素風一個圖片像素 = 小畫布的整數個像素），不會出現粗細不一的像素
  // 超過 3 倍會變成粗糙的大色塊（巨大的蘑菇、棒棒糖），改回程式畫
  if (img.pixel) {
    const n = Math.max(1, Math.round(h / (img.height * PIXEL_WORLD)));
    if (n > 3) return false;
    h = n * img.height * PIXEL_WORLD;
  }
  const w = img.pixel ? h * img.width / img.height : (o.w ?? h * img.width / img.height);
  const c = pt.ctx;
  c.save();
  c.globalAlpha *= o.alpha ?? 1;
  // flip：左右鏡射；skew：以底部為軸左右傾斜（海草搖擺）
  c.translate(x, y);
  if (o.skew) c.transform(1, 0, -o.skew, 1, 0, 0);
  if (o.flip) c.scale(-1, 1);
  c.drawImage(img, -w * (o.ax ?? 0.5), -h * (o.ay ?? 1), w, h);
  c.restore();
  return true;
}
/** 像素風小畫布的一個像素等於幾個世界座標單位（styles/pixel.js：384 / 1920） */
const PIXEL_WORLD = 5;
const CITY_ART = ['office-building', 'convenience-store', 'hotel', 'school', 'department-store', 'house', 'hospital', 'post-office',
  'bank', 'classical-building', 'church'];
/** 橫向重複的遠景帶（山、丘陵）：下緣在 y，從 x0 鋪到 x1 */
function band(pt, name, x0, x1, y, h, tint) {
  const img = pt.style?.bgArt?.(name, tint);
  if (!img) return false;
  const w = h * img.width / img.height;
  for (let x = x0; x < x1; x += w - 2) stamp(pt, name, x, y, h, { ax: 0, w, tint });
  return true;
}

/** 黑板上的粉筆算式：1 + 2 = 3（用筆畫線畫，不靠字型） */
const STROKES = { 1: [[[0.3, 0.2], [0.5, 0], [0.5, 1]]], 2: [[[0.1, 0.2], [0.35, 0], [0.7, 0.15], [0.7, 0.4], [0.1, 1], [0.85, 1]]], 3: [[[0.1, 0], [0.75, 0], [0.4, 0.4], [0.75, 0.65], [0.6, 0.95], [0.1, 1]]],
  '+': [[[0.5, 0.2], [0.5, 0.8]], [[0.2, 0.5], [0.8, 0.5]]], '=': [[[0.2, 0.38], [0.8, 0.38]], [[0.2, 0.62], [0.8, 0.62]]] };
function chalkMath(pt, x, y, s, c) {
  [...'1+2=3'].forEach((ch, i) => STROKES[ch].forEach((P, j) => pt.line(P.map(([px, py]) => [x + i * s * 1.15 + px * s, y - s / 2 + py * s]), c, s * 0.09, { key: 'cm' + i + j, outline: false })));
}
/** 招牌上的 MARKET（用筆畫線畫，不靠字型） */
const LETTERS = { M: [[[0, 1], [0, 0], [0.4, 0.6], [0.8, 0], [0.8, 1]]], A: [[[0, 1], [0.4, 0], [0.8, 1]], [[0.15, 0.65], [0.65, 0.65]]], R: [[[0, 1], [0, 0], [0.6, 0], [0.7, 0.25], [0.6, 0.5], [0, 0.5]], [[0.35, 0.5], [0.75, 1]]],
  K: [[[0, 0], [0, 1]], [[0.7, 0], [0, 0.55]], [[0.2, 0.42], [0.75, 1]]], E: [[[0.7, 0], [0, 0], [0, 1], [0.7, 1]], [[0, 0.5], [0.6, 0.5]]], T: [[[0, 0], [0.8, 0]], [[0.4, 0], [0.4, 1]]] };
function signMarket(pt, x, y, s, c) {
  [...'MARKET'].forEach((ch, i) => LETTERS[ch].forEach((P, j) => pt.line(P.map(([px, py]) => [x + (i * 1.12 + px) * s, y + py * s]), c, s * 0.17, { key: 'sg' + i + j, outline: false })));
}
/** 粗管子：遊樂設施的鐵管 */
const pipe = (pt, P, c, w, key) => pt.line(P, c, w, { key, outline: false });
/** 鞦韆：兩側 A 字腳、橫桿、兩個座位前後擺（正面看：繩子變長變短、座位忽大忽小） */
function pgSwings(pt, x, y, dim, t) {
  const top = y - 400, w = 440, red = dim('#e0523f', 0.3), chain = dim('#7d8a92', 0.3);
  for (const [i, sx] of [[0, x], [1, x + w]]) { pipe(pt, [[sx + 46, y - 14], [sx, top]], red, 15, 'swE' + i); pipe(pt, [[sx - 46, y + 8], [sx, top]], red, 15, 'swA' + i); pipe(pt, [[sx - 24, y - 190], [sx + 25, y - 200]], red, 10, 'swB' + i); }
  pipe(pt, [[x - 14, top], [x + w + 14, top]], dim('#f2c230', 0.3), 18, 'swT');
  [[130, 0], [310, 1.9]].forEach(([dx, ph], i) => {
    const a = Math.sin(t * 1.7 + ph) * 0.4, L = 300 * Math.cos(a), k = 1 + Math.sin(a) * 0.12, cx = x + dx, sy = top + L;
    pipe(pt, [[cx - 40, top], [cx - 40 * k, sy]], chain, 4, 'swC' + i); pipe(pt, [[cx + 40, top], [cx + 40 * k, sy]], chain, 4, 'swD' + i);
    pt.fill(roundRectPts(cx - 50 * k, sy - 4, 100 * k, 18 * k, 7), dim(i ? '#4fa35a' : '#3b8fe0', 0.3), { key: 'swS' + i });
  });
}
/** 溜滑梯：平台有屋頂，左邊梯子、右邊滑道 */
function pgSlide(pt, x, y, dim) {
  const deck = y - 215, blue = dim('#3b8fe0', 0.3), yel = dim('#f2c230', 0.3), red = dim('#e0523f', 0.3);
  pipe(pt, [[x - 92, y + 4], [x - 4, deck]], yel, 13, 'slL'); // 梯子
  for (let k = 1; k < 5; k++) { const u = k / 5; pipe(pt, [[x - 92 + 88 * u - 8, y + 4 - (y + 4 - deck) * u], [x - 92 + 88 * u + 34, y + 4 - (y + 4 - deck) * u]], yel, 9, 'slR' + k); }
  pipe(pt, [[x - 58, y + 4], [x + 30, deck]], yel, 13, 'slL2');
  for (const [i, px] of [[0, x + 8], [1, x + 152]]) pt.fill(rectPts(px - 9, deck - 180, 18, y - deck + 184), blue, { key: 'slP' + i });
  pt.fill(rectPts(x + 18, deck - 78, 124, 78), dim('#7cc6ee', 0.3), { key: 'slW' });
  pt.fill(circlePts(x + 80, deck - 40, 24, 22), dim('#e8f6fb', 0.3), { key: 'slO' });
  pt.fill(roundRectPts(x - 14, deck, 190, 20, 6), yel, { key: 'slD' });
  pt.fill([[x - 34, deck - 170], [x + 80, deck - 262], [x + 194, deck - 170]], red, { key: 'slT' });
  // 滑道：從平台往右下，尾端拉平
  const P = [], Q = []; for (let k = 0; k <= 14; k++) { const u = k / 14, e = u * u * (3 - 2 * u); P.push([x + 160 + u * 330, deck + 4 + e * 172]); Q.unshift([x + 160 + u * 330, deck + 38 + e * 172]); }
  pt.fill([...P, ...Q], dim('#f08a2c', 0.3), { key: 'slC' });
  pipe(pt, P.map(([a, b]) => [a, b - 2]), dim('#ffb866', 0.3), 9, 'slE');
  pipe(pt, [[x + 330, deck + 112], [x + 330, y + 2]], blue, 13, 'slS'); pipe(pt, [[x + 464, deck + 200], [x + 464, y + 2]], blue, 13, 'slS2');
}
/** 蹺蹺板：慢慢上下 */
function pgSeesaw(pt, x, y, dim, t) {
  const a = Math.sin(t * 0.9) * 0.13, c = Math.cos(a), s = Math.sin(a), py = y - 62, at = (u, v) => [x + u * c - v * s, py + u * s + v * c];
  pt.fill([[x - 36, y + 6], [x - 10, py - 4], [x + 10, py - 4], [x + 36, y + 6]], dim('#3b8fe0', 0.3), { key: 'ssB' });
  pt.fill([at(-180, -9), at(180, -9), at(180, 9), at(-180, 9)], dim('#4fa35a', 0.3), { key: 'ssP' });
  for (const [i, d] of [[0, -1], [1, 1]]) {
    pt.fill([at(d * 176, -20), at(d * 124, -20), at(d * 124, -8), at(d * 176, -8)], dim('#f2c230', 0.3), { key: 'ssS' + i });
    pipe(pt, [at(d * 104, -8), at(d * 104, -52)], dim('#e0523f', 0.3), 9, 'ssH' + i);
  }
  pt.fill(circlePts(x, py, 12, 14), dim('#f2c230', 0.3), { key: 'ssC' });
}
/** 半圓攀爬架 */
function pgDome(pt, x, y, r, dim, key) {
  const cols = ['#e0523f', '#f2c230', '#3b8fe0'];
  [1, 0.62, 0.2].forEach((k, i) => pipe(pt, Array.from({ length: 17 }, (_, j) => { const a = Math.PI * (1 + j / 16); return [x + Math.cos(a) * r * k, y + Math.sin(a) * r]; }), dim(cols[i], 0.3), 11, key + 'v' + i));
  [0.36, 0.7].forEach((h, i) => { const w = Math.sqrt(1 - h * h) * r; pipe(pt, Array.from({ length: 9 }, (_, j) => { const u = j / 8 * 2 - 1; return [x + u * w, y - h * r + (1 - u * u) * 12]; }), dim('#4fa35a', 0.3), 10, key + 'h' + i); });
}
/** 彈簧小馬 */
function pgRider(pt, x, y, dim, t) {
  const o = Math.sin(t * 1.3) * 4, c = dim('#8a5cc7', 0.3);
  pipe(pt, Array.from({ length: 11 }, (_, k) => [x + (k % 2 ? 18 : -18) + (o * k) / 10, y + 4 - k * 5.4]), dim('#5a636e', 0.3), 7, 'rdS');
  pt.fill(ellipsePts(x + o, y - 82, 62, 30, 0, 24), c, { key: 'rdB' });
  pt.fill([[x + o + 26, y - 92], [x + o + 48, y - 158], [x + o + 98, y - 146], [x + o + 96, y - 118], [x + o + 70, y - 116], [x + o + 58, y - 74]], c, { key: 'rdH' });
  pt.fill([[x + o + 22, y - 98], [x + o + 34, y - 168], [x + o + 52, y - 164], [x + o + 40, y - 92]], dim('#f2c230', 0.3), { key: 'rdM' });
  pt.fill(circlePts(x + o + 72, y - 138, 5, 10), '#2b2730', { key: 'rdE', outline: false });
  pt.fill(roundRectPts(x + o - 40, y - 118, 56, 14, 6), dim('#f2c230', 0.3), { key: 'rdT' });
}
/** 沙坑：木框、沙堆、水桶和鏟子 */
function pgSandbox(pt, x, y, dim) {
  pt.fill([[x + 20, y - 20], [x + 90, y - 58], [x + 150, y - 34], [x + 210, y - 50], [x + 280, y - 20]], dim('#f0d596', 0.3), { key: 'sbS' });
  pt.fill([[x + 196, y - 74], [x + 244, y - 74], [x + 236, y - 24], [x + 204, y - 24]], dim('#e0523f', 0.3), { key: 'sbB' });
  pipe(pt, [[x + 74, y - 44], [x + 48, y - 104]], dim('#3b8fe0', 0.3), 9, 'sbH');
  pt.fill(roundRectPts(x, y - 26, 300, 32, 6), dim('#b9804a', 0.3), { key: 'sbF' });
}
const GOODS = ['#e0473c', '#3b8fe0', '#f2c230', '#4fa35a', '#f08a2c', '#8a5cc7', '#f08bb0', '#45b8b0'];
/** 超市貨架：三層，每一層放同一種形狀（盒子、罐頭、瓶子）的商品，前緣有價格條 */
function shopShelf(pt, R, x, w, key, dim) {
  const top = 385, bot = 790, step = 130;
  pt.fill(roundRectPts(x, top, w, bot - top, 6), dim('#c9d1d4', 0.3), { key: key + 'b' });
  pt.fill(rectPts(x + 10, top + 10, w - 20, bot - top - 24), dim('#8f9ba1', 0.3), { key: key + 'i', outline: false });
  for (let r = 0; r < 3; r++) {
    const base = top + 128 + r * step, kind = (r + hash(key)) % 3, n = 6, gw = (w - 32) / n;
    for (let k = 0; k < n; k++) {
      const c = dim(GOODS[(hash(key) + r * 3 + (k >> 1)) % GOODS.length], 0.3), gx = x + 16 + k * gw, g = key + r + k;
      if (kind === 0) { const h = R.r(66, 84); pt.fill(rectPts(gx + 3, base - h, gw - 6, h), c, { key: g }); pt.fill(rectPts(gx + 8, base - h * 0.62, gw - 16, h * 0.26), dim('#ffffff', 0.3), { key: g + 'l', outline: false }); }
      else if (kind === 1) { pt.fill(roundRectPts(gx + 5, base - 58, gw - 10, 58, 7), c, { key: g }); pt.fill(rectPts(gx + 5, base - 42, gw - 10, 18), dim('#fff6dc', 0.3), { key: g + 'l', outline: false }); }
      else { const m = gx + gw / 2; pt.fill([[m - 5, base - 84], [m + 5, base - 84], [m + 6, base - 64], [m + 16, base - 50], [m + 16, base], [m - 16, base], [m - 16, base - 50], [m - 6, base - 64]], c, { key: g }); pt.fill(rectPts(m - 6, base - 90, 12, 10), dim('#ffffff', 0.3), { key: g + 'l', outline: false }); }
    }
    pt.fill(rectPts(x + 4, base, w - 8, 13), dim('#fff3c4', 0.3), { key: key + 'p' + r, outline: false });
    for (let k = 0; k < 3; k++) pt.fill(rectPts(x + 24 + k * (w - 40) / 3, base + 2, 30, 9), dim('#e0473c', 0.3), { key: key + 'pt' + r + k, outline: false });
  }
}
/** 飲料冰箱：玻璃門後面一瓶瓶飲料，裡面有燈 */
function shopFridge(pt, x, w, key, dim) {
  pt.fill(roundRectPts(x, 365, w, 425, 10), dim('#f4f7f8', 0.3), { key: key + 'b' });
  pt.fill(rectPts(x + 14, 378, w - 28, 26), dim('#3b8fe0', 0.2), { key: key + 't', outline: false });
  pt.fill(rectPts(x + 14, 414, w - 28, 346), '#d6f1fa', { key: key + 'g', outline: false });
  for (let r = 0; r < 3; r++) {
    const base = 522 + r * 114;
    for (let k = 0; k < 7; k++) {
      const m = x + 38 + k * (w - 76) / 6, c = GOODS[(r * 2 + (k >> 1) + hash(key)) % GOODS.length];
      pt.fill([[m - 5, base - 78], [m + 5, base - 78], [m + 6, base - 60], [m + 13, base - 48], [m + 13, base], [m - 13, base], [m - 13, base - 48], [m - 6, base - 60]], c, { key: key + r + k, outline: false });
      pt.fill(rectPts(m - 13, base - 34, 26, 14), '#ffffff', { key: key + r + k + 'l', outline: false });
    }
    pt.fill(rectPts(x + 14, base, w - 28, 7), '#9fb4bd', { key: key + 's' + r, outline: false });
  }
  pt.fill(rectPts(x + w / 2 - 6, 408, 12, 356), dim('#f4f7f8', 0.3), { key: key + 'm', outline: false });
  for (const s of [-1, 1]) {
    pt.fill(roundRectPts(x + w / 2 + s * 16 - 4, 540, 8, 90, 4), dim('#7d8a92', 0.3), { key: key + 'h' + s, outline: false });
    const gx = x + w / 2 + s * w * 0.24; pt.fill([[gx - 30, 760], [gx + 30, 414], [gx + 52, 414], [gx - 8, 760]], '#ffffff', { key: key + 'r' + s, outline: false, alpha: 0.28 });
  }
}
/** 蔬果攤：木頭階梯架，三層各兩籃，籃子裡堆水果 */
function shopProduce(pt, x, w, key, dim) {
  const FR = [['#e0473c', '#f0902c'], ['#7cc04a', '#f2c230'], ['#e8583c', '#8a5cc7']];
  FR.forEach((cols, r) => {
    const y = 560 + r * 84;
    cols.forEach((c, j) => {
      const bw = w / 2 - 6, bx = x + j * (w / 2) + 3;
      for (let row = 1; row >= 0; row--) for (let k = 0; k < 5 - row; k++) {
        const fx = bx + bw / 2 + (k - (4 - row) / 2) * bw * 0.185, fy = y - 4 - row * 24;
        pt.fill(circlePts(fx, fy, 17, 16), dim(c, 0.3), { key: `${key}${r}${j}${row}${k}` });
        pt.fill(ellipsePts(fx + 3, fy - 16, 6, 3, -0.4, 8), dim('#4f9a4a', 0.3), { key: `${key}${r}${j}${row}${k}l`, outline: false });
      }
      pt.fill(roundRectPts(bx, y, bw, r === 2 ? 62 : 54, 5), dim(j ? '#c08c50' : '#cc9858', 0.3), { key: `${key}c${r}${j}` });
      pt.fill(roundRectPts(bx + bw / 2 - 26, y + 12, 52, 28, 4), dim('#ffffff', 0.3), { key: `${key}t${r}${j}`, outline: false });
      pt.fill(rectPts(bx + bw / 2 - 16, y + 22, 32, 7), dim('#e0473c', 0.3), { key: `${key}u${r}${j}`, outline: false });
    });
  });
}
/** 收銀台：櫃台、輸送帶（上面有商品）、收銀機、號碼燈 */
function shopCheckout(pt, x, dim, night) {
  pt.fill(rectPts(x + 318, 420, 10, 250), dim('#8b95a1', 0.3), { key: 'ckP', outline: false });
  pt.fill(circlePts(x + 323, 408, 36, 24), night ? '#ffe08a' : dim('#f2c230', 0.3), { key: 'ckN', glow: night });
  pt.line([[x + 314, 398], [x + 324, 388], [x + 324, 428]], '#6a4a14', 7, { key: 'ckN1', outline: false });
  pt.fill(roundRectPts(x, 660, 380, 130, 8), dim('#3f9c74', 0.3), { key: 'ckB' });
  pt.fill(rectPts(x + 14, 716, 352, 16), dim('#fff3c4', 0.3), { key: 'ckS', outline: false });
  pt.fill(roundRectPts(x - 8, 642, 396, 24, 6), dim('#e8ecec', 0.3), { key: 'ckT' });
  pt.fill(rectPts(x + 10, 640, 220, 10), dim('#3a3f47', 0.3), { key: 'ckV', outline: false });
  pt.fill(rectPts(x + 34, 576, 44, 64), dim('#f08a2c', 0.3), { key: 'ck1' });
  pt.fill(roundRectPts(x + 96, 594, 38, 46, 6), dim('#e0473c', 0.3), { key: 'ck2' });
  pt.fill(circlePts(x + 166, 622, 18, 16), dim('#7cc04a', 0.3), { key: 'ck3' });
  pt.fill(roundRectPts(x + 244, 596, 84, 46, 6), dim('#5a636e', 0.3), { key: 'ckR' });
  pt.fill([[x + 250, 548], [x + 318, 540], [x + 324, 590], [x + 256, 598]], dim('#3a3f47', 0.3), { key: 'ckM' });
  pt.fill([[x + 257, 555], [x + 312, 548], [x + 317, 584], [x + 262, 591]], '#8fe0d0', { key: 'ckMs', outline: false });
}

/** 黑板右邊的粉筆塗鴉：太陽、小房子、一排波浪線 */
function chalkDoodle(pt, x, y, c) {
  const L = (P, k, w = 5) => pt.line(P, c, w, { key: 'cd' + k, outline: false });
  L(circlePts(x, y - 50, 26, 20).concat([[x + 26, y - 50]]), 'sun');
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; L([[x + Math.cos(a) * 36, y - 50 + Math.sin(a) * 36], [x + Math.cos(a) * 52, y - 50 + Math.sin(a) * 52]], 'ray' + i, 4); }
  L([[x + 90, y + 40], [x + 90, y - 20], [x + 140, y - 70], [x + 190, y - 20], [x + 190, y + 40], [x + 90, y + 40]], 'house');
  L([[x + 130, y + 40], [x + 130, y + 5], [x + 152, y + 5], [x + 152, y + 40]], 'door', 4);
  for (let r = 0; r < 3; r++) L(Array.from({ length: 13 }, (_, i) => [x - 560 + i * 32, y + 70 + r * 34 + (i % 2 ? 6 : -6)]), 'wav' + r, 4);
}

/** 下雨或下雪時是陰天：不畫太陽、月亮，天空偏灰 */
export const isOvercast = (weather) => weather === 'rain' || weather === 'snow';

/** 天空與整體色調 */
export function skyColors(scene, time, weather = 'none') {
  const clear = clearSky(scene, time);
  if (isIndoor(scene) || scene === 'sea' || !isOvercast(weather)) return clear;
  // 雨天：整片灰藍、色調壓暗；雪天：灰白但明亮
  if (weather === 'rain') {
    if (time === 'night') return { top: '#141b2c', bottom: '#2c3548', tint: ['#1c2338', 0.36] };
    return { top: mix(clear.top, '#6f7a8c', 0.75), bottom: mix(clear.bottom, '#aab3bf', 0.7), tint: ['#56627a', time === 'sunset' ? 0.2 : 0.16] };
  }
  if (time === 'night') return { top: '#1a2340', bottom: '#46506c', tint: clear.tint };
  return { top: mix(clear.top, '#c3ccd8', 0.6), bottom: mix(clear.bottom, '#eef1f5', 0.5), tint: clear.tint };
}

function clearSky(scene, time) {
  if (scene === 'supermarket') return { top: '#eef3f2', bottom: '#eef3f2', tint: time === 'night' ? ['#1c2350', 0.16] : time === 'sunset' ? ['#ff9a5a', 0.08] : null };
  if (scene === 'classroom') return { top: '#e9efe4', bottom: '#e9efe4', tint: time === 'night' ? ['#1c2350', 0.28] : time === 'sunset' ? ['#ff9a5a', 0.1] : null };
  if (scene === 'room') return { top: '#f3e6d4', bottom: '#f3e6d4', tint: time === 'night' ? ['#1c2350', 0.28] : time === 'sunset' ? ['#ff9a5a', 0.1] : null };
  // 海底：上面靠近水面比較亮，越深越暗
  if (scene === 'sea') return time === 'night' ? { top: '#123a63', bottom: '#061a33', tint: ['#0a1840', 0.25] }
    : time === 'sunset' ? { top: '#5aa6c8', bottom: '#1d4f80', tint: ['#ff9a5a', 0.08] } : { top: '#74d0ec', bottom: '#1f6aa8', tint: null };
  // 糖果王國的黃昏、晚上偏粉紫
  if (scene === 'candy' && time === 'night') return { top: '#2a1f4d', bottom: '#6a4a8a', tint: ['#2a1f50', 0.28] };
  if (scene === 'candy' && time === 'sunset') return { top: '#8a6fc4', bottom: '#ffb3c8', tint: ['#ff8aa8', 0.12] };
  if (time === 'night') return { top: '#0f1a3d', bottom: '#33457a', tint: ['#1c2350', 0.32] };
  if (time === 'sunset') return { top: '#5b6fb4', bottom: '#ffb07a', tint: ['#ff8a4a', 0.14] };
  const day = { snow: ['#a9cff0', '#eaf4fb'], beach: ['#5fb4ee', '#d4efff'], city: ['#8cc4ee', '#e4f2fb'], forest: ['#8fd0e8', '#e8f6e8'], park: ['#78c2f0', '#e2f3fb'], playground: ['#6fc0f2', '#e6f5fb'],
    desert: ['#6fbdf0', '#fbe9c4'], mushroom: ['#8fd6e0', '#eaf8df'], candy: ['#ffb6dc', '#fff0f7'] }[scene] ?? ['#8cc4ee', '#e4f2fb'];
  return { top: day[0], bottom: day[1], tint: null };
}

const tree = (pt, x, y, s, col, key, snow) => {
  if (stamp(pt, snow ? 'treePineSnow' : 'treePine', x, y + 6 * s, 300 * s)) return;
  pt.fill(rectPts(x - 9 * s, y - 70 * s, 18 * s, 70 * s), '#7a5236', { key: key + 't' });
  for (let i = 0; i < 3; i++) {
    const w = (95 - i * 22) * s, top = y - 60 * s - i * 52 * s;
    pt.fill([[x - w, top + 8 * s], [x, top - 92 * s], [x + w, top + 8 * s]], shade(col, -i * 0.04), { key: key + 'l' + i });
    if (snow) pt.fill([[x - w * 0.55, top - 38 * s], [x, top - 92 * s], [x + w * 0.55, top - 38 * s], [x + w * 0.2, top - 30 * s], [x - w * 0.15, top - 36 * s]], '#ffffff', { key: key + 's' + i, outline: false });
  }
};
const roundTree = (pt, x, y, s, col, key) => {
  if (stamp(pt, hash(key) % 3 ? 'tree' : 'treeLong', x, y + 4 * s, 320 * s)) return;
  pt.fill(rectPts(x - 12 * s, y - 120 * s, 24 * s, 120 * s), '#7a5236', { key: key + 't' });
  for (const [dx, dy, r] of [[-48, -150, 70], [44, -158, 74], [0, -205, 86]]) pt.fill(circlePts(x + dx * s, y + dy * s, r * s, 30), shade(col, dy < -180 ? 0.06 : 0), { key: key + dx });
};
const cloud = (pt, x, y, s, key, col = '#ffffff') => {
  if (stamp(pt, 'cloud' + ((hash(key) % 8) + 1), x, y + 55 * s, 140 * s)) return;
  for (const [dx, dy, r] of [[-60, 8, 42], [0, -14, 58], [62, 6, 44], [20, 20, 40]]) pt.fill(circlePts(x + dx * s, y + dy * s, r * s, 24), col, { key: key + dx, outline: false });
};
const house = (pt, x, y, s, wall, roof, key, lit, snow) => {
  if (stamp(pt, 'houseAlt1', x, y + 4 * s, 290 * s)) return;
  pt.fill(rectPts(x - 110 * s, y - 150 * s, 220 * s, 150 * s), wall, { key: key + 'w' });
  pt.fill([[x - 135 * s, y - 145 * s], [x, y - 250 * s], [x + 135 * s, y - 145 * s]], roof, { key: key + 'r' });
  if (snow) pt.fill([[x - 120 * s, y - 158 * s], [x, y - 250 * s], [x + 120 * s, y - 158 * s], [x + 60 * s, y - 175 * s], [x - 40 * s, y - 165 * s]], '#ffffff', { key: key + 'rs', outline: false });
  pt.fill(rectPts(x - 70 * s, y - 115 * s, 50 * s, 50 * s), lit ? '#ffd76a' : '#a9d4ee', { key: key + 'win' });
  pt.fill(roundRectPts(x + 25 * s, y - 95 * s, 46 * s, 95 * s, 6 * s), shade(roof, -0.1), { key: key + 'door' });
};
const fence = (pt, x0, x1, y, col, key) => {
  const art = pt.style?.bgArt?.('fence');
  if (art) { const h = art.pixel ? art.height * PIXEL_WORLD : 86, w = h * art.width / art.height; for (let x = x0; x < x1 - w * 0.3; x += w * 0.9) stamp(pt, 'fence', x + w / 2, y + 4, h); return; }
  pt.fill(rectPts(x0, y - 52, x1 - x0, 11), col, { key: key + 'r1' });
  pt.fill(rectPts(x0, y - 28, x1 - x0, 11), col, { key: key + 'r2' });
  for (let x = x0 + 10; x < x1; x += 60) pt.fill([[x, y], [x, y - 66], [x + 9, y - 76], [x + 18, y - 66], [x + 18, y]], shade(col, 0.06), { key: key + x });
};

/** 起伏的稜線（沙丘、山丘）：從 y0 起伏 amp，填到 bottom */
const ridge = (x0, x1, y0, amp, bottom, seed, step = 60) => {
  const P = [];
  for (let x = x0; x <= x1; x += step) P.push([x, y0 + Math.sin(x * 0.004 + seed) * amp + Math.sin(x * 0.011 + seed * 2) * amp * 0.35]);
  return [...P, [x1, bottom], [x0, bottom]];
};
/** 圓頂（蘑菇傘、軟糖）：底邊中心 (x, y)，寬 2rx、高 h */
const dome = (x, y, rx, h, n = 18) => { const P = []; for (let i = 0; i <= n; i++) { const a = Math.PI + (i / n) * Math.PI; P.push([x + Math.cos(a) * rx, y + Math.sin(a) * h]); } return P; };
const cactus = (pt, x, y, h, col, key) => {
  if (stamp(pt, 'plat_cactus', x, y, h)) return;
  const w = h * 0.24;
  pt.fill(roundRectPts(x - w / 2, y - h, w, h, w / 2), col, { key: key + 't' });
  pt.fill(roundRectPts(x - w * 1.6, y - h * 0.72, w * 0.62, h * 0.4, w * 0.31), col, { key: key + 'a1' });
  pt.fill(rectPts(x - w * 1.6, y - h * 0.4, w * 1.2, w * 0.5), col, { key: key + 'a1b' });
  pt.fill(roundRectPts(x + w * 0.98, y - h * 0.82, w * 0.62, h * 0.38, w * 0.31), col, { key: key + 'a2' });
  pt.fill(rectPts(x + w * 0.4, y - h * 0.52, w * 1.2, w * 0.5), col, { key: key + 'a2b' });
};
const SHROOM = { red: ['#e8672a', '#ffb07a'], brown: ['#a8703c', null], tan: ['#e0d2b0', null] };
/** 蘑菇：tall 是細長的大蘑菇，否則矮胖 */
const mushroom = (pt, x, y, h, col, tall, key, dim) => {
  if (stamp(pt, `plat_shroom_${tall ? 'tall' : 'tiny'}_${col}`, x, y, h)) return;
  const [cap, spot] = SHROOM[col], rx = h * (tall ? 0.52 : 0.62), capY = y - h * (tall ? 0.78 : 0.55);
  pt.fill([[x - h * 0.1, y], [x - h * 0.07, capY], [x + h * 0.07, capY], [x + h * 0.1, y]], dim('#f1ead8'), { key: key + 's' });
  const capH = h * (tall ? 0.3 : 0.42), base = capY + h * 0.08;
  pt.fill(dome(x, base, rx, capH), dim(cap), { key: key + 'c' });
  // 斑點位置用菇傘的寬高比例，保證落在菇傘裡面
  if (spot) for (const [fx, fy, fr] of [[-0.5, 0.3, 0.16], [0.08, 0.62, 0.2], [0.55, 0.25, 0.12]]) pt.fill(circlePts(x + fx * rx, base - fy * capH, fr * capH, 12), dim(spot), { key: key + 'sp' + fx, outline: false });
};
const lollipop = (pt, x, y, h, col, key, dim, i) => {
  if (stamp(pt, 'plat_' + ['lollipop_orange', 'lollipop_swirl', 'lollipop_green', 'lollipop_swirl2', 'lollipop_yellow'][i % 5], x, y, h)) return;
  const r = h * 0.24, cy = y - h + r;
  pt.fill(rectPts(x - h * 0.025, cy, h * 0.05, y - cy), dim('#fbf6ee'), { key: key + 's' });
  pt.fill(circlePts(x, cy, r, 28), dim(col), { key: key + 'h' });
  const P = []; for (let k = 0; k <= 40; k++) { const a = k * 0.42, rr = r * 0.85 * (k / 40); P.push([x + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  pt.line(P, dim('#ffffff'), Math.max(3, r * 0.14), { key: key + 'sw' });
};
const cane = (pt, x, y, h, key, dim) => {
  if (stamp(pt, 'plat_cane_small', x, y, h * 0.55, { flip: hash(key) % 2 === 1 })) return;
  const w = h * 0.09, P = [[x, y]];
  for (let k = 0; k <= 12; k++) { const a = Math.PI + (k / 12) * Math.PI; P.push([x + h * 0.14 + Math.cos(a) * h * 0.14, y - h + h * 0.14 + Math.sin(a) * h * 0.14]); }
  P.splice(1, 0, [x, y - h + h * 0.14]);
  pt.line(P, dim('#e8414f'), w, { key: key + 'r' });
  for (let k = 0; k < 5; k++) { const yy = y - h * 0.15 - k * h * 0.17; pt.line([[x - w / 2, yy + w * 0.4], [x + w / 2, yy - w * 0.4]], dim('#ffffff'), w * 0.4, { key: key + 'st' + k }); }
};
const gumdrop = (pt, x, y, h, i, key, dim) => {
  const name = ['gumdrop_blue', 'gumdrop_green', 'gumdrop_orange', 'gumdrop_yellow'][i % 4];
  if (stamp(pt, 'plat_' + name, x, y, h)) return;
  const col = ['#2aa8e6', '#6fcf4a', '#ee7a2a', '#ffcc22'][i % 4];
  pt.fill(dome(x, y, h * 0.68, h), dim(col), { key: key });
  pt.fill(dome(x - h * 0.15, y - h * 0.35, h * 0.2, h * 0.35, 8), dim(mix(col, '#ffffff', 0.45)), { key: key + 'hl', outline: false });
};

/** 回傳三層：{ factor, draw(pt, t) }。factor 越小移動越慢（越遠） */
/** opt.beachmat：劇本有沙灘墊（自己帶遮陽傘），背景不畫原本的洋傘。opt.sofa、opt.bench：劇本有沙發、長椅道具，背景不畫原本的沙發（客廳只留檯燈）、長椅（城市、公園） */
export function sceneLayers(scene, time, title = '', weather = 'none', opt = {}) {
  const overcast = isOvercast(weather), rainy = weather === 'rain';
  const night = time === 'night', sunset = time === 'sunset';
  // 場景的隨機（雲的位置、大樓高度、樹、地上的小花）必須每一格都一樣。
  // 繪圖函式每一格都會執行，所以每個函式一開始都用固定種子重新建立亂數產生器（fresh），
  // 不能共用同一個：共用時每一格會接著抽新的亂數，雲、大樓、樹會在每一格換位置，看起來像在亂飛、閃爍。
  const fresh = (tag) => RNG('scene', scene, title, tag);
  const layers = [];
  // 天空（太陽、月亮、雲）在極遠處：鏡頭平移時幾乎不動，只靠雲自己飄。
  // 原本和山放在同一層（0.35），鏡頭跟拍奔跑的角色時雲在畫面上每秒移動約 300px，看起來像在飛。
  // 圖片（畫風提供 bgArt 時）的調色：程式畫的形狀用 dim() 變暗，圖片沒辦法，改用 CSS filter
  const tone = night ? 'brightness(0.62) saturate(0.85)' : rainy ? 'brightness(0.82) saturate(0.7)' : sunset ? 'brightness(0.95) sepia(0.18)' : '';
  const add = (factor, fn) => layers.push({ factor, draw: (pt, t) => { pt.tone = tone; fn(pt, t); } });
  const skyL = (fn) => add(0.08, fn);
  const far = (fn) => add(0.35, fn);
  const mid = (fn) => add(0.7, fn);
  const near = (fn) => add(1, fn);
  const dim = (c, k = 0.35) => (night ? mix(c, '#1c2350', k) : sunset ? mix(c, '#c86a5a', k * 0.35) : c);

  // 天體與雲
  // 海底：沒有太陽和雲，改成從水面照下來、左右輕輕擺動的光束，以及水面的波光
  if (scene === 'sea') skyL((pt, t) => {
    const a = night ? 0.05 : 0.13;
    for (let i = 0; i < 6; i++) {
      const x = 120 + i * 330 + Math.sin(t * 0.5 + i * 1.3) * 60, w = 70 + (i % 3) * 30;
      pt.fill([[x - w, -20], [x + w, -20], [x + w * 2.6 + 160, 820], [x - w * 0.4 + 160, 820]], '#ffffff', { key: 'ray' + i, outline: false, flat: true, alpha: a });
    }
    for (let i = 0; i < 9; i++) {
      const x = ((i * 260 + t * 30) % 2400) - 200, y = 40 + (i % 3) * 26;
      pt.fill(ellipsePts(x, y, 90, 7, 0, 14), '#ffffff', { key: 'glint' + i, outline: false, flat: true, alpha: night ? 0.08 : 0.25 });
    }
  });
  if (!isIndoor(scene) && scene !== 'sea') skyL((pt, t) => {
    const R = fresh('sky');
    if (overcast) { /* 陰天看不到太陽和月亮 */ }
    else if (night) { if (!stamp(pt, 'moonFull', 1500, 190, 150, { ay: 0.5 })) pt.fill(circlePts(1500, 190, 62, 36), '#fff4c8', { key: 'moon', outline: false, glow: true }); }
    else if (sunset) pt.fill(circlePts(1380, 520, 120, 40), '#ffd08a', { key: 'sun', outline: false, glow: true });
    else if (!stamp(pt, 'sun', 1560, 170, 170, { ay: 0.5 })) pt.fill(circlePts(1560, 170, 70, 36), '#fff1a8', { key: 'sun', outline: false, glow: true });
    // 陰天雲比較多、比較大、比較灰
    const n = overcast ? 7 : 4, col = rainy ? dim('#9aa3b2', 0.4) : overcast ? dim('#e9edf2', 0.5) : dim('#ffffff', 0.55);
    for (let i = 0; i < n; i++) {
      const x = ((R.r(0, W) + t * (14 + i * 6)) % (W + 400)) - 200;
      cloud(pt, x, (overcast ? 90 : 130) + i * (overcast ? 40 : 55) + R.r(-20, 20), (overcast ? 1.1 : 0.7) + R.r(0, 0.5), 'cl' + i, col);
    }
  });

  if (scene === 'snow') {
    far((pt) => {
      if (band(pt, 'mountains', -400, W + 400, 790, 460)) return;
      pt.fill([[-200, 700], [180, 360], [430, 560], [700, 330], [1050, 620], [1380, 380], [1700, 560], [2150, 420], [2150, 760], [-200, 760]], dim('#c9d9ea'), { key: 'mt' });
      pt.fill([[90, 470], [180, 360], [260, 440], [210, 430], [150, 470]], '#ffffff', { key: 'mts1', outline: false });
      pt.fill([[610, 430], [700, 330], [800, 420], [740, 410], [680, 440]], '#ffffff', { key: 'mts2', outline: false });
      pt.fill([[1290, 470], [1380, 380], [1470, 460], [1410, 450], [1350, 470]], '#ffffff', { key: 'mts3', outline: false });
    });
    mid((pt) => {
      pt.fill([[-300, 760], [W + 300, 760], [W + 300, GROUND + 10], [-300, GROUND + 10]], dim('#f3f8fd'), { key: 'snowbank', outline: false });
      tree(pt, 120, 780, 1.1, dim('#3f8f5e'), 'tA', true); tree(pt, 1740, 790, 1.25, dim('#3a8458'), 'tB', true); tree(pt, 1880, 770, 0.9, dim('#4a9a66'), 'tC', true);
      house(pt, 1450, 770, 0.9, dim('#d9634f'), dim('#7a3a32'), 'hs', night || sunset, true);
      fence(pt, 300, 1100, 790, dim('#b98a5a'), 'fn');
    });
  } else if (scene === 'beach') {
    far((pt, t) => {
      pt.fill([[-300, 600], [W + 300, 600], [W + 300, 790], [-300, 790]], dim('#2f8fd0'), { key: 'sea', outline: false });
      pt.fill([[1250, 600], [1330, 545], [1430, 560], [1500, 600]], dim('#5a9a6a'), { key: 'isle' });
      for (let i = 0; i < 6; i++) { const y = 640 + i * 24, x = ((i * 310 + t * 40) % 2400) - 300; pt.fill(rectPts(x, y, 120, 5), dim('#9fd4f4'), { key: 'wv' + i, outline: false }); }
    });
    mid((pt, t) => {
      pt.fill([[-300, 785], [W + 300, 785], [W + 300, 800 + Math.sin(t * 2) * 6], [-300, 800 + Math.sin(t * 2) * 6]], '#ffffff', { key: 'foam', outline: false });
      for (const [x, s] of [[180, 1.1], [1760, 1.2]]) {
        if (stamp(pt, 'treePalm', x + 30 * s, 836, 360 * s)) continue;
        pt.fill([[x - 10, 830], [x + 20 * s, 830], [x + 50 * s, 520], [x + 30 * s, 520]], '#9a6a3a', { key: 'palm' + x });
        for (let k = 0; k < 5; k++) { const a = -2.6 + k * 0.55; pt.fill([[x + 40 * s, 520], [x + 40 * s + Math.cos(a) * 170 * s, 520 + Math.sin(a) * 60 * s + 60], [x + 40 * s + Math.cos(a) * 80 * s, 510 + Math.sin(a) * 30 * s]], dim('#3f9a52'), { key: 'pl' + x + k }); }
      }
      if (!opt.beachmat) {
        pt.fill([[1300, 840], [1306, 600], [1314, 600], [1320, 840]], '#efefef', { key: 'umbp' });
        pt.fill([[1180, 640], [1310, 560], [1440, 640]], dim('#ef5a4a'), { key: 'umb' });
      }
    });
  } else if (scene === 'city') {
    far((pt) => {
      const R = fresh('city');
      for (let i = 0; i < 11; i++) {
        const x = -150 + i * 210, h = 260 + R.r(0, 220), col = dim(['#9fb2c8', '#b4a8c4', '#a8bfb8', '#c4b4a0'][i % 4]);
        // 畫風提供建築圖時改貼圖，高低照舊
        if (stamp(pt, CITY_ART[i % CITY_ART.length], x + 95, 784, Math.max(250, h * 0.95), { lit: night })) continue; // 晚上窗戶亮燈
        pt.fill(rectPts(x, 780 - h, 190, h), col, { key: 'bd' + i });
        for (let r = 0; r < Math.floor(h / 70); r++) for (let c = 0; c < 3; c++) pt.fill(rectPts(x + 24 + c * 55, 800 - h + r * 70, 30, 34), night ? (R.f() > 0.4 ? '#ffe08a' : '#3a4670') : dim('#dceaf6'), { key: `w${i}_${r}_${c}`, outline: false });
      }
    });
    mid((pt) => {
      pt.fill([[-300, 780], [W + 300, 780], [W + 300, GROUND + 10], [-300, GROUND + 10]], dim('#c8c2ba'), { key: 'walk', outline: false });
      for (const x of [260, 1000, 1700]) { pt.fill(rectPts(x - 7, 520, 14, 300), dim('#4a5060'), { key: 'lp' + x }); pt.fill(circlePts(x, 512, 24, 20), night ? '#fff0a0' : '#e8e8e8', { key: 'lpl' + x, glow: night }); }
      if (!opt.bench) {
        pt.fill(roundRectPts(560, 690, 190, 26, 10), dim('#a0643a'), { key: 'bench' });
        pt.fill(rectPts(575, 716, 12, 60), '#4a5060', { key: 'bl1' }); pt.fill(rectPts(723, 716, 12, 60), '#4a5060', { key: 'bl2' });
      }
    });
  } else if (scene === 'forest') {
    far((pt) => {
      const R = fresh('forest');
      if (!band(pt, 'hillsLarge', -400, W + 400, 800, 360, '#6fa66a')) pt.fill([[-300, 720], [200, 520], [600, 640], [1000, 500], [1450, 620], [1900, 520], [2300, 700], [2300, 780], [-300, 780]], dim('#7fb27a'), { key: 'hill1' });
      for (let i = 0; i < 9; i++) tree(pt, -100 + i * 260 + R.r(-40, 40), 760, 0.8 + R.r(0, 0.3), dim('#4f8a5a', 0.45), 'ft' + i, false);
    });
    mid((pt) => {
      pt.fill([[-300, 790], [W + 300, 790], [W + 300, GROUND + 10], [-300, GROUND + 10]], dim('#5a9a4a'), { key: 'mg', outline: false });
      for (const [x, s] of [[90, 1.3], [1820, 1.4], [1560, 1.0]]) roundTree(pt, x, 820, s, dim('#3f8a4a'), 'rt' + x);
      for (let i = 0; i < 4; i++) { const x = 400 + i * 330; pt.fill(rectPts(x - 5, 800, 10, 22), '#f4ead8', { key: 'ms' + i }); pt.fill(ellipsePts(x, 800, 22, 14, 0, 16), '#e0473c', { key: 'mc' + i }); }
    });
  } else if (scene === 'park') {
    far((pt) => {
      if (!band(pt, 'hills', -400, W + 400, 810, 340, '#93c97e')) pt.fill([[-300, 740], [300, 560], [800, 700], [1300, 580], [1900, 700], [2300, 620], [2300, 790], [-300, 790]], dim('#9fd08a'), { key: 'hill' });
    });
    mid((pt) => {
      pt.fill([[-300, 790], [W + 300, 790], [W + 300, GROUND + 10], [-300, GROUND + 10]], dim('#7cc46a'), { key: 'mg', outline: false });
      roundTree(pt, 150, 810, 1.2, dim('#4f9a4a'), 'pt1'); roundTree(pt, 1750, 800, 1.35, dim('#4a924a'), 'pt2');
      stamp(pt, 'bush1', 300, 812, 90); stamp(pt, 'bushAlt1', 1580, 806, 70);
      fence(pt, 380, 1300, 800, dim('#f0e6d2'), 'pf');
      if (!opt.bench) {
        pt.fill(roundRectPts(1380, 720, 210, 26, 10), dim('#a0643a'), { key: 'bench' });
        pt.fill(rectPts(1395, 746, 12, 50), '#5a4a3a', { key: 'bl1' }); pt.fill(rectPts(1563, 746, 12, 50), '#5a4a3a', { key: 'bl2' });
      }
    });
  } else if (scene === 'playground') {
    // 遊樂場：遠山、樹、矮籬笆；一排遊樂設施（鞦韆、蹺蹺板、溜滑梯、彈簧小馬），左右外側是攀爬架與沙坑（鏡頭平移時看得到）
    far((pt) => {
      if (!band(pt, 'hills', -400, W + 400, 810, 300, '#93c97e')) pt.fill([[-300, 700], [250, 600], [760, 710], [1250, 610], [1800, 700], [2300, 630], [2300, 790], [-300, 790]], dim('#a5d490'), { key: 'hill' });
    });
    mid((pt, t) => {
      pt.fill([[-300, 780], [W + 300, 780], [W + 300, GROUND + 10], [-300, GROUND + 10]], dim('#7cc46a'), { key: 'mg', outline: false });
      roundTree(pt, 30, 800, 1.2, dim('#4f9a4a'), 'pg1'); roundTree(pt, 800, 796, 1.0, dim('#5aa84f'), 'pg2'); roundTree(pt, 1850, 800, 1.3, dim('#4a924a'), 'pg3');
      fence(pt, -280, W + 280, 796, dim('#fdf3dc'), 'pgf');
      pt.fill([[-300, 822], [W + 300, 822], [W + 300, GROUND + 10], [-300, GROUND + 10]], dim('#e6b77c', 0.3), { key: 'soft', outline: false });
      if (!opt.dome) pgDome(pt, -120, 846, 170, dim, 'dmA');
      if (!opt.swing) pgSwings(pt, 130, 846, dim, t);
      if (!opt.seesaw) pgSeesaw(pt, 860, 850, dim, t);
      if (!opt.slide) pgSlide(pt, 1150, 846, dim);
      if (!opt.springer) pgRider(pt, 1745, 850, dim, t);
      if (!opt.sandbox) pgSandbox(pt, 1890, 852, dim);
    });
  } else if (scene === 'sea') {
    const water = skyColors('sea', time).bottom;
    far((pt, t) => {
      const R = fresh('sea-far');
      // 遠處的岩石與海草剪影
      const sil = mix(water, '#bfe6f5', 0.35);
      pt.fill([[-300, 700], [100, 610], [380, 660], [700, 560], [1000, 650], [1350, 580], [1700, 640], [2200, 600], [2200, 800], [-300, 800]], sil, { key: 'ridge', outline: false });
      for (let i = 0; i < 9; i++) {
        const x = -100 + i * 260 + R.r(-40, 40), h = R.r(160, 260);
        const name = ['background_seaweed_a', 'background_seaweed_b', 'background_seaweed_c', 'background_rock_a', 'background_seaweed_g', 'background_rock_b', 'background_seaweed_h'][i % 7];
        if (stamp(pt, 'sea_' + name, x, 806, h, { skew: name.includes('weed') ? Math.sin(t * 1.1 + i) * 0.05 : 0 })) continue;
        for (let k = 0; k < 3; k++) {
          const P = [];
          for (let j = 0; j <= 8; j++) { const u = j / 8; P.push([x + (k - 1) * 22 + Math.sin(u * 3 + t * 1.1 + i + k) * 14 * u, 800 - u * h * (0.7 + k * 0.15)]); }
          pt.line(P, mix(sil, '#ffffff', 0.15), 12, { key: `bsw${i}_${k}` });
        }
      }
      // 遠處的魚群：小小的剪影，慢慢游過
      for (let g = 0; g < 3; g++) {
        const dir = g % 2 ? -1 : 1, sp = 40 + g * 15, y0 = 230 + g * 120;
        const cx = dir > 0 ? ((R.r(0, 2400) + t * sp) % 2600) - 300 : 2300 - ((R.r(0, 2400) + t * sp) % 2600);
        for (let k = 0; k < 7; k++) {
          const x = cx + (k % 4) * 46 * -dir + R.r(-10, 10), y = y0 + Math.floor(k / 2) * 22 + Math.sin(t * 2 + k) * 5;
          pt.fill([...ellipsePts(x, y, 16, 7, 0, 10)], mix(water, '#ffffff', 0.4), { key: `sch${g}_${k}`, outline: false, flat: true });
          pt.fill([[x - dir * 14, y], [x - dir * 26, y - 7], [x - dir * 26, y + 7]], mix(water, '#ffffff', 0.4), { key: `scht${g}_${k}`, outline: false, flat: true });
        }
      }
    });
    mid((pt, t) => {
      const R = fresh('sea-mid');
      pt.fill([[-300, 790], [W + 300, 790], [W + 300, GROUND + 10], [-300, GROUND + 10]], dim('#d8c088'), { key: 'seabed', outline: false });
      // 岩石
      for (const [x, h, name] of [[300, 170, 'rock_a'], [1560, 150, 'rock_b']]) {
        if (stamp(pt, 'sea_' + name, x, 822, h)) continue;
        pt.fill([[x - 110, 820], [x - 80, 740], [x - 20, 700], [x + 50, 715], [x + 100, 770], [x + 115, 820]], dim('#8e9aa6'), { key: 'rk' + x });
      }
      // 海草與珊瑚：底部固定、上面隨水流搖擺
      const weeds = [[120, 'seaweed_green_a', '#2f9e5a', 230], [420, 'seaweed_pink_a', '#d877c8', 180], [560, 'seaweed_orange_a', '#f08a3a', 120],
        [1180, 'seaweed_green_d', '#2f9e5a', 200], [1400, 'seaweed_grass_a', '#3fae6a', 160], [1700, 'seaweed_pink_b', '#d877c8', 200], [1850, 'seaweed_green_b', '#279a52', 250]];
      weeds.forEach(([x, name, col, h], i) => {
        const sway = Math.sin(t * 1.4 + i * 1.7) * 0.07;
        if (stamp(pt, 'sea_' + name, x, 826, h, { skew: sway })) return;
        for (let k = 0; k < 3; k++) {
          const P = [];
          for (let j = 0; j <= 10; j++) { const u = j / 10; P.push([x + (k - 1) * 24 + sway * h * u * u * 1.6 + Math.sin(u * 4 + k) * 8, 822 - u * h * (0.75 + 0.15 * k)]); }
          pt.line(P, dim(shade(col, k * 0.06)), 16 - k * 2, { key: `sw${i}_${k}` });
        }
      });
      // 游來游去的小魚
      const fishes = [['fish_orange', '#f39c32', 420, 70, 1], ['fish_blue', '#3f8fd0', 300, 55, -1], ['fish_pink', '#e58ad6', 520, 85, 1], ['fish_green', '#3fbf6a', 610, 45, -1]];
      fishes.forEach(([name, col, y0, sp, dir], i) => {
        const x = dir > 0 ? ((R.r(0, 2400) + t * sp) % 2600) - 300 : 2300 - ((R.r(0, 2400) + t * sp) % 2600);
        const y = y0 + Math.sin(t * 1.3 + i * 2) * 18;
        if (stamp(pt, 'sea_' + name, x, y, 90, { ay: 0.5, flip: dir < 0 })) return;
        pt.fill(ellipsePts(x, y, 34, 18, 0, 18), dim(col), { key: 'af' + i });
        pt.fill([[x - dir * 28, y], [x - dir * 54, y - 18], [x - dir * 54, y + 18]], dim(shade(col, -0.12)), { key: 'aft' + i });
        pt.fill(circlePts(x + dir * 18, y - 4, 4, 8), '#2b2730', { key: 'afe' + i, outline: false });
      });
      // 泡泡：從海草和岩石之間冒上去，左右輕晃
      // 循環長度 2000（超出畫面上緣很多），繞回底部的跳動不會出現在畫面上
      for (let i = 0; i < 28; i++) {
        const x0 = [130, 300, 430, 1190, 1560, 1860][i % 6] + R.r(-30, 30), sp = R.r(45, 85), r = R.r(6, 16);
        const y = 820 - ((R.r(0, 2000) + t * sp) % 2000), x = x0 + Math.sin(t * 2 + i) * 10;
        if (y < -40) continue;
        if (stamp(pt, i % 2 ? 'sea_bubble_a' : 'sea_bubble_b', x, y, r * 4.5, { ay: 0.5 })) continue;
        pt.fill(circlePts(x, y, r, 14), '#ffffff', { key: 'bub' + i, outline: false, flat: true, alpha: 0.35 });
        pt.fill(circlePts(x - r * 0.35, y - r * 0.35, r * 0.3, 8), '#ffffff', { key: 'bubh' + i, outline: false, flat: true, alpha: 0.8 });
      }
    });
  } else if (scene === 'desert') {
    far((pt) => {
      const R = fresh('desert');
      // 遠處的平頂山與兩層沙丘，最後面的沙丘上有仙人掌剪影
      pt.fill([[1180, 700], [1240, 560], [1520, 560], [1600, 700]], dim('#e0a878'), { key: 'mesa' });
      pt.fill([[1240, 560], [1520, 560], [1530, 585], [1232, 585]], dim('#c98a5e'), { key: 'mesaT', outline: false });
      pt.fill([[240, 720], [300, 610], [430, 610], [500, 720]], dim('#e6b488'), { key: 'mesa2' });
      pt.fill(ridge(-400, W + 400, 690, 30, 820, 1.3), dim('#f2d6a0'), { key: 'dune1', outline: false });
      for (let i = 0; i < 6; i++) { const x = 80 + i * 330 + R.r(-60, 60); cactus(pt, x, 700 + Math.sin(x * 0.004 + 1.3) * 30 + Math.sin(x * 0.011 + 2.6) * 10, R.r(60, 90), dim('#c9b27a'), 'fc' + i); }
      pt.fill(ridge(-400, W + 400, 760, 22, 820, 4.1), dim('#ecc98a'), { key: 'dune2', outline: false });
    });
    mid((pt) => {
      pt.fill([[-300, 790], [W + 300, 790], [W + 300, GROUND + 10], [-300, GROUND + 10]], dim('#efcb8c'), { key: 'mg', outline: false });
      for (const [x, h] of [[160, 250], [1660, 300], [1880, 190]]) cactus(pt, x, 826, h, dim('#5fa83a'), 'cc' + x);
      for (const [x, h] of [[420, 70], [1380, 90]]) {
        if (stamp(pt, 'plat_rock', x, 824, h)) continue;
        pt.fill([[x - h, 824], [x - h * 0.7, 824 - h * 0.7], [x - h * 0.1, 824 - h], [x + h * 0.6, 824 - h * 0.75], [x + h, 824]], dim('#b9a58a'), { key: 'rk' + x });
      }
      if (!stamp(pt, 'plat_sign', 1180, 830, 120)) {
        pt.fill(rectPts(1174, 730, 12, 100), dim('#a0703c'), { key: 'sgp' });
        pt.fill(roundRectPts(1120, 720, 120, 64, 8), dim('#c08a4a'), { key: 'sgb' });
      }
      stamp(pt, 'plat_plant', 560, 826, 60); stamp(pt, 'plat_bush', 1500, 826, 50);
    });
  } else if (scene === 'mushroom') {
    far((pt, t) => {
      const R = fresh('mushroom');
      // 遠處的山丘與巨大蘑菇剪影（參考 Kenney「Mushroom expansion」的背景）
      const sil = dim('#7fbf5a', 0.45);
      for (let i = 0; i < 6; i++) {
        const x = -60 + i * 380 + R.r(-60, 60), h = R.r(160, 300), rx = R.r(60, 110);
        pt.fill(rectPts(x - 12, 760 - h, 24, h), sil, { key: 'fms' + i, outline: false });
        pt.fill(dome(x, 760 - h + 10, rx, rx * 0.5), sil, { key: 'fmc' + i, outline: false });
      }
      pt.fill(ridge(-400, W + 400, 740, 26, 820, 2.2), dim('#6aa84a'), { key: 'hill', outline: false });
    });
    mid((pt, t) => {
      pt.fill([[-300, 790], [W + 300, 790], [W + 300, GROUND + 10], [-300, GROUND + 10]], dim('#5a9e44'), { key: 'mg', outline: false });
      for (const [x, h, col, tall] of [[130, 520, 'red', true], [420, 230, 'tan', false], [1300, 200, 'brown', false], [1620, 560, 'brown', true], [1880, 420, 'tan', true]])
        mushroom(pt, x, 828, h, col, tall, 'ms' + x, dim);
      for (const [x, h, col] of [[560, 90, 'red'], [1160, 80, 'tan'], [1450, 70, 'red']]) mushroom(pt, x, 826, h, col, false, 'mt' + x, dim);
      if (!stamp(pt, 'plat_bush_big', 820, 828, 80)) pt.fill(dome(820, 828, 130, 70), dim('#4f9a3a'), { key: 'bsh' });
      // 晚上有螢火蟲：慢慢飄、忽明忽暗
      if (night) for (let i = 0; i < 14; i++) {
        const R2 = fresh('fly' + i), x = R2.r(0, W) + Math.sin(t * 0.6 + i) * 60, y = R2.r(350, 800) + Math.sin(t * 0.9 + i * 2) * 30;
        const a = 0.45 + 0.45 * Math.sin(t * 3 + i * 1.7);
        pt.fill(circlePts(x, y, 26, 14), '#fff27a', { key: 'ffg' + i, outline: false, flat: true, alpha: a * 0.3 });
        pt.fill(circlePts(x, y, 8, 10), '#fffbc0', { key: 'ff' + i, outline: false, flat: true, alpha: Math.min(1, a + 0.2) });
      }
    });
  } else if (scene === 'candy') {
    far((pt) => {
      const R = fresh('candy');
      // 粉色、薄荷綠的糖霜山丘，上面淋一圈白色糖霜，遠處有巨大棒棒糖剪影
      for (let i = 0; i < 5; i++) {
        const x = 60 + i * 450 + R.r(-50, 50), h = R.r(220, 320);
        pt.fill(rectPts(x - 6, 780 - h, 12, h), dim('#f7d6e6'), { key: 'fls' + i, outline: false });
        pt.fill(circlePts(x, 780 - h, R.r(50, 70), 24), dim(['#ffc0d8', '#c8f0de', '#ffe3a8'][i % 3]), { key: 'flh' + i, outline: false });
      }
      pt.fill(ridge(-400, W + 400, 700, 40, 820, 0.7), dim('#bfeedd'), { key: 'h1', outline: false });
      pt.fill(ridge(-400, W + 400, 712, 40, 730, 0.7).slice(0, -2).concat(ridge(-400, W + 400, 728, 40, 0, 0.7).slice(0, -2).reverse()), dim('#ffffff'), { key: 'h1f', outline: false });
      pt.fill(ridge(-400, W + 400, 760, 30, 820, 3.3), dim('#ffc4dc'), { key: 'h2', outline: false });
    });
    mid((pt) => {
      pt.fill([[-300, 790], [W + 300, 790], [W + 300, GROUND + 10], [-300, GROUND + 10]], dim('#f7b3cf'), { key: 'mg', outline: false });
      const cols = ['#ff7a2a', '#ffffff', '#3fd06a', '#ffffff', '#ffcc22'];
      [[150, 330], [470, 220], [1450, 260], [1760, 360]].forEach(([x, h], i) => lollipop(pt, x, 830, h, cols[i % 5], 'lp' + x, dim, i));
      for (const x of [1250, 1900]) cane(pt, x, 830, 260, 'cn' + x, dim);
      [[640, 80], [1120, 70], [1600, 90], [330, 60]].forEach(([x, h], i) => gumdrop(pt, x, 832, h, i, 'gd' + x, dim));
    });
  } else if (scene === 'supermarket') {
    // 超市：招牌、窗戶在上半部，下面一排是飲料冰箱、貨架、蔬果攤、收銀台；左右多放一座貨架給鏡頭平移
    far((pt) => {
      pt.fill(rectPts(-300, -200, W + 600, GROUND + 210), dim('#f6ebcb', 0.3), { key: 'wall', outline: false });
      pt.fill(rectPts(-300, 335, W + 600, 14), dim('#3f9c74', 0.3), { key: 'stripe', outline: false });
      pt.fill(rectPts(-300, 772, W + 600, 20), dim('#a9b4b3', 0.3), { key: 'skirt', outline: false });
    });
    mid((pt, t) => {
      const R = fresh('goods'), sky = skyColors('park', time, weather);
      for (const [i, x] of [[0, 130], [1, 1460]]) {
        pt.fill(roundRectPts(x, 110, 330, 200, 8), '#ffffff', { key: 'winF' + i });
        pt.fill(rectPts(x + 16, 126, 298, 168), windowSky(sky, time, overcast), { key: 'winG' + i, outline: false });
        windowWeather(pt, weather, t, x + 16, 126, 298, 168, 'ww' + i);
        pt.fill(rectPts(x + 160, 126, 10, 168), '#ffffff', { key: 'winM' + i, outline: false });
      }
      // 招牌：從天花板吊下來
      for (const x of [700, 1220]) pt.fill(rectPts(x - 3, -200, 6, 320), dim('#8b95a1', 0.3), { key: 'sgW' + x, outline: false });
      pt.fill(roundRectPts(600, 110, 720, 170, 18), dim('#3f9c74', 0.15), { key: 'sgB', glow: night });
      pt.fill(roundRectPts(612, 122, 696, 146, 12), dim('#2f8a63', 0.15), { key: 'sgI', outline: false });
      signMarket(pt, 742, 160, 72, '#ffffff');
      for (const [i, x, c] of [[0, 672, '#ef5a4a'], [1, 1262, '#f6a03a']]) {
        pt.fill(circlePts(x, 202, 28, 24), c, { key: 'sgA' + i, outline: false });
        pt.fill(ellipsePts(x + 9, 168, 13, 6, -0.5, 12), '#b6e07a', { key: 'sgL' + i, outline: false });
      }
      shopShelf(pt, R, -290, 300, 'sA', dim);
      shopFridge(pt, 40, 340, 'fA', dim);
      shopShelf(pt, R, 410, 310, 'sB', dim);
      shopProduce(pt, 745, 390, 'pA', dim);
      shopShelf(pt, R, 1160, 310, 'sC', dim);
      shopCheckout(pt, 1510, dim, night);
      shopShelf(pt, R, 1930, 300, 'sD', dim);
    });
  } else if (scene === 'classroom') {
    // 教室：米白牆、下半截刷綠漆；中間大黑板（粉筆字、板擦、粉筆），上面時鐘，兩邊窗戶；角色後面一排學生課桌椅
    far((pt) => {
      pt.fill(rectPts(-300, -200, W + 600, GROUND + 210), dim('#f6ebcb', 0.4), { key: 'wall', outline: false });
      pt.fill(rectPts(-300, 575, W + 600, 215), dim('#9cc4a6', 0.4), { key: 'dado', outline: false });
      pt.fill(rectPts(-300, 567, W + 600, 10), dim('#6f9c7c', 0.4), { key: 'dadoT', outline: false });
      pt.fill(rectPts(-300, 772, W + 600, 20), dim('#7b8f7f', 0.4), { key: 'skirt', outline: false });
    });
    mid((pt, t) => {
      // 下雨、下雪時窗外是陰天的顏色，雨雪畫在玻璃裡
      const sky = skyColors('park', time, weather);
      for (const [i, x] of [[0, 130], [1, 1560]]) {
        pt.fill(roundRectPts(x, 210, 330, 290, 8), '#ffffff', { key: 'winF' + i });
        pt.fill(rectPts(x + 16, 226, 298, 258), windowSky(sky, time, overcast), { key: 'winG' + i, outline: false });
        windowWeather(pt, weather, t, x + 16, 226, 298, 258, 'ww' + i);
        pt.fill(rectPts(x + 160, 226, 10, 258), '#ffffff', { key: 'winM' + i, outline: false });
        pt.fill(rectPts(x + 16, 350, 298, 8), '#ffffff', { key: 'winH' + i, outline: false });
      }
      // 黑板：木框、深綠板面、粉筆溝
      pt.fill(roundRectPts(545, 150, 930, 370, 8), dim('#b07a45', 0.3), { key: 'bbF' });
      pt.fill(rectPts(563, 168, 894, 334), dim('#2f6b52', 0.3), { key: 'bb', outline: false });
      pt.fill(roundRectPts(560, 512, 900, 16, 4), dim('#c9925c', 0.3), { key: 'bbT', outline: false });
      pt.fill(roundRectPts(600, 500, 70, 16, 4), dim('#4a4f58', 0.3), { key: 'bbE', outline: false });
      [['#ffffff', 690], ['#ffe27a', 726], ['#ff9fb0', 762]].forEach(([c, x], i) => pt.fill(roundRectPts(x, 506, 28, 8, 3), c, { key: 'chalk' + i, outline: false }));
      chalkMath(pt, 700, 300, 62, '#f3f7f2');
      chalkDoodle(pt, 1210, 300, '#f3f7f2');
      // 時鐘
      pt.fill(circlePts(1010, 84, 46, 30), '#ffffff', { key: 'clk' });
      pt.fill(circlePts(1010, 84, 5, 10), '#3a3f47', { key: 'clkC', outline: false });
      pt.line([[1010, 84], [990, 66]], '#3a3f47', 6, { key: 'clkH', outline: false });
      pt.line([[1010, 84], [1036, 66]], '#3a3f47', 4, { key: 'clkM', outline: false });
      // 學生的課桌椅（一排，角色後面）
      [190, 540, 890, 1240, 1590].forEach((x, i) => {
        const wood = dim('#d9a869', 0.3), metal = dim('#8b95a1', 0.3), k = 'dk' + i;
        pt.fill(roundRectPts(x + 44, 612, 96, 78, 10), dim('#c98f52', 0.3), { key: k + 'cb' });
        pt.fill(rectPts(x + 50, 690, 7, 96), metal, { key: k + 'c1', outline: false }); pt.fill(rectPts(x + 127, 690, 7, 96), metal, { key: k + 'c2', outline: false });
        pt.fill(roundRectPts(x, 684, 184, 18, 5), wood, { key: k + 't' });
        pt.fill(rectPts(x + 14, 702, 156, 26), shade(wood, -0.15), { key: k + 'd', outline: false });
        pt.fill(rectPts(x + 10, 702, 9, 86), metal, { key: k + 'l1', outline: false }); pt.fill(rectPts(x + 165, 702, 9, 86), metal, { key: k + 'l2', outline: false });
        if (i % 2 === 0) { pt.fill(roundRectPts(x + 104, 668, 56, 14, 3), dim(['#e0473c', '#3b8fe0', '#f2c230'][i / 2], 0.3), { key: k + 'b' }); }
        else pt.fill(roundRectPts(x + 28, 674, 60, 10, 4), dim('#4fa35a', 0.3), { key: k + 'p' });
      });
    });
  } else if (scene === 'room') {
    far((pt) => {
      pt.fill(rectPts(-300, -200, W + 600, GROUND + 210), dim('#f3e2c8', 0.4), { key: 'wall', outline: false });
      pt.fill(rectPts(-300, 760, W + 600, 30), dim('#d9c0a0', 0.4), { key: 'skirt', outline: false });
    });
    mid((pt, t) => {
      const sky = skyColors('park', time, weather);
      pt.fill(roundRectPts(260, 220, 380, 300, 10), '#ffffff', { key: 'winF' });
      pt.fill(rectPts(280, 240, 340, 260), windowSky(sky, time, overcast), { key: 'winG', outline: false });
      windowWeather(pt, weather, t, 280, 240, 340, 260, 'ww');
      pt.fill(rectPts(445, 240, 10, 260), '#ffffff', { key: 'winM', outline: false });
      // 畫風提供圖時，沙發與檯燈、相框、盆栽改貼圖
      // 劇本自己放了沙發（坐的那張）：背景只畫檯燈
      if (opt.sofa || !stamp(pt, 'couch-and-lamp', 1360, 802, 540)) {
        if (!opt.sofa) {
          pt.fill(roundRectPts(1150, 600, 520, 170, 40), dim('#5a7ac4', 0.4), { key: 'sofa' });
          pt.fill(roundRectPts(1130, 560, 70, 210, 30), dim('#4a68b0', 0.4), { key: 'sofaL' });
          pt.fill(roundRectPts(1620, 560, 70, 210, 30), dim('#4a68b0', 0.4), { key: 'sofaR' });
        }
        pt.fill(rectPts(820, 640, 16, 150), '#5a4a3a', { key: 'lampS' });
        pt.fill([[770, 650], [886, 650], [860, 560], [796, 560]], night ? '#ffe08a' : '#f4d9a0', { key: 'lampH', glow: night });
      }
      if (!stamp(pt, 'framed-picture', 1265, 440, 200)) {
        pt.fill(roundRectPts(1250, 260, 220, 160, 8), '#c9a060', { key: 'pic' });
        pt.fill(rectPts(1266, 276, 188, 128), dim('#8fd0e8', 0.4), { key: 'picIn', outline: false });
        pt.fill([[1266, 404], [1330, 330], [1380, 380], [1410, 350], [1454, 404]], dim('#5a9a4a', 0.4), { key: 'picHill', outline: false });
      }
      if (!stamp(pt, 'potted-plant', 190, 800, 250)) {
        pt.fill(roundRectPts(140, 690, 90, 100, 14), '#c9744a', { key: 'pot' });
        for (let k = 0; k < 5; k++) pt.fill(ellipsePts(185 + (k - 2) * 22, 640 - Math.abs(k - 2) * 10, 22, 54, (k - 2) * 0.3, 16), dim('#4f9a4a', 0.4), { key: 'leaf' + k });
      }
    });
  }

  // 地面
  near((pt) => {
    const R = fresh('ground');
    const g = { snow: '#ffffff', beach: '#f1d9a0', city: '#c8c2ba', forest: '#4f8f42', park: '#6cb85a', playground: '#e6b77c', room: '#c89464', classroom: '#c99a68', supermarket: '#dfe3e2', sea: '#ecd59c', desert: '#f2d296', mushroom: '#5fa64a', candy: '#fbc6dc' }[scene];
    pt.fill([[-400, GROUND - 6], [W + 400, GROUND - 6], [W + 400, H + 300], [-400, H + 300]], dim(g, 0.3), { key: 'ground', outline: false, flat: true });
    if (scene === 'supermarket') for (let r = 0; r < 3; r++) { // 磁磚：越近越大
      const y0 = GROUND - 6 + [0, 44, 108][r], y1 = GROUND - 6 + [44, 108, 194][r];
      const at = (k, y) => W / 2 + (k - 8) * (190 + (y - GROUND) * 0.5);
      for (let k = (r % 2); k < 16; k += 2) pt.fill([[at(k, y0), y0], [at(k + 1, y0), y0], [at(k + 1, y1), y1], [at(k, y1), y1]], dim('#cbd3d2', 0.3), { key: 'tile' + r + k, outline: false, flat: true });
    }
    else if (isIndoor(scene)) for (let i = 0; i < 12; i++) pt.fill(rectPts(-200 + i * 200, GROUND - 6, 3, 400), dim(shade(g, -0.15), 0.3), { key: 'board' + i, outline: false });
    // 城市：角色站的人行道在前面，後面是馬路（車子開在這裡，CITY_ROAD_Y），再後面是對面的人行道與建築
    if (scene === 'city') {
      pt.fill([[-400, 812], [W + 400, 812], [W + 400, 880], [-400, 880]], dim('#6f727c', 0.3), { key: 'road', outline: false, flat: true });
      for (let i = 0; i < 12; i++) pt.fill(rectPts(-200 + i * 200, 843, 110, 7), '#f4f1ea', { key: 'lane' + i, outline: false });
      pt.fill([[-400, 880], [W + 400, 880], [W + 400, 892], [-400, 892]], dim('#dcd7ce', 0.3), { key: 'curb', outline: false, flat: true });
    }
    if (scene === 'park' || scene === 'forest' || scene === 'mushroom') for (let i = 0; i < 22; i++) { const x = R.r(-100, W + 100), y = R.r(GROUND + 30, H - 20); pt.fill(circlePts(x, y, 7, 8), ['#ffffff', '#f2c230', '#f08bb0'][i % 3], { key: 'fl' + i, outline: false }); }
    // 遊樂場：軟墊地面上的彩色圓點
    if (scene === 'playground') [[180, 985, 190, '#5fb3a8'], [620, 1030, 150, '#f2cf5b'], [1010, 965, 170, '#e98a6a'], [1440, 1020, 200, '#6fa8dc'], [1850, 970, 160, '#f2cf5b'], [-160, 1010, 150, '#6fa8dc']].forEach(([x, y, r, c], i) => pt.fill(ellipsePts(x, y, r, r * 0.2, 0, 32), dim(c, 0.3), { key: 'mat' + i, outline: false, flat: true }));
    if (scene === 'snow') for (let i = 0; i < 10; i++) pt.fill(ellipsePts(R.r(0, W), R.r(GROUND + 40, H - 30), R.r(60, 160), R.r(8, 16), 0, 18), '#e3eef8', { key: 'sd' + i, outline: false });
    if (scene === 'sea') for (let i = 0; i < 8; i++) {
      const x = R.r(0, W), y = R.r(GROUND + 40, H - 30);
      if (i % 2) { const P = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k / 10) * TAU, r = k % 2 ? 7 : 17; P.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7]); } pt.fill(P, ['#f08a3a', '#e8506a'][i % 4 === 1 ? 0 : 1], { key: 'star' + i }); }
      else pt.fill(ellipsePts(x, y, 16, 10, R.r(0, 3), 10), '#f7e8e0', { key: 'shell' + i });
    }
    if (scene === 'desert') for (let i = 0; i < 14; i++) pt.fill(ellipsePts(R.r(0, W), R.r(GROUND + 30, H - 20), R.r(6, 14), R.r(4, 8), 0, 10), '#d9b47a', { key: 'pb' + i, outline: false });
    if (scene === 'desert') for (let i = 0; i < 6; i++) pt.fill(ellipsePts(R.r(0, W), R.r(GROUND + 40, H - 30), R.r(80, 180), R.r(6, 10), 0, 18), '#f8e0aa', { key: 'sr' + i, outline: false });
    // 糖果王國：地上撒彩色糖粒
    if (scene === 'candy') for (let i = 0; i < 40; i++) {
      const x = R.r(-100, W + 100), y = R.r(GROUND + 20, H - 10), a = R.r(0, 3), c = Math.cos(a), sn = Math.sin(a);
      pt.fill([[x - c * 10 - sn * 3, y - sn * 10 + c * 3], [x + c * 10 - sn * 3, y + sn * 10 + c * 3], [x + c * 10 + sn * 3, y + sn * 10 - c * 3], [x - c * 10 + sn * 3, y - sn * 10 - c * 3]],
        ['#ff5a7a', '#5ab4ff', '#ffd23a', '#6fd06a', '#ffffff'][i % 5], { key: 'spr' + i, outline: false });
    }
    if (scene === 'beach') for (let i = 0; i < 6; i++) pt.fill(ellipsePts(R.r(0, W), R.r(GROUND + 40, H - 30), 18, 10, R.r(0, 3), 10), '#f7f0e0', { key: 'shell' + i });
  });
  return layers;
}

/** 窗外天空的顏色：下雨、下雪時是陰天，白天再壓深一點，白色的雨雪才看得清楚 */
const windowSky = (sky, time, overcast) => (overcast ? (time === 'night' ? sky.top : mix(sky.top, '#6f7f96', 0.35)) : time === 'night' ? '#1c2a5a' : time === 'sunset' ? '#ffb07a' : sky.top);

/** 窗外的雨絲、雪花：只畫在玻璃 (x, y, w, h) 裡面，超出玻璃的部分裁掉；畫在窗格前面、玻璃後面 */
function windowWeather(pt, weather, t, x, y, w, h, key) {
  const R = RNG('window', key);
  if (weather === 'rain') for (let i = 0; i < 24; i++) {
    const len = R.r(26, 42), slant = len * 0.2, x0 = x + slant + 3 + R.r(0, w - slant - 6), y0 = y + ((R.r(0, h + len) + t * R.r(620, 780)) % (h + len)) - len;
    const a = Math.max(y0, y + 2), b = Math.min(y0 + len, y + h - 2);
    if (b - a > 3) pt.line([[x0 - (slant * (a - y0)) / len, a], [x0 - (slant * (b - y0)) / len, b]], '#eef4ff', 3, { key: key + 'r' + i, alpha: 0.75 });
  }
  if (weather === 'snow') for (let i = 0; i < 26; i++) {
    const r = R.r(3, 5.5), m = r + 6, fy = y + r + ((R.r(0, h) + t * R.r(28, 60)) % (h - r * 2));
    pt.fill(circlePts(x + m + R.r(0, w - m * 2) + Math.sin(t * 0.8 + i) * 5, fy, r, 8), '#ffffff', { key: key + 's' + i, outline: false, alpha: 0.95 });
  }
}

/** 天氣粒子（螢幕座標，畫在最上層） */
export function weatherParticles(pt, weather, t, scene) {
  if (weather === 'none' || scene === 'sea' || (isIndoor(scene) && weather !== 'stars')) return; // 海底沒有天氣；室內只看得到窗外（星星照畫）
  const R = RNG('weather', weather);
  if (weather === 'snow') for (let i = 0; i < 90; i++) {
    const sp = R.r(40, 110), x = (R.r(0, W) + Math.sin(t * 0.8 + i) * 30 + 2000) % W, y = (R.r(0, H) + t * sp) % (H + 20) - 10;
    pt.fill(circlePts(x, y, R.r(3, 7), 8), '#ffffff', { key: 'sn' + i, outline: false, alpha: 0.9 });
  }
  // 雨絲：淺色、較長，在灰色天空上才看得清楚；分遠近兩層，遠的細而慢
  if (weather === 'rain') for (let i = 0; i < 170; i++) {
    const near = i % 3 === 0, sp = near ? 1500 : 1100, len = near ? 46 : 30;
    const x = (R.r(0, W) - t * 260 + 4000) % W, y = (R.r(0, H) + t * sp) % (H + 80) - 40;
    pt.line([[x, y], [x - len * 0.25, y + len]], near ? '#eef4ff' : '#d4deee', near ? 3.5 : 2.5, { key: 'rn' + i, alpha: near ? 0.8 : 0.6 });
  }
  if (weather === 'leaves' || weather === 'petals') for (let i = 0; i < 26; i++) {
    const x = (R.r(0, W) + Math.sin(t * 1.2 + i) * 60 - t * 40 + 4000) % W, y = (R.r(0, H) + t * R.r(40, 80)) % (H + 30) - 15;
    const c = weather === 'leaves' ? R.pick(['#e8833a', '#f2c230', '#c8543a']) : R.pick(['#ffc0d4', '#ffd8e4', '#ffffff']);
    pt.fill(ellipsePts(x, y, 12, 6, t * 2 + i, 10), c, { key: 'lf' + i, outline: false });
  }
  if (weather === 'stars') for (let i = 0; i < 40; i++) {
    const x = R.r(0, W), y = R.r(0, 520), k = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.7);
    pt.fill(circlePts(x, y, 2 + 2 * k, 6), '#fff8d8', { key: 'st' + i, outline: false, alpha: 0.5 + 0.5 * k });
  }
}

export { TAU };
