import React from 'react';
import { triggerHaptic, type HapticPattern } from '../utils/haptics';

interface GameBtnProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'gold' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  haptic?: HapticPattern | false;
}

export const GameBtn: React.FC<GameBtnProps> = ({
  variant = 'default',
  size = 'md',
  haptic = 'tap',
  className = '',
  onClick,
  children,
  ...rest
}) => {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-xl font-medium select-none transition-all duration-100 active:scale-[0.95] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0';

  const sizeCls =
    size === 'sm'
      ? 'min-h-[36px] px-3 py-1.5 text-xs'
      : size === 'lg'
        ? 'min-h-[48px] px-5 py-3 text-sm font-bold'
        : 'min-h-[42px] px-3.5 py-2 text-xs sm:text-sm';

  const varCls =
    variant === 'gold'
      ? 'bg-gradient-to-b from-[#e6c35c] to-[#b58d1e] text-[#11151c] font-bold shadow-[0_2px_10px_rgba(212,175,55,0.25)] border border-[#f3d473]/50'
      : variant === 'danger'
        ? 'bg-[#4c1919] text-red-100 border border-red-800/70 hover:bg-[#5e2020]'
        : variant === 'ghost'
          ? 'bg-transparent text-[#94a3b8] border border-transparent hover:text-[#e2e8f0]'
          : 'bg-[#1e2631] text-[#e2e8f0] border border-[#2f3c4d] hover:border-[#d4af37]/60';

  return (
    <button
      type="button"
      className={`${base} ${sizeCls} ${varCls} ${className}`}
      onClick={(e) => {
        if (haptic !== false) triggerHaptic(haptic);
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </button>
  );
};

export const PanelCard: React.FC<{
  title?: React.ReactNode;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, rightSlot, children, className = '' }) => (
  <section
    className={`rounded-2xl border border-[#283342] bg-[#141a22] p-3.5 sm:p-4 shadow-sm ${className}`}
  >
    {(title || rightSlot) && (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-[#232d3a] pb-3">
        <div className="min-w-[200px] flex-1">
          {title && (
            <h3 className="text-sm sm:text-base font-bold text-[#f3d473] tracking-wide leading-snug">
              {title}
            </h3>
          )}
          {subtitle && (
            <p className="text-[11px] sm:text-xs text-[#8b9bb0] mt-1 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
        {rightSlot && <div className="shrink-0 max-w-full">{rightSlot}</div>}
      </div>
    )}
    {children}
  </section>
);
