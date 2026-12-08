import test from 'node:test';
import assert from 'node:assert/strict';
import {parseGroceryData} from '../src/utils/groceryParser.js';
const cases = [
 ["FN\nL'OVEN\nLE\nNO High Fru\nCorns\nNO Artificial P\nor\nFRESH\nF\nARTISANA\nSTYLE BREAD", "L'Oven Fresh Artisanal Style Bread", 'Bakery','Pantry'],
 ["FREIHOFER'S\nPREMIUM ITALIAN BREAD", "Freihofer's Premium Italian Bread", 'Bakery','Pantry'],
 ['HOOD\n2% MILK','Hood 2% Milk','Dairy','Fridge'],
 ['LACTAID\nLACTOSE FREE WHOLE MILK','Lactaid Lactose Free Whole Milk','Dairy','Fridge'],
 ['FAIRLIFE\nULTRA FILTERED WHOLE MILK','Fairlife Ultra Filtered Whole Milk','Dairy','Fridge'],
 ['FRIENDLY FARMS\nWHOLE MILK','Friendly Farms Whole Milk','Dairy','Fridge'],
 ['TROPICANA\nORANGE JUICE','Tropicana Orange Juice','Beverage','Fridge'],
 ['PEPSI\nZERO SUGAR','Pepsi Zero Sugar','Beverage','Pantry'],
 ['COCA-COLA\nZERO SUGAR','Coca-Cola Zero Sugar','Beverage','Pantry'],
 ["MILO'S\nFAMOUS SWEET TEA", "Milo's Famous Sweet Tea",'Beverage','Fridge'],
 ["LAY'S\nCLASSIC\nPOTATO CHIPS", "Lay's Classic Potato Chips",'Snacks','Pantry'],
 ['DORITOS\nNACHO CHEESE\nTORTILLA CHIPS','Doritos Nacho Cheese Tortilla Chips','Snacks','Pantry'],
 ['PRINGLES\nORIGINAL\nPOTATO CHIPS','Pringles Original Potato Chips','Snacks','Pantry'],
 ['TAKIS\nFUEGO\nROLLED TORTILLA CHIPS','Takis Fuego Rolled Tortilla Chips','Snacks','Pantry'],
 ['JIF\nCREAMY PEANUT BUTTER','Jif Creamy Peanut Butter','Spreads','Pantry'],
 ['SKIPPY\nPEANUT BUTTER\nCRUNCHY','Skippy Crunchy Peanut Butter','Spreads','Pantry'],
 ['PETER PAN\nCREAMY PEANUT BUTTER','Peter Pan Creamy Peanut Butter','Spreads','Pantry'],
 ['ALGOOD\nPEANUT BUTTER\nCREAMY','ALGOOD Creamy Peanut Butter','Spreads','Pantry'],
 ['CHOBANI\nGREEK YOGURT','Chobani Greek Yogurt','Dairy','Fridge'],
 ['DANNON\nVANILLA YOGURT','Dannon Vanilla Yogurt','Dairy','Fridge'],
 ['FAGE\nPLAIN GREEK YOGURT','FAGE Plain Greek Yogurt','Dairy','Fridge'],
 ['YOPLAIT\nSTRAWBERRY YOGURT','Yoplait Strawberry Yogurt','Dairy','Fridge'],
 ['HONEY NUT CHEERIOS','Honey Nut Cheerios','Other','Pantry'],
 ["KELLOGG'S\nFROSTED FLAKES", "Kellogg's Frosted Flakes",'Other','Pantry'],
 ['POST\nFRUITY PEBBLES','Post Fruity Pebbles','Other','Pantry'],
 ['KRAFT\nSHREDDED CHEDDAR CHEESE','Kraft Shredded Cheddar Cheese','Dairy','Fridge'],
 ['SARGENTO\nSLICED PROVOLONE CHEESE','Sargento Sliced Provolone Cheese','Dairy','Fridge'],
 ['CABOT\nEXTRA SHARP CHEDDAR CHEESE','Cabot Extra Sharp Cheddar Cheese','Dairy','Fridge']
];
for(const [text,product,category,location] of cases) test(product,()=>{
 const r=parseGroceryData({text}); assert.equal(r.product,product); assert.equal(r.category,category);assert.equal(r.location,location);assert.equal(r.date,'');
});
test('equal numeric components are not order-ambiguous; unlabeled date requires review',(t)=>{
 t.mock.timers.enable({apis:['Date'], now:new Date('2026-12-07T12:00:00Z')});
 const r=parseGroceryData({text:'STYL\n12/12/26\nNA\nB\nREAD\nPA\nPER 1 SLICE SERVING\n110\n0. 210mg\nLORIES SAT FAT\nSODIUM\n3g\n0% DV\nTOTAL\nSUGARS\n9% DV\nNET WT 20 OZ\n(1 LB 402) 567g'});assert.equal(r.date,'2026-12-12');assert.equal(r.dateLabel,null);assert.equal(r.dateNeedsReview,true);
});
test('no invented product from brand alone or ingredients',()=>{
 for(const text of ['JIF','FAGE','HOOD','KELLOGGS','L\'OVEN\nFRESH']) assert.equal(parseGroceryData({text}).product,'',text);
});
test('ingredient text does not produce a new branded name',()=>{assert.notEqual(parseGroceryData({text:'CABOT\nINGREDIENTS\nCHEDDAR CHEESE'}).product,'Cabot Cheddar Cheese');});
test('manufacturing and impossible dates remain rejected',()=>{for(const text of ['MADE 12/12/26','LOT 12/12/26','BEST BY 02/30/26']) assert.equal(parseGroceryData({text}).date,'',text);});
test('explicit frozen storage overrides default',( )=>{assert.equal(parseGroceryData({text:'CANYON BAKEHOUSE\nGLUTEN FREE BREAD\nKEEP FROZEN'}).location,'Freezer');});
