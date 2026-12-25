import React from 'react';

export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="bc-surface min-h-[300px] rounded-2xl p-5 space-y-3 animate-pulse">
      <div className="h-4 w-1/3 rounded-md bg-[var(--bc-bg-elevated)]" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-3.5 w-full rounded-md bg-[var(--bc-bg-elevated)]" />
      ))}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bc-surface rounded-2xl p-8 sm:p-10 text-center max-w-lg mx-auto">
      <div className="w-12 h-12 mx-auto rounded-xl bg-gradient-to-br from-[#2684FF]/20 to-[#4DA3FF]/10 border border-[#2684FF]/25 text-[#4DA3FF] flex items-center justify-center mb-4">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="text-base font-semibold text-[var(--bc-text-primary)]">{title}</h3>
      <p className="text-sm text-[var(--bc-text-secondary)] mt-1.5 leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 bc-btn-primary inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
