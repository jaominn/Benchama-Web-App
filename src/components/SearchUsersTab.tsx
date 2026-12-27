import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  Newspaper,
  Sparkles,
  User,
  X,
} from './AppIcons';
import {
  formatBaseRoomSyncCode,
  formatClassLabel,
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { listTasks, type AttendanceRecord } from '../lib/benchamaData';
import { listPosts } from '../lib/benchamaDiscussion';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { useAppLanguage } from '../lib/benchamaI18n';
import { listKnowledgeItems } from '../lib/benchamaKnowledge';
import { getRecentNews, type NewsSource } from '../lib/benchamaNews';
import { canSeeOnlineDot } from '../lib/benchamaSocial';
import { FixedHeaderFadeScrim } from './FixedHeaderFadeScrim';
import { LearningView } from './LearningView';
import { NewsModal } from './NewsView';
import { useProfilePreview } from './ProfilePreviewContext';
import { PullToRefresh } from './PullToRefresh';
import { stripRichTextTags } from './RichTextTools';
import { SharedContentDetailView } from './SharedContentDetailView';
import { SearchUicon } from './Uicons';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

type ExploreCategory = 'all' | 'profile' | 'camp' | 'post' | 'task' | 'news';

const CATEGORY_OPTIONS: Array<{ id: ExploreCategory; label: string }> = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'profile', label: 'โปรไฟล์' },
  { id: 'camp', label: 'ค่าย' },
  { id: 'post', label: 'โพสต์' },
  { id: 'task', label: 'งาน' },
  { id: 'news', label: 'ข่าว' },
];

interface SearchUsersTabProps {
  account: BenchamaAccount;
  todayRecord: AttendanceRecord | null;
  onTodayRecordChange?: (record: AttendanceRecord | null) => void;
  onOpenDm?: (peerAccountId: string) => void;
}

