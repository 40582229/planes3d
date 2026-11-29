import * as three from 'three';
import type { GlobeData } from '../globeDataInit';

interface GlobeInitProps extends Omit<GlobeData, 'width' | 'height'> {
  scene: three.Scene;
}

/** Builds the terrain mesh and its lights, and adds them to the scene. */
export const globeInit = ({
  view,
  positions,
  indices,
  colors,
  scene,
}: GlobeInitProps) => {
  const geometry = new three.BufferGeometry();
  geometry.setAttribute('position', new three.BufferAttribute(positions, 3)); // x, y, z per vertex
  geometry.setAttribute('color', new three.BufferAttribute(colors, 3)); // r, g, b per vertex
  // Three indices per triangle, so a vertex shared by triangles is stored once.
  geometry.setIndex(new three.BufferAttribute(indices, 1));

  // Lit materials need normals; without them the terrain renders black.
  geometry.computeVertexNormals();

  // Intensities look high because three.js divides light by PI.
  scene.add(new three.AmbientLight(0xffffff, 1.5)); // so nothing is fully black
  const sun = new three.DirectionalLight(0xffffff, 1.6); // shows the relief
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
};
