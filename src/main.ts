import { globeDataInit, globeInit, globeRendererInit } from './Globe';
import { deleteAircraft, initAircraft, updateAircraft } from './Aircraft';
import { initSocket } from './Socket';

// planes3d: live ADS-B aircraft on a 3D terrain map. This file only wires the parts together.

const { view, positions, colors, indices } = await globeDataInit();

const { scene, renderer, camera, controls } = globeRendererInit({ view });

globeInit({ view, positions, colors, indices, scene });

const { traffic, templates, place } = await initAircraft({ view });

// Badge shown while the relay is down, so an empty sky doesn't look broken.
const relayStatus = document.querySelector<HTMLElement>('.relay-status')!; // always in index.html

initSocket({
  onMessage: (raw) => updateAircraft({ raw, scene, templates, place, traffic }),
  onStatus: (connected) => {
    relayStatus.hidden = connected;
  },
});

/** Runs once per frame: controls, stale aircraft, then draw. */
function tick(): void {
  // Keep the orbit target above the ground.
  if (controls.target.y < 0) controls.target.y = 0;

  controls.update(); // needed every frame for dragging and damping

  deleteAircraft({ scene, traffic });

  renderer.render(scene, camera);
  window.requestAnimationFrame(tick);
}
tick();

// Match the camera and canvas to the new window size, or the map stretches.
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
