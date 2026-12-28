import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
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
  Minus,
  Pencil,
  Plus,
  Table2,
  Trash2,
  Type,
  X,
} from './AppIcons';
import {
  applyMentionSelection,
  getActiveMention,
  MentionSuggestions,
  MentionText,
} from './MentionTools';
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
    'h-10 min-w-[40px] px-2.5 rounded-full flex items-center justify-center gap-1 text-[#3d4d5e] hover:bg-white hover:text-[var(--app-accent)] active:scale-95 transition cursor-pointer shrink-0';

  return (
    <div className="mb-2.5 space-y-2">
      <div className="flex flex-nowrap overflow-x-auto benchama-no-scrollbar items-center gap-1.5 rounded-[22px] bg-[#f1f5f9] border border-[#e2e8f0] p-1.5">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => wrap('[b]', '[/b]', 'ข้อความหนา')}
          title="ตัวหนา"
          aria-label="ตัวหนา"
          className={btnCls}
        >
          <Bold className="w-[18px] h-[18px]" />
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
                ? '"Google Sans", "Google Sans Display", "Noto Sans Thai", sans-serif'
                : '"Noto Sans Thai", "Noto Sans", sans-serif',
          }}
        >
          {FONT_LABELS[activeFont]}
        </button>

        {/* Font size selector */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setShowSizeMenu((v) => !v);
            setShowLinkForm(false);
            setShowTableForm(false);
          }}
          title="ขนาดตัวอักษร"
          aria-label="ขนาดตัวอักษร"
          aria-expanded={showSizeMenu}
          className={`${btnCls} px-2 text-[11.5px] font-medium ${showSizeMenu ? 'bg-white text-[var(--app-accent)]' : ''}`}
        >
          <Type className="w-3.5 h-3.5" />
          <span>ขนาด</span>
        </button>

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

      {/* Inline Font Size Picker (outside overflow-x-auto so never clipped) */}
      {showSizeMenu && (
        <div className="animate-benchama-card rounded-[20px] bg-white border border-[#e2e8f0] shadow-md p-2 flex flex-wrap items-center gap-1.5">
          {(['h1', 'h2', 'body', 'sm'] as SizeChoice[]).map((sz) => (
            <button
              key={sz}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applySize(sz)}
              className="px-3.5 py-2 rounded-full bg-[#f4f7fb] text-[#24292f] hover:bg-[#eff5ff] hover:text-[var(--app-accent)] active:scale-95 cursor-pointer transition-all"
              style={{
                fontSize:
                  sz === 'h1'
                    ? 15
                    : sz === 'h2'
                      ? 13.5
                      : sz === 'sm'
                        ? 11.5
                        : 13,
                fontWeight: sz === 'h1' || sz === 'h2' ? 700 : 500,
              }}
            >
              {SIZE_LABELS[sz]}
            </button>
          ))}
        </div>
      )}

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

/* -------------------- Live WYSIWYG Block Editor (BBCode <-> Safe DOM + Editable Tables) -------------------- */

type EditorBlock =
  | { id: string; type: 'text'; value: string }
  | { id: string; type: 'table'; rows: string[][] };

let editorBlockSeq = 0;
function nextBlockId(): string {
  editorBlockSeq += 1;
  return `rte-${Date.now()}-${editorBlockSeq}`;
}

function sanitizeCellValue(raw: string): string {
  return raw.replace(/\r?\n/g, ' ').replace(/\|/g, '∣');
}

function parseRichTextToBlocks(input: string): EditorBlock[] {
  const src = input ?? '';
  if (!src) {
    return [{ id: nextBlockId(), type: 'text', value: '' }];
  }

  const blocks: EditorBlock[] = [];
  const tableRegex = /\[table\]([\s\S]*?)\[\/table\]/gi;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = tableRegex.exec(src)) !== null) {
    const before = src.slice(cursor, match.index);
    const trimmedBefore = before.replace(/^\n+|\n+$/g, '');
    if (trimmedBefore || blocks.length === 0) {
      if (trimmedBefore) {
        blocks.push({ id: nextBlockId(), type: 'text', value: trimmedBefore });
      }
    }

    const body = (match[1] ?? '').trim();
    const parsedRows = body
      ? body
          .split('\n')
          .map((r) => r.trim())
          .filter(Boolean)
          .map((r) => r.split('|').map((c) => c.trim()))
      : [
          ['หัวข้อ 1', 'หัวข้อ 2'],
          ['', ''],
        ];
    const colCount = Math.max(
      1,
      parsedRows.reduce((max, r) => Math.max(max, r.length), 0)
    );
    const normalizedRows = parsedRows.map((r) => {
      const copy = r.slice(0, colCount);
      while (copy.length < colCount) copy.push('');
      return copy;
    });

    blocks.push({
      id: nextBlockId(),
      type: 'table',
      rows:
        normalizedRows.length > 0
          ? normalizedRows
          : [
              ['หัวข้อ 1', 'หัวข้อ 2'],
              ['', ''],
            ],
    });

    cursor = match.index + match[0].length;
  }

  const tail = src.slice(cursor).replace(/^\n+|\n+$/g, '');
  if (tail) {
    blocks.push({ id: nextBlockId(), type: 'text', value: tail });
  }

  if (blocks.length === 0) {
    return [{ id: nextBlockId(), type: 'text', value: '' }];
  }

  // Ensure there is always a trailing text block after a table so user can keep typing easily
  if (blocks[blocks.length - 1].type === 'table') {
    blocks.push({ id: nextBlockId(), type: 'text', value: '' });
  }

  return blocks;
}

function serializeBlocksToRichText(blocks: EditorBlock[]): string {
  const parts: string[] = [];
  for (const block of blocks) {
    if (block.type === 'text') {
      if (block.value) {
        parts.push(block.value);
      }
    } else {
      const rows = block.rows.map((row) =>
        row.map((cell) => sanitizeCellValue(cell.trim())).join(' | ')
      );
      if (rows.length > 0) {
        parts.push(`[table]\n${rows.join('\n')}\n[/table]`);
      }
    }
  }
  return parts.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

function appendInlineBBCodeNodes(
  parent: Node,
  input: string,
  mentionHandles?: Set<string>
): void {
  const tokenRegex =
    /\[(b|i|hl|serif|sans)\]([\s\S]*?)\[\/\1\]|\[size=(h1|h2|body|sm)\]([\s\S]*?)\[\/size\]|\[link=([^\]]+)\]([\s\S]*?)\[\/link\]/i;

  let remaining = input;
  while (remaining.length > 0) {
    const match = tokenRegex.exec(remaining);
    if (!match) {
      appendTextWithLineBreaks(parent, remaining, mentionHandles);
      break;
    }

    if (match.index > 0) {
      appendTextWithLineBreaks(
        parent,
        remaining.slice(0, match.index),
        mentionHandles
      );
    }

    const simpleTag = match[1]?.toLowerCase();
    const simpleInner = match[2] ?? '';
    const sizeTag = match[3]?.toLowerCase();
    const sizeInner = match[4] ?? '';
    const linkRaw = match[5];
    const linkInner = match[6] ?? '';

    if (simpleTag === 'b') {
      const el = document.createElement('strong');
      el.className = 'font-bold';
      appendInlineBBCodeNodes(el, simpleInner, mentionHandles);
      parent.appendChild(el);
    } else if (simpleTag === 'i') {
      const el = document.createElement('em');
      el.className = 'italic';
      appendInlineBBCodeNodes(el, simpleInner, mentionHandles);
      parent.appendChild(el);
    } else if (simpleTag === 'hl') {
      const el = document.createElement('mark');
      el.className = 'rounded-md bg-[#fef08a]/90 px-1 py-0.5 text-[#1f2937]';
      appendInlineBBCodeNodes(el, simpleInner, mentionHandles);
      parent.appendChild(el);
    } else if (simpleTag === 'serif') {
      const el = document.createElement('span');
      el.dataset.rtFont = 'serif';
      el.style.fontFamily = '"Google Sans", "Google Sans Display", "Noto Sans Thai", sans-serif';
      appendInlineBBCodeNodes(el, simpleInner, mentionHandles);
      parent.appendChild(el);
    } else if (simpleTag === 'sans') {
      const el = document.createElement('span');
      el.dataset.rtFont = 'sans';
      el.style.fontFamily = '"Noto Sans Thai", "Noto Sans", sans-serif';
      appendInlineBBCodeNodes(el, simpleInner, mentionHandles);
      parent.appendChild(el);
    } else if (sizeTag) {
      const el = document.createElement('span');
      el.dataset.rtSize = sizeTag;
      el.className = getSizeClass(sizeTag as SizeChoice);
      appendInlineBBCodeNodes(el, sizeInner, mentionHandles);
      parent.appendChild(el);
    } else if (linkRaw !== undefined) {
      const safeHref = sanitizeSafeUrl(linkRaw);
      if (safeHref) {
        const el = document.createElement('a');
        el.href = safeHref;
        el.dataset.rtLink = safeHref;
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
        el.className =
          'text-[var(--app-accent)] underline underline-offset-2 font-medium break-all';
        appendInlineBBCodeNodes(el, linkInner || safeHref, mentionHandles);
        parent.appendChild(el);
      } else {
        appendTextWithLineBreaks(parent, linkInner || linkRaw, mentionHandles);
      }
    }

    remaining = remaining.slice(match.index + match[0].length);
  }
}

