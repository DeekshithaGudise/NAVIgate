import { MapPin, Plus, Minus, LocateFixed, Navigation } from 'lucide-react';
import { useAppStore } from '../../store/appStore';

const API_ORIGIN=(import.meta.env.VITE_API_BASE_URL??'http://localhost:4000/api').replace(/\\/api\\/?$/,'');

export function MapCanvas() {
  const selected=useAppStore(state=>state.selectedDestination);
  const imageUrl=selected?.mapImageUrl?API_ORIGIN+selected.mapImageUrl:undefined;
  const hasNormalizedPoint=selected?.mapCoordinateSpace==='NORMALIZED_BLUEPRINT'&&typeof selected.mapX==='number'&&typeof selected.mapY==='number';
  const markerStyle=hasNormalizedPoint?{left:(selected!.mapX!/1000*100)+'%',top:(selected!.mapY!/700*100)+'%'}:undefined;
  return <section className={'map-canvas '+(imageUrl?'has-uploaded-blueprint':'')} aria-label='Map canvas'>
    {imageUrl?<div className='blueprint-map-frame'><div className='blueprint-image-surface'><img src={imageUrl} alt={selected?.name?'Uploaded map containing '+selected.name:'Uploaded floor plan'}/>{hasNormalizedPoint&&<div className='blueprint-destination-pin' style={markerStyle}><MapPin size={28}/></div>}</div></div>:<>
      <div className='map-grid'/>
      <div className='map-road road-one'/><div className='map-road road-two'/><div className='map-road road-three'/>
      <div className='map-park park-one'/><div className='map-park park-two'/>
      <div className='map-building building-one'><span>BUILDING A</span></div>
      <div className='map-building building-two'><span>BUILDING B</span></div>
      <div className='map-building building-three'><span>LIBRARY</span></div>
      <svg className='route-line' viewBox='0 0 700 420' preserveAspectRatio='none' aria-hidden='true'><path d='M120 300 L215 300 L215 225 L345 225 L345 150 L490 150' /></svg>
      <div className='map-pin pin-start'><span/></div>
      {selected&&hasNormalizedPoint?<div className='map-pin pin-end selected-map-pin' style={markerStyle}><MapPin size={16}/></div>:<div className='map-pin pin-end'><MapPin size={17}/></div>}
      <div className='map-label label-campus'>CAMPUS OVERVIEW</div>
    </>}
    {selected&&<div className='map-destination-chip'><span><Navigation size={13}/></span><div><small>DESTINATION PINNED</small><strong>{selected.name}</strong><em>{[selected.buildingName,selected.floorName].filter(Boolean).join(' · ')||selected.locationName}</em></div></div>}
    <div className='map-controls'><button aria-label='Zoom in'><Plus size={17}/></button><button aria-label='Zoom out'><Minus size={17}/></button><button aria-label='Locate me'><LocateFixed size={17}/></button></div>
    <div className='map-attribution'>{imageUrl?'Uploaded blueprint · destination highlighted':'Illustrative demo map · upload a blueprint to view its floor plan'}</div>
  </section>;
}