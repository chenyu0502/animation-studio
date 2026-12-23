// 程式產生的低多邊形道具（沒有授權可用的現成模型）：氣球、禮物、雨傘、風箏、吉他、滑板、泰迪熊、貝殼，
// 草莓、葡萄、棒棒糖、糖果、飯糰、餃子、牛奶、熱飲、鼓、蠟筆、鉛筆、魔法棒、信、拉炮、燈籠、報紙、攤開的書、考卷、呼拉圈、向日葵、玫瑰、花束、滑板車、聖誕樹。
// 每個道具做成一個 THREE.Group：原點在底部中央、+y 朝上、正面朝 +z（鏡頭），大小隨意（props3d 會把最長邊縮放到 2D 圖的高度）。
// anim3d（three3d.js）和 3D 電影風、真實 3D（render3d.js）共用

/** 這些道具的預設顏色（劇本的 color 會換掉主色） */
export const TOY_COLORS = { balloon: '#e0473c', gift: '#e0473c', umbrella: '#3b6fd4', kite: '#e0473c', guitar: '#c8843a', skateboard: '#3b8fe0', teddy: '#b07a4a', shell: '#f3cdb4',
  strawberry: '#e0303c', grapes: '#7b3fa0', lollipop: '#f04f8a', candy: '#f2a03a', riceball: '#fbfaf5', dumpling: '#f4ead2', milk: '#3b8fe0', drink: '#f7f5ee',
  drum: '#d63a3a', crayon: '#3b8fe0', pencil: '#f2c230', wand: '#f2c230', letter: '#e0473c', popper: '#9b6fd4', lantern: '#d82c2c', wateringcan: '#3fb574', newspaper: '#f3eef8', exam: '#fbfaf6', openbook: '#3b6fd4', hulahoop: '#f04f8a', package: '#c98f4e', cart: '#d63a3a',
  sunflower: '#f6c21c', rose: '#d6283c', bouquet: '#f6b8cf', scooter: '#3bb3a0', xmastree: '#2f8a4a' };

/** 報紙兩頁攤開的角度（每一頁繞摺線往後轉多少）；翻頁時那一張從 PAGE_OPEN 轉到 -(π + PAGE_OPEN) */
export const PAGE_OPEN = 0.18;
/**
 * 報紙翻頁：flip 0～1，翻頁那張繞摺線從右頁轉到左頁。往鏡頭這邊翻（翻到一半時頁面朝著鏡頭立起來，看得出在翻），
 * 快翻完時藏起來，不和左頁疊在一起閃
 */
