import { useEffect, useState } from 'react';
import type { TranslationStrings } from '../i18n/translations';
import { useJolfStore } from '../stores/jolfStore';
import type { JolfRankingPage } from '../transport/types';
import { IconTrophy, RankBadge } from './Icons';
import { ModalFrame } from './ModalFrame';

interface RankingModalProps {
  t: TranslationStrings;
  onClose: () => void;
}

export function RankingModal({ t, onClose }: RankingModalProps) {
  const transport = useJolfStore((s) => s.transport);
  const myId = useJolfStore((s) => s.context?.userId ?? null);
  const [page, setPage] = useState<JolfRankingPage | null>(null);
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
    <ModalFrame
      title={t.ranking}
      icon={<IconTrophy className="h-5 w-5 shrink-0 text-amber-300" />}
      closeLabel={t.close}
      onClose={onClose}
      className="max-w-md"
    >
        {loading ? (
          <p className="py-8 text-center text-sm text-txt-secondary">{t.loading}</p>
        ) : !page || page.entries.length === 0 ? (
          <p className="py-8 text-center text-sm text-txt-secondary">{t.rankingEmpty}</p>
        ) : (
          <ul className="max-h-96 min-h-0 space-y-1.5 overflow-y-auto pr-1">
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
                    <span className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-amber-300/90">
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
    </ModalFrame>
  );
}
