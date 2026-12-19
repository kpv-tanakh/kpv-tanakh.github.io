'use strict';
// The reader shell is small. Chapters are saved separately, only on request.
const cacheName='kpv-shell-7';
const shell=['./','style.css?v=7','catalog.js?v=6','offline.js?v=7','reader.js?v=7',
  'app.webmanifest?v=7','cover.jpg','kpv-180.png','kpv-192.png','kpv-512.png'];
const base=self.registration.scope;
const files=new Set(shell.map(path=>new URL(path,base).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll([...files].map(url=>new Request(url,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim();
  const names=await caches.keys();
  await Promise.all(names.filter(k=>k.startsWith('kpv-shell-')&&k!==cacheName).map(k=>caches.delete(k)));
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const u=new URL(req.url);
  // Tabs still running a previous reader may request the former chapter paths.
  if(u.href.startsWith(base+'text/ISA')&&/\/ISA[12]\/\d+\.json$/.test(u.pathname)){
    u.pathname=u.pathname.replace(/\/ISA[12]\//,'/ISA/');
    event.respondWith(fetch(u.href));
    return;
  }
  u.hash='';
  if(req.mode==='navigate')u.search='';
  const url=u.href===base+'index.html'?base:u.href;
  if(!files.has(url))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    const hit=await cache.match(url);
    if(hit)return hit;
    const res=await fetch(req);
    if(res.ok)await cache.put(url,res.clone());
    return res;
  })());
});
