import { JolfMatch } from '@jolf/engine';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { planBotShot } from './botPlan';
import { BotThinker } from './botThinker';

function botTurn() {
  const host = { userId: 'h', name: 'H' };
  const match = new JolfMatch('r', 'c', host, { now: () => 1000, present: () => true, changed: () => {} });
  match.command(host, { type: 'addBot', revision: match.snapshot().revision });
  match.command(host, { type: 'start', revision: match.snapshot().revision });
  match.command(host, { type: 'shoot', revision: match.snapshot().revision, angleRad: 0, power: 0 });
  return match.snapshot();
}

describe('BotThinker', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pensa na própria thread quando não há Worker', async () => {
    const snap = botTurn();
    const shot = await new BotThinker().think(snap);
    expect(shot).not.toBeNull();
    expect(shot).toEqual(planBotShot(snap));
  });

  it('se o Worker falhar, o bot joga assim mesmo', async () => {
    const terminate = vi.fn();
    class BrokenWorker {
      onmessage: unknown = null;
      onerror: (() => void) | null = null;
      terminate = terminate;
      postMessage() {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal('Worker', BrokenWorker);
    const snap = botTurn();
    const thinker = new BotThinker();
    expect(await thinker.think(snap)).toEqual(planBotShot(snap));
    expect(terminate).toHaveBeenCalledOnce();
    expect(await thinker.think(snap)).toEqual(planBotShot(snap));
  });
});
