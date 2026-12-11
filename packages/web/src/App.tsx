import { computeStandings, generateHole, JULF_MAX_PLAYERS } from '@julf/engine';
import { useEffect, useMemo, useState } from 'react';
import { StandaloneLobby } from './components/StandaloneLobby';
import { useJulfStore } from './stores/julfStore';
import { GameCanvas } from './three/GameCanvas';
import { normalizeRoomCode } from './transport/standaloneP2P';

type Locale = 'pt' | 'en';

const STRINGS: Record<Locale, Record<string, string>> = {
  pt: {
    loading: 'Carregando…',
    lobbyTitle: 'Sala do JULF',
    roomCode: 'Código da sala',
    copyCode: 'Copiar código',
    copyLink: 'Copiar link',
    copied: 'Copiado!',
    players: 'Jogadores',
    host: 'ANFITRIÃO',
    bot: 'BOT',
    addBot: '+ Adicionar bot',
    removeBot: 'Remover bot',
    startMatch: 'Começar partida',
    needPlayers: 'Adicione um bot ou convide um amigo (mín. 2)',
    waitingHost: 'Aguardando o anfitrião começar…',
    joinHint: 'Entre na sala e aguarde o anfitrião.',
    hole: 'Buraco',
    par: 'Par',
    yourTurn: 'Sua vez! Arraste para mirar e solte para bater.',
    waitTurn: 'Vez de',
    pull: 'Força',
    leave: 'Sair',
    minimize: 'Minimizar',
    finishMatch: 'Encerrar partida',
    finished: 'Partida encerrada',
    winner: 'Vencedor',
    strokes: 'Tacadas',
    closedNote: 'Ranking conta só buracos fechados',
    camOverview: 'Visão geral',
    camFollow: 'Seguir bola',
    camHint: 'Botão direito ou Q/E gira câmera · Scroll zoom · Tab visão geral',
    joinRetry: 'Entrar / tentar de novo',
    rejoin: 'Voltar à partida',
    playAgain: 'Voltar ao menu',
    playersCount: '2–6 jogadores',
    shotHoled: 'Embocou!',
    shotWater: 'Caiu na água (+1)',
    error_not_member: 'Você entrou como espectador. Use “Entrar” na sala.',
    error_voice: 'Entre no canal de voz para jogar.',
    error_full: 'Sala cheia (6 jogadores).',
    error_started: 'A partida já começou.',
    error_turn: 'Não é a sua vez.',
    error_already: 'Você já está na sala — recarregando o estado…',
    error_timeout: 'Não foi possível conectar à sala. Verifique o código.',
    error_generic: 'Algo deu errado. O estado foi recarregado.',
  },
  en: {
    loading: 'Loading…',
    lobbyTitle: 'JULF Room',
    roomCode: 'Room code',
    copyCode: 'Copy code',
    copyLink: 'Copy link',
    copied: 'Copied!',
    players: 'Players',
    host: 'HOST',
    bot: 'BOT',
    addBot: '+ Add bot',
    removeBot: 'Remove bot',
    startMatch: 'Start match',
    needPlayers: 'Add a bot or invite a friend (min. 2)',
    waitingHost: 'Waiting for the host to start…',
    joinHint: 'Join the room and wait for the host.',
    hole: 'Hole',
    par: 'Par',
    yourTurn: 'Your turn! Drag to aim, release to shoot.',
    waitTurn: 'Turn:',
    pull: 'Power',
    leave: 'Leave',
    minimize: 'Minimize',
    finishMatch: 'End match',
    finished: 'Match finished',
    winner: 'Winner',
    strokes: 'Strokes',
    closedNote: 'Ranking counts closed holes only',
    camOverview: 'Overview',
    camFollow: 'Follow ball',
    camHint: 'Right-drag or Q/E to orbit · Scroll to zoom · Tab overview',
    joinRetry: 'Join / try again',
    rejoin: 'Return to match',
    playAgain: 'Back to menu',
    playersCount: '2–6 players',
    shotHoled: 'In the hole!',
    shotWater: 'Water hazard (+1)',
    error_not_member: 'You joined as a spectator. Use “Join” on the room.',
    error_voice: 'Join the voice channel to play.',
    error_full: 'Room full (6 players).',
    error_started: 'The match already started.',
    error_turn: 'Not your turn.',
    error_already: 'You are already in the room — reloading state…',
    error_timeout: 'Could not connect to the room. Check the room code.',
    error_generic: 'Something went wrong. State was reloaded.',
  },
};

