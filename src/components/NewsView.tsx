import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Newspaper,
  X,
} from './AppIcons';
import { formatThaiDateTimeShort } from '../lib/benchamaData';
import {
  getPreviewCarouselNews,
  getRecentNews,
  SOCIAL_LINKS,
  type NewsItem,
  type NewsSource,
} from '../lib/benchamaNews';
import { ViewportPortal } from './ViewportPortal';

export function HomeNewsSection({
  onOpenSource,
}: {
  onOpenSource: (source: NewsSource) => void;
}) {
  const items = getPreviewCarouselNews();
  const [index, setIndex] = useState(0);
  const [detailItem, setDetailItem] = useState<NewsItem | null>(null);

  useEffect(() => {
    if (items.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [items.length]);

  const current = items[index % Math.max(1, items.length)];

  return (
    <section className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onOpenSource('council')}
          className="benchama-card px-4 py-3.5 text-left hover:bg-[#f8fbff] active:scale-[0.98] transition cursor-pointer flex items-center gap-2.5"
        >
          <span className="w-9 h-9 rounded-full bg-[#eef5ff] text-[var(--app-accent)] flex items-center justify-center shrink-0">
            <Newspaper className="w-4.5 h-4.5" />
          </span>
          <span className="text-[13.5px] font-bold text-[#1e293b] leading-tight">
            ข่าวสารจากสภานักเรียน
          </span>
        </button>
        <button
          type="button"
          onClick={() => onOpenSource('school')}
          className="benchama-card px-4 py-3.5 text-left hover:bg-[#f8fbff] active:scale-[0.98] transition cursor-pointer flex items-center gap-2.5"
        >
          <span className="w-9 h-9 rounded-full bg-[#fef9c3] text-[#b45309] flex items-center justify-center shrink-0">
            <Newspaper className="w-4.5 h-4.5" />
          </span>
          <span className="text-[13.5px] font-bold text-[#1e293b] leading-tight">
            ข่าวสารเบญจม
          </span>
        </button>
      </div>

      {current && (
        <div className="benchama-card px-4 py-3.5 flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold text-[var(--app-accent)] mb-0.5">
              {current.source === 'council' ? 'สภานักเรียนฯ' : 'โรงเรียนเบญจมราชูทิศ'} · {index + 1}/{items.length}
            </p>
            <p className="text-[13.5px] font-semibold text-[#1e293b] truncate">
              {current.title}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setDetailItem(current)}
              aria-label="ดูรายละเอียดข่าว"
              className="w-8 h-8 rounded-full bg-[#f1f5f9] text-[#475569] flex items-center justify-center cursor-pointer active:scale-95"
            >
              <AlertCircle className="w-4 h-4" />
            </button>
            <a
              href={current.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="เปิดโพสต์ข่าว"
              className="w-8 h-8 rounded-full bg-[var(--app-accent)] text-white flex items-center justify-center active:scale-95"
            >
              <ChevronRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      )}

      {detailItem && (
        <ViewportPortal lockScroll>
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setDetailItem(null)}
            className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card w-full max-w-[380px] p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[16.5px] font-bold text-[#1e293b] leading-snug">
                  {detailItem.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setDetailItem(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[12px] text-[#64748b]">
                เผยแพร่เมื่อ {formatThaiDateTimeShort(detailItem.dateIso)}
              </p>
              <p className="text-[14px] text-[#334155] leading-relaxed">
                {detailItem.summary}
              </p>
              <a
                href={detailItem.url}
                target="_blank"
                rel="noopener noreferrer"
                className="benchama-primary-btn w-full h-10 text-[13.5px] font-bold flex items-center justify-center gap-1.5"
              >
                <span>เปิดอ่านต้นฉบับ</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        </ViewportPortal>
      )}
    </section>
  );
}

export function NewsModal({
  source,
  onClose,
}: {
  source: NewsSource;
  onClose: () => void;
}) {
  const [showSocialPicker, setShowSocialPicker] = useState(false);
  const items = getRecentNews(source, 15);
  const title =
    source === 'council' ? 'ข่าวสารจากสภานักเรียน' : 'ข่าวสารเบญจม';

  return (
    <ViewportPortal lockScroll>
      <div className="fixed inset-0 z-[95] benchama-backdrop flex flex-col">
        <header
          className="px-4 sm:px-6 pb-3 shrink-0"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <div className="max-w-[700px] mx-auto flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="ย้อนกลับ"
              className="w-11 h-11 rounded-full bg-white/95 shadow-[0_6px_18px_rgba(15,23,42,0.1)] flex items-center justify-center text-[#1e293b] cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="text-center min-w-0">
              <h1 className="text-[18px] font-bold text-[#1e293b] truncate">{title}</h1>
              <p className="text-[11.5px] text-[#5f7690]">ข่าวสารล่าสุดภายใน 15 วัน</p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (source === 'council') {
                  setShowSocialPicker(true);
                } else {
                  window.open(SOCIAL_LINKS.school.facebook, '_blank', 'noopener,noreferrer');
                }
              }}
              className="h-9 px-3.5 rounded-full bg-[var(--app-accent)] text-white text-[12.5px] font-bold shrink-0 cursor-pointer"
            >
              ดูทั้งหมด
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-16 benchama-bottom-fade">
          <div className="max-w-[700px] mx-auto space-y-3 pt-1">
            {items.length === 0 ? (
              <div className="min-h-[48vh] flex flex-col items-center justify-center text-center text-[#64748b]">
                <Newspaper className="w-10 h-10 mb-2 text-[#94a3b8]" strokeWidth={1.6} />
                <p className="text-[15px] font-semibold">ไม่มีข่าวสารใหม่ใน 15 วันที่ผ่านมา</p>
              </div>
            ) : (
              items.map((item) => (
                <article key={item.id} className="benchama-card p-5 space-y-2">
                  <p className="text-[11.5px] font-medium text-[#64748b]">
                    {formatThaiDateTimeShort(item.dateIso)}
                  </p>
                  <h3 className="text-[16px] font-bold text-[#1e293b] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[13.5px] text-[#475569] leading-relaxed">
                    {item.summary}
                  </p>
                  <div className="pt-1">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[13px] font-bold text-[var(--app-accent)]"
                    >
                      <span>เปิดดูโพสต์บน Facebook</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>

        {showSocialPicker && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setShowSocialPicker(false)}
            className="fixed inset-0 z-[105] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card w-full max-w-[340px] p-5 space-y-2.5"
            >
              <h3 className="text-[17px] font-bold text-[#1e293b] text-center mb-1">
                เลือกช่องทางของสภานักเรียน
              </h3>
              {(
                [
                  { label: 'Instagram', url: SOCIAL_LINKS.council.instagram },
                  { label: 'Facebook', url: SOCIAL_LINKS.council.facebook },
                  { label: 'TikTok', url: SOCIAL_LINKS.council.tiktok },
                ] as const
              ).map((ch) => (
                <a
                  key={ch.label}
                  href={ch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-11 rounded-full bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#1e293b] text-[14.5px] font-bold flex items-center justify-center gap-2"
                >
                  <span>{ch.label}</span>
                  <ExternalLink className="w-4 h-4 text-[#64748b]" />
                </a>
              ))}
              <button
                type="button"
                onClick={() => setShowSocialPicker(false)}
                className="w-full h-10 rounded-full text-[13.5px] font-medium text-[#64748b] cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </div>
        )}
      </div>
    </ViewportPortal>
  );
}
