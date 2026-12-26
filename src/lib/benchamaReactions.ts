import { pushReactionPrefsToCloud } from './benchamaCloudSync';

export interface EmojiReaction {
  accountId: string;
  emoji: string;
  createdAt: string;
}

export interface UserReactionPrefs {
  quickEmojis: string[]; // Always 4 slots (left side)
  recentEmojis: string[]; // Up to 2 slots (right side), never duplicates quickEmojis
}

export const DEFAULT_QUICK_EMOJIS = ['🩵', '🤩', '😔', '😆'];
export const DEFAULT_RECENT_EMOJIS = ['🤚🏻', '💙'];

const PREFS_STORAGE_PREFIX = 'benchamaid_reaction_prefs_v1_';
const PREFS_UPDATED_EVENT = 'benchamaid:reaction-prefs-updated';

export const EMOJI_GROUPS: Array<{ label: string; emojis: string[] }> = [
  {
    label: 'ความรู้สึก',
    emojis: [
      '🩵', '🤩', '😔', '😆', '😂', '🤣', '🥰', '😍',
      '😊', '😁', '😄', '😇', '🙂', '😉', '😌', '🥹',
      '😭', '😢', '🥺', '😳', '😎', '🤓', '🧐', '🤔',
      '😮', '😲', '😱', '🤯', '😴', '🥱', '😪', '🤒',
      '😅', '😬', '😤', '😠', '😡', '🙄', '😒', '😵',
      '🥳', '🤗', '🤭', '🤫', '🫡', '🫠', '🫶', '🤤',
    ],
  },
  {
    label: 'หัวใจและมือ',
    emojis: [
      '💙', '❤️', '🩷', '🧡', '💛', '💚', '💜', '🤍',
      '🖤', '🤎', '💖', '💗', '💓', '💞', '💕', '❣️',
      '🤚🏻', '👋', '👍', '👎', '👏', '🙌', '🙏', '✌️',
      '🤞', '🤟', '🤘', '👌', '🤌', '🤝', '💪', '🫰',
    ],
  },
  {
    label: 'สัตว์และธรรมชาติ',
    emojis: [
      '🐶', '🐱', '🐰', '🐻', '🐼', '🦊', '🐯', '🐸',
      '🐧', '🐣', '🦋', '🐝', '🐢', '🐬', '🦄', '🐾',
      '🌸', '🌼', '🌻', '🌷', '🌹', '🍀', '🌿', '🌵',
      '☀️', '🌤️', '⛅', '🌧️', '❄️', '🌙', '⭐', '🌈',
    ],
  },
  {
    label: 'อาหารและขนม',
    emojis: [
      '🍜', '🍣', '🍕', '🍔', '🍟', '🍗', '🍱', '🍙',
      '🍦', '🍰', '🧁', '🍩', '🍪', '🍫', '🍬', '🍓',
      '🍉', '🍑', '🥭', '🍌', '🧋', '☕', '🍵', '🥛',
    ],
  },
  {
    label: 'การเรียนและกิจกรรม',
    emojis: [
      '📚', '📖', '✏️', '🖊️', '📝', '📒', '📐', '💻',
      '💡', '✅', '❌', '❓', '❗', '⏰', '📌', '🎯',
      '🏆', '🥇', '🥈', '🎨', '🎵', '🎧', '⚽', '🏀',
    ],
  },
  {
    label: 'ปาร์ตี้และสัญลักษณ์',
    emojis: [
      '🔥', '✨', '🌟', '💫', '💥', '💯', '🎉', '🎊',
      '🎈', '🎁', '🎀', '👑', '💎', '🚀', '🛸', '📸',
      '💬', '💌', '🔔', '⚡', '🕊️', '🧸', '🫧', '🪄',
    ],
  },
];

function prefsKey(accountId: string): string {
  return `${PREFS_STORAGE_PREFIX}${accountId}`;
}

export function normalizeReactionPrefs(
  raw?: Partial<UserReactionPrefs> | null
): UserReactionPrefs {
  const quickRaw = Array.isArray(raw?.quickEmojis)
    ? raw!.quickEmojis.filter((e): e is string => typeof e === 'string' && e.trim().length > 0)
    : [];
  const quickSet = new Set<string>();
  const quickEmojis: string[] = [];

  for (const emoji of [...quickRaw, ...DEFAULT_QUICK_EMOJIS]) {
    if (quickEmojis.length >= 4) break;
    if (quickSet.has(emoji)) continue;
    quickSet.add(emoji);
    quickEmojis.push(emoji);
  }

  const recentRaw = Array.isArray(raw?.recentEmojis)
    ? raw!.recentEmojis.filter((e): e is string => typeof e === 'string' && e.trim().length > 0)
    : DEFAULT_RECENT_EMOJIS;
  const recentSet = new Set<string>();
  const recentEmojis: string[] = [];

  for (const emoji of recentRaw) {
    if (recentEmojis.length >= 2) break;
    if (quickSet.has(emoji) || recentSet.has(emoji)) continue;
    recentSet.add(emoji);
    recentEmojis.push(emoji);
  }

  return { quickEmojis, recentEmojis };
}

