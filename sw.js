/* Cache only the static app shell. Never cache Google API, OAuth or personal records. */
const SCOPE = self.registration.scope;
const PREFIX = 'our-wedding-pwa:' + SCOPE + ':';
const CACHE = PREFIX + 'v7.0.0';
const FILES = ['./','./index.html','./config.js','./auth.js','./app.js','./install.js','./manifest.webmanifest','./privacy.html','./icons/icon-180.png','./icons/icon-192.png','./icons/icon-512.png'];
const allowed = new Set(FILES.map(p => new URL(p,SCOPE).href));
self.addEventListener('install',event => event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(FILES.map(p=>new Request(new URL(p,SCOPE),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for (const key of await caches.keys()) if (key.startsWith(PREFIX)&&key!==CACHE) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||req.headers.has('Authorization'))return;
  const u=new URL(req.url);u.search='';u.hash='';
  // Query parameters may carry sensitive information; do not cache those requests.
  if(req.url!==u.href||!allowed.has(u.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    try {
      const res=await fetch(req,{cache:'no-cache'});
      if(res.ok&&res.type==='basic')await cache.put(req,res.clone());
      return res;
    }catch(_){return (await cache.match(req)) || Response.error();}
  })());
});
