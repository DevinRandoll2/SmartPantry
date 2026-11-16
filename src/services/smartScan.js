/** One-photo pipeline: Google Vision OCR -> barcode / Tesseract fallback -> optional MobileNet suggestion. */
import { recognizeProduct } from '../components/RecognitionService';
import { recognizeAppearance } from '../utils/visualRecognition';
import { lookupBarcode } from '../utils/barcodeLookup';
import { parseGroceryData } from '../utils/groceryParser';
import { cloudVisionScan } from './cloudVision';
import {isCloudScanEnabled} from './cloudUsage';

export async function detectBarcodeFromImage(file, options = {}) {
  if (typeof globalThis.BarcodeDetector === 'function') {
    try {
      const detector = new globalThis.BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e']});
      const bitmap = await createImageBitmap(file);
      try {
        const matches = await detector.detect(bitmap);
        if (matches.length) return matches[0].rawValue;
      } finally { bitmap.close(); }
    } catch(error) {console.info('Native barcode detector fallback:',error);}
  }
  // When iOS lacks native barcode detection, do not block the fast scan on
  // loading html5-qrcode. Barcode entry remains in Advanced tools.
  if (options.fast) return '';
  const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
  const holder = document.createElement('div');
  holder.id = `scan-${Math.random().toString(36).slice(2)}`;
  holder.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:360px;height:280px;overflow:hidden;';
  document.body.appendChild(holder);
  let scanner;
  try {
    scanner = new Html5Qrcode(holder.id, {verbose:false,formatsToSupport:[
      Html5QrcodeSupportedFormats.EAN_13,Html5QrcodeSupportedFormats.EAN_8,
      Html5QrcodeSupportedFormats.UPC_A,Html5QrcodeSupportedFormats.UPC_E
    ]});
    return await scanner.scanFile(file, false);
  } finally {
    try { scanner?.clear(); } catch { /* scanner already closed */ }
    holder.remove();
  }
}

export function getUseGuidance({date,dateLabel,category,location}) {
  const loc = location || 'Pantry';
  const days = date ? Math.round((new Date(`${date}T12:00:00`) - new Date(new Date().toDateString() + ' 12:00:00')) / 86400000) : null;
  const storage = loc === 'Fridge' ? 'Keep refrigerated; follow the package instructions.'
    : loc === 'Freezer' ? 'Keep frozen; follow the package instructions.'
    : loc === 'Counter' ? 'Store appropriately at room temperature; check the package.'
    : 'Store in a cool, dry place unless the label says otherwise.';
  let usage = date ? `Printed date: ${date}.` : 'No use-by date was reliably detected.';
  if (dateLabel === 'Best By') usage += ' “Best by” generally refers to quality, not an automatic safety cutoff.';
  else if (dateLabel === 'Use By' || dateLabel === 'Expiration') usage += ' Follow the food label and storage instructions; do not rely on the date alone for safety.';
  if (days !== null && days < 0) usage += ' This date has already passed.';
  else if (days !== null && days <= 3) usage += ' This item needs attention soon.';
  else if (days !== null) usage += ' You can schedule reminders before this printed date.';
  return {storage,usage,days};
}

