// 3D 電影風的立體道具：Quaternius 模型（vendor/quaternius/，CC0）。沒有對應模型的道具照舊用 2D 看板。
// 每個道具：m 模型檔（gen：程式產生，toys3d.js）、k 大小倍數（模型最長邊對齊 2D 圖的高度，扁平的東西看起來較小時放大一點）、
// tilt 往鏡頭傾斜（扁平的披薩、鬆餅平放看不到，立起來一點），yaw 繞垂直軸轉（側面比較好認的轉個角度），
// lean 拿在手上時往面向的方向斜舉（釣竿），握在下端。
// 大型道具（交通工具、號誌）改用 hM：模型高度（公尺，人約 1.55），z：放在角色後面的深度（車很長，放在舞台上會擋住人）。
export const PROPS3D = {
  // 程式產生的道具（toys3d.js，gen：沒有模型檔）。grip：拿在手上時，手在道具高度的哪裡（預設 0.3），holdK：拿在手上時再放大（小東西拿著才看得清楚）；雨傘、氣球的 k 放大到舉著時傘面、氣球在頭的上方
  balloon: { gen: true, grip: 0, k: 1.5 }, gift: { gen: true }, umbrella: { gen: true, grip: 0.05, k: 1.45 }, kite: { gen: true },
  guitar: { gen: true, lean: 0.85, grip: 0.45 }, skateboard: { gen: true, k: 1.2 }, teddy: { gen: true }, shell: { gen: true, k: 1.4 },
  strawberry: { gen: true }, grapes: { gen: true }, lollipop: { gen: true }, candy: { gen: true, k: 1.1 }, riceball: { gen: true }, dumpling: { gen: true, k: 1.1 },
  milk: { gen: true }, drink: { gen: true }, drum: { gen: true }, crayon: { gen: true, k: 1.1 }, pencil: { gen: true, k: 1.1 }, wand: { gen: true, lean: 0.5, grip: 0.15 },
  letter: { gen: true, k: 1.1 }, popper: { gen: true, holdK: 1.6 }, lantern: { gen: true }, wateringcan: { gen: true, grip: 0.85 }, newspaper: { gen: true, grip: 0.45, holdK: 1.2 }, openbook: { gen: true, grip: 0.4 }, exam: { gen: true, grip: 0.35 }, hulahoop: { gen: true, grip: 0.95 }, sunflower: { gen: true, grip: 0.2 }, rose: { gen: true, grip: 0.25, holdK: 1.6 }, bouquet: { gen: true, grip: 0.2 },
  scooter: { gen: true, hM: 0.95, z: -0.9 }, package: { gen: true, hM: 0.5 }, cart: { gen: true, hM: 1 }, xmastree: { gen: true, hM: 2.4, z: -1.8 },
  // 食物（Ultimate Food Pack，food/）
  apple: { m: 'food/apple' }, greenapple: { m: 'food/apple_green' }, banana: { m: 'food/banana', yaw: 0.4 }, carrot: { m: 'food/carrot', k: 1.1 },
  bread: { m: 'food/bread', yaw: 0.6 }, burger: { m: 'food/burger' }, pizza: { m: 'food/pizza_slice', tilt: 0.9, k: 1.1 }, donut: { m: 'food/donut1', tilt: 0.7 },
  sushi: { m: 'food/sushi_nigiri1', yaw: 0.3 }, fish: { m: 'food/fish', yaw: Math.PI / 2, k: 1.1 }, icecream: { m: 'food/icecream_2' },
  hotdog: { m: 'food/hotdog', yaw: Math.PI / 2, tilt: 0.6, k: 1.1 }, fries: { m: 'food/fries', yaw: 0.5 }, croissant: { m: 'food/croissant' }, pancake: { m: 'food/pancakes_stack', tilt: 0.3 },
  waffle: { m: 'food/waffle', tilt: 0.9 }, cupcake: { m: 'food/cupcake' }, chocolate: { m: 'food/chocolatebar', tilt: 1.1 }, steak: { m: 'food/steak', tilt: 0.8 },
  chicken: { m: 'food/chickenleg', yaw: 0.3 }, bacon: { m: 'food/bacon_cooked', tilt: 1.2, k: 1.1 }, egg: { m: 'food/egg_whole_white', k: 0.8 },
  soup: { m: 'food/cookingpot_soup', tilt: 0.3 }, orange: { m: 'food/orange' }, tomato: { m: 'food/tomato' }, eggplant: { m: 'food/eggplant', yaw: 0.3 },
  broccoli: { m: 'food/broccoli' }, pepper: { m: 'food/pepper_green' }, lettuce: { m: 'food/lettuce_whole' }, avocado: { m: 'food/avocado' }, coconut: { m: 'food/coconut' },
  // 交通工具與號誌（Public Transport Pack，transport/）：側面朝鏡頭
  bus: { m: 'transport/bus', hM: 2.3, z: -2.2, nose: -1 }, schoolbus: { m: 'transport/schoolbus', hM: 2.3, z: -2.2, nose: -1 },
  taxi: { m: 'transport/taxi', hM: 1.25, yaw: Math.PI / 2, z: -1.6 }, ambulance: { m: 'transport/ambulance', hM: 2.0, yaw: Math.PI / 2, z: -2.0 },
  tram: { m: 'transport/train', hM: 2.5, yaw: Math.PI / 2, z: -2.6 }, bicycle: { m: 'transport/squareframebicycle', hM: 0.95, yaw: Math.PI / 2, z: -0.9 },
  // 汽車（Cars Pack，transport/）
  car: { m: 'transport/normalcar1', hM: 1.4, yaw: Math.PI / 2, z: -1.6 }, policecar: { m: 'transport/cop', hM: 1.6, yaw: Math.PI / 2, z: -1.6 },
  racecar: { m: 'transport/sportscar', hM: 1.15, yaw: Math.PI / 2, z: -1.6 }, suv: { m: 'transport/suv', hM: 1.7, yaw: Math.PI / 2, z: -1.7 },
  trafficlight: { m: 'transport/trafficlight', hM: 2.6, z: -1.2 }, stopsign: { m: 'transport/trafficsign1', hM: 2.1, yaw: Math.PI / 2, z: -1.2 },
  cone: { m: 'transport/trafficcone', hM: 0.6, z: -0.6 },
  // 釣魚（Animated Cute Fish Pack，fish/）：釣竿、蟲拿在手上；小船、碼頭側面朝鏡頭，放在角色後面
  fishingrod: { m: 'fish/fishingrod_lvl1', k: 3.2, lean: 0.75 }, worm: { m: 'fish/worm', k: 0.9 },
  boat: { m: 'fish/boat', hM: 0.95, yaw: Math.PI / 2, z: -1.6 }, dock: { m: 'fish/dock_long', hM: 1.6, yaw: Math.PI / 2, z: -2.2 },
  // 其他食物與餐具（Ultimate Food Pack）
  soda: { m: 'food/soda' }, mushroom: { m: 'food/mushroom' }, cheese: { m: 'food/cheese_singles', tilt: 0.8 }, friedegg: { m: 'food/egg_fried', tilt: 1.0 },
  chopsticks: { m: 'food/chopsticks', yaw: 0.5, tilt: 0.4 }, fork: { m: 'food/fork', tilt: 0.6 }, spoon: { m: 'food/spoon', tilt: 0.6 }, chili: { m: 'food/pepper_red', yaw: 0.4 },
  jar: { m: 'food/jar_large' }, bottle: { m: 'food/bottle1' }, pumpkin: { m: 'food/pumpkin' },
  // 家具（Ultimate House Interior Pack）：正面朝鏡頭，放在角色後面
  bed: { m: 'interior/bed_single', hM: 0.8, yaw: Math.PI / 2, z: -1.4 }, plant: { m: 'interior/houseplant_1', hM: 1.0, z: -0.9 },
  door: { m: 'interior/door_1', hM: 2.1, z: -1.2 }, toilet: { m: 'interior/bathroom_toilet', hM: 0.75, z: -0.9 },
  bathtub: { m: 'interior/bathroom_bathtub', hM: 0.6, z: -1.2 }, trashcan: { m: 'interior/trashcan_small1', hM: 0.55, z: -0.7 },
  // 作物（Ultimate Crops Pack，crops/）
  watermelon: { m: 'crops/watermelon' }, flower: { m: 'crops/flower', k: 1.1 }, corn: { m: 'crops/corn', yaw: 0.5, tilt: 0.3 },
  // 植物、石頭（Ultimate Nature Pack，nature/）：放在角色後面
  cactus: { m: 'nature/cactus_1', hM: 1.4, z: -1.0 }, palmtree: { m: 'nature/palmtree_1', hM: 4, z: -2.2 }, tree: { m: 'nature/commontree_1', hM: 3.8, z: -2.2 },
  pinetree: { m: 'nature/pinetree_1', hM: 4.2, z: -2.2 }, rock: { m: 'nature/rock_1', hM: 0.8, z: -0.8 },
  // 其他小道具（Quaternius 的 Junk Food、Ultimate RPG Items、Ultimate Platformer、Survival 各包，items/）；營火放在地上
  cake: { m: 'items/cake' }, cookie: { m: 'items/cookie', tilt: 0.8, k: 0.9 }, bone: { m: 'items/bone', yaw: 0.3 }, book: { m: 'items/book', yaw: -0.5 },
  star: { m: 'items/star' }, heart: { m: 'items/heart' }, crown: { m: 'items/crown', tilt: 0.3 }, key: { m: 'items/key', tilt: 1.3, k: 1.1 },
  gem: { m: 'items/gem', yaw: 0.4 }, trophy: { m: 'items/trophy' }, backpack: { m: 'items/backpack', yaw: 0.3 }, phone: { m: 'items/phone', yaw: 0.3 },
  // 相機：程式組的低多邊形模型（vendor/models/camera.glb，tools/make-camera.mjs 產生），鏡頭朝前、往鏡頭轉一點才看得到鏡頭
  camera: { m: '../models/camera', yaw: -0.55 },
  // 寶箱：程式組的模型（vendor/models/chest.glb，tools/make-chest.mjs 產生），箱蓋是 Lid 節點，打開時往後掀、裡面的金幣發光；放在角色後面一點
  chest: { m: '../models/chest', hM: 0.62, yaw: -0.3, z: -0.55, lid: 'Lid' },
  campfire: { m: 'items/campfire', hM: 0.9, z: -0.6, glow: 'Fire' },
};
/** 劇本用到、有 3D 模型的道具檔案（匯出前先載入） */
export const props3dFiles = (props = []) => [...new Set(props.map((p) => PROPS3D[p.kind]?.m).filter(Boolean))];

/** 看書時（手上的書帶著翻頁進度 flip）換成攤開的書（toys3d.js 的 openbook，會翻頁）；平常拿著的書照舊是闔起來的模型 */
export const heldProp = (h) => (h.kind === 'book' && h.flip != null ? { ...h, kind: 'openbook' } : h);
