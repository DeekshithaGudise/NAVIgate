import type {NavigationGraph,NavigationNode} from '../navigation/types';

export interface DevicePosition {latitude:number;longitude:number;accuracy:number;timestamp:number;}
export interface PositionProvider {readonly id:string;readonly label:string;readonly mode:'OUTDOOR'|'INDOOR';isAvailable():boolean;requestPosition():Promise<DevicePosition>;}
export interface IndoorPositionProvider extends PositionProvider {readonly mode:'INDOOR';}
export class BrowserGeolocationProvider implements PositionProvider {
 readonly id='browser-geolocation';readonly label='Device GPS';readonly mode='OUTDOOR' as const;
 isAvailable(){return typeof navigator!=='undefined'&&Boolean(navigator.geolocation);}
 requestPosition(){return new Promise<DevicePosition>((resolve,reject)=>{if(!this.isAvailable()){reject(new Error('This browser does not provide geolocation.'));return;}navigator.geolocation.getCurrentPosition(position=>resolve({latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy,timestamp:position.timestamp}),error=>reject(new Error(error.code===1?'Location permission was denied. Enable it in your browser settings and try again.':error.code===2?'Your current location is unavailable.':'Location request timed out.')),{enableHighAccuracy:true,timeout:12000,maximumAge:15000});});}
}
/** BLE, Wi-Fi, UWB and venue-specific providers can implement this contract without changing routing UI. */
export interface IndoorPositioningAdapter extends IndoorPositionProvider {start?(onPosition:(position:DevicePosition)=>void,onError:(error:Error)=>void):()=>void;}
export const browserGeolocationProvider=new BrowserGeolocationProvider();
export function nearestGeoreferencedNode(position:DevicePosition,graph:NavigationGraph,maxDistanceMeters=250):NavigationNode|null {
 let best:NavigationNode|null=null,bestDistance=Infinity;
 for(const node of graph.nodes){if(typeof node.latitude!=='number'||typeof node.longitude!=='number')continue;const lat1=position.latitude*Math.PI/180,lat2=node.latitude*Math.PI/180,dLat=lat2-lat1,dLon=(node.longitude-position.longitude)*Math.PI/180;const h=Math.sin(dLat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLon/2)**2;const meters=6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));if(meters<bestDistance){bestDistance=meters;best=node;}}
 return best&&bestDistance<=maxDistanceMeters?best:null;
}
export function parseLocationQrPayload(raw:string):{locationId:string;buildingId?:string;floorId?:string}|null {
 try{const value=raw.trim();if(!value)return null;if(value.startsWith('NAVIGATE_LOCATION:')){const locationId=value.slice('NAVIGATE_LOCATION:'.length).trim();return /^[a-zA-Z0-9_-]{1,128}$/.test(locationId)?{locationId}:null;}const url=new URL(value);const locationId=url.searchParams.get('location');if(!locationId||!/^[a-zA-Z0-9_-]{1,128}$/.test(locationId))return null;const buildingId=url.searchParams.get('building')??undefined,floorId=url.searchParams.get('floor')??undefined;if((buildingId&&!/^[a-zA-Z0-9_-]{1,128}$/.test(buildingId))||(floorId&&!/^[a-zA-Z0-9_-]{1,128}$/.test(floorId)))return null;return {locationId,...(buildingId?{buildingId}:{}),...(floorId?{floorId}:{})};}catch{return null;}
}
