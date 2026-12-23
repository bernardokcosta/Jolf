import type { JolfSnapshot } from '@jolf/engine';
import { planBotShot, type BotShot } from './botPlan';

/**
 * Pensa a tacada do bot fora da thread principal: num celular são centenas de
 * ms, e a tela congelaria a cada vez de bot. Sem Worker, pensa aqui mesmo.
 * Um pedido por vez.
 */
export class BotThinker {
  private worker: Worker | null = null;
  private workerFailed = typeof Worker === 'undefined';

  think(snap: JolfSnapshot): Promise<BotShot | null> {
    const worker = this.ensureWorker();
    if (!worker) return Promise.resolve(planBotShot(snap));
    return new Promise((resolve) => {
      worker.onmessage = (e: MessageEvent<BotShot | null>) => resolve(e.data);
      worker.onerror = () => {
        this.dispose();
        this.workerFailed = true;
        resolve(planBotShot(snap));
      };
      worker.postMessage(snap);
    });
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  private ensureWorker(): Worker | null {
    if (this.workerFailed) return null;
    try {
      this.worker ??= new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      this.workerFailed = true;
    }
    return this.worker;
  }
}
