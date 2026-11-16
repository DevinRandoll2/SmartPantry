import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const parserCode = readFileSync(new URL('../src/utils/groceryParser.js', import.meta.url),'utf8');
const {parseGroceryData} = await import('data:text/javascript;base64,'+Buffer.from(parserCode).toString('base64'));
const batchCode = readFileSync(new URL('../src/services/photoBatchScan.js', import.meta.url),'utf8').replace(/^import .*;$/gm,'').replace('export async function scanPhotoBatch','async function scanPhotoBatch');
const batchLabel = new Function(`${batchCode}\nreturn dateLabelFromNearbyOcr;`)();
const milk = `BEST11/03/2618
BY
ALD
Twice
Nice
GUARANTEE
Friendly Farms
VITAMIN D
WHOLE MILK
KEEP REFRIGERATED
Nutrition Facts`;

const samples = [
  ['milk Google Vision actual OCR label interrupted by date',milk,'Best By'],
  ['normal best by','BEST BY 11/03/26\nMILK','Best By'],
  ['best by with separated words','BEST\nBY\n11/03/2618\nMILK','Best By'],
  ['best if used by separated','BEST IF USED\nBY\n11/03/26\nJUICE','Best By'],
  ['best before','BEST BEFORE 11/03/26\nBREAD','Best By'],
  ['use by','USE BY 11/03/26\nYOGURT','Use By'],
  ['use by interrupted date','USE11/03/2618\nBY\nMILK','Use By'],
  ['sell by interrupted date','SELL11/03/2618\nBY\nMILK','Sell By'],
  ['sell by','SELL BY\n11/03/26\nMILK','Sell By'],
  ['expiration label','EXPIRATION DATE 11/03/26\nMILK','Expiration'],
  ['exp label','EXP 11/03/26\nMILK','Expiration'],
  ['unlabelled date should stay unlabelled','11/03/2618\nMILK',null],
  ['BEST alone is not automatically best by','BEST11/03/2618\nMILK',null]
];

for (const [description,ocr,expectedLabel] of samples) {
  test(description, () => {
    const parsed = parseGroceryData({text:ocr});
    assert.equal(parsed.date,'2026-11-03',description);
    assert.equal(parsed.dateLabel,expectedLabel,description);
    assert.equal(batchLabel(`GOOGLE CLOUD VISION\n${ocr}`,parsed.date),expectedLabel,description);
  });
}
test('production OCR from iPhone fills all six fields while still requiring user confirmation',()=>{
  const r = parseGroceryData({text:milk});
  assert.equal(r.product,'Friendly Farms Vitamin D Whole Milk');
  assert.equal(r.date,'2026-11-03');
  assert.equal(r.dateLabel,'Best By');
  assert.equal(r.category,'Dairy');
  assert.equal(r.location,'Fridge');
  assert.equal(r.quantity,1);
  assert.equal(r.dateNeedsReview,true);
});
test('do not turn manufacture timestamps into expiration suggestions',()=>{
  const r = parseGroceryData({text:'MADE 11/03/2618\nBY\nMILK'});
  assert.equal(r.date,'');
  assert.equal(r.dateLabel,null);
});
test('conflicting explicit labels must not be silently guessed',()=>{
  const r = parseGroceryData({text:'BEST BY\nUSE BY\n11/03/26\nMILK'});
  assert.equal(r.date,''); // conflicting labels stay unconfirmed instead of guessed
  assert.equal(r.dateLabel,null);
});
