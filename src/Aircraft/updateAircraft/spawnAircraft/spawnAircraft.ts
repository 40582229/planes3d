import { fallbackCategory } from '../../aircraft.constants';
import type { Aircraft, Tracked } from '../../aircraft.types';
import type { UpdateAircraftProps } from '../updateAircraft';

interface SpawnAircraftProps
  extends Pick<UpdateAircraftProps, 'templates' | 'scene' | 'traffic'> {
  message: Aircraft;
}

/** Adds a new aircraft to the scene and to traffic, and returns its entry. */
export const spawnAircraft = ({
  message,
  templates,
  scene,
  traffic,
}: SpawnAircraftProps): Tracked | undefined => {
  // No category, or one without a model (A0): use the fallback.
  const category =
    message.category && templates.has(message.category)
      ? message.category
      : fallbackCategory;
  const template = templates.get(category);
  if (!template) return; // only if the fallback model failed to load

  // true = clone the children too; lastSeen is set by moveAircraft straight after.
  const entry: Tracked = { mesh: template.clone(true), lastSeen: 0 };
  scene.add(entry.mesh);
  traffic.set(message.hex, entry);

  return entry;
};
