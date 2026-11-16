import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code = readFileSync(new URL('../src/utils/groceryParser.js',import.meta.url),'utf8');
const {parseGroceryData,mergeScanResults} = await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));

const milkNoLabel = `11/03/2618
Friendly Farms
VITAMIN D
WHOLE MILK
GRADE A PASTEURIZED HOMOGENIZED
VEEP REFRIGERATO
Nutrition
Facts
16 servings
Serv. size
1 cup (240mL)
Calories
150
Total Fat 8g
1 GAL (3.78L)`;
const milkWithLabel = milkNoLabel.replace(/^11\/03\/2618/, 'BEST11/03/2618');
const teaFront = `100% Natural
MILO'S
Family-Made Since 1946
Famous Sweet Tea
Brewed Fresh
3 Simple Ingredients
Keep Refrigerated`;
const teaDate = `BEST IF USED BY 03:16 B
NOV 03 2026`;
const breadFront = `bowl &
basket
ROUND TOP WHITE
enriched sliced bread`;
const breadDate = `070-279 BEST IF
OCT. 21
1603 USED BY OCT. 21`;
const peanutFront = `ALGOOD.
PEANUT
BUTTER
Creamy
NET WT 16 OZ`;

test('actual latest milk OCR without BEST recovers 11/03/26, not 2618',()=>{
 const r=parseGroceryData({text:milkNoLabel});
 assert.equal(r.product,'Friendly Farms Vitamin D Whole Milk');
 assert.equal(r.date,'2026-11-03');
 assert.equal(r.dateNeedsReview,true);
 assert.equal(r.dateLabel,null);
 assert.match(r.dateInterpretationWarning,/batch/);
 assert.equal(r.category,'Dairy');
 assert.equal(r.location,'Fridge');
});
test('same milk date when label survives OCR',()=>{
 const r=parseGroceryData({text:milkWithLabel});
 assert.equal(r.date,'2026-11-03');
 assert.equal(r.dateNeedsReview,true);
});
test('reject unlabeled long suffix, lot codes and manufacturing stamps',()=>{
 for(const text of ['11/03/269681\nWHOLE MILK','LOT 11/03/2618\nWHOLE MILK','MFD\n11/03/2618\nWHOLE MILK','BATCH 11/03/2618','MADE 11/03/26\nWHOLE MILK','LOT 11/03/26\nWHOLE MILK']) {
  assert.equal(parseGroceryData({text}).date,'',text);
 }
});
test('do not convert ordinary year 2023 into 2020 plus batch 23',()=>{
 assert.equal(parseGroceryData({text:'BEST BY 11/03/2023\nMILK'}).date,'2023-11-03');
});
test('two photo Milo tea retains actual product, printed date label and fridge despite erroneous image labels',()=>{
 const front=parseGroceryData({text:teaFront,labels:[{description:'bread'}]});
 const back=parseGroceryData({text:teaDate});
 const r=mergeScanResults({front,back});
 assert.equal(r.product,"Milo's Famous Sweet Tea");
 assert.equal(r.date,'2026-11-03');
 assert.equal(r.dateLabel,'Best By');
 assert.equal(r.category,'Beverage');
 assert.equal(r.location,'Fridge');
});
test('yearless bread date is an unverified suggestion, never a read year',()=>{
 const r=mergeScanResults({front:parseGroceryData({text:breadFront}),back:parseGroceryData({text:breadDate})});
 assert.equal(r.product,'Bowl & Basket Round Top White Bread');
 assert.equal(r.dateYearInferred,true);
 assert.equal(r.dateNeedsReview,true);
});
test('peanut butter label recognized without a claimed expiration date',()=>{
 const r=parseGroceryData({text:peanutFront});
 assert.match(r.product,/Peanut Butter/i);
 assert.equal(r.date,'');
 assert.equal(r.category,'Spreads');
});
test('compact dates require printed label and always need review',()=>{
 assert.equal(parseGroceryData({text:'EXP 110326\nMILK'}).date,'2026-11-03');
 assert.equal(parseGroceryData({text:'USE BY 20261103\nMILK'}).date,'2026-11-03');
 assert.equal(parseGroceryData({text:'LOT 110326\nMILK'}).date,'');
 assert.equal(parseGroceryData({text:'110326\nMILK'}).date,'');
});
test('day-first format only when unambiguous, invalid calendar dates rejected',()=>{
 assert.equal(parseGroceryData({text:'BEST BEFORE\n13/01/2027'}).date,'2027-01-13');
 assert.equal(parseGroceryData({text:'BEST BEFORE\n31/02/2027'}).date,'');
 assert.equal(parseGroceryData({text:'BEST BY\n02/29/2025'}).date,'');
 assert.equal(parseGroceryData({text:'BEST BY\n02/29/2028'}).date,'2028-02-29');
});
test('manufacturer date cannot displace a separately printed best-by date',()=>{
 const r=parseGroceryData({text:'MADE 10/23/26 9:33 AM\nBEST BY 11/03/26\nMILK'});
 assert.equal(r.date,'2026-11-03');
});
test('unreadable expiry stays blank and quantity defaults to one package',()=>{
 const r=parseGroceryData({text:'APPLE JUICE\nNutrition Facts\nUPC 04938201044'});
 assert.equal(r.date,'');
 assert.equal(r.quantity,1);
});
test('explicit storage on the product wins over a generic category',()=>{
 const r=parseGroceryData({text:'ORANGE SODA\nKEEP REFRIGERATED'});
 assert.equal(r.location,'Fridge');
 assert.equal(parseGroceryData({text:'FROZEN PIZZA\nKEEP FROZEN'}).location,'Freezer');
});
