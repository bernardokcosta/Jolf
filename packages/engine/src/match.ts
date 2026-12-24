import { BOT_ROSTER } from './bot.js';
import { generateHole } from './generator.js';
import type { Hole } from './hole.js';
import { BALL_RADIUS, simulateShot, type OtherBallInput } from './simulate.js';
import { JOLF_MAX_PLAYERS, JOLF_MIN_PLAYERS, type Point2 } from './types.js';

/**
 * Lógica pura de uma sala/partida do JOLF (sem host, sem rede, sem relógio
 * real: `now` é injetado). O server-plugin embrulha isto com o contrato do
 * Veyvox (voz, perfis, settleRound, notifyChannel).
 *
 * Erros: JolfError com message = código, no padrão do Juno. Códigos que são
 * ErrorCode do host ('game_room_not_found', 'game_voice_required',
 * 'invalid_body', 'already_member') podem ser lançados: a rota do Veyvox os
 * devolve ao cliente. Os 'jolf_*' o host não conhece, então o server-plugin
 * os devolve como resultado (JolfRejection).
 */

export class JolfError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, statusCode = 400) {
    super(code);
    this.name = 'JolfError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

/**
 * Recusa de regra ('jolf_*') devolvida como resultado do comando. Lançada, ela
 * viraria HTTP 500 no Veyvox 1.18+: do processo isolado do plugin só saem
 * `name` e `message` do erro, e o código não chega ao cliente.
 */
export interface JolfRejection {
  rejected: string;
  status: number;
}

export function isJolfRejection(value: unknown): value is JolfRejection {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Partial<JolfRejection>).rejected === 'string' &&
    typeof (value as Partial<JolfRejection>).status === 'number'
  );
}

/** Piso do limite de tacadas por buraco; fases longas ganham folga pelo par. */
export const MIN_STROKE_LIMIT = 10;
export const STROKES_OVER_PAR = 6;
/** Punição de quem tem a bola recolhida: o buraco fecha em limite + isto. */
export const PICKUP_STROKE_PENALTY = 3;
/** Pausa (ms) para ler o aviso de bola recolhida antes de trocar de buraco. */
export const NOTICE_PAUSE_MS = 2600;
export const HOLES_PER_MATCH = 6;
export const TURN_TIMEOUT_MS = 30_000;
export const WATER_STROKE_PENALTY = 1;
export const XP_BY_PLACE: readonly number[] = [100, 70, 50, 35, 25, 15];

export function strokeLimitForPar(par: number): number {
  return Math.max(MIN_STROKE_LIMIT, par + STROKES_OVER_PAR);
}

export type JolfPhase = 'lobby' | 'playing' | 'finished';

export interface JolfPlayer {
  userId: string;
  name: string;
  /** URL da foto do perfil do jogador no Veyvox (quando disponível). */
  avatarUrl?: string | null;
  /** Skin visual escolhida para a bola (ex.: 'classic', 'soccer', 'gold', 'galaxy'). */
  skin?: string;
  /** Jogador controlado por IA (bot). */
  isBot?: boolean;
  /** Saiu no meio da partida (continua no placar, sem turnos). */
  left: boolean;
  ball: Point2;
  /** Tacadas no total (inclui penalidade de água). */
  strokes: number;
  /** Tacadas no buraco atual. */
  holeStrokes: number;
  holedHole: boolean;
  pickedUpHole: boolean;
  holesCompleted: number;
  /** Buracos já fechados (todos terminaram) que este jogador completou. */
  closedHoles: number;
  /** Tacadas somadas apenas nos buracos fechados (base do ranking). */
  closedHoleStrokes: number;
}

export interface JolfShotEvent {
  /** Sequência crescente por sala — o cliente usa p/ não reanimar repetido. */
  id: number;
  userId: string;
  holeIndex: number;
  angleRad: number;
  power: number;
  from: Point2;
  /** Relógio contínuo do buraco (s) no instante da tacada (para varredores sem salto). */
  sweeperTime0?: number;
  /** Bolas de outros jogadores em jogo no momento da tacada (para re-simular colisões). */
  otherBalls?: { userId: string; pos: Point2 }[];
  outcome: 'rest' | 'holed' | 'water' | 'timeout';
  penaltyStrokes: number;
  /** Duração estimada (ms) da animação desta tacada (para bots e deadline do próximo turno). */
  animDurationMs?: number;
}

