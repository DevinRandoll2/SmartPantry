import {localClock,dueReminders,makePushNotice,REMINDER_HOUR} from '../shared/reminderPlan.mjs';
export async function dispatchReminders({repo,send,now=new Date(),timeBudget=22000,clock=()=>Date.now()}) {
  const started=clock(), totals={checked:0,sent:0,expired:0,failed:0};
  let cursor=await repo.getCursor();
  const itemsByUser=new Map();
  while (clock()-started<timeBudget) {
    const devices=await repo.listDevices(cursor,10);
    if (!devices.length) {cursor=null;break;}
    let completedBatch=true;
    for (const device of devices) {
      if (clock()-started>=timeBudget) {completedBatch=false;break;}
      totals.checked++;
      let lease;
      try {
        const local=localClock(now,device.timeZone);
        if (local.hour>=REMINDER_HOUR && device.lastSentDate!==local.date) {
          if (!itemsByUser.has(device.uid)) itemsByUser.set(device.uid,await repo.items(device.uid));
          const due=dueReminders(itemsByUser.get(device.uid),local.date);
          const payload=makePushNotice(due,local.date);
          if (payload) {
            lease=await repo.claim(device,local.date,now.getTime());
            if (lease) {
              await send(device.subscription,payload);
              await repo.finish(device,lease,local.date); totals.sent++;
            }
          }
        }
      } catch(error) {
        if ([404,410].includes(error.statusCode)) {await repo.remove(device.id,device.uid);totals.expired++;}
        else {if (lease) await repo.finish(device,lease,null);totals.failed++;}
      }
      cursor=device.id;
    }
    if (!completedBatch) break;
    if (devices.length<10) {cursor=null;break;}
  }
  // Resume large sets on the next invocation rather than always starting at phone one.
  await repo.setCursor(cursor);
  return totals;
}
