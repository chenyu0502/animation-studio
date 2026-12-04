// 用法：node tools/animpack.mjs 輸入.glb 輸出.glb（需要 @gltf-transform/core、extensions、functions）
// 動畫 glb 壓縮：resample 去掉多餘關鍵格、刪掉沒用到的資料，旋轉改成 16 位元正規化整數（glTF 2.0 核心允許）
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { resample, prune, dedup } from '@gltf-transform/functions';
const [inp, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inp);
await doc.transform(resample({ tolerance: 2e-4 }), dedup(), prune());
const done = new Set();
for (const a of doc.getRoot().listAnimations()) for (const s of a.listSamplers()) {
  const o = s.getOutput();
  if (o.getElementSize() !== 4 || done.has(o)) continue;
  done.add(o);
  const src = o.getArray(), dst = new Int16Array(src.length);
  for (let i = 0; i < src.length; i++) dst[i] = Math.round(Math.max(-1, Math.min(1, src[i])) * 32767);
  o.setArray(dst).setNormalized(true);
}
await doc.transform(dedup());
await io.write(out, doc);