function createMentionChipEl(handle: string): HTMLSpanElement {
  const span = document.createElement('span');
  span.dataset.rtMention = 'true';
  span.dataset.rtHandle = handle;
  span.contentEditable = 'false';
  span.className =
    'inline-block px-1.5 py-0 mx-0.5 rounded-full bg-[var(--app-accent-tint)] text-[var(--app-accent)] font-bold align-baseline leading-tight select-all';
  span.textContent = `@${handle}`;
  return span;
}

function appendTextWithLineBreaks(
  parent: Node,
  text: string,
  mentionHandles?: Set<string>
): void {
  const lines = text.split('\n');
  const mentionRe = /@([a-zA-Z0-9_.\u0E00-\u0E7F-]{1,40})/g;
  lines.forEach((line, idx) => {
    if (idx > 0) {
      parent.appendChild(document.createElement('br'));
    }
    if (!line) return;
    if (!mentionHandles || mentionHandles.size === 0 || !line.includes('@')) {
      parent.appendChild(document.createTextNode(line));
      return;
    }
    let lastIdx = 0;
    mentionRe.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = mentionRe.exec(line)) !== null) {
      const mStart = m.index;
      const raw = m[0];
      const handle = m[1];
      if (!mentionHandles.has(handle.toLowerCase())) continue;
      if (mStart > lastIdx) {
        parent.appendChild(document.createTextNode(line.slice(lastIdx, mStart)));
      }
      parent.appendChild(createMentionChipEl(handle));
      lastIdx = mStart + raw.length;
    }
    if (lastIdx < line.length) {
      parent.appendChild(document.createTextNode(line.slice(lastIdx)));
    }
  });
}

function getSizeClass(sz: SizeChoice): string {
  if (sz === 'h1') return 'text-[1.28em] font-bold leading-snug';
  if (sz === 'h2') return 'text-[1.12em] font-semibold leading-snug';
  if (sz === 'sm') return 'text-[0.86em] opacity-90';
  return 'text-[1em]';
}

function populateEditableFromBBCode(
  container: HTMLElement,
  bbcode: string,
  mentionHandles?: Set<string>
): void {
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }
  if (!bbcode) return;

  const blockRegex =
    /\[align=(left|center|right|justify)\]([\s\S]*?)\[\/align\]|\[indent\]([\s\S]*?)\[\/indent\]/gi;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(bbcode)) !== null) {
    if (match.index > cursor) {
      appendInlineBBCodeNodes(
        container,
        bbcode.slice(cursor, match.index),
        mentionHandles
      );
    }

    const alignDir = match[1]?.toLowerCase() as AlignChoice | undefined;
    const alignBody = match[2];
    const indentBody = match[3];

    if (alignDir && alignBody !== undefined) {
      const div = document.createElement('div');
      div.dataset.rtAlign = alignDir;
      div.style.textAlign = alignDir;
      appendInlineBBCodeNodes(div, alignBody, mentionHandles);
      container.appendChild(div);
    } else if (indentBody !== undefined) {
      const div = document.createElement('div');
      div.dataset.rtIndent = 'true';
      div.className = 'indent-8';
      appendInlineBBCodeNodes(div, indentBody, mentionHandles);
      container.appendChild(div);
    }

    cursor = match.index + match[0].length;
  }

  if (cursor < bbcode.length) {
    appendInlineBBCodeNodes(container, bbcode.slice(cursor), mentionHandles);
  }
}

function serializeChildNodesToBBCode(node: Node): string {
  let out = '';
  const children = Array.from(node.childNodes);
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];
    if (child.nodeType === Node.TEXT_NODE) {
      out += (child.textContent ?? '').replace(/\u200B/g, '');
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;

    const el = child as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'br') {
      // Skip trailing lone <br> inside a block div so empty div becomes a single newline
      const isOnlyTrailingBrInBlock =
        i === children.length - 1 &&
        children.length > 1 &&
        (node as HTMLElement).tagName &&
        ['DIV', 'P'].includes((node as HTMLElement).tagName);
      if (!isOnlyTrailingBrInBlock) {
        out += '\n';
      }
      continue;
    }

    let inner = serializeChildNodesToBBCode(el);

    if (tag === 'div' || tag === 'p') {
      const alignDir =
        (el.dataset.rtAlign as AlignChoice | undefined) ||
        (el.style.textAlign as AlignChoice | '');
      const hasIndent =
        el.dataset.rtIndent === 'true' || el.classList.contains('indent-8');

      if (out.length > 0 && !out.endsWith('\n')) {
        out += '\n';
      }

      const trimmedInner = inner.replace(/\n$/, '');
      if (hasIndent && trimmedInner) {
        inner = `[indent]${trimmedInner}[/indent]`;
      } else if (
        alignDir &&
        ['left', 'center', 'right', 'justify'].includes(alignDir) &&
        trimmedInner
      ) {
        inner = `[align=${alignDir}]${trimmedInner}[/align]`;
      }

      out += inner;
      if (i < children.length - 1 && !out.endsWith('\n')) {
        out += '\n';
      }
      continue;
    }

    if (tag === 'a') {
      const href = el.dataset.rtLink || el.getAttribute('href') || '';
      const safeHref = sanitizeSafeUrl(href);
      if (safeHref && inner) {
        out += `[link=${safeHref}]${inner}[/link]`;
      } else {
        out += inner;
      }
      continue;
    }

    if (tag === 'mark') {
      out += inner ? `[hl]${inner}[/hl]` : '';
      continue;
    }

    if (tag === 'strong' || tag === 'b') {
      out += inner ? `[b]${inner}[/b]` : '';
      continue;
    }

    if (tag === 'em' || tag === 'i') {
      out += inner ? `[i]${inner}[/i]` : '';
      continue;
    }

    if (tag === 'span') {
      if (el.dataset.rtMention === 'true') {
        out += el.dataset.rtHandle ? `@${el.dataset.rtHandle}` : inner;
        continue;
      }
      let wrapped = inner;
      const rtSize = el.dataset.rtSize as SizeChoice | undefined;
      const rtFont = el.dataset.rtFont as FontChoice | undefined;
      const fw = el.style.fontWeight;
      const isInlineBold =
        fw === 'bold' ||
        fw === 'bolder' ||
        (fw !== '' && !Number.isNaN(Number(fw)) && Number(fw) >= 600);
      const isInlineItalic = el.style.fontStyle === 'italic';

      if (wrapped) {
        if (isInlineItalic) wrapped = `[i]${wrapped}[/i]`;
        if (isInlineBold) wrapped = `[b]${wrapped}[/b]`;
        if (rtFont === 'serif' || rtFont === 'sans') {
          wrapped = `[${rtFont}]${wrapped}[/${rtFont}]`;
        }
        if (rtSize && ['h1', 'h2', 'body', 'sm'].includes(rtSize)) {
          wrapped = `[size=${rtSize}]${wrapped}[/size]`;
        }
      }
      out += wrapped;
      continue;
    }

    out += inner;
  }
  return out;
}

