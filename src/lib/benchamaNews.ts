import { DATA_EVENTS } from './benchamaEvents';

export type NewsSource = 'council' | 'school' | 'pr';
export type NewsAttachmentType = 'photo' | 'album' | 'video' | 'link' | 'none';

export interface NewsItem {
  id: string;
  source: NewsSource;
  title: string;
  summary: string;
  dateIso: string;
  url: string;
  imageUrl?: string;
  imageUrls?: string[];
  attachmentType?: NewsAttachmentType;
  videoDurationMs?: number | null;
  albumPhotoCount?: number | null;
  reactionCount?: number;
  commentCount?: number;
  shareCount?: number;
  isPhotoOnly?: boolean;
}

export function getNewsImages(item: Pick<NewsItem, 'imageUrl' | 'imageUrls'>): string[] {
  const list: string[] = [];
  if (Array.isArray(item.imageUrls)) {
    for (const u of item.imageUrls) {
      if (u && !list.includes(u)) list.push(u);
    }
  }
  if (item.imageUrl && !list.includes(item.imageUrl)) {
    list.unshift(item.imageUrl);
  }
  return list;
}

export interface NewsSourceMeta {
  source: NewsSource;
  pageName: string;
  description: string;
  canonicalUrl: string;
  shareUrl: string;
  avatarUrl?: string;
  coverUrl?: string;
  mode: 'graph' | 'public_preview' | 'unavailable';
  fetchedAt: string;
}

export interface FacebookNewsSnapshot {
  sources: Record<NewsSource, NewsSourceMeta>;
  items: NewsItem[];
  nextCursor?: Record<NewsSource, string | null>;
  fetchedAt: string;
}

export const SOCIAL_LINKS = {
  council: {
    facebook: 'https://www.facebook.com/share/1AURYf5m83/?mibextid=wwXIfr',
    instagram: 'https://www.instagram.com/bjstudentcouncil_68',
    tiktok: 'https://www.tiktok.com',
  },
  school: {
    facebook: 'https://www.facebook.com/share/1G7ybMyaRX/?mibextid=wwXIfr',
  },
  pr: {
    facebook: 'https://www.facebook.com/share/1G1csxTvcX/?mibextid=wwXIfr',
  },
};

export const NEWS_SOURCE_LABELS: Record<NewsSource, string> = {
  council: 'สภานักเรียนฯ',
  school: 'โรงเรียนเบญจมราชูทิศ จังหวัดจันทบุรี',
  pr: 'ข่าวประชาสัมพันธ์',
};

export const NEWS_SOURCE_TITLES: Record<NewsSource, string> = {
  council: 'ข่าวสารจากสภานักเรียน',
  school: 'ข่าวสารเบญจม',
  pr: 'ข่าวประชาสัมพันธ์',
};

const FB_NEWS_LOCAL_STORAGE_KEY = 'benchamaid_fb_news_cache_v2';

function readStoredFacebookNews(): { snapshot: FacebookNewsSnapshot | null; savedAtMs: number } {
  if (typeof window === 'undefined') return { snapshot: null, savedAtMs: 0 };
  try {
    const raw = window.localStorage.getItem(FB_NEWS_LOCAL_STORAGE_KEY);
    if (!raw) return { snapshot: null, savedAtMs: 0 };
    const parsed = JSON.parse(raw) as { snapshot?: FacebookNewsSnapshot; savedAtMs?: number };
    if (parsed?.snapshot && Array.isArray(parsed.snapshot.items) && parsed.snapshot.sources) {
      return {
        snapshot: parsed.snapshot,
        savedAtMs: typeof parsed.savedAtMs === 'number' ? parsed.savedAtMs : 0,
      };
    }
  } catch {
    // Ignore corrupt local cache
  }
  return { snapshot: null, savedAtMs: 0 };
}

function writeStoredFacebookNews(snapshot: FacebookNewsSnapshot, savedAtMs: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      FB_NEWS_LOCAL_STORAGE_KEY,
      JSON.stringify({ snapshot, savedAtMs })
    );
  } catch {
    // Ignore quota limits
  }
}

