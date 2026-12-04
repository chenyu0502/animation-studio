# 動畫製作（animation-studio）

Claude Flow 的子網站（`/animate/`）：說幾句話，AI 寫劇本，程式畫出動畫；同一個故事可以切換畫風比較，最後在瀏覽器裡匯出 MP4 或 PNG。

## 怎麼運作

```
提示詞 ──Gemini（Claude Flow 的 /api/animate/script）──▶ 劇本 JSON
劇本 ──js/engine/script.js 檢查、替換不認得的東西──▶ compile.js 時間軸
時間軸 + 畫風（js/styles/*.js）──render.js──▶ 1920×1080 canvas，每秒 24 格
時間軸 ──music.js（Web Audio 合成）──▶ 配樂與音效
canvas + 配樂 ──exporter.js（WebCodecs + mp4-muxer）──▶ MP4
```

- **劇本與畫風分開**：劇本只描述「誰在哪裡做什麼」（角色、動作、道具、鏡頭、字幕、特效），不含任何畫法，所以換畫風是即時的，不用再呼叫 AI。
- **引擎會的東西**（第一期）：
  - 角色：人（小孩／大人）、貓、狗，以及 19 種動物（兔子、熊、熊貓、豬、乳牛、水牛、馬、斑馬、大象、長頸鹿、山羊、猴子、大猩猩、河馬、犀牛、麋鹿、鱷魚、青蛙、樹懶）：四腳身體用程式畫，頭換成 Kenney「Animal Pack Remastered」的圓形頭像，所有畫風都用；身體顏色跟著頭、預設大小跟著動物（`engine/species.js`）。劇本的 `kind` 寫英文代號、中文名或別名都可以（`script.js` 的 `speciesOf`，「熊貓」不會被當成「熊」）。另有 26 種全身動物（小鳥、鴨子、母雞、公雞、小雞、企鵝、貓頭鷹、鸚鵡、蝴蝶、天鵝、紅鶴、烏龜、蝸牛、蛇、螃蟹、老鼠、松鼠、刺蝟、袋鼠、老虎、恐龍、海豚、鯊魚、魚、河豚、章魚）：整張 Microsoft Fluent Emoji 側面圖（`engine/critters.js`、`rig.js` 的 `drawCritter`），所有畫風都用；沒有骨架，依物種用「一跳一跳、左右搖擺、大步走、伸縮滑行、在空中拍翅、在半空中游」來動，跳起、跌倒、轉圈、躺下、說話則用擠壓伸展與傾斜表現。圖片原本的朝向記在資料表，面向另一邊時鏡射。
  - 場景：雪地公園、海邊、城市街道、森林、草地公園、家裡客廳、海底、沙漠、蘑菇森林、糖果王國，各有白天、黃昏、晚上。
  - 海底（`sea`，劇本寫「海底」「海裡」「珊瑚礁」「underwater」都會對到）：水色上淺下深，沒有太陽、雲與天氣，改成從水面照下、左右擺動的光束與水面波光；遠處有岩石海草剪影與游過的魚群，近處有會隨水流搖擺的海草珊瑚、岩石、冒上去的泡泡、游來游去的小魚，沙地上有貝殼與海星。會游的全身動物（魚、河豚、章魚、海豚、鯊魚）浮在水中不貼地。插畫角色風的海草、岩石、泡泡、小魚用 Kenney「Fish Pack」的圖（`stamp` 加了 `flip` 鏡射與 `skew` 搖擺），其他畫風用程式畫。
  - 沙漠（`desert`）：遠處有平頂山、兩層沙丘與仙人掌剪影，近處有仙人掌、石頭、路牌，沙地上有小石子。蘑菇森林（`mushroom`）：遠處山丘上有巨大蘑菇剪影，近處有紅、棕、米色的大小蘑菇與草叢，晚上有忽明忽暗的螢火蟲。糖果王國（`candy`）：粉紅色天空，遠處是淋了白色糖霜的薄荷綠與粉色山丘和巨大棒棒糖剪影，近處有棒棒糖、拐杖糖、軟糖，地上撒彩色糖粒。劇本寫「荒漠」「香菇」「甜點」等也會對到。插畫角色風的仙人掌、蘑菇、棒棒糖等用 Kenney「Platformer Art Deluxe」的向量圖（以 4 倍、蘑菇 12 倍點陣化後裁切，`vendor/kenney/plat/`），其他畫風用程式畫。
  - 動作：30 個。其中為了照故事演出的幾個：`duck` 蹲下閃躲（雪球飛到時正在蹲，雪球會從頭上飛過，繼續往後飛，後面有雪人就打中雪人）、`roll` 滾雪球（雪球在腳前面的地上，滾越久越大，最多 4.5 倍；滾的人沒寫雪球 id 時會自動拿到一顆自己的，別人丟雪球不會拿走它）、`lift` 舉起（大雪球舉在頭上，接著 `throw` 用雙手往前砸）。`throw` 的 `target` 可以是陣列，一次砸中好幾個人（大雪球的撞擊更大）。坐下後緊接著笑、說話、歡呼等動作時繼續坐著（3D 骨架也維持坐姿）。
  - 道具：14 種程式畫的道具，加上 46 種 Microsoft Fluent Emoji 的道具（`fluent.js` 的 `EXTRA_PROPS`）：40 種拿得起來的食物與物品（香蕉、漢堡、披薩、飯糰、牛奶、泰迪熊、風箏、足球、吉他、書包、皇冠、魔法棒、花束、手機、相機、獎盃、燈籠等），以及 6 種大型道具（汽車、公車、腳踏車、滑板車、聖誕樹、營火）只能放在地上；另有程式畫的雪人（`snowman`，笑咪咪的，被雪球打中時帽子飛走、落在後面的地上，3D 電影風的雪人、雪人帽子與雪球不用 2D 看板，改用和場景同一套的低多邊形 3D 物件：雪人就是雪景原本的雪人（`world.js` 的 `makeSnowman`，劇本有雪人道具時移到舞台上、場景不再另外放），帽子被打中時翻著飛出去、側躺在地上，雪球是 3D 球，滾大、舉起、飛行都跟著放大），劇本要撿、丟、送、吃時改成揮手並說明。擴充道具沒有程式畫版本，所有畫風都用平面版的圖。
  - 特效：9 種，加上 19 種動態表情（燈泡、音符、火焰、星星、愛心眼、大哭、笑翻、嚇壞、思考、腦袋爆炸、派對、拍手、加油、氣炸、鬼、一百分、煙火、彩虹、閃電）。
  - 鏡頭：全景、中景、特寫。
  - 完整清單在 `js/engine/script.js`；Claude Flow 的 `api/_lib/animate.js` 提示詞裡也有一份，**兩邊要一致**。
