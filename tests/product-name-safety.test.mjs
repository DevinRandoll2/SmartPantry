import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code = readFileSync(new URL('../src/utils/groceryParser.js', import.meta.url),'utf8');
const {parseGroceryData} = await import(`data:text/javascript,${encodeURIComponent(code)}`);
const front = `100%\nnatural\nMILO'S\nTM\nFamily-Made Since 1946M\nFamous Sweet Tea\nBrewed Fresh\n3 Simple Ingredients\nKeep Refrigerated\nLOZ (1 GAL) 3.781`;
const back = `Sweet\nMILO'S\nBEST IF USED BY 03:16 B\nNOV 03 2026\n100%\nNatural\nMILOS`;

test('Milo actual Google OCR: brand plus product name, never Bread from Brewed',()=>{
 const r=parseGroceryData({text:front});
 assert.equal(r.product,"Milo's Famous Sweet Tea");
 assert.equal(r.category,'Beverage');
 assert.equal(r.location,'Fridge');
 assert.equal(r.date,'');
});
test('Milo date-side OCR: ignores time and extracts Best If Used By date',()=>{
 const r=parseGroceryData({text:back});
 assert.equal(r.date,'2026-11-03');
 assert.equal(r.dateLabel,'Best By');
 assert.equal(r.dateNeedsReview,true);
});
test('BREWED does not fuzzy match BREAD on unknown products',()=>{
 const r=parseGroceryData({text:'100% NATURAL\nBREWED FRESH\nKEEP REFRIGERATED'});
 assert.equal(r.product,'');
 assert.equal(r.category,'Other');
});
test('generic tea phrase correctly identifies sweet tea without guessing a brand',()=>{
 const r=parseGroceryData({text:'Famous Sweet Tea\nKeep Refrigerated'});
 assert.equal(r.product,'Sweet Tea');
 assert.equal(r.category,'Beverage');
});
test('known bread and milk still recognized',()=>{
 assert.equal(parseGroceryData({text:'Wholemeal\nBread\nBest Before\n13/01/2023'}).product,'Bread');
 assert.equal(parseGroceryData({text:'Friendly Farms\nWHOLE MILK'}).product,'Friendly Farms Whole Milk');
});
test('unknown label remains blank instead of fabricating a name',()=>{
 const r=parseGroceryData({text:'SUPER PREMIUM\nFAMILY MADE SINCE 1946\n100% NATURAL'});
 assert.equal(r.product,'');
});
