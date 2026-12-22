import type { GuestLocation } from "@nodedr-restaurant/types";
import { ApiError } from "@/lib/api";

let cached: { at: number; loc: GuestLocation } | null = null;

/**
 * The guest's phone location, for a branch that only takes QR orders from
 * inside the restaurant. Re-used for two minutes so the name step and the
 * order don't each ask the phone. Failures become an ApiError (status 0)
 * with a message the guest can act on, so the page shows them like any
 * server error.
 */
export function getGuestLocation(): Promise<GuestLocation> {
  if (cached && Date.now() - cached.at < 120_000) return Promise.resolve(cached.loc);
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      reject(new ApiError("This phone can't share its location, so it can't order from this QR. Please ask the staff to take your order.", 0, undefined, "LOCATION_UNAVAILABLE"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) };
        cached = { at: Date.now(), loc };
        resolve(loc);
      },
      (err) =>
        reject(
          new ApiError(
            err.code === err.PERMISSION_DENIED
              ? "Please allow location access to order — this restaurant only takes QR orders from inside the restaurant. Turn on location for this site in your browser settings, then try again."
              : "Couldn't find your location. Turn on location (GPS) on your phone and try again.",
            0,
            undefined,
            err.code === err.PERMISSION_DENIED ? "LOCATION_DENIED" : "LOCATION_UNAVAILABLE",
          ),
        ),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  });
}
