import { computeStandings } from '@julf/engine';
import { useEffect, useState } from 'react';
import { useJulfStore } from './stores/julfStore';
import { GameCanvas } from './three/GameCanvas';

type Locale = 'pt' | 'en';

const STRINGS: Record<Locale, Record<string, string>> = {
  pt: {
    loading: 'Carregando…',
    lobbyTitle: 'Lobby do JULF',
    players: 'Jogadores',
    host: 'ANFITRIÃO',
    startMatch: 'Começar partida',
    needPlayers: 'Precisa de pelo menos 2 jogadores',
    waitingHost: 'Aguardando o anfitrião começar…',
    joinHint: 'Entre na sala e aguarde o anfitrião.',
    hole: 'Buraco',
    par: 'Par',
    yourTurn: 'Sua vez! Arraste para mirar e solte para bater.',
    waitTurn: 'Aguarde sua vez…',
    pull: 'Força',
    leave: 'Sair',
    minimize: 'Minimizar',
    finishMatch: 'Encerrar partida',
    finished: 'Partida encerrada',
    winner: 'Vencedor',
    strokes: 'Tacadas',
    closedNote: 'Ranking conta só buracos fechados',
    localMode: 'Modo solo no navegador: você contra o convidado-bot.',
    joinRetry: 'Entrar / tentar de novo',
    rejoin: 'Voltar à partida',
    playAgain: 'Jogar de novo',
    playersCount: '2–6 jogadores',
    error_not_member: 'Você entrou como espectador. Use “Entrar” na sala.',
    error_voice: 'Entre no canal de voz para jogar.',
    error_full: 'Sala cheia (6 jogadores).',
    error_started: 'A partida já começou.',
    error_turn: 'Não é a sua vez.',
    error_already: 'Você já está na sala — recarregando o estado…',
    error_generic: 'Algo deu errado. O estado foi recarregado.',
  },
  en: {
    loading: 'Loading…',
    lobbyTitle: 'JULF Lobby',
    players: 'Players',
    host: 'HOST',
    startMatch: 'Start match',
    needPlayers: 'Needs at least 2 players',
    waitingHost: 'Waiting for the host to start…',
    joinHint: 'Join the room and wait for the host.',
    hole: 'Hole',
    par: 'Par',
    yourTurn: 'Your turn! Drag to aim, release to shoot.',
    waitTurn: 'Waiting for your turn…',
    pull: 'Power',
    leave: 'Leave',
    minimize: 'Minimize',
    finishMatch: 'End match',
    finished: 'Match finished',
    winner: 'Winner',
    strokes: 'Strokes',
    closedNote: 'Ranking counts closed holes only',
    localMode: 'Solo browser mode: you vs the guest bot.',
    joinRetry: 'Join / try again',
    rejoin: 'Return to match',
    playAgain: 'Play again',
    playersCount: '2–6 players',
    error_not_member: 'You joined as a spectator. Use “Join” on the room.',
    error_voice: 'Join the voice channel to play.',
    error_full: 'Room full (6 players).',
    error_started: 'The match already started.',
    error_turn: 'Not your turn.',
    error_already: 'You are already in the room — reloading state…',
    error_generic: 'Something went wrong. State was reloaded.',
  },
};

const SEAT_HEX = ['#ffffff', '#ff6b6b', '#4da3ff', '#ffd84d', '#b26bff', '#3ddc97'];

function errorText(t: Record<string, string>, code: string | null): string | null {
  if (!code) return null;
  if (code.includes('not_member')) return t.error_not_member ?? code;
  if (code.includes('voice')) return t.error_voice ?? code;
  if (code.includes('room_full')) return t.error_full ?? code;
  if (code.includes('already_started')) return t.error_started ?? code;
  if (code.includes('not_your_turn')) return t.error_turn ?? code;
  if (code.includes('already_member')) return t.error_already ?? code;
  return t.error_generic ?? code;
}

