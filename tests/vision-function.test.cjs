const {test} = require('node:test');
const assert = require('node:assert/strict');
const mod = require('../netlify/functions/vision-ocr.js');
const {handler} = mod;
const asUser = uid => mod.__setAuthenticator(async () => uid);
const JSON_HEADERS = {'content-type':'application/json'};

test('Vision endpoint does not accept GET', async () => {
  const r = await handler({httpMethod:'GET',headers:{}});
  assert.equal(r.statusCode, 405);
});

test('Vision endpoint rejects oversized uploads', async () => {
  const r = await handler({httpMethod:'POST', headers:{'content-type':'application/json'},body:'a'.repeat(4_600_001)});
  assert.equal(r.statusCode, 413);
});

test('Vision endpoint gracefully handles missing private credentials', async () => {
  const old = process.env.GOOGLE_CLOUD_CREDENTIALS_JSON;
  delete process.env.GOOGLE_CLOUD_CREDENTIALS_JSON;
  asUser('test-user');
  try {
    const r = await handler({httpMethod:'POST',headers:{'content-type':'application/json'},body:'{}'});
    assert.equal(r.statusCode, 503);
    assert.equal(JSON.parse(r.body).error, 'Cloud Vision has not been activated in Netlify yet.');
  } finally {mod.__setAuthenticator(null); if (old !== undefined) process.env.GOOGLE_CLOUD_CREDENTIALS_JSON=old;}
});

test('Vision endpoint sends image bytes to the Vision client and returns OCR text', async () => {
  const Module = require('node:module');
  const originalRequire = Module.prototype.require;
  const oldCreds = process.env.GOOGLE_CLOUD_CREDENTIALS_JSON;
  process.env.GOOGLE_CLOUD_CREDENTIALS_JSON = JSON.stringify({
    type:'service_account',client_email:'sample@example.test',private_key:'sample-key',project_id:'demo-only'
  });
  let received;
  asUser('test-user');
  Module.prototype.require = function(name) {
    if (name === '@google-cloud/vision') return {
      ImageAnnotatorClient: class {
        async batchAnnotateImages(request) {
          received = request;
          return [{responses:[{
            textAnnotations:[{description:'Fancy Mild Cheddar\nDISCARD: 10/29/26'}],
            labelAnnotations:[{description:'Cheese',score:0.96}]
          }]}];
        }
      }
    };
    return originalRequire.apply(this, arguments);
  };
  try {
    const fakeJpeg = Buffer.alloc(128, 30);
    fakeJpeg[0] = 0xff;
    fakeJpeg[1] = 0xd8;
    const res = await handler({
      httpMethod:'POST',
      headers:{'content-type':'application/json'},
      body: JSON.stringify({contentType:'image/jpeg',base64:fakeJpeg.toString('base64')})
    });
    assert.equal(res.statusCode, 200);
    assert.match(JSON.parse(res.body).text,/Mild Cheddar/);
    assert.equal(received.requests[0].features[0].type,'TEXT_DETECTION');
    assert.equal(received.requests[0].features.length,1, 'only TEXT_DETECTION is billed; labels are unused');
  } finally {
    mod.__setAuthenticator(null);
    Module.prototype.require = originalRequire;
    if (oldCreds === undefined) delete process.env.GOOGLE_CLOUD_CREDENTIALS_JSON;
    else process.env.GOOGLE_CLOUD_CREDENTIALS_JSON = oldCreds;
  }
});


test('Netlify emergency pause prevents Google Vision calls', async () => {
  const prev = process.env.GOOGLE_VISION_ENABLED;
  process.env.GOOGLE_VISION_ENABLED = 'false';
  try {
    const r = await handler({httpMethod:'POST',headers:{'content-type':'application/json'},body:'{}'});
    assert.equal(r.statusCode,503);
    assert.match(JSON.parse(r.body).error,/paused for cost control/);
  } finally {
    if(prev === undefined) delete process.env.GOOGLE_VISION_ENABLED;
    else process.env.GOOGLE_VISION_ENABLED=prev;
  }
});


test('Vision endpoint refuses callers with no Firebase sign-in token', async () => {
  const old = process.env.FIREBASE_ADMIN_CREDENTIALS_JSON;
  process.env.FIREBASE_ADMIN_CREDENTIALS_JSON = '{"project_id":"x","client_email":"x@x.test","private_key":"k"}';
  mod.__setAuthenticator(null);
  try {
    const r = await handler({httpMethod:'POST',headers:JSON_HEADERS,body:'{}'});
    assert.equal(r.statusCode, 401);
    assert.match(JSON.parse(r.body).error, /Sign in/);
  } finally {
    if (old === undefined) delete process.env.FIREBASE_ADMIN_CREDENTIALS_JSON; else process.env.FIREBASE_ADMIN_CREDENTIALS_JSON = old;
  }
});

test('Vision endpoint fails closed when server auth is not configured', async () => {
  const old = process.env.FIREBASE_ADMIN_CREDENTIALS_JSON;
  delete process.env.FIREBASE_ADMIN_CREDENTIALS_JSON;
  mod.__setAuthenticator(null);
  try {
    const r = await handler({httpMethod:'POST',headers:{...JSON_HEADERS,authorization:'Bearer abc'},body:'{}'});
    assert.equal(r.statusCode, 503);
  } finally { if (old !== undefined) process.env.FIREBASE_ADMIN_CREDENTIALS_JSON = old; }
});

test('Vision endpoint rate-limits per signed-in user, not per shared IP', async () => {
  const old = process.env.GOOGLE_CLOUD_CREDENTIALS_JSON;
  delete process.env.GOOGLE_CLOUD_CREDENTIALS_JSON;
  asUser('heavy-user');
  try {
    const codes = [];
    for (let i = 0; i < 10; i++) codes.push((await handler({httpMethod:'POST',headers:JSON_HEADERS,body:'{}'})).statusCode);
    assert.ok(codes.includes(429), 'heavy user is throttled');
    asUser('other-user');
    assert.equal((await handler({httpMethod:'POST',headers:JSON_HEADERS,body:'{}'})).statusCode, 503, 'other user is unaffected');
  } finally { mod.__setAuthenticator(null); if (old !== undefined) process.env.GOOGLE_CLOUD_CREDENTIALS_JSON = old; }
});
