import type {DestinationIndex} from '../search/destinationSearch';
import type {NavigationGraph} from '../navigation/types';

const DB_NAME='navigate-offline-v1';
const DB_VERSION=1;
const MAPS='maps';
const REPORTS='reports';
export interface OfflineStatus {online:boolean;pendingReports:number;}
export interface QueuedReport {id:string;apiUrl:string;entries:Array<{name:string;value:string|Blob}>;createdAt:string;}
function openDb():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const request=indexedDB.open(DB_NAME,DB_VERSION);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(MAPS))db.createObjectStore(MAPS);if(!db.objectStoreNames.contains(REPORTS))db.createObjectStore(REPORTS,{keyPath:'id'});};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
async function store<T>(name:string,mode:IDBTransactionMode,run:(objectStore:IDBObjectStore)=>IDBRequest<T>):Promise<T>{const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(name,mode),request=run(tx.objectStore(name));request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);tx.oncomplete=()=>db.close();tx.onerror=()=>reject(tx.error);});}
export async function cacheOfflineMap(locationId:string,graph:NavigationGraph,index:DestinationIndex){await store(MAPS,'readwrite',s=>s.put({graph,index,cachedAt:new Date().toISOString()},locationId));}
export async function readOfflineMap(locationId:string):Promise<{graph:NavigationGraph;index:DestinationIndex;cachedAt:string}|null>{return (await store<any>(MAPS,'readonly',s=>s.get(locationId)))??null;}
export async function cacheDestinationIndex(key:string,index:DestinationIndex){await store(MAPS,'readwrite',s=>s.put({index,cachedAt:new Date().toISOString()},'search:'+key));}
export async function readDestinationIndex(key:string):Promise<DestinationIndex|null>{const value=await store<any>(MAPS,'readonly',s=>s.get('search:'+key));return value?.index??null;}
export async function queueIssueReport(apiUrl:string,form:FormData):Promise<void>{const entries:Array<{name:string;value:string|Blob}>=[];form.forEach((value,name)=>entries.push({name,value}));const item:QueuedReport={id:crypto.randomUUID(),apiUrl,entries,createdAt:new Date().toISOString()};await store(REPORTS,'readwrite',s=>s.add(item));}
export async function pendingReportCount():Promise<number>{return store<number>(REPORTS,'readonly',s=>s.count());}
export async function flushQueuedReports():Promise<number>{if(!navigator.onLine)return 0;const db=await openDb();const items=await new Promise<QueuedReport[]>((resolve,reject)=>{const req=db.transaction(REPORTS,'readonly').objectStore(REPORTS).getAll();req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});db.close();let sent=0;for(const item of items){const body=new FormData();item.entries.forEach(entry=>body.append(entry.name,entry.value));try{const response=await fetch(item.apiUrl,{method:'POST',body});if(response.ok){await store(REPORTS,'readwrite',s=>s.delete(item.id));sent++;}}catch{/* Retain for the next online event. */}}return sent;}
export async function downloadMapAssets(index:DestinationIndex):Promise<{cached:number;failed:number}>{const urls=[...new Set(index.destinations.map(d=>d.mapImageUrl).filter((x):x is string=>Boolean(x)))];let cached=0,failed=0;for(const url of urls){try{const response=await fetch(url,{cache:'reload'});if(!response.ok)throw new Error('Fetch failed');const cache=await caches.open('navigate-floorplans-v1');await cache.put(url,response);cached++;}catch{failed++;}}return {cached,failed};}
