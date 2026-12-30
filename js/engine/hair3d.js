// 3D 人物的頭髮與臉部細節：Quaternius 人物的男女版身體一樣，只有頭髮不同，
// 所以角色建立的髮型、性別差異在這裡補上：
// - 頭髮：用模型本身做好的頭髮（looks.js 的 hairPlan）。模型原本不是這種髮型時，從別的模型借一份 Hair 網格
//   綁到這個角色的骨架上；包包頭、雙髮髻再加程式做的髮髻，三分頭用頭皮做一層貼頭短髮。
// - 臉：模型的眼睛與眉毛是同一個材質（Face），用頂點顏色分開上色：眉毛跟髮色、眼睛用瞳色；男生眉毛加粗，
//   女生眉毛變細、加睫毛、腮紅與嘴唇。
// 全部在模型剛複製出來（綁定姿勢）時用世界座標組好，再 attach 到骨頭上，之後跟著動畫動。
import { accessoriesOf } from './looks.js';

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
    return { eye, brow, eyeIdx: side.filter((q) => q.p.y <= cut).map((q) => q.i), browIdx: up.map((q) => q.i), browWorld: up.map((q) => q.p) };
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

/** 皮膚網格（Skin）與 Head 骨頭在它骨架裡的編號 */
function skinOf(root, head) {
  let skin = null;
  root.traverse((o) => { if (!skin && o.isSkinnedMesh && o.material?.name === 'Skin') skin = o; });
  const hi = skin ? skin.skeleton.bones.indexOf(head) : -1;
  return hi < 0 ? null : { skin, hi };
}

/** 幾何座標（綁定空間）裡的頭部中心：主要綁在 Head 骨頭上的皮膚頂點 */
function headCenterGeo(THREE, skin, hi) {
  const g = skin.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position, box = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi && sw.getComponent(i, k) > 0.5) box.expandByPoint(v.fromBufferAttribute(pos, i));
  return box.isEmpty() ? null : box.getCenter(new THREE.Vector3());
}

/**
 * 從別的模型借一份頭髮：複製來源的 Hair 網格，改綁到這個角色同名的骨頭上（Quaternius 人物共用同一副骨架）。
 * 各模型的幾何座標尺度不一樣，借來的網格沿用來源的綁定矩陣，所以之後的調整都在世界座標裡做（hairVerts）。
 */
function borrowHair(THREE, root, donor, color) {
  const byName = {};
  root.traverse((o) => { if (o.isBone) byName[o.name] = o; });
  donor.traverse((o) => {
    if (!o.isSkinnedMesh || Array.isArray(o.material) || o.material?.name !== 'Hair') return;
    const parent = root.getObjectByName(o.parent?.name) ?? root;
    const bones = o.skeleton.bones.map((b) => byName[b.name]);
    if (bones.some((b) => !b)) return;
    const mat = o.material.clone();
    mat.color.set(color);
    const m = new THREE.SkinnedMesh(o.geometry, mat);
    m.name = 'Hair'; m.frustumCulled = false; m.castShadow = true;
    m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
    parent.add(m);
    m.bind(new THREE.Skeleton(bones, o.skeleton.boneInverses.map((x) => x.clone())), o.bindMatrix.clone());
  });
}

/** 看得到的頭髮網格（模型自己的或借來的） */
const hairMeshes = (root) => { const out = []; root.traverse((o) => { if (o.isSkinnedMesh && o.visible && !Array.isArray(o.material) && o.material?.name === 'Hair') out.push(o); }); return out; };

/**
 * 在世界座標裡改頭髮的頂點。網格的幾何座標要經過骨架蒙皮（各骨頭有縮放與旋轉）才是世界座標，
 * 所以每個頂點算出自己的蒙皮矩陣，改完再用反矩陣換回幾何座標。fn(v, i) 收到世界座標，直接改 v。
 * 幾何資料先複製一份，不影響其他角色。
 */
function hairVerts(THREE, m, fn) {
  m.updateMatrixWorld(true);
  m.skeleton.bones.forEach((b) => b.updateMatrixWorld(true));
  const bm = m.skeleton.bones.map((b, k) => b.matrixWorld.clone().multiply(m.skeleton.boneInverses[k]));
  m.geometry = m.geometry.clone();
  const g = m.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const v = new THREE.Vector3(), M = new THREE.Matrix4(), tmp = new THREE.Matrix4(), inv = new THREE.Matrix4();
  for (let i = 0; i < pos.count; i++) {
    M.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k);
      if (!w) continue;
      tmp.copy(bm[si.getComponent(i, k)]);
      for (let e = 0; e < 16; e++) M.elements[e] += tmp.elements[e] * w;
    }
    M.premultiply(m.bindMatrixInverse).multiply(m.bindMatrix).premultiply(m.matrixWorld);
    v.fromBufferAttribute(pos, i).applyMatrix4(M);
    fn(v, i);
    v.applyMatrix4(inv.copy(M).invert());
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
}

/**
 * 戴帽子：帽子裡面的頭髮（整個三角形都在帽子下緣以上）拿掉，貼頭的安全帽、軍盔才不會被頭髮穿出來；
 * 帽緣以下的瀏海、兩側與髮尾照樣留著。帽子是眼睛以上、不是皮膚、臉、頭髮的網格，下緣量它的最低點。
 */
function trimUnderHat(THREE, root, H) {
  const eyeTop = Math.max(H.sides[0].eye.max.y, H.sides[1].eye.max.y), v = new THREE.Vector3(), near = Math.max(H.r.x, H.r.z) * 1.15;
  let top = Infinity;
  root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.visible || Array.isArray(o.material) || ['Skin', 'Face', 'Hair'].includes(o.material?.name)) return;
    // 只看靠近頭的頂點（帽身的底）：寬帽緣（巫師帽、牛仔帽）的外緣往下垂，拿它當切線會連眼睛以上的頭髮全切掉
    let lo = Infinity;
    for (let i = 0; i < o.geometry.attributes.position.count; i++) {
      o.getVertexPosition(i, v); o.localToWorld(v);
      if (Math.hypot(v.x - H.c.x, v.z - H.c.z) < near) lo = Math.min(lo, v.y);
    }
    if (lo > eyeTop) top = Math.min(top, lo);
  });
  if (!Number.isFinite(top)) top = eyeTop + H.r.y * 0.5;
  for (const m of hairMeshes(root)) {
    const above = [];
    hairVerts(THREE, m, (w, i) => { above[i] = w.y > top; });
    const g = m.geometry, idx = g.index, n = idx ? idx.count : g.attributes.position.count, tri = [];
    for (let t = 0; t < n; t += 3) {
      const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
      if (!(above[a] && above[b] && above[c])) tri.push(a, b, c);
    }
    g.setIndex(tri);
  }
  return top;
}

