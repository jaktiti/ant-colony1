/**
 * Ant Colony — Dark Fantasy Forged Button Component
 * Beveled bronze/obsidian frame, subtle gothic corner rivets, metallic sheen on hover,
 * and engraved Cinzel display typography with accessible focus & touch targets.
 */

import React from 'react';

export type FantasyButtonVariant = 'gold' | 'amethyst' | 'emerald' | 'crimson' | 'iron';

interface FantasyButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: FantasyButtonVariant;
  size?: 'sm' | 'md' | 'lg' | 'banner';
  icon?: React.ReactNode;
  rightAdornment?: React.ReactNode;
  titleText?: string;
  subtitle?: string;
  'data-start'?: string;
}

const VARIANT_CLASSES: Record<
  FantasyButtonVariant,
  {
    btn: string;
    rivet: string;
    medallion: string;
    subtitle: string;
  }
> = {
  gold: {
    btn: 'df-btn-gold',
    rivet: 'bg-[#f2cc7e] shadow-[0_0_6px_rgba(242,204,126,0.75)]',
    medallion:
      'bg-[#261406]/85 border border-[#d6a348]/75 text-[#f7d894] shadow-[inset_0_1px_0_rgba(255,232,175,0.3)]',
    subtitle: 'text-amber-100/80',
  },
  amethyst: {
    btn: 'df-btn-amethyst',
    rivet: 'bg-[#caa7f0] shadow-[0_0_6px_rgba(190,148,238,0.65)]',
    medallion:
      'bg-[#130a1b]/85 border border-[#9d74c9]/70 text-[#d8bff7] shadow-[inset_0_1px_0_rgba(226,204,255,0.25)]',
    subtitle: 'text-purple-200/75',
  },
  emerald: {
    btn: 'df-btn-emerald',
    rivet: 'bg-[#86d8b5] shadow-[0_0_6px_rgba(116,208,168,0.65)]',
    medallion:
      'bg-[#081610]/85 border border-[#56a884]/70 text-[#a5ebd0] shadow-[inset_0_1px_0_rgba(180,248,220,0.25)]',
    subtitle: 'text-emerald-100/75',
  },
  crimson: {
    btn: 'df-btn-crimson',
    rivet: 'bg-[#ed9784] shadow-[0_0_6px_rgba(232,126,104,0.7)]',
    medallion:
      'bg-[#220707]/85 border border-[#c85e4c]/75 text-[#f7b5a6] shadow-[inset_0_1px_0_rgba(255,200,185,0.28)]',
    subtitle: 'text-rose-100/75',
  },
  iron: {
    btn: 'df-btn-iron',
    rivet: 'bg-[#a88a64]',
    medallion:
      'bg-[#110d0a]/85 border border-[#7c6143]/60 text-[#d9c09b] shadow-[inset_0_1px_0_rgba(230,200,155,0.18)]',
    subtitle: 'text-stone-400',
  },
};

export const FantasyButton: React.FC<FantasyButtonProps> = ({
  variant = 'gold',
  size = 'md',
  icon,
  rightAdornment,
  titleText,
  subtitle,
  children,
  className = '',
  type = 'button',
  ...rest
}) => {
  const theme = VARIANT_CLASSES[variant];
  const isBanner = size === 'banner';

  const sizeClasses =
    size === 'banner'
      ? 'w-full min-h-[68px] px-5 py-3.5'
      : size === 'lg'
        ? 'min-h-[50px] px-6 py-3 text-sm'
        : size === 'sm'
          ? 'min-h-[40px] px-3.5 py-2 text-xs'
          : 'min-h-[46px] px-5 py-2.5 text-sm';

  return (
    <button
      type={type}
      className={`group df-btn ${theme.btn} ${sizeClasses} cursor-pointer ${
        isBanner
          ? 'flex items-center justify-between gap-3.5 text-left'
          : 'inline-flex items-center justify-center gap-2.5 text-center'
      } ${className}`}
      {...rest}
    >
      {/* Animated forged metallic sheen on hover */}
      <span aria-hidden="true" className="df-btn-sheen" />

      {/* Four subtle forged gothic corner diamond rivets */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-[5px] left-[5px] w-[4px] h-[4px] rotate-45 opacity-80 ${theme.rivet}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-[5px] right-[5px] w-[4px] h-[4px] rotate-45 opacity-80 ${theme.rivet}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-[5px] left-[5px] w-[4px] h-[4px] rotate-45 opacity-80 ${theme.rivet}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-[5px] right-[5px] w-[4px] h-[4px] rotate-45 opacity-80 ${theme.rivet}`}
      />

      {isBanner ? (
        <>
          <div className="relative z-10 flex items-center gap-3.5 min-w-0">
            {icon && (
              <span
                className={`w-10 h-10 rounded flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${theme.medallion}`}
              >
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-[15px] font-bold tracking-[0.11em] uppercase leading-tight truncate">
                {titleText}
              </div>
              {subtitle && (
                <div className={`text-xs font-normal mt-0.5 leading-snug truncate ${theme.subtitle}`}>
                  {subtitle}
                </div>
              )}
            </div>
          </div>
          {rightAdornment && (
            <span className="relative z-10 shrink-0 opacity-80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:opacity-100">
              {rightAdornment}
            </span>
          )}
        </>
      ) : (
        <span className="relative z-10 inline-flex items-center justify-center gap-2 font-display font-bold tracking-[0.09em] uppercase whitespace-nowrap">
          {icon}
          <span>{children}</span>
          {rightAdornment}
        </span>
      )}
    </button>
  );
};
