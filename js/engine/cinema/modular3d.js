// 3D 寫實風的人物：Quaternius「Ultimate Modular Men / Women Pack」（vendor/quaternius/modular/，CC0）。
// 寫實比例（約 1.8 公尺、62 根骨頭），男女各一份共用動畫（anims_men.glb、anims_women.glb，24 段）。
// 只給 3D 寫實風用，不和 3D 動畫風、3D 電影風的 Q 版人物混用；動物沿用 three3d.js 的模型與程式組的動物。
import { EZ, clamp } from '../core.js';
import { assign, three } from '../three3d.js';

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
  street: ['men_punk', 'women_punk'], sport: ['men_beach', 'women_casual'], doctor: ['men_suit', 'women_suit'], cowboy: ['men_farmer', 'women_adventurer'],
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

/** 整個卡司一起分配：人物換成寫實模型（同一清單依出場順序輪流），動物照 3D 電影風的分配 */
const casting = new Map();
export function realAssign(cast) {
  const sig = cast.map((c) => `${c.id}:${c.kind}:${c.species ?? ''}:${c.breed ?? ''}:${c.voice}:${c.name}:${c.look?.gender ?? ''}:${c.look?.outfit ?? ''}:${c.look?.skin ?? ''}`).join('|');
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
      kid: KID.includes(ch.voice), skin: ch.look?.skin ?? null, lookKey: ch.look?.skin ?? '' });
  }
  casting.set(sig, out);
  return out;
}

// ---------------------------------------------------------------- 動作 → 動畫片段（欄位意義同 three3d.js 的 PEOPLE_CLIPS）
// 這套動畫沒有跳、歡呼、坐、撿東西：跳用跑步的騰空姿勢加上程式補的離地高度（hop），坐、蹲用翻滾起身前的蹲姿，
// 撿東西、遞東西用「互動」伸手的姿勢，睡覺、跌倒用倒地。手上沒有槍時「持槍指向」就是伸手指人。
export const REAL_CLIPS = {
  idle: { clip: 'Idle_Neutral', loop: true },
  walk: { clip: 'Walk', loop: true, stride: 0.75 },
  sneak: { clip: 'Walk', loop: true, stride: 0.55 },
  run: { clip: 'Run', loop: true, stride: 1.4 },
  chase: { clip: 'Run', loop: true, stride: 1.4 },
  flee: { clip: 'Run', loop: true, stride: 1.4 },
  jump: { clip: 'Run', still: 0.3, hop: true },
  wave: { clip: 'Wave', loop: true },
  cheer: { clip: 'Wave', loop: true, hop: true },
  dance: { clip: 'Wave', loop: true, dance: true },
  talk: { clip: 'Idle_Neutral', loop: true, nod: true },
  laugh: { clip: 'Idle_Neutral', loop: true, nod: true },
  cry: { clip: 'HitRecieve_2', still: 0.3, droop: true },
  angry: { clip: 'Punch_Right', loop: true },
  surprised: { clip: 'HitRecieve', hold: true },
  think: { clip: 'Idle_Neutral', loop: true, tilt: true },
  point: { clip: 'Idle_Gun_Pointing', loop: true },
  sit: { clip: 'Roll', still: 0.85 },
  sleep: { clip: 'Death', hold: true },
  fall: { clip: 'Death', hold: true },
  spin: { clip: 'Idle_Neutral', loop: true, spin: true },
  throw: { clip: 'Punch_Right', fit: true },
  pickup: { clip: 'Roll', still: 0.85 },
  give: { clip: 'Interact', still: 0.4 },
  eat: { clip: 'Interact', still: 0.4, nod: true },
  hug: { clip: 'Interact', still: 0.4 },
  look: { clip: 'Idle', loop: true },
  duck: { clip: 'Roll', still: 0.85 },
  roll: { clip: 'Roll', loop: true },
  lift: { clip: 'Wave', still: 0.5 },
  kick: { clip: 'Kick_Right', fit: true },
};

/** 程式補的動作：跳躍、歡呼離地的高度（身高的倍數）、哭的時候低頭 */
export function realExtra(inst, st) {
  const C = REAL_CLIPS[st.act] ?? REAL_CLIPS.idle, tau = st.tau ?? 0, dur = Math.max(0.3, st.dur ?? 1);
  if (C.droop && inst.bones.Head) inst.bones.Head.rotation.x += 0.45 * EZ.io(clamp(tau / 0.4));
  if (!C.hop) return 0;
  if (C.loop) return Math.abs(Math.sin(tau * Math.PI * 2.2)) * 0.12;
  return Math.sin(Math.PI * clamp(tau / dur)) * 0.35;
}

// ---------------------------------------------------------------- 載入
const lib = { models: {}, anims: {}, pending: {} };
let onLoad = null;
export const onRealLoaded = (fn) => { onLoad = fn; };
const loadGlb = (name) => (lib.pending[name] ??= three().loader.loadAsync(BASE + name + '.glb'));
export function realWant(a) {
  if (realLoaded(a)) return Promise.resolve(true);
  if (!three()) return Promise.resolve(false);
  return Promise.all([loadGlb(a.model), loadGlb(a.anims)]).then(([m, an]) => {
    lib.models[a.model] = m.scene;
    lib.anims[a.anims] ??= Object.fromEntries(an.animations.map((c) => [c.name, c]));
    onLoad?.();
    return true;
  }).catch((e) => { console.warn('3D 寫實人物載入失敗', a.model, e); return false; });
}
export const realLoaded = (a) => !!lib.models[a.model] && !!lib.anims[a.anims];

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
  });
  return { look: null, root, mixer, actions, bones, unit, clips, table: REAL_CLIPS, animal: false, real: true };
}
