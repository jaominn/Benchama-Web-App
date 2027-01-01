export type AppThemeId =
  | 'sky'
  | 'white'
  | 'mint'
  | 'lavender'
  | 'peach'
  | 'butter'
  | 'benchamagold'
  | 'royal'
  | 'benchamaroyal'
  | 'obsidian'
  | 'nebula';
export type AppBgTextureId =
  | 'none'
  | 'grid'
  | 'aurora'
  | 'bubbles'
  | 'waves'
  | 'diagonal';
export type AppLanguage = 'th' | 'en';
export type CardFoilId =
  | 'aurora'
  | 'ocean'
  | 'sakura'
  | 'gold'
  | 'emerald'
  | 'lavender'
  | 'sunset'
  | 'silver'
  | 'teal'
  | 'coral'
  | 'hologram'
  | 'velvet'
  | 'prism'
  | 'benchamabluegold';

export type CardTextureId =
  | 'dots'
  | 'smooth'
  | 'grid'
  | 'waves'
  | 'hologram';
export type CardStyleId = 'classic' | 'ticket' | 'receipt' | 'minimal' | 'frame';

export interface ThemePreferences {
  appTheme: AppThemeId;
  appBgTexture: AppBgTextureId;
  appLanguage: AppLanguage;
  cardFoil: CardFoilId;
  cardTexture: CardTextureId;
  cardStyle: CardStyleId;
}

export const APP_THEMES: Array<{
  id: AppThemeId;
  label: string;
  swatch: string;
  topColor: string;
  swatchCss?: string;
  accent: string;
  badgeOnly?: boolean;
}> = [
  { id: 'sky', label: 'ฟ้าใส', swatch: '#74bcff', topColor: '#62b3ff', accent: '#1477ff' },
  {
    id: 'white',
    label: 'ขาวล้วน',
    swatch: '#ffffff',
    topColor: '#f2f4f7',
    swatchCss: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 60%, #e2e8f0 100%)',
    accent: '#1477ff',
  },
  { id: 'mint', label: 'มิ้นต์', swatch: '#79dfb9', topColor: '#79dfb9', accent: '#0d966e' },
  { id: 'lavender', label: 'ลาเวนเดอร์', swatch: '#b7a9ff', topColor: '#b1a1ff', accent: '#6d4aff' },
  { id: 'peach', label: 'ชมพูพีช', swatch: '#ffaec6', topColor: '#ffa6c0', accent: '#de4c7d' },
  { id: 'butter', label: 'ทองละมุน', swatch: '#ffd978', topColor: '#ffd46b', accent: '#c98100' },
  {
    id: 'benchamagold',
    label: 'เบญจมฯ โกลด์',
    swatch: '#e0a926',
    topColor: '#e5b130',
    swatchCss: 'linear-gradient(135deg, #b45309 0%, #eab308 50%, #fef08a 100%)',
    accent: '#a16207',
  },
  { id: 'royal', label: 'เบญจมฯ บลู', swatch: '#3b82f6', topColor: '#3b82f6', accent: '#1d4ed8' },
  {
    id: 'benchamaroyal',
    label: 'เบญจมฯ รอยัล',
    swatch: '#4f46e5',
    topColor: '#4f63e7',
    swatchCss: 'linear-gradient(135deg, #1e1b4b 0%, #4338ca 42%, #818cf8 74%, #fde68a 100%)',
    accent: '#312e81',
  },
  { id: 'obsidian', label: 'ออบซิเดียน', swatch: '#334155', topColor: '#1e293b', accent: '#0f172a' },
  { id: 'nebula', label: 'เนบิวลาโกลด์', swatch: '#f59e0b', topColor: '#f59e0b', accent: '#b45309' },
];