export function turnPage(o, flip = 0) {
  const pg = o.userData.page;
  if (!pg) return;
  pg.rotation.y = PAGE_OPEN - (Math.PI + 2 * PAGE_OPEN) * flip;
  pg.position.z = 0.01 * Math.sin(flip * Math.PI);
  pg.visible = flip < 0.97;
}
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
    // ---- 食物
    strawberry() {
      // 上寬下尖的紅色草莓、表面的黃色籽、頂端的綠葉
      const prof = []; for (let i = 0; i <= 12; i++) { const u = i / 12; prof.push(new THREE.Vector2(Math.sin(u * Math.PI * 0.62) * 0.32 * (0.35 + 0.65 * u) + 0.001, u * 0.8)); }
      add(new THREE.LatheGeometry(prof, 14), M(col));
      for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 0.15 + (i % 5) * 0.12, r = 0.3 * (0.4 + 0.6 * y / 0.8) * Math.sin(y / 0.8 * Math.PI * 0.62) + 0.01; add(new THREE.SphereGeometry(0.018, 4, 3), M('#f6e27a'), Math.cos(a) * r, y, Math.sin(a) * r); }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(new THREE.ConeGeometry(0.06, 0.22, 3), M('#4fa35a'), Math.cos(a) * 0.1, 0.8, Math.sin(a) * 0.1, Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3); }
      add(new THREE.CylinderGeometry(0.015, 0.02, 0.12, 5), M('#3f7a3a'), 0, 0.86, 0);
    },
    grapes() {
      // 倒三角形的一串紫色葡萄、梗、一片葉子
      const m = M(col, { roughness: 0.35, flatShading: false });
      const rows = [[0.62, 4], [0.5, 4], [0.38, 3], [0.26, 3], [0.14, 2], [0.04, 1]];
      rows.forEach(([y, n], j) => { for (let i = 0; i < n; i++) for (const z of [-0.05, 0.06]) add(new THREE.SphereGeometry(0.075, 12, 8), m, (i - (n - 1) / 2) * 0.13 + (j % 2) * 0.02, y + 0.07, z + (i % 2) * 0.02); });
      add(new THREE.CylinderGeometry(0.015, 0.02, 0.2, 5), M('#6b4226'), 0.02, 0.82, 0, 0, 0, -0.3);
      const leaf = add(new THREE.SphereGeometry(0.14, 8, 6), M('#4fa35a'), 0.15, 0.82, 0); leaf.scale.set(1, 0.5, 0.15); leaf.rotation.z = 0.4;
    },
    lollipop() {
      // 白色的棒子、圓盤糖果，正面有白色的螺旋
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), M('#f7f5ee'), 0, 0.31, 0);
      add(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 28), M(col, { roughness: 0.3 }), 0, 0.85, 0, Math.PI / 2);
      const pts = []; for (let i = 0; i <= 60; i++) { const a = i * 0.32, r = 0.02 + i * 0.0038; pts.push(new THREE.Vector3(Math.cos(a) * r, 0.85 + Math.sin(a) * r, 0.042)); }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.014, 4), M('#ffffff'));
    },
    candy() {
      // 包裝紙包著的糖果：中間圓圓的，兩端扭起來的包裝紙
      const body = add(new THREE.SphereGeometry(0.22, 16, 10), M(col, { roughness: 0.3 }), 0, 0.2, 0); body.scale.set(1.3, 0.9, 0.9);
      for (const s of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 6), M(col), s * 0.32, 0.2, 0, 0, 0, Math.PI / 2);
        add(new THREE.ConeGeometry(0.16, 0.22, 6), M(col, { roughness: 0.3 }), s * 0.45, 0.2, 0, 0, 0, s * Math.PI / 2);
      }
      for (const x of [-0.12, 0, 0.12]) { const st = add(new THREE.BoxGeometry(0.035, 0.3, 0.38), M('#ffffff'), x, 0.2, 0); st.scale.set(1, 1.1, 1); st.visible = x !== 0; }
    },
    riceball() {
      // 三角飯糰：圓角三角形的白飯，下半部包一片海苔
      // 圓角三角形：三個角各畫一段圓弧，再接直線
      const s = new THREE.Shape(), P = [[0, 0.66], [-0.34, 0.1], [0.34, 0.1]], r = 0.1, R = 0.05;
      const ang = P.map(([x, y], i) => { const [px, py] = P[(i + 2) % 3], [nx, ny] = P[(i + 1) % 3]; return [Math.atan2(py - y, px - x), Math.atan2(ny - y, nx - x)]; });
      P.forEach(([x, y], i) => {
        const [a1, a2] = ang[i], mid = (a1 + a2) / 2 + (Math.abs(a1 - a2) > Math.PI ? Math.PI : 0);
        const d = r / Math.sin(Math.abs(Math.atan2(Math.sin(a1 - a2), Math.cos(a1 - a2))) / 2), cx = x + Math.cos(mid) * d, cy = y + Math.sin(mid) * d;
        const s0 = a1 + Math.PI / 2 * Math.sign(Math.sin(a2 - a1)) * -1, s1 = a2 - Math.PI / 2 * Math.sign(Math.sin(a2 - a1)) * -1;
        const p0 = [cx + Math.cos(s0 + Math.PI) * 0 + r * Math.cos(s0), cy + r * Math.sin(s0)];
        if (!i) s.moveTo(...p0); else s.lineTo(...p0);
        s.absarc(cx, cy, r, s0, s1, Math.sin(a2 - a1) > 0);
      });
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: R, bevelThickness: R, bevelSegments: 3, curveSegments: 6 });
      add(geo, M('#fbfaf5', { roughness: 0.95 }), 0, -0.0, -0.11);
      add(new THREE.BoxGeometry(0.34, 0.3, 0.42), M('#1f2a22', { roughness: 0.8 }), 0, 0.12, 0);
    },
    dumpling() {
      // 半月形的餃子，上緣一排摺子
      const b = add(new THREE.SphereGeometry(0.4, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#f4ead2', { roughness: 0.9 }), 0, 0, 0); b.scale.set(1, 0.75, 0.55);
      for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; const p = add(new THREE.SphereGeometry(0.07, 6, 5), M('#efe2c4', { roughness: 0.9 }), Math.sin(a) * 0.32, 0.06 + Math.cos(a) * 0.24, 0); p.scale.set(1, 0.7, 0.6); }
    },
    milk() {
      // 牛奶盒：盒身、屋頂形的盒頂、藍色的標籤帶
      add(new THREE.BoxGeometry(0.4, 0.6, 0.4), M('#f7f7f4'), 0, 0.3, 0);
      add(new THREE.BoxGeometry(0.41, 0.24, 0.41), M(col), 0, 0.3, 0);
      // 屋頂形的盒頂：三角形斷面往後拉長（從正面看是三角形），屋脊上一片封口
      const tri = new THREE.Shape([new THREE.Vector2(-0.2, 0), new THREE.Vector2(0.2, 0), new THREE.Vector2(0, 0.17)]);
      add(new THREE.ExtrudeGeometry(tri, { depth: 0.4, bevelEnabled: false }), M('#f7f7f4'), 0, 0.6, -0.2);
      add(new THREE.BoxGeometry(0.03, 0.08, 0.4), M('#f7f7f4'), 0, 0.8, 0);
      add(new THREE.SphereGeometry(0.06, 8, 6), M('#ffffff'), 0, 0.3, 0.21);
      g.rotation.y = 0.5;
    },
    drink() {
      // 熱飲：馬克杯、把手、咖啡色的飲料、上面一縷熱氣
      add(new THREE.CylinderGeometry(0.25, 0.22, 0.5, 20, 1, true), M(col, { side: THREE.DoubleSide }), 0, 0.25, 0);
      add(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 20), M(col), 0, 0.01, 0);
      add(new THREE.CylinderGeometry(0.235, 0.235, 0.01, 20), M('#7a4a2a', { roughness: 0.3 }), 0, 0.44, 0);
      add(new THREE.TorusGeometry(0.11, 0.035, 6, 12, Math.PI * 1.3), M(col), 0.26, 0.26, 0, 0, 0, -Math.PI * 0.65);
      const pts = []; for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push(new THREE.Vector3(Math.sin(u * 6) * 0.05, 0.5 + u * 0.3, 0)); }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.015, 4), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 }));
    },
    // ---- 物品
    drum() {
      // 小鼓：紅色鼓身、白色鼓皮、金色鼓框與斜拉的繩子，上面擺兩支鼓棒
      add(new THREE.CylinderGeometry(0.4, 0.4, 0.42, 24), M(col), 0, 0.25, 0);
      for (const y of [0.04, 0.46]) add(new THREE.TorusGeometry(0.4, 0.025, 6, 24), M('#f2c230', { metalness: 0.4 }), 0, y, 0, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.39, 0.39, 0.01, 24), M('#f7f2e4'), 0, 0.465, 0);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, a2 = a + Math.PI / 10; const p1 = new THREE.Vector3(Math.cos(a) * 0.41, 0.05, Math.sin(a) * 0.41), p2 = new THREE.Vector3(Math.cos(a2) * 0.41, 0.45, Math.sin(a2) * 0.41); add(new THREE.TubeGeometry(new THREE.LineCurve3(p1, p2), 1, 0.008, 3), M('#f7f2e4')); }
      for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), M('#c8843a'), s * 0.1, 0.52, 0.05, Math.PI / 2 - 0.15, s * 0.5, 0); }
    },
    crayon() {
      // 蠟筆：圓柱、尖頭、中間的紙捲
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.62, 12), M(col), 0, 0.31, 0);
      add(new THREE.CylinderGeometry(0.073, 0.073, 0.36, 12), M('#f7f5ee'), 0, 0.3, 0);
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.26, 12), M(col), 0, 0.3, 0);
      add(new THREE.ConeGeometry(0.07, 0.18, 12), M(col), 0, 0.71, 0);
      g.rotation.z = -0.35;
    },
    pencil() {
      // 鉛筆：六角形黃色筆桿、削好的木頭與筆芯、金屬圈、粉紅色橡皮擦
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.66, 6), M(col), 0, 0.42, 0);
      add(new THREE.CylinderGeometry(0.062, 0.062, 0.06, 10), M('#b8bcc4', { metalness: 0.6 }), 0, 0.07, 0);
      add(new THREE.CylinderGeometry(0.058, 0.058, 0.07, 10), M('#f08bb0'), 0, 0.02, 0);
      add(new THREE.ConeGeometry(0.06, 0.16, 6), M('#e9c898'), 0, 0.83, 0);
      add(new THREE.ConeGeometry(0.022, 0.06, 6), M('#3a3a3a'), 0, 0.88, 0);
      g.rotation.z = -0.35;
    },
    wand() {
      // 魔法棒：黑色細棒、白色尖端，頂端一顆發光的星星
      add(new THREE.CylinderGeometry(0.02, 0.025, 0.7, 8), M('#2b2730'), 0, 0.35, 0);
      add(new THREE.CylinderGeometry(0.021, 0.021, 0.1, 8), M('#f7f5ee'), 0, 0.66, 0);
      const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 0.07 : 0.17; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      add(new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }), M(col, { emissive: col, emissiveIntensity: 0.35, metalness: 0.3 }), 0, 0.85, -0.02);
    },
    letter() {
      // 信封：白色扁盒、封口三角、紅色心形封蠟；往鏡頭傾斜
      add(new THREE.BoxGeometry(1, 0.66, 0.03), M('#f7f5ee'), 0, 0.33, 0);
      const f = new THREE.Shape([new THREE.Vector2(-0.5, 0.66), new THREE.Vector2(0.5, 0.66), new THREE.Vector2(0, 0.28)]);
      add(new THREE.ShapeGeometry(f), M('#e9e4d6', { side: THREE.DoubleSide }), 0, 0, 0.017);
      const h = new THREE.Shape(); h.moveTo(0, -0.05); h.bezierCurveTo(-0.11, 0.03, -0.06, 0.11, 0, 0.06); h.bezierCurveTo(0.06, 0.11, 0.11, 0.03, 0, -0.05);
      add(new THREE.ExtrudeGeometry(h, { depth: 0.02, bevelEnabled: false }), M(col), 0, 0.27, 0.017);
      g.rotation.set(-0.35, 0.3, 0);
    },
    popper() {
      // 拉炮：條紋圓錐（尖端朝下）、上面噴出的彩帶
      add(new THREE.ConeGeometry(0.22, 0.65, 16), M(col), 0, 0.33, 0, Math.PI);
      for (const y of [0.25, 0.45]) add(new THREE.CylinderGeometry(0.07 + y * 0.24, 0.06 + y * 0.24, 0.06, 16), M('#f2c230'), 0, y, 0);
      add(new THREE.CylinderGeometry(0.225, 0.225, 0.02, 16), M('#f7f5ee'), 0, 0.66, 0);
      const cs = ['#e0473c', '#3b8fe0', '#f2c230', '#4fa35a', '#f08bb0'];
      for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.05 + (i % 4) * 0.05; add(new THREE.BoxGeometry(0.05, 0.02, 0.03), M(cs[i % 5]), Math.cos(a) * r, 0.72 + (i % 5) * 0.06, Math.sin(a) * r * 0.6, i, i * 0.7, i * 1.3); }
    },
    wateringcan() {
      // 澆水壺：圓筒壺身、斜斜往前上方伸的細長壺嘴、壺嘴末端黃色蓮蓬頭、壺身上方的提把；壺嘴朝 +x
      add(new THREE.CylinderGeometry(0.17, 0.19, 0.3, 14), M(col), 0, 0.15, 0);
      add(new THREE.CylinderGeometry(0.175, 0.175, 0.03, 14), M('#2a8a57'), 0, 0.3, 0);
      const sp = add(new THREE.CylinderGeometry(0.022, 0.03, 0.42, 8), M(col), 0.3, 0.24, 0, 0, 0, -0.95);
      sp.position.set(0.17 + Math.sin(0.95) * 0.21, 0.08 + Math.cos(0.95) * 0.21, 0);
      add(new THREE.CylinderGeometry(0.06, 0.03, 0.06, 10), M('#f2c230', { metalness: 0.3 }), 0.17 + Math.sin(0.95) * 0.44, 0.08 + Math.cos(0.95) * 0.44, 0, 0, 0, -0.95);
      add(new THREE.TorusGeometry(0.13, 0.022, 6, 14, Math.PI), M('#2a8a57'), -0.02, 0.3, 0);
    },
    newspaper() {
      // 攤開的報紙：左右兩頁（中間對摺處微微往後凹），頁面上方一條粗標題、左頁一張灰色照片和幾行細字；正面朝鏡頭
      const paper = M(col, { side: THREE.DoubleSide, roughness: 0.95 }), ink = M('#8e8598'), dark = M('#5c5466');
      for (const sd of [-1, 1]) {
        // 每一頁繞中間的摺線轉一點：頁面的中心在摺線外 0.18
        const page = new THREE.Group(); page.rotation.y = sd * PAGE_OPEN; g.add(page);
        const put = (w, h, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.004), mat); m.position.set(sd * 0.18 + x, y, z); page.add(m); };
        put(0.36, 0.5, paper, 0, 0.25, 0);
        put(0.3, 0.045, dark, 0, 0.44, 0.004);
        if (sd < 0) put(0.15, 0.12, ink, -0.065, 0.325, 0.004);
        for (let i = 0; i < 7; i++) { const short = i < 3 && sd < 0; put(short ? 0.12 : 0.3, 0.012, ink, short ? 0.08 : 0, 0.36 - i * 0.045, 0.004); }
      }
      // 翻頁用的一張：疊在右頁前面，兩面都有字；繞中間的摺線轉（userData.page，rotation.y 從 PAGE_OPEN 轉到 -(π + PAGE_OPEN) 就翻到左邊）
      const turn = new THREE.Group(); turn.rotation.y = PAGE_OPEN; g.add(turn); g.userData.page = turn;
      const putT = (w, h, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.004), mat); m.position.set(0.18 + x, y, z); turn.add(m); };
      putT(0.36, 0.5, paper, 0, 0.25, 0.012);
      for (const z of [0.016, 0.008]) {
        putT(0.3, 0.045, dark, 0, 0.44, z);
        for (let i = 0; i < 7; i++) putT(0.3, 0.012, ink, 0, 0.36 - i * 0.045, z);
      }
      g.rotation.x = -0.15;
    },
    exam() {
      // 考卷：直式 A4 紙（21×29.7），上面標題、姓名欄，一題一題的題目，右邊紅筆打勾，右上角紅色的分數圈；正面朝鏡頭、往鏡頭斜一點
      const paper = M(col, { side: THREE.DoubleSide, roughness: 0.95 }), ink = M('#998ea4'), dark = M('#6f6580'), red = M('#e0473c', { roughness: 0.5 });
      const box = (w, h, mat, x, y, z = 0.004) => add(new THREE.BoxGeometry(w, h, 0.002), mat, x, y, z);
      add(new THREE.BoxGeometry(0.21, 0.297, 0.003), paper, 0, 0.1485, 0);
      box(0.09, 0.014, dark, -0.035, 0.27);
      box(0.06, 0.003, ink, -0.03, 0.247);
      for (let i = 0; i < 7; i++) box(i % 2 ? 0.08 : 0.11, 0.008, ink, i % 2 ? -0.04 : -0.025, 0.215 - i * 0.027);
      for (let i = 0; i < 3; i++) { const y = 0.21 - i * 0.054; add(new THREE.BoxGeometry(0.012, 0.004, 0.002), red, 0.062, y, 0.004, 0, 0, -0.8); add(new THREE.BoxGeometry(0.022, 0.004, 0.002), red, 0.074, y + 0.005, 0.004, 0, 0, 0.9); }
      add(new THREE.TorusGeometry(0.022, 0.0025, 4, 18), red, 0.065, 0.265, 0.004);
      g.rotation.set(-0.12, 0.1, 0);
    },
    openbook() {
      // 攤開的書：硬殼封面（主色）在後面，左右兩疊書頁（米白色，往中間的書背微微凹成 V 字），頁面上幾行字、左頁一張小插圖；
      // 再疊一張翻頁用的（userData.page，和報紙一樣用 turnPage 翻）；正面朝鏡頭
      const cover = M(col, { roughness: 0.6 }), paper = M('#fbf6e8', { side: THREE.DoubleSide, roughness: 0.95 }), ink = M('#9a8f80'), pic = M('#7fb0d8');
      const half = (rot) => { const gp = new THREE.Group(); gp.rotation.y = rot; g.add(gp); return gp; };
      const box = (gp, w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); gp.add(m); return m; };
      for (const sd of [-1, 1]) {
        const gp = half(sd * PAGE_OPEN);
        box(gp, 0.34, 0.46, 0.012, cover, sd * 0.17, 0.23, -0.02);
        box(gp, 0.31, 0.42, 0.022, paper, sd * 0.16, 0.23, 0);
        if (sd < 0) box(gp, 0.12, 0.1, 0.002, pic, -0.16, 0.34, 0.012);
        for (let i = sd < 0 ? 3 : 0; i < 7; i++) box(gp, 0.24, 0.01, 0.002, ink, sd * 0.16, 0.38 - i * 0.05, 0.012); // 左頁上面是插圖
      }
      box(g, 0.03, 0.46, 0.03, cover, 0, 0.23, -0.025); // 書背
      const turn = new THREE.Group(); turn.rotation.y = PAGE_OPEN; g.add(turn); g.userData.page = turn;
      box(turn, 0.31, 0.42, 0.003, paper, 0.16, 0.23, 0.014);
      for (const z of [0.017, 0.011]) for (let i = 0; i < 6; i++) box(turn, 0.24, 0.01, 0.002, ink, 0.16, 0.38 - i * 0.05, z);
      g.rotation.x = -0.2;
    },
    hulahoop() {
      // 呼拉圈：12 段粉紅、黃色相間的圓環，立著
      for (let i = 0; i < 12; i++) add(new THREE.TorusGeometry(0.5, 0.02, 6, 6, Math.PI / 6), M(i % 2 ? '#f2c230' : col, { roughness: 0.45 }), 0, 0.5, 0, 0, 0, (i * Math.PI) / 6);
      g.rotation.y = 0.5;
    },
    cart() {
      // 購物推車：銀色金屬籃子（底板、四面細格子）、底盤、四個小輪子；把手在後面（-x）上方，握把是紅色；車頭朝 +x
      const metal = M('#c9ced6', { metalness: 0.7, roughness: 0.35 }), dark = M('#3a3f47', { roughness: 0.7 });
      const L = 0.82, Wd = 0.52, y0 = 0.42, y1 = 0.92;
      add(new THREE.BoxGeometry(L, 0.02, Wd), metal, 0, y0, 0);
      for (let i = 0; i <= 8; i++) { const x = -L / 2 + (L * i) / 8; for (const z of [-Wd / 2, Wd / 2]) add(new THREE.BoxGeometry(0.012, y1 - y0, 0.012), metal, x, (y0 + y1) / 2, z); }
      for (let i = 0; i <= 5; i++) { const z = -Wd / 2 + (Wd * i) / 5; for (const x of [-L / 2, L / 2]) add(new THREE.BoxGeometry(0.012, y1 - y0, 0.012), metal, x, (y0 + y1) / 2, z); }
      for (const y of [y0 + 0.17, y0 + 0.34, y1]) {
        for (const z of [-Wd / 2, Wd / 2]) add(new THREE.BoxGeometry(L, 0.014, 0.014), metal, 0, y, z);
        for (const x of [-L / 2, L / 2]) add(new THREE.BoxGeometry(0.014, 0.014, Wd), metal, x, y, 0);
      }
      add(new THREE.BoxGeometry(L * 0.95, 0.03, 0.04), metal, 0, 0.12, -Wd * 0.4); add(new THREE.BoxGeometry(L * 0.95, 0.03, 0.04), metal, 0, 0.12, Wd * 0.4);
      for (const x of [-L * 0.4, L * 0.4]) for (const z of [-Wd * 0.4, Wd * 0.4]) {
        add(new THREE.BoxGeometry(0.02, y0 - 0.1, 0.02), metal, x, (y0 + 0.1) / 2 + 0.03, z);
        add(new THREE.CylinderGeometry(0.06, 0.06, 0.035, 12), dark, x, 0.06, z, Math.PI / 2);
      }
      for (const z of [-Wd / 2, Wd / 2]) add(new THREE.BoxGeometry(0.16, 0.02, 0.02), metal, -L / 2 - 0.07, y1 + 0.03, z, 0, 0, -0.35);
      add(new THREE.CylinderGeometry(0.025, 0.025, Wd + 0.06, 10), M(col, { roughness: 0.6 }), -L / 2 - 0.15, y1 + 0.06, 0, Math.PI / 2);
    },
    package() {
      // 紙箱：牛皮色的箱子、上面一條膠帶封箱、前面一條深色接縫、側面的把手洞
      add(new THREE.BoxGeometry(0.7, 0.5, 0.5), M(col, { roughness: 0.95 }), 0, 0.25, 0);
      add(new THREE.BoxGeometry(0.14, 0.012, 0.52), M('#e8d6a8', { roughness: 0.5 }), 0, 0.506, 0);
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.14, 0.1, 0.012), M('#e8d6a8', { roughness: 0.5 }), 0, 0.45, s * 0.256);
      add(new THREE.BoxGeometry(0.71, 0.01, 0.51), M('#a8733a'), 0, 0.49, 0);
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.012, 0.05, 0.14), M('#5a3a1a'), s * 0.351, 0.36, 0);
    },
    lantern() {
      // 紅燈籠：一節節的鼓形燈身（有骨架的稜線）、金色上下蓋、頂端提環、底下的流蘇；燈身微微發光
      const prof = []; for (let i = 0; i <= 12; i++) { const u = i / 12; prof.push(new THREE.Vector2(0.14 + 0.24 * Math.sin(u * Math.PI), 0.12 + u * 0.56)); }
      const geo = new THREE.LatheGeometry(prof, 16), pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), a = Math.atan2(z, x), k = 1 - 0.04 * Math.abs(Math.sin(a * 4)); pos.setX(i, x * k); pos.setZ(i, z * k); }
      geo.computeVertexNormals();
      add(geo, M(col, { emissive: col, emissiveIntensity: 0.35, roughness: 0.6 }));
      for (const y of [0.11, 0.69]) add(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 14), M('#f2c230', { metalness: 0.4 }), 0, y, 0);
      add(new THREE.TorusGeometry(0.06, 0.012, 5, 12), M('#f2c230'), 0, 0.77, 0);
      add(new THREE.CylinderGeometry(0.04, 0.012, 0.1, 6), M('#f2c230'), 0, 0.05, 0);
      for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 3), M(col), (i - 2) * 0.012, -0.03, 0);
    },
    // ---- 花
    sunflower() {
      // 向日葵：長莖、兩片葉子、黃色花瓣一圈、咖啡色花心（花朝鏡頭）
      add(new THREE.CylinderGeometry(0.02, 0.025, 0.72, 6), M('#4fa35a'), 0, 0.36, 0);
      for (const s of [-1, 1]) { const l = add(new THREE.SphereGeometry(0.12, 8, 6), M('#4fa35a'), s * 0.1, 0.35 + s * 0.06, 0); l.scale.set(1, 0.45, 0.2); l.rotation.z = s * 0.5; }
      const head = new THREE.Group(); head.position.set(0, 0.82, 0.02); g.add(head);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const p = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 4), M(col)); p.scale.set(0.5, 1, 0.15); p.position.set(Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0); p.rotation.z = a - Math.PI / 2; head.add(p); }
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 16), M('#6b4226', { roughness: 0.95 })); c.rotation.x = Math.PI / 2; c.position.z = 0.02; head.add(c);
    },
    rose() {
      // 玫瑰：長莖、葉子、一層層包起來的花瓣
      add(new THREE.CylinderGeometry(0.015, 0.02, 0.68, 6), M('#3f7a3a'), 0, 0.34, 0);
      for (const s of [-1, 1]) { const l = add(new THREE.SphereGeometry(0.08, 8, 6), M('#4fa35a'), s * 0.07, 0.38 + s * 0.08, 0); l.scale.set(1, 0.45, 0.25); l.rotation.z = s * 0.6; }
      add(new THREE.SphereGeometry(0.11, 10, 8), M(col), 0, 0.78, 0);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const p = add(new THREE.SphereGeometry(0.1, 8, 6, 0, Math.PI), M(col), Math.cos(a) * 0.08, 0.76, Math.sin(a) * 0.08, 0, -a + Math.PI / 2, 0); p.scale.set(1, 1.2, 0.5); }
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; add(new THREE.ConeGeometry(0.03, 0.1, 3), M('#3f7a3a'), Math.cos(a) * 0.06, 0.68, Math.sin(a) * 0.06, Math.sin(a) * 2, 0, -Math.cos(a) * 2); }
    },
    bouquet() {
      // 花束：粉紅色包裝紙（圓錐，尖端朝下）、紅緞帶、上面幾朵顏色不同的花與葉子
      add(new THREE.ConeGeometry(0.3, 0.62, 10, 1, true), M(col, { side: THREE.DoubleSide }), 0, 0.31, 0, Math.PI);
      add(new THREE.TorusGeometry(0.11, 0.025, 5, 12), M('#e0473c'), 0, 0.22, 0, Math.PI / 2);
      const fl = [['#e0473c', -0.12, 0.72, 0.05], ['#f2c230', 0.12, 0.74, 0.03], ['#ffffff', 0, 0.82, -0.04], ['#f08bb0', -0.02, 0.7, 0.14], ['#9b6fd4', 0.18, 0.66, -0.08], ['#e0473c', -0.2, 0.64, -0.06]];
      for (const [c, x, y, z] of fl) { add(new THREE.SphereGeometry(0.08, 10, 7), M(c), x, y, z); add(new THREE.SphereGeometry(0.03, 6, 4), M('#f2c230'), x, y, z + 0.07); }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(new THREE.ConeGeometry(0.05, 0.2, 3), M('#4fa35a'), Math.cos(a) * 0.22, 0.66, Math.sin(a) * 0.15, Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8); }
    },
    // ---- 大型道具
    scooter() {
      // 滑板車：踏板、前後輪、前面斜斜的立管與把手（側面朝鏡頭，前輪在 +x）
      add(new THREE.BoxGeometry(0.62, 0.04, 0.14), M(col), -0.05, 0.12, 0);
      add(new THREE.BoxGeometry(0.58, 0.012, 0.12), M('#2b2730'), -0.05, 0.146, 0);
      for (const x of [-0.38, 0.3]) { add(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), M('#2b2730'), x, 0.09, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.04, 0.04, 0.055, 10), M('#b8bcc4', { metalness: 0.6 }), x, 0.09, 0, Math.PI / 2); }
      add(new THREE.BoxGeometry(0.2, 0.025, 0.12), M('#2b2730'), -0.38, 0.17, 0, 0, 0, 0.15);
      add(new THREE.CylinderGeometry(0.022, 0.022, 0.86, 8), M('#b8bcc4', { metalness: 0.6 }), 0.27, 0.53, 0, 0, 0, 0.08);
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), M('#b8bcc4', { metalness: 0.6 }), 0.235, 0.96, 0, Math.PI / 2);
      for (const z of [-0.18, 0.18]) add(new THREE.CylinderGeometry(0.026, 0.026, 0.1, 8), M('#2b2730'), 0.235, 0.96, z, Math.PI / 2);
      add(new THREE.BoxGeometry(0.06, 0.1, 0.06), M(col), 0.3, 0.16, 0);
    },
    xmastree() {
      // 聖誕樹：樹幹、三層綠色圓錐、彩色吊球、金色彩帶、頂端的星星
      add(new THREE.CylinderGeometry(0.07, 0.09, 0.2, 8), M('#6b4226'), 0, 0.1, 0);
      add(new THREE.CylinderGeometry(0.16, 0.13, 0.1, 10), M('#c0392b'), 0, 0.05, 0);
      const tiers = [[0.42, 0.18, 0.46], [0.34, 0.4, 0.42], [0.25, 0.6, 0.38]];
      for (const [r, y, h] of tiers) add(new THREE.ConeGeometry(r, h, 10), M(col), 0, y + h / 2, 0);
      const cs = ['#e0473c', '#f2c230', '#3b8fe0', '#f7f5ee', '#f08bb0'];
      let n = 0;
      for (const [r, y, h] of tiers) for (let i = 0; i < 7; i++) { const a = i * 0.9 + y * 5, k = 0.78; add(new THREE.SphereGeometry(0.03, 8, 6), M(cs[n++ % 5], { roughness: 0.2, metalness: 0.3 }), Math.cos(a) * r * k, y + 0.06, Math.sin(a) * r * k); }
      const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40, y = 0.22 + u * 0.7, r = 0.4 * (1 - u * 0.85) + 0.02; pts.push(new THREE.Vector3(Math.cos(u * 18) * r, y, Math.sin(u * 18) * r)); }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.008, 4), M('#f2c230', { metalness: 0.5 }));
      const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 0.035 : 0.08; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      add(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }), M('#f2c230', { emissive: '#f2c230', emissiveIntensity: 0.5 }), 0, 1.04, -0.01);
    },
  };
  BUILD[kind]?.();
  return g;
}
