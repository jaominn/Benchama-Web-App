import { toggleHeartInList, type EmojiReaction } from './benchamaReactions';
import { DATA_EVENTS } from './benchamaEvents';
import {
  deletePostFromCloud,
  pushPostToCloud,
  updatePostCommentsInCloud,
  updatePostDetailsInCloud,
  updatePostPollInCloud,
  updatePostReactionsInCloud,
  updatePostShareCountInCloud,
} from './benchamaCloudSync';
import {
  hasAnyBadge,
  isModeratorAccount,
  type BenchamaAccount,
} from './benchamaAuth';

export type ReactionType = 'like' | 'love' | 'wow' | 'haha' | 'support';

export const LEGACY_REACTION_EMOJI: Record<ReactionType, string> = {
  like: '👍',
  love: '❤️',
  wow: '🤩',
  haha: '😂',
  support: '🙌',
};

export interface PostFileAttachment {
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

export type PostReaction = EmojiReaction;

export type PostAttachedCard = 'profile' | 'stars';

export interface PostCommentReplyRef {
  commentId: string;
  accountId: string;
  authorName: string;
  text: string;
}

export interface PostComment {
  id: string;
  accountId: string;
  text: string;
  imageDataUrl?: string | null;
  fileAttachment?: PostFileAttachment | null;
  attachedTaskId?: string | null;
  attachedCard?: PostAttachedCard | null;
  replyTo?: PostCommentReplyRef | null;
  createdAt: string;
  editedAt?: string;
  hidden?: boolean;
  reactions?: EmojiReaction[];
}

export interface DiscussionPollOption {
  id: string;
  text: string;
  votes: string[];
  color?: string;
}

export interface DiscussionPoll {
  question?: string;
  options: DiscussionPollOption[];
  allowMultiple?: boolean;
}

export interface DiscussionPost {
  id: string;
  createdByAccountId: string;
  text: string;
  imageDataUrl: string | null;
  fileAttachment: PostFileAttachment | null;
  attachedTaskId: string | null;
  attachedCard?: PostAttachedCard | null;
  poll?: DiscussionPoll | null;
  shareCount?: number;
  reactions: PostReaction[];
  comments: PostComment[];
  createdAt: string;
  editedAt?: string;
  verifiedOnly?: boolean;
}

const POSTS_STORAGE_KEY = 'benchamaid_discussion_posts_v1';
const MAX_FILE_BYTES = 500 * 1024; // 500 KB limit for cross-device Firestore sync

let cachedPostsRaw: string | null = null;
let cachedPostsList: DiscussionPost[] = [];

function readPosts(): DiscussionPost[] {
  try {
    const raw = localStorage.getItem(POSTS_STORAGE_KEY);
    if (!raw) {
      if (cachedPostsList.length > 0) {
        return cachedPostsList;
      }
      return [];
    }
    if (raw === cachedPostsRaw) {
      return cachedPostsList;
    }
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? (parsed as DiscussionPost[]) : [];
    cachedPostsRaw = raw;
    cachedPostsList = list;
    return list;
  } catch {
    return cachedPostsList;
  }
}

function writePosts(posts: DiscussionPost[]): void {
  const raw = JSON.stringify(posts);
  localStorage.setItem(POSTS_STORAGE_KEY, raw);
  cachedPostsRaw = raw;
  cachedPostsList = posts;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.posts));
  }
}

const pendingPostAdds = new Map<string, DiscussionPost>();
const pendingPostDeletes = new Set<string>();

export function replacePostsFromCloud(posts: DiscussionPost[]): void {
  const byId = new Map<string, DiscussionPost>();
  for (const p of posts) {
    if (!p || typeof p.id !== 'string') continue;
    if (pendingPostDeletes.has(p.id)) continue;
    byId.set(p.id, p);
  }
  for (const [id, post] of pendingPostAdds.entries()) {
    if (posts.some((c) => c.id === id)) {
      pendingPostAdds.delete(id);
    } else if (!pendingPostDeletes.has(id)) {
      byId.set(id, post);
    }
  }
  const merged = Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const raw = JSON.stringify(merged);
  if (raw === cachedPostsRaw) return;
  try {
    localStorage.setItem(POSTS_STORAGE_KEY, raw);
  } catch {
    // Keep in-memory cache if localStorage is full
  }
  cachedPostsRaw = raw;
  cachedPostsList = merged;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.posts));
  }
}

