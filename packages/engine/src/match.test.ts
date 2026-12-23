import { describe, expect, it, vi } from 'vitest';
import { collidableBalls, computeStandings, JolfError, JolfMatch, NOTICE_PAUSE_MS, noticePauseMs, PICKUP_STROKE_PENALTY, strokeLimitForPar, type JolfStanding } from './match.js';
import { generateHole } from './generator.js';

function setup(voice: string[] | null = null) {
  let now = 1_000_000;
  const changed = vi.fn();
  const finishes: JolfStanding[][] = [];
  const match = new JolfMatch('room-1', 'chan-1', { userId: 'host', name: 'Host' }, {
    now: () => now,
    present: (userId) => voice === null || voice.includes(userId),
    changed,
    onFinish: (standings) => {
      finishes.push(standings);
    },
  });
  return {
    match,
    changed,
    finishes,
    advanceClock: (ms: number) => {
      now += ms;
    },
    join: (userId: string, name = userId) =>
      match.command({ userId, name }, { type: 'join' }),
  };
}

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(JolfError);
    return (e as JolfError).code;
  }
  throw new Error('esperava JolfError');
};

describe('JolfMatch', () => {
  it('lobby: join exige voz, lotação e entrada', () => {
    const { match, join } = setup(['host', 'u2']);
    expect(code(() => join('u3'))).toBe('game_voice_required');
    const snap = join('u2', 'Dois');
    expect(snap.players.map((p) => p.userId)).toEqual(['host', 'u2']);
    expect(code(() => join('u2'))).toBe('already_member');
  });

  it('start exige host, mínimo de jogadores e revisão certa', () => {
    const { match, join } = setup();
    const solo = match.snapshot();
    expect(
      code(() =>
        match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: solo.revision }),
      ),
    ).toBe('jolf_min_players');

    join('u2');
    const snap = join('u3');
    expect(
      code(() =>
        match.command({ userId: 'u2', name: 'u2' }, { type: 'start', revision: snap.revision }),
      ),
    ).toBe('jolf_not_host');
    expect(
      code(() =>
        match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: 999 }),
      ),
    ).toBe('jolf_stale_revision');

    const started = match.command(
      { userId: 'host', name: 'Host' },
      { type: 'start', revision: snap.revision },
    );
    expect(started.phase).toBe('playing');
    expect(started.holeIndex).toBe(1);
    expect(started.holeSeed).toBe('room-1:hole:1');
    expect(started.par).toBeGreaterThanOrEqual(2);
    expect(started.currentPlayerId).toBe('host');
  });

  it('shoot: só o jogador da vez, conta tacada e alterna a vez', () => {
    const { match, join } = setup();
    join('u2');
    let snap = match.snapshot();
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: snap.revision });

    expect(
      code(() =>
        match.command(
          { userId: 'u2', name: 'u2' },
          { type: 'shoot', revision: snap.revision, angleRad: 0, power: 0.3 },
        ),
      ),
    ).toBe('jolf_not_your_turn');

    snap = match.command(
      { userId: 'host', name: 'Host' },
      { type: 'shoot', revision: snap.revision, angleRad: 0.2, power: 0 },
    );
    expect(snap.currentPlayerId).toBe('u2');
    expect(snap.lastShot?.userId).toBe('host');
    expect(snap.players.find((p) => p.userId === 'host')?.holeStrokes).toBe(1);

    expect(
      code(() =>
        match.command(
          { userId: 'u2', name: 'u2' },
          { type: 'shoot', revision: snap.revision, angleRad: 0, power: 1.5 },
        ),
      ),
    ).toBe('invalid_body');
  });

  it('teto de tacadas recolhe e, com todos fora, avança o buraco', () => {
    const { match, join } = setup();
    join('u2');
    let snap = match.snapshot();
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: snap.revision });

    // Tacadas de potência zero até estourar o limite dos dois.
    const limit = snap.strokeLimit;
    expect(limit).toBe(Math.max(10, snap.par + 6));
    for (let i = 0; i < limit * 2; i++) {
      expect(snap.holeIndex).toBe(1);
      const shooter = snap.currentPlayerId!;
      snap = match.command(
        { userId: shooter, name: shooter },
        { type: 'shoot', revision: snap.revision, angleRad: 0, power: 0 },
      );
    }
    expect(snap.holeIndex).toBe(2);
    expect(snap.holeSeed).toBe('room-1:hole:2');
    for (const p of snap.players) {
      expect(p.holesCompleted).toBe(1);
      expect(p.holeStrokes).toBe(0);
      expect(p.strokes).toBe(limit + PICKUP_STROKE_PENALTY);
    }
    // O aviso diz quem estourou e o limite do buraco que fechou.
    expect(snap.lastNotice).toMatchObject({ kind: 'strokeLimit', holeIndex: 1, strokeLimit: limit });
    // O relógio do buraco novo já desconta a pausa do aviso; depois da 1ª tacada, não há mais pausa.
    expect(snap.turnDeadlineAt! - snap.serverNow!).toBeGreaterThanOrEqual(30_000 + NOTICE_PAUSE_MS);
    expect(noticePauseMs(snap)).toBe(NOTICE_PAUSE_MS);
    snap = match.command(
      { userId: snap.currentPlayerId!, name: 'x' },
      { type: 'shoot', revision: snap.revision, angleRad: 0, power: 0 },
    );
    expect(noticePauseMs(snap)).toBe(0);
  });

  it('limite de tacadas cresce com o par, com mínimo de 10', () => {
    expect([2, 4, 5, 6, 9].map(strokeLimitForPar)).toEqual([10, 10, 11, 12, 15]);
  });

  it('tick: 1º timeout aplica +1 e passa a vez sem pular fase; 2º consecutivo recolhe o jogador', () => {
    const { match, join, advanceClock } = setup();
    join('u2');
    let snap = match.snapshot();
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: snap.revision });

    // 1º timeout do host: cobra +1 tacada, passa a vez e NÃO elimina do buraco.
    advanceClock(31_000);
    match.tick();
    snap = match.snapshot();
    let host = snap.players.find((p) => p.userId === 'host')!;
    expect(host.pickedUpHole).toBe(false);
    expect(host.holeStrokes).toBe(1);
    expect(host.strokes).toBe(1);
    expect(snap.holeIndex).toBe(1);
    expect(snap.currentPlayerId).toBe('u2');
    expect(snap.lastNotice).toMatchObject({ userId: 'host', kind: 'timeout' });

    // u2 joga normalmente; volta para o host.
    snap = match.command(
      { userId: 'u2', name: 'u2' },
      { type: 'shoot', revision: snap.revision, angleRad: 0, power: 0 },
    );
    expect(snap.currentPlayerId).toBe('host');

    // 2º timeout consecutivo do host sem jogar: agora recolhe o buraco cobrando o restante.
    advanceClock(31_000);
    match.tick();
    snap = match.snapshot();
    host = snap.players.find((p) => p.userId === 'host')!;
    expect(host.pickedUpHole).toBe(true);
    expect(host.holeStrokes).toBe(snap.strokeLimit + 3);
    expect(host.strokes).toBe(snap.strokeLimit + 3);
    expect(snap.lastNotice).toMatchObject({ userId: 'host', kind: 'timeoutLimit' });
    expect(snap.currentPlayerId).toBe('u2');
  });

  it('shoot com movimento soma duração da animação ao turnDeadlineAt do próximo jogador', () => {
    const { match, join } = setup();
    join('u2');
    let snap = match.snapshot();
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: snap.revision });
    const baseNow = snap.serverNow!;

    snap = match.command(
      { userId: 'host', name: 'Host' },
      { type: 'shoot', revision: snap.revision, angleRad: 0, power: 0.6 },
    );
    expect(snap.lastShot?.animDurationMs).toBeGreaterThan(0);
    expect(snap.turnDeadlineAt).toBe(baseNow + 30_000 + snap.lastShot!.animDurationMs!);
  });

  it('todos saindo no meio da partida não trava nem avança buraco infinito', () => {
    const { match, join } = setup();
    join('u2');
    let snap = match.snapshot();
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: snap.revision });
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'leave' });
    expect(() => {
      snap = match.command({ userId: 'u2', name: 'u2' }, { type: 'leave' });
    }).not.toThrow();
    expect(snap.holeIndex).toBe(1);
    expect(snap.currentPlayerId).toBeNull();
    expect(match.activeCount).toBe(0);
  });

  it('tick poda quem sumiu do canal de voz (sem leave explícito)', () => {
    const voice = ['host', 'u2'];
    const { match, join } = setup(voice);
    join('u2');
    let snap = match.snapshot();
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: snap.revision });

    voice.splice(voice.indexOf('u2'), 1);
    match.tick();
    snap = match.snapshot();
    expect(snap.players.find((p) => p.userId === 'u2')?.left).toBe(true);
    expect(snap.currentPlayerId).toBe('host');
  });

  it('leave no lobby transfere a hostilidade; leave jogando passa a vez', () => {
    const { match, join } = setup();
    join('u2');
    join('u3');
    let snap = match.command({ userId: 'host', name: 'Host' }, { type: 'leave' });
    expect(snap.hostId).toBe('u2');
    snap = match.command({ userId: 'u2', name: 'u2' }, { type: 'start', revision: snap.revision });
    expect(snap.currentPlayerId).toBe('u2');

    snap = match.command({ userId: 'u2', name: 'u2' }, { type: 'leave' });
    expect(snap.currentPlayerId).toBe('u3');
    expect(snap.players.find((p) => p.userId === 'u2')?.left).toBe(true);
    expect(snap.hostId).toBe('u3');
  });

  it('finishMatch liquida uma vez com standings corretos', () => {
    const { match, join, finishes } = setup();
    join('u2');
    let snap = match.snapshot();
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: snap.revision });
    // host dá 2 tacadas, u2 dá 1.
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'shoot', revision: snap.revision, angleRad: 0, power: 0 });
    snap = match.command({ userId: 'u2', name: 'u2' }, { type: 'shoot', revision: snap.revision, angleRad: 0, power: 0 });
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'shoot', revision: snap.revision, angleRad: 0, power: 0 });

    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'finishMatch', revision: snap.revision });
    expect(snap.phase).toBe('finished');
    expect(finishes).toHaveLength(1);
    // Ninguém fechou buraco: todos abandoned, place null, xp 0.
    for (const s of finishes[0]!) {
      expect(s.place).toBeNull();
      expect(s.outcome).toBe('abandoned');
      expect(s.xp).toBe(0);
    }

    // Repetir o comando não liquida de novo.
    match.command({ userId: 'host', name: 'Host' }, { type: 'finishMatch', revision: snap.revision });
    expect(finishes).toHaveLength(1);
  });

  it('encerrar após completar o buraco atual não dá vantagem: ranking só conta buracos fechados', () => {
    const { match, join, finishes } = setup();
    join('u2');
    let snap = match.snapshot();
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: snap.revision });

    // Buraco 1: os dois recolhem no limite (buraco fecha p/ todos).
    const limit1 = snap.strokeLimit;
    for (let i = 0; i < limit1 * 2; i++) {
      const shooter = snap.currentPlayerId!;
      snap = match.command(
        { userId: shooter, name: shooter },
        { type: 'shoot', revision: snap.revision, angleRad: 0, power: 0 },
      );
    }
    expect(snap.holeIndex).toBe(2);

    // Buraco 2: host recolhe no limite (completa o buraco atual);
    // u2 ainda está jogando o mesmo buraco.
    const limit2 = snap.strokeLimit;
    for (let i = 0; i < limit2 * 2 - 1; i++) {
      const shooter = snap.currentPlayerId!;
      snap = match.command(
        { userId: shooter, name: shooter },
        { type: 'shoot', revision: snap.revision, angleRad: 0, power: 0 },
      );
    }
    const hostState = snap.players.find((p) => p.userId === 'host')!;
    expect(hostState.pickedUpHole).toBe(true);
    expect(hostState.holesCompleted).toBe(2);

    // Host encerra NA HORA: o buraco 2 dele não conta (ainda aberto p/ u2).
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'finishMatch', revision: snap.revision });
    expect(finishes).toHaveLength(1);
    // Empate no único buraco fechado (mesmas tacadas): os dois em 1º.
    expect(finishes[0]).toHaveLength(2);
    for (const s of finishes[0]!) {
      expect(s.place).toBe(1);
      expect(s.score).toBe(limit1 + PICKUP_STROKE_PENALTY);
      expect(s.xp).toBe(100);
    }
  });

  it('computeStandings: empate divide o lugar e xp segue a tabela', () => {
    const mk = (userId: string, strokes: number, holesCompleted: number) => ({
      userId,
      name: userId,
      left: false,
      ball: { x: 0, z: 0 },
      strokes,
      holeStrokes: 0,
      holedHole: false,
      pickedUpHole: false,
      holesCompleted,
      closedHoles: holesCompleted,
      closedHoleStrokes: strokes,
    });
    const standings = computeStandings([
      mk('a', 10, 2),
      mk('b', 10, 2),
      mk('c', 12, 2),
    ]);
    expect(standings.map((s) => [s.userId, s.place, s.xp])).toEqual([
      ['a', 1, 100],
      ['b', 1, 100],
      ['c', 3, 50],
    ]);
  });

  it('computeStandings: abandonado vai ao fim com place null, nunca à frente', () => {
    const mk = (userId: string, strokes: number, holesCompleted: number) => ({
      userId,
      name: userId,
      left: false,
      ball: { x: 0, z: 0 },
      strokes,
      holeStrokes: 0,
      holedHole: false,
      pickedUpHole: false,
      holesCompleted,
      closedHoles: holesCompleted,
      closedHoleStrokes: strokes,
    });
    const standings = computeStandings([
      mk('saiu-cedo', 0, 0),
      mk('completou', 10, 1),
      mk('jogou-mais', 25, 3),
    ]);
    // Mais buracos completados vence, independente das tacadas.
    expect(standings.map((s) => [s.userId, s.place])).toEqual([
      ['jogou-mais', 1],
      ['completou', 2],
      ['saiu-cedo', null],
    ]);
    expect(standings[2]!.xp).toBe(0);
    expect(standings[2]!.outcome).toBe('abandoned');
  });

  it('changed() enxerga o próximo currentPlayerId após shoot (sem desync de turno)', () => {
    let seenTurnInCallback: string | null = null;
    const match = new JolfMatch('room-sync', 'chan-1', { userId: 'host', name: 'Host' }, {
      now: () => 1000,
      present: () => true,
      changed: () => {
        seenTurnInCallback = match.snapshot().currentPlayerId;
      },
    });
    match.command({ userId: 'u2', name: 'U2' }, { type: 'join' });
    let snap = match.snapshot();
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: snap.revision });
    expect(seenTurnInCallback).toBe('host');

    snap = match.command(
      { userId: 'host', name: 'Host' },
      { type: 'shoot', revision: snap.revision, angleRad: 0, power: 0 },
    );
    expect(snap.currentPlayerId).toBe('u2');
    expect(seenTurnInCallback).toBe('u2');
  });

  it('addBot e removeBot permitem até 6 jogadores no lobby', () => {
    const { match } = setup();
    let snap = match.snapshot();
    for (let i = 0; i < 5; i++) {
      snap = match.command(
        { userId: 'host', name: 'Host' },
        { type: 'addBot', revision: snap.revision },
      );
    }
    expect(snap.players).toHaveLength(6);
    expect(snap.players.filter((p) => p.isBot)).toHaveLength(5);
    expect(
      code(() =>
        match.command(
          { userId: 'host', name: 'Host' },
          { type: 'addBot', revision: snap.revision },
        ),
      ),
    ).toBe('jolf_room_full');

    const botId = snap.players.find((p) => p.isBot)!.userId;
    snap = match.command(
      { userId: 'host', name: 'Host' },
      { type: 'removeBot', revision: snap.revision, botId },
    );
    expect(snap.players).toHaveLength(5);
  });

  it('encerra automaticamente ao terminar os 6 buracos e liquida XP/ranking', () => {
    const { match, join, finishes } = setup();
    join('u2');
    let snap = match.snapshot();
    expect(snap.totalHoles).toBe(6);
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: snap.revision });

    // Completa todos os 6 buracos estourando o limite dos dois jogadores em cada um.
    for (let i = 0; i < 300; i++) {
      if (snap.phase === 'finished') break;
      const shooter = snap.currentPlayerId!;
      snap = match.command(
        { userId: shooter, name: shooter },
        { type: 'shoot', revision: snap.revision, angleRad: 0, power: 0 },
      );
    }
    expect(snap.phase).toBe('finished');
    expect(snap.holeIndex).toBe(6);
    expect(finishes).toHaveLength(1);
    expect(finishes[0]).toHaveLength(2);
    expect(finishes[0]![0]!.holesCompleted).toBe(6);
    expect(finishes[0]![0]!.xp).toBe(100);

    // Host inicia revanche (rematch) com placar zerado e novo baralho de buracos.
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'rematch', revision: snap.revision });
    expect(snap.phase).toBe('playing');
    expect(snap.holeIndex).toBe(1);
    expect(snap.holeSeed).toBe('room-1:m2:hole:1');
    expect(snap.players.every((p) => p.strokes === 0 && p.closedHoles === 0)).toBe(true);
  });

  it('setSkin atualiza a skin do jogador e ignora strings vazias', () => {
    const { match, join } = setup();
    join('u2');
    let snap = match.snapshot();
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'setSkin', skin: 'galaxy' });
    expect(snap.players.find((p) => p.userId === 'host')?.skin).toBe('galaxy');
    const prevRev = snap.revision;
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'setSkin', skin: '   ' });
    expect(snap.revision).toBe(prevRev);
    expect(snap.players.find((p) => p.userId === 'host')?.skin).toBe('galaxy');
  });

  it('espectador consegue ler o estado durante a partida sem erro', () => {
    const { match, join } = setup();
    join('u2');
    let snap = match.snapshot();
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: snap.revision });
    expect(snap.phase).toBe('playing');
    const spectatorSnap = match.read({ userId: 'spec-1', name: 'Espectador' });
    expect(spectatorSnap.phase).toBe('playing');
    expect(spectatorSnap.holeIndex).toBe(1);
    expect(spectatorSnap.players.some((p) => p.userId === 'spec-1')).toBe(false);
  });

  it('tee é zona segura: quem ficou no spawn não bloqueia nem é empurrado', () => {
    const { match, join } = setup();
    join('u2');
    join('u3');
    let snap = match.snapshot();
    snap = match.command({ userId: 'host', name: 'Host' }, { type: 'start', revision: snap.revision });
    const { tee } = generateHole(snap.holeSeed!, snap.holeIndex).hole;
    const shoot = (power: number, angleRad = 0) => {
      const id = snap.currentPlayerId!;
      snap = match.command(
        { userId: id, name: id },
        { type: 'shoot', revision: snap.revision, angleRad, power },
      );
    };
    // Mesmo estado de quem caiu na água na 1ª tacada: contou tacada e está no tee.
    shoot(0);
    shoot(0);
    shoot(0);
    expect(snap.players.every((p) => p.holeStrokes === 1)).toBe(true);
    expect(collidableBalls(snap.players, 'host', tee)).toEqual([]);

    shoot(0.35);
    const ball = (id: string) => snap.players.find((p) => p.userId === id)!.ball;
    expect(ball('u2')).toEqual(tee);
    expect(ball('u3')).toEqual(tee);
    expect(ball('host')).not.toEqual(tee);
    // Quem já saiu do tee volta a ser obstáculo de verdade.
    expect(collidableBalls(snap.players, 'u2', tee).map((b) => b.userId)).toEqual(['host']);
  });
});
