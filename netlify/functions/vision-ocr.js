/**
 * SmartPantry Google Cloud Vision OCR proxy.
 * Credentials never leave the server. Do not place service account JSON in Vite env variables.
 * Callers must send a valid Firebase ID token (Authorization: Bearer ...), verified with the same
 * FIREBASE_ADMIN_CREDENTIALS_JSON used by push reminders. Guests use local Tesseract instead.
 * Still set a Google Cloud quota and budget alert as the final spending backstop.
 */

const MAX_BODY_CHARS = 4_600_000;
const MAX_IMAGE_BYTES = 3_200_000;
const ALLOWED_CONTENT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const response = (statusCode, data) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  },
  body: JSON.stringify(data)
});

const recentByIp = new Map();
function limitedByBestEffortWindow(key) {
  // In-memory throttling is only per warm function instance; authentication is the real gate.
  const ip = key;
  if (!ip) return false;
  const now = Date.now();
  if (recentByIp.size > 2000) {
    for (const [key, value] of recentByIp) if (now - value.start > 60_000) recentByIp.delete(key);
  }
  const entry = recentByIp.get(ip) || {start:now, count:0};
  if (now - entry.start > 60_000) {entry.start = now; entry.count = 0;}
  entry.count += 1;
  recentByIp.set(ip, entry);
  return entry.count > 8;
}


let authenticate = defaultAuthenticate;
async function defaultAuthenticate(event) {
  const raw = process.env.FIREBASE_ADMIN_CREDENTIALS_JSON;
  if (!raw) throw Object.assign(new Error('Cloud scanning needs one-time server setup by the app owner.'), {status:503});
  const token = (event.headers?.authorization || event.headers?.Authorization || '').match(/^Bearer ([^\s]+)$/)?.[1];
  if (!token || token.length > 8192) throw Object.assign(new Error('Sign in to use Google Vision.'), {status:401});
  const {initializeApp, cert, getApps} = require('firebase-admin/app');
  const {getAuth} = require('firebase-admin/auth');
  let app;
  try {
    app = getApps().find(a => a.name === 'smartpantry-ocr') ||
      initializeApp({credential:cert(JSON.parse(raw))}, 'smartpantry-ocr');
  } catch { throw Object.assign(new Error('Cloud scanning server credentials are invalid.'), {status:503}); }
  try { return (await getAuth(app).verifyIdToken(token, true)).uid; }
  catch { throw Object.assign(new Error('Sign in again to use Google Vision.'), {status:401}); }
}

function getCredentials() {
  const encoded = process.env.GOOGLE_CLOUD_CREDENTIALS_JSON;
  if (!encoded) return null;
  let credentials;
  try { credentials = JSON.parse(encoded); } catch { throw new Error('Invalid private credential configuration.'); }
  if (!credentials.client_email || !credentials.private_key || !credentials.project_id) {
    throw new Error('Incomplete private credential configuration.');
  }
  return credentials;
}

exports.handler = async function handler(event) {
  // Emergency cloud OCR off switch: set GOOGLE_VISION_ENABLED=false as a Netlify
  // Functions environment variable and redeploy. Tesseract still runs client-side.
  if (String(process.env.GOOGLE_VISION_ENABLED || '').trim().toLowerCase() === 'false') {
    return response(503, {error:'Google Vision is paused for cost control. SmartPantry can use local Tesseract.'});
  }
  if (event.httpMethod !== 'POST') {
    return response(405, {error:'Use POST to scan an image.'});
  }
  if (!event.headers?.['content-type']?.toLowerCase().includes('application/json')) {
    return response(415, {error:'Upload a JSON image request.'});
  }
  if (!event.body || event.body.length > MAX_BODY_CHARS) {
    return response(413, {error:'Image is too large. Retake it or use a smaller image.'});
  }
  let uid;
  try { uid = await authenticate(event); }
  catch (error) { return response(error.status || 401, {error:error.message || 'Sign in to use Google Vision.'}); }
  if (!uid) return response(401, {error:'Sign in to use Google Vision.'});
  if (limitedByBestEffortWindow(uid)) {
    return response(429, {error:'Too many scans. Please try again later.'});
  }

  let credentials;
  try { credentials = getCredentials(); }
  catch (error) {
    console.error('Cloud Vision credential configuration error:', error.message);
    return response(503, {error:'Google Vision credentials have not been configured correctly.'});
  }
  if (!credentials) {
    return response(503, {error:'Cloud Vision has not been activated in Netlify yet.'});
  }

  let imageData;
  try { imageData = JSON.parse(event.body); }
  catch { return response(400, {error:'Invalid image request.'}); }
  const base64 = imageData?.base64;
  if (!ALLOWED_CONTENT_TYPES.has(imageData?.contentType) || typeof base64 !== 'string' ||
      base64.length > MAX_BODY_CHARS || base64.length < 120 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    return response(400, {error:'Upload a JPEG, PNG, or WebP image.'});
  }
  const buffer = Buffer.from(base64, 'base64');
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) {
    return response(413, {error:'Image is too large. Try a closer, smaller photo.'});
  }
  const looksLikeJpeg = buffer[0] === 0xff && buffer[1] === 0xd8;
  const looksLikePng = buffer.length > 8 && buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const looksLikeWebp = buffer.length > 12 && buffer.toString('ascii',0,4) === 'RIFF' && buffer.toString('ascii',8,12) === 'WEBP';
  if (!((imageData.contentType === 'image/jpeg' && looksLikeJpeg) ||
    (imageData.contentType === 'image/png' && looksLikePng) ||
    (imageData.contentType === 'image/webp' && looksLikeWebp))) {
    return response(400, {error:'The file does not match its image type.'});
  }

  try {
    const vision = require('@google-cloud/vision');
    const client = new vision.ImageAnnotatorClient({credentials, projectId:credentials.project_id});
    const [result] = await client.batchAnnotateImages({
      requests:[{
        image:{content:buffer},
        // The parser names products from printed text only, so LABEL_DETECTION is not requested.
        features:[{type:'TEXT_DETECTION',maxResults:1}]
      }]
    });
    const item = result?.responses?.[0];
    if (!item || item.error?.message) {
      console.error('Cloud Vision scan returned an error:', item?.error?.code || 'empty response');
      return response(502, {error:'Cloud Vision could not analyze this photo. Local OCR can still be used.'});
    }
    const text = String(item.fullTextAnnotation?.text || item.textAnnotations?.[0]?.description || '').slice(0,12000);
    return response(200, {
      engine:'Google Cloud Vision',
      text,
      labels:[],
      detected: Boolean(text.trim())
    });
  } catch (error) {
    // Do not expose Google errors or credentials to the browser.
    console.error('Cloud Vision request failed:', String(error?.message || error).slice(0,300));
    return response(502, {error:'Google Vision request failed. Check billing, credentials, API enablement and function logs.'});
  }
};

// Test hook: lets unit tests replace Firebase verification.
exports.__setAuthenticator = fn => { authenticate = fn || defaultAuthenticate; };
