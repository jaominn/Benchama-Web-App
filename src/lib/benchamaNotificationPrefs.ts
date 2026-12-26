import { DATA_EVENTS } from './benchamaEvents';

export interface NotificationPreferences {
  enabled: boolean;
  mentions: boolean;
  stars: boolean;
  comments: boolean;
  reactions: boolean;
  dms: boolean;
  tasks: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  mentions: true,
  stars: true,
  comments: true,
  reactions: true,
  dms: true,
  tasks: true,
};

const NOTIF_PREFS_PREFIX = 'benchamaid_notif_prefs_v1_';

export function getNotificationPrefs(accountId: string): NotificationPreferences {
  try {
    const raw = localStorage.getItem(`${NOTIF_PREFS_PREFIX}${accountId}`);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      mentions: typeof parsed.mentions === 'boolean' ? parsed.mentions : true,
      stars: typeof parsed.stars === 'boolean' ? parsed.stars : true,
      comments: typeof parsed.comments === 'boolean' ? parsed.comments : true,
      reactions: typeof parsed.reactions === 'boolean' ? parsed.reactions : true,
      dms: typeof parsed.dms === 'boolean' ? parsed.dms : true,
      tasks: typeof parsed.tasks === 'boolean' ? parsed.tasks : true,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveNotificationPrefs(
  accountId: string,
  next: NotificationPreferences
): NotificationPreferences {
  try {
    localStorage.setItem(`${NOTIF_PREFS_PREFIX}${accountId}`, JSON.stringify(next));
  } catch {
    // Ignore storage restrictions
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(DATA_EVENTS.notificationPrefs, { detail: { accountId } })
    );
  }
  return next;
}

export function subscribeNotificationPrefs(
  accountId: string,
  callback: (prefs: NotificationPreferences) => void
): () => void {
  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ accountId?: string }>;
    if (!custom.detail?.accountId || custom.detail.accountId === accountId) {
      callback(getNotificationPrefs(accountId));
    }
  };
  window.addEventListener(DATA_EVENTS.notificationPrefs, handler);
  return () => window.removeEventListener(DATA_EVENTS.notificationPrefs, handler);
}
