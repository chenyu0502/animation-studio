// 角色外觀（角色建立頁與劇本共用）：年齡、身高、體格、膚色、髮型髮色、瞳色、服裝款式、材質、配色。
// 劇本裡的人物可以帶一個 look 物件；normalizeLook 把它整理成固定欄位，applyLook 再換成引擎原本就認得的
// color（上衣）、pants（下身）、hair、hairColor、voice，所以 2D 畫風不用改太多也看得到效果。
// 3D 畫風另外讀 look 的 outfit（換模型）、skin、eyes、fabric、accent、shoes（換材質顏色）與 hk、wk（身高、體格）。

/** 年齡：身高倍數（兒童約大人的八成） */
export const AGES = { child: ['兒童', 0.78], teen: ['少年', 0.9], adult: ['成人', 1], elder: ['長者', 0.96] };
export const GENDERS = { male: '男', female: '女' };
export const HEIGHTS = { short: ['嬌小', 0.92], mid: ['中等', 1], tall: ['高挑', 1.08] };
/** 體格：寬度倍數 */
export const BUILDS = { slim: ['纖瘦', 0.88], regular: ['標準', 1], sturdy: ['壯碩', 1.15] };
export const SKIN_TONES = { 白皙: '#f7dcc8', 自然: '#f3c6a5', 小麥: '#e0ac83', 蜜糖: '#c98e62', 古銅: '#a8714a', 深棕: '#7a4e33' };
/** 髮型（pigtails 是舊資料的鍵，現在畫成雙髮髻） */
export const HAIR_STYLES = { short: '短髮', sidepart: '旁分', fringe: '碎瀏海', bowl: '西瓜皮', slick: '後梳', curlytop: '捲瀏海', mohawk: '莫霍克', buzz: '三分頭', spiky: '刺蝟頭', bob: '鮑伯頭', long: '長髮', ponytail: '單馬尾', bun: '包包頭', pigtails: '雙髮髻', twintails: '雙馬尾', braid: '辮子', braids: '雙辮子', curly: '捲髮', wavy: '波浪捲', bald: '光頭' };
/** 鬍子（顏色跟髮色）：3D 在 hair3d.js 的 growBeard，2D 在 rig.js 的 drawBeard */
export const BEARDS = { none: '無', stubble: '鬍渣', mustache: '八字鬍', goatee: '山羊鬍', full: '落腮鬍', long: '長鬍子' };
/** 衣服圖案（印在上衣、洋裝的主色上）：[名稱, all 滿版｜chest 胸前]；圖樣在 print.js */
export const PATTERNS = {
  none: ['素面', null], stripes: ['橫條紋', 'all'], pinstripe: ['直條紋', 'all'], plaid: ['格紋', 'all'], dots: ['圓點', 'all'], floral: ['碎花', 'all'], camo: ['迷彩', 'all'],
  star: ['星星', 'chest'], heart: ['愛心', 'chest'], bolt: ['閃電', 'chest'], smile: ['笑臉', 'chest'], flower: ['花朵', 'chest'], badge: ['圓形標誌', 'chest'],
};
/** 要印的圖案與顏色；素面回 null */
export const printOf = (look) => (PATTERNS[look?.pattern]?.[1] ? { kind: look.pattern, color: look.patternColor } : null);
/** 有帽子或頭盔的服裝：3D 的髮型照樣換，帽子裡面的頭髮拿掉（engine/hair3d.js） */
export const HEADWEAR = new Set(['pirate', 'elf', 'worker', 'cowboy', 'mage', 'classy', 'knight', 'soldier']);
/** 整個包住頭的頭盔（騎士）：不做頭髮，也不加臉部細節，免得穿出頭盔 */
export const FULL_HELMET = new Set(['knight']);
export const HAIR_TONES = { 黑: '#2b2730', 深棕: '#3a2a24', 棕: '#7a4a2a', 金: '#d9a441', 紅: '#a8432c', 灰白: '#c9c5c0', 粉: '#e99ab8', 藍: '#4a72c4' };
export const EYE_TONES = { 黑: '#2b2730', 棕: '#6b4428', 琥珀: '#c98a2a', 綠: '#3f8f5a', 藍: '#3b6fd4', 灰: '#8d96a0', 紫: '#8a5cc7', 紅: '#c83a3a' };

/**
 * 服裝款式 → [名稱, 男版模型, 女版模型, 預設配色 [主色, 輔色, 點綴], 預設材質]
 * 模型是 Quaternius 的 3D 人物（vendor/quaternius/people/）；2D 畫風只用配色。
 */
