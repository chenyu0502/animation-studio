// 角色骨架：動作 → 姿勢（關節角度），姿勢 → 形狀（交給畫風去畫）。
//
// 角度以「朝下」為 0，正值往角色面向的方向轉。人物的四肢分成前（靠鏡頭）與後；動物有四隻腳、頭、尾巴。
import { ANIMAL_SCALE, CHAR_SCALE, GROUND, TAU, capsulePts, circlePts, clamp, ellipsePts, lerp, mix as blend, seg, EZ, shade, shootArms, passArms, SUP_STROKE, PEDAL_STROKE, supLift, supPull } from './core.js';
import { accessoriesOf, extrasOf, printOf, skirtOf, wornOf } from './looks.js';
import { sizeK } from './script.js';
import { animalHead } from './kenney.js';
import { CRITTERS, critterArt } from './critters.js';
import { PEEP } from './peeps.js';
import { isEmblem, print2d } from './print.js';

const dir = (a) => [Math.sin(a), Math.cos(a)];
const SKIN0 = '#ffd9bf';
/** 球衣的袖子與褲長（2D）：短袖或無袖、短褲 */
const KITS = { soccer: { sleeveless: false }, basketball: { sleeveless: true }, swimsuit: { sleeveless: true, swim: true } };

// ======================================================================
//  姿勢
// ======================================================================
/** 人物的站立姿勢 */
/** 前手的反向運動：要把手放到（離腳底中心）前方 fx、地面上 fy 的地方（都以 S 為單位），算出 armF 的 [上臂角, 手肘彎]。
 *  肩膀位置照 drawPerson 的算法（腿長、bodyY、lean），搆不到時手臂伸直指向目標。 */
/** 肩膀的位置（角色自己的單位：往前、離地多高） */
export function shoulderOf(p) {
  const legEnd = (l) => { const k = dir(l[0]), kn = dir(l[0] - l[1]); return k[1] * 54 + kn[1] * 52; };
  const hip = Math.max(legEnd(p.legF ?? [0, 0]), legEnd(p.legB ?? [0, 0])) + (p.bodyY ?? 0), lean = p.lean ?? 0;
  return [Math.sin(lean) * 92 * 0.86 + 4, hip + Math.cos(lean) * 92 * 0.86];
}

export function reachArmF(p, fx, fy) {
  const [sx, sy] = shoulderOf(p), dx = fx - sx, dy = sy - fy;
  const L = Math.min(89.5, Math.hypot(dx, dy)), th = Math.atan2(dx, dy);
  const b = Math.acos(Math.max(-1, Math.min(1, (L * L - 46 * 46 - 44 * 44) / (2 * 46 * 44))));
  return [th - Math.atan2(44 * Math.sin(b), 46 + 44 * Math.cos(b)), b];
}

/** 呼拉圈每秒轉幾圈（2D、3D 一樣） */
export const HULA_SPIN = 1.8;
export function idlePose(time = 0) {
  return {
    bodyY: Math.sin(time * 2.2) * 2, lean: 0, rot: 0, head: Math.sin(time * 1.3) * 0.03,
    armF: [0.14, 0.2], armB: [-0.12, 0.2], legF: [0.06, 0], legB: [-0.06, 0],
    expr: 'neutral', mouth: 0, sx: 1, sq: 1,
  };
}