/**
 * Aviso de regra aplicada a um jogador:
 * - `strokeLimit`: atingiu o limite de tacadas, bola recolhida com punição;
 * - `timeout`: deixou o tempo acabar, +1 tacada e passa a vez;
 * - `timeoutLimit`: segundo tempo esgotado seguido, bola recolhida com punição.
 */
export type JolfNoticeKind = 'strokeLimit' | 'timeout' | 'timeoutLimit';

export interface JolfNotice {
  /** Sequência crescente por sala — o cliente usa p/ não repetir o aviso. */
  id: number;
  userId: string;
  holeIndex: number;
  kind: JolfNoticeKind;
  /** Limite de tacadas do buraco em que aconteceu. */
  strokeLimit: number;
}

export interface JolfStanding {
  userId: string;
  /**
   * Competition ranking entre quem completou buracos: 1 + nº de jogadores
   * estritamente melhores (mais buracos; em empate, menos tacadas).
   * null para quem não completou nenhum buraco (abandonado) — vai ao fim.
   */
  place: number | null;
  /** Total de tacadas. */
  score: number;
  xp: number;
  holesCompleted: number;
  outcome: 'completed' | 'abandoned';
}

export interface JolfSnapshot {
  roomId: string;
  phase: JolfPhase;
  revision: number;
  hostId: string;
  players: JolfPlayer[];
  /** 0 no lobby; 1..totalHoles durante a partida. */
  holeIndex: number;
  /** Total de buracos (rodadas) por partida — padrão 6. */
  totalHoles: number;
  holeSeed: string | null;
  par: number;
  /** Tacadas permitidas no buraco atual (0 no lobby). */
  strokeLimit: number;
  currentPlayerId: string | null;
  lastShot: JolfShotEvent | null;
  lastNotice: JolfNotice | null;
  turnDeadlineAt: number | null;
  /** Timestamp (ms, relógio do servidor) em que o buraco atual começou (para sincronizar portões/varredores). */
  holeStartedAt?: number;
  /** Timestamp atual do servidor (ms) no instante do snapshot (para compensar clock skew). */
  serverNow?: number;
}

export type JolfCommand =
  | { type: 'join' }
  | { type: 'leave' }
  | { type: 'start'; revision: number }
  | { type: 'shoot'; revision: number; angleRad: number; power: number }
  | { type: 'finishMatch'; revision: number }
  | { type: 'rematch'; revision: number }
  | { type: 'addBot'; revision: number; name?: string }
  | { type: 'removeBot'; revision: number; botId: string }
  | { type: 'setSkin'; skin: string };

export interface JolfMatchDeps {
  now: () => number;
  present: (userId: string) => boolean;
  /**
   * O cliente do jogador deu sinal desde `sinceMs`? Quem fecha o jogo pelos
   * controles do Veyvox continua na call e não manda `leave`. Sem isto, todos
   * contam como acompanhando.
   */
  watching?: (userId: string, sinceMs: number) => boolean;
  changed: (roomListChanged: boolean) => void;
  onFinish?: (standings: JolfStanding[]) => void;
}

export interface JolfPerson {
  userId: string;
  name: string;
  avatarUrl?: string | null;
}

/**
 * Ranking SOMENTE sobre buracos fechados (closedHoles/closedHoleStrokes):
 * o buraco em andamento não entra, então encerrar a partida logo depois
 * de embocar não dá vantagem a ninguém. Sem buraco fechado = abandoned.
 */
