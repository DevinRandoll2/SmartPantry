import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../src/services/photoBatchScan.js',import.meta.url),'utf8');
const code=source.replace(/^import .*;$/gm,'')
  .replace('export async function scanPhotoBatch','async function scanPhotoBatch');
function scanner(advanced,one=async()=>({})) {
  return new Function('scanAdvancedPhoto','scanOnePhoto','isCloudScanEnabled',`${code}\nreturn scanPhotoBatch;`)(advanced,one,()=>true);
}
test('two staged pictures: Google scans front then back before combining fields',async()=>{
  const calls=[];
  const scan=scanner(async(_file,role)=>{
    calls.push(role);
    if(role==='product')return {product:'Knoppers Hazelnut Wafer', category:'Snacks', location:'Pantry',
      engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'KNOPPERS'};
    return {date:'2027-05-31',dateLabel:'Best By',dateCandidates:[{date:'2027-05-31'}],
      engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'2027/05/31'};
  });
  const result=await scan([{},{}]);
  assert.deepEqual(calls,['product','date']);
  assert.equal(result.product,'Knoppers Hazelnut Wafer');
  assert.equal(result.date,'2027-05-31');
  assert.equal(result.dateLabel,'Best By');
  assert.equal(result.location,'Pantry');
  assert.equal(result.cloudStatus,'connected');
  assert.deepEqual(result.photoSources,['Google Cloud Vision','Google Cloud Vision']);
  assert.equal(result.dateNeedsReview,true);
});
test('Tesseract fallback is transparently identified when cloud cannot read date side',async()=>{
  const scan=scanner(async(_file,role)=> role==='product'
    ? {product:'Bread',category:'Bakery',location:'Pantry',engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'BREAD'}
    : {date:'2026-12-09',dateLabel:'Use By',engine:'Google Cloud Vision + Tesseract backup',cloudStatus:'connected',fallbackUsed:true,warnings:[],rawText:'TESSERACT BACKUP'});
  const result=await scan([{},{}]);
  assert.equal(result.source,'Google Vision + Tesseract backup (two photos)');
  assert.match(result.photoSources[1],/Tesseract/);
  assert.equal(result.date,'2026-12-09');
});
test('single picture keeps existing cloud-first one-photo pipeline',async()=>{
  let called=false;
  const scan=scanner(async()=>{throw Error('Advanced called');},async()=>{called=true;return {product:'Milk',cloudStatus:'connected',rawText:'GOOGLE CLOUD VISION',warnings:[]};});
  const result=await scan([{}]);
  assert.ok(called);
  assert.equal(result.product,'Milk');
  assert.deepEqual(result.photoSources,['Google Cloud Vision']);
});
test('back photo can fill date even when the front photo is unable to scan',async()=>{
  const scan=scanner(async(_file,role)=>{
    if(role==='product') throw Error('Blurry front');
    return {product:'Knoppers',category:'Snacks',location:'Pantry',date:'2027-05-31',dateLabel:'Best By',engine:'Google Cloud Vision',cloudStatus:'connected',warnings:[],rawText:'Knoppers'};
  });
  const result=await scan([{},{}]);
  assert.equal(result.product,'Knoppers');
  assert.equal(result.date,'2027-05-31');
  assert.match(result.warnings.join(','),/Blurry front/);
});
test('conflicting dates require review',async()=>{
  const scan=scanner(async(_file,role)=>role==='product'
    ? {product:'Bread',category:'Bakery',location:'Pantry',date:'2026-11-11',engine:'Google Cloud Vision',cloudStatus:'connected',warnings:[]}
    : {date:'2026-11-12',dateLabel:'Best By',engine:'Google Cloud Vision',cloudStatus:'connected',warnings:[]});
  const result=await scan([{},{}]);
  assert.equal(result.date,'2026-11-12');
  assert.equal(result.dateNeedsReview,true);
  assert.match(result.warnings.join(','),/different dates/);
});
test('does not pretend to succeed when both photo scans fail',async()=>{
  const scan=scanner(async()=>{throw Error('Offline');});
  await assert.rejects(scan([{},{}]),/Neither photo/);
});
