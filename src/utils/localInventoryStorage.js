/**
 * Guest inventory persistence. Photo previews are base64 and can exhaust the ~5 MB
 * localStorage quota. Instead of failing (and losing the item on reload), fall back to
 * saving every item WITHOUT its photos, then without photos for the oldest items last.
 */
export const LOCAL_INVENTORY_KEY = 'smartpantry_inventory';

export function stripPhotos(items) {
  return items.map(({image, dateImage, ...rest}) => rest);
}

/** Returns {ok, photosDropped}. ok=false only if even the photo-free list cannot be stored. */
export function saveLocalInventory(items, store = typeof localStorage === 'undefined' ? null : localStorage) {
  if (!store) return {ok:false, photosDropped:false};
  try { store.setItem(LOCAL_INVENTORY_KEY, JSON.stringify(items)); return {ok:true, photosDropped:false}; }
  catch { /* quota: try progressively smaller payloads */ }
  // Keep photos for the newest items only, halving until it fits.
  for (let keep = Math.floor(items.length / 2); keep > 0; keep = Math.floor(keep / 2)) {
    const trimmed = items.map((item, index) => index >= items.length - keep ? item : stripPhotos([item])[0]);
    try { store.setItem(LOCAL_INVENTORY_KEY, JSON.stringify(trimmed)); return {ok:true, photosDropped:true}; }
    catch { /* keep shrinking */ }
  }
  try { store.setItem(LOCAL_INVENTORY_KEY, JSON.stringify(stripPhotos(items))); return {ok:true, photosDropped:true}; }
  catch { return {ok:false, photosDropped:true}; }
}