export function computeStandings(players: readonly JolfPlayer[]): JolfStanding[] {
  const byRank = (a: JolfPlayer, b: JolfPlayer): number =>
    b.closedHoles - a.closedHoles ||
    a.closedHoleStrokes - b.closedHoleStrokes ||
    a.name.localeCompare(b.name) ||
    a.userId.localeCompare(b.userId);
  const completed = players.filter((p) => p.closedHoles > 0).sort(byRank);
  const abandoned = players.filter((p) => p.closedHoles === 0).sort(byRank);

  const standings: JolfStanding[] = completed.map((p) => {
    const better = completed.filter(
      (q) =>
        q.closedHoles > p.closedHoles ||
        (q.closedHoles === p.closedHoles && q.closedHoleStrokes < p.closedHoleStrokes),
    ).length;
    const place = better + 1;
    return {
      userId: p.userId,
      place,
      score: p.closedHoleStrokes,
      xp: XP_BY_PLACE[place - 1] ?? 10,
      holesCompleted: p.closedHoles,
      outcome: 'completed',
    };
  });
  for (const p of abandoned) {
    standings.push({
      userId: p.userId,
      place: null,
      score: p.closedHoleStrokes,
      xp: 0,
      holesCompleted: 0,
      outcome: 'abandoned',
    });
  }
  return standings;
}

/**
 * Bolas que participam de colisão na tacada de `shooterId`. O tee é zona segura:
 * quem ainda não saiu dele (ou voltou para ele após cair na água) não bloqueia
 * nem é empurrado. Servidor e bots devem usar SEMPRE esta mesma lista.
 */
export function collidableBalls(
  players: readonly JolfPlayer[],
  shooterId: string,
  tee: Point2,
): OtherBallInput[] {
  return players
    .filter(
      (q) =>
        q.userId !== shooterId &&
        !q.left &&
        q.holeStrokes > 0 &&
        !q.holedHole &&
        !q.pickedUpHole &&
        Math.hypot(q.ball.x - tee.x, q.ball.z - tee.z) >= BALL_RADIUS * 2,
    )
    .map((q) => ({ userId: q.userId, pos: { ...q.ball } }));
}

/**
 * Tempo extra que os clientes passam mostrando o aviso de bola recolhida antes
 * de trocar de buraco. Bots precisam esperar isto para a 1ª tacada do buraco
 * novo não acontecer com o campo antigo ainda na tela.
 */
export function noticePauseMs(
  snap: Pick<JolfSnapshot, 'holeIndex' | 'lastShot' | 'lastNotice'>,
): number {
  const notice = snap.lastNotice;
  if (!notice || notice.kind === 'timeout' || notice.holeIndex === snap.holeIndex) return 0;
  return snap.lastShot?.holeIndex === snap.holeIndex ? 0 : NOTICE_PAUSE_MS;
}

function clonePlayer(p: JolfPlayer): JolfPlayer {
  return { ...p, ball: { ...p.ball } };
}

export class JolfMatch {
  readonly roomId: string;
  readonly channelId: string;
  private hostId: string;
  private readonly deps: JolfMatchDeps;
  private phase: JolfPhase = 'lobby';
  private revision = 0;
  private readonly players = new Map<string, JolfPlayer>();
  private holeIndex = 0;
  private holeData: Hole | null = null;
  private par = 0;
  private currentPlayerId: string | null = null;
  private lastShot: JolfShotEvent | null = null;
  private shotSeq = 0;
  private lastNotice: JolfNotice | null = null;
  private noticeSeq = 0;
  private botSeq = 0;
  private matchSeq = 1;
  private holeStartedAt = 0;
  private turnDeadlineAt: number | null = null;
  private turnStartedAt = 0;
  private readonly consecutiveTimeouts = new Map<string, number>();
  private finishNotified = false;

  constructor(
    roomId: string,
    channelId: string,
    hostPlayer: JolfPerson,
    deps: JolfMatchDeps,
  ) {
    this.roomId = roomId;
    this.channelId = channelId;
    this.deps = deps;
    this.hostId = hostPlayer.userId;
    this.players.set(hostPlayer.userId, this.freshPlayer(hostPlayer));
  }

