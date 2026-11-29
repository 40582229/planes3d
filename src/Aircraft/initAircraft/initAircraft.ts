import { projector } from 'earth-geo-data';
import * as three from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GlobeData } from '../../Globe';
import { modelled } from '../aircraft.constants';
import type {
  EmitterCategory,
  ModelledCategory,
  Tracked,
} from '../aircraft.types';

/** What initAircraft returns: the models, the projector and the live traffic map. */
export type AircraftData = Awaited<ReturnType<typeof initAircraft>>;

type InitAircraftProps = Pick<GlobeData, 'view'>;

// An A320 is about 36 m across; every model is scaled against it.
const a320Metres = 36;
// Drawn this wide in map degrees: oversized, or planes would be invisible at this scale.
const a320Degrees = 0.072;

// Models face +Z; three.js forward is -Z, so turn them 180°.
const modelYaw = Math.PI;

/** Loads one model per category and sets up the shared aircraft state. */
export const initAircraft = async ({ view }: InitAircraftProps) => {
  // TODO(math): metresToUnits.math.ts: metresToUnits(radius), the scale from model metres to scene units.
  const unitsPerDegree = view.radius / 180; // the map is 2 radii wide for 360°
  const planeUnits = a320Degrees * unitsPerDegree;
  // One factor for every model, so an A380 still looks about twice a Cessna.
  const metresToUnits = planeUnits / a320Metres * 2.5;

  /** Loads one category's .glb, scaled and wrapped so it can be placed and turned. */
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

          // Centre the model and sit its bottom at the reported altitude.
          // TODO(math): groundOffset.math.ts: groundOffset(box), the shift that centres the model with its bottom at y = 0.
          const box = new three.Box3().setFromObject(model); // measured after scaling, so in scene units
          const centre = box.getCenter(new three.Vector3());
          const height = box.max.y - box.min.y;
          model.position.copy(centre).negate();
          model.position.y += height * 0.5;

          // The wrapper gets moved and turned; the model inside keeps its centring and yaw.
          const wrapper = new three.Group();
          wrapper.add(model);
          resolve([category, wrapper]);
        },
        undefined,
        reject,
      );
    });
  }

  // Loaded once; each aircraft gets a clone, which shares geometry and materials.
  const templates = new Map(await Promise.all(modelled.map(loadModel)));

  // Same projector as the terrain, so planes line up with the map.
  const place = projector(view);

  // Every aircraft on screen, keyed by hex.
  const traffic = new Map<string, Tracked>();

  return { templates, place, traffic };
};
