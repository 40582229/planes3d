import type * as three from 'three';
import type { AircraftData } from '../initAircraft';

// Compared with local time, not the relay's clock, so the two clocks needn't agree.
const staleMs = 30_000;

interface DeleteAircraftProps extends Pick<AircraftData, 'traffic'> {
  scene: three.Scene;
}

/** Removes aircraft not heard from for 30 s. Runs every frame. */
export const deleteAircraft = ({ scene, traffic }: DeleteAircraftProps) => {
  // TODO(math): isStale.math.ts: isStale(lastSeen, now), true when older than staleMs.
  const cutoff = Date.now() - staleMs;
  // Deleting from a Map while looping over it is safe in JavaScript.
  for (const [hex, entry] of traffic) {
    if (entry.lastSeen > cutoff) continue;
    scene.remove(entry.mesh);
    traffic.delete(hex);
  }
};