/** 依動作與經過時間算出人物姿勢。tau：動作開始後的秒數；u：0..1；dist：移動距離（走路週期用） */
export function personPose(act, tau, u, ctx) {
  const p = idlePose(ctx.time);
  const s = Math.sin, c = Math.cos;
  const walkCycle = (amp, bounce, stride) => {
    const ph = (ctx.dist / stride) * TAU;
    p.legF = [amp * s(ph), Math.max(0, -s(ph)) * amp * 1.4];
    p.legB = [-amp * s(ph), Math.max(0, s(ph)) * amp * 1.4];
    p.armF = [-amp * 0.9 * s(ph), 0.4];
    p.armB = [amp * 0.9 * s(ph), 0.4];
    p.bodyY = Math.abs(s(ph)) * bounce;
  };
  switch (act) {
    case 'walk':
      if (ctx.moving) walkCycle(0.42, 6, 150); p.expr = 'neutral'; break;
    case 'run': case 'chase': case 'flee':
      if (ctx.moving) { walkCycle(0.8, 14, 190); p.lean = 0.22; p.armF[1] = p.armB[1] = 1.3; }
      p.expr = act === 'flee' ? 'scared' : act === 'chase' ? 'focus' : 'happy'; break;
    case 'sneak':
      if (ctx.moving) walkCycle(0.32, 3, 120);
      p.lean = 0.32; p.bodyY -= 14; p.legF[1] += 0.5; p.legB[1] += 0.5;
      p.armF = [1.5, 1.2]; p.armB = [1.2, 1.4]; p.expr = 'sly'; break;
    case 'jump': {
      const crouch = u < 0.22 ? EZ.io(u / 0.22) : u > 0.85 ? EZ.io((1 - u) / 0.15) : 0;
      const air = u >= 0.22 && u <= 0.88 ? s(((u - 0.22) / 0.66) * Math.PI) : 0;
      p.bodyY = air * 130 - crouch * 18;
      p.legF = [0.5 * crouch + 0.6 * air, 0.9 * crouch + 1.0 * air]; p.legB = [-0.2 * crouch + 0.2 * air, 0.9 * crouch + 0.9 * air];
      p.armF = [lerp(0.3, 2.8, air), 0.2]; p.armB = [lerp(-0.3, 2.6, air), 0.2]; p.expr = 'happy';
      // 擠壓伸展：蹲下與落地時壓扁，剛離地時拉長
      p.sq = 1 - 0.12 * crouch + 0.1 * (u > 0.22 && u < 0.5 ? s(((u - 0.22) / 0.28) * Math.PI) : 0); break;
    }
    case 'swim': {
      // 自由式（側面看）：身體由 charState 轉成水平（rot），手臂一前一後整圈划水，腳上下打水，頭抬起來看前面
      const ph = ctx.time * 5.2;
      p.armF = [Math.PI - (ph % TAU), 0.15]; p.armB = [Math.PI - ((ph + Math.PI) % TAU), 0.15];
      p.legF = [0.2 * s(ph * 2), 0.2]; p.legB = [-0.2 * s(ph * 2), 0.2];
      p.head = -0.7; p.expr = 'happy'; p.mouth = 0.2; break;
    }
    case 'wave':
      p.armF = [2.6, 0.5 + 0.45 * s(tau * 14)]; p.head = 0.06; p.expr = 'happy'; p.mouth = 0.4; break;
    case 'cheer': {
      const hop = Math.max(0, s(tau * 9));
      p.armF = [2.9, 0.15 * s(tau * 18)]; p.armB = [2.7, 0.15 * c(tau * 18)]; p.bodyY = hop * 26;
      p.legF = [0.1 + hop * 0.2, hop * 0.5]; p.legB = [-0.1, hop * 0.5]; p.expr = 'happy'; p.mouth = 0.8; break;
    }
    case 'dance': {
      const b = s(tau * 7);
      p.lean = 0.16 * b; p.armF = [b > 0 ? 2.7 : 0.6, 0.6]; p.armB = [b > 0 ? 0.6 : 2.7, 0.6];
      p.bodyY = Math.abs(b) * 16; p.legF = [0.25 * b, Math.max(0, b) * 0.6]; p.legB = [-0.25 * b, Math.max(0, -b) * 0.6];
      p.head = 0.12 * b; p.expr = 'happy'; p.mouth = 0.5; break;
    }
    case 'talk':
      p.armF = [0.9 + 0.25 * s(tau * 5), 1.1]; p.mouth = Math.max(0, s(tau * 16)) * 0.9; p.head = 0.05 * s(tau * 3); p.expr = 'neutral'; break;
    case 'laugh':
      p.lean = -0.12 + 0.04 * s(tau * 22); p.armF = [0.5, 2.0]; p.armB = [0.4, 2.0]; p.bodyY = Math.abs(s(tau * 22)) * 4;
      p.expr = 'laugh'; p.mouth = 1; break;
    case 'cry':
      p.head = 0.22; p.lean = 0.08; p.armF = [2.3, 1.9]; p.armB = [2.1, 2.0]; p.bodyY = Math.abs(s(tau * 12)) * 3;
      p.expr = 'cry'; p.mouth = 0.5; break;
    case 'angry': {
      const st = s(tau * 12);
      p.lean = 0.1; p.armF = [0.25, 0.9]; p.armB = [-0.25, 0.9]; p.legF = [0.15, Math.max(0, st) * 0.9]; p.legB = [-0.1, Math.max(0, -st) * 0.9];
      p.bodyY = Math.max(0, st) * 8; p.expr = 'angry'; p.mouth = 0.4; break;
    }
    case 'surprised': {
      const k = EZ.back(seg(u, 0, 0.35));
      p.bodyY = s(seg(u, 0, 0.5) * Math.PI) * 40; p.lean = -0.18 * k; p.armF = [2.2 * k, 0.4]; p.armB = [2.0 * k, 0.4];
      p.expr = 'wow'; p.mouth = 1; p.sq = 1 + 0.08 * s(seg(u, 0, 0.3) * Math.PI); break;
    }
    case 'think':
      p.armF = [1.0, 2.5]; p.armB = [0.6, 1.6]; p.head = -0.12; p.expr = 'think'; break;
    case 'shrug': {
      // 攤手：手肘貼著身體、前臂往前攤開，肩膀聳起、頭歪一邊；開頭攤開、結尾放下
      const k = EZ.io(seg(u, 0, 0.25)) * (1 - EZ.io(seg(u, 0.85, 1)));
      p.armF = [lerp(0.1, 0.2, k), lerp(0.2, 1.7, k)]; p.armB = [lerp(-0.1, 0.1, k), lerp(0.2, 1.6, k)];
      p.bodyY = 5 * k; p.head = -0.16 * k; p.expr = 'think'; p.mouth = 0.15; break;
    }
    case 'photo': {
      // 拍照：雙手平抬、把相機舉到眼前（前臂往上折），按快門時身體往前一點；最後放下
      const k = EZ.io(seg(tau, 0, 0.35)) * (1 - EZ.io(seg(u, 0.9, 1)));
      p.armF = [lerp(0.14, 1.3, k), lerp(0.2, 1.45, k)]; p.armB = [lerp(-0.12, 1.2, k), lerp(0.2, 1.55, k)];
      p.lean = 0.06 * k; p.head = 0.04 * k; p.expr = 'focus'; p.mouth = 0.1; break;
    }
    case 'point':
      p.armF = [Math.PI / 2 - 0.05, 0]; p.lean = 0.05; p.expr = 'focus'; p.mouth = 0.3; break;
    case 'sit': case 'sleep': {
      const k = EZ.io(seg(u, 0, 0.25)) * (act === 'sit' ? 1 : 1) * (u > 0.92 ? 1 - seg(u, 0.92, 1) : 1);
      p.legF = [lerp(0.06, 1.5, k), lerp(0, 1.5, k)]; p.legB = [lerp(-0.06, 1.4, k), lerp(0, 1.4, k)];
      p.bodyY = -k * 0.62; p.sitK = k;
      p.armF = [0.5, 0.6]; p.armB = [0.4, 0.6];
      if (act === 'sleep') { p.head = 0.35 * k; p.lean = 0.12 * k; p.expr = 'sleep'; } else p.expr = 'happy';
      break;
    }
    case 'fall': {
      const down = EZ.o(seg(u, 0, 0.3)), up = EZ.io(seg(u, 0.78, 1));
      p.rot = -Math.PI / 2 * (down - up) * 0.95; p.armF = [2.4, 0.5]; p.armB = [2.0, 0.5]; p.legF = [0.5, 0.3];
      p.expr = u < 0.3 ? 'wow' : 'dizzy'; p.mouth = 0.6; break;
    }
    case 'spin':
      p.sx = c(u * TAU * 2); p.armF = [Math.PI / 2, 0]; p.armB = [Math.PI / 2, 0]; p.expr = 'happy'; p.bodyY = s(u * Math.PI) * 20; break;
    case 'throw': if (ctx.pass) {
      // 籃球傳球：球收到胸前、往後收一點蓄力，前腳往傳球方向踏一步，雙手往前推直（擊地傳球往前下方），停一下再放下
      const k = passArms(u, ctx.pass === 'bounce');
      p.armF = [k.up, k.bend]; p.armB = [k.up - 0.08, k.bend + 0.08];
      const step = EZ.o(seg(u, 0.38, 0.52)) * (1 - EZ.io(seg(u, 0.8, 1)));
      p.legF = [lerp(0.05, 0.45, step), 0.1]; p.legB = [lerp(-0.05, -0.25, step), 0.15];
      p.bodyY = -4 * k.load - 6 * step; p.lean = -0.05 * k.load + 0.2 * k.push * (1 - k.back) + (ctx.pass === 'bounce' ? 0.08 * k.push * (1 - k.back) : 0);
      p.expr = 'focus'; p.mouth = 0.3 * k.push * (1 - k.back); break;
    } else if (ctx.big) {
      // 舉著大雪球往前砸：雙手從頭上往前甩
      const rel = EZ.o(seg(u, 0.4, 0.62));
      p.armF = [lerp(2.95, 1.6, rel), 0.15]; p.armB = [lerp(2.85, 1.5, rel), 0.2];
      p.lean = lerp(-0.12, 0.3, rel); p.legF = [0.3, 0.15]; p.legB = [-0.3, 0.1]; p.expr = 'focus'; p.mouth = rel * 0.8; break;
    } else {
      const wind = EZ.io(seg(u, 0, 0.42)), rel = EZ.o(seg(u, 0.42, 0.6));
      p.armF = [lerp(lerp(0.2, -2.4, wind), 1.7, rel), lerp(0.8, 0.1, rel)];
      p.armB = [lerp(0.2, 1.0, wind) - rel * 0.8, 0.5]; p.lean = lerp(-0.12 * wind, 0.22, rel);
      p.legF = [0.35 * wind, 0.1]; p.legB = [-0.3, 0.1]; p.expr = 'focus'; break;
    }
    case 'dribble':
      // 運球：腳步和走路一樣（站著就微蹲），身體稍微前傾；拍球的手在 compile.js 依球的高度擺
      if (ctx.beat === 'hesi') {
        // 過人前晃一下：腳步收住、身體站高、頭抬起來看對方，另一手微微張開護球
        p.legF = [0.22, 0.3]; p.legB = [-0.2, 0.3]; p.bodyY = -2; p.lean = 0.06; p.head = -0.12; p.armB = [0.75, 0.6];
      } else if (ctx.beat === 'cross') {
        // 換手：前腳大步往斜前方踩、重心壓很低、上身前傾
        const k = s(u * Math.PI);
        p.legF = [0.55 + 0.1 * k, 0.75]; p.legB = [-0.45, 0.55]; p.bodyY = -16 - 6 * k; p.lean = 0.3 + 0.08 * k; p.armB = [0.6, 0.5];
      } else if (ctx.beat === 'burst') {
        // 切過去：跑步的步伐，身體壓低往前衝，護球的手在前面
        if (ctx.moving) walkCycle(0.75, 10, 185);
        p.lean = 0.34; p.bodyY -= 6; p.armB = [1.1, 0.8];
      } else { if (ctx.moving) walkCycle(0.42, 6, 150); else { p.legF = [0.25, 0.4]; p.legB = [-0.15, 0.4]; p.bodyY = -8; } p.armB = [0.5, 0.5]; }
      p.lean = Math.max(p.lean, 0.14 * (ctx.beat === 'hesi' ? 0.4 : 1)); p.expr = 'focus'; break;
    case 'guard': {
      // 防守：兩腳張開、膝蓋彎、重心壓低，雙手往兩邊張開，腳步小小地墊
      const b = s(ctx.time * 7);
      p.legF = [0.42, 0.7]; p.legB = [-0.42, 0.7]; p.bodyY = -16 + 2 * b; p.lean = 0.2;
      // 側面看：前手往前下方擋球、後手舉高（一手高一手低）
      p.armF = [1.05 + 0.05 * b, 0.25]; p.armB = [2.3, 0.25]; p.expr = 'focus'; break;
    }
    case 'block': {
      // 蓋火鍋（d：離拍到球還有幾秒，compile.js 給）：防守時一手舉高 → 對方起跳時跟著蹲、雙手往下擺 → 雙手往上甩跳起來，
      // 前手伸直對準剛出手的球（compile.js 反向運動）→ 拍到的一瞬間手腕往前下壓把球拍掉 → 落地屈膝 → 站起來握拳慶祝
      const d = ctx.blk ?? tau - 0.62;
      const load = EZ.io(seg(d, -0.62, -0.32)) * (1 - EZ.o(seg(d, -0.32, -0.2)));
      const air = s(seg(d, -0.28, 0.38) * Math.PI), land = s(seg(d, 0.32, 0.82) * Math.PI), up = EZ.o(seg(d, -0.3, -0.06));
      const swat = EZ.o(seg(d, 0, 0.12)), drop = EZ.io(seg(d, 0.12, 0.45)), pump = EZ.o(seg(d, 0.6, 0.8));
      p.bodyY = air * 55 - load * 22 - land * 18 - 12 * (1 - seg(d, -0.62, -0.4)) * (1 - up);
      p.legF = [0.4 * load + 0.25 * air + 0.4 * land, 0.8 * load + 0.5 * air + 0.8 * land]; p.legB = [-0.28 * load - 0.05 * air - 0.22 * land, 0.7 * load + 0.6 * air + 0.7 * land];
      p.lean = 0.25 * load + 0.08 * air + 0.18 * land - 0.1 * pump;
      const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
      let f = mix([2.55, 0.3], [0.0, 0.3], load); f = mix(f, [2.95, 0.1], up); f = mix(f, [2.05, 0.5], swat); f = mix(f, [0.5, 0.4], drop); f = mix(f, [2.75, 0.55], pump);
      let b = mix([1.0, 0.45], [-0.35, 0.2], load); b = mix(b, [2.35, 0.4], up); b = mix(b, [0.3, 0.3], drop);
      p.armF = f; p.armB = b;
      p.head = d < 0.1 ? -0.3 * (1 - load * 0.5) : 0.05 * (1 - pump);
      p.expr = d < 0 ? 'focus' : 'happy'; p.mouth = d < 0 ? 0.15 : 0.5 * (0.4 + pump); break;
    }
    case 'getopen': {
      // 無球跑位：兩腳打開、膝蓋微彎站穩，前手舉高要球（手掌一下一下往前招），後手張開，看著持球的人；
      // watch：投籃出手後面向籃框，雙手舉在肩膀兩側準備搶籃板，抬頭看球
      const set = EZ.io(clamp(tau / 0.3)), w = Math.sin(ctx.time * 5.5);
      p.legF = [0.22 * set, 0.3 * set]; p.legB = [-0.22 * set, 0.3 * set]; p.bodyY = -6 * set + 1.2 * Math.sin(ctx.time * 3);
      p.lean = 0.1 * set;
      if (ctx.watch) { p.armF = [lerp(0.2, 1.95, set), lerp(0.2, 1.1, set)]; p.armB = [lerp(-0.1, 1.85, set), lerp(0.2, 1.15, set)]; p.head = -0.35 * set; p.expr = 'focus'; p.mouth = 0.15; break; }
      p.armF = [lerp(0.2, 2.6 + 0.08 * w, set), lerp(0.2, 0.45 + 0.15 * w, set)]; p.armB = [lerp(-0.1, 0.75, set), lerp(0.2, 0.5, set)];
      p.head = -0.08; p.expr = 'focus'; p.mouth = 0.25 + 0.15 * Math.max(0, w); break;
    }
    case 'winded': {
      // 快攻追不到：煞車停下（身體往後仰一下），彎腰雙手撐在膝蓋上，胸口一起一伏大口喘氣，抬頭看籃框
      const stop = s(seg(tau, 0, 0.3) * Math.PI), bend = EZ.io(seg(tau, 0.15, 0.6)), br = Math.sin(ctx.time * 7);
      p.legF = [0.35 * bend + 0.25 * stop, 0.55 * bend + 0.2 * stop]; p.legB = [-0.3 * bend - 0.3 * stop, 0.5 * bend + 0.15 * stop];
      p.bodyY = -12 * bend - 4 * stop + 1.5 * br * bend;
      p.lean = 0.6 * bend - 0.15 * stop + 0.03 * br * bend;
      p.armF = [lerp(1.2, 0.2, bend), lerp(1.3, 0.25, bend)]; p.armB = [lerp(-0.4, 0.05, bend), lerp(1.3, 0.3, bend)];
      p.head = -0.55 * bend; p.expr = 'wow'; p.mouth = 0.35 + 0.15 * br; break;
    }
    case 'screen': {
      // 擋拆：兩腳打開站穩、膝蓋微彎，雙手交叉護在胸前（不伸手推人），看著防守的人；切完站著時雙手放鬆（舉手要球在 compile.js）
      if (ctx.rolled) { p.legF = [0.12, 0.1]; p.legB = [-0.12, 0.1]; p.armF = [0.3, 0.3]; p.armB = [0.25, 0.3]; break; }
      const set = EZ.io(clamp(tau / 0.3));
      p.legF = [0.38 * set, 0.35 * set]; p.legB = [-0.38 * set, 0.35 * set]; p.bodyY = -8 * set; p.lean = 0.06 * set;
      p.armF = [lerp(0.2, 0.55, set), lerp(0.2, 1.95, set)]; p.armB = [lerp(0.2, 0.5, set), lerp(0.2, 1.85, set)];
      p.head = 0.05; p.expr = 'focus'; p.mouth = 0.1; break;
    }
    case 'boxout': {
      // 卡位：背對被擋的人、兩腳張很開、屁股往後坐（重心低、上身稍微往前），雙手手肘撐開：
      // 前手手肘往前撐開、前臂斜斜往上佔位置，後手往後伸貼著對方，抬頭看籃框；一下一下往後頂
      const set = EZ.io(clamp(tau / 0.35)), push = s(ctx.time * 4.2);
      p.legF = [0.55 * set, 0.6 * set]; p.legB = [-0.55 * set, 0.65 * set]; p.bodyY = (-22 + 2 * push) * set; p.lean = (0.2 + 0.03 * push) * set;
      p.armF = [lerp(0.2, 1.3, set), lerp(0.2, 0.85, set)]; p.armB = [lerp(0.2, -0.7, set), lerp(0.2, 0.3, set)];
      p.head = -0.35 * set; p.expr = 'focus'; p.mouth = 0.15; break;
    }
    case 'steal': {
      // 抄截（d：離撥到球／截到球還有幾秒，compile.js 給）
      const d = ctx.stl ?? tau - 0.34;
      const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
      if (ctx.stlMode === 'pass') {
        // 截傳球：衝進來最後一步往前撲、雙手伸出去（手的位置由接球的 overlay 算），抓到後屈膝緩衝、站起來把球收到胸前護球
        const lunge = EZ.o(seg(d, -0.1, 0.04)) * (1 - EZ.io(seg(d, 0.15, 0.55))), absorb = s(seg(d, 0, 0.5) * Math.PI), rise = EZ.io(seg(d, 0.45, 0.8));
        p.bodyY = -14 * lunge - 16 * absorb; p.lean = 0.35 * lunge + 0.12 * absorb;
        p.legF = [0.7 * lunge + 0.35 * absorb, 0.45 * lunge + 0.7 * absorb]; p.legB = [-0.55 * lunge - 0.2 * absorb, 0.35 * lunge + 0.6 * absorb];
        p.armF = mix([1.4, 0.4], [1.0, 1.55], rise); p.armB = mix([1.3, 0.45], [0.92, 1.6], rise);
        p.head = 0.05; p.expr = d < 0.05 ? 'focus' : 'happy'; p.mouth = d < 0.05 ? 0.15 : 0.35; break;
      }
      // 撥球：防守姿勢再壓低、前手收一點蓄力 → 前腳往前跨、上身往前傾，前手往下把剛彈起來的球撥掉（compile.js 反向運動）→
      // 蹲得更低，雙手去撿彈過來的球 → 站起來把球收到胸前護球
      const load = EZ.io(seg(d, -0.34, -0.12)), lunge = EZ.o(seg(d, -0.14, 0.04)), back = EZ.io(seg(d, 0.5, 0.95));
      const scoop = EZ.io(seg(d, 0.08, 0.42)) * (1 - back);
      p.bodyY = lerp(-16 - 8 * load * (1 - lunge) - 18 * lunge - 12 * scoop, -2, back);
      p.lean = lerp(0.2 + 0.05 * load - 0.05 * lunge + 0.1 * scoop, 0.05, back);
      p.legF = mix([lerp(0.42, 0.85, lunge), lerp(0.7, 0.75, lunge) + 0.3 * scoop], [0.12, 0.15], back); p.legB = mix([lerp(-0.42, -0.6, lunge), 0.7 + 0.2 * scoop], [-0.12, 0.15], back);
      let f = mix([0.95, 0.3], [0.55, 0.9], load); f = mix(f, [1.05, 0.1], lunge); f = mix(f, [1.0, 1.55], back);
      let b = mix([1.5, 0.5], [1.2, 0.6], load); b = mix(b, [0.9, 0.3], lunge); b = mix(b, [0.92, 1.6], back);
      p.armF = f; p.armB = b;
      p.head = 0.2 * Math.max(load, lunge) * (1 - back) - 0.05 * back;
      p.expr = d < 0.1 ? 'focus' : 'happy'; p.mouth = d < 0.1 ? 0.15 : 0.35; break;
    }
    case 'rebound': {
      // 搶籃板（d：離抓到球還有幾秒，compile.js 給）：卡位的半蹲 → 再往下蹲、雙手往後下方擺蓄力 → 雙手往上甩、跳起來，
      // 最高點雙手伸直抓球（compile.js 用反向運動把手對準球）→ 球往下拉到下巴前、手肘撐開護球 → 落地屈膝緩衝 → 站起來護在胸前
      const d = ctx.reb ?? tau - 0.8, lose = !!ctx.rebLose;
      const load = EZ.io(seg(d, -0.8, -0.36)) * (1 - EZ.o(seg(d, -0.36, -0.24)));
      const air = s(seg(d, -0.3, 0.36) * Math.PI), land = s(seg(d, 0.3, 0.8) * Math.PI), up = EZ.o(seg(d, -0.34, -0.06));
      const pull = EZ.io(seg(d, 0.04, 0.3)), rise = EZ.io(seg(d, 0.6, 0.9));
      p.bodyY = air * 58 - load * 24 - land * 20 - 14 * (1 - seg(d, -0.8, -0.5)) * (1 - up);
      p.legF = [0.42 * load + 0.22 * air + 0.42 * land, 0.85 * load + 0.5 * air + 0.85 * land]; p.legB = [-0.3 * load - 0.05 * air - 0.25 * land, 0.7 * load + 0.6 * air + 0.7 * land];
      p.lean = 0.28 * load + 0.04 * air + 0.22 * land;
      // 手：卡位時一手高一手低張開 → 往後下方擺 → 往上伸直 → 拉到下巴前（撲空的人放下來）
      const box = [[1.75, 1.15], [1.95, 1.0]], back = [-0.45, 0.2], top = [2.85, 0.12], chin = lose ? [0.35, 0.3] : [1.2, 1.9], chest = lose ? [0.15, 0.2] : [1.0, 1.55];
      const arm = (b0, off) => { let a = [lerp(b0[0], back[0], load), lerp(b0[1], back[1], load)]; a = [lerp(a[0], top[0] + off, up), lerp(a[1], top[1], up)];
        a = [lerp(a[0], chin[0] + off, pull), lerp(a[1], chin[1], pull)]; return [lerp(a[0], chest[0] + off, rise), lerp(a[1], chest[1], rise)]; };
      p.armF = arm(box[0], 0); p.armB = arm(box[1], -0.08);
      p.head = d < 0.05 ? -0.45 * (1 - load * 0.5) : lerp(-0.2, 0.05, pull);
      p.expr = d < 0 ? 'focus' : lose ? 'wow' : 'happy'; p.mouth = d < 0 ? 0.15 : 0.3; break;
    }
    case 'shoot': {
      // 投籃：先蹲（球拿在胸前），跳起來雙手往上推，球在最高點出手，落地
      const crouch = EZ.io(seg(u, 0, 0.3)) * (1 - EZ.io(seg(u, 0.3, 0.42))), air = s(seg(u, 0.38, 0.78) * Math.PI), push = EZ.o(seg(u, 0.4, 0.58));
      p.bodyY = air * 70 - crouch * 22;
      p.legF = [0.35 * crouch + 0.15 * air, 0.7 * crouch + 0.3 * air]; p.legB = [-0.1 * crouch, 0.7 * crouch + 0.4 * air];
      // 單手投籃：投籃的手（前手）舉球到額頭前上方、出手時往前上方伸直，後手扶在球旁邊（core.js 的 shootArms）
      const k = shootArms(u);
      p.armF = [k.up, k.bend]; p.armB = [k.gUp, k.gBend];
      p.head = -0.25 * (1 - seg(u, 0.75, 1)); p.expr = 'focus'; p.mouth = 0.2; break;
    }
    case 'dunk': case 'layupRun': case 'layup': {
      if (ctx.dunk) {
        // 灌籃（d：離扣進還有幾秒，compile.js 的 DUNK 給各段的時間）。收球跨兩步、第二步壓低，用力蹬地；
        // 飛行：前腿膝蓋高高抬起、後腿往後甩開，單手把球高舉往後拉（身體後仰拉滿），另一手往前張開平衡；
        // 肩膀到籃框的高度時，手從頭上往前往下把球砸進籃框（身體往前壓）→ 身體往下掉到手臂拉直，雙手抓著籃框，腿往前盪再盪回來
        // → 放手，落地深蹲緩衝，站起來握拳大吼。peak、hangY：扣籃、掛框時身體的高度（照籃框高度和手長算好）
        const { up: U, hang: Hg, down: Dn, peak, hangY } = ctx.dunk;
        const d = ctx.lay ?? tau - 0.97, sp = (a, b) => s(seg(d, a, b) * Math.PI), mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
        const s1 = sp(-U - 0.42, -U - 0.2), s2 = sp(-U - 0.2, -U), load = sp(-U - 0.2, -U + 0.07);
        const v = 1 - seg(d, -U, 0), rise = 1 - v * v, sag = EZ.io(seg(d, 0.05, 0.24)), fall = seg(d, Hg, Hg + Dn) ** 2, land = sp(Hg + Dn - 0.03, Hg + Dn + 0.5);
        const air = seg(d, -U, -U + 0.1) * (1 - seg(d, Hg + Dn - 0.08, Hg + Dn)), hang = seg(d, 0.05, 0.2) * (1 - seg(d, Hg, Hg + 0.12));
        p.bodyY = -6 * (s1 + s2) - 24 * load + lerp(peak, hangY, sag) * rise * (1 - fall) - 32 * land;
        const cock = EZ.io(seg(d, -U + 0.08, -0.24)), slam = EZ.i(seg(d, -0.13, 0)), sway = Math.sin((d - 0.06) * 8.5) * Math.exp(-Math.max(0, d) * 1.6) * hang;
        p.lean = 0.24 * (1 - EZ.io(seg(d, -U, -U + 0.2))) - 0.24 * cock * (1 - slam) + 0.2 * slam * (1 - sag) - 0.22 * sway + 0.22 * land;
        const run = 1 - EZ.io(seg(d, -U - 0.03, -U + 0.1)), split = EZ.o(seg(d, -U, -U + 0.24)) * (1 - EZ.io(seg(d, -0.06, 0.14)));
        p.legF = [lerp((0.65 * s1 - 0.35 * s2) * run, 1.45 * split + 0.12 * (1 - split) + 0.95 * sway, air) * (1 - land) + 0.5 * land, lerp(0.25 + 0.35 * s2 + 0.5 * load, 1.75 * split + 0.3 * (1 - split) + 0.35 * Math.max(0, -sway), air) * (1 - land) + 1.05 * land];
        p.legB = [lerp((-0.45 * s1 + 0.6 * s2 + 0.15 * load) * run, -0.6 * split - 0.05 * (1 - split) + 0.8 * sway, air) * (1 - land) - 0.4 * land, lerp(0.25 + 0.4 * s1 + 0.6 * load, 0.95 * split + 0.4 * (1 - split), air) * (1 - land) + 1.05 * land];
        // 手：雙手收球到胸前 → 前手把球往上往後拉到頭後上方、後手往前伸 → 砸（手對準籃框、雙手抓框在 compile.js 算）→ 放手 → 握拳
        const lift = EZ.io(seg(d, -U - 0.38, -U)), rel = EZ.io(seg(d, Hg, Hg + 0.25)), flex = EZ.o(seg(d, Hg + Dn + 0.28, Hg + Dn + 0.5));
        let f = mix([0.5, 1.2], [1.05, 1.45], lift); f = mix(f, [4.2, 0.1], cock); f = mix(f, [2.4, 0.1], slam); f = mix(f, [0.7, 0.4], rel); f = mix(f, [1.25, 2.1], flex);
        let b = mix([0.45, 1.3], [1.0, 1.5], lift); b = mix(b, [1.75, 0.25], cock); b = mix(b, [1.2, 0.5], slam); b = mix(b, [-0.5, 0.4], rel); b = mix(b, [1.15, 2.1], flex);
        p.armF = f; p.armB = b;
        p.head = -0.28 - 0.1 * cock * (1 - slam) + 0.5 * slam * (1 - rel) + 0.1 * land - 0.2 * flex;
        p.expr = d < -0.13 ? 'focus' : ctx.layMiss && d > 0.05 ? 'wow' : d < 0.1 ? 'angry' : 'happy'; p.mouth = d < -0.13 ? 0.3 : ctx.layMiss ? 0.4 : 0.6 + 0.35 * flex; break;
      }
      // 上籃（d：離出手還有幾秒，compile.js 給）。收球：最後一下運球收到雙手、護在腰側往胸前抬，跨兩大步（前腳、後腳），第二步壓低準備起跳；
      // 起跳：後腳蹬地、前腳膝蓋往上抬，身體往籃框飛，投籃的手托著球往上伸直、另一手護球再離開，最高點出手（手腕輕輕往上送）；
      // 落地：雙腳著地屈膝緩衝，手放下，抬頭看球進沒進（進了開心、沒進張嘴）
      const d = ctx.lay ?? tau - 0.75, sp = (a, b) => s(seg(d, a, b) * Math.PI);
      const s1 = sp(-0.75, -0.53), s2 = sp(-0.53, -0.33), load = sp(-0.46, -0.3);
      const air = sp(-0.33, 0.3), knee = EZ.o(seg(d, -0.36, -0.12)) * (1 - EZ.io(seg(d, 0.1, 0.3))), land = sp(0.26, 0.85);
      const lift = EZ.io(seg(d, -0.7, -0.33)), reach = EZ.o(seg(d, -0.3, 0)), drop = EZ.io(seg(d, 0.2, 0.55));
      const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
      p.bodyY = -6 * (s1 + s2) - 12 * load + 72 * air - 18 * land;
      p.lean = 0.2 * (1 - EZ.io(seg(d, -0.33, -0.05))) + 0.05 + 0.12 * land;
      // 腿：第一步前腳往前跨、第二步後腳往前跨；起跳後前腳膝蓋抬高、後腳往下伸直；落地雙腳彎
      const run = 1 - EZ.io(seg(d, -0.36, -0.2));
      p.legF = [lerp((0.65 * s1 - 0.35 * s2) * run, 1.35, knee) * (1 - land) + 0.35 * land, lerp(0.25 + 0.35 * s2, 1.7, knee) * (1 - land) + 0.7 * land];
      p.legB = [lerp((-0.45 * s1 + 0.6 * s2 + 0.1 * load) * run, -0.12, EZ.io(seg(d, -0.33, -0.15))) * (1 - land) - 0.3 * land, lerp(0.25 + 0.4 * s1 + 0.5 * load, 0.15, EZ.io(seg(d, -0.33, -0.15))) * (1 - land) + 0.7 * land];
      let f = mix([0.5, 1.2], [1.05, 1.45], lift); f = mix(f, [2.5, 0.12], reach); f = mix(f, [0.3, 0.3], drop);
      let b = mix([0.45, 1.3], [1.0, 1.5], lift); b = mix(b, [1.9, 0.7], reach * (1 - EZ.io(seg(d, -0.08, 0.08)))); b = mix(b, [0.3, 0.3], Math.max(drop, EZ.io(seg(d, 0, 0.25))));
      p.armF = f; p.armB = b;
      p.head = -0.25 - 0.2 * EZ.io(seg(d, -0.4, 0)) + 0.1 * land;
      p.expr = d < 0.35 ? 'focus' : ctx.layMiss ? 'wow' : 'happy'; p.mouth = d < 0.35 ? 0.2 : 0.4; break;
    }
    case 'pedalboat': {
      // 騎腳踏船：坐在座位上，兩腳輪流往前踩踏板（大腿上下、膝蓋一彎一伸，左右差半圈），雙手放在身前的把手上
      const w = ctx.time * TAU / PEDAL_STROKE;
      p.legF = [1.5 + 0.2 * s(w), 0.75 - 0.4 * c(w)]; p.legB = [1.5 - 0.2 * s(w), 0.75 + 0.4 * c(w)];
      p.sitK = 1; p.bodyY = -0.62;
      p.armF = [0.75, 0.5]; p.armB = [0.7, 0.55]; p.lean = -0.05; p.expr = 'happy'; break;
    }
    case 'tow':
      // 開快艇（香蕉船的船長）：坐在駕駛座，雙手往前握方向盤，身體坐直
      p.legF = [1.5, 1.45]; p.legB = [1.4, 1.35]; p.sitK = 1; p.bodyY = -0.62;
      p.armF = [1.2, 0.45]; p.armB = [1.1, 0.5]; p.lean = 0.08; p.expr = 'happy'; break;
    case 'bananaboat':
      // 坐香蕉船：跨坐在香蕉管子上（屁股在座位上，compile.js 給 seatH），兩腿往下夾著船，身體前傾、雙手抓前面的把手，開心大笑
      p.legF = [1.15, 1.2]; p.legB = [1.05, 1.15]; p.sitK = 1; p.bodyY = -0.62;
      p.armF = [0.85, 0.35]; p.armB = [0.8, 0.4]; p.lean = 0.28; p.expr = 'happy'; p.mouth = 0.5; break;
    case 'sup': {
      // 立槳：站在板子上，膝蓋微彎；上面的手握著槳頂端的握把、下面的手握在桿子中段，
      // 從前面把槳插進水裡往後拉（pull 0 → 1），再提起來往前（和 render.js 的槳、three3d.js 同一個節奏）
      const pull = supPull(ctx.time);
      p.legF = [0.1, 0.18]; p.legB = [-0.1, 0.18]; p.bodyY = -6;
      p.armF = [lerp(1.25, 0.2, pull), 0.25]; p.armB = [lerp(1.9, 1.5, pull), 0.95];
      p.lean = 0.2 - 0.12 * pull; p.expr = 'happy'; break;
    }
    case 'kayak': {
      // 划獨木舟：坐在船艙裡，腿往前伸直（藏在船身裡），雙手握著槳，左右輪流往後划（和 render.js 的槳同一個節奏）
      const w = s(ctx.time * TAU / KAYAK_STROKE);
      p.legF = [1.5, 0.05]; p.legB = [1.45, 0.05]; p.sitK = 1; p.bodyY = -0.62;
      p.armF = [1.25 + 0.35 * w, 0.45]; p.armB = [1.25 - 0.35 * w, 0.45];
      p.lean = 0.1 + 0.06 * Math.abs(w); p.expr = 'happy'; break;
    }
    case 'jetski':
      // 騎水上摩托車：跨坐（屁股在座位上，compile.js 給 seatH），大腿往前、小腿往下，雙手往前握把手，身體微微前傾
      p.legF = [1.5, 1.45]; p.legB = [1.4, 1.35]; p.sitK = 1; p.bodyY = -0.62;
      p.armF = [1.05, 0.3]; p.armB = [0.95, 0.35]; p.lean = 0.2; p.expr = 'happy'; break;
    case 'surf': {
      // 衝浪：側身站在板子上，兩腳張開、膝蓋彎，前手往前、後手往後張開保持平衡，身體跟著浪輕輕晃
      const w = s(ctx.time * 2.3);
      p.legF = [0.5, 0.55]; p.legB = [-0.5, 0.55]; p.bodyY = -16 + 3 * w;
      p.armF = [1.35 + 0.15 * w, 0.25]; p.armB = [-1.1 - 0.15 * w, 0.25];
      p.lean = 0.12 + 0.06 * w; p.head = -0.08; p.expr = 'happy'; break;
    }
    case 'flykite':
      // 放風箏：邊走邊放時照走路的腳步；前手舉高拉線（compile.js 依風箏的位置調整角度）、頭往上看
      if (ctx.moving) walkCycle(0.42, 6, 150);
      p.armF = [2.4, 0.2]; p.head = -0.3; p.expr = 'happy'; break;
    case 'volley': {
      // 打排球：膝蓋微彎、雙手舉到頭上準備，擊球那一刻（0.45）往上一推、腳尖墊起來，再放下手
      const ready = EZ.io(seg(u, 0, 0.3)), push = EZ.o(seg(u, 0.38, 0.52)), down = EZ.io(seg(u, 0.72, 1));
      const up = ready * (1 - down), crouch = ready * (1 - push) * (1 - down), hop = s(seg(u, 0.4, 0.66) * Math.PI);
      p.bodyY = hop * 24 - crouch * 14;
      p.legF = [0.25 * crouch, 0.55 * crouch + 0.2 * hop]; p.legB = [-0.1 * crouch, 0.55 * crouch + 0.2 * hop];
      p.armF = [lerp(0.2, lerp(2.5, 2.95, push), up), lerp(0.2, lerp(1.2, 0.1, push), up)]; p.armB = [lerp(0.15, lerp(2.4, 2.85, push), up), lerp(0.2, lerp(1.2, 0.15, push), up)];
      p.head = -0.35 * up; p.expr = 'focus'; p.mouth = 0.3 * push * (1 - down); break;
    }
    case 'kick': {
      // 用腳踢：前腳往後抬（膝蓋彎），踢到球的那一刻（一半的時間）用力往前踢直，再收回來；手張開保持平衡、身體稍微往後仰
      const wind = EZ.io(seg(u, 0, 0.38)), hit = EZ.o(seg(u, 0.38, 0.52)), back = EZ.io(seg(u, 0.68, 1));
      const hip = lerp(lerp(0, -0.75, wind), 1.35, hit) * (1 - back), knee = lerp(lerp(0, 1.25, wind), 0.1, hit) * (1 - back);
      p.legF = [hip, knee]; p.legB = [-0.12 * (1 - back), 0.15 * (1 - back)];
      p.armF = [lerp(0.2, -0.7, wind) + hit * 0.9, 0.3]; p.armB = [lerp(0.2, 0.9, wind) - hit * 0.6, 0.4];
      p.lean = (0.08 * wind - 0.16 * hit) * (1 - back); p.expr = 'focus'; p.mouth = hit * (1 - back) * 0.5; break;
    }
    case 'pickup': {
      const k = s(seg(u, 0.1, 0.9) * Math.PI);
      p.lean = 0.85 * k; p.armF = [lerp(0.14, 0.25, k), 0]; p.legF = [0.3 * k, 0.5 * k]; p.legB = [-0.1, 0.5 * k]; p.bodyY = -16 * k; p.expr = 'neutral'; break;
    }
    case 'give':
      p.armF = [lerp(0.2, 1.35, EZ.o(seg(u, 0, 0.4))), 0.15]; p.lean = 0.06; p.expr = 'happy'; p.mouth = 0.4; break;
    case 'eat':
      p.armF = [lerp(0.8, 1.9, Math.max(0, s(tau * 6))), 2.2]; p.mouth = Math.max(0, s(tau * 12)) * 0.6; p.expr = 'yum'; break;
    case 'hug':
      p.armF = [1.45, 1.0]; p.armB = [1.35, 1.1]; p.lean = 0.12; p.expr = 'laugh'; break;
    case 'look':
      p.head = -0.05; p.expr = 'neutral'; break;
    case 'duck': {
      // 蹲下抱頭：很快蹲低，最後站起來
      const k = EZ.o(seg(u, 0, 0.2)) * (1 - EZ.io(seg(u, 0.82, 1)));
      p.legF = [lerp(0.06, 1.25, k), lerp(0, 2.2, k)]; p.legB = [lerp(-0.06, 0.5, k), lerp(0, 2.2, k)];
      p.bodyY = -62 * k; p.lean = 0.35 * k; p.armF = [lerp(0.2, 2.7, k), lerp(0.3, 2.4, k)]; p.armB = [lerp(-0.1, 2.5, k), lerp(0.3, 2.3, k)];
      p.head = 0.2 * k; p.expr = 'scared'; p.mouth = 0.5 * k; p.sq = 1 - 0.06 * k; break;
    }
    case 'build': {
      // 堆沙堡：跪蹲在沙堡旁邊，身體往前，兩隻手輪流往下拍沙子
      const k = EZ.o(seg(u, 0, 0.12)) * (1 - EZ.io(seg(u, 0.9, 1))), ph = tau * 7;
      p.legF = [lerp(0.06, 1.25, k), lerp(0, 2.2, k)]; p.legB = [lerp(-0.06, 0.5, k), lerp(0, 2.2, k)];
      p.bodyY = -62 * k; p.lean = 0.12 * k;
      p.armF = [lerp(0.2, 1.0 + 0.45 * Math.max(0, s(ph)), k), lerp(0.2, 0.25 + 0.3 * Math.max(0, s(ph)), k)];
      p.armB = [lerp(0.1, 0.9 + 0.45 * Math.max(0, -s(ph)), k), lerp(0.2, 0.25 + 0.3 * Math.max(0, -s(ph)), k)];
      p.head = 0.25 * k; p.expr = 'happy'; break;
    }
    case 'roll': {
      // 彎腰推雪球，腳原地小步走
      const ph = tau * 5;
      p.lean = 0.42; p.armF = [1.2 + 0.08 * s(ph), 0.25]; p.armB = [1.05 + 0.08 * s(ph), 0.3];
      p.legF = [0.25 * s(ph), Math.max(0, -s(ph)) * 0.4]; p.legB = [-0.25 * s(ph), Math.max(0, s(ph)) * 0.4];
      p.bodyY = -6 + Math.abs(s(ph)) * 3; p.expr = 'focus'; break;
    }
    case 'lift': {
      // 蹲低抱起，再撐到頭上
      const k = EZ.io(seg(u, 0, 0.5)), dip = s(seg(u, 0, 0.5) * Math.PI);
      p.armF = [lerp(0.9, 2.95, k), lerp(0.6, 0.15, k)]; p.armB = [lerp(0.8, 2.85, k), lerp(0.6, 0.2, k)];
      p.legF = [0.25 + 0.2 * dip, 0.6 * dip]; p.legB = [-0.25, 0.6 * dip]; p.bodyY = -20 * dip;
      p.lean = -0.05 * k; p.expr = 'focus'; p.mouth = 0.3 * k; break;
    }
    case 'water': {
      // 澆水：前手往前下方伸出去（拿著澆水壺），身體微微前傾，手輕輕來回晃
      const k = EZ.o(seg(u, 0, 0.12)) * (1 - EZ.io(seg(u, 0.9, 1)));
      p.armF = [lerp(0.14, 1.05 + 0.12 * s(tau * 3), k), lerp(0.2, 0.15, k)]; p.lean = 0.1 * k; p.head = 0.2 * k; p.expr = 'happy'; break;
    }
    case 'plant': {
      // 播種：蹲下，前手往地上放種子、按土，一下一下
      const k = EZ.o(seg(u, 0, 0.15)) * (1 - EZ.io(seg(u, 0.88, 1))), ph = Math.max(0, s(tau * 4));
      p.legF = [lerp(0.06, 1.2, k), lerp(0, 2.1, k)]; p.legB = [lerp(-0.06, 0.5, k), lerp(0, 2.1, k)];
      p.bodyY = -58 * k; p.lean = 0.2 * k; p.armF = [lerp(0.2, 0.9 + 0.3 * ph, k), lerp(0.2, 0.2 + 0.3 * ph, k)]; p.head = 0.3 * k; p.expr = 'happy'; break;
    }
    case 'harvest': {
      // 採收：彎腰抓住，用力往上拔起來，再彎下去拔下一個
      const ph = (tau % 1.25) / 1.25, down = s(seg(ph, 0, 0.45) * Math.PI / 2) * (1 - EZ.io(seg(ph, 0.55, 0.85)));
      p.lean = 0.9 * down; p.bodyY = -18 * down; p.legF = [0.3 * down, 0.5 * down]; p.legB = [-0.1, 0.5 * down];
      p.armF = [lerp(0.6, 0.2, down), 0.2]; p.armB = [lerp(0.5, 0.15, down), 0.2]; p.expr = down < 0.3 ? 'happy' : 'focus'; break;
    }
    case 'phone':
      // 講電話：前手拿手機貼在耳邊，嘴巴一張一合
      p.armF = [lerp(0.14, 0.3, EZ.o(seg(u, 0, 0.1))), lerp(0.2, 3.1, EZ.o(seg(u, 0, 0.1)))]; p.head = 0.06; p.mouth = Math.max(0, s(tau * 11)) * 0.6; p.expr = 'happy'; break;
    case 'push': {
      // 推東西：身體前傾，雙手往前推，腳原地出力小步
      const ph = tau * 4;
      p.lean = 0.38; p.armF = [1.45 + 0.06 * s(ph), 0.15]; p.armB = [1.35 + 0.06 * s(ph), 0.2];
      // 推地上矮的東西（箱子、垃圾桶）：彎腰更低，雙手往前下方壓在道具上
      if (ctx?.pushLow) { p.lean = 0.42; p.armF = [0.55 + 0.04 * s(ph), 0.1]; p.armB = [0.48 + 0.04 * s(ph), 0.14]; }
      p.legF = [0.35 + 0.15 * s(ph), Math.max(0, -s(ph)) * 0.35]; p.legB = [-0.35 - 0.15 * s(ph), Math.max(0, s(ph)) * 0.35];
      p.bodyY = -6; p.expr = 'focus'; p.mouth = 0.2; break;
    }
    case 'read': {
      // 看報紙、看書：雙手在胸前拿著攤開，低頭看，頭跟著一行一行輕輕移動；每 2.8 秒翻一頁（前手往前翻過去再收回來）
      // pageFlip：這一頁翻到哪裡（0 還沒翻、1 翻完；3D 的報紙照這個把右頁翻到左邊）
      const k = EZ.o(seg(u, 0, 0.12)), pg = (tau % 2.8) / 2.8, fp = tau > 1 && pg > 0.76 ? seg(pg, 0.76, 1) : 0, flip = s(fp * Math.PI);
      p.pageFlip = EZ.io(fp);
      p.armF = [lerp(0.14, 0.62 + 0.45 * flip, k), lerp(0.2, 1.35 - 0.35 * flip, k)];
      p.armB = [lerp(-0.12, 0.5, k), lerp(0.2, 1.45, k)];
      p.head = lerp(p.head, 0.22 + 0.04 * s(tau * 1.6), k); p.expr = 'neutral'; p.mouth = 0; break;
    }
    case 'hula': {
      // 玩呼拉圈：腰繞圈（側面看是一前一後推，呼拉圈繞著腰轉一圈推一下），腿照腰的位移補回來、腳踩在原地；
      // 膝蓋微彎，兩腳一前一後站穩，跟著扭腰交替出力，身體一圈上下起伏兩次；上身和頭往反方向擺一點，看起來是腰在動、頭不動；
      // 雙手往前平舉、手肘微彎保持平衡（在臉的下面，不擋到臉），跟著扭腰輕輕晃
      // hula 是呼拉圈的相位（drawPerson 照這個畫圈），hipX 是腰往前（＋）後（－）的位移
      const k = EZ.o(seg(u, 0, 0.1)), ph = tau * HULA_SPIN * TAU, hx = -7 * c(ph) * k, alt = 0.09 * s(ph) * k;
      p.hula = ph; p.hipX = hx; p.lean = 0.07 * c(ph) * k; p.head = -0.06 * c(ph) * k;
      p.bodyY = (-4 + 1.5 * c(2 * ph)) * k;
      p.legF = [0.12 * k - hx / 106 + alt * 0.4, (0.12 + alt) * k + 0.001]; p.legB = [-0.1 * k - hx / 106 - alt * 0.4, (0.12 - alt) * k + 0.001];
      p.armF = [lerp(0.14, 1.45 + 0.05 * s(ph), k), lerp(0.2, 0.35, k)]; p.armB = [lerp(-0.12, 1.2 + 0.05 * s(ph + 1), k), lerp(0.2, 0.5, k)];
      p.expr = 'happy'; p.mouth = 0.2; break;
    }
    default: break;
  }
  return p;
}

