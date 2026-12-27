export function SkeletonLine({ className = 'h-3.5 w-full' }: { className?: string }) {
  return <div className={`benchama-shimmer rounded-full ${className}`} aria-hidden="true" />;
}

export function SkeletonCard({ rows = 3 }: { rows?: number }) {
  return (
    <div className="benchama-card p-5 space-y-3" aria-hidden="true">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full benchama-shimmer shrink-0" />
        <div className="flex-1 space-y-2">
          <SkeletonLine className="h-3.5 w-2/5" />
          <SkeletonLine className="h-2.5 w-1/4" />
        </div>
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonLine
          key={i}
          className={`h-3 ${i === rows - 1 ? 'w-3/5' : 'w-full'}`}
        />
      ))}
    </div>
  );
}

export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="กำลังโหลดข้อมูล">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} rows={2} />
      ))}
    </div>
  );
}
