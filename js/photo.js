// 角色建立「從圖片建立」用的圖片處理：讀本機的人物圖檔，縮小成 JPEG 再交給 AI 看。
// 重新畫一次的 JPEG 不含原檔的拍攝地點等資訊（EXIF）；圖片只留在這個頁面，不存進瀏覽器或雲端。

export const PHOTO_SIDE = 1024;
const MAX_FILE = 30 * 1024 * 1024;

/** 縮小後的寬高：長邊不超過 side，不放大 */
export function fitSize(w, h, side = PHOTO_SIDE) {
  const k = Math.min(1, side / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

/** 拖放、貼上的資料裡第一張圖片檔（沒有回 null） */
export function imageFrom(data) {
  return [...(data?.files ?? [])].find((f) => f.type.startsWith('image/')) ?? null;
}

/** 圖檔 → 縮小的 JPEG data URL；讀不出來時丟出看得懂的錯誤 */
export async function readPhoto(file) {
  if (file.type && !file.type.startsWith('image/')) throw new Error('這不是圖片檔，請選 JPG、PNG 或 WebP。');
  if (file.size > MAX_FILE) throw new Error('圖片超過 30 MB，請換一張小一點的。');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error('這個瀏覽器讀不出這張圖（例如 iPhone 的 HEIC），請先轉成 JPG 或 PNG。'); });
    const [w, h] = fitSize(img.naturalWidth || PHOTO_SIDE, img.naturalHeight || PHOTO_SIDE);
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); // 去背的 PNG 墊白底，才不會變成黑底
    ctx.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.88);
  } finally { URL.revokeObjectURL(url); }
}
