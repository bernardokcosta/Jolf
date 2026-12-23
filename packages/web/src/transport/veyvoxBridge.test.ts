import { afterEach, describe, expect, it, vi } from 'vitest';
import { TransportError } from './types';
import { VeyvoxBridgeTransport } from './veyvoxBridge';

type Sent = { type: string; requestId: string; endpoint: string };

/** Host falso: responde cada api_request com o que `answer` devolver. */
function connect(answer: (request: Sent) => Record<string, unknown>) {
  const parent = {
    postMessage: (message: Sent) => {
      if (message.type !== 'game:api_request') return;
      const data = { type: 'host:api_response', requestId: message.requestId, ...answer(message) };
      queueMicrotask(() =>
        window.dispatchEvent(new MessageEvent('message', { data, source: parent as unknown as Window })),
      );
    },
  };
  return new VeyvoxBridgeTransport(window, parent as unknown as Window);
}

describe('VeyvoxBridgeTransport', () => {
  let bridge: VeyvoxBridgeTransport | null = null;
  afterEach(() => {
    bridge?.ready().catch(() => {});
    bridge?.dispose();
    bridge = null;
    vi.restoreAllMocks();
  });

  it('transforma recusa de regra (HTTP 200) em TransportError com o código', async () => {
    bridge = connect(() => ({
      ok: true,
      status: 200,
      data: { rejected: 'jolf_not_your_turn', status: 409 },
    }));
    const error = await bridge.sendCommand({ type: 'shoot' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TransportError);
    expect(error).toMatchObject({ code: 'jolf_not_your_turn', status: 409 });
  });

  it('devolve o snapshot de um comando aceito', async () => {
    bridge = connect(() => ({ ok: true, status: 200, data: { roomId: 'r1', revision: 2 } }));
    await expect(bridge.sendCommand({ type: 'join' })).resolves.toEqual({ roomId: 'r1', revision: 2 });
  });

  it('converte user.avatar do ranking do host em URL', async () => {
    const entry = (id: string, avatar: string | null) => ({
      user: { id, username: id, displayName: null, avatar },
      nickname: null,
      rank: 1,
      totalXp: 100,
      wins: 1,
      completedRounds: 1,
    });
    bridge = connect(() => ({
      ok: true,
      status: 200,
      data: {
        total: 3,
        entries: [entry('a', 'foto.webp'), entry('b', 'https://x.test/b.png'), entry('c', null)],
        me: entry('a', 'foto.webp'),
      },
    }));
    const page = await bridge.readRanking(20, 0);
    expect(page.entries.map((e) => e.user?.avatarUrl)).toEqual([
      '/api/uploads/foto.webp',
      'https://x.test/b.png',
      null,
    ]);
  });
});
