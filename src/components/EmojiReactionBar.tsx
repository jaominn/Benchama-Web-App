import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Pencil, Plus, RotateCcw, SmilePlus, User, X } from './AppIcons';
import type { BenchamaAccount } from '../lib/benchamaAuth';
import {
  DEFAULT_QUICK_EMOJIS,
  EMOJI_GROUPS,
  getUserReactionPrefs,
  recordRecentEmoji,
  resetQuickEmojis,
  saveQuickEmojis,
  subscribeReactionPrefs,
  type EmojiReaction,
  type UserReactionPrefs,
} from '../lib/benchamaReactions';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

interface EmojiReactionControlProps {
  currentAccountId: string;
  reactions: EmojiReaction[] | undefined;
  accountsMap: Map<string, BenchamaAccount>;
  onReact: (emoji: string) => void;
  size?: 'sm' | 'md';
  label?: string;
}

export function EmojiReactionControl({
  currentAccountId,
  reactions = [],
  accountsMap,
  onReact,
  size = 'md',
  label,
}: EmojiReactionControlProps) {
  const [prefs, setPrefs] = useState<UserReactionPrefs>(() =>
    getUserReactionPrefs(currentAccountId)
  );
  const [showQuickBar, setShowQuickBar] = useState(false);
  const [showFullPicker, setShowFullPicker] = useState(false);
  const [isEditingQuick, setIsEditingQuick] = useState(false);
  const [draftQuick, setDraftQuick] = useState<string[]>(prefs.quickEmojis);
  const [editingSlotIdx, setEditingSlotIdx] = useState(0);
  const [customEmoji, setCustomEmoji] = useState('');
  const [showInspectModal, setShowInspectModal] = useState(false);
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

  const myReaction = useMemo(
    () => reactions.find((r) => r.accountId === currentAccountId) ?? null,
    [reactions, currentAccountId]
  );

  const groupedSummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of reactions) {
      counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([emoji, count]) => ({ emoji, count }))
      .sort((a, b) => b.count - a.count);
  }, [reactions]);

  // Ensure right-side recent emojis NEVER duplicate any left-side quick emoji
  const recentFiltered = useMemo(
    () =>
      prefs.recentEmojis
        .filter((e) => !prefs.quickEmojis.includes(e))
        .slice(0, 2),
    [prefs]
  );

  const handleChooseEmoji = (emoji: string) => {
    const clean = emoji.trim();
    if (!clean) return;
    recordRecentEmoji(currentAccountId, clean);
    onReact(clean);
    setShowQuickBar(false);
    setShowFullPicker(false);
    setIsEditingQuick(false);
    setCustomEmoji('');
  };

  const openFullPicker = () => {
    setShowQuickBar(false);
    setIsEditingQuick(false);
    setDraftQuick(prefs.quickEmojis);
    setEditingSlotIdx(0);
    setCustomEmoji('');
    setShowFullPicker(true);
  };

  const openQuickEditor = () => {
    setDraftQuick(prefs.quickEmojis);
    setEditingSlotIdx(0);
    setCustomEmoji('');
    setIsEditingQuick(true);
  };

  const handleReplaceDraftSlot = (emoji: string) => {
    const clean = emoji.trim();
    if (!clean) return;
    setDraftQuick((prev) => {
      const next = [...prev];
      const existingAt = next.indexOf(clean);
      if (existingAt >= 0 && existingAt !== editingSlotIdx) {
        // Swap positions so all 4 slots stay unique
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
      handleChooseEmoji(clean);
    }
  };

  const handleSaveQuickEmojis = () => {
    const saved = saveQuickEmojis(currentAccountId, draftQuick);
    setPrefs(saved);
    setIsEditingQuick(false);
    setSavedToast(true);
  };

  const handleResetQuickEmojis = () => {
    const saved = resetQuickEmojis(currentAccountId);
    setPrefs(saved);
    setDraftQuick(DEFAULT_QUICK_EMOJIS);
  };

  const isSmall = size === 'sm';

  return (
    <>
      <div className="inline-flex flex-wrap items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={() => setShowQuickBar(true)}
          aria-label={myReaction ? `เปลี่ยนความรู้สึก (${myReaction.emoji})` : 'แสดงความรู้สึก'}
          className={`${
            isSmall ? 'h-[30px] px-2.5 text-[12px]' : 'h-[36px] px-3 text-[13px]'
          } rounded-full font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.95] whitespace-nowrap cursor-pointer ${
            myReaction
              ? 'bg-[var(--app-accent-tint)] text-[var(--app-accent)]'
              : 'bg-[#f4f7fb] hover:bg-[#e8eff7] text-[#313538]'
          }`}
        >
          {myReaction ? (
            <span className={isSmall ? 'text-[14px] leading-none' : 'text-[16px] leading-none'}>
              {myReaction.emoji}
            </span>
          ) : (
            <SmilePlus
              className={isSmall ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'}
              strokeWidth={2.1}
            />
          )}
          {label && !myReaction && <span>{label}</span>}
        </button>

        {groupedSummary.length > 0 && (
          <button
            type="button"
            onClick={() => setShowInspectModal(true)}
            aria-label="ดูผู้แสดงความรู้สึก"
            className={`${
              isSmall ? 'h-[30px] px-2 text-[11.5px]' : 'h-[36px] px-2.5 text-[12.5px]'
            } rounded-full bg-[#f4f7fb] hover:bg-[#e8eff7] inline-flex items-center gap-1 font-medium text-[#4b5b6c] transition-colors tabular-nums cursor-pointer`}
          >
            <span className="inline-flex items-center gap-0.5 leading-none">
              {groupedSummary.slice(0, 3).map((item) => (
                <span
                  key={item.emoji}
                  className={isSmall ? 'text-[13px]' : 'text-[14.5px]'}
                >
                  {item.emoji}
                </span>
              ))}
            </span>
            <span>{reactions.length}</span>
          </button>
        )}
      </div>

      {/* Compact Quick Reaction Bar Popup (🩵 🤩 😔 😆 • 🤚🏻 💙 +) */}
      {showQuickBar && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[75] bg-slate-900/20 backdrop-blur-[1px] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="เลือกความรู้สึก"
            onClick={() => setShowQuickBar(false)}
          >
            <div
              className="animate-benchama-modal max-w-[calc(100vw-2rem)] rounded-full bg-white shadow-[0_18px_42px_rgba(15,23,42,0.18)] border border-slate-100 px-2.5 py-2 flex items-center gap-1 overflow-x-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Left side: 4 Quick Emojis */}
              {prefs.quickEmojis.map((emoji) => {
                const active = myReaction?.emoji === emoji;
                return (
                  <button
                    key={`q-${emoji}`}
                    type="button"
                    onClick={() => handleChooseEmoji(emoji)}
                    aria-label={`แสดงความรู้สึก ${emoji}`}
                    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center text-[22px] sm:text-[24px] transition-transform hover:scale-115 active:scale-95 shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[var(--app-accent-tint)] ring-2 ring-[var(--app-accent-soft)]'
                        : 'hover:bg-slate-100'
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}

              {/* Separator dot + Right side: 2 Recently Used (excluding left quick emojis) */}
              {recentFiltered.length > 0 && (
                <>
                  <span
                    aria-hidden="true"
                    className="px-1 text-[16px] font-bold text-[#b8c4d1] select-none shrink-0"
                  >
                    •
                  </span>
                  {recentFiltered.map((emoji) => {
                    const active = myReaction?.emoji === emoji;
                    return (
                      <button
                        key={`r-${emoji}`}
                        type="button"
                        onClick={() => handleChooseEmoji(emoji)}
                        aria-label={`แสดงความรู้สึก ${emoji}`}
                        className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center text-[22px] sm:text-[24px] transition-transform hover:scale-115 active:scale-95 shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[var(--app-accent-tint)] ring-2 ring-[var(--app-accent-soft)]'
                            : 'hover:bg-slate-100'
                        }`}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </>
              )}

              {/* (+) Open Full Emoji Picker (includes Pencil edit quick emojis button) */}
              <button
                type="button"
                onClick={openFullPicker}
                aria-label="เลือกอีโมจิเพิ่มเติม"
                title="เลือกอีโมจิเพิ่มเติม"
                className="ml-0.5 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#e8edf2] hover:bg-[#dce4ed] text-[#313538] flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
              >
                <Plus className="w-5 h-5" strokeWidth={2.4} />
              </button>
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Full Emoji Picker & Quick-Emoji Editor Modal */}
      {showFullPicker && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[80] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="emoji-picker-title"
            onClick={() => {
              setShowFullPicker(false);
              setIsEditingQuick(false);
            }}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[400px] max-h-[82dvh] sm:max-h-[calc(100dvh-3rem)] flex flex-col overflow-hidden p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between gap-2 mb-4 shrink-0">
                <h3
                  id="emoji-picker-title"
                  className="text-[19px] font-bold text-[#2b3036]"
                >
                  {isEditingQuick ? 'แก้ไขอีโมจิด่วน' : 'เลือกอีโมจิ'}
                </h3>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!isEditingQuick ? (
                    <button
                      type="button"
                      onClick={openQuickEditor}
                      aria-label="แก้ไขอีโมจิด่วน"
                      title="แก้ไขอีโมจิด่วน"
                      className="w-9 h-9 rounded-full border border-[#d6dfe9] bg-white hover:bg-[#f2f7ff] text-[#4b5b6c] hover:text-[var(--app-accent)] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResetQuickEmojis}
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
                      onClick={handleSaveQuickEmojis}
                      className="h-9 px-3.5 rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[13.5px] font-semibold active:scale-95 transition-all cursor-pointer"
                    >
                      บันทึก
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowFullPicker(false);
                      setIsEditingQuick(false);
                    }}
                    aria-label="ปิดหน้าต่าง"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 hover:text-[#2b3036] transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {savedToast && (
                <div className="mb-3 flex justify-center shrink-0">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#166534] text-white px-3.5 py-1 text-[12.5px] font-semibold shadow-sm">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>บันทึกอีโมจิด่วนแล้ว</span>
                  </span>
                </div>
              )}

              {/* Quick Slots Editor Bar when Pencil mode is active */}
              {isEditingQuick && (
                <div className="mb-4 rounded-[24px] bg-[#f4f7fb] p-3 shrink-0">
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
              )}

              {/* Custom Emoji Input */}
              <form onSubmit={handleCustomSubmit} className="mb-3.5 flex gap-2 shrink-0">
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
                  {isEditingQuick ? 'ใส่ช่องนี้' : 'ใช้'}
                </button>
              </form>

              {/* Emoji Grid */}
              <div className="overflow-y-auto flex-1 min-h-0 -mx-1 px-1 space-y-3.5">
                {EMOJI_GROUPS.map((group) => (
                  <div key={group.label}>
                    <p className="text-[12px] font-medium text-[#6d7e91] mb-1.5 pl-1">
                      {group.label}
                    </p>
                    <div className="grid grid-cols-8 gap-1">
                      {group.emojis.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() =>
                            isEditingQuick
                              ? handleReplaceDraftSlot(emoji)
                              : handleChooseEmoji(emoji)
                          }
                          aria-label={emoji}
                          className={`aspect-square rounded-full flex items-center justify-center text-[22px] hover:bg-[#eef4fb] active:scale-90 transition-all cursor-pointer ${
                            !isEditingQuick && myReaction?.emoji === emoji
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

              {/* Footer Save / Cancel for Quick Emoji Editor */}
              {isEditingQuick && (
                <div
                  className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0"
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
                    onClick={handleSaveQuickEmojis}
                    className="h-[40px] px-5 rounded-full border border-[var(--app-accent-soft)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[14px] font-semibold active:scale-95 transition-all cursor-pointer"
                  >
                    บันทึก
                  </button>
                </div>
              )}
            </div>
          </div>
        </ViewportPortal>
      )}

      {/* Inspect Who Reacted Modal */}
      {showInspectModal && (
        <ViewportPortal lockScroll>
          <div
            className="fixed inset-0 z-[80] bg-slate-900/40 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label="รายชื่อผู้แสดงความรู้สึก"
            onClick={() => setShowInspectModal(false)}
          >
            <div
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[360px] max-h-[calc(100dvh-2rem)] flex flex-col p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-[18px] font-bold text-[#2b3036]">
                  ความรู้สึก ({reactions.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setShowInspectModal(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#5f7690] hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ul className="overflow-y-auto divide-y divide-slate-100 -mx-1 px-1">
                {reactions.map((r) => {
                  const u = accountsMap.get(r.accountId);
                  const name = u?.profile.displayName || u?.handle || 'ผู้ใช้';
                  return (
                    <li
                      key={`${r.accountId}-${r.emoji}`}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#e8edf2] border border-[#d3dce6] flex items-center justify-center overflow-hidden shrink-0">
                          {u?.profile.avatarDataUrl ? (
                            <img
                              src={u.profile.avatarDataUrl}
                              alt={name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-4 h-4 text-[#5c6d80]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[14.5px] font-semibold text-[#2b3036] flex items-center gap-1 min-w-0">
                            <span className="truncate">{name}</span>
                            <VerifiedBadge
                              handle={u?.handle}
                              className="w-[14px] h-[14px]"
                            />
                          </p>
                          {u?.handle && (
                            <p className="text-[12px] text-[#6d7e91] truncate">
                              @{u.handle}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="text-[22px] leading-none shrink-0">
                        {r.emoji}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </ViewportPortal>
      )}
    </>
  );
}
