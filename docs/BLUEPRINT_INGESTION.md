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