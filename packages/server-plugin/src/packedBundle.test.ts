import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { createGamePlugin, type GameHostContext } from './index.js';

/**
 * Testa o ARTEFATO EMPACOTADO (dist/server.mjs, o arquivo que vai dentro do
 * tar do plugin), não o fonte. Roda só depois de `pnpm build`; sem o dist,
 * o teste é pulado (a suíte roda antes do build no fluxo normal).
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const bundlePath = path.resolve(here, '..', 'dist', 'server.mjs');

describe.skipIf(!existsSync(bundlePath))('bundle empacotado dist/server.mjs', () => {
  it('joga uma partida completa de 2 jogadores com host fake', async () => {
    const mod = (await import(bundlePath)) as {
      createGamePlugin: typeof createGamePlugin;
    };
    const settle = vi.fn((input: { participants: unknown[] }) => ({
      roundId: 'x',
      status: 'credited' as const,
      participants: input.participants,
    }));
    const host: GameHostContext = {
      gameId: 'jolf',
      version: '0.1.0',
      getChannelSpaceId: () => 'space-1',
      isUserInVoice: () => true,
      notifyChannel: vi.fn(),
      getProfiles: (_spaceId, userIds) =>
        Object.fromEntries(
          userIds.map((id) => [
            id,
            {
              userId: id,
              username: id,
              displayName: id,
              nickname: null,
              avatarUrl: null,
              avatarColor: '#888888',
            },
          ]),
        ),
      progression: {
        settleRound: settle as never,
        readRanking: () => {
          throw new Error('não usado');
        },
      },
      log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    };

    const plugin = mod.createGamePlugin(host);
    const { roomId } = plugin.createRoom('chan', 'p1', {}, {});
    let snap = plugin.handleCommand(
      roomId,
      'chan',
      'p2',
      { type: 'join', gameId: 'jolf' },
      {},
    ) as { revision: number; phase: string; strokeLimit: number };
    snap = plugin.handleCommand(
      roomId,
      'chan',
      'p1',
      { type: 'start', gameId: 'jolf', revision: snap.revision },
      {},
    ) as typeof snap;
    expect(snap.phase).toBe('playing');

    // Fecha o buraco 1 (limite de tacadas de cada um, alternando) para haver completed no settle.
    const shots = snap.strokeLimit * 2;
    for (let i = 0; i < shots; i++) {
      const shooter = (snap as unknown as { currentPlayerId: string }).currentPlayerId;
      snap = plugin.handleCommand(
        roomId,
        'chan',
        shooter,
        { type: 'shoot', gameId: 'jolf', revision: snap.revision, angleRad: 0, power: 0 },
        {},
      ) as typeof snap;
    }
    snap = plugin.handleCommand(
      roomId,
      'chan',
      'p1',
      { type: 'finishMatch', gameId: 'jolf', revision: snap.revision },
      {},
    ) as typeof snap;
    expect(snap.phase).toBe('finished');
    expect(settle).toHaveBeenCalledTimes(1);
    expect(plugin.listRooms('chan')).toHaveLength(1);
    plugin.dispose();
  });
});
