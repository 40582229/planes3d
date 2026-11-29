import * as three from 'three';
import type { GlobeData } from '../globeDataInit';

interface GlobeInitProps extends Omit<GlobeData, 'width' | 'height'> {
  scene: three.Scene;
}

export const globeInit = ({
  view,
  positions,
  indices,
  colors,
  scene,
}: GlobeInitProps) => {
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
};
