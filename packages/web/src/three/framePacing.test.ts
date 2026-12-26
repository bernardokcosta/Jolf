import { describe, expect, it } from 'vitest';
import { FramePacer, type Motion } from './framePacing';

/** Intervalos entre desenhos num monitor de `hz`, depois de conhecer a taxa dele. */
function drawn(hz: number, motion: Motion, pacer = new FramePacer()): number[] {
  const tick = 1000 / hz;
  const at: number[] = [];
  for (let i = 1; i <= 600; i++) {
    if (pacer.shouldDraw(i * tick, i < 60 ? 'full' : motion) && i > 120) at.push(i * tick);
  }
  return at.slice(1).map((t, i) => t - at[i]!);
}

describe('FramePacer', () => {
  it('desenha em todo quadro quando algo importante se mexe', () => {
    for (const hz of [60, 144, 240]) expect(Math.max(...drawn(hz, 'full'))).toBeCloseTo(1000 / hz);
  });

  it('nunca passa do teto e mantém o intervalo constante', () => {
    for (const hz of [60, 75, 120, 144, 165, 240]) {
      for (const [motion, max] of [['obstacles', 1000 / 60], ['decor', 1000 / 30]] as const) {
        const gaps = drawn(hz, motion);
        expect(Math.max(...gaps), `${motion} a ${hz} Hz`).toBeLessThan(max + 0.6);
        expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.01);
      }
    }
  });

  it('economiza de verdade: 30 por segundo de enfeite a 60 Hz e a 240 Hz', () => {
    expect(drawn(60, 'decor')[0]).toBeCloseTo(1000 / 30);
    expect(drawn(240, 'decor')[0]).toBeCloseTo(1000 / 30);
  });

  it('volta à taxa cheia no quadro seguinte', () => {
    const pacer = new FramePacer();
    drawn(144, 'decor', pacer);
    const base = 700 * (1000 / 144);
    expect(pacer.shouldDraw(base, 'full')).toBe(true);
    expect(pacer.shouldDraw(base + 1000 / 144, 'full')).toBe(true);
  });

  it('num aparelho lento desenha sempre que o navegador deixa', () => {
    const pacer = new FramePacer();
    for (let i = 1; i <= 100; i++) expect(pacer.shouldDraw(i * 40, 'decor')).toBe(true);
  });
});