- **雲端儲存**（`cloud.js`）：我的作品與演員班底存在 Claude Flow 的 Firestore（`animate/{uid}/data/works`、`cast`），透過登入檢查提供的 `window.ClaudeFlowAnimate.loadData`、`saveData` 存取，動畫製作本身不載入 Firebase。localStorage 當快取：畫面照常同步讀寫，有變動時 0.8 秒後存上雲端（連續修改只存最後一次）；打開頁面時以雲端為準；雲端還沒有資料時，把這台電腦原本存的搬上去。雲端無法使用（離線、資料庫規則尚未發布）時照舊只存在這台電腦，卡片標題旁會說明。
- **角色建立**（`creator.js`、`engine/looks.js`，網址 `#cast`）：像 RPG 開場建角色一樣設定外觀，存成「演員班底」（每個帳號最多 24 位，存在 Claude Flow 的雲端，見下方「雲端儲存」）。基礎輪廓：性別、年齡（兒童、少年、成人、長者）、身高、體型、膚色、髮型、髮色、瞳色；穿搭風格：每種服裝都有男生版與女生版（`looks.js` 的 `GENDER_STYLE`、名稱依性別換）。Quaternius 的女版衣服和男版一樣，差別用程式加：女生版多半加裙子（`three3d.js` 的 `addSkirt`，依款式不同裙長、下擺、百褶，接在 Hips 骨頭上，褲子換成膚色當光腿），男生版加配件（`addExtras`：領結、領帶、披風、燕尾），女生另有胸前蝴蝶結、圍裙。性別限定款式：男生有西裝領帶、燕尾禮服、武士袴、學生制服，女生有連身洋裝、襯衫百褶裙、套裝窄裙，切換性別時換成對應款式。日常與冬季款式（男女都有）：運動服（四肢外側直條、拉鍊）、睡衣（一排扣子、胸前口袋）、高領毛衣長褲（高領、胸前織帶）、羽絨外套（一圈圈絎縫、毛毛領）、長大衣（及膝下擺、雙排扣、翻領）；這幾套用 oldclassy 模型的長袖長褲當底，拿掉高帽（`looks.js` 的 `OUTFIT_HIDE`），不用它帶鬍子的頭髮，細節在 `addExtras` 依量到的身體、四肢、脖子表面做（只量主要綁在該骨頭上的頂點，不會量到手臂或另一條腿），2D 也畫得出來（長大衣下擺裡面還是褲子）。2D 畫風也畫裙子、披風、燕尾、領帶與蝴蝶結；8 種材質、7 組配色偏好，以及主色、輔色、點綴、鞋子的細部配色，可以隨機產生。配件可以同時選好幾個（`looks.js` 的 `ACCESSORIES`、`accessoriesOf`，存在 `look.accessories` 陣列；舊資料的單選 `accessory` 也認得）：眼鏡、墨鏡、耳機、耳罩、棒球帽、毛帽、圍巾、項鍊、背包、手錶、手提包、手套；眼鏡和墨鏡二選一，耳機、耳罩、棒球帽、毛帽四選一（都留後選的）；耳罩是細頭帶加兩團毛毛，手套是包住拳頭的連指手套加手腕反摺（2D 把手換成手套），按「無」全部拿掉，耳機、帽子、圍巾、背包、手提包用點綴色；3D 的眼鏡、墨鏡、耳機、帽子在 `hair3d.js` 依量到的眼睛位置做在頭上（眼鏡兩邊各自對準自己的眼睛：上緣在眉毛下方、下緣在眼睛下方，寬度不超過兩眼距離的一半，鏡框順著兩眼連線的角度；2D 的鏡框比最大的眼睛大一圈、兩邊同高，鏡腳水平）（帽子的帽緣在眉毛上方，帽緣以上的頭髮剪掉，帽身大小照帽緣那圈頭髮，髮髻移到後頸），圍巾、項鍊、背包在 `three3d.js` 的 `addExtras` 依衣服表面做在身上（項鍊是一條細管子，掛在後頸、往前垂到胸口最低，墜子吊在最低點），手錶依量到的手腕粗細套在左前臂（LowerArmL 骨頭），手提包掛在左拳（FistL 骨頭）下面；2D 畫在臉上、頭頂、身上與前面的手（手上拿著道具時不畫手提包；手繪繪本風的手繪頭不畫頭上的配件，插畫角色風用現成角色圖，不畫配件）；戴帽子、頭盔的服裝不戴耳機與帽子。Quaternius 人物的男女版身體一樣、只有頭髮不同，所以性別與髮型由 `engine/hair3d.js` 補上：頭髮盡量用模型本身做好的頭髮（`looks.js` 的 `hairPlan`）：短髮、長髮、單馬尾在服裝模型原本就是這種髮型時直接用，不是的話從別的模型借一份 Hair 網格綁到這個角色的骨架上（短髮借 casual_male、刺蝟頭借 casual2_male、鮑伯頭借 chef_female、長髮借 casual3_female、單馬尾借 ninja_female），包包頭與雙髮髻是 kimono_female 的頭髮再加程式做的髮髻，三分頭從頭皮網格取出頭頂與後腦做一層貼頭短髮（刺蝟頭的兩側也用它）；捲髮是貼頭短髮上再加一顆顆低多邊形的小捲（球面上平均分布，額頭以上、兩側到耳朵上方、後腦到頸背，戴帽子時帽子裡的不做）；波浪捲借長髮（模型本身是長髮就直接用），稍微加長後，眼睛以下的髮絲照高度往外、往內起伏，越往下越蓬（`waveHair`）；2D 的捲髮是頭頂一圈小圓捲、瀏海一排小捲，波浪捲是外緣起伏的披肩長髮；手繪繪本風捲髮用 twists、波浪捲用 long-curly；雙馬尾、辮子（單條麻花辮垂在背後）、雙辮子（耳後兩條垂到肩前）用往後梳的頭髮（kimono_female）當底，3D 的馬尾是沿曲線的管子（根部粗、中段蓬、尾端收細，根部一圈髮圈），麻花辮是沿曲線一節節左右交錯斜放的橢圓球，尾端髮圈加一小撮髮尾，都跟著頭骨頭動；2D 的馬尾畫在頭後面、身體前面，辮子畫在身體後面，雙辮子後面那條在身體後面、前面那條垂在胸前（`rig.js` 的 `drawTails`）；手繪繪本風的素材沒有馬尾與辮子，雙馬尾用雙髮髻、辮子用綁起來的長髮、雙辮子用兩側綁結；騎士頭盔與忍者男版頭套整個包住頭，不做頭髮；其他有帽子或頭盔的服裝也能換，額頭以上藏在帽子裡的頭髮拿掉（貼頭的安全帽才不會被穿出），髮髻移到後頸；長髮把模型原本到肩膀的髮尾往下拉長到背部中段，臉部的眼睛與眉毛用頂點顏色分開上色（眼睛＝瞳色、眉毛＝髮色），男生眉毛加粗、肩膀加寬，女生眉毛變細、加睫毛、腮紅、嘴唇、肩膀變窄；2D 畫風也有對應的眉毛、睫毛與身體寬度。預覽有 3D（Quaternius 模型即時換色、可拖曳旋轉、切換待機／走路／跑步／歡呼／跳躍）與 2D（Q 版小鎮風）。生成動畫時在故事欄下方選要上場的演員（最多 5 位）：名字寫進提示詞，AI 回來的劇本依名字對上演員，對不上的依序頂替人物，動作、鏡頭、台詞裡的舊名字一起換掉。劇本的人物可以帶 `look` 物件，`normalizeScript` 會套用（種類改成人、配色、髮型、配音依性別年齡），所以存起來的作品與手動編輯的 JSON 也保留外觀。3D 畫風依服裝與性別挑模型（魔法袍依性別分巫師與女巫），換皮膚、頭髮、眼睛與衣服各部位的材質顏色，材質決定粗糙度與金屬感，身高、體型縮放模型；2D 畫風套用膚色、髮型、髮色、瞳色、配色、鞋色與身高體型。
- **畫風**（6 種）：3D 電影風（`cinema3d`，測試版，見下方）、3D 動畫風（`anim3d`，測試版，見下方）、Q 版小鎮風（`cozy`）、像素風（`pixel`）、手繪繪本風（`sketch`：Rough.js 鉛筆描邊、蠟筆紋理填色、perfect-freehand 細線、畫紙紋理，每兩格重畫線條）、插畫角色風（`illustrated`：人物改用 Kenney「Toon Characters 1」的插畫零件；樹、雲、房子、柵欄、太陽月亮、棕櫚樹、遠山改用「Background Elements Redux」，在 `scene.js` 的 `stamp`／`band` 貼圖，晚上、黃昏、雨天用 CSS filter 調色；撞擊、閃亮、煙霧特效改用「Particle Pack」的粒子圖，上色時以亮度當透明度（`things.js` 的 `particleEffect`）；道具（球、魚、骨頭、禮物、蛋糕、花、氣球、星星、愛心、書、蘋果、冰淇淋、雨傘）改用 Microsoft Fluent Emoji 平面版的圖（`engine/fluent.js`，SVG 點陣化後快取，`things.js` 的 `artProp` 對齊程式畫版本的大小與位置，拿在手上、丟出去、被吃掉都照常），雪球仍用程式畫；客廳的沙發與檯燈、相框、盆栽，以及城市的 11 棟建築（大樓、超商、飯店、學校、百貨、住家、醫院、郵局、銀行、博物館、教堂）也改貼 Fluent 圖，晚上、黃昏、雨天一樣調色，晚上城市的窗戶依建築固定挑約六成亮燈（找出窗戶顏色的相連區塊，塗成暖黃色加光暈，結果快取）；地面、海沿用 Q 版小鎮風）。
- **手繪繪本風的人物頭**（`engine/peeps.js`、`rig.js` 的 `drawPeepHead`）：頭換成 Open Peeps（Pablo Stanley，CC0）的手繪頭與表情臉，身體仍是程式畫的骨架。臉依情緒換 20 種表情（開心、生氣、害怕、驚訝、哭、思考、頭暈、睡覺、吃東西…），說話時在閉嘴與張嘴兩張臉之間切換，嘴巴會動。髮型依劇本的 `hair` 對應 25 款頭，依角色代號固定挑一款；爺爺奶奶用禿頭與淺色捲髮（素材的頭髮和輪廓線同一種黑色，不能換色，劇本的 `hairColor` 在這個畫風不會生效）。頭是面向右的四分之三側臉，面向左時鏡射；膚色換成和手一樣的顏色。SVG 由 `tools/peeps-sketch2svg.py` 從官方 Sketch 檔轉出（`vendor/openpeeps/`，約 270 KB）。
- **3D 電影風**（`styles/cinema3d.js`、`engine/cinema/`，測試版）：整格都是 3D，劇本、時間軸、聲音和其他畫風共用（`compile.js` 的 `charState` 等），所以同一份劇本換畫風就能拍。
  - 場景（`cinema/world.js`）：10 種場景都用程式產生低多邊形 3D 世界（地形、樹、建築、擺設、天空 shader、雲、太陽月亮、星星），白天、黃昏、晚上各有自己的光與霧；下雨、下雪、落葉、花瓣是 3D 粒子；海浪、海草、光束、螢火蟲會動。固定亂數種子，同一份劇本每次一樣。舞台在 z ≈ 0，攝影機那一側不放會擋住角色的東西。
  - 座標：2D 世界座標的 1 公尺 = 200×CHAR_SCALE÷1.55 像素（人高 1.55 公尺），擁抱、遞東西的距離和 2D 一致；每個角色在深度上錯開一點。
  - 自動導演（`cinema/director.js`）：開場用全景由高處降下，之後依當下最重要的動作切鏡頭：說話用特寫或過肩、擁抱與給東西用雙人鏡頭、移動用跟拍、跳與歡呼用低角度仰拍，最後拉遠。每個鏡頭 1.5～4 秒，鏡頭內緩慢推近；跟拍目標取前後 0.35 秒平均，不會甩。劇本自己寫了 3 個以上鏡頭時照劇本拍。
  - 角色：有 3D 模型的人物與動物沿用 `three3d.js` 的骨架動畫（`makeInstance`、`applyPose`）；貓沒有授權可用的現成模型，改用程式組成的低多邊形 3D 貓（`cinema/cat3d.js`，毛色照劇本，走、跑、坐、睡、跳、吃、揮爪、弓背、跌倒、尾巴與眨眼都是程式動作）；其他動物也沒有授權可用的模型，改用程式組成的低多邊形 3D 動物（`cinema/beasts3d.js`），依身體結構分成四腳（熊、熊貓、豬、兔子、大象、河馬、犀牛、長頸鹿、斑馬、山羊、綿羊、鱷魚、青蛙、猴子、大猩猩、樹懶、老虎、老鼠、松鼠、刺蝟、烏龜）、鳥（小鳥、鴨子、雞、公雞、小雞、企鵝、貓頭鷹、鸚鵡、紅鶴、天鵝）、魚（魚、鯊魚、海豚、河豚）、後腳站立（袋鼠、暴龍），以及螃蟹、蝸牛、蛇、章魚、蝴蝶；條紋、斑點、熊貓花紋用每一面的頂點顏色畫，動作（走、跑、跳著走、飛、游、坐、睡、吃、揮手、生氣、跌倒、眨眼）由程式產生。道具，以及萬一沒有對應的角色，用 Q 版小鎮風的 2D 圖畫在小畫布上，當面向攝影機的看板，依時段調色。
  - 後製：景深（焦點跟著鏡頭拍的人，特寫背景最模糊）、泛光、ACES 色調、陰影；特效、對話框、字幕疊在 2D 上，特效大小依鏡頭遠近縮放；暗角、片頭淡入、片尾淡出。
  - three.js 的後製模組在 `vendor/three/addons/`（MIT），匯入路徑改成相對路徑。選到這個畫風才下載；還沒載入完（或在 Node 測試裡）先畫 Q 版小鎮風，匯出前會等模型都載入。
