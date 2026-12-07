// 3D 寫實風：場景、運鏡、後製和 3D 電影風一樣（engine/cinema/），人物換成寫實比例的模型（engine/cinema/modular3d.js），
// 不和 Q 版人物混用。動物沿用 3D 電影風的模型；沒有 3D 模型的道具用 Q 版小鎮風的 2D 圖當看板。
import cozy from './cozy.js';
import { loadCinema, prepareCinema, renderCinema } from '../engine/cinema/render3d.js';

export default {
  ...cozy,
  id: 'real3d',
  name: '3D 寫實風',
  blurb: '寫實比例的 3D 人物、全 3D 場景與自動運鏡（測試版）',
  render3d: (ctx, model, t) => renderCinema(ctx, model, cozy, t, true),
  ready: (cast, props, scene) => Promise.all([cozy.ready?.(), cast ? prepareCinema(cast, true, props, scene) : loadCinema()]),
};
