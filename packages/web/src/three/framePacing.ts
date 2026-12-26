/** Ritmo de desenho: jogo por turnos não precisa da taxa do monitor o tempo todo. */

/**
 * O que está se mexendo na cena:
 * - `full`: bola, câmera, mira ou efeito; desenha em todo quadro do monitor;
 * - `obstacles`: só varredores e portões à vista, que o jogador cronometra;
 * - `decor`: só enfeite (água, bandeira, hélices).
 */
export type Motion = 'full' | 'obstacles' | 'decor';

/** Intervalo máximo entre desenhos; num monitor de 60 Hz, `obstacles` já é a taxa cheia. */
const MAX_INTERVAL_MS: Record<Motion, number> = {
  full: 0,
  obstacles: 1000 / 60,
  decor: 1000 / 30,
};
const REFRESH_WINDOW = 30;

/**
 * Pula quadros do monitor em número inteiro (um a cada N), senão o intervalo
 * alternaria entre dois valores e o movimento ficaria aos trancos.
 */
export class FramePacer {
  private lastTick = 0;
  private lastDraw = -Infinity;
  private skipped = 0;
  private refreshMs = 1000 / 60;
  private windowMin = Infinity;
  private windowCount = 0;

  /** Chamar em todo quadro do monitor; `now` é o carimbo do requestAnimationFrame. */
  shouldDraw(now: number, motion: Motion): boolean {
    const delta = now - this.lastTick;
    this.lastTick = now;
    if (delta > 1) this.windowMin = Math.min(this.windowMin, delta);
    if (++this.windowCount >= REFRESH_WINDOW) {
      // O menor intervalo recente é o do monitor; os maiores são quadros perdidos.
      if (this.windowMin < 100) this.refreshMs = this.windowMin;
      this.windowMin = Infinity;
      this.windowCount = 0;
    }
    const max = MAX_INTERVAL_MS[motion];
    const every = Math.max(1, Math.floor((max + 0.5) / this.refreshMs));
    this.skipped++;
    if (this.skipped < every && now - this.lastDraw < max) return false;
    this.skipped = 0;
    this.lastDraw = now;
    return true;
  }
}
