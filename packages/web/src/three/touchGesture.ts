/** Dois dedos no campo: deslizar ou torcer gira a câmera, pinça dá zoom. */

export interface CameraDelta {
  yaw: number;
  /** Fator multiplicado na distância da câmera. */
  zoom: number;
}

interface Point {
  x: number;
  y: number;
}

/** Radianos por pixel ao arrastar para girar (igual ao mouse). */
export const ORBIT_RAD_PER_PX = 0.008;

export class TouchGesture {
  private readonly points = new Map<number, Point>();
  private multi = false;

  /**
   * True desde o segundo dedo até todos saírem da tela: o dedo que sobra no
   * fim de uma pinça não pode começar uma tacada.
   */
  get active(): boolean {
    return this.multi;
  }

  down(id: number, x: number, y: number): void {
    this.points.set(id, { x, y });
    if (this.points.size >= 2) this.multi = true;
  }

  move(id: number, x: number, y: number): CameraDelta | null {
    const point = this.points.get(id);
    if (!point) return null;
    const [a, b] = [...this.points.values()];
    if (!a || !b || (point !== a && point !== b)) {
      this.points.set(id, { x, y });
      return null;
    }
    const before = measure(a, b);
    point.x = x;
    point.y = y;
    const after = measure(a, b);
    let twist = after.angle - before.angle;
    if (twist > Math.PI) twist -= 2 * Math.PI;
    else if (twist < -Math.PI) twist += 2 * Math.PI;
    return {
      yaw: twist - (after.midX - before.midX) * ORBIT_RAD_PER_PX,
      zoom: before.dist / after.dist,
    };
  }

  up(id: number): void {
    this.points.delete(id);
    if (this.points.size === 0) this.multi = false;
  }

  clear(): void {
    this.points.clear();
    this.multi = false;
  }
}

function measure(a: Point, b: Point): { midX: number; dist: number; angle: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { midX: (a.x + b.x) / 2, dist: Math.max(20, Math.hypot(dx, dy)), angle: Math.atan2(dy, dx) };
}
