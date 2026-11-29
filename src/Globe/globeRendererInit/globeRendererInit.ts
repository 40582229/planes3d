import * as three from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { GlobeData } from '../globeDataInit';

type GlobeRendererInitProps = Pick<GlobeData, 'view'>;

/** Creates the scene, camera, renderer and orbit controls. */
export const globeRendererInit = ({ view }: GlobeRendererInitProps) => {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.canvas')!; // always in index.html
  const scene = new three.Scene();
  // far = 16 radii, enough to see the whole map from the furthest camera.
  const camera = new three.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    1,
    view.radius * 16,
  );

  // Start position: angled over the map.
  camera.position.set(0, view.radius * 0.7, view.radius * 1.1);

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

/** Left-drag orbits, right-drag pans, wheel zooms, R resets. Needs controls.update() every frame. */
const setOrbitControls = ({
  view,
  camera,
  renderer,
}: SetOrbitControlsProps) => {
  const controls = new OrbitControls(camera, renderer.domElement);

  controls.target.set(0, 0, 0);

  controls.enableDamping = true; // glide to a stop instead of stopping dead
  controls.dampingFactor = 0.05;
  controls.rotateSpeed = 0.6;

  // Distance is measured to the target, which sits on the ground.
  controls.minDistance = view.radius * 0.0005;
  controls.maxDistance = view.radius * 4;

  controls.zoomToCursor = true; // zoom toward the pointer, not the centre

  // Stop just above the horizon, so the camera can't go under the map.
  controls.minPolarAngle = 0.05;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;

  controls.enablePan = true;
  controls.screenSpacePanning = true; // pan follows the screen, so you can move up too
  controls.panSpeed = 1;
  controls.keyPanSpeed = 30;

  // Remember the start position so R can go back to it.
  const home = camera.position.clone();

  addEventListener('keydown', (event) => {
    if (event.key !== 'r' && event.key !== 'R') return;
    camera.position.copy(home);
    controls.target.set(0, 0, 0);
    controls.update();
  });

  return { controls };
};
