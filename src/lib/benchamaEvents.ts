/**
 * Lightweight local browser events so tabs and components stay in sync
 * immediately whenever localStorage data changes in the same session.
 */
export const DATA_EVENTS = {
  tasks: 'benchama:tasks-updated',
  posts: 'benchama:posts-updated',
  attendance: 'benchama:attendance-updated',
  schedules: 'benchama:schedules-updated',
  profileStars: 'benchama:profile-stars-updated',
  directMessages: 'benchama:dm-updated',
  notificationPrefs: 'benchama:notification-prefs-updated',
  holidays: 'benchama:holidays-updated',
  follows: 'benchama:follows-updated',
  blocks: 'benchama:blocks-updated',
  knowledge: 'benchama:knowledge-updated',
  collections: 'benchama:collections-updated',
  news: 'benchama:news-updated',
  announcements: 'benchama:announcements-updated',
} as const;
