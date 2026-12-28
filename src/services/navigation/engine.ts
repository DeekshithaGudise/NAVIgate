import type {
  AccessibilityOptions, DynamicRouteConditions, GraphValidationIssue, GraphValidationResult,
  NavigationEdge, NavigationGraph, NavigationNode, NavigationRoute, RouteFailure, RouteResult,
  RouteStep, RoutingOptions, RoutingProfile,
} from './types';

interface SearchOptions extends RoutingOptions { bannedEdgeIds?: Set<string>; bannedNodeIds?: Set<string>; }
interface PathCandidate { nodeIds: string[]; edgeIds: string[]; cost: number; distanceMeters: number; durationSeconds: number; warnings: string[]; }
const EPSILON = 1e-9;
const DEFAULT_SPEED = 1.25;

function adjacency(graph: NavigationGraph): Map<string, Array<{ edge: NavigationEdge; next: string }>> {
  const result = new Map<string, Array<{ edge: NavigationEdge; next: string }>>();
  for (const node of graph.nodes) result.set(node.id, []);
  for (const edge of graph.edges) {
    if (!result.has(edge.fromNodeId) || !result.has(edge.toNodeId)) continue;
    result.get(edge.fromNodeId)!.push({ edge, next: edge.toNodeId });
    if (edge.bidirectional !== false) result.get(edge.toNodeId)!.push({ edge, next: edge.fromNodeId });
  }
  return result;
}

function profileOf(options: RoutingOptions): RoutingProfile {
  return options.profile ?? (options.accessibilityMode ? 'WHEELCHAIR_ACCESSIBLE' : 'SHORTEST_DISTANCE');
}
function accessibilityOf(options: RoutingOptions): AccessibilityOptions {
  const profile = profileOf(options);
  return {
    ...options.accessibility,
    wheelchair: options.accessibility?.wheelchair ?? profile === 'WHEELCHAIR_ACCESSIBLE',
    minimumWidthMeters: options.accessibility?.minimumWidthMeters ?? (profile === 'WHEELCHAIR_ACCESSIBLE' ? 0.9 : undefined),
    avoidStairs: options.accessibility?.avoidStairs ?? options.avoidStairs ?? (profile === 'STAIR_FREE' || profile === 'WHEELCHAIR_ACCESSIBLE'),
    preferRamps: options.accessibility?.preferRamps ?? profile === 'WHEELCHAIR_ACCESSIBLE',
  };
}
function isAllowed(tags: string[] | undefined, allowed: string[] | undefined): boolean {
  if (!tags?.length) return true;
  return Boolean(allowed?.length && tags.some(tag => allowed.includes(tag)));
}
function nodeAllowed(node: NavigationNode, options: SearchOptions): boolean {
  if (options.conditions?.blockedNodeIds?.includes(node.id) || options.conditions?.restrictedNodeIds?.includes(node.id)) return false;
  if (node.restricted && !options.allowRestricted) {
    const hasPermission = Boolean(options.accessTags?.length && node.accessTags?.some(tag => options.accessTags!.includes(tag)));
    if (!hasPermission) return false;
  }
  return isAllowed(node.accessTags, options.accessTags) && !(accessibilityOf(options).wheelchair && node.accessible === false);
}

