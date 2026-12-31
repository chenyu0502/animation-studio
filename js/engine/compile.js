// 把劇本整理成「任何時間點都查得到狀態」的時間軸：角色位置與動作、道具在誰手上或飛在空中、
// 自動加上的特效與音效（丟中時的撞擊、跳躍、說話），以及鏡頭。
import { ACTIONS, DRIVE_SEC, SEATS, SEAT_H, seatSlots, sizeK } from './script.js';
import { CRITTERS } from './critters.js';
import { EXTRA_PROPS } from './fluent.js';
import { CREATURES, creatureChoices, lenCap } from './creatures3d.js';
import { SNOWMAN_K } from './things.js';
import { propPx2d } from './propsize.js';
import { HIP_UP, RIDES, SANDBOX, SEESAW, SPRINGER, domeGrips, domePhases, domeState, sandNow, springNow, pushPlan, pushState, seesawNow, seesawSeat, SLIDE, SLIDE_MAX, SLIDE_MIN, SWING, slidePhases, slideState, swingNow, swingState } from './rides.js';

/** 有彈性的球：落地會彈幾下、滾一小段才停（不是一碰到地就停住） */
export const BOUNCY = new Set(['ball', 'soccer', 'basketball', 'volleyball']);
/** 球在地上時球心的高度（2D 地上道具畫在 GROUND - 6，球的圖往上再 2） */
const BALL_FLOOR = GROUND - 8;
const BALL_FLOOR_UP = 8 / CHAR_SCALE, BALL_R2D = 25; // 運球：球心離地（以 S 為單位）、2D 籃球半徑
const GRAVITY = 2450;
/** 踢球時球在腳前面多遠（2D 世界座標） */
const KICK_FOOT = 34 * CHAR_SCALE;
/** 籃球架（2D 世界座標，乘 CHAR_SCALE）：籃框中心離柱子多遠、離地多高；投籃時站在籃框前多遠 */
/** 游泳時身體中線離地面多高（像素，再乘角色大小）；海底場景再往上浮 */
export const SWIM_UP = 40, SEA_UP = 120;
/** 海邊游泳：走進海裡、走回沙灘各花幾秒；2D 背景的海在 y≈600～790，游泳的人在 SEA_Y 的水面、縮成 SEA_K 倍（在後面、比較遠） */
export const WADE = 0.9, SEA_Y = 712, SEA_K = 0.5;
export const HOOP = { rim: 75, height: 330, board: 42, r: 30, shot: 190 };
/** 搶籃板：站在籃框前多遠（out）、手往前伸多少（reach）、跳起來抓球的高度（h）、球打框後多久被抓到（out2）、
 *  起跳前多久開始蹲（lead）、抓到球之後這段還有多久（after：落地、護球） */
/** 蓋火鍋：站在投籃的人前面多遠（gap）、拍球的手往前伸多少（reach）、拍到球的高度（h）、出手後多久拍到（t）、
 *  球被拍飛多遠（fly）、多久落地（down）、起跳前多久開始蹲（lead）、拍到之後這段還有多久（after） */
export const BLK = { gap: 125, reach: 40, h: 332, t: 0.2, fly: 260, down: 0.5, lead: 0.62, after: 1.0 };
export const REB = { out: 100, reach: 16, h: 338, out2: 0.5, lead: 0.8, after: 0.9 };
/** 籃框中心（2D 世界座標） */
export const rimOf = (p, x = stageX(p.x)) => ({ x: x + (p.facing ?? 1) * HOOP.rim * CHAR_SCALE, y: GROUND - HOOP.height * CHAR_SCALE });
/** 運球：一下多久（走路、站著）、跑步時快一點 */
const DRIBBLE = { walk: 0.5, run: 0.36 };
/** 運球過人：在對方前面多遠停下來晃（×CHAR_SCALE）、換手那一下（一拍）幾秒、切過去時一拍幾秒 */
const BEAT = { stop: 115, cross: 0.34, burst: 0.36, speed: 460 };
// 抄截：ph 運球拍子裡的哪一刻把球撥掉（球剛從地上彈起來、還沒回到手上）；gap 抄截的人和運球的人的距離；lead 提早幾秒壓低、伸手；
// step 撥球時往前跨多遠；grab 球撥掉後彈一下、幾秒後被撿起來；after 撿起來後護球多久；dart 截傳球時衝進去的速度
// 卡位：卡位的人和被擋的人的距離（背貼著對方肚子，大頭不會疊在一起）
const BOX = { gap: 112 };
// 上籃（離籃框的距離是 CHAR_SCALE 前的像素）：gather 收球的地方、take 起跳的地方、land 落地的地方；
// steps 收球跨兩步的秒數、up 起跳到出手（最高點）的秒數、down 出手到落地、after 落地後
const LAY = { gather: 330, take: 175, land: 55, steps: 0.42, up: 0.33, down: 0.3, after: 0.65 };
/** 灌籃：收球的地方、起跳的地方、扣籃時人在籃框前多遠（×CHAR_SCALE）；跨兩步、起跳到扣進、掛在籃框上、落下、落地後幾秒；slam 球從手上被壓進籃框、drop 從籃框砸到地上幾秒 */
/** 快攻：全速推進的速度（像素／秒）、推進運球一拍幾秒、球推在身體前面多遠；追的人停在落地的人後面多遠、晚幾秒到（×CHAR_SCALE） */
const FB = { speed: 700, P: 0.46, fx: 60, trail: 240, late: 0.3, run: 0.46, min: 0.55, back: 0.62 };
/** 快攻的助跑：離落點 room 像素時，衝刺（至少 FB.run 秒）、跨步、起跳照同一個比例縮短放慢，前後速度才接得上。1＝全速；K 是 LAY 或 DUNK，end 是落點（同 CHAR_SCALE 單位） */
const fbFull = (K, end, S) => (K.gather - end) * S + FB.speed * FB.run;
const DUNK = { gather: 480, take: 300, at: 78, steps: 0.42, up: 0.52, hang: 0.62, down: 0.32, after: 0.85, slam: 0.09, drop: 0.2, back: 18 };
/** 扣籃時肩膀大約和籃框一樣高（手才能從上面往下壓）、掛框時手臂拉直：身體各要離地多高（角色自己的單位，S 是角色的縮放） */
function dunkHeights(rim, S) {
  const [sx, sy] = shoulderOf({}), H = (GROUND - rim.y) / S, dx = Math.min(78, DUNK.at + DUNK.back - (HOOP.r * CHAR_SCALE * 0.8) / S - sx);
  return { peak: H - sy - 4, hangY: H - sy - Math.sqrt(86 * 86 - dx * dx) };
}
/** 片段裡的移動比例：運球過人的晃、換手與上籃收球是等速；上籃在空中到 mv 秒落地就停 */
const moveU = (s, t) => (s.beatPh === 'hesi' || s.beatPh === 'cross' || s.lin ? seg(t, s.t0, s.t1) : s.mv ? seg(t, s.t0, s.mv) : EZ.io(seg(t, s.t0, s.t1)));
// 擋拆：擋拆的人站在防守的人旁邊多遠（面對面），擋完轉身往籃框切入多遠（有籃框就切到籃框底下，不停在投籃的人旁邊）
const SCR = { gap: 120, roll: 270 };
/** 被卡位的人：在後面面向籃框，身體往前靠推、腳一前一後，雙手往前推在對方肩膀、背上想繞過去，抬頭看球 */
const boxedPose = (t) => ({ ...idlePose(t), armF: [1.7, 0.35], armB: [1.35, 0.75], lean: 0.2, bodyY: -10 + 1.5 * Math.sin(t * 4.2 + 1.2), legF: [0.35, 0.4], legB: [-0.4, 0.55], head: -0.4, expr: 'focus', mouth: 0.15 });
const STL = { ph: 0.3, gap: 200, step: 50, lead: 0.34, grab: 0.46, after: 0.75, dart: 650 };
/** 足球盤球：每 0.55 秒用腳輕點一下，球被點出去一點、人再追上 */
const FOOT_P = 0.55;
function footDribble(x, facing, t, t0) {
  const v = (((t - t0) / FOOT_P) % 1 + 1) % 1;
  return { x: x + facing * KICK_FOOT * (0.8 + 1.1 * Math.sin(Math.PI * v)), y: BALL_FLOOR, v };
}
/**
 * 足球花式（u 是這段動作的進度 0～1）：
 * 0～0.12 球在腳邊；0.12～0.40 腳一挑，球飛過頭再落到胸口；0.40～0.48 胸口停球（身體往後仰）；
 * 0.48～0.62 球從胸口掉到膝蓋前；0.62～0.80 腳顛一下；0.80～0.88 球往下掉，0.88 一腳凌空踢出去（TRICK_KICK）。
 * 回傳球的位置，以及前腳（大腿、膝蓋）與上身後仰的角度（2D、3D 共用）。
 */
const TRICK_KICK = 0.88;
function trickAt(x, facing, u, k) {
  const chestY = GROUND - 140 * CHAR_SCALE * k, kneeY = GROUND - 62 * CHAR_SCALE * k;
  const footX = x + facing * KICK_FOOT, chestX = x + facing * 20 * CHAR_SCALE * k, kneeX = x + facing * KICK_FOOT * 0.85;
  const bump = (a, b) => Math.sin(Math.PI * clamp((u - a) / (b - a)));
  let bx, by;
  if (u < 0.12) { bx = footX; by = BALL_FLOOR; }
  else if (u < 0.40) { const w = seg(u, 0.12, 0.40); bx = lerp(footX, chestX, w); by = lerp(BALL_FLOOR, chestY, w) - Math.sin(Math.PI * w) * 150 * CHAR_SCALE * k; }
  else if (u < 0.48) { bx = chestX; by = chestY + 4 * Math.sin(seg(u, 0.40, 0.48) * Math.PI); }
  else if (u < 0.62) { const w = seg(u, 0.48, 0.62); bx = lerp(chestX, kneeX, w); by = lerp(chestY, kneeY, w * w); }
  else if (u < 0.80) { const w = seg(u, 0.62, 0.80); bx = kneeX; by = kneeY - Math.sin(Math.PI * w) * 75 * CHAR_SCALE * k; }
  else { bx = kneeX; by = lerp(kneeY, kneeY + 14 * CHAR_SCALE * k, seg(u, 0.80, TRICK_KICK)); }
  // 腳：挑球、顛球是抬腳點一下；凌空踢是往後抬再往前踢直
  const wind = EZ.io(seg(u, 0.78, 0.86)), hit = EZ.o(seg(u, 0.86, 0.92)), back = EZ.io(seg(u, 0.94, 1));
  let hip = 0.55 * bump(0.08, 0.2) + 0.9 * bump(0.56, 0.68), knee = 0.7 * bump(0.08, 0.2) + 0.5 * bump(0.56, 0.68);
  if (u >= 0.78) { hip = lerp(lerp(0, -0.6, wind), 1.4, hit) * (1 - back); knee = lerp(lerp(0, 1.1, wind), 0.1, hit) * (1 - back); }
  const lean = -0.32 * bump(0.34, 0.54);
  return { x: bx, y: by, hip, knee, lean, spin: facing * u * 8 };
}
/** 踢出去的球打到人的高度（2D 身高單位，大約肚子） */
/** 排球：擊球的時間點（動作的比例）、擊球的高度（雙手舉在頭上，2D 像素，乘上 CHAR_SCALE 與身材） */
/** 沙堡的寬度（2D 像素，乘上 CHAR_SCALE；things.js 的 drawSandcastle） */
export const SANDCASTLE_W = 170;
/** 放風箏：風箏升上去、收回來的秒數，飛在天上的位置（離人多遠、多高，CHAR_SCALE 前的 px） */
/** 衝浪：衝浪板浮在浪上的高度、上下起伏、前後傾斜（CHAR_SCALE 前的 px、弧度） */
export const SURF = { up: 22, bob: 12, tilt: 0.1 };
/** 水上摩托車：浮在水面的高度、上下起伏、前後傾斜，座位高度（CHAR_SCALE 前的 px） */
export const JET = { up: 10, bob: 5, tilt: 0.05, seat: 62 };
/** 獨木舟：浮在水面的高度、起伏、傾斜，座位高度（坐在船艙裡，很低）；划一下（左右各一槳）的秒數 */
export const KAYAK = { up: 4, bob: 4, tilt: 0.04, seat: 12, stroke: 1.3 };
/** 立槳（SUP）：站在又長又寬的板子上，浪小、晃得少；stroke 是划一下的秒數 */
export const SUP = { up: 6, bob: 4, tilt: 0.04, stroke: 1.6 };
/** 腳踏船：船身寬、晃得少；seat 是座位高度 */
export const PEDAL = { up: 3, bob: 3, tilt: 0.03, seat: 60 };
/** 香蕉船：被快艇拖著、一路彈跳（bob 大、晃得快）；seat 是座位（香蕉管子頂端）的高度，gap 是一個位子的長度，go 是沒寫 to 時往前開多遠 */
export const BANANA = { up: 6, bob: 9, tilt: 0.06, seat: 40, gap: 62, go: 460 };
/**
 * 快艇：nose 是香蕉船頭在第一個位子前面多遠（乘第一個位子那個人的 S，和香蕉船一樣大小）；
 * 快艇照大人的大小畫（乘 CHAR_SCALE）：rope 是拖繩長度、seat 是駕駛座在船尾往前多遠、seatH 是座位高度
 */
export const TOW = { nose: 78, rope: 170, seat: 70, seatH: 46 };
export const KITE = { rise: 1.1, down: 0.8, dx: 220, dy: 400 };
export const VOLLEY_HIT = 0.45, VOLLEY_UP = 205;
const KICK_HIT = 80; // px/s²（小孩約 300px 高，大約 1 公尺 250px）
import { animalPose, blendPose, idlePose, personPose, reachArmF, shoulderOf } from './rig.js';
import { ANIMAL_SCALE, CHAR_SCALE, DRIB_TOP, EZ, PASS_REL, GROUND, SHOT_REL, W, clamp, dribbleCurve, lerp, seg } from './core.js';

/** 劇本的 0..100 → 世界座標 x */
export const stageX = (x) => (x < 0 ? OFF_LEFT_X : x > 100 ? OFF_RIGHT_X : 170 + x * 15.8);
/** 畫面外的世界座標：離邊緣夠遠，連最大的狗都完全看不到 */
const OFF_LEFT_X = -300, OFF_RIGHT_X = 2220;
const isOff = (wx) => wx < 0 || wx > 1920;
const BLEND = 0.18;
/** 轉身過場的秒數 */
const TURN = 0.18;
/** 舞台上角色中心能到的範圍（世界座標） */
const MIN_X = 90, MAX_X = 1830;

/**
 * 角色身體的半寬（世界座標）。貓狗身體橫躺、頭在前面，比人寬很多；
 * 站位都用它算，角色才不會疊成一團。
 */
export function halfWidth(ch) {
  const s = sizeK(ch) * CHAR_SCALE;
  if (ch.kind === 'person') return 52 * s;
  if (ch.critter) return Math.max(40, CRITTERS[ch.critter].h * 0.55) * ANIMAL_SCALE * s;
  return (ch.kind === 'cat' ? 98 : 105) * ANIMAL_SCALE * s;
}
/**
 * 大型恐龍在 2D 畫面上的半個身長（和 dino2d.js 畫的一樣大）：站位要讓整隻都在畫面內，鏡頭才拍得到頭和尾巴。
 * 其他角色回傳 0
 */
function bodyHalf(ch) {
  const m = ch.critter && ch.kind !== 'person' ? creatureChoices(ch)[0] : null, c = m && CREATURES[m];
  if (!c?.len) return 0;
  const S = sizeK(ch) * CHAR_SCALE;
  return (Math.min((c.h * 270) / 200, 380, lenCap(m, S)) * S * c.len) / 2;
}
/** 大型恐龍（暴龍、三角龍、劍龍、雷龍……，不含迅猛龍）：走路有咚咚的重腳步聲；回傳 3D 模型的設定，其他角色回傳 null */
function heavyOf(ch) {
  const m = ch.critter && ch.kind !== 'person' ? creatureChoices(ch)[0] : null, c = m && CREATURES[m];
  return c?.len && c.h >= 190 ? c : null;
}
/** 動物的叫聲（Freesound 錄音，vendor/freesound/sfx）：角色種類 → voice-*；人、沒有錄音的動物（企鵝、魚、恐龍……）回傳 null */
const VOICE_OF = {
  bird: 'bird', parrot: 'bird', flamingo: 'bird', duck: 'duck', swan: 'duck', chicken: 'chicken', 'baby-chick': 'chicken', rooster: 'rooster',
  cow: 'cow', buffalo: 'cow', pig: 'pig', tiger: 'growl', bear: 'growl', horse: 'horse', zebra: 'horse', goat: 'goat', frog: 'frog', owl: 'owl',
  elephant: 'elephant', monkey: 'monkey', gorilla: 'monkey', mouse: 'mouse', chipmunk: 'mouse', honeybee: 'bee', snake: 'snake', dolphin: 'dolphin',
};
export function voiceOf(ch) {
  if (!ch || ch.kind === 'person') return null;
  const v = ch.critter ? VOICE_OF[ch.critter] : ch.species ? VOICE_OF[ch.species] : ch.kind === 'cat' || ch.kind === 'dog' ? ch.kind : null;
  return v ? 'voice-' + v : null;
}
/** 音效的左右聲道：跟著角色在畫面上的位置；畫面外的從那一邊傳來 */
export const panOf = (x) => clamp((x - W / 2) / 1400, -0.85, 0.85);
/** 音效的遠近：畫面內正常音量，畫面外離邊緣越遠越小聲（走進來的過程越來越大聲） */
export const nearOf = (x) => Math.max(0.3, 1 - Math.max(0, -x, x - W) / 1100);
/** 角色在舞台上能站的範圍（大型恐龍整隻要在畫面內） */
/** 球場：場上有籃球架時，人只能站在籃板前面（籃框朝向的那一邊），不會跑到籃板後面；compile 開頭依籃球架設定 */
let CLO = MIN_X, CHI = MAX_X;
const COURT_PAD = 34;
function setCourt(props) {
  CLO = MIN_X; CHI = MAX_X;
  for (const h of props.filter((p) => p.kind === 'hoop')) {
    const f = h.facing ?? 1, bx = stageX(h.x) + f * HOOP.board * CHAR_SCALE, m = COURT_PAD * CHAR_SCALE;
    if (f > 0) CLO = Math.max(CLO, bx + m); else CHI = Math.min(CHI, bx - m);
  }
  if (CHI - CLO < 300) { CLO = MIN_X; CHI = MAX_X; }
}
const stageLo = (ch) => Math.max(ch.kind === 'person' ? CLO : MIN_X, bodyHalf(ch) + 30), stageHi = (ch) => Math.min(ch.kind === 'person' ? CHI : MAX_X, W - bodyHalf(ch) - 30);
/** 角色的畫面外位置：一般大小的照 stageX；比一般大的（恐龍、大怪獸）依身寬再往外推，頭、尾巴才不會伸進畫面 */
const offX = (ch, x) => { const w = stageX(x); return !isOff(w) ? w : w + Math.sign(w - 960) * Math.max(0, halfWidth(ch) * 2.2 - 160); };
/** 撿東西時，手（人）或嘴（貓狗，頭在身體最前面）離身體中心多遠 */
// 推東西：每秒往前推多遠（比走路慢）；道具離手多遠看道具一半寬
const PUSH_SPEED = 95;
// 2D 人彎腰推時手伸得比 3D 遠：2D 畫面裡道具再往前放這麼多，才會在手前面
const PUSH_2D = 45;
// 推車這類高的道具：用一般推的姿勢（雙手平伸握把手），車頭跟著推的方向；2D 往前挪多少另外調
const TALL_PUSH = { cart: 0 };
// 購物車的籃子：裡面的東西離地多高、一個一個左右隔多遠（舞台像素，乘 CHAR_SCALE）
const CART_FLOOR = 95, CART_SLOT = 30;
const push2d = (kind) => TALL_PUSH[kind] ?? PUSH_2D;
const pushHalf = (kind) => clamp((propPx2d(kind, CHAR_SCALE) || 60) / 2, 14, 110);
export const reach = (ch) => (ch.kind === 'person' ? 40 : halfWidth(ch) * 0.95);

/** 兩個角色站著時至少要隔多遠（各自半寬相加再留一點空隙） */
export const minGap = (a, b) => halfWidth(a) + halfWidth(b) + 24;
/** 互動（擁抱、給東西、說話）時站多近：身體剛好碰到 */
export const touchGap = (a, b) => (halfWidth(a) + halfWidth(b)) * 0.82;

/**
 * 把一開始的站位拉開：依位置排序，太近的往右推，超出舞台再整體往左推回來。
 * 角色太多、舞台放不下時，平均分配整個舞台。
 */
export function spreadStart(chars, xs) {
  const order = chars.map((c, i) => i).sort((i, j) => xs[i] - xs[j]);
  const out = xs.slice();
  const need = order.slice(1).reduce((sum, k, n) => sum + minGap(chars[order[n]], chars[k]), 0);
  if (need > MAX_X - MIN_X) {
    order.forEach((k, n) => { out[k] = MIN_X + ((MAX_X - MIN_X) * n) / Math.max(1, order.length - 1); });
    return out;
  }
  for (let n = 1; n < order.length; n++) {
    const a = order[n - 1], b = order[n];
    out[b] = Math.max(out[b], out[a] + minGap(chars[a], chars[b]));
  }
  for (let n = order.length - 1; n >= 0; n--) {
    const b = order[n], next = order[n + 1];
    const limit = next === undefined ? MAX_X : out[next] - minGap(chars[b], chars[next]);
    out[b] = Math.min(out[b], limit);
  }
  for (const k of order) out[k] = Math.max(MIN_X, out[k]);
  return out;
}

/** 滾雪球：滾了幾秒，雪球就變多大（1 倍到 4.5 倍） */
export const SNOW_MAX = 4.5;
function snowScale(rolls, pid, t) {
  let sec = 0;
  for (const r of rolls) if (r.prop === pid && t > r.t0) sec += Math.min(t, r.t1) - r.t0;
  return Math.min(SNOW_MAX, 1 + sec * 0.38);
}
/** 道具在 t 秒的大小（只有滾過的雪球會變大） */
/** 沙堡堆好了多少（0～1）：所有人堆這座沙堡的時間加起來，堆完就是 1；沒有人堆的是堆好的沙堡 */
export function buildK(model, pid, t) {
  const bs = (model.builds ?? []).filter((b) => b.prop === pid);
  if (!bs.length) return 1;
  const total = bs.reduce((sum, b) => sum + (b.t1 - b.t0), 0);
  return clamp(bs.reduce((sum, b) => sum + clamp(t - b.t0, 0, b.t1 - b.t0), 0) / Math.max(total, 1e-3));
}
export const propScale = (model, pid, t) => (model.rolls?.length ? snowScale(model.rolls, pid, t) : 1);

/** 坐著也能做的動作：坐下後接著笑、說話、歡呼，要繼續坐著 */
const SEATED_OK = new Set(['laugh', 'talk', 'cheer', 'cry', 'look', 'think', 'shrug', 'wave', 'eat', 'idle', 'read']);
/** 這一段是不是接在坐下後面（中間沒有站起來）；是的話回傳那段坐下 */
function seatedFrom(list, i) {
  for (let j = i - 1; j >= 0; j--) {
    const s = list[j], nx = list[j + 1];
    if (s.t1 < nx.t0 - 0.05) return null;
    if (s.act === 'sit') return s;
    if (!SEATED_OK.has(s.act) || s.move) return null;
  }
  return null;
}

