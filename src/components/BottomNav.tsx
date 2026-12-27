import { memo } from 'react';
import { Send } from './AppIcons';
import { useAppLanguage } from '../lib/benchamaI18n';
import { SearchUicon } from './Uicons';

export type AppTab = 'home' | 'feed' | 'dm' | 'search' | 'id';

interface BottomNavProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
  unreadDmCount?: number;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  labelTh: string;
  labelEn: string;
  spriteClass?: string;
}> = [
  { id: 'home', labelTh: 'หน้าหลัก', labelEn: 'Home', spriteClass: 'benchama-nav-sprite--home' },
  { id: 'feed', labelTh: 'งานที่แชร์ร่วมกัน', labelEn: 'Shared Tasks', spriteClass: 'benchama-nav-sprite--feed' },
  { id: 'dm', labelTh: 'ข้อความ', labelEn: 'Messages' },
  { id: 'search', labelTh: 'สำรวจ', labelEn: 'Explore' },
  { id: 'id', labelTh: 'BenchamaID', labelEn: 'BenchamaID', spriteClass: 'benchama-nav-sprite--id' },
];

export const BottomNav = memo(function BottomNav({
  activeTab,
  onChange,
  unreadDmCount = 0,
}: BottomNavProps) {
  const { t } = useAppLanguage();
  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeTab)
  );

  return (
    <div
      className="fixed bottom-3.5 sm:bottom-5 left-1/2 -translate-x-1/2 z-40 px-4 w-full max-w-[392px] md:max-w-[432px]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <nav
        aria-label={t('เมนูหลัก', 'Main navigation')}
        className="benchama-dock relative p-1.5"
      >
        {/* Sliding capsule track aligned 1:1 with the 5-column grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-1.5"
        >
          <span
            className="block h-full w-1/5 rounded-full bg-[#eff1f4]"
            style={{
              transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
              transition: 'transform 440ms cubic-bezier(0.22, 1.28, 0.36, 1)',
              willChange: 'transform',
            }}
          />
        </div>

        <div className="relative z-10 grid grid-cols-5 items-center">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const label = t(item.labelTh, item.labelEn);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                aria-label={label}
                aria-current={isActive ? 'page' : undefined}
                title={label}
                className={`relative h-[46px] rounded-full flex items-center justify-center text-[#16191d] transition-[transform,opacity] duration-200 active:scale-[0.93] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1477ff]/40 cursor-pointer ${
                  isActive ? 'opacity-100' : 'opacity-[0.45] hover:opacity-75'
                }`}
              >
                {item.id === 'dm' ? (
                  <span className="relative inline-flex items-center justify-center">
                    <Send
                      strokeWidth={2.25}
                      className="w-[20px] h-[20px] -translate-x-[1px] translate-y-[0.5px]"
                    />
                    {unreadDmCount > 0 && (
                      <span
                        aria-label={t(
                          `${unreadDmCount} ข้อความยังไม่อ่าน`,
                          `${unreadDmCount} unread messages`
                        )}
                        className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#ef4444] text-white text-[10px] font-bold leading-none flex items-center justify-center ring-2 ring-white tabular-nums"
                      >
                        {unreadDmCount > 9 ? '9+' : unreadDmCount}
                      </span>
                    )}
                  </span>
                ) : item.id === 'search' ? (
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
