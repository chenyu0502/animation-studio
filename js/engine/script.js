// 劇本格式與檢查。AI（或範例）寫出的劇本先經過 normalizeScript，所有欄位都變成引擎看得懂的值：
// 不認得的動作、場景、顏色會換成最接近的，超出範圍的時間會被夾住，並把換掉的東西記在 notes 裡告訴使用者。
//
// 劇本與畫風無關：同一份劇本可以用任何畫風播放。

import { SPECIES } from './species.js';
import { CRITTERS, critterOf } from './critters.js';
import { EXTRA_PROPS } from './fluent.js';
import { RIDES, RIDE_HALF } from './rides.js';
import { CHAR_SCALE, clamp, hash, isIndoor } from './core.js';
import { applyLook, normalizeAccessories, normalizeLook, VOICE_PRESETS, OUTFITS, outfitName } from './looks.js';

/** 揹在身上的東西：書包、背包（書包一律揹在背上，不拿在手上）。預設顏色是紅色書包 */
export const WEARABLE = { backpack: '#c94b4b' };
const WEAR_ALIAS = { backpack: 'backpack', schoolbag: 'backpack', bag: 'backpack', 書包: 'backpack', 背包: 'backpack', 包包: 'backpack' };
function wearOf(w) {
  const kind = WEAR_ALIAS[String((typeof w === 'object' ? w?.kind : w) ?? '').trim().toLowerCase()];
  if (!kind) return null;
  return { kind, color: colorOf(typeof w === 'object' ? w?.color : null, WEARABLE[kind]) };
}

/** 劇本寫的動物名稱 → 物種代號（英文代號、中文名、別名；先比完全相同，再比最長的別名，「熊貓」不會被當成「熊」） */
/** 名稱比對到的長度：完全相同最高，其次是包含的最長別名 */
function aliasLen(entry, id, v) {
  const k = String(v ?? '').trim().toLowerCase();
  let len = 0;
  for (const a of [id, entry.name, ...entry.alias]) { const al = a.toLowerCase(); if (al === k) return 999; if (k.includes(al)) len = Math.max(len, al.length); }
  return len;
}
function whichAnimal(v) {
  const sp = speciesOf(v), cr = critterOf(v);
  if (!sp && !cr) return null;
  if (sp && cr) return aliasLen(SPECIES[sp], sp, v) >= aliasLen(CRITTERS[cr], cr, v) ? { species: sp } : { critter: cr };
  return sp ? { species: sp } : { critter: cr };
}

export function speciesOf(v) {
  const k = String(v ?? '').trim().toLowerCase();
  if (!k) return null;
  if (SPECIES[k]) return k;
  let best = null, len = 0;
  for (const [id, sp] of Object.entries(SPECIES)) {
    for (const a of [id, sp.name, ...sp.alias]) {
      const al = a.toLowerCase();
      if (al === k) return id;
      if (k.includes(al) && al.length > len) { best = id; len = al.length; }
    }
  }
  return best;
}

export const SCENES = {
  snow: '雪地公園',
  beach: '海邊',
  city: '城市街道',
  forest: '森林',
  park: '草地公園',
  playground: '遊樂場',
  room: '家裡客廳',
  classroom: '教室',
  supermarket: '超市',
  sea: '海底',
  desert: '沙漠',
  mushroom: '蘑菇森林',
  candy: '糖果王國',
};
export const TIMES = { day: '白天', sunset: '黃昏', night: '晚上' };
export const WEATHERS = { none: '無', snow: '下雪', rain: '下雨', leaves: '落葉', petals: '花瓣', stars: '星星' };
export const MOODS = { happy: '歡樂', playful: '俏皮', epic: '熱血', calm: '溫馨', tense: '緊張', sad: '感傷' };
export const KINDS = { person: '人', cat: '貓', dog: '狗' };
export const SIZES = { small: 0.78, normal: 1, big: 1.18 };
/** 角色的身高倍數：大小（small／normal／big）乘上角色建立設定的年齡與身高 */
export const sizeK = (ch) => (SIZES[ch.size] ?? 1) * (ch.look?.hk ?? 1);
export const HAIRS = ['short', 'long', 'spiky', 'sidepart', 'fringe', 'bowl', 'slick', 'curlytop', 'mohawk', 'bun', 'pigtails', 'bald', 'bob', 'ponytail', 'buzz', 'curly', 'wavy', 'twintails', 'braid', 'braids'];

/** 動作：名稱 → [說明, 預設秒數, 是否移動位置] */
export const ACTIONS = {
  idle: ['站著', 1, false],
  walk: ['走到', 1.6, true],
  run: ['跑到', 1, true],
  sneak: ['躡手躡腳走到', 1.8, true],
  chase: ['追（to 填對象）', 1.4, true],
  flee: ['逃跑（to 填位置）', 1.2, true],
  jump: ['跳起來', 0.7, false],
  wave: ['揮手', 1.2, false],
  cheer: ['歡呼', 1.2, false],
  dance: ['跳舞', 2, false],
  talk: ['說話（text 填台詞）', 1.8, false],
  laugh: ['大笑', 1.2, false],
  cry: ['哭', 1.6, false],
  angry: ['生氣跺腳', 1.2, false],
  roar: ['吼叫（猛獸、恐龍、怪獸；有巨大的吼聲、畫面震動。還在畫面外時只聽得到聲音：登場前先吼，聲音先到、再出場）', 1.4, false],
  surprised: ['嚇一跳', 0.8, false],
  think: ['思考', 1.5, false],
  shrug: ['攤手（無奈、沒辦法、無言）', 1.5, false],
  point: ['指向（target 填對象）', 1, false],
  sit: ['坐下', 2, false],
  sleep: ['睡覺', 2.5, false],
  fall: ['跌倒', 1.2, false],
  spin: ['轉圈', 1, false],
  dribble: ['運球、盤球（籃球用手一下一下拍；足球用腳一路帶著走；to 填位置就邊運球邊走過去；拿著籃球走路、跑步也會自動運球；籃球 target 填人、或寫「運球過人」就是過人：接近、晃一下、壓低換手、加速切過對方）', 2.4, true],
  screen: ['擋拆（target 填持球的人：走到防守他的人旁邊站穩擋住，持球的人運球從旁邊切過去，防守的人撞到被擋住；接著轉身往籃框切入、舉手要球）', 3, false],
  getopen: ['無球跑位（籃球：站穩、前手舉高要球，看著 target（持球的人）；寫 to 就先跑到那裡）', 1.8, false],
  boxout: ['卡位（target 填被擋的人：背對他擋在他和籃框之間，屁股往後頂、雙手手肘撐開，抬頭看籃框；他會從後面推、想繞過來）', 2.4, false],
  guard: ['防守（壓低重心、張開雙手擋在 target 前面；運球過人時被過的人會自動防守）', 2.4, false],
  steal: ['抄截（target 填運球或傳球的人：運球時伸手把球撥掉、撿起來搶走；傳球時衝到中間把球截下來）', 2, false],
  block: ['蓋火鍋（target 填投籃的人：擋在他和籃框之間，他出手時跳起來一手把球拍掉，球不會進）', 2.4, false],
  rebound: ['搶籃板（別人投籃沒進時：先到籃框前卡位盯著球，跳起來在最高點雙手抓住彈出來的球，落地把球護在胸前；好幾個人搶同一球時第一個搶到）', 2.4, false],
  shoot: ['投籃（prop 填籃球；先運球，走到籃框前跳起來雙手投籃；有時候會投不進（miss 填 true 一定不進、false 一定進）；場上沒有籃框會自動放一個）', 2.4, false],
  swim: ['游泳（to 填位置就游過去；會自動換上泳裝；海底場景在水中游，其他場景在水面上游，身邊有一片水）', 2.4, true],
  trick: ['足球花式（把球挑起來、胸口停球、腳顛一下，再一腳踢出去）', 3.2, false],
  volley: ['打排球（prop 填排球；用手擊球，不是用腳踢：雙手舉高把球往上托、拍出去，高高的弧線飛給 target，對方接著打回來；兩個人以上互相傳球，沒寫 target 會傳給最近的人；只有一個人時自己往上托球）', 1.2, false],
  kick: ['踢（prop 填球，例如足球；用腳踢：球在腳邊，踢出去貼著地面低低飛、落地彈幾下滾停；target 可以填對象）', 0.9, false],
  throw: ['丟東西（prop 填道具，target 填對象；同時砸中好幾個人時 target 填陣列，例如 ["c1","c2"]；也可以丟雪人；球丟給人是傳球，對方會接住，要打中人寫 hit: true 或「砸」；籃球寫「擊地傳球」是地板反彈傳球）', 0.9, false],
  pickup: ['撿起（prop 填道具）', 0.8, false],
  pedalboat: ['騎腳踏船（海邊會先走進背景的海裡，坐上天鵝造型的腳踏船，雙腳輪流踩踏板，船尾的槳輪跟著轉，慢慢往前開；to 填位置就騎過去；會自動換上泳裝）', 5, true],
  tow: ['開快艇拖香蕉船（坐香蕉船時自動加上的船長，不用寫）', 6, true],
  bananaboat: ['坐香蕉船（海邊會先走進背景的海裡，跨坐上黃色的香蕉船，雙手抓著前面的把手；前面的快艇用繩子拖著香蕉船往前開，一路上下彈跳；同一時間一起坐的人坐同一條船，一個接一個排好；to 填位置就開過去；會自動換上泳裝）', 6, true],
  sup: ['立槳（站立式划槳 SUP：海邊會先走進背景的海裡，站上又長又寬的立槳板，雙手一上一下握著單頭長槳，在身體旁邊往後划水，慢慢划過去；to 填位置就划過去；會自動換上泳裝）', 5, true],
  kayak: ['划獨木舟（海邊會先走進背景的海裡，坐進獨木舟裡，雙手握著雙頭槳左右輪流划水，慢慢划過去；to 填位置就划過去；會自動換上泳裝）', 5, true],
  jetski: ['騎水上摩托車（海邊會先走進背景的海裡，跨坐在水上摩托車上，雙手握著把手，在海面上開過去，後面噴出白色水花；to 填位置就開過去；會自動換上泳裝）', 4, true],
  surf: ['衝浪（站在衝浪板上乘浪：海邊會先走進背景的海裡，站上衝浪板，膝蓋微彎、雙手張開保持平衡，隨著浪上下起伏；to 填位置就沿著浪滑過去；會自動換上泳裝）', 4, true],
  flykite: ['放風箏（prop 填風箏；風箏飛到天上，手舉高拉著線；to 填位置就邊拉線邊走過去，風箏在後面跟著；結束時把風箏收回手上）', 4, true],
  build: ['堆沙堡（prop 填沙堡；蹲在沙堡旁邊用雙手一下一下拍沙子，沙堡從一小堆沙慢慢堆成城堡；沒有沙堡會在旁邊放一個；好幾個人可以一起堆同一個）', 3, false],
  give: ['給（prop 填道具，target 填對象）', 1.2, false],
  eat: ['吃（prop 填道具）', 1.6, false],
  hug: ['擁抱（target 填對象）', 1.6, false],
  look: ['看向（target 填對象）', 1, false],
  duck: ['蹲下閃躲（飛過來的東西會從頭上飛過，打中後面的東西）', 0.8, false],
  roll: ['滾雪球（prop 填雪球；滾越久雪球越大，可以從 t=0 一直滾）', 3, false],
  lift: ['舉起（prop 填道具，大雪球也舉得起來）', 1, false],
  open: ['打開（prop 填寶箱或禮物；會先走過去，裡面的道具這時才跳出來）', 1.4, false],
  board: ['上車（prop 填交通工具，例如校車、公車；會先走到車門，上車後就在車裡、跟著車開走。車子要先 arrive 到站；好幾個人上車時依序排隊上）', 1.2, false],
  photo: ['幫人拍照（target 填被拍的人，可以是陣列；不填就是其他所有人。拍照的人走到另一端、雙手舉相機，被拍的人聚在一起）', 2.6, false],
  water: ['澆水（澆花、澆菜：拿著澆水壺往前伸，對著地上的植物灑水；沒寫 prop 會自動拿一個澆水壺，只在澆水時拿出來）', 3, false],
  plant: ['播種、種東西（蹲下把種子、幼苗放進土裡）', 2.8, false],
  harvest: ['採收（摘菜、拔蘿蔔、摘水果：彎腰從地上拔起來）', 2.5, false],
  phone: ['講電話（手機拿在耳邊說話；沒寫 prop 會自動拿一支手機，只在講電話時拿出來；要說的話另外寫 talk）', 3, false],
  read: ['看報紙、看書（雙手在胸前拿著攤開，低頭看，偶爾翻頁；可以坐著看；沒寫 prop 會自動拿一份報紙（寫看書、讀書時是一本書），只在看的時候拿出來）', 3, false],
  swing: ['盪鞦韆（走到鞦韆前坐上去，雙手握繩子、腿一伸一收越盪越高，最後慢慢停下來；prop 填鞦韆，沒寫就用最近的，都沒有會自動放一座；一座一次坐一個人；盪的時候可以同時寫 talk 說話；至少 4 秒比較好看）', 5, false],
  pushswing: ['推鞦韆（target 填坐鞦韆的人：站到他後面，每次盪回來就雙手把他往前推；那個人沒寫 swing 會自動坐上去盪）', 5, false],
  seesaw: ['玩蹺蹺板（走過去坐在其中一頭、握著把手；兩個人坐兩頭就輪流蹬地一上一下：兩個人各寫一個 seesaw，或 target 填一起玩的人；prop 填蹺蹺板，沒寫會自動放一座；至少 5 秒）', 6, false],
  dome: ['爬攀爬架（走到旁邊、手腳並用爬上半圓形的架子，坐在最上面揮手，再爬下來；一座最多 2 人，各爬一邊；prop 填攀爬架，沒寫會自動放一座；至少 6 秒）', 8, false],
  springer: ['騎彈簧小馬（坐上去握著把手前後搖；一隻坐 1 人；prop 填彈簧小馬，沒寫會自動放一隻）', 5, false],
  sandbox: ['在沙坑玩沙（蹲在沙坑裡用手堆沙，沙堆會越來越高；一座最多 2 人；prop 填沙坑，沒寫會自動放一座；海邊堆沙堡用 build）', 6, false],
  slide: ['溜滑梯（走到梯子、一階一階爬上平台，坐下來溜到底再站起來；prop 填溜滑梯，沒寫就用最近的，都沒有會自動放一座；好幾個人會輪流溜；時間長會再爬上去溜一次；一次大約 5 秒）', 5, false],
  hula: ['玩呼拉圈（呼拉圈套在腰上，一直扭腰讓圈轉，雙手舉高；沒寫 prop 會自動拿一個呼拉圈，只在玩的時候出現）', 3, false],
  push: ['推東西（推車、推門、推箱子：身體前傾、雙手往前推；推雪球請用 roll）。購物車（cart）裡可以放東西：道具寫 in 填購物車的 id，推的時候跟著車一起走', 2.6, false],
};

export const PROPS = {
  ball: '球', snowball: '雪球', fish: '魚', bone: '骨頭', gift: '禮物（可以打開：裡面的道具寫 in）', cake: '蛋糕', flower: '花',
  balloon: '氣球', star: '星星', heart: '愛心', book: '書', apple: '蘋果', icecream: '冰淇淋', umbrella: '雨傘',
  snowman: '雪人（大型，放在地上；被雪球打中帽子會飛掉）',
  hoop: '籃球架（大型，放在地上；投籃用，籃框朝向畫面中間）',
  dock: '碼頭（大型，放在地上，木頭棧橋）', boat: '小船（大型，放在地上，木頭划船）',
  chest: '寶箱（大型，放在地上；裡面的道具寫 in，打開時才跳出來）',
  sandcastle: '沙堡（大型，放在沙灘上；有人 build 堆沙堡時從一小堆沙用手慢慢堆成城堡，沒人堆就是堆好的沙堡）',
  chair: '椅子（家具，放在地上；坐下時走過去坐，坐 1 人）', sofa: '沙發（家具，放在地上；坐下時走過去坐，最多坐 3 人）', bench: '長椅（家具，放在地上；坐下時走過去坐，最多坐 2 人）',
  beachmat: '沙灘墊（家具，鋪在沙灘上、有遮陽傘；坐下時走過去坐在墊子上休息，最多坐 3 人；海邊坐下會自動坐這裡）',
  swing: '鞦韆（大型，放在地上；人用 swing 盪鞦韆坐上去玩，一次 1 人）', slide: '溜滑梯（大型，放在地上；人用 slide 溜滑梯爬上去溜下來）',
  dome: '攀爬架（大型，放在地上；人用 dome 爬上去玩，最多 2 人）',
  springer: '彈簧小馬（大型，放在地上；人用 springer 騎上去搖，1 人）',
  sandbox: '沙坑（大型，放在地上；人用 sandbox 蹲在裡面玩沙，最多 2 人）',
  seesaw: '蹺蹺板（大型，放在地上；人用 seesaw 坐上去玩，最多 2 人）',
  ...Object.fromEntries(Object.entries(EXTRA_PROPS).map(([k, e]) => [k, e[1] + (e[6] ? '（大型，放在地上，不能撿）' : '')])),
};
/** 大型道具：放在地上，不能撿、丟、送、吃 */
export const isBigProp = (kind) => kind === 'chest' || kind === 'sandcastle' || kind === 'hoop' || kind === 'snowman' || kind === 'dock' || kind === 'boat' || RIDES.has(kind) || !!SEATS[kind] || !!EXTRA_PROPS[kind]?.[6];
/**
 * 可以坐的家具：人坐下一定坐在上面（走過去再坐）。slots：每個座位離家具中心多遠（2D 像素，乘上 CHAR_SCALE）。
 * 劇本沒有家具時自動放一張（客廳是沙發，其他場景是長椅），一開始就在場景裡，不會坐下時才變出來。
 */
export const SEATS = { chair: { slots: [0] }, sofa: { slots: [-150, 0, 150], full: [-171, -57, 57, 171] }, bench: { slots: [-86, 86] },
  // 沙灘墊：鋪在地上（ground），坐在墊子上、腿往前伸直；h 是坐的高度（墊子的厚度）
  beachmat: { slots: [-125, 125], full: [-185, 0, 185], h: 5, ground: true } };
/** 座位的位子（相對座位中心的 2D x）：沙發平常 3 個位子，排到 4 個人時改成 4 個靠近一點的位子（prop.seats = 4） */
export const seatSlots = (p) => (p.seats && SEATS[p.kind].full?.length === p.seats ? SEATS[p.kind].full : SEATS[p.kind].slots);
const seatCap = (kind) => (SEATS[kind].full ?? SEATS[kind].slots).length;
/** 椅面高度（2D 像素，乘上 CHAR_SCALE）：大人坐下時大腿水平、小腿垂直，腳剛好踩在地上 */
export const SEAT_H = 56;
/** 這個場景自動放的座位 */
export const seatKindFor = (scene) => (scene === 'room' ? 'sofa' : scene === 'classroom' ? 'chair' : scene === 'beach' ? 'beachmat' : 'bench');
/** 自動放的沙灘墊放在背景遮陽傘的位置（2D 背景的洋傘在 x≈72），劇本有沙灘墊時背景就不畫原本的洋傘 */
export const BEACHMAT_X = 72;

export const EFFECTS = {
  impact: '撞擊', sparkle: '閃亮', hearts: '愛心', confetti: '彩帶', question: '問號', exclaim: '驚嘆號', zzz: '睡覺 Z', sweat: '汗滴', smoke: '一陣煙',
  // 動態表情（engine/emote.js）：頭上冒出會動的表情；煙火、彩虹、閃電出現在角色上方的天空
  idea: '靈光一閃', music: '音符', fire: '熱血火焰', star: '閃亮星星', love: '愛心眼', cry: '大哭', lol: '笑翻', shock: '嚇壞', thinking: '思考中',
  mindblown: '腦袋爆炸', party: '派對', clap: '拍手', strong: '加油', angry: '氣炸', ghost: '鬼', hundred: '一百分', fireworks: '煙火', rainbow: '彩虹', lightning: '閃電',
};

/** 會開的交通工具（props 可以寫 arrive、leave、from）與開進場、開走各花幾秒 */
export const DRIVES = new Set(['car', 'bus', 'taxi', 'ambulance', 'schoolbus', 'tram', 'policecar', 'racecar', 'suv']);
export const DRIVE_SEC = 2.2;
/** 交通工具圖片原本車頭朝向（-1 朝左）：開動時依行進方向翻轉 */
export const NOSE = { car: -1, bus: -1, taxi: -1, ambulance: -1, schoolbus: -1, tram: -1, policecar: -1, racecar: -1, suv: -1, cart: -1 };
export const SHOTS = { wide: '全景', medium: '中景', close: '特寫' };

export const NAMED_COLORS = {
  red: '#e0473c', orange: '#f08a2c', yellow: '#f2c230', green: '#4fa35a', teal: '#2fb3a6', blue: '#3b6fd4',
  navy: '#273c75', purple: '#8a5cc7', pink: '#f08bb0', brown: '#8a5a3c', black: '#2b2730', white: '#f4f1ea',
  gray: '#8d8d96', grey: '#8d8d96', cream: '#f3e2c0', ginger: '#e8833a', tabby: '#b9865a',
  紅: '#e0473c', 橘: '#f08a2c', 黃: '#f2c230', 綠: '#4fa35a', 藍: '#3b6fd4', 紫: '#8a5cc7', 粉紅: '#f08bb0',
  咖啡: '#8a5a3c', 棕: '#8a5a3c', 黑: '#2b2730', 白: '#f4f1ea', 灰: '#8d8d96', 米: '#f3e2c0',
};
const OUTFIT_DEFAULTS = ['#3b6fd4', '#e0473c', '#4fa35a', '#f08bb0', '#f2c230', '#8a5cc7', '#2fb3a6', '#f08a2c'];
const HAIR_COLORS = ['#3a2a24', '#2b2730', '#7a4a2a', '#c98a3a', '#3a2a24', '#5a3a2a'];
const ANIMAL_COLORS = { cat: ['#e8833a', '#2b2730', '#f4f1ea', '#8d8d96', '#b9865a'], dog: ['#c98a4a', '#f4f1ea', '#5a3a2a', '#2b2730', '#e8c890'] };