export function compile(script) {
  setCourt(script.props ?? []);
  const chars = script.characters;
  const byId = Object.fromEntries(chars.map((c) => [c.id, c]));
  const segs = Object.fromEntries(chars.map((c) => [c.id, []]));
  /** 這個人在 t 時是不是正在講電話（劇本的 phone 動作期間；中間插的說話算在講電話裡） */
  const onPhoneAt = (who, t) => script.actions.some((b) => b.who === who && b.do === 'phone' && b.t < t && b.t + b.dur > t);
  // 一開始在畫面外的角色不參與拉開（它們等一下才會走進來）
  const onIdx = chars.map((c, i) => i).filter((i) => !isOff(stageX(chars[i].x)));
  const spread = spreadStart(onIdx.map((i) => chars[i]), onIdx.map((i) => stageX(chars[i].x)));
  const startX = chars.map((c) => offX(c, c.x));
  onIdx.forEach((i, n) => { startX[i] = clamp(spread[n], stageLo(chars[i]), stageHi(chars[i])); });
  const start = Object.fromEntries(chars.map((c, i) => [c.id, { x: startX[i], facing: c.facing }]));
  const sfx = [];
  const autoFx = [];
  const rumbles = []; // 吼叫的畫面震動 { t, dur, k }
  const projectiles = [];
  const propEvents = Object.fromEntries(script.props.map((p) => [p.id, []]));
  const propById = Object.fromEntries(script.props.map((p) => [p.id, p]));
  /** 滾雪球的紀錄、雪人帽子被打飛的時間、飛走的帽子 */
  const rolls = [], hatOff = {}, hats = [], builds = [];
  const snowK = (pid, t) => snowScale(rolls, pid, t);

  /** 香蕉船（同一條船的人第一次排的時候決定整條船怎麼開） */
  const bananas = {};
  const bananaPlan = (a, t0, t1) => {
    if (bananas[a.boat]) return bananas[a.boat];
    const riders = script.actions.filter((b) => b.boat === a.boat && b.do === 'bananaboat' && byId[b.who]);
    if (!riders.length) return null;
    const xs = riders.map((b) => placeAt(b.who, t0).x), bx0 = xs.reduce((s, x) => s + x, 0) / xs.length;
    let dir = placeAt(riders[0].who, t0).facing || 1, bx1;
    if (typeof a.to === 'number') {
      bx1 = clamp(stageX(a.to), MIN_X, MAX_X);
      if (Math.abs(bx1 - bx0) > 20) dir = bx1 > bx0 ? 1 : -1;
    } else {
      if (bx0 + dir * BANANA.go > MAX_X || bx0 + dir * BANANA.go < MIN_X) dir = -dir;
      bx1 = clamp(bx0 + dir * BANANA.go, MIN_X, MAX_X);
    }
    // 位子：上船時站得最前面（往船開的方向）的人坐第一個，大家不用互相穿過去
    const order = riders.map((b, i) => [b.who, xs[i] * dir]).sort((p, q) => q[1] - p[1]);
    const seat = Object.fromEntries(order.map(([w], k) => [w, k]));
    return (bananas[a.boat] = { id: a.boat, t0, t1, bx0, bx1, dir, n: riders.length, seat, S: sizeK(byId[order[0][0]]) * CHAR_SCALE });
  };

  /** 角色在 t 秒的位置與面向（只看已經排好的片段） */
  const placeAt = (id, t) => {
    let { x, facing } = start[id];
    for (const s of segs[id]) {
      if (t < s.t0) break;
      if (s.overlay) continue;
      const u = s.move ? moveU(s, t) : 1;
      x = s.move ? lerp(s.x0, s.x1, u) : s.x1;
      facing = s.facing;
    }
    return { x, facing };
  };
  const propPlaceAt = (id, t) => {
    const p = propById[id];
    const evs = propEvents[id];
    // 購物車裡的東西：還沒被拿出來前跟著車子走
    if (p.in && propById[p.in]?.kind === 'cart' && !(evs.length && t >= evs[0].t)) return { x: propPlaceAt(p.in, t).x, holder: null };
    let x = stageX(p.x), holder = p.holder, gap = 0;
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      if (t < e.t) break;
      if (e.type === 'hold' || e.type === 'push') { holder = e.who; gap = e.type === 'push' ? e.gap ?? 0 : 0; }
      // 丟出去、還在空中：當成已經在落點。角色這時跑去撿，會跑向球要落下的地方（像狗預判落點），
      // 不會以為球還在丟的人手上而跑反方向。
      if (e.type === 'fly') {
        holder = null;
        const end = evs.slice(i + 1).find((n) => n.type === 'land' || n.type === 'drop' || n.type === 'gone');
        if (end?.x !== undefined) x = end.x;
        if (end?.type === 'gone') holder = '__gone';
      }
      if (e.type === 'land' || e.type === 'drop') { holder = null; x = e.x; }
      if (e.type === 'gone') holder = '__gone';
    }
    // 推著走的道具在推的人手前面
    if (holder && holder !== '__gone') { const h = placeAt(holder, t); return { x: h.x + h.facing * gap, holder }; }
    return { x, holder };
  };

  /**
   * 為移動挑一個落腳點：在整個舞台上找「和別人重疊最少、離原本目的地最近」的位置。
   * partner 是走過去之後要互動的對象：要站在碰得到他的距離（左右兩側都試）。
   * 用打分數而不是一個推一個，角色很多時才不會被推回原地或推到舞台邊。
   */
  const placeFor = (dest, who, t, partner, fromX, propX = null, fromT = null) => {
    const me = byId[who];
    const others = chars.filter((c) => c.id !== who && c.id !== partner).map((c) => {
      const o = { x: placeAt(c.id, t).x, gap: minGap(me, c) };
      // 同一段時間也在走的人（例如一起走去排隊）：記下他出發與到達的位置，不要和他交叉、穿過去
      if (fromT !== null) {
        const x0 = placeAt(c.id, fromT).x, xm = placeAt(c.id, (fromT + t) / 2).x;
        if (Math.abs(o.x - x0) > 4 || Math.abs(xm - x0) > 4) o.x0 = x0;
      }
      return o;
    });
    const px = partner ? placeAt(partner, t).x : null, touch = partner ? touchGap(me, byId[partner]) : 0;
    const cost = (x) => {
      let c = 0;
      for (const o of others) {
        c += Math.max(0, o.gap - Math.abs(x - o.x)) * 4;
        // 一起走的人前後順序不變：本來在他前面的，到了還在他前面（排隊不會疊在一起、互相穿過）
        if (o.x0 !== undefined && Math.abs(fromX - o.x0) > 4 && Math.sign(fromX - o.x0) !== Math.sign(x - o.x)) c += 400; // 比疊在一起輕：空間不夠時寧可換順序也不要疊
      }
      if (partner) c += Math.abs(Math.abs(x - px) - touch) * 6 + Math.max(0, touch * 0.8 - Math.abs(x - px)) * 20;
      // 走過去要撿的道具：手（人）或嘴（貓狗）要碰得到道具（誤差 60px 內），比避開別人重要
      if (propX !== null) c += Math.max(0, Math.abs(Math.abs(x - propX) - reach(me)) - 60) * 30;
      // 劇本要角色走去遠處，卻停在原地（看起來像在原地跑步）：扣分
      if (Math.abs(dest - fromX) > 150) c += Math.max(0, 120 - Math.abs(x - fromX)) * 8;
      return c + Math.abs(x - dest);
    };
    let best = clamp(dest, CLO, CHI), bestCost = cost(best);
    for (let x = MIN_X; x <= MAX_X; x += 10) {
      const c = cost(x);
      if (c < bestCost - 1e-6) { best = x; bestCost = c; }
    }
    return best;
  };

  // ---- 座位：坐下的人坐在哪一個位子（同一張沙發、長椅的人錯開，坐著的時間重疊時不坐同一個位子）
  const taken = [];
  /** 坐下這段一直坐到什麼時候（後面接著坐著說話、笑…也算） */
  const seatedUntil = (a) => {
    let end = a.t + a.dur;
    for (const b of script.actions) {
      if (b.who !== a.who || b.t <= a.t || b === a) continue;
      if (b.t > end + 0.05 || !SEATED_OK.has(b.do) || ACTIONS[b.do][2]) break;
      end = Math.max(end, b.t + b.dur);
    }
    return end;
  };
  // 排球：每一下在動作的 VOLLEY_HIT 擊球（雙手在頭上）。下一下是接球的人（target，沒有 target 就是自己托球）在 3 秒內打的，
  // 就連成一串：球直接飛到他頭上的手，不落地；沒人接的最後一下落在對方（或自己）前面的地上
  const vHit = (a) => a.t + a.dur * VOLLEY_HIT;
  const volleyNext = new Map(), volleyPrev = new Set();
  {
    const vs = script.actions.filter((a) => a.do === 'volley' && a.prop && propById[a.prop] && byId[a.who]).sort((p, q) => vHit(p) - vHit(q));
    for (const a of vs) {
      const recv = a.target && byId[a.target] ? a.target : a.who;
      const n = vs.find((b) => b !== a && b.prop === a.prop && vHit(b) > vHit(a) + 0.05);
      if (n && n.who === recv && vHit(n) - vHit(a) >= 0.5 && vHit(n) - vHit(a) <= 3.2) { volleyNext.set(a, n); volleyPrev.add(n); }
    }
  }
  /** 這一下擊球的位置：雙手舉在頭上、身體前面一點（面向傳球的對象） */
  const volleyFace = (a) => {
    const p = placeAt(a.who, a.t), tx = a.target && byId[a.target] && a.target !== a.who ? placeAt(a.target, a.t).x : null;
    return tx !== null && Math.abs(tx - p.x) > 20 ? (tx > p.x ? 1 : -1) : p.facing;
  };
  const volleyAt = (a) => {
    const p = placeAt(a.who, a.t), k = sizeK(byId[a.who]);
    return { x: p.x + volleyFace(a) * 30 * CHAR_SCALE * k, y: GROUND - VOLLEY_UP * CHAR_SCALE * k };
  };
  const slotOf = new Map();
  /** 這次坐下的位子（2D 世界座標 x）：挑沒人坐、離 nearX 最近的位子 */
  const seatX = (a, nearX) => {
    if (slotOf.has(a)) return slotOf.get(a);
    const p = propById[a.seat], cx = stageX(p.x), end = seatedUntil(a);
    const xs = seatSlots(p).map((o) => clamp(cx + o * CHAR_SCALE, MIN_X, MAX_X));
    const free = xs.map((x, i) => i).filter((i) => !taken.some((o) => o.seat === a.seat && o.slot === i && o.t0 < end && a.t < o.t1));
    const pool = free.length ? free : xs.map((x, i) => i);
    const i = pool.sort((m, n) => Math.abs(xs[m] - nearX) - Math.abs(xs[n] - nearX))[0];
    taken.push({ seat: a.seat, slot: i, t0: a.t, t1: end });
    slotOf.set(a, xs[i]);
    return xs[i];
  };

  // ---- 盪鞦韆、溜滑梯：先走過去，再坐上鞦韆（爬上滑梯）；位置、姿勢由 charState 依 rides.js 算
  const isRide = (a) => (RIDES.has(a.do) && propById[a.prop]?.kind === a.do) || (a.do === 'pushswing' && propById[a.prop]?.kind === 'swing');
  /** 玩的時候可以同時做的（說話、笑…）：人留在鞦韆、滑梯上，只冒出對話框 */
  const rideTalk = (a) => SEATED_OK.has(a.do) && !ACTIONS[a.do][2];
  /** 玩到什麼時候：接著要做別的事就提早結束 */
  const rideEnd = (a) => script.actions.reduce((end, b) => (b.who === a.who && b !== a && b.t > a.t + 0.05 && !rideTalk(b) ? Math.min(end, b.t) : end), a.t + a.dur);
  const slideFree = {}; // 溜滑梯 → 下一個人幾秒可以開始爬
  const goTo = (who, t, x0, x1, maxW, extra = {}) => {
    const d = Math.abs(x1 - x0), w = clamp(d / 300, 0.35, Math.max(0.35, maxW)), act = d / w > 450 ? 'run' : 'walk';
    segs[who].push({ t0: t, t1: t + w, act, x0, x1, move: d > 4, facing: d > 4 ? (x1 > x0 ? 1 : -1) : extra.face ?? 1, text: null, target: null, dist0: 0, ...extra });
    if (byId[who].kind === 'person') for (let q = t + 0.2; q < t + w - 0.05; q += act === 'walk' ? 0.4 : 0.26) sfx.push({ t: q, kind: 'step', soft: false, pan: panOf(lerp(x0, x1, (q - t) / w)) });
    return t + w;
  };
  const planRide = (a) => {
    const p = propById[a.prop], px = stageX(p.x), f = p.facing ?? 1, who = a.who, C = CHAR_SCALE, from = placeAt(who, a.t).x, end = Math.max(a.t + 1.2, rideEnd(a));
    if (a.do === 'swing') {
      const t0 = goTo(who, a.t, from, px, Math.min(2.6, end - a.t - 2.4), { rideIn: true, face: f });
      segs[who].push({ t0, t1: end, act: 'swing', ride: p.id, x0: px, x1: px, move: false, facing: f, text: a.text ?? null, target: null, dist0: 0 });
      for (let t = t0 + 0.8; t < end - 0.8; t += SWING.period / 2) sfx.push({ t, kind: 'creak', vol: 0.3, pan: panOf(px) });
      return;
    }
    if (a.do === 'pushswing') {
      // 推鞦韆：站到鞦韆後面，每次盪回來推一把（推的時間照盪鞦韆那一段算好，姿勢由 charState 算）
      const s = segs[a.target]?.find((q) => q.act === 'swing' && q.ride === p.id && q.t1 > a.t && q.t0 < end), bk = s ? s.facing : f;
      const spot = (d) => clamp(px - bk * d * C, MIN_X, MAX_X), t1 = (t) => t + clamp(Math.abs(spot(200) - from) / 300, 0.35, Math.max(0.35, end - a.t - 2));
      const plan = s ? pushPlan(s, t1(a.t), end) : [], x0 = spot(pushState(plan, a.t).d);
      const t0 = goTo(who, a.t, from, x0, Math.max(0.35, end - a.t - 2), { rideIn: true, face: bk });
      segs[who].push({ t0, t1: end, act: 'pushswing', ride: p.id, plan, x0, x1: spot(pushState(plan, end).d), move: false, facing: bk, text: a.text ?? null, target: null, dist0: 0 });
      for (const c of plan) sfx.push({ t: c.t, kind: 'whoosh', vol: 0.3, pan: panOf(px) });
      return;
    }
    if (a.do === 'springer') {
      // 彈簧小馬：走到旁邊坐上去，前後搖
      const t0 = goTo(who, a.t, from, px, Math.max((end - a.t) * 0.3, end - a.t - 2), { rideIn: true, face: f });
      segs[who].push({ t0, t1: end, act: 'springer', ride: p.id, x0: px, x1: px, move: false, facing: f, text: a.text ?? null, target: null, dist0: 0 });
      for (let t = t0 + 0.9; t < end - 0.5; t += SPRINGER.period) sfx.push({ t, kind: 'creak', vol: 0.25, pan: panOf(px) });
      return;
    }
    if (a.do === 'seesaw' || a.do === 'dome' || a.do === 'sandbox') {
      // 蹺蹺板（攀爬架、沙坑也是一人一邊）：坐離自己近的那頭；已經有人坐就坐另一頭
      const used = Object.entries(segs).flatMap(([id, l]) => (id === who ? [] : l)).filter((q) => q.act === a.do && q.ride === p.id && q.t0 < end && q.t1 > a.t).map((q) => q.side);
      // 和一起玩的人比左右：在左邊的坐左頭，兩個人不用交叉走過去
      const pal = script.actions.find((b) => b !== a && b.do === a.do && b.prop === p.id && b.who !== who && b.t < end && b.t + b.dur > a.t), ref = pal && !used.length ? placeAt(pal.who, pal.t).x : px;
      const near = from >= ref ? 1 : -1, side = used.includes(near) ? -near : near, x = px + side * { seesaw: SEESAW.d, dome: domeState(0, 8).x, sandbox: SANDBOX.spot }[a.do] * C;
      const t0 = goTo(who, a.t, from, x, Math.max((end - a.t) * 0.3, end - a.t - (a.do === 'dome' ? 4.6 : 2.4)), { rideIn: true, face: -side });
      segs[who].push({ t0, t1: end, act: a.do, ride: p.id, side, two: !!pal, x0: x, x1: x, move: false, facing: -side, text: a.text ?? null, target: null, dist0: 0 });
      if (a.do === 'dome') { const P = domePhases(end - t0); for (const [b, d] of [[t0, P.up], [t0 + P.down, end - t0 - P.down]]) for (let i = 0; i < 6; i++) sfx.push({ t: b + (d * (i + 0.6)) / 6, kind: 'step', soft: true, pan: panOf(x) }); return; }
      if (a.do === 'sandbox') { for (let t = t0 + 0.8; t < end - 0.6; t += 0.9) sfx.push({ t, kind: 'step', soft: true, vol: 0.5, pan: panOf(x) }); return; }
      for (let t = t0 + 1; t < end - 0.6; t += SEESAW.period) sfx.push({ t, kind: 'creak', vol: 0.3, pan: panOf(x) });
      return;
    }
    const lad = px + f * (SLIDE.foot - 14) * C, out = px + f * SLIDE.out * C, pal = script.actions.some((b) => b !== a && b.who !== who && isRide(b) && b.prop === p.id && b.t < end + 2 && a.t < b.t + b.dur + 2);
    const last = end - SLIDE_MIN - (pal ? 0.5 : 0), free = Math.min(slideFree[p.id] ?? 0, last);
    const w0 = clamp(Math.abs(lad - from) / 300, 0.35, Math.max(0.35, last - a.t));
    let t = a.t;
    if (free > a.t + w0 + 0.1) {
      // 前面有人在爬：在梯子後面排隊，等他溜下去再換自己
      const q = clamp(placeFor(clamp(lad - f * 75 * C, CLO, CHI), who, free, null, from), MIN_X, MAX_X);
      goTo(who, t, from, q, Math.max(0.35, free - 0.4 - t), { rideIn: false });
      t = goTo(who, Math.max(free - 0.4, a.t + 0.4), q, lad, 0.4, { rideIn: true, face: f });
    } else t = goTo(who, t, from, lad, Math.max(0.35, last - t), { rideIn: true, face: f });
    // 時間夠長、沒有別人在等：溜完跑回去再溜一次
    const left = Math.max(1.2, end - t - (pal ? 0.5 : 0)), back = Math.abs(out - lad) / 420, n = pal ? 1 : Math.max(1, Math.floor((left + back) / (3.9 + back))), per = Math.min(SLIDE_MAX, (left - (n - 1) * back) / n);
    for (let i = 0; i < n; i++) {
      if (i) t = goTo(who, t, out, lad, back, { rideIn: true, rideBack: true, face: f });
      const P = slidePhases(per);
      segs[who].push({ t0: t, t1: t + per, act: 'slide', ride: p.id, x0: lad, x1: out, move: false, facing: f, text: i ? null : a.text ?? null, target: null, dist0: 0 });
      for (let k = 0; k < 5; k++) sfx.push({ t: t + (P.climb * 0.86 * (k + 0.6)) / 5, kind: 'step', soft: true, pan: panOf(lad) });
      sfx.push({ t: t + P.sit + 0.1, kind: 'whoosh', vol: 0.6, pan: panOf(px) });
      slideFree[p.id] = t + P.go;
      t += per;
    }
    // 溜滑梯底下還站著前一個人：往旁邊走開一點
    if (pal) { const x = placeFor(clamp(out + f * 20, CLO, CHI), who, t + 0.5, null, out); if (Math.abs(x - out) > 12) goTo(who, t, out, x, 0.6); }
  };

  /** 上車的人：幾秒時上了車（之後不畫） */
  const gone = {};
  /** 搶籃板：投籃那一球打框彈出來，在哪裡、什麼時候被搶籃板的人抓到（rebKey → 位置與時間） */
  const rebPlan = {};
  /** 蓋火鍋：在哪裡、什麼時候把球拍掉（blockKey → 位置與時間） */
  const blkPlan = {};
  const fbPlan = {};
  /** 抄截：什麼時候、在哪裡把球撥掉或截下來（stealKey → 位置與時間） */
  const stlPlan = {};
  // 推鞦韆排在坐鞦韆那個動作後面算（要知道什麼時候盪回來）
  const order = [...script.actions];
  for (const a of script.actions) if (a.do === 'pushswing') {
    const s = script.actions.findLastIndex((b) => b.do === 'swing' && b.who === a.target && b.prop === a.prop && b.t < a.t + a.dur);
    if (s > script.actions.indexOf(a)) { order.splice(order.indexOf(a), 1); order.splice(order.indexOf(script.actions[s]) + 1, 0, a); }
  }
  for (const a of order) {
    const ch = byId[a.who];
    if (!ch) continue;
    if (isRide(a)) { planRide(a); continue; }
    // 正在盪鞦韆、溜滑梯時說話、笑、歡呼：人留在上面，只冒出對話框
    if (rideTalk(a) && script.actions.some((b) => b.who === a.who && isRide(b) && a.t >= b.t && a.t < rideEnd(b) - 0.1)) {
      if (a.text) { segs[a.who].push({ t0: a.t, t1: a.t + a.dur, act: '_say', overlay: true, say: true, text: a.text, target: a.target ?? null }); if (a.do === 'talk') sfx.push({ t: a.t, kind: 'blip', dur: a.dur }); }
      continue;
    }
    let t0 = a.t;
    let t1 = a.t + a.dur;
    const here = placeAt(a.who, t0);
    let facing = here.facing, x1 = here.x;
    // 擋拆：站位、擋人、轉身切入都在持球的人運球過人那段一起排（要知道他什麼時候切過去）
    if (a.do === 'screen' && a.screenKey !== undefined && script.actions.some((b) => b.do === 'dribble' && b.screenKey === a.screenKey && b.beat)) continue;
    // 盤球、花式：球在地上、離得遠就先走到球後面
    const footBall = a.prop && propById[a.prop] && ['soccer', 'ball'].includes(propById[a.prop].kind) && (a.do === 'dribble' || a.do === 'trick');
    if (footBall) {
      const g = propPlaceAt(a.prop, t0);
      if (!g.holder) {
        const goal = a.do === 'dribble' && typeof a.to === 'number' ? stageX(a.to) : null;
        const dir = goal !== null && Math.abs(goal - g.x) > 20 ? (goal > g.x ? 1 : -1) : g.x >= here.x ? 1 : -1;
        const ox = clamp(g.x - dir * KICK_FOOT, CLO, CHI), d = Math.abs(ox - here.x);
        if (d > 30) {
          const w = clamp(d / 320, 0.4, Math.max(0.4, a.dur * 0.4)), f = ox > here.x ? 1 : -1, act = d / w > 450 ? 'run' : 'walk';
          segs[a.who].push({ t0, t1: t0 + w, act, x0: here.x, x1: ox, move: true, facing: f, text: null, target: null, dist0: 0 });
          t0 += w;
        }
        x1 = here.x = ox;
        facing = dir;
      }
    }
    // 香蕉船：整條船從大家上船的地方（平均位置）一起開到 to（沒寫就往前開 BANANA.go）；每個人停在自己的位子
    const boat = (a.do === 'bananaboat' || a.do === 'tow') && a.boat ? bananaPlan(a, t0, t1) : null;
    if (boat) {
      // 船長：只在開船時出現在快艇上，前後都待在畫面外
      x1 = a.do === 'tow' ? here.x : boat.bx1 - boat.dir * boat.seat[a.who] * BANANA.gap * CHAR_SCALE;
      facing = boat.dir;
    } else
    // 移動
    if (ACTIONS[a.do][2] && !(['dribble', 'flykite'].includes(a.do) && (a.to === null || a.to === undefined))) { // 站著運球、站著放風箏不移動
      let dest = null;
      // 走過去之後馬上要和誰互動（擁抱、給東西、說話…）：站到碰得到對方的距離
      const soon = (b) => b !== a && b.t >= t1 - 0.05 && b.t <= t1 + 1.5;
      const next = script.actions.find((b) => soon(b) && b.who === a.who && b.target && byId[b.target]);
      // 反過來：別人等一下要來找我互動（例如把東西給我），我也要停在對方碰得到的地方
      const comer = script.actions.find((b) => soon(b) && b.target === a.who && byId[b.who]);
      const pick = script.actions.find((b) => soon(b) && b.who === a.who && b.do === 'pickup' && b.prop && propById[b.prop]);
      let partner = null, propX = null;
      if (typeof a.to === 'number') {
        dest = offX(ch, a.to);
        const cand = next?.target ?? comer?.who;
        if (cand && Math.abs(dest - placeAt(cand, t1).x) < minGap(ch, byId[cand]) * 2.5) partner = cand;
        if (pick) {
          const g = propPlaceAt(pick.prop, t1);
          if (!g.holder) { propX = g.x; dest = g.x + (here.x < g.x ? -1 : 1) * reach(ch); }
        }
      } else if (a.to && byId[a.to]) {
        partner = a.to;
        const other = placeAt(a.to, a.do === 'chase' ? t1 : t0).x;
        const side = here.x < other ? -1 : 1;
        // 追：停在對方旁邊；很長的恐龍（暴龍）頭在身體前面很遠，停在後面一點，用頭碰到對方，不會整隻疊在人身上
        dest = a.do === 'flee' ? other - side * 3 * minGap(ch, byId[a.to]) : other + side * Math.max(touchGap(ch, byId[a.to]), bodyHalf(ch) * 0.85 + halfWidth(byId[a.to]) * 0.5);
      } else if (a.to && propById[a.to]) { propX = propPlaceAt(a.to, t0).x; dest = propX + (here.x < propX ? -1 : 1) * reach(ch); }
      else dest = here.x + facing * (a.do === 'flee' ? 500 : 320);
      // 走過去之後馬上坐下：直接走到要坐的位子
      const sitSoon = script.actions.find((b) => soon(b) && b.who === a.who && b.do === 'sit' && b.seat && propById[b.seat]);
      // 走到畫面外（離場）：直接走出去，不用找落腳點
      // 排隊上車：script.js 已經排好每個人的位置（一人一個身位），照原樣站，不用再找落腳點
      // 籃球比賽自動補的走位（amb）也一樣：hoopsAmbient 已經算好間隔
      x1 = (a.queue || a.amb || a.spot) && typeof a.to === 'number' ? clamp(dest, stageLo(ch), stageHi(ch)) : sitSoon ? seatX(sitSoon, dest) : typeof a.to === 'number' && isOff(dest) ? dest : clamp(placeFor(clamp(dest, stageLo(ch), stageHi(ch)), a.who, t1, a.do === 'flee' ? null : partner, here.x, propX, t0), stageLo(ch), stageHi(ch));
      // 盤球跑不快：一秒最多帶 340 像素（太遠就帶到哪算哪）
      if (footBall) x1 = here.x + clamp(x1 - here.x, -340 * (t1 - t0), 340 * (t1 - t0));
      if (Math.abs(x1 - here.x) > 4) facing = x1 > here.x ? 1 : -1;
    } else if (a.watch && propById[a.watch]) {
      const ox = rimOf(propById[a.watch]).x;
      if (Math.abs(ox - here.x) > 10) facing = ox > here.x ? 1 : -1;
    } else if (a.target && byId[a.target]) {
      const ox = placeAt(a.target, t0).x;
      if (Math.abs(ox - here.x) > 10) facing = ox > here.x ? 1 : -1;
    } else if (['talk', 'wave'].includes(a.do)) {
      // 沒指定對象的說話、揮手：轉向在場的其他角色（他們的平均位置），不要背對大家說話
      const xs = chars.filter((c) => c.id !== a.who).map((c) => placeAt(c.id, t0).x).filter((x) => x > 0 && x < W);
      if (xs.length) { const ox = xs.reduce((s, x) => s + x, 0) / xs.length; if (Math.abs(ox - here.x) > 40) facing = ox > here.x ? 1 : -1; }
    }
    // 坐下：不在位子上就先走過去（走路的時間從坐下這段扣，太遠就用跑的），椅子照椅子的方向坐
    let seatOn = null;
    if (a.do === 'sit' && a.seat && propById[a.seat]) {
      const sx = seatX(a, here.x), d = Math.abs(sx - here.x);
      seatOn = a.seat;
      if (d > 6) {
        const w = clamp(d / 280, 0.45, Math.max(0.45, a.dur - 0.9)), f = sx > here.x ? 1 : -1, act = d / w > 450 ? 'run' : 'walk';
        segs[a.who].push({ t0, t1: t0 + w, act, x0: here.x, x1: sx, move: true, facing: f, text: null, target: null, dist0: 0 });
        for (let t = t0 + 0.2; t < t0 + w - 0.05; t += act === 'walk' ? 0.4 : 0.26) sfx.push({ t, kind: 'step', soft: false, pan: clamp((lerp(here.x, sx, (t - t0) / w) - 960) / 1400, -0.6, 0.6) });
        t0 += w; facing = f;
      }
      x1 = here.x = sx;
      if (propById[a.seat].kind === 'chair') facing = propById[a.seat].facing ?? facing;
      // 沙灘墊：坐在地上腿往前伸，大家朝同一邊（畫面中間）並排坐，腳才不會互相碰到
      if (SEATS[propById[a.seat].kind]?.ground) facing = stageX(propById[a.seat].x) > W / 2 ? -1 : 1;
    }
    // 打開容器：不在手上就先走到旁邊（走路的時間從這段扣），面向容器；打開的動作用撿東西的姿勢（彎腰伸手）
    if (a.do === 'open' && a.prop && propById[a.prop]) {
      const g = propPlaceAt(a.prop, t0);
      if (g.holder !== a.who) {
        const big = propById[a.prop].kind === 'chest' ? 46 * CHAR_SCALE : 0;
        const side = here.x < g.x ? -1 : 1, ox = placeFor(clamp(g.x + side * (reach(ch) + big), CLO, CHI), a.who, t1, null, here.x, g.x), d = Math.abs(ox - here.x);
        if (d > 6) {
          const w = clamp(d / 280, 0.45, Math.max(0.45, a.dur - 0.9)), f = ox > here.x ? 1 : -1, act = d / w > 450 ? 'run' : 'walk';
          segs[a.who].push({ t0, t1: t0 + w, act, x0: here.x, x1: ox, move: true, facing: f, text: null, target: null, dist0: 0 });
          for (let t = t0 + 0.2; t < t0 + w - 0.05; t += act === 'walk' ? 0.4 : 0.26) sfx.push({ t, kind: 'step', soft: false, pan: clamp((lerp(here.x, ox, (t - t0) / w) - 960) / 1400, -0.6, 0.6) });
          t0 += w;
        }
        x1 = here.x = ox;
        if (Math.abs(g.x - ox) > 4) facing = g.x > ox ? 1 : -1;
      }
    }
    // 踢：球在地上就先走到球後面（踢的方向的反方向），面向要踢的方向；球在手上就放到腳邊
    if (a.do === 'kick') {
      const tx = a.target && byId[a.target] ? placeAt(a.target, t0).x : null;
      const g = a.prop && propById[a.prop] ? propPlaceAt(a.prop, t0) : null;
      const bx = g && !g.holder ? g.x : here.x;
      const dir = tx !== null && Math.abs(tx - bx) > 20 ? (tx > bx ? 1 : -1) : facing;
      if (g && !g.holder) {
        const ox = clamp(g.x - dir * KICK_FOOT, CLO, CHI), d = Math.abs(ox - here.x);
        if (d > 6) {
          const w = clamp(d / 280, 0.45, Math.max(0.45, a.dur - 0.7)), f = ox > here.x ? 1 : -1, act = d / w > 450 ? 'run' : 'walk';
          segs[a.who].push({ t0, t1: t0 + w, act, x0: here.x, x1: ox, move: true, facing: f, text: null, target: null, dist0: 0 });
          for (let t = t0 + 0.2; t < t0 + w - 0.05; t += act === 'walk' ? 0.4 : 0.26) sfx.push({ t, kind: 'step', soft: false, pan: clamp((lerp(here.x, ox, (t - t0) / w) - 960) / 1400, -0.6, 0.6) });
          t0 += w;
        }
        x1 = here.x = ox;
      }
      facing = dir;
    }
    // 撿起地上的東西：離得遠就先走到旁邊，面向它彎腰撿（走路的時間從這段扣）
    if (a.do === 'pickup' && a.prop && propById[a.prop] && !(ACTIONS[a.do][2])) {
      const g = propPlaceAt(a.prop, t0);
      if (!g.holder && Math.abs(g.x - here.x) > reach(ch) * 1.3) {
        const side = here.x < g.x ? -1 : 1, ox = clamp(g.x + side * reach(ch) * 0.9, CLO, CHI), d = Math.abs(ox - here.x);
        const w = clamp(d / 280, 0.35, Math.max(0.35, a.dur - 0.6)), f = ox > here.x ? 1 : -1;
        segs[a.who].push({ t0, t1: t0 + w, act: d / w > 450 ? 'run' : 'walk', x0: here.x, x1: ox, move: true, facing: f, text: null, target: null, dist0: 0 });
        for (let t = t0 + 0.2; t < t0 + w - 0.05; t += 0.4) sfx.push({ t, kind: 'step', soft: true, pan: panOf(lerp(here.x, ox, (t - t0) / w)) });
        t0 += w; x1 = here.x = ox;
      }
      if (!g.holder && Math.abs(g.x - here.x) > 4) facing = g.x > here.x ? 1 : -1;
    }
    // 推東西：道具在地上，先走到它後面（推的方向的反方向那一側），再和道具一起慢慢往前推（to 寫位置就推到那裡）
    let pushGap = null;
    if (a.do === 'push' && a.prop && propById[a.prop] && !propPlaceAt(a.prop, t0).holder) {
      const g = propPlaceAt(a.prop, t0), gap = reach(ch) + pushHalf(propById[a.prop].kind);
      const goal = typeof a.to === 'number' ? stageX(a.to) : null;
      const dir = goal !== null && Math.abs(goal - g.x) > 20 ? Math.sign(goal - g.x) : g.x >= here.x ? 1 : -1;
      const ox = g.x - dir * gap, d = Math.abs(ox - here.x);
      if (d > 6) {
        const w = clamp(d / 280, 0.35, Math.max(0.35, a.dur - 1)), f = ox > here.x ? 1 : -1, act = d / w > 450 ? 'run' : 'walk';
        segs[a.who].push({ t0, t1: t0 + w, act, x0: here.x, x1: ox, move: true, facing: f, text: null, target: null, dist0: 0 });
        for (let t = t0 + 0.2; t < t0 + w - 0.05; t += act === 'walk' ? 0.4 : 0.26) sfx.push({ t, kind: 'step', soft: true, pan: panOf(lerp(here.x, ox, (t - t0) / w)) });
        t0 += w;
      }
      here.x = ox;
      let px = goal ?? g.x + dir * PUSH_SPEED * Math.max(0, t1 - t0);
      px = clamp(px, CLO, CHI);
      if ((px - g.x) * dir < 0) px = g.x;
      x1 = px - dir * gap; facing = dir; pushGap = gap;
    }
    // 堆沙堡：走到沙堡旁邊（原本靠近的那一邊；那邊已經有人在堆就換另一邊），面向沙堡蹲下來
    if (a.do === 'build' && a.prop && propById[a.prop]) {
      const g = propPlaceAt(a.prop, t0), half = SANDCASTLE_W * CHAR_SCALE * 0.5;
      const taken = script.actions.filter((b) => b !== a && b.do === 'build' && b.prop === a.prop && b.t < t1 && b.t + b.dur > a.t).map((b) => Math.sign(placeAt(b.who, b.t).x - g.x));
      let side = here.x < g.x ? -1 : 1;
      if (taken.includes(side) && !taken.includes(-side)) side = -side;
      const ox = clamp(g.x + side * (half + reach(ch) * 1.6), CLO, CHI), d = Math.abs(ox - here.x);
      if (d > 6) {
        const w = clamp(d / 280, 0.45, Math.max(0.45, a.dur - 1)), f = ox > here.x ? 1 : -1, act = d / w > 450 ? 'run' : 'walk';
        segs[a.who].push({ t0, t1: t0 + w, act, x0: here.x, x1: ox, move: true, facing: f, text: null, target: null, dist0: 0 });
        for (let t = t0 + 0.2; t < t0 + w - 0.05; t += act === 'walk' ? 0.4 : 0.26) sfx.push({ t, kind: 'step', soft: true, pan: panOf(lerp(here.x, ox, (t - t0) / w)) });
        t0 += w;
      }
      x1 = here.x = ox;
      facing = g.x > ox ? 1 : -1;
    }
    // 打排球：站在原地，面向要傳球的人
    if (a.do === 'volley') facing = volleyFace(a);
    // 投籃：運球走到籃框前（站在籃框朝向的那一邊），面向籃框
    // 上籃：運球切入到收球的地方 → 雙手收球、跨兩步（第二步壓低）→ 單腳起跳、另一腳膝蓋往上抬，身體往籃框飛，
    // 最高點投籃的手伸直把球輕輕往籃板上放 → 雙腳落地屈膝緩衝（在籃框前面一點，不會跑到籃板後面）
    // 灌籃：同樣切入、收球跨兩步，飛得更遠更高（肩膀到籃框的高度）、單手把球高舉到頭後面，由上往下砸進去 → 雙手掛在籃框上盪一下 → 放手落地屈膝 → 大吼慶祝
    let laySeg = null, layRel = null;
    if (a.do === 'shoot' && (a.layup || a.dunk) && a.hoop && propById[a.hoop]) {
      const K = a.dunk ? DUNK : LAY, h = propById[a.hoop], rim = rimOf(h), side = h.facing ?? 1, S = CHAR_SCALE * sizeK(ch);
      const land = clamp(rim.x + side * (a.dunk ? DUNK.at : LAY.land) * S, CLO, CHI), end = a.dunk ? DUNK.at : LAY.land;
      const din = (here.x - rim.x) * side, rest = a.dunk ? DUNK.hang + DUNK.down : LAY.down;
      // 快攻離籃框不夠遠：照比例縮短，還是先運球衝刺再收球；太近（籃下）就先運球拉開，轉身再衝
      const t0a = t0;
      let q = 1, goT = t0;
      if (a.fastbreak || din < K.gather * S) {
        const full = fbFull(K, end, S), out = clamp(rim.x + side * (end * S + FB.back * full), CLO, CHI), db = (out - here.x) * side, wb = clamp(db / 500, 0.35, 1.2);
        q = (din - end * S) / full;
        if (q < FB.min && db > 6 && t0 + wb + FB.run + K.steps + K.up + rest + 0.3 < Math.min(script.duration, ...script.actions.filter((b) => b.who === a.who && b.t > a.t).map((b) => b.t))) {
          segs[a.who].push({ t0, t1: t0 + wb, act: db / wb > 380 ? 'run' : 'dribble', x0: here.x, x1: out, move: true, facing: side, text: null, target: null, dist0: 0 });
          for (let t = t0 + 0.13; t < t0 + wb - 0.05; t += 0.26) sfx.push({ t, kind: 'step', soft: false, pan: panOf(lerp(here.x, out, (t - t0) / wb)) });
          t0 += wb; goT = t0; here.x = out; q = ((out - rim.x) * side - end * S) / full;
        }
        q = clamp(q, 0.2, 1);
      }
      const near = (a.fastbreak || din < K.gather * S || goT !== t0a) && q < 1, spot = (k) => clamp(rim.x + side * (end + (k - end) * q) * S, CLO, CHI), take = spot(K.take);
      let g = near ? spot(K.gather) : din > (K.take + 60) * S && din < K.gather * S ? here.x : clamp(rim.x + side * K.gather * S, CLO, CHI);
      const d = Math.abs(g - here.x);
      if (d > 6) {
        const w = near ? FB.run : clamp(d / (a.fastbreak ? FB.speed : 520), 0.35, Math.max(0.35, t1 - t0 - (K.steps + K.up + rest + K.after))), f = g > here.x ? 1 : -1;
        // 快攻：等速全速衝刺（不先慢後快），推進運球：球推在身體前面、一拍比較長
        segs[a.who].push({ t0, t1: t0 + w, act: (a.fastbreak && !near) || d / w > 380 ? 'run' : 'dribble', x0: here.x, x1: g, move: true, facing: f, text: null, target: null, dist0: 0, ...(a.fastbreak ? { fb: true, lin: true, ph0: DRIB_TOP, P: w / Math.max(1, Math.round(w / FB.P)) } : {}) });
        for (let t = t0 + 0.13; t < t0 + w - 0.05; t += a.fastbreak ? 0.21 : d / w > 380 ? 0.26 : 0.4) sfx.push({ t, kind: 'step', soft: false, pan: panOf(lerp(here.x, g, (t - t0) / w)) });
        t0 += w;
      }
      const tr = t0 + K.steps + K.up, dk = a.dunk ? { dunk: true, gx: rim.x + side * HOOP.r * CHAR_SCALE * 0.8, gy: rim.y, sx: rim.x + side * 6 * CHAR_SCALE, sy: rim.y - 28 * CHAR_SCALE, ...dunkHeights(rim, S) } : {};
      segs[a.who].push({ t0, t1: t0 + K.steps, act: 'layupRun', x0: g, x1: take, move: true, lin: true, facing: -side, text: null, target: null, dist0: 0, tr, layMiss: !!a.miss, ...dk });
      for (const k of [0.15, 0.37]) sfx.push({ t: t0 + k, kind: 'step', soft: false, pan: panOf(lerp(g, take, k / K.steps)), vol: 0.9 });
      sfx.push({ t: tr + rest, kind: 'step', soft: false, pan: panOf(land), vol: 1 });
      if (a.dunk) rumbles.push({ t: tr + rest, dur: 0.25, k: 0.4 });
      t0 += K.steps; t1 = Math.max(t1, tr + rest + K.after);
      here.x = take; x1 = land; facing = -side;
      fbPlan[a.who] = { tr, land, side, end: tr + rest, go: goT };
      laySeg = { act: a.dunk ? 'dunk' : 'layup', mv: a.dunk ? tr : tr + LAY.down, tr, layMiss: !!a.miss, ...dk };
      layRel = tr;
    }
    // 快攻被追：從後面全速追，晚一步才到（對方已經起跳），停在他後面，雙手撐膝蓋喘氣、抬頭看籃框
    let fbSeg = null;
    if (a.do === 'chase' && a.fbChase && fbPlan[a.fbChase]) {
      const P = fbPlan[a.fbChase], S = CHAR_SCALE * sizeK(ch), far = P.land + P.side * FB.trail * S, near = P.land + P.side * 110 * S;
      // 本來就比停下來的位置更靠近籃框：不用倒著跑回去，留在原地（不擋在落點上）
      const dest = clamp((here.x - far) * P.side < 0 ? ((here.x - near) * P.side > 0 ? here.x : near) : far, CLO, CHI);
      // 對方先運球拉開的時候留在原地，等他轉身開始衝才追
      if (P.go > a.t) t0 = Math.max(t0, P.go + 0.25);
      const ta = Math.min(t1 - 0.3, P.end + FB.late), f = dest > here.x ? 1 : -1;
      if (ta > t0 + 0.3 && Math.abs(dest - here.x) > 6) {
        segs[a.who].push({ t0, t1: ta, act: 'chase', x0: here.x, x1: dest, move: true, lin: true, facing: f, text: null, target: null, dist0: 0 });
        for (let t = t0 + 0.12; t < ta - 0.05; t += 0.23) sfx.push({ t, kind: 'step', soft: false, pan: panOf(lerp(here.x, dest, (t - t0) / (ta - t0))), vol: 0.8 });
        here.x = dest;
      }
      // 本來就站在籃框這邊：先擺防守姿勢，被過了轉身看他
      else if (ta > t0) segs[a.who].push({ t0, t1: ta, act: 'guard', x0: here.x, x1: here.x, move: false, facing: -Math.sign(here.x - placeAt(a.fbChase, t0).x) || -P.side, text: null, target: a.fbChase, dist0: 0 });
      t0 = Math.max(t0, ta);
      x1 = here.x; facing = -P.side;
      fbSeg = { act: 'winded' };
      autoFx.push({ t: t0 + 0.2, kind: 'sweat', at: a.who, auto: true });
    }
    if (a.do === 'shoot' && !a.layup && !a.dunk && a.hoop && propById[a.hoop]) {
      const h = propById[a.hoop], rim = rimOf(h);
      const side = h.facing ?? 1, spot = clamp(rim.x + side * HOOP.shot * CHAR_SCALE, CLO, CHI), d = Math.abs(spot - here.x);
      if (d > 6) {
        const w = clamp(d / 300, 0.45, Math.max(0.45, a.dur - 1.1)), f = spot > here.x ? 1 : -1; // 時間不夠就跑過去（還是運著球）
        segs[a.who].push({ t0, t1: t0 + w, act: d / w > 450 ? 'run' : 'dribble', x0: here.x, x1: spot, move: true, facing: f, text: null, target: null, dist0: 0 });
        t0 += w;
      } else {
        // 已經在籃框前：先站著運兩下球再投
        const w = Math.min(1, Math.max(0, a.dur - 1.2));
        if (w > 0.3) { segs[a.who].push({ t0, t1: t0 + w, act: 'dribble', x0: here.x, x1: here.x, move: false, facing: -side, text: null, target: null, dist0: 0 }); t0 += w; }
      }
      x1 = here.x = spot;
      facing = -side;
    }
    // 搶籃板：跑到籃框前（投籃的人和籃框之間）卡位、面向籃框盯著球，球打框彈出來時蹲下、跳起來在最高點雙手抓住，
    // 落地把球收到下巴前護球。撲空的人站在旁邊（更靠近籃框）一起跳
    // 蓋火鍋：跑到投籃的人前面（他和籃框之間）面向他防守、一手舉高，他起跳時跟著蹲、跳起來，
    // 最高點一手往前上方把剛出手的球拍掉（手腕往下壓），落地後握拳慶祝
    let blkSeg = null;
    if (a.do === 'block' && blkPlan[a.blockKey]) {
      const B = blkPlan[a.blockKey], spot = B.xb, tj = B.tc - BLK.lead, d = Math.abs(spot - here.x);
      if (d > 6) {
        const w = clamp(d / 420, 0.3, Math.max(0.3, tj - t0 - 0.2)), f = spot > here.x ? 1 : -1, act = d / w > 380 ? 'run' : 'walk';
        segs[a.who].push({ t0, t1: t0 + w, act, x0: here.x, x1: spot, move: true, facing: f, text: null, target: null, dist0: 0 });
        for (let t = t0 + 0.15; t < t0 + w - 0.05; t += act === 'run' ? 0.26 : 0.4) sfx.push({ t, kind: 'step', soft: false, pan: panOf(lerp(here.x, spot, (t - t0) / w)) });
        t0 += w;
      }
      x1 = here.x = spot; facing = B.face;
      if (tj - t0 > 0.05) { segs[a.who].push({ t0, t1: tj, act: 'guard', x0: spot, x1: spot, move: false, facing, text: null, target: null, dist0: 0, blk: a.blockKey }); t0 = tj; }
      t0 = Math.min(t0, tj); t1 = B.tc + BLK.after;
      blkSeg = { tc: B.tc, blockKey: a.blockKey, bx: B.xh, by: B.yh };
      sfx.push({ t: B.tc + 0.4, kind: 'step', soft: false, pan: panOf(spot), vol: 1 });
    }
    let rebSeg = null;
    if (a.do === 'rebound' && rebPlan[a.rebKey]) {
      const R = rebPlan[a.rebKey], spot = clamp(R.xr + (a.rebLose ? R.face * 95 * CHAR_SCALE : 0), CLO, CHI), tj = R.tc - REB.lead;
      const d = Math.abs(spot - here.x);
      if (d > 6) {
        const w = clamp(d / 420, 0.35, Math.max(0.35, tj - t0 - 0.3)), f = spot > here.x ? 1 : -1, act = d / w > 380 ? 'run' : 'walk';
        segs[a.who].push({ t0, t1: t0 + w, act, x0: here.x, x1: spot, move: true, facing: f, text: null, target: null, dist0: 0 });
        for (let t = t0 + 0.15; t < t0 + w - 0.05; t += act === 'run' ? 0.26 : 0.4) sfx.push({ t, kind: 'step', soft: false, pan: panOf(lerp(here.x, spot, (t - t0) / w)) });
        t0 += w;
      }
      x1 = here.x = spot; facing = R.face;
      if (tj - t0 > 0.05) { segs[a.who].push({ t0, t1: tj, act: 'guard', x0: spot, x1: spot, move: false, facing, text: null, target: null, dist0: 0, reb: a.rebKey }); t0 = tj; }
      t0 = Math.min(t0, tj); t1 = R.tc + REB.after;
      rebSeg = { tc: R.tc + (a.rebLose ? 0.06 : 0), rebKey: a.rebKey, ...(a.rebLose ? { rebLose: true } : { bx: R.xc, by: R.yc }) };
      sfx.push({ t: R.tc + 0.36, kind: 'step', soft: false, pan: panOf(spot), vol: 1 });
    }
    // 抄截運球：走到運球的人面前、面向他壓低重心防守（前手放低伸向球），球剛從地上彈起來時往前跨一步、
    // 前手往下把球撥掉，接著蹲低雙手把彈過來的球撿起來、收到胸前護球。
    // 截傳球：先站在原地盯著傳球的人，球一出手就衝進兩人中間，雙手把球抓下來、落地護球
    let stlSeg = null;
    if (a.do === 'steal' && stlPlan[a.stealKey]) {
      const L = stlPlan[a.stealKey], spot = clamp(L.sx, CLO, CHI), d = Math.abs(spot - here.x);
      const step = (from, to, ta, tb) => { const f = to > from ? 1 : -1, act = Math.abs(to - from) / (tb - ta) > 380 ? 'run' : 'walk';
        segs[a.who].push({ t0: ta, t1: tb, act, x0: from, x1: to, move: true, facing: f, text: null, target: null, dist0: 0 });
        for (let t = ta + 0.13; t < tb - 0.05; t += act === 'run' ? 0.26 : 0.4) sfx.push({ t, kind: 'step', soft: false, pan: panOf(lerp(from, to, (t - ta) / (tb - ta))) }); };
      if (L.mode === 'poke') {
        const tj = L.tc - STL.lead;
        if (d > 6) { const w = clamp(d / 420, 0.3, Math.max(0.3, tj - t0 - 0.25)); step(here.x, spot, t0, t0 + w); t0 += w; }
        x1 = here.x = spot; facing = L.face;
        if (tj - t0 > 0.05) { segs[a.who].push({ t0, t1: tj, act: 'guard', x0: spot, x1: spot, move: false, facing, text: null, target: null, dist0: 0, stl: a.stealKey }); t0 = tj; }
        t0 = Math.min(t0, tj); t1 = L.tg + STL.after;
        stlSeg = { tc: L.tc, stealKey: a.stealKey, stlMode: 'poke', bx: L.bx, by: L.by, gx: L.gx, gy: L.gy, tg: L.tg };
        sfx.push({ t: L.tc - 0.05, kind: 'step', soft: false, pan: panOf(spot), vol: 0.9 });
      } else {
        const ta = L.tc - 0.06, w = d > 6 ? clamp(d / STL.dart, 0.22, Math.max(0.22, ta - t0)) : 0, ts = Math.max(t0, ta - w);
        if (ts - t0 > 0.05) segs[a.who].push({ t0, t1: ts, act: 'guard', x0: here.x, x1: here.x, move: false, facing: d > 6 ? (spot > here.x ? 1 : -1) : L.face, text: null, target: null, dist0: 0, stl: a.stealKey });
        if (w) step(here.x, spot, ts, ta);
        t0 = ta; x1 = here.x = spot; facing = L.face; t1 = L.tc + 1.0;
        stlSeg = { tc: L.tc, stealKey: a.stealKey, stlMode: 'pass' };
      }
    }
    // 卡位：走到被擋的人和籃框之間（沒有籃框就留在原本那一邊），先面向他貼上去，再轉身背對他（面向籃框）、
    // 兩腳張開、屁股往後頂；被擋的人沒在做別的事時在後面推、手往前上方伸想繞過來
    if (a.do === 'boxout' && a.target && byId[a.target]) {
      const o = placeAt(a.target, t0).x, hoop = script.props.find((p) => p.kind === 'hoop');
      const dir = (hoop ? Math.sign(rimOf(hoop).x - o) : Math.sign(here.x - o)) || (here.x >= o ? 1 : -1);
      const spot = clamp(o + dir * BOX.gap * CHAR_SCALE * (sizeK(ch) + sizeK(byId[a.target])) / 2, CLO, CHI), d = Math.abs(spot - here.x);
      if (d > 6) {
        const w = clamp(d / 300, 0.35, Math.max(0.35, (t1 - t0) * 0.45)), f = spot > here.x ? 1 : -1, act = d / w > 380 ? 'run' : 'walk';
        segs[a.who].push({ t0, t1: t0 + w, act, x0: here.x, x1: spot, move: true, facing: f, text: null, target: null, dist0: 0 });
        for (let t = t0 + 0.15; t < t0 + w - 0.05; t += act === 'run' ? 0.26 : 0.4) sfx.push({ t, kind: 'step', soft: false, pan: panOf(lerp(here.x, spot, (t - t0) / w)) });
        t0 += w;
      }
      x1 = here.x = spot; facing = dir;
      sfx.push({ t: t0 + 0.12, kind: 'step', soft: false, pan: panOf(spot), vol: 0.9 });
      const busy = script.actions.some((b) => b.who === a.target && b.t < t1 - 0.05 && b.t + b.dur > t0 + 0.05 && b.do !== 'idle');
      if (!busy) segs[a.target].push({ t0: t0 + 0.1, t1, act: '_boxed', overlay: true, boxed: true, face: dir });
    }
    // 排隊等上車：站好後面向車門（車頭的方向）
    if (a.queue && propById[a.queue] && !ACTIONS[a.do][2]) facing = propById[a.queue].drive?.from === 'right' ? -1 : 1;
    // 上車：走到車門旁（車頭那一端），面向車子；這段結束時人就上車了（之後不畫，跟著車開走）
    if (a.do === 'board' && a.prop && propById[a.prop]) {
      const p = propById[a.prop], dir = p.drive?.from === 'right' ? -1 : 1;
      const len = (EXTRA_PROPS[p.kind]?.[3] ?? 500) * CHAR_SCALE;
      const door = clamp(stageX(p.x) + dir * len * 0.28, CLO, CHI), d = Math.abs(door - here.x);
      if (d > 6) {
        const w = clamp(d / 280, 0.45, Math.max(0.45, a.dur - 1.1)), f = door > here.x ? 1 : -1, act = d / w > 450 ? 'run' : 'walk';
        segs[a.who].push({ t0, t1: t0 + w, act, x0: here.x, x1: door, move: true, facing: f, text: null, target: null, dist0: 0 });
        for (let t = t0 + 0.2; t < t0 + w - 0.05; t += act === 'walk' ? 0.4 : 0.26) sfx.push({ t, kind: 'step', soft: false, pan: clamp((lerp(here.x, door, (t - t0) / w) - 960) / 1400, -0.6, 0.6) });
        t0 += w;
      }
      x1 = here.x = door;
      if (Math.abs(stageX(p.x) - door) > 4) facing = stageX(p.x) > door ? 1 : -1;
      gone[a.who] = Math.min(gone[a.who] ?? Infinity, t1);
    }
    // 拍照：被拍的人（沒在做別的事的）走過來聚在一起，拍照的人走到隊伍另一端、面向大家；
    // 走路的時間從這段的前半扣，後面留至少 1.1 秒舉相機、按快門
    if (a.do === 'photo') {
      const busy = (id) => script.actions.some((b) => b !== a && b.who === id && b.t < t1 - 0.05 && b.t + b.dur > a.t + 0.05);
      const subj = (a.targets ?? chars.map((c) => c.id)).filter((id) => id !== a.who && byId[id] && placeAt(id, t0).x > 0 && placeAt(id, t0).x < W)
        .map((id) => ({ id, x: placeAt(id, t0).x, free: !busy(id) })).sort((p, q) => p.x - q.x);
      if (subj.length) {
        const gaps = subj.slice(1).map((o, i) => minGap(byId[subj[i].id], byId[o.id]) * 1.1);
        const span = gaps.reduce((s, g) => s + g, 0), half = span / 2;
        const fixed = subj.filter((o) => !o.free);
        let cx = (fixed.length ? fixed : subj).reduce((s, o) => s + o.x, 0) / (fixed.length || subj.length);
        // 拍照的人和隊伍保持一段距離（像拿相機退後幾步），站在原本靠近的那一邊；那邊放不下就換邊，兩邊都放不下就把隊伍往旁邊挪
        let D = half + 330 * CHAR_SCALE, side = Math.sign(here.x - cx) || 1;
        const fits = (sd) => cx + sd * D >= MIN_X && cx + sd * D <= MAX_X;
        if (!fits(side)) side = fits(-side) ? -side : side;
        if (!fits(side)) {
          if (!fixed.length) cx = side > 0 ? Math.max(MIN_X + half, MAX_X - D) : Math.min(MAX_X - half, MIN_X + D);
          D = Math.max(half + 150 * CHAR_SCALE, Math.min(D, side > 0 ? MAX_X - cx : cx - MIN_X));
        }
        const px = clamp(cx + side * D, CLO, CHI), lead = Math.max(0.45, a.dur - 1.1);
        const walk = (id, from, to, tt) => {
          const d = Math.abs(to - from);
          if (d <= 6) return tt;
          const w = clamp(d / 280, 0.45, lead), f = to > from ? 1 : -1, act = d / w > 450 ? 'run' : 'walk';
          segs[id].push({ t0: tt, t1: tt + w, act, x0: from, x1: to, move: true, facing: f, text: null, target: null, dist0: 0 });
          if (byId[id].kind === 'person') for (let t = tt + 0.2; t < tt + w - 0.05; t += act === 'walk' ? 0.4 : 0.26) sfx.push({ t, kind: 'step', soft: false, pan: clamp((lerp(from, to, (t - tt) / w) - 960) / 1400, -0.6, 0.6) });
          return tt + w;
        };
        // 隊伍：依原本的左右順序排好、肩並肩；不能動的人留在原地
        let sx = cx - half;
        subj.forEach((o, i) => {
          if (i) sx += gaps[i - 1];
          if (!o.free) return;
          const tx = clamp(sx, CLO, CHI), arrive = walk(o.id, o.x, tx, t0);
          segs[o.id].push({ t0: arrive, t1, act: 'idle', x0: tx, x1: tx, move: false, facing: px > tx ? 1 : -1, text: null, target: null, dist0: 0 });
        });
        t0 = walk(a.who, here.x, px, t0);
        x1 = here.x = px; facing = cx > px ? 1 : -1;
        sfx.push({ t: t1 - 0.45, kind: 'shutter' });
        autoFx.push({ t: t1 - 0.45, kind: 'flash', at: a.who, auto: true });
      }
    }
    // 運球過人：接近（一般運球）→ 在對方前面晃一下（站高、運高球）→ 壓低重心換手（一下低而快的運球，球從右手換到左手）→
    // 加速從旁邊切過去（左手運球、跑步）。每段接著上一段的運球拍子，換手剛好從球在最高點開始
    // 被抄截的運球：在抄截那一下之前最後一次「球剛從地上彈起來」的時候結束，球從那裡被撥走：
    // 先往抄截的人那邊斜斜地打到地上，再彈起來到他蹲低的雙手（撿起來）；運球的人嚇一跳、看著球
    if (a.do === 'dribble' && a.stealKey !== undefined && byId[a.stealBy] && propById[a.prop]?.kind === 'basketball') {
      const P = DRIBBLE.walk, T = Math.max(0.01, t1 - t0);
      let tc = (Math.floor(t1 / P - STL.ph) + STL.ph) * P;
      if (tc < t0 + 0.3) tc = t1;
      const vx = lerp(here.x, x1, EZ.io(clamp((tc - t0) / T)));
      x1 = vx; t1 = tc;
      const k = sizeK(ch), sk = sizeK(byId[a.stealBy]), up = dribbleCurve(tc / P).ball;
      const bx = vx + facing * 34 * CHAR_SCALE * k, by = BALL_FLOOR - (92 - 30) * CHAR_SCALE * k * up;
      // 抄截的人站在運球的人面前（球那一邊）；那邊放不下才從後面來
      let side = facing, sx = vx + side * STL.gap * CHAR_SCALE * sk;
      if (sx < MIN_X || sx > MAX_X) { side = -side; sx = vx + side * STL.gap * CHAR_SCALE * sk; }
      const xl = bx + side * 38 * CHAR_SCALE, gx = sx - side * 62 * CHAR_SCALE * sk, gy = GROUND - 82 * CHAR_SCALE * sk, tg = tc + STL.grab;
      propEvents[a.prop].push({ t: tc, type: 'fly' }, { t: tg, type: 'hold', who: a.stealBy });
      projectiles.push({ prop: a.prop, from: null, t0: tc, t1: tc + 0.16, x0: bx, x1: xl, y0: by, y1: BALL_FLOOR, shot: true, arc: 4 * CHAR_SCALE, facing: side, k: 1 });
      projectiles.push({ prop: a.prop, from: null, t0: tc + 0.16, t1: tg, x0: xl, x1: gx, y0: BALL_FLOOR, y1: gy, shot: true, arc: 34 * CHAR_SCALE, facing: side, k: 1 });
      sfx.push({ t: tc, kind: 'hit', vol: 0.7, pan: panOf(bx) }, { t: tc + 0.16, kind: 'bounce', vol: 0.9, pan: panOf(xl) }, { t: tg, kind: 'pickup', pan: panOf(gx) });
      segs[a.who].push({ t0: tc, tc, t1: tc + 1.1, act: '_stolen', overlay: true, stolen: true });
      autoFx.push({ t: tc + 0.3, kind: 'sweat', at: a.who, auto: true });
      stlPlan[a.stealKey] = { mode: 'poke', tc, sx, face: -side, bx, by, gx, gy, tg };
    }
    let beatSeg = null;
    if (a.do === 'dribble' && a.beat && byId[a.beat] && propById[a.prop]?.kind === 'basketball' && Math.abs(x1 - here.x) > 60) {
      const dir = x1 > here.x ? 1 : -1, dx = placeAt(a.beat, t0).x;
      // 過人後接著投籃：衝到投籃的位置就停（不要衝過頭再走回來），前提是那裡已經在對方身後夠遠
      const shot = script.actions.find((b) => b.who === a.who && b.do === 'shoot' && b.t >= t1 - 0.05 && b.t <= t1 + 0.5 && b.hoop && propById[b.hoop]);
      if (shot) {
        const h = propById[shot.hoop], spot = clamp(rimOf(h).x + (h.facing ?? 1) * HOOP.shot * CHAR_SCALE, CLO, CHI);
        if ((spot - dx) * dir > 70 * CHAR_SCALE && (x1 - spot) * dir > 0) x1 = spot;
      }
      const T = t1 - t0, burstD = Math.abs(x1 - dx) + BEAT.stop * CHAR_SCALE;
      let hx = dx - dir * BEAT.stop * CHAR_SCALE;
      if ((hx - here.x) * dir < 0) hx = here.x;
      const wB0 = clamp(burstD / BEAT.speed, 0.5, 1.1);
      let wA = Math.abs(hx - here.x) > 4 ? Math.max(0.2, T - 0.55 - BEAT.cross - wB0) : 0;
      const hesiOf = (ts) => { const ph = (ts / DRIBBLE.walk) % 1; let d = (((DRIB_TOP - ph) % 1) + 1) % 1 * DRIBBLE.walk; if (d < 0.3) d += DRIBBLE.walk; return d; };
      let wH = hesiOf(t0 + wA);
      if (T - wA - wH - BEAT.cross < 0.45 && wA > 0) { wA = Math.max(0.05, T - 0.45 - BEAT.cross - wH); wH = hesiOf(t0 + wA); }
      if (T - wA - wH - BEAT.cross >= 0.35) {
        const hop = dir * 18 * CHAR_SCALE, cx = hx + hop, bx = cx + dir * 30 * CHAR_SCALE;
        const base = { text: null, target: null, dist0: 0, beat: a.beat, facing: dir };
        if (wA > 0) segs[a.who].push({ ...base, t0, t1: t0 + wA, act: 'dribble', x0: here.x, x1: hx, move: true, beat: undefined });
        const th = t0 + wA, tc = th + wH;
        segs[a.who].push({ ...base, t0: th, t1: tc, act: 'dribble', x0: hx, x1: cx, move: true, beatPh: 'hesi', ph0: ((th / DRIBBLE.walk) % 1), P: DRIBBLE.walk });
        segs[a.who].push({ ...base, t0: tc, t1: tc + BEAT.cross, act: 'dribble', x0: cx, x1: bx, move: true, beatPh: 'cross', ph0: DRIB_TOP, P: BEAT.cross });
        sfx.push({ t: tc + BEAT.cross * 0.3, kind: 'step', soft: false, pan: panOf(cx), vol: 0.9 });
        t0 = tc + BEAT.cross; here.x = bx; facing = dir;
        beatSeg = { beat: a.beat, beatPh: 'burst', ph0: DRIB_TOP, P: BEAT.burst };
        // 擋拆：擋拆的人在他晃的時候已經走到防守的人旁邊（切過去的那一邊）面對防守的人站穩、雙手交叉護在胸前；
        // 持球的人切過去後，防守的人轉身要追，撞到擋拆的人被擋住；擋拆的人等持球的人過去就轉身往籃框切入、舉手要球
        const sa = a.screenKey !== undefined && script.actions.find((b) => b.do === 'screen' && b.screenKey === a.screenKey);
        if (sa && byId[sa.who]) {
          const sid = sa.who, sk = sizeK(byId[sid]), from = placeAt(sid, sa.t).x;
          const spot = clamp(dx + dir * SCR.gap * CHAR_SCALE * sk, CLO, CHI);
          let ta = sa.t;
          const d = Math.abs(spot - from);
          if (d > 6) {
            const w = clamp(d / 320, 0.35, Math.max(0.35, th - ta - 0.15)), f = spot > from ? 1 : -1, act = d / w > 380 ? 'run' : 'walk';
            segs[sid].push({ t0: ta, t1: ta + w, act, x0: from, x1: spot, move: true, facing: f, text: null, target: null, dist0: 0 });
            for (let t = ta + 0.15; t < ta + w - 0.05; t += act === 'run' ? 0.26 : 0.4) sfx.push({ t, kind: 'step', soft: false, pan: panOf(lerp(from, spot, (t - ta) / w)) });
            ta += w;
          }
          // 持球的人經過擋拆的人的時間（切過去那段是 EZ.io 加速再減速）
          let tp = t1;
          for (let k = 0; k <= 40; k++) { const tt = lerp(t0, t1, k / 40); if ((lerp(bx, x1, EZ.io(k / 40)) - spot) * dir > 30 * CHAR_SCALE) { tp = tt; break; } }
          const hoopP = script.props.find((p) => p.kind === 'hoop'), under = hoopP ? rimOf(hoopP).x - dir * 40 * CHAR_SCALE : null;
          const tb = t0 + 0.32, tr = Math.max(tp + 0.1, tb + 0.45), rx = clamp(under !== null && (under - spot) * dir > 100 * CHAR_SCALE ? under : spot + dir * SCR.roll * CHAR_SCALE * sk, CLO, CHI);
          const rw = clamp(Math.abs(rx - spot) / 480, 0.5, 1.1);
          segs[sid].push({ t0: ta, t1: tr, act: 'screen', x0: spot, x1: spot, move: false, facing: -dir, text: null, target: null, dist0: 0, tc: tb });
          segs[sid].push({ t0: tr, t1: tr + rw, act: 'run', x0: spot, x1: rx, move: true, facing: dir, text: null, target: null, dist0: 0, roll: true });
          for (let t = tr + 0.13; t < tr + rw - 0.05; t += 0.26) sfx.push({ t, kind: 'step', soft: false, pan: panOf(lerp(spot, rx, (t - tr) / rw)) });
          const tEnd = Math.max(sa.t + sa.dur, tr + rw + 0.9);
          segs[sid].push({ t0: tr + rw, t1: tEnd, act: 'screen', x0: rx, x1: rx, move: false, facing: dir, text: null, target: null, dist0: 0, rolled: true });
          segs[a.beat].push({ t0: tb - 0.22, tc: tb, t1: tb + 0.85, act: '_screened', overlay: true, screened: true, dir });
          sfx.push({ t: tb, kind: 'thud', vol: 0.8, pan: panOf(spot) });
        }
        for (let t = t0 + 0.13; t < t1 - 0.05; t += 0.26) sfx.push({ t, kind: 'step', soft: false, pan: panOf(lerp(bx, x1, (t - t0) / (t1 - t0))) });
      }
    }
    const move = Math.abs(x1 - here.x) > 4;
    // 講電話中間說的話：姿勢維持講電話（手機貼在耳邊），對話框照常出現
    const onPhone = a.do === 'talk' && onPhoneAt(a.who, a.t);
    segs[a.who].push({ t0, t1, act: a.do === 'open' ? 'pickup' : onPhone ? 'phone' : a.do, ...(onPhone ? { phoneTalk: true } : {}), ...(rebSeg ?? {}), ...(blkSeg ?? {}), ...(stlSeg ?? {}), ...(laySeg ?? {}), ...(fbSeg ?? {}), ...(a.watch ? { watch: a.watch } : {}), x0: here.x, x1, move, facing, text: a.text ?? null, target: a.target ?? null, dist0: 0, ...(seatOn ? { seat: seatOn } : {}), ...(pushGap !== null && !(propById[a.prop].kind in TALL_PUSH) ? { pushLow: true } : {}), ...(boat ? { boat: a.boat, boatSeat: a.do === 'tow' ? -1 : boat.seat[a.who] } : {}), ...(a.do === 'board' && a.prop && propById[a.prop] ? { board: a.prop, step: Math.min(0.75, (t1 - t0) * 0.65) } : {}), ...(beatSeg ?? {}) });
    // 腳步聲：人走路、跑步時（貓狗與其他動物腳步很輕，不加）；左右聲道跟著角色在畫面的位置
    if (move && ch.kind === 'person' && ['walk', 'run', 'chase', 'flee', 'sneak'].includes(a.do)) {
      const step = a.do === 'walk' ? 0.4 : a.do === 'sneak' ? 0.55 : 0.26;
      for (let t = t0 + step * 0.5; t < t1 - 0.05; t += step) {
        const x = lerp(here.x, x1, (t - t0) / Math.max(0.01, t1 - t0));
        sfx.push({ t, kind: 'step', soft: a.do === 'sneak', pan: clamp((x - 960) / 1400, -0.6, 0.6), vol: nearOf(x) });
      }
    }
    // 大型恐龍的腳步：低沉的咚、咚（比人慢），從畫面外走近時越來越大聲；暴龍、雷龍在畫面內每一步畫面輕輕震一下
    const heavy = move && heavyOf(ch);
    if (heavy && ['walk', 'run', 'chase', 'flee', 'sneak'].includes(a.do)) {
      const step = a.do === 'walk' || a.do === 'sneak' ? 0.75 : 0.42;
      for (let t = t0 + step * 0.4; t < t1 - 0.05; t += step) {
        const x = lerp(here.x, x1, (t - t0) / Math.max(0.01, t1 - t0)), v = nearOf(x) * (a.do === 'sneak' ? 0.5 : 1);
        sfx.push({ t, kind: 'stomp', pan: panOf(x), vol: v });
        if (heavy.main && x > 0 && x < W) rumbles.push({ t, dur: 0.28, k: 0.35 * v });
      }
    }
    // 家裡客廳、教室：從畫面外走進來是開門聲，走出畫面是關門聲
    if ((script.scene === 'room' || script.scene === 'classroom') && move && ch.kind === 'person') {
      const off = (x) => x < 0 || x > W;
      if (off(here.x) && !off(x1)) sfx.push({ t: t0, kind: 'door-open', pan: here.x < 0 ? -0.6 : 0.6 });
      if (!off(here.x) && off(x1)) sfx.push({ t: t1, kind: 'door-close', pan: x1 < 0 ? -0.6 : 0.6 });
    }
    // 衣服摩擦、椅子吱嘎（人才有）：坐下（客廳是椅子吱嘎聲）、躺下睡覺、擁抱、舉起東西
    if (ch.kind === 'person') {
      if (a.do === 'sit') sfx.push({ t: t0 + 0.3, kind: seatOn || script.scene === 'room' || script.scene === 'classroom' ? 'creak' : 'cloth' });
      if (a.do === 'sleep' || a.do === 'hug' || a.do === 'lift') sfx.push({ t: t0 + 0.15, kind: 'cloth' });
    }
    // 道具
    if (a.prop && propById[a.prop]) {
      const pid = a.prop;
      // 拿書、給書是翻書聲，其他道具是「叮」一聲
      const handSfx = propById[pid].kind === 'book' ? 'book' : 'pickup';
      // 撿貝殼：手上已經有別顆貝殼就先收起來（手上只拿著剛撿的那顆）
      if (a.do === 'pickup' && propById[pid].kind === 'shell') for (const q of script.props) if (q.id !== pid && q.kind === 'shell' && propPlaceAt(q.id, t0).holder === a.who) propEvents[q.id].push({ t: t0 + (t1 - t0) * 0.5, type: 'gone' });
      if (a.do === 'pickup') { propEvents[pid].push({ t: t0 + (t1 - t0) * 0.5, type: 'hold', who: a.who }); sfx.push({ t: t0 + (t1 - t0) * 0.5, kind: handSfx }); }
      if (a.do === 'give' && a.target) {
        propEvents[pid].push({ t: t0, type: 'hold', who: a.who });
        propEvents[pid].push({ t: t0 + a.dur * 0.55, type: 'hold', who: a.target });
        sfx.push({ t: t0 + a.dur * 0.55, kind: handSfx });
      }
      if (a.do === 'eat') {
        propEvents[pid].push({ t: t0, type: 'hold', who: a.who });
        propEvents[pid].push({ t: t1, type: 'gone' });
        sfx.push({ t: t0 + 0.2, kind: 'munch', pan: panOf(here.x) });
      }
      if (pushGap !== null) {
        propEvents[pid].push({ t: t0, type: 'push', who: a.who, dir: facing, gap: pushGap, d2: push2d(propById[pid].kind) });
        propEvents[pid].push({ t: t1, type: 'drop', x: x1 + facing * pushGap, x2d: x1 + facing * (pushGap + push2d(propById[pid].kind)), lane: a.who, ...(propById[pid].kind in TALL_PUSH ? { facing } : {}) });
        for (let t = t0 + 0.3; t < t1 - 0.1; t += 0.55) sfx.push({ t, kind: 'step', soft: true, pan: panOf(lerp(here.x, x1, (t - t0) / Math.max(0.01, t1 - t0))) });
      }
      if (a.do === 'roll') {
        // 滾雪球：雪球在腳前面的地上，越滾越大；滾完留在原地
        propEvents[pid].push({ t: t0, type: 'push', who: a.who });
        rolls.push({ prop: pid, t0, t1 });
        const end = placeAt(a.who, t1);
        propEvents[pid].push({ t: t1, type: 'drop', x: end.x + end.facing * (reach(ch) + 20 * CHAR_SCALE * snowK(pid, t1)) });
      }
      if (a.do === 'lift') propEvents[pid].push({ t: t0 + Math.min(0.35, a.dur * 0.4), type: 'hold', who: a.who });
      const footed = ['soccer', 'ball'].includes(propById[pid].kind);
      // 運球、投籃：籃球要在手上（不在就拿起來）
      if (!footed && (a.do === 'dribble' || a.do === 'shoot') && propPlaceAt(pid, a.t).holder !== a.who) propEvents[pid].push({ t: a.t, type: 'hold', who: a.who });
      // 盤球、花式：這段時間球由他控制（在腳邊，不在手上），結束時球留在腳前
      if (footed && (a.do === 'dribble' || a.do === 'trick')) {
        propEvents[pid].push({ t: t0, type: 'hold', who: a.who });
        if (a.do === 'dribble') {
          const end = footDribble(x1, facing, t1, t0);
          propEvents[pid].push({ t: t1, type: 'drop', x: end.x });
          // 每點一下球「咚」一聲
          for (let t = t0; t < t1 - 0.05; t += FOOT_P) sfx.push({ t, kind: 'bounce', vol: 0.4, pan: panOf(here.x) });
        } else {
          const k = sizeK(ch), at = (u) => t0 + (t1 - t0) * u;
          for (const [u, v] of [[0.14, 0.5], [0.42, 0.7], [0.62, 0.5]]) sfx.push({ t: at(u), kind: 'bounce', vol: v, pan: panOf(here.x) });
          const rel = at(TRICK_KICK), b0 = trickAt(here.x, facing, TRICK_KICK, k);
          const toX = a.target && byId[a.target] ? placeAt(a.target, rel + 0.4).x : clamp(b0.x + facing * 420, CLO, CHI);
          const tEnd = rel + clamp(Math.abs(toX - b0.x) / 1700, 0.3, 0.7);
          projectiles.push({ prop: pid, from: a.who, t0: rel, t1: tEnd, x0: b0.x, x1: toX, y0: b0.y, hit: a.target && byId[a.target] ? a.target : null, high: 1, facing, k: 1, kick: true });
          propEvents[pid].push({ t: rel, type: 'fly' });
          sfx.push({ t: rel, kind: 'kick', pan: panOf(b0.x) });
          const struck = a.target && byId[a.target];
          if (!struck) projectiles[projectiles.length - 1].floor = true;
          const b = bounceOf(tEnd, toX, struck ? -facing : facing, struck ? KICK_HIT * CHAR_SCALE - 8 : 0, pid, 1);
          projectiles.push(b);
          propEvents[pid].push({ t: b.t1, type: 'land', x: b.x1 });
          if (struck) { sfx.push({ t: tEnd, kind: 'hit', pan: panOf(toX) }); autoFx.push({ t: tEnd, kind: 'impact', at: a.target, auto: true, shake: 1 }); }
          else sfx.push({ t: tEnd, kind: 'bounce', vol: 1, pan: panOf(toX) });
          b.arcs.forEach((r, i) => { if (r.kind !== 'fall' || i) sfx.push({ t: b.t0 + r.t0, kind: 'bounce', vol: Math.min(1, 0.35 + r.h / 120), pan: panOf(b.x0) }); });
        }
      }
      if (a.do === 'build' && propById[pid].kind === 'sandcastle') {
        // 堆沙堡：這段時間沙堡慢慢堆高（builds，所有人堆的時間加起來堆完），雙手拍沙子沙沙聲
        builds.push({ prop: pid, t0: t0 + 0.25, t1 });
        for (let t = t0 + 0.4; t < t1 - 0.1; t += 0.45) sfx.push({ t, kind: 'step', soft: true, pan: panOf(here.x) });
      }
      if (a.do === 'volley') {
        // 打排球：雙手在頭上把球拍出去，高高的弧線。第一下（發球）球先拿在手上；接著別人傳過來的就直接打回去
        const rel = vHit(a), me = volleyAt(a), next = volleyNext.get(a), f = volleyFace(a);
        if (!volleyPrev.has(a)) {
          // 發球：球拿在胸前，先往上拋到頭上，雙手再把它拍出去
          if (propPlaceAt(pid, t0).holder !== a.who) propEvents[pid].push({ t: t0, type: 'hold', who: a.who });
          const toss = t0 + Math.min(0.12, (rel - t0) * 0.3), k = sizeK(ch);
          propEvents[pid].push({ t: toss, type: 'fly' });
          projectiles.push({ prop: pid, from: a.who, t0: toss, t1: rel, x0: me.x + f * 10 * CHAR_SCALE * k, y0: GROUND - 120 * CHAR_SCALE * k, x1: me.x, y1: me.y, vol: true, arc: 40 * CHAR_SCALE * k, facing: f, k: 1 });
        }
        propEvents[pid].push({ t: rel, type: 'fly' });
        sfx.push({ t: rel, kind: 'bounce', vol: 1, pan: panOf(me.x) });
        if (next) {
          const to = volleyAt(next), dx = Math.abs(to.x - me.x);
          projectiles.push({ prop: pid, from: a.who, t0: rel, t1: vHit(next), x0: me.x, y0: me.y, x1: to.x, y1: to.y, vol: true, arc: dx < 60 ? 150 * CHAR_SCALE : 110 + dx * 0.1, facing: f, k: 1 });
        } else {
          // 沒人接：落在對方前面（自己托球就落在自己前面）的地上，彈幾下滾停
          const recv = a.target && byId[a.target] && a.target !== a.who ? placeAt(a.target, rel + 1).x : null;
          const x1 = clamp(recv !== null ? recv - f * 60 * CHAR_SCALE : me.x + f * 70 * CHAR_SCALE, CLO, CHI), dx = Math.abs(x1 - me.x);
          const tEnd = rel + clamp(0.8 + dx / 1400, 0.9, 1.5);
          projectiles.push({ prop: pid, from: a.who, t0: rel, t1: tEnd, x0: me.x, y0: me.y, x1, y1: BALL_FLOOR, vol: true, arc: dx < 60 ? 150 * CHAR_SCALE : 110 + dx * 0.1, facing: f, k: 1, floor: true });
          const b = bounceOf(tEnd, x1, f, 0, pid, 1);
          projectiles.push(b);
          propEvents[pid].push({ t: b.t1, type: 'land', x: b.x1 });
          sfx.push({ t: tEnd, kind: 'bounce', vol: 1, pan: panOf(x1) });
          b.arcs.forEach((r, i) => { if (r.kind !== 'fall' || i) sfx.push({ t: b.t0 + r.t0, kind: 'bounce', vol: Math.min(1, 0.35 + r.h / 120), pan: panOf(b.x0) }); });
        }
      }
      if (a.do === 'shoot' && a.hoop && propById[a.hoop]) {
        // 蹲下、跳起來，雙手舉高在最高點把球投出去，高高的拋物線進籃框，從籃網掉下來、在地上彈幾下
        const h = propById[a.hoop], rim = rimOf(h);
        const lay = layRel !== null, rel = lay ? layRel : t0 + (t1 - t0) * SHOT_REL, from = placeAt(a.who, rel);
        const flight = a.dunk && lay ? DUNK.slam : lay ? (a.miss ? 0.4 : 0.46) : clamp(Math.abs(rim.x - from.x) / 650, 0.6, 1.1), tEnd = rel + flight, side = h.facing ?? 1;
        // 投不進：打在籃框前緣（離投的人近的那一邊），「鏘」一聲彈出來，往球場那邊掉
        const aimX = a.miss ? rim.x + side * HOOP.r * CHAR_SCALE * 0.9 : rim.x;
        const bw = a.blockKey !== undefined && byId[a.blockBy];
        if (lay && a.dunk) {
          // 灌籃：球從籃框正上方被手往下壓進去，「碰」一聲籃框震一下（沒進就砸在籃框後緣彈出來）
          const x0 = rim.x + side * 6 * CHAR_SCALE, y0 = rim.y - 28 * CHAR_SCALE;
          projectiles.push({ prop: pid, from: a.who, t0: rel, t1: tEnd, x0, x1: a.miss ? rim.x - side * HOOP.r * CHAR_SCALE * 0.9 : rim.x, y0, y1: rim.y - 4, shot: true, arc: 0, facing: from.facing, k: 1 });
          sfx.push({ t: tEnd, kind: 'thud', vol: 0.9, pan: panOf(rim.x) });
          rumbles.push({ t: tEnd, dur: 0.3, k: 0.55 });
        } else if (lay) {
          // 上籃：球從伸直的手上（籃框前上方）輕輕往上放，進的話打在籃板上（籃框後上方）「碰」一聲再落進籃框；不進就滾到籃框前緣彈出來
          const S = sizeK(ch) * CHAR_SCALE, x0 = from.x + from.facing * 36 * S, y0 = GROUND - 345 * S;
          if (a.miss) projectiles.push({ prop: pid, from: a.who, t0: rel, t1: tEnd, x0, x1: aimX, y0, y1: rim.y - 4, shot: true, arc: 35 * CHAR_SCALE, facing: from.facing, k: 1 });
          else {
            const bx = rim.x - side * 48 * CHAR_SCALE, by = rim.y - 78 * CHAR_SCALE, tb = rel + 0.26;
            projectiles.push({ prop: pid, from: a.who, t0: rel, t1: tb, x0, x1: bx, y0, y1: by, shot: true, arc: 16 * CHAR_SCALE, facing: from.facing, k: 1 });
            projectiles.push({ prop: pid, from: null, t0: tb, t1: tEnd, x0: bx, x1: rim.x, y0: by, y1: rim.y - 4, shot: true, arc: 6 * CHAR_SCALE, facing: side, k: 1 });
            sfx.push({ t: tb, kind: 'thud', vol: 0.45, pan: panOf(bx) });
          }
        } else if (!bw) projectiles.push({ prop: pid, from: a.who, t0: rel, t1: tEnd, x0: from.x + from.facing * 14 * CHAR_SCALE, x1: aimX, y0: GROUND - 250 * CHAR_SCALE, y1: rim.y - 4, shot: true, facing: from.facing, k: 1 });
        propEvents[pid].push({ t: rel, type: 'fly' });
        sfx.push({ t: rel, kind: 'whoosh', pan: panOf(from.x) });
        let b;
        const rw = a.rebBy?.[0] && byId[a.rebBy[0]];
        if (bw) {
          // 蓋火鍋：球剛出手往上飛，就被跳起來的人一手拍到，「啪」一聲往投籃的人後面斜斜地往下飛，落地彈幾下
          const kb = sizeK(bw), xb = clamp(from.x - side * BLK.gap * CHAR_SCALE, CLO, CHI);
          const xh = xb + side * BLK.reach * CHAR_SCALE * kb, yh = GROUND - BLK.h * CHAR_SCALE * kb, tc = rel + BLK.t;
          const x0 = from.x + from.facing * 14 * CHAR_SCALE, x2 = clamp(xh + side * BLK.fly * CHAR_SCALE, -100, W + 100);
          projectiles.push({ prop: pid, from: a.who, t0: rel, t1: tc, x0, x1: xh, y0: GROUND - 250 * CHAR_SCALE, y1: yh, shot: true, arc: 12 * CHAR_SCALE, facing: from.facing, k: 1 });
          projectiles.push({ prop: pid, from: null, t0: tc, t1: tc + BLK.down, x0: xh, x1: x2, y0: yh, y1: BALL_FLOOR, shot: true, arc: 25 * CHAR_SCALE, facing: side, k: 1 });
          sfx.push({ t: tc, kind: 'hit', pan: panOf(xh) });
          sfx.push({ t: tc + BLK.down, kind: 'bounce', vol: 1, pan: panOf(x2) });
          autoFx.push({ t: tc + 0.15, kind: 'sweat', at: a.who, auto: true });
          b = bounceOf(tc + BLK.down, x2, side, 0, pid, 1);
          blkPlan[a.blockKey] = { tc, xb, xh, yh, face: side, shooter: a.who };
        } else if (a.miss && rw && a.rebKey !== undefined) {
          // 有人搶籃板：球打框往球場彈起來，落到搶籃板的人跳起來的手上（不落地）
          sfx.push({ t: tEnd, kind: 'clank', pan: panOf(rim.x) });
          autoFx.push({ t: tEnd + 0.1, kind: 'sweat', at: a.who, auto: true });
          const kk = sizeK(rw), xr = clamp(rim.x + side * REB.out * CHAR_SCALE, CLO, CHI), xc = xr - side * REB.reach * CHAR_SCALE * kk, yc = GROUND - REB.h * CHAR_SCALE * kk;
          const tc = tEnd + REB.out2;
          projectiles.push({ prop: pid, from: null, t0: tEnd, t1: tc, x0: aimX, x1: xc, y0: rim.y - 4, y1: yc, shot: true, arc: 60 * CHAR_SCALE, facing: side, k: 1 });
          propEvents[pid].push({ t: tc, type: 'hold', who: rw.id });
          sfx.push({ t: tc, kind: 'pickup', pan: panOf(xc) });
          rebPlan[a.rebKey] = { tc, xr, xc, yc, face: -side };
        } else if (a.miss) {
          sfx.push({ t: tEnd, kind: 'clank', pan: panOf(rim.x) });
          const out = 0.75, x2 = aimX + side * 230 * CHAR_SCALE;
          projectiles.push({ prop: pid, from: null, t0: tEnd, t1: tEnd + out, x0: aimX, x1: x2, y0: rim.y - 4, y1: BALL_FLOOR, shot: true, arc: 90 * CHAR_SCALE, facing: side, k: 1 });
          b = bounceOf(tEnd + out, x2, side, 0, pid, 1);
          sfx.push({ t: tEnd + out, kind: 'bounce', vol: 1, pan: panOf(x2) });
          autoFx.push({ t: tEnd + 0.1, kind: 'sweat', at: a.who, auto: true });
        } else {
          sfx.push({ t: tEnd, kind: 'swish', pan: panOf(rim.x) });
          // 從籃網掉下來：只往回滾一點
          if (lay && a.dunk) {
            // 灌籃：球是砸下去的，穿過籃網直直衝到地上，彈得比較高
            const tb = tEnd + DUNK.drop, x2 = rim.x - side * 6 * CHAR_SCALE;
            projectiles.push({ prop: pid, from: null, t0: tEnd, t1: tb, x0: rim.x, x1: x2, y0: rim.y - 4, y1: BALL_FLOOR, shot: true, arc: 0, facing: side, k: 1 });
            sfx.push({ t: tb, kind: 'bounce', vol: 1, pan: panOf(x2) });
            b = bounceOf(tb, x2, -side, 0, pid, 1); // 往籃架那邊彈開，人才不會踩到球
          } else b = bounceOf(tEnd, rim.x, side, BALL_FLOOR - rim.y, pid, 1);
          b.x1 = lerp(b.x0, b.x1, 0.5);
          autoFx.push({ t: tEnd + 0.05, kind: 'sparkle', at: a.who, auto: true });
        }
        if (b) {
          projectiles.push(b);
          propEvents[pid].push({ t: b.t1, type: 'land', x: b.x1 });
          b.arcs.forEach((r, i) => { if (i) sfx.push({ t: b.t0 + r.t0, kind: 'bounce', vol: Math.min(1, 0.35 + r.h / 120), pan: panOf(b.x0) }); });
        }
      }
      if (a.do === 'throw' && propById[pid].kind === 'frisbee') {
        // 飛盤：手往後收再往前甩，飛盤平平地滑翔過去（慢、弧度小），對方伸手接住；沒有對象就飛一段落在地上
        const rel = t0 + a.dur * 0.5, from = placeAt(a.who, rel), k = sizeK(ch);
        if (propPlaceAt(pid, t0).holder !== a.who) propEvents[pid].push({ t: t0, type: 'hold', who: a.who });
        const to = a.target && byId[a.target] ? a.target : null;
        const rx = to ? placeAt(to, rel + 0.8).x : null, dir = rx !== null ? (rx >= from.x ? 1 : -1) : facing;
        const kk = to ? sizeK(byId[to]) : 1;
        const x1 = to ? rx - dir * 55 * CHAR_SCALE * kk : clamp(from.x + dir * 620, CLO, CHI), dx = Math.abs(x1 - from.x);
        const tEnd = rel + clamp(dx / 850, 0.6, 1.6);
        projectiles.push({ prop: pid, from: a.who, t0: rel, t1: tEnd, x0: from.x + dir * 40 * CHAR_SCALE * k, y0: GROUND - 130 * CHAR_SCALE * k, x1, y1: to ? GROUND - 140 * CHAR_SCALE * kk : GROUND - 6, disc: true, arc: 40 + dx * 0.05, facing: dir, k: 1 });
        propEvents[pid].push({ t: rel, type: 'fly' });
        sfx.push({ t: rel, kind: 'whoosh', pan: panOf(from.x) });
        if (to) {
          propEvents[pid].push({ t: tEnd, type: 'hold', who: to });
          const y1 = GROUND - 140 * CHAR_SCALE * kk;
          segs[to].push({ t0: rel - 0.35, tc: tEnd, t1: tEnd + 0.8, act: '_catch', overlay: true, catch: true, hands: 'one', bx: x1, by: y1, proj: { t0: rel, t1: tEnd, x0: from.x + dir * 40 * CHAR_SCALE * k, y0: GROUND - 130 * CHAR_SCALE * k, x1, y1, arc: 40 + dx * 0.05 }, face: -dir });
          sfx.push({ t: tEnd, kind: 'pickup', pan: panOf(x1) });
        } else {
          propEvents[pid].push({ t: tEnd, type: 'land', x: x1 });
          sfx.push({ t: tEnd, kind: 'thud', pan: panOf(x1) });
        }
      } else if ((a.do === 'throw' || a.do === 'kick') && !a.hit && !a.targets && a.target && byId[a.target]?.kind === 'person' && ['ball', 'soccer', 'basketball'].includes(propById[pid].kind)) {
        // 傳球：球丟、踢給人時對方接住（不是砸中彈開）。
        // 手拿的球（籃球、彩色球）：雙手胸前傳球，平平地飛到對方胸前（擊地傳球在 6 成的地方碰地再彈到對方腰前），對方雙手接住往胸口收；
        // 足球：腳內側推出去，貼著地面滾到對方腳前，對方抬腳把球停住，球停在他腳前的地上
        const kick = a.do === 'kick', to = a.target, kk = sizeK(byId[to]), k = sizeK(ch);
        const rel = kick ? t0 + (t1 - t0) * 0.5 : t0 + (t1 - t0) * PASS_REL;
        let x0, y0;
        if (kick) {
          const g = propPlaceAt(pid, t0);
          x0 = g.holder ? here.x + facing * KICK_FOOT : g.x; y0 = BALL_FLOOR;
          if (g.holder) propEvents[pid].push({ t: t0, type: 'drop', x: x0 });
        } else {
          if (propPlaceAt(pid, t0).holder !== a.who) propEvents[pid].push({ t: t0, type: 'hold', who: a.who });
          const fx = placeAt(a.who, rel).x;
          x0 = fx + facing * 46 * CHAR_SCALE * k; y0 = GROUND - 128 * CHAR_SCALE * k;
        }
        const rx = placeAt(to, rel + 0.5).x, dir = rx >= x0 ? 1 : -1;
        // 截傳球：抄截的人衝到兩人中間，球飛到他伸出去的手上（接球的人接不到）
        const sw = !kick && a.stealKey !== undefined && byId[a.stealBy];
        // 抄截的人從原本站的地方往傳球的人那邊衝一步去截（在兩人中間，離兩邊都至少一個身位）
        const sk = sw ? sizeK(sw) : 1, lo = x0 + dir * 210 * CHAR_SCALE * sk, hi = rx - dir * 120 * CHAR_SCALE * kk;
        const sx0 = sw ? placeAt(sw.id, rel).x - dir * 150 * CHAR_SCALE * sk : 0;
        const xi = sw ? ((hi - lo) * dir > 0 ? clamp(sx0, Math.min(lo, hi), Math.max(lo, hi)) : lerp(lo, hi, 0.5)) - dir * 64 * CHAR_SCALE * sk : 0;
        // 手接的球飛到對方伸出去的手上（身體前面一個手臂遠），不是貼在胸口
        const x1 = sw ? xi : kick ? rx - dir * KICK_FOOT * kk : rx - dir * 68 * CHAR_SCALE * kk, dx = Math.abs(x1 - x0);
        const type = kick ? 'ground' : a.bouncePass ? 'bounce' : 'chest';
        const tEnd = rel + (kick ? clamp(dx / 1100, 0.4, 1.1) : clamp(dx / 1500, 0.28, 0.75) * (type === 'bounce' ? 1.2 : 1));
        projectiles.push({ prop: pid, from: a.who, t0: rel, t1: tEnd, x0, y0, x1, y1: kick ? BALL_FLOOR : GROUND - 132 * CHAR_SCALE * (sw ? sk : kk), pass: type, arc: type === 'chest' ? 10 + dx * 0.04 : 0, facing: dir, k: 1 });
        propEvents[pid].push({ t: rel, type: 'fly' });
        sfx.push({ t: rel, kind: kick ? 'kick' : 'whoosh', vol: 0.6, pan: panOf(x0) });
        if (type === 'bounce') sfx.push({ t: rel + (tEnd - rel) * 0.62, kind: 'bounce', vol: 0.8, pan: panOf(lerp(x0, x1, 0.62)) });
        if (kick) propEvents[pid].push({ t: tEnd, type: 'land', x: x1 });
        else propEvents[pid].push({ t: tEnd, type: 'hold', who: sw ? sw.id : to });
        const proj = { t0: rel, t1: tEnd, x0, y0, x1, y1: kick ? BALL_FLOOR : GROUND - 132 * CHAR_SCALE * kk, arc: type === 'chest' ? 10 + dx * 0.04 : 0, bounce: type === 'bounce' };
        if (sw) {
          // 抄截的人：球一出手就衝進傳球路線（compile 後面排他的移動），雙手在球到的地方把球抓下來；接球的人準備接、球被截走嚇一跳
          proj.y1 = GROUND - 132 * CHAR_SCALE * sk;
          segs[sw.id].push({ t0: tEnd - 0.4, tc: tEnd, t1: tEnd + 0.9, act: '_catch', overlay: true, catch: true, hands: 'two', bx: x1, by: proj.y1, proj, face: -dir });
          segs[to].push({ t0: rel - 0.2, tc: tEnd, t1: tEnd + 1.1, act: '_stolen', overlay: true, stolen: true, ready: true, face: -dir });
          autoFx.push({ t: tEnd + 0.3, kind: 'sweat', at: to, auto: true });
          stlPlan[a.stealKey] = { mode: 'pass', tc: tEnd, sx: clamp(x1 + dir * 64 * CHAR_SCALE * sk, CLO, CHI), face: -dir, rel };
        } else segs[to].push(kick ? { t0: rel, tc: tEnd, t1: tEnd + 0.35, act: '_catch', overlay: true, catch: true, trap: true, face: -dir }
          : { t0: rel - 0.35, tc: tEnd, t1: tEnd + 0.95, act: '_catch', overlay: true, catch: true, hands: 'two', bx: x1, by: proj.y1, proj, face: -dir });
        sfx.push({ t: tEnd, kind: kick ? 'step' : 'pickup', soft: kick, vol: 0.8, pan: panOf(x1) });
        const sg = segs[a.who].findLast((q) => q.act === a.do && Math.abs(q.t1 - t1) < 1e-6);
        if (sg && !kick) sg.pass = type;
      } else if (a.do === 'throw' || a.do === 'kick') {
        // 踢：球放在腳前面的地上，腳往後抬再往前踢，踢到時球從地面飛出去（低低的）
        const kick = a.do === 'kick';
        const rel = kick ? t0 + (t1 - t0) * 0.5 : t0 + a.dur * 0.5;
        const hold = propPlaceAt(pid, t0).holder;
        let ballX = null;
        if (kick) {
          const g = propPlaceAt(pid, t0);
          ballX = g.holder ? here.x + facing * KICK_FOOT : g.x;
          if (g.holder) propEvents[pid].push({ t: t0, type: 'drop', x: ballX });
        } else if (hold !== a.who) propEvents[pid].push({ t: t0, type: 'hold', who: a.who });
        const from = kick ? { x: ballX } : placeAt(a.who, rel);
        const k = snowK(pid, rel), big = k > 1.8;
        const want = (a.targets ?? (a.target ? [a.target] : [])).filter((id) => byId[id]);
        let toX, hits = [], miss = false, snowman = null;
        const flightOf = (x) => (kick ? clamp(Math.abs(x - from.x) / 1700, 0.3, 0.7) : clamp(Math.abs(x - from.x) / 1300, 0.35, 0.85));
        if (want.length) {
          toX = want.reduce((sum, id) => sum + placeAt(id, rel + 0.5).x, 0) / want.length;
          const tHit = rel + flightOf(toX);
          // 對象正在蹲下：雪球從頭上飛過去
          hits = want.filter((id) => !script.actions.some((b) => b.who === id && b.do === 'duck' && b.t <= tHit + 0.3 && b.t + b.dur >= tHit - 0.3));
          miss = !hits.length;
        } else if (a.targetProp && propById[a.targetProp]) { snowman = a.targetProp; toX = propPlaceAt(snowman, rel).x; }
        else toX = from.x + facing * (kick ? 650 : 520);
        if (miss) {
          // 落空：繼續往後飛，後面有雪人就打中雪人
          const dir = toX >= from.x ? 1 : -1;
          snowman = script.props.find((p) => p.kind === 'snowman' && (propPlaceAt(p.id, rel).x - toX) * dir > 0 && Math.abs(propPlaceAt(p.id, rel).x - toX) < 900)?.id ?? null;
          toX = snowman ? propPlaceAt(snowman, rel).x : toX + dir * 420;
        }
        const flight = flightOf(toX) * (big ? 1.25 : 1);
        const tEnd = rel + flight;
        projectiles.push({ prop: pid, from: a.who, t0: rel, t1: tEnd, x0: from.x, x1: toX, hit: hits[0] ?? (snowman ? 'snowman' : null), high: snowman ? 1.15 : big ? 1.6 : 1, facing, k, big, ...(kick ? { kick: true } : {}) });
        propEvents[pid].push({ t: rel, type: 'fly' });
        const kind = propById[pid].kind;
        sfx.push({ t: rel, kind: kick ? 'kick' : 'whoosh', pan: panOf(from.x) });
        if (BOUNCY.has(kind)) {
          // 球：打到人就往回彈、掉下來；落在地上就往前彈幾下（一次比一次低），最後滾一小段停下
          const struck = hits.length || snowman;
          const b = bounceOf(tEnd, toX, struck ? -facing : facing, struck ? (snowman ? 150 * SNOWMAN_K : kick ? KICK_HIT : 160) * CHAR_SCALE - 8 : 0, pid, k);
          projectiles[projectiles.length - 1].floor = !struck;
          projectiles.push(b);
          propEvents[pid].push({ t: b.t1, type: 'land', x: b.x1 });
          if (struck) sfx.push({ t: tEnd, kind: 'hit', pan: panOf(toX) });
          b.arcs.forEach((a, i) => { if (a.kind !== 'fall' || i) sfx.push({ t: b.t0 + a.t0, kind: 'bounce', vol: Math.min(1, 0.35 + a.h / 120), pan: panOf(lerp(b.x0, b.x1, 0.5)) }); });
          if (!struck) sfx.push({ t: tEnd, kind: 'bounce', vol: 1, pan: panOf(toX) });
        } else {
          propEvents[pid].push({ t: tEnd, type: kind === 'snowball' ? 'gone' : 'land', x: toX + facing * 60 });
          sfx.push({ t: tEnd, kind: hits.length || snowman ? 'hit' : 'thud', pan: panOf(toX) });
        }
        for (const id of hits) {
          autoFx.push({ t: tEnd, kind: 'impact', at: id, auto: true, shake: big ? 2.2 : 1 });
          segs[id].push({ t0: tEnd, t1: tEnd + (big ? 0.8 : 0.45), act: '_hit', overlay: true, from: facing, big });
        }
        if (big && hits.length) autoFx.push({ t: tEnd, kind: 'smoke', at: hits[0], auto: true, shake: 2 });
        if (snowman && hatOff[snowman] === undefined) {
          // 雪人的帽子被打飛：往後上方飛，落在雪人後面
          hatOff[snowman] = tEnd;
          const sx = propPlaceAt(snowman, tEnd).x, dir = toX >= from.x ? 1 : -1;
          hats.push({ prop: snowman, t0: tEnd, t1: tEnd + 0.9, x0: sx, x1: sx + dir * 260, facing: dir });
          autoFx.push({ t: tEnd, kind: 'impact', at: (sx - 170) / 15.8, auto: true, shake: 0.6 });
        }
      }
    }
    // 吼叫：低沉的吼聲（在畫面外也聽得到）、畫面跟著震動約 1 秒
    // 在畫面外吼：聲音從那一邊傳來、小聲一點（還在遠處），畫面震動也小一點
    if (a.roar) {
      const v = Math.max(0.65, nearOf(here.x)); // 吼聲很大，在遠處也聽得清楚
      sfx.push({ t: t0, kind: 'roar', dur: Math.min(1.6, Math.max(0.9, a.dur)), big: (ch.critter === 't-rex' && !/迅猛|伶盜|速龍|raptor/i.test(ch.name)) || ch.critter === 'dragon', pan: panOf(here.x), vol: v });
      rumbles.push({ t: t0 + 0.05, dur: 1.1, k: 1.4 * Math.max(0.6, v) });
    }
    if (a.do === 'jump') sfx.push({ t: t0 + a.dur * 0.22, kind: 'boing', pan: panOf(here.x) });
    if (a.do === 'fall') { sfx.push({ t: t0 + a.dur * 0.25, kind: 'thud', fall: true, pan: panOf(here.x) }); autoFx.push({ t: t0 + a.dur * 0.28, kind: 'smoke', at: a.who, auto: true, shake: 0.6 }); }
    // 叫聲與人的反應聲（Freesound 錄音）：動物說話用自己的叫聲取代嗶嗶聲，嚇一跳、生氣也叫；人笑、驚呼、逃跑尖叫、歡呼、哭、嘆氣、嗯……
    // who：同一時間好幾個角色一起笑、一起歡呼時，各自挑不同版本的錄音
    const call = voiceOf(ch), pan = panOf(here.x), person = ch.kind === 'person';
    if (a.do === 'talk') {
      if (call) for (let t = t0; t < t1 - 0.3; t += 2.2) sfx.push({ t, kind: 'call', voice: call, talk: true, who: a.who, pan, vol: nearOf(here.x) });
      else sfx.push({ t: t0, kind: 'blip', dur: a.dur });
    }
    if (call && (a.do === 'surprised' || (a.do === 'angry' && !a.roar))) sfx.push({ t: t0 + 0.05, kind: 'call', voice: call, who: a.who, pan, vol: nearOf(here.x) });
    if (a.do === 'cheer' || a.do === 'dance') sfx.push({ t: t0, kind: 'chime' });
    if (a.do === 'surprised') { sfx.push({ t: t0, kind: 'pop', pan }); autoFx.push({ t: t0, kind: 'exclaim', at: a.who, auto: true }); }
    if (person) {
      const REACT = { laugh: 'laugh', surprised: 'gasp', cheer: 'cheer', cry: 'cry', shrug: 'sigh', think: 'hmm' };
      if (REACT[a.do]) sfx.push({ t: t0 + (a.do === 'surprised' ? 0.05 : 0.15), kind: REACT[a.do], who: a.who, pan, vol: nearOf(here.x) });
      // 逃跑：一開始尖叫一聲（同一個人連續逃跑只叫第一次）
      if (a.do === 'flee' && !script.actions.some((b) => b !== a && b.who === a.who && b.do === 'flee' && b.t < a.t && b.t + b.dur > a.t - 1.5)) {
        sfx.push({ t: t0 + 0.1, kind: 'scream', who: a.who, pan, vol: nearOf(here.x) });
      }
      // 睡覺：先打哈欠，躺久一點才打呼（每 3 秒一次）
      if (a.do === 'sleep') {
        sfx.push({ t: t0 + 0.1, kind: 'yawn', who: a.who, pan });
        for (let t = t0 + 2.2; t < t1 - 1; t += 3) sfx.push({ t, kind: 'snore', who: a.who, pan });
      }
    }
    if (a.do === 'sleep') autoFx.push({ t: t0 + 0.5, kind: 'zzz', at: a.who, auto: true, dur: a.dur - 0.5 });
    if (a.do === 'think') autoFx.push({ t: t0 + 0.2, kind: 'question', at: a.who, auto: true });
    if (a.do === 'hug') autoFx.push({ t: t0 + 0.3, kind: 'hearts', at: a.who, auto: true });
    if (a.do === 'cry') autoFx.push({ t: t0, kind: 'sweat', at: a.who, auto: true });
  }
  for (const id of Object.keys(segs)) {
    // 片段依開始時間排序（被打中的反應是後來加的）；主要片段與疊加片段分開
    const all = segs[id].sort((a, b) => a.t0 - b.t0);
    segs[id] = all.filter((s) => !s.overlay);
    segs[id].overlays = all.filter((s) => s.overlay);
    // 走路週期要用累積距離：記下每段開始時已經走了多遠
    let dist = 0;
    for (const s of segs[id]) { s.dist0 = dist; if (s.move) dist += Math.abs(s.x1 - s.x0); }
  }
  // 容器打開（寶箱掀蓋、禮物拆開不見）的時間；裡面的道具（in）這時從容器裡跳出來、落在容器前面，
  // 劇本寫 appear 的道具在那一秒從原地跳出來。之前都藏著
  const opened = {}, opener = {};
  for (const a of script.actions) if (a.do === 'open' && a.prop && propById[a.prop] && opened[a.prop] === undefined) { opened[a.prop] = a.t + a.dur - Math.min(0.5, a.dur * 0.4); opener[a.prop] = a.who; }
  const reveals = {};
  for (const p of script.props) {
    if (p.in && propById[p.in]?.kind === 'cart') continue; // 購物車裡的東西一直看得到
    let t = p.appear ?? (p.in ? opened[p.in] : undefined);
    // 容器沒人打開：第一次用到這個道具前一下才出現
    if (t === undefined && p.in) { const u = script.actions.find((a) => a.prop === p.id); if (u) t = Math.max(0.1, u.t - 0.3); }
    if (t !== undefined) (reveals[p.in ?? '@' + p.id] ??= []).push([p, t]);
  }
  for (const [cid, list] of Object.entries(reveals)) {
    const c = propById[cid];
    list.forEach(([p, t], i) => {
      const t0 = t + i * 0.18, t1 = t0 + 0.75, cx = c ? propPlaceAt(cid, t0).x : stageX(p.x);
      // 落在容器另一邊（不在打開的人腳下）；禮物拿在手上拆的，落在面前
      const who = opener[cid], ox = who ? placeAt(who, t0).x : null;
      const side = ox === null ? 1 : Math.abs(ox - cx) < 10 ? placeAt(who, t0).facing : Math.sign(cx - ox);
      const x1 = c ? clamp(cx + side * ((c.kind === 'chest' ? 70 : 50) + i * 62) * CHAR_SCALE, MIN_X, MAX_X) : cx;
      propEvents[p.id].push({ t: -1, type: 'gone' }, { t: t0, type: 'fly' }, { t: t1, type: 'land', x: x1 });
      projectiles.push({ prop: p.id, from: null, pop: true, t0, t1, x0: cx, x1, y0: GROUND - (c?.kind === 'chest' ? 42 : c ? 30 : 6) * CHAR_SCALE, facing: 1, k: 1 });
    });
    const t = Math.min(...list.map(([, t]) => t)), x = c ? propPlaceAt(cid, t).x : stageX(list[0][0].x);
    autoFx.push({ t, kind: 'sparkle', at: (x - 170) / 15.8, auto: true });
    // 禮物拆開：包裝不見，只剩裡面的東西
    if (c?.kind === 'gift') propEvents[cid].push({ t, type: 'gone' });
  }
  // 相機、手機、澆水壺：只在拍照、講電話、澆水時拿在手上（拿出來、做完收起來）；劇本另外有用到這個道具就照劇本
  const TOOL_ACT = { camera: 'photo', phone: 'phone', wateringcan: 'water', newspaper: 'read', book: 'read', letter: 'read', exam: 'read', hulahoop: 'hula' };
  for (const p of script.props) {
    if (!TOOL_ACT[p.kind]) continue;
    const uses = script.actions.filter((a) => a.prop === p.id || a.targetProp === p.id);
    if (!uses.length || uses.some((a) => a.do !== TOOL_ACT[p.kind] || a.who !== uses[0].who) || (p.holder && p.holder !== uses[0].who)) continue;
    propEvents[p.id].push({ t: -1, type: 'gone' });
    uses.forEach((a, i) => {
      propEvents[p.id].push({ t: a.t, type: 'hold', who: a.who });
      // 動作被同一個人的下一個動作提早結束時，跟著提早收起來
      const next = script.actions.find((b) => b.who === a.who && b !== a && b.t > a.t && !(b.do === 'talk' && a.do === 'phone' && b.t < a.t + a.dur)), end = Math.min(a.t + a.dur, next?.t ?? Infinity);
      if (!uses[i + 1] || uses[i + 1].t > end + 0.6) propEvents[p.id].push({ t: end + 0.15, type: 'gone' });
    });
  }
  for (const [cid, t] of Object.entries(opened)) sfx.push({ t, kind: propById[cid].kind === 'chest' ? 'creak' : 'pickup' });
  for (const id of Object.keys(propEvents)) propEvents[id].sort((a, b) => a.t - b.t);
  const effects = [...script.effects.map((e) => ({ ...e })), ...autoFx].sort((a, b) => a.t - b.t);
  // 交通工具：開動時有引擎聲（聲道跟著車的方向從一邊到另一邊），救護車鳴笛；汽車、公車停好時按兩聲喇叭，電車噹噹
  for (const p of script.props) {
    if (!p.drive) continue;
    const dir = p.drive.from === 'right' ? -1 : 1, honk = p.kind === 'tram' ? 'bell' : ['ambulance', 'policecar'].includes(p.kind) ? null : 'horn';
    if (p.drive.arrive !== null) {
      const t0 = Math.max(0, p.drive.arrive - DRIVE_SEC);
      sfx.push({ t: t0, kind: ['ambulance', 'policecar'].includes(p.kind) ? 'siren' : 'engine', dur: p.drive.arrive - t0, pan: -0.7 * dir, pan2: clamp((stageX(p.x) - 960) / 1400, -0.6, 0.6), big: !['car', 'taxi', 'policecar', 'racecar', 'suv'].includes(p.kind) });
      if (honk) sfx.push({ t: p.drive.arrive + 0.1, kind: honk, big: !['car', 'taxi', 'policecar', 'racecar', 'suv'].includes(p.kind) });
      // 公車停下來：氣壓煞車「噗嘶」
      if (['bus', 'schoolbus'].includes(p.kind)) sfx.push({ t: Math.max(0, p.drive.arrive - 0.25), kind: 'bus-brake', pan: clamp((stageX(p.x) - 960) / 1400, -0.6, 0.6) });
    }
    if (p.drive.leave !== null) sfx.push({ t: p.drive.leave, kind: ['ambulance', 'policecar'].includes(p.kind) ? 'siren' : 'engine', dur: DRIVE_SEC, pan: clamp((stageX(p.x) - 960) / 1400, -0.6, 0.6), pan2: 0.7 * dir, big: !['car', 'taxi', 'policecar', 'racecar', 'suv'].includes(p.kind), leaving: true });
  }
  for (const e of script.effects) if (e.kind === 'impact') sfx.push({ t: e.t, kind: 'hit' });
  // 特效的音效：問號、閃亮、愛心、彩帶；劇本自己寫的驚嘆號也「啵」一聲（驚訝動作自動加的已經有了）
  const FX_SOUND = { question: 'question', sparkle: 'sparkle', hearts: 'hearts', confetti: 'confetti', lightning: 'thunder', fireworks: 'firework', clap: 'clap' };
  for (const e of effects) {
    if (FX_SOUND[e.kind]) sfx.push({ t: e.t, kind: FX_SOUND[e.kind] });
    else if (e.kind === 'exclaim' && !e.auto) sfx.push({ t: e.t, kind: 'pop' });
  }
  for (const c of script.captions) sfx.push({ t: c.t, kind: 'caption' });

  // 台詞提到別的角色（例如「哇，是雷龍！」）：說這句話的時候，鏡頭把說話的人和被提到的角色完整拍進來（mentions）
  const mentions = [];
  for (const a of script.actions) {
    if (a.do !== 'talk' || typeof a.text !== 'string') continue;
    const hit = chars.filter((c) => c.id !== a.who && String(c.name ?? '').length >= 2 && a.text.includes(c.name))
      .sort((p, q) => q.name.length - p.name.length)[0];
    const on = (id) => { const x = placeAt(id, a.t + 0.2).x; return x > 0 && x < W; };
    if (hit && on(hit.id) && on(a.who)) mentions.push({ t0: a.t, t1: a.t + a.dur, who: a.who, on: hit.id });
  }

  // 球被人接回手上（或又被丟出去）時，之前還沒彈完的軌跡就結束，同一顆球不會畫成兩顆
  for (const p of projectiles) {
    const next = (propEvents[p.prop] ?? []).find((e) => e.t > p.t0 + 0.01 && e.t < p.t1 && (e.type === 'hold' || e.type === 'fly'));
    if (next) p.t1 = next.t;
  }
  const model = {
    script, byId, segs, start, projectiles, propEvents, propById, opened, gone, effects, rolls, hatOff, hats, builds, sfx,
    duration: script.duration, placeAt, propPlaceAt, mentions, rumbles, bananas,
  };
  // 運球聲：籃球每碰一次地「咚」一聲
  if (script.props.some((p) => p.kind === 'basketball')) {
    for (const c of chars) {
      if (c.kind !== 'person') continue;
      let last = null;
      for (let t = 0; t < script.duration; t += 0.02) {
        const d = charState(model, c.id, t).dribble;
        if (d && last !== null && d.phase < last) sfx.push({ t, kind: 'bounce', vol: 0.55, pan: panOf(d.x) });
        last = d ? d.phase : null;
      }
    }
  }
  sfx.sort((a, b) => a.t - b.t);
  return model;
}

