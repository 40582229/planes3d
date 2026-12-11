import { globeDataInit, globeInit, globeRendererInit } from './Globe';
import { deleteAircraft, initAircraft, updateAircraft } from './Aircraft';
import { initSocket } from './Socket';
import { initStatus } from './Status';

// planes3d: live ADS-B aircraft on a 3D terrain map. This file only wires the parts together.

const { view, positions, colors, indices } = await globeDataInit();

const { scene, renderer, camera, controls } = globeRendererInit({ view });

globeInit({ view, positions, colors, indices, scene });

const { traffic, templates, place } = await initAircraft({ view });

// Corner badge, so an empty sky doesn't look broken.
const { onStatus, updateStatus } = initStatus();

initSocket({
  onMessage: (raw) => updateAircraft({ raw, scene, templates, place, traffic }),
  onStatus,
});

/** Runs once per frame: controls, stale aircraft, then draw. */
const tick = (): void => {
  // Keep the orbit target above the ground.
  if (controls.target.y < 0) controls.target.y = 0;

  controls.update(); // needed every frame for dragging and damping

  deleteAircraft({ scene, traffic });

  updateStatus({ planeCount: traffic.size });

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
