import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code = readFileSync(new URL('../src/utils/groceryParser.js', import.meta.url), 'utf8');
const {parseGroceryData} = await import(`data:text/javascript,${encodeURIComponent(code)}`);

test('Cloud OCR cheddar, discard date, correct fridge location', () => {
  const result = parseGroceryData({text:
    'AMERICAN HERITAGE\nFancy Mild Cheddar\nCheese Cheddar (Shred)\nMADE 10/23/26 9:33 AM\nDISCARD: 10/29/26'});
  assert.equal(result.product, 'Cheddar Cheese');
  assert.equal(result.category, 'Dairy');
  assert.equal(result.location, 'Fridge');
  assert.equal(result.date, '2026-10-29');
  assert.equal(result.dateLabel, 'Use By');
});

test('Only a made-on date should not become an expiration date', () => {
  const result = parseGroceryData({text:'Cheddar Cheese\nMADE 10/23/26 9:33 AM'});
  assert.equal(result.product, 'Cheddar Cheese');
  assert.equal(result.date, '');
});

test('Brand name and year-first expiry date', () => {
  const result = parseGroceryData({text:'KNOPPERS\n2027/05/31 GD29E'});
  assert.equal(result.product, 'Knoppers Hazelnut Wafer');
  assert.equal(result.date, '2027-05-31');
  assert.equal(result.location, 'Pantry');
});


test('Real UK bread screenshot: Google Vision sees Best Before 13/01/2023', () => {
  const result = parseGroceryData({text:
    '83e8-a888-db2139b4724f\nQ⭑\nAMAT 370, section...\nK Kaleidoscope - Broa... M Gmail\ningredients\nOlivers fi\nWholemeal\nBread\n£2.75\nWeight 800g\nBest Before\n13/01/2023'});
  assert.equal(result.product, 'Bread');
  assert.equal(result.category, 'Bakery');
  assert.equal(result.location, 'Pantry');
  assert.equal(result.date, '2023-01-13');
  assert.equal(result.dateLabel, 'Best By');
  assert.equal(result.dateNeedsReview, true, 'Still require user to verify package date');
});

test('Unambiguous US month-first date 01/13/2023 also parses', () => {
  const result = parseGroceryData({text:'Wholemeal Bread\nBest Before\n01/13/2023'});
  assert.equal(result.date, '2023-01-13');
  assert.equal(result.dateLabel, 'Best By');
});

test('Reject impossible numeric date instead of inventing an expiration', () => {
  const result = parseGroceryData({text:'Wholemeal Bread\nBest Before\n31/02/2023'});
  assert.equal(result.date, '');
});


test('Milk two-photo Google OCR: Best By date joined to four-digit batch code', () => {
  const front = parseGroceryData({text:'Friendly Farms\nVITAMIN D\nWHOLE MILK\nKEEP REFRIGERATED'});
  const back = parseGroceryData({text:'BEST\nBY\n10/28/269681\n#36-8185\nFriendly Farms\nWHOLE MILK'});
  assert.equal(front.product, 'Friendly Farms Vitamin D Whole Milk');
  assert.equal(back.date, '2026-10-28');
  assert.equal(back.dateLabel, 'Best By');
  assert.equal(back.dateNeedsReview, true);
});

test('Do not infer joined batch dates without an expiry label', () => {
  assert.equal(parseGroceryData({text:'LOT\n10/28/269681'}).date, '');
});

test('Do not infer impossible dates from joined batch codes', () => {
  assert.equal(parseGroceryData({text:'BEST BY\n02/31/269681'}).date, '');
});

test('ShopRite bread yearless OCT 21 uses current year as unverified draft', () => {
  const result = parseGroceryData({text:'070-279 BEST\nFDCT. 21 OCT 21\n5 1603 USED B\nA SHOPRITE'});
  const year = new Date().getFullYear();
  assert.equal(result.date, `${year}-10-21`);
  assert.equal(result.dateLabel, 'Best By');
  assert.equal(result.dateYearInferred, true);
  assert.equal(result.dateNeedsReview, true);
});

test('Yearless date in explicit BEST IF USED BY label is suggested not verified', () => {
  const result = parseGroceryData({text:'Bowl and Basket Round Top White Bread\nBEST IF USED BY OCT. 21'});
  assert.equal(result.date, `${new Date().getFullYear()}-10-21`);
  assert.equal(result.dateLabel, 'Best By');
  assert.equal(result.dateYearInferred, true);
});

test('Do not invent a year for an unlabeled month/day', () => {
  const result = parseGroceryData({text:'A SHOPRITE BRAND\nOCT 21\nROUND TOP WHITE BREAD'});
  assert.equal(result.date, '');
});
