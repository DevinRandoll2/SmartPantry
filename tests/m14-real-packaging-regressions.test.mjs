import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../src/utils/groceryParser.js',import.meta.url),'utf8');
const {parseGroceryData,mergeScanResults}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));

const teaFront=`100%
natural
MILO'S
TM
Family-Made Since 1946M
Famous Sweet Tea
Brewed Fresh
3 Simple Ingredients
Keep Refrigerated
1 GAL (3.78 L)`;
const teaBack=`Sweet
MILO'S
BEST IF USED BY 03:16 B
NOV 03 2026
100%
Natural
MILOS`;
const breadFront=`A SHOPRITE BRAND
bowl &
basket
ROUND TOP WHITE
enriched sliced bread
NO ARTIFICIAL PRESERVATIVES
NET WT 20 OZ`;
const breadBack=`070-279 BEST IF
OCT. 21
1603 USED BY OCT. 21`;
const milkFront=`BEST11/03/2618
Friendly Farms
VITAMIN D
WHOLE MILK
KEEP REFRIGERATED
Nutrition Facts
Ingredients Milk`;
const peanutFront=`18 B11:07
ALGOOD.
PEANUT
BUTTER
Creamy
NET WT 16 OZ`;
const peanutBack=`NOV 07 26 B11:07
ALGOOD
PEAN
BU
Creamy`;

test('Milo label with a false Bread image label remains tea',()=>{
 const r=parseGroceryData({text:teaFront,labels:[{description:'bread'},{description:'plastic bottle'}]});
 assert.equal(r.product,"Milo's Famous Sweet Tea");
 assert.equal(r.category,'Beverage');
 assert.equal(r.location,'Fridge');
 assert.equal(r.quantity,1);
});
test('Milo two photos preserve brand, expiry, storage and date label',()=>{
 const r=mergeScanResults({front:parseGroceryData({text:teaFront}),back:parseGroceryData({text:teaBack})});
 assert.equal(r.product,"Milo's Famous Sweet Tea");
 assert.equal(r.category,'Beverage');
 assert.equal(r.location,'Fridge');
 assert.equal(r.date,'2026-11-03');
 assert.equal(r.dateLabel,'Best By');
 assert.equal(r.dateNeedsReview,true);
});
test('bread two photos preserve exact name and flag assumed year',()=>{
 const r=mergeScanResults({front:parseGroceryData({text:breadFront}),back:parseGroceryData({text:breadBack})});
 assert.equal(r.product,'Bowl & Basket Round Top White Bread');
 assert.equal(r.category,'Bakery');
 assert.equal(r.location,'Pantry');
 assert.equal(r.date,`${new Date().getFullYear()}-10-21`);
 assert.equal(r.dateYearInferred,true);
 assert.equal(r.dateNeedsReview,true);
});
test('milk with attached batch digits keeps full printed name and expiry',()=>{
 const r=parseGroceryData({text:milkFront});
 assert.equal(r.product,'Friendly Farms Vitamin D Whole Milk');
 assert.equal(r.date,'2026-11-03');
 assert.equal(r.category,'Dairy');
 assert.equal(r.location,'Fridge');
 assert.equal(r.dateNeedsReview,true);
});
test('do not invent Vitamin D from whole milk without it printed',()=>{
 const r=parseGroceryData({text:'Friendly Farms\nWHOLE MILK'});
 assert.equal(r.product,'Friendly Farms Whole Milk');
});
test('peanut butter across two OCR lines combines name, date, category',()=>{
 const r=mergeScanResults({front:parseGroceryData({text:peanutFront}),back:parseGroceryData({text:peanutBack})});
 assert.equal(r.product,'ALGOOD Creamy Peanut Butter');
 assert.equal(r.date,'2026-11-07');
 assert.equal(r.dateLabel,null);
 assert.equal(r.category,'Spreads');
 assert.equal(r.location,'Pantry');
});
test('printed refrigeration instructions override pantry defaults',()=>{
 const r=parseGroceryData({text:'ORANGE SODA\nKEEP REFRIGERATED'});
 assert.equal(r.category,'Beverage');
 assert.equal(r.location,'Fridge');
});
test('do not invent product from machine image label alone',()=>{
 const r=parseGroceryData({text:'NET WT 16 OZ\nNUTRITION FACTS',labels:[{description:'bread'}]});
 assert.equal(r.product,'');
});
test('do not invent expiration from product text without printed date',()=>{
 const r=parseGroceryData({text:'MILO\'S\nFamous Sweet Tea\nKEEP REFRIGERATED'});
 assert.equal(r.date,'');
});
