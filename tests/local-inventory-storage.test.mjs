import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code = readFileSync(new URL('../src/utils/localInventoryStorage.js', import.meta.url), 'utf8');
const {saveLocalInventory, stripPhotos, LOCAL_INVENTORY_KEY} = await import(`data:text/javascript,${encodeURIComponent(code)}`);

// Fake localStorage with a byte quota, like a real browser.
function quotaStore(limit) {
  const data = new Map();
  return {data, setItem(k, v) { if (v.length > limit) throw new Error('QuotaExceededError'); data.set(k, v); }, getItem: k => data.get(k) ?? null};
}
const item = (id, photo = 0) => ({id, product:`P${id}`, quantity:1, image:'x'.repeat(photo), dateImage:'y'.repeat(photo)});

test('saves everything when it fits', () => {
  const store = quotaStore(10_000);
  const r = saveLocalInventory([item(1, 10), item(2, 10)], store);
  assert.deepEqual(r, {ok:true, photosDropped:false});
  assert.equal(JSON.parse(store.data.get(LOCAL_INVENTORY_KEY)).length, 2);
});

test('over quota: keeps every item, drops photos instead of losing data', () => {
  const store = quotaStore(2_000);
  const items = Array.from({length: 8}, (_, i) => item(i, 1_000));
  const r = saveLocalInventory(items, store);
  assert.equal(r.ok, true);
  assert.equal(r.photosDropped, true);
  const saved = JSON.parse(store.data.get(LOCAL_INVENTORY_KEY));
  assert.equal(saved.length, 8, 'no item may be lost');
  assert.deepEqual(saved.map(i => i.id), items.map(i => i.id));
});

test('keeps photos for the newest items when some fit', () => {
  const store = quotaStore(6_000);
  const items = Array.from({length: 8}, (_, i) => item(i, 1_000));
  const saved = (saveLocalInventory(items, store), JSON.parse(store.data.get(LOCAL_INVENTORY_KEY)));
  assert.equal(saved.length, 8);
  assert.ok(saved[7].image, 'newest item keeps its photo');
  assert.equal(saved[0].image, undefined, 'oldest item loses its photo first');
});

test('reports failure only when even photo-free data cannot be stored', () => {
  assert.equal(saveLocalInventory([item(1)], quotaStore(5)).ok, false);
  assert.equal(saveLocalInventory([item(1)], null).ok, false);
});

test('stripPhotos removes only image fields', () => {
  assert.deepEqual(stripPhotos([item(1, 5)]), [{id:1, product:'P1', quantity:1}]);
});