export const APP_BG_TEXTURES: Array<{
  id: AppBgTextureId;
  labelTh: string;
  labelEn: string;
  descTh: string;
  descEn: string;
}> = [
  {
    id: 'grid',
    labelTh: 'ลายตาราง',
    labelEn: 'Grid',
    descTh: 'เส้นตารางจางๆ เลื่อนเบาๆ',
    descEn: 'Subtle drifting lines',
  },
  {
    id: 'none',
    labelTh: 'พื้นเรียบ',
    labelEn: 'Clean',
    descTh: 'สีไล่เฉดแบบดั้งเดิม',
    descEn: 'Default soft gradient',
  },
  {
    id: 'aurora',
    labelTh: 'คลื่นแสงออโรร่า',
    labelEn: 'Aurora Drift',
    descTh: 'แสงฟุ้งนุ่มลอยช้าๆ',
    descEn: 'Soft glowing waves',
  },
  {
    id: 'bubbles',
    labelTh: 'ละอองดาว',
    labelEn: 'Floating Dots',
    descTh: 'จุดประกายลอยไปมา',
    descEn: 'Gentle floating orbs',
  },
  {
    id: 'waves',
    labelTh: 'คลื่นสายลม',
    labelEn: 'Silk Waves',
    descTh: 'คลื่นเส้นโค้งนุ่มลอยช้าๆ',
    descEn: 'Soft layered curved waves',
  },
  {
    id: 'diagonal',
    labelTh: 'เส้นเฉียง',
    labelEn: 'Diagonal Lines',
    descTh: 'ลายเส้นทแยงบางเรียบหรู',
    descEn: 'Minimal drifting pinstripes',
  },
];

export const APP_LANGUAGES: Array<{
  id: AppLanguage;
  label: string;
  sublabel: string;
}> = [
  { id: 'th', label: 'ภาษาไทย', sublabel: 'Thai' },
  { id: 'en', label: 'English', sublabel: 'อังกฤษ' },
];

export const CARD_FOILS: Array<{
  id: CardFoilId;
  label: string;
  swatchCss: string;
  badgeOnly?: boolean;
}> = [
  {
    id: 'aurora',
    label: 'รุ้งออโรร่า',
    swatchCss:
      'linear-gradient(135deg, #6dc8ff 0%, #f49be6 35%, #ffe680 68%, #79f2cc 100%)',
  },
  {
    id: 'ocean',
    label: 'ฟ้าคริสตัล',
    swatchCss:
      'linear-gradient(135deg, #38bdf8 0%, #93c5fd 42%, #e0f2fe 70%, #67e8f9 100%)',
  },
  {
    id: 'sakura',
    label: 'ชมพูมุก',
    swatchCss:
      'linear-gradient(135deg, #fda4af 0%, #f9a8d4 40%, #ddd6fe 75%, #ffe4e6 100%)',
  },
  {
    id: 'gold',
    label: 'แชมเปญ',
    swatchCss:
      'linear-gradient(135deg, #fcd34d 0%, #fde68a 38%, #fff7ed 68%, #fbbf24 100%)',
  },
  {
    id: 'emerald',
    label: 'มรกต',
    swatchCss:
      'linear-gradient(135deg, #34d399 0%, #6ee7b7 38%, #99f6e4 72%, #a7f3d0 100%)',
  },
  {
    id: 'lavender',
    label: 'ลาเวนเดอร์',
    swatchCss:
      'linear-gradient(135deg, #a78bfa 0%, #c4b5fd 38%, #f5d0fe 72%, #bae6fd 100%)',
  },
  {
    id: 'sunset',
    label: 'ซันเซ็ต',
    swatchCss:
      'linear-gradient(135deg, #fdba74 0%, #fda4af 40%, #fde68a 74%, #fbcfe8 100%)',
  },
  {
    id: 'silver',
    label: 'เงินมุก',
    swatchCss:
      'linear-gradient(135deg, #cbd5e1 0%, #f8fafc 38%, #dbeafe 70%, #e2e8f0 100%)',
  },
  {
    id: 'teal',
    label: 'มิ้นต์ทะเล',
    swatchCss:
      'linear-gradient(135deg, #2dd4bf 0%, #5eead4 36%, #bae6fd 72%, #ccfbf1 100%)',
  },
  {
    id: 'coral',
    label: 'คอรัลโรส',
    swatchCss:
      'linear-gradient(135deg, #fb7185 0%, #fdba74 42%, #ffe4e6 74%, #f472b6 100%)',
  },
  {
    id: 'hologram',
    label: 'โฮโลแกรม VIP',
    swatchCss:
      'linear-gradient(135deg, #1d4ed8 0%, #38bdf8 28%, #facc15 58%, #f472b6 82%, #818cf8 100%)',
  },
  {
    id: 'velvet',
    label: 'กำมะหยี่มิดไนท์',
    swatchCss:
      'linear-gradient(135deg, #0f172a 0%, #1e293b 42%, #334155 72%, #64748b 100%)',
  },
  {
    id: 'prism',
    label: 'ปริซึมโกลด์',
    swatchCss:
      'linear-gradient(135deg, #b45309 0%, #f59e0b 32%, #fef08a 58%, #fb7185 84%, #f97316 100%)',
  },
  {
    id: 'benchamabluegold',
    label: 'ฟ้า-เหลือง เบญจมฯ',
    swatchCss:
      'linear-gradient(135deg, #2563eb 0%, #38bdf8 34%, #e0f2fe 54%, #fef08a 78%, #facc15 100%)',
    badgeOnly: true,
  },
];

