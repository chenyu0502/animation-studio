// 插畫角色風：人物改用 Kenney「Toon Characters 1」的插畫零件，樹、雲、房子、柵欄、太陽月亮、棕櫚樹、遠山改用
// 「Background Elements Redux」，撞擊、閃亮、煙霧特效改用「Particle Pack」（都是 CC0）；
// 道具改用 Microsoft Fluent Emoji 平面版（MIT，engine/fluent.js）；地面、海、城市、客廳沿用 Q 版小鎮風。
// 零件載入完成前（或載入失敗時），人物先用程式畫，載入後自動換成插畫。貓狗素材包裡沒有，仍用程式畫。
import cozy from './cozy.js';
import { PROP_ART, fluentArt, fluentLit, isFluentScene, loadFluent } from '../engine/fluent.js';
import { kenneyBg, kenneyFx, kenneySetOf, kenneySprite, loadKenney, loadKenneyBg, loadKenneyFx } from '../engine/kenney.js';

loadKenney();
loadKenneyBg();
loadKenneyFx();

export default {
  ...cozy,
  id: 'illustrated',
  name: '插畫角色風',
  blurb: '插畫人物與景物（Kenney 素材）',
  spriteFor: (ch) => kenneySprite(ch),
  spriteSetOf: (ch) => kenneySetOf(ch),
  bgArt: (name, tint, tone, o) => (isFluentScene(name) ? (o?.lit ? fluentLit(name, tone) : fluentArt(name, tone)) : kenneyBg(name, tint, tone)),
  propArt: (kind, mirror) => (PROP_ART[kind] ? fluentArt(PROP_ART[kind], '', mirror) : null),
  fxArt: (name, color) => kenneyFx(name, color),
  ready: () => Promise.all([loadKenney(), loadKenneyBg(), loadKenneyFx(), loadFluent()]),
};