/** 台詞至少要顯示幾秒才念得完 */
const readSecs = (text) => Math.min(4, 0.9 + 0.2 * [...String(text)].length);

/** 角色在 t 秒的完整狀態：位置、面向、姿勢、手上的道具、正在說的話 */
export function charState(model, id, t) {
  const ch = model.byId[id];
  const list = model.segs[id];
  const isPerson = ch.kind === 'person';
  const poseFn = isPerson ? personPose : animalPose;
  const idle = (time) => (isPerson ? idlePose(time) : animalPose('idle', 0, 0, { time, dist: 0, moving: false }));
  let { x, facing } = model.start[id];
  let cur = null, prev = null, dist = 0;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (t < s.t0) break;
    if (t < s.t1) { cur = s; prev = list[i - 1] ?? null; }
    else if (cur && cur.t1 <= t) cur = null;
    const u = s.move ? moveU(s, t) : 1;
    x = s.move ? lerp(s.x0, s.x1, u) : s.x1;
    facing = s.facing;
    dist = s.dist0 + (s.move ? Math.abs(x - s.x0) : 0);
  }
  // 講電話中間插的說話：和前後講電話的段落當成同一段（動作時間接著算，手不會重新舉一次，3D 動畫不跳）；對話框照說話那段的時間
  const say = cur;
  if (cur?.act === 'phone') {
    let a = list.indexOf(cur), b = a;
    while (a > 0 && list[a - 1].act === 'phone' && list[a - 1].t1 >= list[a].t0 - 0.05) a--;
    while (b < list.length - 1 && list[b + 1].act === 'phone' && list[b + 1].t0 <= list[b].t1 + 0.05) b++;
    if (a !== b) { cur = { ...cur, t0: list[a].t0, t1: list[b].t1 }; prev = list[a - 1] ?? null; }
  }
  let pose;
  const ci = say ? list.indexOf(say) : -1;
  // 坐著接其他動作：下一段也坐著時，坐下這段結尾不站起來
  const sitNext = (s, k) => s.act === 'sit' && list[k + 1] && list[k + 1].t0 <= s.t1 + 0.05 && seatedFrom(list, k + 1);
  const seat = cur && isPerson && SEATED_OK.has(cur.act) ? seatedFrom(list, ci) : null;
  const hk = (k) => holdKind(model, id, k);
  if (cur) {
    const tau = t - cur.t0, u = cur.act === 'sit' && sitNext(cur, ci) ? Math.min(0.9, seg(t, cur.t0, cur.t1)) : seg(t, cur.t0, cur.t1);
    pose = poseFn(cur.act, tau, u, { time: t, dist, moving: cur.move, big: hk(t), pushLow: !!cur.pushLow, beat: cur.beatPh ?? null, pass: cur.pass ?? null, reb: cur.act === 'rebound' && cur.tc !== undefined ? t - cur.tc : null, rebLose: !!cur.rebLose, blk: cur.act === 'block' && cur.tc !== undefined ? t - cur.tc : null, rolled: !!cur.rolled, stl: cur.act === 'steal' && cur.tc !== undefined ? t - cur.tc : null, lay: cur.tr !== undefined && (cur.act === 'layup' || cur.act === 'layupRun' || cur.act === 'dunk') ? t - cur.tr : null, layMiss: !!cur.layMiss, dunk: cur.dunk ? { up: DUNK.up, hang: DUNK.hang, down: DUNK.down, peak: cur.peak, hangY: cur.hangY } : null, watch: !!cur.watch, stlMode: cur.stlMode ?? null });
    if (seat) {
      // 坐著做動作：下半身維持坐姿，上半身做原本的動作
      const sp = poseFn('sit', 1, 0.5, { time: t, dist, moving: false });
      pose = { ...pose, legF: sp.legF, legB: sp.legB, bodyY: sp.bodyY + Math.min(0, (pose.bodyY ?? 0)) * 0, sitK: sp.sitK, lean: (pose.lean ?? 0) * 0.6 };
    }
    // 坐在椅子、沙發、長椅上：屁股在椅面的高度（rig.js 依 seatH 放骨盆）
    const on = cur.act === 'sit' ? cur : seat;
    if (on?.seat) {
      const S0 = SEATS[model.script.props.find((q) => q.id === on.seat)?.kind] ?? {};
      pose = { ...pose, seatH: (S0.h ?? SEAT_H) * CHAR_SCALE };
      // 坐在地上（沙灘墊）：膝蓋不彎，腿往前伸直，上身微微往後仰
      if (S0.ground) pose = { ...pose, floor: 1 };
    }
    // 剛開始的 0.18 秒從前一個姿勢（或站姿）過渡
    if (tau < BLEND) {
      const before = prev && prev.t1 > cur.t0 - 0.05
        ? poseFn(prev.act, prev.t1 - prev.t0, prev.act === 'sit' && seat ? 0.9 : 1, { time: cur.t0, dist, moving: false })
        : idle(cur.t0);
      pose = blendPose(before, pose, EZ.io(tau / BLEND));
    }
    // 坐在地上（沙灘墊）：膝蓋不彎，腿往前伸直，上身微微往後仰（過渡之後再改，前一段的坐姿也一樣伸直）
    if (on?.seat && SEATS[model.script.props.find((q) => q.id === on.seat)?.kind]?.ground) {
      const k = 0.08, sk = pose.sitK ?? 0;
      pose = { ...pose, floor: 1, legF: [pose.legF?.[0] ?? 0, (pose.legF?.[1] ?? 0) * k], legB: [pose.legB?.[0] ?? 0, (pose.legB?.[1] ?? 0) * k], lean: (pose.lean ?? 0) - 0.08 * sk };
      // 單純坐著休息：雙手撐在身後的墊子上
      if (cur.act === 'sit') pose = { ...pose, armF: [lerp(pose.armF?.[0] ?? 0, -0.55, sk), lerp(pose.armF?.[1] ?? 0, 0.15, sk)], armB: [lerp(pose.armB?.[0] ?? 0, -0.7, sk), lerp(pose.armB?.[1] ?? 0, 0.15, sk)] };
    }
  } else {
    pose = idle(t);
    const last = list.filter((s) => s.t1 <= t).pop();
    if (last && t - last.t1 < BLEND) {
      const end = poseFn(last.act, last.t1 - last.t0, 1, { time: last.t1, dist, moving: false });
      pose = blendPose(end, pose, EZ.io((t - last.t1) / BLEND));
    }
  }
  // ---- 動畫原理：轉身過場、起步預備、停步慣性 ----
  pose = { ...pose, sq: pose.sq ?? 1 };
  // 轉身：面向改變後 0.18 秒內，身體先壓扁再翻過來（sx 從 -1 經過 0 到 1），不再瞬間翻面
  let fPrev = model.start[id].facing, turnAt = -Infinity;
  for (const s of list) { if (s.t0 > t) break; if (s.facing !== fPrev) turnAt = s.t0; fPrev = s.facing; }
  if (t - turnAt < TURN) {
    const v = lerp(-1, 1, EZ.io((t - turnAt) / TURN));
    pose.sx = (pose.sx ?? 1) * (Math.abs(v) < 0.3 ? Math.sign(v || 1) * 0.3 : v);
  }
  // 起步預備：移動的前 0.16 秒，身體先往後一縮、蹲低一點
  if (cur && cur.move && t - cur.t0 < 0.16) {
    const k = Math.sin(Math.PI * (t - cur.t0) / 0.16);
    if (isPerson) pose.lean = (pose.lean ?? 0) - 0.14 * k; else pose.tilt = (pose.tilt ?? 0) - 0.08 * k;
    pose.sq *= 1 - 0.05 * k;
  }
  // 停步慣性：剛停下的 0.35 秒，身體往前晃一下再站穩，速度越快晃越多
  const stop = cur && cur.move ? null : list.filter((s) => s.move && s.t1 <= t).pop();
  if (stop && t - stop.t1 < 0.35) {
    const k = (t - stop.t1) / 0.35, speed = clamp(Math.abs(stop.x1 - stop.x0) / Math.max(0.2, stop.t1 - stop.t0) / 500, 0.3, 1.5);
    const sway = Math.sin(Math.PI * k) * (1 - k) * speed;
    if (isPerson) pose.lean = (pose.lean ?? 0) + 0.2 * sway; else pose.tilt = (pose.tilt ?? 0) + 0.12 * sway;
  }
  // 被打中：往後仰一下
  let catchK = 0, catchArms = null, trapK = 0;
  for (const o of list.overlays ?? []) {
    if (t >= o.t0 && t < o.t1) {
      const k = Math.sin(seg(t, o.t0, o.t1) * Math.PI);
      // 接飛盤：前手往前上方伸出去接住
      // 傳球：接球前先轉向傳球的人（站著的時候）
      if (o.face && !cur?.move) facing = o.face;
      // 接球（o.hands：two 雙手接胸前傳球、one 單手接飛盤）：對方一出手就轉向他、眼睛跟著球，手先舉到胸前準備；
      // 球快到時手伸出去，手掌剛好在球到的位置（2D 用反向運動算）；接到後順勢往身體收、膝蓋微彎緩衝，拿一下再放下
      if (o.catch && o.hands) {
        const S = sizeK(ch) * CHAR_SCALE, tc = o.tc;
        const ready = EZ.io(seg(t, o.t0, o.t0 + 0.25)), reach = EZ.io(seg(t, tc - 0.22, tc)), give = EZ.io(seg(t, tc, tc + 0.22)), lower = EZ.io(seg(t, tc + 0.45, o.t1));
        const two = o.hands === 'two', base = { F: pose.armF ?? [0.2, 0.3], B: pose.armB ?? [0.2, 0.3] };
        const rd = two ? [0.7, 1.35] : [1.45, 0.9], gv = two ? [1.0, 1.55] : [0.9, 1.4];
        const ik = isPerson ? reachArmF({ ...pose, bodyY: (pose.bodyY ?? 0) - 3 }, (o.bx - x) * facing / S - 8, (GROUND - o.by) / S) : rd;
        const mix = (b, off) => { let a = [lerp(b[0], rd[0] + off, ready), lerp(b[1], rd[1], ready)]; a = [lerp(a[0], ik[0] + off, reach), lerp(a[1], ik[1], reach)]; a = [lerp(a[0], gv[0] + off, give), lerp(a[1], gv[1], give)]; return [lerp(a[0], b[0], lower), lerp(a[1], b[1], lower)]; };
        const armF = mix(base.F, 0), armB = two ? mix(base.B, -0.08) : base.B;
        const w = ready * (1 - lower), soft = give * (1 - lower);
        // 眼睛跟著球：球在頭上面就抬頭、在下面就低頭
        const pp = o.proj, u = seg(t, pp.t0, pp.t1), by = pp.bounce ? (u < 0.62 ? lerp(pp.y0, BALL_FLOOR, (u / 0.62) ** 1.3) : lerp(BALL_FLOOR, pp.y1, 1 - (1 - (u - 0.62) / 0.38) ** 2)) : lerp(pp.y0, pp.y1, u) - Math.sin(u * Math.PI) * (pp.arc ?? 0);
        const headY = GROUND - 250 * S, look = clamp(Math.atan2(headY - by, Math.max(40, Math.abs(lerp(pp.x0, pp.x1, u) - x))), -0.6, 0.8) * (1 - seg(t, tc, tc + 0.3));
        catchK = Math.max(catchK, w); catchArms = { two, F: armF, B: armB, w, look: look * w };
        if (isPerson) pose = { ...pose, armF, armB, head: (pose.head ?? 0) - 0.3 * look * w, bodyY: (pose.bodyY ?? 0) - 3 * w - 6 * soft, lean: (pose.lean ?? 0) - 0.07 * soft, expr: t < tc ? 'focus' : 'happy' };
        continue;
      }
      // 被卡位：在卡位的人後面、面向籃框，身體往前靠推他，手往前上方伸想繞過去、抬頭看球
      if (o.boxed) {
        if (!cur?.move) facing = o.face;
        const k1 = EZ.io(seg(t, o.t0, o.t0 + 0.3)) * (1 - EZ.io(seg(t, o.t1 - 0.3, o.t1)));
        if (isPerson) {
          pose = { ...pose, ...blendPose(pose, boxedPose(t), k1) };
          x += facing * 4 * sizeK(ch) * CHAR_SCALE * k1 * Math.sin(t * 4.2 + 1.2);
          // 3D：待機的手肘本來就彎，往回扳直一點（雙手往前推，不像握拳舉在臉前）
          catchArms = { two: true, F: pose.armF, B: pose.armB, w: k1, look: 0, straight: 0.6 * k1, straightB: 0.4 * k1 };
        }
        continue;
      }
      // 球被抄走：（截傳球時先把手舉到胸前準備接）球被撥掉、截走的一瞬間手往前一撈撲空、上身往後縮、低頭看球，張嘴嚇一跳，再慢慢放下
      if (o.stolen) {
        if (o.face && !cur?.move) facing = o.face;
        const ready = o.ready ? EZ.io(seg(t, o.t0, o.t0 + 0.25)) * (1 - EZ.io(seg(t, o.tc, o.tc + 0.2))) : 0;
        const k1 = EZ.o(seg(t, o.tc, o.tc + 0.2)) * (1 - EZ.io(seg(t, o.t1 - 0.4, o.t1)));
        if (isPerson) {
          const mix = (b, r, q) => [lerp(lerp(b?.[0] ?? 0.2, r[0], ready), q[0], k1), lerp(lerp(b?.[1] ?? 0.2, r[1], ready), q[1], k1)];
          x -= facing * 14 * sizeK(ch) * CHAR_SCALE * k1;
          pose = { ...pose, armF: mix(pose.armF, [0.7, 1.35], [0.95, 0.35]), armB: mix(pose.armB, [0.62, 1.35], [0.5, 0.55]), lean: (pose.lean ?? 0) - 0.18 * k1, head: (pose.head ?? 0) + 0.3 * k1,
            ...(t >= o.tc ? { expr: 'wow', mouth: 0.7 * k1 } : { expr: 'focus' }) };
          catchArms = { two: true, F: pose.armF, B: pose.armB, w: Math.max(ready, k1), look: 0 };
        }
        continue;
      }
      // 停足球：眼睛盯著滾過來的球，球到的時候前腳往前抬一點、腳底朝球把球踩停
      if (o.catch && o.trap) {
        const kk = Math.sin(seg(t, o.tc - 0.25, o.tc + 0.3) * Math.PI), watch = EZ.io(seg(t, o.t0, o.t0 + 0.2)) * (1 - seg(t, o.tc, o.t1));
        trapK = Math.max(trapK, kk);
        if (isPerson) pose = { ...pose, legF: [lerp(pose.legF?.[0] ?? 0, 0.5, kk), lerp(pose.legF?.[1] ?? 0, 0.35, kk)], lean: (pose.lean ?? 0) + 0.06 * kk + 0.06 * watch, head: (pose.head ?? 0) + 0.3 * watch, expr: 'focus' };
        continue;
      }
      if (o.catch) { catchK = Math.max(catchK, k); if (isPerson) pose = { ...pose, armF: [lerp(pose.armF?.[0] ?? 0.2, 1.9, k), lerp(pose.armF?.[1] ?? 0.2, 0.15, k)], expr: 'happy' }; continue; }
      if (isPerson) { pose = { ...pose, lean: (pose.lean ?? 0) - (o.big ? 0.6 : 0.35) * k * (o.from === facing ? -1 : 1), expr: 'wow', mouth: 0.8 }; }
      else pose = { ...pose, tilt: (pose.tilt ?? 0) - 0.3 * k, expr: 'wow' };
    }
  }
  let rebLift = 0, dunk3d = null;
  // 搶籃板：跳起來時雙手對準彈過來的球（2D 反向運動，在最高點剛好抓到），3D 照同樣的角度擺手；卡位時抬頭盯著籃框
  if (isPerson && cur?.act === 'rebound' && cur.tc !== undefined) {
    const d = t - cur.tc;
    if (!cur.rebLose && cur.bx !== undefined) {
      const S = sizeK(ch) * CHAR_SCALE, r = EZ.io(seg(d, -0.26, -0.02)) * (1 - EZ.io(seg(d, 0.02, 0.28)));
      if (r > 0) {
        const ik = reachArmF(pose, (cur.bx - x) * facing / S - 4, (GROUND - cur.by) / S);
        pose = { ...pose, armF: [lerp(pose.armF[0], ik[0], r), lerp(pose.armF[1], ik[1], r)], armB: [lerp(pose.armB[0], ik[0] - 0.1, r), lerp(pose.armB[1], ik[1], r)] };
      }
    }
    // 3D：手舉高時上臂再多轉一點、手肘扳直（待機姿勢的手肘本來就彎），手才會伸直到頭頂上
    const cap = (a) => [Math.min(2.95, a[0] + 0.25 * clamp((a[0] - 1.6) / 1.2)), a[1]];
    catchArms = { two: true, F: cap(pose.armF), B: cap(pose.armB), w: 1, look: 0, straight: 0.75 * clamp((pose.armF[0] - 1.6) / 1.2) };
    // 3D 動畫風：跳躍片段跳得比 2D 低，抓球那一下整個人再往上抬，手才碰得到球
    rebLift = 50 * Math.sin(seg(d, -0.3, 0.36) * Math.PI);
  }
  // 蓋火鍋：跳起來時前手對準剛出手的球（最高點拍到），之後手腕往下壓把球拍掉（rig.js）；3D 照同樣的角度擺手
  if (isPerson && cur?.act === 'block' && cur.tc !== undefined) {
    const d = t - cur.tc, S = sizeK(ch) * CHAR_SCALE, r = EZ.io(seg(d, -0.24, -0.02)) * (1 - EZ.o(seg(d, 0, 0.1)));
    if (r > 0) {
      const ik = reachArmF(pose, (cur.bx - x) * facing / S - 6, (GROUND - cur.by) / S);
      pose = { ...pose, armF: [lerp(pose.armF[0], ik[0], r), lerp(pose.armF[1], ik[1], r)] };
    }
    const up = (a) => clamp((a[0] - 1.6) / 1.2), cap = (a) => [Math.min(2.95, a[0] + 0.25 * up(a)), a[1]];
    catchArms = { two: true, F: cap(pose.armF), B: cap(pose.armB), w: 1, look: 0, straight: 0.75 * up(pose.armF), straightB: 0.75 * up(pose.armB) };
    rebLift = 45 * Math.sin(seg(d, -0.28, 0.38) * Math.PI);
  }
  let crouch3d = null;
  // 抄截運球：前手對準剛彈起來的球往下撥（2D 反向運動），接著雙手對準彈過來的球撿起來；3D 照同樣的角度擺手
  if (isPerson && cur?.act === 'steal' && cur.tc !== undefined) {
    const d = t - cur.tc, S = sizeK(ch) * CHAR_SCALE;
    if (cur.stlMode === 'poke') {
      // 撥球時前腳往前跨一步（身體跟著往前），撥到後馬上退回來，蹲著把彈回來的球撿起來
      x += facing * STL.step * S * EZ.o(seg(d, -0.14, 0.04)) * (1 - EZ.io(seg(d, 0.06, 0.4)));
      const r = EZ.io(seg(d, -0.2, -0.02)) * (1 - EZ.io(seg(d, 0.03, 0.2))), g = EZ.io(seg(d, 0.12, cur.tg - cur.tc)) * (1 - EZ.io(seg(d, cur.tg - cur.tc + 0.05, cur.tg - cur.tc + 0.4)));
      if (r > 0) { const ik = reachArmF(pose, (cur.bx - x) * facing / S - 4, (GROUND - cur.by) / S); pose = { ...pose, armF: [lerp(pose.armF[0], ik[0], r), lerp(pose.armF[1], ik[1], r)] }; }
      if (g > 0) {
        const ik = reachArmF(pose, (cur.gx - x) * facing / S - 6, (GROUND - cur.gy) / S);
        pose = { ...pose, armF: [lerp(pose.armF[0], ik[0], g), lerp(pose.armF[1], ik[1], g)], armB: [lerp(pose.armB[0], ik[0] - 0.08, g), lerp(pose.armB[1], ik[1], g)] };
      }
    }
    if (!catchArms) catchArms = { two: true, F: pose.armF, B: pose.armB, w: 1, look: 0 };
    // 3D：蹲的深度照 2D 的身體高度（和待機動畫按比例混合），上身照 2D 往前傾
    crouch3d = { mix: clamp(1 + (pose.bodyY ?? 0) / 50, 0.35, 1), lean: ((pose.lean ?? 0) - 0.12) * 0.7 };
  }
  // 上籃：3D 的手照 2D 的角度（投籃的手舉高時手肘扳直）
  if (isPerson && (cur?.act === 'layup' || cur?.act === 'layupRun' || cur?.act === 'dunk') && cur.tr !== undefined) {
    // 灌籃：前手對準籃框正上方把球砸進去，接著雙手抓住籃框前緣（2D 反向運動）；3D 的身體高度、抓框的手照模型自己的手長另外算（three3d.js 的 dunkBody）
    if (cur.act === 'dunk') {
      const d = t - cur.tr, S = sizeK(ch) * CHAR_SCALE, aim = (gx, gy) => reachArmF(pose, (gx - x) * facing / S - 4, (GROUND - gy) / S), to = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
      x -= facing * DUNK.back * S * EZ.io(seg(d, 0.05, 0.24)) * (1 - EZ.io(seg(d, DUNK.hang, DUNK.hang + DUNK.down))); // 掛著時身體往後一點，臉不會貼在籃框上
      const off = 1 - EZ.io(seg(d, DUNK.hang - 0.02, DUNK.hang + 0.1)), q = EZ.i(seg(d, -0.1, 0)) * off, g = EZ.o(seg(d, 0, 0.08)), gb = EZ.o(seg(d, 0.04, 0.16)) * off;
      if (q > 0) pose = { ...pose, armF: to(pose.armF, aim(lerp(cur.sx, cur.gx, g), lerp(cur.sy, cur.gy, g)), q) };
      if (gb > 0) pose = { ...pose, armB: to(pose.armB, aim(cur.gx, cur.gy), gb) };
      const v = 1 - seg(d, -DUNK.up, 0);
      dunk3d = { rise: 1 - v * v, fall: seg(d, DUNK.hang, DUNK.hang + DUNK.down) ** 2, sag: EZ.io(seg(d, 0.05, 0.24)), q, g, gb, sx: cur.sx, sy: cur.sy, gx: cur.gx, gy: cur.gy };
      crouch3d = { mix: clamp(1 + Math.min(0, pose.bodyY ?? 0) / 45, 0.3, 1), lean: -(pose.lean ?? 0) * 0.8 };
    }
    const up = (a) => clamp((a[0] - 1.6) / 1.2);
    catchArms = { two: true, F: pose.armF, B: pose.armB, w: 1, look: 0, straight: 0.75 * up(pose.armF), straightB: 0.5 * up(pose.armB) };
  }
  // 抄截前的防守：面向運球的人、壓低，前手放低伸向球、後手張開；截傳球前盯著傳球的人
  if (isPerson && cur?.act === 'guard' && cur.stl !== undefined) pose = { ...pose, armF: [0.95, 0.3], armB: [1.5, 0.5], lean: 0.2, bodyY: (pose.bodyY ?? 0) - 4, expr: 'focus' };
  // 蓋火鍋前的防守：面向投籃的人，一手舉高擋在他前面、另一手放低，抬頭看球
  if (isPerson && cur?.act === 'guard' && cur.blk !== undefined) pose = { ...pose, head: -0.15, armF: [2.55, 0.3], armB: [1.0, 0.45], lean: 0.1, expr: 'focus' };
  if (isPerson && cur?.act === 'guard' && cur.reb !== undefined) pose = { ...pose, head: -0.4, armF: [1.75, 1.15], armB: [1.95, 1.0], lean: 0.12, expr: 'focus' };
  // 無球跑位：舉手要球（3D 手照 2D 的角度，舉高的手扳直）；準備搶籃板時雙手舉在肩膀兩側
  if (isPerson && cur?.act === 'getopen') catchArms = { two: true, F: pose.armF, B: pose.armB, w: 1, look: 0, straight: 0.7 * clamp((pose.armF[0] - 1.6) / 1.2), straightB: 0.3 };
  if (isPerson && cur?.act === 'winded') {
    // 3D 的上身前傾是負值（往前彎腰），雙手自然垂到膝蓋前
    crouch3d = { mix: clamp(1 + (pose.bodyY ?? 0) / 30, 0.4, 1), lean: -(pose.lean ?? 0) * 0.85 };
  }
  // 卡位：屁股一下一下往後頂（對方往前推時身體被推回來一點）；3D 蹲的深度、上身前傾照 2D
  if (isPerson && cur?.act === 'boxout') {
    const S = sizeK(ch) * CHAR_SCALE, set = EZ.io(seg(t, cur.t0, cur.t0 + 0.35));
    x -= facing * 4 * S * set * Math.sin(t * 4.2);
    crouch3d = { mix: clamp(1 + (pose.bodyY ?? 0) / 50, 0.35, 1), lean: ((pose.lean ?? 0) - 0.1) * 0.7 };
  }
  // 手上的道具
  let hold = null;
  for (const [pid, evs] of Object.entries(model.propEvents)) {
    let holder = model.propById[pid].holder;
    for (const e of evs) { if (t < e.t) break; if (e.type === 'hold') holder = e.who; if (['land', 'drop', 'gone', 'fly', 'push'].includes(e.type)) holder = null; }
    if (holder === id) {
      const k = propScale(model, pid, t);
      hold = { id: pid, kind: model.propById[pid].kind, color: model.propById[pid].color, eatK: eatProgress(model, pid, id, t), scale: k, lift: k > 1.8 };
      break;
    }
  }
  // 防守的人被運球過人：對方換手時以為球往原本那邊去，伸手、往前撲（重心被晃開），
  // 對方從旁邊切過去之後轉身看他，嚇一跳
  let guard = null;
  if (cur?.act === 'guard' && cur.target && model.segs[cur.target]) {
    const ts = model.segs[cur.target], cr = ts.find((q) => q.beat === id && q.beatPh === 'cross');
    if (cr) {
      const bite = EZ.o(seg(t, cr.t0 - 0.05, cr.t0 + 0.15)) * (1 - EZ.io(seg(t, cr.t1 + 0.1, cr.t1 + 0.55)));
      const ox = model.placeAt(cur.target, t).x, side = Math.sign(model.placeAt(cur.target, cur.t0).x - x) || facing;
      const passed = (ox - x) * side < -30 * CHAR_SCALE;
      const turn = passed ? EZ.io(seg(t, ts.find((q) => q.beat === id && q.beatPh === 'burst')?.t0 ?? cr.t1, (ts.find((q) => q.beat === id && q.beatPh === 'burst')?.t0 ?? cr.t1) + 0.5)) : 0;
      x += side * 14 * CHAR_SCALE * bite;
      if (passed) facing = -side;
      pose = { ...pose, armF: [lerp(pose.armF[0], 0.95, bite), lerp(pose.armF[1], 0.05, bite)], lean: (pose.lean ?? 0) + 0.22 * bite,
        legF: [lerp(pose.legF[0], 0.75, bite), lerp(pose.legF[1], 0.5, bite)] };
      if (passed) pose = { ...pose, lean: lerp(pose.lean, -0.05, turn), bodyY: lerp(pose.bodyY ?? 0, -6, turn), armF: [lerp(pose.armF[0], 0.6, turn), 0.4], armB: [lerp(pose.armB[0], 0.7, turn), 0.4], expr: 'surprised' };
      guard = { bite, passed };
    }
  }
  // 被擋拆：轉身要追持球的人，往前衝一步撞到擋拆的人，被彈回來、手往兩邊張開、嚇一跳
  for (const o of list.overlays ?? []) {
    if (!o.screened || t < o.t0 || t >= o.t1 || !isPerson) continue;
    const S = sizeK(ch) * CHAR_SCALE, a1 = EZ.o(seg(t, o.t0, o.tc)), b1 = EZ.o(seg(t, o.tc, o.tc + 0.22)), c1 = EZ.io(seg(t, o.tc + 0.35, o.t1));
    x += o.dir * S * (14 * a1 - 26 * b1 + 12 * c1);
    facing = o.dir;
    const hit = b1 * (1 - c1);
    pose = { ...pose, lean: lerp(lerp(pose.lean ?? 0, 0.3, a1 * (1 - b1)), -0.18, hit), head: lerp(pose.head ?? 0, -0.1, hit),
      armF: [lerp(lerp(pose.armF[0], 1.2, a1), 1.9, hit), lerp(pose.armF[1], 0.35, Math.max(a1, hit))], armB: [lerp(pose.armB[0], 2.2, hit), lerp(pose.armB[1], 0.4, hit)],
      ...(t >= o.tc ? { expr: 'wow', mouth: 0.6 * (1 - c1) } : {}) };
    catchArms = { two: true, F: pose.armF, B: pose.armB, w: 1, look: 0 };
  }
  // 擋拆的人：撞到時身體晃一下；切入時、切完站著時前手舉高要球（3D 照同樣的手臂角度）
  if (isPerson && cur?.act === 'screen' && cur.tc !== undefined) {
    const k = Math.sin(seg(t, cur.tc - 0.02, cur.tc + 0.3) * Math.PI);
    pose = { ...pose, lean: (pose.lean ?? 0) - 0.1 * k };
    x -= facing * 5 * sizeK(ch) * CHAR_SCALE * k;
    catchArms = { two: true, F: pose.armF, B: pose.armB, w: 1, look: 0, straight: 0, straightB: 0 };
  }
  if (isPerson && (cur?.roll || cur?.rolled)) {
    const k = cur.roll ? EZ.io(seg(t, cur.t0 + 0.1, cur.t0 + 0.4)) : 1;
    pose = { ...pose, armF: [lerp(pose.armF[0], 2.75, k), lerp(pose.armF[1], 0.35, k)], head: lerp(pose.head ?? 0, -0.15, k), ...(cur.rolled ? { expr: 'happy', mouth: 0.5 + 0.2 * Math.sin(t * 6) } : {}) };
    catchArms = { two: false, F: pose.armF, B: pose.armB, w: k, look: 0, straight: 0.75 * k };
  }
  let swerve = null;
  // 運球：拿著籃球走、跑（或站著運球）時，球不在手上而是在身邊上下彈，前手跟著往下拍
  let dribble = null;
  if (hold?.kind === 'basketball' && isPerson && cur && (cur.act === 'dribble' || (cur.move && ['walk', 'run', 'chase', 'flee', 'sneak'].includes(cur.act)))) {
    const P = cur.P ?? (cur.fb ? FB.P : cur.move && ['run', 'chase', 'flee'].includes(cur.act) ? DRIBBLE.run : DRIBBLE.walk);
    const ph = cur.ph0 !== undefined ? cur.ph0 + (t - cur.t0) / P : t / P, v = ph % 1, k = sizeK(ch), { ball: up, hand: h } = dribbleCurve(v);
    // 運球過人：晃的時候運高一點，換手那一下壓得很低，切過去時球推在身體前面；
    // side：運球的手（1 右手、-1 左手，換手那一下球從右邊斜斜地拍到左邊），3D 用來決定哪隻手、球在身體哪一側
    const bp = cur.beatPh, cu = bp === 'cross' ? clamp(ph - DRIB_TOP) : 0;
    // 換手的高度從晃的時候（1.05）壓到最低（0.55），彈起來接到切過去的高度（0.85），前後接得上不會跳
    const amp = bp === 'hesi' ? 1.05 : bp === 'cross' ? (cu < 0.45 ? lerp(1.05, 0.55, cu / 0.45) : lerp(0.55, 0.85, (cu - 0.45) / 0.55)) : bp === 'burst' ? 0.85 : 1;
    const side = bp === 'cross' ? 1 - 2 * cu : bp === 'burst' ? -1 : 1, fx = cur.fb ? FB.fx : bp === 'cross' ? 40 : bp === 'burst' ? 44 : 34;
    const hand = 92 * CHAR_SCALE * k;
    dribble = { x: x + facing * fx * CHAR_SCALE * k, y: BALL_FLOOR - (hand - 30 * CHAR_SCALE * k) * up * amp, spin: -facing * v * 3, facing, phase: v, hand: h, still: !cur.move, side, amp, ...(bp ? { beat: bp } : {}) };
    // 手在頂端接球、壓著球往下推再放開（不是整隻手跟著球甩到地上）；推球時膝蓋跟著微微下沉
    // 手掌貼在球頂（2D 用反向運動算手臂角度，手肘在身體旁邊、前臂往前下方）
    const push = clamp((1 - h) / 0.3);
    pose = { ...pose, lean: Math.max(pose.lean ?? 0, cur.fb ? 0.3 : 0.12), bodyY: (pose.bodyY ?? 0) - 3 * push, ...(cur.fb ? { expr: 'focus' } : {}) };
    const reachY = BALL_FLOOR_UP + 62 * h * amp + BALL_R2D + 9;
    // 3D 電影風：換手時往旁邊跨一步，從對方身邊繞過去（不穿過對方），過了之後回到原本那一排
    if (bp === 'cross' || bp === 'burst') swerve = { k: bp === 'cross' ? EZ.io(seg(t, cur.t0, cur.t1)) : 1 - EZ.io(seg(t, lerp(cur.t0, cur.t1, 0.6), cur.t1)), from: cur.beat };
    // 2D 側面：換手時球彈起來之後由後手接，切過去又回到前手
    if (bp === 'cross' && cu > 0.5) { pose.armB = reachArmF(pose, fx - 12, reachY); pose.armF = [0.9, 0.7]; }
    else pose.armF = reachArmF(pose, fx - 2, reachY);
    hold = null;
  }
  // 盤球、花式：球在腳邊（由他控制，不畫在手上），腳點球、挑球、胸口停球
  let footBall = null, legKick = null;
  if (hold && ['soccer', 'ball'].includes(hold.kind) && isPerson && cur && (cur.act === 'dribble' || cur.act === 'trick')) {
    const k = sizeK(ch);
    if (cur.act === 'dribble') {
      const f = footDribble(x, facing, t, cur.t0), tap = f.v < 0.2 ? Math.sin(Math.PI * f.v / 0.2) : 0;
      footBall = { x: f.x, y: f.y, spin: facing * (dist + (f.x - x)) / (22 * CHAR_SCALE), facing };
      legKick = { hip: 0.55 * tap, knee: 0.15 * tap };
      if (tap > 0) pose = { ...pose, legF: [lerp(pose.legF?.[0] ?? 0, 0.6, tap), lerp(pose.legF?.[1] ?? 0, 0.15, tap)] };
    } else {
      const u = seg(t, cur.t0, cur.t1), b = trickAt(x, facing, u, k);
      if (u < TRICK_KICK) footBall = { x: b.x, y: b.y, spin: b.spin, facing };
      legKick = { hip: b.hip, knee: b.knee, lean: b.lean };
      pose = { ...pose, legF: [b.hip, b.knee], legB: [-0.1, 0.15], lean: b.lean, armF: [0.6 - b.lean, 0.3], armB: [0.6 - b.lean, 0.3], head: b.lean < -0.1 ? -0.3 : u < 0.4 ? -0.35 * Math.sin(Math.PI * u / 0.4) : 0.15, expr: 'focus' };
    }
    hold = null;
  }
  // 舉著大東西（例如巨型雪球）時，雙手一直撐在頭上
  if (hold?.lift && isPerson && !['throw', 'lift'].includes(cur?.act)) pose = { ...pose, armF: [2.95, 0.15], armB: [2.85, 0.2] };
  // 放風箏：風箏飛到天上（開始 1.1 秒從手上升上去，最後 0.8 秒收回手上），前手舉高拉著線、頭往上看；
  // 邊走邊放時風箏在後面跟著（手往後上方拉）。kite 給 renderer 畫天上的風箏和手到風箏的線
  let kite = null;
  if (cur?.act === 'flykite' && hold?.kind === 'kite' && isPerson) {
    const S = CHAR_SCALE * sizeK(ch), ph = cur.t0 * 3.7;
    const up = Math.min(EZ.o(clamp((t - cur.t0) / KITE.rise)), EZ.io(clamp((cur.t1 - t) / KITE.down)));
    const dir = cur.move && Math.abs(cur.x1 - cur.x0) > 20 ? -Math.sign(cur.x1 - cur.x0) : facing;
    const hx = x + facing * 30 * S, hy = GROUND - 190 * S;
    const sx = clamp(x + dir * KITE.dx * S + 30 * Math.sin(t * 1.3 + ph), MIN_X, MAX_X), sy = GROUND - KITE.dy * S + 24 * Math.sin(t * 1.9 + ph);
    kite = { id: hold.id, kind: 'kite', color: hold.color, x: lerp(hx, sx, up), y: lerp(hy, sy, up), tilt: (0.25 * Math.sin(t * 1.1 + ph) - dir * 0.15) * up, facing: dir, up };
    // 手往風箏的方向舉（線會往下垂，手比風箏的方向低一點），一下一下拉線
    const r = clamp((t - cur.t0) / 0.3) * clamp((cur.t1 - t) / 0.3);
    let ang = Math.atan2((kite.x - x) * facing, kite.y - (GROUND - 230 * S));
    if (ang < 0) ang += Math.PI * 2;
    const arm = clamp(ang - 0.2, 1.3, 3.7) + 0.1 * Math.sin(t * 5 + ph);
    kite.arm = arm * r;
    // 風箏在身後（邊走邊放）：改用後手往後上方拉線，前手不會越過臉
    const behind = arm > Math.PI + 0.1;
    pose = behind
      ? { ...pose, armB: [lerp(pose.armB?.[0] ?? 0.2, arm, r), lerp(pose.armB?.[1] ?? 0.2, 0.2, r)], kiteB: 1, head: (pose.head ?? 0) - 0.2 * up, expr: 'happy' }
      : { ...pose, armF: [lerp(pose.armF?.[0] ?? 0.2, arm, r), lerp(pose.armF?.[1] ?? 0.2, 0.2, r)], head: (pose.head ?? 0) - 0.3 * up, expr: 'happy' };
    hold = null;
  }
  let talking = say && (say.act === 'talk' || say.phoneTalk) && say.text ? { text: say.text, u: seg(t, say.t0, say.t1), t0: say.t0, t1: say.t1, target: say.target ?? null } : null;
  // 其他動作帶的台詞（邊跑邊喊、投籃時說話…）：動作開始時冒出對話框；動作太短時留到念得完（沒有在說話時）
  if (!talking) {
    for (const s of list) {
      if (s.t0 > t) break;
      if (!s.text || s.act === 'talk' || s.phoneTalk) continue;
      const t1 = s.t0 + Math.max(s.t1 - s.t0, readSecs(s.text));
      if (t < t1) talking = { text: s.text, u: seg(t, s.t0, t1), t0: s.t0, t1, target: s.target ?? null };
    }
  }
  // 盪鞦韆、溜滑梯時說的話
  if (!talking) for (const o of list.overlays ?? []) if (o.say && t >= o.t0 && t < Math.max(o.t1, o.t0 + readSecs(o.text))) talking = { text: o.text, u: seg(t, o.t0, Math.max(o.t1, o.t0 + readSecs(o.text))), t0: o.t0, t1: Math.max(o.t1, o.t0 + readSecs(o.text)), target: o.target };
  // 3D 動畫風用：動作開始後經過的秒數、動作長度、累計移動距離，以及前一個動作（交叉淡入）
  // 看報紙翻頁：手上的報紙跟著翻（3D 的報紙模型把右頁翻到左邊）
  if (hold && cur?.act === 'read' && pose?.pageFlip != null) hold = { ...hold, flip: pose.pageFlip };
  const anim = { tau: 0, dur: 1, dist, prevAct: null, prevTau: 0, prevDur: 1 };
  if (seat) {
    // 3D：坐著做的動作，骨架維持坐下的動畫
    // seatTau、seatLeft：坐著做的這個動作開始多久、還剩多久（3D 換成坐著說話的動畫時交叉淡入、淡出用）
    return { x, facing, pose, hold, talking, act: 'sit', ...anim, tau: t - seat.t0, dur: seat.t1 - seat.t0, seatedAct: cur.act, seatTau: t - cur.t0, seatLeft: cur.t1 - t, seat: seat.seat ?? null };
  }
  if (cur) {
    Object.assign(anim, { tau: t - cur.t0, dur: cur.t1 - cur.t0 });
    const before = prev && prev.t1 > cur.t0 - 0.05 ? prev : null;
    anim.prevAct = before ? before.act : 'idle';
    if (before) Object.assign(anim, { prevTau: before.t1 - before.t0, prevDur: before.t1 - before.t0, prevBeat: before.beatPh ?? null });
    if (cur.beatPh) anim.beatPh = cur.beatPh;
  } else {
    const last = list.filter((s) => s.t1 <= t).pop();
    if (last) Object.assign(anim, { tau: t - last.t1, dur: 1, prevAct: last.act, prevTau: last.t1 - last.t0, prevDur: last.t1 - last.t0 });
  }
  // 上車：揮手之後最後一小段踏上車（boardK 0 → 1：往車裡走、往上踏一階），renderer 依 boardK 把人移進車門
  let boardK = 0;
  if (cur?.board && cur.step) {
    boardK = clamp((t - (cur.t1 - cur.step)) / cur.step);
    if (boardK > 0) pose = { ...poseFn('walk', t - (cur.t1 - cur.step), boardK, { time: t, dist: dist + boardK * 80, moving: true }), expr: 'happy' };
  }
  // 游泳：身體轉成水平、浮在水面（海底場景浮在水中間）；開始和結束 0.35 秒慢慢趴下、站起來。
  // 海邊：先往後走進背景的海裡（back 0 → 1，WADE 秒），到了水裡才趴下游，游完再走回沙灘
  let swim = 0, swimUp = 0, back = 0;
  let act = cur?.act ?? 'idle';
  if (kite && cur.move) act = 'walk'; // 3D：邊走邊放風箏的腳步照走路
  if (cur?.act === 'swim' && isPerson) {
    const beach = model.script.scene === 'beach', edge = Math.min(t - cur.t0, cur.t1 - t);
    const wade = beach ? Math.min(WADE, (cur.t1 - cur.t0) * 0.3) : 0;
    back = beach ? EZ.io(clamp(edge / wade)) : 0;
    swim = clamp((edge - wade * 0.8) / 0.35);
    swimUp = swim * (SWIM_UP + (model.script.scene === 'sea' ? SEA_UP : 0));
    if (beach && swim === 0) {
      // 走進水裡、走回沙灘：照走路的樣子（步伐依時間前進）
      act = 'walk';
      pose = poseFn('walk', t - cur.t0, 0, { time: t, dist: dist + (t - cur.t0) * 160, moving: true });
      anim.dist = (anim.dist ?? dist) + (t - cur.t0) * 160;
    }
    pose = { ...pose, swim, rot: (Math.PI / 2) * swim };
  }
  // 衝浪：和游泳一樣，海邊先走進背景的海裡；到了水裡跳上衝浪板站著，隨著浪上下起伏、前後傾斜（surf 0 → 1）
  // 水上摩托車也一樣，到了水裡跨坐上車（ride = 'jetski'；座位高度 seatH，屁股坐在座位上）
  let surf = 0, surfUp = 0, surfTilt = 0, ride = null, banana = null;
  if (['surf', 'jetski', 'kayak', 'sup', 'bananaboat', 'tow', 'pedalboat'].includes(cur?.act) && isPerson) {
    const ped = cur.act === 'pedalboat', jet = cur.act === 'jetski', kayak = cur.act === 'kayak', sup = cur.act === 'sup', tow = cur.act === 'tow', ban = cur.act === 'bananaboat' || tow, P = ped ? PEDAL : jet ? JET : kayak ? KAYAK : sup ? SUP : ban ? BANANA : SURF;
    const beach = model.script.scene === 'beach', edge = Math.min(t - cur.t0, cur.t1 - t);
    const wade = beach ? Math.min(WADE, (cur.t1 - cur.t0) * 0.3) : 0;
    back = beach ? EZ.io(clamp(edge / wade)) : 0;
    surf = clamp((edge - wade * 0.8) / 0.3);
    if (beach && surf === 0) {
      act = 'walk';
      pose = poseFn('walk', t - cur.t0, 0, { time: t, dist: dist + (t - cur.t0) * 160, moving: true });
      anim.dist = (anim.dist ?? dist) + (t - cur.t0) * 160;
    } else {
      const ph = t * (jet ? 3.4 : ban ? 4.2 : 2.3) + cur.t0 * 3;
      surfUp = surf * (P.up + P.bob * Math.sin(ph));
      surfTilt = surf * P.tilt * Math.sin(ph + 1.1);
      ride = ped ? 'pedal' : jet ? 'jetski' : kayak ? 'kayak' : sup ? 'sup' : ban ? 'banana' : 'surf';
      // 跳上板子（坐上車）：剛上去時從站姿過渡到衝浪的蹲姿（坐姿）
      if (surf < 1) pose = blendPose(idle(t), pose, EZ.io(surf));
      // 香蕉船：坐到自己的位子上（整條船的位置 − 前面幾個位子），跟著船一起被拖著走
      const g = ban ? model.bananas?.[cur.boat] : null;
      if (g) {
        const bx = lerp(g.bx0, g.bx1, EZ.io(seg(t, g.t0, g.t1)));
        // 船長坐在前面快艇的駕駛座（直接出現，不從畫面外滑進來）
        if (tow) x = surf > 0 ? bx + g.dir * (TOW.nose * g.S + (TOW.rope + TOW.seat) * CHAR_SCALE) : x;
        else x = lerp(x, bx - g.dir * cur.boatSeat * BANANA.gap * CHAR_SCALE, EZ.io(surf));
        facing = g.dir;
        banana = { id: g.id, seat: cur.boatSeat, n: g.n, x: bx, dir: g.dir };
      }
      if (jet || kayak || ban || ped) pose = { ...pose, sitK: EZ.io(surf), seatH: P.seat * CHAR_SCALE * sizeK(ch) };
      if (tow && g) pose = { ...pose, sitK: 1, seatH: TOW.seatH * CHAR_SCALE };
      if (kayak) pose = { ...pose, floor: 1 }; // 3D：腿往前伸直（坐在船艙裡）
    }
  }
  // 盪鞦韆、溜滑梯：lift 腳（或屁股）離地多高、tilt 身體傾斜（往面向的方向低頭為正，繞屁股轉）；
  // rideK：3D 裡從自己那一排移到遊樂設施那一排（0 → 1）
  let lift = 0, tilt = 0, rideK = 0, play = null, reach3d = 0;
  if (cur?.ride) {
    const C = CHAR_SCALE, S = C * sizeK(ch), px = stageX(model.propById[cur.ride].x), tau = t - cur.t0, dur = cur.t1 - cur.t0, stand = idle(t);
    rideK = 1;
    if (cur.act === 'swing') {
      const s = swingState(tau, dur), q = (s.pump + 1) / 2;
      x = px + facing * s.x * C; lift = s.y * C * s.k; tilt = -s.a * s.k;
      play = { kind: 'swing', k: s.k, pump: s.pump, rope: { x: px, a: s.a, facing, scale: C } };
      // 往前盪時腿往前伸直、身體往後仰；往後盪時小腿往後收、身體往前
      pose = isPerson ? { ...blendPose(stand, { ...stand, legF: [1.42 + 0.12 * s.pump, lerp(1.75, 0.3, q)], legB: [1.34 + 0.12 * s.pump, lerp(1.85, 0.38, q)], armF: [0.4, 2.5], armB: [0.55, 2.35], lean: -0.2 * s.pump, head: 0.12 * s.pump, expr: 'happy', mouth: 0.5 }, s.k), expr: 'happy' } : { ...stand, sit: s.k, expr: 'happy' };
      if (isPerson) pose = { ...pose, sitK: s.k, seatH: HIP_UP * S };
    } else if (cur.act === 'pushswing') {
      // 推鞦韆：雙手舉在胸前等，盪回來時往前推直、身體跟著前傾，再收回來；第二下開始鞦韆盪得比較遠，往後退一點
      const s = pushState(cur.plan, t), r = s.ready * clamp(tau / 0.3), arm = [lerp(0.95, 1.42, s.k), lerp(1.35, 0.08, s.k)];
      x = clamp(px - facing * s.d * C, MIN_X, MAX_X);
      const walk = s.back ? poseFn('walk', tau, 0, { time: t, dist: 4000 - s.d * C, moving: true }) : stand;
      if (s.back) { act = 'walk'; anim.dist = 4000 - s.d * C; }
      if (isPerson) {
        pose = { ...walk, armF: [lerp(walk.armF[0], arm[0], r), lerp(walk.armF[1], arm[1], r)], armB: [lerp(walk.armB[0], arm[0] - 0.08, r), lerp(walk.armB[1], arm[1], r)], lean: 0.04 + 0.2 * s.k, legF: s.back ? walk.legF : [lerp(walk.legF[0], 0.42, s.k), lerp(walk.legF[1], 0.35, s.k)], legB: s.back ? walk.legB : [lerp(walk.legB[0], -0.38, s.k), lerp(walk.legB[1], 0.1, s.k)], expr: 'happy' };
        catchArms = { two: true, F: pose.armF, B: pose.armB };
        reach3d = facing * 30 * C * EZ.io(clamp(tau / 0.5)) * EZ.io(clamp((dur - tau) / 0.5)); // 3D 的人手比較短，站近一點才碰得到
      } else pose = { ...walk, headDown: 0, expr: 'happy' };
      play = null;
    } else if (cur.act === 'seesaw') {
      const a = seesawNow(model, cur.ride, t), s = seesawSeat(cur.side, a), k = EZ.io(clamp(tau / SEESAW.on)) * EZ.io(clamp((cur.t1 - t) / SEESAW.on));
      // q：座位高低（0 最低、1 最高）；低的時候膝蓋彎、腳踩地，高的時候腿垂下來
      const q = clamp((s.y - (SEESAW.h + 6)) / (2 * SEESAW.d * Math.sin(SEESAW.amp)) + 0.5);
      x = px + s.x * C; lift = s.y * C * k; tilt = a * facing * k;
      play = { kind: 'seesaw', k, q };
      pose = isPerson ? { ...blendPose(stand, { ...stand, legF: [lerp(1.85, 1.0, q), lerp(2.0, 0.75, q)], legB: [lerp(1.72, 0.85, q), lerp(2.05, 0.8, q)], armF: [0.85, 0.35], armB: [0.75, 0.4], lean: lerp(0.12, -0.02, q), head: -0.06, mouth: 0.3 + 0.5 * q }, k), expr: 'happy', sitK: k, seatH: HIP_UP * S } : { ...stand, sit: k, expr: 'happy' };
    } else if (cur.act === 'springer') {
      // 彈簧小馬：坐著握把手，往前低頭時身體往後仰、往後時身體往前，保持平衡
      const a = springNow(model, cur.ride, t), h = SPRINGER.seat - SPRINGER.base, k = EZ.io(clamp(tau / SPRINGER.on)) * EZ.io(clamp((dur - tau) / SPRINGER.on)), q = a / SPRINGER.amp;
      x = px + facing * (Math.sin(a) * h - 8) * C * k; lift = (SPRINGER.base + Math.cos(a) * h) * C * k; tilt = a * k;
      play = { kind: 'springer', k, q };
      pose = isPerson ? { ...blendPose(stand, { ...stand, legF: [1.05, 1.15], legB: [0.9, 1.2], armF: [1.0, 0.3], armB: [0.9, 0.35], lean: 0.1 - 0.16 * q, head: -0.05 + 0.08 * q, mouth: 0.45 + 0.25 * q }, k), expr: 'happy', sitK: k, seatH: HIP_UP * S } : { ...stand, sit: k, expr: 'happy' };
    } else if (cur.act === 'dome') {
      // 攀爬架：手腳輪流沿著弧形爬上去，在頂端轉身坐下揮手，再轉回去倒著爬下來
      const s = domeState(tau, dur, cur.two), P = domePhases(dur), side = cur.side;
      x = px + side * s.x * C; lift = s.y * C; tilt = s.a; facing = s.out ? side : -side;
      play = { kind: 'dome', phase: s.phase, k: s.k, rungs: s.rungs, step: s.phase === 'climb' ? 0 : 1 };
      if (s.phase === 'climb') {
        const w = Math.sin(s.rungs * Math.PI), near = Math.min(clamp(s.rungs / 0.4), EZ.io(clamp((6 - s.rungs) / 0.9))), g = { ...stand, legF: [0.5 + 0.5 * w, 0.8 + 0.6 * w], legB: [0.5 - 0.5 * w, 0.8 - 0.6 * w], lean: 0.1, head: -0.12, bodyY: 0 };
        if (isPerson) {
          // 手真的抓到橫桿：算出橫桿上的點在角色自己座標的位置，搆不到就蹲低、往前彎，剛好搆得到為止
          const sz = sizeK(ch), G = domeGrips(s, (cur.two ? 0.42 : 0.6) * Math.min(1, sz)), cs = Math.cos(tilt), sn = Math.sin(tilt);
          const loc = G.map(([gx, gy]) => { const u = (s.x - gx) / sz, v = (gy - s.y) / sz; return [u * cs - v * sn, u * sn + v * cs]; });
          // 兩個人同爬時用蹲的、不彎腰，頭才不會撞在一起
          const dh = cur.two ? 1.05 : 0.75, dk = cur.two ? 1.6 : 1.15, dl = cur.two ? 0.15 : 0.4, l0 = cur.two ? 0 : 0.1;
          const crouch = (q) => ({ ...g, legF: [g.legF[0] + dh * q, g.legF[1] + dk * q], legB: [g.legB[0] + dh * q, g.legB[1] + dk * q], lean: l0 + dl * q });
          const far = (q) => { const [a, b] = shoulderOf(crouch(q)); return Math.max(Math.hypot(loc[0][0] - a, loc[0][1] - b), Math.hypot(loc[1][0] - a + 14, loc[1][1] - b + 4)); };
          let lo = 0, hi = 1; if (far(0) <= 86) hi = 0; else for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (far(m) > 86) lo = m; else hi = m; }
          Object.assign(g, crouch(hi)); g.armF = reachArmF(g, ...loc[0]); g.armB = reachArmF(g, loc[1][0] + 14, loc[1][1] + 4);
          Object.assign(play, { crouch: hi, grip: near, grips: G.map(([gx, gy]) => [px + side * gx * C, gy * C]) });
        }
        play.step = 1 - near; play.slope = (Math.PI / 2 - s.th) * EZ.io(clamp((6 - s.rungs) / 0.9)); // 四腳動物順著弧形爬
        pose = isPerson ? { ...blendPose(stand, g, near), expr: 'happy' } : { ...poseFn('walk', tau, 0, { time: t, dist: lift, moving: true }), tilt: -0.5 * near, expr: 'happy' };
        act = isPerson ? 'climb' : 'walk';
        if (!isPerson) anim.dist = dist + lift;
        else if (s.down) Object.assign(anim, { tau: tau - P.down, dur: dur - P.down, prevAct: 'dome', prevTau: 9, prevDur: 9 });
      } else {
        const wv = clamp((tau - P.sit) / 0.4) * clamp((P.stand - tau) / 0.4), sw = Math.sin((tau - P.sit) * 2.6);
        pose = isPerson ? { ...blendPose(stand, { ...stand, legF: [1.25 + 0.08 * sw, 1.05 - 0.2 * sw], legB: [1.15 - 0.08 * sw, 1.1 + 0.2 * sw], armF: [lerp(0.6, 2.2, wv), 0.2 + 0.3 * Math.sin(tau * 9) * wv], armB: [-0.35, 0.2], lean: -0.05, mouth: 0.4 + 0.3 * wv }, s.k), expr: 'happy', sitK: s.k, seatH: HIP_UP * S } : { ...stand, sit: s.k, expr: 'happy' };
        pose.sx = Math.max(0.05, s.turn);
        play.wave = wv; play.sway = sw; play.tau = tau;
        Object.assign(anim, { tau: tau - P.up, dur: P.down - P.up, prevAct: isPerson ? 'climb' : 'walk', prevTau: 0, prevDur: 1 });
      }
    } else if (cur.act === 'sandbox') {
      // 沙坑：蹲在沙子上，兩隻手輪流堆沙；沙堆的高度由 sandNow 算
      const k = EZ.io(clamp(tau / 0.6)) * EZ.io(clamp((dur - tau) / 0.6)), u = tau < 0.6 ? tau * 0.2 : dur - tau < 0.6 ? 1 - (dur - tau) / 6 : 0.5;
      lift = SANDBOX.sand * C * k; play = { kind: 'sandbox', k, tau };
      pose = isPerson ? { ...poseFn('build', tau, u, { time: t, dist: 0, moving: false }), expr: 'happy', sitK: k, seatH: 10 * S, floor: 1 } : { ...stand, sit: k, expr: 'happy' };
    } else {
      const s = slideState(tau, dur), P = slidePhases(dur);
      x = px + facing * s.x * C; lift = s.y * C; tilt = s.a * s.k * (isPerson ? 1 : 0.8);
      play = { kind: 'slide', phase: s.phase, k: s.k, u: s.u, rungs: s.rungs ?? 0, step: s.step ?? 0, a: s.a };
      if (s.phase === 'climb') {
        // 爬梯子：手腳左右輪流往上
        const w = Math.sin(s.rungs * Math.PI), g = { ...stand, legF: [0.45 + 0.5 * w, 0.7 + 0.6 * w], legB: [0.45 - 0.5 * w, 0.7 - 0.6 * w], armF: [1.75 - 0.4 * w, 0.5], armB: [1.75 + 0.4 * w, 0.5], lean: 0.12, head: -0.12, bodyY: 0 };
        pose = isPerson ? { ...blendPose(g, stand, s.step), expr: 'happy' } : { ...poseFn('walk', tau, s.u, { time: t, dist: lift, moving: true }), tilt: -0.5 * (1 - s.step), expr: 'happy' };
        act = isPerson ? 'climb' : 'walk';
        if (!isPerson) { anim.dist = dist + lift; play.slope = Math.atan2(SLIDE.deck, SLIDE.top - SLIDE.foot) * (1 - s.step); }
      } else {
        const up = s.phase === 'go' ? Math.sin(Math.PI * clamp(s.u * 1.15)) : 0;
        const sat = { ...stand, legF: [1.5, 0.12], legB: [1.42, 0.18], armF: [lerp(0.75, 2.75, up), 0.35], armB: [lerp(0.5, 2.5, up), 0.35], lean: -0.14 - 0.7 * s.a, head: 0.08, expr: 'happy', mouth: 0.3 + 0.6 * up };
        pose = isPerson ? { ...blendPose(stand, sat, s.k), expr: 'happy', sitK: s.k, seatH: HIP_UP * S, floor: 1 } : { ...stand, sit: s.k, expr: 'happy' };
        play.arms = up;
        // 3D 的動作：坐下（溜下來時維持坐姿）→ 站起來
        if (s.phase === 'up') { act = 'idle'; Object.assign(anim, { tau: tau - P.go, dur: dur - P.go, prevAct: 'slide', prevTau: 9, prevDur: 9 }); }
        else Object.assign(anim, { tau: tau - P.climb, dur: P.go - P.climb, prevAct: isPerson ? 'climb' : 'walk', prevTau: 0, prevDur: 1 });
      }
    }
    if (!isPerson && act !== 'walk') act = 'idle';
  } else {
    if (cur?.rideIn) rideK = cur.rideBack ? 1 : EZ.io(clamp((seg(t, cur.t0, cur.t1) - 0.3) / 0.7));
    const off = list.filter((s) => s.ride && s.t1 <= t).pop();
    if (off && t - off.t1 < 0.7) rideK = Math.max(rideK, 1 - EZ.io((t - off.t1) / 0.7));
  }
  if (trapK > 0 && !legKick) legKick = { hip: 0.55 * trapK, knee: 0.3 * trapK };
  return { x, facing, pose, hold, kite, lift, tilt, rideK, play, reach3d, surf, surfUp, surfTilt, ride, banana, catchK, catchArms, rebLift, dunk3d, crouch3d, pass: cur?.pass ?? null, dribble, guard, swerve, footBall, legKick, swim, swimUp, back, talking, ...anim, act, seat: cur?.act === 'sit' ? cur.seat ?? null : null, gone: t >= (model.gone?.[id] ?? Infinity), boardK, boardOn: boardK > 0 ? cur.board : null };
}

