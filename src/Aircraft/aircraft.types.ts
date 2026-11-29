import type * as three from 'three';
import type { modelled } from './aircraft.constants';

/** A category that has its own model, read from the `modelled` list. */
export type ModelledCategory = (typeof modelled)[number];

/** ADS-B emitter category. A0 = no info, C = ground vehicles and obstacles: neither has a model. */
export type EmitterCategory =
  | ModelledCategory
  | 'A0'
  | 'C1'
  | 'C2'
  | 'C3'
  | 'C4'
  | 'C5';

/** One relay message: the latest state of one aircraft. */
export interface Aircraft {
  /** ICAO address, the unique key per aircraft. */
  hex: string;
  /** Flight number, e.g. 'BAW123'. */
  callsign?: string;
  /** Feet, barometric. */
  altitude?: number;
  /** Degrees. Missing until the first position fix. */
  lat?: number;
  lon?: number;
  /** Ground speed in knots. */
  speed?: number;
  /** Degrees clockwise from north. */
  track?: number;
  /** Feet per minute, negative when descending. */
  verticalRate?: number;
  /** Transponder code set by air traffic control. */
  squawk?: string;
  onGround?: boolean;
  /** Picks which model is drawn. */
  category?: EmitterCategory;
  /** Epoch ms when the relay last heard this aircraft. */
  lastSeen: number;
}

/** An aircraft that has had its first position fix. */
export type PositionedAircraft = Aircraft & { lat: number; lon: number };

/** An aircraft currently drawn in the scene. */
export interface Tracked {
  readonly mesh: three.Group;
  /** Local `Date.now()` of its last message; deleteAircraft reads it. */
  lastSeen: number;
}
