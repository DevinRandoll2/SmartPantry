import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const source=readFileSync(new URL('../src/services/firestoreInventory.js',import.meta.url),'utf8')
  .replace(/import\.meta\.env\.VITE_FIREBASE_[A-Z_]+/g,"''");
const svc=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const artSource=readFileSync(new URL('../src/utils/productArtwork.js',import.meta.url),'utf8');
const {productArtwork}=await import('data:text/javascript;base64,'+Buffer.from(artSource).toString('base64'));
const sample={id:'tea1',product:"Milo's Famous Sweet Tea",date:'2026-11-03',category:'Beverage',location:'Fridge',quantity:3,used:false};
test('missing product photos show a truthful, product-specific illustration',()=>{
  assert.equal(productArtwork({product:'Peanut Butter'}).emoji,'🥜');
  assert.equal(productArtwork({product:"Milo's Famous Sweet Tea"}).label,'Tea');
  assert.equal(productArtwork({product:'Friendly Farms Whole Milk'}).emoji,'🥛');
  assert.equal(productArtwork({product:'Bowl & Basket Sliced White Bread'}).emoji,'🍞');
  assert.equal(productArtwork({product:'Chocolate bar'}).emoji,'🍫');
  assert.equal(productArtwork({product:'unknown x',category:'Other'}).emoji,'🛒');
});
test('Use 1 reduces quantity and preserves the active item',()=>{
  const next=svc.useOneUnit(sample,'2026-11-08T10:00:00.000Z','Alex');
  assert.equal(next.quantity,2);assert.equal(next.used,false);
  assert.equal(next.updatedBy,'Alex');assert.equal(next.usedAt,undefined);
  assert.equal(sample.quantity,3);
});
test('Use 1 on last unit marks item finished',()=>{
  const next=svc.useOneUnit({...sample,quantity:1},'2026-11-08T10:00:00.000Z','Jordan');
  assert.equal(next.quantity,1);assert.equal(next.used,true);assert.equal(next.usedBy,'Jordan');
  assert.equal(next.usedAt,'2026-11-08T10:00:00.000Z');
});
test('cannot consume already-used or invalid-quantity items',()=>{
  assert.throws(()=>svc.useOneUnit({...sample,used:true}),/finished/);
  assert.throws(()=>svc.useOneUnit({...sample,quantity:0}),/invalid/);
  assert.throws(()=>svc.useOneUnit({...sample,quantity:1.5}),/invalid/);
});
test('attribution is normalized and never contains package photo data',()=>{
  const log=svc.makeHouseholdActivity({action:'used_one',item:sample,member:'  Alice  Smith  ',count:1,remaining:2});
  assert.equal(log.member,'Alice Smith');assert.equal(log.remaining,2);
  const clean=svc.normalizeCloudItem({...sample,updatedBy:'Jamie',image:'data:image/png;base64,photo'});
  assert.equal(clean.updatedBy,'Jamie');assert.equal(clean.image,undefined);
});
test('transactions are used to prevent double-decrement from multiple phones',()=>{
  assert.match(source,/storeSdk\.runTransaction\(db/);
  assert.match(source,/const snapshot=await tx\.get\(ref\)/);
  assert.match(source,/tx\.update\(ref/);
});
test('cloud rules keep owner-only permissions for both grocery items and activity',()=>{
  const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
  assert.match(rules,/match \/users\/\{userId\}\/activity\/\{eventId\}/);
  assert.match(rules,/request\.auth\.uid == userId/g);
  assert.match(rules,/allow update, delete: if false/);
  assert.match(rules,/allow read, write: if false/);
});
test('household UI names changes and offers activity feed',()=>{
  const panel=readFileSync(new URL('../src/components/HouseholdPanel.jsx',import.meta.url),'utf8');
  assert.match(panel,/Recent household activity/);
  assert.match(panel,/same SmartPantry account/);
  assert.match(panel,/onMemberNameChange/);
});
