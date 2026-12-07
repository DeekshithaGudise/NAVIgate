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
