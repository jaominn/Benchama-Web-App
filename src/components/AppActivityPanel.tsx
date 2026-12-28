import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Bookmark,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Heart,
  MessageCircle,
  MessageSquareText,
  Trash2,
  User,
  Users,
  X,
} from './AppIcons';
import { listAllAccounts, type BenchamaAccount } from '../lib/benchamaAuth';
import { listTasks } from '../lib/benchamaData';
import {
  getDmDisplayName,
  getDmPreviewText,
  listArchivedDmThreads,
  toggleArchiveDmPeer,
} from '../lib/benchamaDm';
import { deletePost, listPosts } from '../lib/benchamaDiscussion';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  GROUPS_UPDATED_EVENT,
  listArchivedDmGroupsForAccount,
  toggleArchiveDmGroup,
  type DmGroupChat,
} from '../lib/benchamaGroups';
import {
  isInCollection,
  listKnowledgeItems,
  listUserCollections,
  toggleCollection,
  toggleKnowledgeLike,
  type KnowledgeItem,
} from '../lib/benchamaKnowledge';
import { GroupChatOverlay } from './CreateGroupPage';
import { stripRichTextTags } from './RichTextTools';
import { SharedContentDetailView } from './SharedContentDetailView';
import { SpringSegmentedTabs } from './SpringSegmentedTabs';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

type ActivityTab = 'collections' | 'likes' | 'comments' | 'posts' | 'tasks' | 'archived';

function safeUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    // ignore invalid URL
  }
  return null;
}