export function App() {
  const snapshot = useJulfStore((s) => s.snapshot);
  const context = useJulfStore((s) => s.context);
  const loading = useJulfStore((s) => s.loading);
  const error = useJulfStore((s) => s.error);
  const pending = useJulfStore((s) => s.pending);
  const aimPower = useJulfStore((s) => s.aimPower);
  const command = useJulfStore((s) => s.command);
  const [locale, setLocale] = useState<Locale>('pt');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const t = STRINGS[locale];

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale === 'pt' ? 'pt-BR' : 'en';
  }, [locale]);

  useEffect(() => {
    void useJulfStore.getState().init();
  }, []);

  useEffect(() => {
    if (context?.locale?.toLowerCase().startsWith('en')) setLocale('en');
  }, [context?.locale]);

  const me = context?.userId ?? null;
  const isHost = !!snapshot && me === snapshot.hostId;
  const myTurn = !!snapshot && snapshot.phase === 'playing' && snapshot.currentPlayerId === me;
  const standings = snapshot && snapshot.phase === 'finished'
    ? computeStandings(snapshot.players)
    : null;
  const winner = standings?.find((s) => s.place === 1);
  const winnerName = winner
    ? (snapshot?.players.find((p) => p.userId === winner.userId)?.name ?? winner.userId)
    : null;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-surface-primary text-txt-primary">
      {snapshot && snapshot.phase !== 'lobby' && <GameCanvas />}

      {/* Header */}
      <header className="pointer-events-none absolute left-0 right-0 top-0 z-30 flex items-start justify-between p-3">
        <div className="pointer-events-auto flex items-center gap-2">
          <img src="./icon.png" alt="JULF" className="h-10 w-10 rounded-lg" />
          <div className="rounded-lg bg-black/45 px-2 py-1 backdrop-blur-sm">
            <div className="text-xl font-black leading-none tracking-wide">JULF</div>
            {snapshot && snapshot.phase !== 'lobby' && (
              <div className="mt-1 text-xs text-txt-secondary">
                {t.hole} {snapshot.holeIndex} · {t.par} {snapshot.par}
              </div>
            )}
          </div>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            className="rounded-lg bg-surface-secondary px-2 py-1 text-xs"
            onClick={() => setLocale(locale === 'pt' ? 'en' : 'pt')}
          >
            {locale === 'pt' ? 'EN' : 'PT'}
          </button>
          <button
            type="button"
            className="rounded-lg bg-surface-secondary px-2 py-1 text-xs"
            onClick={() => useJulfStore.getState().transport?.minimize()}
          >
            {t.minimize}
          </button>
          <button
            type="button"
            className="rounded-lg bg-surface-secondary px-2 py-1 text-xs"
            onClick={() => {
              void command({ type: 'leave' }).finally(() => {
                useJulfStore.getState().transport?.leaveRoom();
              });
            }}
          >
            {t.leave}
          </button>
        </div>
      </header>

      {/* Placar lateral durante a partida */}
      {snapshot && snapshot.phase === 'playing' && (
        <aside className="absolute right-3 top-16 z-10 w-52 rounded-xl bg-black/55 p-2 backdrop-blur-sm">
          <div className="mb-1 text-xs font-bold uppercase tracking-wide text-txt-secondary">
            {t.players}
          </div>
          <ul className="space-y-1">
            {snapshot.players.map((p, seat) => (
              <li
                key={p.userId}
                className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm ${
                  snapshot.currentPlayerId === p.userId ? 'bg-white/20' : ''
                } ${p.left ? 'opacity-40' : ''}`}
              >
                <span
                  className="inline-block h-3 w-3 shrink-0 rounded-full border border-black/40"
                  style={{ backgroundColor: SEAT_HEX[seat % SEAT_HEX.length] }}
                />
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span className="text-xs text-txt-secondary">
                  {p.holedHole ? '✓' : p.pickedUpHole ? '⛳' : ''}
                </span>
                <span className="font-mono text-xs">
                  {p.strokes} ({p.holeStrokes})
                </span>
              </li>
            ))}
          </ul>
          {isHost && (
            <button
              type="button"
              disabled={pending}
              className="mt-2 w-full rounded-lg bg-red-700/80 px-2 py-1 text-xs font-bold disabled:opacity-50"
              onClick={() => void command({ type: 'finishMatch' })}
            >
              {t.finishMatch}
            </button>
          )}
        </aside>
      )}

      {/* Rodapé: vez + força */}
      {snapshot && snapshot.phase === 'playing' && (
        <div className="pointer-events-none absolute bottom-3 left-0 right-0 z-10 flex flex-col items-center gap-2">
          {(() => {
            const mine = snapshot.players.find((p) => p.userId === me);
            return !mine || mine.left ? (
              <button
                type="button"
                className="pointer-events-auto rounded-full bg-accent-primary px-4 py-1.5 text-sm font-black text-black"
                onClick={() => void useJulfStore.getState().join()}
              >
                {t.rejoin}
              </button>
            ) : null;
          })()}
          <div
            className={`rounded-full px-4 py-1.5 text-sm font-bold ${
              myTurn ? 'bg-accent-primary text-black' : 'bg-black/55 text-txt-secondary'
            }`}
          >
            {myTurn ? t.yourTurn : t.waitTurn}
            {snapshot.turnDeadlineAt && (
              <span className={snapshot.turnDeadlineAt - nowMs < 10_000 ? 'text-red-700' : ''}>
                {' '}
                {Math.floor(Math.max(0, snapshot.turnDeadlineAt - nowMs) / 1000 / 60)}:
                {String(Math.floor((Math.max(0, snapshot.turnDeadlineAt - nowMs) / 1000) % 60)).padStart(2, '0')}
              </span>
            )}
          </div>
          {aimPower !== null && (
            <div className="w-64">
              <div className="mb-1 text-center text-xs font-bold uppercase">{t.pull}</div>
              <div
                className="h-3 overflow-hidden rounded-full bg-black/60"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(aimPower * 100)}
                aria-label={t.pull}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-green-400 via-yellow-300 to-red-500"
                  style={{ width: `${Math.round(aimPower * 100)}%` }}
                />
              </div>
            </div>
          )}
          {context?.mode === 'local' && (
            <div className="rounded-full bg-black/55 px-3 py-1 text-xs text-txt-secondary">
              {t.localMode}
            </div>
          )}
        </div>
      )}

      {/* Lobby */}
      {snapshot && snapshot.phase === 'lobby' && (
        <main className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto p-4">
          <div className="w-full max-w-md rounded-2xl bg-surface-secondary/95 p-5 shadow-2xl">
            <img src="./cover.png" alt="JULF" className="mb-3 w-full rounded-xl" />
            <h1 className="text-2xl font-black">{t.lobbyTitle}</h1>
            <p className="mt-1 text-sm text-txt-secondary">{t.playersCount}</p>
            <ul className="mt-3 space-y-1">
              {snapshot.players.map((p, seat) => (
                <li key={p.userId} className="flex items-center gap-2 rounded-lg bg-black/30 px-3 py-2">
                  <span
                    className="inline-block h-3 w-3 rounded-full border border-black/40"
                    style={{ backgroundColor: SEAT_HEX[seat % SEAT_HEX.length] }}
                  />
                  <span className="flex-1 truncate">{p.name}</span>
                  {p.userId === snapshot.hostId && (
                    <span className="rounded bg-accent-primary px-1.5 py-0.5 text-[10px] font-black text-black">
                      {t.host}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {isHost ? (
              <button
                type="button"
                disabled={pending || snapshot.players.filter((p) => !p.left).length < 2}
                className="mt-4 w-full rounded-xl bg-accent-primary px-4 py-2.5 font-black text-black disabled:opacity-50"
                onClick={() => void command({ type: 'start' })}
              >
                {snapshot.players.filter((p) => !p.left).length < 2
                  ? t.needPlayers
                  : t.startMatch}
              </button>
            ) : (
              <p className="mt-4 text-center text-sm text-txt-secondary">
                {t.waitingHost} {t.joinHint}
              </p>
            )}
            {context?.mode === 'local' && (
              <p className="mt-3 text-center text-xs text-txt-tertiary">{t.localMode}</p>
            )}
          </div>
        </main>
      )}

      {/* Fim de partida */}
      {snapshot && snapshot.phase === 'finished' && standings && (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-label={t.finished}
            className="w-full max-w-md rounded-2xl bg-black/70 p-5 shadow-2xl backdrop-blur-sm"
          >
            <h2 className="text-center text-2xl font-black">{t.finished}</h2>
            {winnerName && (
              <p className="mt-1 text-center text-accent-primary">
                {t.winner}: <strong>{winnerName}</strong>
              </p>
            )}
            <p className="mt-1 text-center text-xs text-txt-tertiary">{t.closedNote}</p>
            <ul className="mt-3 space-y-1">
              {standings.map((s, i) => {
                const player = snapshot.players.find((p) => p.userId === s.userId);
                const seat = snapshot.players.findIndex((p) => p.userId === s.userId);
                return (
                  <li
                    key={s.userId}
                    className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2"
                  >
                    <span className="w-8 font-black">{s.place ?? '—'}</span>
                    <span
                      className="inline-block h-3 w-3 rounded-full border border-black/40"
                      style={{ backgroundColor: SEAT_HEX[seat % SEAT_HEX.length] }}
                    />
                    <span className="flex-1 truncate">{player?.name ?? s.userId}</span>
                    <span className="font-mono text-xs">
                      {s.score} {(t.strokes ?? '').toLowerCase()} · +{s.xp} XP
                    </span>
                  </li>
                );
              })}
            </ul>
            {context?.mode === 'local' && (
              <button
                type="button"
                className="mt-4 w-full rounded-xl bg-accent-primary px-4 py-2.5 font-black text-black"
                onClick={() => useJulfStore.getState().transport?.leaveRoom()}
              >
                {t.playAgain}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Carregando / erro */}
      {(loading || !snapshot) && snapshot?.phase !== 'lobby' && (
        <div
          role="status"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-surface-primary"
        >
          <img src="./icon.png" alt="JULF" className="h-24 w-24 rounded-3xl" />
          <div className="text-3xl font-black tracking-wide">JULF</div>
          <div className="text-sm text-txt-secondary">{t.loading}</div>
        </div>
      )}
      {error && snapshot && (
        <div
          role="alert"
          className="absolute bottom-3 left-3 z-20 max-w-xs rounded-lg bg-red-900/90 px-3 py-2 text-xs"
        >
          {errorText(t, error)}
        </div>
      )}
      {error && !snapshot && !loading && (
        <div
          role="alert"
          className="absolute inset-x-0 bottom-8 z-20 mx-auto flex w-fit flex-col items-center gap-2"
        >
          <div className="rounded-lg bg-red-900/90 px-4 py-2 text-sm">{errorText(t, error)}</div>
          <button
            type="button"
            className="rounded-lg bg-accent-primary px-4 py-1.5 text-sm font-bold text-black"
            onClick={() => void useJulfStore.getState().join()}
          >
            {t.joinRetry}
          </button>
        </div>
      )}
    </div>
  );
}
