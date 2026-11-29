import type * as three from 'three';
import type { AircraftData } from '../initAircraft';
import type { Aircraft } from '../aircraft.types';
import { hasPosition } from './hasPosition';
import { moveAircraft } from './moveAircraft';
import { spawnAircraft } from './spawnAircraft';

export interface UpdateAircraftProps extends AircraftData {
  /** One JSON message from the relay. */
  raw: string;
  scene: three.Scene;
}

/** Handles one relay message: spawns the aircraft if it's new, then teleports it. No smoothing yet. */
export const updateAircraft = ({
  raw,
  scene,
  templates,
  place,
  traffic,
}: UpdateAircraftProps): void => {
  const message = JSON.parse(raw) as Aircraft; // trusts the relay's shape; not checked at runtime
  if (!hasPosition(message)) return; // the relay filters these too

  // C categories are ground vehicles and obstacles, not aircraft.
  if (message.category?.startsWith('C')) return;

  const entry =
    traffic.get(message.hex) ??
    spawnAircraft({ message, templates, scene, traffic });
  if (!entry) return;

  moveAircraft({ message, entry, place });
};
