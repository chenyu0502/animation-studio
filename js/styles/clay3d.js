// 3D 黏土風：道具、客廳家具、城市建築、26 種全身動物改用 Microsoft Fluent Emoji 的 3D 立體版
// （MIT，vendor/fluent3d/License.txt，256×256 PNG）；人物、貓狗、天空、地面、樹沿用 Q 版小鎮風的漸層打光，
// 整體的暖色光暈與暗角也沿用 Q 版小鎮風。
import cozy from './cozy.js';
import { PROP_ART, fluentArt, fluentLit, isFluentScene, loadFluent } from '../engine/fluent.js';
import { critterArt, loadCritters } from '../engine/critters.js';

const load = () => Promise.all([loadFluent('3d'), loadCritters('3d')]);

export default {
  ...cozy,
  id: 'clay3d',
  name: '3D 黏土風',
  blurb: '立體道具、建築與動物（Fluent 3D）',
  // 3D 版的魚頭朝左（平面版朝右），所以鏡射方向相反
  propArt: (kind, mirror) => (PROP_ART[kind] ? fluentArt(PROP_ART[kind], '', kind === 'fish' ? !mirror : mirror, '3d') : null),
  bgArt: (name, tint, tone, o) => (isFluentScene(name) ? (o?.lit ? fluentLit(name, tone, '3d') : fluentArt(name, tone, false, '3d')) : null),
  critterArt: (name, facing) => critterArt(name, facing, '3d'),
  ready: load,
};