export const OUTFITS = {
  casual: ['休閒 T 恤', 'casual_male', 'casual_female', ['#4b5c76', '#4b4138', '#4b392d'], 'cotton'],
  street: ['街頭風', 'casual2_male', 'casual2_female', ['#5e5876', '#2e324b', '#4b392d'], 'denim'],
  outdoor: ['戶外背心', 'casual3_male', 'casual3_female', ['#767572', '#4c4f33', '#4b392d'], 'linen'],
  suit: ['西裝', 'suit_male', 'suit_female', ['#181818', '#cccccc', '#494949'], 'wool'],
  classy: ['紳士淑女', 'oldclassy_male', 'oldclassy_female', ['#d0d0d0', '#7d7c5e', '#8e5c39'], 'wool'],
  chef: ['廚師服', 'chef_male', 'chef_female', ['#c4c4c4', '#9b9b9b', '#84382c'], 'cotton'],
  doctor: ['醫師袍', 'doctor_male_young', 'doctor_female_young', ['#aeaeae', '#47806e', '#1f3436'], 'cotton'],
  worker: ['工作服', 'worker_male', 'worker_female', ['#78553b', '#405970', '#a29842'], 'denim'],
  cowboy: ['牛仔', 'cowboy_male', 'cowboy_female', ['#824925', '#40261c', '#821e1a'], 'leather'],
  pirate: ['海盜', 'pirate_male', 'pirate_female', ['#242b3d', '#593f2d', '#84382c'], 'leather'],
  ninja: ['忍者', 'ninja_male', 'ninja_female', ['#1d1d1d', '#4c4c4c', '#461f44'], 'cotton'],
  knight: ['騎士盔甲', 'knight_golden_male', 'knight_golden_female', ['#8a7b33', '#2a2a2a', '#5b222e'], 'metal'],
  viking: ['維京', 'viking_male', 'viking_female', ['#46322d', '#30241f', '#c0aa90'], 'leather'],
  kimono: ['和服', 'kimono_male', 'kimono_female', ['#c4c4c4', '#c4c4c4', '#84382c'], 'silk'],
  mage: ['魔法袍', 'wizard', 'witch', ['#2b445e', '#1a2a3c', '#916f38'], 'silk'],
  elf: ['精靈', 'elf', 'elf', ['#375e2c', '#223c2a', '#916f38'], 'linen'],
  soldier: ['軍裝', 'soldier_male', 'soldier_female', ['#49563c', '#353d23', '#2b2b2b'], 'cotton'],
  // 日常與冬季：用紳士淑女模型的長袖襯衫＋長褲當底（帽子拿掉、吊帶和衣服同色），其他用程式加（three3d.js 的 addExtras）
  // 球隊服：T 恤短褲、背心長褲的模型換成球衣配色（不加裙子）
  soccer: ['足球隊服', 'casual_male', 'casual_female', ['#d63a3a', '#f2f2f2', '#f2f2f2'], 'cotton'],
  basketball: ['籃球背心', 'casual3_male', 'casual3_female', ['#e8792b', '#e8792b', '#f2f2f2'], 'cotton'],
  // 泳裝：T 恤短褲的模型（女版也用男版，女版的下身是裙子），男生上衣換成膚色（打赤膊＋泳褲），女生上下同色（短袖連身泳衣）；打赤腳（鞋子用膚色）
  swimsuit: ['泳裝', 'casual_male', 'casual_male', ['#2f7fd4', '#2f7fd4', '#f2f2f2'], 'cotton'],
  sport: ['運動服', 'oldclassy_male', 'oldclassy_female', ['#2f5fb3', '#2f5fb3', '#f2f2f2'], 'cotton'],
  pajamas: ['睡衣', 'oldclassy_male', 'oldclassy_female', ['#9cc0e8', '#9cc0e8', '#f6f2e8'], 'cotton'],
  sweater: ['高領毛衣', 'oldclassy_male', 'oldclassy_female', ['#b5483a', '#3b4152', '#efe4cc'], 'knit'],
  puffer: ['羽絨外套', 'oldclassy_male', 'oldclassy_female', ['#d9822b', '#2f3542', '#efe6d6'], 'silk'],
  coat: ['長大衣', 'oldclassy_male', 'oldclassy_female', ['#9a7552', '#2b2b30', '#2b2b30'], 'wool'],
  // 女生限定：Quaternius 的女版衣服和男版一樣，裙子用程式加（engine/three3d.js 的 addSkirt）
  dress: ['連身洋裝', 'casual_female', 'casual_female', ['#e07aa0', '#e07aa0', '#f6d0de'], 'cotton'],
  skirt: ['襯衫百褶裙', 'casual2_female', 'casual2_female', ['#f2f0ea', '#2f3a4a', '#a8432c'], 'cotton'],
  office: ['套裝窄裙', 'suit_female', 'suit_female', ['#2b2b30', '#f2f0ea', '#8d8d96'], 'wool'],
  // 男生限定
  tuxedo: ['燕尾禮服', 'suit_male', 'suit_male', ['#1b1b20', '#f2f0ea', '#1b1b20'], 'wool'],
  samurai: ['武士袴', 'kimono_male', 'kimono_male', ['#e8e2d4', '#2f3a4a', '#2b2b30'], 'linen'],
  uniform: ['學生制服', 'suit_male', 'suit_male', ['#26304a', '#f2f0ea', '#a8432c'], 'wool'],
  // 王室：國王、王子穿西裝底加長袍與披風；公主、皇后穿淑女底（高帽拿掉）加蓬蓬長裙。名字寫「國王」「公主」的角色在 3D 自動穿上（three3d.js）
  royal: ['王袍', 'suit_male', 'suit_male', ['#8a1f2e', '#f2f0ea', '#e3b341'], 'silk'],
  gown: ['公主禮服', 'oldclassy_female', 'oldclassy_female', ['#f08bb0', '#f6d0de', '#e3b341'], 'silk'],
};
/** 拿別的模型當底時要拿掉的網格（材質名稱）：紳士淑女的高帽 */
export const OUTFIT_HIDE = { gown: ['Hat'], sport: ['Hat'], pajamas: ['Hat'], sweater: ['Hat'], puffer: ['Hat'], coat: ['Hat'] };
/** 只有一種性別能選的服裝；另一種性別選到時換成對應的款式 */
export const OUTFIT_GENDER = { royal: 'male', gown: 'female', suit: 'male', tuxedo: 'male', samurai: 'male', uniform: 'male', dress: 'female', skirt: 'female', office: 'female' };
const OUTFIT_SWAP = { royal: 'gown', gown: 'royal', suit: 'office', tuxedo: 'dress', samurai: 'kimono', uniform: 'skirt', office: 'suit', dress: 'tuxedo', skirt: 'uniform' };
/** 依性別換的名稱 [男, 女] */
const OUTFIT_NAMES = {
  casual: ['休閒 T 恤短褲', '休閒 T 恤短裙'], street: ['街頭風長褲', '街頭風窄裙'], outdoor: ['戶外背心短褲', '戶外背心短裙'],
  classy: ['紳士禮服', '淑女長裙'], chef: ['廚師服', '廚師裙裝'], doctor: ['醫師袍領帶', '醫師袍窄裙'], worker: ['工作吊帶褲', '工作吊帶裙'],
  soccer: ['足球隊服', '足球隊服'], swimsuit: ['泳褲', '泳衣'], basketball: ['籃球背心', '籃球背心'], sport: ['運動服', '運動服'], pajamas: ['睡衣', '睡衣'], sweater: ['高領毛衣長褲', '高領毛衣長褲'], puffer: ['羽絨外套', '羽絨外套'], coat: ['長大衣', '長大衣'],
  cowboy: ['牛仔', '牛仔長裙'], pirate: ['海盜', '海盜長裙'], ninja: ['忍者', '女忍者短裙'], knight: ['騎士盔甲披風', '騎士盔甲戰裙'],
  viking: ['維京', '維京長裙'], kimono: ['和服', '和服長袍'], mage: ['巫師袍', '女巫裝'], elf: ['精靈', '精靈短裙'], soldier: ['軍裝', '軍裝窄裙'],
};
export const outfitName = (k, gender) => OUTFIT_NAMES[k]?.[gender === 'female' ? 1 : 0] ?? OUTFITS[k][0];
/** 這個性別可以選的服裝 */
export const outfitsFor = (gender) => Object.keys(OUTFITS).filter((k) => !OUTFIT_GENDER[k] || OUTFIT_GENDER[k] === gender);
/**
 * 每種服裝的男女差別（Quaternius 男女版衣服一樣，差別用程式加）：
 * skirt 裙子：len 裙長（腰到地面的比例），flare 下擺張開的倍數，pleats 百褶，color 用 look 的哪個顏色，
 *   legs 這些材質換成膚色（褲子藏在裙子下面，露出來的部分當成光腿）。武士袴也用它（寬大的褲裙）。
 * extras 配件 [種類, 顏色, '2d']：bowtie 領結、bow 胸前蝴蝶結、tie 領帶、apron 圍裙、cape 披風、tails 燕尾、shirtfront 襯衫前襟（只有 2D）。
 *   顏色是 look 的欄位名（main、second、accent）或色碼。
 */
