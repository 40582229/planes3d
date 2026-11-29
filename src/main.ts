import { globeDataInit, globeInit, globeRendererInit } from './Globe';
import { initAircraft } from './Aircraft';
import type { EmitterCategory } from './Aircraft';

/* planes3d: live ADS-B aircraft over a 3D terrain map.
   earth-geo-data loads the elevation grid and turns it into vertices; this file
   builds the scene and places aircraft from the relay's WebSocket feed. */

const { view, positions, colors, indices } = await globeDataInit();

const { scene, renderer, camera, controls } = globeRendererInit({ view });

globeInit({ view, positions, colors, indices, scene });

const {
  aircraftAt,
  altitudeScale,
  place,
  radians,
  traffic,
  fallbackCategory,
  templates,
} = await initAircraft({ view });

/* ── aircraft feed ─────────────────────────────────────────────────────────
   One relay message = one aircraft. Aviation units: altitude in feet, speed in
   knots, track in degrees clockwise from true north. */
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
  place.write(aircraftAt, 0, message.lon, message.lat, altitudeM);
  entry.mesh.position.set(aircraftAt[0], aircraftAt[1], aircraftAt[2]);

  // Track is clockwise from north; three.js turns counter-clockwise about +y, hence the minus.
  entry.mesh.rotation.y = -(message.track ?? 0) * radians;

  entry.lastSeen = Date.now();
}

/* ── live traffic ──────────────────────────────────────────────────────────
   A message arrives, the plane jumps there. No smoothing yet. Positions use the
   same projector as the terrain, so planes line up with the map. */
const relayUrl =
  new URLSearchParams(location.search).get('relay') ??
  'ws://192.168.0.184:3001';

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
