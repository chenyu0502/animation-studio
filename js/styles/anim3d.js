// 3D 動畫風：人物與部分動物（狗、狐狸、狼、鹿、馬、驢、羊駝、牛）是有骨架動畫的 3D 角色（three.js，engine/three3d.js），
// 其餘（背景、其他動物、道具、特效）沿用 Q 版小鎮風。
import cozy from './cozy.js';
import { drawPeople3d, height3d, load3d, owns3d, prepare3d } from '../engine/three3d.js';

export default {
  ...cozy,
  id: 'anim3d',
  name: '3D 動畫風',
  blurb: '3D 骨架動畫角色（測試版）',
  // 模型載入後才接手畫；載入前、失敗或沒有 3D 模型的動物仍用 Q 版小鎮風
  ownsCharacter: (ch, cast) => owns3d(ch, cast),
  drawPeople: (ctx, states, t, drawHeld, cast) => drawPeople3d(ctx, states, t, drawHeld, cast),
  /** 鏡頭對焦用的身高：3D 人物比 2D 矮、頭比較小（render.js 的 cameraAt） */
  charHeight: (ch, cast) => height3d(ch, cast),
  /** cast：劇本的角色；有給就連這些角色的模型一起等 */
  ready: (cast) => Promise.all([cozy.ready?.(), cast ? prepare3d(cast) : load3d()]),
};
