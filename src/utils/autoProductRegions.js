import { PSM } from 'tesseract.js';
import {parseGroceryData} from './groceryParser';

/** Retry grocery-name OCR automatically on the most likely label regions. */
export async function scanProductRegions(file,worker) {
  const bitmap = await createImageBitmap(file);
  const results = [];
  try {
    const regions = [
      ['upper label', .04, .03, .92, .53],
      ['center label', .04, .20, .92, .58],
      ['left focus', .02, .10, .62, .72],
      ['right focus', .36, .10, .62, .72]
    ];
    for (const [region,x,y,w,h] of regions) {
      const sx = Math.floor(bitmap.width*x), sy = Math.floor(bitmap.height*y);
      const sw = Math.max(1, Math.round(bitmap.width*w)), sh = Math.max(1, Math.round(bitmap.height*h));
      const scale = Math.min(3.5, 2000/sw, 1400/sh);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(sw*scale));
      canvas.height = Math.max(1, Math.round(sh*scale));
      const ctx = canvas.getContext('2d', {willReadFrequently:true});
      ctx.drawImage(bitmap,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
      await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});
      const text = (await worker.recognize(canvas)).data.text || '';
      results.push({region,text,parsed:parseGroceryData({text})});
      if (results.at(-1).parsed.product && results.at(-1).parsed.productScore >= 50) break;
    }
  } finally {
    bitmap.close();
  }
  const best = results.slice().sort((a,b)=>b.parsed.productScore-a.parsed.productScore)[0];
  return {
    product: best?.parsed.product || '',
    category: best?.parsed.category || 'Other',
    location: best?.parsed.location || 'Pantry',
    productScore: best?.parsed.productScore || 0,
    rawText: results.map(x => `[${x.region}]\n${x.text}`).join('\n\n')
  };
}
