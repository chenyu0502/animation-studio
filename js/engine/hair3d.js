// 3D 人物的頭髮與臉部細節（程式組成）：Quaternius 人物的男女版身體一樣，只有頭髮不同，
// 所以角色建立的髮型、性別差異在這裡補上：
// - 頭髮：藏起模型原本的頭髮，依髮型組一頂新的（短髮、鮑伯頭、刺蝟頭、長髮、包包頭、雙馬尾），接在 Head 骨頭上。
// - 臉：模型的眼睛與眉毛是同一個材質（Face），用頂點顏色分開上色：眉毛跟髮色、眼睛用瞳色；男生眉毛加粗，
//   女生眉毛變細、加睫毛、腮紅與嘴唇。
// 全部在模型剛複製出來（綁定姿勢）時用世界座標組好，再 attach 到骨頭上，之後跟著動畫動。

/** 量頭：皮膚在 Head 骨頭以上的頂點 → 中心與半徑；Face 材質分左右眼，再依高度分出眉毛 */
function measureHead(THREE, root, head) {
  root.updateMatrixWorld(true);
  const hy = head.getWorldPosition(new THREE.Vector3()).y;
  const skin = new THREE.Box3(), v = new THREE.Vector3();
  let face = null;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const n = o.material?.name;
    if (n === 'Face') face = o;
    if (n !== 'Skin') return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) { o.getVertexPosition(i, v); o.localToWorld(v); if (v.y > hy) skin.expandByPoint(v); }
  });
  if (skin.isEmpty() || !face) return null;
  const c = skin.getCenter(new THREE.Vector3()), size = skin.getSize(new THREE.Vector3());
  // 眼睛與眉毛：依 x 分左右，每邊依 y 找最大的空隙，上面是眉毛
  const pos = face.geometry.attributes.position, pts = [];
  for (let i = 0; i < pos.count; i++) { face.getVertexPosition(i, v); face.localToWorld(v); pts.push({ i, p: v.clone() }); }
  const cx = (Math.min(...pts.map((q) => q.p.x)) + Math.max(...pts.map((q) => q.p.x))) / 2;
  const sides = [pts.filter((q) => q.p.x >= cx), pts.filter((q) => q.p.x < cx)].map((side) => {
    const ys = [...new Set(side.map((q) => +q.p.y.toFixed(5)))].sort((a, b) => a - b);
    let cut = ys.at(-1), gap = 0;
    for (let k = 1; k < ys.length; k++) if (ys[k] - ys[k - 1] > gap) { gap = ys[k] - ys[k - 1]; cut = (ys[k] + ys[k - 1]) / 2; }
    const eye = new THREE.Box3(), brow = new THREE.Box3();
    for (const q of side) (q.p.y > cut ? brow : eye).expandByPoint(q.p);
    const up = side.filter((q) => q.p.y > cut);
    return { eye, brow, browIdx: up.map((q) => q.i), browWorld: up.map((q) => q.p) };
  });
  // 臉朝的方向：兩眼連線的垂直方向（模型的綁定姿勢頭微微轉向一邊）
  const eL = sides[0].eye.getCenter(new THREE.Vector3()), eR = sides[1].eye.getCenter(new THREE.Vector3());
  const yaw = Math.atan2(-(eL.z - eR.z), eL.x - eR.x);
  return { c, r: size.clone().multiplyScalar(0.5), face, sides, yaw, eyeZ: Math.max(eL.z, eR.z) };
}

/** 藏起模型原本的頭髮：單一材質的網格直接隱藏；多材質的網格把 Hair 那一份換成不畫的材質 */
function hideHair(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (Array.isArray(o.material)) o.material = o.material.map((m) => { if (m?.name !== 'Hair') return m; const c = m.clone(); c.visible = false; return c; });
    else if (o.material?.name === 'Hair') o.visible = false;
  });
}

const HAIR_TOP = ['short', 'bob', 'spiky', 'long', 'bun', 'pigtails'];

