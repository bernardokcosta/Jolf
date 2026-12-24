import type { JolfSnapshot } from '@jolf/engine';
import { describe, expect, it, vi } from 'vitest';
import { LocalTransport } from '../transport/localTransport';
import { TransportError, type JolfTransport } from '../transport/types';
import { needsResync, useJolfStore } from './jolfStore';

describe('jolfStore.join', () => {
  it('already_member recarrega o estado em vez de travar no erro', async () => {
    const transport = new LocalTransport();
    useJolfStore.setState({
      transport,
      context: await transport.ready(),
      snapshot: null,
      error: null,
    });
    // O host local já é membro: join volta already_member -> load() resolve.
    const ok = await useJolfStore.getState().join();
    expect(ok).toBe(true);
    expect(useJolfStore.getState().snapshot?.phase).toBe('lobby');
    expect(useJolfStore.getState().error).toBeNull();
    useJolfStore.getState().dispose();
  });

  it('load em partida comigo marcado left dispara join automático', async () => {
    const base: JolfSnapshot = {
      roomId: 'r1',
      phase: 'playing',
      revision: 5,
      hostId: 'me',
      players: [
        {
          userId: 'me',
          name: 'Eu',
          left: true,
          ball: { x: 2, z: 2 },
          strokes: 3,
          holeStrokes: 1,
          holedHole: false,
          pickedUpHole: false,
          holesCompleted: 0,
          closedHoles: 0,
          closedHoleStrokes: 0,
        },
      ],
      holeIndex: 1,
      totalHoles: 6,
      holeSeed: 'r1:hole:1',
      par: 3,
      strokeLimit: 10,
      lastNotice: null,
      currentPlayerId: 'me',
      lastShot: null,
      turnDeadlineAt: null,
    };
    const joined: JolfSnapshot = {
      ...base,
      revision: 6,
      players: base.players.map((p) => ({ ...p, left: false })),
    };
    const transport: JolfTransport = {
      mode: 'veyvox',
      ready: async () => {
        throw new Error('não usado');
      },
      getContext: () => null,
      readState: async () => base,
      sendCommand: async (body) => {
        if (body.type === 'join') return joined;
        throw new Error('comando inesperado');
      },
      onInvalidated: () => () => {},
      onContextChanged: () => () => {},
      leaveRoom: vi.fn(),
      minimize: vi.fn(),
      dispose: vi.fn(),
    };
    useJolfStore.setState({
      transport,
      context: {
        mode: 'veyvox',
        userId: 'me',
        username: 'me',
        displayName: 'Eu',
        avatarUrl: null,
        roomId: 'r1',
        channelId: 'c1',
        spaceId: 's1',
        locale: 'pt-BR',
        reducedMotion: false,
        audio: { deafened: false, sfxVolume: 1 },
        focused: true,
        capabilities: { ranking: true, bots: false },
      },
      snapshot: null,
      error: null,
    });
    await useJolfStore.getState().load();
    await vi.waitFor(() => {
      expect(useJolfStore.getState().snapshot?.players[0]?.left).toBe(false);
    });
    useJolfStore.getState().dispose();
  });

  it('sai da sala quando o processo do jogo caiu no host', async () => {
    const leaveRoom = vi.fn();
    const transport: JolfTransport = {
      mode: 'veyvox',
      ready: async () => {
        throw new Error('não usado');
      },
      getContext: () => null,
      readState: async () => {
        throw new TransportError('The game stopped unexpectedly', 503, 'game_crashed');
      },
      sendCommand: async () => {
        throw new Error('não usado');
      },
      onInvalidated: () => () => {},
      onContextChanged: () => () => {},
      leaveRoom,
      minimize: vi.fn(),
      dispose: vi.fn(),
    };
    useJolfStore.setState({ transport, snapshot: null, error: null });
    await useJolfStore.getState().load();
    expect(leaveRoom).toHaveBeenCalledTimes(1);
    useJolfStore.getState().dispose();
  });

  it('segura displaySnapshot durante animação de tacada até commitDisplaySnapshot', async () => {
    const before: JolfSnapshot = {
      roomId: 'r1',
      phase: 'playing',
      revision: 10,
      hostId: 'me',
      players: [
        {
          userId: 'me',
          name: 'Eu',
          left: false,
          ball: { x: 1, z: 1 },
          strokes: 10,
          holeStrokes: 1,
          holedHole: false,
          pickedUpHole: false,
          holesCompleted: 5,
          closedHoles: 5,
          closedHoleStrokes: 9,
        },
      ],
      holeIndex: 6,
      totalHoles: 6,
      holeSeed: 'r1:hole:6',
      par: 3,
      strokeLimit: 10,
      lastNotice: null,
      currentPlayerId: 'me',
      lastShot: null,
      turnDeadlineAt: null,
    };
    const afterVictory: JolfSnapshot = {
      ...before,
      phase: 'finished',
      revision: 11,
      currentPlayerId: null,
      lastShot: {
        id: 1,
        userId: 'me',
        holeIndex: 6,
        angleRad: 0,
        power: 0.4,
        from: { x: 1, z: 1 },
        outcome: 'holed',
        penaltyStrokes: 0,
        animDurationMs: 2500,
      },
    };
    const transport: JolfTransport = {
      mode: 'local',
      ready: async () => {
        throw new Error('não usado');
      },
      getContext: () => null,
      readState: async () => afterVictory,
      sendCommand: async () => afterVictory,
      onInvalidated: () => () => {},
      onContextChanged: () => () => {},
      leaveRoom: vi.fn(),
      minimize: vi.fn(),
      dispose: vi.fn(),
    };
    useJolfStore.setState({
      transport,
      snapshot: before,
      displaySnapshot: before,
      canvasMounted: true,
      animatingShot: false,
      error: null,
    });

    await useJolfStore.getState().command({ type: 'shoot', angleRad: 0, power: 0.4 });
    // Snapshot autoritativo já tem vitória, mas displaySnapshot segura até a bola cair!
    expect(useJolfStore.getState().snapshot?.phase).toBe('finished');
    expect(useJolfStore.getState().displaySnapshot?.phase).toBe('playing');
    expect(useJolfStore.getState().animatingShot).toBe(true);

    useJolfStore.getState().commitDisplaySnapshot();
    expect(useJolfStore.getState().displaySnapshot?.phase).toBe('finished');
    expect(useJolfStore.getState().animatingShot).toBe(false);
    useJolfStore.getState().dispose();
  });

  it('segura o buraco na tela quando ele fecha por tempo esgotado, sem tacada', async () => {
    const transport = new LocalTransport();
    await transport.sendCommand({ type: 'start', gameId: 'jolf', revision: (await transport.readState()).revision });
    const before = await transport.readState();
    const after: JolfSnapshot = {
      ...before,
      revision: before.revision + 1,
      holeIndex: 2,
      lastNotice: { id: 1, userId: before.players[0]!.userId, holeIndex: 1, kind: 'timeoutLimit', strokeLimit: 10 },
    };
    transport.readState = async () => after;
    useJolfStore.setState({
      transport,
      snapshot: before,
      displaySnapshot: before,
      canvasMounted: true,
      animatingShot: false,
    });
    await useJolfStore.getState().load();
    expect(useJolfStore.getState().snapshot?.holeIndex).toBe(2);
    expect(useJolfStore.getState().displaySnapshot?.holeIndex).toBe(1);
    useJolfStore.getState().dispose();
  });

  describe('volta da chamada', () => {
    const base = {
      snapshot: { turnDeadlineAt: 100_000 },
      lastLoadFailed: false,
      lastSyncAt: 90_000,
      now: 95_000,
      serverClockOffsetMs: 0,
    };

    it('só relê o estado quando algo indica que ele está velho', () => {
      expect(needsResync(base)).toBe(false);
      expect(needsResync({ ...base, lastLoadFailed: true })).toBe(true);
      expect(needsResync({ ...base, now: 104_000 })).toBe(true);
      // Relógio do servidor 9 s à frente: para ele o tempo da vez já venceu.
      expect(needsResync({ ...base, serverClockOffsetMs: 9_000 })).toBe(true);
      expect(needsResync({ ...base, snapshot: { turnDeadlineAt: null }, now: 121_000 })).toBe(true);
    });
  });

  it('sair da partida não dispara a reconexão automática', async () => {
    const transport = new LocalTransport();
    const store = useJolfStore.getState;
    useJolfStore.setState({ transport, context: await transport.ready(), snapshot: null });
    await store().load();
    await store().command({ type: 'start' });
    const off = transport.onInvalidated(() => void store().load());
    await store().command({ type: 'leave' });
    await store().load();
    const me = (await transport.readState()).players.find((p) => p.userId === 'local-host');
    expect(me?.left).toBe(true);
    off();
    store().dispose();
  });
});
