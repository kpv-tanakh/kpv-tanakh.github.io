'use strict';
// The reader shell is small. Chapters are saved separately, only on request.
const cacheName='kpv-shell-5';
const shell=['./','style.css?v=5','catalog.js?v=3','offline.js?v=4','reader.js?v=5',
  'app.webmanifest','cover.jpg','kpv-180.png','kpv-192.png','kpv-512.png'];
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