  private freshPlayer(person: JolfPerson, isBot = false, skin?: string): JolfPlayer {
    return {
      userId: person.userId,
      name: person.name,
      ...(person.avatarUrl ? { avatarUrl: person.avatarUrl } : {}),
      ...(skin ? { skin } : {}),
      ...(isBot ? { isBot: true } : {}),
      left: false,
      ball: { x: 0, z: 0 },
      strokes: 0,
      holeStrokes: 0,
      holedHole: false,
      pickedUpHole: false,
      holesCompleted: 0,
      closedHoles: 0,
      closedHoleStrokes: 0,
    };
  }

  get finishNotificationDone(): boolean {
    return this.finishNotified;
  }

  /** Jogadores que contam p/ lotação/listagem (não saíram). */
  get activeCount(): number {
    let n = 0;
    for (const p of this.players.values()) if (!p.left) n++;
    return n;
  }

  get currentPhase(): JolfPhase {
    return this.phase;
  }

  get hostUserId(): string {
    return this.hostId;
  }

  get currentMatchSeq(): number {
    return this.matchSeq;
  }

  private touch(person: JolfPerson): JolfPlayer {
    const p = this.players.get(person.userId);
    if (!p) throw new JolfError('jolf_not_member', 403);
    if (person.name && person.name !== p.name) p.name = person.name;
    if (person.avatarUrl !== undefined && person.avatarUrl !== p.avatarUrl) {
      p.avatarUrl = person.avatarUrl;
    }
    return p;
  }

  private activePlayers(): JolfPlayer[] {
    return [...this.players.values()].filter((p) => !p.left);
  }

  private assertRevision(revision: number): void {
    if (revision !== this.revision) throw new JolfError('jolf_stale_revision', 409);
  }

  private bump(listChanged: boolean): void {
    this.revision++;
    this.deps.changed(listChanged);
  }

  /**
   * Lê o estado atual da sala (jogadores E espectadores podem assistir sem erro).
   */
  read(person: JolfPerson): JolfSnapshot {
    const p = this.players.get(person.userId);
    if (p) {
      if (person.name && person.name !== p.name) p.name = person.name;
      if (person.avatarUrl !== undefined && person.avatarUrl !== p.avatarUrl) {
        p.avatarUrl = person.avatarUrl;
      }
    }
    return this.snapshot();
  }

  snapshot(): JolfSnapshot {
    return {
      roomId: this.roomId,
      phase: this.phase,
      revision: this.revision,
      hostId: this.hostId,
      players: [...this.players.values()].map(clonePlayer),
      holeIndex: this.holeIndex,
      totalHoles: HOLES_PER_MATCH,
      holeSeed:
        this.holeIndex > 0
          ? this.matchSeq === 1
            ? `${this.roomId}:hole:${this.holeIndex}`
            : `${this.roomId}:m${this.matchSeq}:hole:${this.holeIndex}`
          : null,
      par: this.holeIndex > 0 ? this.par : 0,
      strokeLimit: this.holeIndex > 0 ? strokeLimitForPar(this.par) : 0,
      currentPlayerId: this.currentPlayerId,
      lastShot: this.lastShot
        ? {
            ...this.lastShot,
            from: { ...this.lastShot.from },
            ...(this.lastShot.otherBalls
              ? { otherBalls: this.lastShot.otherBalls.map((ob) => ({ userId: ob.userId, pos: { ...ob.pos } })) }
              : {}),
          }
        : null,
      lastNotice: this.lastNotice ? { ...this.lastNotice } : null,
      turnDeadlineAt: this.turnDeadlineAt,
      holeStartedAt: this.holeStartedAt,
      serverNow: this.deps.now(),
    };
  }