/** 畫面外的位置：-10 是左邊畫面外、110 是右邊畫面外（角色從這裡走進來，或走到這裡離開） */
export const OFF_LEFT = -10, OFF_RIGHT = 110;
/** 角色位置：小於 0 一律當成左邊畫面外、大於 100 當成右邊畫面外，其餘夾在 5～95 */
export const stagePos = (v) => (v < 0 ? OFF_LEFT : v > 100 ? OFF_RIGHT : Math.min(95, Math.max(5, v)));

/** 配音類型（Claude Flow 的 /api/animate/voice 依此選聲音） */
export const VOICES = { boy: '小男孩', girl: '小女孩', man: '男人', woman: '女人', 'old-man': '爺爺', 'old-woman': '奶奶', cat: '貓', dog: '狗' };
/** 劇本沒寫配音時依外型推測：貓狗用自己的叫聲，人依體型與髮型 */
export function guessVoice(c) {
  if (c.critter) return CRITTERS[c.critter].h < 130 ? 'cat' : 'dog'; // 小動物用貓的聲音（可愛），大的用狗的
  if (c.kind !== 'person') return c.kind;
  const female = ['long', 'pigtails', 'bun', 'bob', 'ponytail', 'wavy', 'twintails', 'braid', 'braids'].includes(c.hair);
  if (c.hair === 'bald') return 'old-man';
  if (c.size === 'small') return female ? 'girl' : 'boy';
  return female ? 'woman' : 'man';
}

export const LIMITS = { minDur: 5, maxDur: 30, maxChars: 8, maxProps: 12, maxActions: 90 };

const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v, max = 60) => String(v ?? '').trim().slice(0, max);
const pickKey = (v, table, d) => {
  const k = str(v, 30).toLowerCase();
  if (k in table) return k;
  // 中文說明也接受（例如「海邊」「跑到」）
  const hit = Object.entries(table).find(([, val]) => (Array.isArray(val) ? val[0] : val) === str(v, 30));
  return hit ? hit[0] : d;
};

export function colorOf(v, fallback) {
  const s = str(v, 20);
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) return '#' + [...s.slice(1)].map((c) => c + c).join('').toLowerCase();
  const k = s.toLowerCase();
  if (NAMED_COLORS[k]) return NAMED_COLORS[k];
  const zh = Object.keys(NAMED_COLORS).find((n) => s.includes(n) && /[一-鿿]/.test(n));
  return zh ? NAMED_COLORS[zh] : fallback;
}

/** 做這個動作時手上拿的工具（沒寫 prop 就自動給一個，只在做動作時拿出來） */
export const TOOL_OF = { phone: 'phone', water: 'wateringcan', read: 'newspaper', hula: 'hulahoop' };
/** 動作的近義詞（AI 常寫的別名） */
export const ACTION_ALIASES = {
  // 日常動作（澆水、播種、採收、講電話、推、看報紙、玩呼拉圈）
  看報紙: 'read', 看報: 'read', 讀報: 'read', 讀報紙: 'read', 翻報紙: 'read', 看雜誌: 'read', 看書: 'read', 讀書: 'read', 唸書: 'read', 念書: 'read', 閱讀: 'read', 看繪本: 'read', 看故事書: 'read', 看小說: 'read', reading: 'read', 'read newspaper': 'read', read_newspaper: 'read', 'read book': 'read',
  盪鞦韆: 'swing', 蕩鞦韆: 'swing', 盪秋千: 'swing', 蕩秋千: 'swing', 盪秋韆: 'swing', 玩鞦韆: 'swing', 坐鞦韆: 'swing', 鞦韆: 'swing', 秋千: 'swing', swinging: 'swing', 'ride swing': 'swing', swing_ride: 'swing', 溜滑梯: 'slide', 玩溜滑梯: 'slide', 滑滑梯: 'slide', 溜下來: 'slide', 溜滑道: 'slide', 滑下來: 'slide', 滑梯: 'slide', sliding: 'slide', 'go down slide': 'slide', 'slide down': 'slide', slide_down: 'slide',
  攀爬架: 'dome', 爬攀爬架: 'dome', 玩攀爬架: 'dome', 爬格子: 'dome', 爬架子: 'dome', 'jungle gym': 'dome', 'climb dome': 'dome', 彈簧小馬: 'springer', 騎彈簧小馬: 'springer', 玩彈簧小馬: 'springer', 坐彈簧小馬: 'springer', 彈簧馬: 'springer', 搖搖馬: 'springer', 騎搖搖馬: 'springer', 玩搖搖馬: 'springer', 搖搖樂: 'springer', 'spring rider': 'springer', 沙坑: 'sandbox', 玩沙坑: 'sandbox', 挖沙: 'sandbox', 挖沙子: 'sandbox', 堆沙子: 'sandbox', sandpit: 'sandbox', 'play sand': 'sandbox',
  推鞦韆: 'pushswing', 推秋千: 'pushswing', 推盪鞦韆: 'pushswing', 幫忙推鞦韆: 'pushswing', 幫推鞦韆: 'pushswing', pushswings: 'pushswing', push_swing: 'pushswing', 'push swing': 'pushswing', 蹺蹺板: 'seesaw', 翹翹板: 'seesaw', 玩蹺蹺板: 'seesaw', 玩翹翹板: 'seesaw', 坐蹺蹺板: 'seesaw', 坐翹翹板: 'seesaw', 'see-saw': 'seesaw', 'teeter-totter': 'seesaw', 'ride seesaw': 'seesaw',
  呼拉圈: 'hula', 呼啦圈: 'hula', 玩呼拉圈: 'hula', 玩呼啦圈: 'hula', 轉呼拉圈: 'hula', 轉呼啦圈: 'hula', 搖呼拉圈: 'hula', 搖呼啦圈: 'hula', 扭呼拉圈: 'hula', 甩呼拉圈: 'hula', hulahoop: 'hula', 'hula hoop': 'hula', hula_hoop: 'hula', hooping: 'hula',
  澆水: 'water', 澆花: 'water', 澆菜: 'water', 灑水: 'water', watering: 'water', 播種: 'plant', 種花: 'plant', 種樹: 'plant', 種菜: 'plant', 種植: 'plant', 插秧: 'plant', 種: 'plant', sow: 'plant', planting: 'plant', seed: 'plant',
  採收: 'harvest', 收成: 'harvest', 摘菜: 'harvest', 摘水果: 'harvest', 拔蘿蔔: 'harvest', 拔菜: 'harvest', 摘: 'harvest', pick: 'harvest', reap: 'harvest',
  講電話: 'phone', 打電話: 'phone', 接電話: 'phone', 講手機: 'phone', 打手機: 'phone', 通電話: 'phone', call: 'phone', telephone: 'phone', 推: 'push', 推車: 'push', 推購物車: 'push', 推手推車: 'push', 推推車: 'push', 推箱子: 'push', 推門: 'push', 推動: 'push', shove: 'push', pushing: 'push',
  stand: 'idle', wait: 'idle', move: 'walk', go: 'walk', approach: 'walk', dash: 'run', rush: 'run', hop: 'jump',
  say: 'talk', speak: 'talk', shout: 'talk', yell: 'talk', celebrate: 'cheer', clap: 'cheer', smile: 'laugh', giggle: 'laugh',
  weep: 'cry', sad: 'cry', mad: 'angry', stomp: 'angry', growl: 'roar', 吼: 'roar', 吼叫: 'roar', 咆哮: 'roar', 怒吼: 'roar', 嘶吼: 'roar', 大吼: 'roar', shock: 'surprised', scared: 'surprised', gasp: 'surprised',
  shrugs: 'shrug', 攤手: 'shrug', 聳肩: 'shrug', 無奈: 'shrug', helpless: 'shrug', whatever: 'shrug',
  wonder: 'think', sitdown: 'sit', rest: 'sit', nap: 'sleep', trip: 'fall', slip: 'fall', twirl: 'spin', toss: 'throw',
  grab: 'pickup', take: 'pickup', hand: 'give', bite: 'eat', cuddle: 'hug', watch: 'look', follow: 'chase', escape: 'flee', runaway: 'flee',
  catch: 'pickup', 腳踏船: 'pedalboat', 騎腳踏船: 'pedalboat', 踩腳踏船: 'pedalboat', 坐腳踏船: 'pedalboat', 划腳踏船: 'pedalboat', 玩腳踏船: 'pedalboat', 天鵝船: 'pedalboat', 騎天鵝船: 'pedalboat', 踩天鵝船: 'pedalboat', 坐天鵝船: 'pedalboat', 天鵝腳踏船: 'pedalboat', 踩船: 'pedalboat', pedalboat: 'pedalboat', 'pedal boat': 'pedalboat', 'paddle boat': 'pedalboat', paddleboat: 'pedalboat', 'swan boat': 'pedalboat', 香蕉船: 'bananaboat', 坐香蕉船: 'bananaboat', 玩香蕉船: 'bananaboat', 騎香蕉船: 'bananaboat', 乘香蕉船: 'bananaboat', 搭香蕉船: 'bananaboat', 拖香蕉船: 'bananaboat', bananaboat: 'bananaboat', 'banana boat': 'bananaboat', 'banana-boat': 'bananaboat', 'ride banana boat': 'bananaboat', 踢: 'kick', 踢球: 'kick', 砸: 'throw', 砸人: 'throw', 砸中: 'throw', 丟中: 'throw', 打中: 'throw', 躲避球: 'throw', 傳球: 'throw', 傳: 'throw', 傳給: 'throw', 傳過去: 'throw', 胸前傳球: 'throw', 擊地傳球: 'throw', 地板傳球: 'throw', 彈地傳球: 'throw', 傳接球: 'throw', 傳籃球: 'throw', 傳足球: 'kick', 踢給: 'kick', 踢傳: 'kick', pass: 'throw', 'chest pass': 'throw', 'bounce pass': 'throw', 運球: 'dribble', 運球過人: 'dribble', 過人: 'dribble', 晃過: 'dribble', 晃人: 'dribble', 切入: 'dribble', 突破: 'dribble', 運球突破: 'dribble', 運球切入: 'dribble', 換手運球: 'dribble', 胯下運球: 'dribble', crossover: 'dribble', 'cross over': 'dribble', 'dribble past': 'dribble', 防守: 'guard', 防: 'guard', 擋人: 'guard', 盯人: 'guard', 擋拆: 'screen', 擋切: 'screen', 掩護: 'screen', 做掩護: 'screen', 擋人掩護: 'screen', 單擋: 'screen', 高位擋拆: 'screen', 擋拆配合: 'screen', 掩護切入: 'screen', 'pick and roll': 'screen', 'pick-and-roll': 'screen', 'set screen': 'screen', screen: 'screen', pick: 'screen', 卡位: 'boxout', 卡籃板: 'boxout', 卡住位置: 'boxout', 搶位置: 'boxout', 擋位: 'boxout', 頂位: 'boxout', 頂住: 'boxout', boxout: 'boxout', 'box out': 'boxout', 'box-out': 'boxout', 'box him out': 'boxout', guard: 'guard', defend: 'guard', defense: 'guard', 拍球: 'dribble', 盤球: 'dribble', 帶球: 'dribble', 花式: 'trick', 撿貝殼: 'pickup', 撿海螺: 'pickup', 找貝殼: 'pickup', 拾貝殼: 'pickup', 'collect shells': 'pickup', 浮潛: 'swim', 去浮潛: 'swim', 去潛水: 'swim', 潛水去: 'swim', 玩浮潛: 'swim', snorkel: 'swim', snorkeling: 'swim', 立槳: 'sup', 玩立槳: 'sup', 划立槳: 'sup', 站立槳: 'sup', 立式划槳: 'sup', 站立划槳: 'sup', 站著划槳: 'sup', 槳板: 'sup', 立槳板: 'sup', 划槳板: 'sup', 立槳衝浪: 'sup', sup: 'sup', paddleboard: 'sup', paddleboarding: 'sup', 'paddle board': 'sup', 'stand up paddle': 'sup', 'stand-up paddle': 'sup', 'stand up paddling': 'sup', 獨木舟: 'kayak', 划獨木舟: 'kayak', 划船: 'kayak', 划槳: 'kayak', 划小船: 'kayak', 皮艇: 'kayak', 划皮艇: 'kayak', 輕艇: 'kayak', 划輕艇: 'kayak', kayak: 'kayak', kayaking: 'kayak', canoe: 'kayak', paddle: 'kayak', 水上摩托車: 'jetski', 騎水上摩托車: 'jetski', 開水上摩托車: 'jetski', 水上機車: 'jetski', 騎水上機車: 'jetski', 開水上機車: 'jetski', 水上摩托: 'jetski', 摩托艇: 'jetski', 騎摩托艇: 'jetski', jetski: 'jetski', 'jet ski': 'jetski', 'jet-ski': 'jetski', 衝浪: 'surf', 玩衝浪: 'surf', 去衝浪: 'surf', 乘浪: 'surf', 滑浪: 'surf', 衝浪板: 'surf', 站在衝浪板上: 'surf', surf: 'surf', surfing: 'surf', 放風箏: 'flykite', 玩風箏: 'flykite', 放風筝: 'flykite', 拉風箏: 'flykite', 風箏: 'flykite', flykite: 'flykite', 'fly kite': 'flykite', 'fly a kite': 'flykite', kite: 'flykite', 堆沙堡: 'build', 蓋沙堡: 'build', 做沙堡: 'build', 堆城堡: 'build', 玩沙: 'build', 堆沙: 'build', 玩沙子: 'build', 沙雕: 'build', build: 'build', 'build sandcastle': 'build', 打排球: 'volley', 排球: 'volley', 托球: 'volley', 殺球: 'volley', 扣球: 'volley', 發球: 'volley', 擊球: 'volley', 墊球: 'volley', 接球: 'volley', volley: 'volley', volleyball: 'volley', spike: 'volley', bump: 'volley', serve: 'volley', 游泳: 'swim', 游: 'swim', 游過去: 'swim', 潛水: 'swim', 划水: 'swim', 玩水: 'swim', swimming: 'swim', dive: 'swim', 停球: 'trick', 胸部停球: 'trick', 顛球: 'trick', 挑球: 'trick', juggle: 'trick', freestyle: 'trick', bounce: 'dribble', 抄截: 'steal', 抄球: 'steal', 抄: 'steal', 抄走: 'steal', 抄截球: 'steal', 抄到球: 'steal', 斷球: 'steal', 搶斷: 'steal', 偷球: 'steal', 截球: 'steal', 攔截: 'steal', 截傳球: 'steal', 攔截傳球: 'steal', 抄截傳球: 'steal', 抄傳球: 'steal', steal: 'steal', steals: 'steal', intercept: 'steal', interception: 'steal', 蓋火鍋: 'block', 火鍋: 'block', 蓋帽: 'block', 搧帽: 'block', 封蓋: 'block', 封阻: 'block', 蓋他火鍋: 'block', 賞火鍋: 'block', 送火鍋: 'block', block: 'block', 'block shot': 'block', blocks: 'block', 搶籃板: 'rebound', 籃板: 'rebound', 搶籃板球: 'rebound', 抓籃板: 'rebound', 拿籃板: 'rebound', 搶板: 'rebound', 進攻籃板: 'rebound', 防守籃板: 'rebound', 籃板球: 'rebound', rebound: 'rebound', 'grab rebound': 'rebound', 上籃: 'shoot', 切入上籃: 'shoot', 三步上籃: 'shoot', 帶球上籃: 'shoot', 運球上籃: 'shoot', 低手上籃: 'shoot', 擦板上籃: 'shoot', 挑籃: 'shoot', 上籃得分: 'shoot', 衝籃上籃: 'shoot', layup: 'shoot', 'lay up': 'shoot', 'lay-up': 'shoot', 'drive layup': 'shoot', 投籃: 'shoot', 跑位: 'getopen', 無球跑位: 'getopen', 空手跑位: 'getopen', 要球: 'getopen', 舉手要球: 'getopen', 喊要球: 'getopen', 'get open': 'getopen', getopen: 'getopen', 'call for ball': 'getopen', 灌籃: 'shoot', 扣籃: 'shoot', 快攻: 'shoot', 打快攻: 'shoot', 快攻上籃: 'shoot', 快攻灌籃: 'shoot', 快攻得分: 'shoot', 推快攻: 'shoot', 衝快攻: 'shoot', 發動快攻: 'shoot', 一條龍: 'shoot', 一條龍上籃: 'shoot', 'fast break': 'shoot', fastbreak: 'shoot', 'fast-break': 'shoot', 'fast break layup': 'shoot', 灌籃得分: 'shoot', 爆扣: 'shoot', 暴扣: 'shoot', 單手灌籃: 'shoot', 雙手灌籃: 'shoot', 切入灌籃: 'shoot', 衝籃灌籃: 'shoot', 投球: 'shoot', dunk: 'shoot', 'slam dunk': 'shoot', slam: 'shoot', dunks: 'shoot', 'shoot': 'shoot', bark: 'talk', meow: 'talk',
  dodge: 'duck', crouch: 'duck', squat: 'duck', evade: 'duck', 蹲下: 'duck', 閃躲: 'duck', 滾雪球: 'roll',
  raise: 'lift', hoist: 'lift', heave: 'lift', 舉起: 'lift',
  unbox: 'open', unwrap: 'open', 打開: 'open', 開箱: 'open', 開啟: 'open', 拆開: 'open', 拆禮物: 'open', 掀開: 'open',
  photograph: 'photo', snap: 'photo', picture: 'photo', 'take photo': 'photo', take_photo: 'photo', 拍照: 'photo', 照相: 'photo', 幫忙拍照: 'photo', 合照: 'photo',
};
/** 可以打開的容器：裡面的道具（prop.in）打開時才跳出來 */
export const CONTAINERS = new Set(['chest', 'gift']);
/** 劇本沒寫 in 時，打開容器後才第一次用到、或像寶物的道具，當成本來就在裡面 */
const TREASURE = new Set(['gem', 'trophy', 'crown', 'key', 'star', 'heart', 'letter', 'wand', 'teddy', 'popper', 'candy', 'lollipop']);

const PROP_ALIASES = {
  攀爬架: 'dome', 爬格子: 'dome', 'jungle gym': 'dome', junglegym: 'dome', climber: 'dome', 彈簧小馬: 'springer', 彈簧馬: 'springer', 搖搖馬: 'springer', 搖搖樂: 'springer', 'spring rider': 'springer', 沙坑: 'sandbox', 沙池: 'sandbox', sandpit: 'sandbox',
  蹺蹺板: 'seesaw', 翹翹板: 'seesaw', 'see-saw': 'seesaw', 'teeter-totter': 'seesaw',
  鞦韆: 'swing', 秋千: 'swing', 盪鞦韆: 'swing', swings: 'swing', swingset: 'swing', 'swing set': 'swing', 溜滑梯: 'slide', 滑梯: 'slide', 滑道: 'slide',
  寶箱: 'chest', 箱子: 'chest', 木箱: 'chest', 藏寶箱: 'chest', 百寶箱: 'chest', 寶盒: 'chest', 盒子: 'chest', 箱: 'chest', treasure: 'chest', 'treasure chest': 'chest', box: 'chest', crate: 'chest', trunk: 'chest',
  小船: 'boat', 船: 'boat', 划船: 'boat', 獨木舟: 'boat', canoe: 'boat', rowboat: 'boat', 碼頭: 'dock', 棧橋: 'dock', 木棧道: 'dock', pier: 'dock', 椅子: 'chair', 凳子: 'chair', stool: 'chair', seat: 'chair', 沙發: 'sofa', couch: 'sofa', 沙堡: 'sandcastle', 沙雕: 'sandcastle', 沙城堡: 'sandcastle', sandcastle: 'sandcastle', 'sand castle': 'sandcastle', 長椅: 'bench', 長凳: 'bench', 板凳: 'bench', 公園長椅: 'bench', 沙灘墊: 'beachmat', 沙灘巾: 'beachmat', 海灘墊: 'beachmat', 地墊: 'beachmat', 野餐墊: 'beachmat', 墊子: 'beachmat', 遮陽傘: 'beachmat', 洋傘: 'beachmat', 海灘傘: 'beachmat', beachmat: 'beachmat', 'beach mat': 'beachmat', towel: 'beachmat',
  snow: 'snowball', present: 'gift', 雪人: 'snowman', 籃框: 'hoop', 籃球框: 'hoop', 籃球架: 'hoop', basket: 'hoop', basketball_hoop: 'hoop', 大雪球: 'snowball', 巨型雪球: 'snowball', 魚: 'fish', 球: 'ball', 雪球: 'snowball', 骨頭: 'bone', 禮物: 'gift', 蛋糕: 'cake', 花: 'flower', 氣球: 'balloon', 書: 'book', 蘋果: 'apple', 冰淇淋: 'icecream', 雨傘: 'umbrella', toy: 'ball', food: 'apple', sausage: 'bone',
  // 擴充道具的中文名與別名
  ...Object.fromEntries(Object.entries(EXTRA_PROPS).flatMap(([k, e]) => [[e[1], k], [e[0], k], ...e[2].map((a) => [a, k])])),
};