/**
 * @param look normalizeLook 的結果
 * @param hat 'full'：整個包住頭的頭盔，不做頭髮與臉部細節，原本的頭髮也藏起來。
 *   true：服裝有帽子或頭盔：髮蓋縮小藏在帽子裡，刺蝟頭的尖刺改從帽緣下面冒出來，包包頭移到後頸
 */
export function dressHead(THREE, root, bones, look, hat = false) {
  // 整個包住頭的頭盔：只藏頭髮（騎士模型沒有臉部材質，要在量頭之前處理）
  if (hat === 'full') { hideHair(root); return; }
  const head = bones.Head;
  if (!head) return;
  const H = measureHead(THREE, root, head);
  if (!H) return;
  paintFace(THREE, H, look);
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, ...o });
  const parts = new THREE.Group();
  // 局部座標：原點在頭的中心，+z 朝臉前方，單位是頭的半徑
  parts.position.copy(H.c); parts.rotation.y = H.yaw;
  const R = Math.max(H.r.x, H.r.z), Ry = H.r.y;
  parts.scale.set(R, Ry, R);
  root.add(parts);
  const add = (geo, m, p, s = [1, 1, 1], r = [0, 0, 0]) => { const x = new THREE.Mesh(geo, m); x.position.set(...p); x.scale.set(...s); x.rotation.set(...r); x.castShadow = true; x.frustumCulled = false; parts.add(x); return x; };
  const eyeTop = (H.sides[0].eye.max.y - H.c.y) / Ry, eyeBot = (H.sides[0].eye.min.y - H.c.y) / Ry;
  const eyeX = Math.abs(H.sides[0].eye.getCenter(new THREE.Vector3()).x - H.c.x) / R;
  const front = (H.eyeZ - H.c.z) / R;

  // ---- 女生：睫毛、腮紅、嘴唇；男生不加（眉毛另外在 paintFace 加粗）
  if (look.gender === 'female') {
    const lash = mat('#1e1a1c'), blush = mat('#ff8f9a', { transparent: true, opacity: 0.45, flatShading: false }), lip = mat('#d0566a');
    for (const sx of [1, -1]) {
      for (let k = 0; k < 2; k++) add(new THREE.BoxGeometry(1, 1, 1), lash, [sx * (eyeX + 0.12 + k * 0.05), eyeTop - k * 0.08, front + 0.03], [0.14, 0.05, 0.06], [0, 0, sx * (0.5 + k * 0.4)]);
      add(new THREE.SphereGeometry(1, 12, 8), blush, [sx * (eyeX + 0.12), eyeBot - 0.14, front - 0.06], [0.17, 0.09, 0.05]);
    }
    add(new THREE.SphereGeometry(1, 10, 6), lip, [0, eyeBot - 0.3, front + 0.01], [0.12, 0.055, 0.08]);
  }

  // 模型原本的頭髮一律藏起來（帽子、頭盔是別的材質，會留著）
  hideHair(root);
  if (!HAIR_TOP.includes(look.hair)) { head.attach(parts); return; } // 光頭：只留臉部細節
  const hair = mat(look.hairColor);
  const hairDark = mat(new THREE.Color(look.hairColor).multiplyScalar(0.8));
  const S = (w, h) => new THREE.SphereGeometry(1, w, h);
  // 髮蓋：頭頂到後腦，前面停在眉毛上方
  // 頭不是正圓（低多邊形、偏方），髮蓋要比量到的半徑大兩成才不會被頭皮穿過
  // 前緣停在眉毛上方、後面蓋到後腦下方
  // 戴帽子時縮小，藏在帽子裡面
  const cap = (k = 1.24, down = 0.52) => add(new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * down), hair, [0, 0.06, -0.06], [k * (hat ? 0.92 : 1), k * (hat ? 0.92 : 1.02), k * (hat ? 0.92 : 1)], [-0.4, 0, 0]);
  const fringe = (n, len, sweep = 0) => {
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * 2 - 1;
      // 戴帽子時瀏海往下、往內收，不穿出帽子前緣
      const dy = hat ? -0.14 : 0, dz = hat ? 0.9 : 1;
      add(new THREE.ConeGeometry(0.28, len, 4), hair, [u * 0.68 + sweep * 0.2, 0.72 - Math.abs(u) * 0.14 - len * 0.3 + dy, (1.0 - Math.abs(u) * 0.3) * dz], [1, 1, 0.5], [Math.PI - 0.35, 0, u * 0.45 + sweep]);
    }
  };
  // 兩側與後面垂下來的髮片：bottom 是髮尾的高度（頭半徑的倍數，往下是負的）
  const curtain = (bottom, flare = 1) => {
    // 圓筒從臉的兩側繞到後面，正面留一個開口（three 的圓筒角度從 +z 起算）
    const len = 0.5 - bottom, open = Math.PI * 0.95;
    add(new THREE.CylinderGeometry(1.2, 1.2 * flare, len, 14, 1, true, open / 2, Math.PI * 2 - open), hair, [0, 0.5 - len / 2, -0.1], [1, 1, 1]).material = mat(look.hairColor, { side: THREE.DoubleSide });
  };
  switch (look.hair) {
    case 'short':
      cap(); fringe(5, 0.42);
      break;
    case 'bob': // 鮑伯頭：齊下巴，厚瀏海
      cap(1.26); curtain(-0.6, 1.06); fringe(6, 0.5);
      break;
    case 'spiky':
      cap(1.2);
      for (let i = 0; i < 9; i++) {
        // 戴帽子：尖刺改成從帽緣下面往兩側、後面翹出來
        const a = (i / 9) * Math.PI * 2, up = hat ? (i % 2 ? -0.1 : 0.12) : i % 2 ? 0.55 : 0.75;
        if (hat && Math.sin(a) > 0.55) continue; // 臉的正前方不放
        const dir = new THREE.Vector3(Math.cos(a) * 0.7, up, Math.sin(a) * 0.7 - 0.25).normalize();
        const m = add(new THREE.ConeGeometry(hat ? 0.3 : 0.4, hat ? 0.8 : 1.15, 4), hair, [dir.x * 1.05, dir.y * 1.05 + (hat ? 0 : 0.1), dir.z * 1.05]);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      }
      fringe(4, 0.35, 0.3);
      break;
    case 'long': // 長髮：披到肩膀以下
      cap(1.26); curtain(-1.7, 1.15); fringe(5, 0.42, -0.25);
      break;
    case 'bun': // 包包頭：頭頂後方一顆髮髻，前面短瀏海
      cap(); fringe(5, 0.34);
      if (hat) { // 戴帽子：髮髻移到後頸
        add(S(10, 8), hair, [0, -0.35, -1.25], [0.48, 0.44, 0.44]);
        add(new THREE.TorusGeometry(0.34, 0.08, 6, 12), hairDark, [0, -0.3, -0.98], [1, 1, 1]);
      } else {
        add(S(10, 8), hair, [0, 1.15, -0.5], [0.5, 0.46, 0.5]);
        add(new THREE.TorusGeometry(0.36, 0.08, 6, 12), hairDark, [0, 0.9, -0.42], [1, 1, 1], [Math.PI / 2 + 0.6, 0, 0]);
      }
      break;
    case 'pigtails': // 雙馬尾：兩側綁起，往下垂
      cap(); fringe(5, 0.38);
      for (const sx of [1, -1]) {
        add(S(8, 6), mat('#e0473c'), [sx * 1.2, 0.3, -0.3], [0.17, 0.17, 0.17]);
        add(S(10, 8), hair, [sx * 1.45, -0.4, -0.35], [0.33, 0.8, 0.33], [0, 0, sx * 0.35]);
      }
      break;
  }
  head.attach(parts);
}

