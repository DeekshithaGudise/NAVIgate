import { MapPin, Plus, Minus, LocateFixed } from 'lucide-react';
export function MapCanvas() {
  return <section className="map-canvas" aria-label="Demonstration map canvas">
    <div className="map-grid"/>
    <div className="map-road road-one"/><div className="map-road road-two"/><div className="map-road road-three"/>
    <div className="map-park park-one"/><div className="map-park park-two"/>
    <div className="map-building building-one"><span>BUILDING A</span></div>
    <div className="map-building building-two"><span>BUILDING B</span></div>
    <div className="map-building building-three"><span>LIBRARY</span></div>
    <svg className="route-line" viewBox="0 0 700 420" preserveAspectRatio="none" aria-hidden="true"><path d="M120 300 L215 300 L215 225 L345 225 L345 150 L490 150" /></svg>
    <div className="map-pin pin-start"><span/></div><div className="map-pin pin-end"><MapPin size={17}/></div>
    <div className="map-label label-campus">CAMPUS OVERVIEW</div>
    <div className="map-controls"><button aria-label="Zoom in"><Plus size={17}/></button><button aria-label="Zoom out"><Minus size={17}/></button><button aria-label="Locate me"><LocateFixed size={17}/></button></div>
    <div className="map-attribution">Illustrative demo map · Connect a geospatial provider in a later milestone</div>
  </section>;
}