/**
 * @param {any} raw AI 或使用者給的劇本
 * @returns {{ script: object, notes: string[] }}
 */
/**
 * 排隊：好幾個人在差不多的時間（1.5 秒內）走向差不多的地方（相差 6% 內，或同一個道具，例如校車），
 * 排成一列：離目的地最近的人站最前面，後面的人依序往後站一個身位；出發時間也照前後順序，
 * 前面的人先走，後面的人才不會追上、和前面的人疊在一起或穿過去。
 */
export function queueUp(chars, props, actions) {
  const MOVE = new Set(['walk', 'run', 'sneak']);
  const at = Object.fromEntries(chars.map((c) => [c.id, c.x]));
  const destOf = (a) => (typeof a.to === 'number' ? a.to : props.find((p) => p.id === a.to)?.x ?? null);
  const gapOf = (id) => { const c = chars.find((x) => x.id === id); return c?.kind !== 'person' ? 9 : c.size === 'small' ? 7.5 : 9; };
  const done = new Set(actions.filter((a) => a.amb)); // 籃球比賽自動補的走位不是在排隊
  for (const a of [...actions]) {
    if (!done.has(a) && MOVE.has(a.do) && destOf(a) !== null) {
      const d = destOf(a);
      const group = [];
      for (const b of actions) {
        if (done.has(b) || !MOVE.has(b.do) || b.t < a.t || b.t - a.t > 1.5 || destOf(b) === null || Math.abs(destOf(b) - d) > 6) continue;
        if (!group.some((g) => g.who === b.who)) group.push(b);
      }
      const dirs = group.map((b) => Math.sign(d - at[b.who]));
      const dir = dirs[0];
      if (group.length >= 2 && dir && dirs.every((x) => x === dir)) {
        // 離目的地最近的在最前面
        group.sort((p, q) => Math.abs(d - at[p.who]) - Math.abs(d - at[q.who]));
        const times = group.map((b) => b.t).sort((p, q) => p - q);
        let x = d;
        group.forEach((b, k) => {
          if (k) x -= dir * (gapOf(group[k - 1].who) + gapOf(b.who)) / 2;
          b.t = times[k];
          b.to = Math.min(95, Math.max(5, x));
          done.add(b);
        });
      }
    }
    if (MOVE.has(a.do) && destOf(a) !== null) at[a.who] = destOf(a);
  }
}

/**
 * 上車：好幾個人上同一台車時真的排隊。
 * 1. 排隊：大家先走到車門前排成一列（離車門近的站前面，往車尾方向一人一個身位），面向車門；
 *    車子還沒到站就先在站牌排好等車。
 * 2. 上車：車停好（arrive 之後）才開始，排第一個的踏上車；每上去一個，後面的人往前移一格。
 * 3. 車子在大家上完之前就開走：開走的時間延後到最後一個人上車之後（片長不夠時縮短間隔，來不及往前移就直接從原位走過去）。
 * 4. 上車之後這個人就在車裡了：他之後的動作拿掉；排隊期間原本寫的走路也拿掉（由排隊接手）。
 */
export function boardUp(props, actions, duration, notes, chars = []) {
  const MOVE = new Set(['walk', 'run', 'sneak']);
  // t 秒時站的位置（最後一次走到的地方）
  const posOf = (who, t) => { let x = chars.find((c) => c.id === who)?.x ?? 50; for (const a of actions) { if (a.t >= t) break; if (a.who === who && MOVE.has(a.do) && typeof a.to === 'number') x = a.to; else if (a.who === who && MOVE.has(a.do)) { const q = props.find((p) => p.id === a.to); if (q) x = q.x; } } return x; };
  // 排隊等車的間距比一般排隊寬一點（一人一個身位，頭不會疊在一起）
  const gapOf = (id) => { const c = chars.find((x) => x.id === id); return c?.kind !== 'person' ? 12 : c.size === 'small' ? 11 : 12.5; };
  const walkSec = (d) => Math.max(0.6, Math.abs(d) * 15.8 / 300);
  const byVehicle = new Map();
  for (const a of actions) if (a.do === 'board' && a.prop) { if (!byVehicle.has(a.prop)) byVehicle.set(a.prop, []); byVehicle.get(a.prop).push(a); }
  const added = [];
  for (const [vid, list] of byVehicle) {
    const v = props.find((p) => p.id === vid);
    const vx = v?.x ?? 50, dir = v?.drive?.from === 'right' ? -1 : 1;
    // 車門在車頭那一端（和 compile.js 的車門位置一致）
    const door = Math.min(95, Math.max(5, vx + dir * ((EXTRA_PROPS[v?.kind]?.[3] ?? 500) * CHAR_SCALE * 0.28) / 15.8));
    for (const a of list) a.q0 ??= a.t;
    const gather = Math.min(...list.map((a) => a.q0));
    // 排隊期間原本寫的走路拿掉；排隊前就在走的，等走完再去排
    const ends = {};
    for (let i = actions.length - 1; i >= 0; i--) {
      const b = actions[i];
      if (!list.some((a) => a.who === b.who) || !MOVE.has(b.do)) continue;
      if (b.t >= gather - 0.01) actions.splice(i, 1); else ends[b.who] = Math.max(ends[b.who] ?? 0, b.t + b.dur);
    }
    list.sort((p, q) => Math.abs(posOf(p.who, gather) - door) - Math.abs(posOf(q.who, gather) - door) || p.t - q.t);
    // 隊伍的位置：第一個站在車門，後面往車尾方向排
    const slots = [];
    list.forEach((a, k) => slots.push(k ? slots[k - 1] - dir * (gapOf(list[k - 1].who) + gapOf(a.who)) / 2 : door));
    const slotX = (k) => Math.min(95, Math.max(5, slots[k]));
    const at = {}, here = {};
    list.forEach((a, k) => {
      const from = posOf(a.who, gather), go = Math.max(gather + k * 0.25, ends[a.who] ?? 0);
      here[a.who] = slotX(k);
      if (Math.abs(from - slotX(k)) < 1.5) { at[a.who] = go; added.push({ t: go, who: a.who, do: 'idle', dur: 0.4, queue: vid }); return; }
      const dur = walkSec(slotX(k) - from);
      added.push({ t: go, who: a.who, do: 'walk', to: slotX(k), dur, queue: vid });
      added.push({ t: go + dur, who: a.who, do: 'idle', dur: 0.4, queue: vid });
      at[a.who] = go + dur;
    });
    const ready = v?.drive?.arrive != null ? v.drive.arrive + 0.2 : 0;
    const first = Math.min(duration - 0.6, Math.max(ready, ...list.map((a) => at[a.who]))); // 隊伍排好、車也停好，才開始上車
    const room = Math.max(0.5, duration - 0.6 - first);
    const step = Math.max(0.5, Math.min(1.5, room / Math.max(1, list.length)));
    const shuffle = step >= 0.9; // 時間夠：每上去一個，後面的人往前移一格
    let next = first;
    list.forEach((a, k) => {
      a.t = Math.min(duration - 0.6, Math.max(next, at[a.who]));
      const walk = shuffle ? 0 : walkSec(here[a.who] - door) * 0.6;
      a.dur = Math.max(0.6, Math.min(1.1 + walk, duration - a.t));
      if (shuffle) for (let j = k + 1; j < list.length; j++) {
        const w = list[j].who, to = slotX(j - k - 1);
        // 前面的人踏上車了，後面的人才往前一格
        added.push({ t: a.t + step * 0.4, who: w, do: 'walk', to, dur: step * 0.45, queue: vid });
        added.push({ t: a.t + step * 0.85, who: w, do: 'idle', dur: step * 0.15, queue: vid });
        here[w] = to;
      }
      next = a.t + step;
    });
    const last = list[list.length - 1], done = last.t + last.dur;
    if (v?.drive && v.drive.leave != null && v.drive.leave < done + 0.3) {
      v.drive.leave = Math.min(duration, done + 0.3);
      notes.push('車子等大家上完車才開走');
    }
  }
  // 排隊站好的動作碰到自己上車的時間就不用了（上車那段接手）
  const boardAt = {};
  for (const a of actions) if (a.do === 'board') boardAt[a.who] = Math.min(boardAt[a.who] ?? Infinity, a.t);
  actions.push(...added.filter((a) => !(a.t >= (boardAt[a.who] ?? Infinity) - 0.01)));
  actions.sort((a, b) => a.t - b.t);
  // 上車之後的動作拿掉（人已經在車裡）
  const inAt = {};
  for (const a of actions) if (a.do === 'board') inAt[a.who] = Math.min(inAt[a.who] ?? Infinity, a.t);
  for (let i = actions.length - 1; i >= 0; i--) { const a = actions[i]; if (a.do !== 'board' && inAt[a.who] !== undefined && a.t > inAt[a.who]) actions.splice(i, 1); }
}

/**
 * 球類運動的整理：
 * - 籃球：有運球的人一定也要投籃（最後一次運球之後時間夠就補一個投籃）；投籃有進有不進：
 *   劇本沒指定時照固定的亂數（約三成不進），同一個人投兩次以上一定有進也有不進。
 * - 足球：兩個人以上時沒寫對象的踢是傳給最近的人；只有一個人時踢球改成盤球（帶著球往另一邊走），
 *   每第二次改成花式（挑球、胸口停球、顛球、一腳踢出去）；盤球沒寫去哪就往比較空的那一邊。
 */
/** 服裝款式：OUTFITS 的鍵，或中文名稱（足球隊服、睡衣…） */
const OUTFIT_WORDS = { 球衣: 'soccer', 足球衣: 'soccer', 足球服: 'soccer', 籃球衣: 'basketball', 籃球服: 'basketball', 球隊背心: 'basketball', 運動服: 'sport', 運動衣: 'sport', 睡衣: 'pajamas', 羽絨衣: 'puffer', 羽絨外套: 'puffer', 外套: 'coat', 大衣: 'coat', 毛衣: 'sweater', 西裝: 'suit', 制服: 'uniform', 洋裝: 'dress', 裙子: 'skirt', 和服: 'kimono', 廚師服: 'chef', 醫師袍: 'doctor', 白袍: 'doctor', 工作服: 'worker', 軍服: 'soldier', 便服: 'casual', 休閒服: 'casual', 背心: 'outdoor', 泳裝: 'swimsuit', 泳衣: 'swimsuit', 泳褲: 'swimsuit', 比基尼: 'swimsuit', swimwear: 'swimsuit' };
function outfitOf(v) {
  const s = str(v, 20);
  if (!s) return null;
  if (Object.hasOwn(OUTFITS, s.toLowerCase())) return s.toLowerCase();
  if (OUTFIT_WORDS[s]) return OUTFIT_WORDS[s];
  return Object.keys(OUTFITS).find((k) => OUTFITS[k][0] === s || outfitName(k, 'male') === s || outfitName(k, 'female') === s) ?? null;
}
const FEMALE_VOICES = new Set(['girl', 'woman', 'old-woman']);
/**
 * 依活動換衣服：踢足球穿球隊服、打籃球穿籃球背心、在房間睡覺穿睡衣、下雪的戶外穿羽絨外套、海邊與海底穿泳裝。
 * 下水游泳一定穿泳裝；其他情況劇本寫了 outfit、或角色建立時選好的服裝照原樣；沒有外觀的人物依聲音推性別與年齡，髮型、髮色、上衣顏色、聲音都保留，
 * 只是衣服款式換了（球衣用原本的上衣顏色，同一齣戲裡每個人還是分得出來）。
 */
function dressUp(chars, props, actions, scene, weather) {
  const kindOf = (id) => props.find((p) => p.id === id)?.kind;
  chars.forEach((c, i) => {
    const hairSet = c.hairSet;
    delete c.hairSet;
    if (c.kind !== 'person') return;
    const mine = actions.filter((a) => a.who === c.id);
    // 下水游泳一定穿泳裝（指定的服裝也換掉）
    let outfit = mine.some((a) => ['swim', 'surf', 'jetski', 'kayak', 'sup', 'bananaboat', 'pedalboat'].includes(a.do)) ? 'swimsuit' : c.wantOutfit ?? null;
    const set = c.outfitSet;
    delete c.wantOutfit; delete c.outfitSet;
    if (!outfit) {
      const balls = new Set([...mine.map((a) => kindOf(a.prop)), ...props.filter((p) => p.holder === c.id).map((p) => p.kind)]);
      const plays = (k, acts) => balls.has(k) && mine.some((a) => acts.includes(a.do) && kindOf(a.prop) === k);
      if (scene === 'sea' || scene === 'beach') outfit = 'swimsuit';
      else if (plays('basketball', ['dribble', 'shoot']) || mine.some((a) => a.do === 'guard' || a.do === 'rebound' || a.do === 'block' || a.do === 'steal' || a.do === 'boxout' || a.do === 'screen' || a.do === 'getopen') || (balls.has('basketball') && props.some((p) => p.kind === 'hoop'))) outfit = 'basketball';
      else if (plays('soccer', ['kick', 'trick', 'dribble'])) outfit = 'soccer';
      else if (scene === 'room' && mine.some((a) => a.do === 'sleep')) outfit = 'pajamas';
      else if (!isIndoor(scene) && (scene === 'snow' || weather === 'snow')) outfit = 'puffer';
    }
    // 班底（角色建立時選好服裝的）：配合活動的服裝照樣換（海邊換泳裝…），其他時候維持原本的服裝
    // 潛水（海底場景游泳也是）：戴蛙鏡和呼吸管（換掉眼鏡、墨鏡）
    const dive = mine.some((a) => a.dive) || (scene === 'sea' && mine.some((a) => a.do === 'swim'));
    const gear = () => { if (dive && c.look) c.look.accessories = normalizeAccessories([...(c.look.accessories ?? normalizeAccessories(c.look.accessory)), 'snorkel']); };
    if (!outfit || c.look?.outfit === outfit) { gear(); return; }
    const voice = c.voice, size = c.size;
    const base = c.look ?? {
      gender: FEMALE_VOICES.has(voice) ? 'female' : 'male',
      age: ['boy', 'girl'].includes(voice) ? 'child' : /^old-/.test(voice) ? 'elder' : 'adult',
      // 劇本沒寫髮型時依性別挑（原本的預設輪流用短髮、長髮、刺蝟頭，男生可能分到長髮）
      hair: hairSet ? c.hair : (FEMALE_VOICES.has(voice) ? ['long', 'ponytail', 'bob'] : ['short', 'spiky', 'buzz'])[i % 3], hairColor: c.hairColor,
    };
    // 款式換了，配色重來：沒有外觀的人物用原本的上衣顏色當主色（每個人顏色不同，分得出誰是誰）
    const look = normalizeLook({ ...base, outfit, main: undefined, second: undefined, accent: undefined, fabric: undefined, pattern: undefined, patternColor: undefined, voice: VOICE_PRESETS[voice] ? voice : base.voice });
    // 主色：沒有外觀的人物用上衣顏色，班底用原本服裝的主色（每個人顏色不同，分得出誰是誰）
    const main = c.look ? c.look.main ?? c.color : c.color;
    if (main) {
      look.main = main;
      if (outfit === 'basketball' || outfit === 'swimsuit') look.second = main;
    }
    // 泳裝打赤腳：鞋子用膚色
    if (outfit === 'swimsuit') look.shoes = look.skin;
    applyLook(c, look);
    gear();
    c.voice = voice;
    if (size === 'big') c.size = size;
  });
}

/**
 * 打籃球不跑出場外：AI 寫快攻常寫「run 到 110」（一般劇情是離場），球員就帶著球跑出畫面。
 * 比賽中的移動都停在場內（籃框那一側停在籃框前）；最後一球打完之後走路離開的照演。站在場外、沒寫怎麼進場的人直接站進來
 */
function keepInCourt(chars, props, actions, game) {
  const isBall = (id) => props.find((p) => p.id === id)?.kind === 'basketball';
  const ids = new Set(game?.players.map((c) => c.id) ?? []);
  for (const c of chars) if (c.kind === 'person' && (isBall(props.find((p) => p.holder === c.id && p.kind === 'basketball')?.id) || actions.some((a) => a.who === c.id && isBall(a.prop) && ['dribble', 'shoot', 'throw'].includes(a.do)))) ids.add(c.id);
  if (!ids.size) return;
  const over = Math.max(-1, ...actions.filter((a) => (isBall(a.prop) && ['dribble', 'shoot', 'throw'].includes(a.do)) || ['steal', 'rebound', 'block', 'guard'].includes(a.do) || a.fastbreak).map((a) => a.t + a.dur));
  const hoops = props.filter((p) => p.kind === 'hoop'), right = hoops.find((h) => h.x > 50), left = hoops.find((h) => h.x <= 50);
  const lo = Math.max(6, left ? Math.min(left.x + 12, 40) : 6), hi = Math.min(94, right ? Math.max(right.x - 12, 60) : 94);
  for (const a of actions) if (ids.has(a.who) && typeof a.to === 'number' && (a.to < 0 || a.to > 100) && !(a.do === 'walk' && over >= 0 && a.t >= over - 0.05)) a.to = a.to < 0 ? lo : hi;
  for (const c of chars) if (ids.has(c.id) && (c.x < 0 || c.x > 100) && !actions.some((a) => a.who === c.id && (typeof a.to === 'number' || a.do === 'shoot'))) c.x = c.x < 0 ? lo : hi;
}

