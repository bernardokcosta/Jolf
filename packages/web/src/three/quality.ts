/** Níveis de qualidade gráfica e ajuste automático por tempo de quadro. */

export type GraphicsTier = 'low' | 'medium' | 'high';
export type GraphicsPreference = 'auto' | GraphicsTier;

export const GRAPHICS_PREFERENCES: readonly GraphicsPreference[] = ['auto', 'low', 'medium', 'high'];

export interface TierSettings {
  maxPixelRatio: number;
  /** Celular e tablet têm tela densa e pequena: precisam de mais pixels por ponto. */
  touchMaxPixelRatio: number;
  /** 0 = sem mapa de sombra (a sombra de contato das bolas e paredes continua). */
  shadowMapSize: number;
  clearcoat: boolean;
}

export const TIER_SETTINGS: Record<GraphicsTier, TierSettings> = {
  high: { maxPixelRatio: 2, touchMaxPixelRatio: 2, shadowMapSize: 2048, clearcoat: true },
  medium: { maxPixelRatio: 1.25, touchMaxPixelRatio: 1.6, shadowMapSize: 1024, clearcoat: true },
  low: { maxPixelRatio: 0.8, touchMaxPixelRatio: 1.15, shadowMapSize: 0, clearcoat: false },
};

/** Palpite inicial do modo automático; o monitor de quadros corrige depois. */
export function guessInitialTier(
  cores: number | undefined,
  memoryGb: number | undefined,
  touch = false,
): GraphicsTier {
  if ((memoryGb !== undefined && memoryGb <= 2) || (cores !== undefined && cores <= 2)) return 'low';
  if ((memoryGb !== undefined && memoryGb <= 4) || (cores !== undefined && cores <= 4)) return 'medium';
  // Núcleos não dizem nada sobre a GPU de um celular, e o iOS nem informa memória.
  return touch ? 'medium' : 'high';
}

const WARMUP_FRAMES = 90;
const WINDOW_FRAMES = 60;
/** ~42 fps: abaixo disso a mira já parece travada. */
const SLOW_FRAME_MS = 24;
/** Pausas (aba oculta, troca de buraco) não contam como lentidão. */
const IGNORE_FRAME_MS = 1000;

/**
 * Decide quando baixar a qualidade: duas janelas lentas seguidas. Se baixar não
 * melhorar o tempo de quadro, o limite não é a GPU (ex.: tela de 30 Hz ou
 * economia de bateria), então para de mexer.
 */
export class FrameBudget {
  private skip = WARMUP_FRAMES;
  private count = 0;
  private sum = 0;
  private slowWindows = 0;
  private avgBeforeDrop: number | null = null;
  private frozen = false;

  /** Ignora os próximos quadros (compilação de shaders de um buraco novo). */
  rewarm(): void {
    this.skip = WARMUP_FRAMES;
    this.count = 0;
    this.sum = 0;
    this.slowWindows = 0;
  }

  /** Devolve true quando a qualidade deve cair um nível. */
  sample(frameMs: number): boolean {
    if (this.frozen || frameMs > IGNORE_FRAME_MS) return false;
    if (this.skip > 0) {
      this.skip--;
      return false;
    }
    this.sum += frameMs;
    if (++this.count < WINDOW_FRAMES) return false;
    const avg = this.sum / this.count;
    this.count = 0;
    this.sum = 0;
    if (avg <= SLOW_FRAME_MS) {
      this.slowWindows = 0;
      this.avgBeforeDrop = null;
      return false;
    }
    if (this.avgBeforeDrop !== null && avg > this.avgBeforeDrop * 0.92) {
      this.frozen = true;
      return false;
    }
    if (++this.slowWindows < 2) return false;
    this.avgBeforeDrop = avg;
    this.rewarm();
    return true;
  }
}
