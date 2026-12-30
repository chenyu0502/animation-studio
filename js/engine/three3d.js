// 3D 動畫風的人物與動物：three.js 把有骨架的 3D 角色（Quaternius「Ultimate Animated Character Pack」與
// 「Ultimate Animated Animals」，CC0，vendor/quaternius/License.txt）畫在一張 WebGL 畫布上，再貼回 2D 畫面的角色層。
// 背景、道具、特效、字幕仍是 2D。模型依劇本用到的角色才下載（每個約 0.2～0.6 MB）。
// 每一格都用「目前動作 + 動作開始後經過的秒數」直接設定動畫時間（不累加），所以同一個時間點畫出來永遠一樣，匯出影片也一致。
import { RIDES, makeDome, makeSandbox, makeSeesaw, makeSlide, makeSpringer, makeSwing, ropeLine, setSandbox, setSwing } from './rides.js';
import { PERSON_M, propM, propM3d } from './propsize.js';
import { CHAR_SCALE, EZ, GROUND, SHOT_REL, passArms, shootArms, clamp, lerp, supLift, supPull, PEDAL_STROKE } from './core.js';
export { supLift, PEDAL_STROKE };
import { SEA_K, SEA_Y } from './compile.js';
import { SEAT_H, SIZES, sizeK } from './script.js';
import { print3d } from './print.js';
import { FABRICS, FULL_HELMET, HEADWEAR, OUTFIT_HIDE, OUTFIT_SLOTS, accessoriesOf, extrasOf, hairPlan, lookModel, normalizeLook, skirtOf } from './looks.js';
import { dressHead, shapeBody } from './hair3d.js';
import { CREATURES, clipKey, creatureChoices, lenCap } from './creatures3d.js';
import { CRITTERS } from './critters.js';
import { BEASTS, beastOf, makeBeast } from './cinema/beasts3d.js';
import { makeCat } from './cinema/cat3d.js';
import { SPECIES } from './species.js';
import { PROPS3D, heldProp } from './cinema/props3d.js';
import { makeToy3d, turnPage } from './cinema/toys3d.js';
import { BALLS3D, BALL_DY, BALL_R, DISC_DY, DISC_R, DISC_TILT, makeBall3d } from './cinema/balls3d.js';
import { EXTRA_PROPS } from './fluent.js';
import { makeBeachMat, makeSandcastle, makeSnowman, setSandcastle } from './cinema/world.js';
import { SNOWMAN_K, partK } from './things.js';

const BASE = new URL('../../vendor/quaternius/', import.meta.url).href;
/** 3D 人物（大小 = 1）的身高；2D 人物是 270，頭比較大 */
const PERSON_H = 200;

// ---------------------------------------------------------------- 人物：依名字找職業，依配音分男女老少
const FEMALE = ['girl', 'woman', 'old-woman'], OLD = ['old-man', 'old-woman'];
/** [名字關鍵字, 男性模型, 女性模型, 老年男性, 老年女性]：名字寫「醫生」「廚師」「海盜」…就穿對應的衣服 */
const ROLES = [
  [/醫生|醫師|護士|護理|doctor|nurse/i, 'doctor_male_young', 'doctor_female_young', 'doctor_male_old', 'doctor_female_old'],
  [/廚師|主廚|麵包師|chef|cook|baker/i, 'chef_male', 'chef_female'],
  [/工人|建築|水電|修理|農夫|園丁|worker|builder|farmer|gardener/i, 'worker_male', 'worker_female'],
  [/老闆|經理|上班|老師|校長|總統|市長|業務|記者|boss|manager|teacher|office|president|mayor/i, 'suit_male', 'suit_female'],
  [/牛仔|cowboy|cowgirl/i, 'cowboy_male', 'cowboy_female'],
  [/海盜|船長|pirate|captain/i, 'pirate_male', 'pirate_female'],
  [/忍者|ninja/i, 'ninja_male', 'ninja_female'],
  [/女巫|witch/i, 'witch', 'witch'],
  [/巫師|魔法|法師|wizard|magician|mage/i, 'wizard', 'witch'],
  [/騎士|knight/i, 'knight_golden_male', 'knight_golden_female'],
  [/士兵|軍人|警察|警衛|soldier|police|guard/i, 'soldier_male', 'soldier_female'],
  [/維京|viking/i, 'viking_male', 'viking_female'],
  [/殭屍|喪屍|zombie/i, 'zombie_male', 'zombie_female'],
  [/精靈|elf/i, 'elf', 'elf'],
  [/和服|武士|藝妓|kimono|samurai/i, 'kimono_male', 'kimono_female'],
];
const CASUAL = { m: ['casual_male', 'casual2_male', 'casual3_male'], f: ['casual_female', 'casual2_female', 'casual3_female'] };
const ELDER = { m: ['oldclassy_male', 'doctor_male_old'], f: ['oldclassy_female', 'doctor_female_old'] };

/** 蔬果模型原本顏色很深（蘋果像咖啡豆）：依材質名稱換成鮮豔的蔬果色。只換整顆的蔬果，牛排、香腸這些照原本的顏色。有換回傳 true */
const PRODUCE = new Set(['apple', 'apple_green', 'orange', 'tomato', 'lettuce_whole', 'pumpkin', 'carrot', 'eggplant', 'pepper_red', 'pepper_green', 'broccoli'].map((n) => 'food/' + n));
const PRODUCE_COL = { DarkRed: '#d8342c', Orange: '#f08a2c', PaleGreen: '#8cc84b', LightGreen: '#6fbf3f', Green: '#4fa53a', DarkGreen: '#3f8a3a', DarkBrown: '#7a5232', Brown: '#7a5232', Purple: '#6d45b0' };
export const brightFood = (file, m) => PRODUCE.has(file) && !!PRODUCE_COL[m.name] && !!m.color.set(PRODUCE_COL[m.name]);

// 王室：模型包沒有王室服裝（原本拿騎士盔甲代替，會戴著頭盔），改成自動套一套外觀：
// 國王、王子穿王袍（長袍＋披風），公主、皇后、女王穿蓬蓬長裙，都戴皇冠
const ROYAL = /國王|王子|公主|皇后|女王|王妃|皇帝|king|prince|princess|queen|emperor/i;
const autoLooks = new Map();
/** 劇本沒有設定外觀、名字是王室的人物 → 自動外觀（同一個角色固定同一份）；其他回傳 null */
export function autoLook(ch) {
  if (ch.look) return ch.look;
  if (ch.kind !== 'person' || !ROYAL.test(ch.name ?? '')) return null;
  const f = FEMALE.includes(ch.voice), old = OLD.includes(ch.voice), key = `${ch.name}|${ch.voice}`;
  // 皇后、女王盤髮穿紫色禮服，公主金色長髮穿粉紅禮服；王子穿藍色王袍，國王穿紅色
  const queen = /皇后|女王|王妃|queen/i.test(ch.name), prince = /王子|prince/i.test(ch.name);
  if (!autoLooks.has(key)) autoLooks.set(key, normalizeLook({
    gender: f ? 'female' : 'male', age: old ? 'elder' : 'adult', outfit: f ? 'gown' : 'royal',
    hair: f ? (queen || old ? 'bun' : 'long') : 'short', hairColor: old ? undefined : f ? (queen ? '#3a2a24' : '#d9a441') : '#3a2a24',
    ...(f && queen ? { main: '#7a4fb0', second: '#e8dcf4' } : {}), ...(!f && prince ? { main: '#2f4f9a', second: '#f2f0ea' } : {}),
    accessories: ['crown'],
  }));
  return autoLooks.get(key);
}

function personChoices(ch) {
  const look = autoLook(ch);
  if (look) return [lookModel(look)]; // 角色建立的演員、王室：照外觀的服裝與髮型
  const f = FEMALE.includes(ch.voice), old = OLD.includes(ch.voice);
  const role = ROLES.find(([re]) => re.test(ch.name ?? ''));
  if (role) {
    const [, m, w, mo, wo] = role;
    return [old ? (f ? wo ?? w : mo ?? m) : f ? w : m];
  }
  if (old) return f ? ELDER.f : ELDER.m;
  return f ? CASUAL.f : CASUAL.m;
}

// ---------------------------------------------------------------- 動物：依劇本寫的種類（breed 保留原文）挑模型
/** 模型 → 畫面上的身高（大小 = 1 時，像素）、步伐倍數 */
export const ANIMALS = {
  shibainu: { h: 120, stride: 0.55 }, husky: { h: 140, stride: 0.6 }, wolf: { h: 150, stride: 0.6 }, fox: { h: 110, stride: 0.55 },
  deer: { h: 230, stride: 0.55 }, stag: { h: 280, stride: 0.55 }, horse: { h: 245, stride: 0.5 }, horse_white: { h: 245, stride: 0.5 },
  donkey: { h: 220, stride: 0.5 }, alpaca: { h: 250, stride: 0.5 }, cow: { h: 220, stride: 0.45 }, bull: { h: 230, stride: 0.45 },
};
// 全身動物、怪物的 3D 模型（恐龍、魚…）在 creatures3d.js；身高、步伐一起放進 ANIMALS
for (const [k, c] of Object.entries(CREATURES)) ANIMALS[k] = { h: c.h, stride: c.stride ?? 1 };
function animalChoices(ch, standIn) {
  const b = `${ch.breed ?? ''} ${ch.name ?? ''}`.toLowerCase();
  const light = /白|white/.test(b) || ['#f4f4f4', '#f2f2f2', '#ffffff'].includes(String(ch.color).toLowerCase());
  if (ch.critter) return creatureChoices(ch);
  if (ch.species) {
    const cr = creatureChoices(ch);
    if (cr.length) return cr;
    if (ch.species === 'cow') return /公牛|bull|ox/.test(b) ? ['bull'] : ['cow'];
    if (ch.species === 'buffalo') return ['bull'];
    if (ch.species === 'horse') return /驢|donkey/.test(b) ? ['donkey'] : light ? ['horse_white', 'horse'] : ['horse', 'horse_white'];
    if (ch.species === 'moose') return /麋鹿|馴鹿|moose|reindeer|stag|elk/.test(b) ? ['stag', 'deer'] : ['deer', 'stag'];
    if (ch.species === 'goat') return /羊駝|草泥馬|alpaca|llama/.test(b) ? ['alpaca'] : [];
    return [];
  }
  if (ch.kind === 'cat') return /狐|fox/.test(b) ? ['fox'] : standIn ? ['cat'] : [];
  if (ch.kind === 'dog') return /巴哥|哈巴狗|pug/.test(b) ? ['pug'] : /狼|wolf/.test(b) ? ['wolf'] : /哈士奇|husky|雪橇/.test(b) ? ['husky'] : /狐|fox/.test(b) ? ['fox'] : ['shibainu', 'husky'];
  return [];
}

/** 整個卡司一起分配模型：同一個候選清單裡依出場順序輪流，避免兩個人長得一樣。結果依卡司記住 */
const casting = new Map();
/** standIn：3D 電影風用。貓沒有現成模型，標成 cat，由 engine/cinema/cat3d.js 用程式組一隻 3D 貓 */
export function assign(cast, standIn = false) {
  const sig = (standIn ? 'S|' : '') + cast.map((c) => `${c.id}:${c.kind}:${c.species ?? ''}:${c.breed ?? ''}:${c.voice}:${c.name}:${c.look ? JSON.stringify(c.look) : ''}:${c.wear ? JSON.stringify(c.wear) : ''}`).join('|');
  if (casting.has(sig)) return casting.get(sig);
  const out = new Map(), used = new Map();
  let n = 0;
  for (const ch of cast) {
    const list = ch.kind === 'person' ? personChoices(ch) : animalChoices(ch, standIn);
    if (!list.length) continue;
    const pick = list.find((m) => !used.has(m)) ?? list[(used.get(list[0]) ?? 0) % list.length];
    used.set(pick, (used.get(pick) ?? 0) + 1);
    if (pick === 'cat') { out.set(ch.id, { cat: true, animal: true, model: 'cat', fur: ch.color ?? '#f0a040', order: out.size + 1 }); continue; }
    out.set(ch.id, { file: (ch.kind === 'person' ? 'people/' : CREATURES[pick] ? CREATURES[pick].dir + '/' : 'animals/') + pick, animal: ch.kind !== 'person', model: pick, order: ch.kind === 'person' ? n++ : 0, look: autoLook(ch), lookKey: (autoLook(ch) ? JSON.stringify(autoLook(ch)) : '') + (ch.wear ? JSON.stringify(ch.wear) : ''), wear: ch.wear ?? null });
  }
  casting.set(sig, out);
  return out;
}

// ---------------------------------------------------------------- 動作 → 動畫片段
/**
 * clip：片段名稱（陣列表示依序找第一個有的）。loop：循環；hold：播完停在最後一格；still：固定停在某個比例的位置；
 * stride：走路、跑步每一步的距離（身高的倍數），用移動距離決定步伐，腳才不會滑；fit：整段壓進動作時間裡；
 * nod、tilt、wave、spin、dance：程式補上的頭部、手臂與轉身動作。
 * settle：播完後慢慢接回待機（fit 的片段預設會接回，hop 的除外），不會定格在最後一格。
 * blend：換進、換出這個動作的交叉淡入秒數（預設 BLEND），坐下、起身、躺下、倒地比較慢。
 */
export const PEOPLE_CLIPS = {
  // 有 _Loop、Consume 這類名稱的是 Universal Animation Library 轉過來的（步距照腳的前後距離和原本的 Walk、Run 換算）
  idle: { clip: 'Idle_Loop', loop: true },
  walk: { clip: 'Walk_Loop', loop: true, stride: 0.58 },
  sneak: { clip: 'Crouch_Fwd_Loop', loop: true, stride: 0.58 },
  run: { clip: 'Jog_Fwd_Loop', loop: true, stride: 1.47 },
  chase: { clip: 'Sprint_Loop', loop: true, stride: 1.4 },
  flee: { clip: 'Sprint_Loop', loop: true, stride: 1.4 },
  jump: { clip: 'Jump', fit: true },
  // 揮手：Modular Men 的 Wave（舉左手），歡呼：KayKit 的 Cheer（雙手舉高、跳），都轉到這副骨架（anims_ual3.glb）
  wave: { clip: 'Wave', loop: true },
  'seat:wave': { clip: 'Wave', loop: true, mask: 'armL' }, // 坐著揮手：只取左手臂那幾根骨頭，疊在坐姿上
  board: { clip: 'Idle', loop: true }, // 上車：在車門前站好
  cheer: { clip: 'Cheer', loop: true },
  dance: { clip: 'Dance_Loop', loop: true },
  talk: { clip: 'Idle_Talking_Loop', loop: true },
  laugh: { clip: 'Idle_Talking_Loop', loop: true, nod: true },
  cry: { clip: 'Defeat', loop: true },
  angry: { clip: 'Idle_No_Loop', loop: true },
  surprised: { clip: 'Hit_Chest', hold: true, settle: true },
  think: { clip: 'Idle_FoldArms_Loop', loop: true, tilt: true },
  shrug: { clip: 'Idle', loop: true, shrug: true },
  photo: { clip: 'Idle', loop: true, camera: true },
  // 日常動作：UAL 1、2 代轉到這副骨架（people/anims_daily.glb）
  water: { clip: 'Farm_Watering', loop: true },
  plant: { clip: 'Farm_PlantSeed', loop: true },
  harvest: { clip: 'Farm_Harvest', loop: true },
  phone: { clip: 'Idle_TalkingPhone_Loop', loop: true },
  push: { clip: 'Push_Loop', loop: true },
  // 看報紙：站著（或坐著）待機，雙手照 2D 的角度拿在胸前（catchArms），低頭看
  read: { clip: 'Idle_Loop', loop: true, read: true },
  // 玩呼拉圈：站著待機，雙手照 2D 舉高（catchArms），骨盆前後扭、上身反方向擺，腰上一個 3D 呼拉圈繞著轉（hulaHoop）
  hula: { clip: 'Idle_Loop', loop: true, hula: true },
  point: { clip: 'Shoot_OneHanded', hold: true },
  // 坐下、躺下：KayKit 的坐下＋坐著（Sit_Chair，坐在椅子上；沒有座位時坐在地上 Sit_Floor）、躺下＋躺著（Lie）
  sit: { clip: 'Sit_Chair', hold: true, blend: 0.45 },
  'sit:floor': { clip: 'Sit_Floor', hold: true, blend: 0.45 },
  sleep: { clip: 'Lie', hold: true, blend: 0.45 },
  fall: { clip: 'Death01', hold: true, blend: 0.45 },
  spin: { clip: 'Idle', loop: true, spin: true },
  throw: { clip: 'OverhandThrow', fit: true },
  kick: { clip: 'Idle', loop: true, kick: true },
  dribble: { clip: 'Walk', loop: true, stride: 0.75 }, // 運球：腳步照走路，拍球的手用程式擺（applyPose 的 st.dribble）
  'throw:pass': { clip: 'Idle_Loop', loop: true, passArms: true }, // 籃球胸前傳球：站姿，雙手用程式收到胸前再往前推（core.js 的 passArms）
  'dribble:cross': { clip: 'Crouch_Fwd_Loop', loop: true, stride: 0.58, mixIdle: 0.4 }, // 運球過人換手：壓低身體往前跨（蹲著走和站姿混合，不會整個蹲到底）
  guard: { clip: 'Crouch_Idle_Loop', loop: true, guard: true, mixIdle: 0.5 }, // 防守：蹲姿和待機各半（半蹲、重心壓低），雙手用程式往兩邊張開（applyPose 的 st.guard）
  jetski: { clip: 'SitDown', hold: true, ride: true },
  kayak: { clip: 'SitDown', hold: true, ride: true, paddle: true }, // 划獨木舟：坐在船艙裡腿伸直（pose.floor），雙手左右輪流划槳（applyPose） // 騎水上摩托車：坐姿，骨盆對準座位，雙手往前握把手（applyPose）
  // 盪鞦韆：坐在座墊上，雙手握兩邊的繩子，小腿跟著擺動一伸一收；溜滑梯：腿伸直坐著；爬梯子：手腳左右輪流（applyPose 的 playPose）
  swing: { clip: 'SitDown', hold: true },
  slide: { clip: 'SitDown', hold: true },
  climb: { clip: 'Idle', loop: true },
  // 蹺蹺板：坐著握把手，低的時候膝蓋彎、高的時候腿垂下來；推鞦韆：站著，雙手照 2D 往前推（catchArms）
  seesaw: { clip: 'SitDown', hold: true },
  springer: { clip: 'SitDown', hold: true },
  dome: { clip: 'SitDown', hold: true },
  sandbox: { clip: 'SitDown', hold: true },
  pushswing: { clip: 'Idle', loop: true },
  pedalboat: { clip: 'SitDown', hold: true, ride: true, pedal: true }, // 騎腳踏船：坐著，兩腳輪流踩踏板（applyPose）
  tow: { clip: 'SitDown', hold: true, ride: true }, // 開快艇（香蕉船的船長）：坐在駕駛座，雙手往前握方向盤
  bananaboat: { clip: 'SitDown', hold: true, ride: true }, // 坐香蕉船：跨坐，骨盆對準座位，雙手往前抓把手（applyPose 和水上摩托車一樣）
  sup: { clip: 'Idle', loop: true, sup: true }, // 立槳：站在板子上，一手在上握握把、一手在下握桿子，往後划（applyPose）
  surf: { clip: 'Idle', loop: true, surf: true }, // 衝浪：兩腳張開、膝蓋彎，雙手前後張開（applyPose）
  flykite: { clip: 'Idle', loop: true }, // 放風箏：前手往風箏的方向舉高拉線（applyPose 的 st.kite）
  volley: { clip: 'Idle', loop: true, shoot: true }, // 打排球：雙手用程式往上推（和投籃一樣）
  block: { clip: 'Jump', fit: true, apex: 0.42, apexAt: 0.62, idleArms: true }, // 蓋火鍋：起跳後 0.62 秒（compile.js 的 BLK.lead）在最高點拍到球
  getopen: { clip: 'Idle', loop: true }, // 無球跑位：站穩，前手舉高要球（準備搶籃板時雙手舉在肩膀兩側），手照 2D（catchArms）
  winded: { clip: 'Crouch_Idle_Loop', loop: true, mixIdle: 0.5 }, // 快攻追不到：彎腰撐膝蓋喘氣，蹲多深、上身前傾照 2D（st.crouch3d），手照 2D（catchArms）
  screen: { clip: 'Idle', loop: true }, // 擋拆：站穩，手照 2D 的角度交叉護在胸前；切完舉手要球（catchArms）
  layupRun: { clip: 'Jog_Fwd_Loop', loop: true, stride: 1.47 }, // 上籃收球跨兩步：跑步的步伐，手照 2D（catchArms）
  dunk: { clip: 'Crouch_Idle_Loop', loop: true, mixIdle: 0.5, dunk: true }, // 灌籃：跳躍片段的手腳太收斂，改用站姿（落地時混蹲姿）加上 2D 的腿和手；身體高度、抓籃框在 dunkBody
  layup: { clip: 'Jump', fit: true, apex: 0.42, apexAt: 0.33, idleArms: true }, // 上籃起跳：跳躍片段的最高點對準出手，手照 2D（catchArms）
  boxout: { clip: 'Crouch_Idle_Loop', loop: true, guard: true, mixIdle: 0.5 }, // 卡位：蹲姿，蹲多深、上身前傾照 2D（st.crouch3d），雙手和防守一樣往兩邊撐開佔位置
  steal: { clip: 'Crouch_Idle_Loop', loop: true, mixIdle: 0.5 }, // 抄截：蹲姿，蹲多深照 2D（st.crouch3d），手照 2D 算好的角度（catchArms）
  rebound: { clip: 'Jump', fit: true, apex: 0.42, apexAt: 0.8, idleArms: true }, // 搶籃板：起跳後 0.8 秒（compile.js 的 REB.lead）在最高點抓到球，手照 2D 算好的角度（catchArms）
  shoot: { clip: 'Jump', fit: true, shoot: true, apex: 0.42, idleArms: true }, // 投籃：跳起來（片段 0.42 秒是最高點，對準出手的 SHOT_REL），手用程式擺成單手投籃
  swim: { clip: 'Idle', loop: true, swim: true }, // 游泳：這套動畫沒有游泳，身體由 swimBody 趴平，手腳用程式划水、打水
  trick: { clip: 'Idle', loop: true }, // 足球花式：腳和上身用程式擺（st.legKick） // 踢：這套動畫沒有踢腿，右腳用程式往後抬再往前踢
  pickup: { clip: 'PickUp', fit: true }, // 撿東西：模型附的彎腰撿地上（UAL 的 PickUp_Table 是從桌面高度拿，套在 Q 版短手上像在摸臉）
  open: { clip: 'Chest_Open', fit: true }, // 打開箱子、禮物：彎腰掀開
  give: { clip: 'Interact', still: 0.4 },
  eat: { clip: 'Consume', loop: true }, // 左手送到嘴邊（拿著的食物跟著舉起來的手，render3d.js、render.js 的 hand）
  hug: { clip: 'Interact', still: 0.4 },
  look: { clip: 'Idle_Loop', loop: true },
  duck: { clip: 'PickUp', still: 0.42 },
  build: { clip: 'PickUp', still: 0.42, build: 0 }, // 堆沙堡：蹲著，兩手輪流拍沙子（applyPose）
  roll: { clip: 'Walk_Carry', loop: true },
  lift: { clip: 'Victory', still: 0.25 },
};
const ANIMAL_CLIPS = {
  idle: { clip: 'Idle', loop: true },
  walk: { clip: 'Walk', loop: true, stride: 1 },
  sneak: { clip: 'Walk', loop: true, stride: 0.8 },
  run: { clip: 'Gallop', loop: true, stride: 2 },
  chase: { clip: 'Gallop', loop: true, stride: 2 },
  flee: { clip: 'Gallop', loop: true, stride: 2 },
  jump: { clip: 'Gallop_Jump', fit: true },
  // 開心：狗、狐狸原地蹦跳；馬、牛這類大動物蹦跳會像暴衝，改成抬頭甩頭
  cheer: { clip: ['Jump_ToIdle', 'Jump_toIdle'], big: 'Idle_2', loop: true },
  laugh: { clip: ['Jump_ToIdle', 'Jump_toIdle'], big: 'Idle_2', loop: true },
  dance: { clip: ['Jump_ToIdle', 'Jump_toIdle'], big: 'Idle_2', loop: true, dance: true },
  talk: { clip: 'Idle', loop: true, nod: true },
  eat: { clip: 'Eating', loop: true },
  angry: { clip: ['Attack', 'Attack_Headbutt'], loop: true },
  surprised: { clip: 'Idle_HitReact1', hold: true },
  cry: { clip: ['Idle_2_HeadLow', 'Idle_Headlow'], loop: true },
  sit: { clip: ['Idle_2_HeadLow', 'Idle_Headlow'], loop: true },
  think: { clip: 'Idle_2', loop: true },
  look: { clip: 'Idle_2', loop: true },
  sleep: { clip: 'Death', hold: true },
  fall: { clip: 'Death', hold: true },
  spin: { clip: 'Idle', loop: true, spin: true },
};
const SKINS = ['#f3c6a5', '#e8b48e', '#f7d4b8', '#d9a07a']; // 膚色（sRGB）
const BLEND = 0.2;
const SETTLE = 0.4; // 只播一次的動作播完後，接回待機的秒數
const LIE = new Set(['sleep', 'fall']);
const LOOK_IN = 0.35; // 轉頭看說話對象的秒數