export function ballGames(chars, props, actions, duration) {
  keepInCourt(chars, props, actions, hoopsTeams(chars, props, actions));
  const game0 = hoopsTeams(chars, props, actions);
  const kindOf = (id) => props.find((p) => p.id === id)?.kind;
  const people = chars.filter((c) => c.kind === 'person');
  const posOf = (who, t) => { let x = chars.find((c) => c.id === who)?.x ?? 50; for (const a of actions) { if (a.t >= t) break; if (a.who === who && typeof a.to === 'number') x = a.to; } return x; };
  const nextOf = (a) => actions.filter((b) => b.who === a.who && b.t > a.t + 0.01).sort((p, q) => p.t - q.t)[0];
  const room = (a) => Math.min(nextOf(a)?.t ?? duration, duration) - a.t;
  // 足球
  let solo = 0;
  for (const a of actions) {
    const k = kindOf(a.prop);
    if (a.do === 'kick' && (k === 'soccer' || k === 'ball') && !a.target) {
      const me = posOf(a.who, a.t);
      const mates = people.filter((c) => c.id !== a.who);
      if (mates.length) { a.target = mates.sort((p, q) => Math.abs(posOf(p.id, a.t) - me) - Math.abs(posOf(q.id, a.t) - me))[0].id; continue; }
      if (k !== 'soccer') continue;
      solo++;
      if (solo % 2 === 0 && room(a) >= 2.6) { a.do = 'trick'; a.dur = Math.min(3.2, room(a)); }
      else { a.do = 'dribble'; a.to = me < 50 ? Math.min(88, me + 40) : Math.max(12, me - 40); a.dur = Math.max(1.2, Math.min(2.6, room(a))); }
    }
    if (a.do === 'dribble' && kindOf(a.prop) === 'soccer' && (a.to === null || a.to === undefined)) { const me = posOf(a.who, a.t); a.to = me < 50 ? Math.min(88, me + 35) : Math.max(12, me - 35); }
  }
  // 排球：兩個人以上時沒寫對象的是傳給最近的人（一個人就自己往上托）
  for (const a of actions) {
    if (a.do !== 'volley' || a.target) continue;
    const me = posOf(a.who, a.t), mates = people.filter((c) => c.id !== a.who);
    if (mates.length) a.target = mates.sort((p, q) => Math.abs(posOf(p.id, a.t) - me) - Math.abs(posOf(q.id, a.t) - me))[0].id;
  }
  // 飛盤：沒寫丟給誰就丟給最近的人；劇本另外寫的「接住」（撿起）不用了，丟過去對方自己會用手接住
  for (const a of actions) {
    if (a.do !== 'throw' || kindOf(a.prop) !== 'frisbee') continue;
    const me = posOf(a.who, a.t), mates = people.filter((c) => c.id !== a.who);
    if (!a.target && !a.targets?.length && mates.length) a.target = mates.sort((p, q) => Math.abs(posOf(p.id, a.t) - me) - Math.abs(posOf(q.id, a.t) - me))[0].id;
    if (a.targets?.length) { a.target = a.targets[0]; delete a.targets; }
    for (const b of actions) if (b.do === 'pickup' && b.prop === a.prop && b.who === a.target && b.t >= a.t - 0.3 && b.t <= a.t + a.dur + 2.5) b.do = 'idle';
  }
  // 籃球、球傳給人：胸前傳球要準備、出手、收手，至少 1.2 秒
  for (const a of actions) if (a.do === 'throw' && !a.hit && a.target && ['basketball', 'ball'].includes(kindOf(a.prop))) a.dur = Math.max(a.dur, Math.min(1.2, room(a)));
  // 一開始就互相面對面（還沒動作前不會背對著發球的人）
  const passes = (a) => a.do === 'volley' || (a.do === 'throw' && kindOf(a.prop) === 'frisbee') || (['throw', 'kick'].includes(a.do) && ['basketball', 'ball', 'soccer'].includes(kindOf(a.prop)) && !a.hit);
  for (const a of actions) {
    if (!passes(a) || !a.target || a.target === a.who) continue;
    for (const [id, other] of [[a.who, a.target], [a.target, a.who]]) {
      const c = chars.find((q) => q.id === id);
      if (!c || actions.some((b) => b.who === id && b.t < a.t && !passes(b) && b.do !== 'idle')) continue;
      const d = posOf(other, a.t) - posOf(id, a.t);
      if (Math.abs(d) > 2) c.facing = d > 0 ? 1 : -1;
    }
  }
  // 擋拆：持球的人（target，沒寫就找拿籃球、運球的人）運球過防守他的人（離他最近的別人），擋拆的人站在防守的人旁邊擋住
  // （compile.js 依運球過人的時間排擋拆的人的站位、轉身切入）。持球的人那段時間沒有運球就自動加一段；找不到人可以擋就原地擺擋人姿勢
  let scrN = 0;
  for (const a of actions.filter((b) => b.do === 'screen').sort((p, q) => p.t - q.t)) {
    const ball = props.find((p) => p.kind === 'basketball');
    const drib = (id) => actions.find((b) => b.who === id && b.do === 'dribble' && kindOf(b.prop) === 'basketball' && b.t + b.dur > a.t + 0.5 && b.t < a.t + 2.5);
    let h = a.target && people.some((c) => c.id === a.target) ? a.target : null;
    h ??= people.find((c) => c.id !== a.who && drib(c.id))?.id ?? (ball?.holder !== a.who ? ball?.holder : null) ?? null;
    if (!h || !ball) { delete a.target; continue; }
    const hx = posOf(h, a.t), d = people.filter((c) => c.id !== a.who && c.id !== h).sort((p, q) => Math.abs(posOf(p.id, a.t) - hx) - Math.abs(posOf(q.id, a.t) - hx))[0];
    if (!d) { delete a.target; continue; }
    let dr = drib(h);
    if (!dr) {
      const t = +(a.t + 0.5).toFixed(2), busy = actions.some((b) => b.who === h && b.t < t + 2.6 && b.t + b.dur > t && b.do !== 'idle');
      if (busy || t + 2 > duration) { delete a.target; continue; }
      dr = { t, who: h, do: 'dribble', dur: Math.min(2.6, duration - t), prop: ball.id };
      actions.push(dr);
    }
    dr.target = d.id; delete dr.to; dr.screenKey = a.screenKey = scrN++; dr.screenBy = a.who;
    a.target = h; a.screenOn = d.id;
  }
  // 籃球運球過人：被過的人（target、to 填的人，沒寫就是前面最近的人）；終點放在對方身後，對方沒事做就自動防守
  for (const a of actions) {
    if (a.do !== 'dribble') continue;
    if (kindOf(a.prop) !== 'basketball') { delete a.beat; continue; }
    const named = [a.target, a.to].find((v) => typeof v === 'string' && people.some((c) => c.id === v && v !== a.who));
    if (!named && !a.beat) continue;
    delete a.beat;
    const me = posOf(a.who, a.t);
    const others = people.filter((c) => c.id !== a.who).map((c) => ({ id: c.id, x: posOf(c.id, a.t) }));
    const ahead = typeof a.to === 'number' ? Math.sign(a.to - me) : 0;
    const def = named ? others.find((o) => o.id === named) : others.filter((o) => !ahead || Math.sign(o.x - me) === ahead).sort((p, q) => Math.abs(p.x - me) - Math.abs(q.x - me))[0];
    if (!def) continue;
    const dir = Math.sign(def.x - me) || ahead || (me < 50 ? 1 : -1);
    const end = Math.min(94, Math.max(6, def.x + dir * 22));
    if ((end - def.x) * dir < 10 || Math.abs(def.x - me) < 4) continue;
    a.dur = Math.max(a.dur, Math.min(3, room(a)));
    if (a.dur < 1.6) continue;
    a.beat = def.id; a.to = end; delete a.target;
    const busy = actions.some((b) => b.who === def.id && b.t < a.t + a.dur && b.t + b.dur > a.t && b.do !== 'idle');
    if (!busy) actions.push({ t: a.t, who: def.id, do: 'guard', dur: a.dur + 0.6 > duration - a.t ? duration - a.t : a.dur + 0.6, target: a.who, auto: true });
  }
  // 抄截：找 target（沒寫就找時間最近、別人的）運球或傳球。
  // 運球：運球在抄截的時候結束（compile.js 對準球剛從地上彈起來的那一下），抄截的人走到他面前、伸手把球撥掉再撿起來；
  // 傳球：抄截的人衝到兩人中間把球截下來，接球的人接不到。被抄的人之後原本要拿這顆球做的事（投籃、運球、傳球）改成防守抄走的人。
  // 找不到可以抄的球：只是防守
  let stlN = 0;
  for (const a of actions.filter((b) => b.do === 'steal').sort((p, q) => p.t - q.t)) {
    const ok = (b) => b.who !== a.who && (!a.target || b.who === a.target) && b.stealBy === undefined;
    const near = (p, q) => Math.abs(p.t - a.t) - Math.abs(q.t - a.t);
    const dribs = actions.filter((b) => ok(b) && b.do === 'dribble' && kindOf(b.prop) === 'basketball' && b.t <= a.t + 1.2 && b.t + b.dur >= a.t + 0.4).sort(near);
    const pass = actions.filter((b) => ok(b) && b.do === 'throw' && !b.hit && b.target && b.target !== a.who && ['basketball', 'ball'].includes(kindOf(b.prop)) && b.t <= a.t + 1.5 && b.t + b.dur >= a.t - 0.3).sort(near);
    let pick = a.intercept ? pass[0] ?? dribs[0] : dribs[0] ?? pass[0];
    if (!pick) {
      // 拿球的人那時候剛好沒在運球（AI 常寫「運球 0.5～2 秒、2 秒抄截」，剛好錯開）：讓他運到被抄走為止
      const last = actions.filter((b) => b.t < a.t + 0.01 && b !== a && ((['dribble', 'shoot', 'throw', 'pickup'].includes(b.do) && kindOf(b.prop) === 'basketball') || b.do === 'steal' || b.do === 'rebound')).sort((p, q) => q.t - p.t)[0];
      const bb = props.find((p) => p.kind === 'basketball'), h = last ? (last.do === 'throw' ? last.target : last.do === 'shoot' ? null : last.who) : bb?.holder;
      if (bb && h && h !== a.who && (!a.target || a.target === h) && people.some((c) => c.id === h)) {
        const mine = actions.filter((b) => b.who === h).sort((p, q) => p.t - q.t), before = mine.filter((b) => b.t < a.t - 0.05).at(-1), free = before ? before.t + before.dur : 0;
        if (free < a.t + 0.4) {
          for (const b of mine) if (b.t >= a.t - 0.05 && b.t < a.t + 1.6) b.t = +(a.t + 1.6).toFixed(2);
          if (before?.do === 'dribble' && a.t - free < 2.5) { before.dur = +(a.t + 1.4 - before.t).toFixed(2); pick = before; }
          else { pick = { t: +Math.max(free, a.t - 0.5).toFixed(2), who: h, do: 'dribble', prop: bb.id, dur: 1 }; pick.dur = +(a.t + 1.4 - pick.t).toFixed(2); actions.push(pick); }
        }
      }
    }
    delete a.intercept;
    if (!pick) { a.do = 'guard'; continue; }
    a.stealKey = stlN++; a.target = pick.who; a.prop = pick.prop; pick.stealBy = a.who; pick.stealKey = a.stealKey;
    let ts;
    if (pick.do === 'dribble') {
      // 至少給 1.2 秒走過去、站好防守（compile.js 會再往前對準球剛彈起來的那一下，最多提早半秒）
      ts = Math.min(pick.t + pick.dur, Math.max(pick.t + 0.6, a.t + 1.2));
      if (typeof pick.to === 'number') { const from = posOf(pick.who, pick.t); pick.to = +(from + (pick.to - from) * (ts - pick.t) / pick.dur).toFixed(1); }
      pick.dur = +(ts - pick.t).toFixed(2);
      delete pick.beat;
      a.t = +Math.max(pick.t + 0.01, Math.min(a.t, ts - 1.2)).toFixed(2);
      a.dur = +(ts + 1.15 - a.t).toFixed(2);
    } else {
      ts = pick.t + pick.dur * 0.5 + 0.45;
      a.t = +(pick.t + 0.01).toFixed(2);
      a.dur = +(ts + 1.0 - a.t).toFixed(2);
    }
    a.dur = Math.min(a.dur, duration - a.t);
    pick.stolen = true;
    const loser = pick.do === 'dribble' ? pick.who : pick.target;
    for (const b of actions) {
      if (b === pick || b.who !== loser || b.prop !== pick.prop || b.t < pick.t || !['shoot', 'dribble', 'throw', 'kick'].includes(b.do)) continue;
      b.do = 'guard'; b.target = a.who; b.dur = Math.min(b.dur, 2.4);
      for (const k of ['prop', 'hoop', 'miss', 'to', 'beat', 'stealBy', 'stealKey']) delete b[k];
    }
    for (const b of actions) if (b !== a && b.who === a.who) {
      if (b.t < a.t && b.t + b.dur > a.t) b.dur = Math.max(0.2, a.t - b.t);
      else if (b.t >= a.t && b.t < a.t + a.dur) b.t = +(a.t + a.dur).toFixed(2);
    }
  }
  // 卡位：沒寫擋誰就擋最近的人；只有一個人時改成防守姿勢
  for (const a of actions) {
    if (a.do !== 'boxout' || (a.target && people.some((c) => c.id === a.target))) continue;
    const me = posOf(a.who, a.t), others = people.filter((c) => c.id !== a.who);
    if (!others.length) { a.do = 'guard'; delete a.target; continue; }
    a.target = others.sort((p, q) => Math.abs(posOf(p.id, a.t) - me) - Math.abs(posOf(q.id, a.t) - me))[0].id;
  }
  // 籃球：有運球就要投籃
  for (const c of people) {
    const mine = actions.filter((a) => a.who === c.id);
    const dr = mine.filter((a) => a.do === 'dribble' && kindOf(a.prop) === 'basketball');
    if (!dr.length || mine.some((a) => a.do === 'shoot')) continue;
    const last = dr[dr.length - 1], t = last.t + last.dur;
    if (last.stolen) continue;
    if (mine.some((a) => a.t > last.t + 0.01) || t + 2.2 > duration) continue;
    const hoop = props.find((p) => p.kind === 'hoop');
    if (!hoop && props.length >= LIMITS.maxProps) continue;
    let h = hoop;
    // 自動放的籃框：一般放在離他遠的那一邊；運球過人之後放在他衝過去的前方（不用再掉頭跑回去）
    const fwd = last.beat ? Math.sign(last.to - posOf(c.id, last.t)) : 0;
    if (!h) { const x = fwd ? (fwd > 0 ? 94 : 6) : posOf(c.id, t) > 50 ? 12 : 88; h = { id: `hoop${props.length + 1}`, kind: 'hoop', x, holder: null, color: null, facing: x > 50 ? -1 : 1 }; props.push(h); }
    actions.push({ t, who: c.id, do: 'shoot', dur: Math.min(2.4, duration - t), prop: last.prop, hoop: h.id });
  }
  // 投籃進不進
  const seed = props.map((p) => p.id).join(',') + chars.map((c) => c.id).join(',');
  for (const c of people) {
    const shots = actions.filter((a) => a.who === c.id && a.do === 'shoot').sort((p, q) => p.t - q.t);
    shots.forEach((a, i) => { if (a.miss === undefined) a.auto = true; a.miss ??= a.dunk ? false : hash(seed, c.id, String(i)) % 100 < (a.layup ? 20 : 33); });
    const auto = shots.filter((a) => a.auto);
    if (shots.length >= 2 && auto.length) {
      if (shots.every((a) => a.miss)) auto[auto.length - 1].miss = false;
      else if (shots.every((a) => !a.miss)) auto[0].miss = true;
    }
    for (const a of shots) delete a.auto;
  }
  stageDrives(chars, props, actions, duration);
  // 蓋火鍋：找 target（沒寫就找最近一次別人）投的籃，蓋火鍋的人從投籃開始擋在投籃的人和籃框之間，
  // 對方出手時跳起來把球拍掉（compile.js 算位置、時間），球不會進。找不到投籃就只是跳一下
  let blkN = 0;
  for (const a of actions.filter((b) => b.do === 'block').sort((p, q) => p.t - q.t)) {
    const shot = actions.filter((b) => b.do === 'shoot' && b.who !== a.who && b.hoop && b.blockKey === undefined && (!a.target || b.who === a.target) && b.t <= a.t + 1.5 && b.t + b.dur >= a.t - 0.5)
      .sort((p, q) => Math.abs(p.t - a.t) - Math.abs(q.t - a.t))[0];
    // 灌籃沒寫不進：灌籃優先，蓋的人來不及（改成從後面追，見下面的快攻）
    if (shot?.dunk && shot.miss === false) { a.dur = 0; continue; }
    if (!shot) { a.do = 'jump'; a.dur = Math.min(a.dur, 1); continue; }
    shot.miss = true; shot.blockKey = blkN++; shot.blockBy = a.who; delete shot.layup; delete shot.dunk; delete shot.fastbreak;
    a.blockKey = shot.blockKey; a.target = shot.who;
    const t0 = Math.max(shot.t + 0.01, Math.min(a.t, shot.t + 0.4)), end = Math.min(duration, shot.t + shot.dur + 0.6);
    a.t = +t0.toFixed(2); a.dur = +Math.max(1.2, end - a.t).toFixed(2);
    for (const b of actions) if (b !== a && b.who === a.who) {
      if (b.t < a.t && b.t + b.dur > a.t) b.dur = Math.max(0.2, a.t - b.t);
      else if (b.t >= a.t && b.t < a.t + a.dur) b.t = +(a.t + a.dur).toFixed(2);
    }
  }
  for (let i = actions.length - 1; i >= 0; i--) if (actions[i].dur === 0) actions.splice(i, 1);
  // 搶籃板：找最近一次別人投的籃（在搶籃板之前不久，或差不多同時），那一球一定沒進、打框彈出來；
  // 搶籃板的人從投籃開始就去籃框前卡位等球（compile.js 算球什麼時候、在哪裡被抓到）。好幾個人搶同一球時第一個搶到，其他人撲空。
  // 自己投自己搶、或找不到投籃：改成去撿地上的籃球
  let rebN = 0;
  const picked = new Set();
  for (const a of actions.filter((b) => b.do === 'rebound').sort((p, q) => p.t - q.t)) {
    const shot = actions.filter((b) => b.do === 'shoot' && b.who !== a.who && b.hoop && b.miss !== false && b.blockKey === undefined && b.t <= a.t + 1 && b.t + b.dur + 1.5 >= a.t).sort((p, q) => q.t - p.t)[0];
    if (!shot) {
      const ball = props.find((q) => q.kind === 'basketball');
      if (ball && !picked.has(ball.id)) { picked.add(ball.id); a.do = 'pickup'; a.prop = ball.id; a.dur = Math.max(a.dur, 1.2); }
      else { a.do = 'jump'; a.dur = Math.min(a.dur, 1); }
      continue;
    }
    shot.miss = true;
    if (shot.rebKey === undefined) { shot.rebKey = rebN++; shot.rebBy = []; }
    a.rebKey = shot.rebKey; a.prop = shot.prop;
    if (shot.rebBy.length) a.rebLose = true;
    shot.rebBy.push(a.who);
    // 從投籃開始卡位，到球落地後護球一下（compile.js 依實際接到球的時間結束）
    const t0 = Math.max(shot.t + 0.01, Math.min(a.t, shot.t + 0.6)), end = Math.min(duration, shot.t + shot.dur + 1.7);
    a.t = +t0.toFixed(2); a.dur = +Math.max(1.2, end - a.t).toFixed(2);
    for (const b of actions) if (b !== a && b.who === a.who) {
      if (b.t < a.t && b.t + b.dur > a.t) b.dur = Math.max(0.2, a.t - b.t);
      else if (b.t >= a.t && b.t < a.t + a.dur) b.t = +(a.t + a.dur).toFixed(2);
    }
  }
  // 快攻：時間至少給到 3 秒（全速推進再上籃）；劇本寫好追他的人（chase）、被抄、被搶到籃板的人（或 target）從後面追，
  // 晚一步才到，停在他後面喘氣（compile.js 的 FB）。追的人那段時間有別的事（防守以外）就不追
  // 灌籃、上籃也一樣：離他最近的對手從後面追
  const game = hoopsTeams(chars, props, actions) ?? game0;
  const late = (b, a) => ['shrug', 'cheer', 'surprised', 'angry', 'cry', 'laugh', 'wave'].includes(b.do) && b.t > a.t + 1 && b.t < a.t + a.dur;
  for (const a of actions.filter((b) => b.do === 'shoot' && (b.fastbreak || b.dunk || b.layup))) {
    // 離籃框太近：要先運球拉開再衝（compile.js 的 FB.back），多給一秒；後面緊接著有別的事就不拉開
    const from = actions.filter((b) => b.who === a.who && b.t < a.t && typeof b.to === 'number').at(-1)?.to ?? people.find((c) => c.id === a.who)?.x, rim = props.find((p) => p.id === a.hoop)?.x;
    const next = Math.min(duration, ...actions.filter((b) => b !== a && b.who === a.who && b.t > a.t).map((b) => b.t)) - a.t;
    const close = typeof from === 'number' && typeof rim === 'number' && Math.abs(from - rim) < (a.dunk ? 50 : 41);
    a.dur = +Math.max(a.dur, Math.min(a.fastbreak ? 3.2 : 0, duration - a.t), close && next > 3.4 ? Math.min(4.3, next) : 0).toFixed(2);
    const isP = (id) => id && id !== a.who && people.some((c) => c.id === id);
    // 劇本已經寫「追他」：一般的追逐會一路貼到人身上，換成快攻的追法
    const mine = actions.filter((b) => b.do === 'chase' && !b.fbChase && b.target === a.who && b.t < a.t + a.dur && b.t + b.dur > a.t && isP(b.who));
    const c = [a.target, mine[0]?.who, actions.filter((b) => b.stealBy === a.who && b.t < a.t).sort((p, q) => q.t - p.t)[0]?.who,
      actions.filter((b) => b.do === 'shoot' && b.rebBy?.[0] === a.who && b.t < a.t).sort((p, q) => q.t - p.t)[0]?.who,
      game?.players.filter((c) => game.team[c.id] !== game.team[a.who] && !actions.some((b) => b.who === c.id && b.t < a.t + a.dur && b.t + b.dur > a.t + 0.35 && !['guard', 'idle', 'look'].includes(b.do) && !late(b, a))).sort((p, q) => Math.abs(posOf(p.id, a.t) - posOf(a.who, a.t)) - Math.abs(posOf(q.id, a.t) - posOf(a.who, a.t)))[0]?.id].find(isP);
    delete a.target;
    if (!c) continue;
    const t0 = +(a.t + 0.35).toFixed(2), t1 = a.t + a.dur;
    for (const b of mine) if (b.who === c) { if (b.t < t0 - 0.3) b.dur = +(t0 - b.t).toFixed(2); else b.dur = 0; }
    // 追的人對進球的反應（攤手、歡呼…）等落地之後再做
    for (const b of actions) if (b.who === c && late(b, a)) { b.dur = +Math.min(b.dur, duration - t1).toFixed(2); b.t = +t1.toFixed(2); if (b.dur < 0.5) b.dur = 0; }
    if (actions.some((b) => b.dur > 0 && b.who === c && b.do !== 'guard' && b.do !== 'idle' && b.t < t1 - 0.05 && b.t + b.dur > t0 + 0.05)) continue;
    for (const b of actions.filter((b) => b.who === c && b.do === 'guard' && b.t < t1 && b.t + b.dur > t0)) {
      if (b.t < t0) b.dur = +Math.max(0.2, t0 - b.t).toFixed(2); else b.dur = 0;
    }
    for (let i = actions.length - 1; i >= 0; i--) if (actions[i].dur === 0) actions.splice(i, 1);
    actions.push({ t: t0, who: c, do: 'chase', dur: +(t1 - t0).toFixed(2), fbChase: a.who });
    a.fbBy = c;
  }
  // 兩隊球衣各一個顏色（有外觀設定的班底不改）
  if (game && game.players.length >= 3 && new Set(Object.values(game.team)).size === 2) {
    const lead = [0, 1].map((v) => game.players.find((c) => game.team[c.id] === v && !c.look)?.color), alt = ['#3b7dd8', '#e8792b'].find((c) => c !== lead[0]);
    for (const c of game.players) if (!c.look) { const v = game.team[c.id]; if (lead[v]) c.color = v && lead[1] === lead[0] ? alt : lead[v]; }
  }
  hoopsAmbient(chars, props, actions, duration, game);
}

const DUNK_RE = /灌籃|扣籃|爆扣|暴扣|灌進|dunk|slam/i, LAYUP_RE = /上籃|挑籃|lay ?-?up/i, BREAK_RE = /快攻|一條龍|fast ?-?break/i;
/**
 * 灌籃、上籃、快攻：AI（和舊作品）常常只寫「shoot」，把「灌籃」寫在字幕、台詞或故事裡，畫面就變成普通投籃。
 * 載入時照字幕、台詞、片名、使用者寫的故事補上（只做一次，plays 記號存在劇本裡；之後使用者自己改成投籃就照他的）
 */
