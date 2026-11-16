// Browser-only Tesseract OCR adapter, used as a fallback when Google Cloud Vision cannot read the required field.
import { createWorker } from 'tesseract.js';
import { parseGroceryData } from '../utils/groceryParser';
import { scanDateRegions } from '../utils/autoDateRegions';
import {scanProductRegions} from '../utils/autoProductRegions';

async function enhancedImage(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(3, Math.max(1, 1800 / Math.max(bitmap.width, bitmap.height)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d', {willReadFrequently:true});
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const img=ctx.getImageData(0,0,canvas.width,canvas.height);
    for(let i=0;i<img.data.length;i+=4) {
      const gray=0.299*img.data[i]+0.587*img.data[i+1]+0.114*img.data[i+2];
      const contrast=Math.max(0,Math.min(255,(gray-128)*1.65+128));
      img.data[i]=img.data[i+1]=img.data[i+2]=contrast;
    }
    ctx.putImageData(img,0,0);
    return canvas;
  } finally { bitmap.close(); }
}
/**
 * Fast automatic fallback for the capture screen. Intentionally uses ONE OCR pass
 * on a resized image. The full, potentially multi-minute regional OCR remains
 * available in the Advanced scanner for unusually difficult printed labels.
 * Timeout includes worker download/initialization and OCR, so a cold iPhone
 * worker does not leave the user staring at a spinner indefinitely.
 */
async function recognizeFastProduct(imageFile, timeoutMs = 14000) {
  let worker = null;
  let expired = false;
  let timer;
  const task = (async () => {
    try {
      let image = imageFile;
      // Prevent 12 MP camera photos from consuming enormous WASM OCR time.
      // 1900px is deliberately more detailed than our inventory thumbnails.
      if (typeof createImageBitmap === 'function' && typeof document !== 'undefined') {
        const bitmap = await createImageBitmap(imageFile);
        try {
          if (expired) return null;
          if (Math.max(bitmap.width, bitmap.height) > 1900) {
            const scale = 1900 / Math.max(bitmap.width, bitmap.height);
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            image = canvas;
          }
        } finally { bitmap.close?.(); }
      }
      if (expired) return null;
      worker = await createWorker('eng');
      if (expired) return null;
      const normal = await worker.recognize(image);
      if (expired) return null;
      const rawText = normal.data.text || '';
      return {...parseGroceryData({text:rawText}), rawText, engine:'Tesseract.js fast backup'};
    } catch (error) {
      if (expired) return null;
      throw error;
    } finally {
      if (worker) {
        try { await worker.terminate(); } catch { /* worker may already have been stopped */ }
      }
    }
  })();
  const deadline = new Promise(resolve => {
    timer = setTimeout(() => {
      expired = true;
      // Stop WASM work on the phone instead of letting an orphaned scan run.
      if (worker) Promise.resolve(worker.terminate()).catch(() => {});
      resolve(null);
    }, timeoutMs);
  });
  try {
    const result = await Promise.race([task, deadline]);
    return result || {
      product:'', date:'', rawText:'', engine:'Tesseract fast backup timed out', timedOut:true
    };
  } finally { clearTimeout(timer); }
}

export async function recognizeProduct(imageFile, options = {}) {
  if (options.fast) return recognizeFastProduct(imageFile, options.timeoutMs || 14000);
  const worker=await createWorker('eng');
  try {
    const normal=await worker.recognize(imageFile);
    let rawText=normal.data.text||'';
    let parsed=parseGroceryData({text:rawText});
    // Retry with contrast and scaling when OCR lacks a product or a date.
    if(!parsed.product || !parsed.date) {
      try {
        const enhanced=await enhancedImage(imageFile);
        const retry=await worker.recognize(enhanced);
        const enhancedText=retry.data.text||'';
        const combinedText=[rawText,enhancedText].filter(Boolean).join('\n');
        const retryParsed=parseGroceryData({text:combinedText});
        if(retryParsed.confidence>=parsed.confidence) { rawText=combinedText; parsed=retryParsed; }
      } catch(err) { console.warn('Enhanced OCR pass unavailable:',err); }
    }
    if (!parsed.product) {
      try {
        const label = await scanProductRegions(imageFile, worker);
        if (label.product) parsed = {...parsed,product:label.product,category:label.category,
          location:label.location,productScore:label.productScore,
          confidence:Math.max(parsed.confidence,parsed.date ? 90 : 45)};
        rawText += '\n\nAUTO PRODUCT LABEL REGIONS\n' + label.rawText;
      } catch (err) {console.warn('Automatic product-label OCR unavailable:',err);}
    }
    if (!parsed.date) {
      try {
        const regional = await scanDateRegions(imageFile, worker);
        if (regional.date) {
          parsed = {...parsed, date:regional.date, dateLabel:regional.dateLabel || parsed.dateLabel,
            dateNeedsReview:true, dateYearInferred:false, ocrDisagreement:regional.ocrDisagreement, dateCandidates:regional.dateCandidates,
            dateScore:regional.dateScore, confidence:Math.max(parsed.confidence, parsed.product ? 90 : 45)};
        }
        rawText += '\n\nAUTO DATE REGIONS\n' + regional.rawText;
      } catch (err) { console.warn('Automatic date regions unavailable:', err); }
    }
    return {...parsed,rawText,engine:'Tesseract.js'};
  } finally { await worker.terminate(); }
}
