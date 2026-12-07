import test from 'node:test';
import assert from 'node:assert/strict';
import {createECDH,randomBytes} from 'node:crypto';
import {createPushHandler} from '../server/pushApi.mjs';
import {validateSubscription,validateEndpoint} from '../server/pushBackend.mjs';
const curve=createECDH('prime256v1');curve.generateKeys();
const sub={endpoint:'https://fcm.googleapis.com/fcm/send/example',keys:{p256dh:curve.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
function request(body,token='valid') {return new Request('https://app.test/.netlify/functions/push-reminders',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body)});}
function fixture() {
  const log=[], service={publicKey:'PUBLIC',auth:{verifyIdToken:async token=>{if(token!=='valid')throw Error();return{uid:'owner'};}},
    repo:{register:async(...args)=>log.push(['register',...args]),getDevice:async()=>({uid:'owner',subscription:sub,timeZone:'UTC'}),
      remove:async(id,uid)=>log.push(['remove',uid]),items:async()=>[],claimTest:async()=>true},send:async(...args)=>log.push(['send',...args])};
  return {service,log,handle:createPushHandler(()=>service)};
}
test('requests require a verified Firebase token',async()=>{
  const f=fixture();assert.equal((await f.handle(request({action:'register'},null))).status,401);
  assert.equal((await f.handle(request({action:'register'},'invalid'))).status,401);assert.equal(f.log.length,0);
});
test('a valid subscription is registered for the verified user, ignoring a supplied uid',async()=>{
  const f=fixture();const result=await f.handle(request({action:'register',uid:'someone-else',subscription:sub,timeZone:'America/New_York'}));
  assert.equal(result.status,200);assert.equal(f.log[0][1],'owner');
});
test('private hosts and spoofed provider hosts cannot be used as push endpoints',()=>{
  for(const endpoint of ['http://127.0.0.1/','https://localhost/','https://fcm.googleapis.com.evil.test/','https://fcm.googleapis.com:8443/','https://user:pass@fcm.googleapis.com/']) assert.throws(()=>validateEndpoint(endpoint));
  assert.deepEqual(validateSubscription(sub),sub);
  assert.throws(()=>validateSubscription({...sub,keys:{auth:'short',p256dh:sub.keys.p256dh}}));
});
test('invalid timezone is rejected before registration',async()=>{
  const f=fixture();assert.equal((await f.handle(request({action:'register',subscription:sub,timeZone:'not-real'}))).status,400);assert.equal(f.log.length,0);
});
test('one account cannot send a test to another account device',async()=>{
  const f=fixture();f.service.repo.getDevice=async()=>({uid:'other',subscription:sub});
  assert.equal((await f.handle(request({action:'test',endpoint:sub.endpoint}))).status,404);assert.equal(f.log.length,0);
});
test('test notification ignores caller text and requests are throttled', async () => {  const f=fixture();assert.equal((await f.handle(request({action:'test',endpoint:sub.endpoint,body:'untrusted message'}))).status,200);
assert.match(f.log[0][2].body,/pantry is empty/i);
assert.doesNotMatch(f.log[0][2].body,/bread expires/i);  f.service.repo.claimTest=async()=>false;assert.equal((await f.handle(request({action:'test',endpoint:sub.endpoint}))).status,429);
});
test('configuration never returns private credentials',async()=>{
  const f=fixture();assert.deepEqual(await (await f.handle(new Request('https://app.test'))).json(),{configured:true,publicKey:'PUBLIC'});
  const missing=createPushHandler(()=>null);assert.deepEqual(await(await missing(new Request('https://app.test'))).json(),{configured:false,publicKey:null});
});
test('test notification uses active inventory', async () => {
  const f = fixture();

  f.service.repo.items = async () => [
    { product: 'Milk', quantity: 1, used: false },
    { product: 'Bread', quantity: 1, used: true }
  ];

  const response = await f.handle(
    request({
      action: 'test',
      endpoint: sub.endpoint
    })
  );

  assert.equal(response.status, 200);
  assert.equal((await response.json()).activeCount, 1);
  assert.match(f.log[0][2].body, /1 active grocery/);
  assert.doesNotMatch(
    f.log[0][2].body,
    /bread expires/i
  );
});