- **3D 動畫風**（`styles/anim3d.js`、`engine/three3d.js`，測試版）：人物與部分動物改成有骨架動畫的 3D 角色，用 three.js（`vendor/three/`，0.183.2，MIT）畫在另一張 WebGL 畫布，再貼回 2D 畫面的角色層；背景、其他動物、道具、特效、字幕沿用 Q 版小鎮風。正交相機依目前鏡頭的變換矩陣設定，3D 角色和 2D 背景完全對齊，而且只畫包住所有角色的矩形。每一格直接設定動畫時間（不累加），同一個時間點畫出來永遠一樣；走路與跑步的步伐依移動距離決定，腳不會滑；換動作時兩段動畫交叉淡入 0.2 秒；原模型的小腿末端是尖的、沒有腳掌，所以在兩隻 Foot 骨頭各接一隻程式組成的鞋子（`three3d.js` 的 `addFeet`，依出場順序換鞋色），跟著骨頭動；轉身時模型轉過正面；說話點頭、思考歪頭、揮手、轉圈、跳舞由程式補動作。
  - 人物：Quaternius「Ultimate Animated Character Pack」（CC0，`vendor/quaternius/people/`）37 個角色。依配音分男女老少，依名字找職業：醫生、廚師、工人、老師或老闆（西裝）、牛仔、海盜、忍者、巫師、女巫、騎士或國王、士兵或警察、維京人、殭屍、精靈、和服；其餘輪流用 3 套便服，爺爺奶奶用紳士淑女裝。原檔的皮膚是深灰色，載入時換成 4 種膚色輪流。17 段動畫共用一份（`anims.glb`）。
  - 動物：Quaternius「Ultimate Animated Animals」（CC0，`vendor/quaternius/animals/`）12 種：柴犬、哈士奇、狼、狐狸、鹿、麋鹿、馬、白馬、驢、羊駝、乳牛、公牛。劇本寫的種類原文保留在角色的 `breed`，用來挑最接近的模型（例如「哈士奇」「驢子」「羊駝」）；貓、兔子、熊、小鳥、魚等沒有 3D 模型的仍畫 2D。
  - 下載：選到這個畫風才下載 three.js 與共用動畫（約 1 MB），角色模型依劇本用到的才載（每個 0.2～0.6 MB），載完前先畫 2D；匯出影片前會等模型全部載完。模型用 gltf-transform 轉成 glb、去掉用不到的動畫並量化頂點。
