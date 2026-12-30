// 3D 電影風的一格畫面：整個世界都是 3D（engine/cinema/world.js），攝影機由自動導演決定（director.js），
// 有 3D 模型的人物與動物用骨架動畫（three3d.js），其他動物、道具用 2D 畫在小畫布上當看板放進 3D 世界；
// 後製有景深、泛光、ACES 色調；最後把特效、對話框、字幕、暗角疊在 2D 畫面上。
// 時間軸、劇本、聲音和其他畫風共用（compile.js），所以每個畫風都能拍同一份劇本。
import { RIDES, makeDome, makeSandbox, makeSeesaw, makeSlide, makeSpringer, makeSwing, ropeLine, setSandbox, setSwing } from '../rides.js';
import { ANIMAL_SCALE, CHAR_SCALE, FPS, GROUND, H, RNG, W, clamp, lerp, seg, EZ } from '../core.js';
import { NOSE, SEATS, SEAT_H, SIZES, sizeK } from '../script.js';
import { BANANA, HOOP, TOW, charState, flying, groundProps, rimOf, stageX } from '../compile.js';
import { drawCharacter } from '../rig.js';
import { drawEffect, drawProp, fxDuration, partK, propFoot } from '../things.js';
import { propM, propM3d } from '../propsize.js';
import { captionRect, drawBubble, drawCaption, makePainter } from '../painter.js';
import { ANIMALS, applyNudge, dunkBody, dunkSide, brightFood, KAYAK_STROKE, supLift, PEDAL_STROKE, swimBody, applyPose, assign, gripBars, gripRopes, rideAnimal, liftLying, lookTargets, load3d, tiltRide, seatPelvis, setPhase, makeInstance, modelLoaded, modelScene, poseYaw, three, want } from '../three3d.js';
import { PROPS3D, heldProp, props3dFiles } from './props3d.js';
import { makeToy3d, turnPage } from './toys3d.js';
import { BALLS3D, BALL_DY, BALL_R, DISC_DY, DISC_R, DISC_TILT, makeBall3d } from './balls3d.js';
import { CREATURES } from '../creatures3d.js';
import { EXTRA_PROPS } from '../fluent.js';
import { buildWorld, makeBeachMat, makeSandcastle, makeSnowman, setSandcastle } from './world.js';
import { makeCat } from './cat3d.js';
import { BEASTS, beastOf, makeBeast } from './beasts3d.js';
import { CRITTERS, critterLift } from '../critters.js';
import { SPECIES } from '../species.js';
import { planShots, shotCamera } from './director.js';
// 素材的網址要從這個檔案的位置算（模型載入器的相對路徑是從網頁算的：網站放在 /animate/ 底下時會差一層，抓到首頁）
const VENDOR = new URL('../../../vendor/', import.meta.url).href;

/** 2D 世界座標的像素換成公尺：人在 2D 裡高 200×CHAR_SCALE 像素，3D 裡是 1.55 公尺，兩邊比例一致，擁抱、遞東西的距離才對得上 */
const U = (200 * CHAR_SCALE) / 1.55;
// 購物車裡的東西放在籃子底板上（公尺，toys3d.js 的 cart 底板高 0.42）
const CART_M = 0.44;
const PERSON_H = 1.55;
const toX = (x) => (x - W / 2) / U;
/**
 * 角色的 x：舞台內和 toX 一樣；超出舞台（劇本寫在畫面外、晚一點才走進來或已經走掉的角色）的那一段放大 OFF_K 倍。
 * 3D 鏡頭有透視又斜著拍，看得到的範圍比 2D 寬，原本的畫面外位置還在鏡頭裡；放大後走進來時位置仍然連續
 */
const OFF_K = 4;
const charX = (x) => toX(x < 0 ? x * OFF_K : x > W ? W + (x - W) * OFF_K : x);
/** 每個角色在深度上錯開一點，站在一起時不會穿在一起 */
const LANE = [0, -0.28, 0.22, -0.5, 0.4, -0.14, 0.32, -0.4];
/** 角色的前後位置：雷龍這種特別高大的動物站最後面，才不會擋住其他角色 */
const laneZ = (ch, i) => ((CRITTERS[ch?.critter]?.h ?? 0) >= 280 ? -0.8 : LANE[i % LANE.length]);
/** 運球過人：換手時往旁邊（離對方那一排遠的那邊）跨開，和對方至少隔 SWERVE 公尺再切過去，過了之後回到原本那一排 */
const SWERVE = 0.65, DRIB_Z = 0.26;
let swerveChars = [];
function swerveZ(ch, i, st) {
  if (!st?.swerve?.k) return 0;
  const j = swerveChars.findIndex((c) => c.id === st.swerve.from);
  if (j < 0) return 0;
  const me = laneZ(ch, i), other = laneZ(swerveChars[j], j), d = me - other;
  return (d >= 0 ? 1 : -1) * Math.max(0, SWERVE - Math.abs(d)) * st.swerve.k;
}

let P = null, loading = null;
/** 載入 three.js、後製模組與角色共用動畫 */
export function loadCinema() {
  if (loading) return loading;
  if (typeof document === 'undefined') return (loading = Promise.resolve(false));
  loading = (async () => {
    if (!(await load3d())) return false;
    const base = '../../../vendor/three/addons/';
    const [{ EffectComposer }, { RenderPass }, { BokehPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
      import(base + 'postprocessing/EffectComposer.js'), import(base + 'postprocessing/RenderPass.js'), import(base + 'postprocessing/BokehPass.js'),
      import(base + 'postprocessing/UnrealBloomPass.js'), import(base + 'postprocessing/OutputPass.js'),
    ]);
    P = { EffectComposer, RenderPass, BokehPass, UnrealBloomPass, OutputPass };
    await Promise.all([loadInterior(), loadScenery()]);
    return true;
  })().catch((e) => { console.warn('3D 電影風載入失敗', e); return false; });
  return loading;
}
export const cinemaReady = () => !!P && !!three();

// 客廳的家具：Quaternius「Ultimate House Interior Pack」（vendor/quaternius/interior/，CC0）。
// 載入後把每個模型的底部中心移到原點，world.js 依名稱複製擺放；載入失敗時客廳用程式畫的家具。
export const INTERIOR = ['couch_medium1', 'chair_1', 'table_roundlarge', 'bookshelf', 'light_floor1', 'houseplant_6', 'houseplant_7',
  'door_1', 'drawer_1', 'carpet_2', 'light_desk', 'shelf_small1', 'trashcan_small1', 'window_large1'];
const interior = new Map();
async function loadInterior() {
  const { THREE, loader } = three();
  await Promise.all(INTERIOR.map((n) => loader.loadAsync(VENDOR + `quaternius/interior/${n}.glb`).then((g) => {
    const box = new THREE.Box3().setFromObject(g.scene), c = box.getCenter(new THREE.Vector3());
    g.scene.position.set(-c.x, -box.min.y, -c.z);
    const o = new THREE.Group(); o.add(g.scene);
    o.traverse((m) => { if (m.isMesh) m.userData.shared = true; }); // 換場景時不要把共用的幾何、材質丟掉
    interior.set(n, o);
  }).catch((e) => console.warn('家具載入失敗', n, e))));
}
// 戶外場景的樹、灌木、石頭、仙人掌、路燈、蘑菇：Quaternius「Ultimate Nature Pack」（nature/）、「Modular Streets Pack」（streets/）、「Ultimate Platformer Pack」（items/mushroom），CC0。
// 一樣把底部中心移到原點，另外記下模型高度（userData.h），world.js 依名稱複製、縮放到要的高度；載入失敗時用程式畫的。
const n5 = (base, n = 5) => Array.from({ length: n }, (_, i) => `${base}_${i + 1}`);
export const SCENERY = [
  ...n5('nature/commontree'), ...n5('nature/commontree_snow', 3), ...n5('nature/pinetree'), ...n5('nature/pinetree_snow'),
  ...n5('nature/palmtree', 4), ...n5('nature/cactus'), ...n5('nature/bush', 2), ...n5('nature/bush_snow', 2), ...n5('nature/rock', 4), ...n5('nature/rock_snow', 3),
  'nature/woodlog_moss', 'nature/treestump_moss', 'streets/streetlight_single', 'oga/bench', 'items/mushroom',
  ...['apple', 'apple_green', 'orange', 'tomato', 'lettuce_whole', 'pumpkin'].map((n) => 'food/' + n), // 超市的蔬果攤
];
/** 模型檔：oga/ 開頭的在 vendor/oga/（OpenGameArt），其他在 vendor/quaternius/；YAW：正面不是朝 +z 的先轉正 */
export const sceneryUrl = (n) => VENDOR + (n.startsWith('oga/') ? `${n}.glb` : `quaternius/${n}.glb`);
const SCENERY_YAW = { 'oga/bench': Math.PI / 2 };
const scenery = new Map();
async function loadScenery() {
  const { THREE, loader } = three();
  await Promise.all(SCENERY.map((n) => loader.loadAsync(sceneryUrl(n)).then((g) => {
    if (SCENERY_YAW[n]) { const inner = g.scene; g.scene = new THREE.Group(); g.scene.add(inner); inner.rotation.y = SCENERY_YAW[n]; g.scene.updateMatrixWorld(true); }
    const box = new THREE.Box3().setFromObject(g.scene), c = box.getCenter(new THREE.Vector3());
    g.scene.position.set(-c.x, -box.min.y, -c.z);
    const o = new THREE.Group(); o.add(g.scene);
    // FBX 轉來的顏色偏暗（漫射色乘了 0.64）、帶金屬感：調亮、拿掉金屬感
    const seen = new Set();
    o.traverse((m) => {
      if (!m.isMesh) return;
      m.userData.shared = true; m.castShadow = true; m.receiveShadow = true;
      for (const t of [m.material].flat()) if (t && !seen.has(t)) { seen.add(t); if (!brightFood(n, t) && !n.startsWith('oga/')) t.color?.multiplyScalar(1.45); t.metalness = 0; t.roughness = 0.9; t.flatShading = true; t.needsUpdate = true; }
    });
    o.userData.h = box.max.y - box.min.y;
    scenery.set(n.split('/')[1], o);
  }).catch((e) => console.warn('場景模型載入失敗', n, e))));
}
// 城市的建築：Quaternius「Buildings Pack」（buildings/，CC0）。只有城市場景才載入（用 three3d.js 的 want，載入完成會重畫）；還沒載入時用程式畫的方塊大樓
export const CITY_BUILDINGS = ['building1_large', 'building1_small', 'building2_large', 'building2_small', 'building3_big', 'building3_small', 'building4'].map((n) => 'buildings/' + n);
const cityKit = () => new Map(CITY_BUILDINGS.filter((f) => modelLoaded(f)).map((f) => [f.slice(10), modelScene(f)]));
/** 匯出前：等劇本用到的模型都載入 */
export async function prepareCinema(cast, props = [], scene = null) {
  if (!(await loadCinema())) return false;
  await Promise.all([...[...rolesOf(cast).values()].filter((a) => a.file).map(wantActor), ...props3dFiles(props).map((f) => want(f)), ...(scene === 'city' ? CITY_BUILDINGS.map((f) => want(f)) : [])]);
  return true;
}

// ---------------------------------------------------------------- 狀態（換劇本時重建）
let gl = null; // { renderer, composer, bokeh, bloom, camera, w, h }
let stage = null; // { key, scene, world, actors, sprites, shots, model }

