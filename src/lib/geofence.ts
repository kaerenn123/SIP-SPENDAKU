/**
 * Haversine formula to calculate distance between two coordinates in meters
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2)
  ) {
    return 999999;
  }

  const R = 6371e3; // Earth's radius in meters
  const rad1 = (lat1 * Math.PI) / 180;
  const rad2 = (lat2 * Math.PI) / 180;
  const deltaLat = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLon = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(rad1) * Math.cos(rad2) * Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  const distance = R * c; // Distance in meters
  return Number.isFinite(distance) ? Math.round(distance) : 999999;
}

export interface GeofenceResult {
  isInside: boolean;
  distance: number;
  rawDistance: number;
  accuracyToleranceMeters?: number;
}

export function isWithinGeofence(
  userLat: number,
  userLon: number,
  schoolLat: number,
  schoolLon: number,
  radiusMeters: number,
  deviceAccuracyMeters: number = 0
): GeofenceResult {
  const rawDistance = calculateDistanceMeters(userLat, lon1Safe(userLon), schoolLat, schoolLon);

  // Indoor GPS jitter buffer: if device accuracy is reported (e.g., 20-150m inside classrooms),
  // deduct reasonable jitter margin (capped at 75m) so users within physical school buildings aren't falsely rejected,
  // while still strictly blocking coarse/distant readings far outside campus.
  const safeAccuracy = Number.isFinite(deviceAccuracyMeters) && deviceAccuracyMeters > 0 ? deviceAccuracyMeters : 0;
  const accuracyBuffer = safeAccuracy > 0 ? Math.min(Math.round(safeAccuracy * 0.5), 75) : 0;
  const effectiveDistance = Math.max(0, rawDistance - accuracyBuffer);

  return {
    isInside: effectiveDistance <= radiusMeters,
    distance: effectiveDistance,
    rawDistance,
    accuracyToleranceMeters: accuracyBuffer
  };
}

function lon1Safe(val: number): number {
  return Number.isFinite(val) ? val : 0;
}
