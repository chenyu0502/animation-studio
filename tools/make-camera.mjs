// 產生 vendor/models/camera.glb：程式組的低多邊形相機（3D 畫風拍照時拿在手上）。
// 用 three.js 的基本形狀組成，GLTFExporter 匯出。鏡頭朝 +x（角色面向右時朝前），底部在 y = 0。
// 用法：先在專案上一層開靜態伺服器（例如 python3 -m http.server 8797，讓 /animate/ 指到本專案），再執行
//   node tools/make-camera.mjs http://localhost:8797/animate/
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
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0, flatShading: true, ...o });
  const M = {
    body: mat('#3b3f4a'), top: mat('#c9ccd3'), grip: mat('#22242a', { roughness: 0.9 }), lens: mat('#1a1b1f'),
    ring: mat('#d8dbe0'), glass: mat('#5a7fd8', { roughness: 0.15, emissive: '#1c2f66' }), red: mat('#e04848'), flash: mat('#f4f1e6', { emissive: '#3a382f' }),
  };
  const g = new THREE.Group();
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  // 機身：深灰，上面一條銀色的頂蓋；長邊沿 z（相機橫拿時左右寬），鏡頭朝 +x
  add(new THREE.BoxGeometry(0.42, 0.5, 1.0), M.body, 0, 0.25, 0);
  add(new THREE.BoxGeometry(0.43, 0.14, 1.01), M.top, 0, 0.5 - 0.07 + 0.001, 0);
  // 握把：右手邊（-z）一條比較厚的黑色
  add(new THREE.BoxGeometry(0.5, 0.36, 0.2), M.grip, 0.04, 0.2, -0.38);
  // 觀景窗凸起、快門鈕（紅）、閃光燈（白）
  add(new THREE.BoxGeometry(0.3, 0.12, 0.28), M.top, -0.02, 0.56, 0.08);
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 12), M.red, 0, 0.53, -0.32);
  add(new THREE.BoxGeometry(0.02, 0.1, 0.2), M.flash, 0.215, 0.42, 0.3);
  // 鏡頭：兩段圓筒、銀色的環、藍色的玻璃
  add(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 20), M.ring, 0.28, 0.24, 0.02, 0, 0, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.19, 0.2, 0.2, 20), M.lens, 0.44, 0.24, 0.02, 0, 0, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 20), M.ring, 0.55, 0.24, 0.02, 0, 0, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 20), M.glass, 0.562, 0.24, 0.02, 0, 0, Math.PI / 2);
  // 背面的小螢幕
  add(new THREE.BoxGeometry(0.02, 0.24, 0.36), M.glass, -0.215, 0.24, 0.12);
  g.name = 'Camera';
  const buf = await new GLTFExporter().parseAsync(g, { binary: true });
  let s = ''; const u = new Uint8Array(buf);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}, base);
fs.mkdirSync(new URL('../vendor/models/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../vendor/models/camera.glb', import.meta.url), Buffer.from(b64, 'base64'));
console.log('vendor/models/camera.glb', Buffer.from(b64, 'base64').length, 'bytes');
await b.close();
