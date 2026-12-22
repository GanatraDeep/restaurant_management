import { ForbiddenException } from '@nestjs/common';
import { assertInsideGeofence, geofenceApplies } from './geofence';

const branch = {
  geoFenceEnabled: true,
  geoLat: 21.1702,
  geoLng: 72.8311,
  geoRadiusM: 150,
  geoFenceScope: 'BOTH',
};

function codeOf(fn: () => void) {
  try {
    fn();
    return null;
  } catch (e) {
    expect(e).toBeInstanceOf(ForbiddenException);
    return ((e as ForbiddenException).getResponse() as { code: string }).code;
  }
}

describe('QR geofence', () => {
  it('only applies when on, located and in scope', () => {
    expect(geofenceApplies(branch, 'TABLE')).toBe(true);
    expect(
      geofenceApplies({ ...branch, geoFenceEnabled: false }, 'TABLE'),
    ).toBe(false);
    expect(geofenceApplies({ ...branch, geoLat: null }, 'TABLE')).toBe(false);
    expect(
      geofenceApplies({ ...branch, geoFenceScope: 'TAKEAWAY' }, 'TABLE'),
    ).toBe(false);
    expect(
      geofenceApplies({ ...branch, geoFenceScope: 'TAKEAWAY' }, 'TAKEAWAY'),
    ).toBe(true);
  });

  it('needs a location when it applies', () => {
    expect(codeOf(() => assertInsideGeofence(branch, 'TABLE', undefined))).toBe(
      'LOCATION_REQUIRED',
    );
    expect(
      codeOf(() =>
        assertInsideGeofence(
          { ...branch, geoFenceScope: 'TAKEAWAY' },
          'TABLE',
          undefined,
        ),
      ),
    ).toBeNull();
  });

  it('lets guests inside the radius order', () => {
    // ~50 m north
    expect(
      codeOf(() =>
        assertInsideGeofence(branch, 'TABLE', { lat: 21.17065, lng: 72.8311 }),
      ),
    ).toBeNull();
  });

  it('turns away a forwarded QR from across town', () => {
    // ~2.2 km away
    expect(
      codeOf(() =>
        assertInsideGeofence(branch, 'TAKEAWAY', {
          lat: 21.19,
          lng: 72.8311,
          accuracy: 20,
        }),
      ),
    ).toBe('OUTSIDE_RESTAURANT');
  });

  it('allows for GPS drift, but only up to 100 m', () => {
    // ~200 m away: inside with 60 m accuracy, outside with none.
    const p = { lat: 21.172, lng: 72.8311 };
    expect(
      codeOf(() =>
        assertInsideGeofence(branch, 'TABLE', { ...p, accuracy: 60 }),
      ),
    ).toBeNull();
    expect(codeOf(() => assertInsideGeofence(branch, 'TABLE', p))).toBe(
      'OUTSIDE_RESTAURANT',
    );
    // A 5 km "accuracy" doesn't buy a 5 km radius.
    expect(
      codeOf(() =>
        assertInsideGeofence(branch, 'TABLE', {
          lat: 21.19,
          lng: 72.8311,
          accuracy: 5000,
        }),
      ),
    ).toBe('OUTSIDE_RESTAURANT');
  });
});
