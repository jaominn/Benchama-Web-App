import type { BenchamaAccount } from './benchamaAuth';
import type {
  DmFileAttachment,
  DmThreadTheme,
  DmVoiceAttachment,
} from './benchamaDm';
import { toggleEmojiInList, type EmojiReaction } from './benchamaReactions';

export interface DmGroupMessage {
  id: string;
  senderAccountId: string;
  text: string;
  imageDataUrl?: string | null;
  fileAttachment?: DmFileAttachment | null;
  voiceAttachment?: DmVoiceAttachment | null;
  reactions?: EmojiReaction[];
  isSystem?: boolean;
  createdAtMs: number;
}

export interface DmGroupChat {
  id: string;
  name: string;
  memberIds: string[];
  createdByAccountId: string;
  createdAtMs: number;
  avatarDataUrl?: string | null;
  theme?: DmThreadTheme;
  nicknames?: Record<string, string>;
  messages: DmGroupMessage[];
}

const GROUPS_STORAGE_KEY = 'benchamaid_dm_groups_v1';
const ARCHIVED_GROUPS_PREFIX = 'benchamaid_dm_archived_groups_v1_';
export const GROUPS_UPDATED_EVENT = 'benchama:dm-groups-updated';

function readArchivedGroupIds(accountId: string): string[] {
  if (!accountId) return [];
  try {
    const raw = localStorage.getItem(`${ARCHIVED_GROUPS_PREFIX}${accountId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? Array.from(new Set(parsed.filter((id): id is string => typeof id === 'string')))
      : [];
  } catch {
    return [];
  }
}

function writeArchivedGroupIds(accountId: string, ids: string[]): void {
  if (!accountId) return;
  try {
    localStorage.setItem(`${ARCHIVED_GROUPS_PREFIX}${accountId}`, JSON.stringify(ids));
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(GROUPS_UPDATED_EVENT));
}

export function isDmGroupArchived(groupId: string, accountId: string): boolean {
  if (!groupId || !accountId) return false;
  return readArchivedGroupIds(accountId).includes(groupId);
}

export function toggleArchiveDmGroup(
  groupId: string,
  accountId: string
): { archived: boolean } {
  if (!groupId || !accountId) return { archived: false };
  const ids = readArchivedGroupIds(accountId);
  if (ids.includes(groupId)) {
    writeArchivedGroupIds(
      accountId,
      ids.filter((id) => id !== groupId)
    );
    return { archived: false };
  }
  writeArchivedGroupIds(accountId, [...ids, groupId]);
  return { archived: true };
}

function readAllGroups(): DmGroupChat[] {
  try {
    const raw = localStorage.getItem(GROUPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (g): g is DmGroupChat =>
        g &&
        typeof g.id === 'string' &&
        typeof g.name === 'string' &&
        Array.isArray(g.memberIds) &&
        Array.isArray(g.messages)
    );
  } catch {
    return [];
  }
}

function writeAllGroups(groups: DmGroupChat[]): void {
  try {
    localStorage.setItem(GROUPS_STORAGE_KEY, JSON.stringify(groups));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(GROUPS_UPDATED_EVENT));
}

function makeMessageId(): string {
  return `gmsg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getDmGroupById(groupId: string): DmGroupChat | null {
  return readAllGroups().find((g) => g.id === groupId) ?? null;
}

export function getDmGroupTheme(group: DmGroupChat): DmThreadTheme {
  return group.theme ?? { presetId: 'default', accentColor: null, bgImageDataUrl: null };
}

export function getDmGroupMemberNickname(
  group: DmGroupChat,
  accountId: string
): string {
  const raw = group.nicknames?.[accountId];
  return typeof raw === 'string' ? raw.trim() : '';
}

export function getDmGroupMemberDisplayName(
  group: DmGroupChat,
  member: Pick<BenchamaAccount, 'id' | 'handle' | 'profile'> | null | undefined
): string {
  if (!member) return 'สมาชิก';
  const nick = getDmGroupMemberNickname(group, member.id);
  if (nick) return nick;
  return member.profile.displayName || member.handle;
}

export function getDmGroupPreviewText(msg: DmGroupMessage): string {
  if (msg.isSystem && msg.text.trim()) return msg.text.trim();
  if (msg.text.trim()) return msg.text.trim();
  if (msg.voiceAttachment) return 'คลิปเสียง';
  if (msg.imageDataUrl) return 'รูปภาพ';
  if (msg.fileAttachment) return `ไฟล์: ${msg.fileAttachment.name}`;
  return '';
}

export function listGroupsForAccount(
  accountId: string,
  options?: { includeArchived?: boolean }
): DmGroupChat[] {
  const archivedSet = new Set(readArchivedGroupIds(accountId));
  return readAllGroups()
    .filter((g) => {
      if (!g.memberIds.includes(accountId)) return false;
      if (!options?.includeArchived && archivedSet.has(g.id)) return false;
      return true;
    })
    .sort((a, b) => {
      const aLast = a.messages[a.messages.length - 1]?.createdAtMs ?? a.createdAtMs;
      const bLast = b.messages[b.messages.length - 1]?.createdAtMs ?? b.createdAtMs;
      return bLast - aLast;
    });
}

export function listArchivedDmGroupsForAccount(accountId: string): DmGroupChat[] {
  const archivedSet = new Set(readArchivedGroupIds(accountId));
  if (archivedSet.size === 0) return [];
  return listGroupsForAccount(accountId, { includeArchived: true }).filter((g) =>
    archivedSet.has(g.id)
  );
}

export function createDmGroup(input: {
  name: string;
  memberIds: string[];
  createdByAccountId: string;
  creatorName?: string;
  avatarDataUrl?: string | null;
}): DmGroupChat {
  const cleanMembers = Array.from(
    new Set([input.createdByAccountId, ...input.memberIds])
  );
  const cleanName = input.name.trim().slice(0, 50);
  const nowMs = Date.now();
  const initialMessages: DmGroupMessage[] = [
    {
      id: makeMessageId(),
      senderAccountId: input.createdByAccountId,
      text: `${input.creatorName || 'ผู้ใช้'} สร้างกลุ่ม "${cleanName}"`,
      isSystem: true,
      createdAtMs: nowMs,
    },
  ];
  const group: DmGroupChat = {
    id: `grp_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    memberIds: cleanMembers,
    createdByAccountId: input.createdByAccountId,
    createdAtMs: nowMs,
    avatarDataUrl: input.avatarDataUrl ?? null,
    theme: { presetId: 'default', accentColor: null, bgImageDataUrl: null },
    nicknames: {},
    messages: initialMessages,
  };
  const all = readAllGroups();
  all.unshift(group);
  writeAllGroups(all);
  return group;
}

export function sendDmGroupMessage(input: {
  groupId: string;
  senderAccountId: string;
  text: string;
  imageDataUrl?: string | null;
  fileAttachment?: DmFileAttachment | null;
  voiceAttachment?: DmVoiceAttachment | null;
  isSystem?: boolean;
}): DmGroupChat | null {
  const trimmed = input.text.trim().slice(0, 2000);
  const imageDataUrl = input.imageDataUrl ?? null;
  const fileAttachment = input.fileAttachment ?? null;
  const voiceAttachment = input.voiceAttachment ?? null;
  if (!trimmed && !imageDataUrl && !fileAttachment && !voiceAttachment) return null;

  const all = readAllGroups();
  const idx = all.findIndex((g) => g.id === input.groupId);
  if (idx < 0) return null;
  const msg: DmGroupMessage = {
    id: makeMessageId(),
    senderAccountId: input.senderAccountId,
    text: trimmed,
    imageDataUrl,
    fileAttachment,
    voiceAttachment,
    reactions: [],
    ...(input.isSystem ? { isSystem: true } : {}),
    createdAtMs: Date.now(),
  };
  all[idx] = {
    ...all[idx],
    messages: [...all[idx].messages, msg],
  };
  writeAllGroups(all);
  return all[idx];
}

export function updateDmGroupTheme(input: {
  groupId: string;
  actorAccountId: string;
  actorName: string;
  theme: DmThreadTheme;
  themeLabel: string;
}): DmGroupChat | null {
  const all = readAllGroups();
  const idx = all.findIndex((g) => g.id === input.groupId);
  if (idx < 0) return null;
  const current = all[idx];
  const prevTheme = getDmGroupTheme(current);
  const changed =
    prevTheme.presetId !== input.theme.presetId ||
    prevTheme.bgImageDataUrl !== input.theme.bgImageDataUrl;
  const nextMessages = changed
    ? [
        ...current.messages,
        {
          id: makeMessageId(),
          senderAccountId: input.actorAccountId,
          text: `${input.actorName} เปลี่ยนธีมแชตเป็น ${input.themeLabel}`,
          isSystem: true,
          createdAtMs: Date.now(),
        },
      ]
    : current.messages;
  all[idx] = {
    ...current,
    theme: input.theme,
    messages: nextMessages,
  };
  writeAllGroups(all);
  return all[idx];
}

export function updateDmGroupInfo(input: {
  groupId: string;
  actorAccountId: string;
  actorName: string;
  name?: string;
  avatarDataUrl?: string | null;
}): DmGroupChat | null {
  const all = readAllGroups();
  const idx = all.findIndex((g) => g.id === input.groupId);
  if (idx < 0) return null;
  const current = all[idx];
  const nextMessages = [...current.messages];
  let nextName = current.name;
  if (typeof input.name === 'string') {
    const clean = input.name.trim().slice(0, 50);
    if (clean && clean !== current.name) {
      nextName = clean;
      nextMessages.push({
        id: makeMessageId(),
        senderAccountId: input.actorAccountId,
        text: `${input.actorName} เปลี่ยนชื่อกลุ่มเป็น "${clean}"`,
        isSystem: true,
        createdAtMs: Date.now(),
      });
    }
  }
  const nextAvatar =
    input.avatarDataUrl !== undefined ? input.avatarDataUrl : current.avatarDataUrl;
  all[idx] = {
    ...current,
    name: nextName,
    avatarDataUrl: nextAvatar,
    messages: nextMessages,
  };
  writeAllGroups(all);
  return all[idx];
}

export function updateDmGroupNicknames(input: {
  groupId: string;
  actorAccountId: string;
  actorName: string;
  nicknames: Record<string, string>;
  accountsById: Map<string, BenchamaAccount>;
}): DmGroupChat | null {
  const all = readAllGroups();
  const idx = all.findIndex((g) => g.id === input.groupId);
  if (idx < 0) return null;
  const current = all[idx];
  const prevMap = { ...(current.nicknames ?? {}) };
  const nextMap = { ...prevMap };
  const nextMessages = [...current.messages];
  let anyChanged = false;
  const baseNow = Date.now();
  let offset = 0;

  for (const [targetId, rawNick] of Object.entries(input.nicknames)) {
    const clean = rawNick.trim().slice(0, 40);
    const oldClean = (prevMap[targetId] ?? '').trim();
    if (clean === oldClean) continue;
    anyChanged = true;
    if (clean) {
      nextMap[targetId] = clean;
    } else {
      delete nextMap[targetId];
    }
    const isSelf = targetId === input.actorAccountId;
    const targetAcc = input.accountsById.get(targetId);
    const targetRealName = targetAcc?.profile.displayName || targetAcc?.handle || 'สมาชิก';
    const text = isSelf
      ? clean
        ? `${input.actorName} เปลี่ยนชื่อของตนเองเป็น "${clean}"`
        : `${input.actorName} รีเซ็ตชื่อของตนเอง`
      : clean
        ? `${input.actorName} เปลี่ยนชื่อของ ${targetRealName} เป็น "${clean}"`
        : `${input.actorName} รีเซ็ตชื่อของ ${targetRealName}`;
    nextMessages.push({
      id: makeMessageId(),
      senderAccountId: input.actorAccountId,
      text,
      isSystem: true,
      createdAtMs: baseNow + offset,
    });
    offset += 1;
  }

  if (!anyChanged) return current;
  all[idx] = {
    ...current,
    nicknames: nextMap,
    messages: nextMessages,
  };
  writeAllGroups(all);
  return all[idx];
}

export function addDmGroupMembers(input: {
  groupId: string;
  actorAccountId: string;
  actorName: string;
  memberIds: string[];
  accountsById: Map<string, BenchamaAccount>;
}): DmGroupChat | null {
  const all = readAllGroups();
  const idx = all.findIndex((g) => g.id === input.groupId);
  if (idx < 0) return null;
  const current = all[idx];
  const added = input.memberIds.filter((id) => !current.memberIds.includes(id));
  if (added.length === 0) return current;
  const names = added
    .map((id) => {
      const a = input.accountsById.get(id);
      return a?.profile.displayName || a?.handle || 'สมาชิก';
    })
    .join(', ');
  all[idx] = {
    ...current,
    memberIds: [...current.memberIds, ...added],
    messages: [
      ...current.messages,
      {
        id: makeMessageId(),
        senderAccountId: input.actorAccountId,
        text: `${input.actorName} เพิ่ม ${names} เข้ากลุ่ม`,
        isSystem: true,
        createdAtMs: Date.now(),
      },
    ],
  };
  writeAllGroups(all);
  return all[idx];
}

export function toggleDmGroupMessageReaction(
  groupId: string,
  messageId: string,
  accountId: string,
  emoji: string
): DmGroupChat | null {
  const all = readAllGroups();
  const idx = all.findIndex((g) => g.id === groupId);
  if (idx < 0) return null;
  const current = all[idx];
  const msgIdx = current.messages.findIndex((m) => m.id === messageId);
  if (msgIdx < 0) return null;
  const target = current.messages[msgIdx];
  const nextReactions = toggleEmojiInList(target.reactions ?? [], accountId, emoji);
  const nextMessages = [...current.messages];
  nextMessages[msgIdx] = { ...target, reactions: nextReactions };
  all[idx] = { ...current, messages: nextMessages };
  writeAllGroups(all);
  return all[idx];
}

export function deleteDmGroupMessage(
  groupId: string,
  messageId: string
): DmGroupChat | null {
  const all = readAllGroups();
  const idx = all.findIndex((g) => g.id === groupId);
  if (idx < 0) return null;
  const current = all[idx];
  all[idx] = {
    ...current,
    messages: current.messages.filter((m) => m.id !== messageId),
  };
  writeAllGroups(all);
  return all[idx];
}

export function leaveDmGroup(
  groupId: string,
  accountId: string,
  actorName: string
): boolean {
  const all = readAllGroups();
  const idx = all.findIndex((g) => g.id === groupId);
  if (idx < 0) return false;
  const current = all[idx];
  const nextMembers = current.memberIds.filter((id) => id !== accountId);
  const archivedIds = readArchivedGroupIds(accountId);
  if (archivedIds.includes(groupId)) {
    writeArchivedGroupIds(
      accountId,
      archivedIds.filter((id) => id !== groupId)
    );
  }
  if (nextMembers.length === 0) {
    all.splice(idx, 1);
    writeAllGroups(all);
    return true;
  }
  const nextCreatedBy =
    current.createdByAccountId === accountId
      ? nextMembers[0]
      : current.createdByAccountId;
  all[idx] = {
    ...current,
    memberIds: nextMembers,
    createdByAccountId: nextCreatedBy,
    messages: [
      ...current.messages,
      {
        id: makeMessageId(),
        senderAccountId: accountId,
        text: `${actorName || 'สมาชิก'} ออกจากกลุ่ม`,
        isSystem: true,
        createdAtMs: Date.now(),
      },
    ],
  };
  writeAllGroups(all);
  return true;
}

export function deleteDmGroup(groupId: string): void {
  const all = readAllGroups().filter((g) => g.id !== groupId);
  writeAllGroups(all);
}
