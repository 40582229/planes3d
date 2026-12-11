import { projector } from 'earth-geo-data';
import * as three from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { GlobeData } from '../globeDataInit';

type GlobeRendererInitProps = Pick<GlobeData, 'view'>;

// Start view: over the sea just north of Scotland, so the UK is in frame, looking south to Africa.
const cameraLon = -3.4;
const cameraLat = 66; // far enough north that all of Scotland is in frame
const targetLon = -2;
const targetLat = 51; // southern England, so Africa sits higher up the view

/** Creates the scene, camera, renderer and orbit controls. */
export const globeRendererInit = ({ view }: GlobeRendererInitProps) => {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.canvas')!; // always in index.html
  const scene = new three.Scene();
  // far = 16 radii, enough to see the whole map from the furthest camera.
  const camera = new three.PerspectiveCamera(
    30,
    window.innerWidth / window.innerHeight,
    1,
    view.radius / 2,
  );

  /* One colour for the sky and the haze in front of it, so the far edge of the
     map dissolves instead of ending on a line. A day/night cycle drives this. */
  const horizon = new three.Color(0x9fb3c8);
  scene.background = horizon;
  // Fog reaches full at the camera's far plane, so the clip line is hidden.
  scene.fog = new three.Fog(horizon, view.radius * 0.10, view.radius / 2);
  // Same projector as the terrain, so lat/lon land on the right spot of the map.

  const place = projector(view);
  const point = new Float32Array(3);

  place.write(point, 0, cameraLon, cameraLat, 0);
  camera.position.set(point[0], view.radius * 0.04, point[2]); // height in scene units

  place.write(point, 0, targetLon, targetLat, 0);
  const target = new three.Vector3(point[0], 0, point[2]);

  const renderer = new three.WebGLRenderer({ canvas, antialias: true });
  // Sharp on retina screens; capped at 2 so 3x phones don't render 9x the pixels.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const { controls } = setOrbitControls({ view, camera, renderer, target });

  return { scene, renderer, camera, controls };
};

interface SetOrbitControlsProps extends GlobeRendererInitProps {
  camera: three.PerspectiveCamera;
  renderer: three.WebGLRenderer;
  /** The point the camera looks at and orbits around. */
  target: three.Vector3;
}

/** Left-drag orbits, right-drag pans, wheel zooms, R resets. Needs controls.update() every frame. */
const setOrbitControls = ({
  view,
  camera,
  renderer,
  target,
}: SetOrbitControlsProps) => {
  const controls = new OrbitControls(camera, renderer.domElement);

  controls.target.copy(target);
  controls.update(); // turn the camera to face the target before the first frame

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
    controls.target.copy(target);
    controls.update();
  });

  return { controls };
};