export const GENDER_STYLE = {
  casual: { female: { skirt: { len: 0.4, flare: 1.4, color: 'second', legs: ['Pants'] } } },
  street: { female: { skirt: { len: 0.46, flare: 1.1, color: 'second', legs: ['Pants'] }, extras: [['bow', 'accent']] } },
  outdoor: { female: { skirt: { len: 0.36, flare: 1.35, color: 'second', legs: ['Pants'] } } },
  classy: { male: { extras: [['bowtie', 'accent']] }, female: { skirt: { len: 0.93, flare: 1.6, color: 'second' }, extras: [['bow', 'accent']] } },
  chef: { male: { extras: [['bowtie', 'accent']] }, female: { skirt: { len: 0.55, flare: 1.3, color: 'second' }, extras: [['apron', '#f6f4ef']] } },
  doctor: { male: { extras: [['tie', 'accent']] }, female: { skirt: { len: 0.55, flare: 1.08, color: 'second' } } },
  worker: { female: { skirt: { len: 0.48, flare: 1.2, color: 'second', legs: ['Pants'] } } },
  cowboy: { female: { skirt: { len: 0.72, flare: 1.55, color: 'second' } } },
  pirate: { male: { extras: [['cape', 'accent']] }, female: { skirt: { len: 0.8, flare: 1.5, color: 'accent' } } },
  ninja: { female: { skirt: { len: 0.36, flare: 1.4, pleats: true, color: 'second' } } },
  knight: { male: { extras: [['cape', 'accent']] }, female: { skirt: { len: 0.5, flare: 1.3, pleats: true, color: 'main' } } },
  viking: { male: { extras: [['cape', 'accent']] }, female: { skirt: { len: 0.75, flare: 1.4, color: 'second' } } },
  // 運動服：袖子、褲管外側兩條白線＋前面拉鍊；睡衣：前面一排扣子＋胸前口袋
  sport: { male: { extras: [['stripes', 'accent'], ['zip', 'accent']] }, female: { extras: [['stripes', 'accent'], ['zip', 'accent']] } },
  pajamas: { male: { extras: [['buttons', 'accent'], ['pocket', 'main']] }, female: { extras: [['buttons', 'accent'], ['pocket', 'main']] } },
  // 高領毛衣：脖子一圈高領、胸前一條花紋織帶
  sweater: { male: { extras: [['turtleneck', 'main'], ['knitband', 'accent']] }, female: { extras: [['turtleneck', 'main'], ['knitband', 'accent']] } },
  // 羽絨外套：一圈圈鼓起來的絎縫、毛毛領
  puffer: { male: { extras: [['puffer', 'main'], ['furcollar', 'accent']] }, female: { extras: [['puffer', 'main'], ['furcollar', 'accent']] } },
  // 長大衣：下擺到膝蓋（用裙子的做法，褲子照樣露出來）、雙排扣、翻領
  coat: { male: { skirt: { len: 0.6, flare: 1.12, color: 'main', coat: true }, extras: [['coatbuttons', 'accent'], ['lapel', 'main']] }, female: { skirt: { len: 0.62, flare: 1.18, color: 'main', coat: true }, extras: [['coatbuttons', 'accent'], ['lapel', 'main']] } },
  kimono: { female: { skirt: { len: 0.95, flare: 1.12, color: 'main' }, extras: [['bow', 'accent']] } },
  mage: { male: { extras: [['cape', 'second']] }, female: { skirt: { len: 0.95, flare: 1.55, color: 'main' } } },
  elf: { female: { skirt: { len: 0.45, flare: 1.45, color: 'main' } } },
  soldier: { male: { extras: [['tie', 'second']] }, female: { skirt: { len: 0.52, flare: 1.1, color: 'second' } } },
  dress: { female: { skirt: { len: 0.55, flare: 1.45, color: 'main', legs: ['Pants'] }, extras: [['bow', 'accent']] } },
  skirt: { female: { skirt: { len: 0.36, flare: 1.55, pleats: true, color: 'second', legs: ['Pants'] }, extras: [['bow', 'accent']] } },
  office: { female: { skirt: { len: 0.55, flare: 1.08, color: 'main' }, extras: [['shirtfront', 'second', '2d']] } }, // 套裝的褲子和外套同一個材質，小腿露出來像黑褲襪
  tuxedo: { male: { extras: [['shirtfront', 'second', '2d'], ['bowtie', '#1b1b20'], ['tails', 'main']] } }, // 模型的領帶改成和襯衫同色，換戴領結
  samurai: { male: { skirt: { len: 0.92, flare: 1.35, pleats: true, color: 'second' } } },
  royal: { male: { skirt: { len: 0.8, flare: 1.25, color: 'main', coat: true }, extras: [['cape', 'main'], ['coatbuttons', 'accent'], ['lapel', 'second']] } },
  gown: { female: { skirt: { len: 0.96, flare: 1.9, color: 'main' }, extras: [['bow', 'accent']] } },
  // 西裝模型本身就有領帶（3D 用點綴色換色），2D 另外畫襯衫前襟與領帶（第三欄 '2d'：只有 2D 畫）
  suit: { male: { extras: [['shirtfront', 'second', '2d'], ['tie', 'accent', '2d']] } },
  uniform: { male: { extras: [['shirtfront', 'second', '2d'], ['tie', 'accent', '2d']] } },
};
const styleOf = (look) => (look ? GENDER_STYLE[look.outfit]?.[look.gender === 'female' ? 'female' : 'male'] ?? null : null);
export const skirtOf = (look) => styleOf(look)?.skirt ?? null;
/** 配件：[[種類, 實際顏色, 只有 2D 畫]]；flat 為 false 時（3D）略過只有 2D 畫的 */
export const extrasOf = (look, flat = true) => (styleOf(look)?.extras ?? []).filter((e) => (flat || e[2] !== '2d') && !(e[0] === 'knitband' && printOf(look))).map(([k, c, d]) => [k, c.startsWith('#') ? c : look[c], d === '2d']);

