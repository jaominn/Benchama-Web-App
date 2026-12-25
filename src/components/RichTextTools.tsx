import {
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Eye,
  Highlighter,
  IndentIncrease,
  Italic,
  Link2,
  Pencil,
  Table2,
  Type,
  X,
} from './AppIcons';
import { MentionText } from './MentionTools';
import type { BenchamaAccount } from '../lib/benchamaAuth';

type FontChoice = 'sans' | 'serif';
type SizeChoice = 'h1' | 'h2' | 'body' | 'sm';
type AlignChoice = 'left' | 'center' | 'right' | 'justify';

const FONT_LABELS: Record<FontChoice, string> = {
  sans: 'ไม่มีหัว',
  serif: 'มีหัว',
};

const SIZE_LABELS: Record<SizeChoice, string> = {
  h1: 'หัวเรื่อง',
  h2: 'หัวเรื่องรอง',
  body: 'เนื้อความ',
  sm: 'ขนาดเล็ก',
};

function sanitizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^www\./i.test(trimmed)
      ? `https://${trimmed}`
      : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function stripRichTextTags(input: string): string {
  return (input || '')
    .replace(/\[table\]([\s\S]*?)\[\/table\]/gi, (_, body: string) =>
      body
        .split('\n')
        .map((row) => row.split('|').map((c) => c.trim()).join(' · '))
        .join(' / ')
    )
    .replace(/\[link=[^\]]*\]([\s\S]*?)\[\/link\]/gi, '$1')
    .replace(/\[\/?(?:b|i|hl|indent|serif|sans|size=[a-z0-9]+|align=[a-z]+)\]/gi, '')
    .trim();
}

function insertAtCursor(
  textarea: HTMLTextAreaElement | null,
  value: string,
  onChange: (next: string) => void,
  before: string,
  after = '',
  placeholder = ''
): void {
  if (!textarea) {
    onChange(`${value}${before}${placeholder}${after}`);
    return;
  }
  const start = textarea.selectionStart ?? value.length;
  const end = textarea.selectionEnd ?? value.length;
  const selected = value.slice(start, end) || placeholder;
  const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
  onChange(next);
  requestAnimationFrame(() => {
    textarea.focus();
    const selStart = start + before.length;
    const selEnd = selStart + selected.length;
    textarea.setSelectionRange(selStart, selEnd);
  });
}