/** 長髮的髮尾在下巴下方多遠（頭的半高的倍數，大約到背部中段） */
const LONG_HAIR = 2.7;
/**
 * 長髮加長：模型的長髮大約到肩膀，把下巴以下的髮尾往下拉長到背部中段（世界座標）。
 * 越往下越往後收一點，免得穿進背部；原本就夠長的（例如女巫）不再拉。
 */
function lengthenHair(THREE, root, H, k = 3) {
  const chin = H.c.y - H.r.y * 0.55, back = new THREE.Vector3(-Math.sin(H.yaw), 0, -Math.cos(H.yaw));
  const hairs = hairMeshes(root);
  let cur = 0;
  for (const m of hairs) hairVerts(THREE, m, (v) => { cur = Math.max(cur, chin - v.y); });
  if (cur <= 0) return;
  k = Math.min(k, (H.r.y * LONG_HAIR) / cur);
  if (k <= 1.05) return;
  for (const m of hairs) hairVerts(THREE, m, (v) => {
    const d = chin - v.y;
    if (d <= 0) return;
    const extra = d * (k - 1);
    v.y -= extra;
    v.addScaledVector(back, extra * 0.22);
  });
}

/**
 * 波浪捲：眼睛以下的髮絲照高度往外、往內起伏（離頭的中軸線推出去或收回來），越往下越蓬（世界座標）。
 */
function waveHair(THREE, root, H) {
  const R = Math.max(H.r.x, H.r.z), top = H.c.y + H.r.y * 0.1;
  for (const m of hairMeshes(root)) hairVerts(THREE, m, (v) => {
    const d = (top - v.y) / H.r.y;
    if (d <= 0) return;
    const dx = v.x - H.c.x, dz = v.z - H.c.z, len = Math.hypot(dx, dz) || 1;
    const push = R * (0.13 * Math.sin(d * 4.2) * Math.min(1, d * 1.5) + 0.1 * Math.min(d, 1.6));
    v.x += (dx / len) * push; v.z += (dz / len) * push;
  });
}

/**
 * 三分頭：從皮膚網格取出頭頂、後腦與兩側（髮際線以上、臉以外）的三角形，往外推一點，
 * 做成一層貼著頭皮的極短髮，顏色是髮色混一點膚色（看得到頭皮）。跟皮膚綁同一副骨架。
 */
/**
 * maxY：只做這個高度以下（戴帽子時帽緣下面露出來的一圈頭髮：瀏海、鬢角、後腦），k：離頭皮多遠，
 * fringe：帽緣下的頭髮用原本的髮色（貼頭短髮混一點膚色，看起來像髮根）
 */
function buzzCut(THREE, H, sk, center, look, maxY = Infinity, k = 1.05, fringe = false) {
  const { skin } = sk, g = skin.geometry, pos = g.attributes.position, n = pos.count;
  const browTop = Math.max(H.sides[0].brow.max.y, H.sides[1].brow.max.y);
  const cs = Math.cos(H.yaw), sn = Math.sin(H.yaw), v = new THREE.Vector3(), keep = new Uint8Array(n);
  const R = Math.max(H.r.x, H.r.z), Ry = H.r.y;
  for (let i = 0; i < n; i++) {
    skin.getVertexPosition(i, v); skin.localToWorld(v);
    const dx = v.x - H.c.x, dz = v.z - H.c.z;
    const fz = (dz * cs - dx * sn) / R; // 臉朝前的方向
    const y = (v.y - H.c.y) / Ry;
    if (y > 1.3 || y < -0.9 || v.y > maxY) continue; // 頭以外（肩膀、身體）；帽子裡面
    // 帽緣下的頭髮：瀏海可以垂到眉毛上緣，鬢角往前、往下多一點，從正面也看得到
    const side = Math.abs(dx * cs + dz * sn) / R;
    if (v.y > browTop + Ry * (fringe ? 0.01 : 0.06)) keep[i] = 1; // 額頭以上
    else if (fz < 0.05 && y > -0.85) keep[i] = 1; // 後腦到頸背
    else if (fringe ? fz < 0.62 && y > -0.42 && side > 0.6 : fz < 0.4 && y > -0.2 && side > 0.68) keep[i] = 1; // 兩側（鬢角）
  }
  const idx = g.index, tri = [];
  const count = idx ? idx.count : n;
  for (let t = 0; t < count; t += 3) {
    const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
    if (keep[a] && keep[b] && keep[c]) tri.push(a, b, c);
  }
  if (!tri.length) return;
  const geo = g.clone();
  geo.setIndex(tri);
  const p2 = geo.attributes.position;
  for (let i = 0; i < n; i++) if (keep[i]) { v.fromBufferAttribute(p2, i).sub(center).multiplyScalar(k).add(center); p2.setXYZ(i, v.x, v.y, v.z); }
  const col = fringe ? new THREE.Color(look.hairColor) : new THREE.Color(look.hairColor).lerp(new THREE.Color(look.skin), 0.12);
  const m = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, flatShading: true }));
  m.name = fringe ? 'HatFringe' : 'Buzz'; m.frustumCulled = false;
  m.position.copy(skin.position); m.quaternion.copy(skin.quaternion); m.scale.copy(skin.scale);
  skin.parent.add(m);
  m.bind(skin.skeleton, skin.bindMatrix.clone());
}

/** 莫霍克：維京模型的頭髮連著鬍子，只留頭頂那一排（眉毛以上），壓低一點 */
function crestOnly(THREE, root, H) {
  const brow = Math.max(H.sides[0].brow.max.y, H.sides[1].brow.max.y), top = H.c.y + H.r.y;
  for (const m of hairMeshes(root)) {
    const up = [];
    hairVerts(THREE, m, (v, i) => { up[i] = v.y > brow; if (v.y > top) v.y = top + (v.y - top) * 0.62; });
    const g = m.geometry, idx = g.index, n = idx ? idx.count : g.attributes.position.count, tri = [];
    for (let t = 0; t < n; t += 3) {
      const q = [0, 1, 2].map((k) => (idx ? idx.getX(t + k) : t + k));
      if (q.every((i) => up[i])) tri.push(...q);
    }
    g.setIndex(tri);
  }
}

/**
 * 男生短髮：旁分 sidepart、碎瀏海 fringe、西瓜皮 bowl。照 Quaternius 頭髮的樣子，用一束束扁平、尾端收尖的髮束沿著頭皮鋪；
 * 西瓜皮是一整片齊邊的髮帽。座標同 parts（原點頭中心、+z 臉前方、單位是頭的半徑）；cut 以上的三角形不要（帽子裡面）。
 */
