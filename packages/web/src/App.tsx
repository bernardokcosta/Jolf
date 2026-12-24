import { computeStandings, COURSES_100, generateHole, HOLES_PER_MATCH, JOLF_MAX_PLAYERS, MIN_STROKE_LIMIT, PICKUP_STROKE_PENALTY } from '@jolf/engine';
import { useEffect, useMemo, useState } from 'react';
import {
  CompactIconButton,
  CompactMenu,
  ScoreStrip,
  SEAT_HEX,
  SpinButton,
  type MenuItem,
} from './components/Hud';
import {
  IconCheck,
  IconCrosshair,
  IconEye,
  IconMap,
  IconPalette,
  IconSettings,
  IconTrophy,
  IconX,
  RankBadge,
} from './components/Icons';
import { RankingModal } from './components/RankingModal';
import { SettingsModal } from './components/SettingsModal';
import { SkinModal } from './components/SkinModal';
import { StandaloneLobby } from './components/StandaloneLobby';
import { useCompactLayout, useTouchInput } from './hooks/useScreen';
import { useWakeLock } from './hooks/useWakeLock';
import { getLanguageDirection, normalizeLanguage } from './i18n/languages';
import { getTranslations, type TranslationStrings } from './i18n/translations';
import { playSfx, syncBackgroundMusic, unlockSfx, useJolfPreferences } from './stores/jolfPreferences';
import { useJolfStore } from './stores/jolfStore';
import { preloadCourseTextures } from './three/buildCourse';
import { GameCanvas } from './three/GameCanvas';
import { normalizeRoomCode } from './transport/standaloneP2P';

function PlayerAvatar({
  avatarUrl,
  seat,
  size = 'sm',
}: {
  avatarUrl?: string | null;
  seat: number;
  size?: 'sm' | 'md';
}) {
  const ringColor = SEAT_HEX[Math.max(0, seat) % SEAT_HEX.length]!;
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt=""
        className={`${size === 'md' ? 'h-6 w-6' : 'h-5 w-5'} shrink-0 rounded-full object-cover shadow-sm`}
        style={{ boxShadow: `0 0 0 2px ${ringColor}` }}
      />
    );
  }
  return (
    <span
      className={`inline-block ${size === 'md' ? 'h-3.5 w-3.5' : 'h-3 w-3'} shrink-0 rounded-full border border-black/40 shadow-sm`}
      style={{ backgroundColor: ringColor }}
    />
  );
}

