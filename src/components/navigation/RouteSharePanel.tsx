import {useEffect,useState} from 'react';
import {Check,Copy,ExternalLink,QrCode,Share2} from 'lucide-react';
import QRCode from 'qrcode';
import type {NavigationGraph} from '../../services/navigation';
import type {AccessibilityProfile} from '../../types';
import {createPublicRouteUrl,shareRouteUrl} from '../../services/navigation/routeSharing';
export function RouteSharePanel({graph,startNodeId,endNodeId,buildingId,floorId,preferences}:{graph:NavigationGraph;startNodeId:string;endNodeId:string;buildingId?:string;floorId?:string;preferences:AccessibilityProfile}){
 const [url,setUrl]=useState(''),[qr,setQr]=useState(''),[status,setStatus]=useState(''),[error,setError]=useState('');
 useEffect(()=>{try{const value=createPublicRouteUrl({organizationId:graph.organizationId,locationId:graph.locationId,buildingId,startNodeId,endDestinationId:endNodeId,floorId,preferences});setUrl(value);QRCode.toDataURL(value,{width:220,margin:2,errorCorrectionLevel:'M'}).then(setQr).catch(()=>setError('QR code could not be generated.'));}catch(e){setError(e instanceof Error?e.message:'Unable to create a public route link.');}},[graph,startNodeId,endNodeId,buildingId,floorId,preferences]);
 const share=async()=>{setError('');try{const result=await shareRouteUrl(url);setStatus(result==='copied'?'Link copied to clipboard.':'Share sheet opened.');}catch(e){setError(e instanceof Error?e.message:'Unable to share this route.');}};
 const copy=async()=>{try{await navigator.clipboard.writeText(url);setStatus('Link copied to clipboard.');setError('');}catch{setError('Clipboard permission is unavailable. Copy the link from the field.');}};
 return <div className="nav-share-panel"><div className="nav-share-actions"><button onClick={share}><Share2 size={14}/> Share route</button><button onClick={copy}><Copy size={14}/> Copy link</button></div><label className="nav-share-url"><span>PUBLIC ROUTE LINK</span><input readOnly value={url} onFocus={e=>e.currentTarget.select()} aria-label="Shareable route URL"/></label>{qr&&<div className="nav-share-qr"><img src={qr} alt="QR code for this public NAVigate route"/><span><QrCode size={14}/> Scan to open this route</span></div>}{status&&<p className="nav-share-status"><Check size={13}/>{status}</p>}{error&&<p className="nav-share-error">{error}</p>}<small className="nav-share-privacy"><ExternalLink size={11}/> Only public map and route identifiers are included. Administrative credentials and unpublished map data are never shared.</small></div>;
}