const SEAT_HEX = ['#ffffff', '#ff5e6c', '#4da3ff', '#ffd84d', '#b26bff', '#3ddc97'];

function errorText(t: Record<string, string>, code: string | null): string | null {
  if (!code) return null;
  if (code.includes('not_member')) return t.error_not_member ?? code;
  if (code.includes('voice')) return t.error_voice ?? code;
  if (code.includes('room_full')) return t.error_full ?? code;
  if (code.includes('already_started')) return t.error_started ?? code;
  if (code.includes('not_your_turn')) return t.error_turn ?? code;
  if (code.includes('already_member')) return t.error_already ?? code;
  if (code.includes('connect_timeout') || code.includes('timed out')) {
    return t.error_timeout ?? code;
  }
  return t.error_generic ?? code;
}

export function App() {
  const snapshot = useJulfStore((s) => s.snapshot);
  const context = useJulfStore((s) => s.context);
  const loading = useJulfStore((s) => s.loading);
  const standaloneMenu = useJulfStore((s) => s.standaloneMenu);
  const connecting = useJulfStore((s) => s.connecting);
  const disconnectNotice = useJulfStore((s) => s.disconnectNotice);
  const error = useJulfStore((s) => s.error);
  const pending = useJulfStore((s) => s.pending);
  const aimPower = useJulfStore((s) => s.aimPower);
  const cameraMode = useJulfStore((s) => s.cameraMode);
  const command = useJulfStore((s) => s.command);
  const toggleCameraMode = useJulfStore((s) => s.toggleCameraMode);

  const [locale, setLocale] = useState<Locale>('pt');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedKind, setCopiedKind] = useState<'code' | 'link' | null>(null);
  const [shotToast, setShotToast] = useState<string | null>(null);
  const t = STRINGS[locale];

  const initialRoomCode = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return normalizeRoomCode(new URLSearchParams(window.location.search).get('room') ?? '');
  }, []);

  const holeName = useMemo(() => {
    if (!snapshot?.holeSeed || snapshot.holeIndex <= 0) return null;
    return generateHole(snapshot.holeSeed, snapshot.holeIndex).hole.name ?? null;
  }, [snapshot?.holeSeed, snapshot?.holeIndex]);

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

  // Toast breve quando alguém emboca ou cai na água
  const lastShotId = snapshot?.lastShot?.id ?? null;
  const lastShotOutcome = snapshot?.lastShot?.outcome ?? null;
  const lastShotUserId = snapshot?.lastShot?.userId ?? null;
  useEffect(() => {
    if (!lastShotId || !lastShotOutcome) return;
    if (lastShotOutcome !== 'holed' && lastShotOutcome !== 'water') return;
    const shooterName =
      snapshot?.players.find((p) => p.userId === lastShotUserId)?.name ?? '';
    const label = (lastShotOutcome === 'holed' ? t.shotHoled : t.shotWater) ?? '';
    if (!label) return;
    setShotToast(shooterName ? `${shooterName}: ${label}` : label);
    const timer = window.setTimeout(() => setShotToast(null), 2600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastShotId]);

  if (standaloneMenu && !snapshot) {
    return (
      <StandaloneLobby
        locale={locale}
        onToggleLocale={() => setLocale(locale === 'pt' ? 'en' : 'pt')}
        initialRoomCode={initialRoomCode}
        disconnectNotice={disconnectNotice}
        connecting={connecting}
        error={errorText(t, error)}
        onCreateRoom={(name) => void useJulfStore.getState().createStandaloneRoom(name)}
        onJoinRoom={(name, code) => void useJulfStore.getState().joinStandaloneRoom(name, code)}
      />
    );
  }

  const me = context?.userId ?? null;
  const isHost = !!snapshot && me === snapshot.hostId;
  const myTurn = !!snapshot && snapshot.phase === 'playing' && snapshot.currentPlayerId === me;
  const currentPlayerName =
    snapshot?.players.find((p) => p.userId === snapshot.currentPlayerId)?.name ?? '';
  const activePlayers = snapshot ? snapshot.players.filter((p) => !p.left) : [];
  const canAddBot =
    isHost &&
    snapshot?.phase === 'lobby' &&
    (context?.capabilities.bots ?? false) &&
    activePlayers.length < JULF_MAX_PLAYERS;

  const standings =
    snapshot && snapshot.phase === 'finished' ? computeStandings(snapshot.players) : null;
  const winner = standings?.find((s) => s.place === 1);
  const winnerName = winner
    ? (snapshot?.players.find((p) => p.userId === winner.userId)?.name ?? winner.userId)
    : null;

  const copyText = (value: string, kind: 'code' | 'link') => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedKind(kind);
    window.setTimeout(() => setCopiedKind(null), 1800);
  };

  const roomLink = context?.roomCode
    ? `${window.location.origin}${window.location.pathname}?room=${context.roomCode}`
    : '';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-surface-primary text-txt-primary">
      {snapshot && snapshot.phase !== 'lobby' && <GameCanvas />}

      {/* Header */}
      <header className="pointer-events-none absolute left-0 right-0 top-0 z-30 flex flex-wrap items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex items-center gap-2">
          <img src="./icon.png" alt="JULF" className="h-9 w-9 shrink-0 rounded-lg shadow" />
          <div className="rounded-xl border border-white/10 bg-black/55 px-2.5 py-1.5 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="text-lg font-black leading-none tracking-wide">JULF</span>
              {context?.roomCode && (
                <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wider">
                  {context.roomCode}
                </span>
              )}
            </div>
            {snapshot && snapshot.phase !== 'lobby' && (
              <div className="mt-0.5 text-xs text-txt-secondary">
                {t.hole} {snapshot.holeIndex}
                {holeName ? ` · ${holeName}` : ''} · {t.par} {snapshot.par}
              </div>
            )}
          </div>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          {snapshot && snapshot.phase === 'playing' && (
            <button
              type="button"
              className="rounded-lg border border-white/15 bg-black/55 px-2.5 py-1.5 text-xs font-bold backdrop-blur-md transition hover:bg-black/75"
              onClick={toggleCameraMode}
            >
              {cameraMode === 'follow' ? `🗺 ${t.camOverview}` : `🎯 ${t.camFollow}`}
            </button>
          )}
          <button
            type="button"
            className="rounded-lg border border-white/15 bg-black/55 px-2.5 py-1.5 text-xs font-bold backdrop-blur-md transition hover:bg-black/75"
            onClick={() => setLocale(locale === 'pt' ? 'en' : 'pt')}
          >
            {locale === 'pt' ? 'EN' : 'PT'}
          </button>
          {context?.mode === 'veyvox' && (
            <button
              type="button"
              className="rounded-lg border border-white/15 bg-black/55 px-2.5 py-1.5 text-xs font-bold backdrop-blur-md transition hover:bg-black/75"
              onClick={() => useJulfStore.getState().transport?.minimize()}
            >
              {t.minimize}
            </button>
          )}
          <button
            type="button"
            className="rounded-lg border border-white/15 bg-black/55 px-2.5 py-1.5 text-xs font-bold backdrop-blur-md transition hover:bg-red-800/80"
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

      {/* Toast de evento de tacada */}
      {shotToast && snapshot?.phase === 'playing' && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-30 -translate-x-1/2 rounded-full bg-black/75 px-4 py-1.5 text-sm font-black text-accent-primary shadow-xl backdrop-blur-md">
          {shotToast}
        </div>
      )}

      {/* Placar lateral durante a partida (sempre contido na tela) */}
      {snapshot && snapshot.phase === 'playing' && (
        <aside className="absolute right-3 top-16 z-10 w-48 max-w-[calc(100vw-1.5rem)] rounded-xl border border-white/10 bg-black/60 p-2.5 shadow-xl backdrop-blur-md">
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-txt-secondary">
            {t.players}
          </div>
          <ul className="space-y-1">
            {snapshot.players.map((p, seat) => (
              <li
                key={p.userId}
                className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs ${
                  snapshot.currentPlayerId === p.userId
                    ? 'bg-white/20 font-bold'
                    : 'bg-white/5'
                } ${p.left ? 'opacity-40' : ''}`}
              >
                <span
                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/40"
                  style={{ backgroundColor: SEAT_HEX[seat % SEAT_HEX.length] }}
                />
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                {p.isBot && (
                  <span className="rounded bg-white/15 px-1 text-[9px] font-bold">BOT</span>
                )}
                <span className="text-[11px] text-txt-secondary">
                  {p.holedHole ? '✓' : p.pickedUpHole ? '⛳' : ''}
                </span>
                <span className="font-mono text-[11px]">
                  {p.strokes}({p.holeStrokes})
                </span>
              </li>
            ))}
          </ul>
          {isHost && (
            <button
              type="button"
              disabled={pending}
              className="mt-2.5 w-full rounded-lg bg-red-600/85 px-2 py-1.5 text-xs font-bold text-white transition hover:bg-red-600 disabled:opacity-50"
              onClick={() => void command({ type: 'finishMatch' })}
            >
              {t.finishMatch}
            </button>
          )}
        </aside>
      )}

      {/* Rodapé: vez + força + dica de câmera */}
      {snapshot && snapshot.phase === 'playing' && (
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-10 flex flex-col items-center gap-1.5">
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

          {aimPower !== null && (
            <div className="w-60 max-w-full rounded-xl bg-black/60 px-3 py-2 backdrop-blur-md">
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold uppercase">
                <span>{t.pull}</span>
                <span className="font-mono">{Math.round(aimPower * 100)}%</span>
              </div>
              <div
                className="h-3 overflow-hidden rounded-full bg-white/15"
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

          <div
            className={`rounded-full px-4 py-1.5 text-center text-xs font-bold shadow-lg backdrop-blur-md sm:text-sm ${
              myTurn ? 'bg-accent-primary text-black' : 'bg-black/65 text-white'
            }`}
          >
            {myTurn ? t.yourTurn : `${t.waitTurn} ${currentPlayerName}…`}
            {snapshot.turnDeadlineAt && (
              <span
                className={
                  snapshot.turnDeadlineAt - nowMs < 10_000
                    ? myTurn
                      ? ' text-red-900'
                      : ' text-red-400'
                    : ''
                }
              >
                {' '}
                {Math.floor(Math.max(0, snapshot.turnDeadlineAt - nowMs) / 1000 / 60)}:
                {String(
                  Math.floor((Math.max(0, snapshot.turnDeadlineAt - nowMs) / 1000) % 60),
                ).padStart(2, '0')}
              </span>
            )}
          </div>

          <div className="hidden rounded-full bg-black/45 px-3 py-0.5 text-[11px] text-white/75 backdrop-blur-sm sm:block">
            {t.camHint}
          </div>
        </div>
      )}

      {/* Lobby da sala */}
      {snapshot && snapshot.phase === 'lobby' && (
        <main className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto bg-gradient-to-b from-[#0b1f2e] via-[#102d3b] to-[#0a1b1f] p-4 pt-16">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-black/50 p-5 shadow-2xl backdrop-blur-md">
            <img src="./cover.png" alt="JULF" className="mb-3 w-full rounded-2xl shadow" />

            <div className="flex items-center justify-between gap-2">
              <div>
                <h1 className="text-2xl font-black">{t.lobbyTitle}</h1>
                <p className="text-xs text-txt-secondary">
                  {activePlayers.length}/{JULF_MAX_PLAYERS} · {t.playersCount}
                </p>
              </div>
              {context?.roomCode && (
                <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-right">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-txt-secondary">
                    {t.roomCode}
                  </div>
                  <div className="font-mono text-lg font-black tracking-widest text-accent-primary">
                    {context.roomCode}
                  </div>
                </div>
              )}
            </div>

            {context?.roomCode && (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  className="flex-1 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold transition hover:bg-white/20"
                  onClick={() => copyText(context.roomCode!, 'code')}
                >
                  {copiedKind === 'code' ? t.copied : t.copyCode}
                </button>
                <button
                  type="button"
                  className="flex-1 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold transition hover:bg-white/20"
                  onClick={() => copyText(roomLink, 'link')}
                >
                  {copiedKind === 'link' ? t.copied : t.copyLink}
                </button>
              </div>
            )}

            <ul className="mt-3 space-y-1.5">
              {snapshot.players.map((p, seat) => (
                <li
                  key={p.userId}
                  className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm"
                >
                  <span
                    className="inline-block h-3 w-3 shrink-0 rounded-full border border-black/40"
                    style={{ backgroundColor: SEAT_HEX[seat % SEAT_HEX.length] }}
                  />
                  <span className="flex-1 truncate font-medium">{p.name}</span>
                  {p.userId === snapshot.hostId && (
                    <span className="rounded bg-accent-primary px-1.5 py-0.5 text-[10px] font-black text-black">
                      {t.host}
                    </span>
                  )}
                  {p.isBot && (
                    <>
                      <span className="rounded bg-sky-400/25 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                        {t.bot}
                      </span>
                      {isHost && (
                        <button
                          type="button"
                          disabled={pending}
                          aria-label={t.removeBot}
                          className="rounded-md bg-white/10 px-1.5 py-0.5 text-xs font-bold text-red-300 hover:bg-red-500/30 disabled:opacity-40"
                          onClick={() => void command({ type: 'removeBot', botId: p.userId })}
                        >
                          ×
                        </button>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>

            {canAddBot && (
              <button
                type="button"
                disabled={pending}
                className="mt-3 w-full rounded-xl border border-dashed border-white/25 bg-white/5 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/15 disabled:opacity-40"
                onClick={() => void command({ type: 'addBot' })}
              >
                {t.addBot} ({activePlayers.length}/{JULF_MAX_PLAYERS})
              </button>
            )}

            {isHost ? (
              <button
                type="button"
                disabled={pending || activePlayers.length < 2}
                className="mt-4 w-full rounded-xl bg-accent-primary px-4 py-3 text-sm font-black text-black shadow-lg transition hover:brightness-110 disabled:opacity-50"
                onClick={() => void command({ type: 'start' })}
              >
                {activePlayers.length < 2 ? t.needPlayers : t.startMatch}
              </button>
            ) : (
              <p className="mt-4 text-center text-sm text-txt-secondary">
                {t.waitingHost} {t.joinHint}
              </p>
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
            className="w-full max-w-md rounded-3xl border border-white/10 bg-black/75 p-6 shadow-2xl backdrop-blur-md"
          >
            <h2 className="text-center text-2xl font-black">{t.finished}</h2>
            {winnerName && (
              <p className="mt-1 text-center text-accent-primary">
                {t.winner}: <strong>{winnerName}</strong>
              </p>
            )}
            <p className="mt-1 text-center text-xs text-txt-tertiary">{t.closedNote}</p>
            <ul className="mt-3 space-y-1.5">
              {standings.map((s) => {
                const player = snapshot.players.find((p) => p.userId === s.userId);
                const seat = snapshot.players.findIndex((p) => p.userId === s.userId);
                return (
                  <li
                    key={s.userId}
                    className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2"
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
            {(context?.mode === 'local' || context?.mode === 'standalone') && (
              <button
                type="button"
                className="mt-4 w-full rounded-xl bg-accent-primary px-4 py-3 font-black text-black"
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
          className="absolute bottom-3 left-3 z-20 max-w-xs rounded-xl bg-red-900/90 px-3 py-2 text-xs shadow-lg"
        >
          {errorText(t, error)}
        </div>
      )}
      {error && !snapshot && !loading && (
        <div
          role="alert"
          className="absolute inset-x-0 bottom-8 z-20 mx-auto flex w-fit flex-col items-center gap-2"
        >
          <div className="rounded-xl bg-red-900/90 px-4 py-2 text-sm">{errorText(t, error)}</div>
          <button
            type="button"
            className="rounded-xl bg-accent-primary px-4 py-1.5 text-sm font-bold text-black"
            onClick={() => void useJulfStore.getState().join()}
          >
            {t.joinRetry}
          </button>
        </div>
      )}
    </div>
  );
}
