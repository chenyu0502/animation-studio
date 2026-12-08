// 開發用：音效前後對照的試聽影片。每段劇本先播「之前」（舊版程式合成的音效），再播「之後」（這一版）。
// node tools/sfx-demo.mjs <舊版程式的資料夾> <輸出.mp4>
//   舊版資料夾：例如 git worktree add /tmp/old <舊的 commit>
// 需要全域安裝的 Playwright 與 ffmpeg（文泉驛正黑字型用來寫標籤）。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync, execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [oldRoot, out = 'sfx-demo.mp4'] = process.argv.slice(2);
const pw = await import(pathToFileURL(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright', 'index.mjs')).href);
const FPS = 24, FONT = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc';

export const DEMOS = [
  { label: '農場：動物說話是叫聲，睡覺打哈欠、打呼', script: { title: '農場早安', scene: 'park', mood: 'happy', duration: 14,
    characters: [{ id: 'k', name: '小明', kind: 'person', voice: 'boy', hair: 'spiky', size: 'small', x: 8, facing: 'right' },
      { id: 'cat', name: '咪咪', kind: 'cat', x: 22, facing: 'right' }, { id: 'dog', name: '旺財', kind: 'dog', x: 35, facing: 'right' },
      { id: 'cow', name: '乳牛', kind: 'animal', species: '乳牛', x: 50, facing: 'left' }, { id: 'pig', name: '小豬', kind: 'animal', species: '豬', x: 64, facing: 'left' },
      { id: 'duck', name: '鴨子', kind: 'animal', species: '鴨子', x: 77, facing: 'left' }, { id: 'rooster', name: '公雞', kind: 'animal', species: '公雞', x: 90, facing: 'left' }],
    actions: [{ t: 0.4, who: 'cat', do: 'talk', text: '喵～早安', dur: 1.3 }, { t: 1.8, who: 'dog', do: 'talk', text: '汪汪！', dur: 1.3 },
      { t: 3.2, who: 'cow', do: 'talk', text: '哞～', dur: 1.3 }, { t: 4.6, who: 'pig', do: 'talk', text: '齁齁', dur: 1.2 },
      { t: 5.9, who: 'duck', do: 'talk', text: '呱呱', dur: 1.2 }, { t: 7.2, who: 'rooster', do: 'talk', text: '喔喔喔～', dur: 1.6 },
      { t: 8.9, who: 'k', do: 'laugh', dur: 1.2 }, { t: 9.4, who: 'cat', do: 'surprised' }, { t: 10.2, who: 'k', do: 'sleep', dur: 3.7 }] } },
  { label: '城市：公車、救護車的錄音，小朋友的歡呼、驚呼、嘆氣、拍手', script: { title: '公車來了', scene: 'city', mood: 'playful', duration: 13,
    characters: [{ id: 'a', name: '阿哲', kind: 'person', voice: 'boy', hair: 'spiky', size: 'small', x: 25, facing: 'right' },
      { id: 'b', name: '小涵', kind: 'person', voice: 'girl', hair: 'long', size: 'small', x: 38, facing: 'right' }],
    props: [{ id: 'bus', kind: 'bus', x: 72, arrive: 3, leave: 9 }, { id: 'amb', kind: 'ambulance', x: 70, arrive: 12, from: 'right' }],
    actions: [{ t: 0.3, who: 'a', do: 'think', dur: 1.5 }, { t: 3.3, who: 'b', do: 'cheer', dur: 1.3 }, { t: 3.4, who: 'a', do: 'cheer', dur: 1.3 },
      { t: 5.2, who: 'a', do: 'talk', text: '我們上車吧！', dur: 1.5 }, { t: 9.3, who: 'b', do: 'shrug', dur: 1.4 }, { t: 10.9, who: 'a', do: 'surprised' }, { t: 11.2, who: 'b', do: 'surprised' }],
    effects: [{ t: 7.2, kind: 'clap', at: 'b' }] } },
  { label: '森林：老虎低吼、青蛙、猴子、大象，小朋友尖叫逃跑', script: { title: '森林探險', scene: 'forest', mood: 'tense', duration: 12,
    characters: [{ id: 'k', name: '小美', kind: 'person', voice: 'girl', hair: 'ponytail', size: 'small', x: 40, facing: 'left' },
      { id: 'frog', name: '青蛙', kind: 'animal', species: '青蛙', x: 55, facing: 'left' }, { id: 'mk', name: '猴子', kind: 'animal', species: '猴子', x: 70, facing: 'left' },
      { id: 'el', name: '大象', kind: 'animal', species: '大象', x: 87, facing: 'left' }, { id: 'tiger', name: '老虎', kind: 'animal', species: '老虎', x: -10, facing: 'right' }],
    actions: [{ t: 0.4, who: 'frog', do: 'talk', text: '呱', dur: 1.2 }, { t: 1.8, who: 'mk', do: 'talk', text: '吱吱', dur: 1.3 }, { t: 3.2, who: 'el', do: 'talk', text: '嗚～', dur: 1.6 },
      { t: 5, who: 'tiger', do: 'walk', to: 18, dur: 2 }, { t: 7.1, who: 'tiger', do: 'angry', dur: 1.2 }, { t: 7.4, who: 'k', do: 'surprised' },
      { t: 8.3, who: 'k', do: 'flee', to: 110, dur: 2 }, { t: 8.6, who: 'frog', do: 'surprised' }] } },
];

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split('?')[0]), base = root;
  if (url.startsWith('/old/')) { base = path.resolve(oldRoot); url = url.slice(4); }
  const f = path.join(base, url);
  if (!f.startsWith(base) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] ?? 'application/octet-stream' });
  res.end(fs.readFileSync(f));
}).listen(0);
const port = server.address().port;
const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.error('頁面錯誤', e.message));
page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
await page.goto(`http://localhost:${port}/tools/sfx-demo.html?old=/old`);
await page.waitForFunction(() => window.ready, null, { timeout: 30000 });

