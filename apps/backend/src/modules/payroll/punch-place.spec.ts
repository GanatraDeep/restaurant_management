import { ForbiddenException } from '@nestjs/common';
import {
  assertPunchPlace,
  normaliseIp,
  sameNetwork,
  type PunchPlace,
} from './punch-place';

const place = (p: Partial<PunchPlace>): PunchPlace => ({
  rule: 'ANY',
  lat: null,
  lng: null,
  radiusM: 100,
  networks: [],
  ...p,
});
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return ((e as ForbiddenException).getResponse() as { code: string }).code;
  }
  return null;
};

describe('punch place', () => {
  it('normalises addresses', () => {
    expect(normaliseIp('::ffff:49.36.10.2')).toBe('49.36.10.2');
    expect(normaliseIp('2401:4900:1C3A::5')).toBe('2401:4900:1c3a::5');
    expect(normaliseIp('nonsense')).toBeNull();
  });

  it('matches IPv4 exactly and IPv6 by its /64', () => {
    expect(sameNetwork('49.36.10.2', '::ffff:49.36.10.2')).toBe(true);
    expect(sameNetwork('49.36.10.2', '49.36.10.3')).toBe(false);
    expect(
      sameNetwork(
        '2401:4900:1c3a:7f00::5',
        '2401:4900:1c3a:7f00:a1b2:c3d4:e5f6:1',
      ),
    ).toBe(true);
    expect(
      sameNetwork('2401:4900:1c3a:7f00::5', '2401:4900:1c3a:7f01::5'),
    ).toBe(false);
    expect(sameNetwork('49.36.10.2', '2401:4900::1')).toBe(false);
  });

  it('lets anyone punch anywhere by default', () => {
    expect(assertPunchPlace(place({}), {})).toBeNull();
  });

  it('kitchen Wi-Fi only', () => {
    const p = place({
      rule: 'WIFI',
      networks: [{ ip: '49.36.10.2', label: 'Kitchen' }],
    });
    expect(assertPunchPlace(p, { ip: '::ffff:49.36.10.2' })).toBe(
      'Wi-Fi: Kitchen',
    );
    expect(code(() => assertPunchPlace(p, { ip: '106.200.1.1' }))).toBe(
      'PUNCH_WIFI_ONLY',
    );
    expect(code(() => assertPunchPlace(p, { ip: null }))).toBe(
      'PUNCH_WIFI_ONLY',
    );
  });

  it('within the radius only', () => {
    // Surat: ~111 m per 0.001° of latitude.
    const p = place({ rule: 'RADIUS', lat: 21.17, lng: 72.83, radiusM: 100 });
    expect(code(() => assertPunchPlace(p, {}))).toBe('PUNCH_LOCATION_REQUIRED');
    expect(
      assertPunchPlace(p, { location: { lat: 21.1705, lng: 72.83 } }),
    ).toBe('56 m from the kitchen');
    expect(
      code(() =>
        assertPunchPlace(p, { location: { lat: 21.172, lng: 72.83 } }),
      ),
    ).toBe('PUNCH_TOO_FAR');
    // A fix a little outside, with poor accuracy, is given the benefit of the doubt.
    expect(
      assertPunchPlace(p, {
        location: { lat: 21.1714, lng: 72.83, accuracy: 60 },
      }),
    ).toBe('156 m from the kitchen');
    // …but only up to 75 m of it.
    expect(
      code(() =>
        assertPunchPlace(p, {
          location: { lat: 21.175, lng: 72.83, accuracy: 2000 },
        }),
      ),
    ).toBe('PUNCH_TOO_FAR');
  });
});
