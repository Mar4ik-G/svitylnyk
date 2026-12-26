// Фонове фото: зменшуємо під екран і зберігаємо файлом у медіатеці, а у вигляді лишається тільки адреса.
import { style } from './state.js';

const W = 3840, H = 2160;   // більше за 4K жоден телевізор не покаже, а пам'ять і час малювання росли б

// gif і webp бувають рухомими — такий фон лишаємо, як є; нерухомий стане звичайним фото
async function isAnimated(blob) {
  if (!/gif|webp/.test(blob.type)) return false;
  try {
    const d = new ImageDecoder({ data: await blob.arrayBuffer(), type: blob.type });
    await d.tracks.ready;
    const moving = d.tracks.selectedTrack.animated; d.close(); return moving;
  } catch { return true; }
}
// → { bytes, ext } або null, якщо фото вже не більше за екран
async function shrink(blob) {
  if (await isAnimated(blob)) return null;
  const img = await createImageBitmap(blob);
  try {
    const k = Math.max(W / img.width, H / img.height);   // фото заповнює екран, тому рахуємо за меншою стороною
    if (k >= 1 && blob.size < 6e6 && !/gif|webp/.test(blob.type)) return null;
    const c = new OffscreenCanvas(Math.round(img.width * Math.min(1, k)), Math.round(img.height * Math.min(1, k)));
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const out = await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    return { bytes: new Uint8Array(await out.arrayBuffer()), ext: 'jpg' };
  } finally { img.close(); }
}
/** Вікно вибору → адреса фото або null */
export async function pickBackground() {
  const f = await api.pickBackground(); if (!f) return null;
  const type = 'image/' + f.ext.replace('jpg', 'jpeg');
  const small = await shrink(new Blob([f.bytes], { type }));
  return api.saveBackground(...(small ? [small.bytes, small.ext] : [f.bytes, f.ext]));
}
/** Велике фото з попередньої версії зменшуємо один раз. Повертає true, якщо адреса змінилася. */
export async function shrinkOldBackground() {
  const url = style().bgImage;
  if (!url || !url.startsWith('svmedia:')) return false;
  const r = await fetch(url); if (!r.ok) return false;
  const small = await shrink(await r.blob()); if (!small || style().bgImage !== url) return false;
  style().bgImage = await api.saveBackground(small.bytes, small.ext);
  return true;
}