const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'sfxdemo-'));
const parts = [];
const esc = (s) => s.replace(/[\\:']/g, (c) => '\\' + c);
for (const [i, d] of DEMOS.entries()) {
  const dur = await page.evaluate((s) => window.load(s), d.script);
  const dir = path.join(tmp, `f${i}`); fs.mkdirSync(dir);
  const n = Math.ceil(dur * FPS);
  for (let k = 0; k < n; k++) fs.writeFileSync(path.join(dir, `${String(k).padStart(5, '0')}.jpg`), Buffer.from(await page.evaluate((t) => window.frame(t), k / FPS), 'base64'));
  for (const [tag, useOld] of [['before', true], ['after', false]]) {
    const raw = path.join(tmp, `a${i}-${tag}.pcm`);
    fs.writeFileSync(raw, Buffer.from(await page.evaluate(([s, o]) => window.score(s, o), [d.script, useOld]), 'base64'));
    const title = useOld ? '之前：合成的嗶嗶聲、引擎聲' : '之後：Freesound 錄音';
    const mp4 = path.join(tmp, `p${i}-${tag}.mp4`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(dir, '%05d.jpg'), '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', raw,
      '-vf', `scale=1280:720,drawtext=fontfile=${FONT}:text='${esc(title)}':x=30:y=26:fontsize=40:fontcolor=white:box=1:boxcolor=${useOld ? '0x555555' : '0xd2691e'}@0.85:boxborderw=14,` +
        `drawtext=fontfile=${FONT}:text='${esc(d.label)}':x=30:y=h-64:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=10`,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '24', '-c:a', 'aac', '-b:a', '160k', '-shortest', mp4]);
    parts.push(mp4);
    console.log(`第 ${i + 1} 段 ${tag} ${dur.toFixed(1)} 秒`);
  }
}
await browser.close();
server.close();
fs.writeFileSync(path.join(tmp, 'list.txt'), parts.map((p) => `file '${p}'`).join('\n'));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'), '-c', 'copy', '-movflags', '+faststart', out]);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('輸出', out);
