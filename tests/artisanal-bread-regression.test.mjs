
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGroceryData } from '../src/utils/groceryParser.js';

const frontText = `FN
L'OVEN
LE
NO High Fru
Corns
NO Artificial P
or
FRESH
F
ARTISANA
STYLE BREAD`;

const backText = `STYL
12/12/26
NA
B
READ
PA
PER 1 SLICE SERVING
110
0. 210mg
LORIES SAT FAT
SODIUM
3g
0% DV
TOTAL
SUGARS
9% DV
NET WT 20 OZ
(1 LB 402) 567g`;

test('real bread front OCR recovers the printed name', () => {
  const result = parseGroceryData({ text: frontText });

  assert.equal(result.product, "L'Oven Fresh Artisanal Style Bread");
  assert.equal(result.category, 'Bakery');
  assert.equal(result.location, 'Pantry');
});

test('real bread date OCR recovers the date without inventing its label', (t) => {
  t.mock.timers.enable({
    apis: ['Date'],
    now: new Date('2026-12-07T12:00:00Z')
  });

  const result = parseGroceryData({ text: backText });

  assert.equal(result.date, '2026-12-12');
  assert.equal(result.dateLabel, null);
  assert.equal(result.dateNeedsReview, true);
});

test('brand alone does not invent this bread product', () => {
  const result = parseGroceryData({
    text: "L'OVEN\nFRESH"
  });

  assert.notEqual(
    result.product,
    "L'Oven Fresh Artisanal Style Bread"
  );
});

test('manufacturing and impossible dates remain rejected', () => {
  for (const text of [
    'MADE 12/12/26',
    'LOT 12/12/26',
    'BEST BY 02/30/26'
  ]) {
    assert.equal(parseGroceryData({ text }).date, '', text);
  }
});
