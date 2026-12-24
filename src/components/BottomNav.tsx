import { memo } from 'react';
import { SearchUicon } from './Uicons';

export type AppTab = 'home' | 'feed' | 'search' | 'id';

interface BottomNavProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  spriteClass?: string;
}> = [
  { id: 'home', label: 'หน้าหลัก', spriteClass: 'benchama-nav-sprite--home' },
  { id: 'feed', label: 'ฟีดงาน', spriteClass: 'benchama-nav-sprite--feed' },
  { id: 'search', label: 'ค้นหาผู้ใช้' },
  { id: 'id', label: 'BenchamaID', spriteClass: 'benchama-nav-sprite--id' },
];

export const BottomNav = memo(function BottomNav({
  activeTab,
  onChange,
}: BottomNavProps) {
  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeTab)
  );

  return (
    <div
      className="fixed bottom-3.5 sm:bottom-5 left-1/2 -translate-x-1/2 z-40 px-4 w-full max-w-[344px]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <nav
        aria-label="เมนูหลัก"
        className="benchama-dock relative p-1.5"
      >
        {/* Sliding capsule track aligned 1:1 with the 4-column grid (pure % transform for reliable Safari/Chrome spring animation) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-1.5"
        >
          <span
            className="block h-full w-1/4 rounded-full bg-[#eff1f4]"
            style={{
              transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
              transition: 'transform 440ms cubic-bezier(0.22, 1.28, 0.36, 1)',
              willChange: 'transform',
            }}
          />
        </div>

        <div className="relative z-10 grid grid-cols-4 items-center">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                title={item.label}
                className={`relative h-[46px] rounded-full flex items-center justify-center text-[#16191d] transition-[transform,opacity] duration-200 active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1477ff]/40 cursor-pointer ${
                  isActive ? 'opacity-100' : 'opacity-[0.45] hover:opacity-75'
                }`}
              >
                {item.id === 'search' ? (
                  <SearchUicon
                    strokeWidth={2.55}
                    className="w-[21px] h-[21px]"
                  />
                ) : (
                  <span
                    className={`benchama-nav-sprite ${item.spriteClass}`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
});
