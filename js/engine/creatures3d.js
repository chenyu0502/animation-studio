// 3D 畫風的全身動物、怪物模型（Quaternius，CC0，vendor/quaternius/）：劇本裡的全身動物（critters.js 的代號）
// 在 3D 動畫風、3D 電影風、3D 寫實風改用這裡的 3D 模型；2D 畫風照舊用 Fluent Emoji 的圖。
// 這些模型都是 FBX 轉來的：動畫名稱前面帶物種名（TRex_Walk、Rat_Idle…，載入時去掉），材質帶 0.4 的金屬感（載入時拿掉）。
//
// 每個模型：dir 資料夾、critter 對應的全身動物代號、h 模型最高點（人＝200）、stride 走路一個循環前進的距離（身高的倍數，
// 量腳在一個循環裡前後擺動的範圍 × 1.7；跑步是它的兩倍），re 劇本寫的名稱（breed、名字）比對到就用這個模型，
// main：沒寫明種類時輪流用的模型，clips 動畫片段（下面 SETS 的一組），yaw：模型朝向和其他不同時先轉正（大多數朝 +z）。
// 青蛙一跳的距離約是身高的 1.5 倍（跳躍片段腳往後蹬的範圍很大，不能直接套 × 1.7）。

/** 一組動畫片段名稱 → 劇本每個動作用哪一段（沒有的動作用最接近的）。swim／fly／glide（蛇）：不用腳走，移動時不算步伐 */
function table(c) {
  const idle = c.idle ?? c.fly ?? c.walk;
  const walk = c.walk ?? c.run ?? idle, run = c.run ?? walk;
  const legs = !c.swim && !c.fly && !c.glide;
  const move = (clip, k) => (legs && clip !== idle ? { clip, loop: true, stride: k } : { clip, loop: true });
  const runK = c.run && c.walk ? 2 : 1;
  const L = (clip, extra) => ({ clip, loop: true, ...extra });
  const act = c.attack ?? idle;
  return {
    idle: L(idle), look: L(idle), cry: L(idle), think: L(idle, { tilt: true }), spin: L(idle, { spin: true }),
    walk: move(walk, 1), sneak: move(walk, 0.8), run: move(run, runK), chase: move(run, runK), flee: move(run, runK),
    jump: c.jump ? { clip: c.jump, fit: true } : L(c.fast ?? idle),
    cheer: c.jump ? L(c.jump) : L(c.fast ?? idle, { dance: true }),
    laugh: L(idle, { nod: true }), talk: L(idle, { nod: true }), dance: L(idle, { dance: true }),
    eat: L(act), angry: L(act), throw: { clip: act, fit: true }, kick: { clip: act, fit: true },
    surprised: c.hit ? { clip: c.hit, hold: true } : c.jump ? { clip: c.jump, still: 0.15 } : L(c.fast ?? idle),
    sleep: c.death ? { clip: c.death, hold: true } : L(idle), fall: c.death ? { clip: c.death, hold: true } : L(idle),
  };
}
const SETS = {
  farm: table({ idle: 'Idle', walk: 'Walk', run: 'Run', jump: 'Jump', death: 'Death' }),
  farmhop: table({ idle: 'Idle', walk: 'Jump', jump: 'Jump' }), // 豬、羊、巴哥只有站著和跳：用跳的前進
  dino: table({ idle: 'Idle', walk: 'Walk', run: 'Run', jump: 'Jump', attack: 'Attack', death: 'Death' }),
  rat: table({ idle: 'Idle', walk: 'Walk', run: 'Run', jump: 'Jump', attack: 'Attack', death: 'Death' }),
  frog: table({ idle: 'Idle', walk: 'Jump', jump: 'Jump', attack: 'Attack', death: 'Death' }), // 青蛙用跳的前進
  snake: table({ glide: true, idle: 'Idle', walk: 'Walk', jump: 'Jump', attack: 'Attack' }),
  spider: table({ idle: 'Idle', walk: 'Walk', jump: 'Jump', attack: 'Attack', death: 'Death' }),
  wasp: table({ fly: 'Flying', attack: 'Attack', death: 'Death' }),
  flier: table({ fly: 'Flying', attack: 'Attack', death: 'Death', hit: 'Hit' }),
  skeleton: table({ idle: 'Idle', run: 'Running', jump: 'Spawn', attack: 'Attack', death: 'Death' }), // 「跳」用從地下爬出來那段
  slime: table({ glide: true, idle: 'Idle', walk: 'Walk', attack: 'Attack', death: 'Death' }),
  fish: table({ swim: true, idle: 'Swimming_Normal', walk: 'Swimming_Normal', run: 'Swimming_Fast', fast: 'Swimming_Impulse', attack: 'Attack', death: 'Death' }),
};

