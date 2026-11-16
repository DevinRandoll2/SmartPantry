import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Parser does not depend on the browser. Import ESM source directly as a data URL;
// package.json is intentionally CommonJS because the legacy Express server uses require().
const code=readFileSync(new URL('../src/utils/groceryParser.js',import.meta.url),'utf8');
const {parseGroceryData}=await import(`data:text/javascript,${encodeURIComponent(code)}`);

test('one photo can detect bread, date and storage without barcode',()=>{
  const got=parseGroceryData({text:'SLICED WHITE BREAD\nEXPIRATION DATE\n10/20/2026'});
  assert.equal(got.product,'Bread');
  assert.equal(got.date,'2026-10-20');
  assert.equal(got.category,'Bakery');
  assert.equal(got.location,'Pantry');
  assert.equal(got.dateLabel,'Expiration');
});
test('Knoppers date can be detected without treating ingredient names as the product',()=>{
  const got=parseGroceryData({text:'Knoppers\nINGREDIENTS: SUGAR, WHEAT, MILK\n2027/05/31 GD29E'});
  assert.equal(got.product,'Knoppers Hazelnut Wafer');
  assert.equal(got.date,'2027-05-31');
  assert.equal(got.location,'Pantry');
});
test('BEST IF USED BY can be recognized in same photograph',()=>{
  const got=parseGroceryData({text:'CHIKY STRAWBERRY\nBEST IF USED BY JUL/12/2027'});
  assert.equal(got.product,'Chiky Strawberry Cookies');
  assert.equal(got.date,'2027-07-12');
  assert.equal(got.dateLabel,'Best By');
});
test('do not invent a complete date when none appears',()=>{
  const got=parseGroceryData({text:'SLICED WHITE BREAD'});
  assert.equal(got.product,'Bread');
  assert.equal(got.date,'');
});
test('do not infer product from ingredients in the nutrition panel',()=>{
  const got=parseGroceryData({text:'INGREDIENTS: SUGAR, MILK, WHEAT\nNUTRITION FACTS'});
  assert.equal(got.product,'');
});
