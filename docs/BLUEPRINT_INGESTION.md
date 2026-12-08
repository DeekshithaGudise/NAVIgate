# Blueprint ingestion and processing

## Supported inputs
- PDF: page dimensions and selectable text are extracted with PDF.js. The original PDF remains available as the review preview. Scanned PDFs without text are flagged for manual setup; automatic PDF raster OCR is not yet enabled.
- PNG/JPG/JPEG: image dimensions and OCR text are extracted. Image pixel limits are enforced by Sharp.
- SVG: dimensions and text labels are extracted; a sanitized SVG derivative is written separately for safe downstream preview/rendering.
- DXF: CAD entities are parsed and drawing bounds are estimated. The current first pass flags CAD geometry for human review; it is not a complete CAD layer-to-room topology converter.
- GeoJSON: Feature, FeatureCollection and supported geometry objects are normalized to a FeatureCollection; coordinate bounds are derived from the source geometry.

## Upload and storage
`POST /api/blueprints/upload` accepts multipart form data with repeated `files` fields (maximum 12 files, 35 MB each). Each source is written to `uploads/original/`. A normalized JSON record is written to `uploads/processed/`. Upload responses include per-file success and failure results so one malformed file does not hide successful imports.

`GET /api/blueprints/:id` returns the processed representation. `PUT /api/blueprints/:id/calibration` stores user review and calibration. If a valid location and floor are selected, the calibrated blueprint is also created/updated in PostgreSQL through Prisma. A floor can have one associated blueprint in this initial schema.

## Calibration
- Each blueprint retains its own coordinate reference, orientation and scale.
- Real-world scale is computed as known distance in metres divided by measured pixel distance.
- Unknown scale remains unknown until the user supplies calibration. Manual setup is an explicit supported outcome.
- Building/floor association is selected from the location API.
- Entrance and exit labels and boundary confirmation are stored in the calibration review. Point-level annotation and polygon editing are a follow-on map editor milestone.

## Detection and confidence
OCR and source metadata are candidate extraction only. Extracted text labels are assigned low confidence and `reviewRequired: true`. GeoJSON geometry is retained structurally. DXF currently reports parsed extents and entity count but does not infer a trustworthy walkable graph. The system does not automatically publish detected rooms, walls or corridors as routeable features. Human review is mandatory.

## Operational notes
- Set `DATABASE_URL`, `API_PORT`, `CLIENT_ORIGIN`, and `VITE_API_BASE_URL` in `.env`.
- The `uploads/` directory is local development storage. Production should replace it with private object storage, signed access URLs, retention controls and malware scanning.
- OCR is CPU-intensive; production processing should run in a background job queue with quotas and timeouts.
- Do not expose the local upload directory publicly in a production deployment. The current static upload route is for local development previews only.
## Prompt 3 — Blueprint Intelligence Studio (graph draft phase)
The blueprint review screen now includes a navigation graph draft editor for existing vector linework:
- GeoJSON/DXF-derived LineString and MultiLineString features are listed as candidates. The reviewer must explicitly select which lines represent walkable centre-lines; walls and unclassified lines are never automatically treated as paths.
- Selected line vertices become editable blueprint-local graph nodes. Consecutive vertices become corridor draft edges. Coincident vertices are merged using a five-decimal coordinate key.
- Node labels, node kinds and local x/y coordinates can be edited, and manual nodes can be added or removed. The client checks node/edge references, positive edge lengths and disconnected nodes before saving.
- `PUT /api/blueprints/:id/studio` validates node/edge structure and stores a versioned `studioDraft` in the processed blueprint JSON. Drafts are capped at 2,000 nodes and 5,000 edges.

This is a **draft graph editor**, not a graph publisher. Distances are in source coordinate units and are not advertised as metres until a proper coordinate transform is applied. The current milestone does not provide raster wall/room segmentation, point-and-click polygon drawing, topology repair, intersection snapping beyond exact rounded coordinate matches, Prisma NavigationNode/NavigationEdge publication, or route execution. Human verification remains mandatory.


## Prompt 3 — Interactive map editor (editable-map draft phase)
The blueprint review workspace now includes a browser-based SVG editing canvas:
- Displays the uploaded PNG/JPG/SVG source as a reference where available; vector-only and PDF workflows can use the normalized grid canvas and the separate extracted-vector review.
- Provides zoom controls, fit/reset, pointer panning, fullscreen, grid visibility, undo/redo, element visibility layers, and a floor/building label.
- Supports placing rooms, corridors, parking areas, entrances, exits, doors, stairs, elevators, escalators, ramps, reception desks, emergency exits, restrooms and custom POIs. Elements can be moved, renamed, resized through properties, rotated, categorized, described and deleted.
- Saves a validated versioned editable map draft through `PUT /api/blueprints/:id/map`. The server validates element types, ids, coordinates, dimensions and canvas schema before persisting to the processed blueprint JSON.

This is an editable **draft map**, not yet a published navigation map. The current editor uses a normalized 1000×700 canvas and does not yet perform source-specific coordinate transforms, polygon/freehand room boundaries, true edge-handle resizing, multi-floor project-wide map management, cross-floor connector pairing, or PostgreSQL navigation graph publication. Use the separate Navigation graph studio to review explicit line-derived passages; proximity is never treated as proof of a physical connection. PDF page rendering in the editor and robust CAD/raster source overlays remain follow-on work.
