// 3D 動畫風的人物：three.js 把有骨架的 3D 角色（KayKit「Adventurers」，CC0，vendor/kaykit/License.txt）
// 畫在一張 WebGL 畫布上，再貼回 2D 畫面的角色層。背景、道具、特效、字幕仍是 2D。
// 每一格都用「目前動作 + 動作開始後經過的秒數」直接設定動畫時間（不累加），所以同一個時間點畫出來永遠一樣，匯出影片也一致。
import { CHAR_SCALE, EZ, GROUND, clamp, lerp } from './core.js';
import { SIZES } from './script.js';

const BASE = new URL('../../vendor/kaykit/', import.meta.url).href;
// 角色模型：依配音（男女）與代號固定挑一個
const FEMALE = ['rogue', 'rogue_hooded'], MALE = ['mage', 'barbarian'];
const FEMALE_VOICES = ['woman', 'girl', 'grandma', 'oldwoman', 'old-woman'];

/**
 * 動作 → 動畫片段。loop：循環播放；then：第一段播完接著循環的片段；stride：走路、跑步每一步的距離（角色身高的倍數），
 * 用移動距離決定步伐，腳才不會滑。fit：把整段動畫壓進動作的時間裡。
 */
const CLIPS = {
  idle: { clip: 'Idle', loop: true },
  walk: { clip: 'Walking_A', loop: true, stride: 0.95 },
  sneak: { clip: 'Walking_C', loop: true, stride: 0.7 },
  run: { clip: 'Running_A', loop: true, stride: 1.5 },
  chase: { clip: 'Running_A', loop: true, stride: 1.5 },
  flee: { clip: 'Running_A', loop: true, stride: 1.5 },
  jump: { clip: 'Jump_Full_Short', fit: true },
  wave: { clip: 'Spellcast_Raise', hold: true, wave: true },
  cheer: { clip: 'Cheer', loop: true },
  dance: { clip: 'Cheer', loop: true, dance: true },
  talk: { clip: 'Idle', loop: true, nod: true },
  laugh: { clip: 'Cheer', loop: true },
  cry: { clip: 'Block', hold: true },
  angry: { clip: 'Unarmed_Melee_Attack_Punch_A', loop: true },
  surprised: { clip: 'Hit_A', hold: true },
  think: { clip: 'Idle', loop: true, tilt: true },
  point: { clip: '1H_Ranged_Aiming', hold: true },
  sit: { clip: 'Sit_Floor_Down', then: 'Sit_Floor_Idle' },
  sleep: { clip: 'Lie_Down', then: 'Lie_Idle' },
  fall: { clip: 'Death_A', hold: true },
  spin: { clip: 'Idle', loop: true, spin: true },
  throw: { clip: 'Throw', fit: true },
  pickup: { clip: 'PickUp', fit: true },
  give: { clip: 'Interact', hold: true },
  eat: { clip: 'Use_Item', loop: true },
  hug: { clip: 'Interact', hold: true },
  look: { clip: 'Idle', loop: true },
};
const BLEND = 0.2;
const YAW = 1.05; // 側面偏 30 度朝向鏡頭（3/4 側面），看得到臉

let T = null, loading = null;
const lib = { models: {}, clips: {} };
const pool = new Map(); // 角色 id|模型 → { root, mixer, actions, bones, model }
let renderer = null, scene = null, camera = null;

/** 載入 three.js、角色模型與動畫（只在用到 3D 動畫風時才下載） */
export function load3d() {
  if (loading) return loading;
  if (typeof document === 'undefined') return (loading = Promise.resolve(false));
  loading = (async () => {
    const THREE = await import('../../vendor/three/three.module.min.js');
    const { GLTFLoader } = await import('../../vendor/three/GLTFLoader.js');
    const { clone } = await import('../../vendor/three/SkeletonUtils.js');
    T = { THREE, clone };
    const loader = new GLTFLoader();
    const get = (n) => loader.loadAsync(BASE + n + '.glb');
    const [anims, ...models] = await Promise.all([get('anims'), ...[...FEMALE, ...MALE].map(get)]);
    for (const a of anims.animations) lib.clips[a.name] = a;
    [...FEMALE, ...MALE].forEach((n, i) => { lib.models[n] = models[i].scene; });
    return true;
  })().catch((e) => { console.warn('3D 角色載入失敗', e); return false; });
  return loading;
}
export const ready3d = () => !!T && Object.keys(lib.models).length > 0;