export function readPlays(src, story = '') {
  if (!src || typeof src !== 'object' || src.plays || !Array.isArray(src.actions)) return src;
  src.plays = 1;
  const plain = src.actions.filter((a) => /^(shoot|投籃)$/i.test(str(a?.do, 20)) && !a.dunk && !a.layup).sort((p, q) => num(p.t, 0) - num(q.t, 0));
  if (!plain.length) return src;
  const has = (re, text) => re.test(text) && !new RegExp(`(不會|不能|沒有?|別|不要|無法|不想)(${re.source})`, 'i').test(text);
  const caps = Array.isArray(src.captions) ? src.captions : [], whole = [src.title, story].map((v) => str(v, 400)).join('。');
  const mark = (a, text) => {
    const dunk = has(DUNK_RE, text), lay = !dunk && has(LAYUP_RE, text);
    if (dunk) a.dunk = true; else if (lay) a.layup = true;
    if ((dunk || lay) && has(BREAK_RE, text)) a.fastbreak = true;
    return dunk || lay;
  };
  let hit = false;
  for (const a of plain) {
    const t = num(a.t, 0), end = t + Math.max(2, num(a.dur, 2));
    const near = [...caps.filter((c) => num(c?.t, 0) > t - 2 && num(c?.t, 0) < end + 1.5).map((c) => str(c.text, 60)),
      ...src.actions.filter((b) => b?.do === 'talk' && num(b.t, 0) > t - 3 && num(b.t, 0) < end + 1.5).map((b) => str(b.text, 60))].join('。');
    if (mark(a, near)) hit = true;
  }
  // 附近沒寫，但故事或片名說了：最後一球（最精彩的那一球）
  if (!hit && !src.actions.some((a) => a.dunk || a.layup || DUNK_RE.test(str(a?.do, 20)) || LAYUP_RE.test(str(a?.do, 20)))) mark(plain.at(-1), whole);
  if (plain.some((a) => a.dunk || a.layup) && has(BREAK_RE, whole) && !src.actions.some((a) => a.fastbreak)) plain.filter((a) => a.dunk || a.layup).at(-1).fastbreak = true;
  return src;
}

/** 籃球：投籃那段時間人和籃框都要在畫面裡（全景）；三個人以上的比賽，最後一球落地前都用全景，才看得到防守和跑位。說話的人可以拍近 */
function hoopsCamera(camera, chars, props, actions, duration) {
  const shots = actions.filter((a) => a.do === 'shoot' && a.hoop), game = hoopsTeams(chars, props, actions);
  if (!shots.length) return camera;
  const wide = shots.map((a) => [a.t - 0.3, Math.min(duration, a.t + a.dur)]);
  if (game?.players.length >= 3) wide.push([0, Math.max(...wide.map((w) => w[1]))]);
  const talk = (c, end) => c.shot !== 'wide' && c.on && actions.some((a) => a.do === 'talk' && a.who === c.on && a.t < end && a.t + a.dur > c.t);
  // 說話的近景：話說完就拉回全景
  camera = camera.flatMap((c, i) => {
    const end = camera[i + 1]?.t ?? duration, said = actions.filter((a) => a.do === 'talk' && a.who === c.on && a.t < end && a.t + a.dur > c.t).map((a) => a.t + a.dur);
    const stop = +(Math.max(...said) + 0.2).toFixed(2);
    return game?.players.length >= 3 && c.shot !== 'wide' && said.length && stop < end - 0.6 && stop < wide.at(-1)[1] ? [c, { t: stop, shot: 'wide', on: null }] : [c];
  });
  const out = [];
  camera.forEach((c, i) => {
    const end = camera[i + 1]?.t ?? duration;
    // 這個鏡頭裡要拍全景的部分：投籃一定要；比賽中只有說話的鏡頭可以拍近
    const cuts = c.shot === 'wide' ? [] : wide.filter((w, k) => w[0] < end - 0.05 && w[1] > c.t + 0.05 && (k < shots.length || !talk(c, end))).map((w) => [Math.max(c.t, w[0]), Math.min(end, w[1])]).sort((p, q) => p[0] - q[0]);
    let t = c.t;
    for (const [a, b] of cuts) { if (b <= t) continue; if (a > t + 0.6) out.push({ ...c, t }); out.push({ t: a > t + 0.6 ? +a.toFixed(2) : t, shot: 'wide', on: null }); t = +b.toFixed(2); }
    if (!cuts.length || end - t > 0.6) out.push({ ...c, t });
  });
  return out.filter((c, i) => !(i && c.shot === 'wide' && out[i - 1].shot === 'wide'));
}

/** 場邊的人（不下場）：觀眾、家人、教練、裁判…，或那段時間在做打球以外的事 */
const SPECTATOR = /媽|爸|爺|奶|阿公|阿嬤|外公|外婆|老師|教練|裁判|觀眾|主播|記者|球評|啦啦|粉絲|店員|老闆|coach|fan|referee|mom|dad|audience|crowd/i;
const HOOP_ACTS = new Set(['dribble', 'shoot', 'throw', 'pickup', 'guard', 'getopen', 'rebound', 'block', 'steal', 'boxout', 'screen']);
const COURT_OK = new Set([...HOOP_ACTS, 'talk', 'wave', 'cheer', 'laugh', 'surprised', 'jump', 'walk', 'run', 'sneak', 'chase', 'idle', 'look', 'angry', 'think', 'shrug', 'point', 'hug', 'cry', 'dance', 'fall', 'spin', 'give', 'flee']);
/**
 * 籃球比賽的球員與分隊：{ players, team: { id: 0 或 1 }, side(id) }；0 是一開始拿球的那一隊。不是比賽（沒有籃框、只有一個球員）就回傳 null。
 * 分隊依序看：劇本寫的 team、互相傳球／擋拆的是隊友、防守／抄截／蓋火鍋／過人的對象是對手、名字有「防守、對手」的是對手，剩下的平均分
 */
export function hoopsTeams(chars, props, actions) {
  const ball = props.find((p) => p.kind === 'basketball'), hoop = props.find((p) => p.kind === 'hoop');
  if (!ball || !hoop) return null;
  const kindOf = (id) => props.find((p) => p.id === id)?.kind, isBall = (a) => kindOf(a.prop) === 'basketball';
  const active = (id) => ball.holder === id || actions.some((a) => a.who === id && (['guard', 'rebound', 'block', 'steal', 'boxout', 'screen'].includes(a.do) || a.fbChase || (isBall(a) && ['dribble', 'shoot', 'throw', 'pickup'].includes(a.do))));
  if (!actions.some((a) => ['dribble', 'shoot', 'throw', 'steal', 'rebound'].includes(a.do) && (isBall(a) || a.do === 'steal' || a.do === 'rebound'))) return null;
  const players = chars.filter((c) => c.kind === 'person' && !(SPECTATOR.test(c.name) && !actions.some((a) => a.who === c.id && HOOP_ACTS.has(a.do) && a.do !== 'pickup')) && (active(c.id)
    || (!props.some((p) => p.holder === c.id && p.kind !== 'basketball') && !actions.some((a) => a.who === c.id && (!COURT_OK.has(a.do) || (a.do === 'talk' && /加油/.test(a.text ?? '')))))));
  if (players.length < 2) return null;
  const ids = players.map((c) => c.id), links = [];
  const link = (a, b, w) => { if (a !== b && ids.includes(a) && ids.includes(b)) links.push([a, b, w]); };
  for (const a of actions) {
    if (!a.target) continue;
    if (a.do === 'throw' && isBall(a) && !a.hit) link(a.who, a.target, 0);
    else if (a.do === 'screen') link(a.who, a.target, 0);
    else if (['guard', 'steal', 'block', 'boxout', 'chase'].includes(a.do)) link(a.who, a.target, 1);
    else if (a.do === 'dribble') link(a.who, a.target, 1);
  }
  const team = {}, first = ids.includes(ball.holder) ? ball.holder : actions.find((a) => isBall(a) && ids.includes(a.who))?.who ?? ids[0];
  const spread = (id, v) => { if (team[id] !== undefined) return; team[id] = v; for (const [a, b, w] of links) { if (a === id) spread(b, v ^ w); else if (b === id) spread(a, v ^ w); } };
  const named = players.filter((c) => c.team), home = named.find((c) => c.id === first)?.team ?? named[0]?.team;
  for (const c of named) if (team[c.id] === undefined) team[c.id] = c.team === home ? 0 : 1;
  for (const c of named) for (const [a, b, w] of links) { if (a === c.id) spread(b, team[a] ^ w); else if (b === c.id) spread(a, team[b] ^ w); }
  spread(first, 0);
  for (const c of players) if (/防守|對手|敵|對方|客隊/.test(c.name)) spread(c.id, 1);
  for (const c of players) if (team[c.id] === undefined) { const n = [0, 1].map((v) => ids.filter((id) => team[id] === v).length); spread(c.id, n[1] < n[0] ? 1 : 0); }
  return { players, team, ball, hoop };
}

/**
 * 灌籃、上籃前後的安排：
 * 1. AI 常先寫「跑到籃框旁邊」再投籃，人已經在籃下就沒有助跑：那段跑動改成停在起跑的地方（已經很近就原地運球）
 * 2. 整套動作（助跑、起跳、掛框、落地）演完才做下一件事；時間不夠就提早開始
 */
function stageDrives(chars, props, actions, duration) {
  for (const a of actions.filter((b) => b.do === 'shoot' && (b.dunk || b.layup)).sort((p, q) => p.t - q.t)) {
    const hoop = props.find((p) => p.id === a.hoop);
    if (!hoop) continue;
    const mine = () => actions.filter((b) => b.who === a.who && b !== a).sort((p, q) => p.t - q.t);
    const start = chars.find((c) => c.id === a.who)?.x ?? 50, room = a.dunk ? 56 : 44, f = hoop.facing ?? (hoop.x > 50 ? -1 : 1);
    const before = mine().filter((b) => b.t < a.t), last = before.at(-1);
    if (last && ['walk', 'run', 'dribble'].includes(last.do) && !last.beat && (typeof last.to === 'number' || last.to === hoop.id) && last.t + last.dur > a.t - 1.2) {
      const from = before.slice(0, -1).filter((b) => typeof b.to === 'number').at(-1)?.to ?? start, to = last.to === hoop.id ? hoop.x : last.to, line = clamp(hoop.x + f * room, 4, 96);
      if ((line - to) * f > 0) {
        if ((from - line) * f > 6) last.to = +line.toFixed(1);
        // 已經比起跑點更近：時間夠就先運球拉開，再切入；不夠就原地運球
        else if (last.dur >= 1.2) { last.do = 'dribble'; last.prop = a.prop; last.to = +((line - from) * f > 6 ? from + f * Math.min(18, (line - from) * f) : line).toFixed(1); }
        else { last.do = 'dribble'; last.prop = a.prop; delete last.to; if (last.target === hoop.id) delete last.target; }
      }
    }
    const need = a.dunk ? 3.4 : 2.7;
    if (a.t + need > duration) a.t = +Math.max(last ? Math.min(a.t, last.t + 0.5) : 0, duration - need).toFixed(2);
    if (last && last.t + last.dur > a.t) last.dur = +Math.max(0.3, a.t - last.t).toFixed(2);
    a.dur = +Math.min(Math.max(a.dur, need), duration - a.t).toFixed(2);
    let end = a.t + a.dur;
    for (const b of mine().filter((b) => b.t >= a.t - 0.01)) {
      if (b.t >= end - 0.01) break;
      b.t = +end.toFixed(2); b.dur = +Math.min(b.dur, duration - b.t).toFixed(2);
      if (b.dur < 0.4) b.dur = 0; else end = b.t + b.dur;
    }
  }
  for (let i = actions.length - 1; i >= 0; i--) if (actions[i].dur === 0) actions.splice(i, 1);
}

/**
 * 籃球比賽：劇本通常一次只寫一兩個人的動作，其他人會呆站著。把每個球員沒事做的空檔補上無球的動作（amb: true），
 * 一段最多 1.8 秒，之後依當時球在誰手上重新決定：
 * 有球的人原地運球；對方一對一盯防（最近的盯持球的人，其他人各盯一個，站在他和籃框之間，他跑就跟著跑）；隊友一直換位置跑空檔、舉手要球（getopen）；
 * 投籃出手後最近的兩個人往籃下靠，雙手舉起準備搶籃板（getopen 加 watch），灌籃、上籃時讓出籃下；進球後隊友歡呼、對手攤手，再退回去。
 * 被別人的動作指定為對象的人（被卡位、被擋、被抄、要接球、被過）那段時間不補，原本的互動照常。
 */
export function hoopsAmbient(chars, props, actions, duration, game = hoopsTeams(chars, props, actions)) {
  if (!game) return;
  const { players, team, ball } = game, kindOf = (id) => props.find((p) => p.id === id)?.kind;
  // 沒事做的「站著、看」：換成比賽的動作
  for (let i = actions.length - 1; i >= 0; i--) if (['idle', 'look'].includes(actions[i].do) && team[actions[i].who] !== undefined) actions.splice(i, 1);
  // 劇本寫的「防守某人」：原本站在原地，對方一跑就被甩開；改由下面的盯防接手（那段時間固定盯他、跟著跑）。被運球過人、擋拆的那一下照原本的
  const told = [];
  for (let i = actions.length - 1; i >= 0; i--) {
    const a = actions[i];
    if (a.do !== 'guard' || a.amb || !a.target || team[a.who] === undefined || team[a.who] === team[a.target] || a.dur < 0.6) continue;
    if (actions.some((b) => (b.beat === a.who || b.do === 'screen') && b.t < a.t + a.dur && b.t + b.dur > a.t)) continue;
    told.push(a); actions.splice(i, 1);
  }
  // 球在誰手上（時間軸）；shot：投籃（起跳到球落地／被搶到）；done：進球之後
  const ev = [{ t: -1, who: ball.holder ?? null }];
  for (const a of actions) {
    const isBall = kindOf(a.prop) === 'basketball';
    if (a.do === 'dribble' && isBall) ev.push({ t: a.t, who: a.who });
    else if (a.do === 'shoot') { ev.push({ t: a.t, who: a.who }); const drive = !!(a.layup || a.dunk); ev.push({ t: a.t + 0.2, who: null, shot: true, shooter: a.who, drive }); if (a.rebKey === undefined) ev.push({ t: a.t + a.dur + (drive ? -0.6 : 0.4), who: null, done: !a.miss, shooter: a.who }); if (a.rebKey === undefined) ev.push({ t: a.t + a.dur + (drive ? 1 : 2), who: null, back: true, shooter: a.who }); }
    else if (a.do === 'throw' && isBall && chars.some((c) => c.id === a.target)) { ev.push({ t: a.t, who: a.who }); ev.push({ t: a.t + 0.7, who: a.target }); }
    else if (a.do === 'steal' && a.target) ev.push({ t: a.t + 1.2, who: a.who });
    else if (a.do === 'rebound' && !a.rebLose && a.rebKey !== undefined) ev.push({ t: a.t + 1.3, who: a.who });
    else if (a.do === 'pickup' && isBall) ev.push({ t: a.t + 0.5, who: a.who });
  }
  ev.sort((p, q) => p.t - q.t);
  const ballAt = (t) => { let e = ev[0]; for (const x of ev) { if (x.t > t) break; e = x; } return e; };
  // 正在進攻哪個籃框：下一球投的那個（有兩個籃框時，快攻往另一邊跑，大家就跟著換邊）
  const shots = actions.filter((a) => a.do === 'shoot' && a.hoop).sort((p, q) => p.t - q.t);
  const hoopAt = (t) => props.find((p) => p.id === (shots.find((a) => a.t + a.dur + 1 > t) ?? shots.at(-1))?.hoop) ?? game.hoop, faceOf = (h) => h.facing ?? (h.x > 50 ? -1 : 1);
  let hoop = hoopAt(0), f = faceOf(hoop);
  // 大概的位置（%）：有 to 照 to；投籃、上籃、搶籃板、卡位、蓋火鍋、快攻追人會跑到籃框附近（compile.js 的實際站位換算過來）
  const near = { shoot: 28, rebound: 19, boxout: 18, block: 22 };
  const posOf = (who, t) => {
    let x = chars.find((c) => c.id === who)?.x ?? 50;
    for (const a of [...actions].sort((p, q) => p.t - q.t)) {
      if (a.t > t + 0.01) break;
      if (a.who !== who) continue;
      const hoop = props.find((p) => p.id === a.hoop) ?? hoopAt(a.t), f = faceOf(hoop);
      if (typeof a.to === 'number') x = a.to;
      else if (a.do === 'shoot') x = hoop.x + f * (a.layup || a.dunk ? 12 : near.shoot);
      else if (a.fbChase) x = hoop.x + f * clamp((x - hoop.x) * f, 20, 36); // 追到離籃框一段距離就停（compile.js 的 FB.trail）
      else if (near[a.do]) x = hoop.x + f * near[a.do];
    }
    return x;
  };
  const court = (x) => f > 0 ? clamp(x, hoop.x + 4, 97) : clamp(x, 3, hoop.x - 4);
  const pad = (a) => a.do === 'shoot' ? 1.2 : a.do === 'steal' || a.do === 'rebound' ? 0.4 : 0.05;
  const nextBusy = (id, t) => Math.min(...actions.filter((a) => a.who === id && a.t + a.dur + pad(a) > t).map((a) => Math.max(t, a.t)), duration - 0.2);
  const isBusy = (id, t) => actions.some((a) => a.who === id && a.t <= t + 0.01 && a.t + a.dur + pad(a) > t);
  // 別人對這個人做的互動（防守他、過他、擋他）：回傳最早開始的時間（已經在進行就回傳 -Infinity）
  const involvedAt = (id, t0, t1) => Math.min(Infinity, ...actions.filter((b) => !b.amb && b.do !== 'rebound' && b.who !== id && b.t < t1 + 0.5 && b.t + b.dur > t0 - 0.5 && ((b.target === id && b.do !== 'throw') || b.beat === id || b.screenOn === id || b.to === id)).map((b) => b.t - 0.15 <= t0 ? -Infinity : b.t - 0.15));
  const first = (id) => Math.min(...actions.filter((a) => a.who === id).map((a) => a.t), Infinity);
  actions.sort((p, q) => p.t - q.t);
  // 劇本寫的跑位：旁邊沒有人就照寫的位置站，不要被一般劇情的自動錯開推到別的地方
  for (const a of actions) if (['walk', 'run', 'dribble', 'sneak'].includes(a.do) && !a.beat && typeof a.to === 'number' && a.to >= 0 && a.to <= 100 && team[a.who] !== undefined && !players.some((q) => q.id !== a.who && Math.abs(posOf(q.id, a.t + a.dur) - a.to) < 9)) a.spot = true;
  const n = {}, cheered = {};
  for (let tt = 0.4; tt < duration - 0.8; tt = +(tt + 0.1).toFixed(2)) {
    let t = tt;
    hoop = hoopAt(t); f = faceOf(hoop);
    const b = ballAt(t + 0.2), off = team[b.who ?? b.shooter] ?? 0;
    // 盯防：持球的人先配最近的對手，其他人再各配一個；多出來的人協防籃下
    const man = {}, D = players.filter((c) => team[c.id] !== off).map((c) => c.id), O = players.filter((c) => team[c.id] === off).map((c) => c.id);
    for (const g of told) if (g.t <= t + 0.3 && g.t + g.dur > t + 0.3 && D.includes(g.who) && O.includes(g.target)) man[g.who] = g.target;
    for (const o of [...O].sort((p, q) => (q === b.who) - (p === b.who))) {
      if (Object.values(man).includes(o)) continue;
      const d = D.filter((id) => !man[id]).sort((p, q) => Math.abs(posOf(p, t) - posOf(o, t)) - Math.abs(posOf(q, t) - posOf(o, t)))[0];
      if (d) man[d] = o;
    }
    // 進攻的人先決定要去哪裡，防守的人才跟
    for (const p of [...players].sort((x, y) => (team[y.id] === off) - (team[x.id] === off))) {
      t = tt;
      if (isBusy(p.id, t)) continue;
      // 緊接著上一個動作，中間不留空檔（留了會閃一下站著）
      const prev = actions.filter((a) => a.who === p.id && a.t < t).at(-1), pe = prev ? prev.t + prev.dur : 0;
      if (prev && t - pe < 0.12 && !['shoot', 'steal', 'rebound'].includes(prev.do)) t = +pe.toFixed(2);
      const x0 = chars.find((c) => c.id === p.id)?.x ?? 50, mark = man[p.id], defend = team[p.id] !== off;
      if ((x0 < 0 || x0 > 100) && t < first(p.id)) continue;
      const k = (n[p.id] = (n[p.id] ?? 0) + 1), len = 1.8 - 0.3 * ((k + players.indexOf(p)) % 3); // 每個人長短錯開，不會同時起步
      let e = Math.min(nextBusy(p.id, t), t + len);
      e = Math.min(e, involvedAt(p.id, t, e));
      // 盯的人等一下要移動：這一段到他起步為止，馬上跟上去
      if (defend && mark) { const mv = actions.filter((a) => a.who === mark && typeof a.to === 'number' && a.t > t + 0.5 && a.t < e).sort((q, r) => q.t - r.t)[0]; if (mv) e = Math.min(e, mv.t + 0.1); }
      if (e - t < 0.6) { if (prev?.amb && e > t && Math.abs(pe - t) < 0.02) prev.dur = +(e - prev.t).toFixed(2); continue; }
      const me = posOf(p.id, t);
      const add = (a) => { actions.push({ who: p.id, amb: true, ...a }); actions.sort((q, r) => q.t - r.t); };
      // 移到某個位置再做 then：太遠就跑，近的走過去，夠近就不動
      const goThen = (x0, then, skip = null) => {
        // 不和別人（現在的位置或正要去的位置）站在一起：太近就往旁邊挪
        const taken = players.filter((q) => q.id !== p.id && q.id !== skip).map((q) => posOf(q.id, t));
        let x = x0;
        for (let j = 0; j < 6 && taken.some((y) => Math.abs(y - x) < 11); j++) x = court(x0 + f * 9 * (j % 2 ? -(j + 1) / 2 : (j + 2) / 2));
        // 都不夠寬：挑離大家最遠的那一個
        if (taken.some((y) => Math.abs(y - x) < 11)) { const gap = (v) => Math.min(...taken.map((y) => Math.abs(y - v))); x = [0, 9, -9, 18, -18, 27].map((d) => court(x0 + f * d)).sort((u, v) => gap(v) - gap(u))[0]; }
        x = clamp(x, me - 32, me + 32); // 一次最多跑三分之一個球場，再遠看起來像瞬間移動
        const d = Math.abs(x - me);
        if (d < 3) return add({ t, dur: +(e - t).toFixed(2), ...then });
        const go = d > 12 ? 'run' : 'walk', w = +Math.min(clamp(d / 38, 0.6, 1.1), e - t).toFixed(2);
        if (e - t - w < 0.35) return add({ t, dur: +(e - t).toFixed(2), do: go, to: +x.toFixed(1) });
        add({ t, dur: w, do: go, to: +x.toFixed(1) });
        add({ t: +(t + w).toFixed(2), dur: +(e - t - w).toFixed(2), ...then });
      };
      if (b.who === p.id) {
        // 有球的人也不站死：左右運著球找機會（旁邊有空間才移動）
        const x = court(me + f * (k % 2 ? 9 : -9)), free = players.every((q) => q.id === p.id || man[q.id] === p.id || Math.abs(posOf(q.id, t) - x) > 11);
        add({ t, dur: +(e - t).toFixed(2), do: 'dribble', prop: ball.id, ...(free && e - t > 1 && Math.abs(x - hoop.x) > 16 && x > 8 && x < 92 ? { to: +x.toFixed(1) } : {}) });
        continue;
      }
      if (b.shot) {
        // 投籃出手：只有離籃框最近的兩個人往籃下靠（站不同距離），其他人原地轉身看球；灌籃、上籃時讓出籃下，跟在後面
        const near = players.filter((q) => q.id !== b.shooter && !(b.drive && actions.some((a) => a.who === q.id && a.fbChase && a.t + a.dur > t))).sort((q, r) => Math.abs(posOf(q.id, t) - hoop.x) - Math.abs(posOf(r.id, t) - hoop.x));
        const i = near.findIndex((q) => q.id === p.id);
        if (b.drive) goThen(court(hoop.x + f * (45 + 12 * i)), { do: 'getopen', watch: hoop.id });
        else if (i >= 0 && i < 2) goThen(court(hoop.x + f * (14 + 10 * i)), { do: 'getopen', watch: hoop.id });
        else add({ t, dur: +(e - t).toFixed(2), do: 'getopen', watch: hoop.id });
        continue;
      }
      if (b.done || b.back) {
        if (e - t < 0.8) continue;
        const key = p.id + b.t;
        if (b.done && !cheered[key]) { cheered[key] = true; add({ t, dur: +(e - t).toFixed(2), do: team[p.id] === team[b.shooter] ? 'cheer' : 'shrug' }); }
        else if (!cheered[key]) { cheered[key] = true; const i = players.indexOf(p); goThen(court(hoop.x + f * (24 + 13 * i)), { do: 'getopen', target: b.shooter === p.id ? undefined : b.shooter }); }
        continue;
      }
      if (!b.who || team[b.who] === undefined) continue;
      if (defend) {
        // 防守：站在盯的人（沒有就是持球的人）和籃框之間，面向他；離球遠的退後一點
        const o = mark ?? b.who, ox = posOf(o, t), dir = Math.sign(hoop.x - ox) || -f;
        goThen(court(mark ? ox + dir * (o === b.who ? 16 : 14) : hoop.x + f * 20), { do: 'guard', target: o });
      } else {
        // 無球跑位：找離其他人都遠一點的空檔，每次都換位置，舉手要球
        // 盯他的人不算（他會跟著跑）
        const mine = Object.keys(man).find((d) => man[d] === p.id) ?? null, taken = players.filter((q) => q.id !== p.id && q.id !== mine).map((q) => posOf(q.id, t));
        const cands = [16, 27, 38, 49, 60, 71].map((d, j) => court(hoop.x + f * (d + ((k + j) % 2 ? 3 : -3)))), gap = (v) => Math.min(30, ...taken.map((x) => Math.abs(x - v))) - (Math.abs(v - me) < 12 ? 25 : 0) - Math.max(0, Math.abs(v - me) - 26) * 2;
        goThen(cands.sort((u, v) => gap(v) - gap(u) || Math.abs(u - me) - Math.abs(v - me))[0], { do: 'getopen', target: b.who }, mine);
      }
    }
  }
}

