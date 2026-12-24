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

  describe('Veyvox 1.18.4', () => {
    type Posted = Record<string, unknown> & { type: string };

    /** Host que só guarda o que recebeu e manda o que o teste pedir. */
    function open(init: Record<string, unknown> = {}) {
      const sent: Posted[] = [];
      const parent = { postMessage: (message: Posted) => sent.push(message) } as unknown as Window;
      const opened = new VeyvoxBridgeTransport(window, parent);
      bridge = opened;
      const host = (data: Record<string, unknown>) =>
        window.dispatchEvent(new MessageEvent('message', { data, source: parent }));
      host({
        type: 'host:init',
        protocolVersion: 1,
        roomId: 'r1',
        user: { id: 'me', username: 'me', displayName: 'Eu', avatarUrl: null },
        locale: 'pt-BR',
        audio: { deafened: false, sfxVolume: 1 },
        focused: true,
        capabilities: {},
        ...init,
      });
      return { opened, host, of: (type: string) => sent.filter((m) => m.type === type) };
    }

    const features = { visibility: 1, keyEvents: 1, presentation: 1, registeredSfx: 1 };

    it('repassa as teclas ao host, sem as repetições de quem segura', () => {
      const { of } = open({ visible: true, features });
      expect(of('game:set_keys')).toHaveLength(1);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', repeat: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyV' }));
      expect(of('game:key_event')).toEqual([
        { type: 'game:key_event', code: 'KeyV', down: true },
        { type: 'game:key_event', code: 'KeyV', down: false },
      ]);
    });

    it('num Veyvox anterior não manda mensagens novas e conta como visível', () => {
      const { opened, of } = open();
      opened.setPresentation(true);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }));
      expect([...of('game:set_keys'), ...of('game:key_event'), ...of('game:set_presentation')]).toEqual([]);
      expect(opened.getContext()).toMatchObject({ visible: true, immersive: false });
    });

    it('acompanha visibilidade e tela inteira', () => {
      const { opened, host } = open({ visible: true, features });
      const seen = vi.fn();
      opened.onContextChanged(seen);
      host({ type: 'host:visibility_changed', visible: false, reason: 'minimized' });
      host({ type: 'host:presentation_changed', immersive: true, orientation: 'any', keepAwake: true });
      expect(seen).toHaveBeenLastCalledWith(expect.objectContaining({ visible: false, immersive: true }));
    });

    it('pede o estado de novo quando o foco volta (a chamada pode ter caído)', () => {
      const { opened, host } = open({ visible: true, features });
      const reload = vi.fn();
      opened.onInvalidated(reload);
      host({ type: 'host:focus_changed', focused: false });
      expect(reload).not.toHaveBeenCalled();
      host({ type: 'host:focus_changed', focused: true });
      expect(reload).toHaveBeenCalledTimes(1);
    });
  });
});
