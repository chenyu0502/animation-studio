// 3D 寫實風的人物：Quaternius「Ultimate Modular Men / Women Pack」（vendor/quaternius/modular/，CC0）。
// 寫實比例（約 1.8 公尺、62 根骨頭），男女各一份共用動畫（anims_men.glb、anims_women.glb，24 段）。
// 只給 3D 寫實風用，不和 3D 動畫風、3D 電影風的 Q 版人物混用；動物沿用 three3d.js 的模型與程式組的動物。
import { EZ, clamp } from '../core.js';
import { assign, modelLoaded, modelScene, skirtRig, three, turnBone, want } from '../three3d.js';

const BASE = new URL('../../../vendor/quaternius/modular/', import.meta.url).href;
const FEMALE = ['girl', 'woman', 'old-woman'], OLD = ['old-man', 'old-woman'], KID = ['boy', 'girl'];

/** [名字關鍵字, 男性模型, 女性模型]：名字寫「警察」「國王」「太空人」…就穿對應的衣服 */
const ROLES = [
  [/太空|外星|科學家|astronaut|space|scientist|alien/i, 'men_spacesuit', 'women_scifi'],
  [/士兵|軍人|警察|警衛|特警|soldier|police|guard|swat/i, 'men_swat', 'women_soldier'],
  [/國王|王子|公主|皇后|女王|騎士|king|prince|princess|queen|knight/i, 'men_king', 'women_medieval'],
  [/女巫|巫師|魔法|法師|witch|wizard|magician|mage/i, 'men_adventurer', 'women_witch'],
  [/探險|冒險|獵人|登山|explorer|adventurer|hunter|hiker/i, 'men_adventurer', 'women_adventurer'],
  [/工人|建築|水電|修理|worker|builder|plumber/i, 'men_worker', 'women_worker'],
  [/農夫|農民|園丁|farmer|gardener/i, 'men_farmer', 'women_worker'],
  [/老闆|經理|上班|老師|校長|總統|市長|業務|記者|律師|醫生|醫師|boss|manager|teacher|office|president|mayor|lawyer|doctor/i, 'men_suit', 'women_suit'],
  [/搖滾|樂團|歌手|龐克|rock|band|singer|punk/i, 'men_punk', 'women_punk'],
  [/海灘|衝浪|游泳|救生|beach|surf|swim|lifeguard/i, 'men_beach', 'women_casual'],
];
const CASUAL = { m: ['men_casual_hoodie', 'men_casual_2', 'men_beach'], f: ['women_casual', 'women_formal', 'women_adventurer'] };
const ELDER = { m: ['men_farmer', 'men_suit'], f: ['women_formal', 'women_suit'] };

/** 角色建立的服裝 → [男性模型, 女性模型]（沒有對應的服裝穿便服） */
const OUTFIT = {
  suit: ['men_suit', 'women_suit'], office: ['men_suit', 'women_suit'], tuxedo: ['men_suit', 'women_formal'], classy: ['men_suit', 'women_formal'],
  dress: ['men_suit', 'women_formal'], skirt: ['men_casual_2', 'women_formal'], worker: ['men_worker', 'women_worker'], outdoor: ['men_adventurer', 'women_adventurer'],
  soldier: ['men_swat', 'women_soldier'], uniform: ['men_swat', 'women_soldier'], knight: ['men_king', 'women_medieval'], mage: ['men_adventurer', 'women_witch'],
  street: ['men_punk', 'women_punk'], sport: ['men_beach', 'women_casual'], soccer: ['men_beach', 'women_casual'], swimsuit: ['men_beach', 'women_casual'], basketball: ['men_beach', 'women_casual'], doctor: ['men_suit', 'women_suit'], cowboy: ['men_farmer', 'women_adventurer'],
};
function choices(ch) {
  const f = ch.look ? ch.look.gender === 'female' : FEMALE.includes(ch.voice);
  const o = ch.look && OUTFIT[ch.look.outfit];
  if (o) return [f ? o[1] : o[0]];
  const role = ROLES.find(([re]) => re.test(ch.name ?? ''));
  if (role) return [f ? role[2] : role[1]];
  if (OLD.includes(ch.voice)) return f ? ELDER.f : ELDER.m;
  return f ? CASUAL.f : CASUAL.m;
}

/**
 * 寫實人物沒有泳裝模型：男生用海灘裝（打赤膊＋短褲），短褲換成泳褲的顏色；
 * 女生用休閒裝，上衣換成泳衣的顏色，長褲和鞋子換成膚色（光腿、打赤腳）
 */