/**
 * 說話時看著對方：說話的人看劇本的 target（沒寫就看最近的人），其他人看最近的那個說話的人。
 * states：[{ ch, st }]；回傳 id → { dir（對方在左 -1、右 1）, k（轉過去的比例，句子開始、結束時淡入淡出） }
 */
export function lookTargets(states, t) {
  const out = new Map();
  const people = states.filter((s) => s.ch.kind === 'person' && !s.st.gone && !s.st.swim);
  const speakers = people.filter((s) => s.st.talking);
  if (!speakers.length) return out;
  const ramp = (tk) => EZ.io(clamp((t - tk.t0) / LOOK_IN)) * EZ.io(clamp(((tk.t1 ?? Infinity) - t) / LOOK_IN));
  const nearest = (s, pool) => pool.filter((o) => o !== s).sort((a, b) => Math.abs(a.st.x - s.st.x) - Math.abs(b.st.x - s.st.x))[0];
  for (const s of people) {
    const tk = s.st.talking;
    const o = tk ? people.find((p) => p !== s && p.ch.id === tk.target) ?? nearest(s, people) : nearest(s, speakers);
    const k = o ? ramp(tk ?? o.st.talking) : 0;
    if (!o || !k || Math.abs(o.st.x - s.st.x) < 1) continue;
    out.set(s.ch.id, { dir: Math.sign(o.st.x - s.st.x), k });
  }
  return out;
}
/** 每個角色固定的循環相位與播放速度差（依角色 id）：同時站著的人呼吸、晃動才不會整齊劃一 */
const hash01 = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
export function setPhase(inst, id) {
  if (inst.phase != null) return inst;
  inst.phase = hash01(id); inst.rate = 0.95 + 0.1 * hash01(id + '#');
  return inst;
}
const YAW = 1.05; // 側面偏 30 度朝向鏡頭（3/4 側面），看得到臉

let T = null, loading = null, onModel = null;
const isCreature = (file) => CREATURES[file.slice(file.indexOf('/') + 1)]?.dir === file.slice(0, file.indexOf('/'));
const lib = { models: {}, clips: {}, pending: {} };
const pool = new Map(); // 角色 id|模型 → { root, mixer, actions, bones, unit }
let renderer = null, scene = null, camera = null;

/** 載入 three.js 與人物共用的動畫（只在用到 3D 動畫風時才下載）；角色模型之後依劇本再載 */
export function load3d() {
  if (loading) return loading;
  if (typeof document === 'undefined') return (loading = Promise.resolve(false));
  loading = (async () => {
    const THREE = await import('../../vendor/three/three.module.min.js');
    const { GLTFLoader } = await import('../../vendor/three/GLTFLoader.js');
    const { clone } = await import('../../vendor/three/SkeletonUtils.js');
    const loader = new GLTFLoader();
    // 模型附的 17 段，加上 Universal Animation Library 1、2 代轉到這副骨架的 27 段與揮手、歡呼、坐下、躺下（people/anims_ual3.glb，tools/ual-retarget.html?set=people）
    // 日常動作（澆水、播種、採收、講電話、推）另外一個檔：people/anims_daily.glb
    const [anims, ual, daily] = await Promise.all(['anims', 'anims_ual3', 'anims_daily'].map((f) => loader.loadAsync(BASE + 'people/' + f + '.glb')));
    for (const a of [...anims.animations, ...ual.animations, ...daily.animations]) lib.clips[a.name] ??= a;
    // 坐下（KayKit）的兩隻手臂是往外張開的：換成站著（Idle_Loop）的手臂，上臂自然下垂
    const ARM = /^(Shoulder|UpperArm|LowerArm|Fist)[LR]\./, idleArms = lib.clips.Idle_Loop?.tracks.filter((tr) => ARM.test(tr.name)) ?? [];
    for (const n of ['Sit_Chair', 'Sit_Floor']) { const c = lib.clips[n]; if (c && idleArms.length) c.tracks = c.tracks.filter((tr) => !ARM.test(tr.name)).concat(idleArms.map((tr) => tr.clone())); }
    T = { THREE, clone, loader };
    return true;
  })().catch((e) => { console.warn('3D 角色載入失敗', e); return false; });
  return loading;
}
export const ready3d = () => !!T;
/** 已載入的模型場景（3D 道具用） */
export const modelScene = (file) => lib.models[file]?.scene ?? null;
/** 模型的身長÷身高（原始姿勢的外框，橫向取 x、z 較長的一邊）：鏡頭取景時估算大型動物（恐龍）多長；還沒載入時回傳 null */
const aspects = new Map();
export function modelAspect(file) {
  if (aspects.has(file)) return aspects.get(file);
  const sc = modelScene(file);
  if (!sc || !T) return null;
  const s = new T.THREE.Box3().setFromObject(sc).getSize(new T.THREE.Vector3());
  const r = Math.max(s.x, s.z) / Math.max(1e-6, s.y);
  aspects.set(file, r);
  return r;
}
/** 3D 電影風共用：three.js 模組與已載入的模型 */
export const three = () => T;
/** 角色建立的演員要借別的模型的頭髮：那個模型也要載入 */
const donorFile = (file, look) => { const d = look && file?.startsWith('people/') ? hairPlan(look, file.slice(7)).donor : null; return d ? 'people/' + d : null; };
export const modelLoaded = (file, look) => !!lib.models[file] && (!donorFile(file, look) || !!lib.models[donorFile(file, look)]);
/** 模型載入完成時呼叫（畫面重畫用） */
export const onModelLoaded = (fn) => { onModel = fn; };

export function want(file, look) {
  const d = donorFile(file, look);
  if (d && d !== file) return Promise.all([want(file), want(d)]).then((r) => r.every(Boolean));
  if (lib.models[file]) return Promise.resolve(true);
  if (!T) return Promise.resolve(false);
  return (lib.pending[file] ??= T.loader.loadAsync(BASE + file + '.glb').then((g) => {
    const clips = {};
    // 全身動物、怪物（creatures3d.js）：動畫名稱去掉物種前綴；FBX 轉檔帶了 0.4 的金屬感，場景沒有環境反射會變得很暗，改回非金屬（食物模型也一樣）
    const fbx = isCreature(file);
    for (const a of g.animations) clips[fbx ? clipKey(a.name) : a.name] = a;
    // 植物、作物、街道、建築的 FBX 顏色偏暗（漫射色乘了 0.64）：調亮，和 render3d.js 的場景模型一樣
    const dim = /^(nature|crops|streets|buildings)\/|^items\/(?!cake|cookie)/.test(file), seen = new Set();
    if (fbx || dim || /^(food|items)\//.test(file)) g.scene.traverse((o) => { for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial && !seen.has(m)) { seen.add(m); m.metalness = 0; m.roughness = 0.7; if (dim) m.color.multiplyScalar(1.45); else brightFood(file, m); } });
    lib.models[file] = { scene: g.scene, clips: file.startsWith('people/') ? lib.clips : clips };
    onModel?.();
    return true;
  }).catch((e) => { console.warn('3D 模型載入失敗', file, e); return false; }));
}

/**
 * 沒有現成模型的動物（3D 動畫風）：和 3D 電影風一樣，用程式組成的低多邊形 3D 動物（cinema/beasts3d.js）與 3D 貓（cinema/cat3d.js）。
 * 全身動物（小鳥、鴨子、企鵝…）、19 種動物裡沒有 Quaternius 模型的（熊、熊貓、大象…）、貓。回傳 { beast } 或 { cat }，有現成模型或不是動物回傳 null
 */
export function standInFor(ch) {
  if (ch.kind === 'person') return null;
  if (ch.kind === 'cat' && !ch.species && !ch.critter) return { cat: true, animal: true, fur: ch.color ?? '#f0a040' };
  const b = beastOf(ch);
  return b ? { beast: b, animal: true } : null;
}
/** 人 200 ＝ 1.55 公尺：程式組的動物照 3D 電影風的真實身高換算（物種預設大小已經算在 BEASTS 的高度裡，不再乘一次） */
const PX_M = PERSON_H / 1.55;
const standInPx = (ch, a) => (a.cat ? 0.62 * sizeK(ch) : (BEASTS[a.beast].h * sizeK(ch)) / (SIZES[SPECIES[ch.species]?.size] ?? 1)) * PX_M * CHAR_SCALE;

/** 這個角色是否由 3D 畫（模型還沒載入就先開始載，載入前仍畫 2D） */
export function owns3d(ch, cast) {
  if (!T) return false;
  const a = assign(cast ?? [ch]).get(ch.id);
  if (!a) return !!standInFor(ch);
  if (modelLoaded(a.file, a.look)) return true;
  want(a.file, a.look);
  return false;
}
/** 3D 角色在畫面上的身高（世界座標，大小 = 1 時人物 200、動物照 ANIMALS）；沒有 3D 模型（還沒載入）回傳 null。鏡頭對焦用 */
export function height3d(ch, cast) {
  if (!owns3d(ch, cast)) return null;
  const a = assign(cast ?? [ch]).get(ch.id);
  if (!a) return standInPx(ch, standInFor(ch));
  return Math.min(a.animal ? ANIMALS[a.model].h : PERSON_H, a.animal ? lenCap(a.model, sizeK(ch) * CHAR_SCALE) : Infinity) * sizeK(ch) * CHAR_SCALE;
}
/** 3D 動畫風的角色在畫面上的大小 { h 身高, len 身長 }（2D 像素）；不是 3D 角色時回傳 null */
export function size3d(ch, cast) {
  const h = height3d(ch, cast);
  if (h === null) return null;
  const a = assign(cast ?? [ch]).get(ch.id);
  return { h, len: a?.animal && a.file ? h * (CREATURES[a.model]?.len ?? modelAspect(a.file) ?? 1.3) : h * 0.45 };
}
/** 匯出前：等劇本用到的模型都載入 */
export async function prepare3d(cast) {
  if (!(await load3d())) return;
  await Promise.all([...assign(cast).values()].map((a) => want(a.file, a.look)));
}

function setup(w, h) {
  const { THREE } = T;
  if (!renderer) {
    const canvas = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(-300, 600, 800);
    scene.add(sun);
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 6000);
    camera.position.set(0, 0, 3000);
  }
  if (renderer.domElement.width !== w || renderer.domElement.height !== h) renderer.setSize(w, h, false);
}

function instance(ch, a, toon) {
  const key = ch.id + '|' + (a.cat ? 'cat' : a.beast ? 'beast:' + a.beast : a.file) + (a.lookKey ?? '') + (toon ? '|toon' : '');
  if (pool.has(key)) return pool.get(key);
  const inst = setPhase(a.cat ? { ...makeCat(T.THREE, a.fur, a.seed ?? 1), animal: true } : a.beast ? { ...makeBeast(T.THREE, a.beast, a.seed ?? 1), animal: true } : makeInstance(a), ch.id);
  if (toon) toonify(inst.root);
  scene.add(inst.root);
  pool.set(key, inst);
  return inst;
}

/** 依分配結果複製一個角色（模型要先載入）：骨架、動畫混合器、膚色 */
export function makeInstance(a) {
  const { THREE, clone } = T;
  const M = lib.models[a.file];
  const root = clone(M.scene);
  // 拿別的模型當底的服裝：用不到的網格（例如紳士的高帽）先拿掉，身高才不會算進去
  const hide = new Set((a.look && OUTFIT_HIDE[a.look.outfit]) || []);
  if (hide.size) {
    const rm = [];
    root.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && hide.has(o.material?.name)) rm.push(o); });
    for (const o of rm) o.parent.remove(o);
  }
  // 量身高：模型原本的單位換成畫面上的高度
  // 全身動物、怪物是 FBX 轉來的，網格本身的座標放大又轉向，要先算好骨頭矩陣，量到的才是蒙皮後的真正大小
  if (isCreature(a.file)) { root.updateMatrixWorld(true); root.traverse((o) => { if (o.isSkinnedMesh) { o.skeleton.update(); o.boundingBox = null; } }); }
  // 模型朝向不同的（黃蜂朝 +x，其他朝 +z）：整隻先轉正
  const turn = CREATURES[a.model]?.yaw;
  if (turn) { const r = new THREE.Matrix4().makeRotationY(turn); for (const c of root.children) c.applyMatrix4(r); root.updateMatrixWorld(true); root.traverse((o) => { if (o.isSkinnedMesh) { o.skeleton.update(); o.boundingBox = null; } }); }
  const box = new THREE.Box3().setFromObject(root);
  // 會游的模型（魚）原點在身體中間：整隻往上移到最低點對齊原點，離地高度（critters.js 的 lift）才是從肚子算起
  if (CREATURES[a.model]?.swim) { for (const c of root.children) c.position.y -= box.min.y; box.translate(new THREE.Vector3(0, -box.min.y, 0)); }
  const unit = 1 / Math.max(0.01, box.max.y - box.min.y);
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const [name, clip] of Object.entries(M.clips)) { const ac = mixer.clipAction(clip); ac.play(); ac.enabled = false; actions[name] = ac; }
  const bones = {};
  // 原檔的皮膚是深灰色（預留給貼圖），換成膚色；每個人依出場順序略有深淺。哥布林、殭屍本來就是綠色，不換
  const L = a.look, skin = new THREE.Color(L?.skin ?? SKINS[(a.order ?? 0) % SKINS.length]);
  const recolor = L ? lookColors(L) : null;
  root.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    o.frustumCulled = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const fixed = mats.map((mt) => {
      if (recolor?.[mt?.name]) { const c = mt.clone(); const [col, cloth] = recolor[mt.name]; c.color.set(col); if (cloth) { c.roughness = cloth[1]; c.metalness = cloth[2]; } return c; }
      if (mt?.name !== 'Skin' || mt.color.r > 0.03 || mt.color.g > 0.03) return mt;
      const c = mt.clone(); c.color.copy(skin); return c;
    });
    o.material = Array.isArray(o.material) ? fixed : fixed[0];
  });
  if (L) {
    // 忍者男版是整個包住頭的頭套，和騎士頭盔一樣不做頭髮
    const full = FULL_HELMET.has(L.outfit) || a.file.endsWith('/ninja_male');
    const plan = hairPlan(L, a.file.slice(7)), d = plan.donor && lib.models['people/' + plan.donor];
    dressHead(THREE, root, bones, L, full ? 'full' : HEADWEAR.has(L.outfit), plan, d ? d.scene : null);
  }
  let shoes = [];
  if (!a.animal) {
    // 鞋子以待機姿勢對齊地面再綁到腳的骨頭上：模型的預設姿勢兩腳角度不一樣，用它對齊的話，
    // 一播動畫就會一腳陷進地面、一腳鞋頭翹起來
    // （裙子、配件仍在預設姿勢下量，做完鞋子把骨頭還原）
    // 還原要交給混合器做（全部動作關掉再更新一次＝回到預設姿勢）：混合器會記住上次寫進骨頭的值，
    // 自己動手還原的話，之後播到同樣的值它會跳過不寫，骨頭就卡在預設姿勢
    const idle = actions.Idle;
    if (idle) { idle.enabled = true; idle.setEffectiveWeight(1); idle.time = 0; mixer.update(0); }
    shoes = addFeet(THREE, root, bones, box, a.order ?? 0, L?.shoes);
    if (idle) { idle.enabled = false; mixer.update(0); root.updateMatrixWorld(true); }
  }
  const sk = skirtOf(L), ex = L ? extrasOf(L, false) : [];
  // 身上的配件（圍巾、項鍊、背包、手錶、手提包）和服裝配件一起做
  for (const acc of accessoriesOf(L)) if (acc.where === 'body') ex.push([acc.kind, acc.color]);
  // 劇本裡揹的書包（ch.wear）：沒有外觀的角色也揹得上
  for (const w of a.wear ?? []) if (!ex.some((e) => e[0] === w.kind)) ex.push([w.kind, w.color]);
  const skirtShape = sk ? addSkirt(THREE, root, bones, box, sk, L[sk.color], FABRICS[L.fabric]) : null;
  if (ex.length) addExtras(THREE, root, bones, box, ex, skirtShape);
  if (L && L.pattern !== 'none') {
    // 衣服圖案：印在主色的材質上（睡衣連褲子）；被當成皮膚的（泳褲的上身）不印
    const names = Object.keys(recolor).filter((n) => recolor[n][1] && (recolor[n][0] === L.main && OUTFIT_SLOTS[L.outfit]?.[0].includes(n) || L.outfit === 'pajamas' && n === 'Pants'));
    print3d(THREE, root, bones, box.max.y - box.min.y, L, names, sk?.color === 'main' ? skirtShape : null);
  }
  // 裙子跟腿彎的基準用站著待機的姿勢量（預設姿勢兩腿角度不一樣，一腳本來就往前抬）
  let rig = null;
  if (skirtShape && actions.Idle) {
    const idle = actions.Idle;
    idle.enabled = true; idle.setEffectiveWeight(1); idle.time = 0; mixer.update(0); root.updateMatrixWorld(true);
    rig = skirtRig(THREE, skirtShape.mesh, bones.Hips, bones, skirtShape.H);
    idle.enabled = false; mixer.update(0); root.updateMatrixWorld(true);
  }
  return { skirtRig: rig, look: L ?? null, root, mixer, actions, bones, shoes, unit, clips: M.clips, table: CREATURES[a.model]?.table ?? (a.animal ? ANIMAL_CLIPS : PEOPLE_CLIPS), animal: a.animal, spec: ANIMALS[a.model] };
}

/**
 * 2D 畫風用的平塗材質：原本的顏色只分亮、中、暗三階（卡通著色），不反光。
 * 3D 模型在 Q 版小鎮風、手繪繪本風、像素風裡看起來像畫出來的，不會像打光的塑膠玩具。
 */
let toonRamp = null;
function toonify(root) {
  const { THREE } = T;
  if (!toonRamp) {
    toonRamp = new THREE.DataTexture(new Uint8Array([165, 165, 165, 255, 215, 215, 215, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
    toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter; toonRamp.needsUpdate = true;
  }
  const made = new Map();
  const conv = (m) => {
    if (!m) return m;
    // 顏色調亮、飽和一點，接近 2D 畫風的平塗色
    const col = m.color.clone(); col.offsetHSL(0, 0.08, 0.06);
    if (!made.has(m)) made.set(m, new THREE.MeshToonMaterial({ color: col, map: m.map ?? null, gradientMap: toonRamp, transparent: m.transparent, opacity: m.opacity, side: m.side }));
    return made.get(m);
  };
  root.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material); });
}