function serializeEditableToBBCode(container: HTMLElement): string {
  return serializeChildNodesToBBCode(container)
    .replace(/\[\/b\]\[b\]/g, '')
    .replace(/\[\/i\]\[i\]/g, '')
    .replace(/\[\/hl\]\[hl\]/g, '')
    .replace(/\[\/serif\]\[serif\]/g, '')
    .replace(/\[\/sans\]\[sans\]/g, '')
    .replace(/\[(b|i|hl|serif|sans)\]\[\/\1\]/g, '')
    .replace(/\n+$/g, '');
}

function getCaretPlainTextInfo(
  container: HTMLElement
): { text: string; cursorPos: number } | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!container.contains(range.startContainer)) return null;

  const fullText = container.textContent ?? '';
  const beforeRange = document.createRange();
  beforeRange.selectNodeContents(container);
  beforeRange.setEnd(range.startContainer, range.startOffset);
  const beforeText = beforeRange.toString();

  return {
    text: fullText,
    cursorPos: beforeText.length,
  };
}

function replacePlainTextRangeInEditable(
  container: HTMLElement,
  startChar: number,
  endChar: number,
  replacement: string,
  mentionHandle?: string
): void {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let pos = 0;
  let startNode: Node | null = null;
  let startOffset = 0;
  let endNode: Node | null = null;
  let endOffset = 0;

  let current = walker.nextNode();
  while (current) {
    const len = (current.textContent ?? '').length;
    if (!startNode && pos + len >= startChar) {
      startNode = current;
      startOffset = startChar - pos;
    }
    if (pos + len >= endChar) {
      endNode = current;
      endOffset = endChar - pos;
      break;
    }
    pos += len;
    current = walker.nextNode();
  }

  if (!startNode || !endNode) return;
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  range.deleteContents();

  let cursorNode: Node;
  if (mentionHandle) {
    const chip = createMentionChipEl(mentionHandle);
    const space = document.createTextNode(' ');
    range.insertNode(space);
    range.insertNode(chip);
    cursorNode = space;
  } else {
    const inserted = document.createTextNode(replacement);
    range.insertNode(inserted);
    cursorNode = inserted;
  }

  const afterRange = document.createRange();
  afterRange.setStartAfter(cursorNode);
  afterRange.collapse(true);
  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(afterRange);
  }
}

interface RichTextBlockEditableProps {
  blockId: string;
  initialValue: string;
  resetToken: number;
  placeholder?: string;
  minHeightClass?: string;
  autoFocus?: boolean;
  maxLength?: number;
  ariaLabel?: string;
  mentionHandles?: Set<string>;
  onRegisterEl: (blockId: string, el: HTMLDivElement | null) => void;
  onFocusBlock: (blockId: string) => void;
  onChangeValue: (blockId: string, nextBBCode: string) => void;
  onMentionState: (
    blockId: string,
    state: { text: string; cursorPos: number } | null
  ) => void;
}

function RichTextBlockEditable({
  blockId,
  initialValue,
  resetToken,
  placeholder,
  minHeightClass = 'min-h-[88px]',
  autoFocus = false,
  ariaLabel,
  mentionHandles,
  onRegisterEl,
  onFocusBlock,
  onChangeValue,
  onMentionState,
}: RichTextBlockEditableProps) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const [isEmpty, setIsEmpty] = useState(!initialValue);

  useEffect(() => {
    const el = elRef.current;
    onRegisterEl(blockId, el);
    return () => onRegisterEl(blockId, null);
  }, [blockId, onRegisterEl]);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    populateEditableFromBBCode(el, initialValue, mentionHandles);
    setIsEmpty(!(el.textContent ?? '').replace(/\u200B/g, '').trim() && !initialValue.trim());
    // Intentionally re-hydrate only when resetToken changes (not on self-emitted edits)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetToken]);

  useEffect(() => {
    if (!autoFocus) return;
    const el = elRef.current;
    if (!el) return;
    const t = window.setTimeout(() => {
      el.focus();
      onFocusBlock(blockId);
    }, 30);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);

  const emitChange = () => {
    const el = elRef.current;
    if (!el) return;
    const serialized = serializeEditableToBBCode(el);
    setIsEmpty(!serialized.trim());
    onChangeValue(blockId, serialized);
    onMentionState(blockId, getCaretPlainTextInfo(el));
  };

  return (
    <div className="relative">
      {isEmpty && placeholder && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 text-[15px] text-[#8492a2] select-none leading-relaxed"
        >
          {placeholder}
        </span>
      )}
      <div
        ref={elRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel || placeholder || 'ข้อความ'}
        onFocus={() => onFocusBlock(blockId)}
        onInput={emitChange}
        onKeyUp={() => {
          const el = elRef.current;
          if (!el) return;
          onMentionState(blockId, getCaretPlainTextInfo(el));
        }}
        onClick={() => {
          const el = elRef.current;
          if (!el) return;
          onFocusBlock(blockId);
          onMentionState(blockId, getCaretPlainTextInfo(el));
        }}
        onPaste={(e) => {
          e.preventDefault();
          const plain = e.clipboardData.getData('text/plain');
          if (!plain) return;
          document.execCommand('insertText', false, plain);
        }}
        className={`relative z-[1] w-full ${minHeightClass} text-[15px] leading-relaxed text-[#24292f] whitespace-pre-wrap break-words outline-none`}
        style={{ WebkitUserSelect: 'text', userSelect: 'text' }}
      />
    </div>
  );
}

interface ActiveFormatState {
  bold: boolean;
  italic: boolean;
  highlight: boolean;
  font: FontChoice | null;
  size: SizeChoice | null;
  align: AlignChoice | null;
  indent: boolean;
}

const EMPTY_FORMAT_STATE: ActiveFormatState = {
  bold: false,
  italic: false,
  highlight: false,
  font: null,
  size: null,
  align: null,
  indent: false,
};

function findAncestorIn(
  node: Node | null,
  root: HTMLElement,
  predicate: (el: HTMLElement) => boolean
): HTMLElement | null {
  let curr: Node | null = node;
  while (curr && curr !== root) {
    if (curr.nodeType === Node.ELEMENT_NODE && predicate(curr as HTMLElement)) {
      return curr as HTMLElement;
    }
    curr = curr.parentNode;
  }
  return null;
}

function unwrapElement(el: HTMLElement): void {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
}

function isBoldElement(el: HTMLElement): boolean {
  if (el.tagName === 'STRONG' || el.tagName === 'B') return true;
  if (el.tagName === 'SPAN') {
    const fw = el.style.fontWeight;
    return (
      fw === 'bold' ||
      fw === 'bolder' ||
      (fw !== '' && !Number.isNaN(Number(fw)) && Number(fw) >= 600)
    );
  }
  return false;
}

