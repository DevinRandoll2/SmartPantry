import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// This tests the pure cloud data safety helpers without requiring live Firebase
// credentials or paid network/API calls.
const source=readFileSync(new URL('../src/services/firestoreInventory.js',import.meta.url),'utf8')
  .replace(/import\.meta\.env\.VITE_FIREBASE_[A-Z_]+/g,"''");
const lib=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

test('cloud sync is disabled without real Firebase app configuration',()=>{
  assert.equal(Boolean(lib.firebaseConfigured),false);
});
test('Firestore only receives sanitized item details, never package photos or raw OCR',()=>{
  const item={id:'a1',product:'Friendly Farms Whole Milk',date:'2026-11-03',dateLabel:'Best By',
    category:'Dairy',location:'Fridge',quantity:1,used:false,image:'data:image/jpeg;base64,VERY_PRIVATE',
    dateImage:'data:image/png;base64,SECRET',ocrText:'my private label',photoUrl:'private.jpg',
    createdAt:'2026-11-02T12:00:00.000Z'};
  const clean=lib.normalizeCloudItem(item);
  assert.equal(clean.id,'a1');assert.equal(clean.dateLabel,'Best By');assert.equal(clean.category,'Dairy');
  assert.equal(clean.image,undefined);assert.equal(clean.dateImage,undefined);
  assert.equal(clean.ocrText,undefined);assert.equal(clean.photoUrl,undefined);
  assert.equal(clean.createdAt,item.createdAt);
});
test('quantity is validated to prevent malformed cloud values',()=>{
  assert.equal(lib.normalizeCloudItem({id:'a',product:'Test',quantity:-40}).quantity,1);
  assert.equal(lib.normalizeCloudItem({id:'a',product:'Test',quantity:30000}).quantity,9999);
  assert.equal(lib.normalizeCloudItem({id:'a',product:'Test',quantity:2.6}).quantity,3);
});
test('import only missing local groceries and do not overwrite cloud records',()=>{
  const local=[{id:'milk',product:'Milk'},{id:'tea',product:'Tea'},{id:'bread',product:'Bread'}];
  const remote=[{id:'tea',product:'Updated Tea'},{id:'bread',product:'Updated Bread'}];
  assert.deepEqual(lib.newItemsToImport(local,remote).map(x=>x.id),['milk']);
});
test('local photos are displayed only for matching item IDs on the same device',()=>{
  const cloud=[{id:'tea',product:'Sweet Tea'},{id:'milk',product:'Milk'}];
  const local=[{id:'tea',image:'data:image/png;base64,abc'}];
  const result=lib.cloudItemsWithLocalPreviews(cloud,local);
  assert.equal(result[0].image,local[0].image);
  assert.equal(result[1].image,undefined);
});
test('security rules restrict per-user cloud data to authenticated owner',()=>{
  const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
  assert.match(rules,/request\.auth\.uid == userId/);
  assert.match(rules,/match \/users\/\{userId\}\/items\/\{itemId\}/);
  assert.match(rules,/allow read, write: if false/);
});
