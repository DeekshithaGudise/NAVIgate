export type CoordinateUnits = 'PIXEL' | 'METER' | 'FEET' | 'DEGREE' | 'CUSTOM';
export interface CalibrationReference { originX: number; originY: number; rotationDegrees: number; metersPerUnit: number; units: CoordinateUnits; }
export interface Point2D { x: number; y: number; }
export interface GeographicPoint { latitude: number; longitude: number; }
export interface CalibrationPair { source: Point2D; knownDistanceMeters: number; }
export interface CalibrationResult { valid: boolean; metersPerUnit: number; error?: string; }

export function calculateScale(pair: CalibrationPair): CalibrationResult {
  const pixelDistance = Math.hypot(pair.source.x, pair.source.y);
  if (!Number.isFinite(pixelDistance) || pixelDistance <= 0 || !Number.isFinite(pair.knownDistanceMeters) || pair.knownDistanceMeters <= 0) return { valid: false, metersPerUnit: 0, error: 'Both the measured map distance and known physical distance must be positive finite values.' };
  return { valid: true, metersPerUnit: pair.knownDistanceMeters / pixelDistance };
}
export function normalizeCalibration(reference: CalibrationReference): CalibrationReference {
  if (!Number.isFinite(reference.originX) || !Number.isFinite(reference.originY) || !Number.isFinite(reference.rotationDegrees) || !Number.isFinite(reference.metersPerUnit) || reference.metersPerUnit <= 0) throw new Error('Calibration reference contains invalid coordinates, rotation or scale.');
  return { ...reference, rotationDegrees: ((reference.rotationDegrees % 360) + 360) % 360 };
}
export function blueprintToMeters(point: Point2D, reference: CalibrationReference): Point2D {
  const c = normalizeCalibration(reference), radians = c.rotationDegrees * Math.PI / 180;
  const dx = (point.x - c.originX) * c.metersPerUnit, dy = (point.y - c.originY) * c.metersPerUnit;
  return { x: dx * Math.cos(radians) - dy * Math.sin(radians), y: dx * Math.sin(radians) + dy * Math.cos(radians) };
}
export function metersToBlueprint(point: Point2D, reference: CalibrationReference): Point2D {
  const c = normalizeCalibration(reference), radians = -c.rotationDegrees * Math.PI / 180;
  const x = point.x * Math.cos(radians) - point.y * Math.sin(radians), y = point.x * Math.sin(radians) + point.y * Math.cos(radians);
  return { x: x / c.metersPerUnit + c.originX, y: y / c.metersPerUnit + c.originY };
}
export function haversineDistanceMeters(a: GeographicPoint, b: GeographicPoint): number {
  const radius = 6371008.8, radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude), dLon = radians(b.longitude - a.longitude);
  const lat1 = radians(a.latitude), lat2 = radians(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)));
}
