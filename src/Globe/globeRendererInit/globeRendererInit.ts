import * as three from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { GlobeData } from '../globeDataInit';

type GlobeRendererInitProps = Pick<GlobeData, 'view'>;

export const globeRendererInit = ({ view }: GlobeRendererInitProps) => {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.canvas')!;
  const scene = new three.Scene();
  // far = 16 radii, enough to see the whole map or globe from the furthest camera
  const camera = new three.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    1,
    view.radius * 16,
  );

  // Start position: angled over the map, or far enough out to see the whole globe.
  camera.position.set(
    0,
    view.surface === 'sphere' ? view.radius * 1.0 : view.radius * 0.7,
    view.surface === 'sphere' ? view.radius * 2.6 : view.radius * 1.1,
  );

  const renderer = new three.WebGLRenderer({ canvas, antialias: true });
  // Sharp on retina screens; capped at 2 so 3x phones don't render 9x the pixels.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const { controls } = setOrbitControls({ view, camera, renderer });

  return { scene, renderer, camera, controls };
};

interface SetOrbitControlsProps extends GlobeRendererInitProps {
  camera: three.PerspectiveCamera;
  renderer: three.WebGLRenderer;
}

const setOrbitControls = ({
  view,
  camera,
  renderer,
}: SetOrbitControlsProps) => {
  /* ── camera controls ───────────────────────────────────────────────────────
     Left-drag orbits, right-drag pans, wheel zooms. controls.update() must run
   every frame (see tick) or dragging does nothing. */
  const controls = new OrbitControls(camera, renderer.domElement);

  controls.target.set(0, 0, 0);

  controls.enableDamping = true; // glide to a stop instead of stopping dead
  controls.dampingFactor = 0.05;
  controls.rotateSpeed = 0.6;

  // Distance is measured to the target, which sits on the ground.
  controls.minDistance = view.radius * 0.0005;
  controls.maxDistance = view.radius * (view.surface === 'sphere' ? 6 : 4);

  controls.zoomToCursor = true; // zoom toward the pointer, not the centre

  // Map: stop just above the horizon. Globe: allow pole to pole.
  controls.minPolarAngle = 0.05;
  controls.maxPolarAngle =
    view.surface === 'sphere' ? Math.PI - 0.05 : Math.PI / 2 - 0.02;

  controls.enablePan = true;
  controls.screenSpacePanning = true; // pan follows the screen, so you can move up too
  controls.panSpeed = 1;
  controls.keyPanSpeed = 30;

  // R resets the camera.
  const home = camera.position.clone();

  addEventListener('keydown', (event) => {
    if (event.key !== 'r' && event.key !== 'R') return;
    camera.position.copy(home);
    controls.target.set(0, 0, 0);
    controls.update();
  });

  return { controls };
};
