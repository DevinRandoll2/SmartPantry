import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarDaysUntil,localClock,dueReminders,reminderText,makePushNotice,nativeReminderPlan} from '../shared/reminderPlan.mjs';
const item=(date,extra={})=>({id:'bread',product:'Bread',date,dateLabel:'Expiration',quantity:1,used:false,...extra});
test('calendar dates stay four days apart across DST and reject impossible dates',()=>{
  assert.equal(calendarDaysUntil('2026-11-03','2026-10-30'),4);
  assert.equal(calendarDaysUntil('2026-03-10','2026-03-06'),4);
  assert.equal(calendarDaysUntil('2027-01-02','2026-12-29'),4);
  assert.equal(calendarDaysUntil('2026-02-30','2026-02-26'),null);
  assert.equal(calendarDaysUntil('2028-02-29','2028-02-25'),4);
});
test('device timezone determines the date and hour, not the server timezone',()=>{
  assert.deepEqual(localClock(new Date('2026-11-09T02:00:00Z'),'America/New_York'),{date:'2026-11-08',hour:21});
  assert.deepEqual(localClock(new Date('2026-11-09T02:00:00Z'),'Asia/Tokyo'),{date:'2026-11-09',hour:11});
});
test('only active items due in four days, tomorrow or today generate notices',()=>{
  const items=[item('2026-11-13'),item('2026-11-10',{id:'tomorrow'}),item('2026-11-09',{id:'today'}),
    item('2026-11-12',{id:'three'}),item('2026-11-08',{id:'expired'}),item('2026-11-13',{id:'used',used:true}),
    item('2026-11-13',{id:'empty',quantity:0}),item('not-a-date',{id:'invalid'})];
  assert.deepEqual(dueReminders(items,'2026-11-09').map(x=>x.item.id),['today','tomorrow','bread']);
});
test('friendly text preserves best-by and sell-by meaning',()=>{
  assert.equal(reminderText(item('2026-11-13'),4),'Your Bread expires in 4 days. Use it soon!');
  assert.match(reminderText(item('2026-11-13',{dateLabel:'Best By'}),4),/best-by date in 4 days/);
  assert.doesNotMatch(reminderText(item('2026-11-13',{dateLabel:'Sell By'}),4),/expires/);
  assert.match(reminderText(item('2026-11-13'),0),/expires today/);
  assert.match(reminderText(item('2026-11-13'),1),/expires tomorrow/);
});
test('several due groceries are grouped into one bounded notification',()=>{
  const notice=makePushNotice(dueReminders(Array.from({length:8},(_,n)=>item('2026-11-13',{id:String(n),product:`Bread ${n}`})),'2026-11-09'),'2026-11-09');
  assert.match(notice.body,/Plus 5 more/);assert.equal(notice.tag,'smartpantry-2026-11-09');
  assert.equal(makePushNotice([],'2026-11-09'),null);
});
test('native plan schedules future reminders, excludes used items and caps nearest events',()=>{
  const notices=nativeReminderPlan([item('2026-11-13'),item('2026-11-13',{id:'used',used:true})],new Date('2026-11-08T00:00:00'));
  assert.equal(notices.length,3);
  assert.equal(notices[0].schedule.at.getDate(),9);assert.equal(notices[0].schedule.at.getHours(),9);
  assert.equal(new Set(notices.map(n=>n.id)).size,3);
  const many=nativeReminderPlan(Array.from({length:50},(_,n)=>item('2026-11-13',{id:`item${n}`})),new Date('2026-11-08T00:00:00'));
  assert.equal(many.length,60);assert.ok(many.every(n=>n.id>0 && n.id<2147483647));
});
