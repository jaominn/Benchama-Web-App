import { useState } from 'react';
import { ChevronRight, Download, Plus, Share2, X } from './AppIcons';
import { useAppLanguage } from '../lib/benchamaI18n';
import { usePWAInstall } from '../lib/usePWAInstall';
import { ViewportPortal } from './ViewportPortal';

export function AddToHomeScreenBanner() {
  const { t } = useAppLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  // Automatically hide whenever the app is already launched from / added to the Home Screen
  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        const accepted = await install();
        if (!accepted) {
          setShowGuide(false);
        }
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleAction}
        disabled={installing}
        aria-label={t('เพิ่มแอปนี้ไปยังหน้าจอหลัก', 'Add this app to Home Screen')}
        className="group w-full text-left benchama-card animate-benchama-card px-4 py-3.5 sm:px-5 sm:py-4 flex items-center gap-3.5 hover:bg-[#fafcff] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-70"
      >
        <span className="w-[44px] h-[44px] rounded-full bg-[#eef5ff] text-[var(--app-accent)] flex items-center justify-center shrink-0">
          {isInstallable ? (
            <Download className="w-5 h-5" strokeWidth={2.2} />
          ) : (
            <Plus className="w-5 h-5" strokeWidth={2.4} />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] sm:text-[15px] font-bold text-[#1e293b] leading-snug truncate">
            {t('เพิ่มแอปนี้ไปยังหน้าจอหลัก', 'Add this app to Home Screen')}
          </p>
          <p className="text-[12.5px] text-[#5c6d80] leading-snug truncate mt-0.5">
            {isInstallable
              ? t(
                  'แตะเพื่อติดตั้ง BenchamaID ไว้บนหน้าจอหลักของคุณ',
                  'Tap to install BenchamaID directly on your Home Screen'
                )
              : t(
                  'เปิดใช้งานได้รวดเร็วเต็มหน้าจอเหมือนแอปจริง',
                  'Launch full-screen right from your Home Screen'
                )}
          </p>
        </div>

        <span className="h-9 px-3.5 rounded-full bg-[#eef5ff] group-hover:bg-[#dfeaff] text-[var(--app-accent)] text-[12.5px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors">
          <span>
            {installing
              ? t('กำลังเพิ่ม…', 'Adding…')
              : isInstallable
                ? t('เพิ่มแอป', 'Install')
                : t('วิธีเพิ่ม', 'How to')}
          </span>
          <ChevronRight className="w-3.5 h-3.5" />
        </span>
      </button>

      {showGuide && (
        <ViewportPortal lockScroll>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('วิธีเพิ่มแอปไปยังหน้าจอหลัก', 'Add to Home Screen guide')}
            onClick={() => setShowGuide(false)}
            className="fixed inset-0 z-[120] bg-slate-900/45 backdrop-blur-[4px] flex items-end sm:items-center justify-center p-4 sm:p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card w-full max-w-[400px] p-5 sm:p-6 space-y-4 animate-benchama-card"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-[17.5px] font-bold text-[#1e293b] leading-snug">
                    {t('เพิ่มแอปนี้ไปยังหน้าจอหลัก', 'Add to Home Screen')}
                  </h3>
                  <p className="text-[12.5px] text-[#64748b] mt-0.5">
                    {isIOS
                      ? t('สำหรับ iPhone / iPad (Safari)', 'For iPhone / iPad (Safari)')
                      : t('สำหรับเบราว์เซอร์บนมือถือหรือคอมพิวเตอร์', 'For mobile or desktop browsers')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label={t('ปิด', 'Close')}
                  className="w-10 h-10 rounded-full bg-[#f8fafc] hover:bg-[#eef2f6] border border-slate-200/90 text-[#334155] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-2.5 text-[13.5px] text-[#334155] leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#eef5ff] text-[var(--app-accent)] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      1
                    </span>
                    <span>
                      {t('แตะปุ่ม ', 'Tap the ')}
                      <strong className="font-bold text-[#1e293b] inline-flex items-center gap-1 align-middle">
                        <Share2 className="w-3.5 h-3.5 text-[var(--app-accent)] inline" />
                        <span>{t('แชร์ (Share)', 'Share')}</span>
                      </strong>
                      {t(' ที่แถบเมนูด้านล่างของ Safari', ' button in the Safari toolbar')}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#eef5ff] text-[var(--app-accent)] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      2
                    </span>
                    <span>
                      {t('เลื่อนลงแล้วเลือก ', 'Scroll down and tap ')}
                      <strong className="font-bold text-[#1e293b]">
                        {t('เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)', 'Add to Home Screen')}
                      </strong>
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#eef5ff] text-[var(--app-accent)] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      3
                    </span>
                    <span>
                      {t('แตะ ', 'Tap ')}
                      <strong className="font-bold text-[#1e293b]">
                        {t('เพิ่ม (Add)', 'Add')}
                      </strong>
                      {t(' มุมขวาบน จากนั้นเปิดแอปจากหน้าจอหลักได้เลย', ' in the top-right corner, then open BenchamaID from your Home Screen')}
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 text-[13.5px] text-[#334155] leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#eef5ff] text-[var(--app-accent)] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      1
                    </span>
                    <span>
                      {t('แตะเมนูเบราว์เซอร์ ', 'Open your browser menu ')}
                      <strong className="font-bold text-[#1e293b]">(⋮)</strong>
                      {t(' หรือไอคอนติดตั้งที่แถบที่อยู่เว็บ', ' or the install icon in the address bar')}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#eef5ff] text-[var(--app-accent)] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      2
                    </span>
                    <span>
                      {t('เลือก ', 'Select ')}
                      <strong className="font-bold text-[#1e293b]">
                        {t('เพิ่มลงในหน้าจอหลัก / ติดตั้งแอป', 'Add to Home Screen / Install app')}
                      </strong>
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#eef5ff] text-[var(--app-accent)] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      3
                    </span>
                    <span>
                      {t('ยืนยันการติดตั้ง เพื่อเปิดใช้งาน BenchamaID จากหน้าจอหลักได้ทันที', 'Confirm to pin BenchamaID straight to your Home Screen')}
                    </span>
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="benchama-primary-btn w-full h-11 text-[14px] font-bold cursor-pointer"
              >
                {t('เข้าใจแล้ว', 'Got it')}
              </button>
            </div>
          </div>
        </ViewportPortal>
      )}
    </>
  );
}