export const CREATURES = {
  // 恐龍（Animated Dinosaur Pack）：只寫「恐龍」就是暴龍
  trex: { dir: 'dinosaurs', len: 2.1, critter: 't-rex', h: 270, stride: 0.98, main: true, clips: 'dino', re: /暴龍|霸王龍|t-?rex|tyranno/ },
  velociraptor: { dir: 'dinosaurs', len: 2.1, critter: 't-rex', h: 150, stride: 0.79, clips: 'dino', re: /迅猛龍|伶盜龍|速龍|raptor/ },
  triceratops: { dir: 'dinosaurs', len: 1.21, critter: 't-rex', h: 190, stride: 0.53, clips: 'dino', re: /三角龍|tricera/ },
  stegosaurus: { dir: 'dinosaurs', len: 2.19, critter: 't-rex', h: 210, stride: 0.91, clips: 'dino', re: /劍龍|甲龍|stego|ankylo/ },
  parasaurolophus: { dir: 'dinosaurs', len: 2.05, critter: 't-rex', h: 250, stride: 0.83, clips: 'dino', re: /副櫛龍|鴨嘴龍|禽龍|parasaur|hadrosaur|iguanodon/ },
  apatosaurus: { dir: 'dinosaurs', len: 4.5, critter: 'sauropod', h: 340, stride: 1.3, main: true, clips: 'dino', re: /雷龍|迷惑龍|腕龍|梁龍|長頸龍|蜥腳|蛇頸龍|滄龍|apato|bronto|brachio|diplodocus|sauropod|plesio|mosasaur/ },
  // 魚（Animated Cute Fish Pack）：只寫「魚」時小丑魚、藍倒吊、黃金吊、金魚輪流（名稱較長的放前面先比，「斑馬小丑魚」不會被當成小丑魚）
  zebraclownfish: { dir: 'fish', critter: 'tropical-fish', h: 80, clips: 'fish', re: /斑馬|zebra/ },
  clownfish: { dir: 'fish', critter: 'tropical-fish', h: 80, main: true, clips: 'fish', re: /小丑魚|尼莫|nemo|clown/ },
  bluetang: { dir: 'fish', critter: 'tropical-fish', h: 85, main: true, clips: 'fish', re: /藍倒吊|藍吊|多莉|dory|blue ?tang/ },
  yellowtang: { dir: 'fish', critter: 'tropical-fish', h: 85, main: true, clips: 'fish', re: /黃金吊|黃倒吊|yellow ?tang/ },
  tang: { dir: 'fish', critter: 'tropical-fish', h: 85, clips: 'fish', re: /倒吊|吊魚|tang/ },
  bluegoldfish: { dir: 'fish', critter: 'tropical-fish', h: 80, clips: 'fish', re: /藍金魚|blue ?gold/ },
  goldfish: { dir: 'fish', critter: 'tropical-fish', h: 80, main: true, clips: 'fish', re: /金魚|goldfish/ },
  koi: { dir: 'fish', critter: 'tropical-fish', h: 80, clips: 'fish', re: /錦鯉|鯉魚|koi|carp/ },
  betta: { dir: 'fish', critter: 'tropical-fish', h: 90, clips: 'fish', re: /鬥魚|betta/ },
  blacklionfish: { dir: 'fish', critter: 'tropical-fish', h: 110, clips: 'fish', re: /黑獅子魚|black ?lion/ },
  lionfish: { dir: 'fish', critter: 'tropical-fish', h: 110, clips: 'fish', re: /獅子魚|lionfish/ },
  butterflyfish: { dir: 'fish', critter: 'tropical-fish', h: 85, clips: 'fish', re: /蝴蝶魚|butterflyfish/ },
  moorishidol: { dir: 'fish', critter: 'tropical-fish', h: 110, clips: 'fish', re: /角蝶|鐮魚|神仙魚|天使魚|moorish|angelfish/ },
  mandarinfish: { dir: 'fish', critter: 'tropical-fish', h: 75, clips: 'fish', re: /青蛙魚|五彩|mandarin/ },
  royalgramma: { dir: 'fish', critter: 'tropical-fish', h: 70, clips: 'fish', re: /草莓|gramma/ },
  cardinalfish: { dir: 'fish', critter: 'tropical-fish', h: 75, clips: 'fish', re: /天竺鯛|cardinal/ },
  tetra: { dir: 'fish', critter: 'tropical-fish', h: 65, clips: 'fish', re: /燈魚|霓虹|tetra|neon/ },
  flowerhorn: { dir: 'fish', critter: 'tropical-fish', h: 95, clips: 'fish', re: /羅漢|flowerhorn/ },
  parrotfish: { dir: 'fish', critter: 'tropical-fish', h: 95, clips: 'fish', re: /鸚哥|鸚鵡魚|parrotfish/ },
  coralgrouper: { dir: 'fish', critter: 'tropical-fish', h: 95, clips: 'fish', re: /石斑|grouper/ },
  humphead: { dir: 'fish', critter: 'tropical-fish', h: 120, clips: 'fish', re: /蘇眉|拿破崙|humphead|napoleon/ },
  redsnapper: { dir: 'fish', critter: 'tropical-fish', h: 90, clips: 'fish', re: /鯛|笛鯛|snapper|bream/ },
  tuna: { dir: 'fish', critter: 'tropical-fish', h: 100, clips: 'fish', re: /鮪魚|金槍魚|tuna/ },
  swordfish: { dir: 'fish', critter: 'tropical-fish', h: 100, clips: 'fish', re: /劍旗魚|旗魚|劍魚|swordfish|marlin/ },
  piranha: { dir: 'fish', critter: 'tropical-fish', h: 85, clips: 'fish', re: /食人魚|piranha/ },
  anglerfish: { dir: 'fish', critter: 'tropical-fish', h: 100, clips: 'fish', re: /鮟鱇|燈籠魚|angler/ },
  blobfish: { dir: 'fish', critter: 'tropical-fish', h: 80, clips: 'fish', re: /水滴魚|blobfish/ },
  sunfish: { dir: 'fish', critter: 'tropical-fish', h: 150, clips: 'fish', re: /翻車魚|曼波|sunfish|mola/ },
  flatfish: { dir: 'fish', critter: 'tropical-fish', h: 60, clips: 'fish', re: /比目魚|鰈|鰨|flatfish|flounder|sole/ },
  turbot: { dir: 'fish', critter: 'tropical-fish', h: 60, clips: 'fish', re: /大菱鲆|多寶魚|turbot/ },
  cowfish: { dir: 'fish', critter: 'tropical-fish', h: 75, clips: 'fish', re: /牛角|箱魨|cowfish|boxfish/ },
  armoredcatfish: { dir: 'fish', critter: 'tropical-fish', h: 70, clips: 'fish', re: /鯰魚|琵琶鼠|垃圾魚|catfish|pleco/ },
  goblinshark: { dir: 'fish', critter: 'shark', h: 150, clips: 'fish', re: /哥布林|尖吻鮫|欧氏|goblin/ },
  shark: { dir: 'fish', critter: 'shark', h: 150, main: true, clips: 'fish', re: /鯊/ },
  puffer: { dir: 'fish', critter: 'blowfish', h: 95, main: true, clips: 'fish', re: /河豚|puffer|blowfish/ },
  // 小動物（Easy Enemy Pack，enemies/）：老鼠、蛇、蜘蛛、蜜蜂（黃蜂模型）對應全身動物，青蛙對應 19 種動物的青蛙（species）
  rat: { dir: 'enemies', critter: 'mouse', h: 60, stride: 0.75, main: true, clips: 'rat' },
  snake_angry: { dir: 'enemies', critter: 'snake', h: 90, clips: 'snake', re: /毒蛇|眼鏡蛇|響尾蛇|蝮蛇|生氣|兇|cobra|viper|rattle|angry/ },
  snake: { dir: 'enemies', critter: 'snake', h: 90, main: true, clips: 'snake' },
  spider: { dir: 'enemies', critter: 'spider', h: 45, stride: 1.35, main: true, clips: 'spider' },
  wasp: { dir: 'enemies', critter: 'honeybee', h: 60, main: true, clips: 'wasp', yaw: -Math.PI / 2 },
  // 怪物（Animated Monster Pack，monsters/）
  bat: { dir: 'monsters', critter: 'bat', h: 70, main: true, clips: 'flier' },
  dragon: { dir: 'monsters', critter: 'dragon', h: 150, main: true, clips: 'flier' },
  skeleton: { dir: 'monsters', critter: 'skeleton', h: 180, stride: 1, main: true, clips: 'skeleton' },
  slime: { dir: 'monsters', critter: 'slime', h: 70, main: true, clips: 'slime' },
  // 農場動物（Farm Animal Pack，animals/）：豬、斑馬對應 19 種動物；綿羊、羊駝寫明才用（山羊沒有模型）；巴哥是狗的一種
  pig: { dir: 'animals', species: 'pig', h: 120, stride: 1.2, main: true, clips: 'farmhop' },
  zebra: { dir: 'animals', species: 'zebra', h: 245, stride: 0.5, main: true, clips: 'farm' },
  sheep: { dir: 'animals', species: 'goat', h: 150, stride: 1.2, clips: 'farmhop', re: /綿羊|小羊|sheep|lamb/ },
  pug: { dir: 'animals', h: 80, stride: 1.2, clips: 'farmhop' },
  frog: { dir: 'enemies', species: 'frog', h: 70, stride: 1.5, main: true, clips: 'frog' },
};
for (const c of Object.values(CREATURES)) { c.table = SETS[c.clips]; c.swim = c.clips === 'fish'; }

