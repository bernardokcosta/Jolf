import { describe, expect, it } from 'vitest';
import { buildBlueprintHole, COURSES_100 } from './courses.js';
import { generateHole, validateHolePath } from './generator.js';
import { heightAt, surfaceAt } from './hole.js';

describe('COURSES_100 (catálogo de 10 fases artesanais)', () => {
  it('possui exatamente 10 fases com IDs 1..10 e nomes únicos', () => {
    expect(COURSES_100).toHaveLength(10);
    const ids = new Set(COURSES_100.map((c) => c.id));
    const names = new Set(COURSES_100.map((c) => c.name));
    expect(ids.size).toBe(10);
    expect(names.size).toBe(10);
  });

  it('todas as 10 fases são jogáveis (caminho BFS válido, tee/cup limpos, par 2..9)', () => {
    for (const bp of COURSES_100) {
      const { hole, par } = buildBlueprintHole(bp);
      expect(validateHolePath(hole), `Fase #${bp.id} (${bp.name}) falhou no BFS`).toBe(true);
      expect(heightAt(hole, hole.tee.x, hole.tee.z), `Tee elevado na fase #${bp.id}`).toBe(0);
      expect(heightAt(hole, hole.cup.pos.x, hole.cup.pos.z), `Cup elevado na fase #${bp.id}`).toBe(0);
      expect(surfaceAt(hole, hole.cup.pos.x, hole.cup.pos.z), `Cup na água na fase #${bp.id}`).not.toBe('water');
      expect(par).toBeGreaterThanOrEqual(2);
      expect(par).toBeLessThanOrEqual(9);
    }
  });

  it('generateHole percorre todas as 10 fases sem repetir numa mesma sala', () => {
    const seen = new Set<number>();
    for (let i = 1; i <= 10; i++) {
      const { hole } = generateHole(`sala-teste:hole:${i}`, i);
      seen.add(hole.courseId!);
    }
    expect(seen.size).toBe(10);
  });
});
