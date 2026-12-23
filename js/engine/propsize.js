// 道具的真實大小：所有畫風共用。道具不再用固定倍數放大，而是照「道具真實大小 ÷ 人物身高」換算，
// 人物多高（各畫風自己的人物高度、大人小孩 sizeK），道具就跟著多大。
// 數值是道具圖或模型「最長邊」的公尺數，人物身高當作 PERSON_M。
// 很小的東西（糖果、鑰匙、寶石）照真實比例會小到看不見，最少給 0.12 公尺（卡通的誇張）。

/** 人物身高（公尺）：和 3D 的設定一樣（3D 人物 200 單位 ＝ 1.55 公尺） */
export const PERSON_M = 1.55;
/** 2D 畫風（Q 版小鎮風、手繪繪本風、像素風）一般人物從腳底到頭頂的高度（rig 單位，乘上 CHAR_SCALE × sizeK 才是像素） */
export const PERSON_2D = 326;

const MIN_M = 0.12;
const M = {
  // 基本道具
  ball: 0.22, fish: 0.3, bone: 0.2, gift: 0.3, cake: 0.25, flower: 0.3, book: 0.22, apple: 0.12, icecream: 0.2,
  // 水果、食物
  banana: 0.2, strawberry: 0.12, watermelon: 0.3, grapes: 0.15, carrot: 0.2, bread: 0.15, burger: 0.13, pizza: 0.25,
  donut: 0.12, cookie: 0.12, lollipop: 0.25, candy: 0.12, riceball: 0.12, dumpling: 0.12, milk: 0.22, drink: 0.18,
  sushi: 0.12, hotdog: 0.18, fries: 0.15, croissant: 0.15, pancake: 0.15, waffle: 0.14, cupcake: 0.12, chocolate: 0.15,
  steak: 0.18, chicken: 0.15, bacon: 0.15, egg: 0.12, soup: 0.15, orange: 0.12, greenapple: 0.12, tomato: 0.12,
  eggplant: 0.2, broccoli: 0.18, pepper: 0.14, lettuce: 0.2, avocado: 0.12, coconut: 0.18, soda: 0.15, mushroom: 0.12,
  cheese: 0.12, friedegg: 0.14, chopsticks: 0.24, fork: 0.19, spoon: 0.17, chili: 0.13, jar: 0.16, bottle: 0.25,
  pumpkin: 0.35, corn: 0.22, worm: 0.12,
  // 玩具、日用品
  teddy: 0.35, kite: 0.9, soccer: 0.22, basketball: 0.24, volleyball: 0.21, frisbee: 0.25, shell: 0.12, guitar: 1.0,
  drum: 0.35, crayon: 0.12, pencil: 0.18, backpack: 0.42, crown: 0.15, wand: 0.35, key: 0.12, letter: 0.18,
  sunflower: 0.7, rose: 0.45, bouquet: 0.45, phone: 0.15, camera: 0.13, wateringcan: 0.4, newspaper: 0.5, exam: 0.45, openbook: 0.38, hulahoop: 0.9, package: 0.5, cart: 1, gem: 0.12, trophy: 0.3, popper: 0.25,
  lantern: 0.35, skateboard: 0.8, fishingrod: 1.8,
};
/** 道具最長邊的真實大小（公尺）；不在表裡（大型道具、雪人、座椅…）回傳 undefined，照原本的畫法 */
export const propM = (kind) => (M[kind] == null ? undefined : Math.max(MIN_M, M[kind]));
/**
 * 2D 圖（Fluent 平面圖）和實物不一樣長的：斜著畫的吉他、滑板，釣竿的圖還連著一條魚、捲線器，
 * 圖的最長邊比實物短，另外給圖的公尺數
 */
const IMG = { fishingrod: 0.75, guitar: 0.75, skateboard: 0.5, sunflower: 0.55 };
/** 2D：人物縮放 S（CHAR_SCALE × sizeK）時，道具圖最長邊的像素 */
export const propPx2d = (kind, S) => (IMG[kind] ?? propM(kind)) * (PERSON_2D / PERSON_M) * S;
/** 3D 畫風（3D 動畫風、3D 電影風）另外調整的：鑰匙的模型細細一支，照最小 0.12 公尺看不清楚，放大兩倍 */
const M3D = { key: 0.24 };
/** 3D：道具最長邊的公尺數 */
export const propM3d = (kind) => M3D[kind] ?? propM(kind);