/** 角色建立的外觀 → 材質名稱：[顏色, 衣服材質]（模型的皮膚、頭髮、眼睛、主色、輔色、點綴） */
function lookColors(L) {
  const out = { Skin: [L.skin], Hair: [L.hairColor] };
  const cloth = FABRICS[L.fabric];
  const [main, second, accent] = OUTFIT_SLOTS[L.outfit] ?? [[], [], []];
  for (const n of main) out[n] = [L.main, cloth];
  for (const n of second) out[n] = [L.second, cloth];
  for (const n of accent) out[n] = [L.accent];
  for (const n of skirtOf(L)?.legs ?? []) out[n] = [L.skin]; // 穿裙子：褲子藏在裙子下面，露出來的部分當成光腿
  if (L.outfit === 'swimsuit' && L.gender !== 'female') out.Shirt = [L.skin]; // 男生泳褲：打赤膊
  return out;
}

/** 頂點 i 主要綁在哪根骨頭上（skin weight 最大的那根） */
function domBone(o, i) {
  const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
  if (!si || !sw) return null;
  let best = 0, bw = -1;
  for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > bw) { bw = sw.getComponent(i, k); best = si.getComponent(i, k); }
  return o.skeleton.bones[best] ?? null;
}
const ARM_BONE = /^(UpperArm|LowerArm|Fist|Hand|Shoulder)/;

/**
 * 女生的裙子：Quaternius 的女版衣服和男版一樣，裙子用程式做一圈上窄下寬的筒（百褶裙的下擺一凸一凹），
 * 腰圍量褲子（或腰帶）的寬度，接在 Hips 骨頭上跟著骨盆動。腿在裙子裡擺動，下擺張開一點才不容易穿出來。
 */
function addSkirt(THREE, root, bones, box, spec, color, fabric) {
  const hips = bones.Hips;
  if (!hips) return;
  root.updateMatrixWorld(true);
  const H = box.max.y - box.min.y, ground = box.min.y;
  // 腰：褲子或腰帶的上緣與寬度（綁定姿勢）
  const waist = new THREE.Box3(), v = new THREE.Vector3(), hp = hips.getWorldPosition(new THREE.Vector3());
  // 手垂在腰的兩側，袖子不算：只量兩腿範圍內的頂點
  root.traverse((o) => {
    if (!o.isSkinnedMesh || Array.isArray(o.material) || !['Pants', 'Belt', 'Black', 'Clothes', 'Main'].includes(o.material?.name)) return;
    for (let i = 0; i < o.geometry.attributes.position.count; i++) { if (ARM_BONE.test(domBone(o, i)?.name ?? '')) continue; o.getVertexPosition(i, v); o.localToWorld(v); if (v.y > ground + H * 0.25 && v.y < ground + H * 0.36 && Math.abs(v.x - hp.x) < H * 0.145) waist.expandByPoint(v); }
  });
  const top = ground + H * 0.35, rx = waist.isEmpty() ? H * 0.13 : (waist.max.x - waist.min.x) / 2 + H * 0.01;
  const rz = waist.isEmpty() ? H * 0.11 : Math.max(rx * 0.6, (waist.max.z - waist.min.z) / 2 + H * 0.01);
  const cz = waist.isEmpty() ? hp.z : (waist.max.z + waist.min.z) / 2;
  const len = (top - ground) * spec.len, n = spec.pleats ? 24 : 16;
  const geo = new THREE.CylinderGeometry(1, spec.flare, 1, n, 8, true);
  if (spec.pleats) { // 百褶：下擺的頂點一凸一凹
    const p = geo.attributes.position;
    // 裙子分成好幾段（坐下時才彎得過去），褶子從腰往下擺越來越深
    for (let i = 0; i < p.count; i++) { const d = 0.5 - p.getY(i), k = 1 + ((Math.round(Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI * 2 / n)) % 2 ? -0.1 : 0.04)) * d; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    geo.computeVertexNormals();
  }
  const mat = new THREE.MeshStandardMaterial({ color, roughness: fabric?.[1] ?? 0.85, metalness: fabric?.[2] ?? 0, flatShading: true, side: THREE.DoubleSide });
  const skirt = new THREE.Mesh(geo, mat);
  skirt.scale.set(rx, len, rz);
  skirt.position.set(hp.x, top - len / 2, cz);
  skirt.castShadow = true; skirt.frustumCulled = false; skirt.name = 'Skirt';
  root.add(skirt);
  hips.attach(skirt);
  return { rx, rz, cz, x: hp.x, top, len, flare: spec.flare, mesh: skirt, H };
}

/**
 * 坐下時裙子蓋在腿上：裙子原本是接在骨盆上的硬筒，大腿抬平往前就從裙子前面穿出來。
 * 在站著待機的姿勢記下每個頂點（骨盆座標）：屬於哪條腿（中線兩邊各分一半，兩膝之間拉成一片）、
 * 沿著腿往下多遠、離腿多遠（左右照舊，前後縮到貼著腿）。坐下時大腿那一段順著大腿鋪到膝蓋，
 * 膝蓋以下的（長裙）從膝蓋直直垂下。腰部只跟骨盆，越往下擺越跟腿。
 * 每一格依大腿抬起的角度決定跟多少：走路擺腿角度小，裙子照舊不動；坐下大腿抬平，裙子整片蓋在大腿上。
 */
export function skirtRig(THREE, skirt, hips, bones, H, skinned = null) {
  const geo = skirt.geometry, pos = geo.attributes.position, n = pos.count, v = new THREE.Vector3(), o = new THREE.Vector3();
  // 頂點在世界座標的位置；素材本身的裙子（寫實人物）是蒙皮網格，要先套上骨頭
  const at = skinned ? (i) => skinned.applyBoneTransform(i, v.fromBufferAttribute(pos, i)).applyMatrix4(skinned.matrixWorld) : (i) => v.fromBufferAttribute(pos, i).applyMatrix4(skirt.matrixWorld);
  let top = -Infinity, bot = Infinity;
  for (let i = 0; i < n; i++) { const y = at(i).y; top = Math.max(top, y); bot = Math.min(bot, y); }
  const len = Math.max(1e-6, top - bot);
  const Hinv = hips.matrixWorld.clone().invert();
  const inHips = (b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(Hinv);
  const legs = [];
  for (const s of ['L', 'R']) {
    const up = bones['UpperLeg' + s], lo = bones['LowerLeg' + s];
    if (!up || !lo) return null;
    const j = inHips(up), k = inHips(lo);
    legs.push({ up, lo, x: up.getWorldPosition(new THREE.Vector3()).x, ky: lo.getWorldPosition(new THREE.Vector3()).y, j, L: k.distanceTo(j), dir: k.clone().sub(j).normalize(),
      upInv: Hinv.clone().multiply(up.matrixWorld).invert(), loInv: Hinv.clone().multiply(lo.matrixWorld).invert() });
  }
  // 骨盆座標裡的左右方向、往下方向（站著時）
  const rot = new THREE.Matrix3().setFromMatrix4(Hinv);
  const side = new THREE.Vector3(1, 0, 0).applyMatrix3(rot).normalize();
  const mid = (legs[0].x + legs[1].x) / 2, gap = Math.max(Math.abs(legs[0].x - legs[1].x), H * 0.04);
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const hug = H * 0.07; // 貼著大腿時離腿中心多遠
  // 每個頂點：骨盆座標位置、跟腿的比例 legW、跟腿 0 的比例 s0；每條腿：沿腿多遠、左右偏移、前後偏移（已縮短）
  const base = new Float32Array(n * 3), legW = new Float32Array(n), s0 = new Float32Array(n), along = new Float32Array(n * 2), off = new Float32Array(n * 12);
  for (let i = 0; i < n; i++) {
    at(i);
    legW[i] = sm(0.04, 0.35, (top - v.y) / len);
    s0[i] = sm(-0.6, 0.6, (v.x - mid) / gap * Math.sign(legs[0].x - mid || 1));
    v.applyMatrix4(Hinv); base[i * 3] = v.x; base[i * 3 + 1] = v.y; base[i * 3 + 2] = v.z;
    legs.forEach((g, k) => {
      const a = o.copy(v).sub(g.j).dot(g.dir);
      along[i * 2 + k] = a;
      o.copy(v).sub(g.j).addScaledVector(g.dir, -a);
      const sx = o.dot(side);
      o.addScaledVector(side, -sx); // 剩下前後
      const fl = o.length();
      if (fl > hug) o.multiplyScalar(hug / fl);
      off.set([side.x * sx, side.y * sx, side.z * sx, o.x, o.y, o.z], i * 12 + k * 6);
    });
  }
  return { skirt, skinned, hips, legs, base, legW, s0, along, off, bent: false, local: skinned ? new THREE.Matrix4() : skirt.matrix.clone().invert() };
}

const SK = {};
/** 每一格擺好姿勢後呼叫：依大腿抬起的角度把裙子鋪到腿上（見 skirtRig） */
function bendSkirt(inst) {
  const R = inst.skirtRig;
  if (!R) return;
  const { THREE } = T;
  if (!SK.hinv) Object.assign(SK, { dn: new THREE.Vector3(), hinv: new THREE.Matrix4(), S: new THREE.Matrix4(), r: new THREE.Matrix3(), d: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Vector3(), o: new THREE.Vector3(), legs: [0, 1].map(() => ({ j: new THREE.Vector3(), k: new THREE.Vector3(), dir: new THREE.Vector3(), rot: new THREE.Matrix3() })) });
  inst.root.updateMatrixWorld(true);
  SK.hinv.copy(R.hips.matrixWorld).invert();
  const f = R.legs.map((g, k) => {
    const c = SK.legs[k];
    c.j.setFromMatrixPosition(g.up.matrixWorld).applyMatrix4(SK.hinv);
    c.k.setFromMatrixPosition(g.lo.matrixWorld).applyMatrix4(SK.hinv);
    c.dir.copy(c.k).sub(c.j).normalize();
    c.rot.setFromMatrix4(SK.S.copy(SK.hinv).multiply(g.up.matrixWorld).multiply(g.upInv));
    const t = clamp((Math.acos(clamp(c.dir.dot(g.dir), -1, 1)) - 0.35) / 0.45);
    return t * t * (3 - 2 * t);
  });
  if (!f[0] && !f[1] && !R.bent) return;
  R.bent = !!(f[0] || f[1]);
  // 素材本身的裙子：沒坐下時照原本的蒙皮網格畫；坐下時換成這份複製的網格，頂點由這裡算
  if (R.skinned) { R.skinned.visible = !R.bent; R.skirt.visible = R.bent; if (!R.bent) return; }
  const pos = R.skirt.geometry.attributes.position, { base, legW, s0, along, off } = R;
  const down = SK.dn.set(0, -1, 0).applyMatrix3(SK.legs[0].rot.setFromMatrix4(SK.hinv)).normalize(); // 現在的骨盆座標裡哪邊是下面
  SK.legs[0].rot.setFromMatrix4(SK.S.copy(SK.hinv).multiply(R.legs[0].up.matrixWorld).multiply(R.legs[0].upInv));
  for (let i = 0; i < pos.count; i++) {
    if (R.skinned) R.skinned.applyBoneTransform(i, SK.p.fromBufferAttribute(R.skinned.geometry.attributes.position, i)).applyMatrix4(R.skinned.matrixWorld).applyMatrix4(SK.hinv);
    else SK.p.set(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]);
    SK.o.set(0, 0, 0);
    let rest = 1;
    for (let k = 0; k < 2; k++) {
      const w = legW[i] * (k ? 1 - s0[i] : s0[i]) * f[k];
      if (!w) continue;
      rest -= w;
      const c = SK.legs[k], g = R.legs[k], a = along[i * 2 + k], b = i * 12 + k * 6;
      SK.d.set(off[b + 3], off[b + 4], off[b + 5]);
      if (a <= g.L) { // 大腿那一段：沿著大腿，前後偏移跟大腿一起轉（前面變成蓋在大腿上面）
        SK.q.copy(c.j).addScaledVector(c.dir, Math.max(a, 0)).add(SK.d.applyMatrix3(c.rot));
      } else { // 膝蓋以下：從膝蓋直直垂下
        SK.q.copy(c.k).addScaledVector(down, a - g.L).add(SK.d);
      }
      SK.q.x += off[b]; SK.q.y += off[b + 1]; SK.q.z += off[b + 2];
      SK.o.addScaledVector(SK.q, w);
    }
    SK.o.addScaledVector(SK.p, rest).applyMatrix4(R.local);
    pos.setXYZ(i, SK.o.x, SK.o.y, SK.o.z);
  }
  pos.needsUpdate = true;
}

/**
 * 服裝的男女差別配件（looks.js 的 GENDER_STYLE）：在綁定姿勢的世界座標裡做好，再接到骨頭上跟著動。
 * 模型臉朝 +z。胸前的配件貼著衣服最前面（量身體中線附近的頂點），背後的配件貼著背。
 */
