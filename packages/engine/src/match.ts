import { BOT_ROSTER } from './bot.js';
import { generateHole } from './generator.js';
import type { Hole } from './hole.js';
import { simulateShot } from './simulate.js';
import { JULF_MAX_PLAYERS, JULF_MIN_PLAYERS, type Point2 } from './types.js';

/**
 * Lógica pura de uma sala/partida do JULF (sem host, sem rede, sem relógio
 * real: `now` é injetado). O server-plugin embrulha isto com o contrato do
 * Veyvox (voz, perfis, settleRound, notifyChannel).
 *
 * Erros: JulfError com message = código, no padrão do Juno. Códigos que são
 * ErrorCode válidos do host ('game_room_not_found', 'game_voice_required',
 * 'invalid_body', 'already_member') voltam 400 pela rota do Veyvox; os
 * demais 'julf_*' propagam pelo handler padrão do Fastify, que usa o
 * `statusCode` do erro e devolve o código (verificado na revisão final do
 * M6). O cliente trata os dois formatos e recarrega o snapshot após erro.
 */

export class JulfError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, statusCode = 400) {
    super(code);
    this.name = 'JulfError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export const MAX_STROKES_PER_HOLE = 10;
export const HOLES_PER_MATCH = 6;
export const TURN_TIMEOUT_MS = 30_000;
export const WATER_STROKE_PENALTY = 1;
export const XP_BY_PLACE: readonly number[] = [100, 70, 50, 35, 25, 15];

export type JulfPhase = 'lobby' | 'playing' | 'finished';

export interface JulfPlayer {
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

export interface JulfShotEvent {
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
}

export interface JulfStanding {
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

export interface JulfSnapshot {
  roomId: string;
  phase: JulfPhase;
  revision: number;
  hostId: string;
  players: JulfPlayer[];
  /** 0 no lobby; 1..totalHoles durante a partida. */
  holeIndex: number;
  /** Total de buracos (rodadas) por partida — padrão 6. */
  totalHoles: number;
  holeSeed: string | null;
  par: number;
  currentPlayerId: string | null;
  lastShot: JulfShotEvent | null;
  turnDeadlineAt: number | null;
  /** Timestamp (ms, relógio do servidor) em que o buraco atual começou (para sincronizar portões/varredores). */
  holeStartedAt?: number;
  /** Timestamp atual do servidor (ms) no instante do snapshot (para compensar clock skew). */
  serverNow?: number;
}

export type JulfCommand =
  | { type: 'join' }
  | { type: 'leave' }
  | { type: 'start'; revision: number }
  | { type: 'shoot'; revision: number; angleRad: number; power: number }
  | { type: 'finishMatch'; revision: number }
  | { type: 'rematch'; revision: number }
  | { type: 'addBot'; revision: number; name?: string }
  | { type: 'removeBot'; revision: number; botId: string }
  | { type: 'setSkin'; skin: string };

export interface JulfMatchDeps {
  now: () => number;
  present: (userId: string) => boolean;
  changed: (roomListChanged: boolean) => void;
  onFinish?: (standings: JulfStanding[]) => void;
}

export interface JulfPerson {
  userId: string;
  name: string;
  avatarUrl?: string | null;
}

/**
 * Ranking SOMENTE sobre buracos fechados (closedHoles/closedHoleStrokes):
 * o buraco em andamento não entra, então encerrar a partida logo depois
 * de embocar não dá vantagem a ninguém. Sem buraco fechado = abandoned.
 */
export function computeStandings(players: readonly JulfPlayer[]): JulfStanding[] {
  const byRank = (a: JulfPlayer, b: JulfPlayer): number =>
    b.closedHoles - a.closedHoles ||
    a.closedHoleStrokes - b.closedHoleStrokes ||
    a.name.localeCompare(b.name) ||
    a.userId.localeCompare(b.userId);
  const completed = players.filter((p) => p.closedHoles > 0).sort(byRank);
  const abandoned = players.filter((p) => p.closedHoles === 0).sort(byRank);

  const standings: JulfStanding[] = completed.map((p) => {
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

function clonePlayer(p: JulfPlayer): JulfPlayer {
  return { ...p, ball: { ...p.ball } };
}

export class JulfMatch {
  readonly roomId: string;
  readonly channelId: string;
  private hostId: string;
  private readonly deps: JulfMatchDeps;
  private phase: JulfPhase = 'lobby';
  private revision = 0;
  private readonly players = new Map<string, JulfPlayer>();
  private holeIndex = 0;
  private holeData: Hole | null = null;
  private par = 0;
  private currentPlayerId: string | null = null;
  private lastShot: JulfShotEvent | null = null;
  private shotSeq = 0;
  private botSeq = 0;
  private matchSeq = 1;
  private holeStartedAt = 0;
  private turnDeadlineAt: number | null = null;
  private finishNotified = false;

  constructor(
    roomId: string,
    channelId: string,
    hostPlayer: JulfPerson,
    deps: JulfMatchDeps,
  ) {
    this.roomId = roomId;
    this.channelId = channelId;
    this.deps = deps;
    this.hostId = hostPlayer.userId;
    this.players.set(hostPlayer.userId, this.freshPlayer(hostPlayer));
  }

  private freshPlayer(person: JulfPerson, isBot = false, skin?: string): JulfPlayer {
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

  get currentPhase(): JulfPhase {
    return this.phase;
  }

  get hostUserId(): string {
    return this.hostId;
  }

  get currentMatchSeq(): number {
    return this.matchSeq;
  }

  private touch(person: JulfPerson): JulfPlayer {
    const p = this.players.get(person.userId);
    if (!p) throw new JulfError('julf_not_member', 403);
    if (person.name && person.name !== p.name) p.name = person.name;
    if (person.avatarUrl !== undefined && person.avatarUrl !== p.avatarUrl) {
      p.avatarUrl = person.avatarUrl;
    }
    return p;
  }

  private activePlayers(): JulfPlayer[] {
    return [...this.players.values()].filter((p) => !p.left);
  }

  private assertRevision(revision: number): void {
    if (revision !== this.revision) throw new JulfError('julf_stale_revision', 409);
  }

  private bump(listChanged: boolean): void {
    this.revision++;
    this.deps.changed(listChanged);
  }

  /**
   * Lê o estado atual da sala (jogadores E espectadores podem assistir sem erro).
   */
  read(person: JulfPerson): JulfSnapshot {
    const p = this.players.get(person.userId);
    if (p) {
      if (person.name && person.name !== p.name) p.name = person.name;
      if (person.avatarUrl !== undefined && person.avatarUrl !== p.avatarUrl) {
        p.avatarUrl = person.avatarUrl;
      }
    }
    return this.snapshot();
  }

  snapshot(): JulfSnapshot {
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
      turnDeadlineAt: this.turnDeadlineAt,
      holeStartedAt: this.holeStartedAt,
      serverNow: this.deps.now(),
    };
  }

  command(person: JulfPerson, cmd: JulfCommand): JulfSnapshot {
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

  private join(person: JulfPerson): JulfSnapshot {
    const existing = this.players.get(person.userId);
    if (existing && !existing.left) {
      throw new JulfError('already_member', 409);
    }
    if (existing?.left && this.phase !== 'playing') {
      throw new JulfError('julf_already_started', 409);
    }
    if (!existing && this.phase !== 'lobby') {
      throw new JulfError('julf_already_started', 409);
    }
    if (!this.deps.present(person.userId)) {
      throw new JulfError('game_voice_required', 403);
    }
    if (!existing && this.activeCount >= JULF_MAX_PLAYERS) {
      throw new JulfError('julf_room_full', 409);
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

  private leave(person: JulfPerson): JulfSnapshot {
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
    p.left = true;
    if (this.hostId === userId) {
      const next = this.activePlayers()[0];
      if (next) this.hostId = next.userId;
    }
    if (wasCurrent && this.phase === 'playing') {
      this.advanceTurn(userId);
    }
  }

  private addBot(person: JulfPerson, customName?: string): JulfSnapshot {
    this.touch(person);
    if (this.phase !== 'lobby') throw new JulfError('julf_already_started', 409);
    if (person.userId !== this.hostId) throw new JulfError('julf_not_host', 403);
    if (this.activeCount >= JULF_MAX_PLAYERS) {
      throw new JulfError('julf_room_full', 409);
    }
    const seq = ++this.botSeq;
    const botId = `bot-${seq}`;
    const rosterEntry = BOT_ROSTER[(seq - 1) % BOT_ROSTER.length]!;
    const name = customName?.trim().slice(0, 24) || rosterEntry.name;
    this.players.set(botId, this.freshPlayer({ userId: botId, name }, true, rosterEntry.skin));
    this.bump(true);
    return this.snapshot();
  }

  private setSkin(person: JulfPerson, skin: string): JulfSnapshot {
    const p = this.touch(person);
    const clean = String(skin ?? '').trim().slice(0, 96);
    if (!clean) return this.snapshot();
    if (p.skin !== clean) {
      p.skin = clean;
      this.bump(false);
    }
    return this.snapshot();
  }

  private removeBot(person: JulfPerson, botId: string): JulfSnapshot {
    this.touch(person);
    if (this.phase !== 'lobby') throw new JulfError('julf_already_started', 409);
    if (person.userId !== this.hostId) throw new JulfError('julf_not_host', 403);
    const target = this.players.get(botId);
    if (!target || !target.isBot) throw new JulfError('julf_not_found', 404);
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

  private start(person: JulfPerson): JulfSnapshot {
    this.touch(person);
    if (this.phase === 'finished') throw new JulfError('julf_match_finished', 409);
    if (this.phase !== 'lobby') throw new JulfError('julf_already_started', 409);
    if (person.userId !== this.hostId) throw new JulfError('julf_not_host', 403);
    if (this.activeCount < JULF_MIN_PLAYERS) {
      throw new JulfError('julf_min_players', 400);
    }
    this.phase = 'playing';
    this.setupHole(1, null);
    this.bump(true);
    return this.snapshot();
  }

  private setupHole(index: number, afterUserId: string | null): void {
    this.holeIndex = index;
    this.holeStartedAt = this.deps.now();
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
    this.advanceTurn(afterUserId);
  }

  /** Passa a vez ao próximo jogador ativo que ainda não terminou o buraco. */
  private advanceTurn(fromUserId: string | null): void {
    const order = [...this.players.keys()];
    if (order.length === 0) return;
    const startIdx = fromUserId ? order.indexOf(fromUserId) : -1;
    for (let step = 1; step <= order.length; step++) {
      const candidate = this.players.get(order[(startIdx + step) % order.length]!);
      if (!candidate || candidate.left) continue;
      if (candidate.holedHole || candidate.pickedUpHole) continue;
      this.currentPlayerId = candidate.userId;
      this.turnDeadlineAt = this.deps.now() + TURN_TIMEOUT_MS;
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
        this.setupHole(this.holeIndex + 1, fromUserId);
      }
    }
  }

  private shoot(person: JulfPerson, angleRad: number, power: number): JulfSnapshot {
    const p = this.touch(person);
    if (this.phase === 'finished') throw new JulfError('julf_match_finished', 409);
    if (this.phase !== 'playing' || !this.holeData) {
      throw new JulfError('julf_not_playing', 409);
    }
    if (this.currentPlayerId !== person.userId) {
      throw new JulfError('julf_not_your_turn', 409);
    }
    if (!Number.isFinite(angleRad) || !Number.isFinite(power) || power < 0 || power > 1) {
      throw new JulfError('invalid_body', 400);
    }

    const from: Point2 = { ...p.ball };
    const sweeperTime0 = Math.max(0, (this.deps.now() - this.holeStartedAt) / 1000);
    // Bolas de outros jogadores já em campo (não no tee intocado) participam de colisão!
    const otherBalls = this.activePlayers()
      .filter((q) => q.userId !== p.userId && q.holeStrokes > 0 && !q.holedHole && !q.pickedUpHole)
      .map((q) => ({ userId: q.userId, pos: { ...q.ball } }));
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
    };

    if (!p.holedHole && p.holeStrokes >= MAX_STROKES_PER_HOLE) {
      p.pickedUpHole = true;
      p.holesCompleted++;
    }

    this.advanceTurn(person.userId);
    this.bump(false);
    return this.snapshot();
  }

  /**
   * Tick de 1s do host: (1) poda quem saiu do canal de voz sem dar leave
   * (aba fechada) — senão salas fantasmas vivem para sempre em buracos
   * infinitos; (2) turno estourado recolhe o atual cobrando o restante
   * até o teto de tacadas (ficar parado nunca pode ser vantajoso).
   */
  tick(): void {
    if (this.pruneAbsent()) this.bump(true);
    if (this.phase !== 'playing' || !this.currentPlayerId || this.turnDeadlineAt === null) {
      return;
    }
    if (this.deps.now() < this.turnDeadlineAt) return;
    const p = this.players.get(this.currentPlayerId);
    if (!p || p.left || p.holedHole || p.pickedUpHole) return;
    const missing = Math.max(0, MAX_STROKES_PER_HOLE - p.holeStrokes);
    p.holeStrokes += missing;
    p.strokes += missing;
    p.pickedUpHole = true;
    p.holesCompleted++;
    const from = this.currentPlayerId;
    this.advanceTurn(from);
    this.bump(false);
  }

  private finishMatch(person: JulfPerson): JulfSnapshot {
    this.touch(person);
    if (this.phase === 'finished') {
      // Idempotente/retry: só re-notifica quem ainda não liquidou (settle).
      this.notifyFinishIfNeeded();
      return this.snapshot();
    }
    if (this.phase !== 'playing') throw new JulfError('julf_not_playing', 409);
    if (person.userId !== this.hostId) throw new JulfError('julf_not_host', 403);
    this.phase = 'finished';
    this.currentPlayerId = null;
    this.turnDeadlineAt = null;
    this.bump(true);
    this.notifyFinishIfNeeded();
    return this.snapshot();
  }

  private rematch(person: JulfPerson): JulfSnapshot {
    this.touch(person);
    if (this.phase !== 'finished') throw new JulfError('julf_not_finished', 409);
    if (person.userId !== this.hostId) throw new JulfError('julf_not_host', 403);
    if (this.activeCount < JULF_MIN_PLAYERS) {
      throw new JulfError('julf_min_players', 400);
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
