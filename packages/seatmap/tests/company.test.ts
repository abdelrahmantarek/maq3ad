import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Company } from '../src/scene/company';

const look = () => ({ shirt: new THREE.Color('#0f766e'), skin: new THREE.Color('#d9a47a'), hair: 0.99 });
const place = (mesh: THREE.InstancedMesh, k: number, seat: number) =>
  mesh.setMatrixAt(k, new THREE.Matrix4().makeTranslation(seat, 0, 0));

describe('the people around a seat', () => {
  it('are drawn in their own seats, body, head and hair', () => {
    const group = new THREE.Group();
    const company = new Company(group, new THREE.MeshLambertMaterial());
    company.seat([7, 12], place, look);
    expect(group.children).toHaveLength(3);
    for (const mesh of group.children as THREE.InstancedMesh[]) {
      expect(mesh.count).toBe(2);
      const at = new THREE.Matrix4();
      mesh.getMatrixAt(1, at);
      expect(at.elements[12]).toBe(12);
    }
  });

  it('leave with the visitor', () => {
    const group = new THREE.Group();
    const company = new Company(group, new THREE.MeshLambertMaterial());
    company.seat([1, 2, 3], place, look);
    company.seat([], place, look);
    expect((group.children as THREE.InstancedMesh[]).map(({ count }) => count)).toEqual([0, 0, 0]);
  });

  it('sit upright between the seat and the eyes of whoever is behind them', () => {
    const group = new THREE.Group();
    new Company(group, new THREE.MeshLambertMaterial());
    const [body, head, hair] = (group.children as THREE.InstancedMesh[]).map(({ geometry }) => {
      geometry.computeBoundingBox();
      return geometry.boundingBox!;
    });
    expect(body.min.y).toBeGreaterThan(0.35);
    expect(body.max.y).toBeLessThan(head.max.y);
    expect(head.min.y).toBeLessThan(body.max.y);
    expect(hair.max.y).toBeLessThan(1.25);
    expect(body.max.x - body.min.x).toBeLessThan(0.45);
  });
});