/** 各模型的材質名稱：哪些是主色、輔色、點綴（換色時用） */
export const OUTFIT_SLOTS = {
  sport: [['Shirt', 'Detail'], ['Pants'], ['Belt']], pajamas: [['Shirt', 'Detail', 'Belt'], ['Pants'], []],
  sweater: [['Shirt', 'Detail'], ['Pants'], ['Belt']], puffer: [['Shirt', 'Detail'], ['Pants'], ['Belt']], coat: [['Shirt', 'Detail'], ['Pants'], ['Belt']],
  casual: [['Shirt'], ['Pants'], ['Belt']], soccer: [['Shirt'], ['Pants'], ['Belt']], swimsuit: [['Shirt', 'Pants'], [], ['Belt']], basketball: [['Shirt'], ['Pants'], ['Belt']], street: [['Shirt'], ['Pants'], ['Belt']], outdoor: [['Shirt'], ['Pants'], ['Belt']],
  suit: [['Black'], ['Shirt'], ['Details', 'Belt']], office: [['Black'], ['Shirt'], ['Details', 'Belt']],
  tuxedo: [['Black'], ['Shirt', 'Details'], ['Belt']], royal: [['Black'], ['Shirt'], ['Details', 'Belt']], gown: [['Shirt', 'Detail'], ['Pants'], ['Belt']], uniform: [['Black'], ['Shirt'], ['Details', 'Belt']], samurai: [['Clothes'], [], ['Band']],
  dress: [['Shirt'], [], ['Belt']], skirt: [['Shirt'], [], ['Belt']], classy: [['Shirt'], ['Pants'], ['Detail', 'Hat']],
  chef: [['Clothes'], ['DarkClothes'], ['Band']], doctor: [['Main'], ['Black'], ['Brown']], worker: [['Vest'], ['Pants'], ['Hat']],
  cowboy: [['Jacket'], ['Pants'], ['Scarf']], pirate: [['Clothes'], ['Brown'], ['Red']], ninja: [['Main'], ['Grey'], ['Details']],
  knight: [['Armor'], ['Armor_Dark'], ['Detail', 'Red']], viking: [['Main'], ['Pants'], ['Light']], kimono: [['Clothes'], [], ['Band']],
  mage: [['Clothes'], ['Hat'], ['Gold']], elf: [['Clothes'], ['Hat'], ['Gold']], soldier: [['Main'], ['DarkGreen'], ['Black']],
};
/** 衣服材質 → 3D 的粗糙度與金屬感 */
/** 配件：名稱、畫在哪裡（head 頭上、body 身上）、顏色（accent＝點綴色，其他是固定色） */
export const ACCESSORIES = {
  none: ['無', null, null],
  snorkel: ['蛙鏡呼吸管', 'head', '#ffb703'], // 潛水時自動戴上（script.js 的 dressUp）
  glasses: ['眼鏡', 'head', '#2b2730'],
  sunglasses: ['墨鏡', 'head', '#18181c'],
  headphones: ['耳機', 'head', 'accent'],
  earmuffs: ['耳罩', 'head', 'accent'],
  cap: ['棒球帽', 'head', 'accent'],
  beanie: ['毛帽', 'head', 'accent'],
  crown: ['皇冠', 'head', '#e3b341'],
  scarf: ['圍巾', 'body', 'accent'],
  necklace: ['項鍊', 'body', '#e3b341'],
  backpack: ['背包', 'body', 'accent'],
  watch: ['手錶', 'body', '#2b2730'],
  handbag: ['手提包', 'body', 'accent'],
  mittens: ['手套', 'body', 'accent'],
};
/** 同一個位置只能戴一種的配件（眼鏡和墨鏡都戴在眼睛上；帽子和耳機都戴在頭頂） */
const ACC_EXCLUSIVE = [['glasses', 'sunglasses', 'snorkel'], ['headphones', 'earmuffs', 'cap', 'beanie', 'crown']];
/** 戴在頭頂的配件：服裝本身有帽子、頭盔時不戴 */
const ACC_ON_TOP = new Set(['headphones', 'earmuffs', 'cap', 'beanie', 'crown']);
/** 整理配件清單：可以同時選好幾個；不認得的、「無」拿掉，順序照 ACCESSORIES；同一組只留後選的那個 */
export function normalizeAccessories(raw) {
  const list = (Array.isArray(raw) ? raw : raw ? [raw] : []).filter((k) => typeof k === 'string' && ACCESSORIES[k]?.[1]);
  const keep = new Set(list);
  for (const group of ACC_EXCLUSIVE) {
    const hit = list.filter((k) => group.includes(k));
    for (const k of hit.slice(0, -1)) keep.delete(k);
  }
  return Object.keys(ACCESSORIES).filter((k) => keep.has(k));
}
/** 要畫的配件與顏色；服裝有帽子、頭盔時不戴耳機和帽子（會穿過去） */
export function accessoriesOf(look) {
  return (look?.accessories ?? normalizeAccessories(look?.accessory))
    .filter((k) => ACCESSORIES[k]?.[1] && !(ACC_ON_TOP.has(k) && HEADWEAR.has(look.outfit)))
    .map((k) => ({ kind: k, where: ACCESSORIES[k][1], color: ACCESSORIES[k][2] === 'accent' ? look.accent : ACCESSORIES[k][2] }));
}

