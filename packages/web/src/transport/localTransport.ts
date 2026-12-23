import {
  chooseBotShot,
  collidableBalls,
  generateHole,
  JolfError,
  JolfMatch,
  noticePauseMs,
  simulateShot,
  type JolfCommand,
  type JolfSnapshot,
} from '@jolf/engine';
import {
  GAME_ID,
  TransportError,
  type JolfCommandBody,
  type JolfHostContextState,
  type JolfTransport,
} from './types';

/**
 * Transporte LOCAL rápido (usado em testes e `?local`): roda a JolfMatch da
 * engine direto no navegador com bots inteligentes (IA de pathfinding BFS).
 */

const ME = { userId: 'local-host', name: 'Você' };
const GUEST = { userId: 'local-guest', name: 'Convidado' };

export function toTransportError(e: unknown): TransportError {
  if (e instanceof JolfError) return new TransportError(e.code, e.statusCode, e.code);
  return new TransportError(e instanceof Error ? e.message : 'erro', 500);
}

export function parseCommandBody(body: JolfCommandBody): JolfCommand {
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
    case 'rematch':
      return { type: 'rematch', revision };
    case 'addBot':
      return {
        type: 'addBot',
        revision,
        ...(typeof body.name === 'string' ? { name: body.name } : {}),
      };
    case 'removeBot':
      return {
        type: 'removeBot',
        revision,
        botId: String(body.botId ?? ''),
      };
    case 'setSkin':
      return {
        type: 'setSkin',
        skin: String(body.skin ?? 'classic').slice(0, 24),
      };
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

/** Espera do bot: animação da última tacada + pausa do aviso de bola recolhida. */
export function estimateLastShotAnimMs(snap: JolfSnapshot): number {
  return shotAnimMs(snap) + noticePauseMs(snap);
}

function shotAnimMs(snap: JolfSnapshot): number {
  const shot = snap.lastShot;
  if (!shot) return 900;
  const holeChangedExtra = shot.holeIndex !== snap.holeIndex ? 1200 : 0;
  if (typeof shot.animDurationMs === 'number' && shot.animDurationMs > 0) {
    return Math.min(13_500, Math.max(950, shot.animDurationMs + holeChangedExtra + 350));
  }
  if (!snap.holeSeed || shot.holeIndex !== snap.holeIndex) return 900 + holeChangedExtra;
  const hole = generateHole(snap.holeSeed, snap.holeIndex).hole;
  const res = simulateShot(
    hole,
    shot.from,
    shot.angleRad,
    shot.power,
    shot.otherBalls,
    shot.sweeperTime0 ?? 0,
  );
  const animMs = (res.trajectory.length / 60) * 1000;
  return Math.min(12_000, Math.max(950, Math.round(animMs) + 750));
}

export class LocalTransport implements JolfTransport {
  readonly mode = 'local' as const;
  private readonly context: JolfHostContextState;
  private readonly match: JolfMatch;
  private readonly invalidationListeners = new Set<() => void>();
  private readonly contextListeners = new Set<(ctx: JolfHostContextState) => void>();
  private disposed = false;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private botTimer: ReturnType<typeof setTimeout> | null = null;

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
      capabilities: { ranking: false, bots: true },
    };
    this.match = new JolfMatch('local-room', 'local-channel', ME, {
      now: () => Date.now(),
      present: () => true,
      changed: () => this.emitInvalidated(),
    });
    // Convidado entra para a partida poder começar sozinho no modo local.
    this.match.command(GUEST, { type: 'join' });
    this.tickTimer = setInterval(() => {
      if (this.disposed) return;
      this.match.tick();
      this.scheduleBotIfNeeded();
    }, 1000);
  }

  private emitInvalidated(): void {
    for (const l of this.invalidationListeners) l();
  }

  private isBotTurn(snap: JolfSnapshot): boolean {
    if (snap.phase !== 'playing' || !snap.currentPlayerId) return false;
    const cur = snap.players.find((p) => p.userId === snap.currentPlayerId);
    return !!cur && (cur.userId === GUEST.userId || !!cur.isBot);
  }

  private scheduleBotIfNeeded(): void {
    if (this.botTimer || this.disposed) return;
    const snap = this.match.snapshot();
    if (!this.isBotTurn(snap)) return;
    const delay = estimateLastShotAnimMs(snap);
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (this.disposed) return;
      const curSnap = this.match.snapshot();
      if (!this.isBotTurn(curSnap) || !curSnap.holeSeed || !curSnap.currentPlayerId) return;
      const bot = curSnap.players.find((p) => p.userId === curSnap.currentPlayerId);
      if (!bot) return;
      const hole = generateHole(curSnap.holeSeed, curSnap.holeIndex).hole;
      const otherBalls = collidableBalls(curSnap.players, bot.userId, hole.tee);
      const shot = chooseBotShot(
        hole,
        bot.ball,
        `${curSnap.holeSeed}:${bot.userId}:${bot.name}:${curSnap.revision}`,
        otherBalls,
      );
      try {
        this.match.command(
          { userId: bot.userId, name: bot.name },
          {
            type: 'shoot',
            revision: curSnap.revision,
            angleRad: shot.angleRad,
            power: shot.power,
          },
        );
      } catch {
        /* ignora corrida de revisão */
      }
      // Se o próximo turno também for de um bot, agenda o próximo!
      this.scheduleBotIfNeeded();
    }, delay);
  }

  ready(): Promise<JolfHostContextState> {
    return Promise.resolve(this.context);
  }

  getContext(): JolfHostContextState | null {
    return this.context;
  }

  async readState(): Promise<JolfSnapshot> {
    try {
      return this.match.read(ME);
    } catch (e) {
      throw toTransportError(e);
    }
  }

  async sendCommand(body: JolfCommandBody): Promise<JolfSnapshot> {
    try {
      const snapshot = this.match.command(ME, parseCommandBody(body));
      this.scheduleBotIfNeeded();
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

  onContextChanged(listener: (ctx: JolfHostContextState) => void): () => void {
    this.contextListeners.add(listener);
    return () => {
      this.contextListeners.delete(listener);
    };
  }

  leaveRoom(): void {
    if (typeof window !== 'undefined') window.location.reload();
  }

  minimize(): void {}

  dispose(): void {
    this.disposed = true;
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.botTimer) clearTimeout(this.botTimer);
  }
}

export { GAME_ID };
