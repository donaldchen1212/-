import React from 'react';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'normal' | 'gold' | 'green' | 'red';
}

export const ToastBar: React.FC<{ toasts: ToastMessage[]; onDismiss: (id: number) => void }> = ({
  toasts,
  onDismiss,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-14 z-50 flex flex-col items-center gap-1.5 px-3">
      {toasts.map((t) => {
        const toneCls =
          t.tone === 'gold'
            ? 'border-[#d4af37] bg-[#2a220e]/95 text-[#f3d473]'
            : t.tone === 'green'
              ? 'border-emerald-500/70 bg-emerald-950/95 text-emerald-200'
              : t.tone === 'red'
                ? 'border-rose-500/70 bg-rose-950/95 text-rose-200'
                : 'border-[#334155] bg-[#141a22]/95 text-[#e2e8f0]';
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onDismiss(t.id)}
            className={`pointer-events-auto max-w-sm rounded-xl border px-3.5 py-2 text-xs font-bold shadow-lg backdrop-blur-md transition-all active:scale-95 ${toneCls}`}
          >
            {t.text}
          </button>
        );
      })}
    </div>
  );
};