/** 角色身上的配件：外觀選的（accessoriesOf），加上劇本裡揹的書包（ch.wear，沒有外觀的角色也有） */
export function wornOf(ch) {
  const out = ch.look ? accessoriesOf(ch.look) : [];
  for (const w of ch.wear ?? []) if (ACCESSORIES[w.kind] && !out.some((a) => a.kind === w.kind)) out.push({ kind: w.kind, where: ACCESSORIES[w.kind][1], color: w.color });
  return out;
}

export const FABRICS = {
  cotton: ['棉質', 0.85, 0], denim: ['丹寧', 0.95, 0], linen: ['亞麻', 0.9, 0], wool: ['羊毛呢', 0.8, 0], knit: ['針織', 1, 0],
  leather: ['皮革', 0.42, 0.05], silk: ['絲綢', 0.25, 0.08], metal: ['金屬', 0.32, 0.75],
};
/** 配色偏好：一鍵套用 [主色, 輔色, 點綴, 鞋子] */
export const PALETTES = {
  大地色: ['#a0785a', '#5b4636', '#d9c3a0', '#3a2a22'],
  海洋藍: ['#3b6fd4', '#273c75', '#9ad0ec', '#f2f0ea'],
  森林綠: ['#4f7a4a', '#3a3a2a', '#c9a45a', '#5b4636'],
  莓果粉: ['#e07aa0', '#5a3a5e', '#f6d0de', '#f2f0ea'],
  黑白極簡: ['#2b2b30', '#f2f0ea', '#8d8d96', '#2b2b30'],
  復古紅: ['#a8432c', '#2f3a4a', '#e8c070', '#3a2a22'],
  糖果色: ['#f2c230', '#2fb3a6', '#f08bb0', '#8a5cc7'],
};