export const CARD_TEXTURES: Array<{
  id: CardTextureId;
  label: string;
}> = [
  { id: 'dots', label: 'จุดและลายทแยง' },
  { id: 'smooth', label: 'เรียบใส' },
  { id: 'grid', label: 'ตารางมินิมอล' },
  { id: 'waves', label: 'คลื่นฟอยล์' },
  { id: 'hologram', label: 'โฮโลแกรม' },
];

export const CARD_STYLES: Array<{
  id: CardStyleId;
  label: string;
  description: string;
}> = [
  { id: 'classic', label: 'แบบเดิม', description: 'ขอบโค้งมนเรียบหรู' },
  { id: 'ticket', label: 'แบบตั๋ว', description: 'ขอบหยักซ้าย-ขวา' },
  { id: 'receipt', label: 'แบบบิลล์', description: 'รอยฉีกด้านล่างและเส้นประ' },
  { id: 'minimal', label: 'แบบตั๋วฉีก', description: 'รอยบากฉีกซ้าย-ขวาและเส้นปรุ' },
  { id: 'frame', label: 'แบบแสตมป์', description: 'ขอบปรุแสตมป์รอบด้าน' },
];

export const DEFAULT_THEME_PREFS: ThemePreferences = {
  appTheme: 'sky',
  appBgTexture: 'grid',
  appLanguage: 'th',
  cardFoil: 'aurora',
  cardTexture: 'dots',
  cardStyle: 'classic',
};

export function resolveAppTheme(theme?: string | null): AppThemeId {
  return APP_THEMES.some((t) => t.id === theme)
    ? (theme as AppThemeId)
    : DEFAULT_THEME_PREFS.appTheme;
}

export function resolveAppBgTexture(texture?: string | null): AppBgTextureId {
  return APP_BG_TEXTURES.some((t) => t.id === texture)
    ? (texture as AppBgTextureId)
    : DEFAULT_THEME_PREFS.appBgTexture;
}

export function resolveAppLanguage(lang?: string | null): AppLanguage {
  return lang === 'en' ? 'en' : 'th';
}

export function resolveCardFoil(foil?: string | null): CardFoilId {
  return CARD_FOILS.some((f) => f.id === foil)
    ? (foil as CardFoilId)
    : DEFAULT_THEME_PREFS.cardFoil;
}

export function isBadgeOnlyCardFoil(foil?: string | null): boolean {
  return CARD_FOILS.some((f) => f.id === foil && Boolean(f.badgeOnly));
}

export function resolveCardTexture(texture?: string | null): CardTextureId {
  return CARD_TEXTURES.some((t) => t.id === texture)
    ? (texture as CardTextureId)
    : DEFAULT_THEME_PREFS.cardTexture;
}

export function resolveCardStyle(style?: string | null): CardStyleId {
  return CARD_STYLES.some((s) => s.id === style)
    ? (style as CardStyleId)
    : DEFAULT_THEME_PREFS.cardStyle;
}

const LAST_APP_THEME_STORAGE_KEY = 'benchamaid_last_app_theme_v1';
const TOP_STATUS_TINT_ID = 'benchama-top-status-tint';

let themeFlushRaf1: number | null = null;
let themeFlushRaf2: number | null = null;
let themeFlushTimer1: number | null = null;
let themeFlushTimer2: number | null = null;

