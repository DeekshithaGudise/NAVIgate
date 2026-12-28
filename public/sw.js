const VERSION='navigate-shell-v1';
const SHELL=[ '/', '/index.html', '/offline.html', '/manifest.webmanifest', '/icons/navigate-icon.svg' ];
const FLOORPLANS='navigate-floorplans-v1';
const RUNTIME='navigate-runtime-v1';
const DB='navigate-offline-v1';
const REPORTS='reports';
const FLUSH_LOCK_ID='__navigate_issue_report_flush_lock__';
const FLUSH_LOCK_TTL=5*60*1000;
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(VERSION);await cache.addAll(SHELL);await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(key=>key.startsWith('navigate-')&&![VERSION,FLOORPLANS,RUNTIME].includes(key)).map(key=>caches.delete(key)));await self.clients.claim();})()));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});
async function openDb(){return new Promise((resolve,reject)=>{const request=indexedDB.open(DB,1);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
async function acquireFlushLock(owner){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(REPORTS,'readwrite'),s=tx.objectStore(REPORTS),request=s.get(FLUSH_LOCK_ID);let acquired=false;request.onsuccess=()=>{const lock=request.result;if(!lock||lock.expiresAt<=Date.now()||lock.owner===owner){s.put({id:FLUSH_LOCK_ID,owner,expiresAt:Date.now()+FLUSH_LOCK_TTL});acquired=true;}};request.onerror=()=>reject(request.error);tx.oncomplete=()=>{db.close();resolve(acquired);};tx.onerror=()=>{db.close();reject(tx.error);};});}
async function releaseFlushLock(owner){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(REPORTS,'readwrite'),s=tx.objectStore(REPORTS),request=s.get(FLUSH_LOCK_ID);request.onsuccess=()=>{if(request.result?.owner===owner)s.delete(FLUSH_LOCK_ID);};request.onerror=()=>reject(request.error);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};});}
async function allReports(){const db=await openDb();return new Promise((resolve,reject)=>{const req=db.transaction(REPORTS,'readonly').objectStore(REPORTS).getAll();req.onsuccess=()=>{db.close();resolve(req.result.filter(report=>report.id!==FLUSH_LOCK_ID));};req.onerror=()=>{db.close();reject(req.error);};});}
async function deleteReport(id){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(REPORTS,'readwrite');tx.objectStore(REPORTS).delete(id);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};});}
async function syncReports(){const owner=crypto.randomUUID();if(!await acquireFlushLock(owner))return;try{const reports=await allReports();for(const report of reports){if(!await acquireFlushLock(owner))break;const body=new FormData();for(const entry of report.entries)body.append(entry.name,entry.value);try{const response=await fetch(report.apiUrl,{method:'POST',body,headers:{'Idempotency-Key':report.id}});if(response.ok)await deleteReport(report.id);}catch{/* Background sync retries later. */}}}finally{await releaseFlushLock(owner).catch(()=>undefined);}}
self.addEventListener('sync',event=>{if(event.tag==='navigate-issue-reports')event.waitUntil(syncReports());});
self.addEventListener('fetch',event=>{const request=event.request;if(request.method!=='GET')return;const url=new URL(request.url);if(url.origin!==self.location.origin)return;
 if(request.mode==='navigate'){event.respondWith((async()=>{try{return await fetch(request);}catch{return (await caches.match(request))||(await caches.match('/'))||(await caches.match('/offline.html'));}})());return;}
 if(url.pathname.startsWith('/uploads/')){event.respondWith((async()=>{const cache=await caches.open(FLOORPLANS);const cached=await cache.match(request);if(cached)return cached;try{const response=await fetch(request);if(response.ok)cache.put(request,response.clone());return response;}catch{return new Response('Floorplan is not available offline.',{status:503,headers:{'Content-Type':'text/plain'}});}})());return;}
 if(url.pathname.startsWith('/assets/')){event.respondWith((async()=>{const cache=await caches.open(VERSION);const cached=await cache.match(request);if(cached)return cached;const response=await fetch(request);if(response.ok)cache.put(request,response.clone());return response;})());}
});