export async function scanOnePhoto(file, onProgress = () => {}) {
  onProgress(isCloudScanEnabled() ? 'Google Vision: reading the package...' : 'Local-only: reading packaging with Tesseract...');
  let cloud = null;
  let cloudError = null;
  let parsedCloud = {};
  try {
    cloud = await cloudVisionScan(file);
    parsedCloud = parseGroceryData({text:cloud.text, labels:cloud.labels});
  } catch (error) {
    cloudError = error;
    console.info('Cloud OCR not available; local fallback will be attempted:', error.message);
  }

  // FAST PATH: A useful cloud name AND date need no expensive barcode, MobileNet,
  // or Tesseract work. MobileNet is large and can delay iPhone scans even when OCR
  // has already recognized the grocery correctly.
  let barcodeResult = {};
  let visualResult = {};
  let local = {};
  let localError = null;
  if (!parsedCloud.product || !parsedCloud.date) {
    const barcodePromise = parsedCloud.product
      ? Promise.resolve({})
      : detectBarcodeFromImage(file, {fast:true})
        .then(async barcode => ({barcode,item:barcode ? await lookupBarcode(barcode) : null}))
        .catch(error => ({error}));
    const localPromise = recognizeProduct(file, {fast:true, timeoutMs:14000})
      .then(result => ({result}))
      .catch(error => ({error}));
    onProgress(cloud ? 'Checking only the missing details...' : 'Google Vision unavailable; trying Tesseract...');
    const [barcode, fallback] = await Promise.all([barcodePromise, localPromise]);
    barcodeResult = barcode;
    local = fallback.result || {};
    localError = fallback.error || null;
  }
  const database = barcodeResult.item;
  // Visual classification is only worthwhile when all reliable product evidence
  // is missing; it must not hold up successful Cloud Vision scans.
  if (!database?.product && !parsedCloud.product && !local.product) {
    onProgress('Trying visual product recognition as a last resort...');
    visualResult = await recognizeAppearance(file)
      .then(value => ({value})).catch(error => ({error}));
  }
  const visual = visualResult.value?.candidate;

  const product = database?.product || parsedCloud.product || local.product || '';
  const category = database?.category || (parsedCloud.product ? parsedCloud.category : '')
    || (local.product ? local.category : '') || 'Other';
  const location = (parsedCloud.storageExplicit ? parsedCloud.location : '') || database?.location || (parsedCloud.product ? parsedCloud.location : '')
    || (local.product ? local.location : '') || 'Pantry';
  const date = parsedCloud.date || local.date || '';
  const dateCandidates = parsedCloud.dateCandidates?.length ? parsedCloud.dateCandidates : (local.dateCandidates || []);
  const dateConflict = Boolean(parsedCloud.date && local.date && parsedCloud.date !== local.date);
  const dateNeedsReview = Boolean(date && (
    dateConflict || (parsedCloud.date ? parsedCloud.dateNeedsReview : local.dateNeedsReview) ||
    (parsedCloud.date ? parsedCloud.dateYearInferred : local.dateYearInferred) ||
    !!cloud // Even a cloud result can be wrong; require one-tap human confirmation.
  ));

  const source = database ? 'Barcode + Open Food Facts' : parsedCloud.product ? 'Google Cloud Vision OCR'
    : local.product ? (cloud ? 'Google Vision + Tesseract' : 'Tesseract OCR (local)')
    : cloud ? 'Google Cloud Vision (unverified)' : 'Tesseract / visual suggestions only';
  const combinedRawText = [cloud?.text ? `GOOGLE CLOUD VISION\n${cloud.text}` : '',
    local.rawText ? `LOCAL TESSERACT\n${local.rawText}` : ''].filter(Boolean).join('\n\n');
  const visualSuggestion = !product && visual ?
    {product:visual.product,category:visual.category,location:visual.location} : null;

  return {
    product,
    date,
    dateLabel: (parsedCloud.date ? parsedCloud.dateLabel : local.dateLabel) || 'Not specified',
    category,
    location,
    quantity:1,
    barcode:barcodeResult.barcode || '',
    source,
    cloudStatus:cloud ? 'connected' : 'fallback',
    dateSource:dateCandidates[0]?.raw || '',
    dateNeedsReview,
    dateYearInferred:Boolean(parsedCloud.date ? parsedCloud.dateYearInferred : local.dateYearInferred),
    dateCandidates,
    visualSuggestion,
    warnings:[
      ...(cloudError ? [`Google Cloud Vision not used: ${cloudError.message}. Local OCR was attempted.`] : []),
      ...(localError ? ['Local Tesseract OCR could not read this photo.'] : []),
      ...(local.timedOut ? ['Fast Tesseract backup reached its 14-second limit. Take a clearer date-side photo or use Advanced if needed.'] : []),
      ...(visualResult.error ? ['MobileNet was unavailable on this device.'] : []),
      ...(barcodeResult.error && !product ? ['No readable barcode was found; text and image detection were attempted.'] : []),
      ...(dateConflict ? ['Google Vision and local OCR read different dates. Check the printed date.'] : []),
      ...((parsedCloud.date ? parsedCloud.dateInterpretationWarning : local.dateInterpretationWarning) ? [(parsedCloud.date ? parsedCloud.dateInterpretationWarning : local.dateInterpretationWarning)] : []),
      ...(dateNeedsReview ? ['Check the date on the physical package before saving.'] : []),
      ...(!product ? ['Product name could not be reliably identified from the label or barcode.'] : []),
      ...(!date ? ['No trustworthy use-by date found. Retake the date side or correct it manually.'] : [])
    ],
    rawText:combinedRawText
  };
}