function boyHair(THREE, skin, parts, add, mat, kind, { eyeTop, eyeBot, cut }) {
  const V3 = THREE.Vector3, tris = [], g = skin.geometry, idx = g.index, n = idx ? idx.count : g.attributes.position.count;
  parts.updateMatrixWorld(true);
  const at = (i) => { const v = new V3(); skin.getVertexPosition(i, v); return parts.worldToLocal(skin.localToWorld(v)); };
  for (let t = 0; t < n; t += 3) {
    const q = [0, 1, 2].map((k) => at(idx ? idx.getX(t + k) : t + k));
    if (q.every((v) => v.y > -1.1 && v.length() < 1.9)) tris.push(q);
  }
  const ray = new THREE.Ray(), hit = new V3();
  /** 頭皮在方向 d（單位向量）離中心多遠 */
  const scalp = (d) => { let far = 0; ray.origin.set(0, 0, 0); ray.direction.copy(d); for (const q of tris) if (ray.intersectTriangle(q[0], q[1], q[2], false, hit)) far = Math.max(far, hit.length()); return far || 1; };
  /** 做成網格；戴帽子時沿帽緣的高度把三角形切開，只留下面（不會從帽子穿出來，也不會有縫） */
  const mesh = (pos, index) => {
    const geo = new THREE.BufferGeometry();
    if (cut === Infinity) { geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(index); } else {
      const out = [], P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      for (let i = 0; i < index.length; i += 3) {
        const tri = [P(index[i]), P(index[i + 1]), P(index[i + 2])], poly = [];
        tri.forEach((a, k) => {
          const b = tri[(k + 1) % 3];
          if (a[1] <= cut) poly.push(a);
          if (a[1] <= cut !== b[1] <= cut) { const t = (cut - a[1]) / (b[1] - a[1]); poly.push(a.map((v, e) => v + (b[e] - v) * t)); }
        });
        for (let k = 1; k + 1 < poly.length; k++) out.push(...poly[0], ...poly[k], ...poly[k + 1]);
      }
      if (!out.length) return;
      geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    }
    geo.computeVertexNormals();
    add(geo, mat, [0, 0, 0]);
  };
  /** 髮帽：從頭頂蓋到每個方位（a，0 是正面）的下緣高度 edge(a)，thick 多厚；下緣往內收一圈，看不到空心 */
  const cap = (edge, thick, lump = 0) => {
    const na = 60, nv = 9, pos = [], index = [], d = new V3();
    for (let i = 0; i <= na; i++) {
      const a = (i / na) * Math.PI * 2 - Math.PI, y1 = edge(a);
      let th = 1.2, r = 1;
      for (let k = 0; k < 4; k++) { d.set(Math.sin(a) * Math.sin(th), Math.cos(th), Math.cos(a) * Math.sin(th)); r = scalp(d) + thick; th = Math.acos(Math.max(-0.95, Math.min(0.95, y1 / r))); }
      for (let j = 0; j <= nv + 1; j++) {
        const v = Math.min(1, j / nv), t = Math.max(0.001, th * v);
        d.set(Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t));
        const rr = scalp(d) + (j > nv ? 0 : thick * (0.8 + 0.4 * Math.sin(v * 2.6)) + lump * (i % 2) * v);
        pos.push(d.x * rr, d.y * rr, d.z * rr);
      }
    }
    const w = nv + 2;
    for (let i = 0; i < na; i++) for (let j = 0; j <= nv; j++) { const p = i * w + j, q = p + w; index.push(p, p + 1, q, q, p + 1, q + 1); }
    mesh(pos, index);
  };
  /** 一束頭髮：沿著方向點 dirs 貼著頭皮走，寬 w、厚 th，離頭皮 lift，尾端收尖、微微翹起 flick */
  const lock = (dirs, w, lift, { th = 0.09, flick = 0.03 } = {}) => {
    const curve = new THREE.CatmullRomCurve3(dirs.map((q) => new V3(...q))), seg = 9, rad = 6, pts = [], pos = [], index = [];
    for (let i = 0; i <= seg; i++) { const t = i / seg, d = curve.getPoint(t).normalize(); pts.push(d.clone().multiplyScalar(scalp(d) + lift * (0.75 + 0.5 * Math.sin(Math.PI * t)) + flick * t * t)); }
    const T = new V3(), N = new V3(), B = new V3();
    for (let i = 0; i <= seg; i++) {
      const t = i / seg; T.subVectors(pts[Math.min(seg, i + 1)], pts[Math.max(0, i - 1)]).normalize(); N.copy(pts[i]).normalize(); B.crossVectors(T, N).normalize(); N.crossVectors(B, T).normalize();
      const k = Math.min(1, 0.45 + t * 2.2) * Math.sqrt(Math.max(0.0004, 1 - t ** 2.4));
      for (let j = 0; j < rad; j++) { const q = (j / rad) * Math.PI * 2, b = Math.cos(q) * w * k, m = Math.sin(q) * th * k; pos.push(pts[i].x + B.x * b + N.x * m, pts[i].y + B.y * b + N.y * m, pts[i].z + B.z * b + N.z * m); }
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const p = i * rad + j, q = i * rad + (j + 1) % rad; index.push(p, p + rad, q, q, p + rad, q + rad); }
    mesh(pos, index);
  };
  /** 依方位在正面、側面、後面三個高度之間平順過渡 */
  const ring = (f, s, b, aF = 0.75) => (a) => { const u = Math.abs(a), sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }; return u < 1.7 ? f + (s - f) * sm((u - aF) / 0.35) : s + (b - s) * sm((u - 1.7) / 0.7); };
  if (kind === 'curltop' || kind === 'mohawk') { cap(ring(0.66, eyeBot + 0.12, -0.55, 0.85), 0.03); return; }
  if (kind === 'bowl') { cap(ring(eyeTop + 0.2, eyeBot, -0.45, 0.8), cut < 2 ? 0.1 : 0.17, 0.022); return; }
  if (kind === 'fringe') {
    const edge = ring(eyeTop + 0.16, eyeBot + 0.02, -0.55);
    cap((a) => edge(a) + (Math.abs(a) < 1 ? 0.3 : 0.18), 0.07);
    const N = 26;
    for (const layer of [0, 1]) for (let i = 0; i < N; i++) {
      const a = ((i + layer * 0.5) / N) * Math.PI * 2 - Math.PI, j = ((i * 37 + layer * 11) % 7) / 7, a1 = a + 0.16 + j * 0.1;
      const y = edge(a1) + (layer ? 0.24 : 0) - 0.02 + j * 0.13, m = Math.sqrt(Math.max(0.1, 1 - y * y));
      lock([[Math.sin(a) * 0.2, 1, Math.cos(a) * 0.2 - 0.2], [Math.sin(a) * 0.75, 0.85, Math.cos(a) * 0.75 - 0.05], [Math.sin(a1) * m, y, Math.cos(a1) * m]], 0.17, 0.1 + layer * 0.06, { flick: 0.05 });
    }
    return;
  }
  // 旁分：分線在頭頂一側，頭髮多的那邊往對側梳過去、額前斜斜帶過，另一邊往下梳
  const px = 0.45;
  cap(ring(0.72, eyeBot + 0.14, -0.5, 0.95), 0.06);
  for (let i = 0; i < 9; i++) { // 往對側
    const z = 0.78 - i * 0.2, f = cut < Infinity ? 0 : Math.max(0, z); // f：額前蓬起來多少（戴帽子時壓平）
    lock([[px, 1, z * 0.9], [-0.15, 1 - f * 0.12, z + f * 0.25], [-0.8, 0.72 - f * 0.12, z * 0.95 + f * 0.1], [-1.02, 0.1 - (i % 3) * 0.08 + f * 0.3, z * 0.75 - 0.08]], 0.21, 0.15 + f * 0.2, { th: 0.11, flick: 0.06 });
  }
  for (let i = 0; i < 7; i++) { const z = 0.66 - i * 0.24; lock([[px - 0.03, 1, z * 0.9], [0.8, 0.78, z], [1, 0.02 - (i % 2) * 0.1, z * 0.75 - 0.06]], 0.19, 0.09); } // 短的那邊
  for (let i = 0; i < 9; i++) { const x = -0.9 + i * 0.225; lock([[x * 0.5, 1, -0.4], [x * 0.9, 0.55, -0.95], [x * 0.85, -0.5 - (i % 2) * 0.08, -0.95]], 0.19, 0.1); } // 後腦
}

