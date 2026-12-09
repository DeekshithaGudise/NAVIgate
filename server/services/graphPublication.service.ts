import { Prisma } from '@prisma/client';
import type { NavigationEdgeKind, NavigationNodeKind } from '../../src/services/navigation/types.js';
import { prisma } from '../models/prisma.js';

export interface StoredGraphDraft {
  version: 1;
  coordinateSpace: 'BLUEPRINT_LOCAL';
  sourceUnits: string;
  reviewStatus: 'DRAFT';
  nodes: Array<{ id: string; label: string; kind: NavigationNodeKind; x: number; y: number }>;
  edges: Array<{ id: string; fromNodeId: string; toNodeId: string; kind: NavigationEdgeKind; distance: number; accessible: boolean; bidirectional: boolean }>;
}
export interface BlueprintCalibration {
  locationId?: string;
  buildingId?: string;
  floorId?: string;
  units?: string;
  manualSetup?: boolean;
  buildingBoundaryConfirmed?: boolean;
}
export interface PreparedGraph {
  organizationId: string;
  locationId: string;
  nodes: Array<{ sourceId: string; kind: NavigationNodeKind; x: number; y: number; latitude?: number; longitude?: number; label: string; accessible: boolean }>;
  edges: Array<{ sourceId: string; fromSourceId: string; toSourceId: string; kind: NavigationEdgeKind; distanceMeters: number; accessible: boolean; bidirectional: boolean; travelTimeSeconds: number }>;
}
const allowedUnits = new Set(['METERS', 'FEET', 'DEGREES']);
const nodeKinds = new Set(['ENTRANCE', 'JUNCTION', 'DESTINATION', 'ELEVATOR', 'STAIR', 'RAMP', 'EXIT', 'TRANSIT']);
const edgeKinds = new Set(['CORRIDOR', 'DOOR', 'STAIR', 'ELEVATOR', 'RAMP', 'OUTDOOR_PATH', 'CONNECTOR']);
function haversine(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = (value: number) => value * Math.PI / 180;
  const dLat = rad(b.latitude - a.latitude), dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371008.8 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
export function prepareGraphForPublication(draft: StoredGraphDraft, calibration: BlueprintCalibration, scope: { organizationId: string; locationId: string }): PreparedGraph {
  if (!draft || draft.version !== 1 || draft.coordinateSpace !== 'BLUEPRINT_LOCAL' || draft.reviewStatus !== 'DRAFT' || !Array.isArray(draft.nodes) || !Array.isArray(draft.edges)) throw new Error('The saved graph draft format is invalid.');
  if (!calibration || calibration.locationId !== scope.locationId || !calibration.buildingId || !calibration.floorId) throw new Error('Associate this blueprint with a location, building and floor before publishing.');
  const units = String(calibration.units ?? '').toUpperCase();
  if (calibration.buildingBoundaryConfirmed !== true) throw new Error('Confirm the building boundary before publishing.');
  if (!allowedUnits.has(units) || String(draft.sourceUnits).toUpperCase() !== units) {
    throw new Error('Graph source units and confirmed calibration units must match. Geographic GeoJSON must be calibrated as DEGREES. CAD drawing units need an explicit source-unit calibration before publishing.');
  }
  if (draft.nodes.length < 2 || draft.edges.length < 1 || draft.nodes.length > 2000 || draft.edges.length > 5000) throw new Error('A publishable graph needs 2–2,000 nodes and 1–5,000 edges.');
  const ids = new Set<string>();
  for (const node of draft.nodes) {
    if (!node || typeof node.id !== 'string' || !/^[A-Za-z0-9._:-]{1,100}$/.test(node.id) || ids.has(node.id) || typeof node.label !== 'string' || !node.label.trim() || node.label.length > 160 || !nodeKinds.has(node.kind) || !Number.isFinite(node.x) || !Number.isFinite(node.y)) throw new Error('Graph contains an invalid, duplicate or unlabelled node.');
    if (units === 'DEGREES' && (node.x < -180 || node.x > 180 || node.y < -90 || node.y > 90)) throw new Error('Geographic node coordinates must be valid longitude/latitude values.');
    ids.add(node.id);
  }
  const edgeIds = new Set<string>(), degree = new Map(draft.nodes.map(node => [node.id, 0]));
  for (const edge of draft.edges) {
    if (!edge || typeof edge.id !== 'string' || !/^[A-Za-z0-9._:-]{1,100}$/.test(edge.id) || edgeIds.has(edge.id) || !ids.has(edge.fromNodeId) || !ids.has(edge.toNodeId) || edge.fromNodeId === edge.toNodeId || !edgeKinds.has(edge.kind) || !Number.isFinite(edge.distance) || edge.distance <= 0 || typeof edge.accessible !== 'boolean' || typeof edge.bidirectional !== 'boolean') throw new Error('Graph contains an invalid or dangling connection.');
    edgeIds.add(edge.id); degree.set(edge.fromNodeId, (degree.get(edge.fromNodeId) ?? 0) + 1); degree.set(edge.toNodeId, (degree.get(edge.toNodeId) ?? 0) + 1);
  }
  if ([...degree.values()].some(value => value === 0)) throw new Error('Every published node must connect to at least one passage.');
  const links = new Map(draft.nodes.map(node => [node.id, [] as string[]]));
  for (const edge of draft.edges) { links.get(edge.fromNodeId)!.push(edge.toNodeId); links.get(edge.toNodeId)!.push(edge.fromNodeId); }
  const visited = new Set<string>(), stack = [draft.nodes[0].id]; visited.add(stack[0]);
  while (stack.length) for (const next of links.get(stack.pop()!) ?? []) if (!visited.has(next)) { visited.add(next); stack.push(next); }
  if (visited.size !== draft.nodes.length) throw new Error('The graph has disconnected sections. Connect all nodes before publishing.');
  const factor = units === 'FEET' ? 0.3048 : 1;
  const nodes = draft.nodes.map(node => ({
    sourceId: node.id, kind: node.kind, x: units === 'DEGREES' ? node.x : node.x * factor,
    y: units === 'DEGREES' ? node.y : node.y * factor,
    ...(units === 'DEGREES' ? { latitude: node.y, longitude: node.x } : {}),
    label: node.label.trim(), accessible: true,
  }));
  const nodeById = new Map(nodes.map(node => [node.sourceId, node]));
  const edges = draft.edges.map(edge => {
    const from = nodeById.get(edge.fromNodeId)!, to = nodeById.get(edge.toNodeId)!;
    const distanceMeters = units === 'DEGREES'
      ? haversine({ latitude: from.y, longitude: from.x }, { latitude: to.y, longitude: to.x })
      : edge.distance * factor;
    if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) throw new Error(`Connection ${edge.id} has no measurable real-world length.`);
    return { sourceId: edge.id, fromSourceId: edge.fromNodeId, toSourceId: edge.toNodeId, kind: edge.kind, distanceMeters, accessible: edge.accessible, bidirectional: edge.bidirectional, travelTimeSeconds: distanceMeters / 1.25 };
  });
  return { organizationId: scope.organizationId, locationId: scope.locationId, nodes, edges };
}
export async function saveDraftVersion(blueprintId: string, locationId: string, draft: StoredGraphDraft) {
  return prisma.$transaction(async tx => {
    const latest = await tx.mapVersion.findFirst({ where: { blueprintId }, orderBy: { version: 'desc' } });
    if (latest && (latest.status === 'DRAFT' || latest.status === 'REVIEWED')) {
      return tx.mapVersion.update({ where: { id: latest.id }, data: { status: 'DRAFT', snapshot: { draft } as unknown as Prisma.InputJsonValue } });
    }
    return tx.mapVersion.create({ data: { blueprintId, locationId, version: (latest?.version ?? 0) + 1, status: 'DRAFT', snapshot: { draft } as unknown as Prisma.InputJsonValue } });
  });
}
export async function markVersionReviewed(versionId: string, graph: PreparedGraph, draft: StoredGraphDraft, calibration: BlueprintCalibration) {
  return prisma.mapVersion.update({ where: { id: versionId }, data: { status: 'REVIEWED', snapshot: { draft, graph, calibration } as unknown as Prisma.InputJsonValue } });
}
async function createPublishedRows(tx: Prisma.TransactionClient, versionId: string, graph: PreparedGraph, scope: { buildingId: string; floorId: string }) {
  const idBySource = new Map<string, string>();
  for (const node of graph.nodes) idBySource.set(node.sourceId, `${versionId}:${node.sourceId}`);
  await tx.navigationNode.createMany({ data: graph.nodes.map(node => ({
    id: idBySource.get(node.sourceId)!, locationId: graph.locationId, buildingId: scope.buildingId, floorId: scope.floorId,
    kind: node.kind, x: node.x, y: node.y, latitude: node.latitude, longitude: node.longitude, label: node.label, accessible: node.accessible, mapVersionId: versionId,
  })) });
  await tx.navigationEdge.createMany({ data: graph.edges.map(edge => ({
    id: `${versionId}:${edge.sourceId}`, fromNodeId: idBySource.get(edge.fromSourceId)!, toNodeId: idBySource.get(edge.toSourceId)!,
    kind: edge.kind, distanceMeters: edge.distanceMeters, bidirectional: edge.bidirectional, accessible: edge.accessible,
    travelTimeSeconds: edge.travelTimeSeconds, mapVersionId: versionId,
  })) });
}
export async function publishReviewedVersion(versionId: string, graph: PreparedGraph, scope: { buildingId: string; floorId: string }) {
  return prisma.$transaction(async tx => {
    const version = await tx.mapVersion.findUnique({ where: { id: versionId }, include: { blueprint: { select: { replacesBlueprintId: true } } } });
    if (!version || version.status !== 'REVIEWED') throw new Error('Only a reviewed graph version can be published.');
    await tx.mapVersion.updateMany({ where: { blueprintId: version.blueprintId, status: 'PUBLISHED' }, data: { status: 'ARCHIVED' } });
    if (version.blueprint.replacesBlueprintId) await tx.mapVersion.updateMany({ where: { blueprintId: version.blueprint.replacesBlueprintId, status: 'PUBLISHED' }, data: { status: 'ARCHIVED' } });
    await createPublishedRows(tx, versionId, graph, scope);
    const published = await tx.mapVersion.update({ where: { id: versionId }, data: { status: 'PUBLISHED', publishedAt: new Date(), snapshot: { graph } as unknown as Prisma.InputJsonValue } });
    await tx.blueprint.update({ where: { id: version.blueprintId }, data: { status: 'READY' } });
    return published;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
export async function createRollbackVersion(blueprintId: string, locationId: string, targetVersion: number, graph: PreparedGraph, scope: { buildingId: string; floorId: string }) {
  return prisma.$transaction(async tx => {
    const target = await tx.mapVersion.findUnique({ where: { blueprintId_version: { blueprintId, version: targetVersion } } });
    if (!target || !['PUBLISHED', 'ARCHIVED'].includes(target.status)) throw new Error('The requested historical version does not exist or was never published.');
    const latest = await tx.mapVersion.findFirst({ where: { blueprintId }, orderBy: { version: 'desc' } });
    await tx.mapVersion.updateMany({ where: { blueprintId, status: 'PUBLISHED' }, data: { status: 'ARCHIVED' } });
    const next = await tx.mapVersion.create({ data: {
      blueprintId, locationId, version: (latest?.version ?? 0) + 1, status: 'PUBLISHED', publishedAt: new Date(),
      snapshot: { graph, rollbackOfVersion: targetVersion } as unknown as Prisma.InputJsonValue,
    } });
    await createPublishedRows(tx, next.id, graph, scope);
    await tx.blueprint.update({ where: { id: blueprintId }, data: { status: 'READY' } });
    return next;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
