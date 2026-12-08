import {useState} from 'react';
import {LocateFixed,MapPin,RadioTower} from 'lucide-react';
import type {DevicePosition,NavigationGraph} from '../../services/navigation';
import {browserGeolocationProvider,nearestGeoreferencedNode} from '../../services/location/locationServices';
export function LocationServicesControl({graph,onPosition,onStartSelected}:{graph:NavigationGraph;onPosition:(position:DevicePosition)=>void;onStartSelected:(nodeId:string)=>void}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[position,setPosition]=useState<DevicePosition|null>(null);
 const locate=async()=>{setBusy(true);setMessage('Requesting device location permission…');try{const value=await browserGeolocationProvider.requestPosition();setPosition(value);onPosition(value);const node=nearestGeoreferencedNode(value,graph);if(node){onStartSelected(node.id);setMessage('GPS fix received. Closest mapped outdoor node selected ('+Math.round(value.accuracy)+' m accuracy).');}else setMessage('GPS fix received ('+Math.round(value.accuracy)+' m accuracy). No nearby georeferenced route node was found; choose a start manually.');}catch(error){setMessage(error instanceof Error?error.message:'Unable to access device location.');}finally{setBusy(false);}};
 return <div className="nav-location-control"><button onClick={locate} disabled={busy||!browserGeolocationProvider.isAvailable()}><LocateFixed size={14}/>{busy?'Locating…':'Use my GPS location'}</button>{position&&<span><MapPin size={12}/>{position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}</span>}<small><RadioTower size={12}/>{message||'Outdoor GPS only. Indoor BLE/Wi-Fi positioning can be connected through the provider interface.'}</small></div>;
}
