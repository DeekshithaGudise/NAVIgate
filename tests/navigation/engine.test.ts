import test from 'node:test';
import assert from 'node:assert/strict';
import { getAccessibleRoute, getAlternativeRoutes, getRoute, getShortestPath, isRouteAffectedByConditions, updateBlockedPaths, validateNavigationGraph } from '../../src/services/navigation/engine';
import { blueprintToMeters, calculateScale, haversineDistanceMeters, metersToBlueprint } from '../../src/services/spatial/coordinates';
import { buildTopologyCandidates, addVerifiedConnection } from '../../src/services/topology/topology';
import type { NavigationGraph } from '../../src/services/navigation/types';

const graph: NavigationGraph = {
  organizationId: 'nmit-demo', locationId: 'nmit-campus', version: '1',
  nodes: [
    { id: 'a', organizationId: 'nmit-demo', locationId: 'nmit-campus', buildingId: 'bs-block', floorId: 'ground-floor', floorLevel: 0, kind: 'ENTRANCE', label: 'BS Block Entrance', x: 0, y: 0, coordinateUnits: 'METERS', accessible: true },
    { id: 'b', organizationId: 'nmit-demo', locationId: 'nmit-campus', buildingId: 'bs-block', floorId: 'ground-floor', floorLevel: 0, kind: 'JUNCTION', label: 'ISE Department Junction', x: 5, y: 0, coordinateUnits: 'METERS', accessible: true },
    { id: 'c', organizationId: 'nmit-demo', locationId: 'nmit-campus', buildingId: 'bs-block', floorId: 'ground-floor', kind: 'JUNCTION', label: 'Library Junction', x: 0, y: 8, coordinateUnits: 'METERS', accessible: true },
    { id: 'd', organizationId: 'nmit-demo', locationId: 'nmit-campus', buildingId: 'bs-block', floorId: 'first-floor', floorLevel: 1, kind: 'ELEVATOR', label: 'First Floor Elevator', x: 5, y: 0, coordinateUnits: 'LOCAL', accessible: true },
    { id: 'e', organizationId: 'nmit-demo', locationId: 'nmit-campus', buildingId: 'bs-block', floorId: 'first-floor', floorLevel: 1, kind: 'DESTINATION', label: 'ISE Labs', x: 15, y: 0, coordinateUnits: 'LOCAL', accessible: true },
  ],
  edges: [
    { id: 'ab', fromNodeId: 'a', toNodeId: 'b', kind: 'CORRIDOR', distanceMeters: 5, travelTimeSeconds: 5, accessible: true },
    { id: 'bd', fromNodeId: 'b', toNodeId: 'd', kind: 'ELEVATOR', distanceMeters: 3, travelTimeSeconds: 12, accessible: true },
    { id: 'de', fromNodeId: 'd', toNodeId: 'e', kind: 'CORRIDOR', distanceMeters: 10, travelTimeSeconds: 10, accessible: true },
    { id: 'ac', fromNodeId: 'a', toNodeId: 'c', kind: 'CORRIDOR', distanceMeters: 8, travelTimeSeconds: 4, accessible: true },
    { id: 'ce', fromNodeId: 'c', toNodeId: 'e', kind: 'STAIR', distanceMeters: 8, travelTimeSeconds: 8, accessible: true },
  ],
};

test('Dijkstra returns the shortest-distance path through the NMIT sample building and floors', () => {
  const route = getShortestPath('a', 'e', graph);
  assert.ok(route);
  assert.equal(route.distanceMeters, 16);
  assert.deepEqual(route.nodeIds, ['a', 'c', 'e']);
});
test('A* route service returns a valid route and fastest profile uses travel time', () => {
  const result = getRoute('a', 'e', graph, { profile: 'FASTEST' });
  assert.equal(result.ok, true);
  if (result.ok) { assert.deepEqual(result.route.nodeIds, ['a', 'c', 'e']); assert.equal(result.route.durationSeconds, 12); }
});
test('wheelchair profile excludes inaccessible stair connection and returns an accessible alternative', () => {
  const result = getAccessibleRoute('a', 'e', graph);
  assert.equal(result.ok, true);
  if (result.ok) assert.ok(!result.route.edgeIds.includes('ce'));
});
test('blocked paths trigger a different route and route-impact detection', () => {
  const original = getRoute('a', 'e', graph);
  assert.equal(original.ok, true);
  if (!original.ok) return;
  const conditions = updateBlockedPaths({}, ['ac']);
  assert.equal(isRouteAffectedByConditions(original.route, conditions), true);
  const rerouted = getRoute('a', 'e', graph, { conditions });
  assert.equal(rerouted.ok, true);
  if (rerouted.ok) assert.ok(!rerouted.route.edgeIds.includes('ac'));
});
test('alternative route generation returns a distinct path when one exists', () => {
  const alternatives = getAlternativeRoutes('a', 'e', graph, { maxAlternatives: 2 });
  assert.ok(alternatives.length >= 1);
  assert.notDeepEqual(alternatives[0].edgeIds, getShortestPath('a', 'e', graph)?.edgeIds);
});
test('graph validator catches cross-organization nodes and dangling graph scope', () => {
  const invalid = { ...graph, nodes: [...graph.nodes, { ...graph.nodes[0], id: 'foreign', organizationId: 'other-org' }] };
  assert.equal(validateNavigationGraph(invalid).valid, false);
  const route = getRoute('a', 'e', invalid);
  assert.equal(route.ok, false);
  if (!route.ok) assert.equal(route.code, 'INVALID_GRAPH');
});
test('coordinate calibration round-trips and known-distance scale is computed', () => {
  const scale = calculateScale({ source: { x: 100, y: 0 }, knownDistanceMeters: 20 });
  assert.equal(scale.valid, true); assert.equal(scale.metersPerUnit, 0.2);
  const reference = { originX: 10, originY: 20, rotationDegrees: 90, metersPerUnit: 0.5, units: 'PIXEL' as const };
  const point = { x: 30, y: 20 }, converted = blueprintToMeters(point, reference), restored = metersToBlueprint(converted, reference);
  assert.ok(Math.abs(restored.x - point.x) < 1e-8); assert.ok(Math.abs(restored.y - point.y) < 1e-8);
  assert.ok(haversineDistanceMeters({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 0.001 }) > 100);
});
test('topology creates review-only nodes and requires explicit verified edges', () => {
  const elements = [{ id: 'room-1', kind: 'ROOM' as const, label: 'Room 1', x: 0, y: 0, width: 10, height: 10, rotation: 0, floor: 'g', category: 'room', visible: true }, { id: 'door-1', kind: 'DOOR' as const, label: 'Door 1', x: 10, y: 4, width: 2, height: 2, rotation: 0, floor: 'g', category: 'access', visible: true }];
  const candidate = buildTopologyCandidates(elements, { organizationId: 'tenant-2', locationId: 'site-2' });
  assert.equal(candidate.requiresReview, true); assert.equal(candidate.graph.edges.length, 0);
  const connected = addVerifiedConnection(candidate.graph, { id: 'edge-1', fromNodeId: candidate.graph.nodes[0].id, toNodeId: candidate.graph.nodes[1].id, kind: 'DOOR', distanceMeters: 1 });
  assert.equal(connected.edges.length, 1);
});

