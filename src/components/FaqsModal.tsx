import { useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight } from './AppIcons';
import { BENCHAMA_FAQS, type FaqEntry } from '../lib/benchamaFaqs';
import { ViewportPortal } from './ViewportPortal';

export function FaqsModal({ onClose }: { onClose: () => void }) {
  const [selected, setSelected] = useState<FaqEntry | null>(null);

  return (
    <ViewportPortal lockScroll>
      <div className="fixed inset-0 z-[100] benchama-backdrop flex flex-col">
        <header
          className="px-4 sm:px-6 pb-3 shrink-0"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <div className="max-w-[680px] mx-auto flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => (selected ? setSelected(null) : onClose())}
              aria-label="ย้อนกลับ"
              className="w-11 h-11 rounded-full bg-white/95 shadow-[0_6px_18px_rgba(15,23,42,0.1)] flex items-center justify-center text-[#1e293b] cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h1 className="text-[18px] font-bold text-[#1e293b] truncate">
              {selected ? 'วิธีแก้ไขปัญหา' : 'คำถามที่พบบ่อย (FAQs)'}
            </h1>
            <div className="w-11 h-11 shrink-0" />
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-28 benchama-bottom-fade">
          <div className="max-w-[680px] mx-auto space-y-3 pt-1">
            {selected ? (
              <div className="benchama-card p-6 space-y-4">
                <span className="inline-block text-[11.5px] font-bold px-3 py-1 rounded-full bg-[#eef5ff] text-[var(--app-accent)]">
                  {selected.category}
                </span>
                <h2 className="text-[18px] font-bold text-[#1e293b] leading-snug">
                  {selected.question}
                </h2>
                <p className="text-[14.5px] text-[#334155] leading-relaxed">
                  {selected.answer}
                </p>
                <div className="pt-2 space-y-2">
                  <p className="text-[13.5px] font-bold text-[#1e293b]">ขั้นตอนการแก้ไข</p>
                  <ol className="list-decimal pl-5 space-y-1.5 text-[14px] text-[#475569] leading-relaxed">
                    {selected.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                </div>
              </div>
            ) : (
              BENCHAMA_FAQS.map((faq) => (
                <button
                  key={faq.id}
                  type="button"
                  onClick={() => setSelected(faq)}
                  className="benchama-card w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-[#f8fbff] active:scale-[0.985] transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-bold text-[var(--app-accent)]">
                      {faq.category}
                    </p>
                    <p className="text-[15px] font-bold text-[#1e293b] mt-0.5 leading-snug">
                      {faq.question}
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                </button>
              ))
            )}
          </div>
        </div>

        {/* Sticky floating report button at bottom */}
        <div
          className="fixed inset-x-0 bottom-0 px-5 pt-3 pointer-events-none flex justify-center"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
        >
          <a
            href="#google-forms-report"
            onClick={(e) => {
              e.preventDefault();
            }}
            className="pointer-events-auto benchama-primary-btn h-12 px-7 flex items-center gap-2 text-[14.5px] font-bold shadow-[0_12px_28px_var(--app-accent-shadow)]"
            title="จะเชื่อมต่อลิงก์ Google Forms ภายหลัง"
          >
            <AlertCircle className="w-5 h-5" />
            <span>แจ้งปัญหา (Google Forms)</span>
          </a>
        </div>
      </div>
    </ViewportPortal>
  );
}
