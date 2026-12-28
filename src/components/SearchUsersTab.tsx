import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronRight,
  ExternalLink,
  Heart,
  ImagePlus,
  MessageCircle,
  MoreHorizontal,
  Newspaper,
  Play,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from './AppIcons';
import {
  formatBaseRoomSyncCode,
  formatClassLabel,
  getAccountGrantedBadges,
  hasAnyBadge,
  listAllAccounts,
  OFFICIAL_SYSTEM_HANDLES,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  formatThaiDateTimeShort,
  listTasks,
  type AttendanceRecord,
} from '../lib/benchamaData';
import { listPosts, type DiscussionPost } from '../lib/benchamaDiscussion';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { useAppLanguage } from '../lib/benchamaI18n';
import {
  deleteKnowledgeItem,
  isInCollection,
  listKnowledgeItems,
  toggleCollection,
  toggleKnowledgeLike,
  type KnowledgeCategory,
  type KnowledgeItem,
} from '../lib/benchamaKnowledge';
import {
  fetchMoreFacebookNews,
  getCachedFacebookNews,
  getNewsImages,
  getRecentNews,
  NEWS_SOURCE_LABELS,
  NEWS_SOURCE_TITLES,
  SOCIAL_LINKS,
  type NewsItem,
  type NewsSource,
} from '../lib/benchamaNews';
import {
  canSeeOnlineDot,
  followUser,
  isFollowing,
  unfollowUser,
} from '../lib/benchamaSocial';
import { FixedHeaderFadeScrim, setScrollMaskOverride } from './FixedHeaderFadeScrim';
import { LearningView } from './LearningView';
import {
  FeaturedNewsPreviewCard,
  formatVideoDuration,
  NewsEngagementBar,
  NewsImage,
  NewsMediaCarousel,
  NewsModal,
  safeExternalNewsUrl,
  useLiveNews,
} from './NewsView';
import { useProfilePreview } from './ProfilePreviewContext';
import { PullToRefresh } from './PullToRefresh';
import { stripRichTextTags } from './RichTextTools';
import { SharedContentDetailView } from './SharedContentDetailView';
import { SearchUicon } from './Uicons';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

type ExploreCategory =
  | 'all'
  | 'profile'
  | 'camp'
  | 'exam'
  | 'post'
  | 'task'
  | 'news';

const CATEGORY_OPTIONS: Array<{ id: ExploreCategory; label: string; labelEn: string }> = [
  { id: 'all', label: 'ทั้งหมด', labelEn: 'All' },
  { id: 'news', label: 'ข่าวสาร', labelEn: 'News' },
  { id: 'camp', label: 'คลังค่าย', labelEn: 'Camps' },
  { id: 'exam', label: 'คลังข้อสอบ', labelEn: 'Exams' },
  { id: 'post', label: 'โพสต์', labelEn: 'Posts' },
  { id: 'profile', label: 'โปรไฟล์', labelEn: 'Profiles' },
  { id: 'task', label: 'งาน', labelEn: 'Tasks' },
];

type DiscoveryFeedEntry =
  | { key: string; kind: 'news'; item: NewsItem }
  | { key: string; kind: 'knowledge'; item: KnowledgeItem }
  | {
      key: string;
      kind: 'post';
      item: DiscussionPost;
      author?: BenchamaAccount;
      verified: boolean;
    };

const FEED_BATCH_SIZE = 12;

function useMasonryColumnCount() {
  const [cols, setCols] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    return window.matchMedia('(min-width: 768px)').matches ? 2 : 1;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const update = () => setCols(mq.matches ? 2 : 1);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return cols;
}

