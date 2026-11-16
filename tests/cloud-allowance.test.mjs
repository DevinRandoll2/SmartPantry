import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../src/services/cloudUsage.js',import.meta.url),'utf8');
const {getCloudPhotoAllowance,reserveCloudPhoto,CLOUD_PHOTOS_PER_MONTH,isCloudScanEnabled,setCloudScanEnabled}=await import(`data:text/javascript,${encodeURIComponent(code)}`);
const month=new Date('2026-10-24T08:00:00Z');
const newMonth=new Date('2026-11-01T08:00:00Z');
const map=new Map();
const store={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
test('new month permits up to 100 cloud images and counts photo attempts',()=>{
  assert.equal(getCloudPhotoAllowance(month,store).remaining,100);
  for(let i=0;i<CLOUD_PHOTOS_PER_MONTH;i++) assert.equal(reserveCloudPhoto(month,store),true);
  assert.equal(reserveCloudPhoto(month,store),false);
  assert.equal(getCloudPhotoAllowance(month,store).remaining,0);
  assert.equal(getCloudPhotoAllowance(newMonth,store).remaining,100);
});
test('blocked storage fails closed rather than silently allowing unbounded calls',()=>{
  const bad={getItem:()=>{throw Error('denied');},setItem:()=>{throw Error('denied');}};
  assert.equal(getCloudPhotoAllowance(month,bad).remaining,0);
  assert.equal(reserveCloudPhoto(month,bad),false);
});

test('user may switch to local-only Tesseract scanning without consuming cloud budget',()=>{
  assert.equal(isCloudScanEnabled(store),true);
  assert.equal(setCloudScanEnabled(false,store),true);
  assert.equal(isCloudScanEnabled(store),false);
  assert.equal(setCloudScanEnabled(true,store),true);
  assert.equal(isCloudScanEnabled(store),true);
});