const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v ?? '')) ? String(v).toLowerCase() : d);
const pick = (v, table, d) => (Object.hasOwn(table, v) ? v : d);

const colorGap = (a, b) => [1, 3, 5].reduce((t, i) => t + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0);

/** 整理成固定欄位（缺的補預設值）；給角色建立頁、劇本、AI 回來的資料共用 */
export function normalizeLook(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const gender = pick(r.gender, GENDERS, 'male');
  const age = pick(r.age, AGES, 'adult');
  let outfit = pick(r.outfit, OUTFITS, 'casual');
  // 選了另一種性別限定的服裝（例如切換性別時）：換成對應款式，配色也用那套的原色
  const swapped = !!OUTFIT_GENDER[outfit] && OUTFIT_GENDER[outfit] !== gender;
  if (swapped) outfit = OUTFIT_SWAP[outfit];
  const [m, s, a] = OUTFITS[outfit][3];
  const look = {
    gender, age,
    height: pick(r.height, HEIGHTS, 'mid'),
    build: pick(r.build, BUILDS, 'regular'),
    skin: hex(r.skin, SKIN_TONES.自然),
    hair: pick(r.hair, HAIR_STYLES, gender === 'female' ? 'long' : 'short'),
    hairColor: hex(r.hairColor, age === 'elder' ? HAIR_TONES.灰白 : HAIR_TONES.深棕),
    eyes: hex(r.eyes, EYE_TONES.黑),
    outfit,
    fabric: pick(swapped ? null : r.fabric, FABRICS, OUTFITS[outfit][4]),
    main: hex(swapped ? null : r.main, m), second: hex(swapped ? null : r.second, s), accent: hex(swapped ? null : r.accent, a),
    shoes: hex(r.shoes, '#3a2a22'),
    beard: pick(r.beard, BEARDS, 'none'),
    pattern: pick(r.pattern, PATTERNS, 'none'),
    // 配件可以同時選好幾個；舊資料的 accessory（單選）也認得
    accessories: normalizeAccessories(r.accessories ?? r.accessory),
    // 固定的配音聲音（VOICE_PRESETS 的 id）；null 表示依性別與年齡自動分配
    voice: VOICE_PRESETS[r.voice] ? r.voice : null,
  };
  // 圖案顏色沒給時：用點綴色；和主色太接近就看主色深淺改用白色或深色
  look.patternColor = hex(r.patternColor, colorGap(look.accent, look.main) > 200 ? look.accent : colorGap(look.main, '#ffffff') > 200 ? '#ffffff' : '#3a4256');
  look.hk = +(AGES[age][1] * HEIGHTS[look.height][1]).toFixed(3);
  look.wk = BUILDS[look.build][1];
  return look;
}