/** 手提包（2D）：握把從手往下，包身吊在下面，永遠往正下方垂 */
function drawHandbag(pt, T, hand, S, color, key) {
  const [x, y] = hand, w = 30 * S, top = y + 16 * S, h = 24 * S;
  const handle = [];
  for (let i = 0; i <= 12; i++) { const t = Math.PI * (i / 12); handle.push([x - Math.cos(t) * w * 0.3, top - Math.sin(t) * 18 * S]); }
  pt.line(T(handle), shade(color, -0.3), 4 * S, { key: key + 'hbH' });
  pt.fill(T([[x - w / 2, top], [x + w / 2, top], [x + w / 2 + 2 * S, top + h], [x - w / 2 - 2 * S, top + h]]), color, { key: key + 'hb' });
  pt.fill(T([[x - w / 2, top], [x + w / 2, top], [x + w / 2, top + h * 0.38], [x - w / 2, top + h * 0.38]]), shade(color, -0.16), { key: key + 'hbF' });
  pt.fill(T(circlePts(x, top + h * 0.38, 2.6 * S, 8)), '#d8b24a', { key: key + 'hbC' });
}

/** 頭上的配件（2D）：眼鏡、墨鏡畫在眼睛上，耳機畫在頭頂與耳朵，帽子蓋在頭頂 */
function drawHeadAccessory(pt, acc, T, tr, hc, R, p, f, key) {
  const s = R / 60, sx = Math.sign(p.sx || 1);
  if (acc.kind === 'cap' || acc.kind === 'beanie') {
    // 帽身是頭頂的半圓（跟著頭轉），棒球帽多一片往臉前方的帽簷，毛帽多一圈反摺和毛球
    const a = p.lean + p.head, cs = Math.cos(a), sn = Math.sin(a);
    const rot = (P) => P.map(([x, y]) => [hc[0] + x * cs - y * sn, hc[1] + x * sn + y * cs]);
    const beanie = acc.kind === 'beanie', base = -R * (beanie ? 0.3 : 0.38), h = R * (beanie ? 1.32 : 1.18), w = R * 1.08;
    const dome = [];
    for (let i = 0; i <= 24; i++) { const t = Math.PI * (i / 24); dome.push([-Math.cos(t) * w, base - Math.sin(t) * (h + base)]); }
    pt.fill(T(rot(dome)), acc.color, { key: key + 'hat' });
    const dark = shade(acc.color, -0.18);
    if (beanie) {
      pt.fill(T(rot(capsulePts(-w * 1.02, base, w * 1.02, base, R * 0.15, R * 0.15, 10))), dark, { key: key + 'hatR' });
      pt.fill(T(rot(circlePts(0, -h - R * 0.08, R * 0.22, 14))), '#f2eee6', { key: key + 'hatP' });
    } else {
      pt.fill(T(rot([[w * 0.35, base - R * 0.06], [w * 1.62, base + R * 0.04], [w * 1.6, base + R * 0.14], [w * 0.3, base + R * 0.1]])), dark, { key: key + 'hatB' });
      pt.fill(T(rot(circlePts(0, -h + R * 0.02, R * 0.08, 10))), dark, { key: key + 'hatK' });
    }
    return;
  }
  if (acc.kind === 'crown') {
    // 皇冠：頭頂一圈金色鋸齒（跟著頭轉），正面一顆紅寶石
    const a = p.lean + p.head, cs = Math.cos(a), sn = Math.sin(a);
    const rot = (P) => P.map(([x, y]) => [hc[0] + x * cs - y * sn, hc[1] + x * sn + y * cs]);
    const w = R * 0.62, b = -R * 0.88, hh = R * 0.42, P = [[-w, b]];
    for (let i = 0; i <= 4; i++) { const x = -w + (2 * w * i) / 4; P.push([x, b - hh]); if (i < 4) P.push([x + w / 4, b - hh * 0.45]); }
    P.push([w, b]);
    pt.fill(T(rot(P)), acc.color, { key: key + 'crown' });
    pt.fill(T(rot(circlePts(0, b - hh * 0.3, R * 0.09, 10))), '#d23a4a', { key: key + 'crownG' });
    return;
  }
  if (acc.kind === 'earmuffs') {
    // 耳罩：細細的頭帶跨過頭頂，耳朵上一團毛毛
    const band = [];
    for (let i = 0; i <= 16; i++) { const a = Math.PI * (1 + i / 16); band.push([hc[0] + Math.cos(a) * R * 1.0, hc[1] + R * 0.05 + Math.sin(a) * R * 1.1]); }
    pt.line(T(band), shade(acc.color, -0.25), 5 * s, { key: key + 'emB' });
    for (const sx of [-1, 1]) pt.fill(T(circlePts(hc[0] + sx * R * 0.98, hc[1] + R * 0.12, R * 0.3, 14)), acc.color, { key: key + 'emC' + sx });
    return;
  }
  if (acc.kind === 'headphones') {
    // 臉朝前：頭帶跨過頭頂，左右兩邊各一個耳罩
    const band = [];
    for (let i = 0; i <= 16; i++) { const a = Math.PI * (1 + i / 16); band.push([hc[0] + Math.cos(a) * R * 1.02, hc[1] + R * 0.05 + Math.sin(a) * R * 1.12]); }
    pt.line(T(band), '#2b2730', 8 * s, { key: key + 'hpB' });
    for (const sx of [-1, 1]) pt.fill(T(ellipsePts(hc[0] + sx * R * 1.0, hc[1] + R * 0.12, R * 0.17, R * 0.28, -p.lean, 14)), acc.color, { key: key + 'hpC' + sx });
    return;
  }
  // 眼睛的位置和 painter.js 的 defaultFace 一樣
  const c = tr([hc[0] + R * 0.2, hc[1] + R * 0.12]), ff = f * sx, gap = 22 * s, rot = (p.rot || 0) * f;
  const at = (dx, dy) => [c[0] + dx * Math.cos(rot) - dy * Math.sin(rot), c[1] + dx * Math.sin(rot) + dy * Math.cos(rot)];
  const ex = [-gap, gap].map((d) => d + 6 * s * ff);
  // 鏡框比眼睛（最大到睜大眼 8×11、睫毛到 13）大一圈，不壓到眼睛；兩邊同一高度
  const lx = 16 * s, lyR = 14 * s;
  const ring = (cx) => { const P = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2; P.push(at(cx + Math.cos(a) * lx, -1 * s + Math.sin(a) * lyR)); } return P; };
  if (acc.kind === 'snorkel') {
    // 蛙鏡：一片大鏡片蓋住兩眼（淡藍透明），粗鏡框，頭帶繞到後腦；呼吸管從嘴巴往後彎、沿著頭的側邊伸到頭頂上
    const tube = [[ff * 0.1, 0.42], [-ff * 0.05, 0.56], [-ff * 0.4, 0.5], [-ff * 0.6, 0.2], [-ff * 0.66, -0.6], [-ff * 0.66, -1.45]].map(([x, y]) => at(x * R, y * R));
    pt.line(tube, acc.color, 8 * s, { key: key + 'snT', noJitter: true });
    pt.fill(rectAt(at, -ff * 0.66 * R, -R * 1.45 - 3 * s, 6 * s, 5 * s), shade(acc.color, -0.35), { key: key + 'snC', outline: false, flat: true });
    pt.fill(rectAt(at, ff * 0.12 * R, 0.42 * R, 6 * s, 5 * s), '#2b2d42', { key: key + 'snM', outline: false, flat: true });
    const x0 = Math.min(...ex) - lx * 1.05, x1 = Math.max(...ex) + lx * 1.05, y0 = -lyR * 1.15 - 1 * s, y1 = lyR * 1.1;
    const lens = [];
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2, cx2 = (x0 + x1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
      const k = 0.35; // 圓角矩形：超橢圓
      lens.push(at(cx2 + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** k * rx, (y0 + y1) / 2 + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** k * ry));
    }
    pt.fill(lens, 'rgba(160,220,255,0.45)', { key: key + 'snL', outline: false, flat: true });
    pt.line(lens, '#2b2d42', 5 * s, { key: key + 'snF', noJitter: true });
    const back = ff > 0 ? x0 : x1;
    pt.line([at(back, -2 * s), at(back - ff * 26 * s, -6 * s)], '#2b2d42', 6 * s, { key: key + 'snS', noJitter: true });
    return;
  }
  for (const [i, cx] of ex.entries()) {
    if (acc.kind === 'sunglasses') pt.fill(ring(cx), '#18181c', { key: key + 'sg' + i, outline: false, flat: true });
    pt.line(ring(cx), acc.color, 3 * s, { key: key + 'gl' + i, noJitter: true });
  }
  pt.line([at(ex[0] + lx, -4 * s), at(ex[1] - lx, -4 * s)], acc.color, 3 * s, { key: key + 'glB', noJitter: true });
  // 鏡腳：後腦那一側水平往耳朵（和鏡框同高，不往下斜）
  const back = ff > 0 ? ex[0] - lx : ex[1] + lx;
  pt.line([at(back, -4 * s), at(back - ff * 14 * s, -4 * s)], acc.color, 3 * s, { key: key + 'glT', noJitter: true });
}

