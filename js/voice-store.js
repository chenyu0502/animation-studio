/**
 * AI 配音結果存在瀏覽器的 IndexedDB，重新整理網頁、改天再打開作品都還在，不用再花配音額度。
 * 以「登入帳號 + 配音前劇本」的 SHA-256 當鑰匙；最多留 MAX 筆，超過時刪最舊的。
 * 語音約每秒 64KB（base64），一部動畫通常 1～3MB，localStorage 放不下所以用 IndexedDB。
 * 無痕模式、空間不足等存取失敗時當作沒有存，不影響配音。
 */

const DB = 'animate-voice';
const STORE = 'clips';
const MAX = 30;

let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((ok, no) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    }).catch((e) => { dbp = null; throw e; });
  }
  return dbp;
}

const done = (req) => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });

/** 劇本文字 → 鑰匙 */
export async function voiceKey(uid, text) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${uid ?? ''}\n${text}`));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** 讀出存過的配音（{ clips, model }），沒有回 null */
export async function loadVoice(key) {
  try {
    const d = await db();
    const v = await done(d.transaction(STORE).objectStore(STORE).get(key));
    return v?.res ?? null;
  } catch {
    return null;
  }
}

/** 存配音結果，並刪掉超過上限的舊資料 */
export async function saveVoice(key, res) {
  try {
    const d = await db();
    const { clips, model } = res;
    await done(d.transaction(STORE, 'readwrite').objectStore(STORE).put({ res: { clips, model }, at: Date.now() }, key));
    const st = d.transaction(STORE, 'readwrite').objectStore(STORE);
    const [keys, vals] = await Promise.all([done(st.getAllKeys()), done(st.getAll())]);
    if (keys.length > MAX) {
      const old = keys.map((k, i) => [k, vals[i]?.at ?? 0]).sort((a, b) => a[1] - b[1]).slice(0, keys.length - MAX);
      for (const [k] of old) st.delete(k);
    }
    return true;
  } catch {
    return false;
  }
}
