import * as THREE from 'three';
import { palette } from './palette';

/** As many people as can sit close enough to be told from the plain figures of the crowd. */
const MOST = 90;

const HAIR = palette.crowd.hair.map((c) => new THREE.Color(c));

/** A figure in a chair, seen from the row behind: it faces +z, and its feet are at the origin. */
function figure(): { body: THREE.BufferGeometry; head: THREE.BufferGeometry; hair: THREE.BufferGeometry } {
  const oval = [1, 1.18, 1.08] as const;
  return {
    body: new THREE.CapsuleGeometry(0.13, 0.27, 6, 16).scale(1.45, 1, 1).translate(0, 0.68, 0),
    head: new THREE.SphereGeometry(0.103, 18, 12).scale(...oval).translate(0, 1.05, 0),
    // A cap pushed back: over the crown and down to the neck.
    hair: new THREE.SphereGeometry(0.112, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)
      .scale(...oval)
      .rotateX(-0.75)
      .translate(0, 1.056, -0.004),
  };
}

/**
 * The people around a visitor who sits down in a seat. The crowd is made of boxes, which is
 * all that can be seen of it from afar; the few within arm's reach are rounder.
 */
export class Company {
  private readonly body: THREE.InstancedMesh;
  private readonly head: THREE.InstancedMesh;
  private readonly hair: THREE.InstancedMesh;

  constructor(parent: THREE.Object3D, material: THREE.Material) {
    const { body, head, hair } = figure();
    [this.body, this.head, this.hair] = [body, head, hair].map((geometry) => {
      const mesh = new THREE.InstancedMesh(geometry, material, MOST);
      mesh.count = 0;
      mesh.frustumCulled = false;
      // Of its own colour from the first frame on, or its shader would have to change later.
      for (let k = 0; k < MOST; k++) mesh.setColorAt(k, HAIR[0]);
      parent.add(mesh);
      return mesh;
    });
    this.head.instanceMatrix = this.hair.instanceMatrix = this.body.instanceMatrix;
  }

  static readonly most = MOST;

  /** Seats these people; `place` writes the matrix of one. */
  seat(
    seats: readonly number[],
    place: (mesh: THREE.InstancedMesh, k: number, seat: number) => void,
    look: (seat: number) => { shirt: THREE.Color; skin: THREE.Color; hair: number },
  ): void {
    seats.forEach((seat, k) => {
      const { shirt, skin, hair } = look(seat);
      place(this.body, k, seat);
      this.body.setColorAt(k, shirt);
      this.head.setColorAt(k, skin);
      this.hair.setColorAt(k, HAIR[Math.floor(hair * HAIR.length)]);
    });
    for (const mesh of [this.body, this.head, this.hair]) {
      mesh.count = seats.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
