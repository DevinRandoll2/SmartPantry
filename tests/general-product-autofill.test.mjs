import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source = readFileSync(new URL('../src/utils/groceryParser.js',import.meta.url),'utf8');
const {parseGroceryData,mergeScanResults} = await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const front=`18 B11:07
ALGOOD.
PEANUT
BUTTER
Creamy
NET WT. 16 OZ. (1 LB.) 454 g`;
const back=`NOV 07 26 B11:07
ALGOOD
PEAN
BU
Creamy
NET WT 1607`;

test('real ALGOOD peanut butter OCR: full name, category, location and no date from batch code',()=>{
 const r=parseGroceryData({text:front});
 assert.equal(r.product,'ALGOOD Creamy Peanut Butter');
 assert.equal(r.category,'Spreads');
 assert.equal(r.location,'Pantry');
 assert.equal(r.date,'');
});
test('real peanut butter date-side OCR and two-photo merge auto-fill',()=>{
 const a=parseGroceryData({text:front});
 const b=parseGroceryData({text:back});
 const r=mergeScanResults({front:a,back:b});
 assert.equal(r.product,'ALGOOD Creamy Peanut Butter');
 assert.equal(r.category,'Spreads');
 assert.equal(r.location,'Pantry');
 assert.equal(r.date,'2026-11-07');
 assert.equal(r.dateLabel,null,'Do not invent Best By when no label is printed');
 assert.equal(r.dateYearInferred,false);
});
test('recognize other products using actual OCR words without prewritten brand names',()=>{
 const cases=[
  ['SUNFIELD\nSTRAWBERRY JAM','SUNFIELD Strawberry Jam','Spreads','Pantry'],
  ['RIVERBANK\nBROWN RICE','RIVERBANK Brown Rice','Other','Pantry'],
  ['FARMHOUSE\nTOMATO SOUP','FARMHOUSE Tomato Soup','Other','Pantry'],
  ['GREAT VALUE\nPEANUT BUTTER\nCrunchy','Great Value Crunchy Peanut Butter','Spreads','Pantry'],
  ['MOUNTAIN\nSPARKLING WATER','MOUNTAIN Sparkling Water','Beverage','Pantry']
 ];
 for (const [text,name,category,location] of cases) {
  const r=parseGroceryData({text});
  assert.equal(r.product,name,text);
  assert.equal(r.category,category,text);
  assert.equal(r.location,location,text);
 }
});
test('no product invented from slogans, ingredients, partial name or batch numbers',()=>{
 for (const text of [
  'ALGOOD\nPEAN\nBU\nB11:07',
  'NATURAL\nFRESH\nNO ARTIFICIAL PRESERVATIVES',
  'BRAND\nINGREDIENTS\nPEANUT BUTTER\nSUGAR',
  'NOV 07 26 B11:07'
 ]) assert.equal(parseGroceryData({text}).product,'',text);
});
test('previous milk and tea recognition remain stable',()=>{
 assert.equal(parseGroceryData({text:'Friendly Farms\nWHOLE MILK'}).product,'Friendly Farms Whole Milk');
 assert.equal(parseGroceryData({text:"MILO'S\nFamous Sweet Tea\nBrewed Fresh"}).product,"Milo's Famous Sweet Tea");
});
