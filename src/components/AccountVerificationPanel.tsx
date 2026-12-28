import { useEffect, useMemo, useState } from 'react';
import { Award, Check, CheckCircle2, RotateCcw, ShieldCheck } from './AppIcons';
import {
  ALL_SYSTEM_BADGES,
  BADGE_META,
  cleanCustomSyncCode,
  formatBaseRoomSyncCode,
  getAccountGrantedBadges,
  resolveAccountBadge,
  saveAccountBadgePreferences,
  saveBenchamaProfile,
  type AccountBadgeType,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { useAppLanguage } from '../lib/benchamaI18n';
import { BadgeIconSvg } from './VerifiedBadge';

interface AccountVerificationPanelProps {
  account: BenchamaAccount;
  onAccountUpdate: (account: BenchamaAccount) => void;
  onShowToast?: (msg: string) => void;
}

export function AccountVerificationPanel({
  account,
  onAccountUpdate,
  onShowToast,
}: AccountVerificationPanelProps) {
  const { t } = useAppLanguage();
  const grantedBadges = useMemo(
    () => getAccountGrantedBadges(account),
    [account]
  );

  const [showBadge, setShowBadge] = useState<boolean>(
    account.profile.showBadge ?? true
  );

  const activeBadge = resolveAccountBadge(account);
  const [selectedBadge, setSelectedBadge] = useState<AccountBadgeType | null>(
    activeBadge ?? (grantedBadges[0] ?? null)
  );

  const hasBadges = grantedBadges.length > 0;
  const baseSyncCode = formatBaseRoomSyncCode(account.profile, account.handle) || 'N/A';
  const [customSyncCode, setCustomSyncCode] = useState<string>(
    account.profile.customSyncCode ?? ''
  );

  useEffect(() => {
    setCustomSyncCode(account.profile.customSyncCode ?? '');
  }, [account.id, account.profile.customSyncCode]);

  const handleSaveCustomSyncCode = (nextValue: string) => {
    const cleaned = cleanCustomSyncCode(nextValue);
    const res = saveBenchamaProfile(account.id, {
      ...account.profile,
      displayName: account.profile.displayName || account.handle,
      bio: account.profile.bio || '',
      customSyncCode: cleaned,
    });
    if (res.ok) {
      setCustomSyncCode(cleaned);
      onAccountUpdate(res.account);
      onShowToast?.(
        cleaned
          ? t('บันทึกข้อความบนการ์ดแล้ว', 'Card label saved')
          : t('คืนค่าข้อความรหัสเริ่มต้นแล้ว', 'Reset to default room code')
      );
    } else {
      onShowToast?.(res.error);
    }
  };

  const handleToggleShow = (nextShow: boolean) => {
    setShowBadge(nextShow);
    const res = saveAccountBadgePreferences({
      accountId: account.id,
      showBadge: nextShow,
      activeBadge: selectedBadge,
    });
    if (res.ok) {
      onAccountUpdate(res.account);
      onShowToast?.(
        nextShow
          ? t('เปิดแสดงเหรียญตราแล้ว', 'Badge display enabled')
          : t('ซ่อนเหรียญตราแล้ว', 'Badge display disabled')
      );
    }
  };

  const handleSelectBadge = (badge: AccountBadgeType) => {
    setSelectedBadge(badge);
    const res = saveAccountBadgePreferences({
      accountId: account.id,
      showBadge: true,
      activeBadge: badge,
    });
    if (res.ok) {
      setShowBadge(true);
      onAccountUpdate(res.account);
      onShowToast?.(
        t(
          `เลือกแสดงตรา "${BADGE_META[badge].label}" แล้ว`,
          `Displayed badge set to "${BADGE_META[badge].label}"`
        )
      );
    }
  };

  return (
    <div className="space-y-6 min-w-0 max-w-[620px] mx-auto">
      {/* Section 1: User's Granted Badges & Preferences */}
      <section className="benchama-card animate-benchama-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-full bg-[#fef9c3] text-[#ca8a04] flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" strokeWidth={2.1} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[17.5px] font-bold text-[#1e293b] leading-tight">
              {t('เหรียญตราที่คุณได้รับ', 'Your Granted Badges')}
            </h2>
            <p className="text-[13px] text-[#64748b] truncate mt-0.5">
              {hasBadges
                ? t(
                    `คุณได้รับสิทธิ์ ${grantedBadges.length} เหรียญตรา`,
                    `You have ${grantedBadges.length} granted badges`
                  )
                : t('บัญชีทั่วไป (ยังไม่มีเหรียญตรา)', 'Standard account (no badges)')}
            </p>
          </div>
        </div>

        {hasBadges ? (
          <div className="space-y-3.5 pt-2">
            {/* Toggle show badge on card & profile */}
            <div className="flex items-center justify-between p-3.5 rounded-[18px] bg-[#f8fafc] border border-slate-100">
              <div className="min-w-0 pr-3">
                <p className="text-[14.5px] font-bold text-[#1e293b]">
                  {t('แสดงเหรียญตราบนบัตรและโปรไฟล์', 'Show badge on card & profile')}
                </p>
                <p className="text-[12.5px] text-[#64748b] mt-0.5">
                  {showBadge
                    ? t('เหรียญตรากำลังแสดงอยู่ข้างชื่อของคุณ', 'Badge is currently visible next to your name')
                    : t('ซ่อนเหรียญตราจากมุมมองสาธารณะ', 'Badge is hidden from public view')}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={showBadge}
                onClick={() => handleToggleShow(!showBadge)}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  showBadge ? 'bg-[var(--app-accent)]' : 'bg-[#cbd5e1]'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    showBadge ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {grantedBadges.length > 1 && (
              <div className="p-3 rounded-2xl bg-[#eff6ff] text-[#1d4ed8] text-[13px] leading-relaxed flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#2563eb]" />
                <span>
                  {t(
                    'คุณมีเหรียญตรามากกว่า 1 รายการ สามารถเลือกแสดงบนการ์ดและโปรไฟล์ได้ 1 รายการ',
                    'You have multiple badges. You can select 1 badge to display on your card and profile.'
                  )}
                </span>
              </div>
            )}

            {/* List of granted badges to equip */}
            <div className="space-y-2 pt-1">
              <p className="text-[13px] font-semibold text-[#475569] px-1">
                {t('เลือกเหรียญตราที่ต้องการแสดง', 'Select badge to display')}
              </p>
              {grantedBadges.map((badgeKey) => {
                const isSelected = selectedBadge === badgeKey && showBadge;
                const meta = BADGE_META[badgeKey];
                return (
                  <button
                    key={badgeKey}
                    type="button"
                    onClick={() => handleSelectBadge(badgeKey)}
                    className={`w-full p-3.5 rounded-[20px] flex items-center justify-between gap-3 text-left transition-all active:scale-[0.985] cursor-pointer ${
                      isSelected
                        ? 'bg-[#eff6ff] ring-2 ring-[var(--app-accent)] shadow-xs'
                        : 'bg-[#f8fafc] hover:bg-[#f1f5f9]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-full bg-white shadow-xs flex items-center justify-center shrink-0">
                        <BadgeIconSvg badge={badgeKey} className="w-6 h-6" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[15px] font-bold text-[#1e293b] leading-tight">
                          {meta.label}
                        </p>
                        <p className="text-[12.5px] text-[#64748b] truncate mt-0.5">
                          {meta.description}
                        </p>
                      </div>
                    </div>
                    {isSelected && (
                      <span className="w-6 h-6 rounded-full bg-[var(--app-accent)] text-white flex items-center justify-center shrink-0 shadow-xs">
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Teacher card label choice for teacher badge holders */}
            {(selectedBadge === 'teacher' || grantedBadges.includes('teacher')) && (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="px-1">
                  <p className="text-[14px] font-bold text-[#1e293b]">
                    {t('ตำแหน่งที่แสดงบนบัตร (ตราครู)', 'Teacher Title on Card')}
                  </p>
                  <p className="text-[12.5px] text-[#64748b] mt-0.5">
                    {t(
                      'เลือกคำนำหน้าระดับชั้น/ห้องที่แสดงบนบัตร BenchamaID',
                      'Choose the title prefix shown before your grade/room on BenchamaID'
                    )}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['ครูประจำชั้น', 'ครูที่ปรึกษา'] as const).map((roleOption) => {
                    const active = (account.profile.teacherRoleTitle || 'ครูประจำชั้น') === roleOption;
                    return (
                      <button
                        key={roleOption}
                        type="button"
                        onClick={() => {
                          const res = saveBenchamaProfile(account.id, {
                            ...account.profile,
                            displayName: account.profile.displayName || account.handle,
                            bio: account.profile.bio || '',
                            teacherRoleTitle: roleOption,
                          });
                          if (res.ok) {
                            onAccountUpdate(res.account);
                            onShowToast?.(`เปลี่ยนคำนำหน้าเป็น "${roleOption}" แล้ว`);
                          }
                        }}
                        className={`h-10 rounded-full px-3 text-[13.5px] font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-[var(--app-accent)] text-white shadow-xs'
                            : 'bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0]'
                        }`}
                      >
                        {roleOption}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Custom BJM0R00C display code editor for badge holders */}
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <div className="px-1">
                <p className="text-[14px] font-bold text-[#1e293b]">
                  {t('ข้อความรหัส BJM0R00C บนการ์ด', 'Card BJM0R00C Label')}
                </p>
                <p className="text-[12.5px] text-[#64748b] mt-0.5 leading-relaxed">
                  {t(
                    `แก้ไขคำที่แสดงบนการ์ดได้อิสระ โดยการซิงค์ข้อมูลห้องยังใช้รหัสจริง (${baseSyncCode})`,
                    `Customize the text shown on your card. Room syncing still uses ${baseSyncCode}.`
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={28}
                  value={customSyncCode}
                  onChange={(e) => setCustomSyncCode(e.target.value)}
                  placeholder={baseSyncCode === 'N/A' ? 'BJM0R00C' : baseSyncCode}
                  className="benchama-input flex-1 h-10 px-4 text-[14px] font-semibold text-[#1e293b]"
                />
                <button
                  type="button"
                  onClick={() => handleSaveCustomSyncCode(customSyncCode)}
                  className="benchama-primary-btn h-10 px-4 text-[13.5px] font-bold shrink-0 cursor-pointer"
                >
                  {t('บันทึก', 'Save')}
                </button>
                {(account.profile.customSyncCode || customSyncCode) && (
                  <button
                    type="button"
                    onClick={() => handleSaveCustomSyncCode('')}
                    aria-label={t('คืนค่าเริ่มต้น', 'Reset default')}
                    title={t('คืนค่าเริ่มต้น', 'Reset default')}
                    className="w-10 h-10 rounded-full bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#475569] flex items-center justify-center shrink-0 cursor-pointer benchama-press"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-[#f8fafc] border border-slate-100 text-center space-y-1.5 py-6">
            <ShieldCheck className="w-8 h-8 text-[#94a3b8] mx-auto" />
            <p className="text-[14.5px] font-bold text-[#334155]">
              {t('คุณยังไม่มีเหรียญตรา', 'No badges granted yet')}
            </p>
            <p className="text-[13px] text-[#64748b] max-w-[340px] mx-auto leading-relaxed">
              {t(
                'เครื่องหมายยืนยันบัญชีจะได้รับการพิจารณาและมอบหมายโดยผู้ดูแลระบบของโรงเรียนเท่านั้น',
                'Verification badges are reviewed and granted exclusively by school administrators.'
              )}
            </p>
          </div>
        )}
      </section>

      {/* Section 2: Informative list of all 6 badges & privileges */}
      <section className="benchama-card animate-benchama-card p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-[17px] font-bold text-[#1e293b]">
            {t('ความหมายและสิทธิพิเศษของเหรียญตรา', 'Badge Meanings & Privileges')}
          </h3>
          <p className="text-[13px] text-[#64748b] mt-0.5">
            {t(
              'บัญชีทั่วไปสามารถอ่านรายละเอียดได้ ส่วนบัญชีที่ได้รับเหรียญตราสามารถปรับแต่งการแสดงผลและใช้สิทธิพิเศษได้ทันที',
              'All accounts can read badge meanings; granted accounts can customize display and unlock privileges.'
            )}
          </p>
        </div>

        <div className="p-3.5 rounded-[18px] bg-[#f0f7ff] border border-[#dbeafe] space-y-1.5">
          <p className="text-[13px] font-bold text-[#1d4ed8]">
            {t('สิทธิพิเศษสำหรับผู้ที่มีเหรียญตรา', 'Privileges for Badge Holders')}
          </p>
          <ul className="text-[12.5px] text-[#334155] space-y-1 list-disc pl-4 leading-relaxed">
            <li>{t('เปลี่ยนข้อความรหัส BJM0R00C ที่แสดงบนบัตรได้อิสระ (ข้อมูลห้องเรียนยังซิงค์ตามรหัสเดิม)', 'Customize BJM0R00C display code on card (syncs using original room code)')}</li>
            <li>{t('กำหนดแสดง/ซ่อนเหรียญตราหลังชื่อ และเปิด/ปิดเมนูดูเหรียญตราบนโปรไฟล์', 'Toggle badge visibility and profile badge showcase')}</li>
            <li>{t('บัญชีที่มีเครื่องหมายยืนยัน (ติ๊กถูก) สามารถเพิ่มปุ่มลิงก์บนโปรไฟล์และกำหนดข้อความบนปุ่มได้เอง', 'Verified badge holders can add a custom link button on their profile and customize the button label')}</li>
            <li>{t('เงื่อนไขตราหยักสีทอง (บัญชีทางการ): บัญชีทางการจะไม่มีระบบดาว ไม่แสดงจำนวนดาวบนการ์ด และไม่สามารถรับดาวจากผู้อื่นได้ เพื่อรักษาความเป็นกลางของหน่วยงาน', 'Official badge condition: Official accounts do not have the star system, do not show stars on cards, and cannot receive stars to maintain organizational neutrality')}</li>
          </ul>
        </div>

        <div className="divide-y divide-slate-100">
          {ALL_SYSTEM_BADGES.map((b) => {
            const meta = BADGE_META[b];
            const hasIt = grantedBadges.includes(b);
            return (
              <div
                key={b}
                className="py-3.5 flex items-start gap-3.5 first:pt-1 last:pb-1"
              >
                <div className="w-10 h-10 rounded-full bg-[#f8fafc] border border-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                  <BadgeIconSvg badge={b} className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-[14.5px] font-bold text-[#1e293b]">
                      {meta.label}
                    </p>
                    {hasIt && (
                      <span className="px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#059669] text-[11px] font-bold">
                        {t('ได้รับแล้ว', 'Granted')}
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-[#475569] leading-relaxed mt-0.5">
                    {meta.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
