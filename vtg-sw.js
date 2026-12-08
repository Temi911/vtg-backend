/* Network-first pass-through service worker. No dashboard or account data is cached. */
self.addEventListener('install',function(event){self.skipWaiting();});
self.addEventListener('activate',function(event){event.waitUntil(self.clients.claim());});
self.addEventListener('fetch',function(event){
  if(event.request.method!=='GET') return;
  event.respondWith(fetch(event.request));
});