function ensureTopStatusTintBar(color: string): HTMLDivElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  let bar = document.getElementById(TOP_STATUS_TINT_ID) as HTMLDivElement | null;
  if (!bar) {
    bar = document.createElement('div');
    bar.id = TOP_STATUS_TINT_ID;
    bar.setAttribute('aria-hidden', 'true');
    bar.style.position = 'fixed';
    bar.style.top = '0';
    bar.style.left = '0';
    bar.style.right = '0';
    bar.style.height = '1px';
    bar.style.pointerEvents = 'none';
    bar.style.zIndex = '91';
    bar.style.transform = 'translateZ(0)';
    document.body.appendChild(bar);
  }
  bar.style.backgroundColor = color;
  return bar;
}

function commitThemeColorMeta(topColor: string): HTMLMetaElement | null {
  if (typeof document === 'undefined' || !document.head) return null;
  const existingMetas = Array.from(
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
  );
  const freshMeta = document.createElement('meta');
  freshMeta.name = 'theme-color';
  freshMeta.setAttribute('content', topColor);

  // Insert BEFORE removing old meta tags so <head> is never missing theme-color
  const anchor = existingMetas[0] ?? document.head.firstChild;
  if (anchor && anchor.parentNode === document.head) {
    document.head.insertBefore(freshMeta, anchor);
  } else {
    document.head.appendChild(freshMeta);
  }
  for (const oldMeta of existingMetas) {
    oldMeta.remove();
  }
  return freshMeta;
}

function scheduleWebKitStatusBarFlush(topColor: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (themeFlushRaf1 !== null) window.cancelAnimationFrame(themeFlushRaf1);
  if (themeFlushRaf2 !== null) window.cancelAnimationFrame(themeFlushRaf2);
  if (themeFlushTimer1 !== null) window.clearTimeout(themeFlushTimer1);
  if (themeFlushTimer2 !== null) window.clearTimeout(themeFlushTimer2);

  const nudge = () => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', topColor);
      // Toggling media="all" -> removed triggers WebKit HTMLMetaElement::attributeChanged -> didChangeThemeColor IPC with zero visual flash
      meta.setAttribute('media', 'all');
      void document.documentElement.offsetHeight;
    }
    const bar = ensureTopStatusTintBar(topColor);
    if (bar) {
      bar.style.transform = 'translate3d(0, 0, 0.01px)';
    }
    if (window.scrollY === 0) {
      window.scrollTo(0, 0);
    }
    themeFlushRaf2 = window.requestAnimationFrame(() => {
      themeFlushRaf2 = null;
      const latestMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (latestMeta) {
        latestMeta.removeAttribute('media');
        latestMeta.setAttribute('content', topColor);
      }
      if (bar) {
        bar.style.transform = 'translateZ(0)';
      }
    });
  };

  themeFlushRaf1 = window.requestAnimationFrame(() => {
    themeFlushRaf1 = null;
    nudge();
  });

  // Follow-up flushes during and right after 280ms overlay slide transitions so iOS PWA UIProcess repaints immediately
  themeFlushTimer1 = window.setTimeout(() => {
    themeFlushTimer1 = null;
    commitThemeColorMeta(topColor);
    ensureTopStatusTintBar(topColor);
    nudge();
  }, 120);

  themeFlushTimer2 = window.setTimeout(() => {
    themeFlushTimer2 = null;
    commitThemeColorMeta(topColor);
    ensureTopStatusTintBar(topColor);
    void document.documentElement.offsetHeight;
  }, 320);
}

export function applyAppThemeToDocument(themeId: AppThemeId): void {
  const themeMeta = APP_THEMES.find((t) => t.id === themeId) ?? APP_THEMES[0];
  const topColor = themeMeta.topColor;
  document.documentElement.dataset.appTheme = themeId;
  document.documentElement.style.backgroundColor = topColor;
  if (document.body) {
    document.body.style.backgroundColor = topColor;
  }
  ensureTopStatusTintBar(topColor);
  try {
    localStorage.setItem(LAST_APP_THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage quota errors
  }

  commitThemeColorMeta(topColor);
  void document.documentElement.offsetHeight;
  scheduleWebKitStatusBarFlush(topColor);
}

export function applyAppBgTextureToDocument(textureId: AppBgTextureId): void {
  document.documentElement.dataset.appBgTexture = textureId;
}

export function applyAppLanguageToDocument(lang: AppLanguage): void {
  document.documentElement.lang = lang;
}

export function getAppThemeMeta(themeId?: AppThemeId) {
  const found = APP_THEMES.find((t) => t.id === themeId);
  return found ?? APP_THEMES[0];
}