function PowerMeter({ label, cancelLabel }: { label: string; cancelLabel: string }) {
  const aimPower = useJolfStore((s) => s.aimPower);
  if (aimPower === null) return null;
  const pct = Math.round(aimPower * 100);
  return (
    <div className="glass-strong w-64 max-w-full rounded-2xl px-3.5 py-2.5 shadow-xl short:flex short:items-center short:gap-2 short:py-1.5">
      <div className="mb-1.5 flex items-center justify-between gap-2 whitespace-nowrap text-[0.6875rem] font-bold uppercase tracking-wider short:mb-0">
        <span>{pct === 0 ? cancelLabel : label}</span>
        <span className="font-mono text-accent-primary">{pct}%</span>
      </div>
      <div
        className="h-3 overflow-hidden rounded-full bg-white/15 short:h-2 short:min-w-0 short:flex-1"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={label}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-yellow-300 to-rose-500 transition-[width] duration-75"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function TurnTimer({
  deadlineAt,
  clockOffsetMs,
  myTurn,
}: {
  deadlineAt: number;
  clockOffsetMs: number;
  myTurn: boolean;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  const remainingMs = Math.max(0, deadlineAt - (nowMs + clockOffsetMs));
  return (
    <span
      className={`ml-2 font-mono ${
        remainingMs < 10_000
          ? myTurn
            ? 'text-red-900'
            : 'text-rose-400'
          : 'opacity-80'
      }`}
    >
      {Math.floor(remainingMs / 1000 / 60)}:
      {String(Math.floor((remainingMs / 1000) % 60)).padStart(2, '0')}
    </span>
  );
}

function errorText(t: TranslationStrings, code: string | null): string | null {
  if (!code) return null;
  if (code.includes('not_member')) return t.error_not_member;
  if (code.includes('voice')) return t.error_voice;
  if (code.includes('room_full')) return t.error_full;
  if (code.includes('already_started')) return t.error_started;
  if (code.includes('not_your_turn')) return t.error_turn;
  if (code.includes('already_member')) return t.error_already;
  if (code.includes('connect_timeout') || code.includes('timed out')) return t.error_timeout;
  return t.error_generic;
}

export function App() {
  const rawSnapshot = useJolfStore((s) => s.snapshot);
  const displaySnapshot = useJolfStore((s) => s.displaySnapshot);
  const snapshot = displaySnapshot ?? rawSnapshot;
  const animatingShot = useJolfStore((s) => s.animatingShot);
  const revealedShot = useJolfStore((s) => s.revealedShot);
  const clearRevealedShot = useJolfStore((s) => s.clearRevealedShot);
  const context = useJolfStore((s) => s.context);
  const loading = useJolfStore((s) => s.loading);
  const standaloneMenu = useJolfStore((s) => s.standaloneMenu);
  const connecting = useJolfStore((s) => s.connecting);
  const disconnectNotice = useJolfStore((s) => s.disconnectNotice);
  const error = useJolfStore((s) => s.error);
  const pending = useJolfStore((s) => s.pending);
  const cameraMode = useJolfStore((s) => s.cameraMode);
  const command = useJolfStore((s) => s.command);
  const toggleCameraMode = useJolfStore((s) => s.toggleCameraMode);

  const languagePref = useJolfPreferences((s) => s.language);
  const musicEnabled = useJolfPreferences((s) => s.musicEnabled);
  const musicVolume = useJolfPreferences((s) => s.musicVolume);
  const ballSkin = useJolfPreferences((s) => s.ballSkin);

  const isVeyvox = context?.mode === 'veyvox';
  const effectiveLang = useMemo(() => {
    if (languagePref !== 'auto') return languagePref;
    if (context?.locale) return normalizeLanguage(context.locale);
    return normalizeLanguage(typeof navigator !== 'undefined' ? navigator.language : 'pt-BR');
  }, [languagePref, context?.locale]);
  const t = useMemo(() => getTranslations(effectiveLang), [effectiveLang]);
  const dir = useMemo(() => getLanguageDirection(effectiveLang), [effectiveLang]);

  const compact = useCompactLayout();
  const touch = useTouchInput();
  const matchRunning = rawSnapshot?.phase === 'playing';
  // O iframe do Veyvox não tem permissão para isto; lá quem segura a tela é o host.
  useWakeLock(matchRunning && !isVeyvox);
  const transport = useJolfStore((s) => s.transport);
  const hostReady = context !== null;
  useEffect(() => {
    if (hostReady) transport?.setPresentation?.(matchRunning);
  }, [transport, hostReady, matchRunning]);

  const immersive = context?.immersive ?? false;
  useEffect(() => {
    document.documentElement.classList.toggle('immersive', immersive);
  }, [immersive]);

  // Quem minimizou o jogo ou foi ao chat perderia a vez sem perceber.
  const serverSaysMyTurn = matchRunning && rawSnapshot.currentPlayerId === context?.userId;
  useEffect(() => {
    const host = useJolfStore.getState().context;
    if (serverSaysMyTurn && host && !(host.visible && host.focused)) playSfx('turn', host.audio);
  }, [serverSaysMyTurn]);

  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [copiedKind, setCopiedKind] = useState<'code' | 'link' | null>(null);
  const [shotToast, setShotToast] = useState<{ text: string; warning: boolean } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [skinsOpen, setSkinsOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);

  const previewCourseId = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('preview');
    if (!raw) return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 1 && n <= COURSES_100.length ? n : null;
  }, []);

  const initialRoomCode = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return normalizeRoomCode(new URLSearchParams(window.location.search).get('room') ?? '');
  }, []);

  const holeName = useMemo(() => {
    if (!snapshot?.holeSeed || snapshot.holeIndex <= 0) return null;
    return generateHole(snapshot.holeSeed, snapshot.holeIndex).hole.name ?? null;
  }, [snapshot?.holeSeed, snapshot?.holeIndex]);

  // Compensa diferença de relógio (clock skew) entre o PC do jogador e o servidor Veyvox!
  useEffect(() => {
    if (rawSnapshot?.serverNow !== undefined) {
      setClockOffsetMs(rawSnapshot.serverNow - Date.now());
    }
  }, [rawSnapshot?.revision, rawSnapshot?.serverNow]);

  useEffect(() => {
    document.documentElement.lang = effectiveLang;
    document.documentElement.dir = dir;
  }, [effectiveLang, dir]);

  useEffect(() => {
    void useJolfStore.getState().init();
    preloadCourseTextures();
  }, []);

  // Sincroniza música de fundo com preferências + primeira interação do usuário
  useEffect(() => {
    const deafened = context?.audio.deafened ?? false;
    syncBackgroundMusic({ enabled: musicEnabled, volume: musicVolume, deafened });
    const resume = () =>
      syncBackgroundMusic({ enabled: musicEnabled, volume: musicVolume, deafened });
    window.addEventListener('pointerdown', resume, { passive: true });
    // No toque, o navegador só libera áudio quando o dedo sai da tela.
    window.addEventListener('pointerup', resume, { passive: true });
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('keydown', resume, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', resume);
      window.removeEventListener('pointerup', resume);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('keydown', resume);
    };
  }, [musicEnabled, musicVolume, context?.audio.deafened]);

  useEffect(() => {
    window.addEventListener('pointerup', unlockSfx, { once: true, passive: true });
    return () => window.removeEventListener('pointerup', unlockSfx);
  }, []);

  // Toast breve quando alguém emboca ou cai na água — só após a bola chegar lá no 3D!
  const currentHoleIndex = snapshot?.holeIndex ?? 0;
  useEffect(() => {
    if (!revealedShot) {
      setShotToast(null);
      return;
    }
    const label = {
      holed: t.shotHoled,
      water: t.shotWater,
      strokeLimit: t.noticeStrokeLimit,
      timeout: t.noticeTimeout,
      timeoutLimit: t.noticeTimeoutLimit,
    }[revealedShot.outcome].replace('{n}', String(revealedShot.strokeLimit ?? ''));
    setShotToast({
      text: revealedShot.playerName ? `${revealedShot.playerName} · ${label}` : label,
      warning: revealedShot.outcome !== 'holed' && revealedShot.outcome !== 'water',
    });
    const timer = window.setTimeout(() => {
      setShotToast(null);
      clearRevealedShot();
    }, 2600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealedShot]);

  useEffect(() => {
    setShotToast(null);
    clearRevealedShot();
  }, [currentHoleIndex, clearRevealedShot]);

  // Sincroniza skin salva do jogador com a sala assim que entra ou hidrata do Veyvox.
  const myServerSkin = rawSnapshot?.players.find((p) => p.userId === context?.userId)?.skin ?? 'classic';
  const myInRoom = !!rawSnapshot?.players.some((p) => p.userId === context?.userId && !p.left);
  useEffect(() => {
    if (!myInRoom || !ballSkin || myServerSkin === ballSkin) return;
    void command({ type: 'setSkin', skin: ballSkin });
  }, [myInRoom, ballSkin, myServerSkin, command]);

  // Modo de pré-visualização rápida de fase (?preview=1..100) para inspeção visual.
  if (previewCourseId) {
    const bp = COURSES_100[previewCourseId - 1]!;
    return (
      <div className="relative h-full w-full overflow-hidden bg-surface-primary text-txt-primary">
        <GameCanvas previewCourseId={previewCourseId} />
        <div className="glass-strong pointer-events-none absolute left-4 top-4 z-30 rounded-2xl px-4 py-2 text-sm font-black shadow-xl">
          #{bp.id} · {bp.name}{' '}
          <span className="ml-1 rounded bg-white/15 px-1.5 py-0.5 text-xs font-semibold text-accent-primary">
            Par {bp.par} · {bp.theme}
          </span>
        </div>
      </div>
    );
  }

  if (standaloneMenu && !snapshot) {
    return (
      <>
        <StandaloneLobby
          initialRoomCode={initialRoomCode}
          disconnectNotice={disconnectNotice}
          connecting={connecting}
          error={errorText(t, error)}
          onCreateRoom={(name) => void useJolfStore.getState().createStandaloneRoom(name)}
          onJoinRoom={(name, code) => void useJolfStore.getState().joinStandaloneRoom(name, code)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenSkins={() => setSkinsOpen(true)}
        />
        {settingsOpen && (
          <SettingsModal t={t} isVeyvox={false} onClose={() => setSettingsOpen(false)} />
        )}
        {skinsOpen && <SkinModal t={t} onClose={() => setSkinsOpen(false)} />}
      </>
    );
  }

  const me = context?.userId ?? null;
  const isHost = !!snapshot && me === snapshot.hostId;
  const myTurn = !animatingShot && !!snapshot && snapshot.phase === 'playing' && snapshot.currentPlayerId === me;
  const pickedUpNow =
    revealedShot?.outcome === 'strokeLimit' || revealedShot?.outcome === 'timeoutLimit'
      ? revealedShot
      : null;
  const myHoleStrokes = snapshot?.players.find((p) => p.userId === me)?.holeStrokes ?? null;
  const strokeLimit = snapshot?.strokeLimit ?? MIN_STROKE_LIMIT;
  /** Tacadas que ainda restam, contando a de agora. */
  const strokesLeft = strokeLimit - (myHoleStrokes ?? 0);
  const currentPlayerName =
    snapshot?.players.find((p) => p.userId === snapshot.currentPlayerId)?.name ?? '';
  const activePlayers = snapshot ? snapshot.players.filter((p) => !p.left) : [];
  const totalHoles = snapshot?.totalHoles ?? HOLES_PER_MATCH;
  const canAddBot =
    isHost &&
    snapshot?.phase === 'lobby' &&
    activePlayers.length < JOLF_MAX_PLAYERS;
  const canViewRanking = !!context?.capabilities.ranking && !!useJolfStore.getState().transport?.readRanking;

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

  const leaveRoom = () => {
    if (!myInRoom) {
      useJolfStore.getState().transport?.leaveRoom();
      return;
    }
    void command({ type: 'leave' }).finally(() => {
      useJolfStore.getState().transport?.leaveRoom();
    });
  };
  const minimize = () => useJolfStore.getState().transport?.minimize();
  const finishMatch = () => void command({ type: 'finishMatch' });
  const inMatch = !!snapshot && snapshot.phase !== 'lobby';
  const playing = snapshot?.phase === 'playing';

  const menuItems: MenuItem[] = [
    {
      key: 'skins',
      label: t.skins,
      icon: <IconPalette className="h-5 w-5 text-accent-primary" />,
      onSelect: () => setSkinsOpen(true),
    },
    ...(canViewRanking
      ? [
          {
            key: 'ranking',
            label: t.ranking,
            icon: <IconTrophy className="h-5 w-5 text-amber-300" />,
            onSelect: () => setRankingOpen(true),
          },
        ]
      : []),
    {
      key: 'settings',
      label: t.settings,
      icon: <IconSettings className="h-5 w-5" />,
      onSelect: () => setSettingsOpen(true),
    },
    ...(isVeyvox ? [{ key: 'minimize', label: t.minimize, onSelect: minimize }] : []),
    ...(isHost && playing
      ? [
          {
            key: 'finish',
            label: t.finishMatch,
            danger: true,
            disabled: pending,
            onSelect: finishMatch,
          },
        ]
      : []),
    {
      key: 'leave',
      label: t.leave,
      icon: <IconX className="h-5 w-5" />,
      danger: true,
      onSelect: leaveRoom,
    },
  ];

  type Player = NonNullable<typeof snapshot>['players'][number];
  // Durante a pausa do aviso a tela ainda é a do buraco que fechou:
  // mostra já o placar com a punição.
  const holeStrokesOf = (p: Player) =>
    pickedUpNow?.userId === p.userId && !p.pickedUpHole
      ? (pickedUpNow.strokeLimit ?? strokeLimit) + PICKUP_STROKE_PENALTY
      : p.holeStrokes;
  const totalStrokesOf = (p: Player) => p.strokes + holeStrokesOf(p) - p.holeStrokes;

  const scoreList = snapshot && (
    <ul className="space-y-1.5">
      {snapshot.players.map((p, seat) => {
        const active = snapshot.currentPlayerId === p.userId;
        const closing = holeStrokesOf(p);
        return (
          <li
            key={p.userId}
            className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs transition ${
              active
                ? 'border border-accent-primary/55 bg-accent-primary/20 font-bold text-white'
                : 'bg-white/5 text-white/90'
            } ${p.left ? 'opacity-40' : ''}`}
          >
            <PlayerAvatar avatarUrl={p.avatarUrl} seat={seat} size="sm" />
            <span className="min-w-0 flex-1 truncate">{p.name}</span>
            {p.isBot && (
              <span className="rounded bg-sky-400/20 px-1 py-0.2 text-[0.5625rem] font-bold text-sky-200">
                {t.bot}
              </span>
            )}
            <span className="text-[0.6875rem]">
              {p.holedHole ? '✓' : p.pickedUpHole || closing !== p.holeStrokes ? '⛳' : ''}
            </span>
            <span className="font-mono text-[0.6875rem] font-semibold">
              {totalStrokesOf(p)}
              <span className="text-white/55">({closing})</span>
            </span>
          </li>
        );
      })}
    </ul>
  );

  const CameraIcon = cameraMode === 'follow' ? IconMap : IconCrosshair;
  const cameraLabel = cameraMode === 'follow' ? t.camOverview : t.camFollow;

  const strokeCounter = myTurn && myHoleStrokes !== null && (
    <div
      className={`rounded-full px-3.5 py-1 text-xs font-black shadow-lg ${
        strokesLeft <= 1
          ? 'bg-rose-600 text-white'
          : strokesLeft === 2
            ? 'bg-amber-400 text-black'
            : 'glass text-white'
      }`}
    >
      {t.strokeCount} {myHoleStrokes + 1}/{strokeLimit}
    </div>
  );

  const rejoinButton = !myInRoom && (
    <button
      type="button"
      className="pointer-events-auto rounded-full bg-accent-primary px-5 py-2 text-sm font-black text-black shadow-lg coarse:min-h-[44px]"
      onClick={() => void useJolfStore.getState().join()}
    >
      {t.rejoin}
    </button>
  );

  const turnPill = snapshot && (
    <div
      className={`rounded-full px-5 py-2 text-center text-xs font-bold shadow-xl sm:text-sm ${
        myTurn ? 'bg-accent-primary text-black shadow-accent-primary/30' : 'glass text-white'
      }`}
    >
      {myTurn ? (
        t.yourTurn
      ) : !myInRoom ? (
        <span className="inline-flex items-center gap-1.5">
          <IconEye className="h-3.5 w-3.5 text-accent-primary" />
          <span>
            {t.waitTurn} {currentPlayerName}…
          </span>
        </span>
      ) : (
        `${t.waitTurn} ${currentPlayerName}…`
      )}
      {!animatingShot && snapshot.turnDeadlineAt && (
        <TurnTimer
          deadlineAt={snapshot.turnDeadlineAt}
          clockOffsetMs={clockOffsetMs}
          myTurn={myTurn}
        />
      )}
    </div>
  );

  return (
    <div
      lang={effectiveLang}
      dir={dir}
      className="relative h-full w-full overflow-hidden bg-surface-primary text-txt-primary"
    >
      {snapshot && snapshot.phase !== 'lobby' && <GameCanvas />}

      {/* Tela pequena: buraco, placar em uma linha, câmera e menu */}
      {compact && (
        <header className="hud-top pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-wrap items-center justify-between gap-2">
          <div className="hud-title glass flex h-11 min-w-0 items-center gap-2 rounded-xl px-2.5 shadow">
            <img src="./icon.png" alt="JOLF" className="h-7 w-7 shrink-0 rounded-lg" />
            {inMatch ? (
              <div className="min-w-0 leading-tight">
                <div className="truncate text-xs font-black">
                  {t.hole} {snapshot.holeIndex}/{totalHoles}
                  {!immersive && ` · ${t.par} ${snapshot.par}`}
                </div>
                {immersive && (
                  <div className="truncate text-[0.6875rem] text-txt-secondary">
                    {t.par} {snapshot.par}
                  </div>
                )}
                {holeName && !immersive && (
                  <div className="max-w-[9.5rem] truncate text-[0.6875rem] text-txt-secondary">
                    {holeName}
                  </div>
                )}
              </div>
            ) : (
              <span className="text-base font-black tracking-wide">JOLF</span>
            )}
          </div>
          {playing && (
            <ScoreStrip snapshot={snapshot} label={t.players} strokesOf={totalStrokesOf}>
              {scoreList}
            </ScoreStrip>
          )}
          <div className="pointer-events-auto flex items-center gap-2">
            {playing && (
              <CompactIconButton label={cameraLabel} onClick={toggleCameraMode}>
                <CameraIcon className="h-5 w-5" />
              </CompactIconButton>
            )}
            <CompactMenu label={t.menu} items={menuItems} />
          </div>
        </header>
      )}

      {/* Header (estilo glass do Juno) */}
      {!compact && (
        <header className="hud-top pointer-events-none absolute left-0 right-0 top-0 z-30 flex flex-wrap items-start justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2.5">
            <div className="glass flex items-center gap-2.5 rounded-2xl px-3 py-2 shadow-lg">
              <img src="./icon.png" alt="JOLF" className="h-9 w-9 shrink-0 rounded-xl shadow" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-black leading-none tracking-wide">JOLF</span>
                  {context?.roomCode && (
                    <span className="rounded-md bg-white/12 px-1.5 py-0.5 font-mono text-[0.6875rem] font-bold tracking-widest text-accent-primary">
                      {context.roomCode}
                    </span>
                  )}
                </div>
                {snapshot && snapshot.phase !== 'lobby' && (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.6875rem] text-txt-secondary">
                    <span className="font-bold text-white">
                      {t.hole} {snapshot.holeIndex}/{totalHoles}
                    </span>
                    {holeName && <span className="max-w-[8.75rem] truncate opacity-90">· {holeName}</span>}
                    <span className="rounded bg-white/10 px-1.5 py-0.2 font-semibold">
                      {t.par} {snapshot.par}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Indicador visual dos 6 buracos */}
            {snapshot && snapshot.phase === 'playing' && (
              <div className="glass hidden items-center gap-1 rounded-2xl px-2.5 py-2 shadow-lg lg:flex">
                {Array.from({ length: totalHoles }, (_, i) => {
                  const n = i + 1;
                  const done = n < snapshot.holeIndex;
                  const cur = n === snapshot.holeIndex;
                  return (
                    <span
                      key={n}
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-[0.6875rem] font-black transition ${
                        cur
                          ? 'bg-accent-primary text-black shadow shadow-accent-primary/40'
                          : done
                            ? 'bg-accent-primary/25 text-accent-primary'
                            : 'bg-white/10 text-white/45'
                      }`}
                    >
                      {done ? <IconCheck className="h-3.5 w-3.5" /> : n}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Barra de controles superior direita */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
            {snapshot && snapshot.phase === 'playing' && (
              <button
                type="button"
                className="glass inline-flex items-center gap-1.5 rounded-xl px-3 py-2 coarse:min-h-[44px] text-xs font-bold shadow transition hover:bg-white/15"
                onClick={toggleCameraMode}
              >
                <CameraIcon className="h-3.5 w-3.5" />
                <span>{cameraLabel}</span>
              </button>
            )}
            {canViewRanking && (
              <button
                type="button"
                aria-label={t.ranking}
                title={t.ranking}
                className="glass inline-flex h-8 w-8 items-center coarse:h-11 coarse:w-11 justify-center rounded-xl text-amber-300 shadow transition hover:bg-white/15"
                onClick={() => setRankingOpen(true)}
              >
                <IconTrophy className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              aria-label={t.skins}
              title={t.skins}
              className="glass inline-flex h-8 w-8 items-center coarse:h-11 coarse:w-11 justify-center rounded-xl text-accent-primary shadow transition hover:bg-white/15"
              onClick={() => setSkinsOpen(true)}
            >
              <IconPalette className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label={t.settings}
              title={t.settings}
              className="glass inline-flex h-8 w-8 items-center coarse:h-11 coarse:w-11 justify-center rounded-xl text-white/90 shadow transition hover:bg-white/15"
              onClick={() => setSettingsOpen(true)}
            >
              <IconSettings className="h-4 w-4" />
            </button>
            {isVeyvox && (
              <button
                type="button"
                className="glass rounded-xl px-3 py-2 coarse:min-h-[44px] text-xs font-bold shadow transition hover:bg-white/15"
                onClick={minimize}
              >
                {t.minimize}
              </button>
            )}
            <button
              type="button"
              className="glass rounded-xl px-3 py-2 coarse:min-h-[44px] text-xs font-bold shadow transition hover:bg-rose-600/80"
              onClick={leaveRoom}
            >
              {t.leave}
            </button>
          </div>
        </header>
      )}

      {/* Toast de evento de tacada */}
      {shotToast && snapshot?.phase === 'playing' && (
        <div
          role="status"
          className={`glass-strong pointer-events-none absolute left-1/2 z-20 w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 rounded-3xl px-5 py-2 text-center text-sm font-black shadow-2xl ${
            compact ? 'compact-below-header' : 'top-20'
          } ${
            shotToast.warning ? 'text-amber-300' : 'text-accent-primary'
          }`}
        >
          {shotToast.text}
        </div>
      )}

      {/* Placar lateral durante a partida */}
      {!compact && playing && (
        <aside className="glass pointer-events-none absolute right-3 top-20 z-10 w-52 rounded-2xl p-3 shadow-2xl 2xl:w-60">
          <div className="mb-2 flex items-center justify-between text-[0.6875rem] font-bold uppercase tracking-wider text-txt-secondary">
            <span>{t.players}</span>
            <span className="font-mono text-[0.625rem] opacity-80">
              {snapshot.holeIndex}/{totalHoles}
            </span>
          </div>
          {scoreList}
          {isHost && (
            <button
              type="button"
              disabled={pending}
              className="pointer-events-auto mt-3 w-full rounded-xl bg-rose-600/80 px-2.5 py-1.5 coarse:min-h-[44px] text-xs font-bold text-white transition hover:bg-rose-600 disabled:opacity-50"
              onClick={finishMatch}
            >
              {t.finishMatch}
            </button>
          )}
        </aside>
      )}

      {/* No toque a mão cobre a parte de baixo: a força aparece em cima */}
      {playing && touch && (
        <div
          className={`pointer-events-none absolute inset-x-3 z-20 flex justify-center ${
            compact ? 'compact-below-header' : 'top-20'
          }`}
        >
          <PowerMeter label={t.pull} cancelLabel={t.aimCancel} />
        </div>
      )}

      {/* Rodapé: vez + tacada + câmera (e força no mouse) */}
      {playing &&
        (touch ? (
          <div className="hud-bottom pointer-events-none absolute inset-x-0 bottom-0 z-10">
            <div dir="ltr" className="flex flex-wrap items-end justify-between gap-2">
              <SpinButton side="left" label={t.rotateLeft} />
              <div
                dir={dir}
                className="flex min-w-0 flex-1 flex-wrap items-end justify-center gap-2 portrait:contents"
              >
                <div className="flex flex-col items-center gap-2 self-center portrait:flex-1 landscape:order-last landscape:self-start landscape:pt-1.5">
                  {rejoinButton}
                  {strokeCounter}
                </div>
                <div className="flex flex-col items-center gap-1.5 portrait:order-last portrait:w-full">
                  {turnPill}
                  {myTurn && snapshot.holeIndex === 1 && cameraMode === 'follow' && (
                    <div className="glass rounded-full px-3.5 py-1 text-center text-[0.6875rem] text-white/80">
                      {t.camHintTouch}
                    </div>
                  )}
                </div>
              </div>
              <SpinButton side="right" label={t.rotateRight} />
            </div>
          </div>
        ) : (
          <div className="hud-bottom pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2">
            {rejoinButton}
            <PowerMeter label={t.pull} cancelLabel={t.aimCancel} />
            {strokeCounter}
            {turnPill}
            <div className="glass hidden rounded-full px-3.5 py-1 text-[0.6875rem] text-white/75 sm:block short:hidden">
              {t.camHint}
            </div>
          </div>
        ))}

      {/* Lobby da sala (estilo Juno) */}
      {snapshot && snapshot.phase === 'lobby' && (
        <main className="absolute inset-0 z-10 bg-[radial-gradient(ellipse_at_top,_#163d2d_0%,_#0b1d18_55%,_#06100e_100%)] pt-[calc(4.5rem+env(safe-area-inset-top))]">
          <div className="flex h-full overflow-y-auto px-4 pb-4">
          <div className="glass m-auto w-full max-w-md rounded-3xl p-6 shadow-2xl short:max-w-2xl short:p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h1 className="text-2xl font-black tracking-wide short:text-lg short:leading-tight">{t.lobbyTitle}</h1>
                <p className="mt-0.5 text-xs text-txt-secondary">
                  {t.holesMatch} · {activePlayers.length}/{JOLF_MAX_PLAYERS} · {t.playersCount}
                </p>
              </div>
              {context?.roomCode && (
                <div className="rounded-2xl border border-accent-primary/35 bg-accent-primary/10 px-3.5 py-1.5 text-right">
                  <div className="text-[0.625rem] font-bold uppercase tracking-wider text-txt-secondary">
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
                  className="flex-1 rounded-xl bg-white/10 px-3 py-2 text-xs coarse:min-h-[44px] font-bold transition hover:bg-white/20"
                  onClick={() => copyText(context.roomCode!, 'code')}
                >
                  {copiedKind === 'code' ? t.copied : t.copyCode}
                </button>
                <button
                  type="button"
                  className="flex-1 rounded-xl bg-white/10 px-3 py-2 text-xs coarse:min-h-[44px] font-bold transition hover:bg-white/20"
                  onClick={() => copyText(roomLink, 'link')}
                >
                  {copiedKind === 'link' ? t.copied : t.copyLink}
                </button>
              </div>
            )}

            <ul className="mt-4 space-y-2 short:mt-3 short:grid short:grid-cols-2 short:gap-2 short:space-y-0">
              {snapshot.players.map((p, seat) => (
                <li
                  key={p.userId}
                  className="flex items-center gap-2.5 rounded-xl bg-white/8 px-3.5 py-2.5 text-sm short:py-1"
                >
                  <PlayerAvatar avatarUrl={p.avatarUrl} seat={seat} size="md" />
                  <span className="flex-1 truncate font-semibold">{p.name}</span>
                  {p.userId === snapshot.hostId && (
                    <span className="rounded-md bg-accent-primary px-2 py-0.5 text-[0.625rem] font-black text-black">
                      {t.host}
                    </span>
                  )}
                  {p.isBot && (
                    <>
                      <span className="rounded-md bg-sky-400/20 px-2 py-0.5 text-[0.625rem] font-bold text-sky-200">
                        {t.bot}
                      </span>
                      {isHost && (
                        <button
                          type="button"
                          disabled={pending}
                          aria-label={t.removeBot}
                          className="relative inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white/10 text-rose-300 before:absolute before:-inset-2.5 transition hover:bg-rose-500/30 disabled:opacity-40"
                          onClick={() => void command({ type: 'removeBot', botId: p.userId })}
                        >
                          <IconX className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>

            <div className="short:mt-2 short:flex short:gap-2">
            <div className="mt-3 flex gap-2 short:mt-0 short:flex-1">
              <button
                type="button"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-white/15 coarse:min-h-[44px]"
                onClick={() => setSkinsOpen(true)}
              >
                <IconPalette className="h-4 w-4 text-accent-primary" />
                <span>{t.skins}</span>
              </button>
              {canAddBot && (
                <button
                  type="button"
                  disabled={pending}
                  className="flex-1 rounded-xl border border-dashed border-white/25 bg-white/5 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-white/15 disabled:opacity-40 coarse:min-h-[44px]"
                  onClick={() => void command({ type: 'addBot' })}
                >
                  {t.addBot} ({activePlayers.length}/{JOLF_MAX_PLAYERS})
                </button>
              )}
            </div>

            {isHost ? (
              <button
                type="button"
                disabled={pending || activePlayers.length < 2}
                className="mt-4 min-h-[46px] w-full rounded-xl bg-accent-primary px-4 py-3 short:mt-0 short:flex-1 short:py-2 text-sm font-black text-black shadow-lg shadow-accent-primary/25 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
                onClick={() => void command({ type: 'start' })}
              >
                {t.startMatch}
              </button>
            ) : (
              <p className="mt-4 text-center text-sm text-txt-secondary short:mt-0 short:flex-1 short:self-center">
                {t.waitingHost} {t.joinHint}
              </p>
            )}
            </div>
          </div>
          </div>
        </main>
      )}

      {/* Pódio / Fim de partida (6 buracos + XP/Ranking) */}
      {snapshot && snapshot.phase === 'finished' && standings && (
        <div className="safe-pad fixed inset-0 z-20 flex items-center justify-center bg-black/55 compact:pt-[calc(4.5rem+env(safe-area-inset-top))]">
          <div
            role="dialog"
            aria-label={t.finished}
            className="glass-strong flex max-h-full w-full max-w-md flex-col rounded-3xl p-6 shadow-2xl short:max-w-2xl short:p-3"
          >
            <div className="text-center">
              <div className="mx-auto mb-2 flex h-12 w-12 items-center short:hidden justify-center rounded-2xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-300/35">
                <IconTrophy className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-black tracking-wide">{t.finished}</h2>
              {winnerName && (
                <p className="mt-1 text-sm text-accent-primary">
                  {t.winner}: <strong>{winnerName}</strong>
                </p>
              )}
              {isVeyvox && (
                <p className="mt-1 text-xs text-txt-tertiary">{t.closedNote}</p>
              )}
            </div>

            <ul className="mt-4 min-h-0 space-y-2 overflow-y-auto short:mt-2 short:grid short:grid-cols-2 short:gap-2 short:space-y-0">
              {standings.map((s) => {
                const player = snapshot.players.find((p) => p.userId === s.userId);
                const seat = snapshot.players.findIndex((p) => p.userId === s.userId);
                return (
                  <li
                    key={s.userId}
                    className={`flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 ${
                      s.place === 1
                        ? 'border border-amber-300/40 bg-amber-400/15'
                        : 'bg-white/8'
                    }`}
                  >
                    <RankBadge rank={s.place} />
                    <PlayerAvatar avatarUrl={player?.avatarUrl} seat={seat} size="md" />
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {player?.name ?? s.userId}
                    </span>
                    <span className="font-mono text-xs text-txt-secondary">
                      {s.score} {t.strokes.toLowerCase()}
                    </span>
                    {isVeyvox && (
                      <span className="rounded-md bg-accent-primary/20 px-1.5 py-0.5 font-mono text-xs font-bold text-accent-primary">
                        +{s.xp} XP
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="mt-5 flex shrink-0 flex-wrap gap-2 short:mt-3">
              {isHost && activePlayers.length >= 2 && (
                <button
                  type="button"
                  disabled={pending}
                  className="flex-1 rounded-xl bg-accent-primary px-4 py-3 text-sm font-black text-black shadow-lg shadow-accent-primary/25 transition hover:brightness-110 disabled:opacity-50"
                  onClick={() => void command({ type: 'rematch' })}
                >
                  {t.playAgain}
                </button>
              )}
              {canViewRanking && (
                <button
                  type="button"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/25"
                  onClick={() => setRankingOpen(true)}
                >
                  <IconTrophy className="h-4 w-4 text-amber-300" />
                  <span>{t.ranking}</span>
                </button>
              )}
              {(context?.mode === 'local' || context?.mode === 'standalone') && (
                <button
                  type="button"
                  className="flex-1 rounded-xl bg-white/15 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/25"
                  onClick={() => useJolfStore.getState().transport?.leaveRoom()}
                >
                  {t.backToMenu}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Carregando / erro */}
      {(loading || !snapshot) && snapshot?.phase !== 'lobby' && (
        <div
          role="status"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[radial-gradient(ellipse_at_top,_#163d2d_0%,_#0b1d18_55%,_#06100e_100%)]"
        >
          <img src="./icon.png" alt="JOLF" className="h-24 w-24 rounded-3xl shadow-2xl" />
          <div className="text-3xl font-black tracking-wide">JOLF</div>
          <div className="text-sm text-txt-secondary">{t.loading}</div>
        </div>
      )}
      {error && snapshot && (
        <div
          role="alert"
          className="glass-strong absolute bottom-3 left-3 z-20 max-w-xs rounded-xl coarse:bottom-36 short:bottom-20 border-rose-500/40 px-3.5 py-2 text-xs text-rose-200 shadow-lg"
        >
          {errorText(t, error)}
        </div>
      )}
      {error && !snapshot && !loading && (
        <div
          role="alert"
          className="absolute inset-x-0 bottom-8 z-20 mx-auto flex w-fit flex-col items-center gap-2"
        >
          <div className="glass-strong rounded-xl border-rose-500/40 px-4 py-2 text-sm text-rose-200">
            {errorText(t, error)}
          </div>
          <button
            type="button"
            className="rounded-xl bg-accent-primary px-4 py-2 text-sm font-black text-black"
            onClick={() => void useJolfStore.getState().join()}
          >
            {t.joinRetry}
          </button>
        </div>
      )}

      {settingsOpen && (
        <SettingsModal t={t} isVeyvox={isVeyvox} onClose={() => setSettingsOpen(false)} />
      )}
      {skinsOpen && (
        <SkinModal
          t={t}
          onClose={() => setSkinsOpen(false)}
          onSelectSkin={(skin) => {
            if (snapshot) void command({ type: 'setSkin', skin });
          }}
        />
      )}
      {rankingOpen && <RankingModal t={t} onClose={() => setRankingOpen(false)} />}
    </div>
  );
}