/** 獨木舟划一下（左右各一槳）的秒數（和 compile.js 的 KAYAK.stroke 一樣） */
export const KAYAK_STROKE = 1.3;
export { SUP_STROKE, PEDAL_STROKE, supLift, supPull };

/** 以 at（臉的座標，會跟著頭轉）為準的小矩形：中心 (x, y)、半寬 w、半高 h */
const rectAt = (at, x, y, w, h) => [at(x - w, y - h), at(x + w, y - h), at(x + w, y + h), at(x - w, y + h)];

/** 動物（貓、狗）的姿勢 */
export function animalPose(act, tau, u, ctx) {
  const s = Math.sin;
  const p = { bodyY: Math.sin(ctx.time * 2.4) * 1.5, ph: 0, amp: 0, tilt: 0, rot: 0, head: 0, legs: [0, 0, 0, 0], tail: 0.4 + 0.1 * s(ctx.time * 2), wag: 0, sit: 0, lie: 0, expr: 'neutral', mouth: 0, sx: 1, sq: 1, headDown: 0 };
  const gait = (amp, bounce, stride) => {
    const ph = (ctx.dist / stride) * TAU;
    p.legs = [amp * s(ph), -amp * s(ph), -amp * s(ph + 0.6), amp * s(ph + 0.6)];
    p.bodyY = Math.abs(s(ph)) * bounce; p.tail = 0.6;
    p.ph = ph; p.amp = amp; // 全身動物（drawCritter）用步伐相位做跳動、搖擺
  };
  switch (act) {
    case 'walk': if (ctx.moving) gait(0.4, 3, 110); break;
    case 'run': case 'chase': case 'flee':
      if (ctx.moving) { gait(0.85, 10, 150); p.tilt = 0.06; }
      p.expr = act === 'flee' ? 'scared' : act === 'chase' ? 'focus' : 'happy'; p.tail = 1.2; break;
    case 'sneak': if (ctx.moving) gait(0.3, 1, 90); p.bodyY -= 12; p.tail = -0.1; p.expr = 'sly'; break;
    case 'jump': {
      const air = u >= 0.2 && u <= 0.88 ? s(((u - 0.2) / 0.68) * Math.PI) : 0;
      p.bodyY = air * 120; p.legs = [0.8 * air, 0.8 * air, -0.8 * air, -0.8 * air]; p.tilt = -0.25 * s(u * TAU); p.expr = 'happy'; p.tail = 1.3;
      { const crouch = u < 0.2 ? s((u / 0.2) * Math.PI) : u > 0.88 ? s(((u - 0.88) / 0.12) * Math.PI) : 0;
        p.sq = 1 - 0.14 * crouch + 0.1 * (u > 0.2 && u < 0.45 ? s(((u - 0.2) / 0.25) * Math.PI) : 0); }
      break;
    }
    case 'wave': case 'cheer': case 'dance': case 'laugh':
      p.wag = 1; p.bodyY = Math.max(0, s(tau * (act === 'dance' ? 7 : 9))) * (act === 'wave' ? 6 : 20); p.expr = 'happy'; p.mouth = act === 'laugh' ? 1 : 0.6;
      if (act === 'dance') p.tilt = 0.12 * s(tau * 7); break;
    case 'talk': p.mouth = Math.max(0, s(tau * 14)) * 0.9; p.head = -0.15; p.wag = 0.4; break;
    case 'cry': p.head = 0.35; p.tail = -0.4; p.expr = 'cry'; p.mouth = 0.4; break;
    case 'angry': p.tilt = -0.08; p.bodyY -= 6; p.tail = 1.5; p.expr = 'angry'; p.mouth = 0.7; break;
    case 'surprised': p.bodyY = s(seg(u, 0, 0.5) * Math.PI) * 50; p.tail = 1.6; p.expr = 'wow'; p.mouth = 0.8; break;
    case 'think': case 'shrug': p.head = -0.3; p.expr = 'think'; if (act === 'shrug') p.tilt = 0.1; break;
    case 'point': case 'look': case 'give': p.head = -0.1; p.expr = 'focus'; p.wag = 0.3; break;
    case 'sit': p.sit = EZ.io(seg(u, 0, 0.3)); p.wag = 0.3; p.expr = 'happy'; break;
    case 'sleep': p.lie = EZ.io(seg(u, 0, 0.3)); p.expr = 'sleep'; p.tail = -0.2; break;
    case 'fall': p.rot = (EZ.o(seg(u, 0, 0.3)) - EZ.io(seg(u, 0.78, 1))) * 1.4; p.expr = 'dizzy'; break;
    case 'spin': p.sx = Math.cos(u * TAU * 2); p.wag = 1; p.expr = 'happy'; break;
    case 'throw': case 'kick': case 'shoot': case 'dribble': case 'trick': case 'volley': { const k = seg(u, 0.2, 0.5); p.head = -0.5 * s(k * Math.PI); p.tilt = -0.1 * s(k * Math.PI); p.expr = 'focus'; break; }
    case 'pickup': case 'eat': { const k = s(seg(u, 0.1, 0.9) * Math.PI); p.headDown = act === 'eat' ? 0.8 + 0.2 * s(tau * 12) : k; p.wag = 0.6; p.expr = act === 'eat' ? 'yum' : 'neutral'; break; }
    case 'hug': p.tilt = 0.08; p.wag = 1; p.expr = 'laugh'; break;
    default: break;
  }
  if (p.wag) p.tail = 0.9 + 0.5 * s(ctx.time * 22) * p.wag;
  return p;
}