  command(person: JolfPerson, cmd: JolfCommand): JolfSnapshot {
    switch (cmd.type) {
      case 'join':
        return this.join(person);
      case 'leave':
        return this.leave(person);
      case 'start':
        this.assertRevision(cmd.revision);
        return this.start(person);
      case 'shoot':
        this.assertRevision(cmd.revision);
        return this.shoot(person, cmd.angleRad, cmd.power);
      case 'finishMatch':
        // Retry de liquidação pendente não exige revisão (o bump original
        // já invalidou a do cliente); tick também retenta sozinho.
        if (!(this.phase === 'finished' && !this.finishNotified)) {
          this.assertRevision(cmd.revision);
        }
        return this.finishMatch(person);
      case 'rematch':
        this.assertRevision(cmd.revision);
        return this.rematch(person);
      case 'addBot':
        this.assertRevision(cmd.revision);
        return this.addBot(person, cmd.name);
      case 'removeBot':
        this.assertRevision(cmd.revision);
        return this.removeBot(person, cmd.botId);
      case 'setSkin':
        return this.setSkin(person, cmd.skin);
    }
  }

  private join(person: JolfPerson): JolfSnapshot {
    const existing = this.players.get(person.userId);
    if (existing && !existing.left) {
      throw new JolfError('already_member', 409);
    }
    if (existing?.left && this.phase !== 'playing') {
      throw new JolfError('jolf_already_started', 409);
    }
    if (!existing && this.phase !== 'lobby') {
      throw new JolfError('jolf_already_started', 409);
    }
    if (!this.deps.present(person.userId)) {
      throw new JolfError('game_voice_required', 403);
    }
    if (!existing && this.activeCount >= JOLF_MAX_PLAYERS) {
      throw new JolfError('jolf_room_full', 409);
    }
    if (existing) {
      existing.left = false;
      existing.name = person.name || existing.name;
      if (person.avatarUrl !== undefined) existing.avatarUrl = person.avatarUrl;
    } else {
      this.players.set(person.userId, this.freshPlayer(person));
    }
    this.bump(true);
    return this.snapshot();
  }

  private leave(person: JolfPerson): JolfSnapshot {
    this.touch(person);
    this.removePlayer(person.userId);
    this.bump(true);
    return this.snapshot();
  }

  /** Remove/marca `left` um jogador (leave explícito ou ausência no tick). */
  private removePlayer(userId: string): void {
    const p = this.players.get(userId);
    if (!p || p.left) return;
    const wasCurrent = this.currentPlayerId === userId;
    if (this.phase === 'lobby') {
      this.players.delete(userId);
      if (this.hostId === userId) {
        const next = this.players.keys().next().value as string | undefined;
        if (next) this.hostId = next;
      }
      return;
    }
    this.markLeft(p);
    if (wasCurrent && this.phase === 'playing') {
      this.advanceTurn(userId);
    }
  }

  /** Fica no placar sem turnos; quem volta a abrir o jogo entra de novo. */
  private markLeft(p: JolfPlayer): void {
    p.left = true;
    if (this.hostId === p.userId) {
      const next = this.activePlayers()[0];
      if (next) this.hostId = next.userId;
    }
  }

  private addBot(person: JolfPerson, customName?: string): JolfSnapshot {
    this.touch(person);
    if (this.phase !== 'lobby') throw new JolfError('jolf_already_started', 409);
    if (person.userId !== this.hostId) throw new JolfError('jolf_not_host', 403);
    if (this.activeCount >= JOLF_MAX_PLAYERS) {
      throw new JolfError('jolf_room_full', 409);
    }
    const seq = ++this.botSeq;
    const botId = `bot-${seq}`;
    const rosterEntry = BOT_ROSTER[(seq - 1) % BOT_ROSTER.length]!;
    const name = customName?.trim().slice(0, 24) || rosterEntry.name;
    this.players.set(botId, this.freshPlayer({ userId: botId, name }, true, rosterEntry.skin));
    this.bump(true);
    return this.snapshot();
  }

  private setSkin(person: JolfPerson, skin: string): JolfSnapshot {
    const p = this.touch(person);
    const clean = String(skin ?? '').trim().slice(0, 96);
    if (!clean) return this.snapshot();
    if (p.skin !== clean) {
      p.skin = clean;
      this.bump(false);
    }
    return this.snapshot();
  }

