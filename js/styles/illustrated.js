// 插畫角色風：場景、配色與 Q 版小鎮風相同，人物改用 Kenney「Toon Characters 1」的插畫零件（CC0）。
// 零件載入完成前（或載入失敗時），人物先用程式畫，載入後自動換成插畫。貓狗素材包裡沒有，仍用程式畫。
import cozy from './cozy.js';
import { kenneySetOf, kenneySprite, loadKenney } from '../engine/kenney.js';

loadKenney();

export default {
  ...cozy,
  id: 'illustrated',
  name: '插畫角色風',
  blurb: '插畫人物（Kenney 素材）',
  spriteFor: (ch) => kenneySprite(ch),
  spriteSetOf: (ch) => kenneySetOf(ch),
  ready: loadKenney,
};