function edgeCost(edge: NavigationEdge, options: SearchOptions): number {
  const profile = profileOf(options);
  const accessibility = accessibilityOf(options);
  const conditions = options.conditions;
  if (conditions?.blockedEdgeIds?.includes(edge.id) || conditions?.closedEdgeIds?.includes(edge.id)) return Infinity;
  if (conditions?.restrictedEdgeIds?.includes(edge.id) || edge.restricted) {
    const hasPermission = Boolean(options.accessTags?.length && edge.accessTags?.some(tag => options.accessTags!.includes(tag)));
    if (!options.allowRestricted && !hasPermission) return Infinity;
  }
  if (edge.emergencyOnly && profile !== 'EMERGENCY_EVACUATION') return Infinity;
  if (!isAllowed(edge.accessTags, options.accessTags)) return Infinity;
  if (accessibility.wheelchair && edge.accessible === false) return Infinity;
  if (accessibility.avoidStairs && edge.kind === 'STAIR') return Infinity;
  if (accessibility.requireElevator && edge.kind !== 'ELEVATOR' && edge.kind !== 'RAMP' && edge.kind !== 'OUTDOOR_PATH' && edge.kind !== 'CORRIDOR' && edge.kind !== 'DOOR') return Infinity;
  if (accessibility.minimumWidthMeters !== undefined && edge.widthMeters !== undefined && edge.widthMeters < accessibility.minimumWidthMeters) return Infinity;
  if (accessibility.maxSlopePercent !== undefined && edge.slopePercent !== undefined && edge.slopePercent > accessibility.maxSlopePercent) return Infinity;

  const distance = Math.max(0, edge.distanceMeters);
  const seconds = Math.max(0, edge.travelTimeSeconds ?? distance / Math.max(0.1, options.walkingSpeedMetersPerSecond ?? DEFAULT_SPEED));
  let cost = profile === 'FASTEST' ? seconds : profile === 'LOW_CROWD' ? seconds : distance;
  if (profile === 'WHEELCHAIR_ACCESSIBLE') {
    if (edge.kind === 'STAIR') cost += distance * 1000;
    if (edge.kind === 'RAMP') cost *= 0.9;
    if (edge.kind === 'ELEVATOR') cost *= 0.95;
  }
  if (profile === 'EMERGENCY_EVACUATION') {
    if (edge.kind === 'STAIR' || edge.kind === 'OUTDOOR_PATH') cost *= 0.9;
  }
  // The shortest-distance profile remains true distance minimization; comfort penalties apply to preference profiles.
  if (profile !== 'SHORTEST_DISTANCE' && edge.kind === 'STAIR' && !accessibility.avoidStairs) cost += distance * 0.35;
  if (profile !== 'SHORTEST_DISTANCE' && edge.widthMeters !== undefined && edge.widthMeters < 1.2) cost += (1.2 - edge.widthMeters) * distance;
  if (profile !== 'SHORTEST_DISTANCE' && edge.restricted) cost += distance * 10;
  if (profile === 'LOW_CROWD') cost += Math.max(0, edge.crowdCost ?? 0) + Math.max(0, conditions?.crowdCosts?.[edge.id] ?? 0);
  return Number.isFinite(cost) ? Math.max(EPSILON, cost) : Infinity;
}

function heuristic(from: NavigationNode, to: NavigationNode, profile: RoutingProfile): number {
  // Only use a metric lower bound when both points share a known metric floor.
  if (profile !== 'SHORTEST_DISTANCE' || from.coordinateUnits !== 'METERS' || to.coordinateUnits !== 'METERS' || from.floorId !== to.floorId || from.buildingId !== to.buildingId) return 0;
  return Math.hypot(from.x - to.x, from.y - to.y);
}

function reconstruct(end: string, cameFrom: Map<string, { previous: string; edgeId: string }>, scores: Map<string, number>, graph: NavigationGraph, options: SearchOptions): PathCandidate {
  const nodeIds = [end], edgeIds: string[] = [];
  let cursor = end;
  while (cameFrom.has(cursor)) {
    const step = cameFrom.get(cursor)!;
    edgeIds.unshift(step.edgeId); nodeIds.unshift(step.previous); cursor = step.previous;
  }
  const edgeMap = new Map(graph.edges.map(edge => [edge.id, edge]));
  let distanceMeters = 0, durationSeconds = 0;
  const warnings: string[] = [];
  for (const id of edgeIds) {
    const edge = edgeMap.get(id)!;
    distanceMeters += edge.distanceMeters;
    durationSeconds += edge.travelTimeSeconds ?? edge.distanceMeters / Math.max(0.1, options.walkingSpeedMetersPerSecond ?? DEFAULT_SPEED);
    if (edge.widthMeters !== undefined && edge.widthMeters < 1.2) warnings.push(`Narrow passage on connection ${id}.`);
  }
  return { nodeIds, edgeIds, cost: scores.get(end) ?? 0, distanceMeters, durationSeconds, warnings: [...new Set(warnings)] };
}