- **插畫角色**（`engine/kenney.js`、`rig.js` 的 `drawSpritePerson`）：骨架照常算關節，手臂、腿、身體、頭的零件圖貼在對應的關節之間，所以 27 個動作都能做。零件的關節點（`kenney-pivots.js`）由程式量出：每張圖最上與最下不透明處的中心；骨架比例（軀幹、腿長、肩膀、頭髮位置）由 Kenney 組好的站立姿勢比對各零件的位置算出。頭依表情換三種（一般、生氣／專注、驚嚇）；嘴巴不會動、不會眨眼（素材的臉是畫好的）。女生配音用兩套女生素材、男生用兩套男生素材，依角色代號固定挑一套。貓狗素材包裡沒有，仍用程式畫。每個畫風只要實作 `fillShape`（點列 → 上色）、`strokeLine`、`sky`，可選 `begin`／`post`（整格前後處理）、`caption`、`bubble`、`face`。引擎把所有形狀都轉成點列交給畫風，畫風決定漸層、剪紙邊與投影、低解析度像素化等。
- **站位**（`compile.js`）：每個角色依實際身體寬度（`halfWidth`，貓狗身體橫躺比人寬）保持距離。一開始擠在一起的角色會被拉開；移動時在整個舞台上挑「和別人重疊最少、離劇本指定位置最近」的落腳點。走過去之後要互動（擁抱、給東西、說話）就站到碰得到對方的距離，要撿東西就站到道具旁邊。貓狗大小由 `core.js` 的 `ANIMAL_SCALE` 決定（狗約大人的 6 成高）。位置 `-10`／`110` 代表左／右邊畫面外：角色可以從畫面外走進來、走出去（`script.js` 的 `stagePos`），畫面外的角色不參與起始站位的拉開。
- **天氣**（`scene.js`）：下雨、下雪是陰天，不畫太陽與月亮、雲變多變灰；雨天整體色調壓暗。
- **對話框**（`painter.js` 的 `placeBubble`）：避開正在顯示的字幕與其他對話框；特寫時頭頂上放不下就放到頭的旁邊。
- **動畫原理**：轉身時身體先壓扁再翻面（`compile.js` 的 `TURN`）；起步前往後一縮（預備動作）、停步後往前晃一下（慣性）；跳躍與驚嚇有擠壓伸展（姿勢的 `sq`，`rig.js` 以腳底為基準縮放）。
- **配音**（`engine/voice.js`）：劇本寫好後，整部動畫的台詞一次送到 Claude Flow 的 `/api/animate/voice`（`ClaudeFlowAnimate.speak`），回傳每句的語音。語音比說話動作長時拉長說話時間，之後的動作、字幕、鏡頭一起往後移（`retimeForVoices`）；配樂混入語音並在說話時壓低音樂（`music.js`），匯出的 MP4 也有語音。角色的 `voice`（boy、girl、man、woman、old-man、old-woman、cat、dog）劇本沒寫時依外型推測（`script.js` 的 `guessVoice`）。AI 配音失敗或額度用完時，預覽改用瀏覽器內建語音念台詞（MP4 沒有）。
- **動態表情**（`engine/emote.js`）：問號、驚嘆號、愛心與 19 種新特效改用 Google「Noto Emoji Animation」的 Lottie 動畫（`vendor/noto-anim/`，22 個 JSON 共約 1.6 MB），用 lottie-web 5.12.2 的 light canvas 播放器（`vendor/lottie/`，MIT，約 200 KB）畫進 320×320 的小畫布再貼到畫面。表情出現在角色頭的右上方，彈出、結尾縮小淡出；煙火、彩虹、閃電畫在角色上方的天空。每一格直接跳到特效開始後經過的那一格，畫面固定；愛心另外保留飄上去的小愛心。劇本用到的表情才下載，載完之前先畫成文字表情符號，匯出影片前會等全部載完。煙火原檔有黑色夜空底，已刪掉該圖層。
- **電影感特效**（`postfx.js`）：用 PixiJS（WebGL）把每一格再加上 pixi-filters 的濾鏡：調色（雨天降低飽和度）、晴天黃昏的太陽光束、像素風的 CRT 掃描線、丟中或跌倒時 0.25 秒的放射狀模糊。兩個函式庫約 1.1 MB，動畫畫出來之後才在背景載入；不支援 WebGL 或載入失敗時不加特效。畫風卡片上可以關掉，預覽、PNG、MP4 都跟著開關。沒有用光暈（bloom）：卡通畫面裡膚色、白雲、白雪和太陽一樣亮，會過曝。
- **固定種子**：所有隨機都來自 `RNG(...)`，同一份劇本每次畫出來都一樣。

