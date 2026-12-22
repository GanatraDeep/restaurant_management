import { ForbiddenException } from '@nestjs/common';
import { distanceMetres, type GuestLocation } from '@nodedr-restaurant/types';

export interface GeofenceBranch {
  geoFenceEnabled: boolean;
  geoLat: number | null;
  geoLng: number | null;
  geoRadiusM: number;
  geoFenceScope: string;
}

/** GPS fixes drift; a phone's own accuracy counts, but only up to this much. */
const MAX_TOLERANCE_M = 100;

/** Whether this QR (table or takeaway) only takes orders from inside the restaurant. */
export function geofenceApplies(
  branch: GeofenceBranch,
  mode: 'TABLE' | 'TAKEAWAY',
): boolean {
  return (
    branch.geoFenceEnabled &&
    branch.geoLat != null &&
    branch.geoLng != null &&
    (branch.geoFenceScope === 'BOTH' || branch.geoFenceScope === mode)
  );
}

function formatDistance(m: number) {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
}

/**
 * Stops QR orders placed from far away (a forwarded photo of the QR): the
 * guest's phone location must be within the branch's radius. Throws 403 with
 * a `code` the guest page reacts to.
 */
export function assertInsideGeofence(
  branch: GeofenceBranch,
  mode: 'TABLE' | 'TAKEAWAY',
  location: GuestLocation | undefined,
) {
  if (!geofenceApplies(branch, mode)) return;
  if (!location) {
    throw new ForbiddenException({
      statusCode: 403,
      code: 'LOCATION_REQUIRED',
      message:
        'Please allow location access to order. This restaurant only takes QR orders from inside the restaurant.',
    });
  }
  const distance = distanceMetres(location, {
    lat: branch.geoLat!,
    lng: branch.geoLng!,
  });
  const tolerance = Math.min(location.accuracy ?? 0, MAX_TOLERANCE_M);
  if (distance - tolerance > branch.geoRadiusM) {
    throw new ForbiddenException({
      statusCode: 403,
      code: 'OUTSIDE_RESTAURANT',
      distanceM: Math.round(distance),
      message: `You seem to be about ${formatDistance(distance)} away. QR orders are only taken inside the restaurant — please order when you are there, or ask the staff.`,
    });
  }
}