export function AppActivityPanel({
  account,
  onOpenDm,
}: {
  account: BenchamaAccount;
  onOpenDm?: (peerAccountId: string) => void;
}) {
  const [tab, setTab] = useState<ActivityTab>('collections');
  const [version, setVersion] = useState(0);
  const [openedDetail, setOpenedDetail] = useState<{
    kind: 'post' | 'task';
    id: string;
  } | null>(null);
  const [openedKnowledge, setOpenedKnowledge] = useState<KnowledgeItem | null>(null);
  const [openedGroup, setOpenedGroup] = useState<DmGroupChat | null>(null);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.collections, bump);
    window.addEventListener(DATA_EVENTS.knowledge, bump);
    window.addEventListener(DATA_EVENTS.posts, bump);
    window.addEventListener(DATA_EVENTS.tasks, bump);
    window.addEventListener(DATA_EVENTS.directMessages, bump);
    window.addEventListener(GROUPS_UPDATED_EVENT, bump);
    return () => {
      window.removeEventListener(DATA_EVENTS.collections, bump);
      window.removeEventListener(DATA_EVENTS.knowledge, bump);
      window.removeEventListener(DATA_EVENTS.posts, bump);
      window.removeEventListener(DATA_EVENTS.tasks, bump);
      window.removeEventListener(DATA_EVENTS.directMessages, bump);
      window.removeEventListener(GROUPS_UPDATED_EVENT, bump);
    };
  }, []);

  const data = useMemo(() => {
    void version;
    const accountsById = new Map(listAllAccounts().map((a) => [a.id, a]));
    const knowledge = listKnowledgeItems();
    const posts = listPosts();
    const tasks = listTasks();
    const collections = listUserCollections(account.id);
    const likedKnowledge = knowledge.filter((k) => k.likedBy.includes(account.id));
    const likedPosts = posts.filter((p) =>
      (p.reactions ?? []).some((r) => r.accountId === account.id)
    );
    const myComments = posts.flatMap((p) =>
      p.comments
        .filter((c) => c.accountId === account.id)
        .map((c) => ({ postId: p.id, postText: p.text, comment: c }))
    );
    const myPosts = posts.filter((p) => p.createdByAccountId === account.id);
    const myTasks = tasks.filter((t) => t.createdByAccountId === account.id);
    const archivedDms = listArchivedDmThreads(account.id);
    const archivedGroups = listArchivedDmGroupsForAccount(account.id);
    return {
      accountsById,
      knowledge,
      posts,
      tasks,
      collections,
      likedKnowledge,
      likedPosts,
      myComments,
      myPosts,
      myTasks,
      archivedDms,
      archivedGroups,
    };
  }, [account.id, version]);

  const activeKnowledge = openedKnowledge
    ? data.knowledge.find((k) => k.id === openedKnowledge.id) ?? openedKnowledge
    : null;

  const activeGroup = openedGroup
    ? data.archivedGroups.find((g) => g.id === openedGroup.id) ?? null
    : null;

  const tabs: Array<{ id: ActivityTab; label: string }> = [
    { id: 'collections', label: 'คอลเลกชัน' },
    { id: 'archived', label: 'แชทที่จัดเก็บ' },
    { id: 'likes', label: 'ถูกใจ' },
    { id: 'comments', label: 'คอมเมนต์' },
    { id: 'posts', label: 'โพสต์' },
    { id: 'tasks', label: 'งาน' },
  ];

  return (
    <div className="max-w-[640px] mx-auto space-y-4">
      <div className="benchama-edge-fade-x -mx-2 px-2">
        <SpringSegmentedTabs
          layout="scroll"
          size="md"
          tone="solid"
          ariaLabel="กรองกิจกรรมในแอป"
          value={tab}
          onChange={setTab}
          items={tabs}
        />
      </div>

      <div key={tab} className="animate-benchama-tab-panel space-y-3">
      {tab === 'collections' && (
        <div className="space-y-3">
          {data.collections.length === 0 ? (
            <EmptyActivity icon={<Bookmark className="w-9 h-9" />} label="ยังไม่มีรายการในคอลเลกชัน" />
          ) : (
            data.collections.map((c) => {
              const k =
                c.kind === 'knowledge'
                  ? data.knowledge.find((x) => x.id === c.refId)
                  : undefined;
              const p =
                c.kind === 'post'
                  ? data.posts.find((x) => x.id === c.refId)
                  : undefined;
              const t =
                c.kind === 'task'
                  ? data.tasks.find((x) => x.id === c.refId)
                  : undefined;
              const label =
                c.kind === 'knowledge'
                  ? 'การเรียนรู้'
                  : c.kind === 'post'
                  ? 'โพสต์ชุมชน'
                  : 'งานที่แชร์ร่วมกัน';
              const displayTitle =
                k?.title ??
                (p ? stripRichTextTags(p.text) || 'โพสต์รูปภาพ/ไฟล์' : undefined) ??
                t?.title ??
                'รายการที่บันทึกไว้ (อาจถูกลบแล้ว)';
              const canOpen = Boolean(k || p || t);

              return (
                <div
                  key={`${c.kind}-${c.refId}`}
                  className="benchama-card p-4 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    disabled={!canOpen}
                    onClick={() => {
                      if (k) setOpenedKnowledge(k);
                      else if (p) setOpenedDetail({ kind: 'post', id: p.id });
                      else if (t) setOpenedDetail({ kind: 'task', id: t.id });
                    }}
                    className={`min-w-0 flex-1 text-left ${canOpen ? 'cursor-pointer' : 'opacity-60'}`}
                  >
                    <p className="text-[11px] font-bold text-[var(--app-accent)]">{label}</p>
                    <p className="text-[14.5px] font-bold text-[#1e293b] truncate">
                      {displayTitle}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCollection(account.id, c.kind, c.refId)}
                    className="h-8 px-3 rounded-full bg-rose-50 text-rose-600 text-[12px] font-semibold shrink-0 cursor-pointer"
                  >
                    นำออก
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'likes' && (
        <div className="space-y-3">
          {data.likedKnowledge.length === 0 && data.likedPosts.length === 0 ? (
            <EmptyActivity icon={<Heart className="w-9 h-9" />} label="ยังไม่มีรายการที่คุณกดถูกใจ" />
          ) : (
            <>
              {data.likedKnowledge.map((k) => (
                <div
                  key={k.id}
                  className="benchama-card p-4 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => setOpenedKnowledge(k)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-[11px] font-bold text-[var(--app-accent)]">การเรียนรู้</p>
                    <p className="text-[14.5px] font-bold text-[#1e293b] truncate">{k.title}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleKnowledgeLike(k.id, account.id)}
                    className="h-8 px-3 rounded-full bg-rose-50 text-rose-600 text-[12px] font-semibold shrink-0 cursor-pointer"
                  >
                    เลิกถูกใจ
                  </button>
                </div>
              ))}
              {data.likedPosts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setOpenedDetail({ kind: 'post', id: p.id })}
                  className="benchama-card w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#f8fbff] transition"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-[#7c3aed]">โพสต์ชุมชน</p>
                    <p className="text-[14px] text-[#1e293b] line-clamp-2 mt-0.5">
                      {stripRichTextTags(p.text) || 'โพสต์รูปภาพ/ไฟล์'}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#94a3b8] shrink-0" />
                </button>
              ))}
            </>
          )}
        </div>
      )}

      {tab === 'comments' && (
        <div className="space-y-3">
          {data.myComments.length === 0 ? (
            <EmptyActivity icon={<MessageCircle className="w-9 h-9" />} label="คุณยังไม่ได้แสดงความคิดเห็น" />
          ) : (
            data.myComments.map(({ postId, comment, postText }) => (
              <button
                key={comment.id}
                type="button"
                onClick={() => setOpenedDetail({ kind: 'post', id: postId })}
                className="benchama-card w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#f8fbff] transition"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[12px] text-[#64748b] truncate">
                    ในโพสต์: {stripRichTextTags(postText) || 'โพสต์'}
                  </p>
                  <p className="text-[14px] font-semibold text-[#1e293b]">
                    {stripRichTextTags(comment.text) || 'แนบสื่อ'}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#94a3b8] shrink-0" />
              </button>
            ))
          )}
        </div>
      )}

      {tab === 'posts' && (
        <div className="space-y-3">
          {data.myPosts.length === 0 ? (
            <EmptyActivity icon={<MessageSquareText className="w-9 h-9" />} label="คุณยังไม่ได้สร้างโพสต์ในชุมชน" />
          ) : (
            data.myPosts.map((p) => (
              <div
                key={p.id}
                className="benchama-card p-4 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => setOpenedDetail({ kind: 'post', id: p.id })}
                  className="text-[14px] text-[#1e293b] line-clamp-2 flex-1 text-left cursor-pointer"
                >
                  {stripRichTextTags(p.text) || 'โพสต์รูปภาพ/ไฟล์'}
                </button>
                <button
                  type="button"
                  onClick={() => void deletePost(p.id, account.id)}
                  aria-label="ลบโพสต์"
                  className="w-9 h-9 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'tasks' && (
        <div className="space-y-3">
          {data.myTasks.length === 0 ? (
            <EmptyActivity icon={<ClipboardList className="w-9 h-9" />} label="คุณยังไม่ได้เพิ่มงานที่แชร์ร่วมกัน" />
          ) : (
            data.myTasks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setOpenedDetail({ kind: 'task', id: t.id })}
                className="benchama-card w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#f8fbff] transition"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[11.5px] font-bold text-[var(--app-accent)]">{t.subject}</p>
                  <p className="text-[15px] font-bold text-[#1e293b] truncate">{t.title}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#94a3b8] shrink-0" />
              </button>
            ))
          )}
        </div>
      )}

      {tab === 'archived' && (
        <div className="space-y-3">
          {data.archivedGroups.length === 0 && data.archivedDms.length === 0 ? (
            <EmptyActivity
              icon={<Archive className="w-9 h-9" />}
              label="ยังไม่มีแชทที่จัดเก็บไว้"
            />
          ) : (
            <>
              {data.archivedGroups.map((grp) => {
                const lastMsg = grp.messages[grp.messages.length - 1];
                const preview = lastMsg
                  ? lastMsg.text.trim() ||
                    (lastMsg.voiceAttachment
                      ? 'คลิปเสียง'
                      : lastMsg.imageDataUrl
                        ? 'รูปภาพ'
                        : lastMsg.fileAttachment
                          ? `ไฟล์: ${lastMsg.fileAttachment.name}`
                          : `สมาชิก ${grp.memberIds.length} คน`)
                  : `สมาชิก ${grp.memberIds.length} คน`;
                return (
                  <div
                    key={grp.id}
                    className="benchama-card p-3.5 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenedGroup(grp)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="w-11 h-11 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] flex items-center justify-center overflow-hidden shrink-0 ring-1 ring-black/5">
                        {grp.avatarDataUrl ? (
                          <img
                            src={grp.avatarDataUrl}
                            alt={grp.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Users className="w-5 h-5" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-[var(--app-accent)]">แชทกลุ่ม</p>
                        <p className="text-[14.5px] font-bold text-[#1e293b] truncate">
                          {grp.name}
                        </p>
                        <p className="text-[12.5px] text-[#64748b] truncate">{preview}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleArchiveDmGroup(grp.id, account.id)}
                      className="h-8 px-3 rounded-full bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-[12px] font-semibold shrink-0 cursor-pointer transition-colors"
                    >
                      นำออก
                    </button>
                  </div>
                );
              })}

              {data.archivedDms.map((thread) => {
                const peer = data.accountsById.get(thread.peerAccountId);
                if (!peer) return null;
                const peerName = getDmDisplayName(account.id, peer);
                const preview = getDmPreviewText(thread.lastMessage) || 'ข้อความ';
                return (
                  <div
                    key={thread.threadId}
                    className="benchama-card p-3.5 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onOpenDm?.(peer.id);
                      }}
                      disabled={!onOpenDm}
                      className={`flex items-center gap-3 min-w-0 flex-1 text-left ${
                        onOpenDm ? 'cursor-pointer' : 'opacity-80'
                      }`}
                    >
                      <span className="w-11 h-11 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                        {peer.profile.avatarDataUrl ? (
                          <img
                            src={peer.profile.avatarDataUrl}
                            alt={peerName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-5 h-5 text-[#5a9fff]" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14.5px] font-bold text-[#1e293b] truncate flex items-center gap-1 min-w-0">
                          <span className="truncate">{peerName}</span>
                          <VerifiedBadge
                            account={peer}
                            handle={peer.handle}
                            className="w-3.5 h-3.5 shrink-0"
                          />
                        </p>
                        <p className="text-[12.5px] text-[#64748b] truncate">{preview}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleArchiveDmPeer(account.id, peer.id)}
                      className="h-8 px-3 rounded-full bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-[12px] font-semibold shrink-0 cursor-pointer transition-colors"
                    >
                      นำออก
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}
      </div>

      {activeGroup && (
        <GroupChatOverlay
          account={account}
          group={activeGroup}
          accountsById={data.accountsById}
          onBack={() => setOpenedGroup(null)}
        />
      )}

      {openedDetail && (
        <SharedContentDetailView
          kind={openedDetail.kind}
          contentId={openedDetail.id}
          viewerAccount={account}
          onClose={() => setOpenedDetail(null)}
          onOpenRelated={(kind, id) => setOpenedDetail({ kind, id })}
        />
      )}

      {activeKnowledge && (
        <ViewportPortal lockScroll>
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setOpenedKnowledge(null)}
            className="fixed inset-0 z-[105] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card w-full max-w-[420px] p-5 space-y-3 max-h-[85dvh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold text-[var(--app-accent)] mb-0.5">
                    {activeKnowledge.category === 'camp'
                      ? 'ค่ายวิชาการ / กิจกรรม'
                      : activeKnowledge.category === 'exam'
                      ? 'สนามสอบ / ทุนการศึกษา'
                      : 'คลังความรู้ชุมชน'}
                  </p>
                  <h3 className="text-[17px] font-bold text-[#1e293b] leading-snug">
                    {activeKnowledge.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenedKnowledge(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[14px] text-[#334155] leading-relaxed whitespace-pre-line">
                {activeKnowledge.description}
              </p>
              {(activeKnowledge.applyPeriod || activeKnowledge.announceDate) && (
                <div className="rounded-2xl bg-[#f4f7fb] p-3 text-[12.5px] text-[#475569] space-y-1">
                  {activeKnowledge.applyPeriod && <p>เปิดรับสมัคร: {activeKnowledge.applyPeriod}</p>}
                  {activeKnowledge.announceDate && <p>ประกาศผล: {activeKnowledge.announceDate}</p>}
                </div>
              )}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => toggleKnowledgeLike(activeKnowledge.id, account.id)}
                  className={`flex-1 h-10 rounded-full text-[13px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeKnowledge.likedBy.includes(account.id)
                      ? 'bg-rose-50 text-rose-600'
                      : 'bg-[#f1f5f9] text-[#475569]'
                  }`}
                >
                  <Heart className="w-4 h-4" />
                  <span>{activeKnowledge.likedBy.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleCollection(account.id, 'knowledge', activeKnowledge.id)}
                  className={`flex-1 h-10 rounded-full text-[13px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    isInCollection(account.id, 'knowledge', activeKnowledge.id)
                      ? 'bg-[#eef5ff] text-[var(--app-accent)]'
                      : 'bg-[#f1f5f9] text-[#475569]'
                  }`}
                >
                  <Bookmark className="w-4 h-4" />
                  <span>
                    {isInCollection(account.id, 'knowledge', activeKnowledge.id)
                      ? 'บันทึกแล้ว'
                      : 'บันทึก'}
                  </span>
                </button>
              </div>
              {safeUrl(activeKnowledge.link) && (
                <a
                  href={safeUrl(activeKnowledge.link)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="benchama-primary-btn w-full h-10 text-[13.5px] font-bold flex items-center justify-center gap-1.5"
                >
                  <span>เปิดลิงก์ต้นทาง</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        </ViewportPortal>
      )}
    </div>
  );
}

function EmptyActivity({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="min-h-[38vh] flex flex-col items-center justify-center text-center text-[#94a3b8] gap-2.5">
      {icon}
      <p className="text-[14.5px] font-semibold text-[#64748b]">{label}</p>
    </div>
  );
}