export function upsertPostFromCloud(post: DiscussionPost): void {
  if (!post || typeof post.id !== 'string') return;
  const current = readPosts();
  const idx = current.findIndex((p) => p.id === post.id);
  const next =
    idx >= 0
      ? current.map((p, i) => (i === idx ? post : p))
      : [post, ...current];
  const raw = JSON.stringify(next);
  if (raw === cachedPostsRaw) return;
  try {
    localStorage.setItem(POSTS_STORAGE_KEY, raw);
  } catch {
    // Keep in-memory cache if localStorage is full
  }
  cachedPostsRaw = raw;
  cachedPostsList = next;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DATA_EVENTS.posts));
  }
}

function normalizeReactionArray(raw: unknown): EmojiReaction[] {
  if (!Array.isArray(raw)) return [];
  const out: EmojiReaction[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as {
      accountId?: string;
      emoji?: string;
      type?: ReactionType;
      createdAt?: string;
    };
    if (!obj.accountId) continue;
    const emoji =
      typeof obj.emoji === 'string' && obj.emoji.trim()
        ? obj.emoji.trim()
        : obj.type && LEGACY_REACTION_EMOJI[obj.type]
          ? LEGACY_REACTION_EMOJI[obj.type]
          : null;
    if (!emoji) continue;
    out.push({
      accountId: obj.accountId,
      emoji,
      createdAt: obj.createdAt || new Date().toISOString(),
    });
  }
  return out;
}

function normalizePost(raw: DiscussionPost): DiscussionPost {
  return {
    ...raw,
    text: raw.text ?? '',
    imageDataUrl: raw.imageDataUrl ?? null,
    fileAttachment: raw.fileAttachment ?? null,
    attachedTaskId: raw.attachedTaskId ?? null,
    attachedCard:
      raw.attachedCard === 'profile' || raw.attachedCard === 'stars'
        ? raw.attachedCard
        : null,
    poll: raw.poll
      ? {
          ...raw.poll,
          options: Array.isArray(raw.poll.options)
            ? raw.poll.options.map((o) => ({
                ...o,
                votes: Array.isArray(o.votes) ? o.votes : [],
              }))
            : [],
        }
      : null,
    shareCount:
      typeof raw.shareCount === 'number' && raw.shareCount > 0
        ? Math.round(raw.shareCount)
        : 0,
    verifiedOnly: Boolean(raw.verifiedOnly),
    reactions: normalizeReactionArray(raw.reactions),
    comments: Array.isArray(raw.comments)
      ? raw.comments.map((c) => ({
          ...c,
          attachedTaskId: c.attachedTaskId ?? null,
          attachedCard:
            c.attachedCard === 'profile' || c.attachedCard === 'stars'
              ? c.attachedCard
              : null,
          replyTo:
            c.replyTo &&
            typeof c.replyTo === 'object' &&
            typeof c.replyTo.commentId === 'string' &&
            typeof c.replyTo.accountId === 'string'
              ? {
                  commentId: c.replyTo.commentId,
                  accountId: c.replyTo.accountId,
                  authorName: String(c.replyTo.authorName ?? '').slice(0, 60),
                  text: String(c.replyTo.text ?? '').slice(0, 240),
                }
              : null,
          reactions: normalizeReactionArray(c.reactions),
        }))
      : [],
  };
}

export function isPostVisibleToViewer(
  post: DiscussionPost,
  viewerAccount: BenchamaAccount | null | undefined
): boolean {
  if (viewerAccount && post.createdByAccountId === viewerAccount.id) return true;
  if (viewerAccount && isModeratorAccount(viewerAccount.handle)) return true;
  if (post.verifiedOnly) {
    return hasAnyBadge(viewerAccount);
  }
  return true;
}

