import type { MapElement } from '../blueprintService';
import type { NavigationEdge, NavigationGraph, NavigationNode } from '../navigation/types';

export interface TopologyCandidate { graph: NavigationGraph; warnings: string[]; requiresReview: true; }
export interface TopologyBuildOptions { organizationId: string; locationId: string; buildingId?: string; floorId?: string; coordinateUnits?: 'METERS' | 'LOCAL'; }
const kinds: Record<MapElement['kind'], NavigationNode['kind'] | null> = {
  ROOM: 'DESTINATION', CORRIDOR: 'JUNCTION', PARKING: 'DESTINATION', ENTRANCE: 'ENTRANCE', EXIT: 'EXIT', DOOR: 'JUNCTION',
  STAIR: 'STAIR', ELEVATOR: 'ELEVATOR', ESCALATOR: 'STAIR', RAMP: 'RAMP', RECEPTION: 'DESTINATION',
  EMERGENCY_EXIT: 'EXIT', RESTROOM: 'DESTINATION', POI: 'DESTINATION',
};
/**
 * Produces isolated point candidates only. It deliberately does not infer edges
 * from visual proximity or corridor rectangles: physical passage review is mandatory.
 */
export function buildTopologyCandidates(elements: MapElement[], options: TopologyBuildOptions): TopologyCandidate {
  const warnings: string[] = [], nodes: NavigationNode[] = [];
  for (const element of elements) {
    if (!element.visible) continue;
    const kind = kinds[element.kind];
    if (!kind) continue;
    const x = element.x + element.width / 2, y = element.y + element.height / 2;
    nodes.push({
      id: `candidate-${element.id}`, organizationId: options.organizationId, locationId: options.locationId,
      buildingId: options.buildingId, floorId: options.floorId, kind, x, y,
      coordinateUnits: options.coordinateUnits ?? 'LOCAL', label: element.label, accessible: !['STAIR', 'ESCALATOR'].includes(element.kind),
    });
  }
  if (nodes.length) warnings.push('Candidate nodes require administrator review. No edges were inferred from visual proximity.');
  return { graph: { organizationId: options.organizationId, locationId: options.locationId, nodes, edges: [] }, warnings, requiresReview: true };
}

export function addVerifiedConnection(graph: NavigationGraph, edge: NavigationEdge): NavigationGraph {
  const nodeIds = new Set(graph.nodes.map(node => node.id));
  if (!nodeIds.has(edge.fromNodeId) || !nodeIds.has(edge.toNodeId)) throw new Error('A verified connection must reference existing candidate nodes.');
  if (edge.fromNodeId === edge.toNodeId) throw new Error('A node cannot connect to itself.');
  if (!Number.isFinite(edge.distanceMeters) || edge.distanceMeters <= 0) throw new Error('A verified connection requires a positive distance in metres.');
  if (graph.edges.some(existing => existing.id === edge.id)) throw new Error(`Connection id "${edge.id}" already exists.`);
  return { ...graph, edges: [...graph.edges, { ...edge }] };
}