function recolorOf(ch, model) {
  const L = ch.look;
  if (L?.outfit !== 'swimsuit') return null;
  const skin = L.skin ?? '#f3c6a5';
  if (model === 'men_beach') return { Red_Dark: L.main, LightBrown: skin };
  if (model === 'women_casual') return { White: L.main, Grey: skin, Orange: skin };
  return null;
}

/** 整個卡司一起分配：人物換成寫實模型（同一清單依出場順序輪流），動物照 3D 電影風的分配 */
const casting = new Map();
/** 戴蛙鏡和呼吸管（劇本裡潛水的人，looks 的 snorkel 配件） */
const diveOf = (ch) => (ch.look?.accessories ?? []).includes('snorkel');
export function realAssign(cast) {
  const sig = cast.map((c) => `${c.id}:${c.kind}:${c.species ?? ''}:${c.breed ?? ''}:${c.voice}:${c.name}:${c.look?.gender ?? ''}:${c.look?.outfit ?? ''}:${c.look?.skin ?? ''}:${c.look?.main ?? ''}:${c.wear ? JSON.stringify(c.wear) : ''}:${diveOf(c)}`).join('|');
  if (casting.has(sig)) return casting.get(sig);
  const base = assign(cast, true), out = new Map(), used = new Map();
  let n = 0;
  for (const ch of cast) {
    if (ch.kind !== 'person') { if (base.has(ch.id)) out.set(ch.id, base.get(ch.id)); continue; }
    const list = choices(ch);
    const pick = list.find((m) => !used.has(m)) ?? list[(used.get(list[0]) ?? 0) % list.length];
    used.set(pick, (used.get(pick) ?? 0) + 1);
    const f = pick.startsWith('women');
    out.set(ch.id, { real: true, file: 'modular/' + pick, model: pick, anims: f ? 'anims_women' : 'anims_men', animal: false, order: n++,
      kid: KID.includes(ch.voice), skin: ch.look?.skin ?? null, recolor: recolorOf(ch, pick), lookKey: (ch.look?.skin ?? '') + JSON.stringify(recolorOf(ch, pick)) + (ch.wear ? JSON.stringify(ch.wear) : '') + (diveOf(ch) ? ':dive' : ''), wear: ch.wear ?? null, dive: diveOf(ch) });
  }
  casting.set(sig, out);
  return out;
}

