import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/utils/groceryParser.js',import.meta.url),'utf8');
const {parseGroceryData}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

test('real milk scan autofills full name, date, printed Best By label, fridge',()=>{
  const result=parseGroceryData({text:`BEST11/03/2618\nBY\nFriendly Farms\nVITAMIN D\nWHOLE MILK\nKEEP REFRIGERATED\nNutrition Facts`});
  assert.equal(result.product,'Friendly Farms Vitamin D Whole Milk');
  assert.equal(result.date,'2026-11-03');assert.equal(result.dateLabel,'Best By');
  assert.equal(result.category,'Dairy');assert.equal(result.location,'Fridge');
  assert.equal(result.dateNeedsReview,true);
});
test('Milo sweet tea name beats inaccurate Google image label bread',()=>{
  const result=parseGroceryData({text:"Milo's\nFamous Sweet Tea\nKEEP REFRIGERATED\nBEST IF USED BY NOV 03 2026",labels:[{description:'bread'}]});
  assert.equal(result.product,"Milo's Famous Sweet Tea");
  assert.equal(result.category,'Beverage');assert.equal(result.location,'Fridge');
  assert.equal(result.dateLabel,'Best By');
});
test('unlabeled package should not fabricate a date label',()=>{
  const result=parseGroceryData({text:'ALGOOD\nPEANUT\nBUTTER\nCreamy\nNOV 07 26'});
  assert.equal(result.dateLabel,null);
});
test('manufacture date is not silently interpreted as expiry date',()=>{
  const result=parseGroceryData({text:'MADE 11/03/2618\nLOT L3C97\nMilk'});
  assert.equal(result.date,'');
});
