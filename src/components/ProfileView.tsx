import { LogOut, ShieldCheck } from 'lucide-react';
import { GENDER_OPTIONS } from '../shared/attendance.ts';
import type { TeacherProfile } from '../shared/types.ts';

interface ProfileViewProps {
  teacher: TeacherProfile;
  onLogout: () => void;
  loggingOut: boolean;
}

export function ProfileView({ teacher, onLogout, loggingOut }: ProfileViewProps) {
  const genderLabel =
    GENDER_OPTIONS.find((g) => g.value === teacher.gender)?.label ??
    teacher.gender ??
    '—';

  return (
    <div className="max-w-3xl">
      <section className="rounded-[30px] overflow-hidden shadow-[0_22px_50px_-18px_rgba(24,33,82,0.2)] bg-white border border-[#D4DFF2]">
        <div className="indigo-royal-gradient px-6 pt-7 pb-11 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white">{teacher.full_name}</h1>
            <p className="mt-1 text-sm text-white/85">
              {teacher.school_name} · {teacher.union_name}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/18 text-xs font-semibold text-white self-start sm:self-auto shrink-0">
            <ShieldCheck className="w-4 h-4 text-[#28C2F5]" />
            <span>অনুমোদিত শিক্ষক</span>
          </span>
        </div>

        <div className="-mt-5 relative z-10 bg-white rounded-t-[26px] p-6 sm:p-8">
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="rounded-2xl bg-[#EDF2FA] p-4">
              <dt className="text-xs font-medium text-slate-500">পূর্ণ নাম</dt>
              <dd className="mt-1 font-semibold text-[#131B3A]">{teacher.full_name}</dd>
            </div>

            <div className="rounded-2xl bg-[#EDF2FA] p-4">
              <dt className="text-xs font-medium text-slate-500">ডিসপ্লে নাম</dt>
              <dd className="mt-1 font-semibold text-[#131B3A]">
                {teacher.display_name || '—'}
              </dd>
            </div>

            <div className="rounded-2xl bg-[#EDF2FA] p-4">
              <dt className="text-xs font-medium text-slate-500">মোবাইল নাম্বার</dt>
              <dd className="mt-1 font-semibold text-[#131B3A] font-mono-tabular">
                {teacher.phone_number}
              </dd>
            </div>

            <div className="rounded-2xl bg-[#EDF2FA] p-4">
              <dt className="text-xs font-medium text-slate-500">জেন্ডার</dt>
              <dd className="mt-1 font-semibold text-[#131B3A]">{genderLabel}</dd>
            </div>

            <div className="rounded-2xl bg-[#EDF2FA] p-4">
              <dt className="text-xs font-medium text-slate-500">রক্তের গ্রুপ</dt>
              <dd className="mt-1 font-semibold text-[#131B3A]">
                {teacher.blood_group || '—'}
              </dd>
            </div>

            <div className="rounded-2xl bg-[#EDF2FA] p-4">
              <dt className="text-xs font-medium text-slate-500">ইউনিয়ন</dt>
              <dd className="mt-1 font-semibold text-[#131B3A]">{teacher.union_name}</dd>
            </div>

            <div className="sm:col-span-2 rounded-2xl bg-[#EDF2FA] p-4">
              <dt className="text-xs font-medium text-slate-500">অনুমোদিত স্কুল</dt>
              <dd className="mt-1 font-semibold text-[#131B3A]">
                {teacher.school_name}
                {teacher.school_address ? ` (${teacher.school_address})` : ''}
              </dd>
            </div>
          </dl>

          <div className="mt-8 pt-6 border-t border-[#E3EBF7] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs text-slate-500 leading-relaxed">
              আপনার প্রোফাইল ও স্কুলের তথ্য কেন্দ্রীয় সিস্টেমের সাথে স্বয়ংক্রিয়ভাবে সমন্বিত।
            </p>
            <button
              type="button"
              disabled={loggingOut}
              onClick={onLogout}
              className="px-6 py-2.5 min-h-[44px] bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-full transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <LogOut className="w-4 h-4" />
              <span>{loggingOut ? 'লগআউট হচ্ছে...' : 'লগআউট করুন'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