  private removeBot(person: JolfPerson, botId: string): JolfSnapshot {
    this.touch(person);
    if (this.phase !== 'lobby') throw new JolfError('jolf_already_started', 409);
    if (person.userId !== this.hostId) throw new JolfError('jolf_not_host', 403);
    const target = this.players.get(botId);
    if (!target || !target.isBot) throw new JolfError('jolf_not_found', 404);
    this.players.delete(botId);
    this.bump(true);
    return this.snapshot();
  }

  /** Marca como `left` quem não está mais no canal de voz (chamado no tick). */
  private pruneAbsent(): boolean {
    let changedAny = false;
    for (const p of [...this.players.values()]) {
      if (p.left || p.isBot) continue;
      if (!this.deps.present(p.userId)) {
        this.removePlayer(p.userId);
        changedAny = true;
      }
    }
    return changedAny;
  }

  private start(person: JolfPerson): JolfSnapshot {
    this.touch(person);
    if (this.phase === 'finished') throw new JolfError('jolf_match_finished', 409);
    if (this.phase !== 'lobby') throw new JolfError('jolf_already_started', 409);
    if (person.userId !== this.hostId) throw new JolfError('jolf_not_host', 403);
    if (this.activeCount < JOLF_MIN_PLAYERS) {
      throw new JolfError('jolf_min_players', 400);
    }
    this.phase = 'playing';
    this.setupHole(1, null);
    this.bump(true);
    return this.snapshot();
  }

  private setupHole(index: number, afterUserId: string | null, extraDelayMs = 0): void {
    this.holeIndex = index;
    this.holeStartedAt = this.deps.now();
    this.consecutiveTimeouts.clear();
    const seed =
      this.matchSeq === 1
        ? `${this.roomId}:hole:${index}`
        : `${this.roomId}:m${this.matchSeq}:hole:${index}`;
    const generated = generateHole(seed, index);
    this.holeData = generated.hole;
    this.par = generated.par;
    for (const p of this.players.values()) {
      // O buraco anterior fechou para quem o completou: consolida nele.
      if (p.holesCompleted > p.closedHoles) {
        p.closedHoleStrokes += p.holeStrokes;
        p.closedHoles = p.holesCompleted;
      }
      p.ball = { ...generated.hole.tee };
      p.holeStrokes = 0;
      p.holedHole = false;
      p.pickedUpHole = false;
    }
    this.currentPlayerId = null;
    this.turnDeadlineAt = null;
    this.advanceTurn(afterUserId, extraDelayMs);
  }

  /**
   * Passa a vez ao próximo jogador ativo que ainda não terminou o buraco.
   * `closingPauseMs` só conta se a vez virar troca de buraco.
   */
  private advanceTurn(fromUserId: string | null, extraDelayMs = 0, closingPauseMs = 0): void {
    const order = [...this.players.keys()];
    if (order.length === 0) return;
    const startIdx = fromUserId ? order.indexOf(fromUserId) : -1;
    for (let step = 1; step <= order.length; step++) {
      const candidate = this.players.get(order[(startIdx + step) % order.length]!);
      if (!candidate || candidate.left) continue;
      if (candidate.holedHole || candidate.pickedUpHole) continue;
      this.currentPlayerId = candidate.userId;
      this.turnStartedAt = this.deps.now();
      this.turnDeadlineAt = this.deps.now() + TURN_TIMEOUT_MS + Math.max(0, extraDelayMs);
      return;
    }
    // Todos terminaram o buraco: consolida o buraco fechado e avança
    // (ou encerra automaticamente ao concluir o 6º buraco com XP/ranking!).
    this.currentPlayerId = null;
    this.turnDeadlineAt = null;
    if (this.phase === 'playing' && this.activePlayers().length > 0) {
      if (this.holeIndex >= HOLES_PER_MATCH) {
        for (const p of this.players.values()) {
          if (p.holesCompleted > p.closedHoles) {
            p.closedHoleStrokes += p.holeStrokes;
            p.closedHoles = p.holesCompleted;
          }
        }
        this.phase = 'finished';
        this.notifyFinishIfNeeded();
      } else {
        this.setupHole(
          this.holeIndex + 1,
          fromUserId,
          extraDelayMs + (extraDelayMs > 0 ? 1100 : 0) + closingPauseMs,
        );
      }
    }
  }

