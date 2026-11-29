import type { Aircraft, PositionedAircraft } from '../../aircraft.types';

/** True once the aircraft has a position. Checks undefined, not falsy: 0 is a valid lat/lon. */
export const hasPosition = (
  aircraft: Aircraft,
): aircraft is PositionedAircraft =>
  aircraft.lat !== undefined && aircraft.lon !== undefined;