/** 兩個姿勢之間的混合（換動作時用，避免瞬間跳動） */
export function blendPose(a, b, k) {
  if (k >= 1) return b;
  const out = { ...b };
  for (const key of Object.keys(b)) {
    const va = a[key], vb = b[key];
    if (typeof vb === 'number' && typeof va === 'number') out[key] = lerp(va, vb, k);
    else if (Array.isArray(vb) && Array.isArray(va)) out[key] = vb.map((v, i) => lerp(va[i] ?? v, v, k));
  }
  return out;
}

// ======================================================================
//  畫出角色（透過畫風提供的 painter）
// ======================================================================
/**
 * @param {object} pt painter：pt.fill(points, color, opts)、pt.line(points, color, width, opts)、pt.face(...)
 * @param {object} ch 劇本角色
 * @param {{x:number, facing:number, pose:object, hold?:object, t:number}} st
 * @returns {{head:[number,number], hand:[number,number], top:number}} 錨點（道具、對話框、特效用）
 */
export function drawCharacter(pt, ch, st, drawProp) {
  if (ch.kind === 'person') return drawPerson(pt, ch, st, drawProp);
  return (ch.critter && drawCritter(pt, ch, st, drawProp)) || drawAnimal(pt, ch, st, drawProp);
}

/**
 * 全身動物（Fluent 圖，engine/critters.js）：沒有骨架，整張圖靠移動方式與擠壓伸展表現動作。
 * 姿勢沿用 animalPose：bodyY（跳起）、tilt/rot（傾斜、跌倒）、sq/sx（擠壓、轉圈）、lie/sit（躺、坐），
 * 走路時的步伐相位 ph、幅度 amp 轉成各物種的動法。圖片還沒載入時回傳 null（先畫成狗）。
 */
function drawCritter(pt, ch, st, drawProp) {
  const C = CRITTERS[ch.critter], p = st.pose, t = st.t ?? 0, f = st.facing;
  const flip = (p.sx ?? 1) < 0 ? -1 : 1;
  // 畫風可以換一套動物圖，沒有時用平面版
  const img = pt.style?.critterArt?.(ch.critter, f * flip) ?? critterArt(ch.critter, f * flip);
  if (!C || !img) return null;
  const S = sizeK(ch) * ANIMAL_SCALE * CHAR_SCALE;
  const H0 = C.h * S, W0 = H0 * img.width / img.height;
  // 走路（amp 0.4）也要看得出跳動，所以幅度不要和跑步差太多
  const ph = p.ph ?? 0, a0 = Math.min(1, (p.amp ?? 0) / 0.85), amp = a0 > 0.01 ? 0.6 + 0.4 * a0 : 0, s = Math.sin;
  let lift = (p.bodyY ?? 0) * S, rot = ((p.rot ?? 0) + (p.tilt ?? 0)) * f, sq = (p.sq ?? 1) * (1 + 0.025 * s(t * 2.4 + ch.id.length));
  let stretch = 1, dx = 0;
  const hopK = Math.abs(s(ph));
  switch (C.move) {
    case 'hop': // 一跳一跳：離地時拉長、落地時壓扁
      lift += hopK * amp * 46 * S;
      sq *= 1 + amp * (hopK > 0.35 ? 0.1 * hopK : -0.16 * (1 - hopK / 0.35));
      rot += -0.12 * amp * s(ph * 2) * f;
      break;
    case 'waddle': // 左右搖擺走
      rot += s(ph) * (0.1 + 0.08 * amp) * Math.min(1, amp * 3);
      lift += hopK * amp * 8 * S;
      sq *= 1 - 0.05 * amp * (1 - hopK);
      break;
    case 'walk': // 大步走：上下起伏、身體微微前傾
      lift += hopK * amp * 12 * S;
      rot += 0.04 * amp * f + 0.03 * s(ph * 2) * amp;
      break;
    case 'slide': // 伸縮滑行：前後拉長、壓扁
      stretch = 1 + 0.12 * amp * s(ph * 2);
      sq *= 1 - 0.08 * amp * s(ph * 2);
      break;
    case 'fly': { // 在空中，拍翅膀（上下壓扁）
      const flap = s(t * (amp > 0.05 ? 20 : 11));
      lift += (C.lift ?? 140) * S * (1 - (p.lie ?? 0) * 0.9 - (p.sit ?? 0) * 0.9) + s(t * 2.6) * 10 * S;
      sq *= 1 + 0.08 * flap; stretch = 1 - 0.06 * flap;
      rot += 0.1 * amp * f;
      break;
    }
    case 'swim': { // 在半空中游：上下起伏、身體像波浪擺動
      lift += ((C.lift ?? 60) + (ch.swimY ?? 0)) * S * (1 - (p.lie ?? 0) * 0.8) + s(t * 2.4) * 12 * S;
      rot += s(t * 3 + ph) * (0.06 + 0.08 * amp);
      stretch = 1 + 0.05 * s(t * 6 + ph * 2) * (0.5 + amp);
      break;
    }
    default: break;
  }
  // 情緒：生氣發抖、哭泣垂頭、躺下壓扁、坐下矮一點
  if (p.expr === 'angry') dx += s(t * 60) * 3 * S;
  if (p.expr === 'cry') sq *= 0.93 + 0.02 * s(t * 8);
  sq *= 1 - 0.22 * (p.lie ?? 0) - 0.08 * (p.sit ?? 0);
  if (p.lie && C.move !== 'fly' && C.move !== 'swim') rot += 0.12 * p.lie * f;
  // 說話：身體隨嘴巴輕輕伸縮
  sq *= 1 + 0.05 * (p.mouth ?? 0);
  const sx = Math.max(0.15, Math.abs(p.sx ?? 1)) * stretch / Math.sqrt(sq);
  const X = st.x + dx, base = GROUND - lift;
  const c = pt.ctx;
  c.save();
  c.translate(X, base); c.rotate(rot); c.scale(sx, sq);
  c.drawImage(img, -W0 / 2, -H0, W0, H0);
  c.restore();
  // 錨點：頭在前上方、嘴在前面（拿東西的位置）
  const W = W0 * sx, H = H0 * sq;
  const head = [X + f * W * 0.25, base - H * 0.8];
  const mouth = [X + f * W * 0.42, base - H * 0.45];
  if (st.hold && drawProp) drawProp(st.hold, mouth[0], mouth[1] + 10 * S, S * 0.8, f);
  return { head, hand: mouth, top: base - H, scale: S, mouth };
}

/**
 * 呼拉圈的前後半圈（局部座標，面向右）：圈在腰的高度，從側面斜斜往下看是一個扁橢圓；
 * 圈繞著腰轉，圈心在腰的相反邊（腰往前頂時圈往後甩），前後轉時跟著上下歪一點
 */
