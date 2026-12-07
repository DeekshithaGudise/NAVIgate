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
5. Apply schema: `npm run db:migrate`.
6. Seed demonstration data: `npm run db:seed`.
7. Start web + API in development: `npm run dev`.

The Vite web app runs at `http://localhost:5173`; the API runs at `http://localhost:4000`.

## Scripts
- `npm run dev` — run web and API concurrently.
- `npm run dev:web` / `npm run dev:server` — run either process.
- `npm run build` — production web build and server typecheck.
- `npm run typecheck` — TypeScript checks.
- `npm run db:generate`, `db:migrate`, `db:seed`, `db:studio` — Prisma workflows.

## Current milestone
Prompt 1 establishes the universal project scaffold, domain contracts, database schema, API foundation and isolated NMIT demonstration seed. Blueprint image/vector processing, graph generation, routing algorithms, authentication and production deployment are subsequent milestones; they are not represented as completed features yet.

See [Architecture](docs/ARCHITECTURE.md), [Data Model](docs/DATA_MODEL.md), and [Changelog](CHANGELOG.md).
