import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const parserSource = readFileSync(new URL('../src/utils/groceryParser.js',import.meta.url),'utf8');
const {parseGroceryData} = await import(`data:text/javascript,${encodeURIComponent(parserSource)}`);
const scanSource = readFileSync(new URL('../src/services/advancedPhotoScan.js',import.meta.url),'utf8');

function makeScanner(cloudFn,localFn){
  const implementation = scanSource.replace(/^import .*;$/gm,'');
  const setup = new Function('cloudVisionScan','recognizeProduct','parseGroceryData','isCloudScanEnabled',`${implementation.replace('export async function scanAdvancedPhoto','async function scanAdvancedPhoto')}\nreturn scanAdvancedPhoto;`);
  return setup(cloudFn,localFn,parseGroceryData,()=>true);
}

test('two-photo front uses Google Cloud Vision to identify Knoppers without running Tesseract',async()=>{
  let backupCalls=0;
  const scan=makeScanner(async()=>({text:'KNOPPERS\nHazelnut Wafer',labels:[]}),async()=>{backupCalls++;return {product:'Wrong'};});
  const got=await scan({},'product');
  assert.equal(got.product,'Knoppers Hazelnut Wafer');
  assert.equal(got.engine,'Google Cloud Vision');
  assert.equal(backupCalls,0);
});

test('two-photo back uses Google Vision for year-first date without running Tesseract',async()=>{
  let backupCalls=0;
  const scan=makeScanner(async()=>({text:'2027/05/31 GD29E',labels:[]}),async()=>{backupCalls++;return {};});
  const got=await scan({},'date');
  assert.equal(got.date,'2027-05-31');
  assert.equal(got.engine,'Google Cloud Vision');
  assert.equal(backupCalls,0);
  assert.equal(got.dateCandidates.find(x=>x.date==='2027-05-31').needsReview,true);
});

test('Tesseract takes over when Google Vision fails',async()=>{
  const scan=makeScanner(async()=>{throw new Error('Cloud endpoint unavailable');},async()=>({
    product:'Bread', productScore:52, category:'Bakery',location:'Pantry',rawText:'BREAD',dateCandidates:[]
  }));
  const got=await scan({},'product');
  assert.equal(got.product,'Bread');
  assert.equal(got.engine,'Tesseract.js backup');
});

test('Cloud text without expected date triggers local Tesseract backup',async()=>{
  const scan=makeScanner(async()=>({text:'Nutrition Facts\nWheat Flour',labels:[]}),async()=>({
    date:'2027-05-31', dateScore:80, dateCandidates:[{date:'2027-05-31',score:80,raw:'2027/05/31',needsReview:false}],rawText:'2027/05/31'
  }));
  const got=await scan({},'date');
  assert.equal(got.date,'2027-05-31');
  assert.equal(got.engine,'Google Cloud Vision + Tesseract backup');
  assert.equal(got.fallbackUsed,true);
});
