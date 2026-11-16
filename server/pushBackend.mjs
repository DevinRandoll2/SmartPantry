import {initializeApp, cert, getApps} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {createECDH} from 'node:crypto';
import * as webpush from 'web-push';
import {pushRepository} from './pushRepository.mjs';

export function validateEndpoint(endpoint) {
  if (typeof endpoint!=='string' || endpoint.length>4096) throw Object.assign(new Error('Invalid notification endpoint.'),{status:400});
  let url; try {url=new URL(endpoint);} catch {throw Object.assign(new Error('Invalid notification endpoint.'),{status:400});}
  const host=url.hostname;
  const allowed=host==='fcm.googleapis.com' || host==='android.googleapis.com' ||
    host==='updates.push.services.mozilla.com' || host.endsWith('.push.services.mozilla.com') ||
    host.endsWith('.push.apple.com') || host.endsWith('.notify.windows.com') || host.endsWith('.wns.windows.com');
  if (url.protocol!=='https:' || url.username || url.password || (url.port && url.port!=='443') || !allowed)
    throw Object.assign(new Error('This browser notification provider is not supported.'),{status:400});
  return endpoint;
}
export function validateSubscription(input) {
  validateEndpoint(input?.endpoint);
  const keys=input?.keys;
  for (const [name,size] of [['p256dh',65],['auth',16]]) {
    if (typeof keys?.[name]!=='string' || !/^[A-Za-z0-9_-]+={0,2}$/.test(keys[name]) || Buffer.from(keys[name],'base64url').length!==size)
      throw Object.assign(new Error('Invalid notification encryption keys.'),{status:400});
  }
  if (Buffer.from(keys.p256dh,'base64url')[0]!==4) throw Object.assign(new Error('Invalid notification public key.'),{status:400});
  return {endpoint:input.endpoint, keys:{p256dh:keys.p256dh,auth:keys.auth}};
}
export function validateTimeZone(timeZone) {
  if (typeof timeZone!=='string' || timeZone.length>100) throw Object.assign(new Error('Invalid device time zone.'),{status:400});
  try {new Intl.DateTimeFormat('en-US',{timeZone}).format();} catch {throw Object.assign(new Error('Invalid device time zone.'),{status:400});}
  return timeZone;
}
let cached;
export function pushServices() {
  if (cached) return cached;
  const {FIREBASE_ADMIN_CREDENTIALS_JSON:raw,VAPID_PUBLIC_KEY:publicKey,VAPID_PRIVATE_KEY:privateKey,VAPID_SUBJECT:subject}=process.env;
  if (!raw || !publicKey || !privateKey || !subject) return null;
  const account=JSON.parse(raw);
  if (!account.project_id || !account.client_email || !account.private_key) throw new Error('Invalid server Firebase credentials.');
  const curve=createECDH('prime256v1'); curve.setPrivateKey(Buffer.from(privateKey,'base64url'));
  if (curve.getPublicKey().toString('base64url')!==publicKey) throw new Error('Notification VAPID keys do not match.');
  webpush.setVapidDetails(subject,publicKey,privateKey);
  const app=getApps().find(app=>app.name==='smartpantry-reminders') || initializeApp({credential:cert(account)},'smartpantry-reminders');
  cached={publicKey,auth:getAuth(app),repo:pushRepository(getFirestore(app)),
    send:(subscription,payload,ttl=3600)=>webpush.sendNotification(subscription,JSON.stringify(payload),{TTL:ttl,urgency:'normal',timeout:4000})};
  return cached;
}
