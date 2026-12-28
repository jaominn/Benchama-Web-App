import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertCircle, Camera, ChevronDown } from './AppIcons';
import {
  GRADE_OPTIONS,
  ROOM_OPTIONS,
  type BenchamaAccount,
  finalizePendingAccount,
  formatRoomSyncCode,
  isSpecialNaAccount,
  normalizeGradeChoice,
  normalizeRoomChoice,
  resizeImageFileToDataUrl,
  saveBenchamaProfile,
} from '../lib/benchamaAuth';
import { resolveCardFoil } from '../lib/benchamaTheme';
import {
  LEGAL_DOCUMENTS,
  LEGAL_PENDING_MESSAGE_TH,
  isConfiguredLegalUrl,
} from '../lib/benchamaLegal';
import { StudentIdCard3D } from './StudentIdCard3D';

interface CreateProfileCardProps {
  account: BenchamaAccount;
  isPendingRegistration?: boolean;
  onComplete: (updatedAccount: BenchamaAccount) => void;
  onBack: () => void;
}

export function CreateProfileCard({
  account,
  isPendingRegistration = false,
  onComplete,
  onBack,
}: CreateProfileCardProps) {
  const [displayName, setDisplayName] = useState(account.profile.displayName || '');
  const isSpecialNa = isSpecialNaAccount(account.handle);
  const [gradeLevel, setGradeLevel] = useState(() =>
    normalizeGradeChoice(account.profile.gradeLevel || account.profile.classroom, account.handle)
  );
  const [room, setRoom] = useState(() =>
    normalizeRoomChoice(account.profile.room || account.profile.classroom, account.handle)
  );
  const [bio, setBio] = useState(account.profile.bio || '');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(
    account.profile.avatarDataUrl
  );
  const [error, setError] = useState<string | null>(null);
  const [syncTouched, setSyncTouched] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [legalNotice, setLegalNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gradeSelectRef = useRef<HTMLSelectElement | null>(null);
  const roomSelectRef = useRef<HTMLSelectElement | null>(null);

  const previewAccount = useMemo<BenchamaAccount>(() => {
    const trimmedGrade = isSpecialNa ? 'N' : gradeLevel.trim();
    const trimmedRoom = isSpecialNa ? 'A' : room.trim();
    const classroom = isSpecialNa
      ? 'N/A'
      : trimmedGrade && trimmedRoom
        ? `${trimmedGrade}/${trimmedRoom}`
        : trimmedGrade || (trimmedRoom ? `ห้อง ${trimmedRoom}` : '');
    return {
      ...account,
      profile: {
        ...account.profile,
        displayName: displayName.trim() || account.handle,
        gradeLevel: trimmedGrade,
        room: trimmedRoom,
        classroom,
        birthday: '',
        studentId: '',
        showStudentIdOnCard: false,
        bio: bio.trim(),
        avatarDataUrl,
      },
    };
  }, [account, avatarDataUrl, bio, displayName, gradeLevel, isSpecialNa, room]);

  const syncCode = useMemo(
    () => formatRoomSyncCode({ gradeLevel, room }, account.handle),
    [gradeLevel, room, account.handle]
  );

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 360);
      setAvatarDataUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const trimmedGrade = isSpecialNa ? 'N' : gradeLevel.trim();
    const trimmedRoom = isSpecialNa ? 'A' : room.trim();
    if (!isSpecialNa && (!trimmedGrade || !trimmedRoom)) {
      setSyncTouched(true);
      if (!trimmedGrade && !trimmedRoom) {
        setError('กรุณาเลือกระดับชั้นและห้องในช่องซิงค์ข้อมูล');
        gradeSelectRef.current?.focus();
      } else if (!trimmedGrade) {
        setError('กรุณาเลือกระดับชั้นในช่องซิงค์ข้อมูล');
        gradeSelectRef.current?.focus();
      } else {
        setError('กรุณาเลือกห้องในช่องซิงค์ข้อมูล');
        roomSelectRef.current?.focus();
      }
      return;
    }

    const profilePayload = {
      displayName: displayName.trim() || account.handle,
      gradeLevel: trimmedGrade,
      room: trimmedRoom,
      birthday: '',
      studentId: '',
      showStudentIdOnCard: false,
      bio,
      avatarDataUrl,
    };

    if (isPendingRegistration) {
      setSubmitting(true);
      try {
        const res = await finalizePendingAccount(account, profilePayload);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onComplete(res.account);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const res = saveBenchamaProfile(account.id, profilePayload);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onComplete(res.account);
  };

  return (
    <div className="w-full grid grid-cols-1 md:grid-cols-[minmax(0,350px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] gap-6 md:gap-8 lg:gap-12 items-start">
      {/* Left column: live 3D BenchamaID card preview (hidden on mobile) */}
      <aside className="hidden md:block w-full md:sticky md:top-8">
        <p className="text-[13px] font-medium text-[#5c6d80] mb-2.5 pl-1">
          ตัวอย่างการ์ด BenchamaID
        </p>
        <StudentIdCard3D
          account={previewAccount}
          foilId={resolveCardFoil(account.profile.cardFoil)}
        />
      </aside>

      {/* Right column: profile creation form */}
      <section className="benchama-card animate-benchama-card w-full max-w-[396px] sm:max-w-[420px] md:max-w-none mx-auto md:mx-0 p-6 sm:p-7">
        <h2 className="text-[20px] sm:text-[22px] leading-[1.3] font-bold tracking-[-0.015em] text-[#313538] mb-5">
          สร้างโปรไฟล์ BenchamaID
        </h2>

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
        {/* Clean avatar picker matching Account Center */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            aria-label="เลือกรูปโปรไฟล์"
            className="group relative w-[76px] h-[76px] rounded-full bg-[#e8edf2] border-[3px] border-[#d3dce6] flex items-center justify-center overflow-hidden shrink-0 hover:bg-[#dfe6ee] hover:border-[#c3ceda] transition-colors active:scale-[0.97] cursor-pointer"
          >
            {avatarDataUrl ? (
              <img
                src={avatarDataUrl}
                alt="ตัวอย่างรูปโปรไฟล์"
                className="w-full h-full object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="benchama-upload-icon w-8 h-8 block"
              />
            )}
            <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition-colors">
              <Camera className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
            </span>
          </button>

          <div className="flex flex-col gap-1 min-w-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="text-[14px] font-medium text-[#1477ff] hover:underline text-left cursor-pointer"
            >
              {avatarDataUrl ? 'เปลี่ยนรูปโปรไฟล์' : 'เลือกรูปโปรไฟล์'}
            </button>
            <p className="text-[13.5px] font-medium text-[#5f7690] truncate">
              @{account.handle}
            </p>
            {avatarDataUrl && (
              <button
                type="button"
                onClick={() => setAvatarDataUrl(null)}
                className="text-[13px] text-[#6d7c8e] hover:text-[#b42318] text-left cursor-pointer"
              >
                ลบรูปภาพ
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarChange}
            className="hidden"
          />
        </div>

        <div>
          <label
            htmlFor="profile-display-name"
            className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
          >
            ตั้งชื่อของคุณ
          </label>
          <input
            id="profile-display-name"
            type="text"
            maxLength={60}
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              if (error) setError(null);
            }}
            placeholder="ตั้งชื่อของคุณ"
            className="benchama-input w-full h-[48px] px-5 text-[15px]"
          />
        </div>

        {/* ซิงค์ข้อมูล: ระดับชั้น & ห้องแบบตัวเลือก (บังคับกรอก) */}
        <div
          className={`rounded-[22px] p-4 space-y-3 transition-colors ${
            syncTouched && (!gradeLevel.trim() || !room.trim())
              ? 'bg-[#fff1f2] ring-1 ring-[#f4a8b0]'
              : 'bg-[#f4f7fb]'
          }`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[14px] font-semibold text-[#2b3036]">
              ซิงค์ข้อมูล <span className="text-[#e11d48]">*</span>
            </span>
            <span className="text-[12.5px] font-bold tracking-[0.04em] text-[var(--app-accent)] tabular-nums">
              {syncCode || 'ยังไม่ครบ'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label
                htmlFor="profile-grade"
                className="block text-[13px] font-medium text-[#4b5b6c] mb-1 pl-1.5"
              >
                ระดับชั้น <span className="text-[#e11d48]">*</span>
              </label>
              <div className="relative">
                <select
                  ref={gradeSelectRef}
                  id="profile-grade"
                  required
                  disabled={isSpecialNa}
                  aria-required="true"
                  aria-invalid={syncTouched && !gradeLevel.trim()}
                  value={isSpecialNa ? 'N' : gradeLevel}
                  onChange={(e) => {
                    setGradeLevel(e.target.value);
                    if (error) setError(null);
                  }}
                  className={`benchama-input w-full h-[46px] pl-4 pr-9 text-[15px] appearance-none ${
                    isSpecialNa ? 'bg-[#e7ecf2] text-[#607286] cursor-not-allowed' : 'cursor-pointer bg-white'
                  } ${
                    syncTouched && !gradeLevel.trim()
                      ? 'ring-2 ring-[#e11d48]/45'
                      : ''
                  }`}
                >
                  <option value="">เลือกระดับชั้น</option>
                  {isSpecialNa && <option value="N">N</option>}
                  {GRADE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="w-4 h-4 text-[#6d7e91] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="profile-room"
                className="block text-[13px] font-medium text-[#4b5b6c] mb-1 pl-1.5"
              >
                ห้อง <span className="text-[#e11d48]">*</span>
              </label>
              <div className="relative">
                <select
                  ref={roomSelectRef}
                  id="profile-room"
                  required
                  disabled={isSpecialNa}
                  aria-required="true"
                  aria-invalid={syncTouched && !room.trim()}
                  value={isSpecialNa ? 'A' : room}
                  onChange={(e) => {
                    setRoom(e.target.value);
                    if (error) setError(null);
                  }}
                  className={`benchama-input w-full h-[46px] pl-4 pr-9 text-[15px] tabular-nums appearance-none ${
                    isSpecialNa ? 'bg-[#e7ecf2] text-[#607286] cursor-not-allowed' : 'cursor-pointer bg-white'
                  } ${
                    syncTouched && !room.trim()
                      ? 'ring-2 ring-[#e11d48]/45'
                      : ''
                  }`}
                >
                  <option value="">เลือกห้อง</option>
                  {isSpecialNa && <option value="A">A</option>}
                  {ROOM_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      ห้อง {opt}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="w-4 h-4 text-[#6d7e91] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                />
              </div>
            </div>
          </div>

          <p className="text-[12px] leading-snug text-[#6d7e91] pl-1">
            {isSpecialNa
              ? 'บัญชีนี้กำหนดระดับชั้นเป็น N และห้องเรียนเป็น A (ไม่แสดงบนการ์ด BenchamaID)'
              : 'เลือกให้ตรงกับเพื่อนร่วมห้องเพื่อแสดงโค้ดห้องเดียวกันบน BenchamaID · แก้ไขภายหลังในศูนย์บัญชีได้ (ต้องใช้รหัสผ่าน)'}
          </p>
        </div>

        <div>
          <label
            htmlFor="profile-bio"
            className="block text-[14px] font-medium text-[#313538] mb-1.5 pl-2"
          >
            คำอธิบาย
          </label>
          <textarea
            id="profile-bio"
            rows={3}
            maxLength={160}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="เพิ่มคำอธิบายเกี่ยวกับตัวคุณ"
            className="w-full rounded-[20px] bg-[#e8edf2] px-5 py-3 text-[15px] text-[#24292f] placeholder:text-[#8492a2] resize-none focus:outline-none focus:bg-[#eef3f7] focus:ring-[2.5px] focus:ring-[#1477ff]/35 transition-colors"
          />
        </div>

        <div className="pt-2 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="h-[42px] px-3 rounded-full text-[14px] font-medium text-[#5f7690] hover:text-[#313538] hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            ย้อนกลับ
          </button>

          <button
            type="submit"
            disabled={uploading || submitting}
            className="benchama-primary-btn h-[44px] min-w-[96px] px-7 text-[15.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            {submitting ? 'กำลังสร้าง...' : 'ถัดไป'}
          </button>
        </div>
      </form>

        <div className="mt-5 pt-4 border-t border-slate-100 text-center space-y-2">
          <p className="text-[12px] leading-relaxed text-[#64748b]">
            เมื่อสร้างบัญชี แสดงว่าคุณยอมรับ{' '}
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
    </div>
  );
}
