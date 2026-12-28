export interface DmGroupMessage {
  id: string;
  senderAccountId: string;
  text: string;
  createdAtMs: number;
}

export interface DmGroupChat {
  id: string;
  name: string;
  memberIds: string[];
  createdByAccountId: string;
  createdAtMs: number;
  messages: DmGroupMessage[];
}

const GROUPS_STORAGE_KEY = 'benchamaid_dm_groups_v1';
export const GROUPS_UPDATED_EVENT = 'benchama:dm-groups-updated';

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

export function listGroupsForAccount(accountId: string): DmGroupChat[] {
  return readAllGroups()
    .filter((g) => g.memberIds.includes(accountId) || g.createdByAccountId === accountId)
    .sort((a, b) => {
      const aLast = a.messages[a.messages.length - 1]?.createdAtMs ?? a.createdAtMs;
      const bLast = b.messages[b.messages.length - 1]?.createdAtMs ?? b.createdAtMs;
      return bLast - aLast;
    });
}

export function createDmGroup(input: {
  name: string;
  memberIds: string[];
  createdByAccountId: string;
}): DmGroupChat {
  const cleanMembers = Array.from(
    new Set([input.createdByAccountId, ...input.memberIds])
  );
  const group: DmGroupChat = {
    id: `grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: input.name.trim(),
    memberIds: cleanMembers,
    createdByAccountId: input.createdByAccountId,
    createdAtMs: Date.now(),
    messages: [],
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
}): DmGroupChat | null {
  const trimmed = input.text.trim();
  if (!trimmed) return null;
  const all = readAllGroups();
  const idx = all.findIndex((g) => g.id === input.groupId);
  if (idx < 0) return null;
  const msg: DmGroupMessage = {
    id: `gmsg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    senderAccountId: input.senderAccountId,
    text: trimmed.slice(0, 2000),
    createdAtMs: Date.now(),
  };
  all[idx] = {
    ...all[idx],
    messages: [...all[idx].messages, msg],
  };
  writeAllGroups(all);
  return all[idx];
}

export function deleteDmGroup(groupId: string): void {
  const all = readAllGroups().filter((g) => g.id !== groupId);
  writeAllGroups(all);
}