interface RichTextToolbarProps {
  value: string;
  onChange: (next: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  preview: boolean;
  onTogglePreview: () => void;
}

export function RichTextToolbar({
  value,
  onChange,
  textareaRef,
  preview,
  onTogglePreview,
}: RichTextToolbarProps) {
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const [showTableForm, setShowTableForm] = useState(false);
  const [tableRows, setTableRows] = useState(2);
  const [tableCols, setTableCols] = useState(2);

  const [showSizeMenu, setShowSizeMenu] = useState(false);
  const [activeFont, setActiveFont] = useState<FontChoice>('sans');

  const wrap = (openTag: string, closeTag: string, placeholder: string) => {
    setShowSizeMenu(false);
    insertAtCursor(textareaRef.current, value, onChange, openTag, closeTag, placeholder);
  };

  const applyFont = (choice: FontChoice) => {
    setActiveFont(choice);
    wrap(`[${choice}]`, `[/${choice}]`, 'ข้อความ');
  };

  const applySize = (choice: SizeChoice) => {
    setShowSizeMenu(false);
    if (choice === 'body') {
      wrap('[size=body]', '[/size]', 'เนื้อความ');
      return;
    }
    const label = choice === 'h1' ? 'หัวเรื่อง' : choice === 'h2' ? 'หัวเรื่องรอง' : 'ข้อความเล็ก';
    wrap(`[size=${choice}]`, '[/size]', label);
  };

  const applyAlign = (choice: AlignChoice) => {
    const label =
      choice === 'center'
        ? 'ข้อความกึ่งกลาง'
        : choice === 'right'
          ? 'ข้อความชิดขวา'
          : choice === 'justify'
            ? 'ข้อความเต็มแนว'
            : 'ข้อความชิดซ้าย';
    wrap(`[align=${choice}]`, '[/align]', label);
  };

  const handleInsertLink = () => {
    const safeUrl = sanitizeSafeUrl(linkUrl);
    if (!safeUrl) {
      setLinkError('กรุณากรอกลิงก์ที่ขึ้นต้นด้วย https:// หรือ http://');
      return;
    }
    const label = linkLabel.trim() || safeUrl;
    const tag = `[link=${safeUrl}]${label}[/link]`;
    insertAtCursor(textareaRef.current, value, onChange, tag, '', '');
    setLinkUrl('');
    setLinkLabel('');
    setLinkError(null);
    setShowLinkForm(false);
  };

  const handleInsertTable = () => {
    const rCount = Math.min(6, Math.max(1, tableRows));
    const cCount = Math.min(5, Math.max(1, tableCols));
    const rows: string[] = [];
    for (let r = 0; r < rCount; r += 1) {
      const cells: string[] = [];
      for (let c = 0; c < cCount; c += 1) {
        cells.push(r === 0 ? `หัวข้อ ${c + 1}` : `ข้อมูล ${r}.${c + 1}`);
      }
      rows.push(cells.join(' | '));
    }
    const block = `\n[table]\n${rows.join('\n')}\n[/table]\n`;
    insertAtCursor(textareaRef.current, value, onChange, block, '', '');
    setShowTableForm(false);
  };

  const btnCls =
    'h-8 min-w-[32px] px-2 rounded-full flex items-center justify-center gap-1 text-[#3d4d5e] hover:bg-white hover:text-[#1477ff] active:scale-95 transition cursor-pointer shrink-0';

  return (
    <div className="mb-2 space-y-2">
      <div className="flex items-center gap-0.5 rounded-full bg-[#f1f5f9] border border-[#e2e8f0] p-1 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => wrap('[b]', '[/b]', 'ข้อความหนา')}
          title="ตัวหนา"
          aria-label="ตัวหนา"
          className={btnCls}
        >
          <Bold className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => wrap('[i]', '[/i]', 'ข้อความเอียง')}
          title="ตัวเอียง"
          aria-label="ตัวเอียง"
          className={btnCls}
        >
          <Italic className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => wrap('[hl]', '[/hl]', 'ข้อความไฮไลต์')}
          title="ไฮไลต์"
          aria-label="ไฮไลต์"
          className={btnCls}
        >
          <Highlighter className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-5 bg-[#d7e0ea] mx-0.5 shrink-0" />

        {/* Font family toggle: มีหัว (serif) / ไม่มีหัว (sans) */}
        <button
          type="button"
          onClick={() => applyFont(activeFont === 'sans' ? 'serif' : 'sans')}
          title="สลับฟอนต์ มีหัว / ไม่มีหัว"
          aria-label="เปลี่ยนฟอนต์"
          className={`${btnCls} px-2 text-[11.5px] font-semibold`}
          style={{
            fontFamily:
              activeFont === 'serif'
                ? '"Noto Serif Thai", Georgia, serif'
                : 'inherit',
          }}
        >
          {FONT_LABELS[activeFont]}
        </button>

        {/* Font size selector */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowSizeMenu((v) => !v);
              setShowLinkForm(false);
              setShowTableForm(false);
            }}
            title="ขนาดตัวอักษร"
            aria-label="ขนาดตัวอักษร"
            className={`${btnCls} px-2 text-[11.5px] font-medium`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>ขนาด</span>
          </button>
          {showSizeMenu && (
            <div className="animate-benchama-modal absolute left-0 top-full mt-1.5 z-30 w-36 rounded-[22px] bg-white border border-[#e2e8f0] shadow-lg p-1.5 flex flex-col gap-0.5">
              {(['h1', 'h2', 'body', 'sm'] as SizeChoice[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => applySize(sz)}
                  className="text-left px-3 py-1.5 rounded-[16px] text-[#24292f] hover:bg-[#eff5ff] hover:text-[#1477ff] cursor-pointer transition-colors"
                  style={{
                    fontSize:
                      sz === 'h1'
                        ? 15
                        : sz === 'h2'
                          ? 13.5
                          : sz === 'sm'
                            ? 11
                            : 12.5,
                    fontWeight: sz === 'h1' || sz === 'h2' ? 700 : 400,
                  }}
                >
                  {SIZE_LABELS[sz]}
                </button>
              ))}
            </div>
          )}
        </div>

        <span className="w-px h-5 bg-[#d7e0ea] mx-0.5 shrink-0" />

        {/* Paragraph indent */}
        <button
          type="button"
          onClick={() => wrap('[indent]', '[/indent]', 'ย่อหน้าข้อความ')}
          title="ย่อหน้า"
          aria-label="ย่อหน้า"
          className={btnCls}
        >
          <IndentIncrease className="w-3.5 h-3.5" />
        </button>