function setup(w, h) {
  const { THREE } = T;
  if (!renderer) {
    const canvas = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(-300, 600, 800);
    scene.add(sun);
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 6000);
    camera.position.set(0, 0, 3000);
  }
  if (renderer.domElement.width !== w || renderer.domElement.height !== h) renderer.setSize(w, h, false);
}

function instance(ch, order) {
  // 同性別的角色依出場順序輪流用不同模型，避免兩個人長得一樣
  const list = FEMALE_VOICES.includes(ch.voice) ? FEMALE : MALE;
  const model = list[order % list.length], key = ch.id + '|' + model;
  if (pool.has(key)) return pool.get(key);
  const { THREE, clone } = T;
  const root = clone(lib.models[model]);
  // 量身高：模型原本的單位換成畫面上的高度（人大約 285 × 大小）
  const box = new THREE.Box3().setFromObject(root);
  const unit = 1 / Math.max(0.01, box.max.y - box.min.y);
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const [name, clip] of Object.entries(lib.clips)) { const a = mixer.clipAction(clip); a.play(); a.enabled = false; actions[name] = a; }
  const bones = {};
  root.traverse((o) => { if (o.isBone) bones[o.name] = o; if (o.isMesh) o.frustumCulled = false; });
  const inst = { root, mixer, actions, bones, unit, model };
  scene.add(root);
  pool.set(key, inst);
  return inst;
}

/** 某個動作在經過 tau 秒時的動畫時間（片段名稱、秒數） */
function clipTime(act, tau, dur, dist, height) {
  const C = CLIPS[act] ?? CLIPS.idle;
  const A = lib.clips[C.clip];
  const len = A?.duration ?? 1;
  if (C.stride) return [C.clip, ((dist / (height * C.stride)) * len) % len];
  if (C.loop) return [C.clip, tau % len];
  if (C.then) { if (tau < len) return [C.clip, tau]; const B = lib.clips[C.then]; return [C.then, (tau - len) % (B?.duration ?? 1)]; }
  if (C.fit) return [C.clip, Math.min(len - 1e-3, tau * Math.max(1, len / Math.max(0.3, dur)))];
  return [C.clip, Math.min(len - 1e-3, tau)];
}

/**
 * 畫全部 3D 人物。states：[{ ch, st }]，只處理人；回傳每個角色的錨點（頭、手、頭頂）給對話框與特效用。
 * ctx 的變換矩陣是目前鏡頭（世界座標 → 畫布），依它設定正交相機，讓 3D 畫面和 2D 背景完全對齊。
 */
