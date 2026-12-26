import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Eye,
  EyeOff,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Send,
  Trash2,
  User,
  X,
} from './AppIcons';
import type { BenchamaAccount } from '../lib/benchamaAuth';
import { formatThaiDateTimeShort } from '../lib/benchamaData';
import type { PostComment } from '../lib/benchamaDiscussion';
import { HeartLikeControl } from './EmojiReactionBar';
import {
  MentionSuggestions,
  MentionText,
  sendMentionNotifications,
} from './MentionTools';
import { useProfilePreview } from './ProfilePreviewContext';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

interface CommentsModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  sourceType: 'post' | 'task';
  sourceId: string;
  ownerAccountId: string;
  currentAccount: BenchamaAccount;
  comments: PostComment[];
  accountsList: BenchamaAccount[];
  accountsMap: Map<string, BenchamaAccount>;
  onAddComment: (text: string) => void;
  onUpdateComment: (commentId: string, text: string) => void;
  onDeleteComment: (commentId: string) => void;
  onToggleHideComment: (commentId: string) => void;
  onReactComment: (commentId: string, emoji: string) => void;
}

export function CommentsModal({
  open,
  onClose,
  title,
  subtitle,
  sourceType,
  sourceId,
  ownerAccountId,
  currentAccount,
  comments,
  accountsList,
  accountsMap,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onToggleHideComment,
  onReactComment,
}: CommentsModalProps) {
  const { openProfile } = useProfilePreview();
  const [draft, setDraft] = useState('');
  const [cursorPos, setCursorPos] = useState<number>(0);
  const [menuCommentId, setMenuCommentId] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editCursor, setEditCursor] = useState<number>(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setMenuCommentId(null);
      setEditingCommentId(null);
      setEditDraft('');
      return;
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!open) return null;

  const isSourceOwner = ownerAccountId === currentAccount.id;
  const visibleComments = comments.filter(
    (c) => !c.hidden || isSourceOwner || c.accountId === currentAccount.id
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onAddComment(clean);
    sendMentionNotifications({
      text: clean,
      authorAccount: currentAccount,
      sourceType: 'comment',
      sourceId,
      excerpt: `${sourceType === 'task' ? 'งาน: ' : ''}${clean}`,
      allAccounts: accountsList,
    });
    setDraft('');
    setCursorPos(0);
    window.setTimeout(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 60);
  };

  const handleSaveEdit = (commentId: string) => {
    const clean = editDraft.trim();
    if (!clean) return;
    onUpdateComment(commentId, clean);
    setEditingCommentId(null);
    setEditDraft('');
  };

  return (
    <ViewportPortal lockScroll>
      <div
        className="fixed inset-0 z-[80] bg-slate-900/40 backdrop-blur-[3px] flex items-end sm:items-center justify-center sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={`ความคิดเห็น · ${title}`}
        onClick={onClose}
      >
        <div
          className="animate-benchama-sheet sm:animate-benchama-modal w-full sm:max-w-[500px] max-h-[85dvh] sm:max-h-[78dvh] bg-white rounded-t-[28px] sm:rounded-[28px] shadow-[0_-12px_40px_rgba(15,23,42,0.18)] sm:shadow-[0_24px_60px_rgba(15,23,42,0.24)] flex flex-col overflow-hidden"
          onClick={(e) => {
            e.stopPropagation();
            if (menuCommentId) setMenuCommentId(null);
          }}
        >
          {/* Mobile drag handle indicator */}
          <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
            <span className="w-10 h-1 rounded-full bg-slate-300" aria-hidden="true" />
          </div>

          {/* Header */}
          <header className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[17px] font-bold text-[#1e293b] truncate">
                  ความคิดเห็น ({comments.length})
                </h2>
              </div>
              {subtitle && (
                <p className="text-[12.5px] text-[#64748b] truncate mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างความคิดเห็น"
              className="w-[44px] h-[44px] rounded-full hover:bg-slate-100 text-[#5f7690] flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-all"
            >
              <X className="w-5 h-5" strokeWidth={2.2} />
            </button>
          </header>

          {/* Comments List */}
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3.5">
            {visibleComments.length === 0 ? (
              <div className="py-12 text-center">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[#f1f6fc] text-[#7c94b0] flex items-center justify-center mb-3">
                  <MessageCircle className="w-6 h-6" strokeWidth={1.8} />
                </div>
                <p className="text-[15px] font-semibold text-[#334155]">
                  ยังไม่มีความคิดเห็น
                </p>
                <p className="text-[13px] text-[#64748b] mt-0.5">
                  พิมพ์ข้อความหรือใช้ @ เพื่อแท็กเพื่อนได้เลย
                </p>
              </div>
            ) : (
              visibleComments.map((c) => {
                const author = accountsMap.get(c.accountId);
                const name = author?.profile.displayName || author?.handle || 'ผู้ใช้';
                const isMine = c.accountId === currentAccount.id;
                const canManage = isMine || isSourceOwner;
                const isEditing = editingCommentId === c.id;
                const menuOpen = menuCommentId === c.id;

                return (
                  <div
                    key={c.id}
                    className={`flex items-start gap-2.5 ${c.hidden ? 'opacity-65' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => openProfile(author ?? c.accountId)}
                      aria-label={`ดูโปรไฟล์ ${name}`}
                      className="w-9 h-9 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0 cursor-pointer hover:ring-2 hover:ring-[var(--app-accent-soft)] transition-all"
                    >
                      {author?.profile.avatarDataUrl ? (
                        <img
                          src={author.profile.avatarDataUrl}
                          alt={name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-4 h-4 text-[#5a9fff]" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="rounded-2xl rounded-tl-md bg-[#f4f7fb] px-3.5 py-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openProfile(author ?? c.accountId)}
                            className="text-[13.5px] font-bold text-[#1e293b] hover:text-[var(--app-accent)] hover:underline underline-offset-2 inline-flex items-center gap-1 max-w-full min-w-0 cursor-pointer text-left"
                          >
                            <span className="truncate">{name}</span>
                            <VerifiedBadge
                              handle={author?.handle}
                              className="w-[14px] h-[14px]"
                            />
                            {author?.handle && (
                              <span className="font-normal text-[12px] text-[#64748b] shrink-0">
                                @{author.handle}
                              </span>
                            )}
                          </button>

                          {canManage && !isEditing && (
                            <div className="relative shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuCommentId((prev) => (prev === c.id ? null : c.id));
                                }}
                                aria-label="ตัวเลือกความคิดเห็น"
                                className="w-6 h-6 rounded-full hover:bg-slate-200/80 text-[#64748b] flex items-center justify-center cursor-pointer"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>
                              {menuOpen && (
                                <div
                                  className="animate-benchama-modal absolute right-0 top-7 z-30 w-40 rounded-2xl bg-white shadow-[0_14px_34px_rgba(15,23,42,0.16)] border border-slate-100 py-1.5"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {isMine && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setMenuCommentId(null);
                                        setEditingCommentId(c.id);
                                        setEditDraft(c.text);
                                        setEditCursor(c.text.length);
                                      }}
                                      className="w-full px-3.5 py-2 text-left text-[13px] font-medium text-[#334155] hover:bg-[#f2f7ff] flex items-center gap-2 cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                      <span>แก้ไข</span>
                                    </button>
                                  )}
                                  {isSourceOwner && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setMenuCommentId(null);
                                        onToggleHideComment(c.id);
                                      }}
                                      className="w-full px-3.5 py-2 text-left text-[13px] font-medium text-[#334155] hover:bg-[#f2f7ff] flex items-center gap-2 cursor-pointer"
                                    >
                                      {c.hidden ? (
                                        <>
                                          <Eye className="w-3.5 h-3.5" />
                                          <span>แสดงความคิดเห็น</span>
                                        </>
                                      ) : (
                                        <>
                                          <EyeOff className="w-3.5 h-3.5" />
                                          <span>ซ่อนความคิดเห็น</span>
                                        </>
                                      )}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMenuCommentId(null);
                                      onDeleteComment(c.id);
                                    }}
                                    className="w-full px-3.5 py-2 text-left text-[13px] font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>ลบ</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {c.hidden && (
                          <p className="text-[11.5px] text-amber-700 font-medium mt-0.5">
                            ซ่อนอยู่ (เห็นเฉพาะเจ้าของและผู้เขียน)
                          </p>
                        )}

                        {isEditing ? (
                          <div className="mt-2 space-y-2">
                            <MentionSuggestions
                              text={editDraft}
                              cursorPos={editCursor}
                              accounts={accountsList}
                              excludeAccountId={currentAccount.id}
                              position="above"
                              onSelect={(next, cur) => {
                                setEditDraft(next);
                                setEditCursor(cur);
                              }}
                            />
                            <input
                              type="text"
                              value={editDraft}
                              onChange={(e) => {
                                setEditDraft(e.target.value);
                                setEditCursor(e.target.selectionStart ?? e.target.value.length);
                              }}
                              onKeyUp={(e) =>
                                setEditCursor(e.currentTarget.selectionStart ?? editDraft.length)
                              }
                              onClick={(e) =>
                                setEditCursor(e.currentTarget.selectionStart ?? editDraft.length)
                              }
                              className="w-full h-9 px-3 rounded-xl bg-white border border-[#cbd5e1] text-[14px] text-[#1e293b] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingCommentId(null)}
                                className="h-8 px-3 rounded-full bg-white border border-slate-200 text-[12.5px] font-medium text-[#475569] cursor-pointer"
                              >
                                ยกเลิก
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(c.id)}
                                disabled={!editDraft.trim()}
                                className="h-8 px-3.5 rounded-full bg-[var(--app-accent)] text-white text-[12.5px] font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                บันทึก
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="mt-1 text-[14px] text-[#2b3036] leading-relaxed whitespace-pre-wrap break-words">
                            <MentionText text={c.text} accountsMap={accountsMap} />
                          </p>
                        )}
                      </div>

                      <div className="mt-1.5 px-1 flex items-center gap-3 flex-wrap">
                        <span className="text-[11.5px] text-[#7c8c9e] tabular-nums">
                          {formatThaiDateTimeShort(c.createdAt)}
                        </span>
                        <HeartLikeControl
                          currentAccountId={currentAccount.id}
                          reactions={c.reactions}
                          accountsMap={accountsMap}
                          onToggleLike={() => onReactComment(c.id, '❤️')}
                          allowInspect={false}
                          size="sm"
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={listEndRef} />
          </div>

          {/* Comment Composer */}
          <div
            className="border-t border-slate-100 bg-white px-4 pt-3 pb-3 shrink-0"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.75rem)' }}
          >
            <MentionSuggestions
              text={draft}
              cursorPos={cursorPos}
              accounts={accountsList}
              excludeAccountId={currentAccount.id}
              position="above"
              onSelect={(next, cur) => {
                setDraft(next);
                setCursorPos(cur);
                window.requestAnimationFrame(() => {
                  inputRef.current?.focus();
                  inputRef.current?.setSelectionRange(cur, cur);
                });
              }}
            />
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setCursorPos(e.target.selectionStart ?? e.target.value.length);
                }}
                onKeyUp={(e) =>
                  setCursorPos(e.currentTarget.selectionStart ?? draft.length)
                }
                onClick={(e) =>
                  setCursorPos(e.currentTarget.selectionStart ?? draft.length)
                }
                maxLength={500}
                placeholder="เขียนความคิดเห็น... (พิมพ์ @ เพื่อแท็ก)"
                className="benchama-input flex-1 min-w-0 h-[44px] px-4 text-[14.5px]"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="ส่งความคิดเห็น"
                className="w-[44px] h-[44px] rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer"
              >
                <Send className="w-[18px] h-[18px] -translate-x-[0.5px]" strokeWidth={2.2} />
              </button>
            </form>
          </div>
        </div>
      </div>
    </ViewportPortal>
  );
}
