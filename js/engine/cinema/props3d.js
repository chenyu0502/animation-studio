// 3D 電影風、3D 寫實風的立體道具：Quaternius 模型（vendor/quaternius/，CC0）。沒有對應模型的道具照舊用 2D 看板。
// 每個道具：m 模型檔、k 大小倍數（模型最長邊對齊 2D 圖的高度，扁平的東西看起來較小時放大一點）、
// tilt 往鏡頭傾斜（扁平的披薩、鬆餅平放看不到，立起來一點），yaw 繞垂直軸轉（側面比較好認的轉個角度）。
export const PROPS3D = {
  // 食物（Ultimate Food Pack，food/）
  apple: { m: 'food/apple' }, greenapple: { m: 'food/apple_green' }, banana: { m: 'food/banana', yaw: 0.4 }, carrot: { m: 'food/carrot', k: 1.1 },
  bread: { m: 'food/bread', yaw: 0.6 }, burger: { m: 'food/burger' }, pizza: { m: 'food/pizza_slice', tilt: 0.9, k: 1.1 }, donut: { m: 'food/donut1', tilt: 0.7 },
  sushi: { m: 'food/sushi_nigiri1', yaw: 0.3 }, fish: { m: 'food/fish', yaw: Math.PI / 2, k: 1.1 }, icecream: { m: 'food/icecream_2' },
  hotdog: { m: 'food/hotdog', yaw: Math.PI / 2, tilt: 0.6, k: 1.1 }, fries: { m: 'food/fries', yaw: 0.5 }, croissant: { m: 'food/croissant' }, pancake: { m: 'food/pancakes_stack', tilt: 0.3 },
  waffle: { m: 'food/waffle', tilt: 0.9 }, cupcake: { m: 'food/cupcake' }, chocolate: { m: 'food/chocolatebar', tilt: 1.1 }, steak: { m: 'food/steak', tilt: 0.8 },
  chicken: { m: 'food/chickenleg', yaw: 0.3 }, bacon: { m: 'food/bacon_cooked', tilt: 1.2, k: 1.1 }, egg: { m: 'food/egg_whole_white', k: 0.8 },
  soup: { m: 'food/cookingpot_soup', tilt: 0.3 }, orange: { m: 'food/orange' }, tomato: { m: 'food/tomato' }, eggplant: { m: 'food/eggplant', yaw: 0.3 },
  broccoli: { m: 'food/broccoli' }, pepper: { m: 'food/pepper_green' }, lettuce: { m: 'food/lettuce_whole' }, avocado: { m: 'food/avocado' }, coconut: { m: 'food/coconut' },
};
/** 劇本用到、有 3D 模型的道具檔案（匯出前先載入） */
export const props3dFiles = (props = []) => [...new Set(props.map((p) => PROPS3D[p.kind]?.m).filter(Boolean))];
