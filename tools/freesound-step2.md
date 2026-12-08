# 音效第 2 步：從 Freesound 下載 CC0 音效

用 Freesound 官方 API（金鑰存在雲端環境的 Network secrets：Host freesound.org、Header `Authorization: Token <key>`，代理自動加上，程式裡不寫金鑰）。
先測：`curl "https://freesound.org/apiv2/search/text/?query=cat+meow&filter=license:%22Creative+Commons+0%22&fields=id,name&page_size=2"`，200 才繼續。

## 規則
- 只用 `filter=license:"Creative Commons 0"`，下載前再用 `/apiv2/sounds/<id>/?fields=id,name,username,license,duration,previews,url` 確認授權是 CC0。
- 依下載次數排序（`sort=downloads_desc`），偏好 3 秒以內（`duration:[0 TO 4]`）。
- 下載 `previews['preview-hq-mp3']`（cdn.freesound.org，不需 OAuth），每項挑 1～2 個。
- 轉檔照第 1 步：裁頭尾靜音、響度統一、單聲道 MP3，放 `vendor/freesound/sfx/<kind>-N.mp3`，`License.txt` 逐檔記下編號、名稱、作者、網址。
- 遵守 robots.txt：不要抓網站的 /search/ 頁面，只用 API。

## 清單（★ 優先）
### A. 動物叫聲（動物 talk 用叫聲取代嗶嗶聲；嚇一跳、生氣也叫）
| kind | 角色 | 搜尋 |
|---|---|---|
| ★ voice-cat | cat | cat meow |
| ★ voice-dog | dog | dog bark |
| ★ voice-bird | bird, parrot, owl 以外的鳥 | bird chirp |
| ★ voice-duck | duck | duck quack |
| ★ voice-chicken | chicken, baby-chick | chicken cluck |
| ★ voice-rooster | rooster | rooster crow |
| ★ voice-cow | cow, buffalo | cow moo |
| ★ voice-pig | pig | pig oink |
| ★ voice-growl | tiger, bear | tiger growl / bear growl |
| voice-horse | horse, zebra | horse neigh |
| voice-goat | goat | goat bleat |
| voice-frog | frog | frog croak |
| voice-owl | owl | owl hoot |
| voice-elephant | elephant | elephant trumpet |
| voice-monkey | monkey, gorilla | monkey |
| voice-mouse | mouse | mouse squeak |
| voice-bee | honeybee | bee buzz |
| voice-snake | snake | snake hiss |
| voice-dolphin | dolphin | dolphin |

### B. 交通工具（取代 music.js 合成的 engine、horn、siren、bell）
| kind | 搜尋 |
|---|---|
| ★ engine | car pass by |
| ★ horn | car horn |
| ★ siren | ambulance siren / police siren |
| bus-brake | bus brake |
| bell | tram bell |

### C. 人的反應聲（不說話的聲音，優先小孩）
| kind | 動作 | 搜尋 |
|---|---|---|
| ★ laugh | laugh | kid laugh |
| ★ gasp | surprised | gasp |
| ★ scream | flee | child scream |
| ★ cheer | cheer | kids cheer |
| cry | cry | child crying |
| sigh | shrug | sigh |
| hmm | think | hmm |
| yawn / snore | sleep | yawn / snore |
| clap | clap 特效 | small applause |

## 接上程式之後
- `sfx.js` 加 `FS_FILES`（vendor/freesound/sfx），`music.js` 的 `clipName` 依角色種類挑 voice-*，引擎聲錄音依 pan / pan2 移動。
- `compile.js` 在對應動作加事件，聲道用 `panOf`、遠近用 `nearOf`。
- 測試、README、前後對照試聽影片，推上 main。
