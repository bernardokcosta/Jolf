import { availableLanguages, type SupportedLanguage } from '../i18n/languages';
import type { TranslationStrings } from '../i18n/translations';
import { playSfx, useJulfPreferences } from '../stores/julfPreferences';
import { IconMusic, IconSettings, IconVolume, IconX } from './Icons';

interface SettingsModalProps {
  t: TranslationStrings;
  isVeyvox: boolean;
  onClose: () => void;
}

export function SettingsModal({ t, isVeyvox, onClose }: SettingsModalProps) {
  const language = useJulfPreferences((s) => s.language);
  const setLanguage = useJulfPreferences((s) => s.setLanguage);
  const musicEnabled = useJulfPreferences((s) => s.musicEnabled);
  const setMusicEnabled = useJulfPreferences((s) => s.setMusicEnabled);
  const musicVolume = useJulfPreferences((s) => s.musicVolume);
  const setMusicVolume = useJulfPreferences((s) => s.setMusicVolume);
  const sfxEnabled = useJulfPreferences((s) => s.sfxEnabled);
  const setSfxEnabled = useJulfPreferences((s) => s.setSfxEnabled);
  const sfxVolume = useJulfPreferences((s) => s.sfxVolume);
  const setSfxVolume = useJulfPreferences((s) => s.setSfxVolume);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={t.settings}
        className="glass-strong w-full max-w-sm rounded-3xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-black tracking-wide">
            <IconSettings className="h-5 w-5 text-accent-primary" />
            <span>{t.settings}</span>
          </h2>
          <button
            type="button"
            aria-label={t.close}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white/85 hover:bg-white/20"
            onClick={onClose}
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Idioma (Automático Navegador / Automático Veyvox + 25 idiomas) */}
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-txt-secondary">
              {t.languageLabel}
            </span>
            <select
              aria-label={t.languageLabel}
              className="input-standard"
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'auto' | SupportedLanguage)}
            >
              <option value="auto">{isVeyvox ? t.autoVeyvox : t.autoBrowser}</option>
              {availableLanguages.map((lang) => (
                <option key={lang.code} value={lang.code} lang={lang.code}>
                  {lang.nativeName}
                </option>
              ))}
            </select>
          </label>

          {/* Música de fundo */}
          <div className="rounded-2xl bg-white/5 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold">
                <IconMusic className="h-4 w-4 text-accent-primary" />
                <span>{t.music}</span>
              </span>
              <button
                type="button"
                aria-pressed={musicEnabled}
                onClick={() => setMusicEnabled(!musicEnabled)}
                className={`h-6 w-11 rounded-full p-0.5 transition ${
                  musicEnabled ? 'bg-accent-primary' : 'bg-white/20'
                }`}
              >
                <span
                  className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    musicEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={100}
                disabled={!musicEnabled}
                value={Math.round(musicVolume * 100)}
                onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
                className="h-1.5 flex-1 cursor-pointer accent-accent-primary disabled:opacity-40"
              />
              <span className="w-9 text-right font-mono text-xs text-txt-secondary">
                {Math.round(musicVolume * 100)}%
              </span>
            </div>
          </div>

          {/* Efeitos sonoros */}
          <div className="rounded-2xl bg-white/5 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold">
                <IconVolume className="h-4 w-4 text-accent-primary" />
                <span>{t.sfx}</span>
              </span>
              <button
                type="button"
                aria-pressed={sfxEnabled}
                onClick={() => setSfxEnabled(!sfxEnabled)}
                className={`h-6 w-11 rounded-full p-0.5 transition ${
                  sfxEnabled ? 'bg-accent-primary' : 'bg-white/20'
                }`}
              >
                <span
                  className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    sfxEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={100}
                disabled={!sfxEnabled}
                value={Math.round(sfxVolume * 100)}
                onChange={(e) => setSfxVolume(Number(e.target.value) / 100)}
                onPointerUp={() => playSfx('shot')}
                className="h-1.5 flex-1 cursor-pointer accent-accent-primary disabled:opacity-40"
              />
              <span className="w-9 text-right font-mono text-xs text-txt-secondary">
                {Math.round(sfxVolume * 100)}%
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="mt-5 w-full rounded-xl bg-white/15 py-2.5 text-sm font-bold transition hover:bg-white/25"
          onClick={onClose}
        >
          {t.close}
        </button>
      </div>
    </div>
  );
}
