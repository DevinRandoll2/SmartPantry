import {getFirebaseClient} from './firestoreInventory';
const API='/.netlify/functions/push-reminders';
const OWNER='smartpantry_push_account';
function remember(uid) {try {if(uid)localStorage.setItem(OWNER,uid);else localStorage.removeItem(OWNER);} catch { /* Server ownership remains authoritative. */ }}
async function timedFetch(url,options={}) {
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),15000);
  try {return await fetch(url,{...options,signal:controller.signal});} finally {clearTimeout(timer);}
}
async function readResponse(response) {
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Phone notifications are unavailable here. Open the deployed SmartPantry app or use Netlify Dev.');
  const data=await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not update notifications.');
  return data;
}
async function api(action,data={},expectedUid) {
  const {auth}=await getFirebaseClient(), user=auth.currentUser;
  if (!user || (expectedUid && user.uid!==expectedUid)) throw new Error('Sign in to your pantry again before enabling reminders.');
  const token=await user.getIdToken();
  return readResponse(await timedFetch(API,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({action,...data})}));
}
function deviceDetails() {
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  const android=/Android/i.test(navigator.userAgent);
  const installed=window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone===true;
  return {ios,android,installed,platform:ios?'iPhone / iPad':android?'Android':'Browser'};
}
export function browserPushSupport() {
  const device=deviceDetails();
  const secure=window.isSecureContext===true;
  const hasApis='serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const permission=hasApis ? Notification.permission : 'unsupported';
  const base={...device,secure,hasApis,permission};
  if (device.ios && !device.installed) return {...base,supported:false,installRequired:true,message:'On iPhone, open this site in Safari, choose Share → Add to Home Screen, then open SmartPantry from its icon to enable notifications.'};
  if (!secure) return {...base,supported:false,message:'Open SmartPantry using its secure HTTPS website to enable notifications.'};
  if (!hasApis) return {...base,supported:false,message:'This browser does not support phone notifications. On iPhone, use iOS 16.4 or later and add SmartPantry to the Home Screen.'};
  return {...base,supported:true};
}
function applicationKey(value) {
  const normalized=value.replace(/-/g,'+').replace(/_/g,'/');
  return Uint8Array.from(atob(normalized+'='.repeat((4-normalized.length%4)%4)),c=>c.charCodeAt(0));
}
function subscriptionUsesKey(subscription,publicKey) {
  const actual=subscription?.options?.applicationServerKey;
  if (!actual || !publicKey) return true; // Older browsers may not expose the key.
  const expected=applicationKey(publicKey), current=new Uint8Array(actual);
  if (expected.length!==current.length) return false;
  return expected.every((byte,index)=>byte===current[index]);
}
export async function prepareWebReminders(uid) {
  const support=browserPushSupport();
  if (!support.supported) return {...support,serverConfigured:null,serviceWorkerReady:false,enabled:false};
  if (!uid) return {...support,serverConfigured:null,serviceWorkerReady:false,enabled:false,message:'Sign in to enable reminders for your saved pantry.'};
  const config=await readResponse(await timedFetch(API));
  if (!config.configured) return {...support,serverConfigured:false,serviceWorkerReady:false,enabled:false,message:'Phone notifications need one-time setup by the app owner. You can still review upcoming dates here.'};
  await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
  let timer;
  const registration=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Notification setup took too long. Reload the app and try again.')),15000);})]).finally(()=>clearTimeout(timer));
  let subscription=await registration.pushManager.getSubscription();
  let enabled=false, refreshedKey=false;
  const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone;

  // A VAPID key rotation invalidates the old browser subscription. Detect it and
  // safely re-enroll from the next user tap instead of repeatedly failing sends.
  if (subscription && !subscriptionUsesKey(subscription,config.publicKey)) {
    try {await api('unregister',{endpoint:subscription.endpoint},uid);} catch { /* The server may already have removed it. */ }
    await subscription.unsubscribe().catch(()=>{});
    subscription=null;refreshedKey=true;remember(null);
  }
  if (subscription) {
    const status=await api('status',{endpoint:subscription.endpoint},uid);
    enabled=status.enabled===true && Notification.permission==='granted';
    if (!enabled) {await subscription.unsubscribe();subscription=null;remember(null);}
    else {
      if (status.timeZone!==timeZone) await api('register',{subscription:subscription.toJSON(),timeZone},uid);
      remember(uid);
    }
  }
  const blocked=Notification.permission==='denied';
  return {...support,serverConfigured:true,serviceWorkerReady:true,ready:true,registration,subscription,publicKey:config.publicKey,uid,enabled,blocked,
    permission:Notification.permission,refreshedKey,
    message:blocked ? 'Notifications are blocked for this app. Allow them in your phone or browser notification settings, then reload.' :
      refreshedKey ? 'Notification security keys were refreshed. Tap Enable reminders once to reconnect this phone.' : ''};
}
export async function enableWebReminders(setup) {
  if (!setup?.ready) throw new Error('Wait for notification setup to finish, then try again.');
  // Invoke subscribe directly in the tap handler, before awaiting any network work (required by iPhone/iPad web push).
  const subscriptionPromise=setup.subscription ? Promise.resolve(setup.subscription) : setup.registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:applicationKey(setup.publicKey)});
  let subscription;
  try {
    subscription=await subscriptionPromise;
    await api('register',{subscription:subscription.toJSON(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone},setup.uid);
    const {auth}=await getFirebaseClient();
    if(auth.currentUser?.uid!==setup.uid) throw new Error('The signed-in account changed. Enable reminders again for the current account.');
    remember(setup.uid);
    return {...setup,subscription,enabled:true,blocked:false,permission:Notification.permission,message:''};
  } catch(error) {
    if (subscription && !setup.subscription) await subscription.unsubscribe().catch(()=>{});
    if (Notification.permission==='denied') throw new Error('Notifications were not allowed. Enable them in your phone or browser settings and try again.');
    throw error;
  }
}
export async function disableWebReminders() {
  if (!('serviceWorker' in navigator)) {remember(null);return;}
  const registration=await navigator.serviceWorker.getRegistration('/');
  const subscription=await registration?.pushManager?.getSubscription();
  if (!subscription) {remember(null);return;}
  let removed=false;
  try {await api('unregister',{endpoint:subscription.endpoint});removed=true;} catch { /* An expired subscription is also removed by the next sender run. */ }
  try {await subscription.unsubscribe();removed=true;} catch { /* A successful server removal already stops future sends. */ }
  if (!removed) throw new Error('Could not stop notifications. Check your connection and try again.');
  remember(null);
  try {
    const displayed=await registration.getNotifications();
    displayed.forEach(notification=>notification.close());
  } catch { /* Future deliveries are already disabled. */ }
}
export async function testWebReminder(setup) {
  if (!setup?.enabled || !setup.subscription) {
    throw new Error('Enable reminders on this device first.');
  }

  const response = await api(
    'test',
    { endpoint: setup.subscription.endpoint },
    setup.uid
  );

  const count = Number(response.activeCount);

  if (count === 0) {
    return 'Test sent! Your pantry is empty. Scan or add a grocery to start receiving expiration reminders.';
  }

  if (Number.isFinite(count) && count > 0) {
    return `Test sent! You have ${count} active ${
      count === 1 ? 'grocery' : 'groceries'
    } saved. SmartPantry will remind you when an item needs attention.`;
  }

  return 'Test sent! Check your phone notifications.';
}