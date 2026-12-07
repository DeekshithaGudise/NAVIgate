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

Prompt 4 is not complete: Prisma graph publication, map version lifecycle, full polygon geometry editing, source-specific raster/CAD registration, production dynamic-condition storage and live crowd/hazard feeds remain future work.
