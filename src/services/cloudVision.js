import {reserveCloudPhoto,isCloudScanEnabled} from './cloudUsage';
import {firebaseConfigured,getFirebaseClient} from './firestoreInventory';
/** Optional server-side Google Vision OCR: no Google keys are ever sent to the browser. */
function toBase64Jpeg(file) {
  return new Promise(async (resolve, reject) => {
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      const maxSide = 2200;
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      let base64 = canvas.toDataURL('image/jpeg',0.82).split(',')[1];
      if (base64.length > 4_000_000) {
        const smaller = document.createElement('canvas');
        const s = Math.min(1, 1600 / Math.max(canvas.width,canvas.height));
        smaller.width = Math.max(1,Math.round(canvas.width * s));
        smaller.height = Math.max(1,Math.round(canvas.height * s));
        smaller.getContext('2d').drawImage(canvas,0,0,smaller.width,smaller.height);
        base64 = smaller.toDataURL('image/jpeg',0.78).split(',')[1];
      }
      if (base64.length > 4_000_000) throw new Error('This image is too large for cloud scanning.');
      resolve(base64);
    } catch(error) { reject(error); }
    finally { bitmap?.close?.(); }
  });
}

async function getIdToken() {
  if (!firebaseConfigured) return null;
  try {
    const {auth} = await getFirebaseClient();
    return (await auth.currentUser?.getIdToken()) || null;
  } catch { return null; }
}

export async function cloudVisionScan(file, tokenProvider = getIdToken) {
  if (!isCloudScanEnabled()) throw new Error('Cloud OCR is turned off on this phone. Using Tesseract locally.');
  // Check sign-in first so a guest never spends the local photo allowance on a request the server will refuse.
  const idToken = await tokenProvider();
  if (!idToken) throw new Error('Sign in to use Google Vision. Using Tesseract locally.');
  // Conservative, local-device only allowance. Never treat this as a global
  // billable-unit limit; quotas and API disablement live in Google Cloud.
  if (!reserveCloudPhoto()) throw new Error('This device reached its monthly cloud photo allowance. Using Tesseract backup to avoid additional cloud requests.');
  const base64 = await toBase64Jpeg(file);
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(), 25000);
  try {
    const response = await fetch('/.netlify/functions/vision-ocr', {
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${idToken}`},
      body:JSON.stringify({base64,contentType:'image/jpeg'}),
      signal:controller.signal
    });
    const mime = response.headers.get('content-type') || '';
    if (!mime.includes('application/json')) throw new Error('Cloud endpoint not running. Use Netlify Dev or deploy the function.');
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Cloud Vision unavailable.');
    return result;
  } finally { clearTimeout(timeout); }
}
