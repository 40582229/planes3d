import * as three from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { projector } from 'earth-geo-data';
import { globeDataInit, globeInit, globeRendererInit } from './Globe';

/* planes3d: live ADS-B aircraft over a 3D terrain map.
   earth-geo-data loads the elevation grid and turns it into vertices; this file
   builds the scene and places aircraft from the relay's WebSocket feed. */

const { view, positions, colors, indices } = await globeDataInit();

const { scene, renderer, camera, controls } = globeRendererInit({ view });

globeInit({ view, positions, colors, indices, scene });

/* ── aircraft feed ─────────────────────────────────────────────────────────
   One relay message = one aircraft. Aviation units: altitude in feet, speed in
   knots, track in degrees clockwise from true north. */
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
type EmitterCategory =
  ModelledCategory | 'A0' | 'C1' | 'C2' | 'C3' | 'C4' | 'C5';

interface Aircraft {
  /** ICAO address, the unique key per aircraft. */
  hex: string;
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
  squawk?: string;
  onGround?: boolean;
  category?: EmitterCategory;
  /** Epoch ms when the relay last heard this aircraft. */
  lastSeen: number;
}

// Checks for undefined, not falsy: 0 is a valid lat/lon.
function hasPosition(
  aircraft: Aircraft,
): aircraft is Aircraft & { lat: number; lon: number } {
  return aircraft.lat !== undefined && aircraft.lon !== undefined;
}

/* ── live traffic ──────────────────────────────────────────────────────────
   A message arrives, the plane jumps there. No smoothing yet. Positions use the
   same projector as the terrain, so planes line up with the map. */
const relayUrl =
  new URLSearchParams(location.search).get('relay') ??
  'ws://192.168.0.184:3001';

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
const at = new Float32Array(3);

const radians = Math.PI / 180;

interface Tracked {
  readonly mesh: three.Group;
  lastSeen: number;
}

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

function receive(raw: string): void {
  const message = JSON.parse(raw) as Aircraft;
  if (!hasPosition(message)) return; // the relay filters these too

  // C categories are ground vehicles and obstacles, not aircraft.
  if (message.category?.startsWith('C')) return;

  let entry = traffic.get(message.hex);
  if (!entry) {
    const template =
      templates.get(message.category ?? fallbackCategory) ??
      templates.get(fallbackCategory);
    if (!template) return; // only if the fallback model failed to load
    entry = { mesh: template.clone(true), lastSeen: 0 };
    scene.add(entry.mesh);
    traffic.set(message.hex, entry);
  }

  // feet -> metres, because the projector works in metres
  const altitudeM = (message.altitude ?? 0) * 0.3048 * altitudeScale;
  place.write(at, 0, message.lon, message.lat, altitudeM);
  entry.mesh.position.set(at[0], at[1], at[2]);

  // Track is clockwise from north; three.js turns counter-clockwise about +y, hence the minus.
  entry.mesh.rotation.y = -(message.track ?? 0) * radians;

  entry.lastSeen = Date.now();
}

// Reconnect 2 s after the socket closes (relay restart, wifi drop).
function listen(): void {
  // Chrome throws at once for ws:// on an HTTPS page; don't let that stop the map loading.
  let socket: WebSocket;
  try {
    socket = new WebSocket(relayUrl);
  } catch (error) {
    console.warn(`relay: can't connect to ${relayUrl}`, error);
    return;
  }
  socket.onopen = () => console.log(`relay: ${relayUrl}`);
  socket.onmessage = (event) => receive(event.data as string);
  socket.onerror = () => socket.close();
  socket.onclose = () => setTimeout(listen, 2000);
}

listen();

// Remove aircraft not heard from for 30 s. Uses local time, not the relay's clock.
const staleMs = 30_000;

function tick(): void {
  // Keep the orbit target above the ground.
  if (controls.target.y < 0) controls.target.y = 0;

  controls.update(); // needed every frame for dragging and damping

  const cutoff = Date.now() - staleMs;
  for (const [hex, entry] of traffic) {
    if (entry.lastSeen > cutoff) continue;
    scene.remove(entry.mesh);
    traffic.delete(hex);
  }

  renderer.render(scene, camera);
  window.requestAnimationFrame(tick);
}
tick();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
