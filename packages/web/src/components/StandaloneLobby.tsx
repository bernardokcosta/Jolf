import { useState } from 'react';
import {
  availableLanguages,
  getLanguageDirection,
  normalizeLanguage,
  type SupportedLanguage,
} from '../i18n/languages';
import { getTranslations } from '../i18n/translations';
import { useJolfPreferences } from '../stores/jolfPreferences';
import { normalizeRoomCode } from '../transport/standaloneP2P';
import { IconPalette, IconSettings } from './Icons';

export interface StandaloneLobbyProps {
  initialRoomCode: string;
  disconnectNotice: string | null;
  connecting: boolean;
  error: string | null;
  onCreateRoom: (playerName: string) => void;
  onJoinRoom: (playerName: string, roomCode: string) => void;
  onOpenSettings: () => void;
  onOpenSkins: () => void;
}

export function StandaloneLobby({
  initialRoomCode,
  disconnectNotice,
  connecting,
  error,
  onCreateRoom,
  onJoinRoom,
  onOpenSettings,
  onOpenSkins,
}: StandaloneLobbyProps) {
  const languagePref = useJolfPreferences((s) => s.language);
  const setLanguage = useJolfPreferences((s) => s.setLanguage);
  const effectiveLang =
    languagePref === 'auto'
      ? normalizeLanguage(typeof navigator !== 'undefined' ? navigator.language : 'pt-BR')
      : languagePref;
  const t = getTranslations(effectiveLang);
  const dir = getLanguageDirection(effectiveLang);

  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem('jolf-standalone:nickname') || '';
    } catch {
      return '';
    }
  });
  const [roomCode, setRoomCode] = useState(initialRoomCode);

  const saveName = (value: string) => {
    setName(value);
    try {
      localStorage.setItem('jolf-standalone:nickname', value);
    } catch {
      /* ignore */
    }
  };

  const normalized = normalizeRoomCode(roomCode);

  return (
    <div
      lang={effectiveLang}
      dir={dir}
      className="relative flex h-full w-full overflow-auto bg-[radial-gradient(ellipse_at_top,_#163d2d_0%,_#0b1d18_55%,_#06100e_100%)] px-4 pb-6 pt-20 sm:p-6 short:pt-20"
    >
      {/* Top-right language selector + skins + audio settings (padrão Juno) */}
      <div className="hud-top absolute end-0 top-0 z-20 flex items-center gap-2">
        <button
          type="button"
          aria-label={t.skins}
          title={t.skins}
          onClick={onOpenSkins}
          className="glass flex h-9 items-center gap-1.5 rounded-xl px-3 coarse:h-11 text-xs font-bold transition hover:bg-white/15"
        >
          <IconPalette className="h-4 w-4 text-accent-primary" />
          <span className="hidden sm:inline">{t.skins}</span>
        </button>
        <button
          type="button"
          aria-label={t.settings}
          onClick={onOpenSettings}
          className="glass flex h-9 w-9 items-center coarse:h-11 coarse:w-11 justify-center rounded-xl text-white/90 transition hover:bg-white/15"
        >
          <IconSettings className="h-4 w-4" />
        </button>
        <div className="w-40 sm:w-52">
          <select
            aria-label={t.languageLabel}
            className="input-standard glass !rounded-xl !py-2 !pl-3 !pr-8 !text-xs !leading-none"
            value={languagePref}
            onChange={(e) => setLanguage(e.target.value as 'auto' | SupportedLanguage)}
          >
            <option value="auto">{t.autoBrowser}</option>
            {availableLanguages.map((lang) => (
              <option key={lang.code} value={lang.code} lang={lang.code}>
                {lang.nativeName}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="glass relative z-10 m-auto w-full max-w-md rounded-3xl p-5 shadow-2xl sm:p-7 short:p-4">
        <div className="mb-6 flex flex-col items-center text-center short:mb-3">
          <div className="flex items-center gap-2.5">
            <img src="./icon.png" alt="" className="h-11 w-11 rounded-2xl shadow-lg" />
            <h1 className="text-3xl font-black tracking-wide">JOLF</h1>
          </div>
        </div>

        {disconnectNotice && (
          <div
            role="status"
            className="mb-4 rounded-xl bg-amber-500/15 px-4 py-3 text-sm text-amber-200"
          >
            {disconnectNotice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl bg-rose-500/15 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        <div className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-txt-secondary">
              {t.nickname}
            </span>
            <input
              type="text"
              maxLength={24}
              autoComplete="off"
              enterKeyHint="done"
              value={name}
              placeholder={t.nicknamePlaceholder}
              onChange={(e) => saveName(e.target.value)}
              className="input-standard"
            />
          </label>

          <button
            type="button"
            disabled={connecting}
            onClick={() => onCreateRoom(name.trim() || t.host)}
            className="min-h-[46px] w-full rounded-xl bg-accent-primary px-4 py-3 text-sm font-black text-black shadow-lg shadow-accent-primary/25 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
          >
            {connecting ? t.connecting : t.createRoom}
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-white/10" />
            <span className="mx-3 text-xs uppercase tracking-wider text-txt-tertiary">
              {t.orJoin}
            </span>
            <div className="flex-grow border-t border-white/10" />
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
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              value={roomCode}
              onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
              placeholder={t.codePlaceholder}
              className="input-standard min-h-[46px] min-w-0 flex-1 text-center font-mono uppercase tracking-widest placeholder:text-white/35"
            />
            <button
              type="submit"
              disabled={connecting || normalized.length < 4}
              className="min-h-[46px] shrink-0 rounded-xl bg-white/15 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/25 active:scale-[0.98] disabled:opacity-40"
            >
              {t.join}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
