# Spatial intelligence and navigation engine

## Current implementation

- `src/services/spatial/coordinates.ts` provides known-distance scale calculation, calibrated blueprint/local-to-metre transforms, inverse transforms and geographic Haversine distance.
- `src/services/topology/topology.ts` creates review-only candidate nodes from editable map elements. It intentionally creates no edges from visual proximity. `addVerifiedConnection` requires explicit, administrator-verified connections.
- `src/services/navigation/types.ts` defines organization/location-scoped graph contracts, routing profiles, accessibility preferences and dynamic condition overlays.
- `src/services/navigation/engine.ts` provides Dijkstra, A* search, shortest/fastest/accessibility routing, alternative route candidates, instructions, distance/time helpers, route validation, graph validation and blocked-path overlays.

## Coordinate rules

Distances and travel times are metres and seconds. Blueprint coordinates are not assumed to be metres. Use a per-floor calibration reference before converting local blueprint coordinates. Geographic coordinates are handled separately; Haversine distance is available for outdoor point-to-point measurements. Do not compare uncalibrated local coordinates from different floors or buildings.

## Topology safety

The topology builder emits candidate nodes only. It does not infer walkable edges from room overlap, corridor proximity or visual linework. Every traversable edge must be explicitly reviewed and added with a measured positive distance. Cross-floor and cross-building edges are supported by the shared graph contract, but must be attached to a verified physical connector or outdoor link.

## Routing

The engine is framework-independent and has no React imports. A graph is scoped to one organization and one location; it may contain multiple buildings, floors and outdoor nodes. Edges support distance, estimated time, accessibility, width, slope, restrictions, access tags and crowd penalties. Temporary closures are passed through `DynamicRouteConditions` and never mutate the base graph.

Available profiles: shortest distance, fastest, wheelchair accessible, stair-free, low crowd (uses supplied crowd costs only), and emergency evacuation (future-ready; not safety-certified).

## Current limitations

- The current editor persists normalized rectangle-like map elements. Polygon/freehand geometry and source-specific raster/CAD registration remain future work.
- The topology builder currently creates centre-point candidates; doors/corridor intersection snapping and geometry-derived passage proposals are not implemented.
- Graph draft persistence is still the existing blueprint JSON review workflow. A transactional, tenant-authorized publisher into Prisma NavigationNode/NavigationEdge and versioned publication lifecycle is not implemented yet.
- Live crowd sensors, hazard feeds, production dynamic-condition storage and turn-by-turn geometry-derived bearings are not implemented.
- Emergency evacuation profile is an extensible scoring profile only and is not certified for life-safety use.

## Tests

Run `npm test` for the TypeScript node:test suite. The tests include a representative NMIT sample campus graph (BS Block, ground/first floor, ISE and library destinations) plus an independent synthetic hospital organization graph. Neither dataset is required by the engine; organization and location identifiers are supplied by each caller.