// ---------------------------------------------------------------- 動作 → 動畫片段（欄位意義同 three3d.js 的 PEOPLE_CLIPS）
// stride：每個循環前進的距離（2D 身高的倍數；寫實人物 1.72 公尺、2D 身高對應 1.55 公尺，所以是量到的「步距／身高」× 1.11）
// 兩套動畫合在一起用：模型附的 24 段（揮手、指人、受擊…），加上「Universal Animation Library」1、2 代免費版轉到這副骨架的 24 段
// （anims_*_ual.glb，tools/ual-retarget.html 轉的：走、跑、蹲著走、跳、坐、跳舞、說話、吃東西、雙手抱胸、搖頭、丟東西、撿東西、躺下…）。
// 同名的片段（Interact、Roll）用模型附的。手上沒有槍時「持槍指向」就是伸手指人。
export const REAL_CLIPS = {
  idle: { clip: 'Idle_Loop', loop: true },
  walk: { clip: 'Walk_Loop', loop: true, stride: 0.93 },
  sneak: { clip: 'Crouch_Fwd_Loop', loop: true, stride: 1.04 },
  run: { clip: 'Jog_Fwd_Loop', loop: true, stride: 1.64 },
  chase: { clip: 'Sprint_Loop', loop: true, stride: 1.52 },
  flee: { clip: 'Sprint_Loop', loop: true, stride: 1.52 },
  jump: { clip: 'Jump', fit: true, hop: true },
  wave: { clip: 'Wave', loop: true },
  board: { clip: 'Idle_Loop', loop: true }, // 上車：在車門前站好，接著踏上車（之後不畫）
  cheer: { clip: 'Wave', loop: true, hop: true },
  dance: { clip: 'Dance_Loop', loop: true },
  talk: { clip: 'Idle_Talking_Loop', loop: true },
  laugh: { clip: 'Idle_Talking_Loop', loop: true, nod: true },
  cry: { clip: 'HitRecieve_2', still: 0.3, droop: true },
  angry: { clip: 'Idle_No_Loop', loop: true },
  surprised: { clip: 'Hit_Chest', hold: true, settle: true },
  think: { clip: 'Idle_FoldArms_Loop', loop: true, tilt: true },
  shrug: { clip: 'Idle_Loop', loop: true, shrug: true },
  photo: { clip: 'Idle_Loop', loop: true, camera: true },
  point: { clip: 'Idle_Gun_Pointing', loop: true },
  sit: { clip: 'Sitting_Enter', hold: true, seat: true, blend: 0.45 },
  // 坐著做的動作（compile.js 的 seatedAct）：說話、笑換成坐著說話的動畫；揮手只取左手臂（這套的揮手是舉左手）那幾根骨頭的揮手動畫，疊在坐姿上
  'seat:talk': { clip: 'Sitting_Talking_Loop', loop: true },
  'seat:laugh': { clip: 'Sitting_Talking_Loop', loop: true },
  'seat:wave': { clip: 'Wave', loop: true, mask: 'armL' },
  sleep: { clip: 'LayToIdle', still: 0.02, blend: 0.45 },
  fall: { clip: 'Death01', hold: true, blend: 0.45 },
  spin: { clip: 'Idle_Loop', loop: true, spin: true },
  throw: { clip: 'OverhandThrow', fit: true },
  pickup: { clip: 'PickUp_Table', fit: true },
  open: { clip: 'PickUp_Table', fit: true }, // 打開箱子、禮物：彎腰伸手
  give: { clip: 'Interact', still: 0.4 },
  eat: { clip: 'Consume', loop: true },
  hug: { clip: 'Interact', still: 0.4 },
  look: { clip: 'Idle_Loop', loop: true },
  duck: { clip: 'Crouch_Idle_Loop', loop: true },
  build: { clip: 'Crouch_Idle_Loop', loop: true, build: 0.9 }, // 堆沙堡：蹲著，兩手往前輪流拍沙子
  roll: { clip: 'Walk_Carry_Loop', loop: true, stride: 0.92 },
  lift: { clip: 'Wave', still: 0.5 },
  kick: { clip: 'Kick_Right', fit: true },
  dribble: { clip: 'Walk_Loop', loop: true, stride: 0.93 }, // 運球：拍球的手由 three3d.js 的 applyPose 補
  jetski: { clip: 'Sitting_Enter', hold: true, ride: true },
  kayak: { clip: 'Sitting_Enter', hold: true, ride: true, paddle: true },
  pedalboat: { clip: 'Sitting_Enter', hold: true, ride: true, pedal: true },
  tow: { clip: 'Sitting_Enter', hold: true, ride: true },
  bananaboat: { clip: 'Sitting_Enter', hold: true, ride: true },
  sup: { clip: 'Idle_Loop', loop: true, sup: true },
  surf: { clip: 'Idle_Loop', loop: true, surf: true },
  flykite: { clip: 'Idle_Loop', loop: true },
  volley: { clip: 'Idle_Loop', loop: true, shoot: true }, // 打排球：雙手往上推
  shoot: { clip: 'Jump', fit: true, hop: true, shoot: true }, // 投籃：跳起來，雙手往上推
  trick: { clip: 'Idle_Loop', loop: true }, // 足球花式：腳和上身由 applyPose 依 st.legKick 擺
  swim: { clip: 'Swim_Fwd_Loop', loop: true }, // 游泳：UAL 的自由式（身體本來就是平的）
};

/** 程式補的動作：跳躍、歡呼離地的高度（身高的倍數）、哭的時候低頭。seat：這個動作要放椅子 */
export function realExtra(inst, st) {
  const C = REAL_CLIPS[st.act] ?? REAL_CLIPS.idle, tau = st.tau ?? 0, dur = Math.max(0.3, st.dur ?? 1);
  // 用 turnBone 疊加：下一格 applyPose 會先放回動畫的值，低頭才不會一格比一格低
  if (C.droop && inst.bones.Head) turnBone(inst, inst.bones.Head, 1, 0, 0, 0.45 * EZ.io(clamp(tau / 0.4)));
  if (!C.hop) return 0;
  if (C.loop) return Math.abs(Math.sin(tau * Math.PI * 2.2)) * 0.12;
  // 跳躍片段是原地跳（起跳蹲、空中、落地），離地高度只加在中間騰空的那段
  return Math.sin(Math.PI * clamp((tau / dur - 0.16) / 0.36)) * 0.3;
}

