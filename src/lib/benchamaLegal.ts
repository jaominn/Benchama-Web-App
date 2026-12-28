export interface LegalDocumentConfig {
  id: 'privacy' | 'terms';
  labelTh: string;
  labelEn: string;
  descriptionTh: string;
  descriptionEn: string;
  /** External Google Docs / Drive URL — leave empty until provided. */
  url: string;
}

export const PRIVACY_SECURITY_POLICY_URL = '';
export const TERMS_OF_USE_URL = '';

export const LEGAL_DOCUMENTS: readonly LegalDocumentConfig[] = [
  {
    id: 'privacy',
    labelTh: 'เงื่อนไขความเป็นส่วนตัวและความปลอดภัย',
    labelEn: 'Privacy & Security Policy',
    descriptionTh: 'รายละเอียดการดูแลข้อมูลส่วนบุคคลและความปลอดภัยของบัญชี',
    descriptionEn: 'How your personal data and account security are protected',
    url: PRIVACY_SECURITY_POLICY_URL,
  },
  {
    id: 'terms',
    labelTh: 'ข้อตกลงและการใช้งาน',
    labelEn: 'Terms of Use',
    descriptionTh: 'ข้อกำหนดและเงื่อนไขการใช้งานบริการภายในแอป',
    descriptionEn: 'Rules and conditions for using services in this app',
    url: TERMS_OF_USE_URL,
  },
] as const;

export function isConfiguredLegalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const LEGAL_PENDING_MESSAGE_TH = 'กำลังอัปเดตลิงก์เอกสาร — จะเปิดใช้งานได้เร็วๆ นี้';
export const LEGAL_PENDING_MESSAGE_EN = 'Document link is being updated and will be available soon.';