function addExtras(THREE, root, bones, box, extras, skirt) {
  root.updateMatrixWorld(true);
  const H0 = box.max.y - box.min.y, g = box.min.y, v = new THREE.Vector3();
  // 下巴的高度（頭上的皮膚最低點）
  let chin = Infinity;
  root.traverse((o) => {
    if (!o.isSkinnedMesh || Array.isArray(o.material) || o.material?.name !== 'Skin') return;
    for (let i = 0; i < o.geometry.attributes.position.count; i++) {
      if (!/^Head/.test(domBone(o, i)?.name ?? '')) continue;
      o.getVertexPosition(i, v); o.localToWorld(v);
      if (Math.abs(v.x) < H0 * 0.06) chin = Math.min(chin, v.y);
    }
  });
  // 高帽子（巫師帽、牛仔帽…）會把整體高度撐大，配件的位置、大小都跟著偏：
  // 沒戴帽子時下巴約在身高的 0.605，用下巴推回身體的高度
  const H = Number.isFinite(chin) ? Math.min(H0, (chin - g) / 0.605) : H0;
  // 身體中線附近、每個高度的最前與最後（衣服表面）
  const bands = 20, front = new Array(bands).fill(-Infinity), back = new Array(bands).fill(Infinity);
  root.traverse((o) => {
    if (!o.isSkinnedMesh || Array.isArray(o.material) || ['Hair', 'Face'].includes(o.material?.name)) return;
    for (let i = 0; i < o.geometry.attributes.position.count; i++) {
      o.getVertexPosition(i, v); o.localToWorld(v);
      if (/^Head/.test(domBone(o, i)?.name ?? '')) continue; // 下巴、頭不算
      const b = Math.floor(((v.y - g) / H) * bands);
      if (b < 0 || b >= bands || Math.abs(v.x) > H * 0.06) continue;
      front[b] = Math.max(front[b], v.z); back[b] = Math.min(back[b], v.z);
    }
  });
  const at = (arr, y, d) => { const b = Math.min(bands - 1, Math.max(0, Math.floor(((y - g) / H) * bands))); return Number.isFinite(arr[b]) ? arr[b] : d; };
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, flatShading: true, ...o });
  const put = (mesh, bone) => { mesh.castShadow = true; mesh.frustumCulled = false; root.add(mesh); (bone ?? root).attach(mesh); return mesh; };
  const torso = bones.Torso ?? bones.Chest ?? bones.Hips, hips = bones.Hips ?? torso, neck = bones.Neck ?? torso;
  const cone = new THREE.ConeGeometry(0.5, 1, 4);
  // 主要綁在某些骨頭上的頂點（依 skin weight 最大的那根骨頭分），不會量到手臂、另一條腿
  const boneVerts = (bs, mats, fn, not = false) => {
    root.traverse((o) => {
      if (!o.isSkinnedMesh || Array.isArray(o.material) || (mats && !mats.includes(o.material?.name))) return;
      const ids = bs.map((b) => o.skeleton.bones.indexOf(b)).filter((i) => i >= 0), si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
      if (!ids.length && !not) return;
      for (let i = 0; i < o.geometry.attributes.position.count; i++) {
        let best = 0, bw = -1;
        for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > bw) { bw = sw.getComponent(i, k); best = si.getComponent(i, k); }
        if (ids.includes(best) === not) continue;
        o.getVertexPosition(i, v); o.localToWorld(v); fn(v);
      }
    });
  };
  const limbs = ['UpperArm', 'LowerArm', 'Fist'].flatMap((n) => [bones[n + 'L'], bones[n + 'R']]).filter(Boolean);
  // 身體在高度 y 的左右半寬（衣服的頂點，主要綁在手臂上的不算）
  const widthAt = (y, d = H * 0.09) => {
    let w = 0;
    boneVerts(limbs, ['Shirt', 'Detail', 'Belt', 'Pants', 'Clothes', 'Main'], (p) => { if (Math.abs(p.y - y) < H * 0.02 && Math.abs(p.x) < H * 0.16) w = Math.max(w, Math.abs(p.x)); }, true);
    return w || d;
  };
  // 脖子：中心與半徑（Neck 骨頭上的皮膚）
  const neckRing = () => {
    const c = neck.getWorldPosition(new THREE.Vector3()), b = new THREE.Box3();
    boneVerts([neck], ['Skin'], (p) => b.expandByPoint(p));
    const rx = b.isEmpty() ? H * 0.04 : (b.max.x - b.min.x) / 2, rz = b.isEmpty() ? H * 0.04 : (b.max.z - b.min.z) / 2;
    return { x: c.x, z: b.isEmpty() ? c.z : (b.max.z + b.min.z) / 2, rx: Math.max(rx, H * 0.03), rz: Math.max(rz, H * 0.03) };
  };
  // 圍著身體一圈的鼓鼓的環（羽絨外套的絎縫、毛衣的織帶）
  const ring = (y, h, m, k = 1.08, flat = false) => {
    const zf = at(front, y, H * 0.1), zb = at(back, y, -H * 0.1), w = widthAt(y);
    const r = new THREE.Mesh(flat ? new THREE.CylinderGeometry(1, 1, 1, 20, 1, true) : new THREE.SphereGeometry(1, 18, 8), m);
    r.scale.set(w * k, flat ? h : h / 2, ((zf - zb) / 2) * k + H * 0.004); r.position.set(0, y, (zf + zb) / 2); return put(r, y > g + H * 0.5 ? torso : hips);
  };
  // 四肢外側的直條（運動服）：沿 a→b 骨頭，貼在外側表面
  const limbStripe = (a, b, m, mats) => {
    if (!a || !b) return;
    const p0 = a.getWorldPosition(new THREE.Vector3()), p1 = b.getWorldPosition(new THREE.Vector3()), axis = p1.clone().sub(p0), len = axis.length(); axis.normalize();
    const mid = p0.clone().lerp(p1, 0.5);
    const out = new THREE.Vector3(Math.sign(mid.x) || 1, 0, 0); out.addScaledVector(axis, -out.dot(axis)).normalize();
    const side = new THREE.Vector3().crossVectors(axis, out);
    // 外側表面：這段的頂點往外最遠的位置；前後位置取最外那些頂點的平均
    const pts = [];
    boneVerts([a], mats, (p) => { const q = p.clone().sub(mid), al = q.dot(axis); if (Math.abs(al) < len * 0.4) pts.push([q.dot(out), q.dot(side)]); });
    let far = len * 0.25, sc = 0;
    if (pts.length) {
      far = Math.max(...pts.map((t) => t[0]));
      const edge = pts.filter((t) => t[0] > far * 0.85); sc = edge.reduce((s2, t) => s2 + t[1], 0) / edge.length;
    }
    const st = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
    st.scale.set(H * 0.012, len * 0.9, H * 0.004);
    st.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, axis, out));
    st.position.copy(mid).addScaledVector(out, far + H * 0.001).addScaledVector(side, sc); put(st, a);
  };
  // 前面的小圓扣子
  const button = (x, y, m, r = H * 0.008) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10), m);
    b.scale.set(r, H * 0.004, r); b.rotation.x = Math.PI / 2; b.position.set(x, y, at(front, y, H * 0.1) + H * 0.004); return put(b, torso);
  };
  for (const [kind, color] of extras) {
    const m = mat(color);
    if (kind === 'bowtie' || kind === 'bow') { // 領結（小）、蝴蝶結（大，下面多兩條緞帶）
      // 高度：下巴正下方（H 可能含高帽，不能只用身高比例）
      const k = kind === 'bow' ? 1.4 : 1.15, w0 = H * 0.03 * k, y = Math.min(g + H * (kind === 'bow' ? 0.6 : 0.605), chin - w0 * 1.1), z = at(front, y, H * 0.12) + H * 0.015, w = H * 0.03 * k;
      const grp = new THREE.Group(); grp.position.set(0, y, z);
      for (const sx of [1, -1]) {
        const c = new THREE.Mesh(cone, m); c.scale.set(w * 0.9, w * 1.3, w * 0.5); c.rotation.z = sx * Math.PI / 2; c.position.x = sx * w * 0.6; grp.add(c);
        if (kind === 'bow') { const r = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); r.scale.set(w * 0.35, w * 1.4, w * 0.15); r.position.set(sx * w * 0.35, -w * 0.9, 0); r.rotation.z = sx * 0.3; grp.add(r); }
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(w * 0.32, 8, 6), mat(new THREE.Color(color).multiplyScalar(0.85))); grp.add(knot);
      put(grp, neck);
    } else if (kind === 'tie') { // 領帶：結＋往下變寬的長條，貼著胸前
      const y0 = g + H * 0.625, y1 = g + H * 0.44, z0 = at(front, y0, H * 0.12) + H * 0.01, z1 = at(front, y1, H * 0.12) + H * 0.01;
      const tg = new THREE.CylinderGeometry(0.5, 1, 1, 4); tg.rotateY(Math.PI / 4); // 四角錐轉 45 度，正面是平的
      const tie = new THREE.Mesh(tg, m);
      tie.scale.set(H * 0.03, Math.hypot(y0 - y1, z0 - z1), H * 0.008);
      tie.position.set(0, (y0 + y1) / 2, (z0 + z1) / 2); tie.rotation.x = Math.atan2(z0 - z1, y0 - y1);
      put(tie, torso);
      const knot = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); knot.scale.set(H * 0.025, H * 0.022, H * 0.015); knot.position.set(0, y0, z0); put(knot, torso);
    } else if (kind === 'apron' && skirt) { // 圍裙：裙子前面一片，比裙子大一點點
      const ap = new THREE.Mesh(new THREE.CylinderGeometry(1.04, skirt.flare * 1.04, 1, 8, 1, true, -0.75, 1.5), mat(color, { side: THREE.DoubleSide }));
      const l = skirt.len * 0.85; ap.scale.set(skirt.rx, l, skirt.rz); ap.position.set(skirt.x, skirt.top - l / 2 - H * 0.005, skirt.cz);
      put(ap, hips);
    } else if (kind === 'cape') { // 披風：從肩膀披到小腿，背後半圈往下張開
      const y0 = g + H * 0.63, y1 = g + H * 0.12, zb = at(back, g + H * 0.55, -H * 0.1);
      const cape = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.5, 1, 10, 1, true, Math.PI - 1.2, 2.4), mat(color, { side: THREE.DoubleSide }));
      cape.scale.set(H * 0.16, y0 - y1, H * 0.1); cape.position.set(0, (y0 + y1) / 2, zb + H * 0.07);
      put(cape, torso);
    } else if (kind === 'scarf') { // 圍巾：脖子一圈，前面垂下一段
      const y = g + H * 0.625, zf = at(front, y, H * 0.08), zb = at(back, y, -H * 0.06), cz = (zf + zb) / 2, rz = Math.max(H * 0.05, (zf - zb) / 2 + H * 0.012);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.32, 8, 18), m);
      ring.scale.set(rz * 1.15, rz, H * 0.055); ring.rotation.x = Math.PI / 2; ring.position.set(0, y, cz);
      put(ring, neck);
      const y1 = g + H * 0.47, z1 = at(front, y1, H * 0.1) + H * 0.02;
      const tail = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
      tail.scale.set(H * 0.045, y - y1, H * 0.018); tail.position.set(H * 0.03, (y + y1) / 2, (zf + z1) / 2 + H * 0.012); tail.rotation.x = Math.atan2(zf - z1, y - y1);
      put(tail, torso);
    } else if (kind === 'necklace') { // 項鍊：細鍊子掛在後頸，往前垂到胸口（前面最低），下面一顆墜子
      const yTop = g + H * 0.6, drop = H * 0.06, zf0 = at(front, yTop, H * 0.08), zb = at(back, yTop, -H * 0.06);
      const cz = (zf0 + zb) / 2, rz = (zf0 - zb) / 2 + H * 0.008, rx = rz * 1.08, pts = [];
      const zf1 = Math.max(at(front, yTop - drop, zf0), at(front, yTop - drop * 0.5, zf0));
      for (let i = 0; i < 32; i++) {
        const t = (i / 32) * Math.PI * 2, c = Math.cos(t), w = Math.pow(Math.max(0, c), 1.6), y = yTop - drop * w;
        const zFront = zf0 + (zf1 - zf0) * (w) + H * 0.007; // 前面照胸口的斜度平滑往下，不逐段量（會鋸齒）
        pts.push(new THREE.Vector3(Math.sin(t) * rx * (1 - 0.35 * w), y, c > 0 ? cz + c * (zFront - cz) : cz + c * rz));
      }
      const chain = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, H * 0.0035, 5, true), mat(color, { metalness: 0.7, roughness: 0.3 }));
      put(chain, torso);
      // 墜子吊在鍊子最低點（正前方）下面
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(H * 0.012), mat('#c94b6b', { metalness: 0.3, roughness: 0.2 }));
      gem.position.set(0, yTop - drop - H * 0.013, zf1 + H * 0.01); put(gem, torso);
    } else if (kind === 'backpack') { // 背包：背上一個箱子＋前面的口袋
      const y0 = g + H * 0.42, y1 = g + H * 0.61, zb = at(back, g + H * 0.52, -H * 0.08), d = H * 0.075;
      const bag = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), m);
      bag.scale.set(H * 0.15, y1 - y0, d); bag.position.set(0, (y0 + y1) / 2, zb - d / 2 + H * 0.004);
      put(bag, torso);
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat(new THREE.Color(color).multiplyScalar(0.8)));
      pocket.scale.set(H * 0.1, (y1 - y0) * 0.4, d * 0.4); pocket.position.set(0, y0 + (y1 - y0) * 0.28, zb - d - d * 0.15); put(pocket, torso);
    } else if ((kind === 'watch' || kind === 'handbag') && bones.LowerArmL && bones.FistL) { // 戴在左手：手錶在手腕，手提包掛在拳頭下
      const el = bones.LowerArmL.getWorldPosition(new THREE.Vector3()), fist = bones.FistL.getWorldPosition(new THREE.Vector3());
      const axis = fist.clone().sub(el), len = axis.length(); axis.normalize();
      if (kind === 'watch') {
        const p = el.clone().lerp(fist, 0.74);
        // 手腕粗細：這一段附近的皮膚和袖子離手臂中線最遠多少
        const perps = [];
        root.traverse((o) => {
          if (!o.isSkinnedMesh || Array.isArray(o.material) || ['Hair', 'Face'].includes(o.material?.name)) return;
          for (let i = 0; i < o.geometry.attributes.position.count; i++) {
            o.getVertexPosition(i, v); o.localToWorld(v); v.sub(p);
            const along = v.dot(axis);
            if (Math.abs(along) > len * 0.08) continue;
            const perp = Math.sqrt(Math.max(0, v.lengthSq() - along * along));
            if (perp < len * 0.3) perps.push(perp);
          }
        });
        perps.sort((a, b) => a - b);
        const rad = (perps.length ? perps[perps.length - 1] : len * 0.2) * 1.45;
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
        const band = new THREE.Mesh(new THREE.TorusGeometry(1, 0.14, 6, 18), m); band.name = 'WatchBand';
        band.scale.set(rad, rad, rad * 1.9); band.quaternion.copy(q); band.position.copy(p); put(band, bones.LowerArmL);
        // 錶面：朝外側（遠離身體）的一個小圓盤
        const out = new THREE.Vector3(Math.sign(p.x) || 1, 0.3, 0); out.addScaledVector(axis, -out.dot(axis)).normalize();
        const face = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16), mat('#e9e4d8', { metalness: 0.4, roughness: 0.3 }));
        face.scale.set(rad * 0.5, rad * 0.2, rad * 0.5); face.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
        face.position.copy(p).addScaledVector(out, rad * 1.04);
        const rimAt = face.position.clone().addScaledVector(out, rad * 0.08);
        put(face, bones.LowerArmL);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.5, rad * 0.08, 6, 16), mat('#c9a646', { metalness: 0.7, roughness: 0.3 }));
        rim.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), out); rim.position.copy(rimAt); put(rim, bones.LowerArmL);
      } else {
        // 手提包：握把從拳頭往下，包身吊在下面（以待機姿勢的手往下垂來量方向）
        const down = axis.clone(), w = H * 0.13, hgt = H * 0.1, d = H * 0.045, handle = H * 0.05;
        const grp = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 2, 2, 1), m); body.scale.set(w, hgt, d); body.position.y = -handle - hgt / 2; grp.add(body);
        const flap = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat(new THREE.Color(color).multiplyScalar(0.8))); flap.scale.set(w * 1.02, hgt * 0.35, d * 1.08); flap.position.y = -handle - hgt * 0.18; grp.add(flap);
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat('#d8b24a', { metalness: 0.7, roughness: 0.3 })); clasp.scale.set(w * 0.12, hgt * 0.12, d * 0.3); clasp.position.set(0, -handle - hgt * 0.34, d * 0.55); grp.add(clasp);
        const hd = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 6, 16, Math.PI), mat(new THREE.Color(color).multiplyScalar(0.65))); hd.scale.set(w * 0.32, handle * 1.1, w * 0.32); hd.position.y = -handle; grp.add(hd);
        // 把群組的 -y 對齊前臂方向（拳頭往外），位置放在拳頭上
        grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), down); grp.position.copy(fist).addScaledVector(down, len * 0.12);
        put(grp, bones.FistL);
      }
    } else if (kind === 'stripes') { // 運動服：袖子、褲管外側的直條
      for (const sd of ['L', 'R']) {
        limbStripe(bones['UpperArm' + sd], bones['LowerArm' + sd], m, ['Shirt', 'Detail']);
        limbStripe(bones['LowerArm' + sd], bones['Fist' + sd], m, ['Shirt', 'Detail']);
        limbStripe(bones['UpperLeg' + sd], bones['LowerLeg' + sd], m, ['Pants']);
        limbStripe(bones['LowerLeg' + sd], bones['Foot' + sd], m, ['Pants']);
      }
    } else if (kind === 'zip') { // 運動外套的拉鍊：領口到下擺一條，上面一個拉頭
      const y0 = g + H * 0.585, y1 = g + H * 0.4, z0 = at(front, y0, H * 0.1) + H * 0.003, z1 = at(front, y1, H * 0.1) + H * 0.003;
      const zp = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
      zp.scale.set(H * 0.006, Math.hypot(y0 - y1, z0 - z1), H * 0.003); zp.position.set(0, (y0 + y1) / 2, (z0 + z1) / 2); zp.rotation.x = Math.atan2(z0 - z1, y0 - y1);
      put(zp, torso);
      const pull = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat('#c9c9c9', { metalness: 0.6, roughness: 0.35 }));
      pull.scale.set(H * 0.01, H * 0.018, H * 0.004); pull.position.set(0, y0 - H * 0.02, at(front, y0 - H * 0.02, H * 0.1) + H * 0.006); put(pull, torso);
    } else if (kind === 'buttons') { // 睡衣：前面一排扣子
      for (const k of [0.585, 0.535, 0.485, 0.435]) button(0, g + H * k, m);
    } else if (kind === 'pocket') { // 睡衣：左胸口袋（顏色比衣服深一點）
      const y = g + H * 0.56, pk = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat(new THREE.Color(color).multiplyScalar(0.85)));
      pk.scale.set(H * 0.04, H * 0.035, H * 0.006); pk.position.set(H * 0.045, y, at(front, y, H * 0.1) - H * 0.004); put(pk, torso);
    } else if (kind === 'turtleneck') { // 高領：脖子一圈高高的領子，上緣反摺
      const nk = neckRing(), y = g + H * 0.58, hgt = H * 0.06;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.12, 1, 16, 1, true), mat(color, { side: THREE.DoubleSide, roughness: 1 }));
      col.scale.set(nk.rx * 1.6, hgt, nk.rz * 1.6); col.position.set(nk.x, y + hgt / 2, nk.z); put(col, neck);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.14, 6, 18), mat(new THREE.Color(color).multiplyScalar(0.9), { roughness: 1 }));
      rim.scale.set(nk.rx * 1.7, nk.rz * 1.7, nk.rx * 1.7); rim.rotation.x = Math.PI / 2; rim.position.set(nk.x, y + hgt, nk.z); put(rim, neck);
    } else if (kind === 'knitband') { // 毛衣胸前一圈花紋織帶
      ring(g + H * 0.545, H * 0.045, mat(color, { roughness: 1, side: THREE.DoubleSide }), 1.06, true);
    } else if (kind === 'puffer') { // 羽絨外套：一圈圈鼓起來的絎縫
      const pm = mat(color, { roughness: 0.45 });
      for (let k = 0; k < 4; k++) ring(g + H * (0.41 + k * 0.05), H * 0.06, pm, 1.12);
    } else if (kind === 'furcollar') { // 毛毛領：脖子一圈蓬蓬的
      const nk = neckRing(), y = g + H * 0.59;
      const fur = new THREE.Mesh(new THREE.TorusGeometry(1, 0.36, 7, 16), mat(color, { roughness: 1 }));
      fur.scale.set(nk.rx * 1.9, nk.rz * 1.9, nk.rx * 1.9); fur.rotation.x = Math.PI / 2; fur.position.set(nk.x, y, nk.z); put(fur, neck);
    } else if (kind === 'coatbuttons') { // 大衣雙排扣
      for (const k of [0.56, 0.5, 0.44]) for (const sx of [1, -1]) button(sx * H * 0.03, g + H * k, m, H * 0.009);
    } else if (kind === 'lapel') { // 大衣翻領：領口往下開的 V 字兩片
      const y0 = g + H * 0.62, y1 = g + H * 0.53, lm = mat(new THREE.Color(color).multiplyScalar(0.8));
      for (const sx of [1, -1]) {
        const lp = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lm), z = at(front, (y0 + y1) / 2, H * 0.1) + H * 0.004;
        lp.scale.set(H * 0.025, y0 - y1, H * 0.006); lp.position.set(sx * H * 0.022, (y0 + y1) / 2, z); lp.rotation.z = sx * 0.35; put(lp, torso);
      }
    } else if (kind === 'mittens' && bones.FistL && bones.FistR) { // 手套：拳頭包一個圓圓的連指手套，手腕一圈反摺
      for (const sd of ['L', 'R']) {
        const el = bones['LowerArm' + sd].getWorldPosition(new THREE.Vector3()), fist = bones['Fist' + sd].getWorldPosition(new THREE.Vector3());
        const axis = fist.clone().sub(el), len = axis.length(); axis.normalize();
        const c = fist.clone().addScaledVector(axis, len * 0.22);
        let r = 0;
        root.traverse((o) => {
          if (!o.isSkinnedMesh || o.material?.name !== 'Skin') return;
          for (let i = 0; i < o.geometry.attributes.position.count; i++) { o.getVertexPosition(i, v); o.localToWorld(v); const d = v.distanceTo(c); if (d < len * 0.45) r = Math.max(r, d); }
        });
        r = (r || len * 0.3) * 1.08;
        const mt = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), mat(color, { roughness: 1 }));
        mt.scale.set(r, r * 1.1, r); mt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis); mt.position.copy(c); put(mt, bones['Fist' + sd]);
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(1, 0.3, 6, 16), mat(new THREE.Color(color).multiplyScalar(0.8), { roughness: 1 }));
        cuff.scale.setScalar(r * 0.75); cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis); cuff.position.copy(fist).addScaledVector(axis, -len * 0.04); put(cuff, bones['LowerArm' + sd]);
      }
    } else if (kind === 'tails') { // 燕尾：腰後兩片往下到膝蓋
      const y0 = g + H * 0.36, y1 = g + H * 0.16, zb = at(back, g + H * 0.32, -H * 0.1);
      for (const sx of [1, -1]) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
        t.scale.set(H * 0.06, y0 - y1, H * 0.012); t.position.set(sx * H * 0.035, (y0 + y1) / 2, zb - H * 0.012); t.rotation.set(-0.12, 0, sx * 0.08);
        put(t, hips);
      }
    }
  }
}

// 原模型的小腿末端是尖的、沒有腳掌：在兩隻 Foot 骨頭上各接一隻鞋子（鞋身＋鞋底），跟著骨頭動。
// 依出場順序換鞋色；穿長袍、盔甲的模型也一樣接（從衣服下襬露出鞋尖）。
const SHOES = [['#3a2a22', '#e9e2d6'], ['#2b2b30', '#d8d8d8'], ['#f2f0ea', '#b9b4ab'], ['#8a3b2e', '#efe6d8'], ['#2f4a6b', '#f2f0ea']];
function addFeet(THREE, root, bones, box, order, shoeColor) {
  root.updateMatrixWorld(true);
  const H = box.max.y - box.min.y, ground = box.min.y;
  const [top, sole] = shoeColor ? [shoeColor, '#ece6dc'] : SHOES[order % SHOES.length];
  const mTop = new THREE.MeshStandardMaterial({ color: top, roughness: 0.75, flatShading: true });
  const mSole = new THREE.MeshStandardMaterial({ color: sole, roughness: 0.9, flatShading: true });
  const L = H * 0.13, Wd = H * 0.075, Ht = H * 0.05;
  const shoes = [];
  const body = new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); // 半球：平底的圓頭鞋
  const base = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  for (const side of ['L', 'R']) {
    const foot = bones['Foot' + side] ?? bones['Foot.' + side]; // GLTFLoader 會把名稱裡的點拿掉
    if (!foot) continue;
    const p = foot.getWorldPosition(new THREE.Vector3());
    const shoe = new THREE.Group();
    const upper = new THREE.Mesh(body, mTop);
    upper.scale.set(Wd, Ht * 1.6, L); upper.position.y = Ht * 0.2;
    const s = new THREE.Mesh(base, mSole);
    s.scale.set(Wd * 1.04, Ht * 0.28, L * 1.04); s.position.y = Ht * 0.14;
    shoe.add(upper, s);
    for (const m of [upper, s]) { m.castShadow = true; m.frustumCulled = false; }
    // 腳跟在小腿正下方，鞋頭往前（模型面向 +Z）
    shoe.position.set(p.x, ground, p.z + L * 0.18);
    root.add(shoe); shoe.updateMatrixWorld(true);
    foot.attach(shoe); shoe.updateMatrix();
    // 記下鞋子相對腳、相對小腿的位置（都在模型座標裡量），fixShoes 每格依腳離地的高度在兩者之間混合
    const shin = bones['LowerLeg' + side];
    if (!shin) continue;
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const inRoot = (o) => new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const sm = inRoot(shoe);
    shoes.push({ shoe, foot, shin, footRel: shoe.matrix.clone(), shinRel: inRoot(shin).invert().multiply(sm), y0: new THREE.Vector3().setFromMatrixPosition(inRoot(foot)).y, H });
  }
  return shoes;
}

/**
 * 鞋子的角度：這副骨架的 Foot 是 IK 控制骨頭，腳往後踢起來時它幾乎還是水平的，鞋子會像「翻正」一樣貼平。
 * 所以腳貼地時照 Foot 骨頭（平貼地面），一離地就漸漸改成跟著小腿一起轉（腳在後方時鞋頭朝下）。
 * 鞋子不是動畫控制的物件，直接改它的位置、角度不會影響動畫混合器。
 */
const _m = {};
export function fixShoes(inst) {
  if (!inst.shoes?.length) return;
  const { THREE } = T;
  if (!_m.inv) for (const k of ['inv', 'a', 'b', 'f', 'out']) _m[k] = new THREE.Matrix4();
  if (!_m.pa) Object.assign(_m, { pa: new THREE.Vector3(), pb: new THREE.Vector3(), sa: new THREE.Vector3(), sb: new THREE.Vector3(), qa: new THREE.Quaternion(), qb: new THREE.Quaternion() });
  inst.root.updateMatrixWorld(true);
  _m.inv.copy(inst.root.matrixWorld).invert();
  for (const s of inst.shoes) {
    _m.f.multiplyMatrices(_m.inv, s.foot.matrixWorld);
    const lift = clamp((_m.pa.setFromMatrixPosition(_m.f).y - s.y0 - s.H * 0.015) / (s.H * 0.06));
    _m.a.multiplyMatrices(_m.f, s.footRel);
    _m.b.multiplyMatrices(_m.inv, s.shin.matrixWorld).multiply(s.shinRel);
    _m.a.decompose(_m.pa, _m.qa, _m.sa); _m.b.decompose(_m.pb, _m.qb, _m.sb);
    const k = EZ.io(lift);
    _m.pa.lerp(_m.pb, k); _m.qa.slerp(_m.qb, k);
    _m.out.compose(_m.pa, _m.qa, _m.sa);
    s.shoe.matrix.copy(_m.f.invert().multiply(_m.out));
    s.shoe.matrix.decompose(s.shoe.position, s.shoe.quaternion, s.shoe.scale);
    s.shoe.updateMatrixWorld(true);
  }
}

const clipName = (inst, c) => (Array.isArray(c) ? c.find((n) => inst.clips[n]) ?? c[0] : c);
/** 某個動作在經過 tau 秒時的動畫時間（片段名稱、秒數） */
function clipTime(inst, act, tau, dur, dist, height) {
  const C = inst.table[act] ?? inst.table.idle;
  const name = clipName(inst, C.big && inst.spec?.h >= 200 ? C.big : C.clip);
  const len = inst.clips[name]?.duration ?? 1;
  if (C.stride) return [name, ((dist / (height * C.stride * (inst.spec?.stride ?? 1))) * len) % len];
  if (C.still != null) return [name, len * C.still];
  if (C.loop) return [name, loopTime(inst, tau, len)];
  // 播完而且已經接回待機：直接用待機（下一個動作從待機交叉淡入，不會先跳回最後一格）
  if (settleK(inst, act, tau, dur) >= 1) return clipTime(inst, 'idle', tau, dur, dist, height);
  if (C.apex) return [name, Math.min(len - 1e-3, apexTime(C, tau, dur))];
  if (C.fit) return [name, Math.min(len - 1e-3, tau * Math.max(1, len / Math.max(0.3, dur)))];
  return [name, Math.min(len - 1e-3, tau)];
}
/** 跳到最高點對準出手：時間夠就先站著準備、晚一點起跳；不夠就加快 */
function apexTime(C, tau, dur) {
  const lead = C.apexAt ?? SHOT_REL * dur;
  return lead >= C.apex ? Math.max(0, tau - (lead - C.apex)) : (tau * C.apex) / lead;
}

/** 循環片段的時間：每個角色有自己的相位與速度（setPhase） */
const loopTime = (inst, tau, len) => (tau * (inst.rate ?? 1) + (inst.phase ?? 0) * len) % len;
/** 只播一次的動作（settle，或 fit 但不是 hop）播完後接回待機的比例：0 還在播，1 已經是待機 */
function settleK(inst, act, tau, dur) {
  const C = inst.table[act];
  if (!C || act === 'idle' || C.loop || C.still != null || C.stride || !(C.settle || (C.fit && !C.hop))) return 0;
  const len = inst.clips[clipName(inst, C.clip)]?.duration;
  if (!len) return 0;
  const lead = C.apexAt ?? SHOT_REL * dur;
  const end = C.apex ? Math.min(Math.max(0.3, dur), lead >= C.apex ? lead - C.apex + len : (len * lead) / C.apex) : C.fit ? Math.min(len, Math.max(0.3, dur)) : len;
  return EZ.io(clamp((tau - end) / SETTLE));
}
/** 換動作的交叉淡入秒數：前後兩個動作取比較慢的那個 */
const blendOf = (inst, a, b) => Math.max(inst.table[a]?.blend ?? BLEND, b ? inst.table[b]?.blend ?? BLEND : 0);