function setupGL(w, h) {
  const { THREE } = three();
  if (!gl) {
    const canvas = document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const camera = new THREE.PerspectiveCamera(36, W / H, 0.1, 500);
    gl = { renderer, camera, w: 0, h: 0, scene: null };
  }
  if (gl.w !== w || gl.h !== h || gl.scene !== stage.scene) {
    gl.renderer.setSize(w, h, false);
    const composer = new P.EffectComposer(gl.renderer);
    composer.setSize(w, h);
    composer.addPass(new P.RenderPass(stage.scene, gl.camera));
    gl.bokeh = new P.BokehPass(stage.scene, gl.camera, { focus: 6, aperture: 0.001, maxblur: 0.008 });
    composer.addPass(gl.bokeh);
    gl.bloom = new P.UnrealBloomPass(new THREE_V2(w, h), 0.2, 0.55, 0.92);
    composer.addPass(gl.bloom);
    composer.addPass(new P.OutputPass());
    gl.composer?.dispose?.();
    Object.assign(gl, { composer, w, h, scene: stage.scene });
  }
}
const THREE_V2 = function (x, y) { return new (three().THREE.Vector2)(x, y); };

function dispose(obj) {
  obj.traverse((o) => {
    if (o.isSkinnedMesh || o.userData.shared) return; // 角色、家具的幾何是模型共用的
    o.geometry?.dispose?.();
    for (const m of [o.material].flat()) { if (!m) continue; m.map?.dispose?.(); m.emissiveMap?.dispose?.(); m.dispose?.(); }
  });
}

function buildStage(model, key) {
  const { THREE } = three();
  if (stage) dispose(stage.scene);
  const scene = new THREE.Scene();
  const world = buildWorld(THREE, model.script, { interior, scenery, city: model.script.scene === 'city' ? cityKit() : null });
  scene.add(world.root);
  scene.fog = world.fog;
  scene.background = world.background;
  gl && (gl.renderer.toneMappingExposure = world.exposure);
  stage = { key, scene, world, actors: new Map(), boards: new Map(), props: new Map(), solids: new Map(), blobs: new Map(), shots: planShots(model), model, smooth: new Map() };
}

// ---------------------------------------------------------------- 角色
const rolesOf = (cast) => assign(cast, true);
const wantActor = (a) => want(a.file, a.look);
const actorLoaded = (a) => modelLoaded(a.file, a.look);
/** 寫實人物的身高（公尺）；小孩縮小 */
const sizeOf = (ch) => sizeK(ch);
/** 3D 模型的身高（2D 像素，和 three3d.js 的 heightOf 一樣，步伐才對得上移動距離） */
const heightPx = (ch, a) => (a.animal ? ANIMALS[a.model].h * (a.scale ?? 1) : 200) * sizeOf(ch) * CHAR_SCALE;
/** 3D 模型的身高（公尺） */
/** 程式做的動物：物種的預設大小就是 BEASTS 的高度，劇本寫大、小時再依比例放大縮小 */
const beastH = (ch, id) => BEASTS[id].h * sizeOf(ch) / (SIZES[SPECIES[ch.species]?.size] ?? 1);
/** 程式做的貓：腳到耳朵尖的高度（公尺） */
const CAT_H = 0.62;
const heightM = (ch, a) => a.beast ? beastH(ch, a.beast) : a.cat ? CAT_H * sizeOf(ch) : (a.animal ? (ANIMALS[a.model].h * (a.scale ?? 1)) / 200 : 1) * PERSON_H * sizeOf(ch);

function actor3d(ch, a) {
  const k = ch.id + '|' + a.file + (a.lookKey ?? '');
  let inst = stage.actors.get(k);
  if (!inst) {
    inst = setPhase(makeInstance(a), ch.id);
    inst.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    stage.scene.add(inst.root);
    stage.actors.set(k, inst);
  }
  return inst;
}

/**
 * 椅子、沙發、長椅（script.js 的 SEATS）：和 2D 一樣寬（座位間距一樣），椅面高度是 SEAT_TOP，正面朝鏡頭，放在角色後面一點（SEAT_Z）。
 * 椅子、沙發用室內家具模型，長椅用 OpenGameArt 的「Lowpoly Park Bench」（vendor/oga/bench.glb，CC0）；top：椅面在模型高度的比例（量過的）。
 * 長椅模型載入失敗時用程式組成的長椅。
 */
/** 鞦韆、溜滑梯放在角色後面一點的那一排（玩的人會走過去） */
const RIDE_Z = -0.95;
const SEAT_Z = -0.55, SEAT_TOP = (SEAT_H * CHAR_SCALE) / U;
// top：椅面（坐墊頂端）在模型高度的哪裡（沙發的坐墊量過是 0.69）；fz：骨盆往前移到坐墊中間（椅面高度的倍數）
const propKindOf = (id) => stage?.model?.script.props.find((p) => p.id === id)?.kind;
const SEAT3D = { chair: { m: 'chair_1', top: 0.44, w: 0.62 }, sofa: { m: 'couch_medium1', top: 0.69, w: (2 * 228 * CHAR_SCALE) / U, fz: 0.25 }, bench: { m: 'bench', top: 0.36, w: (2 * 160 * CHAR_SCALE) / U, kit: 'scenery' } };
function seat3d(p, X, groundY) {
  const { THREE } = three();
  const S0 = SEAT3D[p.kind], S = S0?.kit && !scenery.has(S0.m) ? null : S0;
  const o = solid('seat:' + p.id, () => {
    if (p.kind === 'beachmat') {
      const g = makeBeachMat(THREE, (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...(o.side ? { emissive: c, emissiveIntensity: 0.35 } : {}), ...o }), p.color ?? '#4fa3e8');
      g.scale.setScalar(CHAR_SCALE / U);
      return g;
    }
    if (S) {
      const src = (S.kit ? scenery : interior).get(S.m);
      if (!src) return new THREE.Group();
      const c = src.clone(), size = new THREE.Box3().setFromObject(src).getSize(new THREE.Vector3());
      const k = SEAT_TOP / (S.top * size.y);
      c.scale.set(Math.max(k, S.w / size.x), k, k);
      const g = new THREE.Group(); g.add(c);
      return g;
    }
    // 長椅：木條椅面與椅背、兩端鐵腳
    const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: p.color ?? '#9a6a3f', roughness: 0.8 }), iron = new THREE.MeshStandardMaterial({ color: '#3c3f46', roughness: 0.6 });
    const w = (2 * 160 * CHAR_SCALE) / U, T = SEAT_TOP;
    const box = (sx, sy, sz, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); };
    for (let i = 0; i < 3; i++) box(w, 0.06, 0.16, wood, 0, T - 0.03, -0.18 + i * 0.18);
    for (let i = 0; i < 2; i++) box(w, 0.14, 0.05, wood, 0, T + 0.24 + i * 0.18, -0.3);
    for (const bx of [-1, 1]) { box(0.06, T, 0.5, iron, bx * (w / 2 - 0.12), T / 2, -0.06); box(0.06, 0.5, 0.06, iron, bx * (w / 2 - 0.12), T + 0.2, -0.3); }
    return g;
  });
  o.position.set(X, groundY, SEAT_Z);
  o.rotation.set(0, 0, 0);
  // 指定顏色：長椅只換木頭的顏色，椅子、沙發整個換
  if (S && p.color) o.traverse((m) => { if (m.isMesh && !m.userData.tinted && (!S.kit || m.material.name === 'Wood')) { m.material = m.material.clone(); m.material.color.set(p.color); m.userData.tinted = true; } });
}

/**
 * 籃球架（低多邊形立體）：柱子在籃框後面，籃板正對球場，橘色籃框和白色籃網。
 * 籃框的位置、高度和飛行中的球用同一套換算（compile.js 的 HOOP、rimOf；高度乘 0.85，和飛行道具一樣），球才會剛好穿過籃框。
 */
const HOOP_Z = 0.3, FLY_K = 0.85;
/** 海邊游泳：游到海裡的深度（world.js 的海從 z = -5 開始）、海面高度 */
const BEACH_SWIM_Z = -8.5, SEA_LEVEL = -0.12;
function hoop3d(p, wx) {
  const { THREE } = three();
  const f = p.facing ?? 1;
  const o = solid('hoop:' + p.id, () => {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: '#5b6470', roughness: 0.5, metalness: 0.3 });
    const white = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.6 });
    const red = new THREE.MeshStandardMaterial({ color: '#d8473c', roughness: 0.6 });
    const orange = new THREE.MeshStandardMaterial({ color: '#f07a2c', roughness: 0.45, metalness: 0.2 });
    const rimH = (HOOP.height * CHAR_SCALE) / U * FLY_K, rimOff = (HOOP.rim * CHAR_SCALE) / U, boardOff = (HOOP.board * CHAR_SCALE) / U, r = (HOOP.r * CHAR_SCALE) / U;
    const add = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); g.add(me); return me; };
    add(new THREE.CylinderGeometry(0.06, 0.07, rimH + 0.75, 10), steel, 0, (rimH + 0.75) / 2, 0);
    add(new THREE.BoxGeometry(0.5, 0.08, 0.5), steel, 0, 0.04, 0);
    add(new THREE.BoxGeometry(boardOff, 0.06, 0.08), steel, boardOff / 2, rimH + 0.45, 0);
    // 籃板：正對球場（法線朝 x），白色板面、紅色小框
    add(new THREE.BoxGeometry(0.04, 0.8, 1.1), white, boardOff, rimH + 0.32, 0);
    add(new THREE.BoxGeometry(0.045, 0.3, 0.4), red, boardOff + 0.003, rimH + 0.2, 0).scale.set(1, 1, 1);
    add(new THREE.BoxGeometry(0.05, 0.26, 0.34), white, boardOff + 0.006, rimH + 0.2, 0);
    // 籃框（水平的圓環）和連到籃板的小鐵片
    const rim = add(new THREE.TorusGeometry(r, 0.018, 8, 28), orange, rimOff, rimH, 0); rim.rotation.x = Math.PI / 2;
    add(new THREE.BoxGeometry(rimOff - boardOff - r + 0.02, 0.02, 0.06), orange, (boardOff + rimOff - r) / 2, rimH, 0);
    // 籃網：上寬下窄的線框
    const net = add(new THREE.CylinderGeometry(r, r * 0.6, 0.4, 12, 3, true), new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.85 }), rimOff, rimH - 0.2, 0);
    net.castShadow = false;
    return g;
  });
  o.position.set(toX(wx), stage.world.heightAt(toX(wx), HOOP_Z), HOOP_Z);
  // 模型的籃框朝 +x；朝左時轉半圈
  o.rotation.set(0, f < 0 ? Math.PI : 0, 0);
}

function beastActor(ch, a, i) {
  const k = ch.id + '|' + a.beast;
  let inst = stage.actors.get(k);
  if (!inst) {
    inst = makeBeast(three().THREE, a.beast, i + 1);
    stage.scene.add(inst.root);
    stage.actors.set(k, inst);
  }
  return inst;
}

function catActor(ch, a) {
  const k = ch.id + '|cat';
  let inst = stage.actors.get(k);
  if (!inst) {
    inst = makeCat(three().THREE, a.fur, a.order ?? 1);
    stage.scene.add(inst.root);
    stage.actors.set(k, inst);
  }
  return inst;
}

/** 沒有 3D 模型的角色：用 2D 畫在小畫布上，當成面向攝影機的看板 */
const BOARD = 720, BOARD_PX = 512, BOARD_FOOT = 40;
function board(ch) {
  let b = stage.boards.get(ch.id);
  if (!b) {
    const { THREE } = three();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = BOARD_PX;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.05, color: tint(stage.model.script) }));
    sp.center.set(0.5, BOARD_FOOT / BOARD);
    sp.scale.set(BOARD / U * 0.85, BOARD / U * 0.85, 1);
    stage.scene.add(sp);
    stage.boards.set(ch.id, (b = { canvas, g: canvas.getContext('2d'), tex, sp }));
  }
  return b;
}
/** 2D 看板不受光照：依時段把顏色調暗、調暖 */
const tint = (s) => (s.time === 'night' ? '#8494c4' : s.time === 'sunset' ? '#ffd9bd' : s.scene === 'sea' ? '#bfe4f0' : '#ffffff');

