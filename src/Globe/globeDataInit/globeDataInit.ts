import {
  buildSurface,
  datasetEntry,
  loadElevationGrid,
  type GlobeView,
} from 'earth-geo-data';
import { deviceBudget, divisorFor, peakBytes } from '../divisorFor';

/** What globeDataInit returns. Props elsewhere Pick from this, so it's the one source of truth. */
export type GlobeData = Awaited<ReturnType<typeof globeDataInit>>;

// The finest grid, read at whatever step this device can carry.
const dataset = 'terrain-10800';

/** Loads the elevation grid and builds the terrain vertices and colours. */
export const globeDataInit = async () => {
  // BASE_URL is '/' in dev and '/planes3d/' on GitHub Pages.
  const base = `${import.meta.env.BASE_URL}data/earthGeoData/`;

  // The manifest carries the grid's shape and its real size, so the level is
  // chosen from the file itself, before any of it is loaded.
  const entry = await datasetEntry(dataset, { base });
  if (entry.width === undefined || entry.height === undefined) {
    throw new Error(`earthGeoData/${dataset}: the manifest has no width and height for it`);
  }
  const size = { width: entry.width, height: entry.height, bytes: entry.bytes };

  const divisor = divisorFor({ entry: size, budget: deviceBudget() });
  const megabyte = 1e6;
  console.info(
    `terrain ${size.width}x${size.height}: divisor ${divisor}, ` +
    `about ${Math.round(peakBytes({ entry: size, divisor }) / megabyte)} MB at peak`,
  );

  const elevation = await loadElevationGrid(dataset, {
    ...(divisor > 1 ? { divisor } : {}), // 1 is the whole grid, so there is nothing to pass
    base,
  });

  // Scene scale. The mesh, aircraft placement and camera all read this.
  const view: GlobeView = {
    surface: 'plane',
    radius: 20000, // how wide the map is, in scene units
    heightExaggeration: 15, // 1 = true to life (looks flat)
    longitudeOffset: -45, // turns Africa and Europe to face the camera
  };

  const globe = buildSurface(elevation, { view });

  return { view, positions: globe.positions, colors: globe.colors, indices: globe.indices, width: globe.width, height: globe.height };
};
