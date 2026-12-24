import {
  chooseBotShot,
  collidableBalls,
  generateHole,
  JolfError,
  JolfMatch,
  JOLF_MAX_PLAYERS,
  noticePauseMs,
  type JolfCommand,
  type JolfRejection,
  type JolfSnapshot,
} from '@jolf/engine';
import type {
  GameHostContext,
  GameRoomSummary,
  VeyvoxGameServerPlugin,
} from './hostTypes.js';

export type * from './hostTypes.js';

/**
 * Adapter do contrato do Veyvox para a lógica pura JolfMatch (engine).
 * Voz/perfis/progresso/notify vêm do host; regras moram na engine.
 * Padrão espelhado do Juno: erros com message=código, comandos com
 * gameId+revision, settleRound com retry no tick.
 *
 * O Veyvox 1.18+ roda isto num processo próprio: argumentos e resultados são
 * JSON, e cada chamada ao host (menos notifyChannel/log) bloqueia à espera da
 * resposta. As permissões usadas aqui são declaradas em scripts/pack-plugin.mjs.
 */

const COMMAND_TYPES = new Set([
  'join',
  'leave',
  'start',
  'shoot',
  'finishMatch',
  'rematch',
  'addBot',
  'removeBot',
  'setSkin',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRevision(body: Record<string, unknown>): number {
  const revision = body.revision;
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) {
    throw new JolfError('invalid_body', 400);
  }
  return revision;
}

function parseCommand(body: unknown, gameId: string): JolfCommand {
  if (!isPlainObject(body)) throw new JolfError('invalid_body', 400);
  if (body.gameId !== gameId) throw new JolfError('invalid_body', 400);
  const type = body.type;
  if (typeof type !== 'string' || !COMMAND_TYPES.has(type)) {
    throw new JolfError('invalid_body', 400);
  }
  switch (type) {
    case 'join':
      return { type: 'join' };
    case 'leave':
      return { type: 'leave' };
    case 'start':
      return { type: 'start', revision: parseRevision(body) };
    case 'finishMatch':
      return { type: 'finishMatch', revision: parseRevision(body) };
    case 'rematch':
      return { type: 'rematch', revision: parseRevision(body) };
    case 'addBot':
      return {
        type: 'addBot',
        revision: parseRevision(body),
        ...(typeof body.name === 'string' ? { name: body.name } : {}),
      };
    case 'removeBot': {
      const botId = body.botId;
      if (typeof botId !== 'string' || !botId.trim()) {
        throw new JolfError('invalid_body', 400);
      }
      return { type: 'removeBot', revision: parseRevision(body), botId };
    }
    case 'setSkin': {
      const skin = body.skin;
      if (typeof skin !== 'string' || !skin.trim()) {
        throw new JolfError('invalid_body', 400);
      }
      return { type: 'setSkin', skin: skin.trim().slice(0, 96) };
    }
    case 'shoot': {
      const angleRad = body.angleRad;
      const power = body.power;
      if (
        typeof angleRad !== 'number' ||
        !Number.isFinite(angleRad) ||
        typeof power !== 'number' ||
        !Number.isFinite(power) ||
        power < 0 ||
        power > 1
      ) {
        throw new JolfError('invalid_body', 400);
      }
      return { type: 'shoot', revision: parseRevision(body), angleRad, power };
    }
    default:
      throw new JolfError('invalid_body', 400);
  }
}

function resolvePerson(
  host: GameHostContext,
  channelId: string,
  userId: string,
): { userId: string; name: string; avatarUrl: string | null } {
  const spaceId = host.getChannelSpaceId(channelId);
  if (!spaceId) return { userId, name: userId, avatarUrl: null };
  const profile = host.getProfiles(spaceId, [userId])[userId];
  if (!profile) return { userId, name: userId, avatarUrl: null };
  return {
    userId,
    name: profile.nickname ?? profile.displayName ?? profile.username,
    avatarUrl: profile.avatarUrl ?? null,
  };
}

const MAX_SETTLE_ATTEMPTS = 10;

export function createGamePlugin(host: GameHostContext): VeyvoxGameServerPlugin {
  const matches = new Map<string, JolfMatch>();
  const settleAttempts = new Map<string, number>();
  const settleGaveUp = new Set<string>();
  const botReadyAt = new Map<string, { revision: number; readyAt: number }>();
  /** Último pedido de cada jogador por sala: quem fechou o jogo para de pedir. */
  const lastSeen = new Map<string, Map<string, number>>();

  function assertRoomChannel(roomId: string, channelId: string): JolfMatch {
    const match = matches.get(roomId);
    if (!match || match.channelId !== channelId) {
      throw new JolfError('game_room_not_found', 404);
    }
    return match;
  }

  function markSeen(roomId: string, userId: string): void {
    let seen = lastSeen.get(roomId);
    if (!seen) lastSeen.set(roomId, (seen = new Map()));
    seen.set(userId, Date.now());
  }

  function drop(match: JolfMatch): void {
    matches.delete(match.roomId);
    lastSeen.delete(match.roomId);
    settleAttempts.delete(match.roomId);
    settleGaveUp.delete(match.roomId);
    botReadyAt.delete(match.roomId);
  }

  function maybeDrop(match: JolfMatch): void {
    const snap = match.snapshot();
    const activeHumans = snap.players.filter((p) => !p.left && !p.isBot).length;
    if (match.activeCount !== 0 && activeHumans > 0) return;
    // Liquidação pendente retém a sala: sem isto, o XP se perde se todos
    // saírem antes do próximo tick retentar o settleRound. Depois da
    // desistência (teto de tentativas), sala vazia pode ser descartada.
    if (
      match.currentPhase === 'finished' &&
      !match.finishNotificationDone &&
      !settleGaveUp.has(match.roomId)
    ) {
      return;
    }
    drop(match);
  }

  return {
    createRoom(channelId, userId) {
      const roomId = crypto.randomUUID();
      const person = resolvePerson(host, channelId, userId);
      const match = new JolfMatch(roomId, channelId, person, {
        now: () => Date.now(),
        present: (uid) => host.isUserInVoice(channelId, uid),
        watching: (uid, sinceMs) => (lastSeen.get(roomId)?.get(uid) ?? 0) >= sinceMs,
        changed: (roomListChanged) => host.notifyChannel(channelId, roomId, roomListChanged),
        onFinish: (standings) => {
          settleAttempts.set(roomId, (settleAttempts.get(roomId) ?? 0) + 1);
          const spaceId = host.getChannelSpaceId(channelId);
          if (!spaceId) {
            host.log.warn('JOLF settle sem spaceId; ranking pulado', { roomId, channelId });
            return;
          }
          try {
            // Só `completed` vai ao settleRound: abandonados têm XP 0 e
            // place null (não afetam o ranking), e um abandonado que deixou
            // de ser membro elegível derrubaria a liquidação inteira no host
            // (getProfiles faz LEFT JOIN e devolve perfil até p/ não-membro,
            // então filtrar por perfil não detecta inelegibilidade).
            // Limitação: um `completed` que saiu do espaço/banido ainda pode
            // derrubar o round — o host exige membro não-deletado/não-bot.
            const finalSnap = match.snapshot();
            const botIds = new Set(
              finalSnap.players.filter((p) => p.isBot).map((p) => p.userId),
            );
            const eligible = standings.filter(
              (s) => s.outcome === 'completed' && !botIds.has(s.userId),
            );
            if (eligible.length === 0) {
              host.log.warn('JOLF settle sem participantes elegíveis; pulado', { roomId });
              return;
            }
            const roundId =
              match.currentMatchSeq === 1 ? roomId : `${roomId}:m${match.currentMatchSeq}`;
            host.progression.settleRound({
              roundId,
              spaceId,
              channelId,
              scoringVersion: 1,
              mode: 'single',
              finishedAt: Date.now(),
              participants: eligible.map((s) => ({
                userId: s.userId,
                place: s.place,
                score: s.score,
                xp: s.xp,
                outcome: s.outcome,
              })),
            });
          } catch (error) {
            host.log.error('JOLF settlement failed; será retentado no tick', {
              roomId,
              error: error instanceof Error ? error.message : String(error),
            });
            throw error;
          }
        },
      });
      matches.set(roomId, match);
      const snapshot: JolfSnapshot = match.snapshot();
      return { roomId, result: snapshot };
    },

    getState(roomId, channelId, userId) {
      const match = assertRoomChannel(roomId, channelId);
      markSeen(roomId, userId);
      return match.read(resolvePerson(host, channelId, userId));
    },

    handleCommand(roomId, channelId, userId, body) {
      const match = assertRoomChannel(roomId, channelId);
      const command = parseCommand(body, host.gameId);
      markSeen(roomId, userId);
      let snapshot: JolfSnapshot;
      try {
        snapshot = match.command(resolvePerson(host, channelId, userId), command);
      } catch (error) {
        if (error instanceof JolfError && error.code.startsWith('jolf_')) {
          return { rejected: error.code, status: error.statusCode } satisfies JolfRejection;
        }
        throw error;
      }
      if (command.type === 'rematch') {
        settleAttempts.delete(match.roomId);
        settleGaveUp.delete(match.roomId);
      }
      maybeDrop(match);
      return snapshot;
    },

    listRooms(channelId) {
      const roomMatches = [...matches.values()].filter(
        (m) => m.channelId === channelId && m.activeCount > 0,
      );
      // O host pergunta isto a cada segundo: usa o nome já resolvido no
      // snapshot em vez de consultar perfis de novo.
      return roomMatches.map((match) => {
        const snap = match.snapshot();
        return {
          roomId: match.roomId,
          gameId: host.gameId,
          version: host.version,
          phase: snap.phase,
          playerCount: match.activeCount,
          maxPlayers: JOLF_MAX_PLAYERS,
          hostId: match.hostUserId,
          hostName: snap.players.find((p) => p.userId === match.hostUserId)?.name ?? null,
        } satisfies GameRoomSummary;
      });
    },

    hasActiveRooms() {
      return matches.size > 0;
    },

    tick() {
      const now = Date.now();
      for (const match of [...matches.values()]) {
        try {
          match.tick();
          // Se for a vez de um bot no Veyvox, espera a animação da tacada anterior terminar.
          if (match.currentPhase === 'playing') {
            const snap = match.snapshot();
            const cur = snap.players.find((p) => p.userId === snap.currentPlayerId);
            if (cur?.isBot && snap.holeSeed) {
              let schedule = botReadyAt.get(match.roomId);
              if (!schedule || schedule.revision !== snap.revision) {
                const shotAnim = snap.lastShot?.animDurationMs ?? 0;
                const holeChangedExtra =
                  snap.lastShot && snap.lastShot.holeIndex !== snap.holeIndex ? 1100 : 0;
                const delay =
                  Math.min(13_500, Math.max(1800, shotAnim + holeChangedExtra + 450)) +
                  noticePauseMs(snap);
                schedule = { revision: snap.revision, readyAt: now + delay };
                botReadyAt.set(match.roomId, schedule);
              }
              if (now >= schedule.readyAt) {
                botReadyAt.delete(match.roomId);
                const hole = generateHole(snap.holeSeed, snap.holeIndex).hole;
                const otherBalls = collidableBalls(snap.players, cur.userId, hole.tee);
                const shot = chooseBotShot(
                  hole,
                  cur.ball,
                  `${snap.holeSeed}:${cur.userId}:${cur.name}:${snap.revision}`,
                  otherBalls,
                );
                match.command(
                  { userId: cur.userId, name: cur.name },
                  {
                    type: 'shoot',
                    revision: snap.revision,
                    angleRad: shot.angleRad,
                    power: shot.power,
                  },
                );
              }
            } else {
              botReadyAt.delete(match.roomId);
            }
          } else {
            botReadyAt.delete(match.roomId);
          }
          if (match.currentPhase === 'finished' && !match.finishNotificationDone) {
            if ((settleAttempts.get(match.roomId) ?? 0) >= MAX_SETTLE_ATTEMPTS) {
              // Para de retentar, mas NÃO descarta a sala com jogadores
              // dentro (eles receberiam game_room_not_found). O descarte
              // acontece quando esvaziar (maybeDrop mais abaixo).
              if (!settleGaveUp.has(match.roomId)) {
                settleGaveUp.add(match.roomId);
                host.log.error('JOLF settlement desistiu após tentativas; XP não liquidado', {
                  roomId: match.roomId,
                });
              }
              maybeDrop(match);
              continue;
            }
            try {
              match.notifyFinishIfNeeded();
            } catch (error) {
              host.log.error('JOLF settlement retry failed', {
                roomId: match.roomId,
                error: error instanceof Error ? error.message : String(error),
              });
            }
          }
          maybeDrop(match);
        } catch (error) {
          host.log.error('JOLF tick falhou numa sala; seguindo para as demais', {
            roomId: match.roomId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    },

    dispose() {
      matches.clear();
      settleAttempts.clear();
      settleGaveUp.clear();
      botReadyAt.clear();
      lastSeen.clear();
    },
  };
}
