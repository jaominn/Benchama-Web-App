import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  Link2,
  Share2,
  Sparkles,
  Trash2,
  User,
  X,
} from './AppIcons';
import {
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { formatThaiDateTimeShort } from '../lib/benchamaData';
import { buildKnowledgeDmCard } from '../lib/benchamaDm';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  deleteKnowledgeItem,
  isInCollection,
  listKnowledgeItems,
  MAX_KNOWLEDGE_IMAGES,
  toggleCollection,
  toggleKnowledgeLike,
  type KnowledgeItem,
  type OrgSector,
} from '../lib/benchamaKnowledge';
import { buildKnowledgeShareUrl, copyTextToClipboard } from '../lib/benchamaShare';
import { useAnimatedClose } from '../lib/useAnimatedClose';
import { useProfilePreview } from './ProfilePreviewContext';
import { ShareToDmPickerModal } from './ShareToDmPickerModal';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

function getSafeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {
    // ignore invalid URL
  }
  return null;
}

const KNOWLEDGE_SECTOR_LABELS: Record<OrgSector, string> = {
  public: 'หน่วยงานรัฐ',
  private: 'เอกชน',
  other: 'อื่นๆ',
};

const DETAIL_CONTENT_MASK_GRADIENT =
  'linear-gradient(to bottom, transparent 0px, #000 18px, #000 calc(100% - 18px), transparent 100%)';

export interface KnowledgeDetailPageProps {
  item: KnowledgeItem;
  account: BenchamaAccount | null;
  standalonePage?: boolean;
  onClose: () => void;
  onDeleted?: () => void;
}

/**
 * Full-screen dedicated detail page for Camps & Exam Archives (matching SharedContentDetailView).
 */