/**
 * AI 劇本沒用 board，而是寫「走到校車」或「車子停著時走出畫面」：改成上車。
 * 只在車子之後會開走（有 leave）時才改；停在路邊不開走的車，走過去就只是走過去。
 */
export function autoBoard(props, actions, notes) {
  const buses = props.filter((p) => DRIVES.has(p.kind) && p.drive?.leave != null);
  if (!buses.length) return;
  const MOVE = new Set(['walk', 'run', 'sneak']);
  let n = 0;
  for (const a of actions) {
    if (!MOVE.has(a.do)) continue;
    const stopped = (p) => a.t >= (p.drive.arrive ?? 0) - 0.5 && a.t < p.drive.leave;
    let v = buses.find((p) => p.id === a.to && a.t < p.drive.leave);
    if (!v && (a.to === OFF_LEFT || a.to === OFF_RIGHT)) v = buses.find(stopped);
    if (!v) continue;
    a.do = 'board'; a.prop = v.id; delete a.to; delete a.target; n++;
  }
  if (n) notes.push('走向車子、走出畫面的人改成上車');
}

export function normalizeScript(raw) {
  const notes = [];
  const r = raw && typeof raw === 'object' ? raw : {};
  const duration = Math.round(Math.min(LIMITS.maxDur, Math.max(LIMITS.minDur, num(r.duration, 12))) * 2) / 2;
  // 新場景的常見寫法（海裡、水底、荒漠、香菇、甜點…）
  const sc = str(r.scene);
  const alike = /海底|海裡|海里|水底|水裡|海中|underwater|undersea|ocean floor|seabed|reef|珊瑚/i.test(sc) ? 'sea'
    : /沙漠|荒漠|desert|dune|沙丘/i.test(sc) ? 'desert'
    : /蘑菇|香菇|菇|mushroom|fairy|精靈|童話森林/i.test(sc) ? 'mushroom'
    : /糖果|甜點|點心|零食|candy|sweet|dessert|lollipop|棒棒糖|餅乾|巧克力/i.test(sc) ? 'candy'
    : /遊樂場|遊戲場|兒童公園|溜滑梯|playground/i.test(sc) ? 'playground'
    : /教室|學校|課堂|上課|校園|補習班|classroom|school|class/i.test(sc) ? 'classroom'
    : /超市|超級市場|賣場|便利商店|便利店|雜貨店|商店(?!街)|super ?market|grocery|convenience/i.test(sc) ? 'supermarket' : null;
  const scene = pickKey(r.scene, SCENES, null) ?? alike ?? (notes.push(`沒有「${str(r.scene)}」這個場景，改用草地公園`), 'park');
  const time = pickKey(r.time, TIMES, 'day');
  const defaultWeather = scene === 'sea' ? 'none' : scene === 'snow' ? 'snow' : scene === 'forest' ? 'leaves' : time === 'night' ? 'stars' : 'none';
  const weather = pickKey(r.weather, WEATHERS, defaultWeather);
  const mood = pickKey(r.mood, MOODS, 'happy');

  // ---- 角色 ----
  const chars = [];
  // 香蕉船：每條船自動加一位開快艇的船長（boatman1、boatman2…，在畫面外，坐船時才出現在快艇的駕駛座上）
  // 上一次整理時自動加的動作（gen；舊作品的籃球跑位 amb、自動防守 auto）先拿掉，照這次的劇本重新加：改過劇本再套用不會重複、也不會留著過時的
  const given = (Array.isArray(r.actions) ? r.actions : []).filter((a) => !(a?.gen === true || a?.amb === true || a?.auto === true));
  const { rawChars, rawActions } = withBoatmen(Array.isArray(r.characters) ? r.characters : [], given);
  if (rawChars.length > LIMITS.maxChars) notes.push(`角色最多 ${LIMITS.maxChars} 個，其餘省略`);
  rawChars.slice(0, LIMITS.maxChars).forEach((c, i) => {
    let kind = pickKey(c?.kind, KINDS, null);
    // 19 種動物（兔子、熊、熊貓…）：用狗的身體，頭換成該動物（rig.js 依 species 畫）
    // 26 種全身動物（鳥、魚、烏龜…）：整張 Fluent 圖，用跳動、搖擺、擠壓伸展來動（rig.js 的 drawCritter）
    // 兩邊都對得到時取比對到比較長的名稱（「蝸牛」是蝸牛，不是名字裡有「牛」的乳牛）
    // 已經整理過的劇本（「我的作品」存的就是這份）再整理一次時：kind 已是 dog，動物種類記在 critter、species，照原樣保留
    const known = CRITTERS[c?.critter] ? { critter: c.critter } : SPECIES[c?.species] ? { species: c.species } : null;
    const animal = known ?? (kind ? {} : whichAnimal(c?.species) ?? whichAnimal(c?.kind) ?? {});
    const species = animal.species ?? null, critter = animal.critter ?? null;
    if (species || critter) kind = 'dog';
    if (!kind) {
      const k = str(c?.kind).toLowerCase();
      kind = /cat|kitten|貓|lion|tiger|fox|狐/.test(k) ? 'cat' : /dog|puppy|狗|犬|wolf|狼|husky|哈士奇|shiba|柯基|corgi|巴哥|pug|bear|rabbit|bunny|兔/.test(k) ? 'dog' : 'person';
      if (k && !/person|boy|girl|kid|child|man|woman|人|男|女|孩/.test(k)) notes.push(`「${str(c?.kind)}」用${KINDS[kind]}代替`);
    }
    const id = str(c?.id, 20) || `c${i + 1}`;
    const palette = kind === 'person' ? OUTFIT_DEFAULTS : ANIMAL_COLORS[kind];
    chars.push({
      id,
      kind,
      name: str(c?.name, 12) || id,
      color: colorOf(c?.color, palette[i % palette.length]),
      hair: HAIRS.includes(str(c?.hair).toLowerCase()) ? str(c?.hair).toLowerCase() : ['short', 'long', 'spiky'][i % 3],
      hairColor: colorOf(c?.hairColor, HAIR_COLORS[i % HAIR_COLORS.length]),
      pants: colorOf(c?.pants, '#33405a'),
      size: SIZES[str(c?.size).toLowerCase()] ? str(c?.size).toLowerCase() : 'normal',
      x: stagePos(num(c?.x, 20 + (60 / Math.max(1, rawChars.length - 1 || 1)) * i)),
      facing: str(c?.facing).toLowerCase() === 'left' || Number(c?.facing) < 0 ? -1 : 1,
    });
    const me = chars[chars.length - 1];
    if (HAIRS.includes(str(c?.hair).toLowerCase())) me.hairSet = true;
    if (species) {
      me.species = species;
      me.color = SPECIES[species].color; // 身體顏色跟著頭
      if (!SIZES[str(c?.size).toLowerCase()]) me.size = SPECIES[species].size;
    }
    if (critter) me.critter = critter;
    // 動物保留劇本寫的原文（哈士奇、狐狸、驢子…），3D 動畫風用來挑更接近的模型
    if (me.kind !== 'person') { const b = str(c?.breed || c?.species || c?.kind, 20).toLowerCase(); if (b && b !== me.kind) me.breed = b; }
    // 海底場景：會游的動物（魚、章魚、鯊魚…）浮在水中，不貼著沙地
    if (critter && scene === 'sea' && CRITTERS[critter].move === 'swim') me.swimY = 110;
    const v = str(c?.voice).toLowerCase();
    // 人不能用貓狗的聲音；貓狗只能用自己的叫聲；19 種動物可以選貓（可愛）或狗（憨厚）的聲音
    const okVoice = me.kind === 'person' ? !['cat', 'dog'].includes(v) : me.species || me.critter ? ['cat', 'dog'].includes(v) : v === me.kind;
    // 人也可以用角色建立的固定聲音（VOICE_PRESETS，例如 tw-girl）
    me.voice = (VOICES[v] && okVoice) || (me.kind === 'person' && VOICE_PRESETS[v]) ? v : guessVoice(me);
    // 身上揹的東西（書包、背包）：劇本寫的 wear，或下面由「一開始就拿在手上的書包」轉來
    const wear = (Array.isArray(c?.wear) ? c.wear : c?.wear ? [c.wear] : []).map((w) => wearOf(w)).filter(Boolean);
    if (wear.length && me.kind === 'person') me.wear = wear.filter((w, k) => wear.findIndex((x) => x.kind === w.kind) === k);
    // 角色建立的外觀（演員班底）：覆蓋種類、配色、髮型、配音
    if (c?.look && typeof c.look === 'object') { applyLook(me, c.look); if (c?.castId) me.castId = str(c.castId, 40); }
    // 指定的服裝（劇本的 outfit，或外觀裡選好的款式）：之後不依活動自動換
    if (me.kind === 'person' && str(c?.team, 12)) me.team = str(c.team, 12).toUpperCase(); // 球賽分隊（A、B）
    const named = outfitOf(c?.outfit);
    if (me.kind === 'person' && named) me.wantOutfit = named;
    else if (me.look && outfitOf(c?.look?.outfit)) me.outfitSet = true;
  });
  if (!chars.length) {
    notes.push('劇本沒有角色，加入一個小朋友');
    chars.push({ id: 'c1', kind: 'person', name: '小朋友', color: OUTFIT_DEFAULTS[0], hair: 'short', hairColor: HAIR_COLORS[0], pants: '#33405a', size: 'normal', x: 50, facing: 1 });
  }
  const ids = new Set(chars.map((c) => c.id));
  const nameToId = Object.fromEntries(chars.map((c) => [c.name, c.id]));
  const charRef = (v) => { const s = str(v, 20); return ids.has(s) ? s : nameToId[s] ?? null; };

  // ---- 道具 ----
  const props = [];
  const propOf = (v) => { const s = str(v, 20).toLowerCase(); return PROPS[s] ? s : PROP_ALIASES[s] ?? PROP_ALIASES[str(v, 20)] ?? null; };
  (Array.isArray(r.props) ? r.props : []).slice(0, LIMITS.maxProps).forEach((p, i) => {
    const kind = propOf(p?.kind) ?? propOf(p?.id);
    if (!kind) { notes.push(`沒有「${str(p?.kind)}」這個道具，省略`); return; }
    const prop = { id: str(p?.id, 20) || `p${i + 1}`, kind, x: Math.min(95, Math.max(5, num(p?.x, 50))), holder: isBigProp(kind) ? null : charRef(p?.holder), color: colorOf(p?.color, null) };
    // 交通工具開進場、開走：arrive 幾秒時停到 x（前 DRIVE_SEC 秒從畫面外開進來），leave 幾秒時開走；from 從哪一邊來
    if (DRIVES.has(kind)) {
      const t = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Math.min(duration, Math.max(0, Number(v))));
      // 整理過的劇本（drive 物件）再套用一次也讀得到
      let arrive = t(p?.arrive ?? p?.drive?.arrive), leave = t(p?.leave ?? p?.drive?.leave);
      if (arrive !== null && leave !== null && leave < arrive + 0.5) leave = Math.min(duration, arrive + 0.5);
      if (arrive !== null || leave !== null) prop.drive = { arrive: arrive === null ? null : Math.max(DRIVE_SEC * 0.5, arrive), leave, from: /right|右/i.test(str(p?.from ?? p?.drive?.from)) ? 'right' : 'left' };
    }
    // 椅子是側面：椅背在後面，人坐上去面向 facing（預設朝畫面中間）
    // 放在容器裡（in：容器的 id 或種類，打開時才跳出來）、或到 appear 秒才出現
    const inRef = str(p?.in ?? p?.inside ?? p?.container, 20);
    if (inRef && !isBigProp(kind)) prop.in = inRef;
    if (p?.appear !== undefined && p?.appear !== null && p?.appear !== '' && Number.isFinite(Number(p.appear)) && Number(p.appear) > 0) prop.appear = Math.min(duration - 0.3, Number(p.appear));
    // 籃球架：籃框朝畫面中間（或劇本指定的方向）
    if (kind === 'hoop') prop.facing = /left|左|-1/i.test(str(p?.facing)) ? -1 : /right|右|^1$/i.test(str(p?.facing)) ? 1 : prop.x > 50 ? -1 : 1;
    // 購物推車：車頭朝哪邊（有寫才記，推的時候跟著推的人）
    if (kind === 'cart' && /left|左|-1|right|右|^1$/i.test(str(p?.facing))) prop.facing = /left|左|-1/i.test(str(p?.facing)) ? -1 : 1;
    // 鞦韆、溜滑梯：人面向哪邊（預設朝畫面中間）；離舞台邊太近時往中間移，梯子和滑道才放得下
    if (RIDES.has(kind)) {
      const h = RIDE_HALF[kind]; prop.x = Math.min(100 - h, Math.max(h, prop.x));
      prop.facing = /left|左|-1/i.test(str(p?.facing)) ? -1 : /right|右|^1$/i.test(str(p?.facing)) ? 1 : prop.x > 50 ? -1 : 1;
    }
    if (kind === 'chair') prop.facing = /left|左|-1/i.test(str(p?.facing)) ? -1 : /right|右|^1$/i.test(str(p?.facing)) ? 1 : prop.x > 50 ? -1 : 1;
    props.push(prop);
  });
  const propIds = new Set(props.map((p) => p.id));
  // in 對到容器（id 或種類），對不到就拿掉；在容器裡的道具一開始沒人拿，位置跟容器一樣
  for (const p of props) {
    if (!p.in) continue;
    const c = props.find((q) => q.id === p.in && q !== p) ?? props.find((q) => q.kind === propOf(p.in) && q !== p);
    // 購物推車也可以放東西（看得到，推的時候跟著車走，不用打開）
    if (!c || !(CONTAINERS.has(c.kind) || c.kind === 'cart') || c.in) { delete p.in; continue; }
    p.in = c.id; p.holder = null; p.x = c.x;
  }
  /** 滾雪球、舉起時寫明 id 的道具 → 做這個動作的角色 */
  const reserved = new Map();
  for (const a of Array.isArray(r.actions) ? r.actions : []) {
    const w = charRef(a?.who), d = str(a?.do, 20).toLowerCase();
    if (!w || !['roll', 'lift'].includes(d)) continue;
    if (propIds.has(str(a?.prop, 20))) reserved.set(str(a.prop, 20), w);
    else if (d === 'roll' && ![...reserved.values()].includes(w) && props.length < LIMITS.maxProps) {
      // 滾雪球沒寫 id：給滾的人一顆自己的雪球，別人丟雪球時不會拿走它
      const id = `roll_${w}`;
      props.push({ id, kind: 'snowball', x: 50, holder: null, color: null });
      propIds.add(id); reserved.set(id, w);
    }
  }
  /** 這個角色自己在滾、舉的雪球 */
  const mine = (who, kind) => [...reserved].find(([id, w]) => w === who && props.find((p) => p.id === id)?.kind === kind)?.[0] ?? null;
  const lastAct = {};
  /** 動作裡提到的道具：先找 id，再找種類；都沒有就自動建立（拿在做動作的角色手上） */
  const propRef = (v, who) => {
    const s = str(v, 20);
    if (!s) return null;
    if (propIds.has(s)) return s;
    const kind = propOf(s);
    if (!kind) return null;
    // 用種類找：別人正在滾、要舉起的那顆（劇本寫明 id 的）留給他
    const same = props.find((p) => p.kind === kind && !(reserved.get(p.id) && reserved.get(p.id) !== who)) ?? (reserved.size ? null : props.find((p) => p.kind === kind));
    if (same) return same.id;
    if (props.length >= LIMITS.maxProps) return null;
    const id = `${kind}${props.length + 1}`;
    props.push({ id, kind, x: 50, holder: isBigProp(kind) ? null : who, color: null });
    propIds.add(id);
    return id;
  };

  // ---- 動作 ----
  const actions = [];
  const unknown = new Set();
  let cur = null;
  const thrown = new Set();
  const kiteBy = new Map(); // 風箏 → 在放它的人
  // 每個角色大概在哪裡（0～100）：坐下時挑最近的座位、沒有座位時放在這裡
  const est = Object.fromEntries(chars.map((c) => [c.id, c.x]));
  const seatProps = () => props.filter((p) => SEATS[p.kind]);
  const sitters = new Map(); // 座位 id → 排到這個座位的人
  const claims = new Map(); // 座位 id → 劇本指定要坐這個座位的人
  for (const a of rawActions) {
    const w = charRef(a?.who);
    if (!w || str(a?.do, 20).toLowerCase() !== 'sit') continue;
    const id = [a?.prop, a?.to, a?.target, a?.seat].map((v) => str(v, 20)).find((v) => v && SEATS[props.find((p) => p.id === v)?.kind]);
    if (id) { if (!claims.has(id)) claims.set(id, new Set()); claims.get(id).add(w); }
  }
  const written = new Set(); // 劇本寫的動作（其他是後面自動加的，標 gen）
  playTogether(rawActions, chars, props, charRef, propOf).slice(0, LIMITS.maxActions).sort((a, b) => num(a?.t, 0) - num(b?.t, 0)).forEach((a) => {
    const who = charRef(a?.who);
    if (!who) return;
    let act = str(a?.do, 20).toLowerCase();
    if (!ACTIONS[act]) {
      const alias = ACTION_ALIASES[act] ?? Object.entries(ACTIONS).find(([, v]) => v[0].startsWith(str(a?.do, 6)))?.[0];
      if (!alias) unknown.add(str(a?.do, 20));
      act = alias ?? 'idle';
    }
    // 推雪球：照舊是滾雪球（push 以前是 roll 的別名）
    if (act === 'push' && props.find((p) => p.id === str(a?.prop, 20) || p.kind === propOf(a?.prop))?.kind === 'snowball') act = 'roll';
    // 坐在鞦韆、溜滑梯上 → 玩；小動物也可以玩，大型動物坐不上去，改成在旁邊看
    if (act === 'sit') act = [a?.prop, a?.to, a?.target, a?.seat].map((v) => props.find((p) => p.id === str(v, 20))?.kind ?? propOf(v)).find((k) => RIDES.has(k)) ?? act;
    // 「玩沙」：有沙堡道具或在沙灘、沙漠是堆沙堡，其他地方是在沙坑玩
    if (act === 'build' && /^(玩沙|玩沙子|堆沙)$/.test(str(a?.do, 20)) && (props.some((p) => p.kind === 'sandbox') || (!['beach', 'sea', 'desert'].includes(scene) && !props.some((p) => p.kind === 'sandcastle')))) act = 'sandbox';
    // 海邊玩沙：沒有放沙坑就直接堆沙堡
    if (act === 'sandbox' && (scene === 'beach' || scene === 'sea') && !props.some((p) => p.kind === 'sandbox')) act = 'build';
    if (RIDES.has(act) && !rideable(chars.find((c) => c.id === who))) { notes.push(`${chars.find((c) => c.id === who).name}太大了，玩不了${{ swing: '鞦韆', slide: '溜滑梯', seesaw: '蹺蹺板', dome: '攀爬架', springer: '彈簧小馬', sandbox: '沙坑' }[act]}，改成在旁邊看`); act = 'look'; }
    cur = act;
    const t = Math.min(duration - 0.2, Math.max(0, num(a?.t, 0)));
    const dur = Math.min(duration - t, Math.max(0.3, num(a?.dur, ACTIONS[act][1])));
    const out = { t, who, do: act, dur };
    // 球丟、踢給人：預設是傳球（對方接住）；寫明砸、打中（或 hit: true）才是打到人彈開；擊地、地板傳球是反彈傳球
    if ((act === 'throw' || act === 'kick') && (a?.hit === true || /砸|打中|丟中|踢中|hit|dodge|躲避/i.test(str(a?.do, 20)))) out.hit = true;
    if (act === 'throw' && (a?.bounce === true || a?.bouncePass === true || /擊地|地板|彈地|反彈|bounce/i.test(str(a?.do, 20)))) out.bouncePass = true;
    // 運球過人：寫明過人（或 target 填人，ballGames 再確認是籃球）
    if (act === 'dribble' && (a?.beat === true || (typeof a?.beat === 'string' && a.beat) || /過|晃|切入|突破|cross|past/i.test(str(a?.do, 20)))) out.beat = true;
    // 抄截：寫明截、攔、傳球（「抄截」不算）就優先找傳球，不然先找運球
    if (act === 'steal' && (a?.intercept === true || /(?<!抄)截|攔|傳球|intercept/i.test(str(a?.do, 20)))) out.intercept = true;
    // 上籃：投籃的一種（切入、收球跨兩步、單腳起跳、單手擦板放進去）
    if (act === 'shoot' && (a?.layup === true || /上籃|挑籃|lay/i.test(str(a?.do, 20)))) out.layup = true;
    if (act === 'shoot' && (a?.dunk === true || /灌籃|扣籃|爆扣|暴扣|dunk|slam/i.test(str(a?.do, 20)))) { out.dunk = true; delete out.layup; }
    if (act === 'shoot' && (a?.fastbreak === true || /快攻|一條龍|fast ?-?break/i.test(str(a?.do, 20)))) { out.fastbreak = true; if (!out.dunk) out.layup = true; }
    // 潛水、浮潛：照游泳，另外戴上蛙鏡和呼吸管（dressUp）
    if (act === 'swim' && (a?.dive === true || /潛|dive|diving|snorkel/i.test(str(a?.do, 20)))) out.dive = true;
    // 上車排隊自動加的走路、站好（再整理一次時先拿掉，重新排）；q0 是上車原本寫的時間
    if (typeof a?.queue === 'string' && a.queue) out.queue = str(a.queue, 20);
    if (act === 'board' && Number.isFinite(a?.q0)) out.q0 = a.q0;
    // 吼叫：動作照生氣（恐龍是張嘴攻擊那段動畫），另外有吼聲與震動（compile.js）
    if (act === 'roar' || a?.roar === true) { out.do = 'angry'; out.roar = true; }
    // 對象可以是陣列（一次砸中好幾個人）或「c1,c2」
    const tl = (Array.isArray(a?.target) ? a.target : act === 'throw' && Array.isArray(a?.targets) && a.targets.length > 1 ? a.targets : typeof a?.target === 'string' && /[,，、]/.test(a.target) ? a.target.split(/[,，、]/) : [a?.target])
      .map((v) => charRef(typeof v === 'string' ? v.trim() : v)).filter((v) => v && v !== who);
    const target = tl[0] ?? charRef(a?.to);
    if (target && target !== who) out.target = target;
    if (act === 'throw' && tl.length > 1) out.targets = [...new Set(tl)];
    // 拍照：被拍的人（可以好幾個）；拍照的人手上拿相機
    if (act === 'photo') {
      const ps = (Array.isArray(a?.targets) ? a.targets : tl).map((v) => charRef(typeof v === 'string' ? v.trim() : v)).filter((v) => v && v !== who);
      delete out.target;
      if (ps.length) out.targets = [...new Set(ps)];
      let cam = propRef(a?.prop, who);
      if (props.find((x) => x.id === cam)?.kind !== 'camera') cam = propRef('camera', who);
      if (cam) out.prop = cam;
    }
    // 丟雪人（或其他大型道具）：對象是道具
    if (act === 'throw' && !out.target) {
      const tp = [a?.target, a?.to].map((v) => str(Array.isArray(v) ? v[0] : v, 20)).find((v) => propIds.has(v) || props.some((p) => p.kind === propOf(v) && isBigProp(p.kind)));
      if (tp) out.targetProp = propIds.has(tp) ? tp : props.find((p) => p.kind === propOf(tp)).id;
    }
    if (ACTIONS[act][2]) {
      const to = a?.to;
      if (charRef(to) && charRef(to) !== who) out.to = charRef(to);
      else if (propIds.has(str(to, 20))) out.to = str(to, 20);
      else if (to !== null && to !== '' && Number.isFinite(Number(to))) out.to = stagePos(Number(to));
      else if (out.target) out.to = out.target;
      else out.to = null;
    }
    if (ACTIONS[act][2] && out.to !== null) {
      const p = props.find((q) => q.id === out.to);
      est[who] = typeof out.to === 'number' ? Math.min(95, Math.max(5, out.to)) : p ? p.x : est[out.to] ?? est[who];
    }
    // 人坐下：坐在椅子、沙發、長椅上（劇本指定的，或最近的；都沒有就在這裡放一張這個場景的座位）
    if (act === 'sit' && chars.find((c) => c.id === who)?.kind === 'person') {
      const ref = [a?.prop, a?.to, a?.target, a?.seat].map((v) => str(v, 20)).find((v) => v && (SEATS[props.find((p) => p.id === v)?.kind] || SEATS[propOf(v)]));
      const near = (list) => list.sort((p, q) => Math.abs(p.x - est[who]) - Math.abs(q.x - est[who]))[0]?.id ?? null;
      // 座位坐滿了（沙發 3 人、長椅 2 人、椅子 1 人）就不再排人上去，免得人疊在一起：改找別的空位，都滿了再加一張椅子
      // 別人在劇本裡指定要坐的位子也算進去（例如弟弟指定坐椅子），多出來的人不搶
      const open = (p) => { const u = new Set([...(sitters.get(p.id) ?? []), ...(claims.get(p.id) ?? [])]); return u.has(who) || u.size < seatCap(p.kind); };
      let seat = ref && propIds.has(ref) ? ref : ref ? near(seatProps().filter((p) => p.kind === propOf(ref) && open(p))) : near(seatProps().filter(open));
      if (seat && !open(props.find((p) => p.id === seat))) seat = near(seatProps().filter((p) => p.kind === props.find((q) => q.id === seat).kind && open(p))) ?? near(seatProps().filter(open));
      if (!seat && props.length < LIMITS.maxProps) {
        const others = seatProps(), kind = others.length ? 'chair' : (ref && propOf(ref)) || seatKindFor(scene);
        // 新座位放在離其他座位最遠的地方（不和沙發疊在一起）
        let x = kind === 'beachmat' && !others.length ? BEACHMAT_X : Math.min(90, Math.max(10, est[who]));
        if (others.length) { let best = -1; for (let c = 12; c <= 88; c += 2) { const d = Math.min(...others.map((p) => Math.abs(p.x - c) - (p.kind === 'sofa' ? 14 : p.kind === 'bench' ? 9 : p.kind === 'beachmat' ? 12 : 4))); if (d > best) { best = d; x = c; } } }
        seat = `${kind}${props.length + 1}`;
        props.push({ id: seat, kind, x, holder: null, color: null, ...(kind === 'chair' ? { facing: x > 50 ? -1 : 1 } : {}) });
        propIds.add(seat);
      }
      if (seat) { out.seat = seat; est[who] = props.find((p) => p.id === seat).x; if (!sitters.has(seat)) sitters.set(seat, new Set()); sitters.get(seat).add(who); } else { out.do = 'idle'; notes.push('道具太多，沒有地方放座位，坐下改成站著'); }
    }
    // 盪鞦韆、溜滑梯：劇本寫的那一座，沒寫就用最近的，都沒有就放一座（離別人遠一點的地方）。
    // 鞦韆一次坐一個人：同一段時間有別人在盪就換別座，沒有就再放一座；溜滑梯大家輪流
    if (RIDES.has(act)) {
      const seats = { swing: 1, seesaw: 2, dome: 2, springer: 1, sandbox: 2 }[act] ?? Infinity;
      const busy = (p) => new Set(actions.filter((b) => b.do === act && b.prop === p.id && b.who !== who && b.t < t + dur && t < b.t + b.dur).map((b) => b.who)).size >= seats;
      const ref = [a?.prop, a?.to, a?.target].map((v) => str(v, 20)).find((v) => props.find((p) => p.id === v)?.kind === act);
      let p = ref ? props.find((q) => q.id === ref && !busy(q)) : null;
      p ??= props.filter((q) => q.kind === act && !busy(q)).sort((m, n) => Math.abs(m.x - est[who]) - Math.abs(n.x - est[who]))[0];
      if (!p && props.length < LIMITS.maxProps) {
        const x = rideSpot(act, est[who], props, chars.filter((c) => c.id !== who).map((c) => est[c.id]));
        p = { id: `${act}${props.length + 1}`, kind: act, x, holder: null, color: null, facing: x > 50 ? -1 : 1 };
        props.push(p); propIds.add(p.id);
      }
      if (p) { out.prop = p.id; delete out.target; est[who] = act === 'slide' ? Math.min(95, Math.max(5, p.x + p.facing * 21)) : p.x; } else { out.do = 'cheer'; notes.push('道具太多，沒有地方放遊樂設施，改成歡呼'); }
    }
    // 打開：prop 是容器（寫成裡面的道具也行，改成它的容器）；劇本沒有容器時在旁邊放一個寶箱
    if (act === 'open') {
      const ref = [a?.prop, a?.to, a?.target].map((v) => str(v, 20)).find((v) => v && (propIds.has(v) || propOf(v)));
      let c = ref ? props.find((p) => p.id === ref) ?? null : null;
      if (c?.in) c = props.find((p) => p.id === c.in);
      if (!c || !CONTAINERS.has(c.kind)) {
        const kind = ref && CONTAINERS.has(propOf(ref)) ? propOf(ref) : null;
        const list = props.filter((p) => CONTAINERS.has(p.kind) && (!kind || p.kind === kind));
        c = list.sort((p, q) => Math.abs(p.x - est[who]) - Math.abs(q.x - est[who]))[0] ?? null;
      }
      if (!c && props.length < LIMITS.maxProps) {
        c = { id: `chest${props.length + 1}`, kind: 'chest', x: Math.min(90, Math.max(10, est[who] + (est[who] > 50 ? -10 : 10))), holder: null, color: null };
        props.push(c); propIds.add(c.id);
      }
      if (c) { out.prop = c.id; delete out.target; if (!c.holder) est[who] = c.x; } else out.do = 'idle';
    }
    // 上車：prop 是交通工具（寫成種類也行）；沒寫就上最近的一台；都沒有就改成揮手
    if (act === 'board') {
      const ref = [a?.prop, a?.to, a?.target].map((v) => str(v, 20)).find((v) => v && (propIds.has(v) || DRIVES.has(propOf(v))));
      let v = ref ? props.find((p) => p.id === ref && DRIVES.has(p.kind)) ?? null : null;
      if (!v) { const list = props.filter((p) => DRIVES.has(p.kind) && (!ref || p.kind === propOf(ref))); v = list.sort((p, q) => Math.abs(p.x - est[who]) - Math.abs(q.x - est[who]))[0] ?? null; }
      if (v) { out.prop = v.id; delete out.target; est[who] = v.x; } else { out.do = 'wave'; notes.push('沒有可以上的車，上車改成揮手'); }
    }
    if (a?.text) out.text = str(a.text, 40);
    // 投籃、運球：用籃球（沒寫就用場上的籃球，沒有就放一顆在手上）；投籃對準籃框（沒有就放一個在前面）
    if (act === 'throw' && props.some((q) => q.kind === 'hoop') && [a?.target, a?.to].some((v) => props.find((q) => q.id === str(v, 20))?.kind === 'hoop' || propOf(v) === 'hoop')) { act = 'shoot'; out.do = 'shoot'; delete out.target; }
    // 撿貝殼：沒寫撿什麼時，在沙灘上的腳前面放一顆貝殼（每撿一次一顆新的），走過去彎腰用手撿起來
    const pref = str(a?.prop, 20);
    if (act === 'pickup' && !propIds.has(pref) && (propOf(pref) === 'shell' || (!pref && (/貝|螺|shell/i.test(str(a?.do, 20)) || scene === 'beach' || scene === 'sea'))) && props.length < LIMITS.maxProps) {
      const me = chars.find((q) => q.id === who), f = me?.facing ?? 1;
      const x = Math.min(92, Math.max(8, est[who] + f * 7));
      const id = `shell${props.length + 1}`;
      props.push({ id, kind: 'shell', x, holder: null, color: null }); propIds.add(id);
      a = { ...a, prop: id };
      est[who] = x - f * 3;
    }
    // 堆沙堡：用劇本寫的沙堡，沒寫就用最近的；都沒有就在旁邊（面向的那一邊）放一個，從第 0 秒就在（還沒堆時是平的沙）
    if (act === 'build') {
      const ref = [a?.prop, a?.to, a?.target].map((v) => str(v, 20)).find((v) => v && (props.find((q) => q.id === v)?.kind === 'sandcastle' || propOf(v) === 'sandcastle'));
      let c = ref ? props.find((q) => q.id === ref && q.kind === 'sandcastle') : null;
      c ??= props.filter((q) => q.kind === 'sandcastle').sort((p2, q) => Math.abs(p2.x - est[who]) - Math.abs(q.x - est[who]))[0];
      if (!c && props.length < LIMITS.maxProps) {
        const me = chars.find((q) => q.id === who), x = Math.min(90, Math.max(10, est[who] + (me?.facing ?? 1) * 9));
        c = { id: `sandcastle${props.length + 1}`, kind: 'sandcastle', x, holder: null, color: null };
        props.push(c); propIds.add(c.id);
      }
      if (c) { out.prop = c.id; delete out.target; } else out.do = 'idle';
    }
    // 飛盤用手丟、用手接：寫成踢、打、運球、投籃的飛盤都改成丟
    if (['kick', 'volley', 'dribble', 'trick', 'shoot'].includes(act) && props.find((q) => q.id === propRef(a?.prop, who))?.kind === 'frisbee') { act = 'throw'; out.do = 'throw'; }
    // 排球用手打：寫成踢、丟、運球、花式、投籃的排球都改成打排球
    if (['kick', 'throw', 'dribble', 'trick', 'shoot'].includes(act) && props.find((q) => q.id === propRef(a?.prop, who))?.kind === 'volleyball') { act = 'volley'; out.do = 'volley'; }
    // 放風箏：一定拿風箏；寫成丟、舉起風箏、拿著風箏跑的也改成放風箏
    if (['throw', 'lift', 'run'].includes(act) && props.find((q) => q.id === propRef(a?.prop, who))?.kind === 'kite') { act = 'flykite'; out.do = 'flykite'; }
    if (act === 'flykite') {
      const own = propRef(a?.prop, who);
      let kite = own && props.find((q) => q.id === own)?.kind === 'kite' ? own : propRef('kite', who);
      // 每個人放自己的風箏：拿到的是別人手上（或別人正在放）的那只，就給他一只新的
      const mineKite = (id) => { const q = props.find((x) => x.id === id); return !q.holder || q.holder === who; };
      const busy = (id) => kiteBy.get(id) && kiteBy.get(id) !== who;
      if (kite && (!mineKite(kite) || busy(kite))) {
        kite = props.find((q) => q.kind === 'kite' && (q.holder === who || (!q.holder && !busy(q.id))) && !busy(q.id))?.id ?? null;
        if (!kite && props.length < LIMITS.maxProps) { kite = `kite${props.length + 1}`; props.push({ id: kite, kind: 'kite', x: 50, holder: who, color: null }); propIds.add(kite); }
      }
      if (kite) { kiteBy.set(kite, who); if (!props.find((q) => q.id === kite).holder) props.find((q) => q.id === kite).holder = who; }
      if (kite) out.prop = kite; else out.do = a?.to != null ? 'walk' : 'wave';
    }
    if (act === 'volley') {
      const own = propRef(a?.prop, who);
      const ball = own && props.find((q) => q.id === own)?.kind === 'volleyball' ? own : propRef('volleyball', who);
      if (ball) out.prop = ball; else out.do = 'wave';
    }
    if (act === 'shoot' || act === 'dribble' || act === 'trick') {
      // 用哪顆球：投籃一定是籃球；運球照劇本寫的，沒寫就用場上的球（有足球沒籃球時是盤足球）；花式是足球
      const own = propRef(a?.prop, who), ownKind = own && props.find((q) => q.id === own)?.kind;
      const has = (k) => props.some((q) => q.kind === k);
      const ball = act === 'shoot' ? (ownKind === 'basketball' ? own : propRef('basketball', who))
        : act === 'trick' ? (ownKind === 'soccer' || ownKind === 'ball' ? own : propRef(has('soccer') || !has('ball') ? 'soccer' : 'ball', who))
        : ownKind === 'basketball' || ownKind === 'soccer' || ownKind === 'ball' ? own : propRef(has('basketball') || !has('soccer') ? 'basketball' : 'soccer', who);
      if (ball) out.prop = ball;
      if (act === 'shoot' && (a?.miss === true || a?.made === false || /miss|沒進|不進|投偏|打框|沒投進/i.test(str(a?.result) + str(a?.text)))) out.miss = true;
      else if (act === 'shoot' && (a?.miss === false || a?.made === true)) out.miss = false;
      if (act === 'shoot') {
        const ref = [a?.target, a?.to, a?.hoop].map((v) => str(v, 20)).find((v) => v && (props.find((q) => q.id === v)?.kind === 'hoop' || propOf(v) === 'hoop'));
        let h = ref ? props.find((q) => q.id === ref && q.kind === 'hoop') : null;
        h ??= props.filter((q) => q.kind === 'hoop').sort((p2, q) => Math.abs(p2.x - est[who]) - Math.abs(q.x - est[who]))[0];
        if (!h && props.length < LIMITS.maxProps) {
          const x = est[who] > 50 ? 12 : 88;
          h = { id: `hoop${props.length + 1}`, kind: 'hoop', x, holder: null, color: null, facing: x > 50 ? -1 : 1 };
          props.push(h); propIds.add(h.id);
        }
        if (h) { out.hoop = h.id; delete out.target; est[who] = h.x + h.facing * 15; } else out.do = 'throw';
      }
    }
    // 講電話拿手機、澆水拿澆水壺（prop 寫的那個；沒寫就用他已經拿著的，都沒有就給他一個）。
    // 只用在這個動作的道具，compile.js 只在做動作時拿出來、做完收起來（和拍照的相機一樣）
    // 推東西：prop 是地上推得動的東西（箱子、紙箱、垃圾桶、椅子…；不推車子、雪人、門），推的時候人和道具一起往前移；
    // 「推箱子」沒寫 prop 就在旁邊放一個紙箱（箱子、盒子在這裡是紙箱，不是寶箱）。to 寫位置就推到那裡，沒寫就往前推一小段
    if (act === 'push') {
      const raw = str(a?.prop, 20), boxy = /^(箱子?|盒子|紙箱|box|crate|carton)$/i;
      const pushable = (k) => k && !DRIVES.has(k) && !['snowman', 'hoop', 'dock', 'boat', 'sandcastle', 'kite', 'door', 'snowball', ...RIDES].includes(k);
      let p = propIds.has(raw) ? raw : boxy.test(raw) ? null : propRef(raw, null);
      if (p && !pushable(props.find((x) => x.id === p)?.kind)) p = null;
      const cartish = !raw && /推車|購物|cart|trolley/i.test(str(a?.do, 20)), kindNew = cartish ? 'cart' : 'package';
      if (!p && (boxy.test(raw) || cartish || (!raw && /箱|盒|box|crate|parcel|package/i.test(str(a?.do, 20))))) {
        // 別人在劇本裡指定要推的那一台不拿
        const taken = (id) => rawActions.some((r) => r !== a && str(r?.prop, 20) === id && charRef(r?.who) !== who);
        p = props.find((x) => x.kind === kindNew && !taken(x.id))?.id ?? null;
        if (!p && props.length < LIMITS.maxProps) {
          p = `${kindNew}${props.length + 1}`;
          const nx = Math.min(90, Math.max(10, est[who] + (est[who] > 50 ? -8 : 8)));
          // 推車放好時車頭就朝外、把手朝著要推的人
          props.push({ id: p, kind: kindNew, x: nx, holder: null, color: null, ...(kindNew === 'cart' ? { facing: nx > est[who] ? 1 : -1 } : {}) });
          propIds.add(p);
        }
      }
      if (p) {
        out.prop = p;
        if (Number.isFinite(Number(a?.to)) && a?.to !== null && a?.to !== '') out.to = stagePos(Number(a.to));
        est[who] = typeof out.to === 'number' ? Math.min(95, Math.max(5, out.to)) : props.find((x) => x.id === p).x;
      }
    }
    // 看書、讀書：拿一本書；劇本寫了要看的東西（書、信、報紙）就看那個
    let tool = TOOL_OF[act];
    if (act === 'read') {
      const given = props.find((x) => x.id === propRef(a?.prop, who))?.kind;
      tool = ['book', 'letter', 'newspaper', 'exam'].includes(given) ? given : /書|book|小說|繪本|課本|讀書|念書|唸書/i.test(str(a?.do, 20)) ? 'book' : 'newspaper';
    }
    if (tool) {
      let p = propRef(a?.prop, who);
      if (!p || props.find((x) => x.id === p)?.kind !== tool) p = props.find((x) => x.kind === tool && x.holder === who)?.id ?? null;
      if (!p && props.length < LIMITS.maxProps) { p = `${tool}${props.length + 1}`; props.push({ id: p, kind: tool, x: 50, holder: who, color: null }); propIds.add(p); }
      if (p) out.prop = p;
    }
    if (['throw', 'kick', 'pickup', 'give', 'eat', 'roll', 'lift'].includes(act)) {
      // 踢：沒寫踢什麼就踢場上的足球（沒有就找球，都沒有就放一顆足球）
      const kickBall = () => (props.some((q) => q.kind === 'soccer') || !props.some((q) => q.kind === 'ball') ? propRef('soccer', who) : propRef('ball', who));
      let p = propRef(a?.prop, act === 'pickup' ? null : who) ?? (act === 'throw' ? propRef('ball', who) : act === 'kick' ? kickBall() : act === 'roll' ? propRef('snowball', who) : null);
      // 足球用腳踢，不用手丟
      if (act === 'throw' && p && props.find((x) => x.id === p)?.kind === 'soccer') out.do = 'kick';
      // 滾雪球只能滾雪球
      if (act === 'roll' && p && props.find((x) => x.id === p)?.kind !== 'snowball') p = propRef('snowball', who);
      // 雪球丟出去就碎了：同一顆再丟一次時，改成新做一顆
      if (p && act === 'throw' && thrown.has(p) && props.find((x) => x.id === p)?.kind === 'snowball' && props.length < LIMITS.maxProps) {
        const id = `snowball${props.length + 1}`;
        props.push({ id, kind: 'snowball', x: 50, holder: who, color: null });
        propIds.add(id);
        p = id;
      }
      // 大型道具（汽車、聖誕樹…）拿不起來：改成揮手，並說明
      const kindOfP = p && props.find((x) => x.id === p)?.kind;
      if (p && isBigProp(kindOfP)) { notes.push(`${PROPS[kindOfP].replace(/（.*）/, '')}太大，拿不起來，改成揮手`); p = null; }
      if (p && act === 'throw') thrown.add(p);
      if (!p) { if (act !== 'kick') out.do = act === 'eat' ? 'laugh' : act === 'roll' || act === 'lift' ? 'idle' : 'wave'; } else out.prop = p;
    }
    actions.push(out);
    written.add(out);
    lastAct[who] = out.do;
  });
  // 推鞦韆：站到正在盪的人後面；鞦韆離舞台邊至少留一個人站的位置
  for (const a of actions) {
    if (a.do !== 'pushswing') continue;
    const over = (b) => Math.min(a.t + a.dur, b.t + b.dur) - Math.max(a.t, b.t);
    const s = actions.filter((b) => b.do === 'swing' && b.prop && b.who !== a.who && over(b) > 0.3).sort((m, n) => (n.who === a.target) - (m.who === a.target) || over(n) - over(m))[0];
    if (!s) { a.do = 'cheer'; delete a.target; notes.push('沒有人坐在鞦韆上，推鞦韆改成歡呼'); continue; }
    const p = props.find((q) => q.id === s.prop);
    a.prop = p.id; a.target = s.who; delete a.to;
    p.x = p.facing > 0 ? Math.max(32, p.x) : Math.min(68, p.x);
  }
  if (unknown.size) notes.push(`這些動作還不會做，先用站著代替：${[...unknown].join('、')}`);
  for (let i = actions.length - 1; i >= 0; i--) if (actions[i].queue) actions.splice(i, 1);
  actions.sort((a, b) => a.t - b.t);
  bananaBoats(actions);
  for (const c of chars) if (isBoatman(c.id)) c.extra = 'boat'; // 自動加的船長：角色清單不列出來
  ballGames(chars, props, actions, duration);
  actions.sort((a, b) => a.t - b.t);
  dressUp(chars, props, actions, scene, weather);
  paceEntrances(chars, actions, duration);
  actions.sort((a, b) => a.t - b.t);
  autoBoard(props, actions, notes);
  queueUp(chars, props, actions);
  actions.sort((a, b) => a.t - b.t);
  boardUp(props, actions, duration, notes, chars);
  actions.sort((a, b) => a.t - b.t);
  // 劇本有打開容器、卻沒寫哪些道具在裡面（AI 常把寶物直接擺在地上）：打開之前沒被用到、
  // 打開後才第一次用到或像寶物的道具，當成本來就在第一個打開的容器裡
  const opens = actions.filter((a) => a.do === 'open');
  if (opens.length && !props.some((p) => p.in || p.appear)) {
    const first = opens[0], at = first.t + first.dur;
    for (const p of props) {
      if (isBigProp(p.kind) || CONTAINERS.has(p.kind) || p.holder || p.drive) continue;
      const uses = actions.filter((a) => a.prop === p.id || a.targetProp === p.id);
      if (uses.some((a) => a.t < at - 0.05)) continue;
      if (!uses.length && !TREASURE.has(p.kind)) continue;
      const c = props.find((q) => q.id === first.prop);
      p.in = c.id; p.x = c.x;
    }
  }
  // 容器裡的道具排在容器後面（畫在容器前面）
  for (const c of props.filter((p) => CONTAINERS.has(p.kind))) {
    const inside = props.filter((p) => p.in === c.id);
    for (const p of inside) props.splice(props.indexOf(p), 1);
    props.splice(props.indexOf(c) + 1, 0, ...inside);
  }
  for (const p of props) { delete p.seats; if (SEATS[p.kind]?.full && (sitters.get(p.id)?.size ?? 0) > SEATS[p.kind].slots.length) p.seats = SEATS[p.kind].full.length; }
  // 書包是揹的：一開始就在人手上、或只被撿起來（沒有送人、丟出去、舉起）的書包，改成揹在那個人的背上，不畫成手上拿著
  for (const p of [...props]) {
    if (!WEARABLE[p.kind]) continue;
    const uses = actions.filter((a) => a.prop === p.id);
    const pickers = new Set(uses.filter((a) => a.do === 'pickup').map((a) => a.who));
    const owner = p.holder ?? (pickers.size === 1 ? [...pickers][0] : null);
    const me = chars.find((c) => c.id === owner);
    if (!me || me.kind !== 'person' || uses.some((a) => a.do !== 'pickup' || a.who !== owner)) continue;
    if (!(me.wear ?? []).some((w) => w.kind === p.kind)) (me.wear ??= []).push({ kind: p.kind, color: p.color ?? WEARABLE[p.kind] });
    props.splice(props.indexOf(p), 1);
    for (const a of uses) actions.splice(actions.indexOf(a), 1);
  }

  // ---- 鏡頭 ----
  let camera = (Array.isArray(r.camera) ? r.camera : [])
    .map((c) => ({ t: Math.min(duration - 0.5, Math.max(0, num(c?.t, 0))), shot: pickKey(c?.shot, SHOTS, 'wide'), on: charRef(c?.on) }))
    .filter((c) => c.shot === 'wide' || c.on)
    .sort((a, b) => a.t - b.t);
  if (!camera.length || camera[0].t > 0) camera.unshift({ t: 0, shot: 'wide', on: null });
  camera = hoopsCamera(camera, chars, props, actions, duration);

  // ---- 字幕與特效 ----
  const captions = (Array.isArray(r.captions) ? r.captions : []).slice(0, 8)
    .map((c) => ({ t: Math.min(duration - 0.3, Math.max(0, num(c?.t, 0))), dur: Math.max(0.8, num(c?.dur, 2.2)), text: str(c?.text, 24), pos: ['top', 'bottom', 'center'].includes(c?.pos) ? c.pos : 'top' }))
    .filter((c) => c.text);
  // 灌籃的人跳在畫面中間：置中的字幕移到下面，不擋住
  for (const c of captions) if (c.pos === 'center' && actions.some((a) => a.do === 'shoot' && a.dunk && a.t < c.t + c.dur && a.t + a.dur > c.t)) c.pos = 'bottom';
  const effects = (Array.isArray(r.effects) ? r.effects : []).slice(0, 30)
    .map((e) => ({ t: Math.min(duration - 0.2, Math.max(0, num(e?.t, 0))), kind: pickKey(e?.kind, EFFECTS, null), at: charRef(e?.at) ?? (e?.at != null && e.at !== '' && Number.isFinite(Number(e.at)) ? Number(e.at) : null) }))
    .filter((e) => e.kind);

  for (const a of actions) if (!written.has(a) || a.do === 'tow') a.gen = true;
  return {
    script: { title: str(r.title, 30) || '我的動畫', duration, mood, ...(str(r.music).toLowerCase() === 'none' ? { music: 'none' } : {}), ...(str(r.ambience).toLowerCase() === 'none' ? { ambience: 'none' } : {}), scene, time, weather, characters: chars, props, actions, camera, captions, effects },
    notes,
  };
}

