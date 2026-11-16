/* Offline app shell for installed browser PWA. First-time OCR/model files require internet. */
const CACHE='smartpantry-shell-v6';
self.addEventListener('install', event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(['/','/manifest.webmanifest'])));
  self.skipWaiting();
});
self.addEventListener('activate', event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('smartpantry-shell-')&&key!==CACHE).map(key=>caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener('fetch', event=>{
  const request=event.request;
  if(request.method!=='GET' || new URL(request.url).origin!==self.location.origin || new URL(request.url).pathname.startsWith('/.netlify/')) return;
  if(request.mode==='navigate') {
    event.respondWith(fetch(request).then(response=>{
      const copy=response.clone();caches.open(CACHE).then(c=>c.put(request,copy));return response;
    }).catch(()=>caches.match(request).then(x=>x||caches.match('/'))));
  } else {
    event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
      if(response.ok && request.url.includes('/assets/')) {
        const copy=response.clone();caches.open(CACHE).then(c=>c.put(request,copy));
      }
      return response;
    })));
  }
});

// Every push displays a visible notification, including while the app is closed.
self.addEventListener('push', event => {
  let payload={};
  try {payload=event.data ? event.data.json() : {};} catch { /* Show a safe fallback. */ }
  if (!payload || typeof payload!=='object') payload={};
  event.waitUntil(self.registration.showNotification(
    typeof payload.title==='string' ? payload.title.slice(0,120) : 'SmartPantry reminder',
    {body:typeof payload.body==='string' ? payload.body.slice(0,1500) : 'Open SmartPantry to review your saved grocery dates.',
      icon:'/icons/app-192.png',badge:'/icons/logo-64.png',
      tag:typeof payload.tag==='string' ? payload.tag.slice(0,120) : 'smartpantry-reminder',
      data:{url:'/'}}
  ));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const target=windows.find(client=>new URL(client.url).origin===self.location.origin);
    if(target) {await target.focus();return;}
    await self.clients.openWindow('/');
  })());
});
