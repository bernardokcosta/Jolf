import { describe, expect, it } from 'vitest';
import {
  StandaloneClientTransport,
  StandaloneHostTransport,
  type P2PChannel,
  type P2PNetworkAdapter,
} from './standaloneP2P';

function createMemoryAdapter(): P2PNetworkAdapter {
  const hosts = new Map<string, (ch: P2PChannel) => void>();
  let peerSeq = 1;

  return {
    async openHost(peerId, onConnection) {
      hosts.set(peerId, onConnection);
      return {
        close: () => {
          hosts.delete(peerId);
        },
      };
    },
    async connectToHost(hostPeerId) {
      const handler = hosts.get(hostPeerId);
      if (!handler) throw new Error('Host not found');
      const clientHandlers: ((d: unknown) => void)[] = [];
      const hostHandlers: ((d: unknown) => void)[] = [];
      const clientClose: (() => void)[] = [];
      const hostClose: (() => void)[] = [];
      const peerId = `mem-peer-${peerSeq++}`;

      const clientChannel: P2PChannel = {
        peerId: hostPeerId,
        send: (data) => {
          queueMicrotask(() => {
            for (const cb of hostHandlers) cb(data);
          });
        },
        onData: (cb) => clientHandlers.push(cb),
        onClose: (cb) => clientClose.push(cb),
        close: () => {
          for (const cb of hostClose) cb();
        },
      };

      const hostChannel: P2PChannel = {
        peerId,
        send: (data) => {
          queueMicrotask(() => {
            for (const cb of clientHandlers) cb(data);
          });
        },
        onData: (cb) => hostHandlers.push(cb),
        onClose: (cb) => hostClose.push(cb),
        close: () => {
          for (const cb of clientClose) cb();
        },
      };

      handler(hostChannel);
      return clientChannel;
    },
  };
}

describe('StandaloneP2P', () => {
  it('conecta cliente por código de sala, adiciona bots até 6 e inicia partida', async () => {
    const adapter = createMemoryAdapter();
    const host = new StandaloneHostTransport({
      playerName: 'Bernardo',
      roomCode: 'GOLF42',
      adapter,
    });
    const hostCtx = await host.ready();
    expect(hostCtx.roomCode).toBe('GOLF42');

    const client = new StandaloneClientTransport({
      playerName: 'Amigo',
      roomCode: 'GOLF42',
      adapter,
    });
    const clientCtx = await client.ready();
    expect(clientCtx.roomCode).toBe('GOLF42');

    // Adiciona 4 bots (total 6: host + amigo + 4 bots)
    let snap = await host.readState();
    expect(snap.players).toHaveLength(2);
    for (let i = 0; i < 4; i++) {
      snap = await host.sendCommand({
        type: 'addBot',
        gameId: 'julf',
        revision: snap.revision,
      });
    }
    expect(snap.players).toHaveLength(6);

    snap = await host.sendCommand({
      type: 'start',
      gameId: 'julf',
      revision: snap.revision,
    });
    expect(snap.phase).toBe('playing');

    const clientSnap = await client.readState();
    expect(clientSnap.phase).toBe('playing');
    expect(clientSnap.players).toHaveLength(6);

    client.dispose();
    host.dispose();
  });
});