const initialStoredNews = readStoredFacebookNews();
let cachedSnapshot: FacebookNewsSnapshot | null = initialStoredNews.snapshot;
let cachedAtMs = initialStoredNews.savedAtMs;
let inflightPromise: Promise<FacebookNewsSnapshot | null> | null = null;
const CLIENT_NEWS_TTL_MS = 3 * 60 * 1000;

export function getCachedFacebookNews(): FacebookNewsSnapshot | null {
  return cachedSnapshot;
}

export async function fetchFacebookNews(
  forceRefresh = false
): Promise<FacebookNewsSnapshot | null> {
  const hasItems = Boolean(cachedSnapshot && cachedSnapshot.items.length > 0);
  const isFresh = hasItems && Date.now() - cachedAtMs < CLIENT_NEWS_TTL_MS;
  if (!forceRefresh && isFresh && cachedSnapshot) {
    return cachedSnapshot;
  }
  if (!forceRefresh && inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    try {
      const resp = await fetch(
        forceRefresh ? '/api/facebook-news?refresh=1' : '/api/facebook-news',
        { headers: { Accept: 'application/json' }, cache: forceRefresh ? 'no-store' : 'default' }
      );
      if (!resp.ok) return cachedSnapshot;
      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) return cachedSnapshot;

      const data = (await resp.json()) as FacebookNewsSnapshot;
      if (data && Array.isArray(data.items) && data.sources) {
        if (data.items.length > 0 || !cachedSnapshot || cachedSnapshot.items.length === 0) {
          cachedSnapshot = data;
          cachedAtMs = Date.now();
          if (data.items.length > 0) {
            writeStoredFacebookNews(data, cachedAtMs);
          }
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(DATA_EVENTS.news));
        }
      }
      return cachedSnapshot;
    } catch {
      return cachedSnapshot;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}

export async function fetchMoreFacebookNews(
  source: NewsSource
): Promise<{ added: number; hasMore: boolean }> {
  const cursor = cachedSnapshot?.nextCursor?.[source];
  if (!cachedSnapshot || !cursor) {
    return { added: 0, hasMore: false };
  }
  try {
    const resp = await fetch(
      `/api/facebook-news?source=${encodeURIComponent(source)}&cursor=${encodeURIComponent(cursor)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!resp.ok) return { added: 0, hasMore: false };
    const data = (await resp.json()) as {
      items?: NewsItem[];
      nextCursor?: string | null;
      hasMore?: boolean;
    };
    const existingIds = new Set(cachedSnapshot.items.map((x) => x.id));
    const incoming = (Array.isArray(data.items) ? data.items : []).filter(
      (x) => !existingIds.has(x.id)
    );
    cachedSnapshot = {
      ...cachedSnapshot,
      items: [...cachedSnapshot.items, ...incoming],
      nextCursor: {
        ...(cachedSnapshot.nextCursor ?? { school: null, council: null, pr: null }),
        [source]: data.nextCursor ?? null,
      },
    };
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DATA_EVENTS.news));
    }
    return { added: incoming.length, hasMore: Boolean(data.hasMore && data.nextCursor) };
  } catch {
    return { added: 0, hasMore: false };
  }
}

export function getRecentNews(source?: NewsSource, days = 15): NewsItem[] {
  const items = cachedSnapshot?.items ?? [];
  const filtered = items
    .filter((item) => !source || item.source === source)
    .sort((a, b) => (Date.parse(b.dateIso) || 0) - (Date.parse(a.dateIso) || 0));
  if (days <= 0) return filtered;
  const cutoff = Date.now() - days * 86400000;
  // Always keep at least the latest posts for a source (e.g. PR page posts occasionally)
  if (source) {
    const fresh = filtered.filter(
      (item) => item.isPhotoOnly || (Date.parse(item.dateIso) || 0) >= cutoff
    );
    return fresh.length >= 2 ? fresh : filtered;
  }
  return filtered;
}

export function getPreviewCarouselNews(): NewsItem[] {
  return [
    ...getRecentNews('school', 30).slice(0, 3),
    ...getRecentNews('council', 30).slice(0, 3),
    ...getRecentNews('pr', 30).slice(0, 3),
  ];
}
