import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('../src/utils/groceryParser.js', import.meta.url), 'utf8');
const parser = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const front = `A SHOPRITE® BRAND
bowl &
basket
ROUND TOP WHITE
enriched sliced bread
TM
X NO ARTIFICIAL PRESERVATIVES
NET WT 20 OZ (1 LB 4 OZ) 5670`;
test('ShopRite bread: full product name from real Google Vision OCR', () => {
  const r = parser.parseGroceryData({text:front});
  assert.equal(r.product, 'Bowl & Basket Round Top White Bread');
  assert.equal(r.category, 'Bakery');
  assert.equal(r.location, 'Pantry');
});
test('two-photo merge retains detailed front name', () => {
  const frontScan = parser.parseGroceryData({text:front});
  const backScan = parser.parseGroceryData({text:'070-279 BEST\nFDCT. 21 OCT 21\n5 1603 USED B'});
  const merged = parser.mergeScanResults({front:frontScan,back:backScan});
  assert.equal(merged.product, 'Bowl & Basket Round Top White Bread');
  assert.equal(merged.date, '2026-10-21');
});
test('generic bread without distinctive brand is not mislabeled', () => {
  assert.equal(parser.parseGroceryData({text:'ROUND TOP WHITE sliced bread'}).product, 'Bread');
  assert.equal(parser.parseGroceryData({text:'bowl & basket breakfast cereal'}).product, 'Bowl & Basket Breakfast Cereal');
});
test('Milo tea still recognized correctly', () => {
  assert.equal(parser.parseGroceryData({text:"MILO'S\nFamous Sweet Tea\nBrewed Fresh"}).product,"Milo's Famous Sweet Tea");
});