export function listPosts(): DiscussionPost[] {
  return readPosts()
    .map(normalizePost)
    .sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
}

export function createPost(params: {
  createdByAccountId: string;
  text: string;
  imageDataUrl?: string | null;
  fileAttachment?: PostFileAttachment | null;
  attachedTaskId?: string | null;
  attachedCard?: PostAttachedCard | null;
  poll?: DiscussionPoll | null;
  verifiedOnly?: boolean;
}): { ok: true; post: DiscussionPost } | { ok: false; error: string } {
  const text = params.text.trim();
  const hasAttachment =
    Boolean(params.imageDataUrl) ||
    Boolean(params.fileAttachment) ||
    Boolean(params.attachedTaskId) ||
    Boolean(params.attachedCard) ||
    Boolean(params.poll && params.poll.options.length > 0);

  if (!text && !hasAttachment) {
    return {
      ok: false,
      error: 'กรุณาเขียนข้อความหรือแนบรูปภาพ ไฟล์ การ์ด ชิ้นงาน หรือโพลอย่างน้อย 1 อย่าง',
    };
  }

  const post: DiscussionPost = {
    id: `pst_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdByAccountId: params.createdByAccountId,
    text: text.slice(0, 4000),
    imageDataUrl: params.imageDataUrl ?? null,
    fileAttachment: params.fileAttachment ?? null,
    attachedTaskId: params.attachedTaskId ?? null,
    attachedCard: params.attachedCard ?? null,
    poll: params.poll
      ? {
          ...params.poll,
          options: params.poll.options.map((o, idx) => ({
            id: o.id || `opt_${idx}_${Date.now()}`,
            text: o.text.trim(),
            votes: [],
            color: o.color || '#3b82f6',
          })).filter((o) => o.text.length > 0),
        }
      : null,
    shareCount: 0,
    verifiedOnly: Boolean(params.verifiedOnly),
    reactions: [],
    comments: [],
    createdAt: new Date().toISOString(),
  };

  const posts = readPosts();
  pendingPostDeletes.delete(post.id);
  pendingPostAdds.set(post.id, post);
  try {
    writePosts([post, ...posts]);
  } catch {
    pendingPostAdds.delete(post.id);
    return {
      ok: false,
      error: 'พื้นที่จัดเก็บเต็ม กรุณาลองใช้รูปภาพหรือไฟล์ที่มีขนาดเล็กลง',
    };
  }
  void pushPostToCloud(post).then((ok) => {
    if (ok) {
      pendingPostAdds.delete(post.id);
    }
  });
  return { ok: true, post };
}

export function votePostPoll(
  postId: string,
  optionId: string,
  accountId: string
): DiscussionPost[] {
  const posts = readPosts();
  const idx = posts.findIndex((p) => p.id === postId);
  if (idx === -1) return listPosts();
  const post = normalizePost(posts[idx]);
  if (!post.poll) return listPosts();

  const options = post.poll.options.map((opt) => {
    if (opt.id === optionId) {
      const hasVoted = opt.votes.includes(accountId);
      const nextVotes = hasVoted
        ? opt.votes.filter((id) => id !== accountId)
        : [...opt.votes, accountId];
      return { ...opt, votes: nextVotes };
    } else if (!post.poll?.allowMultiple) {
      return { ...opt, votes: opt.votes.filter((id) => id !== accountId) };
    }
    return opt;
  });

  const updatedPost: DiscussionPost = {
    ...post,
    poll: { ...post.poll, options },
  };
  posts[idx] = updatedPost;
  writePosts(posts);
  void updatePostPollInCloud(postId, updatedPost.poll ?? null);
  return listPosts();
}

export function incrementPostShareCount(postId: string): DiscussionPost[] {
  const posts = readPosts();
  const idx = posts.findIndex((p) => p.id === postId);
  if (idx === -1) return listPosts();
  const post = normalizePost(posts[idx]);
  const nextCount = (post.shareCount ?? 0) + 1;
  posts[idx] = { ...post, shareCount: nextCount };
  writePosts(posts);
  void updatePostShareCountInCloud(postId, nextCount);
  return listPosts();
}

export function deletePost(
  postId: string,
  accountId: string,
  allowModeratorDelete = false
): DiscussionPost[] {
  const existing = readPosts();
  const canDelete = existing.some(
    (p) => p.id === postId && (allowModeratorDelete || p.createdByAccountId === accountId)
  );
  const next = existing.filter(
    (p) => !(p.id === postId && (allowModeratorDelete || p.createdByAccountId === accountId))
  );
  writePosts(next);
  if (canDelete) {
    pendingPostAdds.delete(postId);
    pendingPostDeletes.add(postId);
    void deletePostFromCloud(postId).finally(() => {
      pendingPostDeletes.delete(postId);
    });
  }
  return listPosts();
}

export function togglePostReaction(
  postId: string,
  accountId: string,
  _emoji?: string
): DiscussionPost[] {
  const posts = readPosts();
  const idx = posts.findIndex((p) => p.id === postId);
  if (idx === -1) return listPosts();

  const post = normalizePost(posts[idx]);
  const nextReactions = toggleHeartInList(post.reactions, accountId);
  posts[idx] = {
    ...post,
    reactions: nextReactions,
  };
  writePosts(posts);
  void updatePostReactionsInCloud(postId, nextReactions);
  return listPosts();
}

export function toggleCommentReaction(
  postId: string,
  commentId: string,
  accountId: string,
  _emoji?: string
): DiscussionPost[] {
  const posts = readPosts();
  const idx = posts.findIndex((p) => p.id === postId);
  if (idx === -1) return listPosts();

  const post = normalizePost(posts[idx]);
  const nextComments = post.comments.map((comment) =>
    comment.id === commentId
      ? {
          ...comment,
          reactions: toggleHeartInList(comment.reactions, accountId),
        }
      : comment
  );
  posts[idx] = {
    ...post,
    comments: nextComments,
  };
  writePosts(posts);
  void updatePostCommentsInCloud(postId, nextComments);
  return listPosts();
}

export function addPostComment(params: {
  postId: string;
  accountId: string;
  text: string;
  imageDataUrl?: string | null;
  fileAttachment?: PostFileAttachment | null;
  attachedTaskId?: string | null;
  attachedCard?: PostAttachedCard | null;
  replyTo?: PostCommentReplyRef | null;
}): { ok: true; posts: DiscussionPost[] } | { ok: false; error: string } {
  const text = params.text.trim();
  const imageDataUrl = params.imageDataUrl ?? null;
  const fileAttachment = params.fileAttachment ?? null;
  const attachedTaskId = params.attachedTaskId ?? null;
  const attachedCard = params.attachedCard ?? null;
  const replyTo: PostCommentReplyRef | null =
    params.replyTo && params.replyTo.commentId && params.replyTo.accountId
      ? {
          commentId: params.replyTo.commentId,
          accountId: params.replyTo.accountId,
          authorName: params.replyTo.authorName.trim().slice(0, 60) || 'ผู้ใช้',
          text: params.replyTo.text.trim().slice(0, 240),
        }
      : null;
  if (!text && !imageDataUrl && !fileAttachment && !attachedTaskId && !attachedCard) {
    return { ok: false, error: 'กรุณากรอกความคิดเห็นหรือแนบสิ่งที่ต้องการ' };
  }

  const posts = readPosts();
  const idx = posts.findIndex((p) => p.id === params.postId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบโพสต์นี้' };
  }

  const post = normalizePost(posts[idx]);
  const comment: PostComment = {
    id: `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    accountId: params.accountId,
    text: text.slice(0, 4000),
    imageDataUrl,
    fileAttachment,
    attachedTaskId,
    attachedCard,
    replyTo,
    createdAt: new Date().toISOString(),
    reactions: [],
  };

  const nextComments = [...post.comments, comment];
  posts[idx] = { ...post, comments: nextComments };
  writePosts(posts);
  void updatePostCommentsInCloud(params.postId, nextComments);
  return { ok: true, posts: listPosts() };
}