export function drawPeople3d(ctx, states, t, drawHeld) {
  const people = states.filter(({ ch }) => ch.kind === 'person');
  const anchors = {};
  if (!ready3d() || !people.length) return anchors;
  const { THREE } = T;
  const cw = ctx.canvas.width, chh = ctx.canvas.height;
  const m = ctx.getTransform();
  // 只畫包住所有人的矩形（畫布像素，取 64 的倍數，尺寸不常變就不用重新配置），比整張畫面省很多
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity;
  for (const { ch, st } of people) {
    const h = 200 * (SIZES[ch.size] ?? 1) * CHAR_SCALE;
    x0 = Math.min(x0, st.x - h * 0.9); x1 = Math.max(x1, st.x + h * 0.9); y0 = Math.min(y0, GROUND - h * 1.5);
  }
  const Q = 64;
  const px0 = clamp(Math.floor((x0 * m.a + m.e) / Q) * Q, 0, cw), px1 = clamp(Math.ceil((x1 * m.a + m.e) / Q) * Q, 0, cw);
  const py0 = clamp(Math.floor((y0 * m.d + m.f) / Q) * Q, 0, chh), py1 = chh;
  if (px1 - px0 < 8 || py1 - py0 < 8) return anchors;
  setup(px1 - px0, py1 - py0);
  // 這個矩形對應的世界座標；three 的 y 朝上，所以世界的 y 取負號
  camera.left = (px0 - m.e) / m.a; camera.right = (px1 - m.e) / m.a;
  camera.top = -((py0 - m.f) / m.d); camera.bottom = -((py1 - m.f) / m.d);
  camera.updateProjectionMatrix();
  for (const inst of pool.values()) inst.root.visible = false;
  const v = new THREE.Vector3();
  const world = (bone) => { bone.getWorldPosition(v); return [v.x, -v.y]; };
  const seen = { f: 0, m: 0 };
  for (const { ch, st } of people) {
    const g = FEMALE_VOICES.includes(ch.voice) ? 'f' : 'm';
    const inst = instance(ch, seen[g]++);
    const S = (SIZES[ch.size] ?? 1) * CHAR_SCALE;
    const height = 200 * S; // 和程式畫的人差不多高（頭頂約 270×大小，Q 版頭比較大所以略矮）
    const k = height * inst.unit;
    const p = st.pose ?? {};
    // 動畫：目前動作與前一個動作交叉淡入
    const tau = st.tau ?? 0, dist = st.dist ?? 0;
    const [name, time] = clipTime(st.act, tau, st.dur ?? 1, dist, height);
    for (const a of Object.values(inst.actions)) a.enabled = false;
    const cur = inst.actions[name];
    let w = 1;
    if (st.prevAct && tau < BLEND) {
      w = EZ.io(tau / BLEND);
      const [pn, pt] = clipTime(st.prevAct, st.prevTau ?? 0, st.prevDur ?? 1, dist, height);
      const pa = inst.actions[pn];
      if (pa && pa !== cur) { pa.enabled = true; pa.setEffectiveWeight(1 - w); pa.time = pt; }
      else w = 1;
    }
    if (cur) { cur.enabled = true; cur.setEffectiveWeight(w); cur.time = time; }
    inst.mixer.update(0);
    // 程式補的動作：說話點頭、思考歪頭、揮手搖動、轉圈、跳舞擺動
    const C = CLIPS[st.act] ?? CLIPS.idle, B = inst.bones;
    if (C.nod && B.head) B.head.rotation.x += Math.sin(t * 9) * 0.06 * (st.talking ? 1 : 0.3);
    if (C.tilt && B.head) B.head.rotation.z += 0.22 * EZ.io(clamp(tau / 0.4));
    if (C.wave && B['upperarm.r']) B['upperarm.r'].rotation.z += Math.sin(tau * 12) * 0.25 * EZ.io(clamp(tau / 0.3));
    // 方向：側面偏向鏡頭；轉身時 sx 從 -1 經過 0 到 1，模型跟著轉過正面
    const sx = p.sx ?? 1;
    let yaw = st.facing * YAW * (Math.abs(sx) < 1 ? sx : Math.sign(sx));
    if (Math.abs(sx) < 1) yaw = st.facing * lerp(-YAW, YAW, (sx + 1) / 2);
    if (C.spin) yaw += EZ.io(clamp(tau / Math.max(0.3, st.dur ?? 1))) * Math.PI * 2;
    if (C.dance) yaw += Math.sin(tau * 4) * 0.5;
    inst.root.rotation.set(0, yaw, 0);
    inst.root.scale.setScalar(k);
    inst.root.position.set(st.x, -GROUND, 0);
    inst.root.visible = true;
    inst.root.updateMatrixWorld(true);
    const head = B.head ? world(B.head) : [st.x, GROUND - height * 0.8];
    const hand = B['handslot.r'] ? world(B['handslot.r']) : B['hand.r'] ? world(B['hand.r']) : [st.x + 40 * st.facing, GROUND - height * 0.4];
    const headR = height * 0.27;
    anchors[ch.id] = { head: [head[0], head[1] - headR * 0.6], hand, top: head[1] - headR * 1.5, scale: S, mouth: [head[0] + headR * 0.4 * st.facing, head[1]] };
  }
  renderer.render(scene, camera);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(renderer.domElement, px0, py0);
  ctx.restore();
  // 手上的道具畫在角色前面
  for (const { ch, st } of people) if (st.hold && anchors[ch.id]) drawHeld(st.hold, anchors[ch.id].hand[0], anchors[ch.id].hand[1], anchors[ch.id].scale, st.facing);
  return anchors;
}
