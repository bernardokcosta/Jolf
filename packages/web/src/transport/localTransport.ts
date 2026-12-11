import {
  JulfError,
  JulfMatch,
  generateHole,
  type JulfCommand,
  type JulfSnapshot,
} from '@julf/engine';
import {
  GAME_ID,
  TransportError,
  type JulfCommandBody,
  type JulfHostContextState,
  type JulfTransport,
} from './types';

/**
 * Transporte LOCAL/standalone para jogar fora do Veyvox (página aberta por
 * cima, sem pai-host — GitHub Pages ou dev): roda a JulfMatch da engine
 * direto no navegador, com um convidado-bot simples para alternar turnos.
 * Multiplayer continua só no Veyvox; aqui o modo é solo contra o bot.
 */

const ME = { userId: 'local-host', name: 'Você' };
const GUEST = { userId: 'local-guest', name: 'Convidado' };

function toTransportError(e: unknown): TransportError {
  if (e instanceof JulfError) return new TransportError(e.code, e.statusCode, e.code);
  return new TransportError(e instanceof Error ? e.message : 'erro', 500);
}

function parseBody(body: JulfCommandBody): JulfCommand {
  const type = body.type;
  const revision = typeof body.revision === 'number' ? body.revision : 0;
  switch (type) {
    case 'join':
      return { type: 'join' };
    case 'leave':
      return { type: 'leave' };
    case 'start':
      return { type: 'start', revision };
    case 'finishMatch':
      return { type: 'finishMatch', revision };
    case 'shoot':
      return {
        type: 'shoot',
        revision,
        angleRad: Number(body.angleRad),
        power: Number(body.power),
      };
    default:
      throw new TransportError('invalid_body', 400, 'invalid_body');
  }
}

export class LocalTransport implements JulfTransport {
  readonly mode = 'local' as const;
  private readonly context: JulfHostContextState;
  private readonly match: JulfMatch;
  private readonly invalidationListeners = new Set<() => void>();
  private readonly contextListeners = new Set<(ctx: JulfHostContextState) => void>();
  private disposed = false;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private guestTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.context = {
      mode: 'local',
      userId: ME.userId,
      username: ME.userId,
      displayName: ME.name,
      avatarUrl: null,
      roomId: 'local-room',
      channelId: 'local-channel',
      spaceId: 'local-space',
      locale: 'pt-BR',
      reducedMotion: false,
      audio: { deafened: false, sfxVolume: 0.8 },
      focused: true,
      capabilities: { ranking: false, bots: false },
    };
    this.match = new JulfMatch('local-room', 'local-channel', ME, {
      now: () => Date.now(),
      present: () => true,
      changed: () => this.emitInvalidated(),
    });
    // Convidado entra para a partida poder começar sozinho no dev.
    this.match.command(GUEST, { type: 'join' });
    this.tickTimer = setInterval(() => {
      if (this.disposed) return;
      this.match.tick();
      // Timeout pode passar a vez ao convidado sem comando do host:
      // agenda a tacada dele também nesse caminho.
      if (this.match.snapshot().currentPlayerId === GUEST.userId) {
        this.guestShootSoon();
      }
    }, 1000);
  }

  private emitInvalidated(): void {
    for (const l of this.invalidationListeners) l();
  }

  private guestShootSoon(): void {
    if (this.guestTimer) return;
    this.guestTimer = setTimeout(() => {
      this.guestTimer = null;
      if (this.disposed) return;
      const snap = this.match.snapshot();
      if (snap.phase !== 'playing' || snap.currentPlayerId !== GUEST.userId) return;
      const guest = snap.players.find((p) => p.userId === GUEST.userId);
      if (!guest || !snap.holeSeed) return;
      const hole = generateHole(snap.holeSeed, snap.holeIndex).hole;
      const dx = hole.cup.pos.x - guest.ball.x;
      const dz = hole.cup.pos.z - guest.ball.z;
      try {
        this.match.command(GUEST, {
          type: 'shoot',
          revision: snap.revision,
          angleRad: Math.atan2(dz, dx),
          power: 0.45,
        });
      } catch {
        /* convidado ignora erros no dev local */
      }
    }, 1200);
  }

  ready(): Promise<JulfHostContextState> {
    return Promise.resolve(this.context);
  }

  getContext(): JulfHostContextState | null {
    return this.context;
  }

  async readState(): Promise<JulfSnapshot> {
    try {
      return this.match.read(ME);
    } catch (e) {
      throw toTransportError(e);
    }
  }

  async sendCommand(body: JulfCommandBody): Promise<JulfSnapshot> {
    try {
      const snapshot = this.match.command(ME, parseBody(body));
      if (snapshot.currentPlayerId === GUEST.userId) this.guestShootSoon();
      return snapshot;
    } catch (e) {
      throw toTransportError(e);
    }
  }

  onInvalidated(listener: () => void): () => void {
    this.invalidationListeners.add(listener);
    return () => {
      this.invalidationListeners.delete(listener);
    };
  }

  onContextChanged(listener: (ctx: JulfHostContextState) => void): () => void {
    this.contextListeners.add(listener);
    return () => {
      this.contextListeners.delete(listener);
    };
  }

  leaveRoom(): void {
    // Sem host para desmontar a sessão: recarregar zera a partida local
    // (senão "Sair" deixaria o jogador preso como espectador do bot).
    if (typeof window !== 'undefined') window.location.reload();
  }

  minimize(): void {}

  dispose(): void {
    this.disposed = true;
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.guestTimer) clearTimeout(this.guestTimer);
  }
}

export { GAME_ID };
