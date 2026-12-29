import { useEffect, useMemo, useState } from 'react';
import { Check, Link2, Send, User, X } from './AppIcons';
import {
  formatClassLabel,
  isOfficialSystemAccount,
  listAllAccounts,
  subscribeAccountsUpdated,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  listDmThreads,
  sendDirectMessage,
  type DmSharedCard,
} from '../lib/benchamaDm';
import {
  buildKnowledgeShareUrl,
  buildPostShareUrl,
  buildTaskShareUrl,
  copyTextToClipboard,
} from '../lib/benchamaShare';
import { DmSharedCardBubble } from './DmSharedCardView';
import { SearchUicon } from './Uicons';
import { VerifiedBadge } from './VerifiedBadge';
import { ViewportPortal } from './ViewportPortal';

interface ShareToDmPickerModalProps {
  currentAccount: BenchamaAccount;
  sharedCard: DmSharedCard;
  title?: string;
  zIndexClass?: string;
  onClose: () => void;
  onSent: (peer: BenchamaAccount) => void;
  onCopyLink?: () => void;
}

export function ShareToDmPickerModal({
  currentAccount,
  sharedCard,
  title = 'แชร์ไปยังข้อความ',
  zIndexClass = 'z-[96]',
  onClose,
  onSent,
  onCopyLink,
}: ShareToDmPickerModalProps) {
  const [query, setQuery] = useState('');
  const [accountsVersion, setAccountsVersion] = useState(0);
  const [sendingToId, setSendingToId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<Set<string>>(() => new Set());
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    return subscribeAccountsUpdated(() => setAccountsVersion((v) => v + 1));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const { accountsById, recipients } = useMemo(() => {
    const all = listAllAccounts();
    const map = new Map<string, BenchamaAccount>();
    for (const acc of all) map.set(acc.id, acc);

    const recentOrder = new Map<string, number>();
    listDmThreads(currentAccount.id).forEach((t, idx) => {
      recentOrder.set(t.peerAccountId, idx);
    });

    const q = query.trim().toLowerCase().replace(/^@+/, '');
    const list = all
      .filter((u) => {
        if (u.id === currentAccount.id) return false;
        if (isOfficialSystemAccount(u.handle)) return false;
        if (u.profile.showBadge !== false && u.profile.badgeType === 'official') return false;
        return true;
      })
      .filter((u) => {
        if (!q) return true;
        const dn = (u.profile.displayName || '').toLowerCase();
        const handle = u.handle.toLowerCase();
        const cls = formatClassLabel(u.profile, u.handle).toLowerCase();
        return dn.includes(q) || handle.includes(q) || cls.includes(q);
      })
      .sort((a, b) => {
        const ra = recentOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER;
        const rb = recentOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER;
        if (ra !== rb) return ra - rb;
        const na = (a.profile.displayName || a.handle).toLowerCase();
        const nb = (b.profile.displayName || b.handle).toLowerCase();
        return na.localeCompare(nb, 'th');
      });

    return { accountsById: map, recipients: list };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentAccount.id, query, accountsVersion]);

  const handleSendTo = async (peer: BenchamaAccount) => {
    if (sendingToId || sentIds.has(peer.id)) return;
    setSendingToId(peer.id);
    try {
      await sendDirectMessage({
        senderAccountId: currentAccount.id,
        recipientAccountId: peer.id,
        text: '',
        sharedCard,
      });
      setSentIds((prev) => {
        const next = new Set(prev);
        next.add(peer.id);
        return next;
      });
      onSent(peer);
    } finally {
      setSendingToId(null);
    }
  };

  const shareLinkUrl =
    sharedCard.kind === 'post'
      ? buildPostShareUrl(sharedCard.postId)
      : sharedCard.kind === 'task'
        ? buildTaskShareUrl(sharedCard.taskId)
        : sharedCard.kind === 'knowledge'
          ? buildKnowledgeShareUrl(sharedCard.knowledgeId)
          : sharedCard.kind === 'news' && /^https?:\/\//i.test(sharedCard.url)
            ? sharedCard.url
            : null;

  const handleCopyLink = async () => {
    if (!shareLinkUrl) return;
    const ok = await copyTextToClipboard(shareLinkUrl);
    if (!ok) return;
    setCopiedLink(true);
    onCopyLink?.();
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <ViewportPortal lockScroll>
      <div
        className={`fixed inset-0 ${zIndexClass} bg-slate-900/42 backdrop-blur-[3px] flex items-end sm:items-center justify-center sm:p-6`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={onClose}
      >
        <div
          className="animate-benchama-modal w-full max-w-[430px] max-h-[88dvh] rounded-t-[28px] sm:rounded-[28px] bg-white shadow-[0_24px_60px_rgba(15,23,42,0.22)] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Mobile drag handle */}
          <div className="sm:hidden pt-2.5 flex justify-center">
            <span className="w-10 h-1.5 rounded-full bg-slate-200" />
          </div>

          <header className="px-5 pt-3.5 sm:pt-5 pb-3 flex items-center justify-between gap-3 border-b border-slate-100">
            <h2 className="text-[18px] font-bold text-[#222831]">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="w-10 h-10 rounded-full hover:bg-slate-100 text-[#5f7690] flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-all"
            >
              <X className="w-5 h-5" strokeWidth={2.2} />
            </button>
          </header>

          {/* Compact preview of the card being sent */}
          <div className="px-5 py-3.5 bg-[#f4f7fb] flex flex-col items-center gap-2.5 border-b border-slate-100">
            <DmSharedCardBubble
              card={sharedCard}
              accountsById={accountsById}
              isMine
            />
            {shareLinkUrl && (
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className={`w-full max-w-[290px] h-[42px] px-4 rounded-full text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer shadow-xs ${
                  copiedLink
                    ? 'bg-[#dcfce7] text-[#166534] border border-[#bbf7d0]'
                    : 'bg-white hover:bg-[#eff6ff] text-[var(--app-accent)] border border-[#dbeafe]'
                }`}
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" strokeWidth={2.4} />
                    <span>คัดลอกลิงก์แล้ว</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                    <span>คัดลอกลิงก์</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Search users */}
          <div className="px-5 pt-3.5 pb-2">
            <div className="relative">
              <SearchUicon className="w-4 h-4 text-[#6d7e91] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อ หรือ @username"
                aria-label="ค้นหาผู้รับ"
                className="w-full h-[42px] pl-10 pr-4 rounded-full bg-[#f4f7fb] text-[14px] text-[#222831] placeholder:text-[#8492a2] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-soft)]"
              />
            </div>
          </div>

          {/* Recipients list */}
          <div
            className="flex-1 overflow-y-auto px-3 pb-4"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
          >
            {recipients.length === 0 ? (
              <p className="py-8 text-center text-[13.5px] text-[#64748b]">
                ไม่พบผู้ใช้ที่ต้องการแชร์ให้
              </p>
            ) : (
              <ul className="space-y-1">
                {recipients.map((peer) => {
                  const name = peer.profile.displayName || peer.handle;
                  const cls = formatClassLabel(peer.profile, peer.handle);
                  const busy = sendingToId === peer.id;
                  const alreadySent = sentIds.has(peer.id);
                  return (
                    <li key={peer.id}>
                      <button
                        type="button"
                        onClick={() => void handleSendTo(peer)}
                        disabled={sendingToId !== null || alreadySent}
                        className="w-full px-3 py-2.5 rounded-2xl hover:bg-[#f0f7ff] active:scale-[0.99] transition-all flex items-center gap-3 text-left disabled:opacity-80 cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                          {peer.profile.avatarDataUrl ? (
                            <img
                              src={peer.profile.avatarDataUrl}
                              alt={name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-5 h-5 text-[#5a9fff]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[14.5px] font-semibold text-[#222831] flex items-center gap-1 min-w-0">
                            <span className="truncate">{name}</span>
                            <VerifiedBadge
                              handle={peer.handle}
                              className="w-[14px] h-[14px]"
                            />
                          </p>
                          <p className="text-[12px] text-[#64748b] truncate">
                            @{peer.handle}
                            {cls ? ` · ${cls}` : ''}
                          </p>
                        </div>
                        <span
                          className={`h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                            alreadySent
                              ? 'bg-[#dcfce7] text-[#166534]'
                              : 'bg-[var(--app-accent)] text-white'
                          }`}
                        >
                          {alreadySent ? (
                            <>
                              <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                              <span>ส่งแล้ว</span>
                            </>
                          ) : (
                            <>
                              <Send className="w-3.5 h-3.5" />
                              <span>{busy ? 'ส่ง...' : 'ส่ง'}</span>
                            </>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </ViewportPortal>
  );
}
