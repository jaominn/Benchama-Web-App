import { useState, type ReactNode } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  MessageSquareText,
} from './AppIcons';
import {
  resolveDataVisibility,
  saveDataVisibility,
  type BenchamaAccount,
  type ProfileDataVisibility,
} from '../lib/benchamaAuth';
import { useAppLanguage } from '../lib/benchamaI18n';

interface DataControlsPanelProps {
  account: BenchamaAccount;
  onAccountUpdate: (next: BenchamaAccount) => void;
}

interface SwitchRowProps {
  icon: ReactNode;
  iconBg: string;
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function SwitchRow({
  icon,
  iconBg,
  title,
  subtitle,
  checked,
  onChange,
}: SwitchRowProps) {
  return (
    <div className="px-5 py-4 flex items-center justify-between gap-3.5">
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
        onClick={() => onChange(!checked)}
        className={`relative w-[52px] h-[30px] rounded-full transition-colors duration-200 shrink-0 cursor-pointer active:scale-95 ${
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

export function DataControlsPanel({
  account,
  onAccountUpdate,
}: DataControlsPanelProps) {
  const { t } = useAppLanguage();
  const [visibility, setVisibility] = useState<ProfileDataVisibility>(() =>
    resolveDataVisibility(account.profile.dataVisibility)
  );

  const toggleField = <K extends keyof ProfileDataVisibility>(
    key: K,
    val: boolean
  ) => {
    const next = { ...visibility, [key]: val };
    setVisibility(next);
    const res = saveDataVisibility(account.id, next);
    if (res.ok) {
      onAccountUpdate(res.account);
    }
  };

  const allSummaryOff =
    !visibility.showAttendance &&
    !visibility.showCompletedTasks &&
    !visibility.showCreatedTasks;

  return (
    <div className="max-w-[600px] mx-auto space-y-4">
      <section className="benchama-card animate-benchama-card overflow-hidden divide-y divide-slate-100">
        <div className="px-5 pt-4 pb-2.5">
          <h2 className="text-[13.5px] font-bold text-[#64748b]">
            {t('การแสดงข้อมูลบนโปรไฟล์ของคุณ', 'Profile Data Visibility')}
          </h2>
          <p className="text-[12.5px] text-[#8492a2] mt-0.5 leading-relaxed">
            {t(
              'เลือกข้อมูลที่อนุญาตให้ผู้ใช้อื่นมองเห็นเมื่อเข้ามาดูโปรไฟล์ของคุณ',
              'Choose what other users can see when viewing your profile'
            )}
          </p>
        </div>

        <SwitchRow
          icon={<CalendarDays className="w-[18px] h-[18px]" />}
          iconBg="bg-[#e0f2fe] text-[#075985]"
          title={t('มาเรียน', 'Attendance')}
          subtitle={t(
            'แสดงสถิติและประวัติการมาเรียน ขาด ลา สาย',
            'Show attendance count and history'
          )}
          checked={visibility.showAttendance}
          onChange={(val) => toggleField('showAttendance', val)}
        />

        <SwitchRow
          icon={<CheckCircle2 className="w-[18px] h-[18px]" />}
          iconBg="bg-[#ecfdf5] text-[#059669]"
          title={t('งานที่ทำ', 'Completed Tasks')}
          subtitle={t(
            'แสดงจำนวนและรายการงานที่คุณติ๊กว่าทำเสร็จแล้ว',
            'Show tasks you marked as completed'
          )}
          checked={visibility.showCompletedTasks}
          onChange={(val) => toggleField('showCompletedTasks', val)}
        />

        <SwitchRow
          icon={<ClipboardList className="w-[18px] h-[18px]" />}
          iconBg="bg-[#fef9c3] text-[#ca8a04]"
          title={t('งานที่เพิ่ม', 'Added Tasks')}
          subtitle={t(
            'แสดงเฉพาะเพื่อนที่อยู่ชั้นและห้องเดียวกันเท่านั้น',
            'Visible only to classmates in the same room'
          )}
          checked={visibility.showCreatedTasks}
          onChange={(val) => toggleField('showCreatedTasks', val)}
        />

        <SwitchRow
          icon={<MessageSquareText className="w-[18px] h-[18px]" />}
          iconBg="bg-[#f5f3ff] text-[#7c3aed]"
          title={t('โพสต์ที่เพิ่ม', 'Posts')}
          subtitle={t(
            'แสดงโพสต์ชุมชนของคุณให้ผู้อื่นเห็นได้ตามปกติ',
            'Show your community posts normally'
          )}
          checked={visibility.showPosts}
          onChange={(val) => toggleField('showPosts', val)}
        />

        <SwitchRow
          icon={<CheckCircle2 className="w-[18px] h-[18px]" />}
          iconBg="bg-[#dbeafe] text-[#1d4ed8]"
          title={t('จำนวนผู้ติดตาม / กำลังติดตาม', 'Followers & Following Counts')}
          subtitle={t(
            'แสดงจำนวนผู้ติดตามบนการ์ด BenchamaID และหน้าโปรไฟล์',
            'Show follower and following counts on your card and profile'
          )}
          checked={visibility.showFollowCounts ?? true}
          onChange={(val) => toggleField('showFollowCounts', val)}
        />

        <SwitchRow
          icon={<CheckCircle2 className="w-[18px] h-[18px]" />}
          iconBg="bg-[#fef3c7] text-[#b45309]"
          title={t('เมนูดูเหรียญตราบนโปรไฟล์', 'Profile Badge Showcase')}
          subtitle={t(
            'อนุญาตให้ผู้อื่นกดดูเหรียญตราทั้งหมดที่คุณได้รับ',
            'Allow others to view all badges granted to your account'
          )}
          checked={visibility.showBadgeListOnProfile ?? true}
          onChange={(val) => toggleField('showBadgeListOnProfile', val)}
        />
      </section>

      {allSummaryOff && (
        <div className="rounded-[20px] bg-white/85 px-5 py-3.5 text-center shadow-[0_6px_18px_rgba(34,102,184,0.06)]">
          <p className="text-[13px] font-medium text-[#607286]">
            {t(
              'แถบ “ข้อมูลสรุป” จะถูกซ่อนจากผู้ใช้อื่นทั้งหมด',
              'The summary card will be hidden from other users'
            )}
          </p>
        </div>
      )}
    </div>
  );
}