/** 幾何座標的哪一軸和世界座標的某一軸最相關（絕對相關係數最大） */
function axisOf(pos, ids, world, w) {
  const wv = world.map((p) => p[w]), mw = wv.reduce((a, b) => a + b, 0) / wv.length;
  let best = 0, bc = -1;
  for (let k = 0; k < 3; k++) {
    const gv = ids.map((i) => pos.getComponent(i, k)), mg = gv.reduce((a, b) => a + b, 0) / gv.length;
    let sxy = 0, sxx = 0, syy = 0;
    for (let j = 0; j < gv.length; j++) { sxy += (gv[j] - mg) * (wv[j] - mw); sxx += (gv[j] - mg) ** 2; syy += (wv[j] - mw) ** 2; }
    const c = Math.abs(sxy) / Math.sqrt(sxx * syy || 1);
    if (c > bc) { bc = c; best = k; }
  }
  return best;
}

/** 臉：Face 材質改用頂點顏色（眼睛＝瞳色、眉毛＝髮色），眉毛依性別加粗或變細 */
function paintFace(THREE, H, look) {
  const m = H.face;
  m.geometry = m.geometry.clone();
  const g = m.geometry, pos = g.attributes.position, n = pos.count;
  const col = new Float32Array(n * 3), eye = new THREE.Color(look.eyes), brow = new THREE.Color(look.hairColor).multiplyScalar(0.75);
  for (let i = 0; i < n; i++) eye.toArray(col, i * 3);
  const thick = look.gender === 'female' ? 0.6 : 1.35, wide = look.gender === 'female' ? 1.05 : 1.1;
  for (const s of H.sides) {
    // 眉毛的頂點在幾何座標裡（模型是 Z 軸朝上匯出的），先找出幾何座標哪一軸對應畫面的上下、左右
    const ids = s.browIdx;
    if (ids.length < 3) continue;
    const ax = axisOf(pos, ids, s.browWorld, 'y'), aw = axisOf(pos, ids, s.browWorld, 'x');
    const mid = [0, 1, 2].map((k) => ids.reduce((t, i) => t + pos.getComponent(i, k), 0) / ids.length);
    for (const i of ids) {
      brow.toArray(col, i * 3);
      pos.setComponent(i, ax, mid[ax] + (pos.getComponent(i, ax) - mid[ax]) * thick);
      if (aw !== ax) pos.setComponent(i, aw, mid[aw] + (pos.getComponent(i, aw) - mid[aw]) * wide);
    }
  }
  pos.needsUpdate = true;
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mt = m.material.clone();
  mt.vertexColors = true; mt.color.set('#ffffff');
  m.material = mt;
}