/** 手上（或正要舉起）的東西大不大：舉大雪球、丟大雪球用雙手 */
function holdKind(model, id, t) {
  for (const [pid, evs] of Object.entries(model.propEvents)) {
    let holder = model.propById[pid].holder;
    for (const e of evs) { if (t < e.t) break; if (e.type === 'hold') holder = e.who; if (['land', 'drop', 'gone', 'push'].includes(e.type)) holder = null; }
    const next = evs.find((e) => e.t > t && e.t < t + 0.4 && e.type === 'hold' && e.who === id);
    const flew = model.projectiles.find((p) => p.prop === pid && p.from === id && t >= p.t0 - 1 && t < p.t0 + 0.6);
    if ((holder === id || next || flew) && propScale(model, pid, t) > 1.8) return true;
  }
  return false;
}

function eatProgress(model, pid, who, t) {
  const a = model.script.actions.find((a) => a.do === 'eat' && a.prop === pid && a.who === who && t >= a.t && t < a.t + a.dur);
  return a ? seg(t, a.t, a.t + a.dur) : 0;
}

/**
 * 交通工具開進場、開走（props 的 drive）：在 t 時的位置、車頭朝向、是否在開。
 * 進場：arrive 前 DRIVE_SEC 秒從畫面外開進來，減速停在 x；離場：leave 起加速開出畫面（往原本的方向繼續開）。
 * 車很長，畫面外的位置要比角色更外面，整台車才看不到。
 */