/** 地上的圓形陰影（2D 看板用） */
function blob(id, r) {
  let m = stage.blobs.get(id);
  if (!m) {
    const { THREE } = three();
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    stage.scene.add(m);
    stage.blobs.set(id, m);
  }
  m.scale.set(r * 2, r * 1.2, 1);
  return m;
}

// ---------------------------------------------------------------- 3D 道具：雪人、帽子、雪球
/** 舞台上的雪人：和場景原本的雪人同一個模型，放在角色後面一點；高度約和大人一樣 */
const SNOWMAN_S = 0.72, SNOWMAN_Z = -0.75, HAT_Y = 2.12;
const solidMats = new Map();
const solidMat = (c) => {
  const { THREE } = three();
  if (!solidMats.has(c)) solidMats.set(c, new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.88, metalness: 0 }));
  return solidMats.get(c);
};
const shadowAll = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
/** 雪球的半徑（公尺），和 2D 雪球一樣：20 像素乘上角色比例、滾大的倍數 */
const snowR = (k = 1) => (20 * CHAR_SCALE * (k ?? 1)) / U;
function solid(key, make) {
  let o = stage.solids.get(key);
  if (!o) { o = shadowAll(make()); stage.scene.add(o); stage.solids.set(key, o); }
  o.visible = true;
  return o;
}
/** 衝浪板：長長的扁橢圓，上面一條白色條紋，板尾底下一片小舵（1 = 人的身高，板頭朝 +x） */
const SURF_COLORS = ['#ffb703', '#4cc9f0', '#ff6b6b', '#80ed99', '#f72585'];
function surfboard3d(id) {
  return solid('surf:' + id, () => {
    const { THREE } = three();
    const g = new THREE.Group();
    const col = SURF_COLORS[[...id].reduce((n, q) => n + q.charCodeAt(0), 0) % SURF_COLORS.length];
    const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, transparent: true });
    const deck = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12), mat(col));
    deck.scale.set(0.42, 0.025, 0.11);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.004, 0.018), mat('#ffffff'));
    stripe.position.y = 0.024;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.008), mat('#2b2d42'));
    fin.position.set(-0.32, -0.04, 0);
    g.add(deck, stripe, fin);
    return g;
  });
}
/**
 * 水上摩托車（和 2D 的 render.js drawJetski 同一個側面形狀，單位是 2D 的 px，用的時候乘 S / U）：
 * 白色船身、下半截是角色的顏色，深色座位、擋風罩，前面轉向柱和把手。原點是騎的人腳底（水面），船頭朝 +x
 */
function jetski3d(id) {
  return solid('jet:' + id, () => {
    const { THREE } = three();
    const g = new THREE.Group();
    const col = SURF_COLORS[[...id].reduce((n, q) => n + q.charCodeAt(0), 0) % SURF_COLORS.length];
    const mat = (c, r = 0.4) => new THREE.MeshStandardMaterial({ color: c, roughness: r, transparent: true });
    const ext = (pts, depth, m) => {
      const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 4, bevelThickness: 4, bevelSegments: 2 });
      geo.translate(0, 0, -depth / 2);
      const o = new THREE.Mesh(geo, m); g.add(o); return o;
    };
    const deck = 36, seat = 62;
    ext([[-112, deck], [70, deck - 2], [118, deck - 10], [146, 6], [70, -10], [-112, -6]], 62, mat('#f7f9fc', 0.3));
    ext([[-114, 8], [128, 14], [148, 6], [70, -12], [-114, -8]], 68, mat(col, 0.35));
    ext([[-82, deck], [-82, seat - 6], [-74, seat], [22, seat], [34, deck]], 34, mat('#2b2d42', 0.7));
    ext([[62, deck - 1], [80, deck + 16], [96, deck - 6]], 44, mat('#2b2d42', 0.2));
    const dark = mat('#3a3d4d', 0.5);
    const col1 = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 64, 10), dark);
    col1.position.set(58, deck + 40, 0); col1.scale.y = 1.3; col1.rotation.z = -0.2; g.add(col1);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 70, 10), dark);
    bar.position.set(66, deck + 80, 0); bar.rotation.x = Math.PI / 2; g.add(bar);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    return g;
  });
}
/** 獨木舟：細長的橢球（上半截露出水面），中間深色的船艙口（單位是 2D 的 px，用的時候乘 S / U；船頭朝 +x） */
function kayak3d(id) {
  return solid('kayak:' + id, () => {
    const { THREE } = three();
    const g = new THREE.Group();
    const col = SURF_COLORS[([...id].reduce((n, q) => n + q.charCodeAt(0), 0) + 1) % SURF_COLORS.length];
    const mat = (c, r = 0.4) => new THREE.MeshStandardMaterial({ color: c, roughness: r, transparent: true });
    const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16), mat(col, 0.35));
    hull.scale.set(170, 30, 30); hull.position.y = 2; g.add(hull);
    const line = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 8), mat('#ffffff', 0.4));
    line.scale.set(168, 3, 30.5); line.position.y = 14; g.add(line);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 8, 28), mat('#2b2d42', 0.6));
    rim.scale.set(44, 20, 30); rim.rotation.x = Math.PI / 2; rim.position.set(-4, 30, 0); g.add(rim);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 28), mat('#1c1d2b', 0.9));
    hole.scale.set(42, 19, 1); hole.rotation.x = -Math.PI / 2; hole.position.set(-4, 30.5, 0); g.add(hole);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    return g;
  });
}
/** 雙頭槳：桿子沿著 z（橫在身體前面），兩頭黃色的槳葉 */
function paddle3d(id) {
  return solid('paddle:' + id, () => {
    const { THREE } = three();
    const g = new THREE.Group();
    const m1 = new THREE.MeshStandardMaterial({ color: '#3a3d4d', roughness: 0.5, transparent: true });
    const m2 = new THREE.MeshStandardMaterial({ color: '#ffb703', roughness: 0.45, transparent: true });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 300, 10), m1);
    shaft.rotation.x = Math.PI / 2; g.add(shaft);
    for (const sz of [1, -1]) {
      const blade = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), m2);
      blade.scale.set(14, 3, 30); blade.position.z = sz * 160; g.add(blade);
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    return g;
  });
}
/**
 * 香蕉船和拖它的快艇（單位是 2D 的 px，用的時候乘 S / U；原點是第一個位子的水面，船頭朝 +x）：
 * 黃色的香蕉管子沿著一條往上翹的曲線，兩頭咖啡色蒂頭，底下兩側小浮管，每個位子前面一個把手；
 * 船頭的繩子拉到前面快艇的船尾（userData.boat 是快艇，可以另外上下晃）
 */
function bananaTow3d(id, n, gap, sb) {
  return solid('banana:' + id + ':' + n, () => {
    const { THREE } = three();
    const g = new THREE.Group();
    const mat = (c, r = 0.4) => new THREE.MeshStandardMaterial({ color: c, roughness: r, transparent: true });
    const tail = -((n - 1) * gap + 100), nose = TOW.nose, h = 21, r = 18;
    const yellow = mat('#ffd23f', 0.35), brown = mat('#6b4f2a', 0.7), dark = mat('#2b2d42', 0.6);
    const curve = new THREE.CatmullRomCurve3([[tail, h], [(tail + nose) / 2, h], [nose - 20, h + 1], [nose + 10, h + 10], [nose + 24, h + 40]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, r, 14), yellow));
    const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), yellow); cap.position.set(tail, h, 0); g.add(cap);
    const tipN = new THREE.Mesh(new THREE.SphereGeometry(r * 0.75, 12, 8), brown); tipN.position.set(nose + 24, h + 40, 0); g.add(tipN);
    const tipT = new THREE.Mesh(new THREE.SphereGeometry(7, 10, 8), brown); tipT.position.set(tail - r + 2, h, 0); g.add(tipT);
    for (const z of [-24, 24]) {
      const p = new THREE.Mesh(new THREE.CapsuleGeometry(9, Math.max(10, nose - tail - 40), 6, 12), mat('#e8b400', 0.4));
      p.rotation.z = Math.PI / 2; p.position.set((tail + nose) / 2 - 10, 8, z); g.add(p);
    }
    for (let i = 0; i < n; i++) {
      const hd = new THREE.Mesh(new THREE.TorusGeometry(9, 2.2, 8, 16, Math.PI), dark);
      hd.position.set(-i * gap + 30, h + r - 2, 0); g.add(hd);
    }
    // 快艇
    // 快艇照大人的大小（sb 是大人和第一個位子那個人的大小比）
    const s0 = nose + TOW.rope * sb, L = 230;
    const boat = new THREE.Group(); boat.position.x = s0; boat.scale.setScalar(sb); g.add(boat); g.userData.boat = boat;
    const ext = (pts, depth, m) => {
      const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 4, bevelThickness: 4, bevelSegments: 2 });
      geo.translate(0, 0, -depth / 2);
      const o = new THREE.Mesh(geo, m); boat.add(o); return o;
    };
    ext([[0, 48], [L * 0.62, 50], [L, 40], [L * 0.9, 12], [L * 0.55, -10], [0, -8]], 78, mat('#f7f9fc', 0.3));
    ext([[0, 14], [L * 0.88, 16], [L * 0.82, 4], [0, 2]], 84, mat('#e63946', 0.4));
    ext([[-24, 52], [4, 52], [4, 10], [-8, -14], [-24, 8]], 26, dark);
    ext([[30, 48], [36, 88], [48, 88], [50, 48]], 40, dark); // 駕駛座的椅背
    // 方向盤（船長的手握在上面）
    const col2 = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 26, 8), dark);
    col2.position.set(109, 60, 0); col2.rotation.z = 0.25; boat.add(col2);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(11, 2.2, 8, 20), dark);
    wheel.position.set(104, 74, 0); wheel.rotation.y = Math.PI / 2; wheel.rotation.x = 0.3; boat.add(wheel);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(4, 34, 70), new THREE.MeshStandardMaterial({ color: '#78bee6', roughness: 0.1, transparent: true, opacity: 0.7 }));
    glass.name = 'glass'; glass.position.set(140, 66, 0); glass.rotation.z = 0.5; boat.add(glass);
    // 拖繩：從快艇船尾拉到香蕉船頭
    const a = new THREE.Vector3(nose + 30, h + r + 20, 0), b = new THREE.Vector3(s0 + 4 * sb, 46 * sb, 0), mid = a.clone().add(b).multiplyScalar(0.5);
    const rp = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, a.distanceTo(b), 6), mat('#f4f1e8', 0.8));
    rp.position.copy(mid); rp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(rp);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    return g;
  });
}
/**
 * 天鵝腳踏船（單位是 2D 的 px，乘 S / U；原點是騎的人腳底的水面，船頭朝 +x）：和 2D 的 drawPedalBoat 同一個側面形狀，
 * 白色船身、下半截彩色，船頭天鵝的脖子、頭、橘色的嘴，座位的椅背，船尾的槳輪（userData.wheel）、腳前面的踏板（userData.crank）
 */
