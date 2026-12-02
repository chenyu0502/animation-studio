// 3D 動畫風：人物是有骨架動畫的 3D 角色（three.js，engine/three3d.js），其餘（背景、動物、道具、特效）沿用 Q 版小鎮風。
import cozy from './cozy.js';
import { drawPeople3d, load3d, ready3d } from '../engine/three3d.js';

export default {
  ...cozy,
  id: 'anim3d',
  name: '3D 動畫風',
  blurb: '3D 骨架動畫角色（測試版）',
  // 3D 模型載入後才接手畫人；載入前或失敗時仍用 Q 版小鎮風的人
  ownsCharacter: (ch) => ch.kind === 'person' && ready3d(),
  drawPeople: (ctx, states, t, drawHeld) => drawPeople3d(ctx, states, t, drawHeld),
  ready: () => Promise.all([cozy.ready?.(), load3d()]),
};
