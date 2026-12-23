import { describe, expect, it } from 'vitest';
import { FrameBudget, guessInitialTier } from './quality';

function run(budget: FrameBudget, ms: number, frames: number): number {
  let drops = 0;
  for (let i = 0; i < frames; i++) if (budget.sample(ms)) drops++;
  return drops;
}

describe('qualidade automática', () => {
  it('começa mais leve em máquinas simples', () => {
    expect(guessInitialTier(2, 8)).toBe('low');
    expect(guessInitialTier(4, 8)).toBe('medium');
    expect(guessInitialTier(8, 8)).toBe('high');
    expect(guessInitialTier(undefined, undefined)).toBe('high');
    expect(guessInitialTier(8, 8, true)).toBe('medium');
    expect(guessInitialTier(8, 2, true)).toBe('low');
  });

  it('não reduz a 60 fps', () => {
    expect(run(new FrameBudget(), 16.7, 2000)).toBe(0);
  });

  it('reduz quando fica lento e de novo se melhorou mas ainda está lento', () => {
    const b = new FrameBudget();
    expect(run(b, 50, 300)).toBe(1);
    expect(run(b, 35, 300)).toBe(1);
    expect(run(b, 16.7, 600)).toBe(0);
  });

  it('para de reduzir quando reduzir não adianta (tela de 30 Hz)', () => {
    expect(run(new FrameBudget(), 33.3, 5000)).toBe(1);
  });

  it('ignora pausas isoladas', () => {
    const b = new FrameBudget();
    run(b, 16.7, 100);
    expect(b.sample(5000)).toBe(false);
    expect(run(b, 16.7, 500)).toBe(0);
  });
});
