import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source = readFileSync(new URL('../src/components/RecognitionService.js', import.meta.url), 'utf8');
const first = source.indexOf('async function recognizeFastProduct(');
const last = source.indexOf('export async function recognizeProduct(', first);
assert.ok(first >= 0 && last > first, 'The fast local fallback must exist.');
const fastImpl = source.slice(first, last);
function makeFast(createWorker, parse = ({text}) => ({product: text.includes('Bread') ? 'Bread' : '', date:'2023-01-13'})) {
  return new Function('createWorker','parseGroceryData','createImageBitmap','document',
    `${fastImpl}\nreturn recognizeFastProduct;`)(createWorker,parse,undefined,undefined);
}

test('quick Tesseract fallback performs only one recognition pass and returns parsed fields', async () => {
  let passes = 0, terminations = 0;
  const recognizeFast = makeFast(async() => ({
    recognize: async()=>{ passes++; return {data:{text:'Bread BEST BEFORE 2023/01/13'}}; },
    terminate: async()=>{ terminations++; }
  }));
  const result=await recognizeFast({image:'demo'},100);
  assert.equal(passes,1);
  assert.equal(result.product,'Bread');
  assert.equal(result.date,'2023-01-13');
  assert.equal(result.timedOut,undefined);
  assert.equal(terminations,1);
});

test('slow Tesseract initialization returns within deadline instead of hanging for a minute', async () => {
  let terminations = 0;
  let releaseStartup;
  const starting=new Promise(resolve=>releaseStartup=resolve);
  const recognizeFast=makeFast(async()=> {
    await starting;
    return {recognize:async()=>{throw new Error('should never recognize');},terminate:async()=>{terminations++;}};
  });
  const start=Date.now();
  const result=await recognizeFast({image:'demo'},30);
  assert.equal(result.timedOut,true);
  assert.ok(Date.now()-start < 250);
  releaseStartup();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(terminations,1);
});

test('slow OCR pass is terminated at deadline rather than starting more enhancement passes', async () => {
  let terminations=0;
  const recognizeFast=makeFast(async()=> ({
    recognize:async()=>new Promise(()=>{}),
    terminate:async()=>{terminations++;}
  }));
  const result=await recognizeFast({image:'demo'},25);
  assert.equal(result.timedOut,true);
  assert.equal(terminations,1);
});