/** 動畫遮罩：只保留這些骨頭的軌道（three.js 載入時骨頭名稱的「.」會去掉，UpperArm.R → UpperArmR） */
const MASKS = { armL: /^(Shoulder|UpperArm|LowerArm|Wrist|Thumb\d|Index\d|Middle\d|Ring\d|Pinky\d)L\./, arms: /^(Shoulder|UpperArm|LowerArm|Wrist|Thumb\d|Index\d|Middle\d|Ring\d|Pinky\d)[LR]\./ };
/** 坐著做的動作要用的片段（有 mask 時第一次用到才做出只含那幾根骨頭的版本） */
function seatAction(inst, SC) {
  if (!SC.mask) return inst.actions[SC.clip];
  const key = SC.clip + '@' + SC.mask;
  if (!inst.actions[key]) {
    const src = inst.clips[SC.clip];
    if (!src) return null;
    const clip = src.clone(); clip.name = key;
    clip.tracks = clip.tracks.filter((tr) => MASKS[SC.mask].test(tr.name));
    const ac = inst.mixer.clipAction(clip); ac.play(); ac.enabled = false;
    inst.actions[key] = ac;
  }
  return inst.actions[key];
}

/** 依角色狀態（compile.js 的 charState）設定骨架：目前動作與前一個動作交叉淡入，再加程式補的頭、手動作 */
let turnQ = null;
/**
 * 骨頭繞自己的 (x, y, z) 軸再轉 a 弧度（程式補的點頭、歪頭、揮手）。
 * AnimationMixer 只在算出來的值和上次寫入的不同時才寫回骨頭，疊加上去的轉動不會被清掉，
 * 每一格越轉越多（頭會整個轉一圈）。所以先記下動畫的值，下一格 mixer.update 之前放回去（undoTurns）。
 */
export function turnBone(inst, bone, x, y, z, a) {
  if (!a) return;
  turnQ ??= new T.THREE.Quaternion();
  (inst.turned ??= new Map());
  if (!inst.turned.has(bone)) inst.turned.set(bone, bone.quaternion.clone());
  bone.quaternion.multiply(turnQ.set(x * Math.sin(a / 2), y * Math.sin(a / 2), z * Math.sin(a / 2), Math.cos(a / 2)));
}
/** 同 turnBone，但照原本的方式直接加 Euler 角（揮手的手臂姿勢是照這個調的） */
function turnEuler(inst, bone, axis, a) {
  if (!a) return;
  (inst.turned ??= new Map());
  if (!inst.turned.has(bone)) inst.turned.set(bone, bone.quaternion.clone());
  bone.rotation[axis] += a;
}
/**
 * 把骨頭轉到指定方向（模型座標：+Y 上、+Z 前），k 是轉過去的比例。骨頭的 +Y 是骨頭本身的方向（Blender 匯出的慣例），
 * 兩種人物骨架（卡通、寫實）都一樣，所以不用管每塊骨頭的軸怎麼擺。
 */
let aimTmp = null;
function aimBone(inst, bone, target, k) {
  const { THREE } = T;
  aimTmp ??= { inv: new THREE.Quaternion(), pq: new THREE.Quaternion(), bq: new THREE.Quaternion(), d: new THREE.Quaternion(), v: new THREE.Vector3(), id: new THREE.Quaternion() };
  const A = aimTmp;
  (inst.turned ??= new Map());
  if (!inst.turned.has(bone)) inst.turned.set(bone, bone.quaternion.clone());
  inst.root.getWorldQuaternion(A.inv).invert();
  bone.getWorldQuaternion(A.bq).premultiply(A.inv); // 骨頭在模型座標的朝向
  A.v.set(0, 1, 0).applyQuaternion(A.bq).normalize();
  A.d.setFromUnitVectors(A.v, target);
  A.d.slerp(A.id, 1 - k);
  bone.parent.getWorldQuaternion(A.pq).premultiply(A.inv); // 父骨頭在模型座標的朝向
  // 新的區域旋轉 = 父^-1 × 轉動 × 父 × 舊的
  bone.quaternion.premultiply(A.pq).premultiply(A.d).premultiply(A.pq.invert());
  bone.updateMatrixWorld(true);
}
/** 攤手：上臂垂在身體兩側稍微往外，前臂往前、往外攤開，肩膀聳起 */
function shrugArms(inst, k) {
  if (!k) return;
  const B = inst.bones, { THREE } = T, v = new THREE.Vector3();
  inst.root.updateMatrixWorld(true);
  for (const s of ['L', 'R']) {
    const up = B['UpperArm' + s], lo = B['LowerArm' + s];
    if (!up || !lo) continue;
    const side = Math.sign(inst.root.worldToLocal(up.getWorldPosition(v)).x) || (s === 'L' ? 1 : -1);
    aimBone(inst, up, v.set(side * 0.28, -1, 0.12).normalize().clone(), k);
    aimBone(inst, lo, v.set(side * 0.8, 0.12, 0.7).normalize().clone(), k);
  }
}
/** 拍照：雙手平抬，上臂往前、手肘稍微往外，前臂往上往內折，兩手在臉前面拿著相機 */
export const CAMERA_AIM = { up: [0.3, -0.3, 0.9], lo: [-0.75, 0.5, 0.25] };
function cameraArms(inst, k) {
  if (!k) return;
  const B = inst.bones, { THREE } = T, v = new THREE.Vector3();
  inst.root.updateMatrixWorld(true);
  for (const s of ['L', 'R']) {
    const up = B['UpperArm' + s], lo = B['LowerArm' + s];
    if (!up || !lo) continue;
    const side = Math.sign(inst.root.worldToLocal(up.getWorldPosition(v)).x) || (s === 'L' ? 1 : -1), A = CAMERA_AIM;
    aimBone(inst, up, v.set(side * A.up[0], A.up[1], A.up[2]).normalize().clone(), k);
    aimBone(inst, lo, v.set(side * A.lo[0], A.lo[1], A.lo[2]).normalize().clone(), k);
  }
}
/**
 * 玩呼拉圈：骨盆跟著圈前後傾（腿往反方向補回來，腳不動）、上身反方向擺；
 * hoop 時在腰上放一個 3D 呼拉圈（12 段粉紅、黃色相間的圓環），圈心繞著腰轉、和腰貼著的那邊相反
 */
function hulaHips(inst, ph, k, hoop, color) {
  const B = inst.bones, { THREE } = T, a = 0.05 * Math.cos(ph) * k, r = 0.07 * Math.sin(ph) * k;
  // 腰繞圈：整個人往前（後）推 d（nudge，定好位置後才加，見 applyNudge），大腿往反方向轉回來，腳踩在原地不動；
  // 骨盆再跟著圈前後傾、左右歪一點，上身反方向擺，頭和肩膀幾乎不動
  inst.root.updateMatrixWorld(true);
  const hipY = B.Hips ? inst.root.worldToLocal(B.Hips.getWorldPosition(new THREE.Vector3())).y : 1;
  const d = HULA_SWAY * hipY * Math.cos(ph) * k;
  inst.nudge = new THREE.Vector3(0, 0, d);
  if (B.Hips) { turnSide(inst, B.Hips, a); turnSide(inst, B.Hips, r, [0, 0, 1]); }
  // 膝蓋微彎，左右腳跟著扭腰一前一後交替出力
  const kn = 0.22 * k, alt = 0.1 * Math.sin(ph) * k;
  for (const [sd, s] of [['R', 1], ['L', -1]]) { turnHip(inst, sd, -a - d / hipY + kn * 0.5 + alt * s * 0.5); turnKnee(inst, sd, -kn - alt * s); }
  const torso = B.Torso ?? B.Chest ?? B.Spine;
  if (torso) { turnSide(inst, torso, -a * 1.5 - (d / hipY) * 0.9); turnSide(inst, torso, -r * 1.4, [0, 0, 1]); }
  fixShoes(inst);
  if (!hoop || !B.Hips) return;
  if (!inst.hoop) {
    const g = new THREE.Group(), n = 12;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1, HOOP_LOOK.tube, 8, 6, (Math.PI * 2) / n), new THREE.MeshStandardMaterial({ color: i % 2 ? '#ffd23c' : color ?? '#ff4f93', roughness: 0.4, emissive: i % 2 ? '#3a2c00' : '#3a0a1e' }));
      m.rotation.z = (i * Math.PI * 2) / n; g.add(m);
    }
    g.rotation.x = Math.PI / 2; // 圓環本來立在 xy 平面，轉平
    const holder = new THREE.Group(); holder.add(g);
    inst.root.add(holder); inst.hoop = holder;
  }
  // 大小、位置用模型座標：頭的高度當身高，圈的半徑約身高的 0.28，在腰（骨盆上面一點）的高度
  inst.root.updateMatrixWorld(true);
  const v = new THREE.Vector3(), hip = inst.root.worldToLocal(B.Hips.getWorldPosition(v).clone()), H = B.Head ? inst.root.worldToLocal(B.Head.getWorldPosition(v)).y : hip.y * 1.9;
  const L = HOOP_LOOK, R = L.r * H, off = 0.12 * H, hp = inst.hoop;
  hp.visible = true; hp.scale.setScalar(R);
  hp.position.set(hip.x + off * Math.cos(ph), hip.y + 0.1 * H, hip.z + off * Math.sin(ph));
  // 鏡頭和腰差不多高，平放的圈只看得到一條線：整個圈往鏡頭那邊傾（遠的那邊抬高），看得到圈面；再加上跟著轉的晃動
  const q = inst.root.getWorldQuaternion(new THREE.Quaternion()).invert();
  const cam = new THREE.Vector3(0, 0, 1).applyQuaternion(q); cam.y = 0; cam.normalize();
  const axis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), cam).normalize();
  hp.quaternion.setFromAxisAngle(axis, L.tilt).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15 * Math.sin(ph), 0, -0.15 * Math.cos(ph))));
}
/** 玩呼拉圈時腰前後推多遠（骨盆高度的倍數） */
const HULA_SWAY = 0.05;
/** 程式補的整個人位移（玩呼拉圈的腰前後推）：模型座標的向量，renderer 定好根節點的位置之後加上 */
export function applyNudge(inst) {
  const n = inst.nudge;
  if (!n) return;
  inst.nudge = null;
  const w = n.clone().multiply(inst.root.scale).applyQuaternion(inst.root.quaternion);
  inst.root.position.add(w);
}
/** 3D 呼拉圈的樣子：r 半徑（身高的倍數）、tube 管子粗細（半徑的倍數）、tilt 往鏡頭傾的角度 */
export const HOOP_LOOK = { r: 0.3, tube: 0.085, tilt: 0.38 };
/** 看報紙：上臂往前下、手肘彎，前臂往前往內，兩手在胸前拿著攤開的報紙 */
export const READ_AIM = { up: [0.2, -0.75, 0.6], lo: [-0.45, 0.3, 0.85] };
/** 看報紙翻頁：左手往身體中間、往前伸到右頁的邊上 */
export const READ_FLIP_AIM = { up: [-0.15, -0.55, 0.8], lo: [-0.85, 0.2, 0.5] };
/** 玩呼拉圈：雙手往兩側張開、稍微抬高，手肘往上彎（保持平衡） */
export const HULA_AIM = { up: [0.95, 0.1, 0.15], lo: [0.75, 0.55, 0.25] };
function aimArms(inst, A, k, sides = ['L', 'R']) {
  if (!k) return;
  const B = inst.bones, { THREE } = T, v = new THREE.Vector3();
  inst.root.updateMatrixWorld(true);
  for (const s of sides) {
    const up = B['UpperArm' + s], lo = B['LowerArm' + s];
    if (!up || !lo) continue;
    const side = Math.sign(inst.root.worldToLocal(up.getWorldPosition(v)).x) || (s === 'L' ? 1 : -1);
    aimBone(inst, up, v.set(side * A.up[0], A.up[1], A.up[2]).normalize().clone(), k);
    aimBone(inst, lo, v.set(side * A.lo[0], A.lo[1], A.lo[2]).normalize().clone(), k);
  }
}
/** 把上一格疊加過的骨頭放回動畫算出來的值 */
function undoTurns(inst) {
  if (!inst.turned?.size && !inst.moved?.size) return;
  for (const [bone, q] of inst.turned ?? []) bone.quaternion.copy(q);
  inst.turned.clear();
  if (inst.moved) { for (const [bone, v] of inst.moved) bone.position.copy(v); inst.moved.clear(); }
}