// ---------------------------------------------------------------- 載入
const lib = { models: {}, anims: {}, pending: {} };
let onLoad = null;
export const onRealLoaded = (fn) => { onLoad = fn; };
const loadGlb = (name) => (lib.pending[name] ??= three().loader.loadAsync(BASE + name + '.glb'));
export function realWant(a) {
  if (realLoaded(a)) return Promise.resolve(true);
  if (!three()) return Promise.resolve(false);
  return Promise.all([loadGlb(a.model), loadGlb(a.anims), loadGlb(a.anims + '_ual'), wantsBag(a) ? want(BAG) : null]).then(([m, an, ual]) => {
    lib.models[a.model] = m.scene;
    lib.anims[a.anims] ??= Object.fromEntries([...ual.animations, ...an.animations].map((c) => [c.name, c]));
    onLoad?.();
    return true;
  }).catch((e) => { console.warn('3D 寫實人物載入失敗', a.model, e); return false; });
}
// 揹書包（劇本的 wear）：用 Ultimate RPG Items 的背包模型（items/backpack），綁在胸口的骨頭上
const BAG = 'items/backpack';
const wantsBag = (a) => (a.wear ?? []).some((w) => w.kind === 'backpack');
export const realLoaded = (a) => !!lib.models[a.model] && !!lib.anims[a.anims] && (!wantsBag(a) || modelLoaded(BAG));

// 有裙子的模型：裙子網格的材質名稱
const REAL_SKIRT = { women_formal: 'LimeGreen' };

// 有些模型附了武器（手槍、劍），日常劇情用不到，拿掉
const WEAPON = /^(Pistol|Sword)/;

/** 複製一個寫實人物：骨架、動畫混合器；介面和 three3d.js 的 makeInstance 一樣，applyPose、poseYaw 可以直接用 */
export function realInstance(a) {
  const { THREE, clone } = three();
  const root = clone(lib.models[a.model]);
  const rm = [];
  root.traverse((o) => { if (WEAPON.test(o.name)) rm.push(o); });
  for (const o of rm) o.parent?.remove(o);
  const box = new THREE.Box3().setFromObject(root);
  const unit = 1 / Math.max(0.01, box.max.y - box.min.y);
  const clips = lib.anims[a.anims];
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const [name, clip] of Object.entries(clips)) { const ac = mixer.clipAction(clip); ac.play(); ac.enabled = false; actions[name] = ac; }
  const bones = {};
  const skin = a.skin ? new THREE.Color(a.skin) : null;
  root.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.castShadow = true; o.receiveShadow = true;
    if (skin && o.material?.name === 'Skin') { o.material = o.material.clone(); o.material.color.copy(skin); }
    const rc = a.recolor?.[o.material?.name];
    if (rc) { o.material = o.material.clone(); o.material.color.set(rc); }
  });
  if (wantsBag(a) && modelLoaded(BAG) && bones.Chest) {
    // 預設姿勢下量：背包貼在背後（模型面向 +z，背是身體的最後面），上緣在胸口骨頭附近，高約身高的 0.26
    root.updateMatrixWorld(true);
    const H = box.max.y - box.min.y, chest = bones.Chest.getWorldPosition(new THREE.Vector3());
    let back = Infinity;
    const v = new THREE.Vector3();
    root.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      for (let i = 0; i < o.geometry.attributes.position.count; i += 3) { o.getVertexPosition(i, v); o.localToWorld(v); if (Math.abs(v.y - chest.y) < H * 0.08 && Math.abs(v.x - chest.x) < H * 0.08) back = Math.min(back, v.z); }
    });
    const src = modelScene(BAG).clone(), bb = new THREE.Box3().setFromObject(src), bs = bb.getSize(new THREE.Vector3());
    const k = (H * 0.26) / bs.y, bag = new THREE.Group();
    src.position.set(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -bb.min.z); // 背包的背面（貼身那面，模型的 -z）在原點，轉半圈後口袋朝後
    bag.add(src); bag.rotation.y = Math.PI; bag.scale.setScalar(k);
    const color = a.wear.find((w) => w.kind === 'backpack').color;
    src.traverse((o) => { if (!o.isMesh) return; o.castShadow = true; if (o.material?.name !== 'Gold' && color) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(color), 0.75); } });
    bag.position.set(chest.x, chest.y - H * 0.06, (Number.isFinite(back) ? back : chest.z - H * 0.06) + H * 0.005);
    root.add(bag); bag.updateMatrixWorld(true); bones.Chest.attach(bag);
  }
  if (a.dive && bones.Head) root.updateMatrixWorld(true), bones.Head.attach(diveGear(THREE, root, bones.Head, box));
  // 洋裝的裙子是素材本身的網格，坐下時大腿會從裙子前面穿出來：和程式做的裙子一樣，坐下時改成蓋在腿上（three3d.js 的 skirtRig）
  let rig = null;
  const skirtMat = REAL_SKIRT[a.model], idle = actions[REAL_CLIPS.idle.clip];
  if (skirtMat && idle && bones.Hips) {
    let sk = null;
    root.traverse((o) => { if (o.isSkinnedMesh && o.material?.name === skirtMat) sk = o; });
    if (sk) {
      idle.enabled = true; idle.setEffectiveWeight(1); idle.time = 0; mixer.update(0); root.updateMatrixWorld(true);
      const copy = new THREE.Mesh(sk.geometry.clone(), sk.material);
      copy.visible = false; copy.castShadow = true; copy.frustumCulled = false;
      bones.Hips.add(copy);
      rig = skirtRig(THREE, copy, bones.Hips, bones, box.max.y - box.min.y, sk);
      idle.enabled = false; mixer.update(0); root.updateMatrixWorld(true);
    }
  }
  // spec.stride：小孩縮小了，步伐跟著縮（clipTime 依身高算步數）
  return { skirtRig: rig, look: null, root, mixer, actions, bones, unit, clips, table: REAL_CLIPS, animal: false, real: true, spec: { stride: a.kid ? 0.74 : 1 } };
}

