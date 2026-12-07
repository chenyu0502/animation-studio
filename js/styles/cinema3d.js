// 3D 電影風：整個世界、人物、動物都是 3D（engine/cinema/），自動導演分鏡，景深、泛光、ACES 色調。
// 沒有 3D 模型的角色與道具沿用 Q 版小鎮風的 2D 圖，當看板放進 3D 世界。three.js 載入前（或在 Node 測試裡）先畫 Q 版小鎮風。
import cozy from './cozy.js';
import { loadCinema, prepareCinema, renderCinema } from '../engine/cinema/render3d.js';

export default {
  ...cozy,
  id: 'cinema3d',
  name: '3D 電影風',
  blurb: '全 3D 場景、自動運鏡、景深（測試版）',
  /** 回傳 true 表示已經畫好整格；false 時照一般 2D 流程畫 */
  render3d: (ctx, model, t) => renderCinema(ctx, model, cozyOf(), t),
  ready: (cast, props, scene) => Promise.all([cozy.ready?.(), cast ? prepareCinema(cast, false, props, scene) : loadCinema()]),
};
// 看板上的 2D 角色、道具用 Q 版小鎮風畫
const cozyOf = () => cozy;