/**
 * @param look normalizeLook 的結果
 * @param hat 'full'：整個包住頭的頭盔，不做頭髮與臉部細節，原本的頭髮也藏起來。
 *   true：服裝有帽子或頭盔：帽子裡面的頭髮拿掉（不會穿出貼頭的安全帽），髮髻移到後頸
 * @param plan looks.js 的 hairPlan；donor 是借頭髮的模型（已載入的場景），沒有就是 null
 */
export function dressHead(THREE, root, bones, look, hat = false, plan = { own: true, donor: null, extra: null }, donor = null) {
  // 整個包住頭的頭盔：只藏頭髮（騎士模型沒有臉部材質，要在量頭之前處理）
  if (hat === 'full') { hideHair(root); return; }
  const head = bones.Head;
  if (!head) return;
  const H = measureHead(THREE, root, head);
  if (!H) return;
  paintFace(THREE, H, look);
  shaveModel(THREE, root, H);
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

  // ---- 頭髮：模型自己的頭髮合用就留著，不然藏起來改借別的模型的頭髮
  if (!plan.own) hideHair(root);
  const sk = skinOf(root, head), center = sk && headCenterGeo(THREE, sk.skin, sk.hi);
  if (donor) borrowHair(THREE, root, donor, look.hairColor);
  // 戴帽子：帽子裡的頭髮拿掉；帽緣壓得低（巫師帽、牛仔帽）時短髮幾乎整片被切掉，看起來像光頭，
  // 所以在帽緣下面沿著頭皮補一圈頭髮（瀏海、鬢角、後腦）
  let hatTop = null;
  if (hat) {
    const top = (hatTop = trimUnderHat(THREE, root, H));
    if (look.hair !== 'bald' && sk && center) buzzCut(THREE, H, sk, center, look, top, 1.08, true);
  }
  if (look.hair === 'long') lengthenHair(THREE, root, H);
  if (plan.extra === 'waves') { lengthenHair(THREE, root, H, 1.6); waveHair(THREE, root, H); }
  // 三分頭的貼頭短髮；捲髮也先鋪一層，上面再加一顆顆小捲
  if (plan.extra === 'mohawk') crestOnly(THREE, root, H);
  if (['buzz', 'curls'].includes(plan.extra) && sk && center) buzzCut(THREE, H, sk, center, look);
  const hair = mat(look.hairColor), tie = mat(new THREE.Color(look.hairColor).multiplyScalar(0.7));
  const S = () => new THREE.SphereGeometry(1, 12, 9);
  const knot = (p, k, ring) => { // 髮髻：一顆圓球，根部一圈髮圈
    add(S(), hair, p, [k, k * 0.92, k]);
    add(new THREE.TorusGeometry(1, 0.22, 6, 14), tie, ring.p, [k * 0.62, k * 0.62, k * 0.62], ring.r);
  };
  // 配件的帽子（棒球帽、毛帽）：髮髻和戴服裝帽子一樣移到後頸
  const accs = accessoriesOf(look), capHat = accs.some((a) => a.kind === 'cap' || a.kind === 'beanie');
  if (capHat) hat = hat || 'acc';
  if (plan.extra === 'bun') {
    if (hat) knot([0, -0.3, -1.2], 0.42, { p: [0, -0.26, -0.92], r: [0, 0, 0] }); // 戴帽子：髮髻移到後頸
    else knot([0, 1.18, -0.55], 0.48, { p: [0, 0.92, -0.42], r: [Math.PI / 2 + 0.6, 0, 0] });
  }
  if (plan.extra === 'buns') for (const sx of [1, -1]) { // 雙髮髻：頭頂兩側各一顆
    if (hat) knot([sx * 0.62, -0.32, -1.05], 0.34, { p: [sx * 0.5, -0.26, -0.82], r: [0, sx * 0.5, 0] });
    else knot([sx * 0.82, 0.95, -0.25], 0.4, { p: [sx * 0.66, 0.74, -0.2], r: [Math.PI / 2, 0, -sx * 0.7] });
  }
  // ---- 雙馬尾、辮子（局部座標的曲線；頭髮跟著頭骨頭動）
  const V = (q) => new THREE.Vector3(...q);
  // 馬尾：沿曲線的管子，根部粗、中段蓬、尾端收細，根部一圈髮圈、尾端一小撮
  const tail = (pts, r0, r1) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(V)), segs = 24, rad = 9;
    const g = new THREE.TubeGeometry(curve, segs, 1, rad, false), pos = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, r = r0 + (r1 - r0) * t * t + r0 * 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.25));
      curve.getPointAt(t, c);
      for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c); pos.setXYZ(k, v.x, v.y, v.z); }
    }
    g.computeVertexNormals();
    add(g, hair, [0, 0, 0]);
    add(S(), hair, pts.at(-1), [r1, r1, r1]); // 封住尾端
    const t0 = curve.getTangentAt(0.03), ring = add(new THREE.TorusGeometry(1, 0.3, 6, 14), tie, curve.getPointAt(0.03).toArray(), [r0 * 1.05, r0 * 1.05, r0 * 1.05]);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), t0);
  };
  // 麻花辮：沿曲線一節一節的橢圓球，左右交錯斜放，尾端髮圈加一小撮散開的髮尾
  const braid = (pts, w) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(V)), n = Math.max(6, Math.round(curve.getLength() / (w * 1.25)));
    const up = new THREE.Vector3(0, 1, 0), geo = new THREE.SphereGeometry(1, 10, 7);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, k = w * (1 - 0.35 * t), m = new THREE.Mesh(geo, i % 2 ? hair : mat(new THREE.Color(look.hairColor).multiplyScalar(0.86)));
      m.position.copy(curve.getPointAt(t)); m.quaternion.setFromUnitVectors(up, curve.getTangentAt(t)); m.rotateZ(i % 2 ? 0.55 : -0.55);
      m.scale.set(k * 0.95, k * 1.45, k * 0.8); m.castShadow = true; m.frustumCulled = false; parts.add(m);
    }
    const end = curve.getPointAt(1).toArray(), dir = curve.getTangentAt(1);
    const ring = add(new THREE.TorusGeometry(1, 0.3, 6, 14), tie, end, [w * 0.55, w * 0.55, w * 0.55]);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const tuft = add(new THREE.ConeGeometry(1, 1, 8), hair, [end[0] + dir.x * w * 0.7, end[1] + dir.y * w * 0.7, end[2] + dir.z * w * 0.7], [w * 0.7, w * 1.5, w * 0.7]);
    tuft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().negate());
  };
  if (plan.extra === 'twintails') for (const sx of [1, -1]) { // 雙馬尾：頭頂兩側綁起，往外再往下垂到肩膀
    const y0 = hat ? 0.1 : 0.55;
    tail([[sx * 0.82, y0, -0.4], [sx * 1.25, y0 - 0.35, -0.55], [sx * 1.42, -0.7, -0.68], [sx * 1.32, -1.55, -0.75]], 0.3, 0.09);
  }
  if (plan.extra === 'braid') braid([[0, -0.1, -1.0], [0, -0.7, -1.12], [0, -1.6, -1.05], [0, -2.5, -1.0]], 0.24); // 辮子：後腦一條垂到背部
  if (plan.extra === 'braids') for (const sx of [1, -1]) braid([[sx * 0.82, -0.25, -0.55], [sx * 1.0, -0.85, -0.55], [sx * 1.05, -1.6, -0.45], [sx * 1.0, -2.2, -0.35]], 0.19); // 雙辮子：耳後兩側垂到肩前
  // 帽子：帽緣在眉毛上方，帽緣以上的頭髮剪掉（不會穿出帽子），帽身半徑照帽緣下面那一圈頭髮（局部座標）
  const hatBase = eyeTop + 0.4;
  let hatR = 1;
  if (capHat) {
    root.updateMatrixWorld(true); parts.updateMatrixWorld(true);
    const inv = parts.matrixWorld.clone().invert();
    for (const m of hairMeshes(root)) {
      const above = [];
      hairVerts(THREE, m, (w, i) => {
        const l = w.clone().applyMatrix4(inv);
        above[i] = l.y > hatBase;
        if (l.y > hatBase - 0.25 && l.y <= hatBase + 0.05) hatR = Math.max(hatR, Math.hypot(l.x, l.z));
      });
      const g = m.geometry, idx = g.index, n = idx ? idx.count : g.attributes.position.count, tri = [];
      for (let t = 0; t < n; t += 3) {
        const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
        if (!(above[a] && above[b] && above[c])) tri.push(a, b, c);
      }
      g.setIndex(tri);
    }
    hatR = Math.min(Math.max(hatR, 1.1), 1.25); // 至少比頭皮（三分頭、捲髮的貼頭短髮）大一圈
  }
  // ---- 男生短髮（旁分、碎瀏海、西瓜皮）；戴帽子時只留帽緣以下的
  if (['sidepart', 'fringe', 'bowl', 'curltop', 'mohawk'].includes(plan.extra) && sk && look.outfit !== 'soldier') { // 軍盔連耳朵都蓋住，只留後頸的頭髮
    const shaved = ['curltop', 'mohawk'].includes(plan.extra); // 兩側推短：透出一點膚色
    const brim = hatTop !== null ? (hatTop - H.c.y) / Ry + 0.14 : Infinity; // 服裝帽子的帽緣（量的是最低點，往上接到帽身）
    boyHair(THREE, sk.skin, parts, add, shaved ? mat(new THREE.Color(look.hairColor).lerp(new THREE.Color(look.skin), 0.15), { roughness: 0.95 }) : hair, plan.extra, { eyeTop, eyeBot, cut: capHat ? hatBase : brim });
    if (capHat && !shaved) hatR = 1.25;
  }
  // ---- 捲髮：頭頂、兩側、後腦一顆顆低多邊形的小捲（球面上平均分布的點）；戴帽子時帽子裡的不做
  if (plan.extra === 'curls' || plan.extra === 'curltop') {
    const topOnly = plan.extra === 'curltop'; // 捲瀏海：兩側推短，只有頭頂到額頭是捲的
    const curlMat = [mat(look.hairColor, { roughness: 0.95 }), mat(new THREE.Color(look.hairColor).multiplyScalar(0.82), { roughness: 0.95 })];
    const geo = new THREE.IcosahedronGeometry(1, 1), cut = capHat ? hatBase : hat ? eyeTop + 0.3 : Infinity, N = 90;
    for (let i = 0; i < N; i++) {
      const y = 1 - (2 * (i + 0.5)) / N, rr = Math.sqrt(1 - y * y), t = i * 2.399963;
      const x = Math.cos(t) * rr, z = Math.sin(t) * rr;
      // 臉的前面只留額頭以上；兩側到耳朵上方；後腦到頸背
      const ok = topOnly ? y > (z > 0.35 ? eyeTop + 0.32 : 0.62) : z > 0.35 ? y > eyeTop + 0.28 : z > -0.2 ? y > -0.15 : y > -0.7;
      if (!ok || y * 1.08 > cut) continue;
      const k = 0.24 + ((i * 37) % 7) * 0.012;
      add(geo, curlMat[i % 2], [x * 1.08, y * 1.08 + 0.04, z * 1.08 - 0.03], [k, k, k], [i, i * 2, 0]);
    }
  }
  if (look.beard !== 'none' && sk) growBeard(THREE, sk.skin, parts, add, mat, look, { mouth: eyeBot - 0.3, ear: eyeBot + 0.05 });
  // ---- 頭上的配件：眼鏡、墨鏡、耳機、帽子（looks.js 的 accessoriesOf，可以同時戴好幾個）
  for (const acc of accs) {
    if (acc.where !== 'head') continue;
    const frame = mat(acc.color, { roughness: 0.4, metalness: 0.2 });
    const eyeY = (eyeTop + eyeBot) / 2, z = front + 0.1, lr = Math.max(0.2, (eyeTop - eyeBot) * 0.9);
    if (acc.kind === 'snorkel') {
      // 蛙鏡：一片大鏡片蓋住兩眼（淡藍半透明）、深色粗框，頭帶繞過後腦；呼吸管從嘴邊沿著左臉頰往上伸到頭頂上
      parts.updateMatrixWorld(true);
      const ly = (wy) => (wy - H.c.y) / Ry;
      const eyes = H.sides.map((sd) => {
        const l = parts.worldToLocal(sd.eye.getCenter(new THREE.Vector3()));
        return { x: l.x, z: l.z, y: (ly(sd.brow.max.y) - 0.13 + ly(sd.eye.min.y) - 0.08) / 2, h: (ly(sd.brow.max.y) - ly(sd.eye.min.y)) / 2 };
      });
      const mid = (eyes[0].x + eyes[1].x) / 2, my = (eyes[0].y + eyes[1].y) / 2, span = Math.abs(eyes[1].x - eyes[0].x);
      const gz = Math.max(eyes[0].z, eyes[1].z) + 0.08, w = span / 2 + Math.max(0.2, eyes[0].h), h = Math.max(0.22, eyes[0].h * 1.2);
      const dark = mat('#2b2d42', { roughness: 0.5 });
      // 鏡框：鏡片四周一圈（中間是空的，看得到眼睛），鏡片淡藍半透明
      const b = 0.07;
      for (const [px, py, sx, sy] of [[mid, my + h + b / 2, w * 2 + b * 2, b], [mid, my - h - b / 2, w * 2 + b * 2, b], [mid - w - b / 2, my, b, h * 2], [mid + w + b / 2, my, b, h * 2]]) add(new THREE.BoxGeometry(1, 1, 1), dark, [px, py, gz], [sx, sy, 0.1]);
      const glass = mat('#bfe6ff', { roughness: 0.05, metalness: 0.1 });
      glass.transparent = true; glass.opacity = 0.3; glass.depthWrite = false;
      add(new THREE.BoxGeometry(1, 1, 1), glass, [mid, my, gz + 0.02], [w * 2, h * 2, 0.02]);
      add(new THREE.TorusGeometry(1.06, 0.06, 6, 28), dark, [0, my, -0.08], [1, 1, 1.1], [Math.PI / 2, 0, 0]); // 頭帶
      const tubeM = mat(acc.color, { roughness: 0.45 });
      const seg = (a2, b2, r = 0.07) => {
        const A = new THREE.Vector3(...a2), B = new THREE.Vector3(...b2), d = B.clone().sub(A);
        const o = add(new THREE.CylinderGeometry(r, r, 1, 10), tubeM, A.clone().add(B).multiplyScalar(0.5).toArray(), [1, d.length(), 1]);
        if (o) o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      };
      const pts = [[0.15, -0.62, front + 0.05], [0.55, -0.7, front - 0.15], [1.08, -0.45, 0.2], [1.12, 0.4, 0], [1.1, 1.55, -0.05]];
      for (let i = 0; i < pts.length - 1; i++) seg(pts[i], pts[i + 1]);
      add(new THREE.BoxGeometry(1, 1, 1), dark, [0.08, -0.62, front + 0.08], [0.22, 0.1, 0.08]); // 咬嘴
      continue;
    }
    if (acc.kind === 'glasses' || acc.kind === 'sunglasses') {
      // 依兩眼各自的位置做鏡框：上緣在眉毛下方、下緣在眼睛下方一點（不壓到眼睛），寬度不超過兩眼距離的一半
      // （臉窄的鏡片就小）；兩邊各自對準自己的眼睛，鏡框順著兩眼連線的角度（不會一邊高一邊低），鏡片微微順著臉的弧度轉。
      // 眼睛的網格上半截常被量成眉毛的一部分，所以上緣以眉毛頂端往下算
      parts.updateMatrixWorld(true);
      const ly = (wy) => (wy - H.c.y) / Ry;
      const eyes = H.sides.map((sd) => {
        const l = parts.worldToLocal(sd.eye.getCenter(new THREE.Vector3()));
        const top = ly(sd.brow.max.y) - 0.13, bot = ly(sd.eye.min.y) - 0.08;
        return { x: l.x, z: l.z, y: (top + bot) / 2, h: (top - bot) / 2 };
      }).sort((a, b) => a.x - b.x);
      const span = eyes[1].x - eyes[0].x, mid = (eyes[0].x + eyes[1].x) / 2, midY = (eyes[0].y + eyes[1].y) / 2;
      const roll = Math.atan2(eyes[1].y - eyes[0].y, span);
      const rx = Math.min(Math.max(0.2, Math.max(eyes[0].h, eyes[1].h) * 1.05), span * 0.46);
      const ry = Math.min(Math.max(0.16, eyes[0].h, eyes[1].h), rx * 1.1);
      const gz = Math.max(eyes[0].z, eyes[1].z) + 0.1, tube = 0.045 / rx;
      for (const e of eyes) {
        const sx = Math.sign(e.x - mid) || 1, turn = sx * 0.16;
        if (acc.kind === 'sunglasses') add(new THREE.CylinderGeometry(1, 1, 1, 18), mat('#141418', { roughness: 0.15, metalness: 0.5 }), [e.x, e.y, gz - 0.01], [rx * 0.97, 0.03, ry * 0.97], [Math.PI / 2, turn, roll, 'YZX']);
        add(new THREE.TorusGeometry(1, tube, 6, 22), frame, [e.x, e.y, gz], [rx, ry, rx], [0, turn, roll, 'YXZ']);
        // 鏡腳：從鏡框外側往後到耳朵
        const x0 = e.x + sx * rx * 1.02, z0 = gz - Math.abs(Math.sin(turn)) * rx, x1 = sx * Math.max(1.08, Math.abs(x0) + 0.04), z1 = -0.02;
        const len = Math.hypot(x1 - x0, z1 - z0);
        add(new THREE.BoxGeometry(1, 1, 1), frame, [(x0 + x1) / 2, e.y + sx * rx * Math.sin(roll) + 0.02, (z0 + z1) / 2], [0.06, 0.07, len], [0, Math.atan2(x1 - x0, z1 - z0), 0]);
      }
      add(new THREE.BoxGeometry(1, 1, 1), frame, [mid, midY + ry * 0.25, gz + 0.01], [Math.max(0.05, span - rx * 1.9), 0.06, 0.05], [0, 0, roll]); // 鼻樑
    } else if (acc.kind === 'headphones') {
      const band = mat('#2b2730', { roughness: 0.5 });
      // 頭帶：繞過頭頂的半圈，左右接耳罩
      add(new THREE.TorusGeometry(1.14, 0.09, 6, 24, Math.PI), band, [0, -0.1, -0.05], [1, 1.32, 1.2]);
      for (const sx of [1, -1]) {
        add(new THREE.CylinderGeometry(1, 1, 1, 16), frame, [sx * 1.12, -0.1, -0.05], [0.32, 0.22, 0.36], [0, 0, Math.PI / 2]);
        add(new THREE.CylinderGeometry(1, 1, 1, 16), band, [sx * 1.24, -0.1, -0.05], [0.24, 0.06, 0.28], [0, 0, Math.PI / 2]);
      }
    } else if (acc.kind === 'earmuffs') {
      // 耳罩：細細的頭帶繞過頭頂，兩邊耳朵各一團毛茸茸的毛球
      add(new THREE.TorusGeometry(1.12, 0.06, 6, 24, Math.PI), frame, [0, -0.1, -0.05], [1, 1.3, 1.2]);
      for (const sx of [1, -1]) add(new THREE.IcosahedronGeometry(1, 1), mat(acc.color, { roughness: 1 }), [sx * 1.12, -0.12, -0.05], [0.3, 0.36, 0.38]);
    } else if (acc.kind === 'cap' || acc.kind === 'beanie') {
      // 半球帽身從眉毛上方蓋到頭髮最高點；棒球帽多一片往前的帽簷，毛帽多一圈反摺和毛球
      const cloth = mat(acc.color, { roughness: acc.kind === 'beanie' ? 0.95 : 0.7 });
      const base = hatBase - (acc.kind === 'beanie' ? 0.06 : 0), r = hatR * 1.05, h = Math.max(0.5, 1 - base) * (acc.kind === 'beanie' ? 1.3 : 1.18);
      add(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cloth, [0, base, -0.04], [r, h, r * 1.02]);
      if (acc.kind === 'cap') {
        add(new THREE.CylinderGeometry(1, 1, 1, 18, 1, false, -Math.PI / 2, Math.PI), cloth, [0, base + 0.02, 0.02], [r * 0.9, 0.06, r * 1.5], [-0.06, 0, 0]);
        add(new THREE.SphereGeometry(1, 8, 6), mat(new THREE.Color(acc.color).multiplyScalar(0.8)), [0, base + h * 0.99, -0.04], [0.1, 0.05, 0.1]);
      } else {
        add(new THREE.TorusGeometry(1, 0.08, 8, 24), mat(new THREE.Color(acc.color).multiplyScalar(0.82), { roughness: 0.95 }), [0, base + 0.05, -0.04], [r * 0.99, r * 1.01, 1.6], [Math.PI / 2, 0, 0]);
        add(new THREE.IcosahedronGeometry(1, 1), mat('#f2eee6', { roughness: 1 }), [0, base + h + 0.12, -0.04], [0.26, 0.26, 0.26]);
      }
    } else if (acc.kind === 'crown') {
      // 皇冠：戴在頭髮最高處（局部座標，量頭頂附近頭髮的高度），金色環帶加一圈尖角，尖端和正面各鑲一顆寶石
      root.updateMatrixWorld(true); parts.updateMatrixWorld(true);
      const inv = parts.matrixWorld.clone().invert();
      let top = 1;
      for (const m of hairMeshes(root)) hairVerts(THREE, m, (w) => { const l = w.clone().applyMatrix4(inv); if (Math.hypot(l.x, l.z + 0.1) < 0.5) top = Math.max(top, l.y); });
      const gold = mat(acc.color, { roughness: 0.28, metalness: 0.85, side: THREE.DoubleSide }), gem = mat('#d23a4a', { roughness: 0.2, metalness: 0.2 });
      const r = 0.6, y = Math.min(top, 1.5) - 0.1, z0 = -0.1;
      add(new THREE.CylinderGeometry(1, 1.06, 1, 24, 1, true), gold, [0, y + 0.12, z0], [r, 0.24, r]);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        add(new THREE.ConeGeometry(1, 1, 4), gold, [Math.sin(a) * r * 1.02, y + 0.38, z0 + Math.cos(a) * r * 1.02], [0.13, 0.3, 0.06], [0, a, 0]);
        add(new THREE.SphereGeometry(1, 8, 6), gold, [Math.sin(a) * r * 1.02, y + 0.55, z0 + Math.cos(a) * r * 1.02], [0.06, 0.06, 0.06]);
      }
      add(new THREE.SphereGeometry(1, 10, 8), gem, [0, y + 0.13, z0 + r * 1.06], [0.1, 0.1, 0.06]);
    }
  }
  head.attach(parts);
}

