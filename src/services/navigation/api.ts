import {getRoute} from './engine';
import type {NavigationGraph,RouteResult,RoutingOptions} from './types';
import type {NavigationGraph,RouteResult,RoutingOptions} from './types';

const API=import.meta.env.VITE_API_URL??import.meta.env.VITE_API_BASE_URL??'http://localhost:4000/api';

/** Fetch the latest published blueprint versions combined into one location-scoped graph. */
export async function fetchPublishedNavigationGraph(locationId:string):Promise<NavigationGraph>{
 const response=await fetch(`${API}/locations/${encodeURIComponent(locationId)}/navigation-graph`);
 const body=await response.json();
 if(!response.ok)throw new Error(body.error??'Could not load the published navigation graph.');
 return body as NavigationGraph;
}

/** Fetch a location graph and calculate a route using the UI-independent pathfinding engine. */
export async function getPublishedRoute(locationId:string,startNodeId:string,destinationNodeId:string,options:RoutingOptions={}):Promise<RouteResult>{
 const graph=await fetchPublishedNavigationGraph(locationId);
 return getRoute(startNodeId,destinationNodeId,graph,options);
}