interface QueueItem { id: string; priority: number; }
class MinPriorityQueue {
  private items: QueueItem[] = [];
  get size(): number { return this.items.length; }
  push(item: QueueItem): void {
    let index = this.items.length;
    this.items.push(item);
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.items[parent].priority <= item.priority) break;
      this.items[index] = this.items[parent];
      index = parent;
    }
    this.items[index] = item;
  }
  pop(): QueueItem | undefined {
    if (!this.items.length) return undefined;
    const first = this.items[0], last = this.items.pop()!;
    if (this.items.length) {
      let index = 0;
      while (true) {
        const left = index * 2 + 1, right = left + 1;
        if (left >= this.items.length) break;
        const child = right < this.items.length && this.items[right].priority < this.items[left].priority ? right : left;
        if (this.items[child].priority >= last.priority) break;
        this.items[index] = this.items[child];
        index = child;
      }
      this.items[index] = last;
    }
    return first;
  }
}

function searchPath(startId: string, destinationId: string, graph: NavigationGraph, options: SearchOptions, useAStar: boolean): PathCandidate | null {
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const start = nodes.get(startId), destination = nodes.get(destinationId);
  if (!start || !destination || options.bannedNodeIds?.has(startId) || options.bannedNodeIds?.has(destinationId)) return null;
  if (!nodeAllowed(start, options) || !nodeAllowed(destination, options)) return null;
  const links = adjacency(graph), queue = new MinPriorityQueue();
  const g = new Map<string, number>([[startId, 0]]);
  const f = new Map<string, number>([[startId, useAStar ? heuristic(start, destination, profileOf(options)) : 0]]);
  queue.push({ id: startId, priority: f.get(startId)! });
  const cameFrom = new Map<string, { previous: string; edgeId: string }>();
  while (queue.size) {
    const entry = queue.pop()!;
    const current = entry.id;
    if (entry.priority > (f.get(current) ?? Infinity) + EPSILON) continue;
    if (current === destinationId) return reconstruct(current, cameFrom, g, graph, options);
    for (const { edge, next } of links.get(current) ?? []) {
      if (options.bannedEdgeIds?.has(edge.id) || options.bannedNodeIds?.has(next)) continue;
      const nextNode = nodes.get(next)!;
      if (!nodeAllowed(nextNode, options)) continue;
      const cost = edgeCost(edge, options);
      if (!Number.isFinite(cost)) continue;
      const tentative = (g.get(current) ?? Infinity) + cost;
      if (tentative + EPSILON < (g.get(next) ?? Infinity)) {
        cameFrom.set(next, { previous: current, edgeId: edge.id }); g.set(next, tentative);
        const node = nodes.get(next)!;
        f.set(next, tentative + (useAStar ? heuristic(node, destination, profileOf(options)) : 0));
        queue.push({ id: next, priority: f.get(next)! });
      }
    }
  }
  return null;
}

function failure(code: RouteFailure['code'], message: string, details?: string[]): RouteFailure { return { ok: false, code, message, details }; }
function toRoute(path: PathCandidate, graph: NavigationGraph, options: RoutingOptions, origin: string, destination: string): NavigationRoute {
  const profile = profileOf(options);
  const nodeMap = new Map(graph.nodes.map(node => [node.id, node]));
  const edgeMap = new Map(graph.edges.map(edge => [edge.id, edge]));
  const accessible = path.edgeIds.every(id => edgeMap.get(id)?.accessible !== false) && path.nodeIds.every(id => nodeMap.get(id)?.accessible !== false);
  const route: NavigationRoute = {
    id: `route-${path.edgeIds.join('-') || 'direct'}`, organizationId: graph.organizationId, locationId: graph.locationId,
    originNodeId: origin, destinationNodeId: destination, nodeIds: path.nodeIds, edgeIds: path.edgeIds,
    distanceMeters: path.distanceMeters, durationSeconds: path.durationSeconds, cost: path.cost,
    profile, accessible, warnings: path.warnings, graphVersion: graph.version,
    conditionRevision: options.conditions?.revision ?? options.conditions?.updatedAt, instructions: [],
  };
  route.instructions = getInstructions(route, graph);
  return route;
}