export function applyPose(inst, st, t, height) {
    if (inst.hoop) inst.hoop.visible = false;
    inst.nudge = null;
    // 動畫：目前動作與前一個動作交叉淡入
    let tau = st.tau ?? 0;
    const dist = st.dist ?? 0;
    // 坐下但沒有座位（坐在地上）：動畫表有 sit:floor 時改用那段
    // 站著運球：腳不踏步，改用待機的站姿（走著運球才照走路）
    // 運球過人：換手那一下用壓低身體的步伐、切過去用跑步（前一段的 prevBeat 也照這樣換，交叉淡入才接得上）
    const BEAT_CLIP = { cross: 'dribble:cross', burst: 'run' };
    const floorAct = (act, now = true) => (act === 'sit' && !st.seat && inst.table['sit:floor'] ? 'sit:floor'
      : act === 'dribble' && now && st.dribble?.still ? 'idle'
      : act === 'throw' && now && st.pass && inst.table['throw:pass'] ? 'throw:pass'
      : act === 'dribble' && BEAT_CLIP[now ? st.beatPh : st.prevBeat] && inst.table[BEAT_CLIP[now ? st.beatPh : st.prevBeat]] ? BEAT_CLIP[now ? st.beatPh : st.prevBeat] : act);
    const [name, time] = clipTime(inst, floorAct(st.act), tau, st.dur ?? 1, dist, height);
    for (const ac of Object.values(inst.actions)) ac.enabled = false;
    const cur = inst.actions[name];
    let w = 1;
    const bl = blendOf(inst, st.act, st.prevAct);
    if (st.prevAct && tau < bl) {
      w = EZ.io(tau / bl);
      const [pn, pt] = clipTime(inst, floorAct(st.prevAct, false), st.prevTau ?? 0, st.prevDur ?? 1, dist, height);
      const pa = inst.actions[pn];
      if (pa && pa !== cur) { pa.enabled = true; pa.setEffectiveWeight(1 - w); pa.time = pt; }
      else w = 1;
    }
    if (cur) { cur.enabled = true; cur.setEffectiveWeight(w); cur.time = time; }
    // mixIdle：和待機動畫按比例混合（防守的半蹲＝蹲姿一半、站姿一半）
    const MC = inst.table[floorAct(st.act)];
    // 抄截：蹲的深度跟著 2D 的身體高度變（compile.js 的 st.crouch3d）
    const mi = MC?.mixIdle ? st.crouch3d?.mix ?? MC.mixIdle : 0;
    if (cur && mi) {
      const idle = inst.actions[clipName(inst, inst.table.idle.clip)];
      if (idle && idle !== cur) { idle.enabled = true; idle.time = loopTime(inst, tau, idle.getClip().duration); idle.setEffectiveWeight(w * mi); cur.setEffectiveWeight(w * (1 - mi)); }
    }
    // 只播一次的動作播完：慢慢接回待機，不定格
    const sk = cur && tau >= bl ? settleK(inst, floorAct(st.act), tau, st.dur ?? 1) : 0;
    if (sk > 0 && sk < 1) {
      const idle = inst.actions[clipName(inst, inst.table.idle.clip)];
      if (idle && idle !== cur) {
        idle.enabled = true; idle.time = loopTime(inst, tau, idle.getClip().duration); idle.setEffectiveWeight(w * sk);
        cur.setEffectiveWeight(w * (1 - sk));
      }
    }
    // 坐著做的動作：動畫表有 seat:動作（寫實人物）時，在這個動作期間交叉淡入那段，做完淡回坐姿。
    // 整段（坐著說話）取代坐姿；有 mask 的（揮手）只動那幾根骨頭，腿維持坐姿
    const sa = st.seatedAct, SC = sa && inst.table['seat:' + sa];
    if (cur && SC) {
      const ta = seatAction(inst, SC);
      if (ta && ta !== cur) {
        const len = ta.getClip().duration, tt = SC.loop ? (st.seatTau ?? 0) % len : Math.min(len - 1e-3, st.seatTau ?? 0);
        const k = EZ.io(clamp((st.seatTau ?? 0) / BLEND)) * EZ.io(clamp((st.seatLeft ?? 1) / BLEND));
        ta.enabled = true; ta.time = tt;
        // 同一根骨頭上的權重會互相平均：疊加的那段給 k/(1-k)，比例就是 k
        if (SC.mask) ta.setEffectiveWeight(k / Math.max(1 - k, 1e-3));
        else { ta.setEffectiveWeight(k); cur.setEffectiveWeight(w * (1 - k)); }
      }
    }
    // 投籃：腿和身體照跳躍片段，雙手從待機姿勢開始由程式擺（跳躍片段的手臂往上甩，疊上去會甩到頭後面）
    const IC = inst.table[floorAct(st.act)];
    if (cur && IC?.idleArms) {
      const ia = seatAction(inst, { clip: clipName(inst, inst.table.idle.clip), mask: 'arms' });
      if (ia && ia !== cur) { const k = Math.min(0.999, w * (1 - sk)); ia.enabled = true; ia.time = 0; ia.setEffectiveWeight(k / (1 - k)); }
    }
    undoTurns(inst);
    inst.mixer.update(0);
    if (inst.look) shapeBody(inst, inst.look.gender);
    fixShoes(inst);
    // 程式補的動作：說話點頭、思考歪頭、揮手、轉圈、跳舞擺動
    // 坐著做的動作（說話、笑、思考、揮手、攤手）：骨架維持坐姿，頭和手照那個動作補
    const C = inst.table[sa ?? st.act] ?? inst.table.idle, B = inst.bones;
    const dur = sa ? (st.seatTau ?? 0) + (st.seatLeft ?? 1) : st.dur ?? 1;
    if (sa) tau = st.seatTau ?? tau;
    // 頭部用四元數疊加（骨頭自己的軸）：直接加 Euler 角在某些姿勢會換算成另一組角度，頭整個轉一圈
    if (C.nod && B.Head) turnBone(inst, B.Head, 1, 0, 0, Math.sin(t * 9) * 0.08 * (st.talking || st.act === 'eat' ? 1 : 0.3));
    if (C.tilt && B.Head) turnBone(inst, B.Head, 0, 0, 1, 0.25 * EZ.io(clamp(tau / 0.4)));
    if (C.shrug) {
      const k = EZ.io(clamp(tau / 0.35)) * (1 - EZ.io(clamp((tau - dur + 0.3) / 0.3)));
      shrugArms(inst, k);
      if (B.Head) turnBone(inst, B.Head, 0, 0, 1, 0.3 * k);
    }
    // 看報紙：低頭看胸前的報紙
    if (C.read) {
      const k = EZ.io(clamp(tau / 0.35)), fl = Math.sin(clamp(st.hold?.flip ?? 0) * Math.PI);
      aimArms(inst, READ_AIM, k);
      // 翻頁：沒拿報紙的那隻手（左手）伸到右頁的邊上，把頁面翻過來
      if (fl > 0) aimArms(inst, READ_FLIP_AIM, fl * k, ['L']);
      if (B.Head) turnSide(inst, B.Head, 0.4 * k);
    }
    if (C.hula && st.pose?.hula != null) { const k = EZ.o(clamp(tau / 0.3)); aimArms(inst, HULA_AIM, k); hulaHips(inst, st.pose.hula, k, st.hold?.kind === 'hulahoop', st.hold?.color); }
    if (C.camera) cameraArms(inst, EZ.io(clamp(tau / 0.35)) * (1 - EZ.io(clamp((tau - dur + 0.3) / 0.3))));
    // 看著說話的對象（lookTargets）：頭轉六成、上身轉四成；對方在背後時轉多一點。繞模型的上下軸轉，兩種骨架都一樣
    if (st.look && !inst.animal && B.Head) {
      const { dir, k } = st.look, a = dir * (dir === st.facing ? 0.3 : 1.0) * k, torso = B.Torso ?? B.Chest ?? B.Spine;
      if (torso && torso !== B.Head) turnSide(inst, torso, a * 0.4, [0, 1, 0]);
      turnSide(inst, B.Head, a * 0.6, [0, 1, 0]);
    }
    // 揮手：上臂往旁邊舉高（y 軸），前臂來回擺（z 軸）。three.js 載入時會把骨頭名稱的「.」去掉，所以是 UpperArmR
    if (C.wave && B.UpperArmR) {
      const up = EZ.io(clamp(tau / 0.3)) * (1 - EZ.io(clamp((tau - dur + 0.3) / 0.3)));
      turnEuler(inst, B.UpperArmR, 'y', up * 2.5);
      if (B.LowerArmR) turnEuler(inst, B.LowerArmR, 'z', -up * (0.9 + Math.sin(tau * 12) * 0.45));
    }
    // 運球：右手往前下方伸，在頂端接球、壓著往下推再放開（core.js 的 dribbleCurve，compile.js 算的 dribble.hand）
    // 運球過人換手之後改用左手（st.dribble.side < 0）
    const dSide = (st.dribble?.side ?? 1) >= 0 ? 'R' : 'L';
    if (st.dribble && B['UpperArm' + dSide]) {
      const up = st.dribble.hand ?? Math.sin(Math.PI * st.dribble.phase), low = 1 - (st.dribble.amp ?? 1);
      turnSide(inst, B['UpperArm' + dSide], lerp(0.35, 0.95, up) - low * 0.3);
      if (B['LowerArm' + dSide]) turnSide(inst, B['LowerArm' + dSide], lerp(0.05, 0.45, up));
    }
    // 籃球傳球：雙手一起從胸前往前推（和 2D 同一條曲線）
    if (inst.table[floorAct(st.act)]?.passArms && B.UpperArmR && B.UpperArmL) {
      const k = passArms(clamp(tau / dur), st.pass === 'bounce');
      for (const sd of ['R', 'L']) { turnSide(inst, B['UpperArm' + sd], k.up); if (B['LowerArm' + sd]) turnSide(inst, B['LowerArm' + sd], k.bend); }
    }
    // 防守：雙手往兩邊張開、往前一點；被晃的時候右手往前下方撲、上身往前傾（compile.js 的 st.guard.bite）
    if (C.guard && B.UpperArmR && B.UpperArmL) {
      const bite = st.guard?.bite ?? 0, open = 1 - 0.5 * (st.guard?.passed ? 1 : 0);
      turnSide(inst, B.UpperArmR, 1.0 * open * (1 - bite), [0, 0, 1]); turnSide(inst, B.UpperArmR, 0.45 + 0.6 * bite);
      turnSide(inst, B.UpperArmL, -1.0 * open, [0, 0, 1]); turnSide(inst, B.UpperArmL, 0.45);
      if (B.LowerArmR) turnSide(inst, B.LowerArmR, 0.35 * (1 - bite));
      if (B.LowerArmL) turnSide(inst, B.LowerArmL, 0.35);
      const torso = B.Torso ?? B.Chest ?? B.Spine;
      if (bite && torso) turnSide(inst, torso, 0.3 * bite);
    }
    // 抄截：上身照 2D 往前傾（撥球、撿球時彎腰）
    if (st.crouch3d?.lean && (B.Torso ?? B.Chest ?? B.Spine)) turnSide(inst, B.Torso ?? B.Chest ?? B.Spine, st.crouch3d.lean);
    // 投籃（打排球照舊雙手往上推）
    if (C.shoot && B.UpperArmR && B.UpperArmL && st.act === 'shoot') {
      const k = shootArms(clamp(tau / dur));
      turnSide(inst, B.UpperArmR, k.up); if (B.LowerArmR) turnSide(inst, B.LowerArmR, k.bend);
      turnSide(inst, B.UpperArmL, k.gUp); if (B.LowerArmL) turnSide(inst, B.LowerArmL, k.gBend);
    } else if (C.shoot && B.UpperArmR && B.UpperArmL) {
      const u = clamp(tau / dur), lift = EZ.io(clamp(u / 0.3)) * (1 - EZ.io(clamp((u - 0.75) / 0.25))), push = EZ.o(clamp((u - 0.4) / 0.18)) * (1 - EZ.io(clamp((u - 0.75) / 0.25)));
      for (const sd of ['R', 'L']) {
        turnSide(inst, B['UpperArm' + sd], lift * 1.2 + push * 1.6);
        if (B['LowerArm' + sd]) turnSide(inst, B['LowerArm' + sd], lift * 1.1 * (1 - push));
      }
    }
    // 盤球點球、足球花式（compile.js 算好的角度）：前腳抬起、胸口停球時上身往後仰
    if (st.legKick && B.UpperLegR) {
      turnHip(inst, 'R', st.legKick.hip);
      turnKnee(inst, 'R', -st.legKick.knee);
      const torso = B.Torso ?? B.Chest ?? B.Spine;
      if (st.legKick.lean && torso) turnSide(inst, torso, st.legKick.lean);
      fixShoes(inst);
    }
    // 游泳（自由式）：兩隻手一前一後整圈划水，腳上下打水，頭抬起來看前面（和 2D 的 rig.js 同一個節奏）
    if (C.swim && st.swim > 0) {
      const ph = t * 5.2, k = st.swim, TAU2 = Math.PI * 2;
      if (B.UpperArmR) turnSide(inst, B.UpperArmR, (Math.PI - (ph % TAU2)) * k);
      if (B.UpperArmL) turnSide(inst, B.UpperArmL, (Math.PI - ((ph + Math.PI) % TAU2)) * k);
      turnHip(inst, 'R', 0.3 * Math.sin(ph * 2) * k);
      turnHip(inst, 'L', -0.3 * Math.sin(ph * 2) * k);
      if (B.Head) turnSide(inst, B.Head, -1.0 * k);
      fixShoes(inst);
    }
    // 堆沙堡：兩隻手輪流往下拍（build 是手往前伸的基本角度）
    if (C.build !== undefined && B.UpperArmR && B.UpperArmL) {
      const ph = t * 7;
      turnSide(inst, B.UpperArmR, C.build + 0.45 * Math.max(0, Math.sin(ph)));
      turnSide(inst, B.UpperArmL, C.build + 0.45 * Math.max(0, -Math.sin(ph)));
    }
    // 騎水上摩托車：雙手往前伸、握著把手
    if (C.ride && B.UpperArmR && B.UpperArmL) {
      const k = clamp(st.surf ?? 1);
      const w = C.paddle ? Math.sin(t * Math.PI * 2 / KAYAK_STROKE) : 0;
      // 划獨木舟：腿往下壓一點，整條藏在船身裡（不從船頭露出來）
      if (C.paddle) { turnHip(inst, 'R', -0.35 * k); turnHip(inst, 'L', -0.35 * k); fixShoes(inst); }
      // 騎腳踏船：兩腳輪流踩（大腿上下、膝蓋一彎一伸，左右差半圈）
      if (C.pedal) {
        const p = t * Math.PI * 2 / PEDAL_STROKE;
        turnHip(inst, 'R', 0.3 * Math.sin(p) * k); turnKnee(inst, 'R', -0.45 * (1 - Math.cos(p)) * k);
        turnHip(inst, 'L', -0.3 * Math.sin(p) * k); turnKnee(inst, 'L', -0.45 * (1 + Math.cos(p)) * k);
        fixShoes(inst);
      }
      for (const sd of ['R', 'L']) { turnSide(inst, B['UpperArm' + sd], (C.paddle ? 1.0 + (sd === 'R' ? 0.35 : -0.35) * w : 0.75) * k); if (B['LowerArm' + sd]) turnSide(inst, B['LowerArm' + sd], 0.35 * k); }
    }
    // 衝浪：兩腳前後張開、膝蓋彎，前手往前、後手往後張開保持平衡，身體跟著浪輕輕晃
    if (C.surf && B.UpperArmR && B.UpperArmL) {
      const w = Math.sin(t * 2.3);
      turnSide(inst, B.UpperArmR, 1.25 + 0.12 * w); turnSide(inst, B.UpperArmR, 0.35, [0, 0, 1]);
      turnSide(inst, B.UpperArmL, -0.9 - 0.12 * w); turnSide(inst, B.UpperArmL, -0.35, [0, 0, 1]);
      turnHip(inst, 'R', 0.45);
      turnHip(inst, 'L', -0.3);
      turnKnee(inst, 'R', -0.35); turnKnee(inst, 'L', -0.25);
      fixShoes(inst);
    }
    // 立槳：右手在上（握槳頂端的握把，舉在胸前上方），左手在下往前伸（握桿子中段），從前面往後拉
    if (C.sup && B.UpperArmR && B.UpperArmL) {
      const pull = supPull(t), k = clamp(st.surf ?? 1);
      turnSide(inst, B.UpperArmR, lerp(1.9, 1.45, pull) * k); if (B.LowerArmR) turnSide(inst, B.LowerArmR, 0.9 * k);
      turnSide(inst, B.UpperArmL, lerp(1.2, 0.25, pull) * k); if (B.LowerArmL) turnSide(inst, B.LowerArmL, 0.25 * k);
      turnSide(inst, B.UpperArmR, 0.25 * k, [0, 0, 1]); turnSide(inst, B.UpperArmL, -0.2 * k, [0, 0, 1]);
      turnKnee(inst, 'R', -0.2 * k); turnKnee(inst, 'L', -0.2 * k); turnHip(inst, 'R', 0.1 * k); turnHip(inst, 'L', 0.1 * k);
      fixShoes(inst);
    }
    // 放風箏：右手往風箏的方向舉高（往後上方時轉過頭頂），手肘微彎
    if (st.kite?.arm > 0 && B.UpperArmR) { const k = Math.min(1, st.kite.arm); turnSide(inst, B.UpperArmR, KITE_OUT * k, [0, 0, 1]); turnSide(inst, B.UpperArmR, Math.min(2.6, st.kite.arm) * 0.85); }
    // 接飛盤：右手往前上方伸出去
    // 接球：手臂照 2D 算好的角度（準備、伸手對準球、往身體收、放下；雙手接胸前傳球，單手接飛盤），頭跟著球抬起、低下
    if (st.catchArms && B.UpperArmR) {
      // straight：待機姿勢的手肘本來就彎，手舉高（搶籃板）時再往回扳直
      const { two, F, B: Bk, straight = 0, straightB = straight } = st.catchArms, base = 0.15;
      turnSide(inst, B.UpperArmR, F[0] - base); if (B.LowerArmR) turnSide(inst, B.LowerArmR, F[1] * 0.85 - straight);
      if (two && B.UpperArmL) { turnSide(inst, B.UpperArmL, Bk[0] - base); if (B.LowerArmL) turnSide(inst, B.LowerArmL, Bk[1] * 0.85 - straightB); }
    } else if (st.catchK > 0 && B.UpperArmR) { turnSide(inst, B.UpperArmR, 1.5 * st.catchK); if (B.LowerArmR) turnSide(inst, B.LowerArmR, 0.2 * st.catchK); }
    // 灌籃：腿照 2D 的角度（一腳抬膝、一腳往後甩，掛著時前後盪）
    if (C.dunk && st.dunk3d && B.UpperLegR) {
      const mix = 1 - clamp((st.crouch3d ? 1 - st.crouch3d.mix : 0) * 2); // 蹲姿本身腿就是彎的
      for (const [sd, l] of [['R', st.pose.legF], ['L', st.pose.legB]]) { turnHip(inst, sd, l[0] * 1.25 * mix); turnKnee(inst, sd, -l[1] * 0.85 * mix); }
      fixShoes(inst);
    }
    playPose(inst, st);
    // 坐在地上（沙灘墊）：坐下的動畫是坐椅子的姿勢，小腿往前轉到和大腿一樣平，腿伸直
    const fl = st.pose?.floor ? clamp(st.pose.sitK ?? 0) : 0;
    if (fl) { turnKnee(inst, 'R', 1.4 * fl); turnKnee(inst, 'L', 1.4 * fl); fixShoes(inst); }
    // 踢：大腿往後抬、膝蓋彎，一半的時間用力往前踢直，再收回（和 2D 的 rig.js 同一個節奏）
    if (C.kick && B.UpperLegR) {
      const u = clamp(tau / dur), wind = EZ.io(clamp(u / 0.38)), hit = EZ.o(clamp((u - 0.38) / 0.14)), back = EZ.io(clamp((u - 0.68) / 0.32));
      // 繞角色的左右軸轉（每根骨頭自己的軸方向不一定一樣）：正的是往前抬
      turnHip(inst, 'R', lerp(lerp(0, -0.8, wind), 1.3, hit) * (1 - back));
      turnKnee(inst, 'R', -lerp(lerp(0, 1.3, wind), 0.1, hit) * (1 - back));
      fixShoes(inst); // 鞋子是另外的物件：腳動了要重新對位
    }
    bendSkirt(inst);
}
/** 讓骨頭繞角色的左右軸（模型座標的 x 軸）轉 a：正的是往前（腳往前抬、膝蓋往後彎是負的） */
const SIDE = -1; // 模型座標 -x 軸轉正角度是往前（實際畫出來對過方向）
/**
 * 游泳：整個人往前趴平（繞模型的左右軸轉 90 度），身體中段移回原本站的位置，再往上浮 up。
 * len 是身高、up 是離地高度（同一個單位：3D 動畫風用像素、3D 電影風用公尺）；動畫本身已經趴平的（寫實人物的游泳動畫）不再轉。
 */
export function swimBody(inst, st, len, up, flat = false) {
  const k = st.swim ?? 0;
  if (!k) return;
  const { THREE } = T, r = inst.root;
  if (!flat) r.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-SIDE, 0, 0), (Math.PI / 2) * k));
  const d = new THREE.Vector3(0, 1, 0).applyQuaternion(r.quaternion);
  if (!flat) { r.position.x -= d.x * len * 0.5; r.position.z -= d.z * len * 0.5; }
  // 已經趴平的動畫：身體在原本骨盆的高度，往下移到水面
  r.position.y += up + (flat ? -len * 0.5 : len * 0.1) * k;
}
/**
 * 膝蓋轉 a（和 turnSide 一樣的方向）。有些骨架的腳是 IK 目標、不在小腿底下（3D 動畫風的人物：FootR 掛在根骨頭上），
 * 只轉小腿的話腳會留在原地、小腿被拉長，所以腳也跟著繞膝蓋轉過去
 */
function turnKnee(inst, sd, a) { turnLeg(inst, inst.bones['LowerLeg' + sd], inst.bones['Foot' + sd], a); }
/** 大腿轉 a（和 turnSide 一樣的方向）：腳是 IK 目標、不在大腿底下的骨架，腳也跟著繞髖關節轉過去（踢球時腳掌才會離地，腿不會被拉長變形） */
function turnHip(inst, sd, a) { turnLeg(inst, inst.bones['UpperLeg' + sd], inst.bones['Foot' + sd], a); }
function turnLeg(inst, bone, foot, a) {
  if (!bone || !a) return;
  const { THREE } = T;
  let under = false;
  for (let o = foot?.parent; o; o = o.parent) if (o === bone) { under = true; break; }
  const pivot = bone.getWorldPosition(new THREE.Vector3()), at = foot && !under ? foot.getWorldPosition(new THREE.Vector3()) : null;
  turnSide(inst, bone, a);
  if (!at) return;
  if (!inst.turned.has(foot)) inst.turned.set(foot, foot.quaternion.clone());
  (inst.moved ??= new Map()); if (!inst.moved.has(foot)) inst.moved.set(foot, foot.position.clone());
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(SIDE, 0, 0).applyQuaternion(inst.root.getWorldQuaternion(new THREE.Quaternion())), a);
  foot.position.copy(foot.parent.worldToLocal(at.sub(pivot).applyQuaternion(q).add(pivot)));
  const pq = foot.parent.getWorldQuaternion(new THREE.Quaternion());
  foot.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));
  foot.updateMatrixWorld(true);
}
/** 獨木舟划一下（左右各一槳）的秒數（和 compile.js 的 KAYAK.stroke、rig.js 一樣） */
export const KAYAK_STROKE = 1.3;
/** 放風箏：手臂先往外打開一點再往前上舉，才不會舉到臉前面 */
const KITE_OUT = 1.0;
function turnSide(inst, bone, a, ax = [SIDE, 0, 0]) {
  if (!a || !bone.parent) return;
  const { THREE } = T;
  (inst.turned ??= new Map());
  if (!inst.turned.has(bone)) inst.turned.set(bone, bone.quaternion.clone());
  inst.root.updateMatrixWorld(true);
  const rootQ = inst.root.getWorldQuaternion(new THREE.Quaternion());
  const parentQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  // 模型座標的 x 軸換到父骨頭的座標裡
  const axis = new THREE.Vector3(...ax).applyQuaternion(rootQ).applyQuaternion(parentQ.invert()).normalize();
  bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, a));
  bone.updateMatrixWorld(true);
}

/**
 * 坐下動畫最後一格的骨盆位置（模型自己的座標，還沒縮放、旋轉；每個角色只算一次）：坐上椅子時把骨盆對準椅面。
 * 量的時候會動到骨架與根節點，要在這一格擺姿勢、定位置之前呼叫。
 */
/** 盪鞦韆、溜滑梯、爬梯子的手腳（compile.js 的 st.play），疊在坐姿、站姿上 */
/** 坐在攀爬架頂端歡呼：雙手往前上方舉，從側面看手在臉的前方，不會擋到臉 */
const TOP_AIM = { up: [0.45, 0.3, 0.9], lo: [0.3, 0.75, 0.7] };
/** 溜滑梯往下滑時歡呼：手肘往前、前臂往上舉高，手在臉的前方；身體往前傾 a，手臂往回轉同樣的角度，才不會越滑越低 */
const wheeAim = (a) => { const c = Math.cos(a), n = Math.sin(a), back = ([x, y, z]) => [x, y * c + z * n, z * c - y * n]; return { up: back([0.35, 0.2, 1]), lo: back([0.15, 0.8, 0.8]) }; };
const GRIP_AIM = { up: [0.4, -0.6, 0.7], lo: [-0.15, -0.1, 1] };
const ROPE_AIM = { up: [0.85, -0.5, 0.12], lo: [0.02, 0.98, 0.1] }, SLIDE_AIM = { up: [0.55, -0.45, 0.7], lo: [0.1, 0.1, 1] };
function playPose(inst, st) {
  const pl = st.play, B = inst.bones;
  if (!pl || inst.animal || !B.UpperArmR || !B.UpperArmL) return;
  const torso = B.Torso ?? B.Chest ?? B.Spine;
  if (pl.kind === 'swing') {
    const q = (pl.pump + 1) / 2;
    if (torso) turnSide(inst, torso, 0.16 * pl.pump * pl.k);
    aimArms(inst, ROPE_AIM, pl.k);
    for (const sd of ['R', 'L']) turnKnee(inst, sd, lerp(-0.35, 1.1, q) * pl.k);
    fixShoes(inst);
  } else if (pl.kind === 'seesaw') {
    aimArms(inst, GRIP_AIM, pl.k);
    for (const sd of ['R', 'L']) { turnHip(inst, sd, lerp(0.25, -0.45, pl.q) * pl.k); turnKnee(inst, sd, lerp(-0.35, 0.25, pl.q) * pl.k); }
    fixShoes(inst);
  } else if (pl.kind === 'springer') {
    if (torso) turnSide(inst, torso, 0.18 * pl.q * pl.k);
    aimArms(inst, GRIP_AIM, pl.k);
    for (const sd of ['R', 'L']) turnHip(inst, sd, -0.25 * pl.k);
    fixShoes(inst);
  } else if (pl.kind === 'sandbox') {
    // 坐在沙坑裡腿往前伸，身體往前，兩手輪流往下拍沙子
    if (torso) turnSide(inst, torso, -0.32 * pl.k);
    aimArms(inst, GRIP_AIM, pl.k);
    for (const [sd, d] of [['R', 1], ['L', -1]]) turnSide(inst, B['UpperArm' + sd], 0.6 * Math.max(0, Math.sin(pl.tau * 7) * d) * pl.k);
  } else if (pl.kind === 'dome' && pl.phase !== 'climb') {
    // 坐在攀爬架頂端：雙手舉高搖一搖，小腿輕輕晃
    aimArms(inst, TOP_AIM, pl.wave * pl.k);
    for (const [sd, d] of [['R', 1], ['L', -1]]) { turnHip(inst, sd, -0.2 * pl.k); turnKnee(inst, sd, 0.22 * d * pl.sway * pl.k); if (pl.wave) turnSide(inst, B['UpperArm' + sd], 0.16 * d * Math.sin(pl.tau * 7) * pl.wave); }
    fixShoes(inst);
  } else if (pl.phase === 'climb') {
    const w = Math.sin(pl.rungs * Math.PI), k = 1 - pl.step;
    for (const [sd, d] of [['R', 1], ['L', -1]]) {
      const up = (0.5 + 0.5 * w * d) * k;
      const cr = (pl.crouch ?? 0) * k;
      turnHip(inst, sd, 1.0 * up + 0.6 * cr); turnKnee(inst, sd, -1.2 * up - 0.95 * cr);
      turnSide(inst, B['UpperArm' + sd], (1.75 - 0.4 * w * d) * k); if (B['LowerArm' + sd]) turnSide(inst, B['LowerArm' + sd], 0.35 * k);
    }
    fixShoes(inst);
  } else if (pl.k > 0) {
    if (torso) turnSide(inst, torso, (0.12 + 0.6 * (pl.a ?? 0)) * pl.k);
    aimArms(inst, SLIDE_AIM, pl.k * (1 - (pl.arms ?? 0)));
    if (pl.arms) aimArms(inst, wheeAim(pl.a ?? 0), pl.arms * pl.k);
  }
}
/**
 * 爬攀爬架：雙手抓在橫桿上（兩段手臂的反向運動）。grips 是右手、左手在父座標的位置，footY 是腳踩的高度，h 身高。
 * 蹲低後先把整個人放下來讓腳踩到架子；手臂還是搆不到時，整個人往橫桿靠過去一點
 */
