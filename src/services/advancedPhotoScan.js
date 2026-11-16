/**
 * Advanced two-photo OCR. Each photo is sent to the same authenticated server-side
 * Netlify Vision function used by one-photo Smart Scan. Tesseract remains on-device
 * as a fallback if the cloud fails or misses the expected field for that slot.
 * Product and printed date suggestions must still be checked before saving.
 */
import { cloudVisionScan } from './cloudVision';
import {isCloudScanEnabled} from './cloudUsage';
import { recognizeProduct } from '../components/RecognitionService';
import { parseGroceryData } from '../utils/groceryParser';

export async function scanAdvancedPhoto(file, role = 'product', onProgress = () => {}, options = {}) {
  let cloud = null;
  let cloudResult = null;
  let cloudError = null;

  onProgress(isCloudScanEnabled() ? 'Scanning with Google Cloud Vision...' : 'Local-only mode: preparing Tesseract scan...');
  if (options.cachedCloudScan) {
    ({cloud, cloudResult, cloudError} = options.cachedCloudScan);
  } else {
    try {
      cloud = await cloudVisionScan(file);
      cloudResult = parseGroceryData({ text: cloud.text || '', labels: cloud.labels || [] });
    } catch (error) {
      cloudError = error;
      console.info('Two-photo Google Vision unavailable; using Tesseract backup:', error.message);
    }
  }

  // Photo 1 favors package/product recognition; Photo 2 favors the printed date.
  // Either photo can still contribute both fields to the combined result.
  const expectedField = role === 'date' ? 'date' : 'product';
  const useLocalBackup = !options.cloudOnly && (!cloud || !cloudResult?.[expectedField]);
  let local = null;
  let localError = null;
  if (useLocalBackup) {
    onProgress(cloud
      ? 'Google Vision missed an important field. Trying local Tesseract backup...'
      : 'Google Vision unavailable. Trying local Tesseract backup...');
    try {
      local = await recognizeProduct(file, options.fastLocal ? {fast:true, timeoutMs:14000} : {});
    } catch (error) {
      localError = error;
      console.info('Two-photo local OCR backup unavailable:', error.message);
    }
  }
  if (!options.cloudOnly && !cloud && !local) {
    throw new Error(`Google Vision and Tesseract could not scan this photo. ${cloudError?.message || localError?.message || ''}`.trim());
  }

  const result = cloudResult || {};
  const productFromCloud = Boolean(result.product);
  const dateFromCloud = Boolean(result.date);
  const dateFromBackup = !dateFromCloud && Boolean(local?.date);
  const fallbackUsed = Boolean(local);
  const chosenProduct = result.product || local?.product || '';
  const chosenDate = result.date || local?.date || '';
  const chosenDateCandidates = dateFromCloud
    ? (result.dateCandidates || [])
    : (local?.dateCandidates || []);

  // Mark cloud-extracted dates as needing a physical package review: higher OCR
  // accuracy is not proof that the detected date is an expiry date or is correct.
  const dateCandidates = chosenDateCandidates.map(candidate => ({
    ...candidate,
    needsReview: candidate.needsReview || (dateFromCloud && candidate.date === chosenDate)
  }));
  const warnings = [
    ...(cloudError ? [`Google Vision unavailable: ${cloudError.message}`] : []),
    ...(cloud && !cloudResult?.[expectedField] && !options.cloudOnly ? [`Cloud OCR could not confirm the ${expectedField === 'date' ? 'printed date' : 'product name'}; Tesseract backup attempted.`] : []),
    ...(localError ? ['Local Tesseract backup could not read this image.'] : []),
    ...(local?.timedOut ? ['Automatic Tesseract backup stopped after 14 seconds; try Advanced or a clearer photo.'] : [])
  ];
  const rawText = [
    cloud ? `GOOGLE CLOUD VISION\n${cloud.text || '(no text detected)'}` : '',
    local ? `TESSERACT BACKUP\n${local.rawText || '(no text detected)'}` : ''
  ].filter(Boolean).join('\n\n');

  return {
    product: chosenProduct,
    category: productFromCloud ? result.category : (local?.category || 'Other'),
    location: productFromCloud ? result.location : (local?.location || 'Pantry'),
    storageExplicit: Boolean(result.storageExplicit || local?.storageExplicit),
    dateInterpretationWarning: (dateFromCloud ? result.dateInterpretationWarning : local?.dateInterpretationWarning) || '',
    productScore: productFromCloud ? result.productScore : (local?.productScore || 0),
    date: chosenDate,
    dateLabel: dateFromCloud ? result.dateLabel : (local?.dateLabel || null),
    dateScore: dateFromCloud ? result.dateScore : (local?.dateScore || 0),
    dateCandidates,
    dateNeedsReview: Boolean(chosenDate && (dateFromCloud || dateFromBackup || result.dateNeedsReview || local?.dateNeedsReview)),
    dateYearInferred: dateFromCloud ? Boolean(result.dateYearInferred) : Boolean(local?.dateYearInferred),
    confidence: result.confidence ?? local?.confidence ?? 0,
    engine: cloud ? (fallbackUsed ? 'Google Cloud Vision + Tesseract backup' : 'Google Cloud Vision') : (local ? 'Tesseract.js backup' : 'Google Vision unavailable'),
    cloudStatus: cloud ? 'connected' : 'fallback',
    fallbackUsed,
    warnings,
    rawText,
    // Transient cloud result lets the two-photo orchestrator choose only the
    // truly necessary local fallbacks without uploading the same image twice.
    cloudScanSnapshot: {cloud, cloudResult, cloudError}
  };
}
