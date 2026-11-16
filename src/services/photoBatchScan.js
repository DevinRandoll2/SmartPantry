/**
 * Collect first, OCR second. The two-photo pipeline sends the front and date-side
 * photos to Google Cloud Vision through Netlify. A failed or inconclusive cloud
 * response triggers Tesseract for that photo (never uploads Google secrets).
 */
import {scanOnePhoto} from './smartScan';
import {scanAdvancedPhoto} from './advancedPhotoScan';
import {isCloudScanEnabled} from './cloudUsage';

/**
 * Recover an explicit printed date label when the OCR date was recognized but
 * a downstream result omitted its label. Only search the date-side OCR close
 * to the date we actually selected; do not guess a label from the product type.
 * Handles Cloud Vision splitting "BEST\nBY\n10/28/269681" across lines.
 */
function dateLabelFromNearbyOcr(rawText, isoDate) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(isoDate || '')) return null;
  const [year, month, day] = isoDate.split('-').map(Number);
  const lines = String(rawText || '').replace(/\r/g, '\n').split('\n');
  const numericDate = /(?<!\d)(\d{1,4})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{2,10})/g;
  const lineHasSelectedDate = line => {
    for (const m of line.matchAll(numericDate)) {
      const a = +m[1], b = +m[2], rawLast = m[3];
      const yearFirst = m[1].length === 4 && a === year && b === month && +rawLast === day;
      const shortYear = String(year).slice(-2);
      const yearLast = (rawLast === String(year) || rawLast === shortYear ||
        (rawLast.startsWith(shortYear) && rawLast.length > shortYear.length)) &&
        ((a === month && b === day) || (a === day && b === month));
      if (yearFirst || yearLast) return true;
    }
    return false;
  };
  for (let i = 0; i < lines.length; i++) {
    if (!lineHasSelectedDate(lines[i])) continue;
    // Google Vision can put BEST and BY on distinct lines before the date.
    // A date can interrupt the printed label: BEST11/03/2618\nBY.
    // Mask the date before looking for the *complete* printed expression.
    const around = lines.slice(Math.max(0, i - 2), Math.min(lines.length, i + 3)).join(' ')
      .replace(/\d{1,4}\s*[./-]\s*\d{1,2}\s*[./-]\s*\d{2,10}/g, ' DATE ')
      .replace(/\s+/g, ' ');
    const identified = [
      /\bBEST\s*(?:DATE\s*)?(?:IF\s+USED\s+BY|BY|BEFORE)\b|\bBBE\b/i.test(around) && 'Best By',
      /\bUSE\s*(?:DATE\s*)?BY\b|\bUSE\s+OR\s+FREEZE\s+BY\b|\bDISCARD\b/i.test(around) && 'Use By',
      /\bSELL\s*(?:DATE\s*)?BY\b/i.test(around) && 'Sell By',
      /\bEXP(?:IR(?:ATION|ES|Y)?)?\b/i.test(around) && 'Expiration'
    ].filter(Boolean);
    if (identified.length === 1) return identified[0];
    if (identified.length > 1) return null;
  }
  return null;
}

