import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ClipboardList,
  Download,
  Eye,
  EyeOff,
  FileText,
  IdCard,
  ImagePlus,
  MessageCircle,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Send,
  Star,
  Trash2,
  User,
  X,
} from './AppIcons';
import {
  isModeratorDeleteAccount,
  resizeImageFileToDataUrl,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  formatThaiDateFromKey,
  formatThaiDateTimeShort,
  type TaskItem,
} from '../lib/benchamaData';
import {
  fileToPostAttachment,
  formatFileSize,
  type PostAttachedCard,
  type PostComment,
  type PostFileAttachment,
} from '../lib/benchamaDiscussion';
import { buildProfileDmCard, buildStarsDmCard } from '../lib/benchamaDm';
import { DmSharedCardBubble } from './DmSharedCardView';
import { HeartLikeControl } from './EmojiReactionBar';
import { sendMentionNotifications } from './MentionTools';
import { useProfilePreview } from './ProfilePreviewContext';
import { RichTextContent, RichTextEditor } from './RichTextTools';
import { VerifiedBadge } from './VerifiedBadge';

export interface CommentPayload {
  text: string;
  imageDataUrl: string | null;
  fileAttachment: PostFileAttachment | null;
  attachedTaskId?: string | null;
  attachedCard?: PostAttachedCard | null;
}

interface RichCommentsSectionProps {
  sourceType: 'post' | 'task';
  sourceId: string;
  ownerAccountId: string;
  viewerAccount: BenchamaAccount | null;
  comments: PostComment[];
  accountsList: BenchamaAccount[];
  accountsMap: Map<string, BenchamaAccount>;
  tasksMap?: Map<string, TaskItem>;
  onAddComment: (payload: CommentPayload) => void;
  onUpdateComment: (commentId: string, payload: CommentPayload) => void;
  onDeleteComment: (commentId: string) => void;
  onToggleHideComment: (commentId: string) => void;
  onReactComment: (commentId: string) => void;
  onOpenImage?: (imageDataUrl: string) => void;
  onOpenProfile?: (accountOrId: BenchamaAccount | string) => void;
  onOpenTask?: (taskId: string) => void;
  hideComposer?: boolean;
}

