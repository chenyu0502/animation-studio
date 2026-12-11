// 程式產生的低多邊形道具（沒有授權可用的現成模型）：氣球、禮物、雨傘、風箏、吉他、滑板、泰迪熊、貝殼。
// 每個道具做成一個 THREE.Group：原點在底部中央、+y 朝上、正面朝 +z（鏡頭），大小隨意（props3d 會把最長邊縮放到 2D 圖的高度）。
// anim3d（three3d.js）和 3D 電影風、真實 3D（render3d.js）共用

/** 這些道具的預設顏色（劇本的 color 會換掉主色） */
export const TOY_COLORS = { balloon: '#e0473c', gift: '#e0473c', umbrella: '#3b6fd4', kite: '#e0473c', guitar: '#c8843a', skateboard: '#3b8fe0', teddy: '#b07a4a', shell: '#f3cdb4' };

export function makeToy3d(THREE, kind, color) {
  const col = color ?? TOY_COLORS[kind];
  const mats = new Map();
  const M = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, flatShading: true, ...o })); return mats.get(k); };
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  const BUILD = {
    balloon() {
      // 線從手（原點）往上，打結的地方接著橢圓的氣球
      add(new THREE.CylinderGeometry(0.004, 0.004, 1.2, 4), M('#5a5a5a'), 0, 0.6, 0);
      add(new THREE.ConeGeometry(0.03, 0.05, 8), M(col, { roughness: 0.3 }), 0, 1.215, 0);
      const b = add(new THREE.SphereGeometry(1, 24, 16), M(col, { roughness: 0.25, flatShading: false }), 0, 1.44, 0);
      b.scale.set(0.19, 0.23, 0.19);
      // 亮點
      const h = add(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }), -0.07, 1.52, 0.15);
      h.scale.set(0.03, 0.05, 0.02);
    },
    gift() {
      const W = 1, Hh = 0.8, D = 0.8, rib = M('#f2c230');
      add(new THREE.BoxGeometry(W, Hh, D), M(col), 0, Hh / 2, 0);
      add(new THREE.BoxGeometry(W * 1.04, Hh * 0.22, D * 1.04), M(col), 0, Hh - Hh * 0.11, 0); // 蓋子
      add(new THREE.BoxGeometry(0.16, Hh * 1.02, D * 1.06), rib, 0, Hh / 2, 0);
      add(new THREE.BoxGeometry(W * 1.06, Hh * 1.02, 0.16), rib, 0, Hh / 2, 0);
      for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.13, 0.045, 6, 14), rib, s * 0.13, Hh + 0.1, 0, 0, 0, s * 0.5);
      add(new THREE.SphereGeometry(0.06, 8, 6), rib, 0, Hh + 0.04, 0);
      g.rotation.y = 0.55;
    },
    umbrella() {
      // 傘柄、八片傘面（主色與白色交錯）、頂端小球
      add(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), M('#4a4a4a'), 0, 0.5, 0);
      for (let i = 0; i < 8; i++) {
        const geo = new THREE.ConeGeometry(0.5, 0.32, 3, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4);
        add(geo, M(i % 2 ? '#f7f5ee' : col, { side: THREE.DoubleSide }), 0, 0.66 + 0.16, 0);
      }
      add(new THREE.SphereGeometry(0.025, 8, 6), M('#4a4a4a'), 0, 1.0, 0);
      g.rotation.x = 0.18;
    },
    kite() {
      // 菱形風箏（四片顏色）、十字骨架、尾巴上三個蝴蝶結；原點在尾巴末端
      const T = [0, 1], R = [0.27, 0.72], B = [0, 0.32], L = [-0.27, 0.72], C = [0, 0.72];
      const cols = [col, '#f2c230', '#3b8fe0', '#4fa35a'];
      [[T, R], [R, B], [B, L], [L, T]].forEach(([p, q], i) => {
        const s = new THREE.Shape([new THREE.Vector2(...C), new THREE.Vector2(...p), new THREE.Vector2(...q)]);
        add(new THREE.ShapeGeometry(s), M(cols[i], { side: THREE.DoubleSide }));
      });
      add(new THREE.CylinderGeometry(0.006, 0.006, 0.68, 4), M('#6b4226'), 0, 0.66, 0.005);
      add(new THREE.CylinderGeometry(0.006, 0.006, 0.54, 4), M('#6b4226'), 0, 0.72, 0.005, 0, 0, Math.PI / 2);
      const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push(new THREE.Vector3(Math.sin(u * 6) * 0.05, 0.32 - u * 0.3, 0)); }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.004, 4), M('#5a5a5a'));
      for (const i of [3, 7, 11]) {
        const p = pts[i];
        for (const s of [-1, 1]) add(new THREE.ConeGeometry(0.025, 0.05, 4), M(cols[(i >> 2) % 4]), p.x + s * 0.024, p.y, 0, 0, 0, s * Math.PI / 2);
      }
    },
    guitar() {
      // 琴身外形：下面大圓、上面小圓、中間的腰
      const w = (y) => Math.max(Math.sqrt(Math.max(0, 0.2 ** 2 - (y - 0.2) ** 2)), Math.sqrt(Math.max(0, 0.155 ** 2 - (y - 0.47) ** 2)), y > 0.05 && y < 0.6 ? 0.13 : 0);
      const pts = []; const N = 32;
      for (let i = 0; i <= N; i++) { const y = (i / N) * 0.625; pts.push(new THREE.Vector2(w(y), y)); }
      for (let i = N; i >= 0; i--) { const y = (i / N) * 0.625; pts.push(new THREE.Vector2(-w(y), y)); }
      const body = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.1, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
      add(body, M(col), 0, 0, -0.05);
      add(new THREE.CircleGeometry(0.065, 16), M('#2b2220'), 0, 0.42, 0.064);
      add(new THREE.BoxGeometry(0.16, 0.03, 0.02), M('#5a3820'), 0, 0.14, 0.07);
      add(new THREE.BoxGeometry(0.06, 0.42, 0.04), M('#6b4226'), 0, 0.8, 0.02);
      add(new THREE.BoxGeometry(0.09, 0.12, 0.035), M('#4a2e1a'), 0, 1.06, 0.015);
      for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.003, 0.88, 0.003), M('#e8e4da', { flatShading: false, metalness: 0.6, roughness: 0.3 }), -0.022 + i * 0.009, 0.58, 0.075);
    },
    skateboard() {
      // 板面（兩頭圓的長條，頭尾翹起）、底下兩組輪架與四個輪子；側面朝鏡頭
      const s = new THREE.Shape();
      s.moveTo(-0.38, -0.12); s.lineTo(0.38, -0.12); s.absarc(0.38, 0, 0.12, -Math.PI / 2, Math.PI / 2); s.lineTo(-0.38, 0.12); s.absarc(-0.38, 0, 0.12, Math.PI / 2, Math.PI * 1.5);
      const deck = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 8 });
      deck.rotateX(-Math.PI / 2);
      const pos = deck.attributes.position;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), e = Math.max(0, Math.abs(x) - 0.32); pos.setY(i, pos.getY(i) + e * e * 2); }
      deck.computeVertexNormals();
      add(deck, M(col), 0, 0.1, 0);
      add(new THREE.BoxGeometry(0.66, 0.004, 0.2), M('#2b2730'), 0, 0.132, 0); // 砂紙
      for (const x of [-0.3, 0.3]) {
        add(new THREE.BoxGeometry(0.05, 0.04, 0.2), M('#b8bcc4', { metalness: 0.5 }), x, 0.08, 0);
        for (const z of [-0.1, 0.1]) add(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 12), M('#ffd23f'), x, 0.04, z, Math.PI / 2);
      }
      g.rotation.x = 0.28;
    },
    teddy() {
      // 坐著的泰迪熊：身體、頭、耳朵、口鼻、眼睛、手腳
      const fur = M(col, { roughness: 0.95 }), light = M('#e8c9a0', { roughness: 0.95 }), dark = M('#2b2220', { roughness: 0.4 });
      const ball = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = add(new THREE.SphereGeometry(r, 14, 10), m, x, y, z); o.scale.set(sx, sy, sz); return o; };
      ball(0.24, fur, 0, 0.3, 0, 1, 1.15, 0.9);
      ball(0.15, light, 0, 0.3, 0.17, 1, 1.2, 0.4);
      ball(0.2, fur, 0, 0.66, 0.02);
      for (const s of [-1, 1]) { ball(0.075, fur, s * 0.15, 0.82, 0); ball(0.04, light, s * 0.15, 0.82, 0.04, 1, 1, 0.5); }
      ball(0.085, light, 0, 0.62, 0.17, 1, 0.8, 0.8);
      ball(0.03, dark, 0, 0.66, 0.24);
      for (const s of [-1, 1]) ball(0.022, dark, s * 0.075, 0.71, 0.17);
      for (const s of [-1, 1]) {
        const a = ball(0.08, fur, s * 0.24, 0.36, 0.06, 0.9, 1.6, 0.9); a.rotation.z = s * 0.5;
        ball(0.09, fur, s * 0.13, 0.08, 0.15, 0.9, 0.9, 1.5);
        ball(0.05, light, s * 0.13, 0.08, 0.28, 1, 1, 0.3);
      }
    },
    shell() {
      // 海螺：旋轉體（一層層往上變細），表面有螺旋的紋，橫躺、尖端朝後上方；開口偏白
      const prof = [];
      for (let i = 0; i <= 20; i++) { const u = i / 20; prof.push(new THREE.Vector2(0.02 + 0.3 * Math.sin(Math.min(1, u * 1.6) * Math.PI / 2) * (1 - u) ** 0.9, u * 0.9)); }
      const geo = new THREE.LatheGeometry(prof, 24);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x);
        const k = 1 + 0.12 * Math.sin(a + y * 28);
        pos.setX(i, x * k); pos.setZ(i, z * k);
      }
      geo.computeVertexNormals();
      const body = add(geo, M(col, { roughness: 0.55 }));
      const lip = add(new THREE.SphereGeometry(0.2, 12, 8), M('#fbe9dc', { roughness: 0.4 }), 0.05, 0.12, 0.12);
      lip.scale.set(0.7, 1, 0.45);
      const inner = new THREE.Group(); inner.add(body, lip);
      g.clear(); g.add(inner);
      inner.rotation.set(0.25, 0, -1.25);
    },
  };
  BUILD[kind]?.();
  return g;
}