function isItalicElement(el: HTMLElement): boolean {
  if (el.tagName === 'EM' || el.tagName === 'I') return true;
  if (el.tagName === 'SPAN' && el.style.fontStyle === 'italic') return true;
  return false;
}

function unwrapMatchingDescendants(
  container: Node,
  predicate: (el: HTMLElement) => boolean
): void {
  const stack: HTMLElement[] = [];
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT);
  let node = walker.nextNode();
  while (node) {
    if (predicate(node as HTMLElement)) {
      stack.push(node as HTMLElement);
    }
    node = walker.nextNode();
  }
  // Unwrap from deepest to shallowest so parent references stay valid
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    unwrapElement(stack[i]);
  }
}

function inspectFormatState(root: HTMLElement, range: Range): ActiveFormatState {
  const start = range.startContainer;
  const bold = Boolean(findAncestorIn(start, root, isBoldElement));
  const italic = Boolean(findAncestorIn(start, root, isItalicElement));
  const highlight = Boolean(
    findAncestorIn(start, root, (el) => el.tagName === 'MARK')
  );
  const fontEl = findAncestorIn(start, root, (el) => Boolean(el.dataset.rtFont));
  const sizeEl = findAncestorIn(start, root, (el) => Boolean(el.dataset.rtSize));
  const alignEl = findAncestorIn(start, root, (el) => Boolean(el.dataset.rtAlign));
  const indentEl = findAncestorIn(
    start,
    root,
    (el) => el.dataset.rtIndent === 'true'
  );

  return {
    bold,
    italic,
    highlight,
    font: (fontEl?.dataset.rtFont as FontChoice) ?? null,
    size: (sizeEl?.dataset.rtSize as SizeChoice) ?? null,
    align: (alignEl?.dataset.rtAlign as AlignChoice) ?? null,
    indent: Boolean(indentEl),
  };
}

