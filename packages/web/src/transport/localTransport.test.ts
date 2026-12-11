import { describe, expect, it } from 'vitest';
import { LocalTransport } from './localTransport';

describe('LocalTransport (dev)', () => {
  it('inicia partida local e alterna a vez', async () => {
    const transport = new LocalTransport();
    const ctx = await transport.ready();
    expect(ctx.mode).toBe('local');

    let snap = await transport.readState();
    expect(snap.phase).toBe('lobby');
    expect(snap.players.map((p) => p.userId)).toEqual(['local-host', 'local-guest']);

    snap = await transport.sendCommand({
      type: 'start',
      gameId: 'julf',
      revision: snap.revision,
    });
    expect(snap.phase).toBe('playing');
    expect(snap.currentPlayerId).toBe('local-host');

    snap = await transport.sendCommand({
      type: 'shoot',
      gameId: 'julf',
      revision: snap.revision,
      angleRad: 0,
      power: 0,
    });
    expect(snap.currentPlayerId).toBe('local-guest');
    expect(
      snap.players.find((p) => p.userId === 'local-host')?.holeStrokes,
    ).toBe(1);
    transport.dispose();
  });

  it('rejeita comando inválido com TransportError', async () => {
    const transport = new LocalTransport();
    await expect(
      transport.sendCommand({ type: 'explode', gameId: 'julf' }),
    ).rejects.toThrow(/invalid_body/);
    transport.dispose();
  });
});
