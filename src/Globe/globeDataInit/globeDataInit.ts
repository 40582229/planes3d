import {
  buildSurface,
  loadElevationGrid,
  type GlobeView,
} from 'earth-geo-data';

/** What globeDataInit returns. Props elsewhere Pick from this, so it's the one source of truth. */
export type GlobeData = Awaited<ReturnType<typeof globeDataInit>>;

/** Loads the elevation grid and builds the terrain vertices and colours. */
export const globeDataInit = async () => {
  // BASE_URL is '/' in dev and '/planes3d/' on GitHub Pages.
  const elevation = await loadElevationGrid('terrain-4096', {
    base: `${import.meta.env.BASE_URL}data/earthGeoData/`,
  });

  // Scene scale. The mesh, aircraft placement and camera all read this.
  const view: GlobeView = {
    surface: 'plane',
    radius: 20000, // how wide the map is, in scene units
    heightExaggeration: 15, // 1 = true to life (looks flat)
    longitudeOffset: -45, // turns Africa and Europe to face the camera
  };

  const globe = buildSurface(elevation, { view });

  const { positions, colors, indices, width, height } = globe;

  return { view, positions, colors, indices, width, height };
};
