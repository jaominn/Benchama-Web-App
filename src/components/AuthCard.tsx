import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, RotateCcw, X } from './AppIcons';
import {
  type BenchamaAccount,
  formatThaiRecoveryDeadline,
  listAllAccounts,
  loginAccount,
  normalizeUsername,
  preparePendingAccount,
  resetPasswordWithKey,
  restoreAccount,
} from '../lib/benchamaAuth';
import { fetchCloudAccountByUsername } from '../lib/benchamaCloudSync';
import {
  LEGAL_DOCUMENTS,
  LEGAL_PENDING_MESSAGE_TH,
  isConfiguredLegalUrl,
} from '../lib/benchamaLegal';

export type AuthMode = 'login' | 'register' | 'reset';

interface AuthCardProps {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onLoginSuccess: (account: BenchamaAccount) => void;
  onRegisterSuccess?: (account: BenchamaAccount) => void;
  onRegisterDraft?: (pendingAccount: BenchamaAccount) => void;
}

export function AuthCard({
  mode,
  onModeChange,
  onLoginSuccess,
  onRegisterSuccess,
  onRegisterDraft,
}: AuthCardProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetKey, setResetKey] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingRecovery, setPendingRecovery] = useState<{
    accountId: string;
    recoverUntil: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [legalNotice, setLegalNotice] = useState<string | null>(null);
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle');

  useEffect(() => {
    if (mode !== 'register') {
      setUsernameStatus('idle');
      return;
    }
    if (!username) {
      setUsernameStatus('idle');
      setError((prev) =>
        prev === 'มีคนใช้แล้ว' ||
        prev === 'ชื่อผู้ใช้นี้มีคนใช้แล้ว' ||
        prev === 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น'
          ? null
          : prev
      );
      return;
    }
    if (!/^[a-zA-Z0-9_.-]+$/.test(username)) {
      setUsernameStatus('invalid');
      setError((prev) =>
        prev === 'มีคนใช้แล้ว' ||
        prev === 'ชื่อผู้ใช้นี้มีคนใช้แล้ว' ||
        prev === 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น'
          ? null
          : prev
      );
      return;
    }
    if (username.length < 3) {
      setUsernameStatus('idle');
      setError((prev) =>
        prev === 'มีคนใช้แล้ว' ||
        prev === 'ชื่อผู้ใช้นี้มีคนใช้แล้ว' ||
        prev === 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น'
          ? null
          : prev
      );
      return;
    }

    setUsernameStatus('checking');
    let cancelled = false;

    // Fast and snappy check (250ms debounce)
    const timer = window.setTimeout(async () => {
      const normalized = username.toLowerCase();
      const accounts = listAllAccounts();
      const localExists = accounts.some((a) => a.username === normalized);

      if (cancelled) return;

      if (localExists) {
        setUsernameStatus('taken');
        setError((prev) =>
          prev === 'มีคนใช้แล้ว' ||
          prev === 'ชื่อผู้ใช้นี้มีคนใช้แล้ว' ||
          prev === 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น'
            ? null
            : prev
        );
        return;
      }

      try {
        const cloudAccount = await fetchCloudAccountByUsername(normalized);
        if (cancelled) return;
        if (cloudAccount) {
          setUsernameStatus('taken');
          setError((prev) =>
            prev === 'มีคนใช้แล้ว' ||
            prev === 'ชื่อผู้ใช้นี้มีคนใช้แล้ว' ||
            prev === 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น'
              ? null
              : prev
          );
          return;
        }
      } catch {
        // Fallback silently if offline/network error
      }

      if (cancelled) return;
      setUsernameStatus('available');
      setError((prev) =>
        prev === 'มีคนใช้แล้ว' ||
        prev === 'ชื่อผู้ใช้นี้มีคนใช้แล้ว' ||
        prev === 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น'
          ? null
          : prev
      );
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, mode]);

  const switchMode = (nextMode: AuthMode) => {
    setError(null);
    setNotice(null);
    setPendingRecovery(null);
    if (nextMode === 'register') {
      setUsername((prev) => prev.toLowerCase());
    }
    setPassword('');
    setConfirmPassword('');
    setResetKey('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    onModeChange(nextMode);
  };

  const handleRestoreAccount = () => {
    if (!pendingRecovery) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = restoreAccount(pendingRecovery.accountId);
      if (!res.ok) {
        setPendingRecovery(null);
        setError(res.error);
        return;
      }
      setPendingRecovery(null);
      onLoginSuccess(res.account);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setPendingRecovery(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await loginAccount({ username, password });
        if (!res.ok) {
          if (res.pendingDeletion && res.accountId && res.recoverUntil) {
            setPendingRecovery({
              accountId: res.accountId,
              recoverUntil: res.recoverUntil,
            });
          } else {
            setError(res.error);
          }
          return;
        }
        onLoginSuccess(res.account);
      } else if (mode === 'register') {
        const res = await preparePendingAccount({
          username,
          password,
          confirmPassword,
          resetKey,
        });
        if (!res.ok) {
          if (res.error === 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น') {
            setUsernameStatus('taken');
          } else if (
            res.error ===
            'ชื่อผู้ใช้ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข _ ขีด - และ . จุด เท่านั้น'
          ) {
            setUsernameStatus('invalid');
          } else {
            setError(res.error);
          }
          return;
        }
        if (onRegisterDraft) {
          onRegisterDraft(res.account);
        } else if (onRegisterSuccess) {
          onRegisterSuccess(res.account);
        }
      } else {
        const res = await resetPasswordWithKey({
          username,
          resetKey,
          newPassword: password,
          confirmPassword,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setPassword('');
        setConfirmPassword('');
        setResetKey('');
        setNotice('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่');
        onModeChange('login');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const heading =
    mode === 'login'
      ? { line1: 'เข้าสู่ระบบ', line2: 'BenchamaID' }
      : mode === 'register'
        ? { line1: 'สร้างบัญชี', line2: 'BenchamaID' }
        : { line1: 'รีเซ็ตรหัสผ่าน', line2: 'BenchamaID' };

  return (
    <section
      key={mode}
      className="benchama-card animate-benchama-card w-full max-w-[388px] sm:max-w-[420px] md:max-w-[440px] px-7 py-8 sm:px-9 sm:py-9"
    >
      <h2 className="text-[22px] sm:text-[24px] leading-[1.3] font-bold tracking-[-0.015em] text-[#313538] mb-6">
        <span className="block">{heading.line1}</span>
        <span className="block">{heading.line2}</span>
      </h2>

      {notice && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2 rounded-2xl bg-[#eef6ff] px-4 py-3 text-[13.5px] leading-snug text-[#1159b8]"
        >
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {pendingRecovery && (
        <div
          role="alert"
          className="mb-4 rounded-2xl bg-[#fef3c7]/80 px-4 py-3.5 text-[13.5px] leading-snug text-[#78350f] space-y-2.5"
        >
          <p className="font-semibold">บัญชีนี้อยู่ระหว่างรอลบถาวร</p>
          <p className="text-[13px]">
            สามารถกู้คืนบัญชีได้ถึง{' '}
            <span className="font-semibold tabular-nums">
              {formatThaiRecoveryDeadline(pendingRecovery.recoverUntil)} น.
            </span>{' '}
            หลังจากนั้นข้อมูลจะหายถาวร
          </p>
          <button
            type="button"
            disabled={submitting}
            onClick={handleRestoreAccount}
            className="w-full h-[38px] px-4 rounded-full bg-[#ffffff] hover:bg-[#fffbeb] text-[#92400e] text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={2.3} />
            <span>กู้คืนบัญชีและเข้าสู่ระบบ</span>
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-2xl bg-[#fff1f2] px-4 py-3 text-[13.5px] leading-snug text-[#b42318]"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {mode === 'login' && (
          <>
            {/* Field 1: ชื่อผู้ใช้ */}
            <div>
              <label
                htmlFor="login-username"
                className="block text-[14.5px] font-medium text-[#313538] mb-2 pl-2"
              >
                ชื่อผู้ใช้
              </label>
              <input
                id="login-username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="กรอกชื่อผู้ใช้"
                className="benchama-input w-full h-[52px] px-5 text-[15.5px]"
              />
            </div>

            {/* Field 2: รหัสผ่าน */}
            <div>
              <div className="flex items-center justify-between mb-2 pl-2 pr-1">
                <label
                  htmlFor="login-password"
                  className="text-[14.5px] font-medium text-[#313538]"
                >
                  ป้อนรหัสผ่าน
                </label>
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="text-[13px] font-medium text-[#1477ff] hover:text-[#0a63e0] hover:underline focus-visible:outline-none focus-visible:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ลืมรหัสผ่าน?
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="กรอกรหัสผ่าน"
                  className="benchama-input w-full h-[52px] pl-5 pr-12 text-[15.5px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full text-[#6e7e91] hover:text-[#313538] hover:bg-black/5 transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-[18px] h-[18px]" />
                  ) : (
                    <Eye className="w-[18px] h-[18px]" />
                  )}
                </button>
              </div>
            </div>
          </>
        )}

        {mode === 'register' && (
          <>
            {/* Field 1: สร้างชื่อผู้ใช้ */}
            <div>
              <label
                htmlFor="reg-username"
                className="block text-[14.5px] font-medium text-[#313538] mb-2 pl-2"
              >
                สร้างชื่อผู้ใช้
              </label>
              <div className="relative">
                <input
                  id="reg-username"
                  name="new-username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value.toLowerCase());
                    if (
                      error === 'มีคนใช้แล้ว' ||
                      error === 'ชื่อผู้ใช้นี้มีคนใช้แล้ว' ||
                      error === 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น'
                    ) {
                      setError(null);
                    }
                  }}
                  placeholder="กรอกชื่อผู้ใช้"
                  className="benchama-input w-full h-[50px] pl-5 pr-12 text-[15.5px]"
                />
                <div className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
                  {usernameStatus === 'checking' && (
                    <Loader2 className="w-5 h-5 text-amber-500 animate-spin [animation-duration:0.6s]" />
                  )}
                  {usernameStatus === 'available' && (
                    <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                  )}
                  {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                    <span className="w-6 h-6 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
                      <X className="w-4 h-4" />
                    </span>
                  )}
                </div>
              </div>
              {usernameStatus === 'invalid' && (
                <p className="text-[12.5px] text-[#b42318] mt-1.5 pl-2 font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข _ ขีด - และ . จุด เท่านั้น</span>
                </p>
              )}
              {usernameStatus === 'taken' && (
                <p className="text-[12.5px] text-[#b42318] mt-1.5 pl-2 font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>ชื่อผู้ใช้นี้มีคนใช้แล้ว</span>
                </p>
              )}
              {usernameStatus === 'available' && (
                <p className="text-[12.5px] text-emerald-600 mt-1.5 pl-2 font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>สามารถใช้ชื่อผู้ใช้นี้ได้</span>
                </p>
              )}
            </div>

            {/* Field 2: สร้างรหัสผ่าน */}
            <div>
              <label
                htmlFor="reg-password"
                className="block text-[14.5px] font-medium text-[#313538] mb-2 pl-2"
              >
                สร้างรหัสผ่าน
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  name="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="อย่างน้อย 4 ตัวอักษร"
                  className="benchama-input w-full h-[50px] pl-5 pr-12 text-[15.5px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full text-[#6e7e91] hover:text-[#313538] hover:bg-black/5 transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-[18px] h-[18px]" />
                  ) : (
                    <Eye className="w-[18px] h-[18px]" />
                  )}
                </button>
              </div>
            </div>

            {/* Field 3: ยืนยันรหัสผ่าน */}
            <div>
              <label
                htmlFor="reg-confirm-password"
                className="block text-[14.5px] font-medium text-[#313538] mb-2 pl-2"
              >
                ยืนยันรหัสผ่าน
              </label>
              <div className="relative">
                <input
                  id="reg-confirm-password"
                  name="confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="กรอกรหัสผ่านอีกครั้ง"
                  className="benchama-input w-full h-[50px] pl-5 pr-12 text-[15.5px]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full text-[#6e7e91] hover:text-[#313538] hover:bg-black/5 transition-colors cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-[18px] h-[18px]" />
                  ) : (
                    <Eye className="w-[18px] h-[18px]" />
                  )}
                </button>
              </div>
            </div>

            {/* Field 4: กรอกคีย์สำหรับรีเซ็ตรหัส */}
            <div>
              <label
                htmlFor="reg-reset-key"
                className="block text-[14.5px] font-medium text-[#313538] mb-2 pl-2"
              >
                กรอกคีย์สำหรับรีเซ็ตรหัส
              </label>
              <input
                id="reg-reset-key"
                name="reset-key"
                type="text"
                autoComplete="off"
                value={resetKey}
                onChange={(e) => {
                  setResetKey(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="ตั้งคีย์ส่วนตัวสำหรับกู้คืนรหัสผ่าน"
                className="benchama-input w-full h-[50px] px-5 text-[15.5px]"
              />
              <p className="mt-1.5 pl-2 text-[12.5px] text-[#6d7c8e]">
                เก็บคีย์นี้ไว้เป็นความลับ เพื่อใช้เมื่อต้องการรีเซ็ตรหัสผ่าน
              </p>
            </div>
          </>
        )}

        {mode === 'reset' && (
          <>
            <div>
              <label
                htmlFor="reset-username"
                className="block text-[14.5px] font-medium text-[#313538] mb-2 pl-2"
              >
                ชื่อผู้ใช้
              </label>
              <input
                id="reset-username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="กรอกชื่อผู้ใช้ของคุณ"
                className="benchama-input w-full h-[50px] px-5 text-[15.5px]"
              />
            </div>

            <div>
              <label
                htmlFor="reset-key"
                className="block text-[14.5px] font-medium text-[#313538] mb-2 pl-2"
              >
                คีย์สำหรับรีเซ็ตรหัส
              </label>
              <input
                id="reset-key"
                type="text"
                autoComplete="off"
                value={resetKey}
                onChange={(e) => {
                  setResetKey(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="กรอกคีย์ที่คุณตั้งไว้ตอนสมัคร"
                className="benchama-input w-full h-[50px] px-5 text-[15.5px]"
              />
            </div>

            <div>
              <label
                htmlFor="reset-new-password"
                className="block text-[14.5px] font-medium text-[#313538] mb-2 pl-2"
              >
                รหัสผ่านใหม่
              </label>
              <input
                id="reset-new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="อย่างน้อย 4 ตัวอักษร"
                className="benchama-input w-full h-[50px] px-5 text-[15.5px]"
              />
            </div>

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="block text-[14.5px] font-medium text-[#313538] mb-2 pl-2"
              >
                ยืนยันรหัสผ่านใหม่
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                className="benchama-input w-full h-[50px] px-5 text-[15.5px]"
              />
            </div>
          </>
        )}

        <div className="pt-5 flex items-center justify-between gap-4">
          <div className="text-[14px] leading-snug text-[#313538] min-w-0">
            {mode === 'login' && (
              <>
                <span>ยังไม่มีบัญชี? </span>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-medium text-[#1477ff] hover:text-[#0a63e0] hover:underline focus-visible:outline-none focus-visible:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  สมัครบัญชี
                </button>
              </>
            )}
            {mode === 'register' && (
              <>
                <span>มีบัญชีอยู่แล้ว? </span>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-medium text-[#1477ff] hover:text-[#0a63e0] hover:underline focus-visible:outline-none focus-visible:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  เข้าสู่ระบบ
                </button>
              </>
            )}
            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-medium text-[#1477ff] hover:text-[#0a63e0] hover:underline focus-visible:outline-none focus-visible:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                กลับไปเข้าสู่ระบบ
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="benchama-primary-btn h-[44px] min-w-[96px] px-7 text-[15.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            {submitting
              ? 'กำลังตรวจ...'
              : mode === 'reset'
                ? 'บันทึก'
                : 'ถัดไป'}
          </button>
        </div>
      </form>

      <div className="mt-5 pt-4 border-t border-slate-100 text-center space-y-2">
        <p className="text-[12px] leading-relaxed text-[#64748b]">
          เมื่อดำเนินการต่อ แสดงว่าคุณยอมรับ{' '}
          {(() => {
            const privacy = LEGAL_DOCUMENTS[0];
            const terms = LEGAL_DOCUMENTS[1];
            const linkClass =
              'font-medium text-[#1477ff] hover:text-[#0a63e0] hover:underline focus-visible:outline-none focus-visible:underline cursor-pointer';
            return (
              <>
                {isConfiguredLegalUrl(privacy.url) ? (
                  <a
                    href={privacy.url.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={linkClass}
                  >
                    {privacy.labelTh}
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setLegalNotice(LEGAL_PENDING_MESSAGE_TH)}
                    className={linkClass}
                  >
                    {privacy.labelTh}
                  </button>
                )}{' '}
                และ{' '}
                {isConfiguredLegalUrl(terms.url) ? (
                  <a
                    href={terms.url.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={linkClass}
                  >
                    {terms.labelTh}
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setLegalNotice(LEGAL_PENDING_MESSAGE_TH)}
                    className={linkClass}
                  >
                    {terms.labelTh}
                  </button>
                )}
              </>
            );
          })()}
        </p>
        {legalNotice && (
          <p className="text-[11.5px] font-medium text-[#475569] bg-[#f1f5f9] rounded-full px-3 py-1 inline-block">
            {legalNotice}
          </p>
        )}
      </div>
    </section>
  );
}