## 和 Claude Flow 的關係

- Claude Flow 建置時用 `scripts/fetch-animate.mjs` 下載本 repo 的 `main`，只發布 `index.html`、`css/`、`js/`、`vendor/`，並在 `index.html` 插入登入檢查。
- 登入檢查通過後，Claude Flow 提供 `window.ClaudeFlowAnimate`（`uid`、`writeScript(prompt, { duration, geminiKey })`），本網站不碰登入。
- 使用者可以填自己的 Gemini 金鑰（只存在瀏覽器、依帳號分開），沒填時用網站的金鑰。
- 合併到 `main` 後，`.github/workflows/notify-claude-flow.yml` 透過 Deploy Hook（Secret `VERCEL_DEPLOY_HOOK`）通知 Claude Flow 重新部署；沒設定時要手動重新部署 Claude Flow。

## 本機開發

```bash
python -m http.server 8791      # 或任何靜態伺服器；直接開啟可玩範例，AI 生成需要從 Claude Flow 開啟
node --test tests/engine.test.mjs
node tools/stills.mjs 0 cozy,pixel,sketch 1,3,6 stills.jpg   # 拍範例的單格拼成一張圖（需要全域 Playwright 與 ffmpeg）
```

音效：`vendor/kenney/sfx/`（Kenney「Impact Sounds」與「Interface Sounds」，CC0，轉成單聲道 MP3 共約 180 KB，`vendor/kenney/sfx/License.txt`）。`engine/sfx.js` 載入並依時間固定挑版本；`music.js` 有錄音就用錄音、沒有就用原本合成的音效。人走路、跑步有腳步聲（地面依場景：草地、雪地、木地板、柏油路、沙灘），左右聲道跟著角色位置；撞擊、跌倒、驚訝、撿東西、給東西、歡呼，以及問號、閃亮、愛心、彩帶特效都有音效。

