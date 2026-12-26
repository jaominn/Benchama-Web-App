import { Fragment, useMemo } from 'react';
import { User } from './AppIcons';
import {
  formatClassLabel,
  listAllAccounts,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { sendDirectMessage } from '../lib/benchamaDm';
import { useProfilePreview } from './ProfilePreviewContext';
import { VerifiedBadge } from './VerifiedBadge';

const MENTION_REGEX = /@([a-zA-Z0-9_.\u0E00-\u0E7F-]{1,40})/g;

export interface ActiveMentionMatch {
  query: string;
  startIndex: number;
  endIndex: number;
}

export function getActiveMention(
  text: string,
  cursorPos?: number | null
): ActiveMentionMatch | null {
  const pos = typeof cursorPos === 'number' ? cursorPos : text.length;
  const before = text.slice(0, pos);
  const match = before.match(/(?:^|\s)@([a-zA-Z0-9_.\u0E00-\u0E7F-]{0,30})$/);
  if (!match) return null;
  const query = match[1];
  const atIndex = before.lastIndexOf('@');
  if (atIndex === -1) return null;
  return {
    query,
    startIndex: atIndex,
    endIndex: pos,
  };
}

export function applyMentionSelection(
  text: string,
  match: ActiveMentionMatch,
  handle: string
): { nextText: string; nextCursor: number } {
  const before = text.slice(0, match.startIndex);
  const after = text.slice(match.endIndex);
  const inserted = `@${handle} `;
  const nextText = `${before}${inserted}${after}`;
  return {
    nextText,
    nextCursor: before.length + inserted.length,
  };
}

export function extractMentionedAccounts(
  text: string,
  accounts: BenchamaAccount[],
  excludeAccountId?: string
): BenchamaAccount[] {
  if (!text || !text.includes('@')) return [];
  const byHandle = new Map<string, BenchamaAccount>();
  for (const acc of accounts) {
    byHandle.set(acc.handle.toLowerCase(), acc);
  }
  const seen = new Set<string>();
  const matched: BenchamaAccount[] = [];
  for (const m of text.matchAll(MENTION_REGEX)) {
    const key = m[1].toLowerCase();
    const acc = byHandle.get(key);
    if (!acc) continue;
    if (excludeAccountId && acc.id === excludeAccountId) continue;
    if (seen.has(acc.id)) continue;
    seen.add(acc.id);
    matched.push(acc);
  }
  return matched;
}

export function sendMentionNotifications(params: {
  text: string;
  authorAccount: BenchamaAccount;
  sourceType: 'post' | 'task' | 'comment';
  sourceId: string;
  excerpt?: string;
  allAccounts?: BenchamaAccount[];
}): void {
  const accounts = params.allAccounts ?? listAllAccounts();
  const targets = extractMentionedAccounts(
    params.text,
    accounts,
    params.authorAccount.id
  );
  if (targets.length === 0) return;

  const authorName =
    params.authorAccount.profile.displayName || params.authorAccount.handle;
  const excerpt = (params.excerpt ?? params.text).trim().slice(0, 240);

  for (const target of targets) {
    void sendDirectMessage({
      senderAccountId: params.authorAccount.id,
      recipientAccountId: target.id,
      text: '',
      sharedCard: {
        kind: 'mention',
        targetAccountId: params.authorAccount.id,
        displayName: authorName.slice(0, 60),
        handle: params.authorAccount.handle.slice(0, 40),
        sourceType: params.sourceType,
        sourceId: params.sourceId,
        excerpt,
      },
    });
  }
}

interface MentionSuggestionsProps {
  text: string;
  cursorPos?: number | null;
  accounts: BenchamaAccount[];
  excludeAccountId?: string;
  onSelect: (nextText: string, nextCursor: number) => void;
  className?: string;
  position?: 'above' | 'below';
}

export function MentionSuggestions({
  text,
  cursorPos,
  accounts,
  excludeAccountId,
  onSelect,
  className = '',
  position = 'below',
}: MentionSuggestionsProps) {
  const active = getActiveMention(text, cursorPos);

  const suggestions = useMemo(() => {
    if (!active) return [];
    const q = active.query.trim().toLowerCase();
    return accounts
      .filter((a) => !excludeAccountId || a.id !== excludeAccountId)
      .filter((a) => {
        if (!q) return true;
        return (
          a.handle.toLowerCase().includes(q) ||
          (a.profile.displayName || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [active, accounts, excludeAccountId]);

  if (!active || suggestions.length === 0) return null;

  return (
    <div
      className={`rounded-2xl bg-white border border-[#dce6f2] shadow-[0_14px_34px_rgba(15,23,42,0.14)] overflow-hidden z-[60] max-h-[216px] overflow-y-auto ${
        position === 'above' ? 'mb-2' : 'mt-1.5'
      } ${className}`}
      role="listbox"
      aria-label="แท็กผู้ใช้"
    >
      <p className="px-3.5 py-1.5 text-[11px] font-semibold text-[#64748b] bg-[#f8fafc] border-b border-slate-100">
        แตะเพื่อแท็กผู้ใช้
      </p>
      <ul className="divide-y divide-slate-100">
        {suggestions.map((u) => {
          const name = u.profile.displayName || u.handle;
          const cls = formatClassLabel(u.profile, u.handle);
          return (
            <li key={u.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const res = applyMentionSelection(text, active, u.handle);
                  onSelect(res.nextText, res.nextCursor);
                }}
                className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left hover:bg-[#f0f7ff] active:bg-[#e5f1ff] transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-[#eef5ff] border border-[#c8dfff] flex items-center justify-center overflow-hidden shrink-0">
                  {u.profile.avatarDataUrl ? (
                    <img
                      src={u.profile.avatarDataUrl}
                      alt={name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-4 h-4 text-[#5a9fff]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-semibold text-[#1e293b] flex items-center gap-1 min-w-0 leading-tight">
                    <span className="truncate">{name}</span>
                    <VerifiedBadge handle={u.handle} className="w-[13px] h-[13px]" />
                  </p>
                  <p className="text-[11.5px] text-[#64748b] truncate leading-tight">
                    @{u.handle}
                    {cls ? ` · ${cls}` : ''}
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function MentionText({
  text,
  accountsMap,
  className = '',
}: {
  text: string;
  accountsMap?: Map<string, BenchamaAccount>;
  className?: string;
}) {
  const { openProfile } = useProfilePreview();

  const byHandle = useMemo(() => {
    const map = new Map<string, BenchamaAccount>();
    const list = accountsMap ? Array.from(accountsMap.values()) : listAllAccounts();
    for (const acc of list) {
      map.set(acc.handle.toLowerCase(), acc);
    }
    return map;
  }, [accountsMap]);

  if (!text) return null;

  const parts: Array<{ type: 'text' | 'mention'; value: string; account?: BenchamaAccount }> = [];
  let lastIndex = 0;

  for (const m of text.matchAll(MENTION_REGEX)) {
    const idx = m.index ?? 0;
    if (idx > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, idx) });
    }
    const raw = m[0];
    const handle = m[1];
    const matchedAccount = byHandle.get(handle.toLowerCase());
    if (matchedAccount) {
      parts.push({ type: 'mention', value: raw, account: matchedAccount });
    } else {
      parts.push({ type: 'text', value: raw });
    }
    lastIndex = idx + raw.length;
  }
  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return (
    <span className={className}>
      {parts.map((part, idx) =>
        part.type === 'mention' && part.account ? (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openProfile(part.account);
            }}
            className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] font-bold hover:brightness-95 transition cursor-pointer align-baseline leading-tight"
          >
            {part.value}
          </button>
        ) : (
          <Fragment key={idx}>{part.value}</Fragment>
        )
      )}
    </span>
  );
}
