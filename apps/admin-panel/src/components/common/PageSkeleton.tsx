interface PageSkeletonProps {
  variant?: 'cards' | 'table' | 'list' | 'shell';
  label?: string;
  compact?: boolean;
}

export function PageSkeleton({ variant = 'cards', label = 'Loading', compact = false }: PageSkeletonProps) {
  return (
    <div className={compact ? '' : 'page'} role="status" aria-live="polite" aria-busy="true" aria-label={label}>
      {!compact && <div className="skeleton mb-3 h-3 w-24" />}
      {!compact && <div className="skeleton mb-6 h-10 w-64" />}
      {variant === 'cards' && (
        <div className="grid gap-4 md:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="rounded-lg bg-white p-4 shadow">
              <div className="skeleton h-3 w-20" />
              <div className="skeleton mt-3 h-7 w-16" />
            </div>
          ))}
        </div>
      )}
      {variant === 'table' && (
        <div className="rounded-lg bg-white p-4 shadow">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="skeleton mb-3 h-8 w-full" />
          ))}
        </div>
      )}
      {variant === 'list' && (
        <div className="space-y-3">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="skeleton h-16 w-full rounded-lg" />
          ))}
        </div>
      )}
      {variant === 'shell' && (
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="skeleton h-28 rounded-lg" />
          ))}
        </div>
      )}
    </div>
  );
}