export function driveAt(p, t) {
  const d = p.drive, stop = stageX(p.x), dir = d.from === 'right' ? -1 : 1;
  const OFF = 1100, start = dir > 0 ? -OFF : W + OFF, end = dir > 0 ? W + OFF : -OFF;
  if (d.arrive !== null && t < d.arrive) {
    const u = clamp((t - (d.arrive - DRIVE_SEC)) / DRIVE_SEC);
    return { x: lerp(start, stop, EZ.o(u)), facing: dir, moving: u > 0 && u < 1, speed: u > 0 ? 3 * (1 - u) ** 2 : 0 };
  }
  if (d.leave !== null && t >= d.leave) {
    const u = clamp((t - d.leave) / DRIVE_SEC);
    return { x: lerp(stop, end, EZ.i(u)), facing: dir, moving: u < 1, speed: u < 1 ? 3 * u * u : 0 };
  }
  return { x: stop, facing: dir, moving: false, speed: 0 };
}

/**
 * 球彈跳：h0 是開始時離地多高（打到人時從那個高度掉下來；0 是剛落地）。
 * 每次彈起的高度是上一次的 45%，低於 6px 就改成在地上滾，滾 0.45 秒停下；水平一路往 dir 方向前進、越來越慢。
 */
function bounceOf(t0, x0, dir, h0, prop, k = 1) {
  const arcs = [];
  let tt = 0, h;
  if (h0 > 0) { const T = Math.sqrt((2 * h0) / GRAVITY); arcs.push({ kind: 'fall', t0: 0, t1: T, h: h0 }); tt = T; h = h0 * 0.4; } else h = 90 * CHAR_SCALE * 0.5;
  while (h >= 6) { const T = 2 * Math.sqrt((2 * h) / GRAVITY); arcs.push({ kind: 'hop', t0: tt, t1: tt + T, h }); tt += T; h *= 0.45; }
  arcs.push({ kind: 'roll', t0: tt, t1: tt + 0.45, h: 0 }); tt += 0.45;
  const dist = (h0 > 0 ? 160 : 260) * CHAR_SCALE * 0.6;
  return { prop, from: null, bounce: true, t0, t1: t0 + tt, x0, x1: clamp(x0 + dir * dist, -200, W + 200), facing: dir, k, arcs };
}

