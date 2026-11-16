import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function worker() {
  const handlers={},notices=[],opened=[];
  vm.runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),{URL,self:{addEventListener:(name,fn)=>{handlers[name]=fn;},location:{origin:'https://pantry.test'},registration:{showNotification:async(...args)=>notices.push(args)},clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}}});
  return {handlers,notices,opened};
}
test('push events display a notification without an open app',async()=>{
  const w=worker();let work;
  w.handlers.push({data:{json:()=>({title:'SmartPantry',body:'Your Bread expires in 4 days.',tag:'day'})},waitUntil:p=>{work=p;}});await work;
  assert.equal(w.notices[0][1].body,'Your Bread expires in 4 days.');
});
test('malformed push data still displays a visible fallback',async()=>{
  const w=worker();let work;
  w.handlers.push({data:{json:()=>{throw Error();}},waitUntil:p=>{work=p;}});await work;assert.equal(w.notices.length,1);
});
test('notification click opens the pantry, never a URL from a payload',async()=>{
  const w=worker();let work;
  w.handlers.notificationclick({notification:{close:()=>{},data:{url:'https://evil.test'}},waitUntil:p=>{work=p;}});await work;
  assert.deepEqual(w.opened,['/']);
});
