import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const smart = readFileSync(new URL('../src/services/smartScan.js',import.meta.url),'utf8');
const onlyOne = smart.slice(smart.indexOf('export async function scanOnePhoto('))
  .replace('export async function scanOnePhoto(', 'async function scanOnePhoto(');
function makeOnePhoto({cloud,parse,local,barcode,visual}) {
  const f=new Function('cloudVisionScan','parseGroceryData','recognizeProduct','detectBarcodeFromImage',
   'recognizeAppearance','lookupBarcode','isCloudScanEnabled',`${onlyOne}\nreturn scanOnePhoto;`);
  return f(cloud,parse,local,barcode,visual,async()=>null,()=>true);
}

test('fast path: full Google Vision name and date bypasses Tesseract, barcode and MobileNet', async()=>{
  const counts={local:0,barcode:0,visual:0};
  const scan=makeOnePhoto({
    cloud:async()=>({text:'KNOPPERS 2027/05/31',labels:[]}),
    parse:()=>({product:'Knoppers Hazelnut Wafer',date:'2027-05-31',category:'Snacks',location:'Pantry',dateCandidates:[]}),
    local:async()=>{counts.local++;return {};},
    barcode:async()=>{counts.barcode++;return '';},
    visual:async()=>{counts.visual++;return {};}
  });
  const result=await scan({});
  assert.equal(result.product,'Knoppers Hazelnut Wafer');
  assert.equal(result.date,'2027-05-31');
  assert.deepEqual(counts,{local:0,barcode:0,visual:0});
});

test('cloud product but missing date: local OCR only, no barcode or visual model',async()=>{
  const counts={local:0,barcode:0,visual:0};
  const scan=makeOnePhoto({
    cloud:async()=>({text:'Cheddar Cheese',labels:[]}),
    parse:()=>({product:'Cheddar Cheese',date:'',category:'Dairy',location:'Fridge'}),
    local:async()=>{counts.local++;return {date:'2026-11-29',rawText:'USE BY 11/29/26'};},
    barcode:async()=>{counts.barcode++;return '';},
    visual:async()=>{counts.visual++;return {};}
  });
  const result=await scan({});
  assert.equal(result.date,'2026-11-29');
  assert.deepEqual(counts,{local:1,barcode:0,visual:0});
});

const batch = readFileSync(new URL('../src/services/photoBatchScan.js',import.meta.url),'utf8')
  .replace(/^import .*;$/gm,'')
  .replace('export async function scanPhotoBatch(', 'async function scanPhotoBatch(');
function makeBatch(advanced) {
  return new Function('scanAdvancedPhoto','scanOnePhoto','isCloudScanEnabled', `${batch}\nreturn scanPhotoBatch;`)
    (advanced,async()=>({}),()=>true);
}

test('two-photo Google calls are concurrent and complete without local fallback when fields are found',async()=>{
  const started=[];
  let releaseFirst;
  const gate=new Promise(resolve=>{releaseFirst=resolve;});
  const scan=makeBatch(async(_file,role,_progress,options)=>{
    started.push(role);
    assert.equal(options.cloudOnly,true);
    if(role==='product') {
      await gate;
      return {product:'Knoppers Hazelnut Wafer',category:'Snacks',location:'Pantry',
        engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'KNOPPERS'};
    }
    return {date:'2027-05-31',dateLabel:'Best By',engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'2027/05/31'};
  });
  const resultPromise=scan([{},{}]);
  await Promise.resolve(); await Promise.resolve();
  assert.deepEqual(started,['product','date']);
  releaseFirst();
  const result=await resultPromise;
  assert.equal(result.product,'Knoppers Hazelnut Wafer');
  assert.equal(result.date,'2027-05-31');
  assert.equal(started.length,2);
});

test('if cloud has product and date across two photos, skip Tesseract even if front name is missing',async()=>{
  const calls=[];
  const scan=makeBatch(async(_file,role,_progress,options)=>{
    calls.push([role,options]);
    if(role==='product')return {date:'2027-05-31',engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'2027/05/31'};
    return {product:'Knoppers Hazelnut Wafer',category:'Snacks',location:'Pantry',engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'KNOPPERS'};
  });
  const r=await scan([{},{}]);
  assert.equal(r.product,'Knoppers Hazelnut Wafer');
  assert.equal(r.date,'2027-05-31');
  assert.equal(calls.length,2);
});

test('if cloud images miss the date, only back photo needs a Tesseract fallback',async()=>{
  const calls=[];
  const scan=makeBatch(async(_file,role,_progress,options)=>{
    calls.push({role,...options});
    if(options.cloudOnly)return role==='product'
      ? {product:'Bread',category:'Bakery',location:'Pantry',engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'BREAD',cloudScanSnapshot:{}}
      : {engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'NUTRITION FACTS',cloudScanSnapshot:{}};
    assert.equal(role,'date');
    return {date:'2026-12-31',dateLabel:'Best By',engine:'Google Cloud Vision + Tesseract backup',cloudStatus:'connected',fallbackUsed:true,warnings:[],rawText:'TESSERACT'};
  });
  const r=await scan([{},{}]);
  assert.equal(r.date,'2026-12-31');
  assert.equal(calls.length,3);
  assert.equal(calls[2].role,'date');
});


