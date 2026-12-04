// 我的作品與演員班底的雲端儲存：Claude Flow 的 Firestore（animate/{uid}/data/works、cast）。
// 動畫製作本身不載入 Firebase，透過登入檢查提供的 window.ClaudeFlowAnimate（loadData、saveData）存取。
// 瀏覽器的 localStorage 當快取：畫面照常同步讀寫 localStorage，有變動時再存到雲端；
// 打開頁面時以雲端為準覆蓋快取。雲端還沒有資料時，把這台電腦原本存的作品與角色搬上去。
// 雲端無法使用（未登入、離線、資料庫規則尚未發布）時，照舊只存在這台電腦。

export const CLOUD_KINDS = { works: (uid) => `animate-works:${uid}`, cast: (uid) => `animate-cast:${uid}` };
const DEBOUNCE_MS = 800;

/**
 * @param {{ read: (k: string, d: any) => any, write: (k: string, v: any) => void,
 *           onPulled: (kind: string) => void, onStatus: (s: { mode: 'local'|'syncing'|'cloud'|'error', reason?: string }) => void }} o
 */
export function createCloud({ read, write, onPulled, onStatus, delay = DEBOUNCE_MS }) {
  let bridge = null, uid = null, active = false;
  const timers = {}, pending = {};
  const kindOf = (key) => Object.keys(CLOUD_KINDS).find((k) => uid && CLOUD_KINDS[k](uid) === key) ?? null;
  const fail = (reason) => { onStatus({ mode: 'error', reason }); };

  async function flush(kind) {
    delete timers[kind];
    const value = pending[kind];
    delete pending[kind];
    onStatus({ mode: 'syncing' });
    const r = await bridge.saveData(kind, value).catch(() => ({ ok: false, reason: '雲端存取失敗' }));
    if (!r?.ok) fail(r?.reason ?? '雲端存取失敗');
    else if (!Object.keys(timers).length) onStatus({ mode: 'cloud' });
  }

  return {
    get active() { return active; },
    /** 登入完成後呼叫：從雲端讀取，或把這台電腦的資料搬上去 */
    async start(b) {
      if (!b?.loadData || !b?.saveData || !b.uid) { onStatus({ mode: 'local' }); return false; }
      bridge = b; uid = b.uid;
      onStatus({ mode: 'syncing' });
      for (const kind of Object.keys(CLOUD_KINDS)) {
        const key = CLOUD_KINDS[kind](uid);
        const r = await b.loadData(kind).catch(() => ({ ok: false, reason: '雲端存取失敗' }));
        if (!r?.ok) { fail(r?.reason ?? '雲端存取失敗'); return false; }
        if (Array.isArray(r.value)) { write(key, r.value); onPulled(kind); continue; }
        // 雲端還沒有：把這台電腦原本存的搬上去
        const local = read(key, []);
        if (Array.isArray(local) && local.length) {
          const s = await b.saveData(kind, local).catch(() => ({ ok: false, reason: '雲端存取失敗' }));
          if (!s?.ok) { fail(s?.reason ?? '雲端存取失敗'); return false; }
        }
      }
      active = true;
      onStatus({ mode: 'cloud' });
      return true;
    },
    /** localStorage 寫入後呼叫：作品或角色有變動就排程存到雲端（連續修改只存最後一次） */
    changed(key, value) {
      const kind = active && kindOf(key);
      if (!kind) return;
      pending[kind] = value;
      clearTimeout(timers[kind]);
      timers[kind] = setTimeout(() => flush(kind), delay);
    },
  };
}