/** 2D 畫面上的恐龍（2D 畫風與 3D 動畫風）：身長最多畫面寬的 88%，雷龍這種特別長的照比例縮小，鏡頭才拍得到整隻 */
export const MAX_LEN_PX = 1920 * 0.88;
/** 有身長資料（len：身長÷身高，模型外框量的）的動物，2D 身高（乘上 CHAR_SCALE 之前）的上限 */
export const lenCap = (model, scale = 1) => (CREATURES[model]?.len ? MAX_LEN_PX / scale / CREATURES[model].len : Infinity);

/** 劇本的全身動物（或有模型的 19 種動物，例如青蛙）→ 3D 模型候選清單：名稱比對到的那一種；沒寫明種類就是 main 的幾種輪流。沒有 3D 模型的動物回傳空陣列 */
export function creatureChoices(ch) {
  const list = Object.keys(CREATURES).filter((k) => (ch.critter ? CREATURES[k].critter === ch.critter : ch.species && CREATURES[k].species === ch.species));
  if (!list.length) return [];
  const b = `${ch.breed ?? ''} ${ch.name ?? ''}`.toLowerCase();
  const hit = list.find((k) => CREATURES[k].re?.test(b));
  return hit ? [hit] : list.filter((k) => CREATURES[k].main);
}

/** FBX 轉來的動畫名稱去掉物種前綴（TRex_Walk → Walk；雷龍的死亡還寫成 Stegosaurus_Death）。魚的 Swimming_Normal 這類不動 */
export const clipKey = (name) => name.replace(/^[A-Za-z]+_(?=(Attack2?|Death|Idle|Jump|Run|Running|Walk|Flying|Hit|Spawn)$)/, '');
