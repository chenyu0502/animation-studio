// Freesound 官方 API 的小工具（音效第 2 步，見 tools/freesound-step2.md）。
// 金鑰存在雲端環境的 Network secrets（freesound.org，Authorization: Token <key>），由代理自動加上，這裡不寫金鑰。
// 只用 API，不抓網站的 /search/ 頁面（robots.txt）。
//
//   node tools/freesound.mjs search <out.json>          # 依清單搜尋，每項列出 CC0、依下載次數排序的候選
//   node tools/freesound.mjs fetch <picks.json> <dir>   # 逐一確認授權是 CC0，下載 preview-hq-mp3 到 dir
//
// picks.json：{ "voice-cat": [110011, 732519], ... }
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const API = 'https://freesound.org/apiv2';
const CC0 = 'Creative Commons 0';

/** kind → 搜尋字（可以多個）與長度範圍（秒） */
export const LIST = {
  'voice-cat': ['cat meow'], 'voice-dog': ['dog bark'], 'voice-bird': ['bird chirp'], 'voice-duck': ['duck quack'],
  'voice-chicken': ['chicken cluck'], 'voice-rooster': ['rooster crow'], 'voice-cow': ['cow moo'], 'voice-pig': ['pig oink'],
  'voice-growl': ['tiger growl', 'bear growl'], 'voice-horse': ['horse neigh'], 'voice-goat': ['goat bleat'], 'voice-frog': ['frog croak'],
  'voice-owl': ['owl hoot'], 'voice-elephant': ['elephant trumpet'], 'voice-monkey': ['monkey'], 'voice-mouse': ['mouse squeak'],
  'voice-bee': ['bee buzz'], 'voice-snake': ['snake hiss'], 'voice-dolphin': ['dolphin'],
  engine: { q: ['car pass by'], dur: [2, 12] }, horn: ['car horn'], siren: { q: ['ambulance siren', 'police siren'], dur: [2, 15] },
  'bus-brake': ['bus brake'], bell: ['tram bell'],
  laugh: ['kid laugh'], gasp: ['gasp'], scream: ['child scream'], cheer: { q: ['kids cheer'], dur: [0, 6] }, cry: ['child crying'],
  sigh: ['sigh'], hmm: ['hmm'], yawn: ['yawn'], snore: ['snore'], clap: { q: ['small applause'], dur: [0, 6] },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** 用 curl 抓（雲端環境的代理對 curl 會加上金鑰；Node 內建的 fetch 不會） */
async function get(url) {
  for (let i = 0; ; i++) {
    const out = execFileSync('curl', ['-s', '-w', '\\n%{http_code}', String(url)], { maxBuffer: 64 << 20 });
    const cut = out.lastIndexOf(10), status = Number(out.subarray(cut + 1).toString()), body = out.subarray(0, cut);
    if (status === 200) return { json: async () => JSON.parse(body.toString()), arrayBuffer: async () => body };
    if (i < 3 && (status === 429 || status >= 500)) { await sleep(2000 * (i + 1)); continue; }
    throw new Error(`${status} ${url}\n${body.toString().slice(0, 300)}`);
  }
}

async function search(out) {
  const res = {};
  for (const [kind, spec] of Object.entries(LIST)) {
    const qs = Array.isArray(spec) ? spec : spec.q, [lo, hi] = Array.isArray(spec) ? [0, 4] : spec.dur;
    res[kind] = [];
    for (const q of qs) {
      const u = new URL(`${API}/search/text/`);
      u.searchParams.set('query', q);
      u.searchParams.set('filter', `license:"${CC0}" duration:[${lo} TO ${hi}]`);
      u.searchParams.set('sort', 'downloads_desc');
      u.searchParams.set('fields', 'id,name,username,license,duration,num_downloads,avg_rating,tags');
      u.searchParams.set('page_size', '15');
      const j = await (await get(u)).json();
      for (const s of j.results) res[kind].push({ q, ...s, tags: s.tags.slice(0, 8).join(' ') });
      await sleep(1100);
    }
    console.log(kind, res[kind].length);
  }
  writeFileSync(out, JSON.stringify(res, null, 1));
}

async function fetchPicks(picksFile, dir) {
  const picks = JSON.parse(readFileSync(picksFile, 'utf8'));
  mkdirSync(dir, { recursive: true });
  const meta = {};
  for (const [kind, ids] of Object.entries(picks)) {
    meta[kind] = [];
    for (const id of ids) {
      // 下載前再確認一次授權
      const s = await (await get(`${API}/sounds/${Number(id)}/?fields=id,name,username,license,duration,previews,url`)).json();
      if (!/publicdomain\/zero/.test(s.license)) { console.log('略過（不是 CC0）', kind, id, s.license); continue; }
      const mp3 = s.previews['preview-hq-mp3'];
      if (!/^https:\/\/cdn\.freesound\.org\//.test(mp3)) throw new Error('預覽網址不在 cdn.freesound.org：' + mp3);
      writeFileSync(`${dir}/${s.id}.mp3`, Buffer.from(await (await get(mp3)).arrayBuffer()));
      meta[kind].push({ id: s.id, name: s.name, username: s.username, url: s.url, license: s.license, duration: s.duration });
      console.log(kind, s.id, s.name, s.username);
      await sleep(1100);
    }
  }
  writeFileSync(`${dir}/meta.json`, JSON.stringify(meta, null, 1));
}

const [cmd, a, b] = process.argv.slice(2);
if (cmd === 'search') await search(a);
else if (cmd === 'fetch') await fetchPicks(a, b);
else console.log('用法：node tools/freesound.mjs search <out.json> | fetch <picks.json> <dir>');
