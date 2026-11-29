import { projector } from 'earth-geo-data';
import * as three from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GlobeData } from '../../Globe';

// Categories with a model. Each loads public/data/models/ac_<lowercase>.glb.
const modelled = [
  'A1',
  'A2',
  'A3',
  'A4',
  'A5',
  'A6',
  'A7',
  'B1',
  'B2',
  'B3',
  'B4',
  'B6',
  'B7',
] as const;

type ModelledCategory = (typeof modelled)[number];

// A0 = no info, C = ground vehicles and obstacles: neither has a model.
export type EmitterCategory =
  ModelledCategory | 'A0' | 'C1' | 'C2' | 'C3' | 'C4' | 'C5';

type InitAircraftProps = Pick<GlobeData, 'view'>;

interface Tracked {
  readonly mesh: three.Group;
  lastSeen: number;
}

export const initAircraft = async ({ view }: InitAircraftProps) => {
  /* Real size would be invisible at this scale, so aircraft are drawn oversized.
     An A320 (36 m) is drawn 0.072° wide; every model shares that factor, so an
     A380 is still about twice a Cessna. */
  const a320Metres = 36;
  const a320Degrees = 0.072;
  const unitsPerDegree = view.radius / 180; // the map is 2 radii wide for 360°
  const planeUnits = a320Degrees * unitsPerDegree;
  const metresToUnits = planeUnits / a320Metres;

  // Aircraft altitude multiplier. 1 = honest heights.
  const altitudeScale = 1.0;

  // Models face +Z; three.js forward is -Z, so turn them 180°.
  const modelYaw = Math.PI;

  const place = projector(view);
  const aircraftAt = new Float32Array(3);

  const radians = Math.PI / 180;

  const traffic = new Map<string, Tracked>();

  // No category, or one without a model (A0): draw an airliner.
  const fallbackCategory: ModelledCategory = 'A3';

  // Load each model once; aircraft get clones, which share geometry and materials.
  function loadModel(
    category: ModelledCategory,
  ): Promise<[EmitterCategory, three.Group]> {
    return new Promise((resolve, reject) => {
      new GLTFLoader().load(
        `${import.meta.env.BASE_URL}data/models/ac_${category.toLowerCase()}.glb`,
        (gltf) => {
          const model = gltf.scene;
          model.rotation.y = modelYaw; // nose +Z -> nose -Z

          model.scale.setScalar(metresToUnits);

          // centre the model and sit its bottom at the reported altitude
          const box = new three.Box3().setFromObject(model); // already in scene units
          const centre = box.getCenter(new three.Vector3());
          const height = box.max.y - box.min.y;
          model.position.copy(centre).negate();
          model.position.y += height * 0.5;

          const wrapper = new three.Group();
          wrapper.add(model); // wrapper.position = where, wrapper.rotation = which way
          resolve([category, wrapper]);
        },
        undefined,
        reject,
      );
    });
  }

  const templates = new Map(await Promise.all(modelled.map(loadModel)));

  return {
    altitudeScale,
    aircraftAt,
    place,
    radians,
    traffic,
    fallbackCategory,
    templates,
  };
};