/**
 * 兩個人一起玩的：推鞦韆（對方沒寫 swing 就幫他加上）、蹺蹺板（target 填一起玩的人，對方沒寫 seesaw 就幫他加上）。
 * 對方那段時間有別的事要做就不加。「推」的對象是鞦韆或正在盪鞦韆的人，也是推鞦韆
 */
function playTogether(raw, chars, props, charRef, propOf) {
  const out = raw.map((a) => ({ ...a })), QUIET = new Set(['talk', 'laugh', 'cheer', 'wave', 'look', 'idle', 'think']);
  const actOf = (a) => { const d = str(a?.do, 20).toLowerCase(); return ACTIONS[d] ? d : ACTION_ALIASES[d] ?? d; };
  const t0 = (a) => num(a?.t, 0), t1 = (a) => t0(a) + Math.max(0.3, num(a?.dur, ACTIONS[actOf(a)]?.[1] ?? 1)), over = (a, b) => t0(a) < t1(b) && t0(b) < t1(a);
  const free = (id, a) => rideable(chars.find((c) => c.id === id)) && !out.some((b) => charRef(b.who) === id && over(a, b) && !QUIET.has(actOf(b)));
  for (const a of [...out]) {
    const who = charRef(a.who), pal = [a.target, a.to].flat().map(charRef).find((v) => v && v !== who) ?? null;
    if (!who) continue;
    let act = actOf(a);
    const swings = (id) => out.some((b) => actOf(b) === 'swing' && charRef(b.who) !== who && (!id || charRef(b.who) === id) && over(a, b));
    if (act === 'push') {
      const kind = props.find((p) => p.id === str(a.prop, 20))?.kind ?? propOf(a.prop);
      if (/鞦韆|秋千|秋韆|swing/i.test(str(a.do, 20)) || kind === 'swing' || (!kind && pal && swings(pal))) act = a.do = 'pushswing';
    }
    if (act === 'pushswing' && !swings(pal)) {
      const id = pal ? (free(pal, a) ? pal : null) : chars.find((c) => c.id !== who && c.x >= 0 && c.x <= 100 && free(c.id, a))?.id;
      if (id) { out.push({ t: t0(a), who: id, do: 'swing', dur: t1(a) - t0(a), ...(a.prop ? { prop: a.prop } : {}) }); a.target = id; }
    }
    if (act === 'seesaw' && pal && free(pal, a)) out.push({ t: t0(a), who: pal, do: 'seesaw', dur: t1(a) - t0(a), ...(a.prop ? { prop: a.prop } : {}) });
  }
  return out;
}
/** 坐得上鞦韆、溜滑梯的角色：人、貓、狗和小動物（馬、恐龍這類大型動物太大了） */
const rideable = (c) => !!c && (c.kind === 'person' || (c.critter ? CRITTERS[c.critter].h < 130 : !c.species || ['rabbit', 'bear', 'panda', 'monkey', 'fox', 'pig', 'penguin'].includes(c.species)));
/** 新的鞦韆、溜滑梯放哪裡（0～100）：離要玩的人近，不和別的大型道具、站著的人疊在一起 */
function rideSpot(kind, from, props, others) {
  const h = RIDE_HALF[kind];
  let x = from, best = -Infinity;
  for (let c = h + 2; c <= 98 - h; c += 2) {
    let v = -Math.abs(c - from) * 0.25;
    for (const p of props) if (isBigProp(p.kind)) v += Math.min(0, Math.abs(p.x - c) - h - (RIDE_HALF[p.kind] ?? (p.kind === 'sofa' || p.kind === 'beachmat' ? 16 : 9))) * 3;
    for (const o of others) if (o >= 0 && o <= 100) v += Math.min(0, Math.abs(o - c) - h);
    if (v > best) { best = v; x = c; }
  }
  return x;
}

