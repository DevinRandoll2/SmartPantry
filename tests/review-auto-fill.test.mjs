import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../src/components/QuickScan.jsx',import.meta.url),'utf8');
test('camera waits for explicit scan after collecting photo(s)',()=>{
  assert.match(src,/onClick=\{scanPhotos\}/);
  assert.match(src,/photos\.map\(item=>item\.file\)/);
  assert.match(src,/Add back photo/);
});
test('review form prepopulates editable name, date, location, category, quantity',()=>{
  for(const field of ['product','date','dateLabel','location','category','quantity'])
    assert.match(src,new RegExp(`value=\\{fields\\.${field}\\}`),field);
  assert.match(src,/Auto-filled product details/);
  assert.match(src,/Confirm &amp; Save to Inventory/);
});
test('saving is user-initiated and checks for missing product/date',()=>{
  assert.match(src,/if \(!fields\.product\.trim\(\) \|\| !fields\.date\)/);
  assert.match(src,/onClick=\{save\}/);
});
