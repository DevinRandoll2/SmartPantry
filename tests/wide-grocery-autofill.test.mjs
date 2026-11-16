import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/utils/groceryParser.js',import.meta.url),'utf8');
const {parseGroceryData,mergeScanResults}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const cases=[
  ["LAY'S\nCLASSIC\nPOTATO CHIPS",'Snacks','Pantry','Potato Chips'],
  ['DORITOS\nNACHO CHEESE\nTORTILLA CHIPS','Snacks','Pantry','Tortilla Chips'],
  ['SUNRISE\nPOTATO CHIPS','Snacks','Pantry','Potato Chips'],
  ['PRINGLES\nPOTATO CHIPS','Snacks','Pantry','Potato Chips'],
  ['SNICKERS\nCHOCOLATE BAR','Snacks','Pantry','Chocolate Bar'],
  ["HERSHEY’S\nMILK CHOCOLATE",'Snacks','Pantry','Milk Chocolate'],
  ['HARIBO\nGUMMY BEARS','Snacks','Pantry','Gummy Bears'],
  ['SWEET VALLEY\nFRUIT SNACKS','Snacks','Pantry','Fruit Snacks'],
  ['Coca Cola\nCOLA','Beverage','Pantry','Cola'],
  ['GINGER ALE','Beverage','Pantry','Ginger Ale'],
  ['PEPSI\nSODA','Beverage','Pantry','Soda'],
  ['TROPICANA\nORANGE JUICE','Beverage','Fridge','Orange Juice'],
  ['MINUTE MAID\nLEMONADE','Beverage','Fridge','Lemonade'],
  ['CHOCOLATE MILK','Beverage','Fridge','Chocolate Milk'],
  ['SPARKLING WATER','Beverage','Pantry','Sparkling Water'],
  ['WHITE BREAD','Bakery','Pantry','Bread'],
  ['ENGLISH MUFFINS','Bakery','Pantry','English Muffins'],
  ['HAMBURGER BUNS','Bakery','Pantry','Hamburger Buns'],
  ['GREEK YOGURT','Dairy','Fridge','Yogurt'],
  ['MOZZARELLA','Dairy','Fridge','Mozzarella'],
  ['ICE CREAM','Frozen','Freezer','Ice Cream'],
  ['FROZEN VEGETABLES','Frozen','Freezer','Frozen Vegetables'],
  ['STRAWBERRIES','Produce','Fridge','Strawberries'],
  ['BROCCOLI','Produce','Fridge','Broccoli'],
  ['AVOCADOS','Produce','Fridge','Avocados'],
  ['BANANAS','Produce','Counter','Bananas'],
  ['POTATOES','Produce','Pantry','Potatoes'],
  ['CARROTS','Produce','Fridge','Carrots'],
  ['BROWN RICE','Other','Pantry','Brown Rice'],
  ['SPAGHETTI','Other','Pantry','Spaghetti'],
  ['TOMATO SOUP','Other','Pantry','Tomato Soup'],
  ['GROUND BEEF','Meat','Fridge','Ground Beef'],
  ['PEANUT BUTTER','Spreads','Pantry','Peanut Butter']
];
for(const [ocr,category,location,namePart] of cases){
  test(`M13 OCR category: ${ocr.replaceAll('\n',' / ')}`,()=>{
    const r=parseGroceryData({text:ocr});
    assert.ok(r.product.includes(namePart),`${ocr}: got ${r.product}`);
    assert.equal(r.category,category,ocr);
    assert.equal(r.location,location,ocr);
    assert.equal(r.date,'',`Do not invent an expiry date for ${ocr}`);
  });
}
test('do not treat ingredients, nutrition or slogans as a product',()=>{
 for(const text of ['INGREDIENTS\nMILK CHOCOLATE\nSUGAR','CONTAINS MILK','NUTRITION FACTS\nPOTATO CHIPS','FRESH\n100% NATURAL','PEAN\nBU\nB11:07']) {
  assert.equal(parseGroceryData({text}).product,'',text);
 }
});
test('two-photo product name and date are combined without inventing label',()=>{
 const front=parseGroceryData({text:"LAY'S\nCLASSIC\nPOTATO CHIPS\nNET WT 8 OZ"});
 const back=parseGroceryData({text:'NOV 07 26 B11:07'});
 const merged=mergeScanResults({front,back});
 assert.match(merged.product,/Potato Chips/);
 assert.equal(merged.date,'2026-11-07');
 assert.equal(merged.dateLabel,null);
 assert.equal(merged.dateNeedsReview,true);
});