function hulaRing(hip, neck, S, ph) {
  const w = [lerp(hip[0], neck[0], 0.3), lerp(hip[1], neck[1], 0.3)], rx = 64 * S, ry = 17 * S, off = 24 * S;
  const cx = w[0] + off * Math.cos(ph), cy = w[1] + 4 * S, tilt = 0.12 * Math.sin(ph);
  const pts = (a0, a1) => { const P = []; for (let i = 0; i <= 18; i++) { const a = a0 + ((a1 - a0) * i) / 18, x = Math.cos(a) * rx, y = Math.sin(a) * ry; P.push([cx + x, cy + y + x * tilt]); } return P; };
  return { back: pts(Math.PI, Math.PI * 2), front: pts(0, Math.PI) };
}
function drawPerson(pt, ch, st, drawProp) {
  const S = sizeK(ch) * CHAR_SCALE, f = st.facing, p = st.pose, key = ch.id;
  const thigh = 54 * S, shin = 52 * S, torso = 92 * S;
  const R = 60 * S, upper = 46 * S, fore = 44 * S;
  const legEnd = (l) => { const k = dir(l[0]), kn = dir(l[0] - l[1]); return k[1] * thigh + kn[1] * shin; };
  const reach = Math.max(legEnd(p.legF), legEnd(p.legB));
  const sitDrop = (p.sitK ?? 0) * 0;
  let hipY = GROUND - reach - p.bodyY * S - sitDrop;
  // 坐在椅子上（seatH：椅面高度）時屁股落在椅面；沒有椅子（動物以外不會發生）時坐在地上
  if (p.sitK) hipY = GROUND - lerp(reach, p.seatH ?? 36 * S, p.sitK) - p.bodyY * 0;
  const X = st.x;
  // 局部座標（面向右），最後依 facing 鏡射、依 rot 繞腳底旋轉
  const pivot = [X, GROUND], swimMid = reach + torso * 0.45;
  // 擠壓伸展：以腳底為基準垂直縮放，水平反向補償，體積看起來不變
  const sq = p.sq ?? 1, sqX = 1 / Math.sqrt(sq);
  const tr = ([x, y]) => {
    let lx = (x - X) * f * p.sx * sqX * (ch.look?.wk ?? 1), ly = GROUND - (GROUND - y) * sq;
    if (p.rot) {
      const c = Math.cos(p.rot * f), s = Math.sin(p.rot * f), dx = lx, dy = ly - pivot[1];
      lx = dx * c - dy * s; ly = pivot[1] + dx * s + dy * c;
    }
    // 游泳：趴平後把身體中段移回原本的位置，再浮到水面
    if (p.swim) { lx -= f * swimMid * Math.sin(p.rot); ly -= (st.swimUp ?? 0) * S; }
    return [X + lx, ly];
  };
  const T = (P) => P.map(tr);
  const hip = [X + (p.hipX ?? 0) * S, hipY];
  const neck = [hip[0] + Math.sin(p.lean) * torso, hipY - Math.cos(p.lean) * torso];
  const sh = [lerp(hip[0], neck[0], 0.86), lerp(hip[1], neck[1], 0.86)];
  const limb = (o, a, l1, l2, bendSign) => {
    const d1 = dir(a[0]), e = [o[0] + d1[0] * l1, o[1] + d1[1] * l1];
    const d2 = dir(a[0] + bendSign * a[1]), h = [e[0] + d2[0] * l2, e[1] + d2[1] * l2];
    return [e, h];
  };
  const hipF = [hip[0] + 6 * S, hip[1]], hipB = [hip[0] - 8 * S, hip[1]];
  const [kneeF, footF] = limb(hipF, p.legF, thigh, shin, -1);
  const [kneeB, footB] = limb(hipB, p.legB, thigh, shin, -1);
  const shF = [sh[0] + 4 * S, sh[1]], shB = [sh[0] - 10 * S, sh[1] + 4 * S];
  const [elF, handF] = limb(shF, p.armF, upper, fore, 1);
  const [elB, handB] = limb(shB, p.armB, upper, fore, 1);
  const SKIN = ch.look?.skin ?? SKIN0, skirt = skirtOf(ch.look);
  // 穿裙子：腿換成膚色（套裝窄裙的小腿和外套同色，像褲襪，和 3D 一樣）；長大衣的下擺裡面還是褲子
  const outfit = ch.color, sleeve = shade(outfit, -0.12), pants = skirt && !skirt.coat ? (skirt.legs ? SKIN : ch.color) : ch.pants, shoe = ch.look?.shoes ?? '#3a2f38';
  const legW = 15 * S, armW = 13 * S;
  // 球衣：足球隊服短袖、籃球背心無袖，都穿短褲（露出來的手腳畫膚色）
  const kit = KITS[ch.look?.outfit];
  const armUp = kit?.sleeveless ? SKIN : outfit, armLo = kit ? SKIN : outfit, legLo = kit ? SKIN : null;
  // 泳裝：男生打赤膊（身體膚色、大腿是泳褲），女生連身泳衣（大腿露出來）
  const male = ch.look?.gender !== 'female', top = kit?.swim && male ? SKIN : outfit, legUp = kit?.swim && !male ? SKIN : null;

  // 呼拉圈：套在腰上繞著轉；後半圈畫在身體後面、前半圈畫在身體前面（手上不再畫）
  // 衣服圖案（print.js）：a → b 是布料的上下方向，圖案跟著身體傾斜、跟著手臂轉；胸前的圖只印在身體上
  const print = printOf(ch.look), chest = print && isEmblem(print.kind);
  const printOn = (P, a, b, size = 34 * S) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
    print2d(pt.ctx, ch.look, P, tr(a), tr([a[0] + u[1], a[1] - u[0]]), tr([a[0] + u[0], a[1] + u[1]]), size);
  };
  const sleeved = print && !chest, pj = sleeved && (ch.look.outfit === 'pajamas' || ['suit', 'tuxedo', 'uniform'].includes(ch.look.outfit)); // 褲子也印：睡衣、西裝
  const limbOf = (a, b, w, col, k, on, o = {}) => { const P = T(capsulePts(...a, ...b, w)); pt.fill(P, col, { key: key + k, ...o }); if (on) printOn(P, a, b); };

  const hoop = st.hold?.kind === 'hulahoop' && p.hula != null ? hulaRing(hip, neck, S, p.hula) : null;
  const ringCol = st.hold?.color ?? '#f04f8a';
  const drawRing = (half) => {
    const P = hoop[half];
    pt.line(T(P), ringCol, 9 * S, { key: key + 'hoop' + half });
    // 條紋：每隔一段蓋一小段黃色
    for (let i = 1; i + 2 < P.length; i += 4) pt.line(T(P.slice(i, i + 2)), '#f2c230', 8 * S, { key: key + 'hoopS' + half + i, outline: false });
  };
  if (hoop) drawRing('back');
  // 後方四肢
  limbOf(shB, elB, armW, armUp === outfit ? sleeve : shade(SKIN, -0.08), 'aB1', sleeved && armUp === outfit, { z: 'back' });
  limbOf(elB, handB, armW * 0.92, armLo === outfit ? sleeve : shade(SKIN, -0.08), 'aB2', sleeved && armLo === outfit, { z: 'back' });
  const mitt = ch.look ? accessoriesOf(ch.look).find((a) => a.kind === 'mittens') : null;
  // 連指手套：手換成圓圓的毛線手套，手腕一圈反摺
  const drawHand = (h, e, r, col, k) => {
    if (!mitt) return pt.fill(T(circlePts(...h, r, 14)), col, { key: key + k });
    const d = Math.hypot(h[0] - e[0], h[1] - e[1]) || 1, u = [(h[0] - e[0]) / d, (h[1] - e[1]) / d], c = [h[0] + u[0] * r * 0.25, h[1] + u[1] * r * 0.25];
    pt.fill(T(circlePts(c[0], c[1], r * 1.2, 14)), k === 'hB' ? shade(mitt.color, -0.1) : mitt.color, { key: key + k });
    pt.fill(T(capsulePts(h[0] - u[0] * r * 0.9 - u[1] * r, h[1] - u[1] * r * 0.9 + u[0] * r, h[0] - u[0] * r * 0.9 + u[1] * r, h[1] - u[1] * r * 0.9 - u[0] * r, r * 0.42, r * 0.42, 8)), shade(mitt.color, -0.2), { key: key + k + 'c' });
  };
  drawHand(handB, elB, 11 * S, shade(SKIN, -0.08), 'hB');
  limbOf(hipB, kneeB, legW, shade(legUp ?? pants, -0.15), 'lB1', pj);
  limbOf(kneeB, footB, legW * 0.92, shade(legLo ?? pants, -0.15), 'lB2', pj);
  pt.fill(T(ellipsePts(footB[0] + 8 * S, footB[1] - 4 * S, 18 * S, 10 * S, 0, 16)), shoe, { key: key + 'sB' });
  // 手繪繪本風：頭換成 Open Peeps 的手繪頭與表情臉（style.headArt，engine/peeps.js）
  const peep = pt.style.headArt?.(ch, p.expr, p.mouth) ?? null;
  if (ch.hair === 'long' && !peep) pt.fill(T(ellipsePts(neck[0] - 12 * S, neck[1] - R * 0.6, R * 0.95, R * 1.25, -p.lean, 28)), ch.hairColor, { key: key + 'hl', role: 'hair' });
  // 辮子、雙辮子後面那條：垂在背後，畫在身體後面
  if (!peep) drawTails(pt, ch, T, [neck[0] + Math.sin(p.lean + p.head) * R * 0.86, neck[1] - Math.cos(p.lean + p.head) * R * 0.86], R, p, 'behind');
  // 服裝的男女差別配件（looks.js 的 GENDER_STYLE）
  const extras = ch.look ? extrasOf(ch.look) : [];
  const hasEx = (k) => extras.find((e) => e[0] === k)?.[1];
  const along = (t, dx) => [lerp(hip[0], neck[0], t) + dx * S, lerp(hip[1], neck[1], t)]; // 身體中線上的點，往前 dx
  if (hasEx('cape')) pt.fill(T([along(0.97, 2), along(0.97, -20), [hip[0] - 44 * S, hip[1] + (thigh + shin) * 0.85], [hip[0] - 2 * S, hip[1] + (thigh + shin) * 0.85]]), hasEx('cape'), { key: key + 'cape', role: 'outfit' });
  if (hasEx('tails')) pt.fill(T([along(0.08, -10), along(0.08, -18), [hip[0] - 26 * S, hip[1] + thigh * 0.95], [hip[0] - 14 * S, hip[1] + thigh * 0.8]]), hasEx('tails'), { key: key + 'tails', role: 'outfit' });
  // 配件（looks.js 的 accessoriesOf，可以同時好幾個）：背包畫在身體後面
  const accs = wornOf(ch);
  const accOf = (k) => accs.find((a) => a.kind === k);
  let acc = accOf('backpack');
  if (acc) {
    const [x0, y0] = along(0.82, -22), [x1, y1] = along(0.42, -22);
    pt.fill(T(capsulePts(x0 - 8 * S, y0 + 6 * S, x1 - 8 * S, y1, 17 * S, 17 * S, 10)), acc.color, { key: key + 'bag', role: 'outfit' });
    pt.fill(T(capsulePts(x0 - 22 * S, y0 + 36 * S, x1 - 20 * S, y1 - 4 * S, 7 * S, 7 * S, 8)), shade(acc.color, -0.18), { key: key + 'bagP' });
  }
  // 身體
  // 角色建立的性別：女生身體窄一點、男生寬一點
  const tw = ch.look?.gender === 'female' ? 0.9 : ch.look?.gender === 'male' ? 1.06 : 1;
  const trunk = T(capsulePts(...hip, ...[lerp(hip[0], neck[0], 0.82), lerp(hip[1], neck[1], 0.82)], 34 * S * tw, 30 * S * tw, 12));
  pt.fill(trunk, top, { key: key + 'torso', role: 'outfit' });
  const printTrunk = (t, dx, size) => { const c = along(t, dx); printOn(trunk, c, [c[0] + hip[0] - neck[0], c[1] + hip[1] - neck[1]], size * S); };
  // 胸前的圖：手垂在胸前會擋住，和領帶一樣等手臂畫完再印；抬手、留長鬍子時照順序印在身體上
  const lateChest = chest && Math.abs(p.armF[0]) < 0.6 && ch.look.beard !== 'long';
  if (sleeved && top === outfit) printTrunk(0.6, 0, 34);
  else if (chest && !lateChest && top === outfit) printTrunk(0.62, 11, 36);
  if (top !== outfit) pt.fill(T(capsulePts(...hip, ...[lerp(hip[0], neck[0], 0.08), lerp(hip[1], neck[1], 0.08)], 34.5 * S * tw, 34 * S * tw, 12)), pants, { key: key + 'trunks', role: 'outfit' }); // 泳褲
  else pt.fill(T(ellipsePts(neck[0], neck[1] + 6 * S, 18 * S, 9 * S, p.lean, 14)), shade(outfit, 0.25), { key: key + 'collar' });
  // 高領毛衣：脖子一圈高領；羽絨外套：毛毛領（頭畫在後面會蓋住上緣）
  if (hasEx('turtleneck')) {
    pt.fill(T(capsulePts(neck[0], neck[1] + 8 * S, neck[0] + Math.sin(p.lean) * 14 * S, neck[1] - 12 * S, 17 * S, 15 * S, 12)), shade(hasEx('turtleneck'), -0.04), { key: key + 'turtle', role: 'outfit' });
    pt.line(T([[neck[0] - 15 * S, neck[1] - 2 * S], [neck[0] + 16 * S, neck[1] - 2 * S]]), shade(hasEx('turtleneck'), -0.2), 2.5 * S, { key: key + 'turtleR' });
  }
  if (hasEx('furcollar')) for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.05 + i / 6.6);
    pt.fill(T(circlePts(neck[0] - Math.cos(a) * 22 * S, neck[1] + 6 * S + Math.sin(a) * 6 * S, 9 * S, 10)), shade(hasEx('furcollar'), (i % 2) * -0.06), { key: key + 'fur' + i });
  }
  if ((acc = accOf('backpack'))) pt.line(T([along(0.9, -6), along(0.8, 6), along(0.45, 10)]), shade(acc.color, -0.3), 6 * S, { key: key + 'strap' });
  if ((acc = accOf('scarf'))) {
    pt.fill(T(ellipsePts(neck[0] + 2 * S, neck[1] + 8 * S, 27 * S, 13 * S, p.lean, 18)), acc.color, { key: key + 'scarf' });
    pt.fill(T([along(0.9, 8), along(0.9, 22), along(0.52, 27), along(0.52, 13)]), shade(acc.color, -0.12), { key: key + 'scarfT' });
  }
  // 毛衣胸前的織帶（兩條線中間一排菱形）、羽絨外套一圈圈的絎縫線
  const bodyW = 30 * S * tw;
  if (hasEx('knitband')) {
    const c = hasEx('knitband');
    pt.fill(T([along(0.66, -bodyW / S + 1), along(0.66, bodyW / S - 1), along(0.54, bodyW / S - 1), along(0.54, -bodyW / S + 1)]), c, { key: key + 'knit' });
    for (let i = -2; i <= 2; i++) { const [x, y] = along(0.6, i * 11); pt.fill(T([[x, y - 4 * S], [x + 4 * S, y], [x, y + 4 * S], [x - 4 * S, y]]), outfit, { key: key + 'knitD' + i }); }
  }
  if (hasEx('puffer')) for (const t of [0.2, 0.38, 0.56, 0.74]) pt.line(T([along(t, -bodyW / S + 3), along(t - 0.03, 0), along(t, bodyW / S - 3)]), shade(outfit, -0.2), 2.5 * S, { key: key + 'puf' + t });
  if (hasEx('pocket')) pt.fill(T([along(0.7, 12), along(0.7, 24), along(0.56, 24), along(0.56, 12)]), shade(hasEx('pocket'), -0.08), { key: key + 'pocket' });
  // 前方腿
  limbOf(hipF, kneeF, legW, legUp ?? pants, 'lF1', pj);
  limbOf(kneeF, footF, legW * 0.92, legLo ?? pants, 'lF2', pj);
  pt.fill(T(ellipsePts(footF[0] + 8 * S, footF[1] - 4 * S, 19 * S, 10 * S, 0, 16)), shoe, { key: key + 'sF' });
  if (skirt) {
    // 裙子：腰到裙長的梯形，下擺依張開的倍數變寬；百褶裙的下擺畫成鋸齒
    const top = hip[1] - 10 * S, bot = hip[1] + (thigh + shin) * skirt.len * 1.05, w0 = 21 * S * tw, w1 = w0 * (0.5 + skirt.flare * 0.95);
    const hem = [];
    const n = skirt.pleats ? 8 : 1;
    for (let i = 0; i <= n; i++) { const u = i / n; hem.push([hip[0] + w1 - u * 2 * w1, bot + (skirt.pleats && i % 2 ? -5 * S : 0)]); }
    const col = skirt.color === 'second' ? ch.pants : skirt.color === 'accent' ? ch.look?.accent ?? outfit : outfit;
    const cloth = T([[hip[0] - w0, top], [hip[0] + w0, top], ...hem]);
    pt.fill(cloth, col, { key: key + 'skirt', role: 'outfit' });
    if (sleeved && skirt.color === 'main') printOn(cloth, [hip[0], top], [hip[0], bot]);
    if (hasEx('apron')) pt.fill(T([[hip[0] + w0 * 0.2, top + 2 * S], [hip[0] + w0 + 2 * S, top + 2 * S], [hip[0] + w1 + 2 * S, bot - 8 * S], [hip[0] + w1 * 0.1, bot - 8 * S]]), hasEx('apron'), { key: key + 'apron', role: 'outfit' });
  }
  if (hoop) drawRing('front');

  // 頭
  const hc = [neck[0] + Math.sin(p.lean + p.head) * R * 0.86, neck[1] - Math.cos(p.lean + p.head) * R * 0.86];
  if (peep) drawPeepHead(pt, peep, tr([neck[0], neck[1] + 2 * S]), R, (p.lean + p.head + (p.rot || 0)) * f, f * Math.sign(p.sx || 1), Math.abs(p.sx ?? 1) * sqX, sq, ch, SKIN);
  else {
    drawHair(pt, ch, T, hc, R, p, 'back');
    pt.fill(T(circlePts(hc[0], hc[1], R, 40)), SKIN, { key: key + 'head', role: 'skin' });
    const eyeC = tr([hc[0] + R * 0.2, hc[1] + R * 0.12]), beard = ch.look?.beard ?? 'none';
    if (beard !== 'none') drawBeard(pt, beard, ch.hairColor, SKIN, ([x, y]) => tr([hc[0] + R * (0.3 + x), hc[1] + R * (0.52 + y)]), key);
    pt.face(eyeC[0], eyeC[1], R / 60, f * Math.sign(p.sx || 1), p.expr, p.mouth, { key, t: st.t, kind: 'person', rot: (p.rot || 0) * f, eye: ch.look?.eyes, gender: ch.look?.gender, blush: !['full', 'long'].includes(beard), brow: ch.hairColor });
    drawHair(pt, ch, T, hc, R, p, 'front');
  }
  // 前方手臂與手上的東西
  limbOf(shF, elF, armW, armUp, 'aF1', sleeved && armUp === outfit);
  limbOf(elF, handF, armW * 0.92, armLo, 'aF2', sleeved && armLo === outfit);
  const hand = tr(p.kiteB ? handB : handF); // 放風箏而風箏在身後：用後手拉線
  if (st.hold && drawProp && !hoop) drawProp(st.hold, hand[0], hand[1], S, f);
  // 手提包：掛在前面的手下面（手上拿著東西時不畫）；先畫包包，手指再蓋在握把上
  if ((acc = accOf('handbag')) && !st.hold) drawHandbag(pt, T, handF, S, acc.color, key);
  drawHand(handF, elF, 12 * S, SKIN, 'hF');
  // 手錶：前臂靠近手腕的地方一圈錶帶＋錶面
  if ((acc = accOf('watch'))) {
    const w = [elF[0] + (handF[0] - elF[0]) * 0.76, elF[1] + (handF[1] - elF[1]) * 0.76];
    const dx = handF[0] - elF[0], dy = handF[1] - elF[1], d = Math.hypot(dx, dy) || 1, n = [-dy / d, dx / d], r = armW * 1.02;
    pt.line(T([[w[0] + n[0] * r, w[1] + n[1] * r], [w[0] - n[0] * r, w[1] - n[1] * r]]), acc.color, 6 * S, { key: key + 'watchB' });
    pt.fill(T(circlePts(w[0], w[1], 5 * S, 12)), '#ece6d6', { key: key + 'watchF' });
    pt.line(T(circlePts(w[0], w[1], 5 * S, 12)), '#c9a646', 1.6 * S, { key: key + 'watchR', noJitter: true });
  }
  if (lateChest && top === outfit) printTrunk(0.62, 11, 36);
  // 運動服：前面的手臂、腿外側一條直條；拉鍊；睡衣、大衣的扣子；大衣翻領
  if (hasEx('stripes')) {
    const c = hasEx('stripes');
    pt.line(T([shF, elF, [elF[0] + (handF[0] - elF[0]) * 0.8, elF[1] + (handF[1] - elF[1]) * 0.8]]), c, 3 * S, { key: key + 'stA' });
    pt.line(T([hipF, kneeF, [kneeF[0] + (footF[0] - kneeF[0]) * 0.85, kneeF[1] + (footF[1] - kneeF[1]) * 0.85]]), c, 3 * S, { key: key + 'stL' });
  }
  if (hasEx('zip')) {
    pt.line(T([along(0.84, 21), along(0.06, 23)]), hasEx('zip'), 2.5 * S, { key: key + 'zip' });
    const [zx, zy] = along(0.76, 21.5);
    pt.fill(T([[zx - 2.5 * S, zy], [zx + 2.5 * S, zy], [zx + 2.5 * S, zy + 7 * S], [zx - 2.5 * S, zy + 7 * S]]), '#c9c9c9', { key: key + 'zipP' });
  }
  if (hasEx('buttons')) for (const t of [0.75, 0.57, 0.39, 0.21]) pt.fill(T(circlePts(...along(t, 21), 2.8 * S, 8)), hasEx('buttons'), { key: key + 'btn' + t });
  if (hasEx('lapel')) pt.fill(T([along(0.92, 12), along(0.92, 27), along(0.6, 30)]), shade(ch.color, -0.18), { key: key + 'lapel' });
  if (hasEx('coatbuttons')) for (const t of [0.52, 0.36, 0.2]) for (const dx of [13, 22]) pt.fill(T(circlePts(...along(t, dx), 3 * S, 8)), hasEx('coatbuttons'), { key: key + 'cb' + t + dx });
  // 襯衫前襟：西裝外套中間露出的一條白襯衫（V 字）
  if (hasEx('shirtfront')) pt.fill(T([along(0.86, 10), along(0.86, 26), along(0.45, 24), along(0.45, 17)]), hasEx('shirtfront'), { key: key + 'shirt' });
  // 領帶：結在領口、往下到胸口，比手臂前面一點（側面時手垂在胸前，畫在手臂後面會被擋住）
  if (hasEx('tie')) {
    pt.fill(T([along(0.82, 14), along(0.82, 22), along(0.4, 26.5), along(0.32, 22.5), along(0.4, 18)]), hasEx('tie'), { key: key + 'tie' });
    pt.fill(T([along(0.85, 13), along(0.85, 22), along(0.74, 21), along(0.74, 15)]), shade(hasEx('tie'), -0.15), { key: key + 'tieK' });
  }
  // 領結、蝴蝶結在脖子下方，畫在手臂之後才不會被垂在胸前的手擋住
  for (const [k, big] of [['bowtie', 1], ['bow', 1.5]]) {
    const c = hasEx(k);
    if (!c) continue;
    const [bx, by] = along(0.8, 16), w = 7 * S * big;
    pt.fill(T([[bx, by], [bx + w * 0.4, by - w], [bx + w * 0.4, by + w]]), c, { key: key + k + '1' });
    pt.fill(T([[bx, by], [bx - w * 0.2, by - w * 0.8], [bx - w * 0.2, by + w * 0.8]]), shade(c, -0.15), { key: key + k + '2' });
    if (big > 1) pt.fill(T([[bx, by], [bx + 3 * S, by + w * 1.8], [bx - 2 * S, by + w * 1.6]]), c, { key: key + k + '3' });
  }
  if ((acc = accOf('necklace'))) {
    pt.line(T([along(0.95, 2), along(0.84, 8), along(0.76, 17), along(0.84, 26), along(0.95, 31)]), acc.color, 4 * S, { key: key + 'neck' });
    const [gx, gy] = along(0.73, 17);
    pt.fill(T([[gx, gy - 7 * S], [gx + 6 * S, gy], [gx, gy + 8 * S], [gx - 6 * S, gy]]), '#c94b6b', { key: key + 'gem' });
  }
  if (!peep) for (const a of accs) if (a.where === 'head') drawHeadAccessory(pt, a, T, tr, hc, R, p, f, key);
  const head = tr(hc);
  return { head, hand, hands: [tr(handF), tr(handB)], top: head[1] - R * 1.1, scale: S, mouth: tr([hc[0] + R * 0.25, hc[1] + R * 0.5]) };
}