function pedalBoat3d(id) {
  return solid('pedal:' + id, () => {
    const { THREE } = three();
    const g = new THREE.Group();
    const col = SURF_COLORS[([...id].reduce((n, q) => n + q.charCodeAt(0), 0) + 2) % SURF_COLORS.length];
    const mat = (c, r = 0.4) => new THREE.MeshStandardMaterial({ color: c, roughness: r, transparent: true });
    const white = mat('#f7f9fc', 0.35), dark = mat('#2b2d42', 0.6);
    const ext = (pts, depth, m, parent = g) => {
      const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 5, bevelThickness: 5, bevelSegments: 2 });
      geo.translate(0, 0, -depth / 2);
      const o = new THREE.Mesh(geo, m); parent.add(o); return o;
    };
    const deck = 38;
    // 船身中間的座艙低一截，看得到騎的人在踩踏板
    ext([[-122, deck + 6], [-72, deck + 6], [-64, 20], [78, 20], [88, deck + 4], [96, deck + 4], [128, deck - 4], [110, 2], [70, -10], [-100, -10], [-124, 6]], 96, white);
    ext([[-122, 14], [116, 16], [110, 2], [70, -10], [-100, -10], [-124, 6]], 104, mat(col, 0.35));
    ext([[-62, deck], [-58, 94], [-50, 102], [-42, 94], [-34, deck]], 70, mat(col, 0.45)); // 椅背
    // 天鵝：脖子沿著一條 S 形曲線，頭、橘色的嘴、黑眼睛
    const neck = new THREE.CatmullRomCurve3([[92, deck], [118, 70], [98, 110], [112, 150]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(neck, 24, 10, 10), white));
    const head = new THREE.Mesh(new THREE.SphereGeometry(15, 16, 12), white); head.position.set(116, 152, 0); g.add(head);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(6, 24, 10), mat('#ff9f1c', 0.4)); beak.rotation.z = -Math.PI / 2 - 0.3; beak.position.set(136, 150, 0); g.add(beak);
    for (const z of [-9, 9]) { const e = new THREE.Mesh(new THREE.SphereGeometry(2.6, 8, 6), dark); e.position.set(122, 157, z); g.add(e); }
    // 船尾的槳輪
    const wheel = new THREE.Group(); wheel.position.set(-128, 18, 0); g.add(wheel); g.userData.wheel = wheel;
    const wood = mat('#8d6e4f', 0.7);
    for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(6, 30, 40), wood); p.rotation.z = (i * Math.PI) / 3; p.position.set(Math.sin(i * Math.PI / 3) * -15, Math.cos(i * Math.PI / 3) * 15, 0); wheel.add(p); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 46, 12), mat('#5c4632', 0.7)); hub.rotation.x = Math.PI / 2; wheel.add(hub);
    // 踏板：腳前面的曲柄（兩邊各一個踏板，差半圈）
    ext([[54, 20], [58, 34], [66, 34], [70, 20]], 20, dark);
    const crank = new THREE.Group(); crank.position.set(62, 34, 0); g.add(crank); g.userData.crank = crank;
    for (const [z, s] of [[-12, 1], [12, -1]]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(4, 16, 3), dark); arm.position.set(0, s * 7, z); crank.add(arm);
      const pd = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 10), dark); pd.position.set(0, s * 14, z + (z > 0 ? 5 : -5)); crank.add(pd);
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    return g;
  });
}
/** 立槳的單頭長槳：原點是頂端的 T 字握把，桿子往 -y 延伸 1（用的時候乘槳的長度），底端黃色的長槳葉 */
function supPaddle3d(id) {
  return solid('sup-paddle:' + id, () => {
    const { THREE } = three();
    const g = new THREE.Group();
    const m1 = new THREE.MeshStandardMaterial({ color: '#3a3d4d', roughness: 0.5, transparent: true });
    const m2 = new THREE.MeshStandardMaterial({ color: '#ffb703', roughness: 0.45, transparent: true });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.8, 10), m1);
    shaft.position.y = -0.4; g.add(shaft);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 10), m1);
    grip.rotation.x = Math.PI / 2; g.add(grip);
    const blade = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), m2);
    blade.scale.set(0.012, 0.13, 0.055); blade.position.y = -0.86; g.add(blade);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    return g;
  });
}
/** 衝浪板四周、板尾後面的白色水花（平放在水面上） */
function surfWake3d(id) {
  return solid('wake:' + id, () => {
    const { THREE } = three();
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 40), new THREE.MeshBasicMaterial({ color: '#f4fbff', transparent: true, opacity: 0.85, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);
    return g;
  });
}
function snowman3d(key) {
  return solid(key, () => {
    const { THREE } = three();
    const { group, hat } = makeSnowman(THREE, solidMat);
    group.scale.setScalar(SNOWMAN_S);
    group.userData.hat = hat;
    return group;
  });
}
function hat3d(key) {
  return solid(key, () => {
    const { THREE } = three();
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.25, 10), solidMat('#2b2730'));
    g.add(m); g.scale.setScalar(SNOWMAN_S);
    return g;
  });
}
function snowball(key, r) {
  const o = solid(key, () => {
    const { THREE } = three();
    return new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), solidMat('#ffffff'));
  });
  o.scale.setScalar(r);
  return o;
}

/**
 * 球與飛盤（balls3d.js）：大小和 2D 的圖一樣（mult 和看板一樣），spin 是 2D 的轉角（滾動、飛行、運球時跟著轉）。
 * 回傳的物件原點在球心；dy 是 2D 圖的中心相對 (x, y) 的偏移（公尺，往上為正）
 */
function ball3d(key, p, spin = 0) {
  const o = solid('ball:' + key, () => { const { THREE } = three(); const g = new THREE.Group(); g.add(makeBall3d(THREE, p.kind, p.color)); return g; });
  // 同一顆球拿在手上、運球、飛行、落地都一樣大（半徑約 12 公分，和 2D 的球對人的比例一樣）
  // 直徑 ＝ 真實大小（propsize.js，公尺）
  const disc = p.kind === 'frisbee', k = (propM(p.kind) / (2 * (disc ? DISC_R : BALL_R))) * (p.scale ?? 1), inner = o.children[0];
  o.scale.setScalar((disc ? DISC_R : BALL_R) * k);
  if (disc) { o.rotation.set(DISC_TILT * 0.6, 0, -spin * 0.5); inner.rotation.set(0, (p.wx ?? 0) * 0.08, 0); }
  else { o.rotation.set(0, 0, -spin); inner.rotation.set(0.25, 0.6, 0); }
  o.userData.dy = -(disc ? DISC_DY : BALL_DY) * k;
  o.userData.r = (disc ? 0.15 : 1) * o.scale.y;
  return o;
}

// ---------------------------------------------------------------- 立體道具（props3d.js：食物、交通工具…）
/** 2D 道具圖的高度（和 things.js 的 ART_BOX 一樣，基本道具沒在擴充表裡的用這幾個值） */
const BASE_H = { fish: 64, apple: 46, icecream: 70, balloon: 170, umbrella: 190, gift: 58 };
const artH = (kind) => EXTRA_PROPS[kind]?.[3] ?? BASE_H[kind] ?? 50;
/**
 * 有 3D 模型的道具：模型最長邊對齊 2D 圖的高度（mult 和看板一樣：手上 0.7、飛行中 0.85），吃掉的部分縮小；大型道具照 hM 的公尺高度。
 * 模型還沒載入時回傳 null，照舊畫看板（載入完成後重畫）。回傳的物件原點在模型底部中央
 */
function prop3d(key, p, mult) {
  const P = PROPS3D[p.kind];
  if (!P) return null;
  if (!P.gen && !modelLoaded(P.m)) { want(P.m); return null; }
  const o = solid('p3:' + key, () => {
    const { THREE } = three();
    const src = P.gen ? makeToy3d(THREE, p.kind, p.color) : modelScene(P.m).clone();
    const box = new THREE.Box3().setFromObject(src), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    src.position.set(-c.x, -box.min.y, -c.z);
    const inner = new THREE.Group(); inner.add(src);
    inner.scale.setScalar(1 / (P.hM ? size.y : Math.max(size.x, size.y, size.z))); inner.rotation.set(P.tilt ?? 0, P.yaw ?? 0, 0);
    const g = new THREE.Group(); g.add(inner);
    if (!P.gen) g.traverse((m) => { if (m.isMesh) m.userData.shared = true; }); // 幾何是模型共用的，換場景時不要釋放
    if (P.glow) { // 營火：火焰自己發光，再照亮周圍
      src.traverse((m) => { for (const t of [m.material].flat()) if (t?.name === P.glow && t.emissive) { t.emissive.copy(t.color); t.emissiveIntensity = 1.6; } });
      const l = new THREE.PointLight('#ffa040', 8, 7, 1.5); l.position.set(0, 0.6, 0.3); g.add(l);
    }
    if (src.userData.page) g.userData.page = src.userData.page; // 報紙：翻頁那一張
    if (P.lid) { // 寶箱：記下箱蓋，箱子裡放一盞金色的燈（打開時才亮）
      g.userData.lid = src.getObjectByName(P.lid);
      const l = new THREE.PointLight('#ffd060', 0, 2.5, 1.5); l.position.set(0, size.y * 0.9, 0.1); inner.add(l); g.userData.glow = l;
    }
    return g;
  });
  if (o.userData.lid) { const k = clamp(p.open ?? 0); o.userData.lid.rotation.x = -1.95 * k; o.userData.glow.intensity = 2 * k; }
  turnPage(o, p.flip ?? 0);
  // 有真實大小（propsize.js）的道具：最長邊 ＝ 真實公尺 × mult（拿著的人的大小、飛行的遠近），和人物身高同一把尺
  const real = propM3d(p.kind);
  o.scale.setScalar(P.hM ?? (real ? real * mult : (artH(p.kind) * CHAR_SCALE) / U * mult * (P.k ?? 1)) * (1 - 0.65 * clamp(p.eatK ?? 0)));
  o.rotation.set(0, 0, 0);
  return o;
}

// ---------------------------------------------------------------- 道具看板（2D 道具畫成小圖）
const PROP_BASE = 512, PROP_PX_BASE = 256;
/** 雪人與滾大的雪球比一般道具大很多：用大一倍的看板才畫得下 */
const bigBoard = (p) => p.kind === 'snowman' || (p.scale ?? 1) > 1.6;
let PROP = PROP_BASE, PROP_PX = PROP_PX_BASE;
/** 氣球線：從手到氣球圖上線的下端 */
function balloonString(id, from, to) {
  const { THREE } = three();
  let o = stage.solids.get('str:' + id);
  if (!o) {
    o = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), new THREE.LineBasicMaterial({ color: 0x5a5a5a }));
    stage.scene.add(o); stage.solids.set('str:' + id, o);
  }
  o.geometry.setFromPoints([from, to]);
  o.visible = true;
}
function propSprite(key, p, style, env, facing) {
  const big = bigBoard(p);
  PROP = big ? PROP_BASE * 2 : PROP_BASE; PROP_PX = big ? PROP_PX_BASE * 2 : PROP_PX_BASE;
  key += big ? ':big' : '';
  let s = stage.props.get(key);
  const sig = `${p.kind}|${p.color}|${Math.round((p.eatK ?? 0) * 10)}|${facing}|${Math.round((p.scale ?? 1) * 10)}|${p.hat}|${p.lift}|${Math.round((p.spin ?? 0) * 4)}|${Math.round((p.open ?? 0) * 8)}`;
  if (!s) {
    const { THREE } = three();
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = PROP_PX;
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.05, color: tint(stage.model.script) }));
    sp.scale.set(PROP / U, PROP / U, 1);
    // 大片白色（雪人、大雪球）在泛光下會糊成一團亮光：稍微壓暗
    if (big) sp.material.color.multiplyScalar(0.84);
    stage.scene.add(sp);
    stage.props.set(key, (s = { canvas, tex, sp, sig: null }));
  }
  if (s.sig !== sig) {
    const g = s.canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, PROP_PX, PROP_PX);
    const k = PROP_PX / PROP;
    g.setTransform(k, 0, 0, k, PROP_PX / 2, PROP_PX / 2);
    drawProp(makePainter(g, style, env), p, 0, 0, CHAR_SCALE, facing, 0);
    s.tex.needsUpdate = true; s.sig = sig;
  }
  s.sp.visible = true;
  return s.sp;
}

