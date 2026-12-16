import { describe, expect, it } from 'vitest';
import { buildBlueprintHole, COURSES_100 } from './courses.js';
import { generateHole, validateHolePath } from './generator.js';
import { heightAt, rectContains, surfaceAt } from './hole.js';
import { simulateShot } from './simulate.js';

describe('COURSES_100 (catálogo de 20 fases artesanais)', () => {
  it('possui exatamente 20 fases com IDs 1..20 e nomes únicos', () => {
    expect(COURSES_100).toHaveLength(20);
    const ids = COURSES_100.map((c) => c.id);
    const names = new Set(COURSES_100.map((c) => c.name));
    expect(ids).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(names.size).toBe(20);
  });

  it('todas as 20 fases são jogáveis (caminho BFS válido, tee/cup limpos, elementos dentro do piso, par 2..9)', () => {
    for (const bp of COURSES_100) {
      const { hole, par } = buildBlueprintHole(bp);
      const floors = hole.floorRects ?? [hole.bounds];
      const onFloor = (p: { x: number; z: number }) => floors.some((r) => rectContains(r, p));

      expect(validateHolePath(hole), `Fase #${bp.id} (${bp.name}) falhou no BFS`).toBe(true);
      expect(onFloor(hole.tee), `Tee fora do piso na fase #${bp.id}`).toBe(true);
      expect(onFloor(hole.cup.pos), `Cup fora do piso na fase #${bp.id}`).toBe(true);
      expect(heightAt(hole, hole.tee.x, hole.tee.z), `Tee elevado na fase #${bp.id}`).toBe(0);
      expect(heightAt(hole, hole.cup.pos.x, hole.cup.pos.z), `Cup elevado na fase #${bp.id}`).toBe(0);
      expect(surfaceAt(hole, hole.tee.x, hole.tee.z), `Tee na água na fase #${bp.id}`).not.toBe('water');
      expect(surfaceAt(hole, hole.cup.pos.x, hole.cup.pos.z), `Cup na água na fase #${bp.id}`).not.toBe('water');
      expect(par).toBeGreaterThanOrEqual(2);
      expect(par).toBeLessThanOrEqual(9);

      for (const portal of hole.portals ?? []) {
        expect(onFloor(portal.a), `Portal A fora do piso na fase #${bp.id}`).toBe(true);
        expect(onFloor(portal.b), `Portal B fora do piso na fase #${bp.id}`).toBe(true);
      }

      for (const bumper of hole.bumpers) {
        expect(onFloor(bumper.pos), `Bumper fora do piso na fase #${bp.id}`).toBe(true);
      }

      for (const sw of hole.sweepers) {
        expect(onFloor(sw.center), `Sweeper fora do piso na fase #${bp.id}`).toBe(true);
        const distToCup = Math.hypot(sw.center.x - hole.cup.pos.x, sw.center.z - hole.cup.pos.z);
        expect(
          distToCup,
          `Sweeper invade o buraco na fase #${bp.id} (${bp.name})`,
        ).toBeGreaterThan(sw.length + hole.cup.radius);
      }

      for (const patch of hole.heights) {
        const center = {
          x: (patch.rect.minX + patch.rect.maxX) / 2,
          z: (patch.rect.minZ + patch.rect.maxZ) / 2,
        };
        expect(onFloor(center), `Rampa fora do piso na fase #${bp.id}`).toBe(true);
      }

      const shot = simulateShot(hole, hole.tee, 0.25, 0.65);
      expect(['rest', 'holed', 'water', 'timeout']).toContain(shot.outcome);
      expect(Number.isFinite(shot.endPos.x) && Number.isFinite(shot.endPos.z)).toBe(true);
    }
  });

  it('generateHole percorre todas as 20 fases sem repetir numa mesma sala', () => {
    const seen = new Set<number>();
    for (let i = 1; i <= 20; i++) {
      const { hole } = generateHole(`sala-teste:hole:${i}`, i);
      seen.add(hole.courseId!);
    }
    expect(seen.size).toBe(20);
  });
});