/** 落在地上的道具（沒人拿、沒在飛、沒消失） */
export function groundProps(model, t) {
  const out = [], inCart = [];
  for (const p of model.script.props) {
    // 購物車裡的東西：還沒被拿出來前畫在車子的籃子裡（等車子的位置算好再放）
    if (p.in && model.propById[p.in]?.kind === 'cart' && !(model.propEvents[p.id].length && t >= model.propEvents[p.id][0].t)) { inCart.push(p); continue; }
    let holder = p.holder, x = stageX(p.x), state = holder ? 'held' : 'ground', gap = null, pushT = 0, lane = null, x2d = null, d2 = PUSH_2D, face = null;
    for (const e of model.propEvents[p.id]) {
      if (t < e.t) break;
      if (e.type === 'hold') { holder = e.who; state = 'held'; lane = null; }
      if (e.type === 'push') { holder = e.who; state = 'push'; gap = e.gap ?? null; pushT = e.t; x2d = null; d2 = e.d2 ?? PUSH_2D; }
      if (e.type === 'fly') state = 'fly';
      if (e.type === 'land' || e.type === 'drop') { state = 'ground'; x = e.x; holder = null; lane = e.lane ?? null; x2d = e.x2d ?? null; face = e.facing ?? face; }
      if (e.type === 'gone') state = 'gone';
    }
    // 推車沒寫方向：還沒推之前，車頭就先朝著第一次要推的方向（把手朝著推的人），開始推時才不會突然翻面
    if (state === 'ground' && !face && !p.facing && p.kind in TALL_PUSH) face = model.propEvents[p.id].find((e) => e.type === 'push')?.dir ?? null;
    const scale = propScale(model, p.id, t);
    if (state === 'push') {
      // 滾雪球：在推的人腳前面，跟著滾動轉。推箱子、推車：貼在推的人手前面一起往前移（3D 裡慢慢移到推的人那一排）
      const st = charState(model, holder, t);
      if (gap !== null) { out.push({ ...p, wx: st.x + st.facing * gap, wx2d: st.x + st.facing * (gap + d2 * clamp((t - pushT) / 0.4)), ground: true, scale, pusher: holder, ...(p.kind in TALL_PUSH ? { facing: st.facing } : {}), laneK: clamp((t - pushT) / 0.4) }); continue; }
      const r = 20 * CHAR_SCALE * scale;
      out.push({ ...p, wx: st.x + st.facing * (reach(model.byId[holder]) + r), ground: true, scale, spin: (t * 3) * st.facing, pusher: holder });
    } else if (state === 'ground') {
      const hat = p.kind === 'snowman' ? !(model.hatOff?.[p.id] <= t) : undefined;
      if (p.drive) {
        // 開動中車身上下輕輕顛簸（越快越明顯）
        const m = driveAt(p, t);
        out.push({ ...p, wx: m.x, ground: true, scale, facing: m.facing, bob: m.moving ? Math.abs(Math.sin(t * 26)) * 3 * Math.min(1, m.speed) : 0 });
        continue;
      }
      out.push({ ...p, wx: x, ground: true, scale, hat, ...(lane ? { pusher: lane, laneK: 1 } : {}), ...(x2d !== null ? { wx2d: x2d } : {}), ...(face ? { facing: face } : {}), ...(p.kind === 'swing' ? { ang: swingNow(model, p.id, t).a } : p.kind === 'seesaw' ? { ang: seesawNow(model, p.id, t) } : p.kind === 'springer' ? { ang: springNow(model, p.id, t) } : p.kind === 'sandbox' ? { sand: sandNow(model, p.id, t) } : {}), ...(p.kind === 'sandcastle' ? { build: buildK(model, p.id, t) } : {}), ...(p.kind === 'chest' ? { open: t >= (model.opened?.[p.id] ?? Infinity) ? clamp((t - model.opened[p.id]) / 0.35) : 0 } : {}) });
    }
  }
  for (const p of inCart) {
    const c = out.find((q) => q.id === p.in);
    if (!c) continue;
    const list = inCart.filter((q) => q.in === p.in), i = list.indexOf(p), dx = (i - (list.length - 1) / 2) * CART_SLOT * CHAR_SCALE;
    out.push({ ...p, wx: c.wx + dx, wx2d: (c.wx2d ?? c.wx) + dx + (c.facing ?? -1) * 24 * CHAR_SCALE, ground: true, scale: 1, bob: CART_FLOOR * CHAR_SCALE, cartOf: c.id, ...(c.pusher ? { pusher: c.pusher, laneK: c.laneK } : {}) });
  }
  // 被打飛、落在地上的雪人帽子
  for (const h of model.hats ?? []) if (t >= h.t1) out.push({ id: 'hat_' + h.prop, kind: 'snowhat', wx: h.x1, ground: true });
  return out;
}

