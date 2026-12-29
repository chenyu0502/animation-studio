// 3D 電影風的場景：每個場景用程式產生低多邊形的 3D 世界（地面、樹、建築、擺設、天空、光、霧、天氣）。
// 單位是公尺。角色沿 x 軸（z ≈ 0）走動，舞台寬約 15 公尺；鏡頭在 z > 0 那一側，所以前景（z > 1）不放會擋住角色的東西。
// 同一份劇本每次產生的世界都一樣（固定亂數種子）；會動的東西（水波、海草、雪、雨）只看時間 t。

import { isIndoor } from '../core.js';

/** 時段的天空與光 */
const TIME_LOOK = {
  day: { top: '#5d9de0', hor: '#d6ebf7', fog: '#cfe2f0', sun: '#fff1da', sunI: 3.0, sunPos: [6, 12, 5], hemi: ['#d8e8ff', '#6f8f4c', 1.35], exp: 1.0 },
  sunset: { top: '#5f7fc6', hor: '#ffc690', fog: '#f1c39c', sun: '#ffb46e', sunI: 3.4, sunPos: [15, 6, -9], hemi: ['#c9d6ff', '#7a7a4c', 1.15], exp: 1.05 },
  night: { top: '#071026', hor: '#1f3561', fog: '#16264a', sun: '#a9c0ff', sunI: 0.75, sunPos: [-7, 11, 4], hemi: ['#4c64a8', '#202a3a', 0.55], exp: 1.2 },
};

/** 低多邊形雪人：三顆雪球、紅蘿蔔鼻子、黑帽子（帽子另外回傳，被打中時可以拿下來飛走） */
export function makeSnowman(THREE, mat) {
  const group = new THREE.Group();
  const add = (geo, m, x, y, z, parent = group) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  add(new THREE.IcosahedronGeometry(0.55, 2), mat('#ffffff'), 0, 0.5, 0); add(new THREE.IcosahedronGeometry(0.4, 2), mat('#ffffff'), 0, 1.25, 0); add(new THREE.IcosahedronGeometry(0.28, 2), mat('#ffffff'), 0, 1.8, 0);
  const nose = add(new THREE.ConeGeometry(0.05, 0.3, 6), mat('#f08a2c'), 0, 1.8, 0.35); nose.rotation.x = Math.PI / 2;
  const hat = add(new THREE.CylinderGeometry(0.2, 0.22, 0.25, 10), mat('#2b2730'), 0, 2.12, 0);
  return { group, hat };
}

/**
 * 沙堡（3D）：和 2D 的 drawSandcastle 一樣的配置與大小（單位是 2D 像素），每個部分從底部往上長。
 * setSandcastle(group, build) 依堆好了多少（0～1）調整每個部分的高度
 */
export function makeSandcastle(THREE, mat) {
  const g = new THREE.Group(), parts = [];
  const add = (geo, m, x, y, z, name, rot = 0) => {
    geo.computeBoundingBox(); geo.translate(0, -geo.boundingBox.min.y, 0);
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = rot; o.castShadow = o.receiveShadow = true; g.add(o); parts.push({ o, name }); return o;
  };
  const sand = mat('#e9c98b'), side = mat('#d7b274'), dark = mat('#8a6a3a');
  const mound = add(new THREE.CylinderGeometry(76, 90, 22, 20), side, 0, 0, 0, 'mound'); mound.scale.z = 0.6;
  add(new THREE.CylinderGeometry(28, 30, 70, 14), sand, 0, 22, 0, 'main');
  for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(15, 16, 45, 12), side, sx * 61, 22, 0, 'sides');
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(new THREE.BoxGeometry(10, 11, 10), sand, Math.cos(a) * 24, 92, Math.sin(a) * 24, 'crenel', -a); }
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; add(new THREE.BoxGeometry(7, 9, 7), side, sx * 61 + Math.cos(a) * 12, 67, Math.sin(a) * 12, 'crenel', -a); }
  add(new THREE.BoxGeometry(20, 26, 4), dark, 0, 22, 29, 'door');
  add(new THREE.CylinderGeometry(1.5, 1.5, 34, 6), mat('#7a5a3a'), 0, 92, 0, 'flag');
  const flag = new THREE.Shape(); flag.moveTo(0, 0); flag.lineTo(24, -7); flag.lineTo(0, -14); flag.lineTo(0, 0);
  const f = add(new THREE.ShapeGeometry(flag), mat('#e2463a', { side: THREE.DoubleSide }), 1.5, 112, 0, 'flag');
  f.userData.flag = true;
  g.userData.parts = parts;
  return g;
}
export function setSandcastle(g, build, partK) {
  for (const { o, name } of g.userData.parts) {
    const k = partK(build, name);
    o.visible = k > 0.01;
    if (o.userData.flag) { o.scale.setScalar(Math.max(0.01, k)); continue; }
    o.scale.y = Math.max(0.01, k);
  }
}

/**
 * 沙灘墊（script.js 的 beachmat）：條紋墊子＋紅白遮陽傘，單位是 2D 像素（s = 1；和 things.js 的 drawSeat 一樣大），
 * 3D 動畫風照 2D 的大小算圖，3D 電影風再縮成公尺。傘柱在坐的人後面一點（z 負的）。mat(color, opt) 給材質
 */
export function makeBeachMat(THREE, mat, color = '#4fa3e8') {
  const g = new THREE.Group();
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  add(new THREE.BoxGeometry(580, 8, 200), mat(color), 0, 4, 0);
  for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(18, 9, 200), mat('#ffffff'), -232 + i * 116, 4.5, 0);
  add(new THREE.CylinderGeometry(4, 4, 420, 8), mat('#f4f4f4'), -6, 210, -70);
  for (let i = 0; i < 8; i++) add(new THREE.ConeGeometry(250, 90, 8, 1, true, (i / 8) * Math.PI * 2, (Math.PI * 2) / 8), mat(i % 2 ? '#ffffff' : '#ef5a4a', { side: THREE.DoubleSide }), -6, 400, -70);
  add(new THREE.SphereGeometry(8, 8, 6), mat('#f4f4f4'), -6, 448, -70);
  return g;
}