/** 牛仔模型自帶一撇八字鬍（和帽子同一種材質）：帽子材質裡低於眼睛上緣、在臉前面的三角形拿掉，鬍子一律由外觀的 beard 決定 */
function shaveModel(THREE, root, H) {
  const eyeY = Math.max(H.sides[0].eye.max.y, H.sides[1].eye.max.y), v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || !/^Hat/.test(o.material?.name ?? '')) return;
    const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count, keep = [];
    for (let t = 0; t + 2 < n; t += 3) {
      const ids = [0, 1, 2].map((k) => (g.index ? g.index.getX(t + k) : t + k));
      const low = ids.every((i) => { o.getVertexPosition(i, v); o.localToWorld(v); return v.y < eyeY && v.y > H.c.y - H.r.y * 1.1 && Math.abs(v.x - H.c.x) < H.r.x * 0.7 && v.z > H.c.z; });
      if (!low) keep.push(...ids);
    }
    if (keep.length < n) { o.geometry = g.clone(); o.geometry.setIndex(keep); }
  });
}

/**
 * 鬍子（looks.js 的 BEARDS）：從外面往頭的中心軸打光線，量出臉的表面，鬍子沿著表面長出一層（邊緣貼著臉、中間鼓起來）。
 * 局部座標同 parts：原點在頭中心、+z 朝臉前方；mouth 嘴巴高度、ear 鬢角的高度。
 */
