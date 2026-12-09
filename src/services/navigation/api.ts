import {getRoute} from './engine';
import type {NavigationGraph,RouteResult,RoutingOptions} from './types';
import {cacheOfflineMap,readOfflineMap} from '../offline/offlineStore';
import {fetchDestinationIndex} from '../search/destinationSearch';

const API=import.meta.env.VITE_API_URL??import.meta.env.VITE_API_BASE_URL??'http://localhost:4000/api';

/** Fetch the latest published blueprint versions combined into one location-scoped graph. */
export async function fetchPublishedNavigationGraph(locationId:string):Promise<NavigationGraph>{
 try{const response=await fetch(`${API}/locations/${encodeURIComponent(locationId)}/navigation-graph`);const body=await response.json();if(!response.ok)throw new Error(body.error??'Could not load the published navigation graph.');const graph=body as NavigationGraph;try{const index=await fetchDestinationIndex(locationId);await cacheOfflineMap(locationId,graph,index);}catch{/* Graph refresh should not fail if destination indexing is temporarily unavailable. */}return graph;}catch(error){const cached=await readOfflineMap(locationId);if(cached)return cached.graph;throw error instanceof Error?error:new Error('Navigation graph is unavailable offline. Download this map while connected.');}
}

/** Fetch a location graph and calculate a route using the UI-independent pathfinding engine. */
export async function getPublishedRoute(locationId:string,startNodeId:string,destinationNodeId:string,options:RoutingOptions={}):Promise<RouteResult>{
 const graph=await fetchPublishedNavigationGraph(locationId);
 return getRoute(startNodeId,destinationNodeId,graph,options);
}
