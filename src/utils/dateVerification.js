// Date-focused OCR verification. Never silently repair a questionable year.
import { parseGroceryData } from './groceryParser';

export function verifyDateReadings(readings) {
  const parsed = readings.map(r => ({...r, parsed:parseGroceryData({text:r.text || ''})}));
  const candidates = parsed.flatMap(r => (r.parsed.dateCandidates || []).map(c => ({...c, pass:r.name})));
  const byDate = new Map();
  for (const c of candidates) {
    const entry = byDate.get(c.date) || {date:c.date, count:0, score:0, candidates:[]};
    entry.count++; entry.score = Math.max(entry.score,c.score); entry.candidates.push(c);
    byDate.set(c.date,entry);
  }
  const ranked = [...byDate.values()].sort((a,b)=>b.count-a.count || b.score-a.score);
  const top = ranked[0];
  const disagreement = ranked.length > 1;
  const uncertainYear = candidates.some(c => /\b(?:10\d{2}|[0-9]{3})\b/.test(c.raw)) || readings.some(r => /(?:\b(?:10\d{2}|[0-9]{3})\b)/.test(r.text || ''));
  // Even agreeing OCR passes may share the same digit error. Require explicit user confirmation.
  const requiresConfirmation = Boolean(top);
  return {
    date: top?.date || '',
    dateLabel: parsed.map(r=>r.parsed.dateLabel).find(Boolean) || null,
    dateCandidates: ranked.flatMap(r=>r.candidates).slice(0,16),
    dateNeedsReview: requiresConfirmation,
    dateYearInferred: Boolean(top?.candidates.some(c=>c.inferredYear)),
    ocrDisagreement: disagreement,
    uncertainYear,
    rawText: readings.map(r=>`[${r.name}]\n${r.text || '(no text)'}`).join('\n\n'),
    product:'', category:'Other', location:'Pantry', confidence:top?45:0,
    dateVerification: {readings:readings.map(r=>({name:r.name,text:r.text})), choices:ranked.map(r=>({date:r.date,passes:r.count})), disagreement, uncertainYear}
  };
}
