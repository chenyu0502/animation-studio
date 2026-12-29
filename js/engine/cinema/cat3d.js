// 3D 電影風的貓：找不到授權可用（CC0）又有骨架動畫的貓模型，所以用程式組一隻低多邊形的貓
// （平面著色、略帶抖動的多面體，和 Quaternius 的動物同一種風格），動作也由程式產生：
// 走、跑、躡手躡腳時四腳交替（步伐依移動距離，腳不會滑），坐、睡、跳、吃、揮爪、生氣弓背、跌倒、尾巴擺動、眨眼。
// 介面和 three3d.js 的角色一樣：root、bones.Head（頭）、bones.FistR（嘴，叼東西的位置）、table（poseYaw 用）、pose()。
// 模型面向 +Z，大小 1 時從腳到耳朵尖約 1（之後整體縮放）。
import { EZ, clamp, lerp } from '../core.js';

const MOVES = new Set(['walk', 'run', 'sneak', 'chase', 'flee']);
const FAST = new Set(['run', 'chase', 'flee']);
/** poseYaw 讀的動作表：轉圈、跳舞另外轉身 */
const TABLE = { idle: {}, spin: { spin: true }, dance: { dance: true } };

export function makeCat(THREE, color = '#f0a040', seed = 1) {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const fur = new THREE.Color(color);
  const hsl = {}; fur.getHSL(hsl);
  const light = fur.clone().lerp(new THREE.Color('#ffffff'), hsl.l > 0.8 ? 0.3 : 0.62);
  const dark = fur.clone().multiplyScalar(0.62);
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.9, ...o });
  const mFur = M(fur), mLight = M(light), mDark = M(dark), mPink = M('#f39aa8'), mEye = M('#1c1a22', { roughness: 0.3 }), mShine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const jitter = (geo, a) => {
    const p = geo.attributes.position, off = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      if (!off.has(k)) off.set(k, [(rnd() - 0.5) * a, (rnd() - 0.5) * a, (rnd() - 0.5) * a]);
      const [dx, dy, dz] = off.get(k);
      p.setXYZ(i, p.getX(i) + dx, p.getY(i) + dy, p.getZ(i) + dz);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const blob = (r, sx, sy, sz, mat, parent, x = 0, y = 0, z = 0, detail = 1) => {
    const m = new THREE.Mesh(jitter(new THREE.IcosahedronGeometry(r, detail), r * 0.08), mat);
    m.scale.set(sx, sy, sz); m.position.set(x, y, z); parent.add(m); return m;
  };
  const G = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  const root = new THREE.Group();
  const hips = G(root, 0, 0.42, 0); // 整個身體的支點（跳、蹲低、弓背用）
  const body = G(hips);
  blob(0.25, 0.95, 0.9, 1.75, mFur, body, 0, 0, -0.02);
  blob(0.2, 0.9, 0.7, 1.4, mLight, body, 0, -0.08, 0.02); // 肚子
  blob(0.2, 1, 1, 1, mFur, body, 0, 0.04, 0.3); // 胸口
  // 頭
  const neck = G(body, 0, 0.12, 0.36);
  const head = G(neck, 0, 0.14, 0.08);
  blob(0.2, 1.08, 0.92, 0.95, mFur, head);
  blob(0.09, 1.2, 0.75, 0.9, mLight, head, 0, -0.07, 0.13); // 嘴邊
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.03, 3), mPink); nose.rotation.x = Math.PI; nose.position.set(0, -0.03, 0.2); head.add(nose);
  const mouth = G(head, 0, -0.1, 0.18);
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = G(head, sx * 0.085, 0.02, 0.165);
    blob(0.038, 1, 1.15, 0.6, mEye, e, 0, 0, 0, 1);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 4), mShine); sh.position.set(sx * 0.006 + 0.008, 0.016, 0.022); e.add(sh);
    eyes.push(e);
    // 耳朵
    const ear = G(head, sx * 0.11, 0.15, -0.01);
    ear.rotation.z = -sx * 0.25;
    const eo = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.15, 4), mFur); eo.position.y = 0.06; eo.rotation.y = Math.PI / 4; ear.add(eo);
    const ei = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.1, 4), mPink); ei.position.set(0, 0.045, 0.022); ei.rotation.y = Math.PI / 4; ear.add(ei);
    // 鬍鬚
    for (let k = 0; k < 2; k++) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.16, 3), mShine);
      w.rotation.z = Math.PI / 2 + sx * (0.08 - k * 0.16); w.position.set(sx * 0.13, -0.05 - k * 0.02, 0.15); head.add(w);
    }
  }
  // 腳：髖（hip）→ 膝（knee）→ 掌
  const legs = [];
  for (const [x, z, front] of [[-0.12, 0.3, true], [0.12, 0.3, true], [-0.13, -0.3, false], [0.13, -0.3, false]]) {
    const hip = G(body, x, -0.06, z);
    const up = new THREE.Mesh(jitter(new THREE.CylinderGeometry(0.065, 0.05, 0.2, 6), 0.01), mFur); up.position.y = -0.1; hip.add(up);
    const knee = G(hip, 0, -0.19, 0);
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.17, 6), mFur); lo.position.y = -0.085; knee.add(lo);
    blob(0.055, 1, 0.6, 1.25, mLight, knee, 0, -0.17, 0.02, 0);
    legs.push({ hip, knee, front, side: x < 0 ? -1 : 1 });
  }
  // 尾巴：一節一節，每節相對前一節彎
  const tail = [];
  let parent = G(body, 0, 0.08, -0.42);
  for (let i = 0; i < 7; i++) {
    const r = 0.05 - i * 0.004;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, 0.1, 6), i === 6 && hsl.l < 0.8 ? mDark : mFur);
    seg.position.y = 0.05; parent.add(seg);
    const next = G(parent, 0, 0.1, 0);
    tail.push(parent);
    parent = next;
  }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });

  const box = new THREE.Box3().setFromObject(root);
  const unit = 1 / (box.max.y - box.min.y);

  /** 依角色狀態擺姿勢；heightM：整隻貓的高度（公尺），走路步伐用 */
  function pose(st, t, heightM, U) {
    const act = st.act ?? 'idle', tau = st.tau ?? 0, dur = Math.max(0.3, st.dur ?? 1), u = clamp(tau / dur);
    const inA = EZ.io(clamp(tau / 0.25)), outA = 1 - EZ.io(clamp((tau - dur + 0.25) / 0.25));
    const env = act === 'idle' ? 1 : inA * outA; // 動作的進場、退場
    // 歸零
    hips.position.set(0, 0.42, 0); hips.rotation.set(0, 0, 0);
    body.rotation.set(0, 0, 0); neck.rotation.set(0, 0, 0); head.rotation.set(0, 0, 0);
    for (const L of legs) { L.hip.rotation.set(0, 0, 0); L.knee.rotation.set(0, 0, 0); }
    // 尾巴平常翹起來、末端彎，慢慢擺
    let tailUp = 0.9, tailWag = Math.sin(t * 2.1 + seed) * 0.18, tailPuff = 1;
    let blink = (t * 0.37 + seed * 0.13) % 1 < 0.035 ? 0.15 : 1;
    // 呼吸
    body.scale.setScalar(1 + Math.sin(t * 2.6) * 0.012);

    if (MOVES.has(act)) {
      const fast = FAST.has(act), sneak = act === 'sneak';
      const stride = heightM * (fast ? 1.5 : 0.85);
      const ph = ((st.dist ?? 0) / U / stride) * Math.PI * 2;
      const amp = fast ? 0.75 : sneak ? 0.35 : 0.45;
      legs.forEach((L, i) => {
        // 走路：對角腳同時動；跑步：前腳一組、後腳一組（奔跑）
        const off = fast ? (L.front ? 0 : Math.PI) + (L.side > 0 ? 0.35 : 0) : [0, Math.PI, Math.PI * 1.5, Math.PI * 0.5][i];
        const a = Math.sin(ph + off);
        L.hip.rotation.x = a * amp;
        L.knee.rotation.x = (L.front ? -1 : 1) * Math.max(0, Math.cos(ph + off)) * amp * 0.9;
      });
      if (fast) { hips.position.y += Math.abs(Math.sin(ph)) * 0.05; body.rotation.x = Math.sin(ph) * 0.08; tailUp = 0.35; }
      else { hips.position.y += Math.abs(Math.sin(ph * 2)) * 0.015; }
      if (sneak) { hips.position.y -= 0.1; neck.rotation.x = 0.35; tailUp = 0.15; legs.forEach((L) => (L.knee.rotation.x += L.front ? -0.5 : 0.5)); }
      tailWag = Math.sin(ph) * 0.15;
    } else {
      switch (act) {
        case 'sit': case 'think': {
          const k = act === 'sit' ? env : env * 0.0;
          // 坐：後半身往下，前腳撐直，身體抬起
          body.rotation.x = -0.55 * k; hips.position.y -= 0.12 * k; hips.position.z -= 0.06 * k;
          legs.forEach((L) => { if (L.front) L.hip.rotation.x = 0.55 * k; else { L.hip.rotation.x = -0.9 * k; L.knee.rotation.x = 1.6 * k; } });
          neck.rotation.x = 0.5 * k;
          if (act === 'think') { head.rotation.z = 0.3 * env; neck.rotation.x = -0.15 * env; }
          tailUp = lerp(0.9, 0.05, k);
          break;
        }
        case 'sleep': {
          // 睡：趴下、頭靠在前腳上、閉眼、尾巴繞到前面
          const k = env;
          hips.position.y -= 0.24 * k;
          legs.forEach((L) => { L.hip.rotation.x = (L.front ? -1.25 : 1.25) * k; L.knee.rotation.x = (L.front ? 0.2 : -0.4) * k; });
          neck.rotation.x = 0.55 * k; head.rotation.z = 0.25 * k;
          body.scale.y *= 1 + Math.sin(t * 1.6) * 0.03;
          blink = lerp(1, 0.12, k); tailUp = -0.1; tailWag = 0.25 * k + Math.sin(t) * 0.04;
          break;
        }
        case 'jump': case 'cheer': case 'surprised': case 'dance': case 'laugh': {
          // 跳：先蹲再彈起來，空中前後腳伸直
          const n = act === 'cheer' || act === 'dance' ? 2 : 1, tt = (u * n) % 1;
          const h = act === 'surprised' ? 0.22 : act === 'laugh' ? 0.06 : 0.38;
          const crouch = tt < 0.2 ? Math.sin((tt / 0.2) * Math.PI) : 0;
          const air = tt >= 0.2 ? Math.sin(((tt - 0.2) / 0.8) * Math.PI) : 0;
          hips.position.y += air * h - crouch * 0.06;
          legs.forEach((L) => { L.hip.rotation.x = (L.front ? -0.6 : 0.6) * air + (L.front ? 0.3 : -0.4) * crouch; L.knee.rotation.x = (L.front ? 0.2 : -0.6) * crouch; });
          body.rotation.x = -0.15 * air;
          if (act === 'surprised') { tailPuff = 1.6; tailUp = 1.2; body.rotation.x += 0.15 * env; }
          if (act === 'laugh') { head.rotation.x = Math.sin(t * 14) * 0.12 * env; blink = 0.3; }
          break;
        }
        case 'eat': {
          neck.rotation.x = 0.85 * env; head.rotation.x = (0.2 + Math.sin(t * 10) * 0.12) * env;
          legs.forEach((L) => { if (L.front) L.hip.rotation.x = 0.25 * env; });
          break;
        }
        case 'angry': {
          // 生氣：弓背、尾巴炸毛豎起、身體壓低
          hips.position.y += 0.06 * env; body.rotation.x = 0;
          body.scale.y *= 1 + 0.12 * env;
          neck.rotation.x = 0.35 * env; tailPuff = 1 + 0.7 * env; tailUp = 1.3; tailWag = Math.sin(t * 9) * 0.1;
          legs.forEach((L) => (L.knee.rotation.x = Math.sin(t * 12 + (L.front ? 0 : 2)) * 0.1 * env));
          break;
        }
        case 'cry': {
          neck.rotation.x = 0.55 * env; head.rotation.z = Math.sin(t * 6) * 0.05; tailUp = 0; blink = 0.25;
          hips.position.y -= 0.05 * env;
          break;
        }
        case 'fall': {
          // 跌倒：往側面翻倒，再慢慢爬起來
          const k = EZ.io(clamp(u / 0.25)) * (1 - EZ.io(clamp((u - 0.75) / 0.25)));
          hips.rotation.z = 1.35 * k; hips.position.y -= 0.18 * k;
          legs.forEach((L) => (L.hip.rotation.x = Math.sin(t * 18 + L.side) * 0.4 * k));
          blink = lerp(1, 0.2, k);
          break;
        }
        case 'wave': case 'hug': case 'give': case 'point': case 'throw': case 'pickup': {
          // 抬起前腳：揮手來回擺，其他是伸出去
          const L = legs[1];
          L.hip.rotation.x = -1.3 * env; L.knee.rotation.x = (act === 'wave' ? 0.6 + Math.sin(tau * 12) * 0.45 : 0.2) * env;
          body.rotation.x = -0.12 * env; hips.position.y -= 0.03 * env;
          if (act === 'hug') { legs[0].hip.rotation.x = -1.1 * env; body.rotation.x = -0.35 * env; }
          if (act === 'pickup') { neck.rotation.x = 0.8 * env * Math.sin(u * Math.PI); L.hip.rotation.x = 0; }
          break;
        }
        case 'talk': {
          head.rotation.x = Math.sin(t * 9) * 0.07; mouth.scale.y = 1;
          break;
        }
        case 'look': {
          head.rotation.y = 0.5 * env;
          break;
        }
        default: {
          // 站著：偶爾東張西望
          head.rotation.y = Math.sin(t * 0.7 + seed) * 0.25;
          neck.rotation.x = Math.sin(t * 0.5 + seed * 2) * 0.06;
        }
      }
    }
    for (const e of eyes) e.scale.y = blink;
    // 尾巴：第一節往上翹，之後每節往後彎並左右擺
    tail[0].rotation.x = -0.5 - tailUp * 0.9;
    tail.forEach((g, i) => {
      if (i) g.rotation.x = 0.22 * tailUp - 0.08;
      g.rotation.z = tailWag * (0.5 + i * 0.2) + Math.sin(t * 3 + i * 0.6) * 0.03 * i;
      g.scale.set(tailPuff, 1, tailPuff);
    });
  }

  return { root, unit, pose, table: TABLE, bones: { Head: head, FistR: mouth }, cat: true, quad: { legs, tail, nod: [neck, head] } };
}
