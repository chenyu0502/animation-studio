// 全身動物角色：Microsoft Fluent Emoji 平面版的側面全身圖（MIT，vendor/fluent/License.txt），所有畫風都用。
// 這些動物沒有骨架，整張圖用「跳動、搖擺、擠壓伸展、飛行、游動」來動（rig.js 的 drawCritter）：
//   hop 一跳一跳（老鼠、小雞、袋鼠…）、waddle 左右搖擺走（鴨子、企鵝、烏龜…）、slide 伸縮滑行（蝸牛、蛇）、
//   fly 在空中拍翅（蝴蝶、貓頭鷹、鸚鵡）、swim 在半空中上下游（海豚、鯊魚、魚…）。
// faces：圖片原本的朝向（-1 面向左、1 面向右、0 正面），面向另一邊時左右鏡射。
// h：身高（與狗同一套單位，狗大約 180）。lift：飛行、游動時離地多高。
export const CRITTERS = {
  bird: { name: '小鳥', alias: ['小鳥', '鳥', '麻雀', 'sparrow', 'robin'], move: 'hop', faces: -1, h: 95 },
  turtle: { name: '烏龜', alias: ['烏龜', '海龜', '龜', 'tortoise'], move: 'waddle', faces: -1, h: 80, slow: true },
  duck: { name: '鴨子', alias: ['鴨子', '鴨', '小鴨', 'duckling'], move: 'waddle', faces: -1, h: 125 },
  mouse: { name: '老鼠', alias: ['老鼠', '鼠', '小老鼠', 'rat', 'hamster', '倉鼠'], move: 'hop', faces: -1, h: 80 },
  tiger: { name: '老虎', alias: ['老虎', '虎'], move: 'walk', faces: -1, h: 150 },
  dolphin: { name: '海豚', alias: ['海豚'], move: 'swim', faces: -1, h: 150, lift: 70 },
  penguin: { name: '企鵝', alias: ['企鵝'], move: 'waddle', faces: 0, h: 140 },
  chicken: { name: '母雞', alias: ['母雞', '雞', 'hen'], move: 'hop', faces: -1, h: 120 },
  owl: { name: '貓頭鷹', alias: ['貓頭鷹'], move: 'fly', faces: 0, h: 120, lift: 150 },
  shark: { name: '鯊魚', alias: ['鯊魚', '鯊'], move: 'swim', faces: -1, h: 160, lift: 70 },
  octopus: { name: '章魚', alias: ['章魚', 'squid', '魷魚'], move: 'swim', faces: 0, h: 120, lift: 40 },
  crab: { name: '螃蟹', alias: ['螃蟹', '蟹', 'lobster'], move: 'waddle', faces: 0, h: 75 },
  snail: { name: '蝸牛', alias: ['蝸牛', 'slug'], move: 'slide', faces: -1, h: 85, slow: true },
  butterfly: { name: '蝴蝶', alias: ['蝴蝶', '蝶', 'moth'], move: 'fly', faces: 0, h: 95, lift: 170 },
  honeybee: { name: '蜜蜂', alias: ['蜜蜂', '蜂', '黃蜂', '胡蜂', '虎頭蜂', '大黃蜂', 'bee', 'wasp', 'hornet', 'bumblebee'], move: 'fly', faces: -1, h: 80, lift: 160 },
  spider: { name: '蜘蛛', alias: ['蜘蛛', '小蜘蛛', '狼蛛', 'tarantula'], move: 'waddle', faces: 0, h: 70 },
  hedgehog: { name: '刺蝟', alias: ['刺蝟'], move: 'waddle', faces: -1, h: 85 },
  chipmunk: { name: '松鼠', alias: ['松鼠', '花栗鼠', 'squirrel'], move: 'hop', faces: -1, h: 115 },
  kangaroo: { name: '袋鼠', alias: ['袋鼠'], move: 'hop', faces: -1, h: 200 },
  parrot: { name: '鸚鵡', alias: ['鸚鵡'], move: 'fly', faces: -1, h: 130, lift: 140 },
  flamingo: { name: '紅鶴', alias: ['紅鶴', '火鶴', '鶴', 'crane', 'heron'], move: 'walk', faces: -1, h: 220 },
  swan: { name: '天鵝', alias: ['天鵝', '鵝', 'goose'], move: 'waddle', faces: -1, h: 150 },
  snake: { name: '蛇', alias: ['蛇', '小蛇'], move: 'slide', faces: 1, h: 120 },
  't-rex': { name: '暴龍', alias: ['暴龍', '恐龍', '霸王龍', 'dinosaur', 'trex', 'dino', '迅猛龍', '伶盜龍', '速龍', 'raptor', '三角龍', 'triceratops', '劍龍', 'stegosaurus', '副櫛龍', '鴨嘴龍', 'parasaurolophus', '棘龍', '異特龍', '巨獸龍', '角鼻龍', '甲龍', '腫頭龍', '禽龍', '小恐龍', '恐龍寶寶', 'spinosaurus', 'allosaurus', 'giganotosaurus', 'carnotaurus', 'ankylosaurus', 'pachycephalosaurus', 'iguanodon'], move: 'walk', faces: -1, h: 230 },
  sauropod: { name: '雷龍', alias: ['雷龍', '迷惑龍', '腕龍', '梁龍', '長頸龍', '蜥腳龍', 'brontosaurus', 'apatosaurus', 'brachiosaurus', 'diplodocus', 'sauropod', '蛇頸龍', '滄龍', 'plesiosaur', 'mosasaur'], move: 'walk', faces: -1, h: 300 },
  // 怪物（2D 用 Fluent 的蝙蝠、龍、骷髏頭、水滴；3D 畫風用 Quaternius「Animated Monster Pack」的模型）
  bat: { name: '蝙蝠', alias: ['蝙蝠', '吸血蝙蝠', 'bat', 'vampire bat'], move: 'fly', faces: 0, h: 90, lift: 170 },
  dragon: { name: '龍', alias: ['龍', '小龍', '飛龍', '火龍', '噴火龍', '巨龍', 'dragon', '翼龍', '翼手龍', 'pterosaur', 'pteranodon', 'pterodactyl'], move: 'fly', faces: -1, h: 170, lift: 110 },
  skeleton: { name: '骷髏', alias: ['骷髏', '骷髏頭', '骷髏人', '骸骨', 'skeleton', 'skull'], move: 'hop', faces: 0, h: 110 },
  slime: { name: '史萊姆', alias: ['史萊姆', '黏液怪', '果凍怪', '黏黏怪', 'slime', 'blob'], move: 'slide', faces: 0, h: 80 },
  rooster: { name: '公雞', alias: ['公雞'], move: 'hop', faces: -1, h: 140 },
  'baby-chick': { name: '小雞', alias: ['小雞', 'chick'], move: 'hop', faces: -1, h: 75 },
  'tropical-fish': { name: '魚', alias: ['魚', '小魚', '熱帶魚', '金魚', 'goldfish', '錦鯉', '鯉', 'koi', '小丑魚', 'clownfish', 'tuna', 'fish', '倒吊', '藍吊', '黃金吊', '鯛', '石斑', '鮟鱇', '蘇眉', '鯰', '琵琶鼠'], move: 'swim', faces: -1, h: 100, lift: 60 },
  blowfish: { name: '河豚', alias: ['河豚', 'pufferfish'], move: 'swim', faces: -1, h: 105, lift: 60 },
};

