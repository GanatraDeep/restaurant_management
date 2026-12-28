// Where staff may punch in / out: anywhere, only from the kitchen Wi-Fi, or
// only within a radius of the kitchen. Pure, so it can be unit tested.
//
// A browser can't read the Wi-Fi name, so "kitchen Wi-Fi" means the public
// internet address the request comes from: every phone on the kitchen router
// shares it. IPv4 must match exactly; for IPv6 each phone has its own address
// but they share the network's /64 prefix, so that is what is compared.
import { ForbiddenException } from '@nestjs/common';
import { isIP } from 'node:net';
import {
  distanceMetres,
  type PunchLocation,
  type PunchNetwork,
  type PunchRule,
} from '@nodedr-restaurant/types';

export interface PunchPlace {
  rule: PunchRule;
  lat: number | null;
  lng: number | null;
  radiusM: number;
  networks: PunchNetwork[];
}

/** GPS fixes drift; the phone's own accuracy counts, but only up to this much. */
export const MAX_GPS_TOLERANCE_M = 75;

/** "::ffff:1.2.3.4" → "1.2.3.4"; lower-case IPv6. Null when it isn't an address. */
export function normaliseIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  let v = ip.trim().toLowerCase();
  if (v.startsWith('::ffff:') && isIP(v.slice(7)) === 4) v = v.slice(7);
  return isIP(v) ? v : null;
}

/** The first four groups of an IPv6 address (its /64 network). */
function ipv6Prefix64(ip: string): string {
  const [head, tail = ''] = ip.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const groups = [
    ...h,
    ...Array<string>(8 - h.length - t.length).fill('0'),
    ...t,
  ];
  return groups
    .slice(0, 4)
    .map((g) => parseInt(g || '0', 16).toString(16))
    .join(':');
}

/** Same network: an exact IPv4 match, or the same IPv6 /64. */
export function sameNetwork(a: string, b: string): boolean {
  const x = normaliseIp(a);
  const y = normaliseIp(b);
  if (!x || !y) return false;
  const fx = isIP(x);
  if (fx !== isIP(y)) return false;
  return fx === 4 ? x === y : ipv6Prefix64(x) === ipv6Prefix64(y);
}

export function fmtDistance(m: number) {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
}

/**
 * Throws 403 (with a `code` the punch screen reacts to) when this punch comes
 * from the wrong place. Returns a short note of how it was checked.
 */
export function assertPunchPlace(
  place: PunchPlace,
  from: { ip?: string | null; location?: PunchLocation },
): string | null {
  if (place.rule === 'WIFI') {
    const ip = normaliseIp(from.ip);
    const hit = ip
      ? place.networks.find((n) => sameNetwork(n.ip, ip))
      : undefined;
    if (!hit)
      throw new ForbiddenException({
        statusCode: 403,
        code: 'PUNCH_WIFI_ONLY',
        message:
          'Punch in / out only works on the kitchen Wi-Fi. Turn off mobile data, connect to the kitchen Wi-Fi and try again.',
      });
    return `Wi-Fi${hit.label ? `: ${hit.label}` : ''}`;
  }
  if (place.rule === 'RADIUS') {
    if (place.lat == null || place.lng == null) return null; // not set up yet
    if (!from.location)
      throw new ForbiddenException({
        statusCode: 403,
        code: 'PUNCH_LOCATION_REQUIRED',
        message:
          'Allow location access to punch in / out — it only works at the kitchen.',
      });
    const d = distanceMetres(from.location, { lat: place.lat, lng: place.lng });
    const tolerance = Math.min(
      from.location.accuracy ?? 0,
      MAX_GPS_TOLERANCE_M,
    );
    if (d - tolerance > place.radiusM)
      throw new ForbiddenException({
        statusCode: 403,
        code: 'PUNCH_TOO_FAR',
        distanceM: Math.round(d),
        message: `You are about ${fmtDistance(d)} from the kitchen. Punch in / out only works within ${fmtDistance(place.radiusM)} of it.`,
      });
    return `${fmtDistance(d)} from the kitchen`;
  }
  return null;
}
