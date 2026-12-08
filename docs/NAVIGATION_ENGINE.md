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
- Graph publication now creates version-scoped Prisma NavigationNode/NavigationEdge rows transactionally after administrator review. Prior versions are archived, retained as snapshots and can be restored as a new published version. Published graph versions are aggregated at the location endpoint.
- The current administrator gate is a server-side shared secret (`NAVIGATE_ADMIN_TOKEN`) because user authentication/RBAC is not yet implemented. Treat this as a controlled development/admin bootstrap, not production multi-user authorization.
- Publication supports explicitly declared METERS/FEET vector coordinates and WGS84 DEGREES coordinates (with geodesic edge lengths). Generic DXF DRAWING_UNITS are blocked until an administrator declares the actual source unit as METERS or FEET. Pixel scale is never applied to CAD coordinates, and automatic CAD unit detection/non-standard drawing scale calibration remain future work.
- Live crowd sensors, hazard feeds, production dynamic-condition storage and turn-by-turn geometry-derived bearings are not implemented.
- Emergency evacuation profile is an extensible scoring profile only and is not certified for life-safety use.

## Tests

Run `npm test` for the TypeScript node:test suite. The tests include a representative NMIT sample campus graph (BS Block, ground/first floor, ISE and library destinations) plus an independent synthetic hospital organization graph. Neither dataset is required by the engine; organization and location identifiers are supplied by each caller.

## Graph publication API
- PUT /api/blueprints/:id/studio saves a validated draft and creates/updates its DRAFT MapVersion when associated with a database location.
- POST /api/blueprints/:id/review marks the latest saved version REVIEWED after server-side scope, unit, connectivity and graph checks.
- POST /api/blueprints/:id/publish transactionally creates version-scoped NavigationNode/NavigationEdge rows and marks the version PUBLISHED.
- GET /api/blueprints/:id/versions lists version metadata.
- POST /api/blueprints/:id/versions/:version/rollback republishes a historical snapshot as a new version.
- GET /api/locations/:id/navigation-graph returns the aggregate graph from currently published blueprint versions.

Review, publish and rollback require the x-navigate-admin-token header matching the API server's NAVIGATE_ADMIN_TOKEN. The web editor asks the administrator to enter this value for each action and does not persist it. Configure HTTPS and replace the shared-token bootstrap with organization-scoped authentication/RBAC before public production use.

For development, apply the updated Prisma schema with npm run db:push; this repository does not yet have a baseline migration history. Do not treat db:push as a production migration strategy.