片頭片尾：`vendor/kenney/jingles/`（Kenney「Music Jingles」挑 33 段，CC0，單聲道 64 kbps MP3 共約 320 KB，`vendor/kenney/jingles/License.txt`）。開場播一段上行的短旋律，結尾在淡出前播一段收尾旋律，播的時候背景音樂壓低。樂器依情緒挑：開心用鋼鼓、調皮與難過用撥弦、平靜用薩克斯風、史詩與緊張用管弦樂重擊；像素風一律用 8-bit。難過的片子收尾用下行旋律。分類依每段的音高走向（前段與後段的主要音高）。同一份劇本固定同一組（`sfx.js` 的 `pickJingles`），4 秒以下的片子不加。

美術素材（都是 CC0，www.kenney.nl）：`vendor/kenney/`（Kenney「Toon Characters 1」，`vendor/kenney/License.txt`）、`vendor/kenney/bg/`（「Background Elements Redux」，`vendor/kenney/bg/License.txt`）、`vendor/kenney/fx/`（「Particle Pack」，縮小成 192×192，`vendor/kenney/fx/License.txt`）、`vendor/kenney/animals/`（「Animal Pack Remastered」的圓形頭像，`vendor/kenney/animals/License.txt`）、`vendor/kenney/sea/`（「Fish Pack」的向量圖，`vendor/kenney/sea/License.txt`）、`vendor/kenney/plat/`（「Platformer Art Deluxe」，`vendor/kenney/plat/License.txt`）。另外 `vendor/fluent/`（道具、家具、建築）與 `vendor/fluent/animals/`（全身動物）是 Microsoft Fluent Emoji 平面版的 SVG（MIT，取自 @iconify-json/fluent-emoji-flat 1.2.6，`vendor/fluent/License.txt`）；`vendor/fluent3d/` 是同一套的 3D 版 PNG（MIT，取自 github.com/microsoft/fluentui-emoji，`vendor/fluent3d/License.txt`）。動態表情：`vendor/noto-anim/`（Google「Noto Emoji Animation」，**CC BY 4.0，需要標示作者**，網頁側欄已標示，`vendor/noto-anim/License.txt`）。3D 模型：`vendor/quaternius/`（Quaternius「Ultimate Animated Character Pack」與「Ultimate Animated Animals」，CC0，`vendor/quaternius/License.txt`）。

第三方程式（都是 MIT）：`vendor/mp4-muxer.mjs`（`vendor/mp4-muxer.LICENSE`）、`vendor/pixi.min.mjs`（PixiJS 8.23.0，`vendor/pixi.js.LICENSE`）、`vendor/rough.esm.js`（Rough.js 4.6.6，`vendor/rough.LICENSE`）、`vendor/perfect-freehand.mjs`（perfect-freehand 1.2.3，`vendor/perfect-freehand.LICENSE`）、`vendor/pixi-filters.mjs`（pixi-filters 6.1.5，`vendor/pixi-filters.LICENSE`；檔案裡的 `from"pixi.js"` 改成 `from"./pixi.min.mjs"`，不需要 import map）。
