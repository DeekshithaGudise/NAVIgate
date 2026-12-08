# NAVigate

**Universal Indoor & Outdoor Navigation Platform**

NAVigate turns venue blueprints and spatial data into navigable maps. It is designed for many organizations and venue types—not a single campus or building.

## Product principles
- Organization → location → building → floor → blueprint data hierarchy.
- Blueprint-specific coordinate reference, dimensions and scale.
- Indoor and outdoor map layers in one spatial model.
- A navigation graph that supports cross-floor and cross-building connections.
- Venue-specific content stored as data, never embedded in application logic.

## Technology
React, TypeScript, Vite, Tailwind CSS, Zustand, React Router, Lucide React; Node.js, Express, Prisma and PostgreSQL.

## Repository layout
- `src/`: web application, reusable UI, domain types, state and services.
- `server/`: Express API, services, middleware and Prisma integration.
- `prisma/`: database schema and seed data.
- `docs/`: architecture and data-model documentation.
- `public/`: static assets.

## Getting started
1. Install Node.js 20+ and PostgreSQL 15+.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`.
3. Install dependencies: `npm install`.
4. Generate Prisma client: `npm run db:generate`.
5. Apply the current development schema: `npm run db:push`. (This repository has not yet established a baseline migration; use migrations after the baseline is created.)
6. Seed demonstration data: `npm run db:seed`.
7. Start web + API in development: `npm run dev`.

The Vite web app runs at `http://localhost:5173`; the API runs at `http://localhost:4000`.

## Scripts
- `npm run dev` — run web and API concurrently.
- `npm run dev:web` / `npm run dev:server` — run either process.
- `npm run build` — production web build and server typecheck.
- `npm run typecheck` — TypeScript checks.
- `npm run db:generate`, `db:push`, `db:migrate`, `db:seed`, `db:studio` — Prisma workflows.
- Set `NAVIGATE_ADMIN_TOKEN` on the API server to enable graph review, publication and rollback. Keep it secret; administrators enter it only when performing those actions.

## Current milestone
Prompts 1 and 2 establish the universal project scaffold and the first blueprint ingestion/review pipeline. The ingestion milestone supports source upload, format-specific metadata/text extraction, first-pass DXF/GeoJSON geometry inspection, calibration review and structured persistence. Full raster room/wall segmentation, scanned-PDF OCR, freehand polygon editing, topology repair, graph publication/routing, authentication and production deployment remain subsequent milestones.

See [Architecture](docs/ARCHITECTURE.md), [Data Model](docs/DATA_MODEL.md), and [Changelog](CHANGELOG.md).

## Blueprint Intelligence (Prompt 2)
- Upload PDF, PNG, JPG/JPEG, SVG, DXF and GeoJSON plans in batches (12 files, 35 MB each).
- Preserve originals under `uploads/original/` and write structured processing records under `uploads/processed/`.
- Extract PDF text/dimensions, image dimensions and OCR labels, SVG dimensions/text, DXF bounds/entity counts, and normalized GeoJSON features.
- Review candidate labels, set scale and orientation, confirm boundary, record entrance/exit labels, and optionally associate the plan with a location/building/floor.
- Calibrated blueprints can be persisted in PostgreSQL when associated with a location.

See [Blueprint Ingestion](docs/BLUEPRINT_INGESTION.md) for supported processing paths and current limitations. Detection is assistive, not authoritative: OCR/vector candidates require human review. Scanned PDF OCR, full CAD topology conversion, automatic wall/room segmentation, click-to-draw geometry editing, background processing and production object storage remain follow-on work.

## Blueprint Intelligence Studio (Prompt 3 — in progress)
The review workspace supports explicit selection of vector linework, editable blueprint-local graph draft nodes, corridor draft connections and structural validation. Saving creates a versioned draft when the blueprint is associated with a database location. An administrator can review and publish the graph into Prisma NavigationNode/NavigationEdge records; published versions are retained and can be restored. See [Blueprint Ingestion](docs/BLUEPRINT_INGESTION.md) and [Navigation Engine](docs/NAVIGATION_ENGINE.md).


The Prompt 3 branch adds an interactive normalized SVG map editor and validated editable-map JSON drafts. It remains a review-stage workflow; cross-floor graph publication and route-ready topology are not yet complete. See [Blueprint Ingestion](docs/BLUEPRINT_INGESTION.md).


## Prompt 4 — Spatial intelligence and navigation engine (in progress)
The branch now includes reusable coordinate calibration/transforms, review-only topology candidate generation, organization/location-scoped graph contracts, Dijkstra and A* search, shortest/fastest/accessibility routing profiles, alternative route candidates, route instructions, graph/route validation and dynamic blocked-path overlays. The engine has no React dependency. See [Navigation Engine](docs/NAVIGATION_ENGINE.md).

The Prompt 4 branch now includes an administrator-gated graph review/publish workflow, versioned Prisma NavigationNode/NavigationEdge records, archived history and rollback, plus an aggregated published-location graph endpoint. The reusable engine can load published graphs through src/services/navigation/api.ts. GeoJSON geographic distances are computed geodesically; metre/feet coordinates are converted explicitly. Candidate graph edges still require human verification. Cross-floor connector authoring, polygon/freehand editing, automatic CAD unit detection and non-standard drawing-scale calibration, live crowd/hazard feeds, persistent dynamic conditions and production user-account RBAC remain outstanding. Automated tests run through npm test.