export function gripBars(inst, k, grips, footY, h) {
  const B = inst.bones, { THREE } = T, arms = [['R', grips[0]], ['L', grips[1]]].map(([s, g]) => ({ up: B['UpperArm' + s], lo: B['LowerArm' + s], fist: B['Fist' + s] ?? B['Hand' + s] ?? B['Wrist' + s], g }));
  if (!k || inst.animal || arms.some((a) => !a.up || !a.lo || !a.fist)) return;
  const P = (b) => b.getWorldPosition(new THREE.Vector3()), par = inst.root.parent, W = (v) => (par ? par.localToWorld(v.clone()) : v.clone());
  inst.root.updateMatrixWorld(true);
  const feet = [B.FootL, B.FootR].filter(Boolean).map((b) => P(b).y);
  const move = (d) => { const a = inst.root.getWorldPosition(new THREE.Vector3()).add(d); inst.root.position.copy(par ? par.worldToLocal(a) : a); inst.root.updateMatrixWorld(true); };
  const unit = W(new THREE.Vector3(0, h, 0)).sub(W(new THREE.Vector3())).length();
  if (feet.length) move(new THREE.Vector3(0, Math.min(0, W(new THREE.Vector3(0, footY, 0)).y + unit * 0.05 - Math.min(...feet)) * k, 0));
  for (const a of arms) { const s = P(a.up), e = P(a.lo); a.l1 = s.distanceTo(e); a.l2 = e.distanceTo(P(a.fist)); a.t = W(a.g); a.t.z = (a.t.z + s.z) / 2; }
  // 搆不到的部分：整個人往手的方向靠過去（最多身高的 0.15）
  const need = arms.map((a) => { const v = a.t.clone().sub(P(a.up)); v.z = 0; const d = v.length(); return v.multiplyScalar(Math.max(0, d - (a.l1 + a.l2) * 0.96) / (d || 1)); }).sort((a, b) => b.length() - a.length())[0];
  move(need.clampLength(0, unit * 0.15).multiplyScalar(k));
  reachArms(inst, arms, k);
}
/** 兩段手臂的反向運動：手伸到 a.t（世界座標），手肘朝下 */
function reachArms(inst, arms, k) {
  const { THREE } = T, P = (b) => b.getWorldPosition(new THREE.Vector3());
  const inv = inst.root.getWorldQuaternion(new THREE.Quaternion()).invert();
  for (const a of arms) {
    const s = P(a.up), v = a.t.clone().sub(s), d = Math.max(Math.abs(a.l1 - a.l2) + 1e-4, Math.min(v.length(), (a.l1 + a.l2) * 0.999)), n = v.normalize();
    const along = (a.l1 ** 2 - a.l2 ** 2 + d * d) / (2 * d), off = Math.sqrt(Math.max(0, a.l1 ** 2 - along ** 2)), pole = new THREE.Vector3(0, -1, 0); pole.addScaledVector(n, -pole.dot(n)).normalize();
    const e = s.clone().addScaledVector(n, along).addScaledVector(pole, off), t = s.clone().addScaledVector(n, d);
    aimBone(inst, a.up, e.clone().sub(s).applyQuaternion(inv).normalize(), k);
    aimBone(inst, a.lo, t.sub(P(a.lo)).applyQuaternion(inv).normalize(), k);
  }
  inst.root.updateMatrixWorld(true);
  fixShoes(inst);
}
/** 灌籃時轉得更側面（0～1），腿一前一後張開才看得出來 */
export const dunkSide = (st) => (st.dunk3d ? st.dunk3d.rise * (1 - st.dunk3d.fall) : 0);
/**
 * 灌籃的身體位置與手（compile.js 的 st.dunk3d）。3D 人物的身高、手長和 2D 不一樣，所以用模型自己的肩膀高度與手臂長度算：
 * 扣籃時肩膀到籃框的高度、手臂往前伸到籃框上；掛框時手臂往上拉直。to(x, y) 把 2D 舞台座標換成世界座標；要在定好根節點的位置後呼叫
 */
export function dunkBody(inst, st, to) {
  const D = st.dunk3d, B = inst.bones, { THREE } = T;
  if (!D || inst.animal || !B.UpperArmR || !B.UpperArmL) return;
  const P = (b) => b.getWorldPosition(new THREE.Vector3()), arm = (s) => ({ up: B['UpperArm' + s], lo: B['LowerArm' + s], fist: B['Fist' + s] ?? B['Hand' + s] ?? B['Wrist' + s] });
  const R = arm('R'), L = arm('L');
  if (![R, L].every((a) => a.lo && a.fist)) return;
  inst.root.updateMatrixWorld(true);
  for (const a of [R, L]) { const e = P(a.lo); a.l1 = P(a.up).distanceTo(e); a.l2 = e.distanceTo(P(a.fist)); }
  const len = R.l1 + R.l2, sh = P(R.up).add(P(L.up)).multiplyScalar(0.5), f = st.facing;
  const slam = to(D.sx, D.sy), grip = to(D.gx, D.gy), z = lerp(sh.z, grip.z, D.rise * (1 - D.fall));
  // 肩膀該在哪裡：扣籃時在籃框後上方，掛框時在手的下面
  const wx = lerp(slam.x - f * len * 0.8, grip.x - f * len * 0.42, D.sag), wy = lerp(slam.y - len * 0.42, grip.y - len * 0.88, D.sag), k = D.rise * (1 - D.fall);
  const a = P(inst.root); a.x += (wx - sh.x) * k * k; a.y += (wy - sh.y) * k; a.z += z - sh.z;
  inst.root.position.copy(inst.root.parent ? inst.root.parent.worldToLocal(a) : a);
  inst.root.updateMatrixWorld(true);
  const wide = len * 0.22, side = Math.sign(P(R.up).z - P(L.up).z) || 1;
  R.t = slam.clone().lerp(grip, D.g); R.t.z += side * wide * D.g;
  L.t = grip.clone(); L.t.z -= side * wide;
  if (D.q > 0) reachArms(inst, [R], D.q);
  if (D.gb > 0) reachArms(inst, [L], D.gb);
}
/**
 * 盪鞦韆：兩手各握住自己那一側的繩子，高度在肩膀旁邊。lines 是兩條繩子的 [上端, 座墊]（父座標）
 */
export function gripRopes(inst, k, lines) {
  const B = inst.bones, { THREE } = T, par = inst.root.parent, P = (b) => b.getWorldPosition(new THREE.Vector3()), W = (v) => (par ? par.localToWorld(v.clone()) : v.clone());
  const arms = ['R', 'L'].map((s) => ({ up: B['UpperArm' + s], lo: B['LowerArm' + s], fist: B['Fist' + s] ?? B['Hand' + s] ?? B['Wrist' + s] }));
  if (!k || inst.animal || arms.some((a) => !a.up || !a.lo || !a.fist)) return;
  inst.root.updateMatrixWorld(true);
  const L = lines.map(([a, b]) => { const p = W(a), d = W(b).sub(p); return { p, d: d.normalize() }; }).sort((a, b) => b.p.z - a.p.z);
  arms.sort((a, b) => P(b.up).z - P(a.up).z);
  arms.forEach((a, i) => {
    const s = P(a.up), e = P(a.lo); a.l1 = s.distanceTo(e); a.l2 = e.distanceTo(P(a.fist));
    const { p, d } = L[i], near = p.clone().addScaledVector(d, s.clone().sub(p).dot(d)), gap = near.distanceTo(s), r = (a.l1 + a.l2) * 0.8;
    a.t = near.addScaledVector(d, -Math.min(a.l1 * 0.15, Math.sqrt(Math.max(0, r * r - gap * gap))));
  });
  reachArms(inst, arms, k);
}
/** 四腳動物的腿、脖子骨頭（兩種骨架的名稱不同）；不是四腳動物回傳 null */
function quadRig(inst) {
  if (inst.rig4 !== undefined) return inst.rig4;
  const B = inst.bones, one = (...n) => n.map((x) => B[x]).find(Boolean), legs = [];
  for (const s of ['L', 'R']) for (const f of ['Back', 'Front']) legs.push({ front: f === 'Front', hip: one(f + 'Leg' + s, f + 'Shoulder' + s), low: one(f + 'LowerLeg' + s, f + 'LowLeg' + s), foot: one('IK' + f + 'Leg' + s, f + 'Foot' + s) });
  return (inst.rig4 = inst.animal && legs.every((l) => l.hip) ? { legs, nod: ['Neck1', 'Neck2', 'Neck3', 'Neck', 'Head'].map((n) => B[n]).filter(Boolean) } : null);
}
/** 轉腿；有些骨架的腳不接在小腿上（IK 控制點），要自己跟著小腿走 */
function turnPaw(inst, L, a) {
  const { THREE } = T, free = L.foot && L.low && (() => { for (let o = L.foot; o; o = o.parent) if (o === L.low) return false; return true; })();
  const rel = free ? L.low.matrixWorld.clone().invert().multiply(L.foot.matrixWorld) : null;
  turnSide(inst, L.hip, a);
  if (!rel) return;
  (inst.moved ??= new Map()); if (!inst.moved.has(L.foot)) inst.moved.set(L.foot, L.foot.position.clone());
  if (!inst.turned.has(L.foot)) inst.turned.set(L.foot, L.foot.quaternion.clone());
  L.hip.updateMatrixWorld(true);
  L.foot.parent.matrixWorld.clone().invert().multiply(L.low.matrixWorld).multiply(rel).decompose(L.foot.position, L.foot.quaternion, new THREE.Vector3());
  L.foot.updateMatrixWorld(true);
}
/** 坐直時屁股碰到座墊的那一點（根節點的座標）：不算腿、尾巴，立起來之後最低的地方。每個角色只算一次 */
function rumpOf(inst, up) {
  if (inst.rump) return inst.rump;
  const { THREE } = T, v = new THREE.Vector3(), skip = new Set(), pts = [];
  for (const o of [...(inst.quad?.legs.map((l) => l.hip) ?? []), ...(inst.quad?.tail ?? [])]) o?.traverse?.((c) => skip.add(c));
  const dy = -Math.cos(up), dz = -Math.sin(up);
  inst.root.updateMatrixWorld(true);
  inst.root.traverse((o) => {
    if (!o.isMesh || skip.has(o)) return;
    const pos = o.geometry.attributes.position, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    const limb = o.isSkinnedMesh ? o.skeleton.bones.map((b) => /Leg|Foot|Tail|^FF|Ear/.test(b.name)) : null;
    for (let i = 0; i < pos.count; i++) {
      if (limb) { let w = 0; for (let j = 0; j < 4; j++) if (limb[si.getComponent(i, j)]) w += sw.getComponent(i, j); if (w > 0.4) continue; }
      o.getVertexPosition(i, v); inst.root.worldToLocal(o.localToWorld(v));
      pts.push(v.clone());
    }
  });
  const tailed = inst.quad || Object.keys(inst.bones).some((n) => /Tail/.test(n));
  const best = pts.reduce((m, q) => (q.y * dy + q.z * dz > m.y * dy + m.z * dz ? q : m)).clone();
  if (!tailed) { // 沒有尾巴骨頭的模型（豬、巴哥）：最低點是最後緣的捲尾巴，坐的位置往身體重心移一點，才不會掛在座墊前面
    const f = (q) => q.y * dz - q.z * dy, m = (pts.reduce((n, q) => n + f(q), 0) / pts.length - f(best)) * 0.6;
    best.y += m * dz; best.z -= m * dy;
  }
  return (inst.rump = new THREE.Vector3(0, best.y, best.z));
}
const SIT_UP = 1.05;
/** 四腳動物坐在各種遊樂設施上時，前腳、後腿往前抬多少（弧度；d 左右腳 ±1） */
const SIT_LEGS = {
  swing: (pl) => ({ hind: 0.12 + 0.25 * pl.pump, front: () => -0.3 }), // 往前盪時後腿往前伸，往後盪時往後收
  seesaw: (pl) => ({ hind: lerp(0.4, 0.1, pl.q), front: () => -0.1 }), // 低的時候腿抬高才不會插進地面
  springer: (pl) => ({ hind: 0.05, front: () => -0.1 * pl.q }),
  slide: (pl) => ({ hind: 0.5 - 0.6 * pl.a, front: () => -0.2 + 0.6 * (pl.arms ?? 0) }), // 溜下來時前腳舉高
  dome: (pl) => ({ hind: 0.2, front: (d) => -0.3 + (0.5 + 0.2 * d * Math.sin(pl.tau * 7)) * pl.wave }), // 在頂端揮前腳
  sandbox: (pl) => ({ hind: 0.5, front: (d) => -0.35 + 0.45 * Math.sin(pl.tau * 7) * d }), // 兩隻前腳輪流拍沙子
};
/** 頭轉回來看前方（身體立起來 a） */
function nodDown(inst, R, a) {
  if (inst.quad) R.nod.forEach((o) => { o.rotation.x += a / R.nod.length; });
  else for (const b of R.nod) turnSide(inst, b, -a / R.nod.length);
}
/**
 * 四腳動物玩遊樂設施：坐著時身體立起來、屁股放在座位上（seat，父座標），腿自然往前伸，頭轉回來看前方；
 * 爬的時候頭朝上，身體順著梯子、弧形（st.play.slope），剛離地時傾斜少一點，後腳才不會插進地面（up 離地多高、h 身高）。
 * 要在 tiltRide 之前呼叫；回傳 tiltRide 要用的傾斜
 */
export function rideAnimal(inst, st, seat, up, h) {
  const pl = st.play, R = inst.quad ?? quadRig(inst), tilt = st.tilt ?? 0;
  if (!R) return tilt;
  if (pl.phase === 'climb') {
    const a = Math.min(pl.slope ?? 0, Math.asin(clamp(up / (0.35 * h))));
    inst.root.rotateX(-a); nodDown(inst, R, a * 0.4);
    if (st.lift) inst.root.position.x += st.facing * 20 * Math.sin(a) * (up / st.lift); // 腳掌貼到梯子、橫桿上（up / lift：這個畫風一像素多長）
    return 0;
  }
  const k = pl.k, L = SIT_LEGS[pl.kind]?.(pl);
  if (!k || !L) return tilt;
  const rump = rumpOf(inst, SIT_UP), { THREE } = T;
  inst.root.rotateX(-SIT_UP * k);
  inst.root.updateMatrixWorld(true);
  R.legs.forEach((l, i) => {
    const a = (l.front ? L.front((inst.quad ? l.side > 0 : i > 1) ? 1 : -1) : L.hind) * k;
    if (inst.quad) l.hip.rotation.x -= a; else turnPaw(inst, l, a);
  });
  nodDown(inst, R, SIT_UP * 0.9 * k);
  inst.root.updateMatrixWorld(true);
  const now = inst.root.localToWorld(rump.clone()); if (inst.root.parent) inst.root.parent.worldToLocal(now);
  inst.root.position.add(new THREE.Vector3(seat.x - now.x, seat.y - now.y, 0).multiplyScalar(k));
  return pl.kind === 'slide' ? tilt * 0.4 : tilt; // 溜下來時身體往後仰一點
}
/** 3D 動畫風的鞦韆轉多少（drawSolid） */
const RIDE_YAW = 0.2;
/** 3D 動畫風：靠鏡頭那條繩子和人物一起算圖，才會在身體前面、手握得到（整座鞦韆畫在人物後面） */
const ropePool = [];
function nearRope(i, line) {
  const { THREE } = T, d = line[1].clone().sub(line[0]);
  const o = (ropePool[i] ??= new THREE.Mesh(new THREE.CylinderGeometry(1.8 * CHAR_SCALE, 1.8 * CHAR_SCALE, 1, 12), smoothMat('#8a969e')));
  o.visible = true; o.scale.set(1, d.length(), 1); o.position.copy(line[0]).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  scene.add(o);
}
/** 溜滑梯、鞦韆：整個人繞 pivot（屁股，父座標）往面向的方向低頭 tilt */
export function tiltRide(inst, st, pivot) {
  const a = -(st.tilt ?? 0) * st.facing;
  if (!a) return;
  const { THREE } = T, ax = new THREE.Vector3(0, 0, 1);
  inst.root.position.sub(pivot).applyAxisAngle(ax, a).add(pivot);
  inst.root.rotateOnWorldAxis(ax, a);
}

export function seatPelvis(inst, height, act = 'sit') {
  // 坐椅子（sit）和騎乘（水上摩托車等，用自己的坐姿片段）的骨盆位置分開量
  inst.seats ??= {};
  if (inst.seats[act] !== undefined) return inst.seats[act];
  const pelvis = inst.bones.Body ?? inst.bones.Hips;
  if (!pelvis || !inst.table?.[act]) return (inst.seats[act] = null);
  applyPose(inst, { act, seat: true, tau: 30, dur: 30, facing: 1, pose: {} }, 0, height);
  inst.root.position.set(0, 0, 0); inst.root.rotation.set(0, 0, 0); inst.root.scale.setScalar(1);
  inst.root.updateMatrixWorld(true);
  return (inst.seats[act] = inst.root.worldToLocal(pelvis.getWorldPosition(new T.THREE.Vector3())));
}

/**
 * 躺下、倒地時身體不陷進地面：量蒙皮網格（已套骨架）最低點，低於地面就整個抬上來。
 * groundY：地面在根節點父座標的 y；height：身高（同一個座標單位）。站著時腳底本來就略低於地面約 1%，扣掉這段
 */
export function liftLying(inst, st, groundY, height) {
  if (inst.animal || !T || !(LIE.has(st.act) || (LIE.has(st.prevAct) && (st.tau ?? 0) < 1))) return;
  inst.root.updateMatrixWorld(true);
  const box = new T.THREE.Box3().setFromObject(inst.root, true);
  const sink = groundY - box.min.y - height * 0.012;
  if (sink > 0) { inst.root.position.y += sink; inst.root.updateMatrixWorld(true); }
}

/** 角色的朝向（繞 y 軸）：side 是側面偏離正面的角度；轉身時 sx 從 -1 經過 0 到 1，模型跟著轉過正面；轉圈、跳舞另外加 */
export function poseYaw(inst, st, side) {
  const sx = st.pose?.sx ?? 1, tau = st.tau ?? 0, C = inst.table[st.act] ?? inst.table.idle;
  let yaw = st.facing * side * Math.sign(sx || 1);
  if (Math.abs(sx) < 1) yaw = st.facing * lerp(-side, side, (sx + 1) / 2);
  if (C.spin) yaw += EZ.io(clamp(tau / Math.max(0.3, st.dur ?? 1))) * Math.PI * 2;
  if (C.dance) yaw += Math.sin(tau * 4) * 0.5;
  return yaw;
}

/**
 * 畫全部 3D 角色。states：[{ ch, st }]（已由 owns3d 篩過）；cast：整個卡司（分配模型用）。
 * 回傳每個角色的錨點（頭、手、頭頂）給對話框與特效用。
 * ctx 的變換矩陣是目前鏡頭（世界座標 → 畫布），依它設定正交相機，讓 3D 畫面和 2D 背景完全對齊。
 */
