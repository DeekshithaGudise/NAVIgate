export type UUID = string;
export type MapEnvironment = 'INDOOR' | 'OUTDOOR' | 'HYBRID';
export type BlueprintFormat = 'PDF' | 'SVG' | 'PNG' | 'JPG' | 'JPEG' | 'WEBP' | 'DXF' | 'GEOJSON' | 'OTHER';
export type NodeType = 'ENTRANCE' | 'JUNCTION' | 'DESTINATION' | 'ELEVATOR' | 'STAIR' | 'RAMP' | 'EXIT' | 'TRANSIT';
export type EdgeType = 'CORRIDOR' | 'DOOR' | 'STAIR' | 'ELEVATOR' | 'RAMP' | 'OUTDOOR_PATH' | 'CONNECTOR';

export interface Organization { id: UUID; name: string; slug: string; description?: string; createdAt: string; updatedAt: string; }
export interface Location { id: UUID; organizationId: UUID; name: string; address?: string; latitude?: number; longitude?: number; environment: MapEnvironment; timezone?: string; createdAt: string; }
export interface Building { id: UUID; locationId: UUID; name: string; code?: string; latitude?: number; longitude?: number; levels: number; }
export interface Floor { id: UUID; buildingId: UUID; name: string; level: number; elevationMeters?: number; blueprintId?: UUID; }
export interface Blueprint { id: UUID; floorId?: UUID; locationId: UUID; name: string; format: BlueprintFormat; sourceUrl?: string; coordinateSystem: CoordinateSystem; metadata: BlueprintMetadata; status: 'DRAFT' | 'PROCESSING' | 'READY' | 'FAILED'; createdAt: string; }
export interface CoordinateSystem { id: string; units: 'PIXEL' | 'METER' | 'FEET' | 'DEGREE' | 'CUSTOM'; originX: number; originY: number; rotationDegrees: number; }
export interface BlueprintMetadata { width: number; height: number; scale: number; scaleUnit: 'METER_PER_PIXEL' | 'FEET_PER_PIXEL' | 'PIXEL_PER_METER' | 'UNKNOWN'; dpi?: number; northAngleDegrees?: number; sourceFileName?: string; checksum?: string; }
export interface Node { id: UUID; locationId: UUID; buildingId?: UUID; floorId?: UUID; blueprintId?: UUID; type: NodeType; x: number; y: number; latitude?: number; longitude?: number; label?: string; accessible: boolean; }
export interface Edge { id: UUID; fromNodeId: UUID; toNodeId: UUID; type: EdgeType; distanceMeters: number; bidirectional: boolean; accessible: boolean; travelTimeSeconds?: number; }
export interface Destination { id: UUID; locationId: UUID; buildingId?: UUID; floorId?: UUID; nodeId?: UUID; categoryId: UUID; name: string; description?: string; searchableTerms: string[]; accessible: boolean; category?: string; locationName?: string; buildingName?: string; floorName?: string; floorLevel?: number; aliases?: string[]; source?: string; blueprintId?: string; mapX?: number; mapY?: number; mapCoordinateSpace?: string; mapImageUrl?: string; mapFormat?: string; popularityScore?: number; }
export interface Category { id: UUID; organizationId?: UUID; name: string; slug: string; icon?: string; color?: string; }
export interface NavigationRoute { id: UUID; originNodeId: UUID; destinationNodeId: UUID; distanceMeters: number; durationSeconds: number; nodeIds: UUID[]; instructions: NavigationInstruction[]; }
export interface NavigationInstruction { id: UUID; sequence: number; nodeId: UUID; text: string; maneuver: 'START' | 'STRAIGHT' | 'LEFT' | 'RIGHT' | 'UP' | 'DOWN' | 'ARRIVE' | 'ACCESSIBLE_CONNECTOR'; distanceMeters?: number; }
export interface AccessibilityProfile { wheelchair: boolean; avoidStairs: boolean; preferRamps: boolean; requireElevator: boolean; maxSlopePercent?: number; }
export interface IssueReport { id: UUID; locationId: UUID; buildingId?: UUID; floorId?: UUID; nodeId?: UUID; reporterId?: UUID; type: 'BLOCKED_PATH' | 'WRONG_DESTINATION' | 'MAP_ERROR' | 'ACCESSIBILITY' | 'OTHER'; description: string; status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED'; createdAt: string; }
export interface User { id: UUID; email: string; displayName: string; organizationIds: UUID[]; role: 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER'; }
export interface MapLayer { id: UUID; locationId: UUID; name: string; environment: MapEnvironment; visible: boolean; opacity: number; zIndex: number; sourceBlueprintId?: UUID; }
export interface NavigationSettings { defaultAccessibility: AccessibilityProfile; walkingSpeedMetersPerSecond: number; showIndoorLabels: boolean; units: 'METRIC' | 'IMPERIAL'; }
