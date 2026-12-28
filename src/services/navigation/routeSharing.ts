import type {AccessibilityOptions} from './types';
export interface PublicRouteLink {organizationId:string;locationId:string;buildingId?:string;startNodeId:string;endDestinationId:string;floorId?:string;preferences:AccessibilityOptions;}
const safeId=(value:string)=>/^[a-zA-Z0-9_-]{1,128}$/.test(value);
export function createPublicRouteUrl(input:PublicRouteLink,baseUrl=window.location.origin):string {
 if(!safeId(input.organizationId)||!safeId(input.locationId)||!safeId(input.startNodeId)||!safeId(input.endDestinationId)||(input.buildingId&&!safeId(input.buildingId))||(input.floorId&&!safeId(input.floorId)))throw new Error('This route contains an invalid public identifier.');
 const url=new URL('/navigate',baseUrl);url.searchParams.set('organization',input.organizationId);url.searchParams.set('location',input.locationId);if(input.buildingId)url.searchParams.set('building',input.buildingId);url.searchParams.set('start',input.startNodeId);url.searchParams.set('end',input.endDestinationId);if(input.floorId)url.searchParams.set('floor',input.floorId);
 for(const key of ['wheelchair','avoidStairs','preferRamps','requireElevator'] as const){const value=input.preferences[key];if(value!==undefined)url.searchParams.set(key,String(value));}
 return url.toString();
}
export interface ParsedPublicRouteLink extends PublicRouteLink {}
export function parsePublicRouteUrl(search:string):{route:ParsedPublicRouteLink|null;error:string|null} {
 const params=new URLSearchParams(search);if(!params.has('start')&&!params.has('end')&&!params.has('organization'))return {route:null,error:null};
 const organizationId=params.get('organization')??'',locationId=params.get('location')??'',startNodeId=params.get('start')??'',endDestinationId=params.get('end')??'',buildingId=params.get('building')??undefined,floorId=params.get('floor')??undefined;
 if(!safeId(organizationId)||!safeId(locationId)||!safeId(startNodeId)||!safeId(endDestinationId)||(buildingId&&!safeId(buildingId))||(floorId&&!safeId(floorId)))return {route:null,error:'This shared route link is incomplete or invalid. Search for a destination and choose a starting point instead.'};
 const bool=(key:string)=>params.get(key)==='true';
 return {route:{organizationId,locationId,startNodeId,endDestinationId,...(buildingId?{buildingId}:{}),...(floorId?{floorId}:{}),preferences:{wheelchair:bool('wheelchair'),avoidStairs:bool('avoidStairs'),preferRamps:params.get('preferRamps')!=='false',requireElevator:bool('requireElevator')}},error:null};
}
export async function shareRouteUrl(url:string,title='NAVigate route'):Promise<'shared'|'copied'> {
 if(typeof navigator!=='undefined'&&navigator.share){try{await navigator.share({title,text:'Open this route in NAVigate',url});return 'shared';}catch(error){if(error instanceof Error&&error.name==='AbortError')return 'shared';}}
 if(!navigator.clipboard?.writeText)throw new Error('Sharing and clipboard access are unavailable in this browser. Copy the address bar URL instead.');
 await navigator.clipboard.writeText(url);return 'copied';
}
