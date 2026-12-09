import type {Destination} from '../../types';
import {readDestinationIndex,cacheDestinationIndex} from '../offline/offlineStore';

const API_BASE=import.meta.env.VITE_API_BASE_URL??'http://localhost:4000/api';

export interface SearchDestination extends Destination {
 category:string; locationName:string; aliases:string[]; source:string;
 buildingName?:string; floorName?:string; floorLevel?:number; blueprintId?:string;
 mapX?:number; mapY?:number; mapCoordinateSpace?:string; mapImageUrl?:string; mapFormat?:string; popularityScore:number;
}
export interface DestinationIndex {destinations:SearchDestination[];categories:string[];count:number;locations:Array<{id:string;name:string}>;}

export async function fetchDestinationIndex(locationId?:string,signal?:AbortSignal):Promise<DestinationIndex>{
 const query=locationId?'?locationId='+encodeURIComponent(locationId):'';
 try{const response=await fetch(API_BASE+'/search/destinations'+query,{signal});const body=await response.json();if(!response.ok)throw new Error(body.error??'Unable to load destinations from the map.');const index=body as DestinationIndex;await cacheDestinationIndex(locationId??'all',index).catch(()=>undefined);return index;}catch(error){if(signal?.aborted)throw error;const cached=await readDestinationIndex(locationId??'all');if(cached)return cached;throw error instanceof Error?error:new Error('Destinations are unavailable online and no offline copy exists.');}
}

export function normalizeSearchText(value:string){return value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function editDistance(a:string,b:string){
 const row=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){let diagonal=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const above=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,diagonal+(a[i-1]===b[j-1]?0:1));diagonal=above;}}
 return row[b.length];
}
function fieldScore(queryToken:string,field:string){
 const value=normalizeSearchText(field);if(!value)return 0;
 if(value===queryToken)return 120;if(value.startsWith(queryToken))return 96;
 if(value.split(' ').some(word=>word.startsWith(queryToken)))return 88;
 if(value.includes(queryToken))return 78;
 let best=0;for(const word of value.split(' ')){if(word.length<3||queryToken.length<3)continue;const distance=editDistance(queryToken,word);const allowance=queryToken.length>=7?2:1;if(distance<=allowance)best=Math.max(best,65-distance*12);}return best;
}
export function destinationScore(destination:SearchDestination,query:string){
 const tokens=normalizeSearchText(query).split(' ') .filter(token=>token.length>1&&!['near','nearest','closest','find','show','where','is','the','to','please','me','a','an'].includes(token));if(!tokens.length)return 0;
 const fields=[destination.name,destination.description??'',destination.category,destination.buildingName??'',destination.floorName??'',destination.floorLevel===undefined?'':String(destination.floorLevel),destination.floorLevel===undefined?'':'level '+destination.floorLevel,destination.locationName,...destination.aliases,...destination.searchableTerms];
 let total=0;for(const token of tokens){const best=Math.max(0,...fields.map(field=>fieldScore(token,field)));if(!best)return 0;total+=best;}
 const normalizedName=normalizeSearchText(destination.name),fullQuery=normalizeSearchText(query);
 if(normalizedName===fullQuery)total+=90;else if(normalizedName.includes(fullQuery))total+=35;
 return total/tokens.length;
}
export function displayCategory(category:string){
 const value=normalizeSearchText(category);
 if(/department|academic/.test(value))return 'Departments';if(/classroom|room/.test(value))return 'Classrooms';
 if(/laborator|lab/.test(value))return 'Laboratories';if(/faculty|professor/.test(value))return 'Faculty';
 if(/amenit|washroom|restroom|cafeteria/.test(value))return 'Amenities';if(/entrance|access|exit/.test(value))return 'Entrances';
 if(/parking/.test(value))return 'Parking';if(/facilit|library|vertical transport|elevator|stair|ramp/.test(value))return 'Facilities';
 return category||'Custom Categories';
}
export function rankDestinations(index:SearchDestination[],query:string,category='All places'){
 const normalizedCategory=category==='All places'?'':category;
 return index.map(destination=>({destination,score:destinationScore(destination,query)})).filter(item=>item.score>0&&(!normalizedCategory||displayCategory(item.destination.category)===normalizedCategory)).sort((a,b)=>b.score-a.score||a.destination.name.localeCompare(b.destination.name)).slice(0,10).map(item=>item.destination);
}
export function suggestDestinations(index:SearchDestination[],query:string){
 const ranked=index.map(destination=>({destination,score:destinationScore(destination,query)})).filter(item=>item.score>0).sort((a,b)=>b.score-a.score).slice(0,3).map(item=>item.destination);
 return ranked.length?ranked:[...index].sort((a,b)=>(b.popularityScore??0)-(a.popularityScore??0)||a.name.localeCompare(b.name)).slice(0,3);
}