test('two-photo milk: recover Best By label from Google OCR even if scan result omits it', async () => {
  const calls=[];
  const scan=makeBatch(async (_file, role, _progress, options) => {
    calls.push([role, options.cloudOnly]);
    if (role === 'product') return {product:'Milk',category:'Dairy',location:'Fridge',
      engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],
      rawText:'GOOGLE CLOUD VISION\nFriendly Farms\nWHOLE MILK'};
    return {date:'2026-10-28',dateLabel:null,engine:'Google Cloud Vision',
      cloudStatus:'connected',fallbackUsed:false,warnings:[],
      rawText:'GOOGLE CLOUD VISION\nBEST\nBY\n10/28/269681\n#36-8185\nFriendly Farms'};
  });
  const result=await scan([{},{}]);
  assert.equal(result.date,'2026-10-28');
  assert.equal(result.dateLabel,'Best By');
  assert.equal(result.category,'Dairy');
  assert.equal(result.location,'Fridge');
  assert.equal(result.source,'Google Cloud Vision OCR (two photos)');
  assert.equal(calls.length,2, 'No Tesseract fallback needed for an already detected date');
});

test('two-photo date label recovery does not invent an unsupported Best By label', async () => {
  const scan=makeBatch(async (_file, role) => role === 'product'
    ? {product:'Milk',category:'Dairy',location:'Fridge',engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'WHOLE MILK'}
    : {date:'2026-10-28',dateLabel:'Not specified',engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'LOT NUMBER\n10/28/269681'});
  const result=await scan([{},{}]);
  assert.equal(result.date,'2026-10-28');
  assert.equal(result.dateLabel,'Not specified');
});

test('two-photo label from date-side OCR is not replaced by unrelated front-side text', async () => {
  const scan=makeBatch(async (_file, role) => role === 'product'
    ? {product:'Milk',category:'Dairy',location:'Fridge',engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'BEST BY\nWHOLE MILK'}
    : {date:'2026-10-28',dateLabel:null,engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,warnings:[],rawText:'LOT\n10/28/269681'});
  const result=await scan([{},{}]);
  assert.equal(result.dateLabel,'Not specified');
});

test('Milo two-photo real OCR text flows into all review fields without Tesseract',async()=>{
  const parserSource=readFileSync(new URL('../src/utils/groceryParser.js',import.meta.url),'utf8');
  const {parseGroceryData}=await import(`data:text/javascript,${encodeURIComponent(parserSource)}`);
  const texts=[
    "100%\nnatural\nMILO'S\nTM\nFamily-Made Since 1946M\nFamous Sweet Tea\nBrewed Fresh\n3 Simple Ingredients\nKeep Refrigerated\nLOZ (1 GAL) 3.781",
    "Sweet\nMILO'S\nBEST IF USED BY 03:16 B\nNOV 03 2026\n100%\nNatural\nMILOS"
  ];
  let calls=0;
  const scan=makeBatch(async (_file,role,_progress,options)=>{
    assert.equal(options.cloudOnly,true,'full cloud results must avoid local OCR');
    const text=texts[role==='product'?0:1];
    const parsed=parseGroceryData({text});calls++;
    return {...parsed,engine:'Google Cloud Vision',cloudStatus:'connected',fallbackUsed:false,
      warnings:[],rawText:`GOOGLE CLOUD VISION\n${text}`};
  });
  const result=await scan([{},{}]);
  assert.equal(calls,2);
  assert.equal(result.product,"Milo's Famous Sweet Tea");
  assert.equal(result.category,'Beverage');
  assert.equal(result.location,'Fridge');
  assert.equal(result.date,'2026-11-03');
  assert.equal(result.dateLabel,'Best By');
  assert.equal(result.source,'Google Cloud Vision OCR (two photos)');
});

test('M12 real ALGOOD OCR autofills both photos using Google Vision only',async()=>{
  const parserSource=readFileSync(new URL('../src/utils/groceryParser.js',import.meta.url),'utf8');
  const {parseGroceryData}=await import(`data:text/javascript,${encodeURIComponent(parserSource)}`);
  const texts=[
    '18 B11:07\nALGOOD.\nPEANUT\nBUTTER\nCreamy\nNET WT. 16 OZ. (1 LB.) 454 g',
    'NOV 07 26 B11:07\nALGOOD\nPEAN\nBU\nCreamy\nNET WT 1607'
  ];
  let cloudCalls=0;
  const scan=makeBatch(async(_file,role,_progress,options)=>{
    assert.equal(options.cloudOnly,true,'Tesseract should not run when cloud fields are found');
    const raw=texts[role==='product'?0:1];
    cloudCalls++;
    return {...parseGroceryData({text:raw}),engine:'Google Cloud Vision',cloudStatus:'connected',
      fallbackUsed:false,warnings:[],rawText:`GOOGLE CLOUD VISION\n${raw}`};
  });
  const result=await scan([{},{}]);
  assert.equal(cloudCalls,2);
  assert.equal(result.product,'ALGOOD Creamy Peanut Butter');
  assert.equal(result.date,'2026-11-07');
  assert.equal(result.category,'Spreads');
  assert.equal(result.location,'Pantry');
  assert.equal(result.dateLabel,'Not specified');
  assert.equal(result.source,'Google Cloud Vision OCR (two photos)');
});