export function getUserReactionPrefs(accountId: string): UserReactionPrefs {
  try {
    const raw = localStorage.getItem(prefsKey(accountId));
    if (!raw) return normalizeReactionPrefs(null);
    return normalizeReactionPrefs(JSON.parse(raw) as Partial<UserReactionPrefs>);
  } catch {
    return normalizeReactionPrefs(null);
  }
}

export function replaceReactionPrefsFromCloud(
  accountId: string,
  prefs: Partial<UserReactionPrefs>
): void {
  const normalized = normalizeReactionPrefs(prefs);
  try {
    localStorage.setItem(prefsKey(accountId), JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors for emoji preferences
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PREFS_UPDATED_EVENT, { detail: { accountId } }));
  }
}

function writeUserReactionPrefs(accountId: string, prefs: UserReactionPrefs): UserReactionPrefs {
  const normalized = normalizeReactionPrefs(prefs);
  try {
    localStorage.setItem(prefsKey(accountId), JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors for emoji preferences
  }
  void pushReactionPrefsToCloud(accountId, normalized);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PREFS_UPDATED_EVENT, { detail: { accountId } }));
  }
  return normalized;
}

export function subscribeReactionPrefs(
  accountId: string,
  callback: (prefs: UserReactionPrefs) => void
): () => void {
  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ accountId?: string }>;
    if (!custom.detail?.accountId || custom.detail.accountId === accountId) {
      callback(getUserReactionPrefs(accountId));
    }
  };
  window.addEventListener(PREFS_UPDATED_EVENT, handler);
  return () => window.removeEventListener(PREFS_UPDATED_EVENT, handler);
}

/**
 * Records a used emoji in the right-side recent list (max 2).
 * Never adds emojis that are already in the left-side quickEmojis.
 */
export function recordRecentEmoji(accountId: string, emoji: string): UserReactionPrefs {
  const clean = emoji.trim();
  const current = getUserReactionPrefs(accountId);
  if (!clean) return current;

  if (current.quickEmojis.includes(clean)) {
    // Ensure it never appears on the right side either
    const cleanedRecent = current.recentEmojis.filter((e) => e !== clean);
    if (cleanedRecent.length === current.recentEmojis.length) {
      return current;
    }
    return writeUserReactionPrefs(accountId, {
      ...current,
      recentEmojis: cleanedRecent,
    });
  }

  const nextRecent = [
    clean,
    ...current.recentEmojis.filter((e) => e !== clean && !current.quickEmojis.includes(e)),
  ].slice(0, 2);

  return writeUserReactionPrefs(accountId, {
    ...current,
    recentEmojis: nextRecent,
  });
}

/**
 * Replaces the 4 left-side quick emojis and strips any duplicates from recentEmojis.
 */
export function saveQuickEmojis(accountId: string, quickEmojis: string[]): UserReactionPrefs {
  const current = getUserReactionPrefs(accountId);
  return writeUserReactionPrefs(accountId, {
    quickEmojis,
    recentEmojis: current.recentEmojis,
  });
}

export function resetQuickEmojis(accountId: string): UserReactionPrefs {
  const current = getUserReactionPrefs(accountId);
  return writeUserReactionPrefs(accountId, {
    quickEmojis: DEFAULT_QUICK_EMOJIS,
    recentEmojis: current.recentEmojis,
  });
}

export function toggleEmojiInList(
  list: EmojiReaction[] | undefined,
  accountId: string,
  emoji: string
): EmojiReaction[] {
  const current = Array.isArray(list) ? list : [];
  const existing = current.find((r) => r.accountId === accountId);

  if (existing && existing.emoji === emoji) {
    return current.filter((r) => r.accountId !== accountId);
  }
  if (existing) {
    return current.map((r) =>
      r.accountId === accountId
        ? { accountId, emoji, createdAt: new Date().toISOString() }
        : r
    );
  }
  return [
    ...current,
    { accountId, emoji, createdAt: new Date().toISOString() },
  ];
}

export const HEART_EMOJI = '❤️';

export function toggleHeartInList(
  list: EmojiReaction[] | undefined,
  accountId: string
): EmojiReaction[] {
  const current = Array.isArray(list) ? list : [];
  const exists = current.some((r) => r.accountId === accountId);
  if (exists) {
    return current.filter((r) => r.accountId !== accountId);
  }
  return [
    ...current,
    { accountId, emoji: HEART_EMOJI, createdAt: new Date().toISOString() },
  ];
}