export function getShortestPath(start: string, destination: string, graph: NavigationGraph): NavigationRoute | null {
  if (!validateNavigationGraph(graph).valid) return null;
  const path = searchPath(start, destination, graph, { profile: 'SHORTEST_DISTANCE' }, false);
  return path ? toRoute(path, graph, { profile: 'SHORTEST_DISTANCE' }, start, destination) : null;
}
export function getAccessibleRoute(start: string, destination: string, graph: NavigationGraph, options: RoutingOptions = {}): RouteResult {
  return getRoute(start, destination, graph, { ...options, profile: 'WHEELCHAIR_ACCESSIBLE', accessibilityMode: true });
}
export function getRoute(start: string, destination: string, graph: NavigationGraph, options: RoutingOptions = {}): RouteResult {
  const graphValidation = validateNavigationGraph(graph);
  if (!graphValidation.valid) return failure('INVALID_GRAPH', 'The navigation graph failed structural or organization-scope validation.', graphValidation.issues.filter(issue => issue.severity === 'ERROR').map(issue => issue.message));
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  if (!nodes.has(start)) return failure('UNKNOWN_ORIGIN', `Starting point "${start}" was not found in this navigation graph.`);
  if (!nodes.has(destination)) return failure('UNKNOWN_DESTINATION', `Destination "${destination}" was not found in this navigation graph.`);
  if (nodes.get(start)!.locationId !== graph.locationId || nodes.get(destination)!.locationId !== graph.locationId) return failure('CROSS_LOCATION', 'Both endpoints must belong to the same location graph.');
  if (start === destination) {
    const route = toRoute({ nodeIds: [start], edgeIds: [], cost: 0, distanceMeters: 0, durationSeconds: 0, warnings: [] }, graph, options, start, destination);
    return { ok: true, route, alternatives: [] };
  }
  const profile = profileOf(options);
  const path = searchPath(start, destination, graph, options, profile === 'SHORTEST_DISTANCE');
  if (!path) return failure(profile === 'WHEELCHAIR_ACCESSIBLE' || profile === 'STAIR_FREE' || options.accessibilityMode ? 'NO_ACCESSIBLE_PATH' : 'NO_PATH', 'No route satisfies the current graph, access and availability constraints.', ['Check temporary closures, access restrictions and accessibility requirements.']);
  const route = toRoute(path, graph, options, start, destination);
  const alternatives = options.maxAlternatives && options.maxAlternatives > 0 ? getAlternativeRoutes(start, destination, graph, { ...options, maxAlternatives: options.maxAlternatives }).filter(item => item.edgeIds.join('|') !== route.edgeIds.join('|')) : [];
  return { ok: true, route, alternatives };
}

export function getAlternativeRoutes(start: string, destination: string, graph: NavigationGraph, options: RoutingOptions = {}): NavigationRoute[] {
  if (!validateNavigationGraph(graph).valid) return [];
  const limit = Math.max(0, Math.min(5, options.maxAlternatives ?? 2));
  if (!limit) return [];
  const first = searchPath(start, destination, graph, options, profileOf(options) === 'SHORTEST_DISTANCE');
  if (!first) return [];
  const accepted: PathCandidate[] = [first], candidates = new Map<string, PathCandidate>();
  const samePrefix = (a: string[], b: string[], length: number) => a.slice(0, length).every((id, index) => id === b[index]);
  for (let k = 1; k <= limit; k++) {
    const previous = accepted[k - 1];
    if (!previous) break;
    for (let i = 0; i < previous.nodeIds.length - 1; i++) {
      const rootNodes = previous.nodeIds.slice(0, i + 1), rootEdges = previous.edgeIds.slice(0, i);
      const bannedEdgeIds = new Set<string>();
      for (const path of accepted) if (path.edgeIds.length > i && samePrefix(path.nodeIds, rootNodes, i + 1) && rootEdges.every((id, index) => path.edgeIds[index] === id)) bannedEdgeIds.add(path.edgeIds[i]);
      const bannedNodeIds = new Set(rootNodes.slice(0, -1));
      const spur = searchPath(rootNodes[rootNodes.length - 1], destination, graph, { ...options, bannedEdgeIds, bannedNodeIds }, false);
      if (!spur) continue;
      const nodeIds = [...rootNodes.slice(0, -1), ...spur.nodeIds], edgeIds = [...rootEdges, ...spur.edgeIds];
      if (new Set(nodeIds).size !== nodeIds.length) continue;
      const key = edgeIds.join('|');
      if (!candidates.has(key) && !accepted.some(path => path.edgeIds.join('|') === key)) {
        const edgeMap = new Map(graph.edges.map(edge => [edge.id, edge]));
        const distanceMeters = edgeIds.reduce((sum, id) => sum + (edgeMap.get(id)?.distanceMeters ?? 0), 0);
        const durationSeconds = edgeIds.reduce((sum, id) => { const edge = edgeMap.get(id); return sum + (edge ? edge.travelTimeSeconds ?? edge.distanceMeters / Math.max(0.1, options.walkingSpeedMetersPerSecond ?? DEFAULT_SPEED) : 0); }, 0);
        const full = searchPath(start, destination, graph, options, false);
        const cost = rootEdges.reduce((sum, id) => sum + edgeCost(edgeMap.get(id)!, options), 0) + spur.cost;
        candidates.set(key, { nodeIds, edgeIds, cost: Number.isFinite(cost) ? cost : (full?.cost ?? Infinity), distanceMeters, durationSeconds, warnings: spur.warnings });
      }
    }
    const next = [...candidates.values()].sort((a, b) => a.cost - b.cost)[0];
    if (!next) break;
    accepted.push(next); candidates.delete(next.edgeIds.join('|'));
  }
  return accepted.slice(1).map(path => toRoute(path, graph, options, start, destination));
}

