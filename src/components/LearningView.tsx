import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ExternalLink,
  Heart,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from './AppIcons';
import type { BenchamaAccount } from '../lib/benchamaAuth';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { useAppLanguage } from '../lib/benchamaI18n';
import { useAnimatedClose } from '../lib/useAnimatedClose';
import {
  addKnowledgeItem,
  deleteKnowledgeItem,
  isInCollection,
  listKnowledgeItems,
  toggleCollection,
  toggleKnowledgeLike,
  type KnowledgeCategory,
  type KnowledgeItem,
  type KnowledgeSubType,
  type OrgSector,
} from '../lib/benchamaKnowledge';
import { SpringSegmentedTabs } from './SpringSegmentedTabs';
import { ViewportPortal } from './ViewportPortal';

interface LearningViewProps {
  account: BenchamaAccount;
  initialTab?: KnowledgeCategory;
  onClose: () => void;
}

const SECTOR_LABELS: Record<OrgSector, string> = {
  public: 'หน่วยงานรัฐ',
  private: 'เอกชน',
  other: 'อื่นๆ',
};

export function LearningView({
  account,
  initialTab = 'camp',
  onClose,
}: LearningViewProps) {
  const { t } = useAppLanguage();
  const { isClosing, triggerClose } = useAnimatedClose(onClose);
  const [tab, setTab] = useState<KnowledgeCategory>(initialTab);
  const [queryText, setQueryText] = useState('');
  const [sectorFilter, setSectorFilter] = useState<'all' | OrgSector>('all');
  const [subTypeFilter, setSubTypeFilter] = useState<'all' | KnowledgeSubType>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [version, setVersion] = useState(0);
  const [composerOpen, setComposerOpen] = useState(false);

  // Composer state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subType, setSubType] = useState<KnowledgeSubType>('camp');
  const [studyTrack, setStudyTrack] = useState('');
  const [link, setLink] = useState('');
  const [applyPeriod, setApplyPeriod] = useState('');
  const [announceDate, setAnnounceDate] = useState('');
  const [sector, setSector] = useState<OrgSector>('public');
  const [tagInput, setTagInput] = useState('');

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.knowledge, bump);
    window.addEventListener(DATA_EVENTS.collections, bump);
    return () => {
      window.removeEventListener(DATA_EVENTS.knowledge, bump);
      window.removeEventListener(DATA_EVENTS.collections, bump);
    };
  }, []);

  const isCampAccount =
    account.handle.trim().toLowerCase().replace(/^@+/, '') === 'camp' ||
    account.username.trim().toLowerCase().replace(/^@+/, '') === 'camp';
  const canAddInCurrentTab = tab === 'community' || isCampAccount;

  const items = useMemo(() => {
    void version;
    const q = queryText.trim().toLowerCase();
    return listKnowledgeItems().filter((item) => {
      if (item.category !== tab) return false;
      if (sectorFilter !== 'all' && item.sector !== sectorFilter) return false;
      if (tab === 'community' && subTypeFilter !== 'all' && item.subType !== subTypeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.studyTrack ?? '').toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [tab, queryText, sectorFilter, subTypeFilter, version]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const safeLink = link.trim()
      ? /^https?:\/\//i.test(link.trim())
        ? link.trim()
        : `https://${link.trim()}`
      : undefined;
    addKnowledgeItem({
      category: tab,
      subType: tab === 'exam' ? 'exam' : tab === 'camp' ? 'camp' : subType,
      title: title.trim(),
      description: description.trim(),
      authorHandle: account.handle,
      authorAccountId: account.id,
      studyTrack: studyTrack.trim() || undefined,
      link: safeLink,
      applyPeriod: applyPeriod.trim() || undefined,
      announceDate: announceDate.trim() || undefined,
      sector,
      tags: tagInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8),
    });
    setTitle('');
    setDescription('');
    setStudyTrack('');
    setLink('');
    setApplyPeriod('');
    setAnnounceDate('');
    setTagInput('');
    setComposerOpen(false);
    setVersion((v) => v + 1);
  };

  return (
    <ViewportPortal lockScroll>
      <div
        className={`fixed inset-0 z-[90] benchama-backdrop flex flex-col ${
          isClosing ? 'animate-benchama-slide-right-exit' : 'animate-benchama-slide-right'
        }`}
      >
        {/* Top bar */}
        <header
          className="px-4 sm:px-6 pb-3 shrink-0"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <div className="max-w-[760px] mx-auto flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={triggerClose}
              aria-label={t('ย้อนกลับ', 'Back')}
              className="w-[48px] h-[48px] benchama-capsule flex items-center justify-center text-[#1e293b] cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
            </button>
            <h1 className="text-[19px] font-bold text-[#1e293b] truncate">
              {t('การเรียนรู้', 'Learning')}
            </h1>
            {canAddInCurrentTab ? (
              <button
                type="button"
                onClick={() => {
                  setSubType(tab === 'exam' ? 'exam' : 'camp');
                  setComposerOpen(true);
                }}
                aria-label={t('เพิ่มรายการใหม่', 'Add new item')}
                className="w-[48px] h-[48px] benchama-primary-btn flex items-center justify-center cursor-pointer shrink-0"
              >
                <Plus className="w-6 h-6" strokeWidth={2.5} />
              </button>
            ) : (
              <div className="w-[48px] h-[48px] shrink-0" />
            )}
          </div>

          {/* Spring-animated segmented category tabs */}
          <div className="max-w-[760px] mx-auto mt-3">
            <SpringSegmentedTabs
              layout="grid"
              size="md"
              tone="solid"
              ariaLabel={t('สลับหมวดการเรียนรู้', 'Switch learning category')}
              value={tab}
              onChange={setTab}
              items={[
                { id: 'camp', label: t('ค่ายเก็บผลงาน', 'Camps') },
                { id: 'exam', label: t('คลังข้อสอบ', 'Exams') },
                { id: 'community', label: t('จากชุมชน', 'Community') },
              ]}
            />
          </div>

          {/* Search + Filter */}
          <div className="max-w-[760px] mx-auto mt-2.5 flex items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-[18px] h-[18px] text-[#7c8c9e] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={t(
                  'ค้นหาค่าย ข้อสอบ สายการเรียน แท็ก...',
                  'Search camps, exams, tracks, tags...'
                )}
                className="w-full h-[46px] pl-11 pr-4 rounded-full bg-white text-[14.5px] text-[#1e293b] shadow-[0_2px_8px_rgba(15,23,42,0.04),0_10px_28px_var(--app-card-shadow)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)]"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters((p) => !p)}
              className={`h-[46px] px-5 rounded-full text-[13.5px] font-bold shrink-0 cursor-pointer transition ${
                showFilters || sectorFilter !== 'all' || subTypeFilter !== 'all'
                  ? 'benchama-primary-btn'
                  : 'benchama-capsule text-[#334155]'
              }`}
            >
              {t('ตัวกรอง', 'Filters')}
            </button>
          </div>

          {showFilters && (
            <div className="max-w-[760px] mx-auto mt-2 p-3 rounded-[20px] bg-white/95 shadow-[0_8px_22px_rgba(15,23,42,0.08)] flex flex-wrap gap-1.5">
              {(['all', 'public', 'private', 'other'] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setSectorFilter(sec)}
                  className={`h-8 px-3 rounded-full text-[12px] font-semibold cursor-pointer ${
                    sectorFilter === sec
                      ? 'bg-[var(--app-accent)] text-white'
                      : 'bg-[#f1f5f9] text-[#475569]'
                  }`}
                >
                  {sec === 'all'
                    ? t('ทุกสังกัด', 'All orgs')
                    : sec === 'public'
                      ? t('หน่วยงานรัฐ', 'Public')
                      : sec === 'private'
                        ? t('เอกชน', 'Private')
                        : t('อื่นๆ', 'Other')}
                </button>
              ))}
              {tab === 'community' &&
                (['all', 'camp', 'exam'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSubTypeFilter(st)}
                    className={`h-8 px-3 rounded-full text-[12px] font-semibold cursor-pointer ${
                      subTypeFilter === st
                        ? 'bg-[#1e293b] text-white'
                        : 'bg-[#f1f5f9] text-[#475569]'
                    }`}
                  >
                    {st === 'all'
                      ? t('ทั้งหมด', 'All')
                      : st === 'camp'
                        ? t('ค่ายเก็บกิจกรรม', 'Camps')
                        : t('คลังข้อสอบ', 'Exams')}
                  </button>
                ))}
            </div>
          )}
        </header>

        {/* Scrollable list with top & bottom edge fade */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-20 pt-2 benchama-edge-fade-y">
          <div
            key={`${tab}-${sectorFilter}-${subTypeFilter}`}
            className="max-w-[760px] mx-auto space-y-3 pt-1 animate-benchama-tab-panel benchama-stagger"
          >
            {items.length === 0 ? (
              <div className="min-h-[48vh] flex flex-col items-center justify-center text-center px-6 text-[#64748b]">
                <Sparkles className="w-10 h-10 mb-2.5 text-[#94a3b8]" strokeWidth={1.6} />
                <p className="text-[15.5px] font-semibold text-[#334155]">
                  ยังไม่มีรายการในหมวดหมู่นี้
                </p>
                <p className="text-[13px] mt-1">
                  {canAddInCurrentTab
                    ? 'กดปุ่ม + ด้านบนเพื่อแบ่งปันข้อมูลใหม่ได้เลย'
                    : 'เฉพาะบัญชี @camp เท่านั้นที่เพิ่มรายการในหมวดนี้ได้'}
                </p>
              </div>
            ) : (
              items.map((item: KnowledgeItem) => {
                const liked = item.likedBy.includes(account.id);
                const saved = isInCollection(account.id, 'knowledge', item.id);
                const canDelete = item.authorAccountId === account.id || isCampAccount;
                return (
                  <article key={item.id} className="benchama-card p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#eff6ff] text-[var(--app-accent)]">
                            {item.subType === 'camp' ? 'ค่ายเก็บกิจกรรม' : 'คลังข้อสอบ'}
                          </span>
                          {item.sector && (
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#f1f5f9] text-[#475569]">
                              {SECTOR_LABELS[item.sector]}
                            </span>
                          )}
                          <span className="text-[11.5px] text-[#64748b]">
                            @{item.authorHandle}
                          </span>
                        </div>
                        <h3 className="text-[16.5px] font-bold text-[#1e293b] leading-snug">
                          {item.title}
                        </h3>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            deleteKnowledgeItem(item.id);
                            setVersion((v) => v + 1);
                          }}
                          aria-label="ลบรายการ"
                          className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {item.description && (
                      <p className="text-[14px] text-[#475569] leading-relaxed">
                        {item.description}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-[#5f7690]">
                      {item.studyTrack && <span>สายการเรียน: {item.studyTrack}</span>}
                      {item.applyPeriod && <span>รับสมัคร: {item.applyPeriod}</span>}
                      {item.announceDate && <span>ประกาศผล: {item.announceDate}</span>}
                    </div>

                    {item.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.tags.map((tg) => (
                          <span
                            key={tg}
                            className="text-[11.5px] font-medium px-2.5 py-0.5 rounded-full bg-[#f8fafc] text-[#475569]"
                          >
                            #{tg}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleKnowledgeLike(item.id, account.id)}
                          className={`h-9 px-3 rounded-full text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                            liked
                              ? 'bg-rose-50 text-rose-600'
                              : 'bg-[#f4f7fb] text-[#475569] hover:bg-slate-200/70'
                          }`}
                        >
                          <Heart className="w-4 h-4" fill={liked ? 'currentColor' : 'none'} />
                          <span className="tabular-nums">{item.likedBy.length}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleCollection(account.id, 'knowledge', item.id)}
                          className={`h-9 px-3 rounded-full text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                            saved
                              ? 'bg-[#eff6ff] text-[var(--app-accent)]'
                              : 'bg-[#f4f7fb] text-[#475569] hover:bg-slate-200/70'
                          }`}
                        >
                          <Bookmark className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} />
                          <span>{saved ? 'บันทึกแล้ว' : 'คอลเลกชัน'}</span>
                        </button>
                      </div>
                      {item.link && (
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-3.5 rounded-full bg-[var(--app-accent)] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
                        >
                          <span>เปิดลิงก์</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>

        {/* Composer Modal */}
        {composerOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="learning-composer-title"
            onClick={() => setComposerOpen(false)}
            className="animate-benchama-backdrop fixed inset-0 z-[95] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-4 overflow-y-auto"
          >
            <form
              id="learning-composer-form"
              onSubmit={handleSubmit}
              onClick={(e) => e.stopPropagation()}
              className="benchama-card animate-benchama-modal my-auto w-full max-w-[440px] max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-6 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 pb-1">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="h-10 px-4 rounded-full text-[14.5px] font-semibold text-[#5f7690] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                >
                  ยกเลิก
                </button>
                <h2
                  id="learning-composer-title"
                  className="text-[17px] sm:text-[18px] font-bold text-[#313538] truncate text-center flex-1"
                >
                  {tab === 'exam'
                    ? 'เพิ่มคลังข้อสอบ'
                    : tab === 'camp'
                      ? 'เพิ่มค่ายใหม่'
                      : subType === 'exam'
                        ? 'เพิ่มคลังข้อสอบ'
                        : 'เพิ่มค่ายใหม่'}
                </h2>
                <button
                  type="submit"
                  className="benchama-primary-btn h-10 px-5 text-[14px] font-semibold cursor-pointer shrink-0 shadow-[0_6px_18px_var(--app-accent-shadow)]"
                >
                  โพสต์
                </button>
              </div>

              {tab === 'community' && (
                <div className="grid grid-cols-2 gap-2">
                  {(['camp', 'exam'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSubType(st)}
                      className={`h-9 rounded-full text-[13px] font-bold cursor-pointer ${
                        subType === st
                          ? 'bg-[var(--app-accent)] text-white'
                          : 'bg-[#f1f5f9] text-[#475569]'
                      }`}
                    >
                      {st === 'camp' ? 'ค่ายเก็บกิจกรรม' : 'คลังข้อสอบ'}
                    </button>
                  ))}
                </div>
              )}

              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="ชื่อค่ายหรือคลังข้อสอบ"
                className="benchama-input w-full h-11 px-4 text-[14px]"
              />
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="รายละเอียดเพิ่มเติม..."
                className="w-full rounded-2xl bg-[#e8edf2] p-3.5 text-[14px] text-[#1e293b] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent-ring)] resize-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={studyTrack}
                  onChange={(e) => setStudyTrack(e.target.value)}
                  placeholder="สายการเรียน"
                  className="benchama-input h-10 px-3.5 text-[13px]"
                />
                <select
                  value={sector}
                  onChange={(e) => setSector(e.target.value as OrgSector)}
                  className="benchama-input h-10 px-3.5 text-[13px]"
                >
                  <option value="public">หน่วยงานรัฐ</option>
                  <option value="private">เอกชน</option>
                  <option value="other">อื่นๆ</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={applyPeriod}
                  onChange={(e) => setApplyPeriod(e.target.value)}
                  placeholder="ระยะเวลารับสมัคร"
                  className="benchama-input h-10 px-3.5 text-[13px]"
                />
                <input
                  type="text"
                  value={announceDate}
                  onChange={(e) => setAnnounceDate(e.target.value)}
                  placeholder="วันประกาศผล"
                  className="benchama-input h-10 px-3.5 text-[13px]"
                />
              </div>
              <input
                type="text"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="ลิงก์สมัครหรือดาวน์โหลด (https://...)"
                className="benchama-input w-full h-10 px-3.5 text-[13px]"
              />
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="แท็กเพิ่มเติม (คั่นด้วยจุลภาค เช่น TCAS, AI)"
                className="benchama-input w-full h-10 px-3.5 text-[13px]"
              />
            </form>
          </div>
        )}
      </div>
    </ViewportPortal>
  );
}