export function updatePost(params: {
  postId: string;
  accountId: string;
  text: string;
  imageDataUrl?: string | null;
  fileAttachment?: PostFileAttachment | null;
  attachedTaskId?: string | null;
  attachedCard?: PostAttachedCard | null;
  poll?: DiscussionPoll | null;
  verifiedOnly?: boolean;
}): { ok: true; posts: DiscussionPost[] } | { ok: false; error: string } {
  const text = params.text.trim();
  const posts = readPosts();
  const idx = posts.findIndex(
    (p) => p.id === params.postId && p.createdByAccountId === params.accountId
  );
  if (idx === -1) {
    return { ok: false, error: 'คุณไม่มีสิทธิ์แก้ไขโพสต์นี้' };
  }
  const existing = normalizePost(posts[idx]);
  const nextImage =
    params.imageDataUrl !== undefined ? params.imageDataUrl : existing.imageDataUrl;
  const nextFile =
    params.fileAttachment !== undefined ? params.fileAttachment : existing.fileAttachment;
  const nextTaskId =
    params.attachedTaskId !== undefined ? params.attachedTaskId : existing.attachedTaskId;
  const nextCard =
    params.attachedCard !== undefined ? params.attachedCard : existing.attachedCard ?? null;
  const nextPoll =
    params.poll !== undefined
      ? params.poll
        ? {
            ...params.poll,
            options: params.poll.options.map((o, i) => ({
              id: o.id || `opt_${i}_${Date.now()}`,
              text: o.text.trim(),
              votes: existing.poll?.options?.find((ex) => ex.id === o.id)?.votes || [],
              color: o.color || '#3b82f6',
            })).filter((o) => o.text.length > 0),
          }
        : null
      : existing.poll ?? null;

  const nextVerifiedOnly =
    params.verifiedOnly !== undefined
      ? Boolean(params.verifiedOnly)
      : Boolean(existing.verifiedOnly);

  const hasAttachment =
    Boolean(nextImage) ||
    Boolean(nextFile) ||
    Boolean(nextTaskId) ||
    Boolean(nextCard) ||
    Boolean(nextPoll && nextPoll.options.length > 0);
  if (!text && !hasAttachment) {
    return {
      ok: false,
      error: 'กรุณาเขียนข้อความหรือแนบรูปภาพ ไฟล์ การ์ด ชิ้นงาน หรือโพลอย่างน้อย 1 อย่าง',
    };
  }
  const nextText = text.slice(0, 4000);
  const editedAt = new Date().toISOString();
  const updatedPost: DiscussionPost = {
    ...existing,
    text: nextText,
    imageDataUrl: nextImage,
    fileAttachment: nextFile,
    attachedTaskId: nextTaskId,
    attachedCard: nextCard,
    poll: nextPoll,
    verifiedOnly: nextVerifiedOnly,
    editedAt,
  };
  posts[idx] = updatedPost;
  writePosts(posts);
  void updatePostDetailsInCloud(params.postId, {
    text: nextText,
    imageDataUrl: nextImage,
    fileAttachment: nextFile,
    attachedTaskId: nextTaskId,
    attachedCard: nextCard,
    poll: nextPoll,
    verifiedOnly: nextVerifiedOnly,
    editedAt,
  });
  return { ok: true, posts: listPosts() };
}

