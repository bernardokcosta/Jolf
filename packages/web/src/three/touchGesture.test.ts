import { describe, expect, it } from 'vitest';
import { ORBIT_RAD_PER_PX, TouchGesture } from './touchGesture';

describe('gestos de toque', () => {
  it('um dedo só não mexe na câmera', () => {
    const g = new TouchGesture();
    g.down(1, 100, 100);
    expect(g.move(1, 150, 100)).toBeNull();
    expect(g.active).toBe(false);
  });

  it('afastar os dedos aproxima a câmera', () => {
    const g = new TouchGesture();
    g.down(1, 100, 100);
    g.down(2, 200, 100);
    expect(g.move(2, 300, 100)?.zoom).toBeCloseTo(0.5);
  });

  it('deslizar os dois dedos gira sem dar zoom', () => {
    const g = new TouchGesture();
    g.down(1, 100, 100);
    g.down(2, 200, 100);
    const a = g.move(1, 140, 100)!;
    const b = g.move(2, 240, 100)!;
    expect(a.yaw + b.yaw).toBeCloseTo(-40 * ORBIT_RAD_PER_PX);
    expect(a.zoom * b.zoom).toBeCloseTo(1);
  });

  it('segue ativo até o último dedo sair', () => {
    const g = new TouchGesture();
    g.down(1, 0, 0);
    g.down(2, 100, 0);
    g.up(2);
    expect(g.active).toBe(true);
    expect(g.move(1, 50, 0)).toBeNull();
    g.up(1);
    expect(g.active).toBe(false);
  });

  it('torcer através de 180 graus não dá salto', () => {
    const g = new TouchGesture();
    g.down(1, 100, 100);
    g.down(2, 0, 101);
    expect(Math.abs(g.move(2, 0, 99)!.yaw)).toBeLessThan(0.1);
  });
});