/** 劇本寫的動物名稱 → 全身動物代號（規則同 speciesOf：先比完全相同，再比最長的別名） */
export function critterOf(v) {
  const k = String(v ?? '').trim().toLowerCase();
  if (!k) return null;
  if (CRITTERS[k]) return k;
  let best = null, len = 0;
  for (const [id, c] of Object.entries(CRITTERS)) {
    for (const a of [id, c.name, ...c.alias]) {
      const al = a.toLowerCase();
      if (al === k) return id;
      if (k.includes(al) && al.length > len) { best = id; len = al.length; }
    }
  }
  return best;
}

// ---------------------------------------------------------------- 圖片
// flat 平面版（SVG，所有畫風）
const SETS = {
  flat: { src: (n) => `../../vendor/fluent/animals/${n}.svg`, N: 320, art: {}, started: null },
};
const mirrored = new Map();

/** 載入全部圖片：點陣化，再裁掉四周透明的部分，讓圖片底部就是腳底 */
export function loadCritters(set = 'flat') {
  const S = SETS[set];
  if (S.started) return S.started;
  if (typeof Image === 'undefined') return (S.started = Promise.resolve(false));
  return (S.started = Promise.all(Object.keys(CRITTERS).map((name) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const N = S.N, c = document.createElement('canvas'); c.width = c.height = N;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, N, N);
      const px = g.getImageData(0, 0, N, N).data;
      let x0 = N, y0 = N, x1 = -1, y1 = -1;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (px[(y * N + x) * 4 + 3] > 16) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (x1 < 0) return resolve(false);
      const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
      out.getContext('2d').drawImage(c, -x0, -y0);
      S.art[name] = out;
      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = new URL(S.src(name), import.meta.url).href;
  }))).then((r) => r.every(Boolean)));
}

/** 面向 facing（1 右、-1 左）時要畫的圖；還沒載入時回傳 null（先畫成狗） */
export function critterArt(name, facing, set = 'flat') {
  const img = SETS[set].art[name];
  if (!img) return null;
  const faces = CRITTERS[name]?.faces ?? 0;
  if (!faces || faces === facing) return img;
  const k = set + '|' + name;
  if (!mirrored.has(k)) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(img, 0, 0);
    mirrored.set(k, c);
  }
  return mirrored.get(k);
}

/** 飛行、游動的動物平常離地多高（陰影、對話框用） */
export const critterLift = (name) => CRITTERS[name]?.lift ?? 0;