export function calculateDistance(route: Pick<NavigationRoute, 'distanceMeters'>): number { return route.distanceMeters; }
export function estimateTravelTime(route: Pick<NavigationRoute, 'durationSeconds'>): number { return route.durationSeconds; }

export function getInstructions(route: Pick<NavigationRoute, 'nodeIds' | 'edgeIds'>, graph: NavigationGraph): RouteStep[] {
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
  return route.nodeIds.map((nodeId, index) => {
    const node = nodes.get(nodeId)!;
    const previous = index > 0 ? nodes.get(route.nodeIds[index - 1]) : undefined;
    const next = index < route.nodeIds.length - 1 ? nodes.get(route.nodeIds[index + 1]) : undefined;
    const incoming = index > 0 ? edges.get(route.edgeIds[index - 1]) : undefined;
    const outgoing = index < route.edgeIds.length ? edges.get(route.edgeIds[index]) : undefined;
    if (index === 0) return { nodeId, instruction: 'Start from ' + (node.label ?? 'your selected starting point') + '.', maneuver: 'START', floorId: node.floorId, buildingId: node.buildingId };
    if (index === route.nodeIds.length - 1) return { nodeId, instruction: 'You have arrived at ' + (node.label ?? 'your destination') + '.', maneuver: 'ARRIVE', floorId: node.floorId, buildingId: node.buildingId };
    if (incoming && ['ELEVATOR', 'STAIR', 'RAMP'].includes(incoming.kind)) {
      const direction = node.floorLevel !== undefined && previous?.floorLevel !== undefined
        ? node.floorLevel > previous.floorLevel ? 'up' : node.floorLevel < previous.floorLevel ? 'down' : 'to the connected level'
        : 'to the connected level';
      const targetFloor = node.floorLevel !== undefined ? ' to floor ' + node.floorLevel : '';
      const instruction = incoming.kind === 'ELEVATOR'
        ? 'Take the elevator ' + direction + targetFloor + '.'
        : incoming.kind === 'STAIR'
          ? 'Use the stairs ' + direction + targetFloor + '.'
          : 'Follow the ramp to the connected level' + targetFloor + '.';
      return { nodeId, edgeId: incoming.id, instruction, maneuver: 'CONNECTOR', floorId: node.floorId, buildingId: node.buildingId };
    }
    let maneuver: RouteStep['maneuver'] = 'STRAIGHT';
    let instruction = 'Continue straight toward ' + (node.label ?? 'the next junction') + '.';
    if (previous && next) {
      const ax = node.x - previous.x, ay = node.y - previous.y;
      const bx = next.x - node.x, by = next.y - node.y;
      const magnitude = Math.hypot(ax, ay) * Math.hypot(bx, by);
      if (magnitude > 0) {
        const cross = (ax * by - ay * bx) / magnitude;
        const dot = (ax * bx + ay * by) / magnitude;
        if (dot < 0.75 && Math.abs(cross) > 0.35) {
          maneuver = cross > 0 ? 'RIGHT' : 'LEFT';
          instruction = (maneuver === 'LEFT' ? 'Turn left' : 'Turn right') + (node.label ? ' at ' + node.label : ' at the next junction') + '.';
        }
      }
    }
    if (outgoing?.distanceMeters !== undefined && outgoing.distanceMeters > 0) {
      instruction += ' Then continue for ' + (outgoing.distanceMeters >= 100 ? Math.round(outgoing.distanceMeters) : Math.round(outgoing.distanceMeters * 10) / 10) + ' metres.';
    }
    return { nodeId, edgeId: incoming?.id, instruction, maneuver, distanceMeters: incoming?.distanceMeters, floorId: node.floorId, buildingId: node.buildingId };
  });
}

