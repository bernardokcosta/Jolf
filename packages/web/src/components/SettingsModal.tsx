import { availableLanguages, type SupportedLanguage } from '../i18n/languages';
import type { TranslationStrings } from '../i18n/translations';
import { playSfx, useJolfPreferences } from '../stores/jolfPreferences';
import { GRAPHICS_PREFERENCES, type GraphicsPreference } from '../three/quality';
import { IconMusic, IconSettings, IconVolume } from './Icons';
import { ModalFrame } from './ModalFrame';

interface SettingsModalProps {
  t: TranslationStrings;
  isVeyvox: boolean;
  onClose: () => void;
}

export function SettingsModal({ t, isVeyvox, onClose }: SettingsModalProps) {
  const language = useJolfPreferences((s) => s.language);
  const setLanguage = useJolfPreferences((s) => s.setLanguage);
  const musicEnabled = useJolfPreferences((s) => s.musicEnabled);
  const setMusicEnabled = useJolfPreferences((s) => s.setMusicEnabled);
  const musicVolume = useJolfPreferences((s) => s.musicVolume);
  const setMusicVolume = useJolfPreferences((s) => s.setMusicVolume);
  const sfxEnabled = useJolfPreferences((s) => s.sfxEnabled);
  const setSfxEnabled = useJolfPreferences((s) => s.setSfxEnabled);
  const sfxVolume = useJolfPreferences((s) => s.sfxVolume);
  const setSfxVolume = useJolfPreferences((s) => s.setSfxVolume);
  const graphics = useJolfPreferences((s) => s.graphics);
  const setGraphics = useJolfPreferences((s) => s.setGraphics);
  const graphicsLabels: Record<GraphicsPreference, string> = {
    auto: t.gfxAuto,
    low: t.gfxLow,
    medium: t.gfxMedium,
    high: t.gfxHigh,
  };

  return (
    <ModalFrame
      title={t.settings}
      icon={<IconSettings className="h-5 w-5 shrink-0 text-accent-primary" />}
      closeLabel={t.close}
      onClose={onClose}
      className="max-w-sm short:max-w-2xl"
    >
        <div className="min-h-0 space-y-4 overflow-y-auto short:grid short:grid-cols-2 short:gap-3 short:space-y-0">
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

          {/* Qualidade gráfica */}
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-txt-secondary">
              {t.graphics}
            </span>
            <select
              aria-label={t.graphics}
              className="input-standard"
              value={graphics}
              onChange={(e) => setGraphics(e.target.value as GraphicsPreference)}
            >
              {GRAPHICS_PREFERENCES.map((g) => (
                <option key={g} value={g}>
                  {graphicsLabels[g]}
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
                aria-label={t.music}
                aria-pressed={musicEnabled}
                onClick={() => setMusicEnabled(!musicEnabled)}
                className={`relative h-6 w-11 rounded-full p-0.5 transition before:absolute before:-inset-2.5 ${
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
                aria-label={t.sfx}
                aria-pressed={sfxEnabled}
                onClick={() => setSfxEnabled(!sfxEnabled)}
                className={`relative h-6 w-11 rounded-full p-0.5 transition before:absolute before:-inset-2.5 ${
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
    </ModalFrame>
  );
}