/**
 * 角色建立可以選的固定聲音（Claude Flow 的 Azure 配音，清單與 api/_lib/azure-voice.js 的 VOICE_PRESETS 一致）：
 * [名稱, 配音類型]。tw- 是台灣腔，cn- 是普通話腔。沒選（null）時依性別與年齡自動分配。
 */
export const VOICE_PRESETS = {
  'tw-girl': ['小女孩（曉雨）', 'girl'], 'tw-boy': ['小男孩（雲哲・調高）', 'boy'],
  'tw-teen-girl': ['少女（曉雨）', 'girl'], 'tw-teen-boy': ['少年（雲哲・微調高）', 'boy'],
  'tw-woman': ['女性（曉臻）', 'woman'], 'tw-man': ['男性（雲哲）', 'man'],
  'tw-grandma': ['奶奶（Gemini・粗糙沙啞）', 'old-woman'], 'tw-grandpa': ['爺爺（Gemini・粗糙沙啞）', 'old-man'],
  'cn-girl': ['小女孩（曉雙，普通話）', 'girl'], 'cn-boy': ['小男孩（雲夏，普通話）', 'boy'],
  'cn-woman': ['女性（曉曉，普通話）', 'woman'], 'cn-man': ['男性（雲希，普通話）', 'man'],
};

/** 配音：角色建立選了固定聲音就用它，否則依性別與年齡 */
export function voiceOf(look) {
  if (VOICE_PRESETS[look.voice]) return look.voice;
  const f = look.gender === 'female';
  if (look.age === 'elder') return f ? 'old-woman' : 'old-man';
  if (look.age === 'adult') return f ? 'woman' : 'man';
  return f ? 'girl' : 'boy';
}

/** 外觀套到劇本的人物上（引擎原本的欄位也一併換掉，2D 畫風才看得到） */
export function applyLook(ch, raw) {
  const look = normalizeLook(raw);
  // 2D 的褲子：西裝類的輔色是襯衫，褲子和外套同色
  const pants = PANTS_MAIN.has(look.outfit) ? look.main : look.second;
  Object.assign(ch, { kind: 'person', look, color: look.main, pants, hair: look.hair, hairColor: look.hairColor, size: 'normal', voice: voiceOf(look) });
  delete ch.species; delete ch.critter; delete ch.breed;
  return ch;
}