export function SearchUsersTab({ account }: SearchUsersTabProps) {
  const { t } = useAppLanguage();
  const { openProfile } = useProfilePreview();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [category, setCategory] = useState<ExploreCategory>('all');
  const [version, setVersion] = useState(0);
  const [openLearning, setOpenLearning] = useState(false);
  const [openNewsSource, setOpenNewsSource] = useState<NewsSource | null>(null);
  const [detailTarget, setDetailTarget] = useState<{
    kind: 'post' | 'task';
    id: string;
  } | null>(null);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const unsub = subscribeAccountsUpdated(bump);
    window.addEventListener(DATA_EVENTS.posts, bump);
    window.addEventListener(DATA_EVENTS.tasks, bump);
    window.addEventListener(DATA_EVENTS.knowledge, bump);
    return () => {
      unsub();
      window.removeEventListener(DATA_EVENTS.posts, bump);
      window.removeEventListener(DATA_EVENTS.tasks, bump);
      window.removeEventListener(DATA_EVENTS.knowledge, bump);
    };
  }, []);

  const data = useMemo(() => {
    void version;
    const accounts = listAllAccounts();
    const officialSchool = accounts.find(
      (a) => a.handle.toLowerCase() === 'benchamarachuthit'
    );
    const officialCouncil = accounts.find(
      (a) => a.handle.toLowerCase() === 'studentconcil'
    );
    const knowledge = listKnowledgeItems();
    const posts = listPosts();
    const tasks = listTasks();
    const councilNews = getRecentNews('council', 30);
    const schoolNews = getRecentNews('school', 30);
    return {
      accounts,
      officialSchool,
      officialCouncil,
      knowledge,
      posts,
      tasks,
      news: [...councilNews, ...schoolNews],
      councilNews,
    };
  }, [version]);

  const q = deferredQuery.trim().toLowerCase();
  const isSearching = q.length > 0 || category !== 'all';

  const results = useMemo(() => {
    const matchedAccounts =
      category === 'all' || category === 'profile'
        ? data.accounts.filter((u) => {
            if (!q) return true;
            const name = (u.profile.displayName || u.handle).toLowerCase();
            const cls = formatClassLabel(u.profile, u.handle).toLowerCase();
            const code = formatBaseRoomSyncCode(u.profile, u.handle).toLowerCase();
            return (
              name.includes(q) ||
              u.handle.toLowerCase().includes(q) ||
              cls.includes(q) ||
              code.includes(q)
            );
          })
        : [];

    const matchedCamps =
      category === 'all' || category === 'camp'
        ? data.knowledge.filter((k) => {
            if (!q) return true;
            return (
              k.title.toLowerCase().includes(q) ||
              k.description.toLowerCase().includes(q) ||
              k.tags.some((tg) => tg.toLowerCase().includes(q))
            );
          })
        : [];

    const matchedPosts =
      category === 'all' || category === 'post'
        ? data.posts.filter((p) => {
            const plain = stripRichTextTags(p.text).toLowerCase();
            if (!q) return true;
            return plain.includes(q);
          })
        : [];

    const matchedTasks =
      category === 'all' || category === 'task'
        ? data.tasks.filter((tk) => {
            if (!q) return true;
            return (
              tk.title.toLowerCase().includes(q) ||
              (tk.subject ?? '').toLowerCase().includes(q)
            );
          })
        : [];

    const matchedNews =
      category === 'all' || category === 'news'
        ? data.news.filter((n) => {
            if (!q) return true;
            return (
              n.title.toLowerCase().includes(q) ||
              n.summary.toLowerCase().includes(q)
            );
          })
        : [];

    return {
      accounts: matchedAccounts.slice(0, 20),
      camps: matchedCamps.slice(0, 12),
      posts: matchedPosts.slice(0, 12),
      tasks: matchedTasks.slice(0, 12),
      news: matchedNews.slice(0, 12),
    };
  }, [category, data, q]);

  const totalCount =
    results.accounts.length +
    results.camps.length +
    results.posts.length +
    results.tasks.length +
    results.news.length;

  return (
    <PullToRefresh onRefresh={() => setVersion((v) => v + 1)}>
      <ViewportPortal>
        <header
          className="fixed top-0 inset-x-0 z-20 pointer-events-none px-5 sm:px-6 md:px-8"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <FixedHeaderFadeScrim height="11.2rem" />
          <div className="relative z-10 w-full max-w-[460px] md:max-w-[780px] mx-auto">
            <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold tracking-[-0.02em] text-[#222831] [text-shadow:0_1px_12px_rgba(255,255,255,0.92)]">
              {t('สำรวจ', 'Explore')}
            </h1>

            {/* Instant Combobox Search */}
            <div className="mt-2.5 relative pointer-events-auto">
              <SearchUicon
                strokeWidth={2.4}
                className="w-[18px] h-[18px] text-[#7c8c9e] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="text"
                role="combobox"
                aria-expanded={isSearching}
                aria-label="ค้นหาโปรไฟล์ ค่าย โพสต์ งาน ข่าว"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาผู้คน ค่าย ข้อสอบ โพสต์ งาน ข่าว..."
                className="w-full h-[46px] pl-11 pr-10 rounded-full bg-white/95 shadow-[0_6px_18px_rgba(15,23,42,0.08)] text-[14.5px] text-[#1e293b] placeholder:text-[#8492a2] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="ล้างคำค้นหา"
                  className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Category filter strip */}
            <div className="mt-2 flex items-center gap-1.5 overflow-x-auto benchama-no-scrollbar pointer-events-auto pb-0.5">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategory(opt.id)}
                  className={`h-8 px-3.5 rounded-full text-[12.5px] font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    category === opt.id
                      ? 'bg-[var(--app-accent)] text-white shadow-xs'
                      : 'bg-white/90 text-[#475569] shadow-xs hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </header>
      </ViewportPortal>

      <div
        className="w-full max-w-[460px] md:max-w-[780px] mx-auto px-5 sm:px-6 md:px-8 pb-28 space-y-5"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 10.6rem)' }}
      >
        {!isSearching ? (
          /* Bento Grid Showcase */
          <div className="space-y-4">
            {/* Official Accounts Bento Pair */}
            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  acct: data.officialSchool,
                  fallbackHandle: 'benchamarachuthit',
                  title: 'โรงเรียนเบญจมฯ',
                  sub: '@benchamarachuthit',
                  bg: 'from-[#eff6ff] to-[#dbeafe]',
                },
                {
                  acct: data.officialCouncil,
                  fallbackHandle: 'studentconcil',
                  title: 'สภานักเรียนฯ',
                  sub: '@studentconcil',
                  bg: 'from-[#fefce8] to-[#fef08a]',
                },
              ].map((item) => (
                <button
                  key={item.fallbackHandle}
                  type="button"
                  onClick={() =>
                    openProfile(item.acct ?? item.fallbackHandle)
                  }
                  className={`rounded-[26px] bg-gradient-to-br ${item.bg} p-4 text-left shadow-[0_6px_18px_rgba(15,23,42,0.06)] active:scale-[0.98] transition cursor-pointer flex flex-col justify-between min-h-[118px]`}
                >
                  <div className="w-11 h-11 rounded-full bg-white flex items-center justify-center overflow-hidden shadow-xs">
                    {item.acct?.profile.avatarDataUrl ? (
                      <img
                        src={item.acct.profile.avatarDataUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-5 h-5 text-[var(--app-accent)]" />
                    )}
                  </div>
                  <div className="mt-3 min-w-0">
                    <p className="text-[14.5px] font-bold text-[#1e293b] truncate flex items-center gap-1">
                      <span className="truncate">{item.title}</span>
                      <VerifiedBadge handle={item.fallbackHandle} className="w-3.5 h-3.5" />
                    </p>
                    <p className="text-[11.5px] text-[#475569] truncate">{item.sub}</p>
                  </div>
                </button>
              ))}
            </div>

            {/* Featured Learning / Camp card */}
            <button
              type="button"
              onClick={() => setOpenLearning(true)}
              className="w-full benchama-card p-5 text-left flex items-center justify-between gap-3 hover:bg-[#f8fbff] active:scale-[0.99] transition cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-[11.5px] font-bold text-[var(--app-accent)] flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>แนะนำสำหรับคุณ · ค่าย &amp; คลังข้อสอบ</span>
                </p>
                <p className="text-[16px] font-bold text-[#1e293b] mt-1 truncate">
                  {data.knowledge[0]?.title || 'สำรวจค่ายเก็บผลงานและคลังข้อสอบ'}
                </p>
                <p className="text-[12.5px] text-[#64748b] truncate mt-0.5">
                  {data.knowledge.length} รายการพร้อมบันทึกเข้าคอลเลกชัน
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
            </button>

            {/* Council News Highlights */}
            {data.councilNews.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[15.5px] font-bold text-[#1e293b]">
                    ข่าวสารจากสภานักเรียน
                  </h2>
                  <button
                    type="button"
                    onClick={() => setOpenNewsSource('council')}
                    className="text-[12.5px] font-bold text-[var(--app-accent)] cursor-pointer"
                  >
                    ดูทั้งหมด
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {data.councilNews.slice(0, 2).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setOpenNewsSource('council')}
                      className="benchama-card p-4 text-left hover:bg-[#f8fbff] active:scale-[0.985] transition cursor-pointer"
                    >
                      <p className="text-[14px] font-bold text-[#1e293b] line-clamp-2">
                        {n.title}
                      </p>
                      <p className="text-[12px] text-[#64748b] mt-1 line-clamp-1">
                        {n.summary}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Recommended Community Posts */}
            {data.posts.length > 0 && (
              <div className="space-y-2.5">
                <h2 className="text-[15.5px] font-bold text-[#1e293b] px-1">
                  โพสต์แนะนำในชุมชน
                </h2>
                <div className="space-y-2.5">
                  {data.posts.slice(0, 3).map((post) => {
                    const plain = stripRichTextTags(post.text).trim() || 'โพสต์รูปภาพ/ไฟล์';
                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => setDetailTarget({ kind: 'post', id: post.id })}
                        className="w-full benchama-card p-4 text-left hover:bg-[#f8fbff] active:scale-[0.99] transition cursor-pointer"
                      >
                        <p className="text-[14px] font-semibold text-[#1e293b] line-clamp-2">
                          {plain}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : totalCount === 0 ? (
          <div className="min-h-[45vh] flex flex-col items-center justify-center text-center px-6 text-[#64748b]">
            <SearchUicon className="w-9 h-9 mb-2.5 text-[#94a3b8]" strokeWidth={1.8} />
            <p className="text-[15.5px] font-bold text-[#334155]">
              ไม่พบผลลัพธ์ที่ตรงกับการค้นหา
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {results.accounts.length > 0 && (
              <div className="space-y-2">
                <p className="text-[13px] font-bold text-[#5f7690] px-1">
                  โปรไฟล์ ({results.accounts.length})
                </p>
                {results.accounts.map((u) => {
                  const displayName = u.profile.displayName || u.handle;
                  const online = canSeeOnlineDot(account.id, u, false);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => openProfile(u)}
                      className="w-full benchama-card px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#f8fbff] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative w-11 h-11 shrink-0">
                          <div className="w-11 h-11 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden">
                            {u.profile.avatarDataUrl ? (
                              <img
                                src={u.profile.avatarDataUrl}
                                alt={displayName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-5 h-5 text-[#5a9fff]" />
                            )}
                          </div>
                          {online && (
                            <span className="absolute right-0 bottom-0 w-3 h-3 rounded-full bg-[#22c55e] ring-2 ring-white" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[15px] font-bold text-[#1e293b] truncate flex items-center gap-1">
                            <span className="truncate">{displayName}</span>
                            <VerifiedBadge handle={u.handle} className="w-4 h-4" />
                          </p>
                          <p className="text-[12.5px] text-[#64748b] truncate">
                            @{u.handle}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#94a3b8] shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}

            {results.camps.length > 0 && (
              <div className="space-y-2">
                <p className="text-[13px] font-bold text-[#5f7690] px-1">
                  ค่าย &amp; คลังข้อสอบ ({results.camps.length})
                </p>
                {results.camps.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setOpenLearning(true)}
                    className="w-full benchama-card p-4 text-left hover:bg-[#f8fbff] cursor-pointer"
                  >
                    <p className="text-[14.5px] font-bold text-[#1e293b] truncate">{c.title}</p>
                    <p className="text-[12.5px] text-[#64748b] truncate mt-0.5">{c.description}</p>
                  </button>
                ))}
              </div>
            )}

            {results.posts.length > 0 && (
              <div className="space-y-2">
                <p className="text-[13px] font-bold text-[#5f7690] px-1">
                  โพสต์ ({results.posts.length})
                </p>
                {results.posts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDetailTarget({ kind: 'post', id: p.id })}
                    className="w-full benchama-card p-4 text-left hover:bg-[#f8fbff] cursor-pointer"
                  >
                    <p className="text-[14px] font-semibold text-[#1e293b] line-clamp-2">
                      {stripRichTextTags(p.text).trim() || 'โพสต์รูปภาพ/ไฟล์'}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {results.tasks.length > 0 && (
              <div className="space-y-2">
                <p className="text-[13px] font-bold text-[#5f7690] px-1">
                  งานที่แชร์ร่วมกัน ({results.tasks.length})
                </p>
                {results.tasks.map((tk) => (
                  <button
                    key={tk.id}
                    type="button"
                    onClick={() => setDetailTarget({ kind: 'task', id: tk.id })}
                    className="w-full benchama-card p-4 text-left hover:bg-[#f8fbff] cursor-pointer"
                  >
                    <p className="text-[14.5px] font-bold text-[#1e293b] truncate">{tk.title}</p>
                    {tk.subject && (
                      <p className="text-[12px] text-[#64748b] mt-0.5">{tk.subject}</p>
                    )}
                  </button>
                ))}
              </div>
            )}

            {results.news.length > 0 && (
              <div className="space-y-2">
                <p className="text-[13px] font-bold text-[#5f7690] px-1">
                  ข่าวสาร ({results.news.length})
                </p>
                {results.news.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setOpenNewsSource(n.source)}
                    className="w-full benchama-card p-4 text-left flex items-start gap-2.5 hover:bg-[#f8fbff] cursor-pointer"
                  >
                    <Newspaper className="w-4 h-4 text-[var(--app-accent)] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[14px] font-bold text-[#1e293b] truncate">{n.title}</p>
                      <p className="text-[12px] text-[#64748b] line-clamp-1">{n.summary}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {openLearning && (
        <LearningView account={account} onClose={() => setOpenLearning(false)} />
      )}
      {openNewsSource && (
        <NewsModal source={openNewsSource} onClose={() => setOpenNewsSource(null)} />
      )}
      {detailTarget && (
        <SharedContentDetailView
          kind={detailTarget.kind}
          contentId={detailTarget.id}
          viewerAccount={account}
          onClose={() => setDetailTarget(null)}
        />
      )}
    </PullToRefresh>
  );
}
