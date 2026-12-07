# NAVigate Architecture

## Product boundary
NAVigate is a multi-tenant, venue-agnostic platform. Organization and venue records are tenant data; application components and engines must never branch on institution names.

## Domain hierarchy
Organization → Location → Building → Floor → Blueprint. A location may also contain outdoor layers and nodes that are not attached to a building or floor. Each floor may have one blueprint in the initial relational model. Blueprint coordinate reference, units, origin, rotation, dimensions and scale are explicit.

## Navigation graph
Nodes are scoped to a location and may optionally reference a building and floor. Edges connect any two nodes in that graph, including nodes on different floors. Connector edge types represent stairs, elevators, ramps and other vertical transitions.

## Layers
- Presentation: React pages and reusable components.
- State: Zustand for transient selection and preferences.
- Domain: shared TypeScript contracts in src/types.
- API client: src/services.
- API: Express routes → controllers → services.
- Persistence: PostgreSQL through Prisma.

## Blueprint lifecycle (planned)
Upload → validate → store original → extract metadata → calibrate coordinate reference and scale → detect/edit spatial features → verify navigation graph → publish map version.

## Production requirements still ahead
Object storage, background processing, PostGIS/geospatial indexes, tenant-scoped authentication/authorization, request validation, audit logs, observability, backups and deployment. This scaffold does not claim these features are implemented.