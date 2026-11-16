import { PSM } from 'tesseract.js';
import { parseGroceryData } from './groceryParser';

// Automatically search multiple likely label regions if whole-photo OCR missed the date.
// Every date candidate must be present in actual OCR text; no dates are invented.
export async function scanDateRegions(file, worker) {
  const bitmap = await createImageBitmap(file);
  const readings = [];
  try {
    const regions = [
      ['center', .18, .18, .64, .64],
      ['middle band', .04, .30, .92, .42],
      ['top band', .06, .04, .88, .42],
      ['bottom band', .06, .54, .88, .42],
      ['bottom left', .02, .52, .50, .40],
      ['bottom right', .48, .52, .50, .40]
    ];
    for (const [name, x, y, w, h] of regions) {
      const sw = Math.max(1, Math.floor(bitmap.width * w));
      const sh = Math.max(1, Math.floor(bitmap.height * h));
      const scale = Math.min(4, 2200 / sw, 1600 / sh);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(sw * scale));
      canvas.height = Math.max(1, Math.round(sh * scale));
      const ctx = canvas.getContext('2d', {willReadFrequently:true});
      ctx.drawImage(bitmap, bitmap.width*x, bitmap.height*y, sw, sh, 0,0,canvas.width,canvas.height);
      const pixels = ctx.getImageData(0,0,canvas.width,canvas.height);
      const d = pixels.data;
      for (let i = 0; i < d.length; i += 4) {
        const gray = .299*d[i] + .587*d[i+1] + .114*d[i+2];
        const v = Math.max(0, Math.min(255, (gray - 128) * 1.9 + 128));
        d[i] = d[i+1] = d[i+2] = v;
      }
      ctx.putImageData(pixels,0,0);
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        tessedit_char_whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz/-. :'
      });
      const text = (await worker.recognize(canvas)).data.text || '';
      readings.push({name,text,parsed:parseGroceryData({text})});
    }
  } finally {
    bitmap.close();
  }

  const detectedLabel = readings.map(r => r.parsed.dateLabel).find(Boolean)
    || (readings.some(r => /\bEXPIRATION\s+DATE\b|\bEXPIRY\s+DATE\b/i.test(r.text)) ? 'Expiration' : null);

  const candidates = readings.flatMap(r => (r.parsed.dateCandidates || []).map(c => ({...c,region:r.name})));
  const grouped = new Map();
  for (const c of candidates) {
    const current = grouped.get(c.date) || {date:c.date,score:0,passes:0,label:null,candidates:[]};
    current.score += c.score;
    current.passes += 1;
    current.label ||= c.dateLabel;
    current.candidates.push(c);
    grouped.set(c.date,current);
  }

  const ranked = [...grouped.values()]
    .sort((a,b) => (b.passes !== a.passes ? b.passes - a.passes : b.score - a.score));
  const best = ranked[0];

  return {
    date: best?.date || '',
    dateLabel: best?.label || detectedLabel || null,
    dateScore: Math.max(0, ...(candidates.filter(c => c.date === best?.date).map(c => c.score))),
    dateCandidates: ranked.map(g => ({
      date: g.date,
      score: g.score,
      passes: g.passes,
      raw: g.candidates[0]?.raw || g.date,
      needsReview: g.candidates.some(c => c.needsReview),
      dateLabel: g.label || null,
      sourceLine: g.candidates[0]?.sourceLine || ''
    })).slice(0,12),
    rawText: readings.map(r => `[${r.name}]\n${r.text || '(no text)'}`).join('\n\n'),
    ocrDisagreement: ranked.length > 1
  };
}
