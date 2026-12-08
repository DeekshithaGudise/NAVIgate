/**
 * UI-independent contracts for the NAVigate navigation engine.
 * All distances are metres and all durations are seconds unless stated otherwise.
 */
export type NavigationNodeKind = 'ENTRANCE' | 'JUNCTION' | 'DESTINATION' | 'ELEVATOR' | 'STAIR' | 'RAMP' | 'EXIT' | 'TRANSIT';
export type NavigationEdgeKind = 'CORRIDOR' | 'DOOR' | 'STAIR' | 'ELEVATOR' | 'RAMP' | 'OUTDOOR_PATH' | 'CONNECTOR';
export type RoutingProfile = 'SHORTEST_DISTANCE' | 'FASTEST' | 'WHEELCHAIR_ACCESSIBLE' | 'STAIR_FREE' | 'LOW_CROWD' | 'EMERGENCY_EVACUATION';

export interface NavigationNode {
  id: string;
  organizationId: string;
  locationId: string;
  buildingId?: string;
  floorId?: string;
  floorLevel?: number;
  floorName?: string;
  buildingName?: string;
  kind: NavigationNodeKind;
  x: number;
  y: number;
  coordinateUnits?: 'METERS' | 'LOCAL' | 'DEGREES';
  latitude?: number;
  longitude?: number;
  label?: string;
  accessible?: boolean;
  restricted?: boolean;
  accessTags?: string[];
}

export interface NavigationEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  kind: NavigationEdgeKind;
  distanceMeters: number;
  bidirectional?: boolean;
  accessible?: boolean;
  travelTimeSeconds?: number;
  widthMeters?: number;
  slopePercent?: number;
  restricted?: boolean;
  accessTags?: string[];
  crowdCost?: number;
  emergencyOnly?: boolean;
}

export interface NavigationGraph {
  organizationId: string;
  locationId: string;
  nodes: NavigationNode[];
  edges: NavigationEdge[];
  version?: string;
}

export interface AccessibilityOptions {
  wheelchair?: boolean;
  avoidStairs?: boolean;
  preferRamps?: boolean;
  requireElevator?: boolean;
  maxSlopePercent?: number;
  minimumWidthMeters?: number;
}

export interface DynamicRouteConditions {
  blockedEdgeIds?: string[];
  blockedNodeIds?: string[];
  closedEdgeIds?: string[];
  restrictedEdgeIds?: string[];
  restrictedNodeIds?: string[];
  crowdCosts?: Record<string, number>;
  updatedAt?: string;
  revision?: string;
}

export interface RoutingOptions {
  profile?: RoutingProfile;
  accessibility?: AccessibilityOptions;
  accessibilityMode?: boolean;
  avoidStairs?: boolean;
  allowRestricted?: boolean;
  accessTags?: string[];
  walkingSpeedMetersPerSecond?: number;
  conditions?: DynamicRouteConditions;
  maxAlternatives?: number;
}

export interface RouteStep {
  nodeId: string;
  edgeId?: string;
  instruction: string;
  maneuver: 'START' | 'STRAIGHT' | 'LEFT' | 'RIGHT' | 'UP' | 'DOWN' | 'CONNECTOR' | 'ARRIVE';
  distanceMeters?: number;
  floorId?: string;
  buildingId?: string;
}

export interface NavigationRoute {
  id: string;
  organizationId: string;
  locationId: string;
  originNodeId: string;
  destinationNodeId: string;
  nodeIds: string[];
  edgeIds: string[];
  distanceMeters: number;
  durationSeconds: number;
  cost: number;
  profile: RoutingProfile;
  accessible: boolean;
  warnings: string[];
  graphVersion?: string;
  conditionRevision?: string;
  instructions: RouteStep[];
}

export type RouteFailureCode = 'UNKNOWN_ORIGIN' | 'UNKNOWN_DESTINATION' | 'CROSS_LOCATION' | 'NO_PATH' | 'NO_ACCESSIBLE_PATH' | 'INVALID_GRAPH';
export interface RouteFailure {
  ok: false;
  code: RouteFailureCode;
  message: string;
  details?: string[];
}
export interface RouteSuccess { ok: true; route: NavigationRoute; alternatives?: NavigationRoute[]; }
export type RouteResult = RouteSuccess | RouteFailure;

export interface GraphValidationIssue {
  code: string;
  message: string;
  nodeId?: string;
  edgeId?: string;
  severity: 'ERROR' | 'WARNING';
}
export interface GraphValidationResult {
  valid: boolean;
  issues: GraphValidationIssue[];
  isolatedNodeIds: string[];
  connectedComponentCount: number;
}