  private notify(userId: string, kind: JolfNoticeKind): void {
    this.lastNotice = {
      id: ++this.noticeSeq,
      userId,
      holeIndex: this.holeIndex,
      kind,
      strokeLimit: strokeLimitForPar(this.par),
    };
  }

  /**
   * Recolhe a bola: o buraco conta como concluído, sempre em limite + punição
   * (mesmo se a água na última tacada passou do limite, ou se faltavam tacadas).
   */
  private pickUp(p: JolfPlayer, kind: JolfNoticeKind): void {
    const closing = strokeLimitForPar(this.par) + PICKUP_STROKE_PENALTY;
    p.strokes += closing - p.holeStrokes;
    p.holeStrokes = closing;
    p.pickedUpHole = true;
    p.holesCompleted++;
    this.notify(p.userId, kind);
  }

  private shoot(person: JolfPerson, angleRad: number, power: number): JolfSnapshot {
    const p = this.touch(person);
    if (this.phase === 'finished') throw new JolfError('jolf_match_finished', 409);
    if (this.phase !== 'playing' || !this.holeData) {
      throw new JolfError('jolf_not_playing', 409);
    }
    if (this.currentPlayerId !== person.userId) {
      throw new JolfError('jolf_not_your_turn', 409);
    }
    if (!Number.isFinite(angleRad) || !Number.isFinite(power) || power < 0 || power > 1) {
      throw new JolfError('invalid_body', 400);
    }

    const from: Point2 = { ...p.ball };
    const sweeperTime0 = Math.max(0, (this.deps.now() - this.holeStartedAt) / 1000);
    const otherBalls = collidableBalls([...this.players.values()], p.userId, this.holeData.tee);
    const result = simulateShot(this.holeData, from, angleRad, power, otherBalls, sweeperTime0);
    p.holeStrokes++;
    p.strokes++;
    let penalty = 0;

    if (result.outcome === 'holed') {
      p.holedHole = true;
      p.holesCompleted++;
      p.ball = { ...this.holeData.cup.pos };
    } else if (result.outcome === 'water') {
      penalty = WATER_STROKE_PENALTY;
      p.holeStrokes += penalty;
      p.strokes += penalty;
      p.ball = from;
    } else {
      p.ball = { ...result.endPos };
    }

    // Aplica deslocamentos em amigos que foram empurrados!
    if (result.otherBalls) {
      for (const [uid, obRes] of Object.entries(result.otherBalls)) {
        const other = this.players.get(uid);
        if (!other || other.left || other.holedHole || other.pickedUpHole) continue;
        if (obRes.outcome === 'holed') {
          other.holedHole = true;
          other.holesCompleted++;
          other.ball = { ...this.holeData.cup.pos };
        } else if (obRes.outcome === 'water') {
          // Se foi empurrado para a água, volta à posição anterior sem punir o amigo com tacada extra.
        } else {
          other.ball = { ...obRes.endPos };
        }
      }
    }

    this.consecutiveTimeouts.delete(person.userId);
    const animDurationMs =
      result.trajectory.length > 2
        ? Math.min(12_000, Math.round((result.trajectory.length / 60) * 1000) + 750)
        : 0;

    this.lastShot = {
      id: ++this.shotSeq,
      userId: person.userId,
      holeIndex: this.holeIndex,
      angleRad,
      power,
      from,
      sweeperTime0,
      ...(otherBalls.length > 0 ? { otherBalls } : {}),
      outcome: result.outcome,
      penaltyStrokes: penalty,
      ...(animDurationMs > 0 ? { animDurationMs } : {}),
    };

    const pickedUp = !p.holedHole && p.holeStrokes >= strokeLimitForPar(this.par);
    if (pickedUp) this.pickUp(p, 'strokeLimit');

    this.advanceTurn(person.userId, animDurationMs, pickedUp ? NOTICE_PAUSE_MS : 0);
    this.bump(false);
    return this.snapshot();
  }