/**
 * 體型的性別差異：每格動畫套完之後調整肩膀位置與軀幹寬度。
 * 動畫片段不一定每格都重寫這些值（數值沒變時 three.js 不會再寫），所以不能直接乘：
 * 記住上次寫進去的值，如果動畫沒有重寫（值還是上次的），先除回去再乘，結果永遠只套一次。
 */
export function shapeBody(inst, gender) {
  const B = inst.bones;
  const k = gender === 'female' ? 0.86 : 1.1, t = gender === 'female' ? 0.9 : 1.07;
  const mem = (inst._shape ??= {});
  const scaleOnce = (key, get, set, f) => {
    const now = get(), last = mem[key];
    const base = last && Math.abs(now - last.out) < 1e-9 ? last.base : now;
    const out = base * f;
    set(out);
    mem[key] = { base, out };
  };
  for (const n of ['ShoulderL', 'ShoulderR']) if (B[n]) scaleOnce(n, () => B[n].position.x, (v) => { B[n].position.x = v; }, k);
  if (B.Torso && B.Neck) {
    scaleOnce('torso', () => B.Torso.scale.x, (v) => { B.Torso.scale.x = v; }, t);
    scaleOnce('neck', () => B.Neck.scale.x, (v) => { B.Neck.scale.x = v; }, 1 / t);
  }
}