        {/* Alignment buttons */}
        <button
          type="button"
          onClick={() => applyAlign('left')}
          title="ชิดซ้าย"
          aria-label="ชิดซ้าย"
          className={btnCls}
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyAlign('center')}
          title="จัดกลาง"
          aria-label="จัดกลาง"
          className={btnCls}
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyAlign('right')}
          title="ชิดขวา"
          aria-label="ชิดขวา"
          className={btnCls}
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyAlign('justify')}
          title="จัดเต็มแนว"
          aria-label="จัดเต็มแนว"
          className={btnCls}
        >
          <AlignJustify className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-5 bg-[#d7e0ea] mx-0.5 shrink-0" />

        {/* Link insert */}
        <button
          type="button"
          onClick={() => {
            setShowLinkForm((v) => !v);
            setShowTableForm(false);
            setShowSizeMenu(false);
            setLinkError(null);
          }}
          title="วางลิงก์"
          aria-label="วางลิงก์"
          className={`${btnCls} ${showLinkForm ? 'bg-white text-[#1477ff]' : ''}`}
        >
          <Link2 className="w-3.5 h-3.5" />
        </button>

        {/* Table insert */}
        <button
          type="button"
          onClick={() => {
            setShowTableForm((v) => !v);
            setShowLinkForm(false);
            setShowSizeMenu(false);
          }}
          title="แทรกตาราง"
          aria-label="แทรกตาราง"
          className={`${btnCls} ${showTableForm ? 'bg-white text-[#1477ff]' : ''}`}
        >
          <Table2 className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-5 bg-[#d7e0ea] mx-0.5 shrink-0" />

        {/* Preview toggle */}
        <button
          type="button"
          onClick={onTogglePreview}
          title={preview ? 'กลับไปแก้ไข' : 'ดูตัวอย่าง'}
          aria-label={preview ? 'กลับไปแก้ไข' : 'ดูตัวอย่าง'}
          className={`${btnCls} px-2 text-[11.5px] font-medium ${
            preview ? 'bg-[#1477ff] text-white hover:bg-[#0d62d9] hover:text-white' : ''
          }`}
        >
          {preview ? (
            <>
              <Pencil className="w-3 h-3" />
              <span>แก้ไข</span>
            </>
          ) : (
            <>
              <Eye className="w-3 h-3" />
              <span>ตัวอย่าง</span>
            </>
          )}
        </button>
      </div>

      {/* Inline Link Form */}
      {showLinkForm && (
        <div className="animate-benchama-card rounded-[24px] bg-[#f8fbff] border border-[#d6e6ff] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-[#1e3a5f]">แทรกลิงก์</span>
            <button
              type="button"
              onClick={() => setShowLinkForm(false)}
              className="w-6 h-6 rounded-full flex items-center justify-center text-[#6d7e91] hover:bg-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => {
              setLinkUrl(e.target.value);
              if (linkError) setLinkError(null);
            }}
            placeholder="https://example.com"
            className="w-full h-9 rounded-full bg-white border border-[#dce6f2] px-3.5 text-[13px] outline-none focus:border-[#1477ff]"
          />
          <input
            type="text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            placeholder="ข้อความที่แสดง (ไม่บังคับ)"
            className="w-full h-9 rounded-full bg-white border border-[#dce6f2] px-3.5 text-[13px] outline-none focus:border-[#1477ff]"
          />
          {linkError && <p className="text-[12px] text-[#b42318]">{linkError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowLinkForm(false)}
              className="h-8 px-3 rounded-full text-[12px] font-medium text-[#5d6e82] hover:bg-white cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={handleInsertLink}
              className="h-8 px-3.5 rounded-full bg-[#1477ff] text-white text-[12px] font-semibold hover:bg-[#0d62d9] cursor-pointer"
            >
              แทรกลิงก์
            </button>
          </div>
        </div>
      )}

      {/* Inline Table Form */}
      {showTableForm && (
        <div className="animate-benchama-card rounded-[24px] bg-[#f8fbff] border border-[#d6e6ff] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-[#1e3a5f]">แทรกตาราง</span>
            <button
              type="button"
              onClick={() => setShowTableForm(false)}
              className="w-6 h-6 rounded-full flex items-center justify-center text-[#6d7e91] hover:bg-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-4 text-[13px] text-[#3d4d5e]">
            <label className="flex items-center gap-2">
              <span>แถว</span>
              <input
                type="number"
                min={1}
                max={6}
                value={tableRows}
                onChange={(e) => setTableRows(Number(e.target.value) || 2)}
                className="w-16 h-8 rounded-full bg-white border border-[#dce6f2] px-2 text-center text-[13px]"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>คอลัมน์</span>
              <input
                type="number"
                min={1}
                max={5}
                value={tableCols}
                onChange={(e) => setTableCols(Number(e.target.value) || 2)}
                className="w-16 h-8 rounded-full bg-white border border-[#dce6f2] px-2 text-center text-[13px]"
              />
            </label>
          </div>
          <p className="text-[11.5px] text-[#6d7e91]">
            แก้ไขข้อความในช่องตารางได้โดยคั่นด้วยเครื่องหมาย | และขึ้นบรรทัดใหม่เพื่อเพิ่มแถว
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowTableForm(false)}
              className="h-8 px-3 rounded-full text-[12px] font-medium text-[#5d6e82] hover:bg-white cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={handleInsertTable}
              className="h-8 px-3.5 rounded-full bg-[#1477ff] text-white text-[12px] font-semibold hover:bg-[#0d62d9] cursor-pointer"
            >
              แทรกตาราง
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------- Safe React Rich-Text Parser (NO dangerouslySetInnerHTML) -------------------- */

interface InlineMatch {
  start: number;
  end: number;
  node: ReactNode;
}

function renderInlineRichText(
  input: string,
  keyPrefix: string,
  accountsMap?: Map<string, BenchamaAccount>
): ReactNode[] {
  const tokenRegex =
    /\[(b|i|hl|serif|sans)\]([\s\S]*?)\[\/\1\]|\[size=(h1|h2|body|sm)\]([\s\S]*?)\[\/size\]|\[link=([^\]]+)\]([\s\S]*?)\[\/link\]/i;

  const nodes: ReactNode[] = [];
  let remaining = input;
  let idx = 0;

  while (remaining.length > 0) {
    const match = tokenRegex.exec(remaining);
    if (!match) {
      nodes.push(
        <MentionText
          key={`${keyPrefix}-t-${idx}`}
          text={remaining}
          accountsMap={accountsMap}
        />
      );
      break;
    }

    const m: InlineMatch = {
      start: match.index,
      end: match.index + match[0].length,
      node: null,
    };

    if (m.start > 0) {
      nodes.push(
        <MentionText
          key={`${keyPrefix}-p-${idx}`}
          text={remaining.slice(0, m.start)}
          accountsMap={accountsMap}
        />
      );
    }

    const simpleTag = match[1]?.toLowerCase();
    const simpleInner = match[2];
    const sizeTag = match[3]?.toLowerCase();
    const sizeInner = match[4];
    const linkRaw = match[5];
    const linkInner = match[6];

    if (simpleTag === 'b') {
      m.node = (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-bold">
          {renderInlineRichText(simpleInner, `${keyPrefix}-bi-${idx}`, accountsMap)}
        </strong>
      );
    } else if (simpleTag === 'i') {
      m.node = (
        <em key={`${keyPrefix}-i-${idx}`} className="italic">
          {renderInlineRichText(simpleInner, `${keyPrefix}-ii-${idx}`, accountsMap)}
        </em>
      );
    } else if (simpleTag === 'hl') {
      m.node = (
        <mark
          key={`${keyPrefix}-hl-${idx}`}
          className="rounded-md bg-[#fef08a]/90 px-1 py-0.5 text-[#1f2937]"
        >
          {renderInlineRichText(simpleInner, `${keyPrefix}-hli-${idx}`, accountsMap)}
        </mark>
      );
    } else if (simpleTag === 'serif') {
      m.node = (
        <span
          key={`${keyPrefix}-sf-${idx}`}
          style={{ fontFamily: '"Noto Serif Thai", Georgia, serif' }}
        >
          {renderInlineRichText(simpleInner, `${keyPrefix}-sfi-${idx}`, accountsMap)}
        </span>
      );
    } else if (simpleTag === 'sans') {
      m.node = (
        <span
          key={`${keyPrefix}-sn-${idx}`}
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          {renderInlineRichText(simpleInner, `${keyPrefix}-sni-${idx}`, accountsMap)}
        </span>
      );
    } else if (sizeTag) {
      const sizeClass =
        sizeTag === 'h1'
          ? 'text-[1.28em] font-bold leading-snug'
          : sizeTag === 'h2'
            ? 'text-[1.12em] font-semibold leading-snug'
            : sizeTag === 'sm'
              ? 'text-[0.86em] opacity-90'
              : 'text-[1em]';
      m.node = (
        <span key={`${keyPrefix}-sz-${idx}`} className={sizeClass}>
          {renderInlineRichText(sizeInner, `${keyPrefix}-szi-${idx}`, accountsMap)}
        </span>
      );
    } else if (linkRaw !== undefined) {
      const safeHref = sanitizeSafeUrl(linkRaw);
      if (safeHref) {
        m.node = (
          <a
            key={`${keyPrefix}-lk-${idx}`}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-[#1477ff] underline underline-offset-2 decoration-[#1477ff]/50 hover:decoration-[#1477ff] break-all font-medium"
          >
            {renderInlineRichText(
              linkInner || safeHref,
              `${keyPrefix}-lki-${idx}`,
              accountsMap
            )}
          </a>
        );
      } else {
        m.node = (
          <MentionText
            key={`${keyPrefix}-lkb-${idx}`}
            text={linkInner || linkRaw}
            accountsMap={accountsMap}
          />
        );
      }
    }

    nodes.push(m.node);
    remaining = remaining.slice(m.end);
    idx += 1;
  }

  return nodes;
}

interface RichTextContentProps {
  text: string;
  accountsMap?: Map<string, BenchamaAccount>;
  className?: string;
}

export function RichTextContent({
  text,
  accountsMap,
  className = '',
}: RichTextContentProps) {
  if (!text) return null;

  const blockRegex =
    /\[table\]([\s\S]*?)\[\/table\]|\[align=(left|center|right|justify)\]([\s\S]*?)\[\/align\]|\[indent\]([\s\S]*?)\[\/indent\]/gi;

  const blocks: ReactNode[] = [];
  let cursor = 0;
  let blockIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(text)) !== null) {
    if (match.index > cursor) {
      const slice = text.slice(cursor, match.index);
      if (slice) {
        blocks.push(
          <span key={`rt-txt-${blockIdx}`} className="whitespace-pre-wrap break-words">
            {renderInlineRichText(slice, `rt-i-${blockIdx}`, accountsMap)}
          </span>
        );
      }
    }

    const tableBody = match[1];
    const alignDir = match[2]?.toLowerCase() as AlignChoice | undefined;
    const alignBody = match[3];
    const indentBody = match[4];

    if (tableBody !== undefined) {
      const rows = tableBody
        .trim()
        .split('\n')
        .map((r) => r.trim())
        .filter(Boolean)
        .map((r) => r.split('|').map((c) => c.trim()));
      const colCount = rows.reduce((max, r) => Math.max(max, r.length), 0);

      if (rows.length > 0 && colCount > 0) {
        blocks.push(
          <div
            key={`rt-tbl-${blockIdx}`}
            className="my-2 overflow-x-auto rounded-xl border border-[#dbe5f0] bg-white/90"
          >
            <table className="w-full border-collapse text-left text-[13px]">
              <tbody>
                {rows.map((row, rIdx) => (
                  <tr
                    key={`rt-tr-${blockIdx}-${rIdx}`}
                    className={
                      rIdx === 0
                        ? 'bg-[#eff5ff] font-semibold text-[#1e3a5f]'
                        : 'border-t border-[#e7eef6] text-[#24292f]'
                    }
                  >
                    {Array.from({ length: colCount }).map((_, cIdx) => (
                      <td
                        key={`rt-td-${blockIdx}-${rIdx}-${cIdx}`}
                        className="px-2.5 py-1.5 border-r last:border-r-0 border-[#e7eef6] align-top"
                      >
                        {renderInlineRichText(
                          row[cIdx] ?? '',
                          `rt-tc-${blockIdx}-${rIdx}-${cIdx}`,
                          accountsMap
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
    } else if (alignDir && alignBody !== undefined) {
      const alignCls =
        alignDir === 'center'
          ? 'text-center'
          : alignDir === 'right'
            ? 'text-right'
            : alignDir === 'justify'
              ? 'text-justify'
              : 'text-left';
      blocks.push(
        <div
          key={`rt-al-${blockIdx}`}
          className={`whitespace-pre-wrap break-words ${alignCls}`}
        >
          {renderInlineRichText(alignBody, `rt-ali-${blockIdx}`, accountsMap)}
        </div>
      );
    } else if (indentBody !== undefined) {
      blocks.push(
        <div
          key={`rt-in-${blockIdx}`}
          className="whitespace-pre-wrap break-words indent-8"
        >
          {renderInlineRichText(indentBody, `rt-ini-${blockIdx}`, accountsMap)}
        </div>
      );
    }

    cursor = match.index + match[0].length;
    blockIdx += 1;
  }

  if (cursor < text.length) {
    blocks.push(
      <span key={`rt-end-${blockIdx}`} className="whitespace-pre-wrap break-words">
        {renderInlineRichText(text.slice(cursor), `rt-ei-${blockIdx}`, accountsMap)}
      </span>
    );
  }

  return <div className={`leading-relaxed ${className}`}>{blocks}</div>;
}