export function validateRoute(route: NavigationRoute, graph: NavigationGraph, options: RoutingOptions = {}): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  if (route.organizationId !== graph.organizationId || route.locationId !== graph.locationId) issues.push('Route and graph tenant/location scopes do not match.');
  if (route.nodeIds[0] !== route.originNodeId || route.nodeIds.at(-1) !== route.destinationNodeId) issues.push('Route endpoints do not match its node sequence.');
  if (route.edgeIds.length !== Math.max(0, route.nodeIds.length - 1)) issues.push('Route edge and node sequence lengths are inconsistent.');
  const nodeMap = new Map(graph.nodes.map(node => [node.id, node])), edgeMap = new Map(graph.edges.map(edge => [edge.id, edge]));
  for (let i = 0; i < route.nodeIds.length; i++) if (!nodeMap.has(route.nodeIds[i])) issues.push(`Route references missing node ${route.nodeIds[i]}.`);
  for (const id of route.nodeIds) {
    const node = nodeMap.get(id);
    if (node && !nodeAllowed(node, options)) issues.push(`Node ${id} is unavailable or restricted for this route profile.`);
  }
  for (let i = 0; i < route.edgeIds.length; i++) {
    const edge = edgeMap.get(route.edgeIds[i]);
    if (!edge) { issues.push(`Route references missing edge ${route.edgeIds[i]}.`); continue; }
    const a = route.nodeIds[i], b = route.nodeIds[i + 1];
    if (!(edge.fromNodeId === a && edge.toNodeId === b) && !(edge.bidirectional !== false && edge.fromNodeId === b && edge.toNodeId === a)) issues.push(`Edge ${edge.id} does not connect its adjacent route nodes.`);
    if (!Number.isFinite(edge.distanceMeters) || edge.distanceMeters < 0) issues.push(`Edge ${edge.id} has invalid distance.`);
    if (options.conditions?.blockedEdgeIds?.includes(edge.id) || options.conditions?.closedEdgeIds?.includes(edge.id)) issues.push(`Edge ${edge.id} is currently blocked.`);
    if (accessibilityOf(options).wheelchair && edge.accessible === false) issues.push(`Edge ${edge.id} is inaccessible.`);
    if (accessibilityOf(options).avoidStairs && edge.kind === 'STAIR') issues.push(`Edge ${edge.id} uses stairs against the selected profile.`);
  }
  return { valid: issues.length === 0, issues };
}

export function updateBlockedPaths(current: DynamicRouteConditions = {}, blockedEdgeIds: string[] = []): DynamicRouteConditions {
  return { ...current, blockedEdgeIds: [...new Set([...(current.blockedEdgeIds ?? []), ...blockedEdgeIds])], updatedAt: new Date().toISOString(), revision: String(Number(current.revision ?? 0) + 1) };
}
export function isRouteAffectedByConditions(route: NavigationRoute, conditions: DynamicRouteConditions): boolean {
  const blockedEdges = new Set([...(conditions.blockedEdgeIds ?? []), ...(conditions.closedEdgeIds ?? []), ...(conditions.restrictedEdgeIds ?? [])]);
  const blockedNodes = new Set([...(conditions.blockedNodeIds ?? []), ...(conditions.restrictedNodeIds ?? [])]);
  return route.edgeIds.some(id => blockedEdges.has(id)) || route.nodeIds.some(id => blockedNodes.has(id));
}

