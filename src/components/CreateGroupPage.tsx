import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Send,
  Trash2,
  User,
  Users,
  X,
} from './AppIcons';
import {
  formatClassLabel,
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  GROUPS_UPDATED_EVENT,
  createDmGroup,
  deleteDmGroup,
  sendDmGroupMessage,
  type DmGroupChat,
} from '../lib/benchamaGroups';
import { useAppLanguage } from '../lib/benchamaI18n';
import { isBlockedByMe, isBlockedByTarget } from '../lib/benchamaSocial';
import { useAnimatedClose } from '../lib/useAnimatedClose';
import { SearchUicon } from './Uicons';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

interface CreateGroupPageProps {
  account: BenchamaAccount;
  onBack: () => void;
  onCreated: (group: DmGroupChat) => void;
}

export function CreateGroupPage({
  account,
  onBack,
  onCreated,
}: CreateGroupPageProps) {
  const { t } = useAppLanguage();
  const { isClosing, triggerClose } = useAnimatedClose(onBack);
  const [groupName, setGroupName] = useState('');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [accountsVersion, setAccountsVersion] = useState(0);

  useEffect(() => {
    return subscribeAccountsUpdated(() => setAccountsVersion((v) => v + 1));
  }, []);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listAllAccounts()
      .filter((acc) => {
        if (acc.id === account.id) return false;
        if (isBlockedByMe(account.id, acc.id) || isBlockedByTarget(account.id, acc.id)) {
          return false;
        }
        if (!q) return true;
        const name = (acc.profile.displayName || '').toLowerCase();
        const handle = (acc.handle || '').toLowerCase();
        const room = formatClassLabel(acc.profile).toLowerCase();
        return name.includes(q) || handle.includes(q) || room.includes(q);
      })
      .sort((a, b) =>
        (a.profile.displayName || a.handle).localeCompare(
          b.profile.displayName || b.handle,
          'th'
        )
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id, query, accountsVersion]);

  const accountsMap = useMemo(() => {
    const m = new Map<string, BenchamaAccount>();
    for (const acc of listAllAccounts()) {
      m.set(acc.id, acc);
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountsVersion]);

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    if (error) setError(null);
  };

  const handleCreate = () => {
    const trimmed = groupName.trim();
    if (!trimmed) {
      setError(t('กรุณาตั้งชื่อกลุ่ม', 'Please enter a group name'));
      return;
    }
    if (selectedIds.length === 0) {
      setError(t('กรุณาเลือกสมาชิกอย่างน้อย 1 คน', 'Please select at least 1 member'));
      return;
    }
    const created = createDmGroup({
      name: trimmed,
      memberIds: selectedIds,
      createdByAccountId: account.id,
    });
    onCreated(created);
  };

  return (
    <ViewportPortal lockScroll>
      <div
        className={`fixed inset-0 z-[74] flex flex-col overflow-hidden ${
          isClosing ? 'animate-benchama-slide-right-exit' : 'animate-benchama-slide-right'
        }`}
        style={{
          background:
            'linear-gradient(180deg, var(--app-bg-1) 0%, var(--app-bg-2) 26%, var(--app-bg-3) 60%, var(--app-bg-4) 100%)',
        }}
      >
        {/* Header */}
        <header
          className="relative z-10 shrink-0 px-5 sm:px-6 pb-3"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <div className="w-full max-w-[440px] md:max-w-[760px] mx-auto space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={triggerClose}
                  aria-label={t('ย้อนกลับ', 'Back')}
                  className="w-[46px] h-[46px] rounded-full bg-white text-[#1e293b] shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(15,23,42,0.09)] ring-1 ring-white/80 hover:bg-[#f8fbff] active:scale-[0.92] flex items-center justify-center shrink-0 transition cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" strokeWidth={2.4} />
                </button>
                <div className="min-w-0 [text-shadow:0_1px_12px_rgba(255,255,255,0.92)]">
                  <h1 className="text-[24px] font-bold tracking-[-0.02em] text-[#222831] leading-tight truncate">
                    {t('สร้างกลุ่ม', 'Create Group')}
                  </h1>
                  <p className="text-[12.5px] text-[#5c6d80] truncate">
                    {t(`เลือกสมาชิกแล้ว ${selectedIds.length} คน`, `${selectedIds.length} selected`)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCreate}
                className="benchama-primary-btn h-[44px] px-5 text-[14px] font-semibold shrink-0 cursor-pointer"
              >
                {t('สร้าง', 'Create')}
              </button>
            </div>

            {/* Group name input */}
            <div className="benchama-card p-3.5 space-y-2.5">
              <input
                type="text"
                value={groupName}
                onChange={(e) => {
                  setGroupName(e.target.value);
                  if (error) setError(null);
                }}
                maxLength={50}
                autoComplete="off"
                placeholder={t('ชื่อกลุ่ม เช่น กลุ่มติวคณิต ม.4/1', 'Group name, e.g. Math Study')}
                className="w-full h-[46px] px-4 rounded-full bg-[#f4f7fb] text-[14.5px] text-[#1e293b] placeholder:text-[#94a3b8] outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
              />
              {selectedIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedIds.map((id) => {
                    const member = accountsMap.get(id);
                    if (!member) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleMember(id)}
                        className="h-8 pl-2.5 pr-2 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] text-[12.5px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:opacity-85"
                      >
                        <span className="truncate max-w-[120px]">
                          {member.profile.displayName || member.handle}
                        </span>
                        <X className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
              {error && (
                <p className="text-[12.5px] text-[#e11d48] font-medium px-1">{error}</p>
              )}
            </div>

            {/* Search members */}
            <div className="relative">
              <SearchUicon
                className="w-[18px] h-[18px] text-[#7c8ea2] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={2.2}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
                placeholder={t('ค้นหาสมาชิกเพื่อเพิ่มเข้ากลุ่ม...', 'Search members to add...')}
                className="w-full h-[46px] pl-11 pr-10 rounded-full bg-white/95 text-[14.5px] text-[#1e293b] placeholder:text-[#94a3b8] shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_var(--app-card-shadow)] ring-1 ring-white outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={t('ล้างคำค้นหา', 'Clear search')}
                  className="w-7 h-7 rounded-full bg-[#eff2f6] text-[#64748b] absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Member selection list */}
        <main
          className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pt-1"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 2rem)' }}
        >
          <div className="w-full max-w-[440px] md:max-w-[760px] mx-auto">
            {candidates.length === 0 ? (
              <div className="benchama-card px-6 py-10 text-center">
                <p className="text-[14.5px] text-[#64748b]">
                  {t('ไม่พบบัญชีที่ค้นหา', 'No matching accounts')}
                </p>
              </div>
            ) : (
              <ul className="benchama-card overflow-hidden divide-y divide-slate-100">
                {candidates.map((person) => {
                  const checked = selectedIds.includes(person.id);
                  const classLabel = formatClassLabel(person.profile);
                  return (
                    <li key={person.id}>
                      <button
                        type="button"
                        onClick={() => toggleMember(person.id)}
                        className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#f8fafc] active:bg-[#f1f5f9] transition-colors cursor-pointer"
                      >
                        <span className="w-11 h-11 rounded-full overflow-hidden bg-[#eef2f6] text-[#64748b] flex items-center justify-center shrink-0">
                          {person.profile.avatarDataUrl ? (
                            <img
                              src={person.profile.avatarDataUrl}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-5 h-5" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-bold text-[#1e293b] flex items-center gap-1 min-w-0">
                            <span className="truncate">
                              {person.profile.displayName || person.handle}
                            </span>
                            <VerifiedBadge handle={person.handle} className="w-4 h-4 shrink-0" />
                          </p>
                          <p className="text-[12.5px] text-[#64748b] truncate">
                            @{person.handle}
                            {classLabel ? ` · ${classLabel}` : ''}
                          </p>
                        </div>
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border-2 transition-all ${
                            checked
                              ? 'bg-[var(--app-accent)] border-[var(--app-accent)] text-white'
                              : 'border-[#cbd5e1] bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </main>
      </div>
    </ViewportPortal>
  );
}

interface GroupChatOverlayProps {
  account: BenchamaAccount;
  group: DmGroupChat;
  accountsById: Map<string, BenchamaAccount>;
  onBack: () => void;
}

export function GroupChatOverlay({
  account,
  group,
  accountsById,
  onBack,
}: GroupChatOverlayProps) {
  const { t } = useAppLanguage();
  const { isClosing, triggerClose } = useAnimatedClose(onBack);
  const [draft, setDraft] = useState('');
  const [currentGroup, setCurrentGroup] = useState<DmGroupChat>(group);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCurrentGroup(group);
  }, [group]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentGroup.messages.length]);

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    const updated = sendDmGroupMessage({
      groupId: currentGroup.id,
      senderAccountId: account.id,
      text: trimmed,
    });
    if (updated) {
      setCurrentGroup(updated);
      setDraft('');
    }
  };

  return (
    <ViewportPortal lockScroll>
      <div
        className={`fixed inset-0 z-[72] flex flex-col overflow-hidden bg-white ${
          isClosing ? 'animate-benchama-slide-right-exit' : 'animate-benchama-slide-right'
        }`}
      >
        {/* Header */}
        <header
          className="relative z-20 shrink-0 px-4 sm:px-5 pb-3 border-b border-slate-100 bg-white/95 backdrop-blur-md"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <div className="w-full max-w-[460px] md:max-w-[760px] mx-auto flex items-center gap-3">
            <button
              type="button"
              onClick={triggerClose}
              aria-label={t('ย้อนกลับ', 'Back')}
              className="w-[44px] h-[44px] rounded-full bg-[#f4f7fb] text-[#1e293b] hover:bg-[#e2e8f0] active:scale-95 flex items-center justify-center shrink-0 transition cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" strokeWidth={2.4} />
            </button>
            <span className="w-10 h-10 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[16px] font-bold text-[#1e293b] truncate leading-snug">
                {currentGroup.name}
              </h2>
              <p className="text-[12px] text-[#64748b] tabular-nums">
                {t(`สมาชิก ${currentGroup.memberIds.length} คน`, `${currentGroup.memberIds.length} members`)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmDelete((v) => !v)}
              aria-label={t('ลบกลุ่ม', 'Delete group')}
              className="w-[40px] h-[40px] rounded-full bg-[#f8fafc] text-[#64748b] hover:bg-[#fee2e2] hover:text-[#e11d48] flex items-center justify-center shrink-0 transition cursor-pointer"
            >
              <Trash2 className="w-[18px] h-[18px]" />
            </button>
          </div>
          {confirmDelete && (
            <div className="w-full max-w-[460px] md:max-w-[760px] mx-auto mt-2.5 flex items-center justify-between gap-2 rounded-[18px] bg-[#fff1f2] border border-[#fecdd3] px-3.5 py-2.5">
              <span className="text-[13px] font-semibold text-[#be123c]">
                {t('ลบกลุ่มแชตนี้?', 'Delete this group chat?')}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-8 px-3 rounded-full bg-white text-[#475569] text-[12.5px] font-semibold cursor-pointer"
                >
                  {t('ยกเลิก', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteDmGroup(currentGroup.id);
                    window.dispatchEvent(new CustomEvent(GROUPS_UPDATED_EVENT));
                    triggerClose();
                  }}
                  className="h-8 px-3.5 rounded-full bg-[#e11d48] text-white text-[12.5px] font-semibold cursor-pointer"
                >
                  {t('ลบ', 'Delete')}
                </button>
              </div>
            </div>
          )}
        </header>

        {/* Messages */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 bg-[#f8fafc]">
          <div className="w-full max-w-[460px] md:max-w-[760px] mx-auto space-y-3">
            {currentGroup.messages.length === 0 ? (
              <div className="py-16 text-center text-[#64748b]">
                <span className="w-14 h-14 rounded-full bg-white text-[#94a3b8] shadow-sm flex items-center justify-center mx-auto mb-3">
                  <Users className="w-6 h-6" />
                </span>
                <p className="text-[15px] font-bold text-[#334155]">
                  {currentGroup.name}
                </p>
                <p className="text-[13px] mt-0.5">
                  {t('ส่งข้อความแรกเพื่อเริ่มคุยในกลุ่มนี้', 'Send the first message to start chatting')}
                </p>
              </div>
            ) : (
              currentGroup.messages.map((msg) => {
                const mine = msg.senderAccountId === account.id;
                const sender = accountsById.get(msg.senderAccountId);
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                  >
                    {!mine && (
                      <span className="text-[11.5px] text-[#64748b] mb-0.5 px-2">
                        {sender?.profile.displayName || sender?.handle || 'สมาชิก'}
                      </span>
                    )}
                    <div
                      className={`max-w-[78%] rounded-[20px] px-4 py-2.5 text-[14.5px] leading-relaxed whitespace-pre-wrap break-words ${
                        mine
                          ? 'bg-[var(--app-accent)] text-white rounded-br-[6px]'
                          : 'bg-white text-[#1e293b] border border-slate-100 rounded-bl-[6px]'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>
        </div>

        {/* Composer */}
        <footer
          className="relative z-20 shrink-0 px-4 sm:px-5 pt-2.5 bg-white border-t border-slate-100"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.75rem)' }}
        >
          <div className="w-full max-w-[460px] md:max-w-[760px] mx-auto flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              enterKeyHint="send"
              autoComplete="off"
              placeholder={t('ส่งข้อความถึงกลุ่ม...', 'Message group...')}
              className="flex-1 h-[46px] px-4 rounded-full bg-[#f1f5f9] text-[14.5px] text-[#1e293b] placeholder:text-[#94a3b8] outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={!draft.trim()}
              aria-label={t('ส่งข้อความ', 'Send message')}
              className="w-[46px] h-[46px] rounded-full bg-[var(--app-accent)] text-white disabled:opacity-40 flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer"
            >
              <Send className="w-5 h-5 -translate-x-[1px]" strokeWidth={2.2} />
            </button>
          </div>
        </footer>
      </div>
    </ViewportPortal>
  );
}