/** 依表情挑 Kenney 的頭：驚嚇、生氣／專注、其他 */
/**
 * Open Peeps 的頭：圖上脖子的位置對齊骨架的脖子，臉型寬度約 1.55 個頭半徑（頭髮會再大一圈）；
 * 依頭的角度旋轉、面向左時鏡射，再疊上表情臉（臉在頭圖裡的位置固定）。
 */
function drawPeepHead(pt, { head: Hd, face: Fc }, at, R, angle, dirX, kx, ky, ch, skin) {
  const { ctx } = pt, k = (1.55 * R) / Hd.skinW, beard = ch.look?.beard ?? 'none';
  ctx.save();
  ctx.translate(at[0], at[1]); ctx.rotate(angle); ctx.scale(dirX * k * kx, k * ky);
  ctx.drawImage(Hd.img, -Hd.neckX, -Hd.neckY, Hd.w, Hd.h);
  if (beard !== 'none') {
    // 鬍子畫在頭和臉之間；座標換成頭圖的單位（嘴巴在臉圖的下半部）
    // 手繪頭的臉比較窄、頭髮固定是黑色（爺爺是白髮）：鬍子縮窄一點，顏色跟著頭髮
    const u = (Hd.skinW / 1.55) * 0.76, col = /^old-/.test(ch.voice ?? '') ? ch.hairColor : '#1c1a1e';
    drawBeard(pt, beard, col, skin, ([x, y]) => [PEEP.faceX + PEEP.faceW * PEEP.mouthX - Hd.neckX + x * u, PEEP.faceY + PEEP.faceH * PEEP.mouthY - Hd.neckY + y * u], ch.id);
  }
  ctx.drawImage(Fc.img, PEEP.faceX - Hd.neckX, PEEP.faceY - Hd.neckY, Fc.w, Fc.h);
  ctx.restore();
}


/** Catmull-Rom 把幾個控制點變成平滑的折線 */
function smoothPts(P, n = 6) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
    }
  }
  out.push(P.at(-1));
  return out;
}

/**
 * 雙馬尾、辮子（2D）。layer 'behind'：畫在身體後面（辮子、雙辮子後面那條）；
 * 'over'：畫在身體前面、頭後面（雙馬尾、雙辮子前面那條垂在胸前）。座標以頭的半徑為單位，跟著頭轉。
 */
/**
 * 2D 的鬍子（looks.js 的 BEARDS）：畫在頭和表情臉之間。at 把臉的座標（嘴巴是原點、往前 +x、往下 +y、單位是頭的半徑）換成畫面座標；
 * 落腮鬍在嘴巴的地方留一塊皮膚，才看得到表情。
 */
function drawBeard(pt, kind, col, skin, at, key) {
  const fill = (P, c, k, o = {}) => pt.fill(smoothPts(P, 5).map(at), c, { key: key + k, role: 'hair', ...o });
  const stache = (w, h) => fill([[0, -0.2], [w * 0.5, -0.21 - h * 0.2], [w, -0.04], [w * 0.5, -0.1 + h * 0.2], [0, -0.1], [-w * 0.5, -0.1 + h * 0.2], [-w, -0.04], [-w * 0.5, -0.21 - h * 0.2], [0, -0.2]], col, 'bdM', { outline: false });
  if (kind === 'mustache') return stache(0.4, 0.4);
  if (kind === 'goatee') { fill([[-0.13, 0.17], [0.13, 0.17], [0.17, 0.36], [0.06, 0.66], [-0.06, 0.6], [-0.17, 0.36], [-0.13, 0.17]], col, 'bdG'); return stache(0.3, 0.25); }
  // 沿著臉頰的外緣（頭的圓往外一點點），上緣從鬢角彎到嘴巴上方
  const rim = [], cx = -0.3, cy = -0.52, long = kind === 'long';
  for (let i = 0; i <= 12; i++) { const a = (0.04 + (i / 12) * 0.82) * Math.PI, d = 1.02 + (long ? 0.75 : 0.06) * Math.sin(Math.PI * (i / 12)) ** (long ? 2.5 : 1); rim.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d]); }
  const shape = [...rim, [-0.95, -0.3], [-0.62, -0.12], [-0.3, -0.24], [0, -0.26], [0.3, -0.22], [0.58, -0.26], rim[0]];
  if (kind === 'stubble') return fill(shape, col, 'bdS', { alpha: 0.28, outline: false, flat: true });
  fill(shape, col, 'bdF');
  fill([[-0.24, 0.03], [0, -0.09], [0.24, 0.03], [0.17, 0.2], [0, 0.25], [-0.17, 0.2], [-0.24, 0.03]], skin, 'bdL', { outline: false, flat: true });
}

function drawTails(pt, ch, T, hc, R, p, layer) {
  const c = ch.hairColor, k = ch.id + 'tl', a = p.lean + p.head, cs = Math.cos(a), sn = Math.sin(a);
  const P = (x, y) => [hc[0] + (x * cs - y * sn) * R, hc[1] + (x * sn + y * cs) * R];
  const braid = (ctrl, w, id) => {
    const line = smoothPts(ctrl.map(([x, y]) => P(x, y)), 8), n = Math.max(7, Math.round(line.length / 2));
    for (let i = 0; i < n; i++) {
      const j = Math.min(line.length - 2, Math.floor((i / n) * (line.length - 1))), [x0, y0] = line[j], [x1, y1] = line[j + 1];
      const ang = Math.atan2(y1 - y0, x1 - x0), ww = w * R * (1 - 0.35 * (i / n));
      pt.fill(T(ellipsePts(x0, y0, ww * 1.4, ww * 0.9, ang + (i % 2 ? 0.6 : -0.6), 12)), i % 2 ? c : shade(c, -0.1), { key: k + id + i, role: 'hair' });
    }
    const [ex, ey] = line.at(-1), [px, py] = line.at(-3);
    const dx = ex - px, dy = ey - py, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    pt.fill(T([[ex - uy * w * R * 0.5, ey + ux * w * R * 0.5], [ex + uy * w * R * 0.5, ey - ux * w * R * 0.5], [ex + ux * w * R * 1.6, ey + uy * w * R * 1.6]]), c, { key: k + id + 'tip', role: 'hair' });
    pt.fill(T(circlePts(ex, ey, w * R * 0.4, 10)), shade(c, -0.35), { key: k + id + 'tie' });
  };
  if (layer === 'behind') {
    if (ch.hair === 'braid') braid([[-0.85, 0.05], [-1.05, 0.9], [-1.0, 1.7], [-0.95, 2.4]], 0.24, 'b');
    if (ch.hair === 'braids') braid([[-0.75, 0.25], [-0.85, 1.0], [-0.8, 1.9]], 0.2, 'bb');
    return;
  }
  if (ch.hair === 'braids') braid([[0.5, 0.5], [0.62, 1.15], [0.6, 1.95]], 0.2, 'bf');
  if (ch.hair === 'twintails') for (const sx of [-1, 1]) {
    // 馬尾：頭頂兩側綁起，往外再往下垂；根部粗、中段蓬、尾端收細
    const line = smoothPts([[sx * 0.78 - 0.1, -0.62], [sx * 1.28 - 0.1, -0.25], [sx * 1.4 - 0.1, 0.55], [sx * 1.2 - 0.1, 1.35]].map(([x, y]) => P(x, y)), 8);
    const L = [], Rt = [];
    line.forEach(([x, y], i) => {
      const [nx, ny] = line[Math.min(line.length - 1, i + 1)], [bx, by] = line[Math.max(0, i - 1)], dx = nx - bx, dy = ny - by, d = Math.hypot(dx, dy) || 1;
      const t = i / (line.length - 1), w = R * (0.2 + 0.14 * Math.sin(Math.PI * Math.min(1, t * 1.2)) - 0.14 * t * t);
      L.push([x - (dy / d) * w, y + (dx / d) * w]); Rt.push([x + (dy / d) * w, y - (dx / d) * w]);
    });
    pt.fill(T([...L, ...Rt.reverse()]), c, { key: k + 'tw' + sx, role: 'hair' });
    pt.fill(T(circlePts(...line[0], R * 0.13, 10)), shade(c, -0.35), { key: k + 'twt' + sx });
  }
}

/** 頭頂的圓弧：半徑 r，從後面 a0 到前面 a1（π 的倍數） */
const arcTop = (r, a0 = 1, a1 = 2, n = 20) => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * (a0 + (a1 - a0) * (i / n)); return [Math.cos(t) * r, Math.sin(t) * r]; });
const shortSides = (fill, c) => fill([...arcTop(1.02, 0.92, 1.92), [0.75, -0.5], [-0.2, -0.55], [-0.7, 0.05]], c, 'side');
/** 男生短髮的前層（單位是頭的半徑，臉朝 +x）；c 髮色，thin 兩側推短、透出膚色的髮色 */
const BOY_HAIR = {
  // 旁分：額前往後斜斜帶過，頭頂比較蓬
  sidepart(fill, c) { fill([...arcTop(1.09, 0.95, 1.86), [0.72, -0.62], [0.5, -0.5], [0.1, -0.3], [-0.3, -0.22], [-0.62, -0.2], [-0.72, 0.12], [-1.0, 0.24]], c, 'cap'); fill([[0.98, -0.42], [0.86, -0.74], [0.6, -0.72], [0.8, -0.48], [0.92, -0.12]], c, 'sp1'); },
  // 碎瀏海：一撮撮尖尖的瀏海蓋住額頭
  fringe(fill, c) { fill([...arcTop(1.08, 0.94, 1.97), [0.98, -0.02], [0.82, -0.36], [0.68, -0.08], [0.5, -0.4], [0.32, -0.1], [0.12, -0.42], [-0.06, -0.08], [-0.26, -0.36], [-0.42, 0.06], [-0.58, -0.16], [-0.72, 0.24], [-1.0, 0.3]], c, 'cap'); },
  // 西瓜皮：整齊的一直線
  bowl(fill, c) { fill([...arcTop(1.12, 0.9, 1.95), [1.06, -0.14], [0.4, -0.1], [-0.25, -0.12], [-0.34, 0.26], [-0.7, 0.36], [-1.02, 0.38]], c, 'cap'); },
  // 後梳：露出額頭，髮尾在後頸翹起
  slick(fill, c) { fill([[-1.12, 0.36], ...arcTop(1.07, 1.02, 1.78), [0.62, -0.72], [0.1, -0.66], [-0.34, -0.42], [-0.46, 0.08], [-0.66, 0.02], [-0.86, 0.34]], c, 'cap'); },
  // 捲瀏海：兩側推短，頭頂到額頭一顆顆小捲
  curlytop(fill, c, thin) { shortSides(fill, thin); for (let i = 0; i < 7; i++) { const t = Math.PI * (1.2 + i * 0.105); fill(circlePts(Math.cos(t) * 0.98, Math.sin(t) * 1.02, 0.27, 14), c, 'ct' + i); } for (let i = 0; i < 5; i++) fill(circlePts(-0.35 + i * 0.27, -0.66 + (i % 2) * 0.05, 0.22, 12), c, 'cu' + i); },
  // 莫霍克：兩側推短，中間一排立起來
  mohawk(fill, c, thin) { shortSides(fill, thin); fill([[-1.0, -0.28], [-1.28, -0.62], [-1.02, -0.78], [-1.02, -1.18], [-0.68, -1.14], [-0.5, -1.5], [-0.18, -1.34], [0.12, -1.58], [0.34, -1.3], [0.68, -1.38], [0.7, -1.02], [0.8, -0.66], [0.4, -0.86], [-0.1, -0.94], [-0.6, -0.74]], c, 'crest'); },
};

