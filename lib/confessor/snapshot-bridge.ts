import type { HouseSnapshot } from "@/lib/domain/types";

/**
 * The chat transport is created once, but every request must carry the latest House.
 * The host publishes the snapshot here and the transport reads it at send time.
 */
let current: HouseSnapshot | null = null;
export const publishSnapshot = (s: HouseSnapshot | null) => {
  current = s;
};
export const latestSnapshot = () => current;
