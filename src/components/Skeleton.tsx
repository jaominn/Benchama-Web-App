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

export function NewsHeroSkeleton({ fillHeight = false }: { fillHeight?: boolean }) {
  return (
    <div
      className={`relative benchama-card overflow-hidden flex flex-col ${
        fillHeight
          ? 'h-[352px] sm:h-[376px] md:h-auto md:flex-1 md:min-h-[344px]'
          : 'h-[352px] sm:h-[376px] md:h-[396px] lg:h-[412px]'
      }`}
      aria-busy="true"
      aria-label="กำลังโหลดข่าวสาร"
    >
      <div className="relative flex-1 min-h-0 flex flex-col justify-end benchama-shimmer">
        <div className="absolute top-3 left-3 h-6 w-24 rounded-full bg-white/80" />
        <div className="relative z-10 pt-24 px-5 pb-3 -mb-px benchama-smooth-white-fade">
          <div className="h-[106px] sm:h-[112px] flex flex-col justify-end gap-2">
            <SkeletonLine className="h-3 w-24" />
            <SkeletonLine className="h-4.5 w-4/5" />
            <SkeletonLine className="h-4.5 w-3/5" />
            <SkeletonLine className="h-3 w-full" />
          </div>
        </div>
      </div>
      <div className="relative z-20 -mt-[2px] bg-white px-5 pt-[6px] pb-3.5 flex items-center justify-center gap-1.5 shrink-0">
        <SkeletonLine className="h-1.5 w-5" />
        <SkeletonLine className="h-1.5 w-1.5" />
        <SkeletonLine className="h-1.5 w-1.5" />
      </div>
    </div>
  );
}

export function NewsCardSkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="กำลังโหลดรายการข่าว">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="benchama-card overflow-hidden">
          <div className="w-full h-[180px] sm:h-[210px] benchama-shimmer" />
          <div className="p-4 sm:p-5 space-y-2.5">
            <SkeletonLine className="h-3 w-28" />
            <SkeletonLine className="h-4.5 w-5/6" />
            <SkeletonLine className="h-3 w-full" />
            <SkeletonLine className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProfileCardSkeleton() {
  return (
    <div className="w-full max-w-[380px] space-y-4" aria-busy="true" aria-label="กำลังโหลดการ์ด BenchamaID">
      <div className="benchama-card rounded-[28px] p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <SkeletonLine className="h-4 w-24" />
          <div className="w-9 h-9 rounded-full benchama-shimmer" />
        </div>
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full benchama-shimmer shrink-0" />
          <div className="flex-1 space-y-2.5">
            <SkeletonLine className="h-5 w-3/4" />
            <SkeletonLine className="h-3.5 w-1/2" />
            <SkeletonLine className="h-3 w-2/5" />
          </div>
        </div>
        <div className="pt-2 space-y-2">
          <SkeletonLine className="h-3 w-full" />
          <SkeletonLine className="h-3 w-4/5" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="h-12 rounded-full benchama-shimmer" />
        <div className="h-12 rounded-full benchama-shimmer" />
      </div>
    </div>
  );
}
