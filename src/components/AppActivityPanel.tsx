import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  ClipboardList,
  Heart,
  MessageCircle,
  MessageSquareText,
  Trash2,
} from './AppIcons';
import type { BenchamaAccount } from '../lib/benchamaAuth';
import { listTasks } from '../lib/benchamaData';
import { deletePost, listPosts } from '../lib/benchamaDiscussion';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  listKnowledgeItems,
  listUserCollections,
  toggleCollection,
  toggleKnowledgeLike,
} from '../lib/benchamaKnowledge';
import { stripRichTextTags } from './RichTextTools';

type ActivityTab = 'collections' | 'likes' | 'comments' | 'posts' | 'tasks';

export function AppActivityPanel({ account }: { account: BenchamaAccount }) {
  const [tab, setTab] = useState<ActivityTab>('collections');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.collections, bump);
    window.addEventListener(DATA_EVENTS.knowledge, bump);
    window.addEventListener(DATA_EVENTS.posts, bump);
    window.addEventListener(DATA_EVENTS.tasks, bump);
    return () => {
      window.removeEventListener(DATA_EVENTS.collections, bump);
      window.removeEventListener(DATA_EVENTS.knowledge, bump);
      window.removeEventListener(DATA_EVENTS.posts, bump);
      window.removeEventListener(DATA_EVENTS.tasks, bump);
    };
  }, []);

  const data = useMemo(() => {
    void version;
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
    return { knowledge, collections, likedKnowledge, likedPosts, myComments, myPosts, myTasks };
  }, [account.id, version]);

  const tabs: Array<{ id: ActivityTab; label: string }> = [
    { id: 'collections', label: 'คอลเลกชัน' },
    { id: 'likes', label: 'ถูกใจ' },
    { id: 'comments', label: 'คอมเมนต์' },
    { id: 'posts', label: 'โพสต์' },
    { id: 'tasks', label: 'งาน' },
  ];

  return (
    <div className="max-w-[640px] mx-auto space-y-4">
      <div className="flex flex-nowrap overflow-x-auto benchama-no-scrollbar gap-1.5 p-1.5 rounded-full bg-white/90 shadow-[0_4px_16px_rgba(15,23,42,0.06)]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`h-9 px-4 rounded-full text-[13px] font-bold shrink-0 cursor-pointer transition ${
              tab === t.id
                ? 'bg-[var(--app-accent)] text-white shadow-xs'
                : 'text-[#5f7690] hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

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
              return (
                <div
                  key={`${c.kind}-${c.refId}`}
                  className="benchama-card p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[var(--app-accent)]">
                      {c.kind === 'knowledge' ? 'การเรียนรู้' : c.kind}
                    </p>
                    <p className="text-[14.5px] font-bold text-[#1e293b] truncate">
                      {k?.title ?? c.refId}
                    </p>
                  </div>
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
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[var(--app-accent)]">การเรียนรู้</p>
                    <p className="text-[14.5px] font-bold text-[#1e293b] truncate">{k.title}</p>
                  </div>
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
                <div key={p.id} className="benchama-card p-4">
                  <p className="text-[11px] font-bold text-[#7c3aed]">โพสต์ชุมชน</p>
                  <p className="text-[14px] text-[#1e293b] line-clamp-2 mt-0.5">
                    {stripRichTextTags(p.text) || 'โพสต์รูปภาพ/ไฟล์'}
                  </p>
                </div>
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
            data.myComments.map(({ comment, postText }) => (
              <div key={comment.id} className="benchama-card p-4 space-y-1">
                <p className="text-[12px] text-[#64748b] truncate">
                  ในโพสต์: {stripRichTextTags(postText) || 'โพสต์'}
                </p>
                <p className="text-[14px] font-semibold text-[#1e293b]">
                  {stripRichTextTags(comment.text) || 'แนบสื่อ'}
                </p>
              </div>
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
                <p className="text-[14px] text-[#1e293b] line-clamp-2 flex-1">
                  {stripRichTextTags(p.text) || 'โพสต์รูปภาพ/ไฟล์'}
                </p>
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
              <div key={t.id} className="benchama-card p-4 space-y-0.5">
                <p className="text-[11.5px] font-bold text-[var(--app-accent)]">{t.subject}</p>
                <p className="text-[15px] font-bold text-[#1e293b]">{t.title}</p>
              </div>
            ))
          )}
        </div>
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
