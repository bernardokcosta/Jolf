import { buildBlueprintHole, COURSES_100, generateHole } from '@jolf/engine';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildCourse } from './buildCourse';

function countMeshes(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) n++;
  });
  return n;
}

describe('buildCourse', () => {
  it('constrói a cena a partir de um buraco gerado', () => {
    const { hole } = generateHole('scene-seed', 3);
    const scene = buildCourse(hole);
    expect(scene.group.children.length).toBeGreaterThan(5);
    // Contagens batem com os dados do buraco.
    expect(scene.sweepers.length).toBe(hole.sweepers.length);
    expect(scene.bladeGroups.length).toBe(hole.fans.length);
    expect(scene.flagGroup).not.toBeNull();
  });

  it('mantém todas as fases baratas de desenhar', { timeout: 60_000 }, () => {
    for (let i = 0; i < COURSES_100.length; i++) {
      const scene = buildCourse(buildBlueprintHole(COURSES_100[i]!).hole);
      const meshes = countMeshes(scene.group);
      expect(meshes, `fase ${i + 1}: ${meshes} malhas`).toBeLessThan(200);
      scene.group.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
        // Senão o three desenha duas vezes e recalcula o shader em todo quadro.
        if (mat?.transparent && mat.side === THREE.DoubleSide) expect(mat.forceSinglePass).toBe(true);
      });
    }
  });
});
