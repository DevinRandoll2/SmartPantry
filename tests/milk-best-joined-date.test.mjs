import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code = readFileSync(new URL('../src/utils/groceryParser.js', import.meta.url), 'utf8');
const {parseGroceryData} = await import(`data:text/javascript,${encodeURIComponent(code)}`);

const milkOcr = `BEST11/03/2618
Friendly Farms
VITAMIN D
WHOLE MILK
GRADE A PASTEURIZED HOMOGENIZED
KEEP REFRIGERATED
Nutrition Facts
16 servings
Total Fat 8g
% DV 4 099100 142358
1 GAL (3.78L)`;
test('actual Google Vision milk OCR: joined BEST and 2-digit batch suffix', () => {
  const result = parseGroceryData({text:milkOcr});
  assert.equal(result.date, '2026-11-03');
  assert.equal(result.dateNeedsReview, true);
  assert.equal(result.product, 'Friendly Farms Vitamin D Whole Milk');
  assert.equal(result.category, 'Dairy');
  assert.equal(result.location, 'Fridge');
});
test('four-digit suffix from earlier milk scan still works', () => {
  const result = parseGroceryData({text:'BEST\nBY\n10/28/269681\nWHOLE MILK'});
  assert.equal(result.date, '2026-10-28');
  assert.equal(result.dateNeedsReview, true);
});
test('unlabelled glued batch dates must not become expiry dates', () => {
  assert.equal(parseGroceryData({text:'LOT 11/03/2618\nWHOLE MILK'}).date, '');
});
test('impossible attached date must not become expiry date', () => {
  assert.equal(parseGroceryData({text:'BEST02/31/2618\nWHOLE MILK'}).date, '');
});
test('manufacturing date is not an expiration date', () => {
  assert.equal(parseGroceryData({text:'MADE 11/03/2618\nWHOLE MILK'}).date, '');
});