function growBeard(THREE, skin, parts, add, mat, look, { mouth, ear }) {
  parts.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), V3 = THREE.Vector3;
  /** 角度 a（0 是正面）、高度 y 的臉部表面離中心軸多遠；沒打到回 null */
  const surf = (a, y) => {
    const from = parts.localToWorld(new V3(Math.sin(a) * 2.2, y, Math.cos(a) * 2.2)), to = parts.localToWorld(new V3(0, y, 0));
    ray.set(from, to.clone().sub(from).normalize()); ray.far = from.distanceTo(to);
    const h = ray.intersectObject(skin, false)[0];
    if (!h) return null;
    const p = parts.worldToLocal(h.point.clone());
    return Math.hypot(p.x, p.z);
  };
  /** 下巴的底：往下找到表面突然縮進去（變成脖子）的高度 */
  const chinAt = (a) => { const r0 = surf(a, mouth) ?? 0.9; let y = mouth; while (y > mouth - 1.1) { const r = surf(a, y - 0.04); if (r === null || r < r0 * 0.72) break; y -= 0.04; } return y; };
  const kind = look.beard, hair = new THREE.Color(look.hairColor);
  const m = kind === 'stubble' ? mat(hair.lerp(new THREE.Color(look.skin), 0.45), { roughness: 1 }) : mat(hair, { roughness: 0.95 });
  m.side = THREE.DoubleSide;
  /** 一片貼著臉的鬍子：左右 ±wide 弧度，top(u) 上緣高度（u 0 正面～1 最旁邊），thick 中間鼓起多少，drop 下巴往下多長 */
  const patch = (wide, top, thick, drop = 0) => {
    const nx = 20, ny = 8, pos = [], idx = [];
    for (let i = 0; i <= nx; i++) {
      const w = (i / nx) * 2 - 1, a = w * wide, y1 = top(Math.abs(w)), chin = Math.min(chinAt(a), y1 - 0.05), y0 = chin - drop * Math.cos(w * Math.PI / 2) ** 1.5;
      let last = 0.85;
      for (let j = 0; j <= ny; j++) {
        const v = j / ny, y = y1 + (y0 - y1) * v, low = Math.max(0, (chin - y) / Math.max(0.01, drop)); // low：垂到下巴以下多少
        const r = surf(a, Math.max(y, chin + 0.02)) ?? last; last = r;
        const puff = thick * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.92)) ** 0.5 * Math.min(1, (1 - Math.abs(w)) * 5);
        // 最下面一排收到下巴底下，看不到開口
        const rr = j === ny ? r * 0.72 : r + 0.012 + puff;
        pos.push(Math.sin(a) * rr * (1 - 0.45 * low), j === ny ? y - thick * 0.6 : y, Math.cos(a) * rr);
      }
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const p = i * (ny + 1) + j, q = p + ny + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(g, m, [0, 0, 0]);
  };
  /** 嘴唇上面的鬍子：左右各一撇，中間粗、尾端細，尾端垂下 sag */
  const stache = (wide, r0, sag) => {
    for (const sx of [1, -1]) {
      const pts = [0.02, 0.35, 0.7, 1].map((u) => { const a = sx * u * wide, y = mouth + 0.13 - sag * Math.sin(u * 2.6); return new V3(Math.sin(a) * ((surf(a, y) ?? 0.95) + 0.02), y, Math.cos(a) * ((surf(a, y) ?? 0.95) + 0.02)); });
      const curve = new THREE.CatmullRomCurve3(pts), seg = 10, rad = 7, g = new THREE.TubeGeometry(curve, seg, 1, rad, false), p = g.attributes.position, c = new V3(), v = new V3();
      for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, c); const k = r0 * (1 - (i / seg) ** 1.6 * 0.85); for (let j = 0; j <= rad; j++) { const n = i * (rad + 1) + j; v.fromBufferAttribute(p, n).sub(c).multiplyScalar(k).add(c); p.setXYZ(n, v.x, v.y, v.z); } }
      g.computeVertexNormals(); add(g, m, [0, 0, 0]);
    }
  };
  // 上緣：正面在嘴巴下面，越往旁邊越高，接到鬢角
  const jaw = (u) => mouth - 0.1 + (ear - mouth + 0.1) * Math.max(0, (u - 0.18) / 0.82) ** 0.8;
  if (kind === 'mustache') stache(0.56, 0.11, 0.08);
  else if (kind === 'goatee') { stache(0.4, 0.075, 0.07); patch(0.36, () => mouth - 0.12, 0.08, 0.3); }
  else if (kind === 'stubble') patch(1.45, (u) => Math.max(jaw(u), mouth + 0.16 - u * 0.5), 0.012);
  else { stache(0.5, 0.11, 0.09); patch(1.4, jaw, kind === 'long' ? 0.12 : 0.1, kind === 'long' ? 1.15 : 0.08); }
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

