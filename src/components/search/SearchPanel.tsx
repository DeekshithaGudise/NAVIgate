import {useEffect,useMemo,useRef,useState,type KeyboardEvent} from 'react';
import {useSearchParams} from 'react-router-dom';
import {Accessibility,BookOpen,Building2,Check,Clock,DoorOpen,FlaskConical,MapPin,Navigation,ParkingCircle,Search,Toilet,UserRound,X} from 'lucide-react';
import {AccessibilityControls} from '../navigation/AccessibilityControls';
import {useAppStore} from '../../store/appStore';
import {displayCategory,fetchDestinationIndex,rankDestinations,suggestDestinations,type SearchDestination} from '../../services/search/destinationSearch';

const RECENT_KEY='navigate.recent-destination-searches';
const STANDARD_CATEGORIES=['Departments','Classrooms','Laboratories','Faculty','Amenities','Facilities','Entrances','Parking','Custom Categories'];
const categoryIcon:Record<string,typeof MapPin>={Departments:Building2,Classrooms:BookOpen,Laboratories:FlaskConical,Faculty:UserRound,Amenities:Toilet,Facilities:Accessibility,Entrances:DoorOpen,Parking:ParkingCircle};
function CategoryIcon({category}:{category:string}){const Icon=categoryIcon[displayCategory(category)]??MapPin;return <Icon size={15}/>;}
export function SearchPanel(){
 const [searchParams]=useSearchParams();
 const locationFilter=searchParams.get('location')??undefined;
 const [index,setIndex]=useState<SearchDestination[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 const [query,setQuery]=useState('');const [debouncedQuery,setDebouncedQuery]=useState('');const [activeCategory,setActiveCategory]=useState('All places');
 const [focused,setFocused]=useState(false);const [highlighted,setHighlighted]=useState(0);const [recentIds,setRecentIds]=useState<string[]>([]);const [navigateRequested,setNavigateRequested]=useState(false);
 const inputRef=useRef<HTMLInputElement>(null);
 const selectedDestination=useAppStore(state=>state.selectedDestination);const setSelectedDestination=useAppStore(state=>state.setSelectedDestination);
 useEffect(()=>{const controller=new AbortController();fetchDestinationIndex(locationFilter,controller.signal).then(data=>{setIndex(data.destinations);setError('');}).catch(reason=>{if(!(reason instanceof Error&&reason.name==='AbortError'))setError(reason instanceof Error?reason.message:'Unable to load map destinations.');}).finally(()=>setLoading(false));return()=>controller.abort();},[locationFilter]);
 useEffect(()=>{const handle=(event:globalThis.KeyboardEvent)=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();inputRef.current?.focus();}};window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle);},[]);
 useEffect(()=>{const timer=window.setTimeout(()=>setDebouncedQuery(query.trim()),220);return()=>window.clearTimeout(timer);},[query]);
 useEffect(()=>{try{const value=JSON.parse(localStorage.getItem(RECENT_KEY)??'[]');if(Array.isArray(value))setRecentIds(value.filter((id):id is string=>typeof id==='string').slice(0,6));}catch{setRecentIds([]);}},[]);
 const categories=useMemo(()=>['All places',...Array.from(new Set([...STANDARD_CATEGORIES,...index.map(item=>displayCategory(item.category))])).sort()],[index]);
 const results=useMemo(()=>debouncedQuery?rankDestinations(index,debouncedQuery,activeCategory):[],[index,debouncedQuery,activeCategory]);
 const suggestions=useMemo(()=>debouncedQuery?suggestDestinations(index,debouncedQuery):[],[index,debouncedQuery]);
 const recent=useMemo(()=>recentIds.map(id=>index.find(item=>item.id===id)).filter((item):item is SearchDestination=>Boolean(item)),[recentIds,index]);
 const popular=useMemo(()=>[...index].sort((a,b)=>(b.popularityScore??0)-(a.popularityScore??0)||a.name.localeCompare(b.name)).slice(0,4),[index]);
 const selectDestination=(destination:SearchDestination)=>{setSelectedDestination(destination);setQuery(destination.name);setFocused(false);setNavigateRequested(false);const next=[destination.id,...recentIds.filter(id=>id!==destination.id)].slice(0,6);setRecentIds(next);try{localStorage.setItem(RECENT_KEY,JSON.stringify(next));}catch{/* Recent search storage is optional. */}};
 const navigateToSelected=()=>{if(!selectedDestination)return;setNavigateRequested(true);setFocused(false);};
 const keyboardItems=debouncedQuery?results:[];
 const onKeyDown=(event:KeyboardEvent<HTMLInputElement>)=>{if(event.key==='ArrowDown'&&keyboardItems.length){event.preventDefault();setHighlighted(value=>Math.min(value+1,keyboardItems.length-1));}else if(event.key==='ArrowUp'&&keyboardItems.length){event.preventDefault();setHighlighted(value=>Math.max(value-1,0));}else if(event.key==='Enter'&&keyboardItems[highlighted]){event.preventDefault();selectDestination(keyboardItems[highlighted]);}else if(event.key==='Escape'){setFocused(false);inputRef.current?.blur();}};
 return <section className='search-panel'>
  <div className='eyebrow'>UNIVERSAL WAYFINDING</div><h1>Where would you like to go?</h1>
  <p className='muted'>Find any room, facility or point of interest across your uploaded maps.</p>
  <div className='destination-search-wrap'>
  <div className={'destination-search '+(focused?'is-focused':'')}>
   <Search size={18}/><input ref={inputRef} value={query} placeholder='Search a place, room or amenity…' aria-label='Search all map destinations' aria-expanded={focused} aria-controls='destination-search-results' onChange={event=>{setQuery(event.target.value);setHighlighted(0);}} onFocus={()=>setFocused(true)} onKeyDown={onKeyDown}/>
   {query?<button className='search-clear' aria-label='Clear search' onClick={()=>{setQuery('');setDebouncedQuery('');setHighlighted(0);inputRef.current?.focus();}}><X size={15}/></button>:<span className='search-shortcut'>⌘ K</span>}
  </div>
  {focused&&<div className='search-results-popover' id='destination-search-results'>
   {debouncedQuery?<><div className='search-popover-heading'><span>{results.length?'MATCHING DESTINATIONS':'NO EXACT MATCH'}</span><small>{results.length} results</small></div>
    {results.length?results.map((destination,index)=>{const active=highlighted===index;return <button key={destination.id} className={'search-result '+(active?'active':'')} onMouseEnter={()=>setHighlighted(index)} onMouseDown={event=>event.preventDefault()} onClick={()=>selectDestination(destination)}><span className='result-icon'><CategoryIcon category={destination.category}/></span><span className='result-copy'><strong>{destination.name}</strong><small>{[destination.buildingName,destination.floorName,destination.locationName].filter(Boolean).join(' · ')}</small></span><span className='result-category'>{displayCategory(destination.category)}</span></button>;}):<div className='search-empty'><Search size={20}/><strong>No destination found</strong><span>Try a room number, building, floor, category or a shorter spelling.</span>{suggestions.length>0&&<div className='search-suggestions'><small>Did you mean</small>{suggestions.map(item=><button key={item.id} onMouseDown={event=>event.preventDefault()} onClick={()=>selectDestination(item)}>{item.name}</button>)}</div>}</div>}
   </>:<><div className='search-popover-heading'><span>{recent.length?'RECENT SEARCHES':'POPULAR ON THIS MAP'}</span><small>{loading?'Loading map…':index.length+' places indexed'}</small></div>
    {recent.length?recent.map(item=><button key={item.id} className='search-result' onMouseDown={event=>event.preventDefault()} onClick={()=>selectDestination(item)}><span className='result-icon'><Clock size={15}/></span><span className='result-copy'><strong>{item.name}</strong><small>{[item.buildingName,item.floorName].filter(Boolean).join(' · ')||item.locationName}</small></span><span className='result-category'>{displayCategory(item.category)}</span></button>):popular.map(item=><button key={item.id} className='search-result' onMouseDown={event=>event.preventDefault()} onClick={()=>selectDestination(item)}><span className='result-icon'><CategoryIcon category={item.category}/></span><span className='result-copy'><strong>{item.name}</strong><small>{[item.buildingName,item.floorName].filter(Boolean).join(' · ')||item.locationName}</small></span><span className='result-category'>{displayCategory(item.category)}</span></button>)}
    {!loading&&!index.length&&<div className='search-empty'><MapPin size={20}/><strong>No map destinations yet</strong><span>Upload a blueprint and add named rooms or facilities in Map Editor.</span></div>}
   </>}
   {error&&<div className='search-api-error'>{error}</div>}
  </div>}
  </div>
  <div className='search-category-row' aria-label='Filter destinations by category'>{categories.map(category=><button key={category} className={activeCategory===category?'selected':''} onClick={()=>{setActiveCategory(category);if(query)setFocused(true);}}>{category}</button>)}</div>
  {selectedDestination&&<div className='selected-destination-card'><div className='selected-destination-icon'><MapPin size={17}/></div><div className='selected-destination-copy'><small>SELECTED DESTINATION</small><strong>{selectedDestination.name}</strong><span>{[selectedDestination.buildingName,selectedDestination.floorName].filter(Boolean).join(' · ')||selectedDestination.locationName}</span></div><button onClick={navigateToSelected}><Navigation size={15}/> Navigate</button></div>}
  {navigateRequested&&selectedDestination&&<div className='navigation-intent'><Check size={15}/><span><strong>{selectedDestination.name}</strong> is pinned on the map. Choose a starting point to calculate a route.</span></div>}
  <div className='panel-divider'/><div className='panel-heading'>ROUTE PREFERENCES</div><AccessibilityControls/>
 </section>;
}