export function RichCommentsSection({
  sourceType,
  sourceId,
  ownerAccountId,
  viewerAccount,
  comments,
  accountsList,
  accountsMap,
  tasksMap,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onToggleHideComment,
  onReactComment,
  onOpenImage,
  onOpenProfile,
  onOpenTask,
  hideComposer = false,
}: RichCommentsSectionProps) {
  const { openProfile: ctxOpenProfile } = useProfilePreview();
  const handleProfileClick = (target: BenchamaAccount | string) => {
    if (!viewerAccount) return;
    if (onOpenProfile) {
      onOpenProfile(target);
    } else {
      ctxOpenProfile(target);
    }
  };

  // New comment composer state
  const [composerExpanded, setComposerExpanded] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [draftImage, setDraftImage] = useState<string | null>(null);
  const [draftFile, setDraftFile] = useState<PostFileAttachment | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Edit existing comment state
  const [menuCommentId, setMenuCommentId] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editImage, setEditImage] = useState<string | null>(null);
  const [editFile, setEditFile] = useState<PostFileAttachment | null>(null);
  const [editTaskId, setEditTaskId] = useState<string | null>(null);
  const [editCard, setEditCard] = useState<PostAttachedCard | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const editImgInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);

  const isSourceOwner = Boolean(
    viewerAccount && ownerAccountId === viewerAccount.id
  );
  const canModDelete = Boolean(
    viewerAccount && isModeratorDeleteAccount(viewerAccount.handle)
  );
  const visibleComments = comments.filter(
    (c) =>
      !c.hidden ||
      isSourceOwner ||
      Boolean(viewerAccount && c.accountId === viewerAccount.id)
  );

  const pickImage = async (
    e: ChangeEvent<HTMLInputElement>,
    setImg: (val: string | null) => void,
    setErr: (val: string | null) => void
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErr('กรุณาเลือกไฟล์รูปภาพเท่านั้น');
      return;
    }
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 960, 0.78);
      setImg(dataUrl);
      setErr(null);
    } catch {
      setErr('ไม่สามารถอ่านไฟล์รูปภาพได้');
    }
  };

  const pickFile = async (
    e: ChangeEvent<HTMLInputElement>,
    setFile: (val: PostFileAttachment | null) => void,
    setErr: (val: string | null) => void
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const att = await fileToPostAttachment(file);
      setFile(att);
      setErr(null);
    } catch (err) {
      setErr(err instanceof Error ? err.message : 'ไม่สามารถแนบไฟล์ได้');
    }
  };

  const canSubmitDraft = Boolean(
    draftText.trim() || draftImage || draftFile
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!viewerAccount || !canSubmitDraft) return;
    const cleanText = draftText.trim();
    onAddComment({
      text: cleanText,
      imageDataUrl: draftImage,
      fileAttachment: draftFile,
    });
    if (cleanText) {
      sendMentionNotifications({
        text: cleanText,
        authorAccount: viewerAccount,
        sourceType: 'comment',
        sourceId,
        excerpt: `${sourceType === 'task' ? 'งาน: ' : ''}${cleanText}`,
        allAccounts: accountsList,
      });
    }
    setDraftText('');
    setDraftImage(null);
    setDraftFile(null);
    setDraftError(null);
    setComposerExpanded(false);
  };

  const startEdit = (c: PostComment) => {
    setMenuCommentId(null);
    setEditingCommentId(c.id);
    setEditText(c.text);
    setEditImage(c.imageDataUrl ?? null);
    setEditFile(c.fileAttachment ?? null);
    setEditTaskId(c.attachedTaskId ?? null);
    setEditCard(c.attachedCard ?? null);
    setEditError(null);
  };

  const handleSaveEdit = (commentId: string) => {
    const cleanText = editText.trim();
    if (!cleanText && !editImage && !editFile && !editTaskId && !editCard) {
      setEditError('กรุณาพิมพ์ข้อความหรือแนบสิ่งที่ต้องการ');
      return;
    }
    onUpdateComment(commentId, {
      text: cleanText,
      imageDataUrl: editImage,
      fileAttachment: editFile,
      attachedTaskId: editTaskId,
      attachedCard: editCard,
    });
    setEditingCommentId(null);
    setEditText('');
    setEditImage(null);
    setEditFile(null);
    setEditTaskId(null);
    setEditCard(null);
    setEditError(null);
  };

  return (
    <section
      className="benchama-card p-4 sm:p-5 space-y-4"
      onClick={() => {
        if (menuCommentId) setMenuCommentId(null);
      }}
    >
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15.5px] font-bold text-[#1e293b] inline-flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] flex items-center justify-center shrink-0">
            <MessageCircle className="w-4 h-4" strokeWidth={2.2} />
          </span>
          <span>ความคิดเห็น</span>
          {comments.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#eef2f6] text-[#475569] text-[12px] font-semibold tabular-nums">
              {comments.length}
            </span>
          )}
        </h2>
        {viewerAccount && !hideComposer && !composerExpanded && (
          <button
            type="button"
            onClick={() => setComposerExpanded(true)}
            className="h-9 px-4 rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-[0_3px_10px_var(--app-accent-shadow)] active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <Pencil className="w-3.5 h-3.5" strokeWidth={2.3} />
            <span>เขียนความคิดเห็น</span>
          </button>
        )}
      </div>

      {/* Signed-in Rich Composer */}
      {viewerAccount && !hideComposer && composerExpanded && (
        <form
          onSubmit={handleSubmit}
          className="animate-benchama-card rounded-[24px] bg-[#f8fbff] border border-[#dce6f2] p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                {viewerAccount.profile.avatarDataUrl ? (
                  <img
                    src={viewerAccount.profile.avatarDataUrl}
                    alt={viewerAccount.profile.displayName || viewerAccount.handle}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-3.5 h-3.5 text-[#5a9fff]" />
                )}
              </div>
              <span className="text-[13px] font-semibold text-[#334155] truncate">
                {viewerAccount.profile.displayName || viewerAccount.handle}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setComposerExpanded(false);
                setDraftError(null);
              }}
              aria-label="ย่อช่องเขียนความคิดเห็น"
              className="w-8 h-8 rounded-full hover:bg-white text-[#64748b] flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <RichTextEditor
            value={draftText}
            onChange={(next) => {
              setDraftText(next);
              if (draftError) setDraftError(null);
            }}
            placeholder="เขียนความคิดเห็น ปรับแต่งตัวอักษร หรือพิมพ์ @ เพื่อแท็กเพื่อน..."
            minHeightClass="min-h-[82px]"
            autoFocus
            ariaLabel="เขียนความคิดเห็น"
            accounts={accountsList}
            excludeAccountId={viewerAccount.id}
          />

          {/* Image & File Previews */}
          {draftImage && (
            <div className="relative rounded-2xl overflow-hidden bg-white border border-[#dce6f2] inline-block max-w-full">
              <img
                src={draftImage}
                alt="รูปภาพที่จะแนบ"
                className="max-h-[190px] w-auto object-cover block"
              />
              <button
                type="button"
                onClick={() => setDraftImage(null)}
                aria-label="ลบรูปที่แนบ"
                className="absolute top-2 right-2 w-8 h-8 rounded-full bg-slate-900/65 hover:bg-slate-900/85 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {draftFile && (
            <div className="flex items-center justify-between gap-2.5 rounded-full bg-white border border-[#dce6f2] pl-3.5 pr-1.5 py-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                <span className="text-[13px] font-medium text-[#1e293b] truncate">
                  {draftFile.name}
                </span>
                <span className="text-[11.5px] text-[#64748b] shrink-0">
                  {formatFileSize(draftFile.size)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDraftFile(null)}
                aria-label="ลบไฟล์ที่แนบ"
                className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {draftError && (
            <p className="text-[12.5px] text-[#b42318] flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{draftError}</span>
            </p>
          )}

          {/* Bottom attachment & send controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <input
                ref={imgInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void pickImage(e, setDraftImage, setDraftError)}
              />
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => void pickFile(e, setDraftFile, setDraftError)}
              />
              <button
                type="button"
                onClick={() => imgInputRef.current?.click()}
                className="h-[40px] px-3.5 rounded-full bg-white hover:bg-[#eff5ff] border border-[#dbe5f0] text-[#334155] hover:text-[var(--app-accent)] text-[13px] font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" strokeWidth={2.1} />
                <span>รูปภาพ</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-[40px] px-3.5 rounded-full bg-white hover:bg-[#eff5ff] border border-[#dbe5f0] text-[#334155] hover:text-[var(--app-accent)] text-[13px] font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Paperclip className="w-4 h-4" strokeWidth={2.1} />
                <span>ไฟล์</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={!canSubmitDraft}
              className="h-[40px] px-5 rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-45 text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 shadow-[0_3px_10px_var(--app-accent-shadow)] active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" strokeWidth={2.2} />
              <span>ส่ง</span>
            </button>
          </div>
        </form>
      )}

      {/* Compact prompt bar when collapsed */}
      {viewerAccount && !hideComposer && !composerExpanded && (
        <button
          type="button"
          onClick={() => setComposerExpanded(true)}
          className="w-full h-[46px] px-4 rounded-full bg-[#f4f7fb] hover:bg-[#ebf1f8] flex items-center gap-3 text-left transition-colors cursor-pointer"
        >
          <div className="w-7 h-7 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
            {viewerAccount.profile.avatarDataUrl ? (
              <img
                src={viewerAccount.profile.avatarDataUrl}
                alt={viewerAccount.profile.displayName || viewerAccount.handle}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-3.5 h-3.5 text-[#5a9fff]" />
            )}
          </div>
          <span className="text-[14px] text-[#6d7e91] truncate flex-1">
            เพิ่มความคิดเห็น ปรับข้อความ หรือแนบรูป/ไฟล์...
          </span>
        </button>
      )}

      {/* Comments List */}
      {visibleComments.length === 0 ? (
        <div className="py-7 text-center">
          <p className="text-[14px] font-medium text-[#64748b]">
            ยังไม่มีความคิดเห็น
          </p>
        </div>
      ) : (
        <ul className="space-y-3.5 pt-1">
          {visibleComments.map((c) => {
            const author = accountsMap.get(c.accountId);
            const name = author?.profile.displayName || author?.handle || 'ผู้ใช้';
            const isMine = Boolean(viewerAccount && c.accountId === viewerAccount.id);
            const canManage = Boolean(
              viewerAccount && (isMine || isSourceOwner || canModDelete)
            );
            const isEditing = editingCommentId === c.id;
            const menuOpen = menuCommentId === c.id;
            const commentTask =
              c.attachedTaskId && tasksMap ? tasksMap.get(c.attachedTaskId) ?? null : null;

            return (
              <li
                key={c.id}
                className={`flex items-start gap-2.5 ${c.hidden ? 'opacity-65' : ''}`}
              >
                <button
                  type="button"
                  disabled={!viewerAccount}
                  onClick={() => handleProfileClick(author ?? c.accountId)}
                  aria-label={`ดูโปรไฟล์ ${name}`}
                  className={`w-9 h-9 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0 mt-0.5 ${
                    viewerAccount
                      ? 'cursor-pointer hover:ring-2 hover:ring-[var(--app-accent-soft)] transition-all'
                      : 'cursor-default'
                  }`}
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
                  <div className="rounded-[20px] bg-[#f4f7fb] px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          disabled={!viewerAccount}
                          onClick={() => handleProfileClick(author ?? c.accountId)}
                          className={`text-[13.5px] font-bold text-[#1e293b] inline-flex items-center gap-1 max-w-full min-w-0 text-left ${
                            viewerAccount
                              ? 'hover:text-[var(--app-accent)] hover:underline underline-offset-2 cursor-pointer'
                              : 'cursor-default'
                          }`}
                        >
                          <span className="truncate">{name}</span>
                          <VerifiedBadge
                            handle={author?.handle}
                            className="w-[14px] h-[14px]"
                          />
                        </button>
                        <p className="text-[11.5px] text-[#6d7e91] tabular-nums leading-tight">
                          {author?.handle ? `@${author.handle} · ` : ''}
                          {formatThaiDateTimeShort(c.createdAt)}
                          {c.editedAt ? ' · แก้ไขแล้ว' : ''}
                        </p>
                      </div>

                      {canManage && !isEditing && (
                        <div className="relative shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuCommentId((prev) =>
                                prev === c.id ? null : c.id
                              );
                            }}
                            aria-label="จัดการความคิดเห็น"
                            className="w-8 h-8 -mr-1.5 -mt-1 rounded-full hover:bg-white/90 text-[#64748b] hover:text-[#1e293b] flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          {menuOpen && (
                            <div
                              role="menu"
                              className="animate-benchama-modal absolute right-0 top-8 z-30 min-w-[164px] rounded-[22px] bg-white shadow-[0_14px_34px_rgba(15,23,42,0.16)] border border-slate-100 p-1.5 space-y-0.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {isMine && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => startEdit(c)}
                                  className="w-full h-9 px-3 rounded-full text-left text-[13px] font-medium text-[#334155] hover:bg-[#f2f7ff] flex items-center gap-2 cursor-pointer transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5 text-[#5f7690]" />
                                  <span>แก้ไข</span>
                                </button>
                              )}
                              {isSourceOwner && !isMine && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setMenuCommentId(null);
                                    onToggleHideComment(c.id);
                                  }}
                                  className="w-full h-9 px-3 rounded-full text-left text-[13px] font-medium text-[#334155] hover:bg-[#f2f7ff] flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                                >
                                  {c.hidden ? (
                                    <>
                                      <Eye className="w-3.5 h-3.5 text-[#5f7690]" />
                                      <span>แสดงความคิดเห็น</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5 text-[#5f7690]" />
                                      <span>ซ่อนความคิดเห็น</span>
                                    </>
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setMenuCommentId(null);
                                  onDeleteComment(c.id);
                                }}
                                className="w-full h-9 px-3 rounded-full text-left text-[13px] font-medium text-[#b42318] hover:bg-[#fff1f2] flex items-center gap-2 cursor-pointer transition-colors"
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
                      <p className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold">
                        <EyeOff className="w-3 h-3" />
                        <span>ซ่อนอยู่ (เห็นเฉพาะเจ้าของและผู้เขียน)</span>
                      </p>
                    )}

                    {isEditing ? (
                      <div className="mt-2.5 space-y-2.5">
                        <RichTextEditor
                          value={editText}
                          onChange={(next) => {
                            setEditText(next);
                            if (editError) setEditError(null);
                          }}
                          placeholder="แก้ไขความคิดเห็น..."
                          minHeightClass="min-h-[76px]"
                          autoFocus
                          ariaLabel="แก้ไขความคิดเห็น"
                          accounts={accountsList}
                          excludeAccountId={viewerAccount?.id}
                        />

                        {editImage && (
                          <div className="relative rounded-2xl overflow-hidden bg-white border border-[#dce6f2] inline-block max-w-full">
                            <img
                              src={editImage}
                              alt="รูปภาพที่แนบ"
                              className="max-h-[160px] w-auto object-cover block"
                            />
                            <button
                              type="button"
                              onClick={() => setEditImage(null)}
                              aria-label="ลบรูปที่แนบ"
                              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-900/65 hover:bg-slate-900/85 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {editFile && (
                          <div className="flex items-center justify-between gap-2 rounded-full bg-white border border-[#dce6f2] pl-3 pr-1.5 py-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                              <span className="text-[12.5px] font-medium text-[#1e293b] truncate">
                                {editFile.name}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditFile(null)}
                              aria-label="ลบไฟล์ที่แนบ"
                              className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {editTaskId && (
                          <div className="flex items-center justify-between gap-2 rounded-full bg-white border border-[#dce9fb] pl-3 pr-1.5 py-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <ClipboardList className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
                              <span className="text-[12.5px] font-medium text-[#1e293b] truncate">
                                {tasksMap?.get(editTaskId)?.title ?? 'งานที่แนบไว้'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditTaskId(null)}
                              aria-label="ลบงานที่แนบ"
                              className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {editCard && (
                          <div className="flex items-center justify-between gap-2 rounded-full bg-white border border-[#ddd6fe] pl-3 pr-1.5 py-1">
                            <div className="flex items-center gap-2 min-w-0">
                              {editCard === 'stars' ? (
                                <Star className="w-4 h-4 text-[#eab308] shrink-0" fill="#facc15" />
                              ) : (
                                <IdCard className="w-4 h-4 text-[#7c3aed] shrink-0" />
                              )}
                              <span className="text-[12.5px] font-medium text-[#312e81] truncate">
                                {editCard === 'stars' ? 'การ์ดดาวของคุณ' : 'การ์ด BenchamaID'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditCard(null)}
                              aria-label="ลบการ์ดที่แนบ"
                              className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64748b] flex items-center justify-center cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {editError && (
                          <p className="text-[12px] text-[#b42318]">{editError}</p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={editImgInputRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                void pickImage(e, setEditImage, setEditError)
                              }
                            />
                            <input
                              ref={editFileInputRef}
                              type="file"
                              className="hidden"
                              onChange={(e) =>
                                void pickFile(e, setEditFile, setEditError)
                              }
                            />
                            <button
                              type="button"
                              onClick={() => editImgInputRef.current?.click()}
                              className="h-9 px-3 rounded-full bg-white border border-[#dbe5f0] text-[#334155] text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ImagePlus className="w-3.5 h-3.5" />
                              <span>รูปภาพ</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => editFileInputRef.current?.click()}
                              className="h-9 px-3 rounded-full bg-white border border-[#dbe5f0] text-[#334155] text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Paperclip className="w-3.5 h-3.5" />
                              <span>ไฟล์</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCommentId(null);
                                setEditError(null);
                              }}
                              className="h-9 px-3.5 rounded-full bg-white border border-slate-200 text-[12.5px] font-medium text-[#475569] cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(c.id)}
                              className="h-9 px-4 rounded-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[12.5px] font-semibold cursor-pointer"
                            >
                              บันทึก
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        {c.text && (
                          <RichTextContent
                            text={c.text}
                            accountsMap={accountsMap}
                            className="mt-2 text-[14px] text-[#24292f]"
                          />
                        )}

                        {c.imageDataUrl && (
                          <button
                            type="button"
                            onClick={() => onOpenImage?.(c.imageDataUrl!)}
                            className="mt-2.5 block overflow-hidden rounded-2xl bg-white border border-slate-200/70 cursor-zoom-in"
                          >
                            <img
                              src={c.imageDataUrl}
                              alt="รูปภาพในความคิดเห็น"
                              className="max-h-[260px] w-auto object-cover block"
                            />
                          </button>
                        )}

                        {c.fileAttachment &&
                          c.fileAttachment.dataUrl.startsWith('data:') && (
                            <a
                              href={c.fileAttachment.dataUrl}
                              download={c.fileAttachment.name}
                              rel="noopener noreferrer"
                              className="mt-2.5 flex items-center justify-between gap-2.5 rounded-2xl bg-white hover:bg-[#eff5ff] border border-[#dce6f2] px-3.5 py-2.5 transition-colors"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-8 h-8 rounded-full bg-[#eef5ff] text-[var(--app-accent)] flex items-center justify-center shrink-0">
                                  <FileText className="w-4 h-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-[13px] font-semibold text-[#1e293b] truncate">
                                    {c.fileAttachment.name}
                                  </p>
                                  <p className="text-[11px] text-[#64748b]">
                                    {formatFileSize(c.fileAttachment.size)}
                                  </p>
                                </div>
                              </div>
                              <Download className="w-4 h-4 text-[#5f7690] shrink-0" />
                            </a>
                          )}

                        {c.attachedTaskId && (
                          <div className="mt-2.5">
                            {commentTask ? (
                              <button
                                type="button"
                                onClick={() => onOpenTask?.(commentTask.id)}
                                className={`w-full text-left rounded-2xl bg-white hover:bg-[#ebf3ff] border border-[#dce9fb] px-3.5 py-2.5 flex items-start gap-2.5 transition-colors ${
                                  onOpenTask ? 'cursor-pointer' : 'cursor-default'
                                }`}
                              >
                                <span className="w-7 h-7 rounded-full bg-[#f5f9ff] text-[var(--app-accent)] flex items-center justify-center shrink-0 mt-0.5">
                                  <ClipboardList className="w-3.5 h-3.5" />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="text-[11px] font-medium text-[var(--app-accent)]">
                                    งานที่แนบ
                                    {commentTask.subject.trim()
                                      ? ` · ${commentTask.subject}`
                                      : ''}
                                  </p>
                                  <p className="text-[13.5px] font-bold text-[#2b3036] break-words">
                                    {commentTask.title}
                                  </p>
                                  <p className="text-[11.5px] text-[#5f7690] tabular-nums">
                                    {commentTask.dueDate
                                      ? `กำหนดส่ง ${formatThaiDateFromKey(commentTask.dueDate)}`
                                      : `สั่งงาน ${formatThaiDateFromKey(commentTask.assignedDate)}`}
                                  </p>
                                </div>
                              </button>
                            ) : (
                              <div className="rounded-2xl bg-white border border-[#dce9fb] px-3.5 py-2">
                                <p className="text-[12.5px] text-[#6d7e91]">
                                  งานที่แนบไว้ถูกลบแล้ว
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        {c.attachedCard && author && (
                          <div className="mt-2.5 flex justify-start">
                            <DmSharedCardBubble
                              card={
                                c.attachedCard === 'stars'
                                  ? buildStarsDmCard(author)
                                  : buildProfileDmCard(author)
                              }
                              accountsById={accountsMap}
                              isMine={false}
                              onOpenProfile={
                                viewerAccount ? (target) => handleProfileClick(target) : undefined
                              }
                            />
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {!isEditing && viewerAccount && (
                    <div className="mt-1.5 pl-1.5">
                      <HeartLikeControl
                        currentAccountId={viewerAccount.id}
                        reactions={c.reactions}
                        accountsMap={accountsMap}
                        onToggleLike={() => onReactComment(c.id)}
                        allowInspect={false}
                        size="sm"
                      />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
