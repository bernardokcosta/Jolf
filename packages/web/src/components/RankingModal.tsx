import { useEffect, useState } from 'react';
import type { TranslationStrings } from '../i18n/translations';
import { useJulfStore } from '../stores/julfStore';
import type { JulfRankingPage } from '../transport/types';
import { IconTrophy, IconX, RankBadge } from './Icons';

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
          <h2 className="flex items-center gap-2 text-lg font-black tracking-wide">
            <IconTrophy className="h-5 w-5 text-amber-300" />
            <span>{t.ranking}</span>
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

        {loading ? (
          <p className="py-8 text-center text-sm text-txt-secondary">{t.loading}</p>
        ) : !page || page.entries.length === 0 ? (
          <p className="py-8 text-center text-sm text-txt-secondary">{t.rankingEmpty}</p>
        ) : (
          <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
            {page.entries.map((entry, idx) => {
              const rank = entry.rank ?? idx + 1;
              const uid = entry.user?.id ?? entry.userId ?? String(idx);
              const name =
                entry.nickname ??
                entry.user?.displayName ??
                entry.user?.username ??
                entry.displayName ??
                entry.username ??
                uid;
              const xp = entry.totalXp ?? entry.xp ?? 0;
              const avatarUrl = entry.user?.avatarUrl ?? null;
              const isMe = uid === myId;
              return (
                <li
                  key={uid}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm ${
                    isMe ? 'border border-accent-primary/50 bg-accent-primary/15' : 'bg-white/5'
                  }`}
                >
                  <RankBadge rank={rank} />
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt=""
                      className="h-7 w-7 shrink-0 rounded-full border border-white/20 object-cover shadow-sm"
                    />
                  ) : (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-black text-white/80">
                      {name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
                  {typeof entry.wins === 'number' && entry.wins > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300/90">
                      <IconTrophy className="h-3 w-3" />
                      <span>{entry.wins}</span>
                    </span>
                  )}
                  <span className="font-mono text-xs font-bold text-accent-primary">
                    {xp} XP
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
