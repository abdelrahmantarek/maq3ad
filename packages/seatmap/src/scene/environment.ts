import * as THREE from 'three';
import type { Extent } from './framing';
import { palette } from './palette';

/** Distance of the sky from the centre spot, and of the edge of the land behind it (m). */
const SKY_RADIUS = 1400;
const LAND_RADIUS = 1500;

/** Gives every corner of a shape its own colour. */
function tint(geometry: THREE.BufferGeometry, colorAt: (x: number, y: number, z: number) => THREE.Color): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) colorAt(position.getX(i), position.getY(i), position.getZ(i)).toArray(colors, i * 3);
  return geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Morning air: deeper overhead, and as pale as the land where the two meet. */
function buildSky(): THREE.Mesh {
  const [top, middle, horizon] = [palette.sky.top, palette.sky.middle, palette.sky.horizon].map((c) => new THREE.Color(c));
  const dome = tint(new THREE.SphereGeometry(SKY_RADIUS, 24, 24), (_, y) => {
    const height = Math.max(0, y / SKY_RADIUS);
    return height < 0.3
      ? horizon.clone().lerp(middle, THREE.MathUtils.smoothstep(height, 0.02, 0.3))
      : middle.clone().lerp(top, THREE.MathUtils.smoothstep(height, 0.3, 0.95));
  });
  const sky = new THREE.Mesh(
    dome,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  sky.renderOrder = -1;
  return sky;
}

/** The land the stadium stands on, a lawn close to it. */
function buildLand({ halfWidth, halfDepth }: Extent): THREE.Mesh {
  const [near, far] = [palette.ground.near, palette.ground.far].map((c) => new THREE.Color(c));
  const lawn = Math.max(halfWidth, halfDepth);
  const land = tint(new THREE.RingGeometry(0.01, LAND_RADIUS, 48, 40), (x, y) =>
    near.clone().lerp(far, THREE.MathUtils.smoothstep(Math.hypot(x, y), lawn * 0.8, lawn * 3)),
  );
  const ground = new THREE.Mesh(land, new THREE.MeshBasicMaterial({ vertexColors: true }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.2;
  return ground;
}

/** Everything around the stadium that is not built: sky, land, haze and light. */
export function buildEnvironment(scene: THREE.Scene, extent: Extent): void {
  const { fog, light } = palette;
  // The far side of a stadium stays out of the haze, however large it is.
  scene.fog = new THREE.Fog(fog.color, Math.max(fog.near, extent.halfWidth * 5), fog.far);
  scene.background = new THREE.Color(palette.sky.horizon);
  scene.add(buildSky(), buildLand(extent));

  scene.add(new THREE.AmbientLight(light.ambient.color, light.ambient.intensity));
  scene.add(new THREE.HemisphereLight(light.hemisphere.sky, light.hemisphere.ground, light.hemisphere.intensity));
  const sun = new THREE.DirectionalLight(light.sun.color, light.sun.intensity);
  sun.position.set(...light.sun.direction);
  scene.add(sun);
}
