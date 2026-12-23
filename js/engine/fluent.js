// Microsoft Fluent Emoji（MIT，vendor/fluent/License.txt）：擴充道具（所有畫風都用）。
// SVG 先點陣化成 256 的 canvas，左右翻轉的版本另做一份快取：每次畫都重畫 SVG 很慢。
// 擴充道具：種類 → [圖片名稱, 中文, 別名, 高度, 對齊點(0.5 置中、1 底部), 垂直位移, 大型]。
// 高度和 things.js 的 ART_BOX 同一套單位（畫面上約乘 0.35；人大約 800）。
// 所有畫風都直接用 Fluent 圖；大型道具（交通工具、聖誕樹、營火）放在地上，不能撿、丟、送、吃。
export const EXTRA_PROPS = {
  banana: ['banana', '香蕉', [], 46, 1, 4], strawberry: ['strawberry', '草莓', [], 40, 1, 4], watermelon: ['watermelon', '西瓜', [], 54, 1, 4],
  grapes: ['grapes', '葡萄', [], 46, 1, 4], carrot: ['carrot', '紅蘿蔔', ['胡蘿蔔'], 50, 1, 4], bread: ['bread', '麵包', ['吐司', 'toast'], 48, 1, 4],
  burger: ['hamburger', '漢堡', ['hamburger'], 50, 1, 4], pizza: ['pizza', '披薩', ['比薩'], 50, 1, 4], donut: ['doughnut', '甜甜圈', ['doughnut'], 48, 1, 4],
  cookie: ['cookie', '餅乾', ['biscuit'], 44, 1, 4], lollipop: ['lollipop', '棒棒糖', [], 56, 1, 4], candy: ['candy', '糖果', ['sweets'], 44, 1, 4],
  riceball: ['rice-ball', '飯糰', ['onigiri', 'rice ball'], 46, 1, 4], dumpling: ['dumpling', '餃子', ['水餃', '包子'], 44, 1, 4],
  milk: ['glass-of-milk', '牛奶', [], 50, 1, 4], drink: ['hot-beverage', '熱飲', ['coffee', 'tea', '咖啡', '茶', '熱可可'], 46, 1, 4],
  sushi: ['sushi', '壽司', [], 44, 1, 4],
  hotdog: ['hot-dog', '熱狗', ['hot dog'], 48, 1, 4], fries: ['french-fries', '薯條', ['french fries', '炸薯條'], 50, 1, 4],
  croissant: ['croissant', '可頌', ['牛角麵包'], 44, 1, 4], pancake: ['pancakes', '鬆餅', ['pancakes', '煎餅'], 50, 1, 4],
  waffle: ['waffle', '格子鬆餅', ['比利時鬆餅'], 46, 1, 4], cupcake: ['cupcake', '杯子蛋糕', ['cup cake', '馬芬', 'muffin'], 48, 1, 4],
  chocolate: ['chocolate-bar', '巧克力', ['chocolate bar', '巧克力棒'], 46, 1, 4], steak: ['cut-of-meat', '牛排', ['meat', '烤肉'], 48, 1, 4],
  chicken: ['poultry-leg', '雞腿', ['chicken leg', '炸雞', '雞腿肉', 'drumstick'], 50, 1, 4], bacon: ['bacon', '培根', [], 44, 1, 4],
  egg: ['egg', '蛋', ['雞蛋', '蛋蛋'], 42, 1, 4], soup: ['pot-of-food', '一鍋湯', ['湯', '火鍋', 'stew', 'pot'], 56, 1, 4],
  orange: ['tangerine', '橘子', ['柳丁', '柳橙', '橙', 'tangerine', 'mandarin'], 44, 1, 4], greenapple: ['green-apple', '青蘋果', ['green apple'], 46, 1, 4],
  tomato: ['tomato', '番茄', ['蕃茄', '小番茄'], 44, 1, 4], eggplant: ['eggplant', '茄子', ['aubergine'], 52, 1, 4],
  broccoli: ['broccoli', '花椰菜', ['青花菜', '綠花椰'], 50, 1, 4], pepper: ['bell-pepper', '青椒', ['甜椒', 'bell pepper'], 46, 1, 4],
  lettuce: ['leafy-green', '青菜', ['生菜', '萵苣', '高麗菜', 'cabbage'], 50, 1, 4], avocado: ['avocado', '酪梨', [], 46, 1, 4],
  coconut: ['coconut', '椰子', [], 48, 1, 4],
  teddy: ['teddy-bear', '泰迪熊', ['teddy bear', '玩具熊', '熊娃娃', '布偶', 'doll', '娃娃'], 84, 1, 4], kite: ['kite', '風箏', [], 96, 1, 4],
  soccer: ['soccer-ball', '足球', ['football'], 50, 0.5, -2], basketball: ['basketball', '籃球', [], 52, 0.5, -2], shell: ['spiral-shell', '貝殼', ['海螺', '貝', 'seashell', 'sea shell', '螺'], 40, 1, 4], frisbee: ['flying-disc', '飛盤', ['flying disc', 'frisbee', '飛碟盤'], 50, 1, 4], volleyball: ['volleyball', '排球', ['沙灘排球', 'beach volleyball', '海灘球', 'beach ball', 'beachball'], 50, 0.5, -2],
  guitar: ['guitar', '吉他', [], 96, 1, 10], drum: ['drum', '鼓', ['小鼓'], 60, 1, 4], crayon: ['crayon', '蠟筆', [], 46, 1, 4],
  pencil: ['pencil', '鉛筆', ['筆', 'pen'], 46, 1, 4], backpack: ['backpack', '書包', ['背包', 'schoolbag'], 66, 1, 4],
  crown: ['crown', '皇冠', ['王冠'], 50, 1, 4], wand: ['magic-wand', '魔法棒', ['magic wand', '魔杖'], 66, 1, 8], key: ['key', '鑰匙', [], 46, 1, 4],
  letter: ['envelope', '信', ['envelope', '信封', '卡片', 'card'], 44, 1, 4], sunflower: ['sunflower', '向日葵', [], 76, 1, 4],
  rose: ['rose', '玫瑰', ['玫瑰花'], 66, 1, 4], bouquet: ['bouquet', '花束', [], 74, 1, 4], phone: ['mobile-phone', '手機', ['電話', 'cellphone'], 48, 1, 4],
  camera: ['camera', '相機', ['照相機'], 50, 1, 4], gem: ['gem-stone', '寶石', ['diamond', '鑽石'], 46, 1, 4], trophy: ['trophy', '獎盃', ['cup'], 64, 1, 4],
  cart: ['shopping-cart', '購物車', ['購物推車', '手推車', '推車', '賣場推車', 'shopping cart', 'trolley', 'shopping_cart'], 300, 1, 4, true],
  package: ['package', '紙箱', ['包裹', '紙盒', 'parcel', 'cardboard box', 'cardboard'], 260, 1, 4, true],
  wateringcan: ['watering-can', '澆水壺', ['灑水壺', '花灑', 'watering can', 'watering_can'], 56, 1, 4],
  newspaper: ['newspaper', '報紙', ['報', '報章', '早報', '晚報', '雜誌', 'magazine'], 66, 0.5, 0],
  exam: ['exam-paper', '考卷', ['試卷', '考試卷', '測驗卷', '考試', '卷子', '答案卷', '作業', '作業單', '學習單', '紙', '白紙', '一張紙', '成績單', 'exam', 'test', 'test paper', 'testpaper', 'exam paper', 'worksheet', 'homework', 'paper', 'sheet'], 80, 0.5, 0],
  hulahoop: ['hula-hoop', '呼拉圈', ['呼啦圈', '呼拉圈圈', 'hula hoop', 'hula_hoop', 'hoola hoop'], 110, 1, 4],
  popper: ['party-popper', '拉炮', ['party popper', '彩炮'], 56, 1, 4], lantern: ['red-paper-lantern', '燈籠', [], 74, 1, 4],
  skateboard: ['skateboard', '滑板', [], 70, 1, 4],
  // 3D 用 Ultimate Food Pack 的模型（汽水、蘑菇、起司、荷包蛋、餐具、辣椒、罐子、瓶子、南瓜）
  soda: ['cup-with-straw', '汽水', ['可樂', '飲料', '果汁', '奶茶', '珍珠奶茶', 'soda', 'cola', 'juice'], 50, 1, 4], mushroom: ['mushroom', '蘑菇', ['香菇', 'mushroom'], 46, 1, 4],
  cheese: ['cheese-wedge', '起司', ['乳酪', '起士', 'cheese'], 44, 1, 4], friedegg: ['cooking', '荷包蛋', ['煎蛋', 'fried egg'], 46, 1, 4],
  chopsticks: ['chopsticks', '筷子', [], 50, 1, 4], fork: ['fork-and-knife', '刀叉', ['叉子', '餐具', 'fork', 'knife'], 50, 1, 4], spoon: ['spoon', '湯匙', ['勺子', '湯勺'], 46, 1, 4],
  chili: ['hot-pepper', '辣椒', ['紅辣椒', '紅椒', 'chili'], 46, 1, 4], jar: ['jar', '罐子', ['果醬', '花生醬', 'jam'], 48, 1, 4],
  bottle: ['bottle-with-popping-cork', '瓶子', ['香檳', '酒瓶', 'bottle'], 56, 1, 4], pumpkin: ['jack-o-lantern', '南瓜', ['萬聖節南瓜', 'pumpkin'], 50, 1, 4],
  // 家具（大型，3D 用 Ultimate House Interior Pack 的模型）
  bed: ['bed', '床', ['床鋪', '單人床'], 330, 1, 4, true], plant: ['potted-plant', '盆栽', ['植物', '盆景', '花盆', 'plant'], 200, 1, 4, true],
  door: ['door', '門', ['大門', '房門'], 420, 1, 4, true], toilet: ['toilet', '馬桶', ['廁所'], 200, 1, 4, true],
  bathtub: ['bathtub', '浴缸', ['澡盆'], 240, 1, 4, true], trashcan: ['wastebasket', '垃圾桶', ['垃圾', 'trash can', 'trash'], 150, 1, 4, true],
  // 釣魚（3D 用 Animated Cute Fish Pack 的釣竿、蟲、小船）
  fishingrod: ['fishing-pole', '釣竿', ['釣魚竿', '魚竿', 'fishing rod', 'fishing pole', 'rod'], 110, 1, 10], worm: ['worm', '蟲', ['魚餌', '蚯蚓', '毛毛蟲', 'bait', 'lure'], 44, 1, 4],
  car: ['automobile', '汽車', ['車', '車子', 'automobile'], 470, 1, 4, true], bus: ['bus', '公車', ['巴士', '公共汽車'], 620, 1, 4, true],
  policecar: ['police-car', '警車', ['警察車', 'police car', '巡邏車'], 470, 1, 4, true], racecar: ['racing-car', '跑車', ['賽車', 'sports car', 'race car', '超跑'], 470, 1, 4, true],
  suv: ['sport-utility-vehicle', '休旅車', ['SUV', '吉普車', 'jeep'], 490, 1, 4, true],
  taxi: ['taxi', '計程車', ['taxi', '的士', '小黃'], 470, 1, 4, true], ambulance: ['ambulance', '救護車', [], 520, 1, 4, true],
  schoolbus: ['bus', '校車', ['school bus', '娃娃車'], 620, 1, 4, true], tram: ['tram', '電車', ['路面電車', '輕軌', '火車', 'train', '列車'], 600, 1, 4, true],
  trafficlight: ['vertical-traffic-light', '紅綠燈', ['traffic light', '交通號誌', '號誌燈'], 240, 1, 4, true],
  stopsign: ['stop-sign', '停車標誌', ['stop sign', '停止標誌', '路標', '交通標誌'], 170, 1, 4, true], cone: ['construction', '三角錐', ['交通錐', '路障', 'cone', 'traffic cone'], 150, 1, 4, true],
  bicycle: ['bicycle', '腳踏車', ['自行車', '單車', 'bike'], 330, 1, 4, true], scooter: ['kick-scooter', '滑板車', ['scooter'], 320, 1, 4, true],
  // 植物與石頭（3D 用 Ultimate Nature Pack、Ultimate Crops Pack 的模型）
  corn: ['ear-of-corn', '玉米', ['玉米棒', 'corn'], 60, 1, 4], cactus: ['cactus', '仙人掌', ['cactus'], 260, 1, 4, true],
  palmtree: ['palm-tree', '椰子樹', ['棕櫚樹', 'palm tree', 'palm'], 640, 1, 4, true], tree: ['deciduous-tree', '樹', ['大樹', '樹木', 'tree'], 640, 1, 4, true],
  pinetree: ['evergreen-tree', '松樹', ['杉樹', 'pine tree', 'pine'], 640, 1, 4, true], rock: ['rock', '石頭', ['岩石', '大石頭', 'rock', 'stone'], 150, 1, 4, true],
  xmastree: ['christmas-tree', '聖誕樹', ['christmas tree'], 640, 1, 4, true], campfire: ['fire', '營火', ['火', 'fire', 'bonfire', '篝火'], 220, 1, 4, true],
};
const PROPS = Object.values(EXTRA_PROPS).map((e) => e[0]);

