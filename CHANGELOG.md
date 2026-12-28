# Changelog
## 0.1.0 — Project foundation
- Established React + TypeScript + Vite + Tailwind client.
- Added React Router, Zustand and Lucide React.
- Added Express API foundation and Prisma/PostgreSQL schema.
- Defined reusable universal domain interfaces.
- Added isolated NMIT demonstration seed data.
- Added architecture and data-model documentation.
- Added light, map-first starter workspace and placeholder routes.

## Not included yet
Blueprint ingestion/processing, graph extraction, route computation, authentication, persistent file storage, PostGIS integration and production deployment are future milestones.
## 0.2.0 — Blueprint ingestion foundation
- Added multi-file blueprint upload UI and API for PDF, PNG/JPG, SVG, DXF and GeoJSON.
- Added original/processed storage separation and structured processing JSON.
- Added PDF text extraction, raster OCR, SVG sanitization/text extraction, DXF bounds inspection and GeoJSON normalization.
- Added scale/orientation calibration, manual setup, candidate review and location/building/floor association.
- Added PostgreSQL blueprint persistence when a location is selected.
- Documented confidence limits and remaining manual-review requirements.

## Prompt 3 — Blueprint Intelligence Studio
- Added an interactive normalized SVG map editor with floor switching, editing tools, layers, undo/redo, zoom/pan and validated draft persistence.
- Added explicit graph-draft review for selected vector linework and manual verified passage connections.
- Added server-side validation for map and graph draft payloads.

## Prompt 4 — Spatial intelligence and pathfinding (in progress)
- Added calibrated blueprint/local-to-metre coordinate transforms and outdoor Haversine distance.
- Added review-only topology candidate generation; physical passages are never inferred from visual proximity.
- Added organization/location-scoped graph contracts and a framework-independent TypeScript routing engine.
- Added A* and Dijkstra search backed by a binary min-heap, alternative route candidates, route instructions and graph/route validation.
- Added shortest-distance, fastest, wheelchair-accessible, stair-free, low-crowd and emergency-evacuation profile foundations.
- Added temporary blocked/closed/restricted path overlays and route-impact detection.
- Added NMIT sample-campus and independent synthetic-organization tests, plus CI test execution.

- Added administrator-gated draft review and transactional publication into version-scoped Prisma NavigationNode/NavigationEdge records.
- Added MapVersion lifecycle (DRAFT → REVIEWED → PUBLISHED → ARCHIVED), immutable snapshots, version history and rollback as a new published version.
- Added a location endpoint that aggregates the currently published blueprint graphs, plus a client service that feeds published graphs into the reusable route engine.
- Added source-unit validation and geodesic distance conversion for WGS84 GeoJSON, plus direct metre/feet conversions. DXF drawing units require an explicit METERS/FEET declaration; pixel scale is never applied to CAD coordinates.
- Added tests for geographic/feet conversions, disconnected graphs, invalid connections and calibration requirements.
- Added server-side administrator token gate (NAVIGATE_ADMIN_TOKEN) for review, publish and rollback. This is a temporary bootstrap control, not full user authentication/RBAC.

Prompt 4 remains in progress: cross-floor connector authoring, graph-wide multi-blueprint editing, full polygon/freehand geometry, calibrated raster/CAD coordinate registration, persistent dynamic conditions, live crowd/hazard feeds and production identity/RBAC remain outstanding.