export async function scanPhotoBatch(files, onProgress = () => {}) {
  if (!Array.isArray(files) || files.length < 1 || files.length > 2) {
    throw new Error('Choose one or two grocery photos before scanning.');
  }
  if (files.length === 1) {
    const result = await scanOnePhoto(files[0], onProgress);
    return { ...result, photoSources:[result.cloudStatus === 'connected'
      ? (result.rawText?.includes('LOCAL TESSERACT') ? 'Google Vision + Tesseract backup' : 'Google Cloud Vision')
      : 'Tesseract backup'] };
  }

  const unavailable = (label, error) => ({
    product:'', category:'Other', location:'Pantry', date:'', dateLabel:null,
    dateCandidates:[], cloudStatus:'fallback',fallbackUsed:true,
    engine:'OCR unavailable',warnings:[`${label}: ${error.message}`],rawText:''
  });
  let front;
  let back;
  if (isCloudScanEnabled()) {
    // Send both images simultaneously. Wait for BOTH cloud responses before
    // deciding whether Tesseract is needed. A single photo may contain both
    // product name and date, making expensive on-device OCR unnecessary.
    onProgress('Google Vision: reading both photos at the same time...');
    [front, back] = await Promise.all([
      scanAdvancedPhoto(files[0], 'product', () => {}, {cloudOnly:true})
        .catch(error => unavailable('Front cloud scan failed', error)),
      scanAdvancedPhoto(files[1], 'date', () => {}, {cloudOnly:true})
        .catch(error => unavailable('Back cloud scan failed', error))
    ]);
    const withBackup = async (index, role) => {
      const label = index === 0 ? 'Front' : 'Back';
      onProgress(`Checking missing ${role === 'product' ? 'product name' : 'date'} with Tesseract (${label.toLowerCase()} photo)...`);
      const original = index === 0 ? front : back;
      const next = await scanAdvancedPhoto(files[index], role, () => {},
        original.cloudScanSnapshot ? {cachedCloudScan:original.cloudScanSnapshot,fastLocal:true} : {fastLocal:true})
        .catch(error => unavailable(`${label} fallback failed`, error));
      if (index === 0) front = next; else back = next;
    };
    // Prefer front for product, back for date, but avoid fallback entirely if
    // EITHER cloud response has already provided the needed information.
    if (!front.product && !back.product) {
      await withBackup(0, 'product');
      if (!front.product && !back.product) await withBackup(1, 'product');
    }
    if (!front.date && !back.date) {
      await withBackup(1, 'date');
      if (!front.date && !back.date) await withBackup(0, 'date');
    }
  } else {
    // Local-only mode uses sequential OCR to avoid allocating two large
    // Tesseract WebAssembly workers simultaneously on a memory-limited phone.
    onProgress('Tesseract: reading the product label...');
    front = await scanAdvancedPhoto(files[0], 'product', message=>onProgress(`Photo 1/2: ${message}`), {fastLocal:true})
      .catch(error => unavailable('Front scan failed', error));
    onProgress('Tesseract: reading the printed date...');
    back = await scanAdvancedPhoto(files[1], 'date', message=>onProgress(`Photo 2/2: ${message}`), {fastLocal:true})
      .catch(error => unavailable('Back scan failed', error));
  }
  if (front.engine === 'OCR unavailable' && back.engine === 'OCR unavailable')
    throw new Error('Neither photo could be scanned. Check your connection or retry with clearer photos.');

  // Front-label evidence has priority for naming. Back/date-side evidence takes
  // priority for the printed expiration date; either image can fill missing data.
  const named = front.product ? front : (back.product ? back : null);
  const dated = back.date ? back : (front.date ? front : null);
  const product = named?.product || '';
  const date = dated?.date || '';
  const explicitLabel = dated?.dateLabel && dated.dateLabel !== 'Not specified' ? dated.dateLabel : null;
  const dateLabel = date ? (explicitLabel || dateLabelFromNearbyOcr(dated?.rawText, date) || 'Not specified') : 'Not specified';
  const dateCandidates = dated?.dateCandidates || [];
  const dateConflict = Boolean(front.date && back.date && front.date !== back.date);
  const productConflict = Boolean(front.product && back.product &&
    front.product.toLowerCase() !== back.product.toLowerCase());
  const photoSources=[front.engine,back.engine];
  const cloudCount=[front,back].filter(x=>x.cloudStatus==='connected').length;
  const cloudStatus=cloudCount===2?'connected':cloudCount===1?'partial':'fallback';
  const usedFallback=front.fallbackUsed||back.fallbackUsed;

  return {
    product,
    category: named?.category || 'Other',
    location: (front.storageExplicit ? front.location : back.storageExplicit ? back.location : named?.location) || 'Pantry',
    date,
    dateLabel,
    quantity:1,
    barcode:'',
    source: usedFallback
      ? `${cloudCount ? 'Google Vision + ' : ''}Tesseract backup (two photos)`
      : 'Google Cloud Vision OCR (two photos)',
    cloudStatus,
    photoSources,
    dateNeedsReview:Boolean(date), // Dates on packaging always need confirmation.
    dateYearInferred:Boolean(dated?.dateYearInferred),
    dateCandidates,
    visualSuggestion:null,
    warnings:[
      ...front.warnings.map(x=>`Photo 1: ${x}`),
      ...back.warnings.map(x=>`Photo 2: ${x}`),
      ...(dateConflict?['The two photos gave different dates. Check the printed date carefully.']:[]),
      ...(front.storageExplicit && back.storageExplicit && front.location !== back.location ? ['Conflicting storage directions detected in the two photos. Follow the actual packaging.'] : []),
      ...(dated?.dateInterpretationWarning ? [dated.dateInterpretationWarning] : []),
      ...(productConflict?['The two photos appear to identify different products. Check that both photos belong to the same item.']:[]),
      ...(dated?.dateYearInferred ? [
        `The package shows a month and day without a year. ${date.slice(0,4)} is the CURRENT YEAR suggestion, not a year read from the package. Verify or change the year before saving.`,
        'An assumed year can make the item appear expired. Do not rely on it until confirmed.'
      ] : date ? ['Verify the printed date and year on the physical package before saving.'] : ['No reliable printed date was found. Retake the date side or correct the information.']),
      ...(!product?['Product name was not identified from the package. Retake the front label or correct the name.']:[])
    ],
    rawText:[`PHOTO 1 — ${front.engine}\n${front.rawText || '(no text)'}`,
      `PHOTO 2 — ${back.engine}\n${back.rawText || '(no text)'}`].join('\n\n')
  };
}
