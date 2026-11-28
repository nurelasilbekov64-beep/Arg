export type AvatarId = 'bolt' | 'star' | 'shield' | 'rocket' | 'prism' | 'compass';

export const AVATAR_OPTIONS: {
  id: AvatarId;
  label: string;
  gradient: string;
}[] = [
  {
    id: 'bolt',
    label: 'Молния',
    gradient: 'from-[#00e5ff] to-[#2563eb]',
  },
  {
    id: 'star',
    label: 'Звезда',
    gradient: 'from-[#ffd154] to-[#f97316]',
  },
  {
    id: 'shield',
    label: 'Щит',
    gradient: 'from-[#22ff99] to-[#059669]',
  },
  {
    id: 'rocket',
    label: 'Ракета',
    gradient: 'from-[#ff47e6] to-[#db2777]',
  },
  {
    id: 'prism',
    label: 'Кристалл',
    gradient: 'from-[#a855f7] to-[#6366f1]',
  },
  {
    id: 'compass',
    label: 'Компас',
    gradient: 'from-[#38bdf8] to-[#c026d3]',
  },
];

export function AvatarBadge({
  avatarId,
  size = 'md',
}: {
  avatarId: AvatarId;
  size?: 'sm' | 'md' | 'lg';
}) {
  const meta = AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];
  const dim =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg'
      : size === 'lg'
        ? 'h-12 w-12 rounded-xl'
        : 'h-10 w-10 rounded-lg';
  const iconDim =
    size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br ${meta.gradient} text-white shadow-[0_0_12px_rgba(0,229,255,0.28)] ${dim}`}
    >
      {avatarId === 'bolt' && (
        <svg className={iconDim} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      )}
      {avatarId === 'star' && (
        <svg className={iconDim} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      )}
      {avatarId === 'shield' && (
        <svg className={iconDim} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      )}
      {avatarId === 'rocket' && (
        <svg className={iconDim} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
          <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
        </svg>
      )}
      {avatarId === 'prism' && (
        <svg className={iconDim} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 22 9 18 21 6 21 2 9 12 2" />
        </svg>
      )}
      {avatarId === 'compass' && (
        <svg className={iconDim} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
        </svg>
      )}
    </span>
  );
}