export function drawPeople3d(ctx, states, t, drawHeld, cast, opt = {}) {
  const anchors = {};
  const big = opt.scale ?? 1;
  if (!T || !states.length) return anchors;
  const { THREE } = T;
  const roles = assign(cast ?? states.map((s) => s.ch));
  const list = states.map((s, i) => {
    const a = roles.get(s.ch.id), b = a ? null : standInFor(s.ch);
    return { ...s, a: b ? { ...b, seed: i + 1 } : a };
  }).filter((s) => s.a && (s.a.beast || s.a.cat || lib.models[s.a.file]));
  if (!list.length) return anchors;
  const heightOf = ({ ch, a }) => a.beast || a.cat ? standInPx(ch, a) : Math.min((a.animal ? ANIMALS[a.model].h : PERSON_H) * big, opt.maxH ?? Infinity, a.animal ? lenCap(a.model, sizeK(ch) * CHAR_SCALE) : Infinity) * sizeK(ch) * CHAR_SCALE;
  const cw = ctx.canvas.width, chh = ctx.canvas.height;
  const m = ctx.getTransform();
  // 只畫包住所有角色的矩形（畫布像素，取 64 的倍數，尺寸不常變就不用重新配置），比整張畫面省很多
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity;
  for (const s of list) {
    const h = heightOf(s), wide = s.a.animal ? 1.6 : 0.9, pad = opt.outline ? opt.outline * 2 / m.a : 0;
    x0 = Math.min(x0, s.st.x - h * wide - pad); x1 = Math.max(x1, s.st.x + h * wide + pad); y0 = Math.min(y0, GROUND - h * (s.st.play && s.a.animal ? 2 : 1.5) - ((s.ch.critter ? CRITTERS[s.ch.critter]?.lift ?? 0 : 0) + (s.ch.swimY ?? 0) + Math.max(0, s.st.rebLift ?? 0) + (s.st.dunk3d ? Math.max(0, s.st.pose?.bodyY ?? 0) + 60 : 0) + 12) * sizeK(s.ch) * CHAR_SCALE - (s.st.lift ?? 0) - pad);
  }
  const Q = 64;
  const px0 = clamp(Math.floor((x0 * m.a + m.e) / Q) * Q, 0, cw), px1 = clamp(Math.ceil((x1 * m.a + m.e) / Q) * Q, 0, cw);
  const py0 = clamp(Math.floor((y0 * m.d + m.f) / Q) * Q, 0, chh), py1 = chh;
  if (px1 - px0 < 8 || py1 - py0 < 8) return anchors;
  setup(px1 - px0, py1 - py0);
  // 這個矩形對應的世界座標；three 的 y 朝上，所以世界的 y 取負號
  camera.left = (px0 - m.e) / m.a; camera.right = (px1 - m.e) / m.a;
  camera.top = -((py0 - m.f) / m.d); camera.bottom = -((py1 - m.f) / m.d);
  camera.updateProjectionMatrix();
  for (const inst of pool.values()) inst.root.visible = false;
  for (const o of ropePool) o.visible = false;
  let ropes = 0;
  const looks = lookTargets(list, t);
  const v = new THREE.Vector3();
  const world = (bone) => { bone.getWorldPosition(v); return [v.x, -v.y]; };
  for (const s of list) {
    const { ch, st, a } = s;
    const inst = instance(ch, a, opt.toon);
    const S = sizeK(ch) * CHAR_SCALE;
    const height = heightOf(s);
    const k = height * inst.unit;
    // 坐在椅子、沙發、長椅上：骨盆對準 2D 椅面（SEAT_H），坐下、站起來的過程跟著 sitK 移過去
    const sk = (st.seat || st.play || st.ride === 'jetski' || st.ride === 'kayak' || st.ride === 'banana' || st.ride === 'pedal') && !inst.animal ? clamp(st.pose?.sitK ?? 0) : 0;
    const pel = sk > 0 ? seatPelvis(inst, height, st.seat ? 'sit' : st.play?.kind ?? st.act) : null;
    if (inst.pose) { const hm = height / PX_M / CHAR_SCALE; inst.pose(st, t, hm, height / hm); } // 程式組的動物、貓：動作由程式產生（hm 公尺，U 每公尺幾像素）
    else applyPose(inst, looks.has(ch.id) ? { ...st, look: looks.get(ch.id) } : st, t, height);
    const B = inst.bones;
    // 方向：側面偏向鏡頭；轉身時 sx 從 -1 經過 0 到 1，模型跟著轉過正面。動物轉得更側面，看得出身形
    inst.root.rotation.set(0, poseYaw(inst, st, lerp(inst.animal ? Math.PI / 2 - 0.35 : YAW, Math.PI / 2 - 0.3, st.play || st.act === 'pushswing' ? 1 : dunkSide(st))), 0);
    inst.root.scale.setScalar(k); if (a.look) { inst.root.scale.x *= a.look.wk; inst.root.scale.z *= a.look.wk; }
    // 飛行、游動的全身動物離地（critters.js 的 lift，加上海底場景的 swimY），上下輕輕浮動；躺下、坐下時落回地面
    const C = ch.critter ? CRITTERS[ch.critter] : null, flier = C && (C.move === 'fly' || C.move === 'swim');
    const up = ((C?.lift ?? 0) + (ch.swimY ?? 0) + (flier ? Math.sin(t * 2.4) * 12 : 0)) * (1 - clamp((st.pose?.lie ?? 0) + (st.pose?.sit ?? 0)) * 0.85);
    // 海邊游泳：走進背景的海裡，縮小並往上移到海面（和 2D 的 render.js inSea 一樣）
    const kk = st.back ? lerp(1, SEA_K, st.back) : 1, y0 = GROUND - (GROUND - SEA_Y) * (st.back ?? 0);
    if (kk !== 1) inst.root.scale.multiplyScalar(kk);
    inst.root.position.set(st.x + (st.reach3d ?? 0), -(y0 - up * S * kk) + (st.lift ?? 0), 0);
    // 衝浪：和板子一起被浪抬高、繞腳底前後傾斜（和 render.js 的 onBoard 一樣）
    if (st.rebLift) inst.root.position.y += st.rebLift * S * kk;
    if (st.surf) { inst.root.position.y += (st.surfUp ?? 0) * S * kk; inst.root.rotateOnWorldAxis(new T.THREE.Vector3(0, 0, 1), -(st.surfTilt ?? 0) * st.facing); }
    swimBody(inst, st, height * kk, (st.swimUp ?? 0) * S * kk);
    liftLying(inst, st, inst.root.position.y, height * kk);
    if (pel) {
      inst.root.updateMatrixWorld(true);
      const now = inst.root.localToWorld(pel.clone());
      inst.root.position.x += (st.x - now.x) * sk;
      // 水上摩托車：座位在海面上（海邊縮小、移到背景的海裡，跟著浪起伏）
      const seatY = st.ride === 'jetski' || st.ride === 'kayak' || st.ride === 'banana' || st.ride === 'pedal' ? -(y0 - ((st.pose?.seatH ?? 0) + (st.surfUp ?? 0) * S) * kk) : -(GROUND - (st.lift ?? 0) - (st.pose?.seatH ?? SEAT_H * CHAR_SCALE));
      inst.root.position.y += (seatY - now.y) * sk;
    }
    if (st.play) {
      const seat = new THREE.Vector3(st.x, (st.lift ?? 0) + (st.pose?.seatH ?? 0) - GROUND, 0);
      tiltRide(inst, inst.animal ? { ...st, tilt: rideAnimal(inst, st, seat, st.lift ?? 0, height) } : st, seat);
    }
    if (st.play?.grips) gripBars(inst, st.play.grip, st.play.grips.map(([gx, gy]) => new THREE.Vector3(gx, gy - GROUND, 0)), (st.lift ?? 0) - GROUND, height);
    if (st.play?.rope) {
      const r = st.play.rope, lines = [1, -1].map((sd) => ropeLine(r, sd, RIDE_YAW).map(([rx, ry, rz]) => new THREE.Vector3(r.x + rx, ry - GROUND, rz)));
      gripRopes(inst, st.play.k, lines); nearRope(ropes++, lines[0]);
    }
    if (st.dunk3d) dunkBody(inst, st, (gx, gy) => { const v = new THREE.Vector3(gx, -gy, 0); return inst.root.parent ? inst.root.parent.localToWorld(v) : v; });
    applyNudge(inst);
    inst.root.visible = true;
    inst.root.updateMatrixWorld(true);
    const head = B.Head ? world(B.Head) : [st.x, GROUND - height * 0.8];
    // 吃東西：左手送到嘴邊（Consume），拿著的食物跟著比較高的那隻手
    const eatL = st.act === 'eat' && B.FistL && B.FistR && world(B.FistL)[1] < world(B.FistR)[1] - height * 0.1;
    const hand = eatL ? world(B.FistL) : B.FistR ? world(B.FistR) : inst.animal ? [head[0] + height * 0.15 * st.facing, head[1] + height * 0.1] : [st.x + 40 * st.facing, GROUND - height * 0.4];
    const headR = height * (inst.animal ? 0.16 : 0.27);
    anchors[ch.id] = { head: [head[0], head[1] - headR * 0.6], hand, hands: B.FistR && B.FistL ? [world(B.FistR), world(B.FistL)] : null, top: head[1] - headR * 1.5, scale: S, mouth: [head[0] + headR * 0.4 * st.facing, head[1]] };
  }
  renderer.render(scene, camera);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (opt.outline) outline(ctx, renderer.domElement, px0, py0, opt.outline, opt.ink ?? '#333');
  ctx.drawImage(opt.tint ? tinted(renderer.domElement, opt.tint) : renderer.domElement, px0, py0);
  ctx.restore();
  // 手上的道具畫在角色前面
  for (const { ch, st } of list) if (st.hold && anchors[ch.id] && !(st.hold.kind === 'hulahoop' && st.act === 'hula')) drawHeld(st.hold, anchors[ch.id].hand[0], anchors[ch.id].hand[1], anchors[ch.id].scale, st.facing);
  return anchors;
}

// ---------------------------------------------------------------- 3D 動畫風的立體道具
// 和 3D 電影風同一套 Quaternius 模型（cinema/props3d.js 的 PROPS3D）。每個道具各自用正交鏡頭算一張小圖，貼回 2D 畫面上
// 原本畫 2D 圖的位置；地上的道具底部貼地，拿在手上的握在手的位置，飛行中的以中心旋轉。模型還沒載入時回傳 false，照舊畫 2D 圖。
const PROP_ART_H = { fish: 64, apple: 46, icecream: 70, balloon: 170, umbrella: 190, gift: 58 };
let propGL = null;
const propCache = new Map(); // kind → 一份複製的模型（縮放到高 1 或最長邊 1，底部中心在原點）
function propObject(kind, color) {
  const ck = PROPS3D[kind].gen ? kind + '|' + (color ?? '') : kind;
  if (propCache.has(ck)) return propCache.get(ck);
  const { THREE } = T, P = PROPS3D[kind];
  const src = P.gen ? makeToy3d(THREE, kind, color) : modelScene(P.m).clone();
  const box = new THREE.Box3().setFromObject(src), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  src.position.set(-c.x, -box.min.y, -c.z);
  const inner = new THREE.Group(); inner.add(src);
  inner.scale.setScalar(1 / (P.hM ? size.y : Math.max(size.x, size.y, size.z))); inner.rotation.set(P.tilt ?? 0, P.yaw ?? 0, 0);
  const o = new THREE.Group(); o.add(inner);
  if (src.userData.page) o.userData.page = src.userData.page; // 報紙：翻頁那一張
  if (P.lid) { // 寶箱：記下箱蓋（畫的時候依 p.open 掀開），箱子裡一盞金色的燈
    o.userData.lid = src.getObjectByName(P.lid);
    const l = new THREE.PointLight('#ffd060', 0, 2.5, 1.5); l.position.set(0, size.y * 0.9, 0.1); inner.add(l); o.userData.glow = l;
  }
  // 看實際的外框（轉過、傾斜後），算圖時才知道要留多大
  o.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(o);
  o.userData.box = b2;
  propCache.set(ck, o);
  return o;
}
/** 劇本用到、有模型的道具先載入（匯出前） */
export async function prepareProps3d(props = []) {
  if (!(await load3d())) return;
  await Promise.all([...new Set(props.map((p) => PROPS3D[p.kind]?.m ?? SEAT_MODEL[p.kind]?.m).filter(Boolean))].map((f) => want(f)));
}
/**
 * 畫一個立體道具。mode：'ground' 地上（x, y 是底部中心）、'hold' 拿在手上（x, y 是手）、'fly' 飛行中（x, y 是中心，spin 旋轉）。
 * s：2D 圖的縮放（地上的一般道具是 1，跟角色一樣大的是 CHAR_SCALE）。回傳 true 表示已經畫好
 */
export function drawProp3d(ctx, p, x, y, s = 1, facing = 1, spin = 0, mode = 'ground') {
  if (!T) return false;
  p = heldProp(p); // 看書：換成攤開、會翻頁的書
  if (SOLIDS[p.kind]) return drawSolid(ctx, p, x, y, s, facing, spin, mode);
  if (BALLS3D.has(p.kind)) return drawBall(ctx, p, x, y, s, spin);
  const P = PROPS3D[p.kind];
  if (!P) return false;
  if (!P.gen && !modelLoaded(P.m)) { want(P.m); return false; }
  const { THREE } = T;
  propSetup();
  const o = propObject(p.kind, p.color);
  // 大小（世界座標的像素）：大型道具照真實高度（3D 人物 200 ＝ 1.55 公尺），其他照 2D 圖的高度（最長邊）
  const eat = 1 - 0.65 * clamp(p.eatK ?? 0);
  // 有真實大小（propsize.js）的道具：s 是人物的縮放（render.js 換算過），最長邊 ＝ 真實公尺 × 人物每公尺的像素
  const H = P.hM ? P.hM * (PERSON_H / PERSON_M) * CHAR_SCALE : propM(p.kind) ? propM3d(p.kind) * (PERSON_H / PERSON_M) * s * eat
    : (EXTRA_PROPS[p.kind]?.[3] ?? PROP_ART_H[p.kind] ?? 50) * 0.85 * (P.k ?? 1) * s * eat * (mode === 'hold' ? 0.8 * (P.holdK ?? 1) : 1.3);
  if (H < 2) return true;
  // 方向：車這類有車頭的照行進方向（模型車頭預設朝右，nose：-1 朝左）；拿在手上的跟著角色面向
  const f = mode === 'ground' ? (p.facing ? p.facing * (P.nose ?? 1) : 1) : facing;
  if (o.userData.lid) { const k = clamp(p.open ?? 0); o.userData.lid.rotation.x = -1.95 * k; o.userData.glow.intensity = 2 * k; }
  turnPage(o, p.flip ?? 0);
  const g = propGL.holder;
  g.clear(); g.add(o);
  // 長長的東西（釣竿、吉他）拿在手上時往面向的方向斜舉
  g.rotation.set(0, f < 0 ? Math.PI : 0, mode === 'fly' ? -spin : mode === 'hold' && P.lean ? -f * P.lean : 0);
  return renderHolder(ctx, x, y, H, mode === 'fly' ? 'center' : mode === 'hold' ? P.grip ?? 0.3 : 0);
}

// 雪人、雪人帽子、雪球、椅子、沙發、長椅：和 3D 電影風一樣是立體的，大小、位置對齊 2D 的畫法（things.js 的 drawSnowman、drawSeat）。
// 物件用 2D 的像素單位做（s = 1 時的大小），算圖時再乘上 s。椅子、沙發用 Quaternius 室內家具，長椅用 OpenGameArt 的長椅模型，雪人用程式組的低多邊形
const SEAT_MODEL = { chair: { m: 'interior/chair_1', top: 0.44, w: 64 }, sofa: { m: 'interior/couch_medium1', top: 0.42, w: 2 * 228 },
  bench: { m: '../oga/bench', top: 0.36, w: 2 * 160, yaw: Math.PI / 2, wood: true } }; // 長椅：vendor/oga/bench.glb（OpenGameArt，CC0），正面原本朝 -x
const SEAT_TOP_PX = 47; // 2D 的椅面在地面上 47（drawSeat；地面是道具的 y + 6）
const SNOW_PX = (200 * SNOWMAN_K) / 2.25; // 雪人：3D 高 2.25 公尺 ↔ 2D 高 200 × SNOWMAN_K
const solidMats = new Map();
const solidMat = (c) => solidMats.get(c) ?? solidMats.set(c, new T.THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.88, metalness: 0 })).get(c);
const solidCache = new Map();
const smoothMat = (c, o = {}) => new T.THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o });
const SOLIDS = {
  snowman: () => { const { group, hat } = makeSnowman(T.THREE, solidMat); group.scale.setScalar(SNOW_PX); group.userData.hat = hat; return group; },
  snowhat: () => { const g = new T.THREE.Group(), m = new T.THREE.Mesh(new T.THREE.CylinderGeometry(0.2, 0.22, 0.25, 10), solidMat('#2b2730')); m.position.y = 0.125; g.add(m); g.scale.setScalar(SNOW_PX); return g; },
  snowball: () => new T.THREE.Mesh(new T.THREE.IcosahedronGeometry(1, 2), solidMat('#ffffff')),
  chair: (p) => seatModel(p), sofa: (p) => seatModel(p), bench: (p) => seatModel(p),
  swing: (p) => makeSwing(T.THREE, smoothMat, p.color), dome: () => makeDome(T.THREE, smoothMat), springer: (p) => makeSpringer(T.THREE, smoothMat, p.color), sandbox: () => makeSandbox(T.THREE, smoothMat), seesaw: (p) => makeSeesaw(T.THREE, smoothMat, p.color), slide: (p) => makeSlide(T.THREE, smoothMat, p.color),
  sandcastle: () => makeSandcastle(T.THREE, (c, o = {}) => (o.side ? new T.THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.95, side: o.side }) : solidMat(c))),
  beachmat: (p) => makeBeachMat(T.THREE, (c, o = {}) => (o.side ? new T.THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.88, side: o.side }) : solidMat(c)), p.color ?? '#4fa3e8'),
};
function seatModel(p) {
  const S = SEAT_MODEL[p.kind], src = modelScene(S.m);
  if (!src) return null;
  const { THREE } = T, c0 = src.clone(), c = new THREE.Group(); c.add(c0);
  c0.rotation.y = S.yaw ?? 0; c.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(c), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  // 椅面高度對齊 2D 的椅面，寬度至少和 2D 一樣（座位間距一樣）
  const k = SEAT_TOP_PX / (S.top * size.y);
  c.position.set(-mid.x, -box.min.y, -mid.z);
  const inner = new THREE.Group(); inner.add(c); inner.scale.set(Math.max(k, S.w / size.x), k, k);
  const g = new THREE.Group(); g.add(inner);
  if (p.color) g.traverse((m) => { if (m.isMesh && (!S.wood || m.material.name === 'Wood')) { m.material = m.material.clone(); m.material.color.set(p.color); } });
  return g;
}
function drawSolid(ctx, p, x, y, s, facing, spin, mode) {
  const seat = SEAT_MODEL[p.kind];
  if (seat && !modelLoaded(seat.m)) { want(seat.m); return false; }
  const key = p.kind + '|' + (p.color ?? '');
  if (!solidCache.has(key)) { const o = SOLIDS[p.kind](p); if (!o) return false; solidCache.set(key, o); }
  const o = solidCache.get(key);
  propSetup();
  const g = propGL.holder;
  g.clear(); g.add(o);
  g.rotation.set(0, 0, 0);
  if (p.kind === 'snowman') o.userData.hat.visible = p.hat !== false;
  // 鞦韆、溜滑梯：稍微轉一點，看得到遠的那一側
  if (RIDES.has(p.kind)) { const b = facing < 0 && p.kind !== 'seesaw'; g.rotation.y = b ? Math.PI - RIDE_YAW : RIDE_YAW; }
  if (p.kind === 'swing') setSwing(o, p.ang ?? 0, facing < 0);
  if (p.kind === 'seesaw' || p.kind === 'springer') setSwing(o, -(p.ang ?? 0));
  if (p.kind === 'sandbox') setSandbox(o, p.sand ?? 0.25);
  if (p.kind === 'sandcastle') { if ((p.build ?? 1) <= 0.01) return true; setSandcastle(o, p.build ?? 1, partK); }
  if (p.kind === 'snowball') {
    // 雪球：和 2D 一樣的半徑與位置（滾過會變大；在地上底部貼地，舉在頭上時在手的上方）
    const r = 20 * s * (1 - 0.6 * clamp(p.eatK ?? 0)) * (p.scale ?? 1), cy = p.ground ? y - r + 8 * s : p.lift ? y - r * 0.8 : y;
    o.scale.setScalar(1); g.rotation.set(0, 0, -(p.spin ?? spin ?? 0));
    return renderHolder(ctx, x, cy, r, 'center');
  }
  if (p.kind === 'snowhat') {
    // 帽子：地上的側躺，飛行中的跟著旋轉，戴在頭上的照原樣（底部中心在 y）
    g.rotation.set(0, 0, mode === 'ground' ? 1.45 : -spin);
    return renderHolder(ctx, x, y, s, mode === 'ground' ? 'side' : mode === 'fly' ? 'center' : 0);
  }
  // 雪人底部就在 y；座位的地面在 y + 6（drawSeat）
  return renderHolder(ctx, x, p.kind === 'snowman' ? y : y + 6, s, 0);
}
/** 球與飛盤：大小、位置和 2D 的圖一樣（球的中心在 y 上面 2），跟著 spin 轉（滾動、飛行、運球） */
function drawBall(ctx, p, x, y, s, spin) {
  const key = 'ball:' + p.kind + '|' + (p.color ?? '');
  if (!solidCache.has(key)) solidCache.set(key, makeBall3d(T.THREE, p.kind, p.color));
  // s 是人物的縮放（render.js 換算過）：球的直徑 ＝ 真實大小（propsize.js）× 人物每公尺的像素
  const R0 = p.kind === 'frisbee' ? DISC_R : BALL_R;
  const o = solidCache.get(key), k = (propM(p.kind) * (PERSON_H / PERSON_M) * s) / (2 * R0) * (p.scale ?? 1) * (1 - 0.6 * clamp(p.eatK ?? 0));
  if (k <= 0) return true;
  propSetup();
  const g = propGL.holder;
  g.clear(); g.add(o);
  const r = spin || p.spin || 0;
  if (p.kind === 'frisbee') {
    // 飛盤：往前傾一點看得到上面，飛的時候水平轉
    o.rotation.set(0, (p.wx ?? x) * 0.08, 0);
    g.rotation.set(DISC_TILT, 0, -r);
    return renderHolder(ctx, x, y + DISC_DY * k, DISC_R * k, 'center');
  }
  o.rotation.set(0, 0.6, 0);
  g.rotation.set(0.25, 0, -r);
  return renderHolder(ctx, x, y + BALL_DY * k, BALL_R * k, 'center');
}
function propSetup() {
  const { THREE } = T;
  if (propGL) return;
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(-300, 600, 800); sc.add(sun);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1e5, 1e5); cam.position.set(0, 0, 0);
  propGL = { renderer, scene: sc, camera: cam, holder: new THREE.Group() };
  sc.add(propGL.holder);
}
/**
 * 把 holder 裡的物件算圖、貼到畫面：物件 1 單位 ＝ unit 世界像素。anchor：0 底部（模型原點）對齊 (x, y)；
 * 數字：物件高度 anchor 單位的地方對齊 (x, y)（拿在手上：底部略低於手）；'center'：外框中心對齊；'side'：外框底部對齊（躺著的帽子）
 */
function renderHolder(ctx, x, y, unit, anchor) {
  const { THREE } = T, g = propGL.holder;
  g.scale.setScalar(1);
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  if (box.isEmpty()) return true;
  const m = ctx.getTransform(), ppu = unit * Math.abs(m.a);
  const pad = (box.max.y - box.min.y) * 0.04;
  const L = box.min.x - pad, R = box.max.x + pad, B = box.min.y - pad, Tp = box.max.y + pad;
  const wPx = Math.max(4, Math.ceil((R - L) * ppu)), hPx = Math.max(4, Math.ceil((Tp - B) * ppu));
  if (wPx > 4096 || hPx > 4096) return false;
  const { renderer, camera } = propGL;
  if (renderer.domElement.width !== wPx || renderer.domElement.height !== hPx) renderer.setSize(wPx, hPx, false);
  camera.left = L; camera.right = R; camera.top = Tp; camera.bottom = B; camera.updateProjectionMatrix();
  renderer.render(propGL.scene, camera);
  const cy = anchor === 'center' ? (box.min.y + box.max.y) / 2 : anchor === 'side' ? box.min.y : anchor;
  const ox = x * m.a + m.e, oy = y * m.d + m.f;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(renderer.domElement, ox + L * ppu, oy - (Tp - cy) * ppu, wPx, hPx);
  ctx.restore();
  return true;
}

/** 描邊：把算好的圖整個塗成墨色，往四周錯開幾個像素先畫，再把原圖疊上去，外圍就多一圈線（2D 畫風的描邊） */
let inkCanvas = null;
function outline(ctx, src, x, y, r, ink) {
  inkCanvas ??= document.createElement('canvas');
  const c = inkCanvas;
  if (c.width !== src.width || c.height !== src.height) { c.width = src.width; c.height = src.height; }
  const g = c.getContext('2d');
  g.globalCompositeOperation = 'copy'; g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = ink; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-over';
  const n = Math.max(8, Math.round(r * 4));
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; ctx.drawImage(c, x + Math.cos(a) * r, y + Math.sin(a) * r); }
}

/** 整張圖蓋上一層半透明的顏色（只蓋在角色上）：手繪繪本風用紙的顏色讓顏色淡一點，像水彩 */
let tintCanvas = null;
function tinted(src, [color, alpha]) {
  tintCanvas ??= document.createElement('canvas');
  const c = tintCanvas;
  if (c.width !== src.width || c.height !== src.height) { c.width = src.width; c.height = src.height; }
  const g = c.getContext('2d');
  g.globalCompositeOperation = 'copy'; g.globalAlpha = 1; g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = alpha; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  return c;
}
