import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export function IconTrophy(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

export function IconPalette(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="13.5" cy="6.5" r=".8" fill="currentColor" />
      <circle cx="17.5" cy="10.5" r=".8" fill="currentColor" />
      <circle cx="8.5" cy="7.5" r=".8" fill="currentColor" />
      <circle cx="6.5" cy="12.5" r=".8" fill="currentColor" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9Z" />
    </svg>
  );
}

export function IconMap(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
      <line x1="9" y1="3" x2="9" y2="18" />
      <line x1="15" y1="6" x2="15" y2="21" />
    </svg>
  );
}

export function IconCrosshair(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="12" r="9" />
      <line x1="22" y1="12" x2="18" y2="12" />
      <line x1="6" y1="12" x2="2" y2="12" />
      <line x1="12" y1="6" x2="12" y2="2" />
      <line x1="12" y1="22" x2="12" y2="18" />
    </svg>
  );
}

export function IconMusic(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

export function IconVolume(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

export function IconEye(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function IconShuffle(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <polyline points="16 3 21 3 21 8" />
      <line x1="4" y1="20" x2="21" y2="3" />
      <polyline points="21 16 21 21 16 21" />
      <line x1="15" y1="15" x2="21" y2="21" />
      <line x1="4" y1="4" x2="9" y2="9" />
    </svg>
  );
}

export function IconMenu(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

export function IconRotate(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  );
}

export function IconX(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <svg {...base} strokeWidth={2.8} {...props}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export function IconCrown(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M2 18h20l-2-11-5 4-3-6-3 6-5-4-2 11Z" />
      <line x1="4" y1="21" x2="20" y2="21" />
    </svg>
  );
}

export function IconDroplet(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
    </svg>
  );
}

export function IconSparkles(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z" />
    </svg>
  );
}

export function RankBadge({ rank }: { rank: number | null }) {
  if (rank === 1) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-400/25 text-xs font-black text-amber-300 ring-1 ring-amber-300/60">
        1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-300/20 text-xs font-black text-slate-200 ring-1 ring-slate-300/50">
        2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-orange-400/20 text-xs font-black text-orange-300 ring-1 ring-orange-400/50">
        3
      </span>
    );
  }
  return (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/8 text-[0.6875rem] font-bold text-white/65">
      {rank ?? '—'}
    </span>
  );
}