test('the same engine routes an unrelated organization dataset without campus-specific assumptions', () => {
  const other: NavigationGraph = {
    organizationId: 'hospital-network', locationId: 'city-hospital',
    nodes: [
      { id: 'lobby', organizationId: 'hospital-network', locationId: 'city-hospital', buildingId: 'tower-a', floorId: 'ground', kind: 'ENTRANCE', x: 0, y: 0 },
      { id: 'ward', organizationId: 'hospital-network', locationId: 'city-hospital', buildingId: 'tower-b', floorId: 'level-3', kind: 'DESTINATION', x: 1, y: 1 },
    ],
    edges: [{ id: 'skybridge', fromNodeId: 'lobby', toNodeId: 'ward', kind: 'CONNECTOR', distanceMeters: 42, travelTimeSeconds: 50, accessible: true }],
  };
  const result = getRoute('lobby', 'ward', other);
  assert.equal(result.ok, true);
  if (result.ok) { assert.equal(result.route.organizationId, 'hospital-network'); assert.equal(result.route.distanceMeters, 42); }
});

test('restricted areas are excluded unless the caller has an explicitly matching access tag', () => {
  const restricted: NavigationGraph = {
    ...graph,
    edges: graph.edges.map(edge => edge.id === 'ab' ? { ...edge, restricted: true, accessTags: ['staff'] } : edge),
  };
  const conditions = { blockedEdgeIds: ['ac', 'ce'] };
  const publicRoute = getRoute('a', 'e', restricted, { conditions });
  assert.equal(publicRoute.ok, false);
  const staffRoute = getRoute('a', 'e', restricted, { accessTags: ['staff'], conditions });
  assert.equal(staffRoute.ok, true);
  if (staffRoute.ok) assert.ok(staffRoute.route.edgeIds.includes('ab'));
});
test('accessible routing reports a clear failure when every available connection is inaccessible', () => {
  const inaccessible: NavigationGraph = { ...graph, edges: graph.edges.map(edge => ({ ...edge, accessible: false })) };
  const result = getAccessibleRoute('a', 'e', inaccessible);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'NO_ACCESSIBLE_PATH');
});

test('Dijkstra traverses a large organization-neutral graph without recursive stack growth', () => {
  const nodes = Array.from({ length: 1200 }, (_, index) => ({
    id: `n-${index}`, organizationId: 'large-tenant', locationId: 'large-site',
    kind: index === 0 ? 'ENTRANCE' as const : index === 1199 ? 'DESTINATION' as const : 'JUNCTION' as const,
    x: index, y: 0, coordinateUnits: 'METERS' as const,
  }));
  const edges = Array.from({ length: 1199 }, (_, index) => ({
    id: `e-${index}`, fromNodeId: `n-${index}`, toNodeId: `n-${index + 1}`,
    kind: 'CORRIDOR' as const, distanceMeters: 1,
  }));
  const large: NavigationGraph = { organizationId: 'large-tenant', locationId: 'large-site', nodes, edges };
  const route = getShortestPath('n-0', 'n-1199', large);
  assert.ok(route);
  assert.equal(route.distanceMeters, 1199);
  assert.equal(route.nodeIds.length, 1200);
});

test('low-crowd profile uses supplied crowd costs without inventing sensor data', () => {
  const result = getRoute('a', 'e', graph, { profile: 'LOW_CROWD', conditions: { crowdCosts: { ac: 100 } } });
  assert.equal(result.ok, true);
  if (result.ok) assert.ok(result.route.edgeIds.includes('ab'));
});
test('accessible route instructions identify the elevator transition', () => {
  const result = getAccessibleRoute('a', 'e', graph);
  assert.equal(result.ok, true);
  if (result.ok) {
    const connector = result.route.instructions.find(step => step.maneuver === 'CONNECTOR');
    assert.ok(connector);
    assert.match(connector.instruction, /elevator/i);
  }
});