const PANTS_MAIN = new Set(['suit', 'tuxedo', 'uniform', 'office', 'royal']);

/** 3D 模型：依性別挑男版或女版（兩版身體一樣，只有頭髮不同；頭髮另外依髮型決定，見 hairPlan） */
export function lookModel(look) {
  const o = OUTFITS[look.outfit] ?? OUTFITS.casual;
  return look.gender === 'female' ? o[2] : o[1];
}

// 3D 髮型盡量用 Quaternius 模型本身做好的頭髮：模型原本就是這種髮型就直接用，不是的話從別的模型借一份頭髮來綁到骨架上
/** 模型原本就是這種髮型（直接用自己的頭髮） */
const OWN_HAIR = {
  short: new Set(['casual_male', 'suit_male', 'doctor_male_young', 'cowboy_male']), // 廚師、紳士的頭髮連著八字鬍，不用
  slick: new Set(['casual3_male', 'doctor_male_old']), // 往後梳、露出額頭
  long: new Set(['casual3_female', 'doctor_female_young', 'doctor_female_old', 'viking_female', 'pirate_female', 'witch']), // 披肩、沒有綁起來
  wavy: new Set(['casual3_female', 'doctor_female_young', 'doctor_female_old', 'viking_female', 'pirate_female', 'witch']), // 長髮再做成波浪
  ponytail: new Set(['casual_female', 'casual2_female', 'suit_female', 'soldier_female', 'cowboy_female', 'worker_female']), // 後面綁成一束
};
/** 髮型 → 借頭髮的模型；extra 是另外用程式加的部分（髮髻、貼頭短髮：三分頭，刺蝟頭的兩側） */
const HAIR_DONOR = {
  short: ['casual_male'], spiky: ['casual2_male', 'buzz'], bob: ['chef_female'], long: ['casual3_female'], ponytail: ['ninja_female'],
  bun: ['kimono_female', 'bun'], pigtails: ['kimono_female', 'buns'], buzz: [null, 'buzz'], bald: [null],
  // 男生短髮：後梳、莫霍克有現成的頭髮（維京人的連著鬍子，只留頭頂）；其他款是 hair3d.js 的 boyHair 照模型的髮束風格做的
  slick: ['casual3_male'], mohawk: ['viking_male', 'mohawk'], sidepart: [null, 'sidepart'], fringe: [null, 'fringe'], bowl: [null, 'bowl'], curlytop: [null, 'curltop'],
  curly: [null, 'curls'], wavy: ['casual3_female', 'waves'],
  // 雙馬尾、辮子：往後梳的頭髮（和髮髻同一份），馬尾和麻花辮用程式做
  twintails: ['kimono_female', 'twintails'], braid: ['kimono_female', 'braid'], braids: ['kimono_female', 'braids'],
};
/**
 * 3D 頭髮的做法：own 用模型自己的頭髮；donor 從哪個模型借（people/ 底下的檔名）；extra 另外加的部分。
 * @returns {{ own: boolean, donor: string | null, extra: string | null }}
 */
export function hairPlan(look, model = lookModel(look)) {
  const [donor, extra = null] = HAIR_DONOR[look.hair] ?? HAIR_DONOR.short;
  // 拿紳士淑女模型當底的服裝：模型自己的頭髮連著八字鬍，一律借別人的
  const own = (!OUTFIT_HIDE[look.outfit] && !!OWN_HAIR[look.hair]?.has(model)) || donor === model;
  return { own, donor: own ? null : donor, extra };
}

/** 一句話描述（給 AI 的提示詞與角色卡片） */
export function describeLook(look) {
  const who = { child: ['男孩', '女孩'], teen: ['少年', '少女'], adult: ['男人', '女人'], elder: ['爺爺', '奶奶'] }[look.age][look.gender === 'female' ? 1 : 0];
  const accs = look.accessories ?? [], name = (k) => ACCESSORIES[k][0];
  const worn = accs.filter((k) => !['backpack', 'handbag'].includes(k)).map(name);
  const acc = (worn.length ? `，戴${worn.join('、')}` : '') + (accs.includes('backpack') ? '，揹背包' : '') + (accs.includes('handbag') ? '，提著手提包' : '');
  const beard = BEARDS[look.beard] && look.beard !== 'none' ? `，${BEARDS[look.beard]}` : '', print = printOf(look) ? PATTERNS[look.pattern][0] : '';
  return `${who}，${HAIR_STYLES[look.hair]}${beard}，穿${print}${outfitName(look.outfit, look.gender)}${acc}`;
}
