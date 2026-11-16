/** Native scheduled reminders. Browser/PWA push is handled by webPush.js. */
import {nativeReminderPlan} from "../../shared/reminderPlan.mjs";
let syncQueue=Promise.resolve();
export async function isNativeApp() {
  try { const {Capacitor}=await import('@capacitor/core'); return Capacitor.isNativePlatform(); }
  catch { return false; }
}
export async function enableDeviceNotifications() {
  if (!await isNativeApp()) return {enabled:false,message:'Use the browser notification controls to enable background reminders.'};
  try {
    const {LocalNotifications}=await import('@capacitor/local-notifications');
    let permission=await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') permission=await LocalNotifications.requestPermissions();
    if (permission.display !== 'granted') return {enabled:false,message:'Notification permission was not granted. Enable it in phone settings to receive reminders.'};
    return {enabled:true,message:'Phone reminders enabled. SmartPantry will schedule reminders for saved, un-used items.'};
  } catch(error) {return {enabled:false,message:`Unable to enable local reminders: ${error.message}`};}
}
async function doSync(inventory) {
  if (!await isNativeApp()) return {count:0,enabled:false};
  const {LocalNotifications}=await import('@capacitor/local-notifications');
  const permission=await LocalNotifications.checkPermissions();
  if(permission.display!=='granted') return {count:0,enabled:false};
  const pending=await LocalNotifications.getPending();
  const ours=(pending.notifications||[]).filter(x=>x.extra?.smartpantry===true || x.extra?.smartpantryTest===true).map(x=>({id:x.id}));
  if(ours.length) await LocalNotifications.cancel({notifications:ours});
  const notifications=nativeReminderPlan(inventory);
  if(notifications.length) await LocalNotifications.schedule({notifications});
  return {count:notifications.length,enabled:true};
}
export function syncDeviceReminders(inventory) {
  // Avoid concurrent cancel/schedule races when items are edited or deleted rapidly.
  syncQueue=syncQueue.catch(()=>{}).then(()=>doSync(inventory));
  return syncQueue;
}

export async function sendTestReminder() {
  if (!await isNativeApp()) return 'This test is only available inside the Android/iOS app.';
  const {LocalNotifications}=await import('@capacitor/local-notifications');
  const permission=await LocalNotifications.checkPermissions();
  if(permission.display!=='granted') return 'Enable notification permission first.';
  await LocalNotifications.schedule({notifications:[{
    id:900000003,title:'SmartPantry reminder test',
    body:'Example: Your bread expires in 4 days. Use it soon!',
    schedule:{at:new Date(Date.now()+15000)},
    extra:{smartpantryTest:true}
  }]});
  return 'A test phone reminder was scheduled for roughly 15 seconds from now. Delivery timing depends on your phone settings.';
}
export async function disableDeviceReminders() {
  await syncDeviceReminders([]);
  return 'Scheduled grocery notifications canceled. In-app expiration warnings remain on.';
}
