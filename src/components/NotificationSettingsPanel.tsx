import { useEffect, useState, type ReactNode } from 'react';
import {
  AtSign,
  Bell,
  ClipboardList,
  MessageCircle,
  MessageSquare,
  SmilePlus,
  Star,
} from './AppIcons';
import {
  getNotificationPrefs,
  saveNotificationPrefs,
  subscribeNotificationPrefs,
  type NotificationPreferences,
} from '../lib/benchamaNotificationPrefs';
import { useAppLanguage } from '../lib/benchamaI18n';

interface NotificationSettingsPanelProps {
  accountId: string;
  compact?: boolean;
}

interface ToggleRowProps {
  icon: ReactNode;
  iconBg: string;
  title: string;
  subtitle: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

function ToggleRow({
  icon,
  iconBg,
  title,
  subtitle,
  checked,
  disabled = false,
  onChange,
}: ToggleRowProps) {
  return (
    <div
      className={`px-5 py-4 flex items-center justify-between gap-3.5 transition-opacity ${
        disabled ? 'opacity-45' : ''
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <span
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${iconBg}`}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-[15.5px] font-semibold text-[#1e293b] leading-snug">
            {title}
          </p>
          <p className="text-[12.5px] text-[#64748b] leading-snug mt-0.5">
            {subtitle}
          </p>
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative w-[52px] h-[30px] rounded-full transition-colors duration-200 shrink-0 cursor-pointer disabled:cursor-not-allowed ${
          checked ? 'bg-[var(--app-accent)]' : 'bg-[#cbd5e1]'
        }`}
      >
        <span
          className={`absolute top-[3px] left-[3px] w-[24px] h-[24px] rounded-full bg-white shadow-[0_2px_6px_rgba(15,23,42,0.18)] transition-transform duration-200 ease-[cubic-bezier(0.22,1.25,0.36,1)] ${
            checked ? 'translate-x-[22px]' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export function NotificationSettingsPanel({
  accountId,
  compact = false,
}: NotificationSettingsPanelProps) {
  const { t } = useAppLanguage();
  const [prefs, setPrefs] = useState<NotificationPreferences>(() =>
    getNotificationPrefs(accountId)
  );

  useEffect(() => {
    setPrefs(getNotificationPrefs(accountId));
    return subscribeNotificationPrefs(accountId, setPrefs);
  }, [accountId]);

  const updateField = <K extends keyof NotificationPreferences>(
    key: K,
    value: NotificationPreferences[K]
  ) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    saveNotificationPrefs(accountId, next);
  };

  return (
    <div className={compact ? 'space-y-4' : 'max-w-[600px] mx-auto space-y-4'}>
      {/* Master toggle */}
      <section className="benchama-card animate-benchama-card overflow-hidden">
        <ToggleRow
          icon={<Bell className="w-5 h-5" />}
          iconBg={
            prefs.enabled
              ? 'bg-[var(--app-accent-tint)] text-[var(--app-accent)]'
              : 'bg-[#f1f5f9] text-[#94a3b8]'
          }
          title={t('รับการแจ้งเตือน', 'Allow Notifications')}
          subtitle={
            prefs.enabled
              ? t(
                  'แสดงจุดสีแดงและรายการแจ้งเตือนใหม่ในแอป',
                  'Show red dot and new notifications in app'
                )
              : t('ปิดการแจ้งเตือนทั้งหมดชั่วคราว', 'All notifications are muted')
          }
          checked={prefs.enabled}
          onChange={(val) => updateField('enabled', val)}
        />
      </section>

      {/* Per-category notification toggles */}
      <section className="benchama-card animate-benchama-card overflow-hidden divide-y divide-slate-100">
        <div className="px-5 pt-4 pb-2">
          <h2 className="text-[13px] font-bold text-[#64748b] tracking-wide">
            {t('เลือกประเภทการแจ้งเตือน', 'Notification Types')}
          </h2>
        </div>

        <ToggleRow
          icon={<AtSign className="w-[18px] h-[18px]" />}
          iconBg="bg-[#f5f3ff] text-[#7c3aed]"
          title={t('มีคนแท็กคุณ', 'Mentions (@)')}
          subtitle={t('ในโพสต์ งาน หรือความคิดเห็น', 'In posts, tasks, or comments')}
          checked={prefs.mentions}
          disabled={!prefs.enabled}
          onChange={(val) => updateField('mentions', val)}
        />

        <ToggleRow
          icon={<Star className="w-[18px] h-[18px]" fill="currentColor" />}
          iconBg="bg-[#fef9c3] text-[#ca8a04]"
          title={t('มีคนให้ดาวคุณ', 'Stars')}
          subtitle={t(
            'เมื่อมีเพื่อนมอบดาวให้โปรไฟล์ BenchamaID ของคุณ',
            'When someone stars your BenchamaID profile'
          )}
          checked={prefs.stars}
          disabled={!prefs.enabled}
          onChange={(val) => updateField('stars', val)}
        />

        <ToggleRow
          icon={<MessageSquare className="w-[18px] h-[18px]" />}
          iconBg="bg-[#ecfdf5] text-[#059669]"
          title={t('ความคิดเห็น', 'Comments')}
          subtitle={t(
            'เมื่อมีคนแสดงความคิดเห็นในโพสต์หรืองานของคุณ',
            'When someone comments on your posts or tasks'
          )}
          checked={prefs.comments}
          disabled={!prefs.enabled}
          onChange={(val) => updateField('comments', val)}
        />

        <ToggleRow
          icon={<SmilePlus className="w-[18px] h-[18px]" />}
          iconBg="bg-[#fff1f2] text-[#e11d48]"
          title={t('การถูกใจและความรู้สึก', 'Reactions & Likes')}
          subtitle={t(
            'เมื่อมีคนกดถูกใจหรือส่งอีโมจิในโพสต์หรืองานของคุณ',
            'When someone reacts to your posts or tasks'
          )}
          checked={prefs.reactions}
          disabled={!prefs.enabled}
          onChange={(val) => updateField('reactions', val)}
        />

        <ToggleRow
          icon={<MessageCircle className="w-[18px] h-[18px]" />}
          iconBg="bg-[#eff6ff] text-[#2563eb]"
          title={t('ข้อความแชตใหม่', 'Direct Messages')}
          subtitle={t('เมื่อมีคนส่งข้อความแชตถึงคุณ', 'When someone sends you a DM')}
          checked={prefs.dms}
          disabled={!prefs.enabled}
          onChange={(val) => updateField('dms', val)}
        />

        <ToggleRow
          icon={<ClipboardList className="w-[18px] h-[18px]" />}
          iconBg="bg-[#fff7ed] text-[#ea580c]"
          title={t('ความคืบหน้างาน', 'Task Activity')}
          subtitle={t(
            'เมื่อมีเพื่อนติ๊กว่าทำงานที่คุณสั่งเสร็จแล้ว',
            'When someone marks your task as done'
          )}
          checked={prefs.tasks}
          disabled={!prefs.enabled}
          onChange={(val) => updateField('tasks', val)}
        />
      </section>
    </div>
  );
}