export interface RichTextEditorProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  minHeightClass?: string;
  autoFocus?: boolean;
  ariaLabel?: string;
  accounts?: BenchamaAccount[];
  excludeAccountId?: string;
  id?: string;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'พิมพ์ข้อความ...',
  minHeightClass = 'min-h-[104px]',
  autoFocus = false,
  ariaLabel,
  accounts,
  excludeAccountId,
  id,
}: RichTextEditorProps) {
  const [blocks, setBlocks] = useState<EditorBlock[]>(() =>
    parseRichTextToBlocks(value)
  );
  const [resetToken, setResetToken] = useState(0);
  const [activeBlockId, setActiveBlockId] = useState<string>(
    () => blocks[0]?.id ?? ''
  );
  const [formats, setFormats] = useState<ActiveFormatState>(EMPTY_FORMAT_STATE);
  const [showSizeMenu, setShowSizeMenu] = useState(false);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [mentionState, setMentionState] = useState<{
    blockId: string;
    text: string;
    cursorPos: number;
  } | null>(null);

  const mentionHandles = useMemo(() => {
    const set = new Set<string>();
    if (!accounts) return set;
    for (const acc of accounts) {
      if (acc.handle) set.add(acc.handle.toLowerCase());
    }
    return set;
  }, [accounts]);

  const editableRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const savedRangeRef = useRef<{ blockId: string; range: Range } | null>(null);
  const lastEmittedRef = useRef<string>(value);
  const blocksRef = useRef<EditorBlock[]>(blocks);
  blocksRef.current = blocks;

  // Sync external resets (e.g., modal cleared / switched editing item)
  useEffect(() => {
    if (value === lastEmittedRef.current) return;
    lastEmittedRef.current = value;
    const nextBlocks = parseRichTextToBlocks(value);
    setBlocks(nextBlocks);
    setActiveBlockId(nextBlocks.find((b) => b.type === 'text')?.id ?? nextBlocks[0]?.id ?? '');
    setResetToken((t) => t + 1);
    setFormats(EMPTY_FORMAT_STATE);
    setMentionState(null);
  }, [value]);

  const registerEditableEl = useCallback(
    (blockId: string, el: HTMLDivElement | null) => {
      if (el) {
        editableRefs.current.set(blockId, el);
      } else {
        editableRefs.current.delete(blockId);
      }
    },
    []
  );

  // Save selection range continuously so tapping toolbar buttons on mobile never loses selection
  useEffect(() => {
    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      for (const [bId, el] of editableRefs.current.entries()) {
        if (el.contains(range.commonAncestorContainer)) {
          savedRangeRef.current = { blockId: bId, range: range.cloneRange() };
          setActiveBlockId(bId);
          setFormats(inspectFormatState(el, range));
          return;
        }
      }
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () =>
      document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  const commitBlocks = useCallback(
    (nextBlocks: EditorBlock[]) => {
      blocksRef.current = nextBlocks;
      setBlocks(nextBlocks);
      const serialized = serializeBlocksToRichText(nextBlocks);
      lastEmittedRef.current = serialized;
      onChange(serialized);
    },
    [onChange]
  );

  const handleTextBlockChange = useCallback(
    (blockId: string, nextBBCode: string) => {
      const nextBlocks = blocksRef.current.map((b) =>
        b.id === blockId && b.type === 'text' ? { ...b, value: nextBBCode } : b
      );
      commitBlocks(nextBlocks);
    },
    [commitBlocks]
  );

  const getActiveEditableAndRange = (): {
    blockId: string;
    el: HTMLDivElement;
    range: Range;
  } | null => {
    const fallbackId =
      activeBlockId && editableRefs.current.has(activeBlockId)
        ? activeBlockId
        : blocksRef.current.find((b) => b.type === 'text')?.id ?? '';
    const saved = savedRangeRef.current;
    const targetBlockId =
      saved && editableRefs.current.has(saved.blockId) ? saved.blockId : fallbackId;
    const el = editableRefs.current.get(targetBlockId);
    if (!el) return null;

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const current = sel.getRangeAt(0);
      if (el.contains(current.commonAncestorContainer)) {
        return { blockId: targetBlockId, el, range: current };
      }
    }

    el.focus();
    if (saved && saved.blockId === targetBlockId) {
      try {
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(saved.range.cloneRange());
          if (sel.rangeCount > 0) {
            return { blockId: targetBlockId, el, range: sel.getRangeAt(0) };
          }
        }
      } catch {
        // fall through to end range
      }
    }

    const endRange = document.createRange();
    endRange.selectNodeContents(el);
    endRange.collapse(false);
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(endRange);
    }
    return { blockId: targetBlockId, el, range: endRange };
  };

  const syncAfterDomMutation = (blockId: string, el: HTMLDivElement) => {
    el.normalize();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const r = sel.getRangeAt(0);
      if (el.contains(r.commonAncestorContainer)) {
        savedRangeRef.current = { blockId, range: r.cloneRange() };
        setFormats(inspectFormatState(el, r));
      }
    }
    const serialized = serializeEditableToBBCode(el);
    handleTextBlockChange(blockId, serialized);
  };

  /**
   * Deterministic Range-based toggle for inline formatting (bold, italic, highlight, font, size).
   * - If the selection is inside a matching ancestor and is partial, cleanly splits the ancestor
   *   so only the selected slice is turned off.
   * - If the caret is collapsed inside a matching ancestor, moves caret just outside after a ZWSP
   *   so typing immediately switches format off (never gets stuck).
   * - If the caret is collapsed outside a matching ancestor, inserts a matching wrapper containing
   *   a ZWSP and places the caret inside so the next typed character has the format active.
   */
  const toggleInlineWrapper = (opts: {
    match: (el: HTMLElement) => boolean;
    create: () => HTMLElement;
    shouldReplaceExisting?: (el: HTMLElement) => boolean;
  }) => {
    setShowSizeMenu(false);
    const ctx = getActiveEditableAndRange();
    if (!ctx) return;
    const { blockId, el, range } = ctx;
    const sel = window.getSelection();

    const existing = findAncestorIn(range.startContainer, el, opts.match);
    const endAncestor = range.collapsed
      ? existing
      : findAncestorIn(range.endContainer, el, opts.match);
    const isFullyInsideSame = Boolean(existing && existing === endAncestor);

    // Handle collapsed caret
    if (range.collapsed) {
      if (existing) {
        const cleanText = (existing.textContent ?? '').replace(/\u200B/g, '');
        if (!cleanText) {
          // Empty wrapper: remove it and place caret cleanly where it was
          const zwsp = document.createTextNode('\u200B');
          existing.parentNode?.insertBefore(zwsp, existing);
          existing.remove();
          const nextR = document.createRange();
          nextR.setStart(zwsp, 1);
          nextR.collapse(true);
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(nextR);
          }
        } else {
          // Split at caret or exit after wrapper
          const afterRange = document.createRange();
          afterRange.selectNodeContents(existing);
          afterRange.setStart(range.startContainer, range.startOffset);
          const trailing = afterRange.extractContents();
          const hasTrailingText = Boolean(
            (trailing.textContent ?? '').replace(/\u200B/g, '')
          );
          const zwsp = document.createTextNode('\u200B');
          existing.after(zwsp);
          if (hasTrailingText) {
            const afterClone = existing.cloneNode(false) as HTMLElement;
            afterClone.appendChild(trailing);
            zwsp.after(afterClone);
          }
          if (!(existing.textContent ?? '').replace(/\u200B/g, '')) {
            existing.remove();
          }
          const nextR = document.createRange();
          nextR.setStart(zwsp, 1);
          nextR.collapse(true);
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(nextR);
          }
        }
        syncAfterDomMutation(blockId, el);
        return;
      }

      // If switching font/size inside another font/size wrapper with collapsed caret
      if (opts.shouldReplaceExisting) {
        const other = findAncestorIn(
          range.startContainer,
          el,
          opts.shouldReplaceExisting
        );
        if (other) {
          const replacement = opts.create();
          while (other.firstChild) replacement.appendChild(other.firstChild);
          other.parentNode?.replaceChild(replacement, other);
          const nextR = document.createRange();
          nextR.selectNodeContents(replacement);
          nextR.collapse(false);
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(nextR);
          }
          syncAfterDomMutation(blockId, el);
          return;
        }
      }

      // Insert fresh wrapper at caret with ZWSP so next typed characters get the format
      const wrapper = opts.create();
      const zwsp = document.createTextNode('\u200B');
      wrapper.appendChild(zwsp);
      range.insertNode(wrapper);
      const insideRange = document.createRange();
      insideRange.setStart(zwsp, 1);
      insideRange.collapse(true);
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(insideRange);
      }
      syncAfterDomMutation(blockId, el);
      return;
    }

    // Handle non-collapsed selection fully inside a single matching ancestor -> split & unwrap ONLY selection
    if (isFullyInsideSame && existing) {
      const beforeRange = document.createRange();
      beforeRange.selectNodeContents(existing);
      beforeRange.setEnd(range.startContainer, range.startOffset);
      const beforeFrag = beforeRange.cloneContents();

      const afterRange = document.createRange();
      afterRange.selectNodeContents(existing);
      afterRange.setStart(range.endContainer, range.endOffset);
      const afterFrag = afterRange.cloneContents();

      const middleFrag = range.extractContents();
      unwrapMatchingDescendants(middleFrag, opts.match);

      const parent = existing.parentNode;
      if (parent) {
        const frag = document.createDocumentFragment();
        const hasBefore = Boolean((beforeFrag.textContent ?? '').replace(/\u200B/g, ''));
        const hasAfter = Boolean((afterFrag.textContent ?? '').replace(/\u200B/g, ''));

        if (hasBefore) {
          const beforeWrap = existing.cloneNode(false) as HTMLElement;
          beforeWrap.appendChild(beforeFrag);
          frag.appendChild(beforeWrap);
        }

        const startMarker = document.createTextNode('');
        const endMarker = document.createTextNode('');
        frag.appendChild(startMarker);
        frag.appendChild(middleFrag);
        frag.appendChild(endMarker);

        if (hasAfter) {
          const afterWrap = existing.cloneNode(false) as HTMLElement;
          afterWrap.appendChild(afterFrag);
          frag.appendChild(afterWrap);
        }

        parent.replaceChild(frag, existing);

        const nextR = document.createRange();
        nextR.setStartAfter(startMarker);
        nextR.setEndBefore(endMarker);
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(nextR);
        }
        startMarker.remove();
        endMarker.remove();
      }
      syncAfterDomMutation(blockId, el);
      return;
    }

    // Handle non-collapsed selection: strip matching descendants inside selection, then wrap cleanly
    const extracted = range.extractContents();
    if (opts.shouldReplaceExisting) {
      unwrapMatchingDescendants(extracted, opts.shouldReplaceExisting);
    }
    unwrapMatchingDescendants(extracted, opts.match);

    const wrapper = opts.create();
    wrapper.appendChild(extracted);
    range.insertNode(wrapper);

    const selectRange = document.createRange();
    selectRange.selectNodeContents(wrapper);
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(selectRange);
    }
    syncAfterDomMutation(blockId, el);
  };

  const applyBold = () => {
    toggleInlineWrapper({
      match: isBoldElement,
      create: () => {
        const el = document.createElement('strong');
        el.className = 'font-bold';
        return el;
      },
    });
  };

  const applyItalic = () => {
    toggleInlineWrapper({
      match: isItalicElement,
      create: () => {
        const el = document.createElement('em');
        el.className = 'italic';
        return el;
      },
    });
  };

  const applyHighlight = () => {
    toggleInlineWrapper({
      match: (node) => node.tagName === 'MARK',
      create: () => {
        const el = document.createElement('mark');
        el.className = 'rounded-md bg-[#fef08a]/90 px-1 py-0.5 text-[#1f2937]';
        return el;
      },
    });
  };

  const applyFont = (choice: FontChoice) => {
    toggleInlineWrapper({
      match: (node) => node.dataset.rtFont === choice,
      shouldReplaceExisting: (node) => Boolean(node.dataset.rtFont),
      create: () => {
        const span = document.createElement('span');
        span.dataset.rtFont = choice;
        span.style.fontFamily =
          choice === 'serif'
            ? '"Google Sans", "Google Sans Display", "Noto Sans Thai", sans-serif'
            : '"Noto Sans Thai", "Noto Sans", sans-serif';
        return span;
      },
    });
  };

  const applySize = (choice: SizeChoice) => {
    setShowSizeMenu(false);
    if (choice === 'body') {
      const ctx = getActiveEditableAndRange();
      if (!ctx) return;
      const { blockId, el, range } = ctx;
      const existing = findAncestorIn(
        range.startContainer,
        el,
        (node) => Boolean(node.dataset.rtSize)
      );
      if (existing) {
        toggleInlineWrapper({
          match: (node) => Boolean(node.dataset.rtSize),
          create: () => document.createElement('span'),
        });
      } else if (!range.collapsed) {
        const extracted = range.extractContents();
        unwrapMatchingDescendants(extracted, (node) => Boolean(node.dataset.rtSize));
        range.insertNode(extracted);
        syncAfterDomMutation(blockId, el);
      }
      return;
    }

    toggleInlineWrapper({
      match: (node) => node.dataset.rtSize === choice,
      shouldReplaceExisting: (node) => Boolean(node.dataset.rtSize),
      create: () => {
        const span = document.createElement('span');
        span.dataset.rtSize = choice;
        span.className = getSizeClass(choice);
        return span;
      },
    });
  };

  const applyAlign = (choice: AlignChoice) => {
    setShowSizeMenu(false);
    const ctx = getActiveEditableAndRange();
    if (!ctx) return;
    const { blockId, el, range } = ctx;

    const existing = findAncestorIn(
      range.startContainer,
      el,
      (node) => Boolean(node.dataset.rtAlign)
    );
    if (existing) {
      if (existing.dataset.rtAlign === choice) {
        unwrapElement(existing);
      } else {
        existing.dataset.rtAlign = choice;
        existing.style.textAlign = choice;
      }
      syncAfterDomMutation(blockId, el);
      return;
    }

    const div = document.createElement('div');
    div.dataset.rtAlign = choice;
    div.style.textAlign = choice;

    if (!range.collapsed) {
      div.appendChild(range.extractContents());
      range.insertNode(div);
    } else if (el.childNodes.length > 0 && el.textContent?.trim()) {
      while (el.firstChild) {
        div.appendChild(el.firstChild);
      }
      el.appendChild(div);
    } else {
      const textNode = document.createTextNode('ข้อความ');
      div.appendChild(textNode);
      el.appendChild(div);
    }

    const sel = window.getSelection();
    const after = document.createRange();
    after.selectNodeContents(div);
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(after);
    }
    syncAfterDomMutation(blockId, el);
  };

  const applyIndent = () => {
    setShowSizeMenu(false);
    const ctx = getActiveEditableAndRange();
    if (!ctx) return;
    const { blockId, el, range } = ctx;

    const existing = findAncestorIn(
      range.startContainer,
      el,
      (node) => node.dataset.rtIndent === 'true'
    );
    if (existing) {
      unwrapElement(existing);
      syncAfterDomMutation(blockId, el);
      return;
    }

    const div = document.createElement('div');
    div.dataset.rtIndent = 'true';
    div.className = 'indent-8';

    if (!range.collapsed) {
      div.appendChild(range.extractContents());
      range.insertNode(div);
    } else if (el.childNodes.length > 0 && el.textContent?.trim()) {
      while (el.firstChild) {
        div.appendChild(el.firstChild);
      }
      el.appendChild(div);
    } else {
      const textNode = document.createTextNode('ย่อหน้าข้อความ');
      div.appendChild(textNode);
      el.appendChild(div);
    }

    const sel = window.getSelection();
    const after = document.createRange();
    after.selectNodeContents(div);
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(after);
    }
    syncAfterDomMutation(blockId, el);
  };

  const handleInsertLink = () => {
    const safeUrl = sanitizeSafeUrl(linkUrl);
    if (!safeUrl) {
      setLinkError('กรุณากรอกลิงก์ที่ขึ้นต้นด้วย https:// หรือ http://');
      return;
    }
    const ctx = getActiveEditableAndRange();
    if (!ctx) return;
    const { blockId, el, range } = ctx;

    const a = document.createElement('a');
    a.href = safeUrl;
    a.dataset.rtLink = safeUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.className =
      'text-[var(--app-accent)] underline underline-offset-2 font-medium break-all';
    const text =
      linkLabel.trim() || (!range.collapsed ? range.toString() : safeUrl);
    a.appendChild(document.createTextNode(text));

    if (!range.collapsed) {
      range.deleteContents();
    }
    range.insertNode(a);
    const space = document.createTextNode(' ');
    a.after(space);

    const sel = window.getSelection();
    const after = document.createRange();
    after.setStartAfter(space);
    after.collapse(true);
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(after);
    }

    syncAfterDomMutation(blockId, el);
    setLinkUrl('');
    setLinkLabel('');
    setLinkError(null);
    setShowLinkForm(false);
  };

  // Immediately insert a real interactive 2x2 table block right after active block
  const handleInsertTableNow = () => {
    setShowSizeMenu(false);
    setShowLinkForm(false);

    const newTable: EditorBlock = {
      id: nextBlockId(),
      type: 'table',
      rows: [
        ['หัวข้อ 1', 'หัวข้อ 2'],
        ['', ''],
      ],
    };

    const currentIdx = blocksRef.current.findIndex((b) => b.id === activeBlockId);
    const insertAt = currentIdx >= 0 ? currentIdx + 1 : blocksRef.current.length;
    const next = [...blocksRef.current];
    next.splice(insertAt, 0, newTable);

    // Ensure there's an editable text block below the last table
    if (next[next.length - 1].type === 'table') {
      next.push({ id: nextBlockId(), type: 'text', value: '' });
    }
    commitBlocks(next);
  };

  const updateTableCell = (
    tableId: string,
    rowIdx: number,
    colIdx: number,
    nextVal: string
  ) => {
    const next = blocksRef.current.map((b) => {
      if (b.id !== tableId || b.type !== 'table') return b;
      const rows = b.rows.map((r, rI) =>
        rI === rowIdx ? r.map((c, cI) => (cI === colIdx ? nextVal : c)) : r
      );
      return { ...b, rows };
    });
    commitBlocks(next);
  };

  const addTableRow = (tableId: string) => {
    const next = blocksRef.current.map((b) => {
      if (b.id !== tableId || b.type !== 'table') return b;
      const cols = b.rows[0]?.length ?? 2;
      if (b.rows.length >= 12) return b;
      return { ...b, rows: [...b.rows, Array.from({ length: cols }, () => '')] };
    });
    commitBlocks(next);
  };

  const removeTableRow = (tableId: string) => {
    const next = blocksRef.current.map((b) => {
      if (b.id !== tableId || b.type !== 'table') return b;
      if (b.rows.length <= 1) return b;
      return { ...b, rows: b.rows.slice(0, -1) };
    });
    commitBlocks(next);
  };

  const addTableCol = (tableId: string) => {
    const next = blocksRef.current.map((b) => {
      if (b.id !== tableId || b.type !== 'table') return b;
      const cols = b.rows[0]?.length ?? 2;
      if (cols >= 6) return b;
      const rows = b.rows.map((r, rIdx) => [
        ...r,
        rIdx === 0 ? `หัวข้อ ${cols + 1}` : '',
      ]);
      return { ...b, rows };
    });
    commitBlocks(next);
  };

  const removeTableCol = (tableId: string) => {
    const next = blocksRef.current.map((b) => {
      if (b.id !== tableId || b.type !== 'table') return b;
      const cols = b.rows[0]?.length ?? 1;
      if (cols <= 1) return b;
      return { ...b, rows: b.rows.map((r) => r.slice(0, -1)) };
    });
    commitBlocks(next);
  };

  const removeTableBlock = (tableId: string) => {
    const filtered = blocksRef.current.filter((b) => b.id !== tableId);
    // Merge adjacent text blocks cleanly if possible
    const merged: EditorBlock[] = [];
    for (const blk of filtered) {
      const prev = merged[merged.length - 1];
      if (prev && prev.type === 'text' && blk.type === 'text') {
        const joined = [prev.value, blk.value].filter(Boolean).join('\n');
        merged[merged.length - 1] = { ...prev, value: joined };
      } else {
        merged.push(blk);
      }
    }
    if (merged.length === 0) {
      merged.push({ id: nextBlockId(), type: 'text', value: '' });
    }
    commitBlocks(merged);
    setResetToken((t) => t + 1);
  };

  const mentionBlock = mentionState
    ? blocks.find((b) => b.id === mentionState.blockId && b.type === 'text') ?? null
    : null;

  const activeFont: FontChoice = formats.font ?? 'sans';

  const toolBtnBase =
    'h-[40px] min-w-[42px] px-2.5 rounded-full flex items-center justify-center gap-1.5 font-semibold transition-all active:scale-95 cursor-pointer shrink-0 select-none';
  const toolBtnCls = (active: boolean) =>
    `${toolBtnBase} ${
      active
        ? 'bg-[var(--app-accent)] text-white shadow-[0_3px_10px_var(--app-accent-shadow)]'
        : 'bg-white/90 text-[#334155] hover:bg-white hover:text-[var(--app-accent)] shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
    }`;

  const firstTextBlockId = useMemo(
    () => blocks.find((b) => b.type === 'text')?.id ?? null,
    [blocks]
  );

  return (
    <div id={id} className="space-y-2.5">
      {/* Single-row horizontal scrollable formatting toolbar */}
      <div className="flex flex-nowrap overflow-x-auto benchama-no-scrollbar items-center gap-1.5 rounded-[22px] bg-[#edf2f7] border border-[#dde5ee] p-1.5">
        <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={applyBold}
            title="ตัวหนา"
            aria-label="ตัวหนา"
            aria-pressed={formats.bold}
            className={toolBtnCls(formats.bold)}
          >
            <Bold className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={applyItalic}
            title="ตัวเอียง"
            aria-label="ตัวเอียง"
            aria-pressed={formats.italic}
            className={toolBtnCls(formats.italic)}
          >
            <Italic className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={applyHighlight}
            title="ไฮไลต์"
            aria-label="ไฮไลต์"
            aria-pressed={formats.highlight}
            className={toolBtnCls(formats.highlight)}
          >
            <Highlighter className="w-[18px] h-[18px]" />
          </button>

          {/* Font family toggle */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyFont(activeFont === 'sans' ? 'serif' : 'sans')}
            title="สลับฟอนต์ มีหัว / ไม่มีหัว"
            aria-label="เปลี่ยนฟอนต์"
            aria-pressed={formats.font === 'serif'}
            className={`${toolBtnCls(formats.font === 'serif')} px-3 text-[12.5px]`}
            style={{
              fontFamily:
                activeFont === 'serif'
                  ? '"Google Sans", "Google Sans Display", "Noto Sans Thai", sans-serif'
                  : '"Noto Sans Thai", "Noto Sans", sans-serif',
            }}
          >
            {FONT_LABELS[activeFont]}
          </button>

          {/* Font size selector */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setShowSizeMenu((v) => !v);
              setShowLinkForm(false);
            }}
            title="ขนาดตัวอักษร"
            aria-label="ขนาดตัวอักษร"
            aria-expanded={showSizeMenu}
            className={`${toolBtnCls(Boolean(formats.size && formats.size !== 'body') || showSizeMenu)} px-3 text-[12.5px]`}
          >
            <Type className="w-[17px] h-[17px]" />
            <span>{formats.size ? SIZE_LABELS[formats.size] : 'ขนาด'}</span>
          </button>
        </div>

        <span className="w-px h-6 bg-[#d2dce7] mx-0.5 shrink-0" />
        <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyAlign('left')}
            title="ชิดซ้าย"
            aria-label="ชิดซ้าย"
            aria-pressed={formats.align === 'left'}
            className={toolBtnCls(formats.align === 'left')}
          >
            <AlignLeft className="w-[17px] h-[17px]" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyAlign('center')}
            title="จัดกลาง"
            aria-label="จัดกลาง"
            aria-pressed={formats.align === 'center'}
            className={toolBtnCls(formats.align === 'center')}
          >
            <AlignCenter className="w-[17px] h-[17px]" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyAlign('right')}
            title="ชิดขวา"
            aria-label="ชิดขวา"
            aria-pressed={formats.align === 'right'}
            className={toolBtnCls(formats.align === 'right')}
          >
            <AlignRight className="w-[17px] h-[17px]" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyAlign('justify')}
            title="จัดเต็มแนว"
            aria-label="จัดเต็มแนว"
            aria-pressed={formats.align === 'justify'}
            className={toolBtnCls(formats.align === 'justify')}
          >
            <AlignJustify className="w-[17px] h-[17px]" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={applyIndent}
            title="ย่อหน้า"
            aria-label="ย่อหน้า"
            aria-pressed={formats.indent}
            className={toolBtnCls(formats.indent)}
          >
            <IndentIncrease className="w-[17px] h-[17px]" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setShowLinkForm((v) => !v);
              setShowSizeMenu(false);
              setLinkError(null);
            }}
            title="แทรกลิงก์"
            aria-label="แทรกลิงก์"
            aria-pressed={showLinkForm}
            className={`${toolBtnCls(showLinkForm)} px-3 text-[12.5px]`}
          >
            <Link2 className="w-[17px] h-[17px]" />
            <span>ลิงก์</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleInsertTableNow}
            title="สร้างตารางทันที"
            aria-label="สร้างตาราง"
            className={`${toolBtnCls(false)} px-3 text-[12.5px]`}
          >
            <Table2 className="w-[17px] h-[17px]" />
            <span>ตาราง</span>
          </button>
        </div>
      </div>

      {/* Inline Font Size Picker (outside overflow-x-auto so never clipped) */}
      {showSizeMenu && (
        <div className="animate-benchama-card rounded-[22px] bg-white border border-[#dce6f2] shadow-[0_8px_24px_rgba(15,23,42,0.08)] p-2 flex flex-wrap items-center gap-1.5">
          {(['h1', 'h2', 'body', 'sm'] as SizeChoice[]).map((sz) => (
            <button
              key={sz}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applySize(sz)}
              className={`px-3.5 py-2 rounded-full cursor-pointer transition-all active:scale-95 ${
                formats.size === sz
                  ? 'bg-[var(--app-accent)] text-white shadow-[0_3px_10px_var(--app-accent-shadow)]'
                  : 'bg-[#f4f7fb] text-[#24292f] hover:bg-[#eff5ff] hover:text-[var(--app-accent)]'
              }`}
              style={{
                fontSize:
                  sz === 'h1'
                    ? 15.5
                    : sz === 'h2'
                      ? 14
                      : sz === 'sm'
                        ? 12
                        : 13.5,
                fontWeight: sz === 'h1' || sz === 'h2' ? 700 : 500,
              }}
            >
              {SIZE_LABELS[sz]}
            </button>
          ))}
        </div>
      )}

      {/* Inline Link Form */}
      {showLinkForm && (
        <div className="animate-benchama-card rounded-[22px] bg-[#f8fbff] border border-[#d6e6ff] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-[#1e3a5f]">แทรกลิงก์</span>
            <button
              type="button"
              onClick={() => setShowLinkForm(false)}
              aria-label="ปิดหน้าต่างลิงก์"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#6d7e91] hover:bg-white cursor-pointer"
            >
              <X className="w-4 h-4" />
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
            className="w-full h-[42px] rounded-full bg-white border border-[#dce6f2] px-4 text-[14px] outline-none focus:border-[var(--app-accent)]"
          />
          <input
            type="text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            placeholder="ข้อความที่แสดง (ไม่บังคับ)"
            className="w-full h-[42px] rounded-full bg-white border border-[#dce6f2] px-4 text-[14px] outline-none focus:border-[var(--app-accent)]"
          />
          {linkError && <p className="text-[12.5px] text-[#b42318]">{linkError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowLinkForm(false)}
              className="h-[40px] px-4 rounded-full text-[13px] font-medium text-[#5d6e82] hover:bg-white cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={handleInsertLink}
              className="h-[40px] px-5 rounded-full bg-[var(--app-accent)] text-white text-[13px] font-semibold hover:bg-[var(--app-accent-hover)] cursor-pointer"
            >
              แทรกลิงก์
            </button>
          </div>
        </div>
      )}

      {/* Unified Live Editor Surface (Rich Text + Interactive Tables) */}
      <div className="w-full rounded-[22px] bg-[#f4f7fb] border border-[#dce5ef] focus-within:bg-white focus-within:border-[var(--app-accent-soft)] focus-within:ring-[2.5px] focus-within:ring-[var(--app-accent-ring)] px-4 py-3.5 space-y-3 transition-colors">
        {blocks.map((block) => {
          if (block.type === 'text') {
            const isFirst = block.id === firstTextBlockId;
            return (
              <RichTextBlockEditable
                key={block.id}
                blockId={block.id}
                initialValue={block.value}
                resetToken={resetToken}
                placeholder={isFirst ? placeholder : 'พิมพ์ข้อความต่อด้านล่าง...'}
                minHeightClass={isFirst ? minHeightClass : 'min-h-[38px]'}
                autoFocus={autoFocus && isFirst}
                ariaLabel={ariaLabel}
                mentionHandles={mentionHandles}
                onRegisterEl={registerEditableEl}
                onFocusBlock={setActiveBlockId}
                onChangeValue={handleTextBlockChange}
                onMentionState={(bId, st) => {
                  if (st) {
                    setMentionState({ blockId: bId, ...st });
                  } else {
                    setMentionState((prev) => (prev?.blockId === bId ? null : prev));
                  }
                }}
              />
            );
          }

          const colCount = block.rows[0]?.length ?? 1;
          return (
            <div
              key={block.id}
              className="rounded-2xl border border-[#cfdceb] bg-white overflow-hidden shadow-[0_2px_8px_rgba(15,23,42,0.04)]"
            >
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13.5px]">
                  <tbody>
                    {block.rows.map((row, rIdx) => (
                      <tr
                        key={`${block.id}-r-${rIdx}`}
                        className={
                          rIdx === 0
                            ? 'bg-[#eff5ff] font-semibold text-[#1e3a5f]'
                            : 'border-t border-[#e7eef6] text-[#24292f]'
                        }
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={`${block.id}-c-${rIdx}-${cIdx}`}
                            className="border-r last:border-r-0 border-[#e2ebf5] p-0 align-top min-w-[92px]"
                          >
                            <input
                              type="text"
                              value={cell}
                              onChange={(e) =>
                                updateTableCell(block.id, rIdx, cIdx, e.target.value)
                              }
                              placeholder={rIdx === 0 ? `หัวข้อ ${cIdx + 1}` : 'กรอกข้อมูล'}
                              aria-label={
                                rIdx === 0
                                  ? `หัวตารางคอลัมน์ ${cIdx + 1}`
                                  : `แถว ${rIdx} คอลัมน์ ${cIdx + 1}`
                              }
                              className={`w-full h-[40px] px-3 bg-transparent outline-none focus:bg-[#f0f7ff] transition-colors ${
                                rIdx === 0
                                  ? 'font-semibold text-[#1e3a5f] placeholder:text-[#7c94b4]'
                                  : 'font-normal text-[#24292f] placeholder:text-[#9aa8b8]'
                              }`}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Easy-to-tap table controls */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-2 bg-[#f8fafc] border-t border-[#e6edf5]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => addTableRow(block.id)}
                    className="h-[34px] px-3 rounded-full bg-white hover:bg-[#eff5ff] border border-[#dbe5f0] text-[12px] font-semibold text-[#1e3a5f] inline-flex items-center gap-1 active:scale-95 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>แถว</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeTableRow(block.id)}
                    disabled={block.rows.length <= 1}
                    title="ลบแถวสุดท้าย"
                    aria-label="ลบแถว"
                    className="h-[34px] w-[34px] rounded-full bg-white hover:bg-[#fff1f2] border border-[#dbe5f0] disabled:opacity-40 text-[#4b5b6c] hover:text-[#b42318] inline-flex items-center justify-center active:scale-95 transition cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>

                  <span className="w-px h-4 bg-[#d6e0ec] mx-0.5" />

                  <button
                    type="button"
                    onClick={() => addTableCol(block.id)}
                    disabled={colCount >= 6}
                    className="h-[34px] px-3 rounded-full bg-white hover:bg-[#eff5ff] border border-[#dbe5f0] disabled:opacity-40 text-[12px] font-semibold text-[#1e3a5f] inline-flex items-center gap-1 active:scale-95 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>คอลัมน์</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeTableCol(block.id)}
                    disabled={colCount <= 1}
                    title="ลบคอลัมน์สุดท้าย"
                    aria-label="ลบคอลัมน์"
                    className="h-[34px] w-[34px] rounded-full bg-white hover:bg-[#fff1f2] border border-[#dbe5f0] disabled:opacity-40 text-[#4b5b6c] hover:text-[#b42318] inline-flex items-center justify-center active:scale-95 transition cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => removeTableBlock(block.id)}
                  title="ลบตาราง"
                  aria-label="ลบตาราง"
                  className="h-[34px] px-3 rounded-full bg-white hover:bg-[#fff1f2] border border-[#f2d6d9] text-[12px] font-semibold text-[#b42318] inline-flex items-center gap-1 active:scale-95 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ลบ</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live @Mention suggestions inside active text block */}
      {accounts && mentionState && mentionBlock && (
        <MentionSuggestions
          text={mentionState.text}
          cursorPos={mentionState.cursorPos}
          accounts={accounts}
          excludeAccountId={excludeAccountId}
          onSelect={(_, __) => {
            // Re-run match directly on the active editable DOM
            const el = editableRefs.current.get(mentionState.blockId);
            if (!el) return;
            const match = getActiveMention(
              mentionState.text,
              mentionState.cursorPos
            );
            if (!match) return;
            // Find which account matched using applyMentionSelection diff
            const chosenHandle = extractChosenHandle(
              mentionState.text,
              match,
              _,
              __
            );
            if (!chosenHandle) return;
            replacePlainTextRangeInEditable(
              el,
              match.startIndex,
              match.endIndex,
              `@${chosenHandle} `,
              chosenHandle
            );
            setMentionState(null);
            syncAfterDomMutation(mentionState.blockId, el);
          }}
        />
      )}
    </div>
  );
}

function extractChosenHandle(
  text: string,
  match: { startIndex: number; endIndex: number },
  nextText: string,
  nextCursor: number
): string | null {
  const inserted = nextText.slice(match.startIndex, nextCursor);
  const m = inserted.match(/^@([^\s]+)\s$/);
  if (m) return m[1];
  // fallback
  const dummy = applyMentionSelection(text, { ...match, query: '' }, '');
  if (!dummy) return null;
  return null;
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
          style={{ fontFamily: '"Google Sans", "Google Sans Display", "Noto Sans Thai", sans-serif' }}
        >
          {renderInlineRichText(simpleInner, `${keyPrefix}-sfi-${idx}`, accountsMap)}
        </span>
      );
    } else if (simpleTag === 'sans') {
      m.node = (
        <span
          key={`${keyPrefix}-sn-${idx}`}
          style={{ fontFamily: '"Noto Sans Thai", "Noto Sans", sans-serif' }}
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

interface TruncatableRichTextProps {
  text: string;
  accountsMap?: Map<string, BenchamaAccount>;
  className?: string;
  onSeeMore: () => void;
  seeMoreLabel?: string;
}

export function TruncatableRichText({
  text,
  accountsMap,
  className = '',
  onSeeMore,
  seeMoreLabel = 'ดูเพิ่มเติม',
}: TruncatableRichTextProps) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const measure = () => {
      // Allow 2px tolerance for subpixel line-height rounding
      setIsOverflowing(el.scrollHeight > el.clientHeight + 2);
    };

    measure();
    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [text]);

  if (!text) return null;

  return (
    <div className={className}>
      <div
        ref={contentRef}
        className="line-clamp-3 overflow-hidden break-words"
      >
        <RichTextContent text={text} accountsMap={accountsMap} />
      </div>
      {isOverflowing && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSeeMore();
          }}
          className="mt-1 inline-flex items-center text-[13.5px] font-semibold text-[var(--app-accent)] hover:underline underline-offset-2 cursor-pointer"
        >
          ...{seeMoreLabel}
        </button>
      )}
    </div>
  );
}