export function validateNavigationGraph(graph: NavigationGraph): GraphValidationResult {
  const issues: GraphValidationIssue[] = [], nodeMap = new Map<string, NavigationNode>();
  for (const node of graph.nodes) {
    if (nodeMap.has(node.id)) issues.push({ code: 'DUPLICATE_NODE', message: `Duplicate node id ${node.id}.`, nodeId: node.id, severity: 'ERROR' });
    nodeMap.set(node.id, node);
    if (node.organizationId !== graph.organizationId || node.locationId !== graph.locationId) issues.push({ code: 'SCOPE_MISMATCH', message: `Node ${node.id} belongs to a different organization or location.`, nodeId: node.id, severity: 'ERROR' });
    if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) issues.push({ code: 'INVALID_COORDINATE', message: `Node ${node.id} has invalid coordinates.`, nodeId: node.id, severity: 'ERROR' });
  }
  const edgeIds = new Set<string>(), degree = new Map(graph.nodes.map(node => [node.id, 0]));
  for (const edge of graph.edges) {
    if (edgeIds.has(edge.id)) issues.push({ code: 'DUPLICATE_EDGE', message: `Duplicate edge id ${edge.id}.`, edgeId: edge.id, severity: 'ERROR' });
    edgeIds.add(edge.id);
    if (!nodeMap.has(edge.fromNodeId) || !nodeMap.has(edge.toNodeId)) issues.push({ code: 'DANGLING_EDGE', message: `Edge ${edge.id} references a missing node.`, edgeId: edge.id, severity: 'ERROR' });
    if (edge.fromNodeId === edge.toNodeId) issues.push({ code: 'SELF_EDGE', message: `Edge ${edge.id} connects a node to itself.`, edgeId: edge.id, severity: 'ERROR' });
    if (!Number.isFinite(edge.distanceMeters) || edge.distanceMeters < 0) issues.push({ code: 'INVALID_DISTANCE', message: `Edge ${edge.id} has invalid distance.`, edgeId: edge.id, severity: 'ERROR' });
    if (edge.travelTimeSeconds !== undefined && (!Number.isFinite(edge.travelTimeSeconds) || edge.travelTimeSeconds < 0)) issues.push({ code: 'INVALID_TIME', message: `Edge ${edge.id} has invalid travel time.`, edgeId: edge.id, severity: 'ERROR' });
    if (edge.widthMeters !== undefined && (!Number.isFinite(edge.widthMeters) || edge.widthMeters < 0)) issues.push({ code: 'INVALID_WIDTH', message: `Edge ${edge.id} has invalid width.`, edgeId: edge.id, severity: 'ERROR' });
    if (nodeMap.has(edge.fromNodeId) && nodeMap.has(edge.toNodeId)) {
      const from = nodeMap.get(edge.fromNodeId)!, to = nodeMap.get(edge.toNodeId)!;
      if (from.organizationId !== to.organizationId || from.locationId !== to.locationId) issues.push({ code: 'CROSS_TENANT_EDGE', message: `Edge ${edge.id} crosses organization or location boundaries.`, edgeId: edge.id, severity: 'ERROR' });
      degree.set(from.id, (degree.get(from.id) ?? 0) + 1); degree.set(to.id, (degree.get(to.id) ?? 0) + 1);
    }
  }
  const isolatedNodeIds = [...degree.entries()].filter(([, count]) => count === 0).map(([id]) => id);
  for (const id of isolatedNodeIds) issues.push({ code: 'ISOLATED_NODE', message: `Node ${id} has no connections.`, nodeId: id, severity: 'WARNING' });
  const links = adjacency(graph), visited = new Set<string>(); let connectedComponentCount = 0;
  for (const node of graph.nodes) if (!visited.has(node.id)) {
    connectedComponentCount++; const stack = [node.id]; visited.add(node.id);
    while (stack.length) { const id = stack.pop()!; for (const { next } of links.get(id) ?? []) if (!visited.has(next)) { visited.add(next); stack.push(next); } }
  }
  return { valid: !issues.some(issue => issue.severity === 'ERROR'), issues, isolatedNodeIds, connectedComponentCount };
}