export function buildWorld(THREE, script, kit = {}) {
  const { scene: sceneId, time = 'day', weather = 'none' } = script;
  const sofaProp = (script.props ?? []).some((p) => p.kind === 'sofa'), benchProp = (script.props ?? []).some((p) => p.kind === 'bench');
  // 劇本有可以玩的鞦韆、溜滑梯時，遊樂場背景不放同一種
  const swingProp = (script.props ?? []).some((p) => p.kind === 'swing'), slideProp = (script.props ?? []).some((p) => p.kind === 'slide'), seesawProp = (script.props ?? []).some((p) => p.kind === 'seesaw'), hasRide = (k) => (script.props ?? []).some((p) => p.kind === k);
  const matProp = (script.props ?? []).some((p) => p.kind === 'beachmat');
  const look = { ...TIME_LOOK[time] ?? TIME_LOOK.day };
  const root = new THREE.Group();
  const updaters = [];
  let seed = 11;
  for (const ch of String(sceneId + time + (script.title ?? ''))) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const rr = (a, b) => a + rnd() * (b - a);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const night = time === 'night';

  // ---------------------------------------------------------------- 小工具
  const mats = new Map();
  const mat = (c, o = {}) => {
    const k = c + JSON.stringify(o);
    if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.88, metalness: 0, ...o }));
    return mats.get(k);
  };
  const glow = (c, i = 1.5) => mat(c, { emissive: c, emissiveIntensity: i });
  const jitter = (geo, a) => {
    const p = geo.attributes.position;
    // 同一個頂點位置抖動一樣的量，面才不會裂開
    const key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`, off = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = key(i);
      if (!off.has(k)) off.set(k, [rr(-a, a), rr(-a, a), rr(-a, a)]);
      const [dx, dy, dz] = off.get(k);
      p.setXYZ(i, p.getX(i) + dx, p.getY(i) + dy, p.getZ(i) + dz);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const mesh = (geo, m, x = 0, y = 0, z = 0, parent = root) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };
  const group = (x, z, parent = root) => { const g = new THREE.Group(); g.position.set(x, heightAt(x, z), z); g.rotation.y = rr(0, 6.28); parent.add(g); return g; };
  const shadowy = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
  /** 前景與舞台不放大型擺設：舞台是 |z| < 2.2、x 在 ±9 之間；鏡頭那一側 z > 1 留空 */
  const free = (x, z, r = 0.6) => !(Math.abs(z) < 2.2 + r && Math.abs(x) < 11) && !(z > 1 && Math.abs(x) < 14);
  const spot = (zMin, zMax, xMax = 22, r = 0.6) => { for (let k = 0; k < 40; k++) { const x = rr(-xMax, xMax), z = rr(zMin, zMax); if (free(x, z, r)) return [x, z]; } return null; };

  // ---------------------------------------------------------------- 場景設定
  const P = {
    park: { ground: ['#7fb24a', '#5d9a3d'], path: '#d9b483' },
    playground: { ground: ['#7fb24a', '#5d9a3d'], path: null },
    forest: { ground: ['#5c9440', '#3f7a33'], path: '#a8835a' },
    beach: { ground: ['#f2dcaa', '#e8cc93'], path: null },
    snow: { ground: ['#f6f9ff', '#dfe9f7'], path: '#cfd9e6' },
    desert: { ground: ['#efcf93', '#e2b978'], path: null },
    mushroom: { ground: ['#79c35c', '#5aa84a'], path: '#c9a2d8' },
    candy: { ground: ['#ffcfe3', '#f9b6d2'], path: '#fff3c4' },
    sea: { ground: ['#b9b08a', '#a49a74'], path: null },
    city: { ground: ['#9aa0a8', '#8a9098'], path: null },
    room: { ground: ['#c9925a', '#b37c48'], path: null },
    classroom: { ground: ['#c9925a', '#b37c48'], path: null },
    supermarket: { ground: ['#e6eae9', '#cfd6d5'], path: null },
  }[sceneId] ?? { ground: ['#7fb24a', '#5d9a3d'], path: '#d9b483' };
  // 室內：燈光主要來自屋內，晚上也要看得清楚
  if (isIndoor(sceneId)) Object.assign(look, { hemi: ['#fff1de', '#8a6a4a', night ? 1.5 : 1.7], sunI: night ? 0.9 : 2.2, sun: night ? '#ffd9a0' : look.sun, sunPos: [4, 10, 7], exp: night ? 1.15 : 1.05 });
  if (sceneId === 'sea') Object.assign(look, { top: '#0f5a92', hor: '#2f8fc4', fog: '#1f78ad', sun: '#cdeeff', sunI: 2.0, sunPos: [3, 14, 2], hemi: ['#8fd0ff', '#1f4a6a', 1.2], exp: 0.95 });
  if (sceneId === 'candy' && time === 'day') Object.assign(look, { top: '#ff9fcf', hor: '#fff0f7', fog: '#ffd9ec' });
  if (sceneId === 'desert' && time === 'day') Object.assign(look, { top: '#4f9be3', hor: '#fbe7c2', fog: '#f5dcb2' });
  if (weather === 'rain' || weather === 'snow') Object.assign(look, { top: night ? '#141a26' : '#8d99a8', hor: night ? '#2a3242' : '#cfd5dc', fog: night ? '#252c3a' : '#c5ccd4', sunI: look.sunI * 0.45, hemi: [look.hemi[0], look.hemi[1], look.hemi[2] * 1.1] });

  // 地形：舞台平坦，後面慢慢升高成小丘；沙漠是沙丘
  const heightAt = (x, z) => {
    if (isIndoor(sceneId) || sceneId === 'city') return 0;
    const stage = Math.abs(z) < (sceneId === 'playground' ? 7.5 : 2.6) ? 0 : 1; // 遊樂場的軟墊區整片是平的
    let h = stage * 0.12 * Math.sin(x * 0.35 + z * 0.2) * Math.cos(z * 0.3);
    if (z < -9) h += (-z - 9) * (sceneId === 'desert' ? 0.12 : 0.16);
    if (z > 14) h += (z - 14) * 0.1;
    if (sceneId === 'desert') h += stage * Math.max(0, Math.sin(x * 0.18 + 1) * 0.8 * Math.min(1, Math.abs(z) / 8));
    if (sceneId === 'beach' && z < -5) h = -0.4 - (-z - 5) * 0.06;
    return h;
  };

  // ---------------------------------------------------------------- 地面
  if (!isIndoor(sceneId)) {
    const g = new THREE.PlaneGeometry(160, 160, 128, 128);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = [];
    const a = new THREE.Color(P.ground[0]), b = new THREE.Color(P.ground[1]), path = P.path && new THREE.Color(P.path);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, heightAt(x, z));
      const c = a.clone().lerp(b, (Math.sin(x * 1.3 + z * 0.7) * 0.5 + 0.5) * 0.7);
      if (path) c.lerp(path, Math.min(1, Math.max(0, 1 - Math.abs(z - Math.sin(x * 0.12) * 0.5) / 1.3) * 1.7));
      // 城市：角色站的人行道（z > -1）、後面是馬路（車子開在這裡）、再後面是對面的人行道與建築
      if (sceneId === 'city') c.set(z > -1.0 && z < 7 ? '#b9b2a6' : z <= -1.0 && z > -5.4 ? '#4a4f58' : z <= -5.4 && z > -12 ? '#b9b2a6' : P.ground[0]);
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    ground.receiveShadow = true;
    root.add(ground);
  }

  // ---------------------------------------------------------------- 天空
  const sunDir = new THREE.Vector3(...look.sunPos).normalize();
  if (!isIndoor(sceneId)) {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(look.top) }, hor: { value: new THREE.Color(look.hor) }, sun: { value: sunDir }, glow: { value: sceneId === 'sea' ? 0 : night ? 0.35 : 1 } },
      vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sun; uniform float glow; varying vec3 vp;
        void main(){ float h = clamp(vp.y * 3.2, 0., 1.); vec3 c = mix(hor, top, pow(h, .5));
          float s = max(dot(vp, sun), 0.); c += vec3(1., .82, .55) * (pow(s, 60.) * 1.2 + pow(s, 7.) * .22) * glow;
          gl_FragColor = vec4(c, 1.); }`,
    }));
    root.add(sky);
    // 太陽、月亮
    if (sceneId !== 'sea') {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(night ? 5 : 7, 32), new THREE.MeshBasicMaterial({ color: night ? '#f4f0d8' : time === 'sunset' ? '#ffd08a' : '#fff6dc', fog: false }));
      disc.position.copy(sunDir.clone().multiplyScalar(200)); disc.lookAt(0, 0, 0);
      if (!(weather === 'rain' || weather === 'snow')) root.add(disc);
    }
    // 星星
    if (night && weather !== 'rain') {
      const n = 500, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const th = rr(0, 6.28), ph = rr(0.08, 1.4); pos.set([Math.cos(th) * Math.cos(ph) * 190, Math.sin(ph) * 190, Math.sin(th) * Math.cos(ph) * 190], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      root.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.1, fog: false, sizeAttenuation: true })));
    }
    // 雲
    if (sceneId !== 'sea') {
      const cm = new THREE.MeshStandardMaterial({ color: night ? '#5a6890' : '#fff8f0', emissive: night ? '#1c2440' : time === 'sunset' ? '#ffb98a' : '#ffffff', emissiveIntensity: night ? 0.4 : 0.35, flatShading: true, fog: false });
      for (let i = 0; i < 9; i++) {
        const c = new THREE.Group();
        for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(rr(2, 3.4), 1), cm); s.position.set(k * 2.4 - 5 + rr(-0.5, 0.5), rr(-0.6, 0.9), rr(-1, 1)); c.add(s); }
        const x0 = -80 + i * 20 + rr(-5, 5), y = rr(22, 34), z = -90 + rr(-15, 10);
        c.position.set(x0, y, z); root.add(c);
        updaters.push((t) => { c.position.x = ((x0 + t * 0.6 + 100) % 200) - 100; });
      }
    }
  }

  // ---------------------------------------------------------------- 常用擺設
  // 有載入 Quaternius 的場景模型（kit.scenery，render3d.js 載入）就用模型：依名稱複製一份，縮放到 h 公尺高；沒有就回傳 null，改用程式畫的
  const SC = kit.scenery;
  const model = (base, n, h, x, z, parent = root) => {
    const names = n ? Array.from({ length: n }, (_, i) => `${base}_${i + 1}`).filter((k) => SC?.has(k)) : SC?.has(base) ? [base] : [];
    if (!names.length) return null;
    const src = SC.get(pick(names)), o = src.clone();
    o.scale.setScalar(h / Math.max(0.01, src.userData.h));
    o.position.set(x, heightAt(x, z), z); o.rotation.y = rr(0, 6.28); parent.add(o); return o;
  };
  // 蘑菇（Ultimate Platformer 的 Mushroom）：菇傘換成指定的顏色，晚上會發光
  const capMats = new Map();
  const shroomModel = (x, z, h, cap, lit) => {
    const o = model('mushroom', 0, h, x, z);
    if (o && (cap || lit)) o.traverse((m) => {
      if (m.isMesh && m.material?.name === 'White') m.material = mat('#fff1d6', { emissive: '#fff1d6', emissiveIntensity: night ? 0.05 : 0.22 });
      if (!m.isMesh || m.material?.name !== 'LightRed') return;
      const k = `${cap}|${lit}`;
      if (!capMats.has(k)) { const c = m.material.clone(); if (cap) c.color.set(cap); if (lit) { c.emissive.copy(c.color); c.emissiveIntensity = 0.6; } capMats.set(k, c); }
      m.material = capMats.get(k);
    });
    return o;
  };
  const GREENS = sceneId === 'forest' ? ['#3f8a35', '#2f7a3c', '#4f9a3a', '#356f2e'] : ['#4f9a3a', '#5fae43', '#3f8a35', '#6dbb4c', '#8cc152'];
  const snowy = sceneId === 'snow';
  function tree(x, z, s = 1, pine = false) {
    const m = pine ? model(snowy ? 'pinetree_snow' : 'pinetree', 5, 4.2 * s, x, z) : model(snowy ? 'commontree_snow' : 'commontree', snowy ? 3 : 5, 3.8 * s, x, z);
    if (m) return m;
    const t = group(x, z);
    mesh(jitter(new THREE.CylinderGeometry(0.12 * s, 0.2 * s, 1.6 * s, 6), 0.02), mat('#7a5232'), 0, 0.8 * s, 0, t);
    if (pine) {
      for (let i = 0; i < 3; i++) {
        mesh(jitter(new THREE.ConeGeometry((1.3 - i * 0.32) * s, 1.5 * s, 7), 0.06 * s), mat(snowy ? '#2f6b4a' : '#2f7a3c'), 0, (1.6 + i * 0.75) * s, 0, t);
        if (snowy) mesh(new THREE.ConeGeometry((0.95 - i * 0.25) * s, 0.55 * s, 7), mat('#f8fbff'), 0, (2.05 + i * 0.75) * s, 0, t);
      }
    } else {
      const col = snowy ? '#e9f0f8' : pick(GREENS);
      for (let i = 0; i < 3; i++) mesh(jitter(new THREE.IcosahedronGeometry(rr(0.75, 1.05) * s, 1), 0.09 * s), mat(col), rr(-0.5, 0.5) * s, (2 + rr(0, 0.6)) * s, rr(-0.5, 0.5) * s, t);
    }
    return t;
  }
  const rock = (x, z, s, c) => {
    if (!c) { const m = model(snowy ? 'rock_snow' : 'rock', snowy ? 3 : 4, 0.9 * s, x, z); if (m) return m; c = '#a7a39a'; } const r = mesh(jitter(new THREE.DodecahedronGeometry(s, 0), s * 0.15), mat(c), x, heightAt(x, z) + s * 0.3, z); r.scale.y = 0.6; r.rotation.y = rr(0, 6); return r; };
  const bush = (x, z, s) => {
    if (model(snowy ? 'bush_snow' : 'bush', 2, 0.85 * s, x, z)) return; const g = group(x, z); for (let i = 0; i < 3; i++) mesh(jitter(new THREE.IcosahedronGeometry(s * rr(0.5, 0.8), 0), s * 0.08), mat(snowy ? '#e4edf6' : pick(GREENS)), rr(-0.4, 0.4) * s, s * 0.35, rr(-0.3, 0.3) * s, g); };
  const scatter = (geo, color, n, zMin, zMax, xMax, yOff, scaleRange = [0.7, 1.3], o = {}) => {
    const m = new THREE.InstancedMesh(geo, o.material ?? mat(color, o), n), d = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      let x, z, k = 0; do { x = rr(-xMax, xMax); z = rr(zMin, zMax); k++; } while (k < 20 && Math.abs(z) < 1.9 && Math.abs(x) < 9.5 && !o.onStage);
      d.position.set(x, heightAt(x, z) + yOff, z); d.rotation.set(rr(-0.25, 0.25), rr(0, 6.28), rr(-0.25, 0.25)); d.scale.setScalar(rr(...scaleRange)); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
    }
    m.receiveShadow = true; root.add(m); return m;
  };
  const lamp = (x, z, lit) => {
    const sl = model('streetlight_single', 0, 3.4, x, z);
    if (sl) { sl.rotation.y = 0; sl.traverse((m) => { if (m.isMesh && /light|glass/i.test(m.material?.name ?? '') && lit) { m.material = glow('#ffe2a0', 3); } }); }
    const g = group(x, z); g.rotation.y = 0;
    if (!sl) mesh(new THREE.CylinderGeometry(0.05, 0.07, 3, 8), mat('#3c3f46', { roughness: 0.6, metalness: 0.3 }), 0, 1.5, 0, g);
    if (!sl) mesh(new THREE.SphereGeometry(0.2, 10, 8), lit ? glow('#ffe2a0', 3) : mat('#fff1c4'), 0, 3.05, 0, g);
    if (lit) { const L = new THREE.PointLight('#ffcf80', 3, 7, 1.8); L.position.set(x, 3, z); root.add(L); }
  };
  // 劇本自己放了長椅（坐的那張）：背景的長椅不放
  const bench = (x, z) => {
    if (benchProp) return;
    // 有載入長椅模型（OpenGameArt「Lowpoly Park Bench」）就用模型：正面朝鏡頭，椅面約 0.45 公尺
    if (kit.scenery?.has('bench')) { const o = model('bench', 0, 0.45 / 0.36, x, z); if (o) { o.rotation.y = 0; return; } }
    const b = new THREE.Group(), wood = mat('#9a6a3f'), iron = mat('#3c3f46');
    for (let i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(1.8, 0.06, 0.16), wood, 0, 0.48, -0.2 + i * 0.18, b);
    for (let i = 0; i < 2; i++) mesh(new THREE.BoxGeometry(1.8, 0.14, 0.05), wood, 0, 0.72 + i * 0.18, -0.3, b);
    for (const bx of [-0.8, 0.8]) mesh(new THREE.BoxGeometry(0.06, 0.48, 0.5), iron, bx, 0.24, -0.1, b);
    b.position.set(x, heightAt(x, z), z); root.add(b);
  };
  const mountains = (color, n = 10, z = -70) => { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(jitter(new THREE.ConeGeometry(rr(10, 20), rr(8, 16), 7), 0.9), mat(color, { fog: true })); m.position.set(-75 + i * (150 / n) + rr(-4, 4), 0, z + rr(-8, 6)); root.add(m); } };

  // ---------------------------------------------------------------- 各場景
  const B = {
    park() {
      tree(7.5, -3.2, 1.15); tree(-8, -4, 1.2); tree(-3, -6.5, 1.0); tree(2.5, -7.5, 1.3, true); tree(11, -5.5, 1.1); tree(-13, 3.5, 1.1); tree(14, 4, 1.2, true);
      for (let i = 0; i < 70; i++) { const s = spot(-32, -9, 45); if (s) tree(s[0], s[1], rr(0.9, 1.6), rnd() < 0.35); }
      for (let i = 0; i < 30; i++) { const s = spot(-8, 8, 18, 0.5); if (s) bush(s[0], s[1], rr(0.5, 0.9)); }
      for (let i = 0; i < 14; i++) { const s = spot(-8, 8, 18, 0.4); if (s) rock(s[0], s[1], rr(0.2, 0.45)); }
      bench(-3, -3); lamp(2.6, -2.8, night); lamp(-9, -2.8, night);
      flowers(); grass('#6aa83f');
      mountains('#7d9cb8');
    },
    playground() {
      // 遊樂場：彩色軟墊、鞦韆、蹺蹺板、溜滑梯、攀爬架、彈簧小馬、沙坑；外圈籬笆和樹
      const softTex = (() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 480; const g = c.getContext('2d'); g.fillStyle = '#e2b075'; g.fillRect(0, 0, 1024, 480);
        for (const [x, y, r, k] of [[120, 130, 90, '#5fb3a8'], [330, 330, 120, '#f2cf5b'], [560, 160, 110, '#e98a6a'], [780, 340, 130, '#6fa8dc'], [950, 120, 80, '#f2cf5b'], [80, 400, 70, '#6fa8dc'], [540, 430, 60, '#5fb3a8']]) { g.fillStyle = k; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
        const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x; })();
      const soft = new THREE.Mesh(new THREE.BoxGeometry(27, 0.04, 12.6), new THREE.MeshStandardMaterial({ map: softTex, roughness: 0.95 })); soft.position.set(0, -0.012, 0.6); soft.receiveShadow = true; root.add(soft);
      const C = { red: mat('#e0523f', { flatShading: false }), yel: mat('#f2c230', { flatShading: false }), blue: mat('#3b8fe0', { flatShading: false }), green: mat('#4fa35a', { flatShading: false }), org: mat('#f08a2c', { flatShading: false, side: THREE.DoubleSide }), steel: mat('#8b95a1', { roughness: 0.5 }) };
      const G = (x, z) => { const g = new THREE.Group(); g.position.set(x, 0, z); root.add(g); return g; };
      const Y = new THREE.Vector3(0, 1, 0);
      const pipe3 = (a, b, r, m, parent) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), o = mesh(new THREE.CylinderGeometry(r, r, D.length(), 10), m, 0, 0, 0, parent); o.position.copy(A).addScaledVector(D, 0.5); o.quaternion.setFromUnitVectors(Y, D.normalize()); return o; };
      // 鞦韆
      const sw = G(-6.3, -3.7), H = 2.5;
      for (const sx of [-1.7, 1.7]) { for (const sz of [-0.75, 0.75]) pipe3([sx, 0, sz], [sx, H, 0], 0.055, C.red, sw); pipe3([sx, 1.1, -0.42], [sx, 1.1, 0.42], 0.035, C.red, sw); }
      pipe3([-1.8, H, 0], [1.8, H, 0], 0.065, C.yel, sw);
      [[-0.75, 0, C.blue], [0.75, 1.9, C.green]].forEach(([sx, ph, m]) => {
        const pv = new THREE.Group(); pv.position.set(sx, H, 0); sw.add(pv);
        for (const dx of [-0.24, 0.24]) pipe3([dx, 0, 0], [dx, -1.95, 0], 0.013, C.steel, pv);
        mesh(new THREE.BoxGeometry(0.58, 0.05, 0.24), m, 0, -1.97, 0, pv);
        updaters.push((t) => { pv.rotation.x = Math.sin(t * 1.7 + ph) * 0.38; });
      });
      sw.visible = !swingProp;
      // 蹺蹺板
      const ss = G(-1.9, -3.4), base = mesh(new THREE.CylinderGeometry(0.1, 0.32, 0.5, 4), C.blue, 0, 0.25, 0, ss); base.rotation.y = Math.PI / 4;
      const pl = new THREE.Group(); pl.position.y = 0.53; ss.add(pl);
      mesh(new THREE.BoxGeometry(2.9, 0.07, 0.24), C.green, 0, 0, 0, pl);
      for (const d of [-1, 1]) { mesh(new THREE.BoxGeometry(0.36, 0.05, 0.3), C.yel, d * 1.22, 0.06, 0, pl); pipe3([d * 0.86, 0, 0], [d * 0.86, 0.36, 0], 0.02, C.red, pl); pipe3([d * 0.86, 0.34, -0.15], [d * 0.86, 0.34, 0.15], 0.025, C.red, pl); }
      updaters.push((t) => { pl.rotation.z = Math.sin(t * 0.9) * 0.19; }); ss.visible = !seesawProp;
      // 溜滑梯：平台、屋頂、梯子、滑道
      const sl = G(1.9, -3.9), D = 1.45;
      for (const px of [0, 1.1]) for (const pz of [-0.5, 0.5]) pipe3([px, 0, pz], [px, D + 1.25, pz], 0.05, C.blue, sl);
      mesh(new THREE.BoxGeometry(1.25, 0.08, 1.15), C.yel, 0.55, D, 0, sl);
      for (const pz of [-0.5, 0.5]) mesh(new THREE.BoxGeometry(1.05, 0.5, 0.04), mat('#7cc6ee'), 0.55, D + 0.3, pz, sl);
      const roof = mesh(new THREE.ConeGeometry(1.15, 0.75, 4), C.red, 0.55, D + 1.6, 0, sl); roof.rotation.y = Math.PI / 4;
      for (const pz of [-0.28, 0.28]) pipe3([-0.75, 0, pz], [-0.04, D + 0.05, pz], 0.035, C.yel, sl);
      for (let k = 1; k < 6; k++) { const u = k / 6; pipe3([-0.75 + 0.71 * u, D * u, -0.28], [-0.75 + 0.71 * u, D * u, 0.28], 0.028, C.yel, sl); }
      // 滑道：沿著曲線的 U 形槽
      const N = 18, prof = [[0.34, 0.2], [0.3, 0], [-0.3, 0], [-0.34, 0.2]], pos = [], idx = [];
      for (let i = 0; i <= N; i++) { const u = i / N, e = u * u * (3 - 2 * u); for (const [pz, py] of prof) pos.push(1.12 + u * 2.7, D + 0.04 - e * (D - 0.22) + py, pz); }
      for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(idx); cg.computeVertexNormals(); mesh(cg, C.org, 0, 0, 0, sl);
      for (const s of [0, 3]) { const pts = []; for (let i = 0; i <= N; i++) { const k = (i * 4 + s) * 3; pts.push(new THREE.Vector3(pos[k], pos[k + 1], pos[k + 2])); } mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.03, 6), C.yel, 0, 0, 0, sl); }
      pipe3([2.5, 0, 0], [2.5, 0.78, 0], 0.05, C.blue, sl); pipe3([3.6, 0, 0], [3.6, 0.24, 0], 0.05, C.blue, sl);
      sl.visible = !slideProp;
      // 半圓攀爬架
      const dome = (x, z, r) => {
        const g = G(x, z), cols = [C.red, C.yel, C.blue, C.green];
        for (let i = 0; i < 4; i++) { const o = mesh(new THREE.TorusGeometry(r, 0.035, 8, 28, Math.PI), cols[i], 0, 0, 0, g); o.rotation.y = (i * Math.PI) / 4; }
        [0.36, 0.7].forEach((h, i) => { const o = mesh(new THREE.TorusGeometry(Math.sqrt(1 - h * h) * r, 0.03, 8, 32), cols[(i + 3) % 4], 0, h * r, 0, g); o.rotation.x = Math.PI / 2; });
      };
      if (!hasRide('dome')) dome(8.3, -4, 1.35);
      // 彈簧小馬
      const rd = G(0.35, -2.95); for (let k = 0; k < 5; k++) { const o = mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 16), C.steel, 0, 0.05 + k * 0.07, 0, rd); o.rotation.x = Math.PI / 2; }
      const hb = new THREE.Group(); rd.add(hb); const pur = mat('#8a5cc7', { flatShading: false });
      const bd = mesh(new THREE.SphereGeometry(0.2, 16, 12), pur, 0, 0.52, 0, hb); bd.scale.set(1.55, 0.85, 0.8);
      const nk = mesh(new THREE.CylinderGeometry(0.085, 0.12, 0.42, 10), pur, 0.26, 0.74, 0, hb); nk.rotation.z = -0.35; const hd = mesh(new THREE.SphereGeometry(0.12, 14, 10), pur, 0.4, 0.93, 0, hb); hd.scale.set(1.45, 0.9, 0.85);
      const mn = mesh(new THREE.BoxGeometry(0.07, 0.42, 0.06), C.yel, 0.19, 0.8, 0, hb); mn.rotation.z = -0.35; mesh(new THREE.BoxGeometry(0.26, 0.05, 0.26), C.yel, -0.04, 0.7, 0, hb); pipe3([0.22, 0.74, -0.2], [0.22, 0.74, 0.2], 0.02, C.red, hb);
      for (const ez of [-0.095, 0.095]) mesh(new THREE.SphereGeometry(0.018, 8, 6), mat('#2b2730'), 0.46, 0.96, ez, hb);
      updaters.push((t) => { hb.rotation.z = Math.sin(t * 1.3) * 0.06; }); rd.visible = !hasRide('springer');
      // 沙坑
      const sb = G(11.4, -3.4), wd = mat('#b9804a'); for (const [w, d, x, z] of [[2.6, 0.14, 0, 0.9], [2.6, 0.14, 0, -0.9], [0.14, 1.9, 1.3, 0], [0.14, 1.9, -1.3, 0]]) mesh(new THREE.BoxGeometry(w, 0.24, d), wd, x, 0.12, z, sb);
      mesh(new THREE.BoxGeometry(2.5, 0.12, 1.75), mat('#f0d596'), 0, 0.08, 0, sb); const pile = mesh(new THREE.ConeGeometry(0.5, 0.35, 12), mat('#ecca80'), -0.5, 0.3, -0.2, sb); pile.castShadow = false;
      mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.24, 14), C.red, 0.5, 0.26, 0.2, sb); pipe3([0.05, 0.14, 0.35], [-0.08, 0.5, 0.3], 0.018, C.blue, sb); sb.visible = !hasRide('sandbox');
      bench(-9.9, -3.3); lamp(-4, -5.2, night); lamp(6.7, -5.2, night);
      // 彩色矮籬笆（數量多，一次畫）
      const cols = ['#e0523f', '#f2c230', '#3b8fe0', '#4fa35a'].map((v) => new THREE.Color(v)), nP = 88, pk = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.75, 0.05), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }), nP), dm = new THREE.Object3D();
      for (let i = 0; i < nP; i++) { dm.position.set(-13.2 + i * 0.3034, 0.42, -6.1); dm.updateMatrix(); pk.setMatrixAt(i, dm.matrix); pk.setColorAt(i, cols[Math.floor(i / 2) % 4]); } pk.frustumCulled = false; root.add(pk);
      for (const y of [0.25, 0.58]) mesh(new THREE.BoxGeometry(26.6, 0.06, 0.04), mat('#fdf6e6'), 0, y, -6.14);
      tree(-11.5, -7.6, 1.2); tree(-3.6, -7.8, 1.1); tree(5.2, -7.9, 1.25); tree(12.5, -7.4, 1.15);
      for (let i = 0; i < 60; i++) { const s = spot(-32, -10, 45); if (s) tree(s[0], s[1], rr(0.9, 1.6), rnd() < 0.3); }
      for (let i = 0; i < 14; i++) bush(rr(-14, 14), rr(-7.4, -6.7), rr(0.4, 0.7));
      mountains('#7d9cb8');
    },
    forest() {
      for (let i = 0; i < 130; i++) { const s = spot(-30, -3.2, 40, 0.8); if (s) tree(s[0], s[1], rr(1.0, 1.9), rnd() < 0.55); }
      for (let i = 0; i < 16; i++) { const s = spot(2.6, 12, 30, 0.8); if (s && Math.abs(s[0]) > 12) tree(s[0], s[1], rr(1, 1.6), rnd() < 0.5); }
      for (let i = 0; i < 40; i++) { const s = spot(-8, 8, 18, 0.5); if (s) bush(s[0], s[1], rr(0.5, 1.0)); }
      // 倒下的樹幹、小蘑菇、蕨類
      for (let i = 0; i < 4; i++) { const s = spot(-7, -3, 12, 1.2); if (s && !model(rnd() < 0.5 ? 'woodlog_moss' : 'treestump_moss', 0, rnd() < 0.5 ? 0.6 : 0.7, s[0], s[1])) { const l = mesh(new THREE.CylinderGeometry(0.25, 0.3, 2.6, 7), mat('#6b4a2e'), s[0], heightAt(...s) + 0.25, s[1]); l.rotation.set(0, rr(0, 6), Math.PI / 2); } }
      for (let i = 0; i < 25; i++) { const s = spot(-7, 6, 14, 0.2); if (s && !shroomModel(s[0], s[1], rr(0.2, 0.32), night ? '#7fe0ff' : pick(['#d9452f', '#e0a33a', '#c25a8a']), night)) { const g = group(s[0], s[1]); mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.18, 6), mat('#f4ead8'), 0, 0.09, 0, g); mesh(new THREE.SphereGeometry(0.11, 8, 5, 0, 6.3, 0, 1.6), night ? glow('#7fe0ff', 1.2) : mat(pick(['#d9452f', '#e0a33a', '#c25a8a'])), 0, 0.18, 0, g); } }
      scatter(new THREE.ConeGeometry(0.18, 0.5, 4), '#3d7d30', 260, -9, 9, 18, 0.2);
      grass('#4f8f35');
      if (night) fireflies();
      mountains('#5f7f8f');
    },
    beach() {
      // 海：會起伏的水面，加一條白色浪花
      const sea = new THREE.PlaneGeometry(240, 100, 120, 40); sea.rotateX(-Math.PI / 2); sea.translate(0, -0.15, -55);
      const sp = sea.attributes.position, base = Float32Array.from(sp.array);
      const water = new THREE.Mesh(sea, new THREE.MeshStandardMaterial({ color: night ? '#1c3f6a' : '#3aa6d4', roughness: 0.25, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.94 }));
      root.add(water);
      updaters.push((t) => { for (let i = 0; i < sp.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; sp.setY(i, base[i * 3 + 1] + Math.sin(x * 0.35 + t * 1.4) * 0.12 + Math.cos(z * 0.5 + t * 1.1) * 0.1); } sp.needsUpdate = true; sea.computeVertexNormals(); });
      const foam = new THREE.Mesh(new THREE.PlaneGeometry(240, 0.6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }));
      foam.rotation.x = -Math.PI / 2; root.add(foam);
      updaters.push((t) => { foam.position.set(0, -0.3, -5.6 + Math.sin(t * 0.9) * 0.35); });
      // 椰子樹
      const palm = (x, z, s) => {
        if (model('palmtree', 4, 4.6 * s, x, z)) return;
        const g = group(x, z); let px = 0, py = 0;
        for (let i = 0; i < 6; i++) { const seg = mesh(new THREE.CylinderGeometry(0.13 * s, 0.17 * s, 0.6 * s, 6), mat('#a77b4f'), px, py + 0.3 * s, 0, g); seg.rotation.z = -0.08 * i; px += 0.05 * i * s; py += 0.57 * s; }
        for (let i = 0; i < 7; i++) { const leaf = mesh(new THREE.ConeGeometry(0.3 * s, 2.4 * s, 4), mat('#3f9a3a'), px, py, 0, g); leaf.rotation.set(0, (i / 7) * 6.28, 1.9); leaf.translateY(1.0 * s); leaf.scale.z = 0.3; }
        mesh(new THREE.SphereGeometry(0.16 * s, 6, 5), mat('#6b4a2e'), px, py - 0.15 * s, 0.1, g);
      };
      palm(-7.5, -3.8, 1.1); palm(8.5, -3.4, 1.25); palm(-12, -2.5, 1); palm(13, 2.5, 1.1);
      // 遮陽傘、沙灘巾、貝殼、石頭
      // 劇本有沙灘墊（自己帶遮陽傘，坐的人坐在上面）時不放這組
      if (!matProp) {
        const umb = group(4.2, -3.5); umb.rotation.y = 0;
        mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6), mat('#eeeeee'), 0, 1.15, 0, umb);
        const cols = ['#ef5a5a', '#ffffff'];
        for (let i = 0; i < 8; i++) { const c = mesh(new THREE.ConeGeometry(1.3, 0.5, 8, 1, true, (i / 8) * 6.28, 6.28 / 8), mat(cols[i % 2], { side: THREE.DoubleSide }), 0, 2.35, 0, umb); c.castShadow = true; }
        const towel = mesh(new THREE.BoxGeometry(1.6, 0.02, 0.8), mat('#4fa3e8'), 3.2, 0.02, -2.9); towel.rotation.y = 0.3;
      }
      for (let i = 0; i < 10; i++) { const s = spot(-4.5, 6, 16, 0.3); if (s) rock(s[0], s[1], rr(0.15, 0.4), '#b9a88f'); }
      scatter(new THREE.SphereGeometry(0.07, 5, 4, 0, 6.3, 0, 1.6), '#fff1e6', 60, -4.5, 8, 16, 0.0);
      // 遠方小島
      for (let i = 0; i < 3; i++) { const isl = mesh(jitter(new THREE.SphereGeometry(rr(4, 7), 8, 6, 0, 6.3, 0, 1.4), 0.4), mat('#5c9a4a'), -40 + i * 38, -0.4, -70); isl.scale.y = 0.5; }
    },
    snow() {
      tree(7.5, -3.2, 1.2, true); tree(-8, -4, 1.3, true); tree(-3, -6.5, 1.0, true); tree(3, -7.5, 1.4, true); tree(11, -5, 1.1);
      for (let i = 0; i < 80; i++) { const s = spot(-32, -8, 45); if (s) tree(s[0], s[1], rr(1, 1.8), rnd() < 0.8); }
      for (let i = 0; i < 20; i++) { const s = spot(-8, 8, 18, 0.5); if (s) bush(s[0], s[1], rr(0.5, 0.9)); }
      // 雪人（劇本裡有雪人道具時，由 render3d.js 用同一個雪人放在舞台上，這裡不放，免得出現兩個）
      if (!script.props?.some((p) => p.kind === 'snowman')) { const sm = group(-5.5, -3.2); sm.rotation.y = 0.4; sm.add(shadowy(makeSnowman(THREE, mat).group)); }
      lamp(2.6, -2.8, night); bench(-1.5, -3.2);
      mountains('#c9d6e8');
    },
    desert() {
      const cactus = (x, z, s) => {
        if (model('cactus', 5, 2.4 * s, x, z)) return;
        const g = group(x, z), m = mat('#5a9a48');
        mesh(new THREE.CylinderGeometry(0.22 * s, 0.25 * s, 2.2 * s, 8), m, 0, 1.1 * s, 0, g);
        for (const side of [-1, 1]) { if (rnd() < 0.3) continue; const h = rr(0.8, 1.3) * s; mesh(new THREE.CylinderGeometry(0.13 * s, 0.13 * s, 0.5 * s, 8), m, side * 0.35 * s, h, 0, g).rotation.z = Math.PI / 2; mesh(new THREE.CylinderGeometry(0.13 * s, 0.14 * s, 0.7 * s, 8), m, side * 0.55 * s, h + 0.3 * s, 0, g); }
      };
      cactus(6.5, -3.5, 1.2); cactus(-7, -4.2, 1.0); cactus(11, 2.8, 1.1);
      for (let i = 0; i < 26; i++) { const s = spot(-30, -6, 40, 0.8); if (s) cactus(s[0], s[1], rr(0.8, 1.5)); }
      for (let i = 0; i < 16; i++) { const s = spot(-8, 8, 20, 0.5); if (s) rock(s[0], s[1], rr(0.2, 0.6), '#c9774b'); }
      // 遠方的平頂山
      for (let i = 0; i < 6; i++) { const m = mesh(jitter(new THREE.CylinderGeometry(rr(6, 10), rr(8, 12), rr(6, 12), 7), 0.6), mat('#c9774b'), -60 + i * 24 + rr(-5, 5), 2, -65 + rr(-8, 8)); m.castShadow = false; }
    },
    mushroom() {
      const shroom = (x, z, s, cap) => {
        const m = shroomModel(x, z, 1.7 * s, cap, night);
        if (m) { m.scale.x *= 1.35; m.scale.z *= 1.35; return; }
        const g = group(x, z);
        mesh(jitter(new THREE.CylinderGeometry(0.22 * s, 0.3 * s, 1.8 * s, 8), 0.02 * s), mat('#f6ecd9'), 0, 0.9 * s, 0, g);
        const c = mesh(new THREE.SphereGeometry(1.0 * s, 14, 8, 0, 6.3, 0, 1.5), night ? glow(cap, 0.5) : mat(cap), 0, 1.75 * s, 0, g); c.scale.y = 0.62;
        for (let i = 0; i < 6; i++) { const a = rr(0, 6.28), r = rr(0.3, 0.75) * s; mesh(new THREE.SphereGeometry(0.12 * s, 6, 5), mat('#ffffff'), Math.cos(a) * r, 1.75 * s + Math.sqrt(Math.max(0, 1 - (r / s) ** 2)) * 0.62 * s, Math.sin(a) * r, g); }
      };
      const caps = ['#e0473c', '#f08a2c', '#8a5cc7', '#2fb3a6', '#f08bb0'];
      shroom(7, -3.4, 1.6, '#e0473c'); shroom(-7.5, -3.8, 1.3, '#8a5cc7'); shroom(-2.5, -6, 1.9, '#f08a2c'); shroom(12, 3, 1.2, '#2fb3a6');
      for (let i = 0; i < 45; i++) { const s = spot(-28, -6, 40, 1); if (s) shroom(s[0], s[1], rr(0.9, 2.4), pick(caps)); }
      for (let i = 0; i < 30; i++) { const s = spot(-8, 8, 18, 0.5); if (s) bush(s[0], s[1], rr(0.4, 0.8)); }
      flowers(); grass('#66ad48');
      if (night) fireflies();
      mountains('#8fb4a8');
    },
    candy() {
      const lolly = (x, z, s) => {
        const g = group(x, z); g.rotation.y = rr(-0.4, 0.4);
        mesh(new THREE.CylinderGeometry(0.05 * s, 0.05 * s, 2.2 * s, 6), mat('#ffffff'), 0, 1.1 * s, 0, g);
        const cols = [pick(['#ff5fa2', '#ffcc33', '#5fd0ff', '#9b6cff']), '#ffffff'];
        for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry((0.55 - i * 0.13) * s, 0.08 * s, 6, 20), mat(cols[i % 2], { roughness: 0.4 }), 0, 2.4 * s, 0, g);
        mesh(new THREE.CircleGeometry(0.1 * s, 12), mat(cols[0]), 0, 2.4 * s, 0.01, g);
      };
      const gum = (x, z, s) => { const g = group(x, z); mesh(new THREE.SphereGeometry(0.5 * s, 12, 8, 0, 6.3, 0, 1.6), mat(pick(['#ff6f91', '#ffd166', '#06d6a0', '#8ecae6', '#c77dff']), { roughness: 0.3 }), 0, 0, 0, g).scale.y = 1.1; };
      const cane = (x, z, s) => {
        const g = group(x, z);
        for (let i = 0; i < 8; i++) mesh(new THREE.CylinderGeometry(0.11 * s, 0.11 * s, 0.3 * s, 8), mat(i % 2 ? '#ffffff' : '#e63946'), 0, (0.15 + i * 0.3) * s, 0, g);
        const hook = mesh(new THREE.TorusGeometry(0.32 * s, 0.11 * s, 8, 12, Math.PI), mat('#e63946'), 0.32 * s, 2.4 * s, 0, g); hook.rotation.z = 0;
      };
      lolly(7, -3.4, 1.4); lolly(-7.5, -3.8, 1.2); cane(-3, -5, 1.3); cane(10, 2.8, 1.1);
      for (let i = 0; i < 40; i++) { const s = spot(-28, -5, 40, 0.8); if (s) (rnd() < 0.5 ? lolly : rnd() < 0.5 ? cane : gum)(s[0], s[1], rr(1, 2.2)); }
      for (let i = 0; i < 24; i++) { const s = spot(-8, 8, 18, 0.4); if (s) gum(s[0], s[1], rr(0.4, 0.8)); }
      scatter(new THREE.BoxGeometry(0.05, 0.05, 0.16), '#ffffff', 200, -8, 8, 18, 0.03, [0.7, 1.3], { material: new THREE.MeshStandardMaterial({ vertexColors: false, color: '#ff8fc8' }) });
      for (let i = 0; i < 6; i++) { const h = mesh(jitter(new THREE.SphereGeometry(rr(10, 16), 10, 6, 0, 6.3, 0, 1.6), 0.6), mat(pick(['#ffc2dc', '#f7a8cc', '#ffd6e8'])), -60 + i * 24, -1, -60 + rr(-6, 6)); h.scale.y = 0.55; }
    },
    sea() {
      // 海底：沙地、珊瑚、會搖的海草、往上冒的泡泡、從水面照下來的光
      for (let i = 0; i < 30; i++) { const s = spot(-20, -3, 30, 0.6); if (s) rock(s[0], s[1], rr(0.3, 1.0), pick(['#8a8f99', '#a39d8f'])); }
      const weeds = [];
      for (let i = 0; i < 40; i++) {
        const s = spot(-14, 6, 22, 0.3); if (!s) continue;
        const g = group(s[0], s[1]); const h = rr(1, 2.8);
        mesh(new THREE.ConeGeometry(0.12, h, 5), mat(pick(['#2f9e5a', '#3fae6a', '#5bbf4a'])), 0, h / 2, 0, g);
        weeds.push([g, rr(0, 6)]);
      }
      updaters.push((t) => { for (const [g, p] of weeds) g.rotation.z = Math.sin(t * 1.2 + p) * 0.18; });
      for (let i = 0; i < 18; i++) {
        const s = spot(-10, 5, 20, 0.5); if (!s) continue;
        const g = group(s[0], s[1]), c = pick(['#ff7f6e', '#ff9fcf', '#ffcf5a', '#b98cff']);
        for (let k = 0; k < 5; k++) { const b = mesh(new THREE.CylinderGeometry(0.06, 0.09, rr(0.4, 0.9), 6), mat(c), rr(-0.2, 0.2), 0.3, rr(-0.2, 0.2), g); b.rotation.set(rr(-0.6, 0.6), 0, rr(-0.6, 0.6)); }
      }
      // 光束
      const rayM = new THREE.MeshBasicMaterial({ color: '#d8f4ff', transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      for (let i = 0; i < 7; i++) { const r = new THREE.Mesh(new THREE.PlaneGeometry(rr(1.5, 3), 30), rayM); const x0 = rr(-14, 14); r.position.set(x0, 12, rr(-12, -2)); r.rotation.z = 0.25; root.add(r); updaters.push((t) => { r.material.opacity = 0.06 + Math.sin(t * 0.7 + x0) * 0.03; }); }
      particles(160, '#e8fbff', 0.07, (i, t, b) => [b[0] + Math.sin(t + i) * 0.2, ((b[1] + t * 0.6) % 9), b[2]], [-14, 14], [0, 9], [-8, 4]);
    },
    city() {
      // 人行道在舞台（z ≈ 0），後面是馬路（z -1 ～ -5.4，車子停在近的車道 z ≈ -2.2），再後面是對面的人行道與一整排建築
      // 窗戶貼圖；晚上另外做一張只有亮著的窗是黃色、其他全黑的發光貼圖，牆才不會跟著發光
      const windowTex = (lit) => {
        const mk = () => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; return c; };
        const c = mk(), e = mk(), g = c.getContext('2d'), ge = e.getContext('2d');
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 128); ge.fillStyle = '#000000'; ge.fillRect(0, 0, 64, 128);
        for (let y = 8; y < 120; y += 24) for (let x = 8; x < 60; x += 20) {
          const on = lit && rnd() < 0.6;
          g.fillStyle = on ? '#ffd98a' : '#4a5a70'; g.fillRect(x, y, 12, 14);
          if (on) { ge.fillStyle = '#ffd98a'; ge.fillRect(x, y, 12, 14); }
        }
        const tex = (cv) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; };
        const t = tex(c); t.glow = tex(e); return t;
      };
      const cols = ['#e8b4a0', '#a8c8e8', '#f0d890', '#c8b8e0', '#b8d8b0', '#e0a8a8', '#d8d0c0'];
      let x = -30;
      // 有載入 Quaternius 的建築模型（kit.city）就用模型：正面朝鏡頭、放大成真實比例（門比人高一些），沿著人行道後面排一排
      const CK = kit.city, bnames = CK ? [...CK.keys()] : [];
      if (bnames.length) {
        const fit = new Map(bnames.map((n) => { const b = new THREE.Box3().setFromObject(CK.get(n)); return [n, b]; }));
        let last = null;
        const winGlow = night && mat('#3a3020', { emissive: '#ffcf7a', emissiveIntensity: 0.75 });
        while (x < 30) {
          let n = pick(bnames); if (n === last && bnames.length > 1) n = pick(bnames.filter((k) => k !== last)); last = n;
          const b = fit.get(n), sz = b.getSize(new THREE.Vector3()), k = 1.7;
          const o = CK.get(n).clone();
          o.traverse((m) => {
            if (!m.isMesh) return;
            m.userData.shared = true; m.castShadow = true; m.receiveShadow = true;
            if (night && m.material?.name === 'DarkGrey') m.material = winGlow; // 晚上窗戶的玻璃亮燈
          });
          const g = new THREE.Group(); g.add(o); o.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -b.max.z);
          g.scale.setScalar(k); g.position.set(x + (sz.x * k) / 2, 0, -7.4); root.add(g);
          x += sz.x * k + rr(0.1, 0.5);
        }
      }
      while (x < 30) {
        const w = rr(4, 7), h = rr(5, 16), d = rr(4, 7), tex = windowTex(night);
        tex.repeat.set(Math.round(w / 1.8), Math.round(h / 3.2)); tex.glow.repeat.copy(tex.repeat);
        const m = new THREE.MeshStandardMaterial({ color: pick(cols), map: tex, emissive: night ? '#ffffff' : '#000000', emissiveMap: night ? tex.glow : null, emissiveIntensity: night ? 0.9 : 0, roughness: 0.85 });
        const b = mesh(new THREE.BoxGeometry(w, h, d), m, x + w / 2, h / 2, -7.4 - d / 2);
        mesh(new THREE.BoxGeometry(w + 0.2, 0.3, d + 0.2), mat('#6a6f78'), x + w / 2, h + 0.15, -7.4 - d / 2);
        if (rnd() < 0.5) { const aw = mesh(new THREE.BoxGeometry(w * 0.8, 0.1, 1.0), mat(pick(['#e0473c', '#3b6fd4', '#4fa35a', '#f2c230'])), x + w / 2, 2.6, -6.95); aw.rotation.x = 0.25; }
        x += w + rr(0.2, 0.8);
        b.castShadow = true;
      }
      // 遠方天際線
      for (let i = 0; i < 30; i++) { const h = rr(10, 35); const m = new THREE.Mesh(new THREE.BoxGeometry(rr(4, 8), h, 4), mat(night ? '#2a3550' : '#a9b6c8')); m.position.set(-80 + i * 5.5, h / 2, -45 + rr(-5, 5)); root.add(m); }
      // 馬路的白線、路燈、行道樹
      for (let i = -20; i < 20; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.15), new THREE.MeshBasicMaterial({ color: '#f4f1ea' })); l.rotation.x = -Math.PI / 2; l.position.set(i * 3, 0.01, -3.2); root.add(l); }
      // 兩邊人行道的路緣石
      for (const cz of [-1.0, -5.4]) mesh(new THREE.BoxGeometry(80, 0.12, 0.18), mat('#d8d3ca'), 0, 0.06, cz);
      for (const lx of [-10, -2.5, 5, 12]) lamp(lx, -6.0, night);
      for (const tx of [-6.5, 8.5]) { const t = tree(tx, -6.2, 0.9); t.rotation.y = 0; }
    },
    supermarket() {
      // 超市：磁磚地、牆、招牌、窗戶；靠牆一排貨架、飲料冰箱、蔬果攤（Quaternius 食物模型）、收銀台
      const tile = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#eceeec'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#d3dbd9'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); g.strokeStyle = 'rgba(120,130,130,.35)'; g.lineWidth = 1.5; g.strokeRect(0, 0, 64, 64); g.strokeRect(64, 64, 64, 64); const x = new THREE.CanvasTexture(c); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(25, 15); x.anisotropy = 8; x.colorSpace = THREE.SRGBColorSpace; return x; })();
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), new THREE.MeshStandardMaterial({ map: tile, roughness: 0.45 })); floor.rotation.x = -Math.PI / 2; floor.position.z = 4; floor.receiveShadow = true; root.add(floor);
      const wallM = mat('#f4f0e2', { flatShading: false }), trim = mat('#ffffff'), green = mat('#3f9c74'), steel = mat('#c9d1d4'), dark = mat('#8f9ba1');
      mesh(new THREE.BoxGeometry(40, 7, 0.3), wallM, 0, 3.5, -4);
      mesh(new THREE.BoxGeometry(40, 0.14, 0.05), green, 0, 4.75, -3.82);
      for (const sx of [-14, 14]) mesh(new THREE.BoxGeometry(0.3, 7, 20), wallM, sx, 3.5, 6);
      // 窗：和客廳同一個位置（窗外的雨、雪照那裡畫），下緣剛好在貨架上面
      const win = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4), new THREE.MeshBasicMaterial({ color: night ? '#1b2c58' : weather === 'rain' || weather === 'snow' ? '#a7b2bf' : time === 'sunset' ? '#ffb784' : '#bfe3ff' })); win.position.set(4.5, 3.2, -3.83); root.add(win);
      for (const [w, h, x, y] of [[3.8, 0.12, 0, 4.46], [3.8, 0.12, 0, 1.94], [0.12, 2.6, -1.9, 3.2], [0.12, 2.6, 1.9, 3.2], [0.08, 2.4, 0, 3.2]]) mesh(new THREE.BoxGeometry(w, h, 0.08), trim, 4.5 + x, y, -3.78);
      // 招牌
      const c = document.createElement('canvas'); c.width = 1024; c.height = 224; const g = c.getContext('2d');
      g.fillStyle = '#2f8a63'; g.fillRect(0, 0, 1024, 224); g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect(16, 16, 992, 192);
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 120px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif'; g.fillText('超市 MARKET', 512, 118);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      mesh(new THREE.BoxGeometry(5.2, 1.2, 0.12), green, -2.9, 3.3, -3.78);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.05, 1.1), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: night ? 0.12 : 0.1, roughness: 0.8 })); sign.position.set(-2.9, 3.3, -3.71); root.add(sign);
      // 商品：數量多，同一種形狀用 InstancedMesh 一次畫
      const GOODS = ['#e0473c', '#3b8fe0', '#f2c230', '#4fa35a', '#f08a2c', '#8a5cc7', '#f08bb0', '#45b8b0'].map((v) => new THREE.Color(v)), white = new THREE.Color('#fbf6e6');
      const boxes = [], cans = [], cones = [];
      const put = (list, x, y, z, sx, sy, sz, col) => list.push([x, y, z, sx, sy, sz, col]);
      const item = (kind, x, y, z, w, col) => {
        if (kind === 0) { const h = rr(0.26, 0.34); put(boxes, x, y + h / 2, z, w * 0.88, h, 0.22, col); put(boxes, x, y + h * 0.5, z + 0.112, w * 0.66, h * 0.28, 0.004, white); }
        else if (kind === 1) { put(cans, x, y + 0.1, z, w * 0.42, 0.2, w * 0.42, col); put(cans, x, y + 0.1, z, w * 0.43, 0.08, w * 0.43, white); }
        else { const r = Math.min(0.065, w * 0.4); put(cans, x, y + 0.1, z, r, 0.2, r, col); put(cones, x, y + 0.25, z, r, 0.1, r, col); put(cans, x, y + 0.31, z, r * 0.4, 0.06, r * 0.4, white); }
      };
      const Z = -3.52;
      const shelf = (x, w = 2.1) => {
        mesh(new THREE.BoxGeometry(w, 1.85, 0.06), dark, x, 0.925, Z - 0.26);
        for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.05, 1.85, 0.56), steel, x + (s * w) / 2, 0.925, Z);
        [0.12, 0.56, 1.0, 1.44].forEach((y, r) => {
          mesh(new THREE.BoxGeometry(w, 0.04, 0.54), steel, x, y, Z);
          mesh(new THREE.BoxGeometry(w - 0.04, 0.07, 0.02), mat('#fff0b8'), x, y, Z + 0.28);
          const kind = Math.floor(rnd() * 3), n = kind === 0 ? 8 : 11, gw = (w - 0.14) / n, c0 = Math.floor(rnd() * 8);
          for (let k = 0; k < n; k++) item(kind, x - w / 2 + 0.07 + gw * (k + 0.5), y + 0.02, Z + 0.1, gw, GOODS[(c0 + Math.floor(k / 3)) % 8]);
          for (let k = 0; k < 4; k++) mesh(new THREE.BoxGeometry(0.13, 0.05, 0.01), mat('#e0473c'), x - w / 2 + 0.3 + k * 0.5, y, Z + 0.292);
        });
      };
      const fridge = (x, w = 2.1) => {
        const body = mat('#f4f7f8');
        mesh(new THREE.BoxGeometry(w, 1.88, 0.06), glow('#dff4fb', night ? 0.6 : 0.35), x, 0.94, Z - 0.26);
        for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.08, 1.88, 0.62), body, x + (s * w) / 2, 0.94, Z);
        mesh(new THREE.BoxGeometry(w + 0.08, 0.2, 0.64), mat('#3b8fe0'), x, 1.8, Z); mesh(new THREE.BoxGeometry(w + 0.08, 0.18, 0.64), body, x, 0.09, Z);
        for (const y of [0.18, 0.7, 1.22]) {
          mesh(new THREE.BoxGeometry(w - 0.08, 0.025, 0.46), steel, x, y, Z);
          const c0 = Math.floor(rnd() * 8);
          for (let k = 0; k < 12; k++) item(2, x - w / 2 + 0.16 + ((w - 0.32) * k) / 11, y + 0.013, Z + 0.1, 0.15, GOODS[(c0 + Math.floor(k / 3)) % 8]);
        }
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, 1.52), new THREE.MeshStandardMaterial({ color: '#cfeefa', transparent: true, opacity: 0.16, roughness: 0.1, depthWrite: false })); glass.position.set(x, 0.94, Z + 0.3); root.add(glass);
        for (const dx of [-w / 2 + 0.06, 0, w / 2 - 0.06]) mesh(new THREE.BoxGeometry(0.05, 1.52, 0.04), body, x + dx, 0.94, Z + 0.3);
        for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.025, 0.4, 0.05), dark, x + s * 0.09, 0.95, Z + 0.34);
      };
      // 蔬果攤：三層階梯，每層四籃
      const produce = (x) => {
        const F = [['apple', 'orange', 'tomato', 'apple_green'], ['lettuce_whole', 'apple', 'pumpkin', 'orange'], ['tomato', 'apple_green', 'orange', 'lettuce_whole']];
        const COL = { apple: '#d8342c', orange: '#f08a2c', tomato: '#e0473c', apple_green: '#8cc84b', lettuce_whole: '#6fb84a', pumpkin: '#ee8a2a' };
        F.forEach((row, r) => {
          const y = 0.5 + r * 0.3, z = -2.85 - r * 0.38;
          mesh(new THREE.BoxGeometry(2.4, y - 0.04, 0.37), mat('#a9743f'), x, (y - 0.04) / 2, z);
          row.forEach((n, j) => {
            const cx = x - 0.9 + j * 0.6, big = n === 'lettuce_whole' || n === 'pumpkin', h = big ? 0.2 : 0.13;
            for (const [w, d, dx, dz] of [[0.57, 0.025, 0, 0.17], [0.57, 0.025, 0, -0.17], [0.025, 0.36, 0.28, 0], [0.025, 0.36, -0.28, 0]]) mesh(new THREE.BoxGeometry(w, 0.15, d), mat('#d3a262'), cx + dx, y + 0.03, z + dz);
            mesh(new THREE.BoxGeometry(0.15, 0.08, 0.01), trim, cx, y + 0.03, z + 0.19); mesh(new THREE.BoxGeometry(0.09, 0.025, 0.012), mat('#e0473c'), cx, y + 0.03, z + 0.191);
            const at = big ? [[-0.14, 0, 0], [0.13, 0, 0.02]] : [[-0.19, 0, 0.07], [-0.06, 0, 0.08], [0.07, 0, 0.07], [0.2, 0, 0.08], [-0.13, 0, -0.07], [0.01, 0, -0.08], [0.15, 0, -0.07], [-0.07, 0.09, 0], [0.08, 0.09, 0.01]];
            for (const [dx, dy, dz] of at) {
              const src = kit.scenery?.get(n);
              if (src) { const o = src.clone(); o.scale.setScalar(h / (src.userData.h || 1)); o.position.set(cx + dx, y + 0.03 + dy, z + dz); o.rotation.y = rr(0, 6.28); root.add(o); }
              else mesh(new THREE.IcosahedronGeometry(h / 2, 1), mat(COL[n]), cx + dx, y + 0.03 + h / 2 + dy, z + dz);
            }
          });
        });
      };
      for (const x of [-12.6, -10.3, -5.4, 0.1, 4.8]) shelf(x);
      fridge(-7.9); fridge(2.45); produce(-2.7); shelf(12.6);
      // 收銀台：櫃台、輸送帶、收銀機、號碼燈
      const ck = new THREE.Group(); ck.position.set(8.6, 0, -2.9); root.add(ck);
      mesh(new THREE.BoxGeometry(2.8, 0.82, 0.7), green, 0, 0.41, 0, ck); mesh(new THREE.BoxGeometry(2.82, 0.1, 0.02), mat('#fff0b8'), 0, 0.5, 0.36, ck);
      mesh(new THREE.BoxGeometry(2.95, 0.06, 0.8), mat('#e8ecec'), 0, 0.85, 0, ck); mesh(new THREE.BoxGeometry(1.7, 0.02, 0.5), mat('#3a3f47'), -0.5, 0.89, 0, ck);
      mesh(new THREE.BoxGeometry(0.18, 0.28, 0.1), mat('#f08a2c'), -1.0, 1.04, 0, ck); mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 12), mat('#e0473c'), -0.65, 0.98, 0.05, ck); mesh(new THREE.BoxGeometry(0.26, 0.1, 0.16), mat('#3b8fe0'), -0.25, 0.95, 0, ck);
      mesh(new THREE.BoxGeometry(0.44, 0.16, 0.4), mat('#5a636e'), 0.85, 0.96, 0, ck);
      const mon = mesh(new THREE.BoxGeometry(0.42, 0.3, 0.04), mat('#3a3f47'), 0.85, 1.24, -0.02, ck); mon.rotation.x = -0.15;
      const scr = mesh(new THREE.BoxGeometry(0.36, 0.24, 0.01), glow('#8fe0d0', 0.5), 0, 0, 0.022, mon); scr.castShadow = false;
      mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 8), dark, 1.3, 1.45, -0.2, ck); mesh(new THREE.SphereGeometry(0.17, 16, 12), glow('#ffd25a', night ? 1.4 : 0.4), 1.3, 2.15, -0.2, ck);
      // 疊起來的購物籃
      for (let k = 0; k < 5; k++) mesh(new THREE.BoxGeometry(0.46, 0.09, 0.32), mat(k % 2 ? '#c93a30' : '#e0473c'), 6.55, 0.05 + k * 0.1, -3.2);
      const d = new THREE.Object3D();
      for (const [geo, list] of [[new THREE.BoxGeometry(1, 1, 1), boxes], [new THREE.CylinderGeometry(1, 1, 1, 12), cans], [new THREE.CylinderGeometry(0.4, 1, 1, 12), cones]]) {
        const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }), list.length);
        list.forEach(([x, y, z, sx, sy, sz, col], i) => { d.position.set(x, y, z); d.scale.set(sx, sy, sz); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, col); });
        m.frustumCulled = false; root.add(m);
      }
      const lamp = new THREE.PointLight('#f6fbff', night ? 14 : 5, 16, 1.5); lamp.position.set(-1, 4.8, 1.5); root.add(lamp);
    },
    classroom() {
      // 教室：木地板、米白牆（下半截刷綠漆）、大黑板（粉筆字、板擦、粉筆）、時鐘、窗戶、講桌、一排排學生課桌椅、書櫃
      const plank = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d'); for (let i = 0; i < 8; i++) { g.fillStyle = pick(['#cfa06a', '#c4935c', '#d8ab76', '#c99963']); g.fillRect(0, i * 32, 256, 32); g.fillStyle = 'rgba(90,55,20,.25)'; g.fillRect(0, i * 32, 256, 1.5); g.fillRect(rr(20, 236), i * 32, 1.5, 32); } const x = new THREE.CanvasTexture(c); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(10, 6); x.colorSpace = THREE.SRGBColorSpace; return x; })();
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), new THREE.MeshStandardMaterial({ map: plank, roughness: 0.7 })); floor.rotation.x = -Math.PI / 2; floor.position.z = 4; floor.receiveShadow = true; root.add(floor);
      const wallM = mat('#f1efe2', { flatShading: false }), green = mat('#93bd9f', { flatShading: false }), trim = mat('#ffffff'), wood = mat('#a9743f'), metal = mat('#8b95a1', { metalness: 0.4, roughness: 0.5 });
      mesh(new THREE.BoxGeometry(40, 7, 0.3), wallM, 0, 3.5, -4);
      mesh(new THREE.BoxGeometry(40, 1.3, 0.04), green, 0, 0.65, -3.83);
      mesh(new THREE.BoxGeometry(40, 0.06, 0.06), mat('#6f9c7c'), 0, 1.32, -3.82);
      for (const sx of [-14, 14]) { mesh(new THREE.BoxGeometry(0.3, 7, 20), wallM, sx, 3.5, 6); mesh(new THREE.BoxGeometry(0.04, 1.3, 20), green, sx - Math.sign(sx) * 0.17, 0.65, 6); }
      // 窗：和客廳同一個位置（窗外的雨、雪照那裡畫）
      const winMat = new THREE.MeshBasicMaterial({ color: night ? '#1b2c58' : weather === 'rain' || weather === 'snow' ? '#a7b2bf' : time === 'sunset' ? '#ffb784' : '#bfe3ff' });
      for (const wx of [4.5, 9.2]) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4), winMat); win.position.set(wx, 3.2, -3.83); root.add(win);
        for (const [w, h, x, y] of [[3.8, 0.12, 0, 4.46], [3.8, 0.12, 0, 1.94], [0.12, 2.6, -1.9, 3.2], [0.12, 2.6, 1.9, 3.2], [0.08, 2.4, 0, 3.2], [3.6, 0.08, 0, 3.2]]) mesh(new THREE.BoxGeometry(w, h, 0.08), trim, wx + x, y, -3.78);
      }
      // 黑板：粉筆算式和塗鴉畫在一張貼圖上
      const bw = 6.2, bh = 2.2, bx = -2.9, by = 2.75;
      const c = document.createElement('canvas'); c.width = 1024; c.height = 364; const g = c.getContext('2d');
      g.fillStyle = '#2f6b52'; g.fillRect(0, 0, 1024, 364);
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${rr(0.01, 0.04)})`; g.fillRect(rr(0, 1000), rr(0, 350), rr(60, 200), rr(4, 14)); } // 擦過的粉筆痕
      g.strokeStyle = 'rgba(245,250,245,.92)'; g.fillStyle = 'rgba(245,250,245,.92)'; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round';
      g.font = 'bold 96px "Comic Sans MS", "Chalkboard SE", Arial, sans-serif'; g.fillText('1 + 2 = 3', 70, 150);
      const wavy = (x, y, n) => { g.beginPath(); for (let i = 0; i <= n; i++) g.lineTo(x + i * 26, y + (i % 2 ? 7 : -7)); g.stroke(); };
      g.lineWidth = 5; wavy(80, 225, 16); wavy(80, 270, 13); wavy(80, 315, 15);
      g.beginPath(); g.arc(720, 105, 36, 0, Math.PI * 2); g.stroke();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.beginPath(); g.moveTo(720 + Math.cos(a) * 48, 105 + Math.sin(a) * 48); g.lineTo(720 + Math.cos(a) * 66, 105 + Math.sin(a) * 66); g.stroke(); }
      g.strokeRect(810, 200, 120, 100); g.beginPath(); g.moveTo(795, 205); g.lineTo(870, 140); g.lineTo(945, 205); g.stroke(); g.strokeRect(850, 245, 34, 55);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      mesh(new THREE.BoxGeometry(bw + 0.24, bh + 0.24, 0.07), wood, bx, by, -3.8);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 })); board.position.set(bx, by, -3.755); board.receiveShadow = true; root.add(board);
      mesh(new THREE.BoxGeometry(bw + 0.24, 0.05, 0.16), wood, bx, by - bh / 2 - 0.12, -3.7);
      mesh(new THREE.BoxGeometry(0.34, 0.09, 0.1), mat('#4a4f58'), bx - 2.5, by - bh / 2 - 0.05, -3.68);
      for (const [cx, cc] of [[-1.9, '#ffffff'], [-1.7, '#ffe27a'], [-1.5, '#ff9fb0']]) { const ch = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8), mat(cc), bx + cx, by - bh / 2 - 0.07, -3.68); ch.rotation.z = Math.PI / 2; }
      // 時鐘（10:10）
      const clock = new THREE.Group(); clock.position.set(1.55, 3.95, -3.8); root.add(clock);
      const rim = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 32), mat('#3a3f47'), 0, 0, 0, clock); rim.rotation.x = Math.PI / 2;
      const face = mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.07, 32), mat('#ffffff'), 0, 0, 0.005, clock); face.rotation.x = Math.PI / 2;
      for (const [len, w, a] of [[0.2, 0.035, 1.05], [0.28, 0.025, -1.05]]) { const hd = mesh(new THREE.BoxGeometry(w, len, 0.01), mat('#3a3f47'), Math.sin(-a) * len / 2, Math.cos(a) * len / 2, 0.05, clock); hd.rotation.z = a; }
      const F = kit.interior;
      const furn = (name, x, z, ry = 0, k = 0.72, y = 0) => { const src = F?.get(name); if (!src) return null; const o = src.clone(); o.scale.setScalar(k); o.position.set(x, y, z); o.rotation.y = ry; root.add(o); return o; };
      // 學生課桌椅：面向黑板，椅背朝鏡頭；在舞台後面，不擋到角色
      const deskTop = mat('#d9a869'), drawer = mat('#c08c50');
      const desk = (x, z, i) => {
        const d = new THREE.Group(); d.position.set(x, 0, z); root.add(d);
        mesh(new THREE.BoxGeometry(0.8, 0.045, 0.5), deskTop, 0, 0.74, 0, d);
        mesh(new THREE.BoxGeometry(0.7, 0.12, 0.42), drawer, 0, 0.66, 0, d);
        for (const lx of [-0.35, 0.35]) for (const lz of [-0.2, 0.2]) mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 8), metal, lx, 0.36, lz, d);
        if (i % 2 === 0) mesh(new THREE.BoxGeometry(0.24, 0.05, 0.18), mat(pick(['#e0473c', '#3b8fe0', '#f2c230', '#4fa35a'])), 0.18, 0.79, 0, d);
        else { mesh(new THREE.BoxGeometry(0.21, 0.004, 0.297), mat('#fbfaf6'), -0.15, 0.765, 0.02, d); mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), mat('#f2c230'), 0.1, 0.77, 0.05, d).rotation.z = Math.PI / 2; }
        // 椅子（面向黑板，椅背朝鏡頭）
        mesh(new THREE.BoxGeometry(0.42, 0.04, 0.42), deskTop, 0, 0.45, 0.62, d); mesh(new THREE.BoxGeometry(0.42, 0.26, 0.03), deskTop, 0, 0.78, 0.82, d);
        for (const lx of [-0.18, 0.18]) { mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.45, 8), metal, lx, 0.225, 0.44, d); mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.88, 8), metal, lx, 0.44, 0.8, d); }
      };
      let di = 0;
      for (const x of [-8.6, -6.2, -3.8, -1.4, 1.0, 3.4, 5.8, 8.2]) desk(x, -2.85, di++);
      for (const x of [-12, 11.8]) desk(x, -1.2, di++);
      // 講桌（黑板右前方）
      const lect = new THREE.Group(); lect.position.set(1.9, 0, -3.45); root.add(lect);
      mesh(new THREE.BoxGeometry(0.9, 0.95, 0.5), wood, 0, 0.475, 0, lect); mesh(new THREE.BoxGeometry(1.0, 0.05, 0.6), mat('#c9925c'), 0, 0.975, 0, lect);
      mesh(new THREE.BoxGeometry(0.3, 0.04, 0.22), mat('#3b6fd4'), -0.2, 1.02, 0, lect);
      const shelf = furn('bookshelf', 12.6, -3.45, 0, 0.62);
      if (shelf) { shelf.traverse((m) => { if (m.isMesh) m.material = mat('#9a6a3f'); }); for (const r of [1, 3, 5]) for (let k = 0; k < 7; k++) mesh(new THREE.BoxGeometry(0.13, rr(0.24, 0.3), 0.3), mat(pick(['#e0473c', '#3b6fd4', '#4fa35a', '#f2c230', '#8a5cc7'])), 12.6 - 0.5 + k * 0.16, (2.75 * r) / 8 + 0.16, -3.45); }
      furn('door_1', -11.8, -3.7, 0, 0.75);
      furn('trashcan_small1', -10.4, -3.5, 0, 1.1);
      const lamp = new THREE.PointLight('#fff4de', night ? 14 : 5, 16, 1.5); lamp.position.set(-1, 4.8, 1.5); root.add(lamp);
    },
    room() {
      // 客廳：木地板、牆、窗戶、沙發、檯燈、地毯、畫、盆栽
      const plank = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d'); for (let i = 0; i < 8; i++) { g.fillStyle = pick(['#c48a52', '#b97f49', '#cf9660', '#be854e']); g.fillRect(0, i * 32, 256, 32); g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, i * 32, 256, 2); g.fillRect(rr(0, 256), i * 32, 2, 32); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 6); t.colorSpace = THREE.SRGBColorSpace; return t; })();
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), new THREE.MeshStandardMaterial({ map: plank, roughness: 0.7 })); floor.rotation.x = -Math.PI / 2; floor.position.z = 4; floor.receiveShadow = true; root.add(floor);
      const wallM = mat('#f3e6d2', { flatShading: false }), trim = mat('#ffffff');
      mesh(new THREE.BoxGeometry(40, 7, 0.3), wallM, 0, 3.5, -4);
      for (const sx of [-14, 14]) mesh(new THREE.BoxGeometry(0.3, 7, 20), wallM, sx, 3.5, 6);
      mesh(new THREE.BoxGeometry(40, 0.25, 0.1), trim, 0, 0.12, -3.82);
      // 窗：外面的天空（依時段）
      const win = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4), new THREE.MeshBasicMaterial({ color: night ? '#1b2c58' : weather === 'rain' || weather === 'snow' ? '#a7b2bf' : time === 'sunset' ? '#ffb784' : '#bfe3ff' }));
      win.position.set(4.5, 3.2, -3.83); root.add(win);
      for (const [w, h, x, y] of [[3.8, 0.12, 4.5, 4.46], [3.8, 0.12, 4.5, 1.94], [0.12, 2.6, 2.6, 3.2], [0.12, 2.6, 6.4, 3.2], [0.08, 2.4, 4.5, 3.2]]) mesh(new THREE.BoxGeometry(w, h, 0.08), trim, x, y, -3.78);
      // 家具：有載入 Quaternius 的室內家具模型就用模型（kit.interior，render3d.js 載入），沒有就用程式畫的
      const F = kit.interior;
      const furn = (name, x, z, ry = 0, k = 0.72, y = 0) => {
        const src = F?.get(name);
        if (!src) return null;
        const o = src.clone(); o.scale.setScalar(k); o.position.set(x, y, z); o.rotation.y = ry; root.add(o); return o;
      };
      if (F?.size) {
        furn('carpet_2', -1, 0.2, Math.PI / 2, 1.35);
        // 劇本自己放了沙發（坐的那張）：靠牆的沙發不放
        if (!sofaProp) furn('couch_medium1', -3.5, -3.05);
        furn('light_floor1', -6.3, -3.3, 0, 1.3);
        furn('houseplant_6', -8.2, -3.2, 0, 1.2);
        furn('door_1', -11, -3.7, 0, 0.75);
        furn('drawer_1', 4.5, -3.35);
        furn('light_desk', 5.4, -3.4, -0.4, 1.4, 1.35 * 0.72);
        furn('houseplant_7', 8.4, -3.2, 0, 1.6);
        // 書櫃：模型是空的灰色櫃子，換成木頭色，三層放上彩色的書
        const shelf = furn('bookshelf', 11, -3.45, 0, 0.62);
        if (shelf) {
          shelf.traverse((m) => { if (m.isMesh) m.material = mat('#9a6a3f'); });
          for (const r of [1, 3, 5]) for (let k = 0; k < 7; k++) mesh(new THREE.BoxGeometry(0.13, rr(0.24, 0.3), 0.3), mat(pick(['#e0473c', '#3b6fd4', '#4fa35a', '#f2c230', '#8a5cc7'])), 11 - 0.5 + k * 0.16, (2.75 * r) / 8 + 0.16, -3.45);
        }
        furn('trashcan_small1', 13.2, -3.5, 0, 1.1);
        // 左邊的餐桌和兩張椅子（在舞台外，鏡頭拉遠時看得到）
        furn('table_roundlarge', -15.5, -1, Math.PI / 2, 0.72);
        furn('chair_1', -15.5, 0.6, Math.PI, 0.75); furn('chair_1', -15.5, -2.6, 0, 0.75);
        const frame = mesh(new THREE.BoxGeometry(1.4, 1.0, 0.06), mat('#7a5232'), -3.5, 3.4, -3.83); frame.castShadow = false;
        mesh(new THREE.PlaneGeometry(1.2, 0.8), mat('#8fc6a0'), -3.5, 3.4, -3.79);
        // 立燈與檯燈的燈罩發光（晚上亮）
        if (night) for (const [x, y, z] of [[-6.3, 1.95, -3.3], [5.4, 1.45, -3.4]]) { const l = new THREE.PointLight('#ffd9a0', 3, 5, 1.5); l.position.set(x, y, z + 0.4); root.add(l); }
      } else {
        // 沙發
        const sofa = new THREE.Group(), fab = mat('#5b7fc4');
        mesh(new THREE.BoxGeometry(3.4, 0.5, 1.1), fab, 0, 0.45, 0, sofa); mesh(new THREE.BoxGeometry(3.4, 0.9, 0.3), fab, 0, 0.95, -0.45, sofa);
        for (const ax of [-1.6, 1.6]) mesh(new THREE.BoxGeometry(0.3, 0.75, 1.1), fab, ax, 0.6, 0, sofa);
        for (const cx of [-0.8, 0.8]) mesh(new THREE.BoxGeometry(1.4, 0.18, 0.9), mat('#6f8fd0'), cx, 0.78, 0.05, sofa);
        sofa.position.set(-3.5, 0, -2.9); if (!sofaProp) root.add(sofa);
        // 地毯、檯燈、畫框、盆栽、書櫃
        const rug = new THREE.Mesh(new THREE.CircleGeometry(2.6, 32), mat('#e8a87c', { flatShading: false })); rug.rotation.x = -Math.PI / 2; rug.position.set(-1, 0.01, 0.2); rug.scale.y = 0.6; rug.receiveShadow = true; root.add(rug);
        mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 8), mat('#3c3f46'), -6, 0.9, -3.2); mesh(new THREE.ConeGeometry(0.4, 0.5, 12, 1, true), glow('#ffe6b0', night ? 1.5 : 0.4), -6, 1.9, -3.2);
        const frame = mesh(new THREE.BoxGeometry(1.4, 1.0, 0.06), mat('#7a5232'), -3.5, 3.4, -3.83); frame.castShadow = false;
        mesh(new THREE.PlaneGeometry(1.2, 0.8), mat('#8fc6a0'), -3.5, 3.4, -3.79);
        const pot = group(8.5, -3.2); mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.6, 10), mat('#c96f4a'), 0, 0.3, 0, pot); for (let i = 0; i < 4; i++) mesh(jitter(new THREE.IcosahedronGeometry(0.45, 0), 0.05), mat(pick(GREENS)), rr(-0.2, 0.2), 0.9 + i * 0.25, rr(-0.2, 0.2), pot);
        const shelf = new THREE.Group(); mesh(new THREE.BoxGeometry(2, 2.6, 0.5), mat('#9a6a3f'), 0, 1.3, 0, shelf);
        for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) mesh(new THREE.BoxGeometry(0.2, rr(0.45, 0.6), 0.35), mat(pick(['#e0473c', '#3b6fd4', '#4fa35a', '#f2c230', '#8a5cc7'])), -0.7 + k * 0.27, 0.6 + r * 0.8, 0.1, shelf);
        shelf.position.set(11, 0, -3.5); root.add(shelf);
      }
      const warm = new THREE.PointLight('#ffd8a0', night ? 14 : 5, 16, 1.5); warm.position.set(-2, 4.5, 1.5); root.add(warm);
    },
  };

  // ---------------------------------------------------------------- 共用的點綴
  function flowers() {
    const g = new THREE.IcosahedronGeometry(0.045, 0).scale(1, 0.45, 1);
    for (const c of ['#ffffff', '#ffd84d', '#ff8fb3', '#c99bff']) scatter(g, c, 120, -8, 8, 16, 0.12, [0.8, 1.2], { emissive: c, emissiveIntensity: 0.12 });
  }
  function grass(c) { scatter(new THREE.ConeGeometry(0.05, 0.35, 3), c, 1400, -9, 9, 18, 0.15, [0.6, 1.3]); }
  function particles(n, color, size, move, xr, yr, zr, o = {}) {
    const pos = new Float32Array(n * 3), base = [];
    for (let i = 0; i < n; i++) base.push([rr(...xr), rr(...yr), rr(...zr)]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size, transparent: true, opacity: o.opacity ?? 0.9, depthWrite: false, ...o.mat }));
    pts.frustumCulled = false;
    root.add(pts);
    updaters.push((t) => { base.forEach((b, i) => pos.set(move(i, t, b), i * 3)); g.attributes.position.needsUpdate = true; });
  }
  function fireflies() { particles(60, '#d8ff7a', 0.09, (i, t, b) => [b[0] + Math.sin(t * 0.7 + i) * 0.6, b[1] + Math.sin(t * 1.3 + i * 2) * 0.3, b[2] + Math.cos(t * 0.5 + i) * 0.6], [-12, 12], [0.4, 2.5], [-6, 3], { opacity: 1, mat: { blending: THREE.AdditiveBlending } }); }

  (B[sceneId] ?? B.park)();
  shadowy(root);

  // ---------------------------------------------------------------- 天氣（會跟著時間動）
  const wrap = (v, a, b) => a + ((((v - a) % (b - a)) + (b - a)) % (b - a));
  // 室內（客廳、教室、超市，窗戶的位置一樣）不下雨、不下雪：只在窗外看得到（窗框裡的雨絲、雪花）
  const indoor = isIndoor(sceneId);
  if (indoor && (weather === 'rain' || weather === 'snow')) {
    const rain = weather === 'rain', n = rain ? 70 : 50, pos = new Float32Array(n * 6), base = [];
    for (let i = 0; i < n; i++) base.push([rr(2.75, 6.25), rr(2.05, 4.35)]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: rain ? '#e8eef6' : '#ffffff', transparent: true, opacity: rain ? 0.7 : 0.95 }));
    lines.frustumCulled = false; root.add(lines);
    const len = rain ? 0.22 : 0.035;
    updaters.push((t) => { base.forEach(([x, y], i) => { const yy = 2.05 + len + wrap(y - t * (rain ? 3.2 : 0.4) - 2.05, 0, 2.3 - len); const xx = rain ? x : x + Math.sin(t + i) * 0.05; pos.set([xx - (rain ? 0.03 : 0.02), yy, -3.81, xx, yy - len, -3.81], i * 6); }); g.attributes.position.needsUpdate = true; });
  }
  if (weather === 'snow' && !indoor) particles(1200, '#ffffff', 0.06, (i, t, b) => [b[0] + Math.sin(t * 0.8 + i) * 0.3, wrap(b[1] - t * 0.9, -0.2, 10), b[2]], [-16, 16], [0, 10], [-10, 8]);
  if (weather === 'rain' && !indoor) {
    const n = 1500, pos = new Float32Array(n * 6), base = [];
    for (let i = 0; i < n; i++) base.push([rr(-16, 16), rr(0, 12), rr(-10, 8)]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#c8d6e8', transparent: true, opacity: 0.45 }));
    lines.frustumCulled = false; root.add(lines);
    updaters.push((t) => { base.forEach(([x, y, z], i) => { const yy = wrap(y - t * 9, -0.2, 12); pos.set([x - 0.04, yy, z, x, yy - 0.35, z], i * 6); }); g.attributes.position.needsUpdate = true; });
  }
  if ((weather === 'leaves' || weather === 'petals') && !indoor) {
    const c = weather === 'leaves' ? '#e08a2c' : '#ffb3cf';
    particles(260, c, 0.09, (i, t, b) => [b[0] + Math.sin(t * 0.9 + i) * 0.8 + t * 0.3, wrap(b[1] - t * 0.7, -0.1, 7), b[2] + Math.cos(t * 0.6 + i) * 0.4], [-16, 16], [0, 7], [-8, 6]);
  }
  // 光中的浮塵（白天、黃昏）
  if (!night && sceneId !== 'sea' && weather === 'none') particles(160, '#fff0c0', 0.04, (i, t, b) => [b[0] + Math.sin(t * 0.4 + i) * 0.4, b[1] + Math.sin(t * 0.7 + i * 2) * 0.15, b[2] + Math.cos(t * 0.3 + i) * 0.4], [-12, 12], [0.3, 3.5], [-5, 5], { opacity: 0.7 });

  // ---------------------------------------------------------------- 光
  const hemi = new THREE.HemisphereLight(look.hemi[0], look.hemi[1], look.hemi[2]);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(look.sun, look.sunI);
  sun.position.set(...look.sunPos);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 1, far: 60 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  root.add(sun);
  const fill = new THREE.DirectionalLight(night ? '#5070c0' : '#a8c6ff', night ? 0.35 : 0.5);
  fill.position.set(-8, 5, 10);
  root.add(fill);
  // 晚上的人物主光：月光從背後打，臉和衣服都暗成剪影、看不清楚。
  // 從鏡頭這一側補一盞偏暖的柔光（像路燈、店家招牌照到人），不投影，地面只稍微亮一點。
  if (night && !isIndoor(sceneId)) {
    const key = new THREE.DirectionalLight('#ffe2bf', 1.3);
    key.position.set(3, 4, 14);
    root.add(key);
    const rim = new THREE.DirectionalLight('#9fb8ff', 0.6); // 背後的冷色輪廓光，人物和背景分得開
    rim.position.set(-4, 6, -10);
    root.add(rim);
  }
  const fog = new THREE.Fog(look.fog, sceneId === 'sea' ? 3 : indoor ? 30 : 28, sceneId === 'sea' ? 30 : indoor ? 80 : 110);

  return {
    root, fog, heightAt, exposure: look.exp,
    background: new THREE.Color(sceneId === 'classroom' || sceneId === 'supermarket' ? '#f1efe2' : sceneId === 'room' ? '#f3e6d2' : sceneId === 'sea' ? look.fog : look.hor),
    bloom: night ? 0.5 : 0.18,
    update: (t) => { for (const u of updaters) u(t); },
  };
}