/** 飛行中的道具（含被打飛的雪人帽子） */
export function flying(model, t) {
  const out = model.projectiles.filter((p) => t >= p.t0 && t < p.t1).map((p) => {
    const u = seg(t, p.t0, p.t1);
    // 從容器裡跳出來：往上彈再落在地上，轉一圈回正
    if (p.pop) return { ...p, kind: model.propById[p.prop].kind, color: model.propById[p.prop].color, scale: 1, wx: lerp(p.x0, p.x1, u), wy: lerp(p.y0, GROUND - 6, EZ.i(u)) - Math.sin(u * Math.PI) * 150 * CHAR_SCALE, spin: u * Math.PI * 2 };
    // 飛盤：平平地滑翔，微微往上飄再降下來，盤面稍微傾斜
    if (p.disc) return { ...p, kind: model.propById[p.prop].kind, color: model.propById[p.prop].color, scale: 1, wx: lerp(p.x0, p.x1, u), wy: lerp(p.y0, p.y1, u) - Math.sin(u * Math.PI) * p.arc, spin: -p.facing * 0.2 };
    // 排球：從頭上的手高高拋到對方頭上的手（或落地）
    if (p.vol) return { ...p, kind: model.propById[p.prop].kind, color: model.propById[p.prop].color, scale: 1, wx: lerp(p.x0, p.x1, u), wy: lerp(p.y0, p.y1, u) - Math.sin(u * Math.PI) * p.arc, spin: p.facing * u * 5 };
    if (p.pass) {
      // 傳球：胸前傳球幾乎是直線（帶一點弧度、往後旋）；擊地傳球往前下方碰地再彈到對方腰前；足球貼地滾過去、越滾越慢
      const kind = model.propById[p.prop].kind, base = { ...p, kind, color: model.propById[p.prop].color, scale: 1 };
      if (p.pass === 'ground') { const wx = lerp(p.x0, p.x1, 1 - (1 - u) ** 1.6); return { ...base, wx, wy: BALL_FLOOR, spin: (wx - p.x0) / (22 * CHAR_SCALE) }; }
      const wx = lerp(p.x0, p.x1, u);
      if (p.pass === 'bounce') {
        const ub = 0.62, wy = u < ub ? lerp(p.y0, BALL_FLOOR, (u / ub) ** 1.3) : lerp(BALL_FLOOR, p.y1, 1 - (1 - (u - ub) / (1 - ub)) ** 2);
        return { ...base, wx, wy, spin: p.facing * u * 6 };
      }
      return { ...base, wx, wy: lerp(p.y0, p.y1, u) - Math.sin(u * Math.PI) * p.arc, spin: -p.facing * u * 5 };
    }
    if (p.shot) {
      // 投籃：高高的拋物線，從上面落進籃框
      const wx = lerp(p.x0, p.x1, u), arc = p.arc ?? 230 + Math.abs(p.x1 - p.x0) * 0.25;
      return { ...p, kind: model.propById[p.prop].kind, color: model.propById[p.prop].color, scale: 1, wx, wy: lerp(p.y0, p.y1, u) - Math.sin(u * Math.PI) * arc, spin: -p.facing * u * 6 };
    }
    if (p.bounce) {
      const tau = t - p.t0, a = p.arcs.find((r) => tau < r.t1) ?? p.arcs[p.arcs.length - 1];
      const v = seg(tau, a.t0, a.t1);
      const up = a.kind === 'fall' ? a.h * (1 - v * v) : a.kind === 'hop' ? 4 * a.h * v * (1 - v) : 0;
      const wx = lerp(p.x0, p.x1, EZ.o(seg(t, p.t0, p.t1)));
      // 滾動：轉的角度 = 走的距離 ÷ 半徑
      return { ...p, kind: model.propById[p.prop].kind, color: model.propById[p.prop].color, scale: p.k ?? 1, wx, wy: BALL_FLOOR - up, spin: (wx - p.x0) / (22 * CHAR_SCALE) };
    }
    const dx = Math.abs(p.x1 - p.x0);
    const hi = p.high ?? 1;
    // 大雪球從頭上舉著丟出去；打雪人打在帽子的高度
    // 踢出去的球從腳邊的地面出發、飛得低（打到人打在肚子的高度）
    const y0 = p.kick ? p.y0 ?? BALL_FLOOR : GROUND - (p.big ? 300 : 170) * CHAR_SCALE;
    const y1 = p.hit === 'snowman' ? GROUND - 150 * SNOWMAN_K * CHAR_SCALE : p.hit ? GROUND - (p.kick ? KICK_HIT : 160) * CHAR_SCALE : p.floor ? BALL_FLOOR : GROUND - 20;
    const arc = p.kick ? 40 + dx * 0.07 : 120 + dx * 0.12;
    return { ...p, kind: model.propById[p.prop].kind, color: model.propById[p.prop].color, scale: p.k ?? 1, wx: lerp(p.kick ? p.x0 : p.x0 + p.facing * 40 * CHAR_SCALE, p.x1, u), wy: lerp(y0, y1, u) - Math.sin(u * Math.PI) * arc * hi, spin: p.kick ? (lerp(p.x0, p.x1, u) - p.x0) / (22 * CHAR_SCALE) : u * 9 };
  });
  // 運球中的籃球：在運球的人身邊上下彈
  for (const p of model.script.props) {
    if (!['basketball', 'soccer', 'ball'].includes(p.kind)) continue;
    let holder = p.holder;
    for (const e of model.propEvents[p.id]) { if (t < e.t) break; if (e.type === 'hold') holder = e.who; if (['land', 'drop', 'gone', 'fly', 'push'].includes(e.type)) holder = null; }
    const st = holder && model.byId[holder] ? charState(model, holder, t) : null;
    const d = st?.dribble ?? st?.footBall;
    if (!d) continue;
    // 球已經回到人的手上／腳下：還沒彈完的反彈就不畫，免得同一顆球出現兩顆
    for (let i = out.length - 1; i >= 0; i--) if (out[i].prop === p.id) out.splice(i, 1);
    out.push({ prop: p.id, kind: p.kind, color: p.color, scale: 1, wx: d.x, wy: d.y, spin: d.spin, facing: d.facing, dribble: true, who: holder, ...(d.side !== undefined ? { side: d.side, swerve: st.swerve } : {}) });
  }
  for (const h of model.hats ?? []) {
    if (t < h.t0 || t >= h.t1) continue;
    const u = seg(t, h.t0, h.t1);
    out.push({ prop: 'hat_' + h.prop, kind: 'snowhat', facing: h.facing, wx: lerp(h.x0, h.x1, u), wy: lerp(GROUND - 168 * SNOWMAN_K * CHAR_SCALE, GROUND - 8, u) - Math.sin(u * Math.PI) * 230, spin: u * 7 * h.facing });
  }
  return out;
}

export { idlePose };