export function KnowledgeDetailPage({
  item: initialItem,
  account,
  standalonePage = false,
  onClose,
  onDeleted,
}: KnowledgeDetailPageProps) {
  const { isClosing, triggerClose } = useAnimatedClose(onClose);
  const { openProfile } = useProfilePreview();
  const [version, setVersion] = useState(0);
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.knowledge, bump);
    window.addEventListener(DATA_EVENTS.collections, bump);
    return () => {
      window.removeEventListener(DATA_EVENTS.knowledge, bump);
      window.removeEventListener(DATA_EVENTS.collections, bump);
    };
  }, []);

  useEffect(() => {
    return subscribeAccountsUpdated(() => setAccountsVersion((v) => v + 1));
  }, []);

  const liveItem = useMemo(() => {
    void version;
    return listKnowledgeItems().find((k) => k.id === initialItem.id) ?? initialItem;
  }, [initialItem, version]);

  const rawAuthorHandle = typeof liveItem.authorHandle === 'string' ? liveItem.authorHandle : '';
  const author = useMemo(() => {
    void accountsVersion;
    const all = listAllAccounts();
    return (
      all.find((a) => a.id === liveItem.authorAccountId) ??
      (rawAuthorHandle
        ? all.find(
            (a) => (a.handle || '').toLowerCase() === rawAuthorHandle.toLowerCase()
          ) ?? null
        : null)
    );
  }, [liveItem.authorAccountId, rawAuthorHandle, accountsVersion]);

  const isCampAccount =
    Boolean(account) &&
    ((account!.handle || '').trim().toLowerCase().replace(/^@+/, '') === 'camp' ||
      (account!.username || '').trim().toLowerCase().replace(/^@+/, '') === 'camp');
  const canDelete = Boolean(
    account && (isCampAccount || liveItem.authorAccountId === account.id)
  );

  const isExam = liveItem.category === 'exam' || liveItem.subType === 'exam';
  const headerTitle = isExam ? 'คลังข้อสอบ' : 'คลังค่าย';

  const categoryLabel =
    liveItem.category === 'camp'
      ? 'คลังค่าย'
      : liveItem.category === 'exam'
        ? 'คลังข้อสอบ'
        : liveItem.subType === 'exam'
          ? 'คลังข้อสอบ · ชุมชน'
          : 'คลังค่าย · ชุมชน';

  const categoryChipStyle = isExam
    ? 'bg-[#f3e8ff] text-[#6d28d9]'
    : liveItem.category === 'community'
      ? 'bg-[#ecfdf5] text-[#047857]'
      : 'bg-[#dceeff] text-[#1e3a5f]';

  const fallbackAuthorName =
    rawAuthorHandle.toLowerCase() === 'camp'
      ? 'คลังค่าย & ข้อสอบ'
      : rawAuthorHandle || 'BenchamaID';
  const authorName = author?.profile.displayName || fallbackAuthorName;
  const authorHandle = author?.handle || rawAuthorHandle || 'benchama';

  const images = Array.isArray(liveItem.images)
    ? liveItem.images.slice(0, MAX_KNOWLEDGE_IMAGES)
    : [];
  const likedBy = Array.isArray(liveItem.likedBy) ? liveItem.likedBy : [];
  const tags = Array.isArray(liveItem.tags) ? liveItem.tags : [];
  const safeLink = getSafeExternalUrl(liveItem.link);
  const liked = account ? likedBy.includes(account.id) : false;
  const saved = account ? isInCollection(account.id, 'knowledge', liveItem.id) : false;
  const shareUrl = buildKnowledgeShareUrl(liveItem.id);
  const sharedCard = useMemo(
    () =>
      buildKnowledgeDmCard({
        knowledgeId: liveItem.id,
        authorAccountId: liveItem.authorAccountId || author?.id || 'system_camp',
        authorName,
        authorHandle,
        category: liveItem.category,
        subType: liveItem.subType,
        title: liveItem.title,
        description: liveItem.description || '',
        studyTrack: liveItem.studyTrack,
        applyPeriod: liveItem.applyPeriod,
        createdAt: liveItem.createdAt,
      }),
    [liveItem, author?.id, authorName, authorHandle]
  );

  const handleCopyShareLink = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (!ok) return;
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleDelete = () => {
    deleteKnowledgeItem(liveItem.id);
    onDeleted?.();
    triggerClose();
  };

  return (
    <ViewportPortal lockScroll>
      <div
        role="region"
        aria-label={liveItem.title}
        className={`fixed inset-0 z-[106] benchama-backdrop flex flex-col overflow-hidden ${
          isClosing
            ? 'animate-benchama-slide-right-exit'
            : 'animate-benchama-slide-right'
        }`}
      >
        {/* Top Floating Header Bar (matches SharedContentDetailView) */}
        <header
          className="relative z-30 shrink-0 px-5 sm:px-6"
          style={{
            paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)',
            paddingBottom: '0.5rem',
          }}
        >
          <div className="relative z-10 w-full max-w-[680px] mx-auto min-h-[48px] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={triggerClose}
              aria-label={standalonePage ? 'กลับสู่หน้าหลัก' : 'ย้อนกลับ'}
              className="w-[46px] h-[46px] rounded-full bg-white/92 hover:bg-white shadow-[0_6px_18px_rgba(15,23,42,0.1)] text-[#2b3036] flex items-center justify-center active:scale-[0.94] transition-all shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
            </button>

            <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-[calc(100%-120px)] flex items-center justify-center gap-1.5 min-w-0 [text-shadow:0_1px_12px_rgba(255,255,255,0.92)]">
              {isExam ? (
                <BookOpen className="w-4 h-4 text-[#7c3aed] shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#2563eb] shrink-0" />
              )}
              <h1 className="text-[17px] sm:text-[18px] font-bold text-[#1e293b] truncate">
                {headerTitle}
              </h1>
            </div>

            <span className="w-[46px] shrink-0" aria-hidden="true" />
          </div>
        </header>

        {/* Scrollable Content Region with soft vertical fade */}
        <div
          className="relative z-10 flex-1 min-h-0 flex flex-col"
          style={{
            WebkitMaskImage: DETAIL_CONTENT_MASK_GRADIENT,
            maskImage: DETAIL_CONTENT_MASK_GRADIENT,
          }}
        >
          <div className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y">
            <div
              className="w-full max-w-[680px] mx-auto px-4 sm:px-6 pt-4"
              style={{
                paddingBottom: safeLink
                  ? 'calc(env(safe-area-inset-bottom, 0px) + 6.5rem)'
                  : 'calc(env(safe-area-inset-bottom, 0px) + 2.5rem)',
              }}
            >
              <article className="benchama-card animate-benchama-card px-5 py-5 sm:px-6 space-y-4">
                {/* Author Header Row */}
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    disabled={!account}
                    onClick={() => {
                      if (account) openProfile(author ?? authorHandle);
                    }}
                    className={`flex items-center gap-3 min-w-0 text-left transition-opacity ${
                      account ? 'cursor-pointer hover:opacity-85' : 'cursor-default'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                      {author?.profile.avatarDataUrl ? (
                        <img
                          src={author.profile.avatarDataUrl}
                          alt={authorName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-5 h-5 text-[#5a9fff]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[15px] font-bold text-[#2b3036] hover:text-[var(--app-accent)] flex items-center gap-1 min-w-0 leading-tight">
                        <span className="truncate">{authorName}</span>
                        <VerifiedBadge
                          account={author}
                          handle={authorHandle}
                          className="w-[15px] h-[15px]"
                        />
                      </p>
                      <p className="text-[12px] text-[#6e7e91] tabular-nums">
                        @{authorHandle} · {formatThaiDateTimeShort(liveItem.createdAt)}
                      </p>
                    </div>
                  </button>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      aria-label="ลบรายการ"
                      className="w-10 h-10 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4.5 h-4.5" />
                    </button>
                  )}
                </div>

                {/* Category / Sector / Study Track Badges */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${categoryChipStyle}`}
                  >
                    {categoryLabel}
                  </span>
                  {liveItem.sector && KNOWLEDGE_SECTOR_LABELS[liveItem.sector] && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#f1f5f9] text-[#475569] text-[12px] font-semibold">
                      {KNOWLEDGE_SECTOR_LABELS[liveItem.sector]}
                    </span>
                  )}
                  {liveItem.studyTrack && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#f1f5f9] text-[#475569] text-[12px] font-semibold">
                      {liveItem.studyTrack}
                    </span>
                  )}
                </div>

                {/* Title */}
                <h2 className="text-[19px] sm:text-[21px] font-bold text-[#1e293b] leading-snug break-words">
                  {liveItem.title}
                </h2>

                {/* Full Description */}
                {liveItem.description && (
                  <p className="text-[15px] text-[#334155] leading-relaxed whitespace-pre-line break-words">
                    {liveItem.description}
                  </p>
                )}

                {/* Attached Images */}
                {images.length > 0 && (
                  <div
                    className={`grid gap-2 ${
                      images.length === 1
                        ? 'grid-cols-1'
                        : images.length === 2
                          ? 'grid-cols-2'
                          : 'grid-cols-3'
                    }`}
                  >
                    {images.map((imgUrl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        aria-label={`ดูรูปภาพที่ ${idx + 1}`}
                        className={`relative overflow-hidden rounded-2xl bg-[#f4f7fb] cursor-pointer active:scale-[0.98] transition-transform ${
                          images.length === 1
                            ? 'aspect-[16/10] max-h-[380px] w-full'
                            : images.length === 2
                              ? 'aspect-[4/3]'
                              : idx === 0 && images.length === 4
                                ? 'col-span-3 aspect-[16/9]'
                                : idx === 0 && images.length === 5
                                  ? 'col-span-2 row-span-2 aspect-[4/3]'
                                  : 'aspect-square'
                        }`}
                      >
                        <img
                          src={imgUrl}
                          alt={`${liveItem.title} (${idx + 1})`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}

                {/* Schedule Dates Card */}
                {(liveItem.applyPeriod || liveItem.announceDate) && (
                  <div className="rounded-2xl bg-[#f4f7fb] px-4 py-3.5 text-[13.5px] text-[#334155] space-y-1.5">
                    {liveItem.applyPeriod && (
                      <div className="flex items-start gap-2">
                        <Calendar className="w-4 h-4 text-[var(--app-accent)] mt-0.5 shrink-0" />
                        <p>
                          <span className="font-semibold text-[#1e293b]">
                            เปิดรับสมัคร:
                          </span>{' '}
                          {liveItem.applyPeriod}
                        </p>
                      </div>
                    )}
                    {liveItem.announceDate && (
                      <div className="flex items-start gap-2">
                        <Calendar className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                        <p>
                          <span className="font-semibold text-[#1e293b]">
                            ประกาศผล:
                          </span>{' '}
                          {liveItem.announceDate}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Tags */}
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((tg) => (
                      <span
                        key={tg}
                        className="px-2.5 py-0.5 rounded-full bg-[#f4f7fb] text-[#4b5b6c] text-[12.5px] font-medium"
                      >
                        #{tg}
                      </span>
                    ))}
                  </div>
                )}

                {/* Action Pills (matches SharedContentDetailView like / bookmark / share / copy-link) */}
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!account}
                    onClick={() => {
                      if (!account) return;
                      toggleKnowledgeLike(liveItem.id, account.id);
                      setVersion((v) => v + 1);
                    }}
                    aria-pressed={liked}
                    className={`h-[40px] px-4 rounded-full inline-flex items-center justify-center gap-1.5 text-[13.5px] font-semibold active:scale-95 transition-all tabular-nums ${
                      account ? 'cursor-pointer' : 'opacity-70 cursor-default'
                    } ${
                      liked
                        ? 'bg-rose-50 text-rose-600'
                        : 'bg-[#f1f5f9] hover:bg-[#e8eff7] text-[#475569]'
                    }`}
                  >
                    <Heart
                      className="w-4 h-4"
                      fill={liked ? 'currentColor' : 'none'}
                    />
                    <span>{likedBy.length}</span>
                  </button>

                  {account && (
                    <button
                      type="button"
                      onClick={() => {
                        toggleCollection(account.id, 'knowledge', liveItem.id);
                        setVersion((v) => v + 1);
                      }}
                      aria-pressed={saved}
                      className={`h-[40px] px-4 rounded-full inline-flex items-center justify-center gap-1.5 text-[13.5px] font-semibold active:scale-95 transition-all cursor-pointer ${
                        saved
                          ? 'bg-[#eef5ff] text-[var(--app-accent)]'
                          : 'bg-[#f1f5f9] hover:bg-[#e8eff7] text-[#475569]'
                      }`}
                    >
                      <Bookmark
                        className="w-4 h-4"
                        fill={saved ? 'currentColor' : 'none'}
                      />
                      <span>{saved ? 'บันทึกแล้ว' : 'บันทึก'}</span>
                    </button>
                  )}

                  {account && (
                    <button
                      type="button"
                      onClick={() => setShareOpen(true)}
                      className="h-[40px] px-4 rounded-full inline-flex items-center justify-center gap-1.5 text-[13.5px] font-semibold bg-[#f1f5f9] hover:bg-[#e8eff7] text-[#475569] active:scale-95 transition-all cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>แชร์ไปแชต</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink()}
                    className={`h-[40px] px-4 rounded-full inline-flex items-center justify-center gap-1.5 text-[13.5px] font-semibold active:scale-95 transition-all cursor-pointer ${
                      copiedLink
                        ? 'bg-[#dcfce7] text-[#166534]'
                        : 'bg-[#f1f5f9] hover:bg-[#e8eff7] text-[#475569]'
                    }`}
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-4 h-4" strokeWidth={2.4} />
                        <span>คัดลอกลิงก์แล้ว</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="w-4 h-4" />
                        <span>คัดลอกลิงก์</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            </div>
          </div>
        </div>

        {/* Fixed Floating External Link Button (no outer frame) */}
        {safeLink && (
          <div
            className="fixed inset-x-0 bottom-0 z-20 px-4 sm:px-6 pt-5 pointer-events-none"
            style={{
              paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.9rem)',
              background:
                'linear-gradient(to top, rgba(242,248,255,0.94) 48%, rgba(242,248,255,0.62) 78%, rgba(242,248,255,0) 100%)',
            }}
          >
            <div className="max-w-[680px] mx-auto pointer-events-auto">
              <a
                href={safeLink}
                target="_blank"
                rel="noopener noreferrer"
                className="benchama-primary-btn w-full h-[46px] px-5 text-[14.5px] font-bold inline-flex items-center justify-center gap-2 no-underline shadow-[0_8px_22px_var(--app-accent-shadow)] active:scale-[0.98] transition-transform"
              >
                <span>เปิดลิงก์ต้นทาง</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
            </div>
          </div>
        )}
      </div>

      {shareOpen && account && (
        <ShareToDmPickerModal
          currentAccount={account}
          zIndexClass="z-[112]"
          title={
            isExam
              ? 'แชร์คลังข้อสอบไปยังข้อความ'
              : liveItem.category === 'community'
                ? 'แชร์รายการจากชุมชนไปยังข้อความ'
                : 'แชร์ค่ายไปยังข้อความ'
          }
          sharedCard={sharedCard}
          onClose={() => setShareOpen(false)}
          onSent={() => {}}
        />
      )}
      {/* Delete confirmation dialog */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDelete(false)}
          className="fixed inset-0 z-[115] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="benchama-card animate-benchama-modal w-full max-w-[340px] p-5 space-y-4 text-center"
          >
            <h3 className="text-[17px] font-bold text-[#1e293b]">
              ลบรายการนี้ใช่ไหม?
            </h3>
            <p className="text-[13.5px] text-[#64748b] leading-relaxed">
              เมื่อลบแล้วรายการนี้จะหายไปจากคลังทันที
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-11 rounded-full bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-[14px] font-semibold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="h-11 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-[14px] font-semibold cursor-pointer"
              >
                ลบรายการ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxIndex !== null && images[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ดูรูปภาพขนาดใหญ่"
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-[120] bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="ปิดรูปภาพ"
            className="fixed top-5 right-5 z-20 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((prev) =>
                    prev === null ? 0 : (prev - 1 + images.length) % images.length
                  );
                }}
                aria-label="รูปก่อนหน้า"
                className="fixed left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((prev) =>
                    prev === null ? 0 : (prev + 1) % images.length
                  );
                }}
                aria-label="รูปถัดไป"
                className="fixed right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <img
            src={images[lightboxIndex]}
            alt={`${liveItem.title} (${lightboxIndex + 1})`}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[86dvh] rounded-2xl object-contain"
          />

          {images.length > 1 && (
            <div className="fixed bottom-6 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/55 text-white text-[12px] font-semibold tabular-nums">
              {lightboxIndex + 1} / {images.length}
            </div>
          )}
        </div>
      )}
    </ViewportPortal>
  );
}
