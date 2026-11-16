import {pushServices,validateEndpoint,validateSubscription,validateTimeZone} from './pushBackend.mjs';
import {deviceId} from './pushRepository.mjs';
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export function createPushHandler(services=pushServices, now=()=>Date.now()) {
  return async request => {
    if (request.method==='GET') {
      try {const service=services(); return json(200,{configured:Boolean(service),publicKey:service?.publicKey || null});}
      catch {console.error('Reminder configuration is invalid. Check the Firebase server credential and VAPID environment variables.');return json(200,{configured:false,publicKey:null});}
    }
    if (request.method!=='POST') return json(405,{error:'Use POST for notification settings.'});
    const token=request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/)?.[1];
    if (!token || token.length>8192) return json(401,{error:'Sign in to enable notifications.'});
    try {
      const text=await request.text();
      if (text.length>12000) return json(413,{error:'Notification request is too large.'});
      let body; try {body=JSON.parse(text);} catch {return json(400,{error:'Invalid JSON.'});}
      if (!body || !['register','status','unregister','test'].includes(body.action)) return json(400,{error:'Unknown notification action.'});
      const service=services();
      if (!service) return json(503,{error:'Phone notifications need one-time setup by the app owner.'});
      let uid;
      try {uid=(await service.auth.verifyIdToken(token,true)).uid;} catch {return json(401,{error:'Sign in again to update notifications.'});}
      if (!uid) return json(401,{error:'Sign in again to update notifications.'});
      if (body.action==='register') {
        const subscription=validateSubscription(body.subscription), timeZone=validateTimeZone(body.timeZone);
        await service.repo.register(uid,subscription,timeZone,now());
        return json(200,{enabled:true});
      }
      const endpoint=validateEndpoint(body.endpoint), id=deviceId(endpoint);
      const device=await service.repo.getDevice(id);
      const owned=device?.uid===uid;
      if (body.action==='status') return json(200,{enabled:owned,timeZone:owned ? device.timeZone : null});
      if (body.action==='unregister') {await service.repo.remove(id,uid);return json(200,{enabled:false});}
      if (!owned) return json(404,{error:'Enable reminders on this device first.'});
      if (!await service.repo.claimTest(id,uid,now())) return json(429,{error:'Wait one minute before sending another test.'});
      try {
        await service.send(device.subscription,{title:'SmartPantry test notification',body:'Example: Your bread expires in 4 days. Use it soon!',tag:'smartpantry-test',url:'/'},60);
      } catch (error) {
        if ([404,410].includes(error.statusCode)) {await service.repo.remove(id,uid);return json(410,{error:'This notification subscription expired. Turn reminders off, then enable them again.'});}
        console.error('Notification test delivery failed:',error.statusCode || 'network error');
        return json(502,{error:'The notification service could not accept the test. Try again shortly.'});
      }
      return json(200,{sent:true});
    } catch(error) {
      if (error.status) return json(error.status,{error:error.message});
      console.error('Reminder request failed:',error.code || error.name || 'server error');
      return json(500,{error:'Unable to update phone notifications. Check the app server configuration.'});
    }
  };
}
