# Universal Data Model
- **Organization** owns multiple locations and organization-level categories.
- **Location** is a venue and may contain indoor, outdoor or hybrid content.
- **Building** belongs to a location and contains floors.
- **Floor** belongs to a building and location; it may have its own blueprint.
- **Blueprint** stores source information plus its own coordinate system and calibration metadata.
- **NavigationNode / NavigationEdge** form a location-scoped graph. Edge endpoints are not constrained to the same floor, allowing vertical and inter-building connectors.
- **Destination** is searchable and may reference its building, floor and graph node.
- **MapLayer** composes map content; **IssueReport** records map/wayfinding problems.

## Coordinates and scale
Node x/y coordinates are local to the blueprint coordinate reference when attached. Geographic latitude/longitude is optional and separate. Never compare local coordinates from different blueprints without transforming them into a common reference. Scale must have a declared unit; unknown scale remains unknown until calibration using known points or a known distance.

## Cross-floor routing
A stair/elevator/ramp transition is represented by an edge joining graph nodes on different floors. No building-specific routing logic is required.

## Demonstration data
NMIT is created only by prisma/seed.ts. It is not a default tenant in domain services and can be removed without changing application code.
## Versioned graph publication
A Blueprint graph is stored as a draft, then marked REVIEWED by an administrator and published as an immutable MapVersion. Published NavigationNode and NavigationEdge rows are associated with that version. Re-publishing archives the prior version; rollback creates a new published version from a historical snapshot. A location can aggregate the currently published graph versions for its blueprints. The API currently uses a server-side shared administrator token as a bootstrap gate; it is not a substitute for organization-aware user authentication and role-based access control.