// ---------------------------------------------------------------- 一格
/**
 * @param {CanvasRenderingContext2D} ctx 輸出畫布（通常 1920×1080）
 */
export function renderCinema(ctx, model, style, tReal) {
  if (!cinemaReady()) return false;
  const { THREE } = three();
  const frame = Math.round(tReal * FPS), t = frame / FPS;
  const env = { t, frame, boil: Math.floor(frame / 2) };
  const s = model.script;
  const key = JSON.stringify([s.scene, s.time, s.weather, s.title, s.characters.map((c) => c.id), s.camera, s.actions.length, model.duration, s.props.some((p) => p.kind === 'snowman'), s.props.some((p) => p.kind === 'sofa'), s.props.some((p) => p.kind === 'bench'), s.props.some((p) => p.kind === 'beachmat'), s.scene === 'city' && CITY_BUILDINGS.filter((f) => (want(f), modelLoaded(f))).length]);
  if (!stage || stage.key !== key || stage.model !== model) {
    if (!stage || stage.key !== key) buildStage(model, key);
    else { stage.model = model; stage.shots = planShots(model); }
  }
  const cw = ctx.canvas.width, chh = ctx.canvas.height;
  setupGL(cw, chh);
  gl.renderer.toneMappingExposure = stage.world.exposure;
  stage.world.update(t);

  const roles = rolesOf(s.characters);
  // 上了車的人不畫（在車裡）
  const states = s.characters.map((ch, i) => ({ ch, i, st: charState(model, ch.id, t), a: roles.get(ch.id) })).filter(({ st }) => !st.gone);
  swerveChars = s.characters;
  for (const inst of stage.actors.values()) inst.root.visible = false;
  for (const b of stage.boards.values()) b.sp.visible = false;
  for (const p of stage.props.values()) p.sp.visible = false;
  for (const o of stage.solids.values()) o.visible = false;
  for (const m of stage.blobs.values()) m.visible = false;

  // ---- 角色
  const anchors = {}; // id → { head: Vector3, top: Vector3, hand: Vector3, h }
  const v = new THREE.Vector3();
  const heldDraws = [];
  const looks = lookTargets(states, t);
  for (const { ch, i, st, a } of states) {
    const X = charX(st.x) + (st.reach3d ?? 0) / U;
    // 海邊游泳：往後走進海裡（沙灘往海裡越來越低，腳自然泡進水裡），游的時候浮在海面
    let Z = st.back ? lerp(laneZ(ch, i), BEACH_SWIM_Z, st.back) : laneZ(ch, i);
    Z += swerveZ(ch, i, st);
    if (st.rideK) Z = lerp(Z, RIDE_Z, st.rideK);
    const S = sizeOf(ch) * CHAR_SCALE;
    let Y = stage.world.heightAt(X, Z) + (((ch.critter ? critterLift(ch.critter) : 0) + (ch.swimY ?? 0)) * S + (st.lift ?? 0)) / U;
    if (st.back && st.swim) Y = lerp(Y, SEA_LEVEL, st.swim);
    if (st.back && st.surf) Y = lerp(Y, SEA_LEVEL, st.surf);
    // 沒有現成模型的動物：用程式組成的 3D 動物（beasts3d.js）
    const beast = !a ? beastOf(ch) : null;
    const r = beast ? { beast, animal: true } : a;
    if (r && (r.cat || r.beast || actorLoaded(r))) {
      const a = r;
      const inst = a.cat ? catActor(ch, a) : a.beast ? beastActor(ch, a, i) : actor3d(ch, a);
      const hm = heightM(ch, a);
      // 坐在椅子上：先量好坐下時骨盆的位置（量的時候會動到骨架與根節點，要在擺姿勢、定位置之前）
      const sk = st.seat && !a.animal && !a.cat && !a.beast ? clamp(st.pose?.sitK ?? 0) : 0;
      const pel = sk > 0 ? seatPelvis(inst, heightPx(ch, a)) : null;
      // 騎水上摩托車：坐下動畫的骨盆位置（量的時候會動到骨架，要在擺姿勢之前）
      const playPel = st.play && (st.pose?.sitK ?? 0) > 0 && !a.animal && !a.cat && !a.beast ? seatPelvis(inst, heightPx(ch, a), st.play.kind) : null;
      const ridePel = (st.ride === 'jetski' || st.ride === 'kayak' || st.ride === 'banana' || st.ride === 'pedal') && !a.animal && !a.cat && !a.beast ? seatPelvis(inst, heightPx(ch, a), st.act) : null;
      if (a.cat || a.beast) inst.pose(st, t, hm, U); else applyPose(inst, looks.has(ch.id) ? { ...st, look: looks.get(ch.id) } : st, t, heightPx(ch, a));
      inst.root.rotation.set(0, poseYaw(inst, st, st.play || st.act === 'pushswing' ? Math.PI / 2 - 0.12 : a.animal ? Math.PI / 2 - 0.2 : Math.PI / 2 - 0.45 + 0.3 * dunkSide(st)), 0);
      inst.root.scale.setScalar(hm * inst.unit); if (a.look) { inst.root.scale.x *= a.look.wk; inst.root.scale.z *= a.look.wk; }
      inst.root.position.set(X, Y, Z);
      swimBody(inst, st, hm, st.back ? hm * 0.06 * st.swim : ((st.swimUp ?? 0) * S) / U);
      if (!a.cat && !a.beast) liftLying(inst, st, inst.root.position.y, hm);
      // 衝浪：站在衝浪板上，和板子一起被浪抬高、前後傾斜；板子四周一圈白色水花
      if (st.surf > 0 && st.ride === 'kayak') {
        // 獨木舟：細長的船浮在海面上，人坐在船艙裡（骨盆對準座位、腿伸直藏在船裡），雙手握著雙頭槳左右輪流划
        const sea = st.back ? SEA_LEVEL : Y, up = ((st.surfUp ?? 0) * S) / U * 0.5, tilt = -(st.surfTilt ?? 0) * st.facing;
        const kb = kayak3d(ch.id);
        kb.scale.setScalar(S / U);
        kb.position.set(X, sea + up, Z);
        kb.rotation.set(0, st.facing < 0 ? Math.PI : 0, tilt * st.facing);
        kb.traverse((m) => { if (m.isMesh) m.material.opacity = clamp(st.surf * 1.5); });
        if (ridePel) {
          inst.root.updateMatrixWorld(true);
          const now = inst.root.localToWorld(ridePel.clone()), sk = clamp(st.pose?.sitK ?? 0);
          inst.root.position.x += (X - now.x) * sk;
          inst.root.position.y += (sea + up + (st.pose?.seatH ?? 0) / U - now.y) * sk;
        }
        inst.root.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), tilt);
        inst.root.updateMatrixWorld(true);
        // 槳：桿子橫在兩手中間（和身體垂直），左右輪流往下插進水裡
        const B2 = inst.bones, hr = (B2.FistR ?? B2.WristR)?.getWorldPosition(new THREE.Vector3()), hl = (B2.FistL ?? B2.WristL)?.getWorldPosition(new THREE.Vector3());
        const pd = paddle3d(ch.id), w = Math.sin(t * Math.PI * 2 / KAYAK_STROKE);
        pd.scale.setScalar(S / U);
        const mid = hr && hl ? hr.clone().add(hl).multiplyScalar(0.5) : new THREE.Vector3(X + st.facing * hm * 0.15, sea + hm * 0.45, Z);
        pd.position.copy(mid);
        // 桿子先轉成大致沿著前後方向（斜一點，看得出是橫在身前），再依划水節奏讓前後兩頭輪流往下插進水裡（和 2D 一樣）
        pd.quaternion.setFromEuler(new THREE.Euler(0, Math.PI / 2 - 0.55 * st.facing, 0));
        pd.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -st.facing * 0.62 * w));
        pd.traverse((m) => { if (m.isMesh) m.material.opacity = clamp(st.surf * 1.5); });
        const w2 = surfWake3d(ch.id);
        w2.scale.set(hm * 0.9, 1, hm * 0.28);
        w2.position.set(X - st.facing * hm * 0.25, sea + 0.01, Z);
        w2.children[0].material.opacity = 0.6 * st.surf;
      } else if (st.surf > 0 && st.ride === 'banana') {
        // 香蕉船：整條船（連同拖繩、前面的快艇）由坐第一個位子的人擺；每個人骨盆對準自己位子的座位（跨坐），跟著浪彈跳
        const sea = st.back ? SEA_LEVEL : Y, up = ((st.surfUp ?? 0) * S) / U * 0.4, tilt = -(st.surfTilt ?? 0) * st.facing * 0.5;
        if (st.banana?.seat === 0) {
          const g = bananaTow3d(ch.id, st.banana.n, (BANANA.gap * CHAR_SCALE) / S, CHAR_SCALE / S); // 位子間距換成船身的單位（乘 S / U 之後和每個人的位置一樣）
          g.scale.setScalar(S / U);
          g.position.set(charX(st.banana.x), sea + up, Z);
          g.rotation.set(0, st.facing < 0 ? Math.PI : 0, tilt * st.facing);
          g.traverse((m) => { if (m.isMesh && m.name !== 'glass') m.material.opacity = clamp(st.surf * 1.5); });
          const w = surfWake3d(ch.id + ':tow');
          w.scale.set(hm * 0.9, 1, hm * 0.3);
          w.position.set(charX(st.banana.x) + st.facing * ((TOW.nose * S + TOW.rope * CHAR_SCALE) / U - hm * 0.3), sea + 0.01, Z);
          w.children[0].material.opacity = 0.85 * st.surf * (0.75 + 0.25 * Math.sin(t * 9));
        }
        if (ridePel) {
          inst.root.updateMatrixWorld(true);
          const now = inst.root.localToWorld(ridePel.clone()), sk = clamp(st.pose?.sitK ?? 0);
          inst.root.position.x += (X - now.x) * sk;
          inst.root.position.y += (sea + up + (st.pose?.seatH ?? 0) / U - now.y) * sk;
        }
        inst.root.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), tilt);
        const w = surfWake3d(ch.id);
        w.scale.set(hm * 0.6, 1, hm * 0.35);
        w.position.set(X, sea + 0.01, Z);
        w.children[0].material.opacity = 0.7 * st.surf * (0.75 + 0.25 * Math.sin(t * 7));
      } else if (st.surf > 0 && st.ride === 'pedal') {
        // 腳踏船：浮在海面上輕輕晃，骨盆對準座位；船尾的槳輪跟著踩踏的節奏轉
        const sea = st.back ? SEA_LEVEL : Y, up = ((st.surfUp ?? 0) * S) / U * 0.4, tilt = -(st.surfTilt ?? 0) * st.facing;
        const b = pedalBoat3d(ch.id);
        b.scale.setScalar(S / U);
        b.position.set(X, sea + up, Z);
        b.rotation.set(0, st.facing < 0 ? Math.PI : 0, tilt * st.facing);
        b.traverse((m) => { if (m.isMesh) m.material.opacity = clamp(st.surf * 1.5); });
        b.userData.wheel.rotation.z = -t * Math.PI * 2 / PEDAL_STROKE * 0.5;
        b.userData.crank.rotation.z = -t * Math.PI * 2 / PEDAL_STROKE;
        if (ridePel) {
          inst.root.updateMatrixWorld(true);
          const now = inst.root.localToWorld(ridePel.clone()), sk = clamp(st.pose?.sitK ?? 0);
          inst.root.position.x += (X - now.x) * sk;
          inst.root.position.y += (sea + up + (st.pose?.seatH ?? 0) / U - now.y) * sk;
        }
        inst.root.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), tilt);
        const w = surfWake3d(ch.id);
        w.scale.set(hm * 0.75, 1, hm * 0.4);
        w.position.set(X - st.facing * hm * 0.3, sea + 0.01, Z);
        w.children[0].material.opacity = 0.6 * st.surf * (0.75 + 0.25 * Math.sin(t * 5));
      } else if (st.surf > 0 && st.ride === 'jetski') {
        // 水上摩托車：浮在海面上跟著浪起伏、前後傾斜；骨盆對準座位（跨坐），四周一圈白色水花
        const sea = st.back ? SEA_LEVEL : Y, up = ((st.surfUp ?? 0) * S) / U * 0.4, tilt = -(st.surfTilt ?? 0) * st.facing;
        const j = jetski3d(ch.id);
        j.scale.setScalar(S / U);
        j.position.set(X, sea + up, Z);
        j.rotation.set(0, st.facing < 0 ? Math.PI : 0, tilt * st.facing);
        j.traverse((m) => { if (m.isMesh) m.material.opacity = clamp(st.surf * 1.5); });
        if (ridePel) {
          inst.root.updateMatrixWorld(true);
          const now = inst.root.localToWorld(ridePel.clone()), sk = clamp(st.pose?.sitK ?? 0);
          inst.root.position.x += (X - now.x) * sk;
          inst.root.position.y += (sea + up + (st.pose?.seatH ?? 0) / U - now.y) * sk;
        }
        inst.root.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), tilt);
        const w = surfWake3d(ch.id);
        w.scale.set(hm * 0.95, 1, hm * 0.4);
        w.position.set(X - st.facing * hm * 0.35, sea + 0.01, Z);
        w.children[0].material.opacity = 0.9 * st.surf * (0.75 + 0.25 * Math.sin(t * 9));
      } else if (st.surf > 0) {
        const th = hm * 0.05, up = ((st.surfUp ?? 0) * S) / U * 0.25, tilt = -(st.surfTilt ?? 0) * st.facing;
        inst.root.position.y += up + th;
        inst.root.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), tilt);
        const b = surfboard3d(ch.id), sup = st.ride === 'sup';
        b.scale.set(hm * (sup ? 1.3 : 1), hm * (sup ? 1.4 : 1), hm * (sup ? 1.35 : 1)); // 立槳板：比衝浪板長、寬、厚
        b.position.set(X, Y + up + th * 0.5, Z);
        b.rotation.set(0, st.facing < 0 ? Math.PI : 0, tilt * st.facing);
        b.traverse((m) => { if (m.isMesh) m.material.opacity = clamp(st.surf * 1.5); });
        const w = surfWake3d(ch.id);
        w.scale.set(hm * 0.75, 1, hm * 0.32);
        w.position.set(X - st.facing * hm * 0.2, (st.back ? SEA_LEVEL : Y) + up * 0.6 + 0.01, Z);
        w.children[0].material.opacity = 0.85 * st.surf * (0.75 + 0.25 * Math.sin(t * 6));
        if (sup) {
          // 立槳：單頭長槳從上面的手穿過下面的手往下，槳葉插進水裡
          inst.root.updateMatrixWorld(true);
          const B2 = inst.bones, hr = (B2.FistR ?? B2.WristR)?.getWorldPosition(new THREE.Vector3()), hl = (B2.FistL ?? B2.WristL)?.getWorldPosition(new THREE.Vector3());
          const pd = supPaddle3d(ch.id);
          if (hr && hl) {
            const [a, b2] = hr.y > hl.y ? [hr, hl] : [hl, hr];
            const dir = b2.clone().sub(a).normalize();
            if (dir.y > -0.35) { dir.y = -0.35; const hz = Math.hypot(dir.x, dir.z) || 1, s2 = Math.sqrt(1 - 0.35 * 0.35) / hz; dir.x *= s2; dir.z *= s2; }
            // 長度：槳葉插到水面下一截；收槳時提起來離開水面
            const water = (st.back ? SEA_LEVEL : Y) + up * 0.6, len = clamp((a.y - water + hm * (0.1 - 0.25 * supLift(t))) / -dir.y, hm * 0.6, hm * 1.5) + hm * 0.06;
            pd.scale.setScalar(len);
            pd.position.copy(a).addScaledVector(dir, -0.06 * hm);
            pd.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
            pd.traverse((m) => { if (m.isMesh) m.material.opacity = clamp(st.surf * 1.5); });
          } else pd.visible = false;
        }
      }
      // 在水面游泳：身邊一片半透明的水（海底場景本來就在水裡、海邊游進真的海裡，不畫）
      if ((st.swim > 0 || st.surf > 0) && s.scene !== 'sea' && !st.back) {
        const w = solid('water:' + ch.id, () => {
          const { THREE } = three();
          const g = new THREE.Group();
          const water = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshStandardMaterial({ color: '#3f9fd8', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.78, depthWrite: false }));
          water.rotation.x = -Math.PI / 2; water.name = 'w';
          const foam = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), new THREE.MeshBasicMaterial({ color: '#eaf8ff', transparent: true, opacity: 0.9, depthWrite: false }));
          foam.rotation.x = -Math.PI / 2; foam.position.y = 0.002;
          g.add(water, foam);
          return g;
        });
        w.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.material.opacity = (m.name === 'w' ? 0.78 : 0.9) * Math.max(st.swim, st.surf ?? 0); } });
        w.scale.set(hm * 0.85, 1, hm * 0.5);
        w.position.set(X, Y + (((st.swimUp ?? 0) * S) / U) * 0.85, Z);
      }
      // 正在上車：轉身背對鏡頭，往後走進車門（走到車身裡面就被車擋住），同時踏上一階
      if (st.boardK > 0) {
        const bz = (PROPS3D[propKindOf(st.boardOn)]?.z ?? -2.2) + 0.7, k = st.boardK;
        inst.root.rotation.y = lerp(inst.root.rotation.y, Math.PI, clamp(k * 2.5));
        inst.root.position.z = lerp(Z, bz, EZ.io(k));
        inst.root.position.y += 0.28 * clamp((k - 0.35) / 0.3);
      }
      // 鞦韆、溜滑梯：骨盆對準座墊、滑道，再跟著繩子（滑道）傾斜
      if (st.play) {
        const sk2 = clamp(st.pose?.sitK ?? 0), seat = new THREE.Vector3(X, Y + (st.pose?.seatH ?? 0) / U, Z);
        if (playPel) { inst.root.updateMatrixWorld(true); inst.root.position.add(seat.clone().sub(inst.root.localToWorld(playPel.clone())).multiplyScalar(sk2)); }
        tiltRide(inst, a.animal ? { ...st, tilt: rideAnimal(inst, st, seat, (st.lift ?? 0) / U, hm) } : st, seat);
        if (st.play.grips) gripBars(inst, st.play.grip, st.play.grips.map(([gx, gy]) => new THREE.Vector3(X + (gx - st.x) / U, Y + (gy - (st.lift ?? 0)) / U, Z)), Y, heightPx(ch, a) / U);
        if (st.play.rope) { const r = st.play.rope; gripRopes(inst, st.play.k, [1, -1].map((sd) => ropeLine(r, sd).map(([rx, ry, rz]) => new THREE.Vector3(X + (r.x + rx - st.x) / U, Y + (ry - (st.lift ?? 0)) / U, Z + rz / U)))); }
      }
      // 坐在椅子、沙發、長椅上：轉向鏡頭，骨盆對準椅面（坐下、站起來的過程跟著 sitK 移過去）
      if (pel) {
        inst.root.rotation.y = lerp(inst.root.rotation.y, st.facing * 0.35, sk);
        inst.root.updateMatrixWorld(true);
        const now = inst.root.localToWorld(pel.clone()), want = new THREE.Vector3(X, Y + (st.pose?.seatH ?? SEAT_H * CHAR_SCALE) / U, SEAT_Z + 0.08 + (SEAT3D[propKindOf(st.seat)]?.fz ?? 0) * SEAT_TOP);
        inst.root.position.add(want.sub(now).multiplyScalar(sk));
      }
      if (st.dunk3d) dunkBody(inst, st, (gx, gy) => new THREE.Vector3(X + (gx - st.x) / U, stage.world.heightAt(X, HOOP_Z) + ((GROUND - gy) / U) * FLY_K, HOOP_Z));
      applyNudge(inst);
      inst.root.visible = true;
      inst.root.updateMatrixWorld(true);
      const B = inst.bones;
      const head = B.Head ? B.Head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(X, Y + hm * 0.85, Z);
      if (a.animal && !B.Head) head.x += st.facing * hm * 0.4;
      // 有些動作用左手（吃東西送到嘴邊）：明顯比較高的那隻手才是拿東西的手（只看吃東西，揮手這類程式舉的手不算）
      let fist = B.FistR ?? B.WristR;
      const fistL = B.FistL ?? B.WristL;
      if (st.act === 'eat' && fistL && fist && fistL.getWorldPosition(v).y > fist.getWorldPosition(new THREE.Vector3()).y + hm * 0.15) fist = fistL;
      const hand = fist ? fist.getWorldPosition(new THREE.Vector3()) : head.clone().add(new THREE.Vector3(st.facing * hm * 0.2, -hm * 0.15, 0.1));
      anchors[ch.id] = { head: head.clone().add(new THREE.Vector3(0, hm * 0.05, 0)), top: head.clone().add(new THREE.Vector3(0, hm * (a.animal ? 0.18 : 0.22), 0)), hand, h: hm, x: X, y: Y, z: Z, facing: st.facing, root: inst.root };
      if (st.hold && !(st.hold.kind === 'hulahoop' && st.act === 'hula' && !a.animal)) heldDraws.push({ id: ch.id, hold: st.hold, at: hand, facing: st.facing, k: clamp(hm / PERSON_H, 0.35, 1) });
    } else {
      // 2D 看板：先把角色畫在小畫布上（腳在下方 BOARD_FOOT 處）
      if (a) wantActor(a);
      const b = board(ch), k = BOARD_PX / BOARD;
      b.g.setTransform(1, 0, 0, 1, 0, 0); b.g.clearRect(0, 0, BOARD_PX, BOARD_PX);
      b.g.setTransform(k, 0, 0, k, BOARD_PX / 2 - st.x * k, BOARD_PX - (GROUND + BOARD_FOOT) * k);
      const pt = makePainter(b.g, style, env);
      const an = drawCharacter(pt, ch, { ...st, t }, (hold, x, y, sc, f) => drawProp(pt, hold, x, y, sc, f));
      b.tex.needsUpdate = true;
      b.sp.position.set(X, Y, Z);
      b.sp.visible = true;
      // 看板上的 2D 錨點換成 3D：橫向沿著攝影機的右方
      const m = 0.85 / U;
      const pt3 = (p2) => new THREE.Vector3(X + (p2[0] - st.x) * m, Y + (GROUND - p2[1]) * m, Z + 0.05);
      const hm = ((ch.kind === 'person' ? 270 : 125 * ANIMAL_SCALE) * S) * m;
      anchors[ch.id] = { head: pt3(an.head), top: pt3([an.head[0], an.top]), hand: pt3(an.hand ?? an.head), h: hm, x: X, y: Y, z: Z, facing: st.facing, board: true };
      const r = (ch.kind === 'person' ? 62 : 64 * ANIMAL_SCALE) * S * m;
      const bl = blob(ch.id, r); bl.position.set(X, Y + 0.02, Z); bl.visible = true;
    }
  }
  // ---- 道具：手上的、地上的、飛行中的
  // 雪人、雪人帽子、雪球是 3D 物件（和場景一樣的低多邊形），其他道具用 2D 看板
  const laneOf = (id) => { const i = Math.max(0, s.characters.findIndex((c) => c.id === id)); return laneZ(s.characters[i], i); };
  for (const h of heldDraws) {
    if (h.hold.kind === 'snowball') {
      const r = snowR(h.hold.scale) * (h.hold.lift ? 1 : 0.8 * h.k);
      const o = snowball('hold:' + h.hold.id, r);
      o.position.copy(h.at).add(new THREE.Vector3(h.facing * 0.04, h.hold.lift ? r * 0.85 : 0, 0.06));
      continue;
    }
    if (BALLS3D.has(h.hold.kind)) {
      const o = ball3d('hold:' + h.hold.id, h.hold, h.hold.spin ?? 0);
      o.position.copy(h.at).add(new THREE.Vector3(h.facing * (0.02 + o.userData.r * 0.5), o.userData.dy, 0.12));
      continue;
    }
    // 看書：換成攤開、會翻頁的書（快取的 key 分開，闔起來的書不會被換掉）
    const hp = heldProp(h.hold), hk = hp.kind;
    const o3 = prop3d('hold:' + h.hold.id + (hp !== h.hold ? ':open' : ''), hp, propM(hk) ? h.k : 0.7 * h.k * (PROPS3D[hk]?.holdK ?? 1));
    if (o3) { // 立體道具：拿在手上，底部稍微低於手
      o3.position.copy(h.at).add(new THREE.Vector3(h.facing * 0.04, -o3.scale.y * (PROPS3D[hk].grip ?? 0.3), 0.1));
      o3.rotation.y = h.facing < 0 ? Math.PI : 0;
      // 長長的東西（釣竿）：往面向的方向斜舉，握在下端（模型原點在底部，往下移一小段當握把）
      const L = PROPS3D[h.hold.kind]?.lean;
      if (L) { o3.rotation.set(0, 0, -h.facing * L); o3.position.copy(h.at).add(new THREE.Vector3(-h.facing * Math.sin(L) * o3.scale.y * 0.12, -Math.cos(L) * o3.scale.y * 0.12, 0.1)); }
      continue;
    }
    const sp = propSprite('hold:' + h.hold.id, h.hold, style, env, h.facing);
    sp.position.copy(h.at).add(new THREE.Vector3(h.facing * 0.04, 0, 0.12));
    sp.scale.setScalar((PROP / U) * 0.7 * h.k);
    // 氣球：圖上的線太短，拿在手上時氣球會擋住臉。把氣球抬到頭頂旁邊，手到氣球之間補一條 3D 的線
    if (h.hold.kind === 'balloon' && anchors[h.id]) {
      const sz = (CHAR_SCALE / U) * 0.7 * h.k , up = Math.max(0, anchors[h.id].top.y + 130 * sz * 0.35 - (sp.position.y + 130 * sz));
      const from = sp.position.clone();
      sp.position.y += up;
      if (up > 0) balloonString(h.hold.id, from, sp.position.clone().add(new THREE.Vector3(4 * sz, 0, 0)));
    }
  }
  // 放風箏：天上的風箏（看板，在角色後面一點）和手到風箏的線
  for (const { ch, st } of states) {
    const k = st.kite, an = anchors[ch.id];
    if (!k || !an) continue;
    const X = an.x + toX(k.x) - toX(st.x), Z = an.z - 0.35;
    // 飛上天時放大（鏡頭離得遠，和 2D 一樣大會看不清楚）
    const o3 = prop3d('kite:' + ch.id, k, (0.8 + 0.35 * k.up) * (1 + 0.8 * k.up));
    if (o3) {
      // 立體風箏：中心在風箏的位置，跟著風左右傾斜；線接到風箏尾巴上面一點（骨架交叉處下方）
      const h = o3.scale.y;
      o3.rotation.set(0, 0, -k.tilt);
      const cy = an.y + (GROUND - k.y) / U, ox = X - Math.sin(k.tilt) * h * 0.5, oy = cy - Math.cos(k.tilt) * h * 0.5;
      o3.position.set(ox, oy, Z);
      if (k.up > 0.05) balloonString('kite:' + ch.id, an.hand, new THREE.Vector3(ox + Math.sin(k.tilt) * h * 0.32, oy + Math.cos(k.tilt) * h * 0.32, Z));
      continue;
    }
    const sp = propSprite('kite:' + ch.id, k, style, env, k.facing);
    sp.center.set(0.5, 0.5);
    sp.position.set(X, an.y + (GROUND - k.y) / U, Z);
    sp.material.rotation = -k.tilt;
    sp.scale.setScalar((PROP / U) * (0.7 + 0.35 * k.up));
    if (k.up > 0.05) balloonString('kite:' + ch.id, an.hand, sp.position.clone().add(new THREE.Vector3(-k.facing * 0.05, -0.22 * sp.scale.y, 0)));
  }
  for (const p of groundProps(model, t)) {
    const X = toX(p.wx);
    if (p.kind === 'snowman') {
      const o = snowman3d('ground:' + p.id);
      o.position.set(X, stage.world.heightAt(X, SNOWMAN_Z), SNOWMAN_Z);
      o.userData.hat.visible = p.hat !== false;
      continue;
    }
    if (p.kind === 'snowhat') {
      // 落在地上的帽子：側躺
      const o = hat3d('ground:' + p.id);
      o.position.set(X, stage.world.heightAt(X, SNOWMAN_Z) + 0.2 * SNOWMAN_S, SNOWMAN_Z + 0.3);
      o.rotation.set(0, 0, 1.45);
      continue;
    }
    if (p.kind === 'snowball') {
      const r = snowR(p.scale), Z = p.pusher ? laneOf(p.pusher) : -0.15;
      const o = snowball('ground:' + p.id, r);
      o.position.set(X, stage.world.heightAt(X, Z) + r * 0.9, Z);
      o.rotation.set(0, 0, -(p.spin ?? 0));
      continue;
    }
    if (p.kind === 'sandcastle') {
      // 沙堡：和 2D 一樣大，在角色前面一點（堆的人蹲在兩邊）；還沒堆就不畫
      const o = solid('sand:' + p.id, () => { const g = makeSandcastle(THREE, (c, opt = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true, ...opt })); g.scale.setScalar(CHAR_SCALE / U); return g; });
      o.position.set(X, stage.world.heightAt(X, 0.1), 0.1);
      setSandcastle(o, p.build ?? 1, partK);
      o.visible = (p.build ?? 1) > 0.01;
      continue;
    }
    if (RIDES.has(p.kind)) {
      const o = solid('play:' + p.id, () => { const mt = (c, q = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...q }), g = ({ swing: makeSwing, slide: makeSlide, seesaw: makeSeesaw, dome: makeDome, springer: makeSpringer, sandbox: makeSandbox }[p.kind])(THREE, mt, p.color); g.scale.setScalar(CHAR_SCALE / U); return g; });
      o.position.set(X, stage.world.heightAt(X, RIDE_Z), RIDE_Z);
      o.rotation.y = p.kind !== 'seesaw' && (p.facing ?? 1) < 0 ? Math.PI : 0;
      if (p.kind === 'swing') setSwing(o, p.ang ?? 0, (p.facing ?? 1) < 0);
      if (p.kind === 'seesaw' || p.kind === 'springer') setSwing(o, -(p.ang ?? 0));
      if (p.kind === 'sandbox') setSandbox(o, p.sand ?? 0.25);
      continue;
    }
    if (p.kind === 'hoop') { hoop3d(p, p.wx); continue; }
    if (SEATS[p.kind]) { seat3d(p, X, stage.world.heightAt(X, SEAT_Z)); continue; }
    if (BALLS3D.has(p.kind)) {
      // 地上的球：整顆放在地面上；飛盤平放
      const o = ball3d('ground:' + p.id, p, p.spin ?? 0);
      if (p.kind === 'frisbee') o.rotation.set(0, 0, 0);
      o.position.set(X, stage.world.heightAt(X, -0.15) + o.userData.r + (p.cartOf ? CART_M : (p.bob ?? 0) / U), -0.15);
      continue;
    }
    const o3 = prop3d('ground:' + p.id, p, 1);
    if (o3) {
      const P = PROPS3D[p.kind], Z = lerp(P.z ?? -0.15, p.pusher ? laneOf(p.pusher) : P.z ?? -0.15, p.laneK ?? 0);
      o3.position.set(X, stage.world.heightAt(X, Z) + (p.cartOf ? CART_M : (p.bob ?? 0) / U), Z);
      // 開進場／離場的車：車頭朝行進方向（模型原本車頭方向記在 nose，預設朝右）
      if (p.facing && p.facing * (P.nose ?? 1) < 0) o3.rotation.y = Math.PI;
      continue;
    }
    const sp = propSprite('ground:' + p.id, p, style, env, p.facing ? p.facing * (NOSE[p.kind] ?? 1) : 1);
    // 寶箱放後面一點：裡面跳出來的東西落在它前面
    const SZ0 = p.kind === 'chest' ? -0.55 : -0.15, SZ = lerp(SZ0, p.pusher ? laneOf(p.pusher) : SZ0, p.laneK ?? 0);
    // 球這類圖置中對齊的道具：整顆放在地面上，不要下半顆陷進土裡
    sp.position.set(X, stage.world.heightAt(X, SZ) + Math.max(6, propFoot(p.kind) * CHAR_SCALE) / U + (p.cartOf ? CART_M : (p.bob ?? 0) / U), SZ);
    sp.center.set(0.5, 0.5);
    sp.scale.setScalar(PROP / U);
  }
  for (const f of flying(model, t)) {
    const X = toX(f.wx);
    if (f.kind === 'snowhat') {
      // 被打飛的帽子：從雪人頭上往後上方翻著飛出去，落在地上
      const h = model.hats.find((h) => 'hat_' + h.prop === f.prop), u = seg(t, h.t0, h.t1);
      const o = hat3d('ground:' + f.prop);
      const y0 = HAT_Y * SNOWMAN_S, y1 = 0.2 * SNOWMAN_S;
      o.position.set(X, stage.world.heightAt(X, SNOWMAN_Z) + lerp(y0, y1, u) + Math.sin(u * Math.PI) * 1.2, SNOWMAN_Z + 0.3 * u);
      o.rotation.set(u * 2, 0, f.spin * 0.8 + 1.45 * u);
      continue;
    }
    if (f.kind === 'snowball') {
      const r = snowR(f.scale) * (f.big ? 1 : 0.85);
      const o = snowball('fly:' + f.prop, r);
      o.position.set(X, stage.world.heightAt(X, 0.3) + (GROUND - f.wy) / U * (f.hit === 'snowman' ? 1.2 : 0.85), f.hit === 'snowman' ? lerp(0.3, SNOWMAN_Z, seg(t, f.t0, f.t1)) : 0.3);
      o.rotation.set(f.spin, f.spin * 0.6, 0);
      continue;
    }
    // 從容器裡跳出來的東西：在容器前面往上彈，落點和地上的道具同一排
    // 彈跳的球：一路滾回地上道具那一排、大小也變回地上的大小，停下來時不會突然跳位置
    const bk = f.bounce ? seg(t, f.t0, f.t1) : 0;
    let FZ = f.pop ? -0.15 : lerp(0.3, -0.15, bk);
    const FK = f.pop ? 1 : lerp(0.85, 1, bk);
    // 籃球運球：球在運球那隻手的那一側（右手在面向的右邊），跟著人那一排，過人跨開時一起移過去
    if (f.dribble && f.side !== undefined && f.who) {
      const j = s.characters.findIndex((c) => c.id === f.who);
      if (j >= 0) FZ = laneZ(s.characters[j], j) + swerveZ(s.characters[j], j, { swerve: f.swerve }) + DRIB_Z * f.side * (f.facing ?? 1);
    }
    if (BALLS3D.has(f.kind)) {
      // 飛行中、彈跳、運球的球：跟著 spin 轉；落到地面高度時整顆在地面上
      const o = ball3d('fly:' + f.prop, f, f.spin ?? 0);
      o.position.set(X, stage.world.heightAt(X, FZ) + Math.max((GROUND - f.wy) / U * FK + o.userData.dy, o.userData.r), FZ);
      continue;
    }
    const o3 = prop3d('fly:' + f.prop, f, FK);
    if (o3) { o3.position.set(X, stage.world.heightAt(X, FZ) + (GROUND - f.wy) / U * FK - (f.pop ? 0 : o3.scale.y * 0.4), FZ); o3.rotation.set(f.pop ? 0 : f.spin * 0.6, f.pop ? f.spin : 0, f.pop ? 0 : f.spin); continue; }
    const sp = propSprite('fly:' + f.prop, f, style, env, f.facing);
    // 飛到地面高度時（球彈跳、落地）整顆在地面上
    sp.position.set(X, stage.world.heightAt(X, FZ) + Math.max(GROUND - f.wy, f.pop ? 0 : propFoot(f.kind) * CHAR_SCALE) / U * FK, FZ);
    sp.material.rotation = f.spin;
    sp.scale.setScalar((PROP / U) * (f.pop ? 0.85 : FK));
  }

  // ---- 攝影機
  const shots = stage.shots;
  let shot = shots[0];
  for (const sh of shots) if (t >= sh.t0) shot = sh;
  const who = (id, tt) => smoothActor(model, id, tt, shot, states);
  // 全景看整段鏡頭裡角色的平均範圍，不跟著人晃
  shot.span ??= [0, 0.25, 0.5, 0.75, 1].map((k) => spread(model, lerp(shot.t0, shot.t1 - 1e-3, k), states)).reduce((a, b) => ({ cx: a.cx + b.cx / 5, span: Math.max(a.span, b.span) }), { cx: 0, span: 0 });
  // 角色的實際外框（鏡頭把大型角色、台詞提到的角色整個拍進來用）
  const boxOf = (id) => {
    const r = anchors[id]?.root;
    if (!r || anchors[id].x < toX(-150) || anchors[id].x > toX(W + 150)) return null; // 在畫面外（等著登場、已經離場）
    const b = new THREE.Box3().setFromObject(r);
    return b.isEmpty() ? null : { min: b.min.toArray(), max: b.max.toArray() };
  };
  const cam = shotCamera(shot, t, who, () => shot.span, boxOf);
  // 撞擊時晃動
  let shake = 0;
  for (const e of model.effects) if (e.shake && t >= e.t && t < e.t + 0.3) shake = Math.max(shake, e.shake * (1 - (t - e.t) / 0.3));
  for (const r of model.rumbles ?? []) if (t >= r.t && t < r.t + r.dur) shake = Math.max(shake, r.k * Math.sin(Math.PI * Math.min(1, (t - r.t) / (r.dur * 0.3))) * (1 - (t - r.t) / r.dur));
  if (shake) { const R = RNG('shake3d', frame); cam.pos[0] += R.r(-1, 1) * 0.06 * shake; cam.pos[1] += R.r(-1, 1) * 0.05 * shake; }
  // 攝影機不鑽進地下、不跑到舞台後面
  cam.pos[2] = Math.max(cam.pos[2], 0.9);
  cam.pos[1] = Math.max(cam.pos[1], stage.world.heightAt(cam.pos[0], cam.pos[2]) + 0.25);
  const C = gl.camera;
  C.aspect = cw / chh; C.fov = cam.fov;
  C.position.set(...cam.pos);
  C.lookAt(...cam.look);
  C.updateProjectionMatrix();
  C.updateMatrixWorld(true);
  gl.bokeh.uniforms.focus.value = C.position.distanceTo(v.set(...cam.look));
  gl.bokeh.uniforms.aperture.value = cam.aperture;
  gl.bloom.strength = stage.world.bloom;
  // 道具看板離攝影機太近（擋在鏡頭前）就淡掉
  for (const p of stage.props.values()) if (p.sp.visible) { const d = p.sp.position.distanceTo(C.position); p.sp.material.opacity = clamp((d - 0.9) / 0.8); p.sp.visible = d > 0.9; }
  // 道具與看板只轉 z（地上的道具不跟著鏡頭傾斜）
  gl.composer.render();

  // ---- 合成到輸出畫布，再疊 2D
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(gl.renderer.domElement, 0, 0, cw, chh);
  const sx = cw / W;
  ctx.setTransform(sx, 0, 0, sx, 0, 0);
  const project = (p3) => { v.copy(p3).project(C); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H, v.z < 1]; };
  /** 某個錨點附近，1 公尺在畫面上是幾像素，換成 2D 特效的縮放比例 */
  const scaleAt = (p3) => { const [, y0] = project(p3); const [, y1] = project(p3.clone().add(new THREE.Vector3(0, 1, 0))); return Math.abs(y0 - y1) / U; };
  const pt = makePainter(ctx, style, env);
  for (const e of model.effects) {
    const d = fxDuration(e);
    if (t < e.t || t >= e.t + d) continue;
    let at = { x: W / 2, y: H * 0.3 }, sc = 1;
    const A = typeof e.at === 'string' ? anchors[e.at] : null;
    if (A) { const P = e.kind === 'flash' && A.hand ? A.hand : A.head, [x, y, ok] = project(P); if (!ok) continue; at = { x, y }; sc = scaleAt(P); }
    else if (typeof e.at === 'number') { const p3 = new THREE.Vector3(toX(stageX(e.at)), 1.3, 0); const [x, y] = project(p3); at = { x, y }; sc = scaleAt(p3); }
    if (e.kind === 'confetti') { at = { x: W / 2, y: 0 }; sc = 1; }
    sc = clamp(sc, 0.4, e.kind === 'confetti' ? 1 : 1.8);
    ctx.save();
    ctx.setTransform(sx * sc, 0, 0, sx * sc, sx * at.x * (1 - sc), sx * at.y * (1 - sc));
    drawEffect(pt, e, at, (t - e.t) / d, t);
    ctx.restore();
  }
  // 相機閃光：整個畫面亮一下
  for (const e of model.effects) if (e.kind === 'flash' && t >= e.t && t < e.t + 0.25) { ctx.fillStyle = `rgba(255,255,255,${0.45 * (1 - (t - e.t) / 0.25)})`; ctx.fillRect(0, 0, W, H); }
  // 暗角
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  // 對話框與字幕
  const avoid = s.captions.map((cap) => captionRect(ctx, cap, t)).filter(Boolean);
  for (const { ch, st } of states) {
    if (!st.talking || !anchors[ch.id]) continue;
    let [x, y, ok] = project(anchors[ch.id].top);
    if (!ok) continue;
    x = clamp(x, 260, W - 260); y = clamp(y, 150, H - 120);
    avoid.push(drawBubble(ctx, style, st.talking.text, x, y, st.talking.u, ch.id + st.talking.t0, avoid));
  }
  for (const cap of s.captions) drawCaption(ctx, style, cap, t);
  // 片頭淡入、片尾淡出
  const fade = Math.max(1 - t / 0.5, 1 - (model.duration - t) / 0.6, 0);
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, fade)})`; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
  return true;
}

/** 鏡頭用的角色位置：前後 0.35 秒加權平均（跌倒、轉身時鏡頭不會甩） */
function smoothActor(model, id, t, shot, states) {
  const row = states.find((s) => s.ch.id === id);
  if (!row) return { p: [0, 0, 0], h: PERSON_H, facing: 1 };
  const a = row.a, ch = row.ch;
  const b = !a ? beastOf(ch) : null;
  const h = a ? heightM(ch, a) : b ? beastH(ch, b) : (ch.kind === 'person' ? PERSON_H : 0.75) * sizeOf(ch);
  let sx = 0, sw = 0, ly = 0, f = 0, kx = 0, ky = 0, kw = 0;
  for (const d of [-0.35, -0.2, -0.1, 0, 0.1, 0.2, 0.35]) {
    const w = 1 - Math.abs(d) * 1.6;
    const st = charState(model, id, clamp(t + d, shot.t0, shot.t1 - 1e-3));
    sx += charX(st.x) * w; sw += w; ly += (st.lift ?? 0) * w; f += st.facing * w;
    // 放風箏：天上的風箏也平滑一下（風箏會飄），鏡頭用它把人和風箏一起拍進來
    if (st.kite) { kx += charX(st.kite.x) * w; ky += ((GROUND - st.kite.y) / U) * w; kw += w; }
  }
  const X = sx / sw, Z = laneZ(ch, row.i);
  // 飛在空中、游在水中的動物：鏡頭對準牠實際的高度
  const up = (((ch.critter ? critterLift(ch.critter) : 0) + (ch.swimY ?? 0)) * sizeOf(ch) * CHAR_SCALE + ly / sw) / U;
  return { p: [X, stage.world.heightAt(X, Z) + up, Z], h, facing: f >= 0 ? 1 : -1, kite: kw ? [kx / kw, ky / kw] : null };
}

/** 在場角色的範圍（跑出畫面外的不算）；鏡頭頭尾各取一次，全景不會跟著人晃 */
function spread(model, t, states) {
  const xs = [];
  for (const { ch, a } of states) {
    const x = charState(model, ch.id, t).x;
    if (!(x > 40 && x < W - 40)) continue;
    // 很長的動物（雷龍）：頭和尾巴也要在全景裡
    const half = a?.animal && CREATURES[a.model]?.len ? (heightM(ch, a) * CREATURES[a.model].len) / 2 : 0;
    xs.push(toX(x) - half, toX(x) + half);
  }
  // 有人投籃：籃球架（柱子到籃框）也要在全景裡
  // 籃框很高：鏡頭再拉遠一點，籃板和投出去的球才拍得到
  let tall = 1;
  if (model.script.actions.some((a) => a.do === 'shoot')) for (const p of model.script.props) if (p.kind === 'hoop') { xs.push(toX(stageX(p.x)), toX(rimOf(p).x)); tall = 1.45; }
  // 有人盪鞦韆、溜滑梯：整座設施都要在全景裡（人在上面比較高，鏡頭拉遠一點）
  for (const p of model.script.props) if (model.script.actions.some((a) => a.prop === p.id && a.do === p.kind && RIDES.has(a.do))) { const w = p.kind === 'slide' ? 1.3 : 0.9; xs.push(toX(stageX(p.x)) - w, toX(stageX(p.x)) + w); }
  if (!xs.length) return { cx: 0, span: 6 };
  const lo = Math.min(...xs), hi = Math.max(...xs);
  return { cx: lerp(0, (lo + hi) / 2, 0.85), span: Math.max(3, hi - lo + 1.5) * tall };
}
