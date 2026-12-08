import {useMemo,useRef,useState} from 'react';
import {Check,ChevronDown,Expand,Grid3X3,Layers,MousePointer2,Move,Redo2,Save,Undo2,ZoomIn,ZoomOut} from 'lucide-react';
import {saveBlueprintMap,type MapElement,type MapElementKind,type EditableMapDraft} from '../../services/blueprintService';

type Props={blueprintId:string;backgroundUrl?:string;sourceWidth?:number;sourceHeight?:number;buildingName?:string;floorName?:string;token?:string;initialMap?:EditableMapDraft};
const tools:Array<{kind:MapElementKind;label:string;shape:'area'|'point'}>=[
 {kind:'ROOM',label:'Room',shape:'area'},{kind:'CORRIDOR',label:'Corridor',shape:'area'},
 {kind:'PARKING',label:'Parking',shape:'area'},{kind:'ENTRANCE',label:'Entrance',shape:'point'},
 {kind:'EXIT',label:'Exit',shape:'point'},{kind:'DOOR',label:'Door',shape:'point'},
 {kind:'STAIR',label:'Stairs',shape:'point'},{kind:'ELEVATOR',label:'Elevator',shape:'point'},
 {kind:'ESCALATOR',label:'Escalator',shape:'point'},{kind:'RAMP',label:'Ramp',shape:'point'},
 {kind:'RECEPTION',label:'Reception',shape:'point'},{kind:'EMERGENCY_EXIT',label:'Emergency exit',shape:'point'},
 {kind:'RESTROOM',label:'Restroom',shape:'point'},{kind:'POI',label:'Custom POI',shape:'point'}
];
const uid=()=>globalThis.crypto?.randomUUID?.()??`map-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const initial=(kind:MapElementKind,x:number,y:number):MapElement=>({id:uid(),kind,label:tools.find(t=>t.kind===kind)?.label??kind,x,y,width:kind==='ROOM'?130:kind==='CORRIDOR'?190:kind==='PARKING'?170:0,height:kind==='ROOM'?90:kind==='CORRIDOR'?48:kind==='PARKING'?110:0,rotation:0,floor:'',description:'',category:kind,visible:true});
export function BlueprintMapEditor({blueprintId,backgroundUrl,sourceWidth=1000,sourceHeight=700,buildingName='Unassigned building',floorName='Unassigned floor',token,initialMap}:Props){
 const [elements,setElements]=useState<MapElement[]>(initialMap?.elements??[]),[selected,setSelected]=useState<string|null>(null),[tool,setTool]=useState<MapElementKind|null>(null);
 const [floors,setFloors]=useState(initialMap?.floors??[...new Set(['Basement 2','Basement 1','Ground floor','First floor','Second floor','Third floor','Fourth floor',floorName])]),[newFloor,setNewFloor]=useState('');
 const [zoom,setZoom]=useState(1),[offset,setOffset]=useState({x:0,y:0}),[panMode,setPanMode]=useState(false),[grid,setGrid]=useState(true),[layersOpen,setLayersOpen]=useState(true),[fullscreen,setFullscreen]=useState(false),[floor,setFloor]=useState(initialMap?.floor??floorName),[building,setBuilding]=useState(initialMap?.building??buildingName),[saving,setSaving]=useState(false),[saved,setSaved]=useState(false),[error,setError]=useState('');
 const [history,setHistory]=useState<MapElement[][]>([]),[future,setFuture]=useState<MapElement[][]>([]);
 const svg=useRef<SVGSVGElement>(null),drag=useRef<{id:string;dx:number;dy:number}|null>(null),pan=useRef<{x:number;y:number;ox:number;oy:number}|null>(null);
 const active=elements.find(e=>e.id===selected&&e.floor===floor),visible=elements.filter(e=>e.floor===floor&&e.visible!==false);
 const record=(next:MapElement[])=>{setHistory(h=>[...h.slice(-39),elements]);setFuture([]);setElements(next);setSaved(false);};
 const point=(event:React.PointerEvent<SVGSVGElement>)=>{const p=svg.current?.createSVGPoint();if(!p||!svg.current)return{x:0,y:0};p.x=event.clientX;p.y=event.clientY;const m=svg.current.getScreenCTM()?.inverse();if(!m)return{x:0,y:0};const q=p.matrixTransform(m);return{x:q.x,y:q.y};};
 const place=(event:React.PointerEvent<SVGSVGElement>)=>{if(!tool)return;const p=point(event);const next=initial(tool,Math.max(0,Math.min(1000,p.x)),Math.max(0,Math.min(700,p.y)));next.floor=floor;record([...elements,next]);setSelected(next.id);setTool(null);};
 const startMove=(event:React.PointerEvent<SVGGElement>,el:MapElement)=>{event.stopPropagation();setSelected(el.id);const p=point(event as unknown as React.PointerEvent<SVGSVGElement>);drag.current={id:el.id,dx:p.x-el.x,dy:p.y-el.y};(event.currentTarget as SVGGElement).setPointerCapture(event.pointerId);};
 const move=(event:React.PointerEvent<SVGSVGElement>)=>{if(!drag.current)return;const p=point(event);const d=drag.current;setElements(old=>old.map(e=>e.id===d.id?{...e,x:Math.max(0,Math.min(1000,p.x-d.dx)),y:Math.max(0,Math.min(700,p.y-d.dy))}:e));setSaved(false);};
 const endMove=()=>{if(drag.current){drag.current=null;setHistory(h=>[...h.slice(-39),elements]);setFuture([]);}};
 const undo=()=>{if(!history.length)return;setFuture(f=>[elements,...f]);setElements(history[history.length-1]);setHistory(h=>h.slice(0,-1));setSaved(false);};
 const redo=()=>{if(!future.length)return;setHistory(h=>[...h,elements]);setElements(future[0]);setFuture(f=>f.slice(1));setSaved(false);};
 const deleteSelected=()=>{if(selected)record(elements.filter(e=>e.id!==selected));setSelected(null);};
 const update=(patch:Partial<MapElement>)=>{if(active)record(elements.map(e=>e.id===active.id?{...e,...patch}:e));};
 const save=async()=>{setSaving(true);setError('');try{await saveBlueprintMap(blueprintId,{version:1,coordinateSpace:'NORMALIZED_BLUEPRINT',canvas:{width:1000,height:700},building,floor,floors,elements},token);setSaved(true);}catch(e){setError(e instanceof Error?e.message:'Could not save the editable map.');}finally{setSaving(false);}};
 const sortedTools=useMemo(()=>tools,[ ]);
 return <section className={`bp-map-editor ${fullscreen?'is-fullscreen':''}`}>
  <div className="bp-map-editor-head"><div><strong>Interactive digital map editor</strong><span>Place and review physical spaces and access points on the uploaded plan</span></div><span className="bp-review-tag">EDITABLE MAP · DRAFT</span></div>
  <div className="bp-map-meta"><label>Building<input value={building} onChange={e=>{setBuilding(e.target.value);setSaved(false);}} placeholder="Building name"/></label><label>Floor<select value={floor} onChange={e=>{setFloor(e.target.value);setSelected(null);setSaved(false);}}>{floors.map(x=><option key={x}>{x}</option>)}</select></label><label>Add floor<input value={newFloor} onChange={e=>setNewFloor(e.target.value)} placeholder="e.g. Level 5" /></label><button className="bp-add-more" onClick={()=>{const name=newFloor.trim();if(name&&!floors.includes(name)){setFloors(old=>[...old,name]);setFloor(name);setNewFloor('');setSelected(null);setSaved(false);}}}>+ Add</button><span>{sourceWidth||'—'} × {sourceHeight||'—'} source units</span></div>
  <div className="bp-map-toolbar">
   <div className="bp-tool-group"><button title="Select / move" className={!tool?'active':''} onClick={()=>setTool(null)}><MousePointer2 size={15}/></button><button title="Pan" className={panMode?"active":""} onClick={()=>{setPanMode(v=>!v);setTool(null);}}><Move size={15}/></button></div>
   <div className="bp-tool-group"><button onClick={()=>setZoom(z=>Math.min(3,z*1.2))} title="Zoom in"><ZoomIn size={15}/></button><button onClick={()=>setZoom(z=>Math.max(.35,z/1.2))} title="Zoom out"><ZoomOut size={15}/></button><span>{Math.round(zoom*100)}%</span><button onClick={()=>{setZoom(1);setOffset({x:0,y:0});}} title="Fit to screen">Fit</button></div>
   <div className="bp-tool-group"><button className={grid?'active':''} onClick={()=>setGrid(v=>!v)} title="Toggle grid"><Grid3X3 size={15}/></button><button onClick={undo} disabled={!history.length} title="Undo"><Undo2 size={15}/></button><button onClick={redo} disabled={!future.length} title="Redo"><Redo2 size={15}/></button><button onClick={()=>setFullscreen(v=>!v)} title="Fullscreen"><Expand size={15}/></button></div>
  </div>
  <div className="bp-map-workspace">
   <aside className="bp-map-tools"><strong>Map elements</strong>{sortedTools.map(t=><button key={t.kind} className={tool===t.kind?'active':''} onClick={()=>setTool(t.kind)}><span className={`bp-tool-symbol ${t.shape}`}/>{t.label}</button>)}</aside>
   <div className="bp-map-stage">
    <svg ref={svg} viewBox="0 0 1000 700" role="img" aria-label="Editable blueprint canvas" onPointerDown={e=>{if(tool)place(e);else if(panMode||e.target===svg.current){pan.current={x:e.clientX,y:e.clientY,ox:offset.x,oy:offset.y};}}} onPointerMove={e=>{move(e);if(pan.current){setOffset({x:pan.current.ox+e.clientX-pan.current.x,y:pan.current.oy+e.clientY-pan.current.y});}}} onPointerUp={()=>{endMove();pan.current=null;}} onWheel={e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();setZoom(z=>Math.max(.35,Math.min(3,z*(e.deltaY<0?1.1:.9))));}}} style={{transform:`translate(${offset.x}px,${offset.y}px) scale(${zoom})`}}>
     <rect width="1000" height="700" fill="#f4f7fa" pointerEvents="none"/>
     {grid&&<defs><pattern id="bp-editor-grid" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M 25 0 L 0 0 0 25" fill="none" stroke="#dce5ee" strokeWidth="1"/></pattern></defs>}
     {grid&&<rect width="1000" height="700" fill="url(#bp-editor-grid)" pointerEvents="none"/>}
     {backgroundUrl&&<image href={backgroundUrl} x="0" y="0" width="1000" height="700" preserveAspectRatio="none" opacity=".78" pointerEvents="none"/>}
     {visible.map(el=><g key={el.id} transform={`translate(${el.x} ${el.y}) rotate(${el.rotation??0})`} onPointerDown={e=>startMove(e,el)} className="bp-map-element">
      {el.width>0?<rect x={0} y={0} width={el.width} height={el.height} rx={el.kind==='ROOM'?7:12} fill={el.kind==='CORRIDOR'?'#dceaff':el.kind==='PARKING'?'#e7edf3':'#eaf2ff'} fillOpacity=".82" stroke={selected===el.id?'#276bd4':'#7fa7d8'} strokeWidth={selected===el.id?3:1.6}/>:<circle cx="0" cy="0" r="13" fill={el.kind==='EMERGENCY_EXIT'?'#d95e55':'#3978df'} stroke="white" strokeWidth="3"/>}
      {el.width>0?<text x="9" y="22" fontSize="14" fill="#24435f" pointerEvents="none">{el.label}</text>:<><text x="18" y="5" fontSize="13" fill="#24435f" pointerEvents="none">{el.label}</text></>}
      {selected===el.id&&el.width>0&&<rect x={el.width-7} y={el.height-7} width="14" height="14" fill="#fff" stroke="#276bd4" strokeWidth="2"/>}
     </g>)}
    </svg>
    {!backgroundUrl&&<div className="bp-map-empty">No raster preview for this source. Use the grid canvas or the vector candidates below as a spatial reference.</div>}
    {tool&&<div className="bp-map-hint">Click the canvas to place a {tools.find(t=>t.kind===tool)?.label.toLowerCase()} · Esc to cancel</div>}
    <div className="bp-map-layer-button"><button onClick={()=>setLayersOpen(v=>!v)}><Layers size={15}/> Layers <ChevronDown size={13}/></button>{layersOpen&&<div>{['ROOM','CORRIDOR','PARKING','ENTRANCE','EXIT','DOOR','STAIR','ELEVATOR','ESCALATOR','RAMP','RECEPTION','EMERGENCY_EXIT','RESTROOM','POI'].map(k=><label key={k}><input type="checkbox" checked={elements.filter(e=>e.kind===k).every(e=>e.visible!==false)} onChange={e=>{const next=elements.map(el=>el.kind===k?{...el,visible:e.target.checked}:el);record(next);}}/>{k.replaceAll('_',' ')}</label>)}</div>}</div>
   </div>
   <aside className="bp-map-inspector"><strong>Properties</strong>{active?<><label>Name<input value={active.label} onChange={e=>update({label:e.target.value})}/></label><label>Category<select value={active.category} onChange={e=>update({category:e.target.value})}>{['ROOM','CIRCULATION','ACCESS','VERTICAL_TRANSPORT','AMENITY','PARKING','CUSTOM'].map(x=><option key={x}>{x}</option>)}</select></label><label>Description<textarea value={active.description??''} onChange={e=>update({description:e.target.value})}/></label><label>Rotation <span>{active.rotation??0}°</span><input type="range" min="-180" max="180" value={active.rotation??0} onChange={e=>update({rotation:Number(e.target.value)})}/></label>{active.width>0&&<div className="bp-map-size"><label>Width<input type="number" min="10" value={active.width} onChange={e=>update({width:Math.max(10,Number(e.target.value))})}/></label><label>Height<input type="number" min="10" value={active.height} onChange={e=>update({height:Math.max(10,Number(e.target.value))})}/></label></div>}<button className="bp-delete-element" onClick={deleteSelected}>Delete element</button></>:<p>Select an element on the map to edit its name, category, description and geometry.</p>}
    <div className="bp-map-element-count"><b>{elements.length}</b><span>elements · {visible.length} visible</span></div>
   </aside>
  </div>
  <div className="bp-map-footer"><span>Connections are not inferred from room proximity. Add and verify graph passages in the Navigation graph studio.</span><button className="bp-primary" onClick={save} disabled={saving}>{saving?'Saving…':saved?<><Check size={15}/> Map saved</>:<><Save size={15}/> Save editable map</>}</button></div>{error&&<p className="bp-error">{error}</p>}
 </section>;
}