/**
 * 潛水的蛙鏡和呼吸管：預設姿勢下量頭的位置（頭骨頭以上的頂點：最前面是臉、最上面是頭頂），做在世界座標，再掛到頭的骨頭上。
 * 模型面向 +z：蛙鏡蓋住眼睛（淡藍半透明的鏡片、深色框），頭帶繞過後腦，黃色呼吸管從嘴邊沿著左臉往上伸過頭頂
 */
function diveGear(THREE, root, head, box) {
  const H = box.max.y - box.min.y, hp = head.getWorldPosition(new THREE.Vector3()), v = new THREE.Vector3();
  let front = -Infinity, top = hp.y;
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    for (let i = 0; i < o.geometry.attributes.position.count; i += 2) {
      o.getVertexPosition(i, v); o.localToWorld(v);
      if (v.y < hp.y || Math.abs(v.x - hp.x) > H * 0.09) continue;
      top = Math.max(top, v.y);
      if (v.y < hp.y + H * 0.13) front = Math.max(front, v.z);
    }
  });
  const hh = Math.max(H * 0.1, top - hp.y);
  if (!Number.isFinite(front)) front = hp.z + hh * 0.5;
  const eyeY = hp.y + hh * 0.52, cz = front - hh * 0.5;
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#2b2d42', roughness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: '#a8dcff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.5 });
  const tubeM = new THREE.MeshStandardMaterial({ color: '#ffb703', roughness: 0.45 });
  const box3 = (m, p, sc) => { const o = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); o.position.set(...p); o.scale.set(...sc); g.add(o); return o; };
  const w = hh * 0.36, h = hh * 0.13, b = hh * 0.04, z = front - hh * 0.02;
  for (const [px, py, sx, sy] of [[0, h + b / 2, w * 2 + b * 2, b], [0, -h - b / 2, w * 2 + b * 2, b], [-w - b / 2, 0, b, h * 2], [w + b / 2, 0, b, h * 2]]) box3(dark, [hp.x + px, eyeY + py, z], [sx, sy, hh * 0.12]);
  glass.opacity = 0.3; glass.depthWrite = false;
  box3(glass, [hp.x, eyeY, z + hh * 0.04], [w * 2, h * 2, hh * 0.02]);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 28), dark);
  strap.position.set(hp.x, eyeY, cz); strap.rotation.x = Math.PI / 2; strap.scale.set(hh * 0.52, hh * 0.56, hh * 0.52); g.add(strap);
  const pts = [[0.05, -0.12, 0.02], [0.22, -0.16, -0.12], [0.45, -0.05, -0.42], [0.47, 0.45, -0.5], [0.45, 1.25, -0.55]].map(([x, y, z]) => new THREE.Vector3(hp.x + x * hh, eyeY - hh * 0.25 + y * hh, front + z * hh));
  for (let i = 0; i < pts.length - 1; i++) {
    const d = pts[i + 1].clone().sub(pts[i]);
    const o = new THREE.Mesh(new THREE.CylinderGeometry(hh * 0.045, hh * 0.045, d.length(), 10), tubeM);
    o.position.copy(pts[i]).add(pts[i + 1]).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(o);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  root.add(g);
  g.updateMatrixWorld(true);
  return g;
}
