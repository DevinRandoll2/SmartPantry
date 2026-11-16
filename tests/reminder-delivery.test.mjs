import test from 'node:test';
import assert from 'node:assert/strict';
import {dispatchReminders} from '../server/pushDispatch.mjs';
function fixture(overrides={}) {
  const state={cursor:null,devices:new Map([['a',{id:'a',uid:'house',subscription:{endpoint:'phone-a'},timeZone:'America/New_York'}],
    ['b',{id:'b',uid:'house',subscription:{endpoint:'phone-b'},timeZone:'America/New_York'}]]),
    items:[{id:'bread',product:'Bread',dateLabel:'Expiration',date:'2026-11-13',quantity:2,used:false}],sent:[]};
  const repo={getCursor:async()=>state.cursor,setCursor:async value=>{state.cursor=value;},
    listDevices:async(cursor,limit)=>[...state.devices.values()].filter(d=>!cursor || d.id>cursor).slice(0,limit).map(d=>({...d})),
    items:async()=>state.items,
    claim:async(device,day)=>{const stored=state.devices.get(device.id);if(!stored || stored.lastSentDate===day || stored.lease)return null;stored.lease='token';return 'token';},
    finish:async(device,token,day)=>{const stored=state.devices.get(device.id);if(stored?.lease===token){stored.lease=null;if(day)stored.lastSentDate=day;}},
    remove:async(id)=>{state.devices.delete(id);}};
  return {state,repo,send:async(sub,payload)=>{state.sent.push({sub,payload});},now:new Date('2026-11-09T14:00:00Z'),...overrides};
}
test('each opted-in household device receives one notice and hourly reruns do not repeat it',async()=>{
  const f=fixture();await dispatchReminders(f);await dispatchReminders(f);
  assert.equal(f.state.sent.length,2);assert.match(f.state.sent[0].payload.body,/Bread expires in 4 days/);
});
test('no morning reminder before 9 AM in the device timezone',async()=>{
  const f=fixture({now:new Date('2026-11-09T13:00:00Z')});await dispatchReminders(f);assert.equal(f.state.sent.length,0);
});
test('used, deleted and edited dates are read from the current shared inventory',async()=>{
  const f=fixture();f.state.items[0].used=true;await dispatchReminders(f);assert.equal(f.state.sent.length,0);
  f.state.items=[];await dispatchReminders(f);assert.equal(f.state.sent.length,0);
  f.state.items=[{id:'bread',product:'Bread',date:'2026-11-18',quantity:1,used:false}];await dispatchReminders(f);assert.equal(f.state.sent.length,0);
});
test('concurrent invocations claim a device once',async()=>{
  const f=fixture();await Promise.all([dispatchReminders(f),dispatchReminders(f)]);assert.equal(f.state.sent.length,2);
});
test('expired subscriptions are removed and transient failures can retry',async()=>{
  const f=fixture({send:async()=>{throw {statusCode:410};}});const result=await dispatchReminders(f);
  assert.equal(result.expired,2);assert.equal(f.state.devices.size,0);
  const retry=fixture({send:async()=>{throw {statusCode:503};}});await dispatchReminders(retry);
  retry.send=async(sub,payload)=>retry.state.sent.push({sub,payload});await dispatchReminders(retry);assert.equal(retry.state.sent.length,2);
});
test('a time-limited partial batch resumes after the last processed device',async()=>{
  let elapsed=0;const f=fixture({clock:()=>elapsed,timeBudget:10});
  f.send=async()=>{elapsed+=11;};await dispatchReminders(f);assert.equal(f.state.cursor,'a');
  elapsed=0;await dispatchReminders(f);assert.equal(f.state.devices.get('b').lastSentDate,'2026-11-09');
});