import { hash } from './core.js';

/** Fluent Emoji 沒有的道具，本專案自己畫的圖（vendor/props/，CC0） */
const OWN = new Set(['watering-can', 'hula-hoop', 'exam-paper']);
/** 道具圖在 vendor/ 底下的路徑 */
export const artFile = (n) => (OWN.has(n) ? `props/${n}.svg` : `fluent/${n}.svg`);
// 圖：flat 平面版（SVG）
const SETS = {
  flat: { src: (n) => `../../vendor/${artFile(n)}`, art: {}, started: null },
};
const cache = new Map();

function raster(set, name, size) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = size / Math.max(img.naturalWidth || size, img.naturalHeight || size);
      const c = document.createElement('canvas');
      c.width = Math.round((img.naturalWidth || size) * k); c.height = Math.round((img.naturalHeight || size) * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      SETS[set].art[name] = c;
      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = new URL(SETS[set].src(name), import.meta.url).href;
  });
}

export function loadFluent(set = 'flat') {
  const S = SETS[set];
  if (S.started) return S.started;
  if (typeof Image === 'undefined') return (S.started = Promise.resolve(false));
  return (S.started = Promise.all(PROPS.map((n) => raster(set, n, 256))).then((r) => r.every(Boolean)));
}

/** 圖片；mirror 左右翻轉，tone 是 CSS filter（調色後快取）。還沒載入時回傳 null */
export function fluentArt(name, tone = '', mirror = false, set = 'flat') {
  const img = SETS[set].art[name];
  if (!img) return null;
  if (!tone && !mirror) return img;
  const k = set + '|' + name + '|' + tone + '|' + (mirror ? 1 : 0);
  if (!cache.has(k)) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    if (mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
    if (tone) g.filter = tone;
    g.drawImage(img, 0, 0);
    cache.set(k, c);
  }
  return cache.get(k);
}
