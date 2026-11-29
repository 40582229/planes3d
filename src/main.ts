import * as three from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { projector } from 'earth-geo-data';
import { globeDataInit, globeRendererInit } from './Globe';

/* planes3d: live ADS-B aircraft over a 3D terrain map.
   earth-geo-data loads the elevation grid and turns it into vertices; this file
   builds the scene and places aircraft from the relay's WebSocket feed. */

const { view, positions, colors, indices } = await globeDataInit();

const { scene, renderer, camera, controls } = globeRendererInit({ view });


/* ── terrain mesh ──────────────────────────────────────────────────────────
   3 numbers per vertex (x, y, z) and per colour (r, g, b). The index lists which
   three vertices make each triangle, so each vertex is stored once. */
const geometry = new three.BufferGeometry();
geometry.setAttribute('position', new three.BufferAttribute(positions, 3));
geometry.setAttribute('color', new three.BufferAttribute(colors, 3));
geometry.setIndex(new three.BufferAttribute(indices, 1)); // 1 number per index

// Lit materials need normals; without them the terrain renders black.
geometry.computeVertexNormals();

// Ambient so nothing is fully black, directional to show the relief.
// three.js divides light by PI, which is why the intensities look high.
scene.add(new three.AmbientLight(0xffffff, 1.5));
const sun = new three.DirectionalLight(0xffffff, 1.6);
sun.position.set(view.radius * 0.4, view.radius * 0.8, view.radius * 0.3); // over the camera's shoulder
scene.add(sun);

const material = new three.MeshPhysicalMaterial({
  vertexColors: true,
  side: three.DoubleSide,
});
// Pushes the terrain back in depth so lines drawn on it don't flicker.
material.polygonOffset = true;
material.polygonOffsetFactor = 1;
material.polygonOffsetUnits = 1;

const mesh = new three.Mesh(geometry, material);
scene.add(mesh);

/* ── aircraft feed ─────────────────────────────────────────────────────────
   One relay message = one aircraft. Aviation units: altitude in feet, speed in
   knots, track in degrees clockwise from true north. */
type EmitterCategory =
  | 'A0'
  | 'A1'
  | 'A2'
  | 'A3'
  | 'A4'
  | 'A5'
  | 'A6'
  | 'A7'
  | 'B1'
  | 'B2'
  | 'B3'
  | 'B4'
  | 'B6'
  | 'B7'
  | 'C1'
  | 'C2'
  | 'C3'
  | 'C4'
  | 'C5';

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
   A380 is still about twice a Cessna. Sized in degrees so it works on both
   the map and the globe. */
const a320Metres = 36;
const a320Degrees = 0.072;
const unitsPerDegree =
  view.surface === 'sphere' ? (view.radius * Math.PI) / 180 : view.radius / 180;
const planeUnits = a320Degrees * unitsPerDegree;
const metresToUnits = planeUnits / a320Metres;

// Aircraft altitude multiplier. 1 = honest heights.
const altitudeScale = 1.0;

// Models face +Z; three.js forward is -Z, so turn them 180°.
const modelYaw = Math.PI;

const place = projector(view);
const at = new Float32Array(3);

/* ── orientation ───────────────────────────────────────────────────────────
   Map: up +y, east +x, north -z everywhere.
   Globe: up is away from the centre, so the axes are rebuilt per position. */
const pole = new three.Vector3(0, 1, 0);
const upAxis = new three.Vector3();
const eastAxis = new three.Vector3();
const northAxis = new three.Vector3();
const heading = new three.Vector3();
const rightAxis = new three.Vector3();
const backAxis = new three.Vector3();
const basis = new three.Matrix4();
const radians = Math.PI / 180;

function orient(
  mesh: three.Object3D,
  x: number,
  y: number,
  z: number,
  track: number | undefined,
): void {
  if (view.surface === 'sphere') {
    upAxis.set(x, y, z).normalize();
    eastAxis.crossVectors(pole, upAxis);
    // At a pole there is no east; pick +x so the maths stays finite.
    if (eastAxis.lengthSq() < 1e-8) eastAxis.set(1, 0, 0);
    eastAxis.normalize();
    northAxis.crossVectors(upAxis, eastAxis);
  } else {
    upAxis.copy(pole);
    eastAxis.set(1, 0, 0);
    northAxis.set(0, 0, -1);
  }

  // Compass angle (clockwise from north): north pairs with cos, east with sin.
  const theta = (track ?? 0) * radians;
  heading
    .copy(northAxis)
    .multiplyScalar(Math.cos(theta))
    .addScaledVector(eastAxis, Math.sin(theta));
  rightAxis
    .copy(eastAxis)
    .multiplyScalar(Math.cos(theta))
    .addScaledVector(northAxis, -Math.sin(theta));
  backAxis.copy(heading).negate(); // nose is -Z, so the third axis points backwards

  mesh.quaternion.setFromRotationMatrix(
    basis.makeBasis(rightAxis, upAxis, backAxis),
  );
}

interface Tracked {
  readonly mesh: three.Group;
  lastSeen: number;
}

const traffic = new Map<string, Tracked>();

// Emitter category -> model. Unknown (incl. A0) falls back to an airliner.
const modelFor: Readonly<Record<string, string>> = {
  A1: 'a1',
  A2: 'a2',
  A3: 'a3',
  A4: 'a4',
  A5: 'a5',
  A6: 'a6',
  A7: 'a7',
  B1: 'b1',
  B2: 'b2',
  B3: 'b3',
  B4: 'b4',
  B6: 'b6',
  B7: 'b7',
};
const fallbackModel = 'a3';

const modelKeys = [
  'a1',
  'a2',
  'a3',
  'a4',
  'a5',
  'a6',
  'a7',
  'b1',
  'b2',
  'b3',
  'b4',
  'b6',
  'b7',
];

// Load each model once; aircraft get clones, which share geometry and materials.
function loadModel(key: string): Promise<[string, three.Group]> {
  return new Promise((resolve, reject) => {
    new GLTFLoader().load(
      `${import.meta.env.BASE_URL}data/models/ac_${key}.glb`,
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
        resolve([key, wrapper]);
      },
      undefined,
      reject,
    );
  });
}

const templates = new Map<string, three.Group>();
for (const [key, wrapper] of await Promise.all(modelKeys.map(loadModel))) {
  templates.set(key, wrapper);
}

function receive(raw: string): void {
  const message = JSON.parse(raw) as Aircraft;
  if (!hasPosition(message)) return; // the relay filters these too

  // C categories are ground vehicles and obstacles, not aircraft.
  if (message.category?.startsWith('C')) return;

  let entry = traffic.get(message.hex);
  if (!entry) {
    const template = templates.get(
      modelFor[message.category ?? ''] ?? fallbackModel,
    );
    if (!template) return; // models still loading, or one failed
    entry = { mesh: template.clone(true), lastSeen: 0 };
    scene.add(entry.mesh);
    traffic.set(message.hex, entry);
  }

  // feet -> metres, because the projector works in metres
  const altitudeM = (message.altitude ?? 0) * 0.3048 * altitudeScale;
  place.write(at, 0, message.lon, message.lat, altitudeM);
  entry.mesh.position.set(at[0], at[1], at[2]);

  orient(entry.mesh, at[0], at[1], at[2], message.track);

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
  // Keep the orbit target above the ground on the map.
  if (view.surface === 'plane' && controls.target.y < 0) controls.target.y = 0;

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
