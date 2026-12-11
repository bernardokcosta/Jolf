import { useEffect, useState } from 'react';
import type { TranslationStrings } from '../i18n/translations';
import { useJulfStore } from '../stores/julfStore';
import type { JulfRankingPage } from '../transport/types';

interface RankingModalProps {
  t: TranslationStrings;
  onClose: () => void;
}

export function RankingModal({ t, onClose }: RankingModalProps) {
  const transport = useJulfStore((s) => s.transport);
  const myId = useJulfStore((s) => s.context?.userId ?? null);
  const [page, setPage] = useState<JulfRankingPage | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!transport?.readRanking) {
      setLoading(false);
      return;
    }
    void transport
      .readRanking(20, 0)
      .then((res) => {
        if (active) {
          setPage(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [transport]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={t.ranking}
        className="glass-strong w-full max-w-md rounded-3xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-black tracking-wide">🏆 {t.ranking}</h2>
          <button
            type="button"
            className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold hover:bg-white/20"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-txt-secondary">{t.loading}</p>
        ) : !page || page.entries.length === 0 ? (
          <p className="py-8 text-center text-sm text-txt-secondary">{t.rankingEmpty}</p>
        ) : (
          <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
            {page.entries.map((entry) => {
              const medal =
                entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : `#${entry.rank}`;
              const isMe = entry.userId === myId;
              return (
                <li
                  key={entry.userId}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm ${
                    isMe ? 'border border-accent-primary/50 bg-accent-primary/15' : 'bg-white/5'
                  }`}
                >
                  <span className="w-8 font-black">{medal}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {entry.displayName ?? entry.username ?? entry.userId}
                  </span>
                  <span className="font-mono text-xs font-bold text-accent-primary">
                    {entry.xp} XP
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <button
          type="button"
          className="mt-4 w-full rounded-xl bg-white/15 py-2.5 text-sm font-bold transition hover:bg-white/25"
          onClick={onClose}
        >
          {t.close}
        </button>
      </div>
    </div>
  );
}