/** 會吼的猛獸：暴龍類恐龍（含迅猛龍）、龍、老虎、熊 */
const ROARERS = new Set(['t-rex', 'dragon', 'tiger']);
const isRoarer = (c) => c.kind !== 'person' && (ROARERS.has(c.critter) || c.species === 'bear');
const MOVING = new Set(['walk', 'run', 'sneak', 'chase', 'flee']);
/**
 * 猛獸從畫面外登場追人（「突然吼的一聲，暴龍出現，大家被追著跑」）：
 * 1. 聲音先到：登場前沒寫吼叫，就在開始走進來前 1.2 秒自動吼一聲（還在畫面外，只聽得到）
 * 2. 慢慢接近：從畫面外追進來至少花 2.6 秒（後面還有動作就最多到下個動作之前）
 * 3. 人同時開始跑：被追的人原本比猛獸露面晚很多才逃跑時，提前到猛獸露面後 0.3 秒（前面有別的動作就等它做完），
 *    逃跑的結束時間不變。中間還有其他移動的動作就不提前
 */
function paceEntrances(chars, actions, duration) {
  for (const c of chars) {
    if (!(c.x < 0 || c.x > 100) || c.kind === 'person') continue;
    const mine = () => actions.filter((a) => a.who === c.id).sort((a, b) => a.t - b.t);
    const e = mine().find((a) => MOVING.has(a.do));
    if (!e) continue;
    const hunts = mine().some((a) => a.do === 'chase');
    if (!hunts) continue;
    const next = mine().find((a) => a.t > e.t + 0.05);
    if (['chase', 'run', 'walk'].includes(e.do) && e.dur < 2.6) e.dur = Math.max(e.dur, Math.min(2.6, (next?.t ?? duration) - e.t, duration - e.t));
    if (isRoarer(c) && !mine().some((a) => a.roar && a.t >= e.t - 3 && a.t <= e.t + 0.5)) {
      const t = Math.max(0, e.t - 1.2);
      if (e.t - t >= 0.4) actions.push({ t, who: c.id, do: 'angry', dur: e.t - t, roar: true });
    }
    const seen = e.t + e.dur * 0.35, react = seen + 0.3;
    for (const f of actions.filter((a) => a.do === 'flee' && a.who !== c.id && a.t > react + 0.5 && a.t < e.t + e.dur + 4)) {
      const theirs = actions.filter((a) => a.who === f.who && a !== f);
      if (theirs.some((a) => MOVING.has(a.do) && a.t + a.dur > react && a.t < f.t)) continue;
      let t = react;
      for (const a of theirs) if (a.t <= t + 0.05 && a.t + a.dur > t) t = a.t + a.dur;
      if (t >= f.t - 0.3) continue;
      // 提前之後和其他（不移動的）動作重疊的，那些動作移到逃跑之後就不做了：直接拿掉
      for (const a of theirs) if (a.t >= t && a.t < f.t && a.do !== 'talk') actions.splice(actions.indexOf(a), 1);
      f.dur = f.t + f.dur - t; f.t = t;
    }
  }
}

/** 給 AI 看的詞彙表（伺服器端的提示詞也有一份，兩邊要一致） */
export function vocabularyText() {
  const list = (o) => Object.entries(o).map(([k, v]) => `${k}（${Array.isArray(v) ? v[0] : v}）`).join('、');
  return [
    `scene：${list(SCENES)}`, `time：${list(TIMES)}`, `weather：${list(WEATHERS)}`, `mood：${list(MOODS)}`,
    `characters.kind：${list(KINDS)}`, `actions.do：${list(Object.fromEntries(Object.entries(ACTIONS).filter(([k]) => k !== 'tow')))}`, `props.kind：${list(PROPS)}`,
    `effects.kind：${list(EFFECTS)}`, `camera.shot：${list(SHOTS)}`,
  ].join('\n');
}

/** 一條香蕉船最多坐幾個人 */
export const BANANA_MAX = 5;
/**
 * 香蕉船：時間重疊的人坐同一條船（最多 BANANA_MAX 人，多的再開一條）。
 * 同一條船的人一起上船、一起下船（開始時間、長度對齊），boat 是船的 id（誰坐哪個位子由 compile.js 依上船時的位置決定）；
 * 有人寫了 to，整條船就開到那裡
 */
function bananaGroups(list, T, D) {
  const groups = [];
  for (const a of list) {
    const g = groups.find((g) => g.list.length < BANANA_MAX && !g.list.some((b) => b.who === a.who) && T(a) < g.t1 - 0.5 && T(a) + D(a) > g.t0 + 0.5);
    if (g) { g.list.push(a); g.t0 = Math.min(g.t0, T(a)); g.t1 = Math.max(g.t1, T(a) + D(a)); } else groups.push({ list: [a], t0: T(a), t1: T(a) + D(a) });
  }
  return groups;
}
/** 船長的 id */
export const isBoatman = (id) => /^boatman\d+$/.test(String(id ?? ''));
/**
 * 每條香蕉船加一位船長：先拿掉舊的船長與開船動作（再整理一次同一份劇本時不會越加越多），
 * 照香蕉船的分組（和 bananaBoats 一樣的規則）每組加一位，站在畫面外，開船的動作在 bananaBoats 對齊時間
 */
function withBoatmen(chars, acts) {
  chars = chars.filter((c) => !isBoatman(c?.id));
  acts = acts.filter((a) => str(a?.do, 20).toLowerCase() !== 'tow' && !isBoatman(a?.who));
  const banana = (a) => { const d = str(a?.do, 20).toLowerCase(); return (ACTIONS[d] ? d : ACTION_ALIASES[d]) === 'bananaboat'; };
  const groups = bananaGroups(acts.filter(banana).sort((a, b) => num(a?.t, 0) - num(b?.t, 0)), (a) => num(a?.t, 0), (a) => num(a?.dur, ACTIONS.bananaboat[1]));
  const room = Math.max(0, LIMITS.maxChars - chars.length);
  groups.slice(0, room).forEach((g, i) => {
    const id = `boatman${i + 1}`;
    chars = [...chars, { id, name: '船長', kind: 'person', voice: 'man', x: -10, look: { gender: 'male', age: 'adult', outfit: 'outdoor', main: '#f7f9fc', hair: 'short', accessories: ['cap', 'sunglasses'] } }];
    acts = [...acts, { t: g.t0, who: id, do: 'tow', dur: g.t1 - g.t0 }];
  });
  return { rawChars: chars, rawActions: acts };
}
function bananaBoats(actions) {
  const groups = bananaGroups(actions.filter((a) => a.do === 'bananaboat'), (a) => a.t, (a) => a.dur);
  // 船長：第幾位船長開第幾條船；沒有船可開的船長不出場
  const tows = actions.filter((a) => a.do === 'tow').sort((a, b) => a.who.localeCompare(b.who, 'en', { numeric: true }));
  tows.forEach((a, i) => {
    const g = groups[i];
    if (!g) { actions.splice(actions.indexOf(a), 1); return; }
    a.t = g.t0; a.dur = Math.round((g.t1 - g.t0) * 100) / 100; a.boat = `banana${i + 1}`;
  });
  groups.forEach((g, i) => {
    const to = g.list.find((a) => a.to !== undefined && a.to !== null)?.to;
    g.list.forEach((a) => {
      a.t = g.t0; a.dur = Math.round((g.t1 - g.t0) * 100) / 100; a.boat = `banana${i + 1}`;
      if (to === undefined) delete a.to; else a.to = to;
    });
  });
}