export function updatePostComment(params: {
  postId: string;
  commentId: string;
  accountId: string;
  text: string;
  imageDataUrl?: string | null;
  fileAttachment?: PostFileAttachment | null;
  attachedTaskId?: string | null;
  attachedCard?: PostAttachedCard | null;
}): { ok: true; posts: DiscussionPost[] } | { ok: false; error: string } {
  const text = params.text.trim();
  const posts = readPosts();
  const idx = posts.findIndex((p) => p.id === params.postId);
  if (idx === -1) {
    return { ok: false, error: 'ไม่พบโพสต์นี้' };
  }
  const post = normalizePost(posts[idx]);
  let found = false;
  let emptyError = false;
  const nextComments = post.comments.map((c) => {
    if (c.id === params.commentId && c.accountId === params.accountId) {
      found = true;
      const nextImg =
        params.imageDataUrl !== undefined ? params.imageDataUrl : c.imageDataUrl ?? null;
      const nextFile =
        params.fileAttachment !== undefined
          ? params.fileAttachment
          : c.fileAttachment ?? null;
      const nextTaskId =
        params.attachedTaskId !== undefined ? params.attachedTaskId : c.attachedTaskId ?? null;
      const nextCard =
        params.attachedCard !== undefined ? params.attachedCard : c.attachedCard ?? null;
      if (!text && !nextImg && !nextFile && !nextTaskId && !nextCard) {
        emptyError = true;
        return c;
      }
      return {
        ...c,
        text: text.slice(0, 4000),
        imageDataUrl: nextImg,
        fileAttachment: nextFile,
        attachedTaskId: nextTaskId,
        attachedCard: nextCard,
        editedAt: new Date().toISOString(),
      };
    }
    return c;
  });
  if (emptyError) {
    return { ok: false, error: 'กรุณากรอกความคิดเห็นหรือแนบสิ่งที่ต้องการ' };
  }
  if (!found) {
    return { ok: false, error: 'แก้ไขได้เฉพาะความคิดเห็นของตัวเองเท่านั้น' };
  }
  posts[idx] = {
    ...post,
    comments: nextComments,
  };
  writePosts(posts);
  void updatePostCommentsInCloud(params.postId, nextComments);
  return { ok: true, posts: listPosts() };
}

