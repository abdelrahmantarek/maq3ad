import * as THREE from 'three';
import type { Extent } from './framing';
import { palette } from './palette';

/** Distance of the stars from the centre spot (m). */
const SKY_RADIUS = 1400;

function starField(count = 1800, radius = SKY_RADIUS): THREE.Points {
  const pos = new Float32Array(count * 3);
  let seed = 1337;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const theta = rnd() * Math.PI * 2;
    const phi = Math.acos(rnd() * 0.96);
    pos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = radius * Math.cos(phi) + 20;
    pos[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const { stars, starSize } = palette.sky;
  const m = new THREE.PointsMaterial({ color: stars, size: starSize, sizeAttenuation: false, fog: false });
  return new THREE.Points(g, m);
}

/** Everything around the stadium that is not built: sky, fog and light. */
export function buildEnvironment(scene: THREE.Scene, extent: Extent): void {
  const { sky, fog, light } = palette;
  scene.background = new THREE.Color(sky.background);
  // The far side of a stadium stays out of the fog, however large it is.
  scene.fog = new THREE.Fog(fog.color, Math.max(fog.near, extent.halfWidth * 4), fog.far);

  scene.add(new THREE.AmbientLight(light.ambient.color, light.ambient.intensity));
  scene.add(new THREE.HemisphereLight(light.hemisphere.sky, light.hemisphere.ground, light.hemisphere.intensity));
  const sun = new THREE.DirectionalLight(light.sun.color, light.sun.intensity);
  sun.position.set(...light.sun.direction);
  scene.add(sun);
  scene.add(starField());
}