function MasonryGrid<T>({
  items,
  columnCount,
  getKey,
  renderItem,
}: {
  items: T[];
  columnCount: number;
  getKey: (item: T) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
}) {
  const columns = useMemo(() => {
    const buckets: Array<Array<{ item: T; index: number }>> = Array.from(
      { length: columnCount },
      () => []
    );
    items.forEach((item, index) => {
      buckets[index % columnCount].push({ item, index });
    });
    return buckets;
  }, [items, columnCount]);

  return (
    <div className="flex items-start gap-3 md:gap-4">
      {columns.map((col, colIdx) => (
        <div key={colIdx} className="flex-1 min-w-0 space-y-3.5 md:space-y-4">
          {col.map(({ item, index }) => (
            <div key={getKey(item)} className="w-full min-w-0">
              {renderItem(item, index)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function NewsMasonryPinCard({
  item,
  onOpenDetail,
}: {
  item: NewsItem;
  onOpenDetail: (item: NewsItem) => void;
}) {
  const sourceLabel = NEWS_SOURCE_LABELS[item.source];
  const images = getNewsImages(item);
  const coverImage = images[0];
  const isVideo = item.attachmentType === 'video';
  const videoDuration = isVideo ? formatVideoDuration(item.videoDurationMs) : null;
  const totalPhotos = Math.max(images.length, item.albumPhotoCount ?? 0);
  const isAlbum = !isVideo && (totalPhotos > 1 || item.attachmentType === 'album');
  const trimmedSummary = item.summary?.trim() || '';
  const showSummary = trimmedSummary.length > 0 && trimmedSummary !== item.title.trim();

  const toneGradient =
    item.source === 'pr'
      ? 'from-[#ecfdf5] via-[#f4fbf8] to-white'
      : item.source === 'council'
        ? 'from-[#eef5ff] via-[#f6faff] to-white'
        : 'from-[#fefce8] via-[#fffdf2] to-white';
  const badgeColor =
    item.source === 'pr'
      ? 'text-[#059669]'
      : item.source === 'council'
        ? 'text-[var(--app-accent)]'
        : 'text-[#b45309]';

  return (
    <article className="group benchama-cv">
      <button
        type="button"
        onClick={() => onOpenDetail(item)}
        className="w-full text-left block benchama-pill-card !rounded-[22px] overflow-hidden benchama-press cursor-pointer relative"
      >
        {coverImage ? (
          <div className="relative w-full bg-slate-100 overflow-hidden">
            <NewsImage
              src={coverImage}
              alt={item.title}
              className="w-full h-auto max-h-[380px] object-cover block group-hover:scale-[1.02] transition-transform duration-300"
            />
            {isVideo && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/15 pointer-events-none">
                <span className="w-11 h-11 rounded-full bg-black/55 backdrop-blur-md text-white shadow-[0_6px_18px_rgba(0,0,0,0.28)] flex items-center justify-center">
                  <Play className="w-5 h-5 ml-0.5" />
                </span>
              </div>
            )}
            <span
              className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-white/88 backdrop-blur-md text-[10.5px] font-bold shadow-[0_1px_4px_rgba(15,23,42,0.08)] ${badgeColor}`}
            >
              {sourceLabel}
            </span>
            {isVideo && (
              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/62 backdrop-blur-md text-white text-[10.5px] font-bold inline-flex items-center gap-1 tabular-nums">
                <Play className="w-2.5 h-2.5" />
                <span>{videoDuration ?? 'วิดีโอ'}</span>
              </span>
            )}
            {isAlbum && (
              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/62 backdrop-blur-md text-white text-[10.5px] font-bold inline-flex items-center gap-1 tabular-nums">
                <ImagePlus className="w-2.5 h-2.5" />
                <span>{totalPhotos} รูป</span>
              </span>
            )}
          </div>
        ) : (
          <div className={`p-3.5 sm:p-4 bg-gradient-to-br ${toneGradient} space-y-1.5`}>
            <p className={`text-[10.5px] font-bold flex items-center gap-1 ${badgeColor}`}>
              <Newspaper className="w-3 h-3 shrink-0" />
              <span className="truncate">{sourceLabel}</span>
            </p>
            <h3 className="text-[13.5px] sm:text-[14px] font-bold text-[#1e293b] leading-snug line-clamp-3">
              {item.title}
            </h3>
            {item.summary && (
              <p className="text-[12px] text-[#475569] leading-relaxed line-clamp-4">
                {item.summary}
              </p>
            )}
          </div>
        )}
      </button>

      <div className="mt-1.5 px-1 flex items-start justify-between gap-1">
        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          className="text-left min-w-0 flex-1 cursor-pointer space-y-0.5"
        >
          <p className="text-[12.5px] font-semibold text-[#1e293b] leading-snug line-clamp-2">
            {coverImage ? item.title : NEWS_SOURCE_TITLES[item.source]}
          </p>
          {coverImage && showSummary && (
            <p className="text-[11.5px] text-[#64748b] leading-snug line-clamp-2">
              {trimmedSummary}
            </p>
          )}
        </button>
        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          aria-label={`เพิ่มเติม: ${item.title}`}
          className="w-7 h-7 -mr-1 -mt-0.5 rounded-full hover:bg-white/85 text-[#475569] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </div>
    </article>
  );
}

interface SearchUsersTabProps {
  account: BenchamaAccount;
  todayRecord: AttendanceRecord | null;
  onTodayRecordChange?: (record: AttendanceRecord | null) => void;
  onOpenDm?: (peerAccountId: string) => void;
}

export function SearchUsersTab({ account }: SearchUsersTabProps) {
  const { t } = useAppLanguage();
  const { openProfile } = useProfilePreview();
  const { refresh: refreshNews } = useLiveNews();
  const masonryColumns = useMasonryColumnCount();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [category, setCategory] = useState<ExploreCategory>('all');
  const [version, setVersion] = useState(0);
  const [openLearningTab, setOpenLearningTab] = useState<KnowledgeCategory | null>(null);
  const [openNewsSource, setOpenNewsSource] = useState<NewsSource | null>(null);
  const [showAllOfficialModal, setShowAllOfficialModal] = useState(false);
  const [openedNewsItem, setOpenedNewsItem] = useState<NewsItem | null>(null);
  const [openedKnowledge, setOpenedKnowledge] = useState<KnowledgeItem | null>(null);
  const [detailTarget, setDetailTarget] = useState<{
    kind: 'post' | 'task';
    id: string;
  } | null>(null);
  const [visibleFeedCount, setVisibleFeedCount] = useState(FEED_BATCH_SIZE);
  const [loadingMoreNews, setLoadingMoreNews] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setScrollMaskOverride({ start: '9.6rem', end: '11.2rem' });
    return () => setScrollMaskOverride({ start: null, end: null });
  }, []);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const unsub = subscribeAccountsUpdated(bump);
    window.addEventListener(DATA_EVENTS.posts, bump);
    window.addEventListener(DATA_EVENTS.tasks, bump);
    window.addEventListener(DATA_EVENTS.knowledge, bump);
    window.addEventListener(DATA_EVENTS.collections, bump);
    window.addEventListener(DATA_EVENTS.follows, bump);
    window.addEventListener(DATA_EVENTS.news, bump);
    return () => {
      unsub();
      window.removeEventListener(DATA_EVENTS.posts, bump);
      window.removeEventListener(DATA_EVENTS.tasks, bump);
      window.removeEventListener(DATA_EVENTS.knowledge, bump);
      window.removeEventListener(DATA_EVENTS.collections, bump);
      window.removeEventListener(DATA_EVENTS.follows, bump);
      window.removeEventListener(DATA_EVENTS.news, bump);
    };
  }, []);

  const data = useMemo(() => {
    void version;
    const accounts = listAllAccounts();
    const accountsById = new Map(accounts.map((u) => [u.id, u]));
    const officialSchool = accounts.find(
      (a) => a.handle.toLowerCase() === 'benchamarachuthit'
    );
    const officialCouncil = accounts.find(
      (a) => a.handle.toLowerCase() === 'studentcouncil'
    );
    const officialPr = accounts.find(
      (a) => a.handle.toLowerCase() === 'publicrelations'
    );
    const priorityOrder = ['benchamarachuthit', 'studentcouncil', 'publicrelations'];
    const officialAccounts = accounts
      .filter((u) => {
        const key = u.handle.toLowerCase();
        if (priorityOrder.includes(key) || OFFICIAL_SYSTEM_HANDLES.has(key)) return true;
        const badges = getAccountGrantedBadges(u);
        return badges.includes('official') || badges.includes('council');
      })
      .sort((a, b) => {
        const ia = priorityOrder.indexOf(a.handle.toLowerCase());
        const ib = priorityOrder.indexOf(b.handle.toLowerCase());
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.handle.localeCompare(b.handle);
      });
    const knowledge = listKnowledgeItems();
    const camps = knowledge.filter((k) => k.category === 'camp');
    const exams = knowledge.filter((k) => k.category === 'exam');
    const community = knowledge.filter((k) => k.category === 'community');
    const posts = listPosts();
    const tasks = listTasks();
    const prNews = getRecentNews('pr', 30);
    const councilNews = getRecentNews('council', 30);
    const schoolNews = getRecentNews('school', 30);

    // Prioritize verified/badged accounts first, excluding self
    const verifiedUsers = accounts
      .filter((u) => u.id !== account.id && hasAnyBadge(u))
      .sort((a, b) => a.handle.localeCompare(b.handle));
    const otherUsers = accounts.filter(
      (u) => u.id !== account.id && !hasAnyBadge(u)
    );
    const suggestedUsers = [...verifiedUsers, ...otherUsers];

    // Posts from verified/badged accounts first, then newest posts
    const sortedPosts = [...posts].sort((a, b) => {
      const aAuthor = accountsById.get(a.createdByAccountId);
      const bAuthor = accountsById.get(b.createdByAccountId);
      const aVer = aAuthor && hasAnyBadge(aAuthor) ? 1 : 0;
      const bVer = bAuthor && hasAnyBadge(bAuthor) ? 1 : 0;
      if (aVer !== bVer) return bVer - aVer;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });

    const interleavedNews: NewsItem[] = [];
    const maxNewsLen = Math.max(prNews.length, schoolNews.length, councilNews.length);
    for (let i = 0; i < maxNewsLen; i++) {
      if (prNews[i]) interleavedNews.push(prNews[i]);
      if (schoolNews[i]) interleavedNews.push(schoolNews[i]);
      if (councilNews[i]) interleavedNews.push(councilNews[i]);
    }

    return {
      accounts,
      accountsById,
      officialSchool,
      officialCouncil,
      officialPr,
      officialAccounts,
      knowledge,
      camps,
      exams,
      community,
      posts: sortedPosts,
      tasks,
      prNews,
      schoolNews,
      councilNews,
      news: interleavedNews,
      suggestedUsers,
    };
  }, [account.id, version]);

  // Build rich interleaved discovery stream from content sources (no scattered profile cards)
  const discoveryStream = useMemo<DiscoveryFeedEntry[]>(() => {
    const entries: DiscoveryFeedEntry[] = [];
    const maxLen = Math.max(
      data.prNews.length,
      data.schoolNews.length,
      data.councilNews.length,
      data.camps.length,
      data.exams.length,
      data.community.length,
      data.posts.length
    );

    for (let i = 0; i < maxLen; i++) {
      const pNews = data.prNews[i];
      if (pNews) entries.push({ key: `news_pr_${pNews.id}`, kind: 'news', item: pNews });

      const camp = data.camps[i];
      if (camp) entries.push({ key: `camp_${camp.id}`, kind: 'knowledge', item: camp });

      const sNews = data.schoolNews[i];
      if (sNews) entries.push({ key: `news_s_${sNews.id}`, kind: 'news', item: sNews });

      const post = data.posts[i];
      if (post) {
        const author = data.accountsById.get(post.createdByAccountId);
        entries.push({
          key: `post_${post.id}`,
          kind: 'post',
          item: post,
          author,
          verified: Boolean(author && hasAnyBadge(author)),
        });
      }

      const cNews = data.councilNews[i];
      if (cNews) entries.push({ key: `news_c_${cNews.id}`, kind: 'news', item: cNews });

      const exam = data.exams[i];
      if (exam) entries.push({ key: `exam_${exam.id}`, kind: 'knowledge', item: exam });

      const comm = data.community[i];
      if (comm) entries.push({ key: `comm_${comm.id}`, kind: 'knowledge', item: comm });
    }

    return entries;
  }, [data]);

  const q = deferredQuery.trim().toLowerCase();
  const isSearching = q.length > 0 || category !== 'all';

  const snap = getCachedFacebookNews();
  const hasRemoteNewsMore = Boolean(
    snap?.nextCursor?.pr || snap?.nextCursor?.school || snap?.nextCursor?.council
  );
  const hasLocalFeedMore = visibleFeedCount < discoveryStream.length;

  useEffect(() => {
    if (isSearching) return;
    const node = sentinelRef.current;
    if (!node || (!hasLocalFeedMore && !hasRemoteNewsMore) || loadingMoreNews) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        if (hasLocalFeedMore) {
          setVisibleFeedCount((prev) => prev + FEED_BATCH_SIZE);
        } else if (hasRemoteNewsMore) {
          setLoadingMoreNews(true);
          void Promise.all([
            fetchMoreFacebookNews('pr'),
            fetchMoreFacebookNews('school'),
            fetchMoreFacebookNews('council'),
          ]).finally(() => {
            setVisibleFeedCount((prev) => prev + FEED_BATCH_SIZE);
            setLoadingMoreNews(false);
          });
        }
      },
      { rootMargin: '220px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasLocalFeedMore, hasRemoteNewsMore, isSearching, loadingMoreNews]);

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
        ? data.camps.filter((k) => {
            if (!q) return true;
            return (
              k.title.toLowerCase().includes(q) ||
              k.description.toLowerCase().includes(q) ||
              k.tags.some((tg) => tg.toLowerCase().includes(q))
            );
          })
        : [];

    const matchedExams =
      category === 'all' || category === 'exam'
        ? data.exams.filter((k) => {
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
      camps: matchedCamps.slice(0, 20),
      exams: matchedExams.slice(0, 20),
      posts: matchedPosts.slice(0, 20),
      tasks: matchedTasks.slice(0, 20),
      news: matchedNews.slice(0, 48),
    };
  }, [category, data, q]);

  const totalCount =
    results.accounts.length +
    results.camps.length +
    results.exams.length +
    results.posts.length +
    results.tasks.length +
    results.news.length;

  const activeKnowledge = openedKnowledge
    ? data.knowledge.find((k) => k.id === openedKnowledge.id) ?? openedKnowledge
    : null;

  const visibleStream = discoveryStream.slice(0, visibleFeedCount);

  return (
    <PullToRefresh
      onRefresh={() => {
        refreshNews();
        setVisibleFeedCount(FEED_BATCH_SIZE);
        setVersion((v) => v + 1);
      }}
    >
      <ViewportPortal>
        <header
          className="fixed top-0 inset-x-0 z-20 pointer-events-none px-5 sm:px-6 md:px-8"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <FixedHeaderFadeScrim height="11.9rem" />
          <div className="relative z-10 w-full max-w-[460px] md:max-w-[820px] lg:max-w-[1040px] mx-auto">
            <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold tracking-[-0.02em] text-[#222831] [text-shadow:0_1px_12px_rgba(255,255,255,0.92)]">
              {t('สำรวจ', 'Explore')}
            </h1>

            <div className="mt-2.5 relative pointer-events-auto">
              <SearchUicon
                strokeWidth={2.4}
                className="w-[18px] h-[18px] text-[#7c8c9e] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="text"
                role="combobox"
                aria-expanded={isSearching}
                aria-label={t(
                  'ค้นหาโปรไฟล์ ค่าย ข้อสอบ โพสต์ งาน ข่าว',
                  'Search profiles, camps, exams, posts, tasks & news'
                )}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(
                  'ค้นหาผู้คน ค่าย ข้อสอบ โพสต์ งาน ข่าว...',
                  'Search people, camps, exams, posts, tasks, news...'
                )}
                className="w-full h-[48px] pl-11 pr-10 rounded-full bg-white shadow-[0_2px_8px_rgba(15,23,42,0.04),0_10px_28px_var(--app-card-shadow)] text-[14.5px] text-[#1e293b] placeholder:text-[#8492a2] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={t('ล้างคำค้นหา', 'Clear search')}
                  className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div
              className="benchama-edge-fade-x-mobile mt-1 -mx-5 sm:-mx-6 md:mx-0 px-5 sm:px-6 md:px-0 pt-2.5 pb-6 -mb-3 md:py-2 md:mb-0 flex items-center gap-2 overflow-x-auto md:overflow-visible md:flex-wrap benchama-no-scrollbar pointer-events-auto"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategory(opt.id)}
                  className={`h-[40px] px-4.5 rounded-full text-[14px] font-bold whitespace-nowrap shrink-0 transition benchama-press cursor-pointer shadow-[0_2px_6px_rgba(15,23,42,0.04),0_6px_14px_-2px_var(--app-card-shadow)] ${
                    category === opt.id
                      ? 'bg-[var(--app-accent)] text-white'
                      : 'bg-white text-[#334155] hover:bg-[#f7fbff]'
                  }`}
                >
                  {t(opt.label, opt.labelEn ?? opt.label)}
                </button>
              ))}
            </div>
          </div>
        </header>
      </ViewportPortal>

      <div
        className="w-full max-w-[460px] md:max-w-[820px] lg:max-w-[1040px] mx-auto px-5 sm:px-6 md:px-8 pb-28 space-y-5 md:space-y-6"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 11.4rem)' }}
      >
        {!isSearching ? (
          <div className="space-y-5 md:space-y-6 animate-benchama-page benchama-stagger">
            {/* Top Bento: Mobile natural order (Official -> News -> Learning); iPad Left 5-col Official+Learning & Right 7-col News */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 lg:gap-6 items-start animate-benchama-card">
              {/* Official Accounts Bento */}
              <section className="w-full min-w-0 md:col-start-1 md:col-span-5 md:row-start-1 space-y-2.5">
                <div className="h-9 flex items-center justify-between gap-2 px-1">
                  <h2 className="text-[18px] font-bold text-[#1e293b] leading-none">
                    {t('บัญชีทางการ', 'Official Accounts')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowAllOfficialModal(true)}
                    className="text-[12.5px] font-bold text-[var(--app-accent)] cursor-pointer shrink-0"
                  >
                    {t('ดูทั้งหมด', 'View all')}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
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
                      fallbackHandle: 'studentcouncil',
                      title: 'สภานักเรียนฯ',
                      sub: '@studentcouncil',
                      bg: 'from-[#fefce8] to-[#fef08a]',
                    },
                  ].map((item) => (
                    <button
                      key={item.fallbackHandle}
                      type="button"
                      onClick={() => openProfile(item.acct ?? item.fallbackHandle)}
                      className={`rounded-[28px] bg-gradient-to-br ${item.bg} p-3.5 text-left shadow-[0_2px_8px_rgba(15,23,42,0.04),0_10px_24px_-4px_var(--app-card-shadow)] benchama-press transition cursor-pointer flex flex-col justify-between min-h-[106px]`}
                    >
                      <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center overflow-hidden shadow-[0_2px_6px_rgba(15,23,42,0.06)]">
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
                      <div className="mt-2 min-w-0">
                        <p className="text-[14px] font-bold text-[#1e293b] truncate flex items-center gap-1">
                          <span className="truncate">{item.title}</span>
                          <VerifiedBadge
                            account={item.acct}
                            handle={item.fallbackHandle}
                            className="w-3.5 h-3.5 shrink-0"
                          />
                        </p>
                        <p className="text-[11px] text-[#475569] truncate">{item.sub}</p>
                      </div>
                    </button>
                  ))}

                  {/* @publicrelations */}
                  <button
                    type="button"
                    onClick={() => openProfile(data.officialPr ?? 'publicrelations')}
                    className="col-span-2 rounded-full bg-gradient-to-r from-[#ecfdf5] to-[#d1fae5] h-[60px] pl-[10px] pr-5 text-left shadow-[0_2px_8px_rgba(15,23,42,0.04),0_10px_24px_-4px_var(--app-card-shadow)] benchama-press transition cursor-pointer flex items-center gap-3"
                  >
                    <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center overflow-hidden shadow-[0_2px_6px_rgba(15,23,42,0.06)] shrink-0">
                      {data.officialPr?.profile.avatarDataUrl ? (
                        <img
                          src={data.officialPr.profile.avatarDataUrl}
                          alt={data.officialPr.profile.displayName || 'ประชาสัมพันธ์ฯ'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-5 h-5 text-[#059669]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-bold text-[#1e293b] truncate flex items-center gap-1">
                        <span className="truncate">
                          {data.officialPr?.profile.displayName || 'ประชาสัมพันธ์ฯ'}
                        </span>
                        <VerifiedBadge
                          account={data.officialPr}
                          handle="publicrelations"
                          className="w-3.5 h-3.5 shrink-0"
                        />
                      </p>
                      <p className="text-[11.5px] text-[#475569] truncate">@publicrelations</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#64748b] shrink-0" />
                  </button>
                </div>
              </section>

              {/* Featured News Carousel + Desktop/iPad News Channel Quick Links */}
              <div className="w-full min-w-0 md:col-start-6 md:col-span-7 md:row-start-1 md:row-span-2 flex flex-col gap-3">
                <FeaturedNewsPreviewCard onOpenSource={(s) => setOpenNewsSource(s)} />

                <div className="hidden md:grid md:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setOpenNewsSource('school')}
                    className="benchama-capsule h-[62px] pl-[9px] pr-4 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <span className="w-[44px] h-[44px] rounded-full bg-[#e0f2fe] text-[#075985] flex items-center justify-center shrink-0">
                      <Newspaper className="w-5 h-5" strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold text-[#2b3036] leading-tight truncate">
                        {t('ข่าวสารเบญจม', 'School News')}
                      </span>
                      <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate">
                        {t('เพจโรงเรียน', 'Official page')}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenNewsSource('council')}
                    className="benchama-capsule h-[62px] pl-[9px] pr-4 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <span className="w-[44px] h-[44px] rounded-full bg-[#fef3c7] text-[#92400e] flex items-center justify-center shrink-0">
                      <Newspaper className="w-5 h-5" strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold text-[#2b3036] leading-tight truncate">
                        {t('สภานักเรียนฯ', 'Student Council')}
                      </span>
                      <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate">
                        {t('กิจกรรม & ประกาศ', 'Events & notices')}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenNewsSource('pr')}
                    className="benchama-capsule h-[62px] pl-[9px] pr-4 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <span className="w-[44px] h-[44px] rounded-full bg-[#dcfce7] text-[#166534] flex items-center justify-center shrink-0">
                      <Newspaper className="w-5 h-5" strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold text-[#2b3036] leading-tight truncate">
                        {t('ประชาสัมพันธ์', 'PR Club')}
                      </span>
                      <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate">
                        {t('ข่าวเพจชุมนุมฯ', 'Club updates')}
                      </span>
                    </span>
                  </button>
                </div>
              </div>

              {/* Learning Shortcuts: คลังค่าย, คลังข้อสอบ & จากชุมชน */}
              <section className="w-full min-w-0 md:col-start-1 md:col-span-5 md:row-start-2 space-y-2.5">
                <div className="h-9 flex items-center justify-between gap-2 px-1">
                  <h2 className="text-[18px] font-bold text-[#1e293b] leading-none">
                    {t('แหล่งเรียนรู้', 'Learning Hub')}
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setOpenLearningTab('camp')}
                    className="benchama-capsule h-[62px] pl-[9px] pr-4 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <span className="w-[44px] h-[44px] rounded-full bg-[#e0f2fe] text-[#075985] flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5" strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold text-[#2b3036] leading-tight truncate">
                        {t('คลังค่าย', 'Camps')}
                      </span>
                      <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate tabular-nums">
                        {t(`${data.camps.length} รายการ`, `${data.camps.length} items`)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenLearningTab('exam')}
                    className="benchama-capsule h-[62px] pl-[9px] pr-4 flex items-center gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <span className="w-[44px] h-[44px] rounded-full bg-[#f3e8ff] text-[#6d28d9] flex items-center justify-center shrink-0">
                      <Bookmark className="w-5 h-5" strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold text-[#2b3036] leading-tight truncate">
                        {t('คลังข้อสอบ', 'Exams')}
                      </span>
                      <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate tabular-nums">
                        {t(`${data.exams.length} รายการ`, `${data.exams.length} items`)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenLearningTab('community')}
                    className="col-span-2 benchama-capsule h-[62px] pl-[9px] pr-5 text-left cursor-pointer flex items-center justify-between gap-3 min-w-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-[44px] h-[44px] rounded-full bg-[#dcfce7] text-[#166534] flex items-center justify-center shrink-0">
                        <Users className="w-5 h-5" strokeWidth={2.2} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[14px] font-bold text-[#2b3036] leading-tight flex items-center gap-1.5 truncate">
                          <span>{t('จากชุมชน', 'Community')}</span>
                          <span className="text-[11.5px] font-bold text-[#166534] tabular-nums">
                            · {t(`${data.community.length} รายการ`, `${data.community.length} items`)}
                          </span>
                        </p>
                        <p className="text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 truncate">
                          {t(
                            'แชร์ค่าย · ข้อสอบ · แหล่งเรียนรู้จากเพื่อนๆ',
                            'Shared camps · Exams · Peer resources'
                          )}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#94a3b8] shrink-0" />
                  </button>
                </div>
              </section>
            </div>

            {/* Suggested Accounts Horizontal Strip */}
            {data.suggestedUsers.length > 0 && (
              <section className="space-y-2">
                <div className="h-9 flex items-center justify-between gap-2 px-1">
                  <h2 className="text-[18px] font-bold text-[#1e293b] leading-none">
                    {t('แนะนำให้ติดตาม', 'Suggested Accounts')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setCategory('profile')}
                    className="text-[12.5px] font-bold text-[var(--app-accent)] cursor-pointer shrink-0"
                  >
                    {t('ดูทั้งหมด', 'View all')}
                  </button>
                </div>
                <div
                  className="-mx-5 sm:-mx-6 md:-mx-8 overflow-x-auto benchama-no-scrollbar pt-2 pb-4 -mt-0.5 -mb-2.5 px-5 sm:px-6 md:px-8"
                  style={{
                    WebkitMaskImage:
                      'linear-gradient(to right, transparent 0px, rgba(0,0,0,0.28) 12px, rgba(0,0,0,0.72) 26px, #000 42px, #000 calc(100% - 42px), rgba(0,0,0,0.72) calc(100% - 26px), rgba(0,0,0,0.28) calc(100% - 12px), transparent 100%)',
                    maskImage:
                      'linear-gradient(to right, transparent 0px, rgba(0,0,0,0.28) 12px, rgba(0,0,0,0.72) 26px, #000 42px, #000 calc(100% - 42px), rgba(0,0,0,0.72) calc(100% - 26px), rgba(0,0,0,0.28) calc(100% - 12px), transparent 100%)',
                  }}
                >
                  <div className="flex items-stretch gap-3 w-max">
                  {data.suggestedUsers.slice(0, 14).map((u) => {
                    const displayName = u.profile.displayName || u.handle;
                    const following = isFollowing(account.id, u.id);
                    const online = canSeeOnlineDot(account.id, u, false);
                    return (
                      <div
                        key={u.id}
                        className="benchama-pill-card p-3.5 w-[150px] md:w-[164px] shrink-0 flex flex-col items-center text-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => openProfile(u)}
                          className="flex flex-col items-center gap-1.5 w-full cursor-pointer min-w-0"
                        >
                          <div className="relative w-12 h-12">
                            <div className="w-12 h-12 rounded-full bg-[#eef5ff] border-2 border-[#c8dfff] flex items-center justify-center overflow-hidden">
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
                          <p className="text-[13.5px] font-bold text-[#1e293b] truncate w-full flex items-center justify-center gap-1">
                            <span className="truncate">{displayName}</span>
                            <VerifiedBadge handle={u.handle} className="w-3.5 h-3.5 shrink-0" />
                          </p>
                          <p className="text-[11px] text-[#64748b] truncate w-full">
                            @{u.handle}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (following) unfollowUser(account.id, u.id);
                            else followUser(account.id, u.id);
                          }}
                          className={`w-full h-8 rounded-full text-[12px] font-bold cursor-pointer transition ${
                            following
                              ? 'bg-white text-[#1e293b] border border-slate-200/80 shadow-xs hover:bg-[#f8fbff]'
                              : 'bg-[var(--app-accent)] text-white'
                          }`}
                        >
                          {following
                            ? t('กำลังติดตาม', 'Following')
                            : t('ติดตาม', 'Follow')}
                        </button>
                      </div>
                    );
                  })}
                  </div>
                </div>
              </section>
            )}

            {/* Infinite Discovery Feed */}
            <section className="space-y-3">
              <div className="h-9 flex items-center justify-between gap-2 px-1">
                <h2 className="text-[18px] font-bold text-[#1e293b] leading-none">
                  {t('ฟีดค้นพบสำหรับคุณ', 'Discover for you')}
                </h2>
                <span className="text-[11.5px] font-semibold text-[#64748b] tabular-nums shrink-0">
                  {t(
                    `${visibleStream.length}/${discoveryStream.length} รายการ`,
                    `${visibleStream.length}/${discoveryStream.length} items`
                  )}
                </span>
              </div>

              {visibleStream.length === 0 ? (
                <div className="min-h-[30vh] flex flex-col items-center justify-center text-center text-[#64748b]">
                  <Sparkles className="w-9 h-9 mb-2 text-[#94a3b8]" />
                  <p className="text-[14.5px] font-semibold">ยังไม่มีคอนเทนต์ใหม่ในขณะนี้</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <MasonryGrid
                    items={visibleStream}
                    columnCount={masonryColumns}
                    getKey={(entry) => entry.key}
                    renderItem={(entry) => {
                      if (entry.kind === 'news') {
                        return (
                          <NewsMasonryPinCard
                            item={entry.item}
                            onOpenDetail={(item) => setOpenedNewsItem(item)}
                          />
                        );
                      }

                      if (entry.kind === 'knowledge') {
                        const k = entry.item;
                        const saved = isInCollection(account.id, 'knowledge', k.id);
                        const liked = k.likedBy.includes(account.id);
                        return (
                          <article className="benchama-card !rounded-[22px] p-3.5 sm:p-4 space-y-2.5">
                            <button
                              type="button"
                              onClick={() => setOpenedKnowledge(k)}
                              className="w-full text-left space-y-1.5 cursor-pointer"
                            >
                              <p
                                className={`text-[11px] font-bold flex items-center gap-1 ${
                                  k.category === 'camp'
                                    ? 'text-[var(--app-accent)]'
                                    : k.category === 'exam'
                                      ? 'text-[#7c3aed]'
                                      : 'text-[#059669]'
                                }`}
                              >
                                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {k.category === 'camp'
                                    ? 'คลังค่าย'
                                    : k.category === 'exam'
                                      ? 'คลังข้อสอบ'
                                      : 'จากชุมชน'}
                                </span>
                              </p>
                              <h3 className="text-[14px] sm:text-[15px] font-bold text-[#1e293b] leading-snug line-clamp-2">
                                {k.title}
                              </h3>
                              <p className="text-[12px] sm:text-[12.5px] text-[#475569] leading-relaxed line-clamp-3">
                                {k.description}
                              </p>
                              {k.tags.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {k.tags.slice(0, 3).map((tag) => (
                                    <span
                                      key={tag}
                                      className="px-2 py-0.5 rounded-full bg-[#f1f5f9] text-[#475569] text-[10.5px] font-semibold"
                                    >
                                      #{tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </button>
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <button
                                type="button"
                                onClick={() => toggleKnowledgeLike(k.id, account.id)}
                                className={`h-8 px-2.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer benchama-press ${
                                  liked
                                    ? 'bg-rose-50 text-rose-600'
                                    : 'bg-[#f1f5f9] text-[#475569]'
                                }`}
                              >
                                <Heart className="w-3.5 h-3.5" />
                                <span>{k.likedBy.length}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleCollection(account.id, 'knowledge', k.id)}
                                className={`h-8 px-2.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer benchama-press ${
                                  saved
                                    ? 'bg-[#eef5ff] text-[var(--app-accent)]'
                                    : 'bg-[#f1f5f9] text-[#475569]'
                                }`}
                              >
                                <Bookmark className="w-3.5 h-3.5" />
                                <span>{saved ? 'บันทึกแล้ว' : 'บันทึก'}</span>
                              </button>
                            </div>
                          </article>
                        );
                      }

                      const p = entry.item;
                      const author = entry.author;
                      const authorName =
                        author?.profile.displayName || author?.handle || 'ผู้ใช้ Benchama';
                      const plain = stripRichTextTags(p.text).trim() || 'โพสต์รูปภาพ/ไฟล์';
                      return (
                        <article className="benchama-card !rounded-[22px] p-3.5 sm:p-4 space-y-2">
                          <button
                            type="button"
                            onClick={() => author && openProfile(author)}
                            className="flex items-center gap-2 min-w-0 w-full cursor-pointer"
                          >
                            <div className="w-8 h-8 rounded-full bg-[#eef5ff] flex items-center justify-center overflow-hidden shrink-0">
                              {author?.profile.avatarDataUrl ? (
                                <img
                                  src={author.profile.avatarDataUrl}
                                  alt={authorName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <User className="w-4 h-4 text-[var(--app-accent)]" />
                              )}
                            </div>
                            <div className="min-w-0 text-left">
                              <p className="text-[12.5px] sm:text-[13px] font-bold text-[#1e293b] truncate flex items-center gap-1">
                                <span className="truncate">{authorName}</span>
                                {author && (
                                  <VerifiedBadge handle={author.handle} className="w-3.5 h-3.5 shrink-0" />
                                )}
                              </p>
                              <p className="text-[10.5px] text-[#64748b] truncate">
                                {formatThaiDateTimeShort(p.createdAt)}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailTarget({ kind: 'post', id: p.id })}
                            className="w-full text-left space-y-2 cursor-pointer"
                          >
                            <p className="text-[13px] text-[#1e293b] leading-relaxed line-clamp-3">
                              {plain}
                            </p>
                            {p.imageDataUrl && (
                              <img
                                src={p.imageDataUrl}
                                alt="ภาพประกอบโพสต์"
                                loading="lazy"
                                className="w-full h-auto max-h-[260px] rounded-2xl object-cover bg-slate-100"
                              />
                            )}
                            <div className="flex items-center gap-3 text-[11.5px] text-[#64748b] pt-0.5">
                              <span className="inline-flex items-center gap-1">
                                <Heart className="w-3.5 h-3.5" />
                                {(p.reactions ?? []).length}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MessageCircle className="w-3.5 h-3.5" />
                                {p.comments.length}
                              </span>
                            </div>
                          </button>
                        </article>
                      );
                    }}
                  />

                  <div ref={sentinelRef} className="py-5 text-center">
                    {loadingMoreNews || hasLocalFeedMore ? (
                      <p className="text-[12.5px] font-medium text-[#64748b]">
                        กำลังโหลดคอนเทนต์เพิ่มเติม…
                      </p>
                    ) : (
                      <p className="text-[12.5px] font-medium text-[#94a3b8]">
                        แสดงคอนเทนต์ทั้งหมดแล้ว
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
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
              <div className="space-y-2.5">
                <p className="text-[13px] font-bold text-[#5f7690] px-1">
                  โปรไฟล์ ({results.accounts.length})
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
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
              </div>
            )}

            {results.camps.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[13px] font-bold text-[#5f7690] px-1">
                  คลังค่าย ({results.camps.length})
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                {results.camps.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setOpenedKnowledge(c)}
                    className="w-full benchama-card p-4 text-left hover:bg-[#f8fbff] cursor-pointer"
                  >
                    <p className="text-[14.5px] font-bold text-[#1e293b] truncate">{c.title}</p>
                    <p className="text-[12.5px] text-[#64748b] line-clamp-2 mt-0.5">{c.description}</p>
                  </button>
                ))}
                </div>
              </div>
            )}

            {results.exams.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[13px] font-bold text-[#5f7690] px-1">
                  คลังข้อสอบ ({results.exams.length})
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                {results.exams.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setOpenedKnowledge(c)}
                    className="w-full benchama-card p-4 text-left hover:bg-[#f8fbff] cursor-pointer"
                  >
                    <p className="text-[14.5px] font-bold text-[#1e293b] truncate">{c.title}</p>
                    <p className="text-[12.5px] text-[#64748b] line-clamp-2 mt-0.5">{c.description}</p>
                  </button>
                ))}
                </div>
              </div>
            )}

            {results.posts.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[13px] font-bold text-[#5f7690] px-1">
                  โพสต์ ({results.posts.length})
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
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
              </div>
            )}

            {results.tasks.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[13px] font-bold text-[#5f7690] px-1">
                  งานที่แชร์ร่วมกัน ({results.tasks.length})
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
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
              </div>
            )}

            {results.news.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <p className="text-[16px] sm:text-[18px] font-bold text-[#1e293b]">
                    ข่าวสาร ({results.news.length})
                  </p>
                  {category === 'news' && hasRemoteNewsMore && (
                    <button
                      type="button"
                      disabled={loadingMoreNews}
                      onClick={() => {
                        setLoadingMoreNews(true);
                        void Promise.all([
                          fetchMoreFacebookNews('pr'),
                          fetchMoreFacebookNews('school'),
                          fetchMoreFacebookNews('council'),
                        ]).finally(() => setLoadingMoreNews(false));
                      }}
                      className="text-[12.5px] font-bold text-[var(--app-accent)] disabled:opacity-50 cursor-pointer"
                    >
                      {loadingMoreNews ? 'กำลังโหลด…' : 'โหลดข่าวเพิ่ม'}
                    </button>
                  )}
                </div>
                <MasonryGrid
                  items={results.news}
                  columnCount={masonryColumns}
                  getKey={(n) => n.id}
                  renderItem={(n) => (
                    <NewsMasonryPinCard
                      item={n}
                      onOpenDetail={(item) => setOpenedNewsItem(item)}
                    />
                  )}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {openLearningTab && (
        <LearningView
          account={account}
          initialTab={openLearningTab}
          onClose={() => setOpenLearningTab(null)}
        />
      )}
      {openNewsSource && (
        <NewsModal source={openNewsSource} onClose={() => setOpenNewsSource(null)} />
      )}
      {openedNewsItem && (
        <ViewportPortal lockScroll>
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setOpenedNewsItem(null)}
            className="fixed inset-0 z-[106] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card animate-benchama-modal w-full max-w-[440px] p-5 space-y-3 max-h-[85dvh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11.5px] font-bold text-[var(--app-accent)] mb-0.5">
                    {NEWS_SOURCE_TITLES[openedNewsItem.source]}
                  </p>
                  <h3 className="text-[16.5px] font-bold text-[#1e293b] leading-snug">
                    {openedNewsItem.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenedNewsItem(null)}
                  aria-label="ปิดหน้าต่าง"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>
              <NewsMediaCarousel
                item={openedNewsItem}
                href={safeExternalNewsUrl(
                  openedNewsItem.url,
                  SOCIAL_LINKS[openedNewsItem.source].facebook
                )}
                maxHeightClass="max-h-[340px]"
                roundedClass="rounded-2xl"
              />
              {!openedNewsItem.isPhotoOnly && (
                <p className="text-[12px] text-[#64748b]">
                  เผยแพร่เมื่อ {formatThaiDateTimeShort(openedNewsItem.dateIso)}
                </p>
              )}
              <p className="text-[14px] text-[#334155] leading-relaxed whitespace-pre-line">
                {openedNewsItem.summary}
              </p>
              <NewsEngagementBar item={openedNewsItem} />
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <a
                  href={safeExternalNewsUrl(
                    openedNewsItem.url,
                    SOCIAL_LINKS[openedNewsItem.source].facebook
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="benchama-primary-btn flex-1 h-10 px-4 text-[13.5px] font-bold flex items-center justify-center gap-1.5"
                >
                  <span>
                    {openedNewsItem.attachmentType === 'video'
                      ? 'เปิดดูวิดีโอบน Facebook'
                      : 'เปิดโพสต์ต้นทางบน Facebook'}
                  </span>
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const src = openedNewsItem.source;
                    setOpenedNewsItem(null);
                    setOpenNewsSource(src);
                  }}
                  className="h-10 px-4 rounded-full bg-[#eef5ff] hover:bg-[#dfeaff] text-[var(--app-accent)] text-[13px] font-bold cursor-pointer benchama-press shrink-0"
                >
                  ดูข่าวเพจนี้ทั้งหมด
                </button>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}
      {showAllOfficialModal && (
        <ViewportPortal lockScroll>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="all-official-title"
            onClick={() => setShowAllOfficialModal(false)}
            className="fixed inset-0 z-[106] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card animate-benchama-modal w-full max-w-[440px] p-5 space-y-3.5 max-h-[82dvh] flex flex-col"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 id="all-official-title" className="text-[17.5px] font-bold text-[#1e293b]">
                    บัญชีทางการทั้งหมด
                  </h3>
                  <p className="text-[12px] text-[#64748b]">
                    ทั้งหมด {data.officialAccounts.length} บัญชีที่ได้รับการรับรอง
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllOfficialModal(false)}
                  aria-label="ปิดหน้าต่าง"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              <div className="overflow-y-auto space-y-2 pr-0.5 flex-1">
                {data.officialAccounts.map((u) => {
                  const displayName = u.profile.displayName || u.handle;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setShowAllOfficialModal(false);
                        openProfile(u);
                      }}
                      className="w-full rounded-[20px] bg-[#f8fafc] hover:bg-[#eef5ff] p-3 flex items-center justify-between gap-3 text-left transition-colors benchama-press cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full bg-white border border-[#dbeafe] flex items-center justify-center overflow-hidden shrink-0">
                          {u.profile.avatarDataUrl ? (
                            <img
                              src={u.profile.avatarDataUrl}
                              alt={displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-5 h-5 text-[var(--app-accent)]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[14.5px] font-bold text-[#1e293b] truncate flex items-center gap-1">
                            <span className="truncate">{displayName}</span>
                            <VerifiedBadge account={u} handle={u.handle} className="w-4 h-4 shrink-0" />
                          </p>
                          <p className="text-[12px] text-[#64748b] truncate">
                            @{u.handle}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#94a3b8] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}
      {detailTarget && (
        <SharedContentDetailView
          kind={detailTarget.kind}
          contentId={detailTarget.id}
          viewerAccount={account}
          onClose={() => setDetailTarget(null)}
          onOpenRelated={(kind, id) => setDetailTarget({ kind, id })}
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
                      ? 'คลังค่าย'
                      : activeKnowledge.category === 'exam'
                      ? 'คลังข้อสอบ'
                      : 'คลังความรู้ชุมชน'}
                  </p>
                  <h3 className="text-[17px] font-bold text-[#1e293b] leading-snug">
                    {activeKnowledge.title}
                  </h3>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {(account.handle.trim().toLowerCase().replace(/^@+/, '') === 'camp' ||
                    account.username.trim().toLowerCase().replace(/^@+/, '') === 'camp' ||
                    activeKnowledge.authorAccountId === account.id) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        deleteKnowledgeItem(activeKnowledge.id);
                        setOpenedKnowledge(null);
                        setVersion((v) => v + 1);
                      }}
                      aria-label="ลบรายการ"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpenedKnowledge(null)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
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
              {safeExternalNewsUrl(activeKnowledge.link, '') && (
                <a
                  href={safeExternalNewsUrl(activeKnowledge.link, '')}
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
    </PullToRefresh>
  );
}
