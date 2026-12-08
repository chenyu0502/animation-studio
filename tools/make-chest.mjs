// 產生 vendor/models/chest.glb：程式組的低多邊形寶箱（3D 畫風的 chest 道具）。
// 正面朝 +z（朝鏡頭），底部在 y = 0。箱蓋是獨立的節點「Lid」，原點在箱身後上緣（轉軸），
// 繞 x 軸轉負的角度就往後掀開（render3d.js 依 p.open 轉）。箱子裡有一堆金幣和寶石，關著時被箱蓋蓋住。
// 用法：先在專案上一層開靜態伺服器（例如 python3 -m http.server 8797，讓 /animate/ 指到本專案），再執行
//   node tools/make-chest.mjs http://localhost:8797/animate/
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:8797/animate/';
const b = await chromium.launch();
const p = await b.newPage();
await p.goto(base + 'index.html');
const b64 = await p.evaluate(async (base) => {
  const THREE = await import(base + 'vendor/three/three.module.min.js');
  const { GLTFExporter } = await import(base + 'vendor/three/addons/exporters/GLTFExporter.js');
  const mat = (name, c, o = {}) => Object.assign(new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, metalness: 0, flatShading: true, ...o }), { name });
  const M = {
    wood: mat('Wood', '#9a5b2e'), lidWood: mat('LidWood', '#a6653a'), dark: mat('DarkWood', '#5e3519'), inside: mat('Inside', '#3a2412', { roughness: 1 }),
    gold: mat('Gold', '#e8b93c', { roughness: 0.35, metalness: 0.4 }), key: mat('Keyhole', '#3a2614'),
    coins: mat('Coins', '#f2c94c', { roughness: 0.4, metalness: 0.3, emissive: '#8a6410' }),
    ruby: mat('Ruby', '#e0405a', { roughness: 0.2, emissive: '#5a0f1c' }), emerald: mat('Emerald', '#3ccf8a', { roughness: 0.2, emissive: '#0f4a2e' }),
  };
  const W = 1.0, H = 0.4, D = 0.6, R = D / 2, LH = 0.2; // 寬、箱身高、深、箱蓋半徑、箱蓋高
  const add = (parent, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent.add(o); return o; };
  const g = new THREE.Group(); g.name = 'Chest';
  // 箱身：木頭、底下深色的一圈、上緣金色的一圈、兩條金色箍條、正面兩道木板縫
  add(g, new THREE.BoxGeometry(W, H, D), M.wood, 0, H / 2, 0);
  add(g, new THREE.BoxGeometry(W + 0.03, 0.05, D + 0.03), M.dark, 0, 0.025, 0);
  add(g, new THREE.BoxGeometry(W + 0.02, 0.04, D + 0.02), M.gold, 0, H - 0.02, 0);
  for (const x of [-0.31, 0.31]) add(g, new THREE.BoxGeometry(0.08, H, D + 0.02), M.gold, x, H / 2, 0);
  for (const y of [0.15, 0.27]) add(g, new THREE.BoxGeometry(W - 0.002, 0.012, 0.006), M.dark, 0, y, D / 2 + 0.002);
  // 裡面：深色的箱底，一堆金幣、兩顆寶石（高度不超過箱蓋，關著時看不到）
  add(g, new THREE.BoxGeometry(W - 0.08, 0.006, D - 0.08), M.inside, 0, H + 0.003, 0);
  add(g, new THREE.SphereGeometry(0.25, 14, 8), M.coins, 0, H - 0.01, 0).scale.set(1.6, 0.35, 0.95);
  for (const [x, z, r] of [[-0.18, 0.05, 0.07], [0.14, -0.04, 0.08], [0.02, 0.1, 0.05], [-0.05, -0.1, 0.06]]) add(g, new THREE.CylinderGeometry(r, r, 0.015, 12), M.coins, x, H + 0.075, z, 0.3, 0, 0.25);
  add(g, new THREE.OctahedronGeometry(0.055), M.ruby, 0.22, H + 0.06, 0.08, 0.4, 0.3, 0);
  add(g, new THREE.OctahedronGeometry(0.05), M.emerald, -0.25, H + 0.055, -0.06, 0.2, 0.8, 0);
  // 鎖頭：正面上緣的金色鎖片與鑰匙孔
  add(g, new THREE.BoxGeometry(0.14, 0.16, 0.03), M.gold, 0, H - 0.07, D / 2 + 0.015);
  add(g, new THREE.BoxGeometry(0.03, 0.05, 0.01), M.key, 0, H - 0.075, D / 2 + 0.032);
  // 箱蓋：半圓筒（壓扁成 LH 高）加平的底板、兩條金色箍條、前緣金邊；轉軸在箱身後上緣
  const lid = new THREE.Group(); lid.name = 'Lid'; lid.position.set(0, H, -D / 2); g.add(lid);
  const half = (r, len) => { const geo = new THREE.CylinderGeometry(r, r, len, 16, 1, false, 0, Math.PI); geo.scale(LH / R, 1, 1); return geo; };
  add(lid, half(R, W), M.lidWood, 0, 0, R, 0, 0, Math.PI / 2);
  add(lid, new THREE.BoxGeometry(W, 0.02, D), M.dark, 0, 0.01, R);
  for (const x of [-0.31, 0.31]) add(lid, half(R + 0.012, 0.08), M.gold, x, 0, R, 0, 0, Math.PI / 2);
  add(lid, new THREE.BoxGeometry(W + 0.02, 0.035, 0.025), M.gold, 0, 0.018, D);
  const buf = await new GLTFExporter().parseAsync(g, { binary: true });
  let s = ''; const u = new Uint8Array(buf);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}, base);
fs.mkdirSync(new URL('../vendor/models/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../vendor/models/chest.glb', import.meta.url), Buffer.from(b64, 'base64'));
console.log('vendor/models/chest.glb', Buffer.from(b64, 'base64').length, 'bytes');
await b.close();
