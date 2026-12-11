import type { JulfSnapshot } from '@julf/engine';
import { describe, expect, it, vi } from 'vitest';
import { LocalTransport } from '../transport/localTransport';
import type { JulfTransport } from '../transport/types';
import { useJulfStore } from './julfStore';

describe('julfStore.join', () => {
  it('already_member recarrega o estado em vez de travar no erro', async () => {
    const transport = new LocalTransport();
    useJulfStore.setState({
      transport,
      context: await transport.ready(),
      snapshot: null,
      error: null,
    });
    // O host local já é membro: join volta already_member -> load() resolve.
    const ok = await useJulfStore.getState().join();
    expect(ok).toBe(true);
    expect(useJulfStore.getState().snapshot?.phase).toBe('lobby');
    expect(useJulfStore.getState().error).toBeNull();
    useJulfStore.getState().dispose();
  });

  it('load em partida comigo marcado left dispara join automático', async () => {
    const base: JulfSnapshot = {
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
      currentPlayerId: 'me',
      lastShot: null,
      turnDeadlineAt: null,
    };
    const joined: JulfSnapshot = {
      ...base,
      revision: 6,
      players: base.players.map((p) => ({ ...p, left: false })),
    };
    const transport: JulfTransport = {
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
    useJulfStore.setState({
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
    await useJulfStore.getState().load();
    await vi.waitFor(() => {
      expect(useJulfStore.getState().snapshot?.players[0]?.left).toBe(false);
    });
    useJulfStore.getState().dispose();
  });
});