/** 網格分成幾塊：每個頂點屬於哪一塊（三角形相連、或位置相同的頂點算同一塊） */
function pieces(g) {
  const pos = g.attributes.position, idx = g.index, n = pos.count, up = Array.from({ length: n }, (_, i) => i), seen = new Map();
  const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((a) => pos.getComponent(i, a).toPrecision(5)).join(); if (seen.has(k)) up[root(i)] = root(seen.get(k)); else seen.set(k, i); }
  const m = idx ? idx.count : n;
  for (let t = 0; t + 2 < m; t += 3) { const [a, b, c] = [0, 1, 2].map((e) => root(idx ? idx.getX(t + e) : t + e)); up[a] = b; up[root(b)] = root(c); }
  return up.map((_, i) => root(i));
}

/** 臉：Face 材質改用頂點顏色（眼睛＝瞳色、眉毛＝髮色），眉毛依性別加粗或變細 */
function paintFace(THREE, H, look) {
  const m = H.face;
  m.geometry = m.geometry.clone();
  const g = m.geometry, pos = g.attributes.position, n = pos.count;
  const col = new Float32Array(n * 3), eye = new THREE.Color(look.eyes), brow = new THREE.Color(look.hairColor).multiplyScalar(0.75);
  for (let i = 0; i < n; i++) eye.toArray(col, i * 3);
  const part = pieces(g);
  const thick = look.gender === 'female' ? 0.6 : 1.35, wide = look.gender === 'female' ? 1.05 : 1.1;
  for (const s of H.sides) {
    // 眉毛的頂點在幾何座標裡（模型是 Z 軸朝上匯出的），先找出幾何座標哪一軸對應畫面的上下、左右
    const ids = s.browIdx;
    if (ids.length < 3) continue;
    const ax = axisOf(pos, ids, s.browWorld, 'y'), aw = axisOf(pos, ids, s.browWorld, 'x');
    const mid = [0, 1, 2].map((k) => ids.reduce((t, i) => t + pos.getComponent(i, k), 0) / ids.length);
    // 高度的分界有時落在眼睛中間：和眼睛下半部連在一起的頂點還是眼睛，不染髮色
    const eyes = new Set(s.eyeIdx.map((i) => part[i])), isBrow = ids.some((i) => !eyes.has(part[i])) ? (i) => !eyes.has(part[i]) : () => true;
    for (const i of ids) {
      if (isBrow(i)) brow.toArray(col, i * 3);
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
