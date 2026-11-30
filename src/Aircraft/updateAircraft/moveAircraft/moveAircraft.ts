import * as three from 'three';
import type { PositionedAircraft, Tracked } from '../../aircraft.types';
import type { UpdateAircraftProps } from '../updateAircraft';

// Aircraft altitude multiplier. 1 = honest heights.
const altitudeScale = 1.0;

const feetToMetres = 0.3048;

// Reused for every write, so no new array per message.
const aircraftAt = new Float32Array(3);

interface MoveAircraftProps extends Pick<UpdateAircraftProps, 'place'> {
  message: PositionedAircraft;
  entry: Tracked;
}

/*TO DO:// per message  (was moveAircraft)
setAircraftTarget({ message, entry, place }): void
  entry.target.set(x, y, z)
  entry.targetYaw = -degToRad(track)
  entry.lastSeen = Date.now()

// per frame  — loops traffic
smoothAircraft({ traffic, dt }): void
  for each entry: damp position x/y/z, damp wrapped yaw

// tick()
smoothAircraft({ traffic, dt })*/ 

/** Teleports an aircraft to its latest position and heading. */
export const moveAircraft = ({ message, entry, place }: MoveAircraftProps) => {
  // Altitude arrives in feet; the projector works in metres.
  // TODO(math): feetToMetres.math.ts: feetToMetres(feet).
  const altitudeM = (message.altitude ?? 0) * feetToMetres * altitudeScale;
  place.write(aircraftAt, 0, message.lon, message.lat, altitudeM); // writes x, y, z into aircraftAt
  entry.mesh.position.set(aircraftAt[0], aircraftAt[1], aircraftAt[2]);

  // Track is clockwise from north; three.js turns counter-clockwise about +y, hence the minus.
  // TODO(math): trackToYaw.math.ts: trackToYaw(trackDegrees), compass track to three.js rotation.y.
  entry.mesh.rotation.y = -three.MathUtils.degToRad(message.track ?? 0);

  entry.lastSeen = Date.now();
};