export function toggleHidePostComment(params: {
  postId: string;
  commentId: string;
  accountId: string;
}): DiscussionPost[] {
  const posts = readPosts();
  const idx = posts.findIndex(
    (p) => p.id === params.postId && p.createdByAccountId === params.accountId
  );
  if (idx === -1) return listPosts();

  const post = normalizePost(posts[idx]);
  const nextComments = post.comments.map((c) =>
    c.id === params.commentId && c.accountId !== params.accountId
      ? { ...c, hidden: !c.hidden }
      : c
  );
  posts[idx] = {
    ...post,
    comments: nextComments,
  };
  writePosts(posts);
  void updatePostCommentsInCloud(params.postId, nextComments);
  return listPosts();
}

export function deletePostComment(
  postId: string,
  commentId: string,
  accountId: string,
  allowModeratorDelete = false
): DiscussionPost[] {
  const posts = readPosts();
  const idx = posts.findIndex((p) => p.id === postId);
  if (idx === -1) return listPosts();

  const post = normalizePost(posts[idx]);
  const nextComments = post.comments.filter(
    (c) =>
      !(
        c.id === commentId &&
        (allowModeratorDelete ||
          c.accountId === accountId ||
          post.createdByAccountId === accountId)
      )
  );
  posts[idx] = {
    ...post,
    comments: nextComments,
  };
  writePosts(posts);
  void updatePostCommentsInCloud(postId, nextComments);
  return listPosts();
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function fileToPostAttachment(file: File): Promise<PostFileAttachment> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error('ไฟล์มีขนาดใหญ่เกินไป (รองรับไม่เกิน 500 KB)'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ได้'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const head = dataUrl.slice(0, 64).toLowerCase();
      if (
        !dataUrl.startsWith('data:') ||
        head.startsWith('data:text/html') ||
        head.startsWith('data:application/xhtml') ||
        head.startsWith('data:image/svg') ||
        head.startsWith('data:text/javascript') ||
        head.startsWith('data:application/javascript')
      ) {
        reject(new Error('ไม่รองรับไฟล์ประเภทนี้อัพโหลดเพื่อความปลอดภัย'));
        return;
      }
      resolve({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl,
      });
    };
    reader.readAsDataURL(file);
  });
}