function drawHair(pt, ch, T, hc, R, p, layer) {
  const c = ch.hairColor, k = ch.id + 'hair', a = p.lean + p.head;
  const rot = (P) => P.map(([x, y]) => { const dx = x - hc[0], dy = y - hc[1], cs = Math.cos(a), sn = Math.sin(a); return [hc[0] + dx * cs - dy * sn, hc[1] + dx * sn + dy * cs]; });
  if (ch.hair === 'bald') return;
  if (layer === 'back') {
    if (ch.hair === 'bun') pt.fill(T(rot(circlePts(hc[0] - R * 0.35, hc[1] - R * 1.0, R * 0.38, 18))), c, { key: k + 'bun', role: 'hair' });
    // 鮑伯頭：後腦到下巴一圈齊長的頭髮
    if (ch.hair === 'bob') pt.fill(T(rot(ellipsePts(hc[0] - R * 0.12, hc[1] + R * 0.12, R * 1.14, R * 1.06, 0, 28))), c, { key: k + 'bob', role: 'hair' });
    // 雙髮髻：頭頂兩側各一顆
    if (ch.hair === 'pigtails') for (const sx of [-1, 1]) pt.fill(T(rot(circlePts(hc[0] + sx * R * 0.72 - R * 0.1, hc[1] - R * 0.86, R * 0.34, 18))), c, { key: k + 'pt' + sx, role: 'hair' });
    // 捲髮：頭頂到後腦一圈蓬蓬的小捲（一顆顆圓）
    if (ch.hair === 'curly') for (let i = 0; i <= 10; i++) {
      const t = Math.PI * 0.78 + (i / 10) * Math.PI * 1.32, rr = R * (1.02 + (i % 2) * 0.06);
      pt.fill(T(rot(circlePts(hc[0] + Math.cos(t) * rr - R * 0.06, hc[1] + Math.sin(t) * rr, R * 0.3, 14))), c, { key: k + 'cl' + i, role: 'hair' });
    }
    // 波浪捲：披肩長髮，外緣一路起伏，髮尾往外蓬
    if (ch.hair === 'wavy') {
      const P = [];
      for (let i = 0; i <= 40; i++) {
        const t = (i / 40) * Math.PI * 2, wv = 1 + 0.07 * Math.sin(t * 9) + 0.08 * Math.max(0, Math.sin(t));
        P.push([hc[0] - R * 0.18 + Math.cos(t) * R * 1.22 * wv, hc[1] + R * 0.5 + Math.sin(t) * R * 1.45 * wv]);
      }
      pt.fill(T(rot(P)), c, { key: k + 'wv', role: 'hair' });
    }
    // 雙馬尾、雙辮子前面那條：頭後面、身體前面
    drawTails(pt, ch, T, hc, R, p, 'over');
    // 單馬尾：後腦綁起，往下垂到肩膀
    if (ch.hair === 'ponytail') {
      pt.fill(T(rot(ellipsePts(hc[0] - R * 1.12, hc[1] + R * 0.35, R * 0.3, R * 0.85, -0.3, 20))), c, { key: k + 'pony', role: 'hair' });
      pt.fill(T(rot(circlePts(hc[0] - R * 0.98, hc[1] - R * 0.32, R * 0.12, 10))), shade(c, -0.3), { key: k + 'tie', role: 'hair' });
    }
    return;
  }
  // 前層：頭頂與瀏海
  const cap = [];
  for (let i = 0; i <= 20; i++) { const t = Math.PI + (i / 20) * Math.PI; cap.push([hc[0] + Math.cos(t) * R * 1.04, hc[1] + Math.sin(t) * R * 1.04]); }
  if (ch.hair === 'spiky') {
    const spikes = [];
    for (let i = 0; i <= 8; i++) { const t = Math.PI * 1.05 + (i / 8) * Math.PI * 0.9, rr = R * (i % 2 ? 1.08 : 1.38); spikes.push([hc[0] + Math.cos(t) * rr, hc[1] + Math.sin(t) * rr]); }
    pt.fill(T(rot([...spikes, [hc[0] + R * 0.9, hc[1] - R * 0.05], [hc[0] - R * 0.95, hc[1] + R * 0.1]])), c, { key: k + 'sp', role: 'hair' });
  } else if (ch.hair === 'curly') {
    // 捲髮前層：頭頂一片，前緣是一排小捲當瀏海
    pt.fill(T(rot([...cap, [hc[0] + R * 0.95, hc[1] - R * 0.2], [hc[0] - R * 0.95, hc[1] + R * 0.05]])), c, { key: k + 'cap', role: 'hair' });
    for (let i = 0; i < 6; i++) {
      const t = Math.PI * 1.08 + (i / 5) * Math.PI * 0.84;
      pt.fill(T(rot(circlePts(hc[0] + Math.cos(t) * R * 0.98, hc[1] + Math.sin(t) * R * 0.98 + R * 0.06, R * 0.22, 12))), c, { key: k + 'cf' + i, role: 'hair' });
    }
  } else if (BOY_HAIR[ch.hair]) {
    const capped = ['mohawk', 'curlytop'].includes(ch.hair) && wornOf(ch).some((x) => x.kind === 'cap' || x.kind === 'beanie'); // 戴帽子：立起來的頭髮收在帽子裡
    (capped ? shortSides : BOY_HAIR[ch.hair])((P, col, id) => pt.fill(T(rot(P.map(([x, y]) => [hc[0] + x * R, hc[1] + y * R]))), col, { key: k + id, role: 'hair' }), c, blend(c, ch.look?.skin ?? SKIN0, 0.35));
  } else if (ch.hair === 'buzz') {
    // 三分頭：貼著頭皮的一層，髮際線高、沒有瀏海
    const buzz = [];
    for (let i = 0; i <= 20; i++) { const t = Math.PI * 0.92 + (i / 20) * Math.PI * 1.0; buzz.push([hc[0] + Math.cos(t) * R * 1.02, hc[1] + Math.sin(t) * R * 1.02]); }
    pt.fill(T(rot([...buzz, [hc[0] + R * 0.75, hc[1] - R * 0.5], [hc[0] - R * 0.2, hc[1] - R * 0.55], [hc[0] - R * 0.7, hc[1] + R * 0.05]])), c, { key: k + 'buzz', role: 'hair' });
  } else {
    const fringe = [[hc[0] + R * 1.02, hc[1] - R * 0.05], [hc[0] + R * 0.6, hc[1] - R * 0.32], [hc[0] + R * 0.15, hc[1] - R * 0.18], [hc[0] - R * 0.3, hc[1] - R * 0.36], [hc[0] - R * 0.98, hc[1] + (ch.hair === 'long' || ch.hair === 'wavy' ? R * 0.5 : ch.hair === 'bob' ? R * 0.75 : R * 0.15)]];
    pt.fill(T(rot([...cap, ...fringe])), c, { key: k + 'cap', role: 'hair' });
  }
}

function drawAnimal(pt, ch, st, drawProp) {
  const S = sizeK(ch) * ANIMAL_SCALE * CHAR_SCALE, f = st.facing, p = st.pose, key = ch.id, X = st.x;
  const isCat = ch.kind === 'cat';
  const legH = (isCat ? 40 : 46) * S, bodyRx = (isCat ? 66 : 72) * S, bodyRy = (isCat ? 34 : 38) * S;
  const lie = p.lie, sit = p.sit;
  const by = GROUND - legH * (1 - lie * 0.75) - bodyRy - p.bodyY * S + sit * 10 * S;
  const tilt = p.tilt - sit * 0.45;
  const pivot = [X, GROUND];
  // 擠壓伸展：以腳底為基準垂直縮放，水平反向補償，體積看起來不變
  const sq = p.sq ?? 1, sqX = 1 / Math.sqrt(sq);
  const tr = ([x, y]) => {
    let lx = (x - X) * f * p.sx * sqX, ly = GROUND - (GROUND - y) * sq;
    if (p.rot) { const c = Math.cos(p.rot * f), s = Math.sin(p.rot * f), dy = ly - pivot[1]; [lx, ly] = [lx * c - dy * s, pivot[1] + lx * s + dy * c]; }
    return [X + lx, ly];
  };
  const T = (P) => P.map(tr);
  const body = (dx, dy) => [X + dx * Math.cos(tilt) - dy * Math.sin(tilt), by + dx * Math.sin(tilt) + dy * Math.cos(tilt)];
  const main = ch.color, dark = shade(main, -0.18), belly = shade(main, 0.35);
  const legW = 11 * S;
  const leg = (dx, a, col, k) => {
    const top = body(dx, bodyRy * 0.4);
    const len = Math.max(8, GROUND - top[1]) * (1 - lie * 0.6);
    const d = dir(a * (1 - lie));
    const foot = [top[0] + d[0] * len, Math.min(GROUND, top[1] + d[1] * len)];
    pt.fill(T(capsulePts(...top, ...foot, legW)), col, { key: key + k });
    pt.fill(T(ellipsePts(foot[0] + 5 * S, foot[1] - 4 * S, 12 * S, 7 * S, 0, 12)), shade(col, -0.05), { key: key + k + 'p' });
  };
  // 後面的腳
  leg(bodyRx * 0.62, p.legs[1], dark, 'l1');
  leg(-bodyRx * 0.55, p.legs[3] - sit * 1.2, dark, 'l3');
  // 尾巴
  const tailBase = body(-bodyRx * 0.92, -bodyRy * 0.2), tail = [];
  const segs = 7, tl = (isCat ? 80 : 42) * S;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, a = -Math.PI * 0.5 - p.tail * u * 1.2 + (isCat ? Math.sin(u * 3 + st.t * 2) * 0.25 : 0);
    tail.push([tailBase[0] - Math.cos(a) * tl * u * 0.6 - tl * u * 0.5, tailBase[1] + Math.sin(a) * tl * u]);
  }
  for (let i = 0; i < segs; i++) pt.fill(T(capsulePts(...tail[i], ...tail[i + 1], (isCat ? 9 : 10) * S * (1 - i / segs * 0.4))), main, { key: key + 'tail' + i, outline: i === 0 });
  // 身體
  pt.fill(T(ellipsePts(X, by, bodyRx, bodyRy, tilt, 32)), main, { key: key + 'body', role: 'fur' });
  pt.fill(T(ellipsePts(X + bodyRx * 0.15, by + bodyRy * 0.45, bodyRx * 0.6, bodyRy * 0.4, tilt, 20)), belly, { key: key + 'belly', outline: false });
  // 前面的腳
  leg(bodyRx * 0.5, p.legs[0], main, 'l0');
  leg(-bodyRx * 0.68, p.legs[2] - sit * 1.2, main, 'l2');
  // 頭
  const HR = (isCat ? 40 : 42) * S;
  const hd = body(bodyRx * 0.95, -bodyRy * 0.55 - (1 - p.headDown) * 18 * S + p.headDown * 40 * S);
  const ha = p.head + tilt;
  const H = (dx, dy) => [hd[0] + dx * Math.cos(ha) - dy * Math.sin(ha), hd[1] + dx * Math.sin(ha) + dy * Math.cos(ha)];
  // 19 種動物（兔子、熊貓…）：頭換成 Kenney 的正面圓形頭像，臉是圖片下方 128×128 的圓
  const img = ch.species ? animalHead(ch.species) : null;
  if (img) {
    const c = tr(hd), up = tr(H(0, -HR)), ang = Math.atan2(up[0] - c[0], c[1] - up[1]);
    const k = (2.3 * HR) / 128;
    pt.ctx.save();
    pt.ctx.translate(c[0], c[1]); pt.ctx.rotate(ang); pt.ctx.scale(k * Math.max(0.3, Math.abs(p.sx ?? 1)), k * (p.sq ?? 1));
    pt.ctx.drawImage(img, -img.width / 2, -(img.height - 64));
    pt.ctx.restore();
    const mouth = tr(H(0, 0.78 * HR));
    if (st.hold && drawProp) drawProp(st.hold, mouth[0], mouth[1] + 6 * S, S * 0.85, f);
    return { head: c, hand: mouth, top: c[1] - HR * 1.3 - (img.height - 128) * k, scale: S, mouth };
  }
  if (isCat) {
    for (const ex of [-0.55, 0.45]) pt.fill(T([H(ex * HR - 0.3 * HR, -0.55 * HR), H(ex * HR, -1.25 * HR), H(ex * HR + 0.35 * HR, -0.6 * HR)]), ex < 0 ? dark : main, { key: key + 'ear' + ex });
  } else {
    pt.fill(T(ellipsePts(...H(-0.55 * HR, -0.2 * HR), HR * 0.3, HR * 0.62, ha + 0.35, 16)), dark, { key: key + 'earB' });
  }
  pt.fill(T(circlePts(hd[0], hd[1], HR, 32)), main, { key: key + 'head', role: 'fur' });
  if (!isCat) {
    pt.fill(T(ellipsePts(...H(0.7 * HR, 0.32 * HR), HR * 0.5, HR * 0.36, ha, 18)), belly, { key: key + 'snout' });
    pt.fill(T(ellipsePts(...H(1.08 * HR, 0.18 * HR), HR * 0.16, HR * 0.12, ha, 10)), '#2b2730', { key: key + 'nose', outline: false });
    pt.fill(T(ellipsePts(...H(0.05 * HR, -0.15 * HR), HR * 0.3, HR * 0.62, ha - 0.25, 16)), dark, { key: key + 'earF' });
  } else {
    pt.fill(T(ellipsePts(...H(0.72 * HR, 0.3 * HR), HR * 0.32, HR * 0.24, ha, 16)), belly, { key: key + 'muzzle', outline: false });
    pt.fill(T([H(0.86 * HR, 0.14 * HR), H(1.0 * HR, 0.14 * HR), H(0.93 * HR, 0.24 * HR)]), '#e47a8a', { key: key + 'nose', outline: false });
    for (const wy of [0.25, 0.4]) pt.line(T([H(1.05 * HR, wy * HR), H(1.45 * HR, (wy - 0.12) * HR)]), shade(main, -0.45), 2.2 * S, { key: key + 'wh' + wy });
  }
  const eyeC = tr(H(0.35 * HR, -0.1 * HR));
  pt.face(eyeC[0], eyeC[1], HR / 62, f * Math.sign(p.sx || 1), p.expr, p.mouth, { key, t: st.t, kind: ch.kind, rot: ha * f + (p.rot || 0) * f, mouthAt: tr(H(0.78 * HR, 0.55 * HR)) });
  const mouth = tr(H(1.0 * HR, 0.45 * HR));
  if (st.hold && drawProp) drawProp(st.hold, mouth[0], mouth[1] + 6 * S, S * 0.85, f);
  const head = tr(hd);
  return { head, hand: mouth, top: head[1] - HR * 1.3, scale: S, mouth };
}

export { SKIN0 as SKIN };
