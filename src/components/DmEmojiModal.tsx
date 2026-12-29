import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Pencil, RotateCcw, X } from './AppIcons';
import {
  DEFAULT_QUICK_EMOJIS,
  EMOJI_GROUPS,
  getUserReactionPrefs,
  recordRecentEmoji,
  resetQuickEmojis,
  saveQuickEmojis,
  subscribeReactionPrefs,
  type UserReactionPrefs,
} from '../lib/benchamaReactions';
import { ViewportPortal } from './ViewportPortal';

interface DmEmojiModalProps {
  currentAccountId: string;
  mode: 'insert' | 'react';
  activeEmoji?: string | null;
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

const SHORT_GROUP_LABELS: Record<string, string> = {
  ความรู้สึก: 'ความรู้สึก',
  หัวใจและมือ: 'หัวใจ/มือ',
  สัตว์และธรรมชาติ: 'สัตว์/ธรรมชาติ',
  อาหารและขนม: 'อาหาร',
  การเรียนและกิจกรรม: 'การเรียน',
  ปาร์ตี้และสัญลักษณ์: 'ปาร์ตี้',
};

export function DmEmojiModal({
  currentAccountId,
  mode,
  activeEmoji = null,
  onSelect,
  onClose,
}: DmEmojiModalProps) {
  const [prefs, setPrefs] = useState<UserReactionPrefs>(() =>
    getUserReactionPrefs(currentAccountId)
  );
  const [isEditingQuick, setIsEditingQuick] = useState(false);
  const [draftQuick, setDraftQuick] = useState<string[]>(prefs.quickEmojis);
  const [editingSlotIdx, setEditingSlotIdx] = useState(0);
  const [customEmoji, setCustomEmoji] = useState('');
  const [activeGroup, setActiveGroup] = useState<string>('all');
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setPrefs(getUserReactionPrefs(currentAccountId));
    return subscribeReactionPrefs(currentAccountId, setPrefs);
  }, [currentAccountId]);

  useEffect(() => {
    if (!savedToast) return;
    const t = window.setTimeout(() => setSavedToast(false), 1800);
    return () => window.clearTimeout(t);
  }, [savedToast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleChoose = (emoji: string) => {
    const clean = emoji.trim();
    if (!clean) return;
    recordRecentEmoji(currentAccountId, clean);
    onSelect(clean);
    if (mode === 'react') {
      onClose();
    }
  };

  const handleReplaceDraftSlot = (emoji: string) => {
    const clean = emoji.trim();
    if (!clean) return;
    setDraftQuick((prev) => {
      const next = [...prev];
      const existingAt = next.indexOf(clean);
      if (existingAt >= 0 && existingAt !== editingSlotIdx) {
        const temp = next[editingSlotIdx];
        next[editingSlotIdx] = clean;
        next[existingAt] = temp;
      } else {
        next[editingSlotIdx] = clean;
      }
      return next;
    });
    setEditingSlotIdx((prev) => (prev + 1) % 4);
    setCustomEmoji('');
  };

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = customEmoji.trim();
    if (!clean) return;
    if (isEditingQuick) {
      handleReplaceDraftSlot(clean);
    } else {
      handleChoose(clean);
      setCustomEmoji('');
    }
  };

  const handleSaveQuick = () => {
    const saved = saveQuickEmojis(currentAccountId, draftQuick);
    setPrefs(saved);
    setIsEditingQuick(false);
    setSavedToast(true);
  };

  const handleResetQuick = () => {
    const saved = resetQuickEmojis(currentAccountId);
    setPrefs(saved);
    setDraftQuick(DEFAULT_QUICK_EMOJIS);
  };

  const visibleGroups =
    activeGroup === 'all'
      ? EMOJI_GROUPS
      : EMOJI_GROUPS.filter((g) => g.label === activeGroup);

  const recentFiltered = prefs.recentEmojis
    .filter((e) => !prefs.quickEmojis.includes(e))
    .slice(0, 2);

  return (
    <ViewportPortal lockScroll>
      <div
        className="fixed inset-0 z-[90] bg-slate-900/42 backdrop-blur-[3px] flex items-end sm:items-center justify-center sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={isEditingQuick ? 'แก้ไขอีโมจิด่วน' : 'เลือกอีโมจิ'}
        onClick={onClose}
      >
        <div
          className="benchama-card animate-benchama-modal w-full max-w-[420px] max-h-[82dvh] rounded-t-[28px] sm:rounded-[28px] flex flex-col p-5 sm:p-6 overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Mobile handle */}
          <div className="sm:hidden -mt-2 mb-3 flex justify-center">
            <span className="w-10 h-1.5 rounded-full bg-slate-200" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between gap-2 mb-3.5 shrink-0">
            <h3 className="text-[19px] font-bold text-[#2b3036]">
              {isEditingQuick
                ? 'แก้ไขอีโมจิด่วน'
                : mode === 'react'
                  ? 'เลือกความรู้สึก'
                  : 'เลือกอีโมจิ'}
            </h3>
            <div className="flex items-center gap-1.5 shrink-0">
              {!isEditingQuick ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraftQuick(prefs.quickEmojis);
                    setEditingSlotIdx(0);
                    setCustomEmoji('');
                    setIsEditingQuick(true);
                  }}
                  aria-label="แก้ไขอีโมจิด่วน"
                  title="แก้ไขอีโมจิด่วน"
                  className="w-9 h-9 rounded-full border border-[#d6dfe9] bg-white hover:bg-[#f2f7ff] text-[#4b5b6c] hover:text-[var(--app-accent)] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleResetQuick}
                  aria-label="รีเซ็ตค่าเริ่มต้น"
                  title="รีเซ็ตค่าเริ่มต้น"
                  className="w-9 h-9 rounded-full border border-[#d6dfe9] bg-white hover:bg-slate-50 text-[#4b5b6c] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              {isEditingQuick && (
                <button
                  type="button"
                  onClick={handleSaveQuick}
                  className="h-9 px-3.5 rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[13.5px] font-semibold active:scale-95 transition-all cursor-pointer"
                >
                  บันทึก
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="ปิดหน้าต่าง"
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 hover:text-[#2b3036] transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {savedToast && (
            <div className="mb-2.5 flex justify-center shrink-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#166534] text-white px-3.5 py-1 text-[12.5px] font-semibold shadow-sm">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>บันทึกอีโมจิด่วนแล้ว</span>
              </span>
            </div>
          )}

          {/* Quick emoji editor slots */}
          {isEditingQuick ? (
            <div className="mb-3.5 rounded-[24px] bg-[#f4f7fb] p-3 shrink-0">
              <p className="text-[12.5px] text-[#5c6d80] mb-2 text-center">
                แตะช่องที่ต้องการเปลี่ยน แล้วเลือกอีโมจิด้านล่าง
              </p>
              <div className="grid grid-cols-4 gap-2">
                {draftQuick.map((emoji, idx) => {
                  const selected = editingSlotIdx === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setEditingSlotIdx(idx)}
                      aria-label={`ช่องที่ ${idx + 1}: ${emoji}`}
                      className={`h-12 rounded-full flex items-center justify-center text-[24px] transition-all cursor-pointer ${
                        selected
                          ? 'bg-white ring-2 ring-[var(--app-accent-soft)] shadow-sm scale-[1.03]'
                          : 'bg-white/70 hover:bg-white'
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Quick & recent row for instant tap */
            <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-0.5 shrink-0">
              {prefs.quickEmojis.map((emoji) => (
                <button
                  key={`quick-${emoji}`}
                  type="button"
                  onClick={() => handleChoose(emoji)}
                  aria-label={emoji}
                  className={`h-10 w-10 rounded-full flex items-center justify-center text-[22px] shrink-0 transition-transform active:scale-90 cursor-pointer ${
                    activeEmoji === emoji
                      ? 'bg-[var(--app-accent-tint)] ring-2 ring-[var(--app-accent-soft)]'
                      : 'bg-[#f4f7fb] hover:bg-[#e8eff7]'
                  }`}
                >
                  {emoji}
                </button>
              ))}
              {recentFiltered.length > 0 && (
                <>
                  <span
                    aria-hidden="true"
                    className="px-0.5 text-[14px] font-bold text-[#b8c4d1] shrink-0"
                  >
                    •
                  </span>
                  {recentFiltered.map((emoji) => (
                    <button
                      key={`rec-${emoji}`}
                      type="button"
                      onClick={() => handleChoose(emoji)}
                      aria-label={emoji}
                      className={`h-10 w-10 rounded-full flex items-center justify-center text-[22px] shrink-0 transition-transform active:scale-90 cursor-pointer ${
                        activeEmoji === emoji
                          ? 'bg-[var(--app-accent-tint)] ring-2 ring-[var(--app-accent-soft)]'
                          : 'bg-[#f4f7fb] hover:bg-[#e8eff7]'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </>
              )}
            </div>
          )}

          {/* Custom emoji input */}
          <form onSubmit={handleCustomSubmit} className="mb-3 flex gap-2 shrink-0">
            <input
              type="text"
              value={customEmoji}
              onChange={(e) => setCustomEmoji(e.target.value)}
              maxLength={8}
              placeholder="พิมพ์หรือวางอีโมจิอื่น..."
              aria-label="พิมพ์หรือวางอีโมจิอื่น"
              className="benchama-input flex-1 min-w-0 h-[40px] px-4 text-[14.5px]"
            />
            <button
              type="submit"
              disabled={!customEmoji.trim()}
              className="h-[40px] px-4 rounded-full border border-[var(--app-accent-soft)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-45 text-white text-[13.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isEditingQuick ? 'ใส่ช่องนี้' : mode === 'react' ? 'ใช้' : 'เพิ่ม'}
            </button>
          </form>

          {/* Category tabs */}
          <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveGroup('all')}
              className={`h-8 px-3 rounded-full text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeGroup === 'all'
                  ? 'bg-[#222831] text-white'
                  : 'bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0]'
              }`}
            >
              ทั้งหมด
            </button>
            {EMOJI_GROUPS.map((g) => (
              <button
                key={g.label}
                type="button"
                onClick={() => setActiveGroup(g.label)}
                className={`h-8 px-3 rounded-full text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeGroup === g.label
                    ? 'bg-[#222831] text-white'
                    : 'bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0]'
                }`}
              >
                {SHORT_GROUP_LABELS[g.label] ?? g.label}
              </button>
            ))}
          </div>

          {/* Emoji Grid */}
          <div className="overflow-y-auto flex-1 min-h-0 -mx-1 px-1 space-y-3.5">
            {visibleGroups.map((group) => (
              <div key={group.label}>
                <p className="text-[12px] font-medium text-[#6d7e91] mb-1.5 pl-1">
                  {group.label}
                </p>
                <div className="grid grid-cols-8 gap-1">
                  {group.emojis.map((emoji) => (
                    <button
                      key={`${group.label}-${emoji}`}
                      type="button"
                      onClick={() =>
                        isEditingQuick
                          ? handleReplaceDraftSlot(emoji)
                          : handleChoose(emoji)
                      }
                      aria-label={emoji}
                      className={`aspect-square rounded-full flex items-center justify-center text-[22px] hover:bg-[#eef4fb] active:scale-90 transition-all cursor-pointer ${
                        !isEditingQuick && activeEmoji === emoji
                          ? 'bg-[var(--app-accent-tint)] ring-1 ring-[var(--app-accent-soft)]'
                          : ''
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Footer */}
          {isEditingQuick ? (
            <div
              className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0"
              style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
            >
              <button
                type="button"
                onClick={() => setIsEditingQuick(false)}
                className="h-[40px] px-4 rounded-full border border-[#d6dfe9] bg-white hover:bg-slate-50 text-[14px] font-medium text-[#4b5b6c] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleSaveQuick}
                className="h-[40px] px-5 rounded-full border border-[var(--app-accent-soft)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[14px] font-semibold active:scale-95 transition-all cursor-pointer"
              >
                บันทึก
              </button>
            </div>
          ) : (
            mode === 'insert' && (
              <div
                className="mt-3 pt-2.5 border-t border-slate-100 flex justify-end shrink-0"
                style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
              >
                <button
                  type="button"
                  onClick={onClose}
                  className="h-[38px] px-5 rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[14px] font-semibold cursor-pointer"
                >
                  เสร็จสิ้น
                </button>
              </div>
            )
          )}
        </div>
      </div>
    </ViewportPortal>
  );
}