  /**
   * Tick de 1s do host: (1) poda quem saiu do canal de voz sem dar leave
   * (aba fechada) — senão salas fantasmas vivem para sempre em buracos
   * infinitos; (2) no 1º turno estourado do jogador no buraco, aplica +1
   * tacada e passa a vez sem eliminar do buraco; no 2º consecutivo (AFK),
   * recolhe o buraco cobrando o limite de tacadas + punição. Se nem o cliente
   * dele acompanha mais a partida, sai dos turnos: senão os outros esperariam
   * dois tempos inteiros por buraco até o fim.
   */
  tick(): void {
    if (this.pruneAbsent()) this.bump(true);
    if (this.phase !== 'playing' || !this.currentPlayerId || this.turnDeadlineAt === null) {
      return;
    }
    if (this.deps.now() < this.turnDeadlineAt) return;
    const p = this.players.get(this.currentPlayerId);
    if (!p || p.left || p.holedHole || p.pickedUpHole) return;
    const timeouts = (this.consecutiveTimeouts.get(p.userId) ?? 0) + 1;
    this.consecutiveTimeouts.set(p.userId, timeouts);
    const limit = strokeLimitForPar(this.par);
    if (timeouts < 2) {
      p.holeStrokes++;
      p.strokes++;
      if (p.holeStrokes >= limit) this.pickUp(p, 'strokeLimit');
      else this.notify(p.userId, 'timeout');
    } else {
      this.pickUp(p, 'timeoutLimit');
      if (this.deps.watching?.(p.userId, this.turnStartedAt) === false) this.markLeft(p);
    }
    this.advanceTurn(p.userId, 0, p.pickedUpHole ? NOTICE_PAUSE_MS : 0);
    this.bump(p.left);
  }

  private finishMatch(person: JolfPerson): JolfSnapshot {
    this.touch(person);
    if (this.phase === 'finished') {
      // Idempotente/retry: só re-notifica quem ainda não liquidou (settle).
      this.notifyFinishIfNeeded();
      return this.snapshot();
    }
    if (this.phase !== 'playing') throw new JolfError('jolf_not_playing', 409);
    if (person.userId !== this.hostId) throw new JolfError('jolf_not_host', 403);
    this.phase = 'finished';
    this.currentPlayerId = null;
    this.turnDeadlineAt = null;
    this.bump(true);
    this.notifyFinishIfNeeded();
    return this.snapshot();
  }

  private rematch(person: JolfPerson): JolfSnapshot {
    this.touch(person);
    if (this.phase !== 'finished') throw new JolfError('jolf_not_finished', 409);
    if (person.userId !== this.hostId) throw new JolfError('jolf_not_host', 403);
    if (this.activeCount < JOLF_MIN_PLAYERS) {
      throw new JolfError('jolf_min_players', 400);
    }
    // Remove quem saiu da partida anterior e zera placar dos jogadores ativos.
    for (const [uid, p] of [...this.players.entries()]) {
      if (p.left) {
        this.players.delete(uid);
        continue;
      }
      p.strokes = 0;
      p.holeStrokes = 0;
      p.holedHole = false;
      p.pickedUpHole = false;
      p.holesCompleted = 0;
      p.closedHoles = 0;
      p.closedHoleStrokes = 0;
    }
    this.matchSeq++;
    this.finishNotified = false;
    this.lastShot = null;
    this.lastNotice = null;
    this.phase = 'playing';
    this.setupHole(1, null);
    this.bump(true);
    return this.snapshot();
  }

  /** Chama onFinish (settleRound no host) uma vez com sucesso; relançável. */
  notifyFinishIfNeeded(): void {
    if (this.phase !== 'finished' || this.finishNotified) return;
    if (!this.deps.onFinish) {
      this.finishNotified = true;
      return;
    }
    this.deps.onFinish(computeStandings([...this.players.values()]));
    this.finishNotified = true;
  }
}
