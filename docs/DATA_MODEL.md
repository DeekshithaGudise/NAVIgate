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