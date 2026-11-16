import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/services/webPush.js',import.meta.url),'utf8').replace("import {getFirebaseClient} from './firestoreInventory';","const getFirebaseClient=async()=>globalThis.__pushClient;");
const lib=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
function setup() {
  const events=[];
  const sub={endpoint:'https://fcm.googleapis.com/fcm/send/test',toJSON:()=>({endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{}}),unsubscribe:async()=>{events.push('unsubscribe');return true;}};
  const registration={pushManager:{subscribe:()=>{events.push('subscribe');return Promise.resolve(sub);},getSubscription:async()=>sub},getNotifications:async()=>[]};
  Object.defineProperty(globalThis,'navigator',{value:{userAgent:'Chrome',platform:'Linux',maxTouchPoints:0,serviceWorker:{getRegistration:async()=>registration,register:async()=>registration,ready:Promise.resolve(registration)}},configurable:true});
  globalThis.window={isSecureContext:true,navigator:globalThis.navigator,matchMedia:()=>({matches:false}),PushManager:function(){},Notification:function(){}};
  globalThis.Notification={permission:'granted'};
  globalThis.localStorage={setItem:()=>{},removeItem:()=>{}};
  globalThis.__pushClient={auth:{currentUser:{uid:'owner',getIdToken:async()=>{events.push('token');return 'token';}}}};
  globalThis.fetch=async(url,options)=>{events.push(options?.body ? JSON.parse(options.body).action : 'config');return new Response(JSON.stringify({enabled:true,configured:true,publicKey:'AA',timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone}),{headers:{'content-type':'application/json'}});};
  return {events,sub,registration,ready:{ready:true,registration,subscription:null,publicKey:'AA',uid:'owner'}};
}
test('subscription request starts synchronously from a click before token/network requests',async()=>{
  const f=setup();const promise=lib.enableWebReminders(f.ready);assert.deepEqual(f.events,['subscribe']);
  const result=await promise;assert.equal(result.enabled,true);assert.deepEqual(f.events,['subscribe','token','register']);
});
test('switching accounts while enabling unsubscribes instead of registering to the wrong account',async()=>{
  const f=setup();globalThis.__pushClient.auth.currentUser.uid='other';
  await assert.rejects(()=>lib.enableWebReminders(f.ready),/Sign in/);assert.ok(f.events.includes('unsubscribe'));assert.ok(!f.events.includes('register'));
});
test('turn off unsubscribes locally even when server authentication has expired',async()=>{
  const f=setup();globalThis.__pushClient.auth.currentUser=null;await lib.disableWebReminders();assert.deepEqual(f.events,['unsubscribe']);
});
test('a subscription not registered to the signed-in account is discarded before reuse',async()=>{
  const f=setup();globalThis.fetch=async(url,options)=>new Response(JSON.stringify(options?.method==='POST'?{enabled:false}:{configured:true,publicKey:'AA'}),{headers:{'content-type':'application/json'}});
  const result=await lib.prepareWebReminders('owner');assert.equal(result.enabled,false);assert.equal(result.subscription,null);assert.ok(f.events.includes('unsubscribe'));
});
test('iPhone browser tabs are shown Home Screen instructions',()=>{
  setup();navigator.userAgent='iPhone';assert.equal(lib.browserPushSupport().supported,false);assert.match(lib.browserPushSupport().message,/Add to Home Screen/);
});
test('a subscription created with an old VAPID key is disconnected before reuse',async()=>{
  const f=setup();
  f.sub.options={applicationServerKey:Uint8Array.from([4,5,6]).buffer};
  globalThis.fetch=async(url,options)=>{
    const action=options?.body ? JSON.parse(options.body).action : 'config';
    f.events.push(action);
    return new Response(JSON.stringify(action==='config'?{configured:true,publicKey:'AQID'}:{enabled:false}),{headers:{'content-type':'application/json'}});
  };
  const result=await lib.prepareWebReminders('owner');
  assert.equal(result.subscription,null);
  assert.equal(result.refreshedKey,true);
  assert.ok(f.events.includes('unregister'));
  assert.ok(f.events.includes('unsubscribe'));
});
