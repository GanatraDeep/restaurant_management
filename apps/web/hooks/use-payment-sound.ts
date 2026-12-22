"use client";

import { useDeviceToggle } from "@/hooks/use-device-toggle";

/**
 * The "payment received · ₹150" chime and voice at the till and on the
 * customer display. Off unless turned on, per device (like the other sound
 * settings), from the speaker button on checkout or Settings → Notifications.
 */
export const PAYMENT_SOUND_KEY = "fcartel:payment-sound";

export function usePaymentSound(): [boolean, (on: boolean) => void] {
  return useDeviceToggle(PAYMENT_SOUND_KEY, false);
}
