import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/utils/barcodeLookup.js',import.meta.url),'utf8');
const {classifyProduct}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
for(const [name,category,location] of [
 ['Potato chips','Snacks','Pantry'],
 ['Chocolate candy bar','Snacks','Pantry'],
 ['Strawberry jam','Spreads','Pantry'],
 ['Peanut butter','Spreads','Pantry'],
 ['Orange juice','Beverage','Fridge'],
 ['Cola soda','Beverage','Pantry'],
 ['Greek yogurt','Dairy','Fridge'],
 ['Whole wheat bread','Bakery','Pantry'],
 ['Frozen ice cream','Frozen','Freezer'],
 ['Broccoli','Produce','Fridge'],
 ['Oat milk','Beverage','Fridge']
]) test(`barcode classification: ${name}`,()=>{
 assert.deepEqual(classifyProduct({product_name:name}),{category,location});
});
