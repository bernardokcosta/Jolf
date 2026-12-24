import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createGamePlugin,
  type GameHostContext,
  type GamePluginPermission,
  type GameRoundSettlementInput,
} from './index.js';

interface FakeHost {
  host: GameHostContext;
  voice: Set<string>;
  settleCalls: GameRoundSettlementInput[];
  failSettle: { current: boolean };
}

function fakeHost(): FakeHost {
  const voice = new Set<string>(['host', 'u2', 'u3']);
  const settleCalls: GameRoundSettlementInput[] = [];
  const failSettle = { current: false };
  const host: GameHostContext = {
    gameId: 'jolf',
    version: '0.1.0',
    getChannelSpaceId: () => 'space-1',
    isUserInVoice: (_channelId, userId) => voice.has(userId),
    notifyChannel: vi.fn(),
    getProfiles: (_spaceId, userIds) =>
      Object.fromEntries(
        userIds.map((id) => [
          id,
          {
            userId: id,
            username: id,
            displayName: `Name ${id}`,
            nickname: null,
            avatarUrl: null,
            avatarColor: '#888888',
          },
        ]),
      ),
    progression: {
      settleRound: (input) => {
        settleCalls.push(input);
        if (failSettle.current) throw new Error('boom');
        return {
          roundId: input.roundId,
          status: 'credited' as const,
          participants: input.participants.map((p) => ({
            userId: p.userId,
            place: p.place,
            team: null,
            score: p.score,
            xp: p.xp,
            outcome: p.outcome,
          })),
        };
      },
      readRanking: () => {
        throw new Error('não usado nos testes');
      },
    },
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
  return { host, voice, settleCalls, failSettle };
}

type Snapshot = {
  revision: number;
  phase: string;
  currentPlayerId: string | null;
  players: { userId: string; strokes: number }[];
};

const cmd = (plugin: ReturnType<typeof createGamePlugin>, roomId: string, userId: string, body: unknown) =>
  plugin.handleCommand(roomId, 'chan-1', userId, body, {}) as Snapshot;

/** Fecha o buraco 1 com tacadas de potência zero alternadas (10 por jogador). */
function closeHole1(
  plugin: ReturnType<typeof createGamePlugin>,
  roomId: string,
  snap: Snapshot,
): Snapshot {
  let cur = snap;
  const shots = (snap as unknown as { strokeLimit: number }).strokeLimit * 2;
  for (let i = 0; i < shots; i++) {
    const shooter = cur.currentPlayerId!;
    cur = cmd(plugin, roomId, shooter, {
      type: 'shoot',
      gameId: 'jolf',
      revision: cur.revision,
      angleRad: 0,
      power: 0,
    });
  }
  return cur;
}

describe('JOLF server-plugin', () => {
  it('fluxo completo: cria, entra, começa, tacadas e liquida ranking', () => {
    const { host, settleCalls } = fakeHost();
    const plugin = createGamePlugin(host);

    const { roomId } = plugin.createRoom('chan-1', 'host', {}, {});
    expect(cmd(plugin, roomId, 'u2', { type: 'join', gameId: 'jolf' }).players).toHaveLength(2);

    // u2 não é host: start recusado.
    const lobby = plugin.getState(roomId, 'chan-1', 'host', {}) as Snapshot;
    expect(
      cmd(plugin, roomId, 'u2', { type: 'start', gameId: 'jolf', revision: lobby.revision }),
    ).toEqual({ rejected: 'jolf_not_host', status: 403 });

    let snap = cmd(plugin, roomId, 'host', {
      type: 'start',
      gameId: 'jolf',
      revision: lobby.revision,
    });
    expect(snap.phase).toBe('playing');
    expect(snap.currentPlayerId).toBe('host');

    // Tacada fora da vez e payload inválido são recusados.
    expect(
      cmd(plugin, roomId, 'u2', {
        type: 'shoot',
        gameId: 'jolf',
        revision: snap.revision,
        angleRad: 0,
        power: 0.5,
      }),
    ).toEqual({ rejected: 'jolf_not_your_turn', status: 409 });
    expect(() =>
      cmd(plugin, roomId, 'host', {
        type: 'shoot',
        gameId: 'jolf',
        revision: snap.revision,
        angleRad: 0,
        power: 2,
      }),
    ).toThrow(/invalid_body/);
    expect(() => cmd(plugin, roomId, 'host', { type: 'nope', gameId: 'jolf' })).toThrow(
      /invalid_body/,
    );
    expect(() => cmd(plugin, roomId, 'host', { type: 'join', gameId: 'juno' })).toThrow(
      /invalid_body/,
    );

    snap = cmd(plugin, roomId, 'host', {
      type: 'shoot',
      gameId: 'jolf',
      revision: snap.revision,
      angleRad: 0.2,
      power: 0.4,
    });
    expect(snap.currentPlayerId).toBe('u2');

    snap = cmd(plugin, roomId, 'host', {
      type: 'finishMatch',
      gameId: 'jolf',
      revision: snap.revision,
    });
    expect(snap.phase).toBe('finished');
    // Nenhum buraco fechado: só abandonados -> settle pulado (XP 0 p/ todos).
    expect(settleCalls).toHaveLength(0);

    // listRooms reflete a sala; dispose limpa.
    const rooms = plugin.listRooms('chan-1');
    expect(rooms).toHaveLength(1);
    expect(rooms[0]!.maxPlayers).toBe(6);
    expect(rooms[0]!.hostName).toBe('Name host');
    plugin.dispose();
    expect(plugin.listRooms('chan-1')).toHaveLength(0);
  });

  it('usa só as permissões declaradas no manifesto', () => {
    const { permissions } = JSON.parse(
      readFileSync(new URL('../../../manifest.json', import.meta.url), 'utf8'),
    ) as { permissions: GamePluginPermission[] };
    const { host, settleCalls } = fakeHost();
    const used = new Set<GamePluginPermission>();
    const guard =
      <A extends unknown[], R>(permission: GamePluginPermission, call: (...args: A) => R) =>
      (...args: A): R => {
        used.add(permission);
        if (!permissions.includes(permission)) throw new Error(`permissão ausente: ${permission}`);
        return call(...args);
      };
    const plugin = createGamePlugin({
      ...host,
      isUserInVoice: guard('voice.presence', host.isUserInVoice),
      getProfiles: guard('profiles.read', host.getProfiles),
      progression: {
        settleRound: guard('ranking.write', host.progression.settleRound),
        readRanking: guard('ranking.read', host.progression.readRanking),
      },
    });
    const { roomId } = plugin.createRoom('chan-1', 'host', {}, {});
    let snap = cmd(plugin, roomId, 'u2', { type: 'join', gameId: 'jolf' });
    snap = cmd(plugin, roomId, 'host', { type: 'start', gameId: 'jolf', revision: snap.revision });
    snap = closeHole1(plugin, roomId, snap);
    cmd(plugin, roomId, 'host', { type: 'finishMatch', gameId: 'jolf', revision: snap.revision });
    plugin.tick();
    plugin.listRooms('chan-1');
    expect(settleCalls).toHaveLength(1);
    expect([...used].sort()).toEqual([...permissions].sort());
  });

  it('join fora do canal de voz é recusado; lotação respeitada', () => {
    const { host, voice } = fakeHost();
    const plugin = createGamePlugin(host);
    const { roomId } = plugin.createRoom('chan-1', 'host', {}, {});

    expect(() => cmd(plugin, roomId, 'lurker', { type: 'join', gameId: 'jolf' })).toThrow(
      /game_voice_required/,
    );

    for (const id of ['u2', 'u3', 'u4', 'u5', 'u6']) {
      voice.add(id);
      cmd(plugin, roomId, id, { type: 'join', gameId: 'jolf' });
    }
    voice.add('u7');
    expect(cmd(plugin, roomId, 'u7', { type: 'join', gameId: 'jolf' })).toEqual({
      rejected: 'jolf_room_full',
      status: 409,
    });
    expect(plugin.listRooms('chan-1')[0]!.playerCount).toBe(6);
  });

  it('settle que falha é retentado no tick até liquidar', () => {
    const { host, settleCalls, failSettle } = fakeHost();
    const plugin = createGamePlugin(host);
    const { roomId } = plugin.createRoom('chan-1', 'host', {}, {});
    cmd(plugin, roomId, 'u2', { type: 'join', gameId: 'jolf' });
    let snap = plugin.getState(roomId, 'chan-1', 'host', {}) as Snapshot;
    snap = cmd(plugin, roomId, 'host', {
      type: 'start',
      gameId: 'jolf',
      revision: snap.revision,
    });
    snap = closeHole1(plugin, roomId, snap);

    failSettle.current = true;
    expect(() =>
      cmd(plugin, roomId, 'host', {
        type: 'finishMatch',
        gameId: 'jolf',
        revision: snap.revision,
      }),
    ).toThrow(/boom/);
    // A partida terminou mesmo com a liquidação pendente.
    expect((plugin.getState(roomId, 'chan-1', 'host', {}) as Snapshot).phase).toBe('finished');

    failSettle.current = false;
    plugin.tick();
    // 1 tentativa falha + 1 retry no tick.
    expect(settleCalls.length).toBeGreaterThanOrEqual(2);
    const before = settleCalls.length;
    plugin.tick();
    expect(settleCalls.length).toBe(before);
  });

  it('settle pendente retém a sala mesmo se todos saírem', () => {
    const { host, settleCalls, failSettle } = fakeHost();
    const plugin = createGamePlugin(host);
    const { roomId } = plugin.createRoom('chan-1', 'host', {}, {});
    cmd(plugin, roomId, 'u2', { type: 'join', gameId: 'jolf' });
    let snap = plugin.getState(roomId, 'chan-1', 'host', {}) as Snapshot;
    snap = cmd(plugin, roomId, 'host', { type: 'start', gameId: 'jolf', revision: snap.revision });
    snap = closeHole1(plugin, roomId, snap);

    failSettle.current = true;
    expect(() =>
      cmd(plugin, roomId, 'host', { type: 'finishMatch', gameId: 'jolf', revision: snap.revision }),
    ).toThrow(/boom/);

    cmd(plugin, roomId, 'host', { type: 'leave', gameId: 'jolf' });
    cmd(plugin, roomId, 'u2', { type: 'leave', gameId: 'jolf' });
    // Sala retida para o retry — XP não se perde.
    expect(plugin.hasActiveRooms?.()).toBe(true);

    failSettle.current = false;
    const before = settleCalls.length;
    plugin.tick();
    expect(settleCalls.length).toBeGreaterThan(before);
    // Liquidada e vazia: descartada no tick seguinte.
    plugin.tick();
    expect(plugin.hasActiveRooms?.()).toBe(false);
  });

  it('settle sempre falhando: para de retentar mas não derruba a sala com jogadores', () => {
    const { host, settleCalls, failSettle } = fakeHost();
    const plugin = createGamePlugin(host);
    const { roomId } = plugin.createRoom('chan-1', 'host', {}, {});
    cmd(plugin, roomId, 'u2', { type: 'join', gameId: 'jolf' });
    let snap = plugin.getState(roomId, 'chan-1', 'host', {}) as Snapshot;
    snap = cmd(plugin, roomId, 'host', { type: 'start', gameId: 'jolf', revision: snap.revision });
    snap = closeHole1(plugin, roomId, snap);

    failSettle.current = true;
    expect(() =>
      cmd(plugin, roomId, 'host', { type: 'finishMatch', gameId: 'jolf', revision: snap.revision }),
    ).toThrow(/boom/);

    for (let i = 0; i < 15; i++) plugin.tick();
    // Tentativas pararam (teto) — chamadas não crescem mais...
    const calls = settleCalls.length;
    expect(calls).toBeLessThanOrEqual(10);
    plugin.tick();
    expect(settleCalls.length).toBe(calls);
    // ...mas a sala continua viva para os jogadores.
    expect(plugin.listRooms('chan-1')[0]?.playerCount).toBe(2);
    expect((plugin.getState(roomId, 'chan-1', 'host', {}) as Snapshot).phase).toBe('finished');
  });

  it('settle só liquida completed: abandonado fora, mesmo com perfil no host', () => {
    const { host, voice, settleCalls } = fakeHost();
    voice.add('ghost-user');
    const plugin = createGamePlugin(host);
    const { roomId } = plugin.createRoom('chan-1', 'host', {}, {});
    cmd(plugin, roomId, 'u2', { type: 'join', gameId: 'jolf' });
    cmd(plugin, roomId, 'ghost-user', { type: 'join', gameId: 'jolf' });
    let snap = plugin.getState(roomId, 'chan-1', 'host', {}) as Snapshot;
    snap = cmd(plugin, roomId, 'host', { type: 'start', gameId: 'jolf', revision: snap.revision });
    cmd(plugin, roomId, 'ghost-user', { type: 'leave', gameId: 'jolf' });

    // Host e u2 fecham o buraco 1 (limite de tacadas de cada um, alternando).
    snap = plugin.getState(roomId, 'chan-1', 'host', {}) as Snapshot;
    const shots = (snap as unknown as { strokeLimit: number }).strokeLimit * 2;
    for (let i = 0; i < shots; i++) {
      const shooter = (snap as unknown as { currentPlayerId: string }).currentPlayerId;
      snap = cmd(plugin, roomId, shooter, {
        type: 'shoot',
        gameId: 'jolf',
        revision: snap.revision,
        angleRad: 0,
        power: 0,
      });
    }
    snap = cmd(plugin, roomId, 'host', { type: 'finishMatch', gameId: 'jolf', revision: snap.revision });

    expect(settleCalls).toHaveLength(1);
    const ids = settleCalls[0]!.participants.map((p) => p.userId);
    expect(ids).not.toContain('ghost-user');
    expect(ids).toEqual(expect.arrayContaining(['host', 'u2']));
  });

  it('sala inexistente ou de outro canal responde game_room_not_found', () => {
    const { host } = fakeHost();
    const plugin = createGamePlugin(host);
    const { roomId } = plugin.createRoom('chan-1', 'host', {}, {});
    expect(() => plugin.getState('nope', 'chan-1', 'host', {})).toThrow(/game_room_not_found/);
    expect(() => plugin.getState(roomId, 'chan-2', 'host', {})).toThrow(/game_room_not_found/);
    // Espectador no mesmo canal consegue ler o estado para assistir a partida sem erro.
    const specState = plugin.getState(roomId, 'chan-1', 'stranger', {}) as { roomId: string };
    expect(specState.roomId).toBe(roomId);
  });

  describe('quem fecha o jogo sem sair da call', () => {
    const TURN_MS = 31_000;

    function playing() {
      vi.useFakeTimers();
      vi.setSystemTime(1_000_000);
      const { host } = fakeHost();
      const plugin = createGamePlugin(host);
      const { roomId } = plugin.createRoom('chan-1', 'host', {}, {});
      const snap = cmd(plugin, roomId, 'u2', { type: 'join', gameId: 'jolf' });
      cmd(plugin, roomId, 'host', { type: 'start', gameId: 'jolf', revision: snap.revision });
      const read = (userId: string) => plugin.getState(roomId, 'chan-1', userId, {}) as LeftSnapshot;
      const putt = () =>
        cmd(plugin, roomId, 'u2', {
          type: 'shoot',
          gameId: 'jolf',
          revision: read('u2').revision,
          angleRad: 0,
          power: 0,
        });
      const expireTurn = () => {
        vi.advanceTimersByTime(TURN_MS);
        plugin.tick();
      };
      return { plugin, roomId, read, putt, expireTurn };
    }

    type LeftSnapshot = Omit<Snapshot, 'players'> & { hostId: string; players: { userId: string; left: boolean }[] };
    const isLeft = (snap: LeftSnapshot, userId: string) =>
      snap.players.find((p) => p.userId === userId)!.left;

    afterEach(() => vi.useRealTimers());

    it('perde os turnos no segundo tempo esgotado e volta ao reabrir', () => {
      const { plugin, roomId, read, putt, expireTurn } = playing();
      expireTurn();
      expect(isLeft(read('u2'), 'host')).toBe(false);
      putt();
      expireTurn();
      expect(isLeft(read('u2'), 'host')).toBe(true);
      expect(read('u2').hostId).toBe('u2');

      cmd(plugin, roomId, 'host', { type: 'join', gameId: 'jolf' });
      expect(isLeft(read('u2'), 'host')).toBe(false);
    });

    it('quem só está distraído, com o jogo aberto, continua na partida', () => {
      const { read, putt, expireTurn } = playing();
      expireTurn();
      putt();
      read('host');
      expireTurn();
      expect(isLeft(read('u2'), 'host')).toBe(false);
    });
  });
});
