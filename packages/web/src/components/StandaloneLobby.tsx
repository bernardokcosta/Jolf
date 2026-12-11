import { useState } from 'react';
import { normalizeRoomCode } from '../transport/standaloneP2P';

export interface StandaloneLobbyProps {
  locale: 'pt' | 'en';
  onToggleLocale: () => void;
  initialRoomCode: string;
  disconnectNotice: string | null;
  connecting: boolean;
  error: string | null;
  onCreateRoom: (playerName: string) => void;
  onJoinRoom: (playerName: string, roomCode: string) => void;
}

const COPY = {
  pt: {
    subtitle: 'Mini-golfe 3D · 2–6 jogadores ou bots',
    nickname: 'Seu apelido',
    nicknamePlaceholder: 'Jogador',
    createRoom: 'Criar nova sala',
    connecting: 'Conectando…',
    orJoin: 'ou entrar com código',
    codePlaceholder: 'CÓDIGO DA SALA',
    join: 'Entrar',
    hint: 'Crie uma sala para jogar com até 6 amigos (por código) ou adicione bots no lobby.',
  },
  en: {
    subtitle: '3D Mini-Golf · 2–6 players or bots',
    nickname: 'Your nickname',
    nicknamePlaceholder: 'Player',
    createRoom: 'Create new room',
    connecting: 'Connecting…',
    orJoin: 'or join with code',
    codePlaceholder: 'ROOM CODE',
    join: 'Join',
    hint: 'Create a room to play with up to 6 friends (via room code) or add bots in the lobby.',
  },
};

export function StandaloneLobby({
  locale,
  onToggleLocale,
  initialRoomCode,
  disconnectNotice,
  connecting,
  error,
  onCreateRoom,
  onJoinRoom,
}: StandaloneLobbyProps) {
  const t = COPY[locale];
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem('julf-standalone:nickname') || '';
    } catch {
      return '';
    }
  });
  const [roomCode, setRoomCode] = useState(initialRoomCode);

  const saveName = (value: string) => {
    setName(value);
    try {
      localStorage.setItem('julf-standalone:nickname', value);
    } catch {
      /* ignore */
    }
  };

  const normalized = normalizeRoomCode(roomCode);

  return (
    <div className="relative flex h-screen w-screen items-center justify-center overflow-auto bg-gradient-to-b from-[#0b1f2e] via-[#102d3b] to-[#0a1b1f] p-4 text-txt-primary">
      <div className="absolute right-4 top-4 z-20">
        <button
          type="button"
          className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold backdrop-blur-sm transition hover:bg-white/20"
          onClick={onToggleLocale}
        >
          {locale === 'pt' ? 'EN' : 'PT'}
        </button>
      </div>

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/10 bg-black/45 p-6 shadow-2xl backdrop-blur-md">
        <div className="mb-4 flex flex-col items-center text-center">
          <img src="./cover.png" alt="JULF" className="mb-3 w-full rounded-2xl shadow-lg" />
          <div className="flex items-center gap-2">
            <img src="./icon.png" alt="" className="h-8 w-8 rounded-lg" />
            <h1 className="text-3xl font-black tracking-wide">JULF</h1>
          </div>
          <p className="mt-1 text-xs font-medium text-txt-secondary">{t.subtitle}</p>
        </div>

        {disconnectNotice && (
          <div
            role="status"
            className="mb-3 rounded-xl bg-amber-500/20 px-3 py-2 text-xs text-amber-200"
          >
            {disconnectNotice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-3 rounded-xl bg-rose-500/20 px-3 py-2 text-xs text-rose-200"
          >
            {error}
          </div>
        )}

        <div className="space-y-3.5">
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-txt-secondary">
              {t.nickname}
            </span>
            <input
              type="text"
              maxLength={24}
              value={name}
              placeholder={t.nicknamePlaceholder}
              onChange={(e) => saveName(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:border-accent-primary"
            />
          </label>

          <button
            type="button"
            disabled={connecting}
            onClick={() => onCreateRoom(name.trim() || (locale === 'pt' ? 'Anfitrião' : 'Host'))}
            className="w-full rounded-xl bg-accent-primary px-4 py-3 text-sm font-black text-black shadow-lg transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
          >
            {connecting ? t.connecting : t.createRoom}
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-white/15" />
            <span className="mx-3 text-[11px] uppercase tracking-wider text-txt-tertiary">
              {t.orJoin}
            </span>
            <div className="flex-grow border-t border-white/15" />
          </div>

          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (normalized.length >= 4) {
                onJoinRoom(name.trim() || t.nicknamePlaceholder, normalized);
              }
            }}
          >
            <input
              type="text"
              maxLength={8}
              value={roomCode}
              onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
              placeholder={t.codePlaceholder}
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-center font-mono text-sm uppercase tracking-widest text-white outline-none placeholder:text-white/35 focus:border-accent-primary"
            />
            <button
              type="submit"
              disabled={connecting || normalized.length < 4}
              className="shrink-0 rounded-xl bg-white/15 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-white/25 active:scale-[0.98] disabled:opacity-40"
            >
              {t.join}
            </button>
          </form>

          <p className="pt-1 text-center text-[11px] text-txt-tertiary">{t.hint}</p>
        </div>
      </div>
    </div>
  );
}
