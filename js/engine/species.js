// Kenney「Animal Pack Remastered」的圓形動物頭（CC0，vendor/kenney/animals/License.txt）。
// 這些動物用狗的四腳身體（程式畫），頭換成 Kenney 的圖；身體顏色跟著頭，預設大小跟著動物。
// 鳥類、海中動物、蛇不適合四腳身體，沒有收；貓、狗用原本程式畫的頭。
// img：圖片大小（素材像素）。臉是下方的 128×128 圓形，上方多出來的是耳朵、角。
export const SPECIES = {
  bear: { name: '熊', alias: ["熊"], size: 'big', color: '#a16639', img: [154, 132] },
  buffalo: { name: '水牛', alias: ["水牛", "牛魔王"], size: 'big', color: '#5f422d', img: [183, 152] },
  cow: { name: '乳牛', alias: ["乳牛", "牛", "cattle", "公牛", "bull"], size: 'big', color: '#f4f4f4', img: [145, 128] },
  crocodile: { name: '鱷魚', alias: ["鱷魚", "鱷", "alligator", "croc"], size: 'normal', color: '#2ecc71', img: [129, 128] },
  elephant: { name: '大象', alias: ["大象", "象"], size: 'big', color: '#d2d0d0', img: [183, 154] },
  frog: { name: '青蛙', alias: ["青蛙", "蛙", "toad"], size: 'small', color: '#4fc867', img: [130, 144] },
  giraffe: { name: '長頸鹿', alias: ["長頸鹿"], size: 'big', color: '#ffcc00', img: [154, 162] },
  goat: { name: '山羊', alias: ["山羊", "羊", "sheep", "lamb", "綿羊", "羊駝", "草泥馬", "alpaca", "llama"], size: 'normal', color: '#a16639', img: [184, 171] },
  gorilla: { name: '大猩猩', alias: ["大猩猩", "猩猩", "ape"], size: 'big', color: '#4a4a52', img: [129, 128] },
  hippo: { name: '河馬', alias: ["河馬", "hippopotamus"], size: 'big', color: '#528cdb', img: [154, 128] },
  horse: { name: '馬', alias: ["馬", "pony", "小馬", "白馬", "驢", "驢子", "donkey"], size: 'big', color: '#a16639', img: [129, 141] },
  monkey: { name: '猴子', alias: ["猴子", "猴"], size: 'normal', color: '#a16639', img: [174, 128] },
  moose: { name: '麋鹿', alias: ["麋鹿", "鹿", "deer", "reindeer", "馴鹿"], size: 'big', color: '#a16639', img: [269, 162] },
  panda: { name: '熊貓', alias: ["熊貓", "貓熊"], size: 'normal', color: '#f5f5f5', img: [174, 128] },
  pig: { name: '豬', alias: ["豬", "小豬", "piggy"], size: 'normal', color: '#ee9fee', img: [144, 128] },
  rabbit: { name: '兔子', alias: ["兔子", "兔", "bunny", "hare"], size: 'small', color: '#d2d0d0', img: [129, 176] },
  rhino: { name: '犀牛', alias: ["犀牛", "rhinoceros"], size: 'big', color: '#d2d0d0', img: [154, 128] },
  sloth: { name: '樹懶', alias: ["樹懶"], size: 'normal', color: '#a16639', img: [129, 128] },
  zebra: { name: '斑馬', alias: ["斑馬"], size: 'big', color: '#f2f2f2', img: [128, 141] },
};
