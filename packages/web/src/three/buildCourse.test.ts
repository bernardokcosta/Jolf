import { generateHole } from '@julf/engine';
import { describe, expect, it } from 'vitest';
import { buildCourse } from './buildCourse';

describe('buildCourse', () => {
  it('constrói a cena a partir de um buraco gerado', () => {
    const { hole } = generateHole('scene-seed', 3);
    const scene = buildCourse(hole);
    expect(scene.group.children.length).toBeGreaterThan(10);
    // Toda parede vira uma malha na cena.
    expect(scene.group.children.length).toBeGreaterThanOrEqual(hole.walls.length);
    // Contagens batem com os dados do buraco.
    expect(scene.sweepers.length).toBe(hole.sweepers.length);
    expect(scene.bladeGroups.length).toBe(hole.fans.length);
    expect(scene.flagGroup).not.toBeNull();
  });
});
