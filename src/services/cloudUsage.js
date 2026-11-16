/**
 * Optional client-side guardrail, NOT an authoritative billing quota.
 * Count attempts before they leave this device. A different device, browser,
 * or direct Netlify function caller will not share this counter.
 */
export const CLOUD_PHOTOS_PER_MONTH = 100;
const KEY_PREFIX = 'smartpantry_cloud_vision_photo_attempts_';

function currentKey(now = new Date()) {
  return KEY_PREFIX + now.getUTCFullYear() + '-' + String(now.getUTCMonth() + 1).padStart(2, '0');
}

export function getCloudPhotoAllowance(now = new Date(), store = typeof localStorage === 'undefined' ? null : localStorage) {
  let used = 0;
  try { used = Math.max(0, Number(store?.getItem(currentKey(now)) || 0) || 0); }
  catch { // Storage may be blocked; fail closed to avoid unintended OCR requests.
    return {used:CLOUD_PHOTOS_PER_MONTH,remaining:0,limit:CLOUD_PHOTOS_PER_MONTH};
  }
  return {used,remaining:Math.max(0,CLOUD_PHOTOS_PER_MONTH-used),limit:CLOUD_PHOTOS_PER_MONTH};
}

export function reserveCloudPhoto(now = new Date(), store = typeof localStorage === 'undefined' ? null : localStorage) {
  const allowance = getCloudPhotoAllowance(now,store);
  if (allowance.remaining <= 0) return false;
  try {
    if (!store) return false;
    store.setItem(currentKey(now),String(allowance.used+1));
    return true;
  } catch {return false;}
}

const PREFERENCE_KEY = 'smartpantry_cloud_scan_mode';
export function isCloudScanEnabled(store = typeof localStorage === 'undefined' ? null : localStorage) {
  try {return store?.getItem(PREFERENCE_KEY) !== 'local';}
  catch {return false;}
}
export function setCloudScanEnabled(enabled, store = typeof localStorage === 'undefined' ? null : localStorage) {
  try {store?.setItem(PREFERENCE_KEY,enabled ? 'cloud' : 'local');return true;}
  catch {return false;}
}