/** Ícone vetorial limpo para cada um dos 24 chapéus 3D (zero emojis!). */
export function HatIcon({ id, className = 'h-7 w-7' }: { id: string; className?: string }) {
  switch (id) {
    case 'none':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="2.2">
          <circle cx="16" cy="16" r="10" opacity="0.45" />
          <line x1="9" y1="23" x2="23" y2="9" opacity="0.7" />
        </svg>
      );
    case 'crown':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <path d="M5 23h22l-2-12-5 5-4-8-4 8-5-5-2 12Z" fill="#facc15" stroke="#ca8a04" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="16" cy="17" r="2" fill="#ef4444" />
          <circle cx="10" cy="18.5" r="1.5" fill="#38bdf8" />
          <circle cx="22" cy="18.5" r="1.5" fill="#38bdf8" />
        </svg>
      );
    case 'tophat':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <rect x="9" y="7" width="14" height="15" rx="2" fill="#27272a" stroke="#52525b" strokeWidth="1.4" />
          <rect x="9" y="18" width="14" height="3.5" fill="#e11d48" />
          <rect x="4" y="21.5" width="24" height="3.5" rx="1.7" fill="#18181b" stroke="#52525b" strokeWidth="1.2" />
        </svg>
      );
    case 'cap':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <path d="M6 20a10 10 0 0 1 20 0H6Z" fill="#3b82f6" />
          <path d="M16 10v10" stroke="#1d4ed8" strokeWidth="1.5" />
          <rect x="14" y="19" width="14" height="3.5" rx="1.7" fill="#1d4ed8" />
          <circle cx="16" cy="9.5" r="1.8" fill="#ffffff" />
        </svg>
      );
    case 'party':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <polygon points="16,5 25,25 7,25" fill="#ec4899" />
          <line x1="12" y1="15" x2="21" y2="18" stroke="#facc15" strokeWidth="2.4" />
          <line x1="9.5" y1="21" x2="23" y2="23" stroke="#38bdf8" strokeWidth="2.4" />
          <circle cx="16" cy="5.5" r="2.8" fill="#38bdf8" />
        </svg>
      );
    case 'halo':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <ellipse cx="16" cy="16" rx="11" ry="4.5" stroke="#fde047" strokeWidth="3.2" />
          <ellipse cx="16" cy="16" rx="11" ry="4.5" stroke="#ffffff" strokeWidth="1" opacity="0.7" />
        </svg>
      );
    case 'horns':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <path d="M12 24C8 20 6 13 9 7c2 4 4 7 6 12l-3 5Z" fill="#ef4444" />
          <path d="M20 24c4-4 6-11 3-17-2 4-4 7-6 12l3 5Z" fill="#ef4444" />
        </svg>
      );
    case 'propeller':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <path d="M7 23a9 9 0 0 1 18 0H7Z" fill="#3b82f6" />
          <rect x="15" y="10" width="2" height="5" fill="#facc15" />
          <rect x="6" y="8.5" width="20" height="3" rx="1.5" fill="#ef4444" />
          <circle cx="16" cy="10" r="2.2" fill="#facc15" />
        </svg>
      );
    case 'cowboy':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <path d="M10 20l2-10h8l2 10H10Z" fill="#92400e" />
          <rect x="10.5" y="17" width="11" height="2.6" fill="#facc15" />
          <path d="M3 20c4 4 22 4 26 0-3 1-7 1.5-13 1.5S6 21 3 20Z" fill="#b45309" />
        </svg>
      );
    case 'viking':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <path d="M8 23a8 8 0 0 1 16 0H8Z" fill="#64748b" />
          <rect x="7" y="21" width="18" height="3" rx="1.5" fill="#ca8a04" />
          <path d="M9 17C5 15 4 11 6 7c2 3 3 5 5 7" fill="#fef3c7" />
          <path d="M23 17c4-2 5-6 3-10-2 3-3 5-5 7" fill="#fef3c7" />
        </svg>
      );
    case 'chicken':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <ellipse cx="15" cy="19" rx="8" ry="6.5" fill="#ffffff" />
          <circle cx="20" cy="13" r="5" fill="#ffffff" />
          <circle cx="18" cy="7.5" r="2.2" fill="#ef4444" />
          <circle cx="21" cy="7" r="2.3" fill="#ef4444" />
          <polygon points="24.5,12 29,14 24.5,15.5" fill="#f97316" />
          <circle cx="21.5" cy="12.5" r="1.1" fill="#09090b" />
        </svg>
      );
    case 'claudecode':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <rect x="7" y="9" width="18" height="12" rx="1.5" fill="#d97757" />
          <rect x="4" y="12" width="3.5" height="5" rx="1" fill="#d97757" />
          <rect x="24.5" y="12" width="3.5" height="5" rx="1" fill="#d97757" />
          <rect x="9" y="21" width="2.5" height="4.5" fill="#d97757" />
          <rect x="13" y="21" width="2.5" height="4.5" fill="#d97757" />
          <rect x="16.5" y="21" width="2.5" height="4.5" fill="#d97757" />
          <rect x="20.5" y="21" width="2.5" height="4.5" fill="#d97757" />
          <rect x="11" y="13" width="2.6" height="3.2" fill="#18181b" />
          <rect x="18.4" y="13" width="2.6" height="3.2" fill="#18181b" />
        </svg>
      );
    case 'wizard':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <polygon points="15,4 23,22 9,22" fill="#312e81" />
          <rect x="10" y="19" width="12" height="3" fill="#facc15" />
          <ellipse cx="16" cy="23" rx="12" ry="3" fill="#312e81" />
        </svg>
      );
    case 'chef':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <circle cx="11" cy="13" r="5" fill="#ffffff" />
          <circle cx="16" cy="10.5" r="5.5" fill="#ffffff" />
          <circle cx="21" cy="13" r="5" fill="#ffffff" />
          <rect x="9" y="16" width="14" height="8" rx="1.5" fill="#e2e8f0" />
        </svg>
      );
    case 'pirate':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <path d="M4 22l3-11c5-3 13-3 18 0l3 11H4Z" fill="#18181b" stroke="#facc15" strokeWidth="1.5" />
          <circle cx="16" cy="15.5" r="2.8" fill="#ffffff" />
          <line x1="13" y1="19" x2="19" y2="19" stroke="#ffffff" strokeWidth="1.5" />
        </svg>
      );
    case 'santa':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <path d="M7 22l7-14c4 1 8 5 11 10l-3 4H7Z" fill="#dc2626" />
          <rect x="5" y="20" width="18" height="4.5" rx="2.2" fill="#ffffff" />
          <circle cx="25" cy="19" r="3" fill="#ffffff" />
        </svg>
      );
    case 'sombrero':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <polygon points="16,7 22,20 10,20" fill="#fbbf24" />
          <rect x="11" y="17" width="10" height="2.8" fill="#22c55e" />
          <ellipse cx="16" cy="21" rx="13" ry="3.5" fill="#fbbf24" stroke="#ef4444" strokeWidth="1.8" />
        </svg>
      );
    case 'headphones':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <path d="M7 19v-3a9 9 0 0 1 18 0v3" stroke="#94a3b8" strokeWidth="2.8" />
          <rect x="4.5" y="16" width="4.5" height="8" rx="2" fill="#1e293b" stroke="#00f5d4" strokeWidth="1.4" />
          <rect x="23" y="16" width="4.5" height="8" rx="2" fill="#1e293b" stroke="#00f5d4" strokeWidth="1.4" />
        </svg>
      );
    case 'cat':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <polygon points="6,23 9,8 15,21" fill="#27272a" />
          <polygon points="8.5,20 10,12 13,19" fill="#f472b6" />
          <polygon points="26,23 23,8 17,21" fill="#27272a" />
          <polygon points="23.5,20 22,12 19,19" fill="#f472b6" />
        </svg>
      );
    case 'bunny':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <ellipse cx="11.5" cy="15" rx="3.5" ry="9.5" transform="rotate(-8 11.5 15)" fill="#ffffff" />
          <ellipse cx="11.5" cy="15.5" rx="1.6" ry="6" transform="rotate(-8 11.5 15.5)" fill="#f9a8d4" />
          <ellipse cx="20.5" cy="15" rx="3.5" ry="9.5" transform="rotate(8 20.5 15)" fill="#ffffff" />
          <ellipse cx="20.5" cy="15.5" rx="1.6" ry="6" transform="rotate(8 20.5 15.5)" fill="#f9a8d4" />
        </svg>
      );
    case 'frog':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <path d="M6 23a10 10 0 0 1 20 0H6Z" fill="#22c55e" />
          <circle cx="11" cy="12" r="4" fill="#22c55e" />
          <circle cx="21" cy="12" r="4" fill="#22c55e" />
          <circle cx="11" cy="12" r="2.4" fill="#ffffff" />
          <circle cx="21" cy="12" r="2.4" fill="#ffffff" />
          <circle cx="11.4" cy="12" r="1.2" fill="#09090b" />
          <circle cx="21.4" cy="12" r="1.2" fill="#09090b" />
        </svg>
      );
    case 'astronaut':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <circle cx="16" cy="17" r="10" fill="#f8fafc" />
          <ellipse cx="16" cy="16.5" rx="7" ry="5" fill="#f59e0b" />
          <ellipse cx="13.5" cy="14.5" rx="2.2" ry="1.2" fill="#fef3c7" opacity="0.8" />
        </svg>
      );
    case 'fire':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <path d="M16 5c4 5 8 9 8 15a8 8 0 1 1-16 0c0-4 2-7 4-9 0 2 1 3 2 3 0-4 1-6 2-9Z" fill="#f97316" />
          <path d="M16 12c2 3 4 5 4 9a4 4 0 1 1-8 0c0-3 2-5 4-9Z" fill="#fde047" />
        </svg>
      );
    case 'duck':
      return (
        <svg viewBox="0 0 32 32" className={className}>
          <ellipse cx="14.5" cy="19.5" rx="8" ry="5.5" fill="#facc15" />
          <circle cx="20" cy="13" r="5" fill="#facc15" />
          <rect x="23.5" y="12" width="5" height="3" rx="1.4" fill="#f97316" />
          <circle cx="21.2" cy="12" r="1.1" fill="#09090b" />
        </svg>
      );
    default:
      return null;
  }
}
