import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Droplets,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  Phone,
  School,
  User,
  Users,
} from 'lucide-react';
import {
  BLOOD_GROUP_OPTIONS,
  GENDER_OPTIONS,
  validateRegistrationInput,
} from '../shared/attendance.ts';
import type { TeacherProfile, UnionRow, UnionSchoolRow } from '../shared/types.ts';
import { ApiError, apiRequest } from '../utils/api.ts';

interface AuthViewProps {
  supabaseConfigured: boolean;
  onLoginSuccess: (teacher: TeacherProfile) => void;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function AuthView({
  supabaseConfigured,
  onLoginSuccess,
  onShowToast,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'pending_success'>('login');

  // Login state
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<{
    message: string;
    note?: string | null;
    code?: string;
  } | null>(null);

  // Registration state
  const [fullName, setFullName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [gender, setGender] = useState('Male');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [unionId, setUnionId] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pendingMessage, setPendingMessage] = useState(
    'আপনার আবেদনটি মেইন অ্যাডমিন প্যানেলে অনুমোদনের জন্য পাঠানো হয়েছে'
  );

  // Master data from Supabase
  const [unions, setUnions] = useState<UnionRow[]>([]);
  const [unionsLoading, setUnionsLoading] = useState(false);
  const [unionsError, setUnionsError] = useState<string | null>(null);

  const [schools, setSchools] = useState<UnionSchoolRow[]>([]);
  const [schoolsLoading, setSchoolsLoading] = useState(false);
  const [schoolsError, setSchoolsError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'register' || !supabaseConfigured) return;
    if (unions.length > 0) return;

    let cancelled = false;
    setUnionsLoading(true);
    setUnionsError(null);

    apiRequest<{ unions: UnionRow[] }>('/api/public/unions')
      .then((res) => {
        if (!cancelled) {
          setUnions(res.unions);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setUnionsError(
            err instanceof Error ? err.message : 'ইউনিয়ন তালিকা লোড করতে ব্যর্থ হয়েছে।'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setUnionsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, supabaseConfigured, unions.length]);

  useEffect(() => {
    if (!unionId || !supabaseConfigured) {
      setSchools([]);
      setSchoolId('');
      return;
    }

    let cancelled = false;
    setSchoolsLoading(true);
    setSchoolsError(null);
    setSchoolId('');

    apiRequest<{ schools: UnionSchoolRow[] }>(
      `/api/public/schools?union_id=${encodeURIComponent(unionId)}`
    )
      .then((res) => {
        if (!cancelled) {
          setSchools(res.schools);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSchoolsError(
            err instanceof Error ? err.message : 'স্কুল তালিকা লোড করতে ব্যর্থ হয়েছে।'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setSchoolsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [unionId, supabaseConfigured]);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);

    if (!loginPhone.trim() || !loginPassword) {
      setLoginError({ message: 'অনুগ্রহ করে মোবাইল নাম্বার এবং পাসওয়ার্ড দিন।' });
      return;
    }

    setLoginLoading(true);
    try {
      const res = await apiRequest<{ teacher: TeacherProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          phone_number: loginPhone,
          password: loginPassword,
        }),
      });
      onShowToast('success', 'সফলভাবে লগইন সম্পন্ন হয়েছে।');
      onLoginSuccess(res.teacher);
    } catch (err) {
      if (err instanceof ApiError) {
        setLoginError({
          message: err.message,
          note: err.note,
          code: err.code,
        });
      } else {
        setLoginError({ message: 'লগইন করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।' });
      }
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setRegError(null);

    const input = {
      full_name: fullName,
      display_name: displayName,
      phone_number: regPhone,
      gender,
      blood_group: bloodGroup,
      union_id: unionId,
      school_id: schoolId,
      password: regPassword,
      confirm_password: confirmPassword,
    };

    const errors = validateRegistrationInput(input);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setRegError(Object.values(errors)[0]);
      return;
    }

    setRegLoading(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setPendingMessage(
        res.message || 'আপনার আবেদনটি মেইন অ্যাডমিন প্যানেলে অনুমোদনের জন্য পাঠানো হয়েছে'
      );
      setMode('pending_success');
      onShowToast('success', 'নিবন্ধন আবেদন সফলভাবে জমা হয়েছে।');

      setRegPassword('');
      setConfirmPassword('');
    } catch (err) {
      if (err instanceof ApiError) {
        setRegError(err.message);
        if (err.fieldErrors) {
          setFieldErrors(err.fieldErrors);
        }
      } else {
        setRegError('নিবন্ধন সম্পন্ন করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
      }
    } finally {
      setRegLoading(false);
    }
  }

  const cardWidthClass = mode === 'register' ? 'max-w-[560px]' : 'max-w-[440px]';

  return (
    <div className="min-h-screen flex items-center justify-center p-0 sm:p-6">
      <main
        className={`w-full ${cardWidthClass} min-h-screen sm:min-h-0 sm:rounded-[32px] overflow-hidden shadow-2xl shadow-teal-900/10 bg-white flex flex-col transition-all`}
      >
        {/* Cyan-Teal Curved Hero Banner (exact reference aesthetic) */}
        <div className="teal-header-gradient relative px-7 pt-9 pb-14 text-white overflow-hidden">
          {/* Subtle decorative vector rings matching reference backdrop */}
          <svg
            aria-hidden="true"
            viewBox="0 0 400 180"
            className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
            preserveAspectRatio="xMaxYMid slice"
          >
            <circle cx="340" cy="30" r="68" fill="none" stroke="white" strokeWidth="1.5" />
            <circle cx="340" cy="30" r="44" fill="none" stroke="white" strokeWidth="1.5" />
            <circle cx="52" cy="140" r="36" fill="none" stroke="white" strokeWidth="1.5" />
            <circle cx="105" cy="155" r="22" fill="none" stroke="white" strokeWidth="1.5" />
          </svg>

          <div className="relative z-10">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  className="w-4 h-4 text-white"
                  aria-hidden="true"
                >
                  <path d="M12 3L2 9l10 6 10-6-10-6z" />
                  <path d="M6 12v5c0 1.66 2.69 3 6 3s6-1.34 6-3v-5" />
                </svg>
              </div>
              <span className="font-display text-sm font-bold tracking-wide text-white/95">
                BAGISHIK
              </span>
            </div>

            <h1 className="mt-4 text-2xl sm:text-[26px] font-bold leading-snug text-white">
              {mode === 'login'
                ? 'আপনার একাউন্টে লগইন করুন'
                : mode === 'register'
                ? 'নতুন শিক্ষক একাউন্ট তৈরি করুন'
                : 'আবেদন পাঠানো হয়েছে'}
            </h1>
          </div>
        </div>

        {/* Overlapping Rounded White Form Sheet */}
        <div className="-mt-7 relative z-20 flex-1 bg-white rounded-t-[28px] px-6 sm:px-8 pt-7 pb-8">
          {!supabaseConfigured && (
            <div
              role="alert"
              className="mb-4 rounded-2xl p-3.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                সার্ভারে Supabase ডাটাবেজ সংযোগ কনফিগার করা হয়নি। হোস্টিং ড্যাশবোর্ডে{' '}
                <strong>SUPABASE_URL</strong> ও <strong>SUPABASE_SERVICE_ROLE_KEY</strong> সেট করে
                পুনরায় ডিপ্লয় করুন।
              </span>
            </div>
          )}
          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
              <div className="text-center mb-5">
                <h2 className="text-2xl font-bold text-slate-900">লগইন</h2>
                <p className="mt-1 text-xs text-slate-500">
                  একাউন্ট নেই?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setLoginError(null);
                    }}
                    className="font-semibold text-[#12AEB5] hover:text-[#0C8E96] underline-offset-2 hover:underline"
                  >
                    নিবন্ধন করুন
                  </button>
                </p>
              </div>

              {loginError && (
                <div
                  role="alert"
                  className={`rounded-2xl p-3.5 border text-xs leading-relaxed flex items-start gap-2.5 ${
                    loginError.code === 'APPROVAL_PENDING'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">{loginError.message}</p>
                    {loginError.note && (
                      <p className="mt-1 opacity-90">মন্তব্য: {loginError.note}</p>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="login-phone" className="sr-only">
                  মোবাইল নাম্বার
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-phone"
                    name="phone_number"
                    type="tel"
                    autoComplete="tel"
                    placeholder="মোবাইল নাম্বার (01XXXXXXXXX)"
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
                    className="w-full pl-11 pr-4 py-3 min-h-[48px] text-sm rounded-full bg-[#F4F6F8] border border-transparent text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#12AEB5] focus:outline-none focus:ring-2 focus:ring-[#12AEB5]/20 font-mono-tabular transition-colors"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="sr-only">
                  পাসওয়ার্ড
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    name="password"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="পাসওয়ার্ড লিখুন"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full pl-11 pr-12 py-3 min-h-[48px] text-sm rounded-full bg-[#F4F6F8] border border-transparent text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#12AEB5] focus:outline-none focus:ring-2 focus:ring-[#12AEB5]/20 transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    aria-label={showLoginPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-700 rounded-full"
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loginLoading}
                  className="w-full py-3.5 px-6 min-h-[48px] bg-[#12AEB5] hover:bg-[#0E969D] text-white text-sm font-semibold rounded-full shadow-md shadow-[#12AEB5]/25 transition-colors disabled:opacity-60"
                >
                  {loginLoading ? 'যাচাই করা হচ্ছে...' : 'লগইন করুন'}
                </button>
              </div>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegisterSubmit} noValidate className="space-y-3.5">
              <div className="text-center mb-4">
                <h2 className="text-2xl font-bold text-slate-900">নিবন্ধন</h2>
                <p className="mt-1 text-xs text-slate-500">
                  ইতিমধ্যে একাউন্ট আছে?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setRegError(null);
                    }}
                    className="font-semibold text-[#12AEB5] hover:text-[#0C8E96] underline-offset-2 hover:underline"
                  >
                    লগইন করুন
                  </button>
                </p>
              </div>

              {regError && (
                <div
                  role="alert"
                  className="rounded-2xl p-3 bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{regError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-full-name" className="sr-only">
                    পূর্ণ নাম
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-full-name"
                      type="text"
                      placeholder="পূর্ণ নাম *"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full pl-11 pr-4 py-2.5 min-h-[44px] text-sm rounded-full bg-[#F4F6F8] border border-transparent text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#12AEB5] focus:outline-none focus:ring-2 focus:ring-[#12AEB5]/20"
                      required
                    />
                  </div>
                  {fieldErrors.full_name && (
                    <p className="mt-1 px-3 text-[11px] text-red-600">{fieldErrors.full_name}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="reg-display-name" className="sr-only">
                    ডিসপ্লে নাম (ঐচ্ছিক)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-display-name"
                      type="text"
                      placeholder="ডিসপ্লে নাম (ঐচ্ছিক)"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full pl-11 pr-4 py-2.5 min-h-[44px] text-sm rounded-full bg-[#F4F6F8] border border-transparent text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#12AEB5] focus:outline-none focus:ring-2 focus:ring-[#12AEB5]/20"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="reg-phone" className="sr-only">
                    মোবাইল নাম্বার
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-phone"
                      type="tel"
                      placeholder="মোবাইল নাম্বার *"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      className="w-full pl-11 pr-4 py-2.5 min-h-[44px] text-xs sm:text-sm rounded-full bg-[#F4F6F8] border border-transparent text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#12AEB5] focus:outline-none focus:ring-2 focus:ring-[#12AEB5]/20 font-mono-tabular"
                      required
                    />
                  </div>
                  {fieldErrors.phone_number && (
                    <p className="mt-1 px-3 text-[11px] text-red-600">
                      {fieldErrors.phone_number}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="reg-gender" className="sr-only">
                    জেন্ডার
                  </label>
                  <div className="relative">
                    <Users className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="reg-gender"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full pl-11 pr-4 py-2.5 min-h-[44px] text-sm rounded-full bg-[#F4F6F8] border border-transparent text-slate-900 focus:bg-white focus:border-[#12AEB5] focus:outline-none focus:ring-2 focus:ring-[#12AEB5]/20"
                    >
                      {GENDER_OPTIONS.map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-blood" className="sr-only">
                    রক্তের গ্রুপ
                  </label>
                  <div className="relative">
                    <Droplets className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="reg-blood"
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value)}
                      className="w-full pl-11 pr-4 py-2.5 min-h-[44px] text-sm rounded-full bg-[#F4F6F8] border border-transparent text-slate-900 focus:bg-white focus:border-[#12AEB5] focus:outline-none focus:ring-2 focus:ring-[#12AEB5]/20"
                    >
                      {BLOOD_GROUP_OPTIONS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-union" className="sr-only">
                    ইউনিয়ন নির্বাচন
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="reg-union"
                      value={unionId}
                      onChange={(e) => setUnionId(e.target.value)}
                      disabled={unionsLoading || !supabaseConfigured}
                      className="w-full pl-11 pr-4 py-2.5 min-h-[44px] text-sm rounded-full bg-[#F4F6F8] border border-transparent text-slate-900 focus:bg-white focus:border-[#12AEB5] focus:outline-none focus:ring-2 focus:ring-[#12AEB5]/20 disabled:opacity-60"
                    >
                      <option value="">
                        {unionsLoading ? 'ইউনিয়ন লোড হচ্ছে...' : 'ইউনিয়ন নির্বাচন *'}
                      </option>
                      {unions.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.serial_no !== null ? `${u.serial_no}. ` : ''}
                          {u.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {(fieldErrors.union_id || unionsError) && (
                    <p className="mt-1 px-3 text-[11px] text-red-600">
                      {fieldErrors.union_id || unionsError}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="reg-school" className="sr-only">
                    স্কুল নির্বাচন
                  </label>
                  <div className="relative">
                    <School className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="reg-school"
                      value={schoolId}
                      onChange={(e) => setSchoolId(e.target.value)}
                      disabled={!unionId || schoolsLoading || !supabaseConfigured}
                      className="w-full pl-11 pr-4 py-2.5 min-h-[44px] text-sm rounded-full bg-[#F4F6F8] border border-transparent text-slate-900 focus:bg-white focus:border-[#12AEB5] focus:outline-none focus:ring-2 focus:ring-[#12AEB5]/20 disabled:opacity-60"
                    >
                      <option value="">
                        {!unionId
                          ? 'আগে ইউনিয়ন বেছে নিন *'
                          : schoolsLoading
                          ? 'স্কুল লোড হচ্ছে...'
                          : schools.length === 0
                          ? 'কোনো স্কুল পাওয়া যায়নি'
                          : 'স্কুল নির্বাচন *'}
                      </option>
                      {schools.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.school_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {(fieldErrors.school_id || schoolsError) && (
                    <p className="mt-1 px-3 text-[11px] text-red-600">
                      {fieldErrors.school_id || schoolsError}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-password" className="sr-only">
                    পাসওয়ার্ড
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-password"
                      type={showRegPassword ? 'text' : 'password'}
                      placeholder="পাসওয়ার্ড (৬+ অক্ষর) *"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full pl-11 pr-11 py-2.5 min-h-[44px] text-sm rounded-full bg-[#F4F6F8] border border-transparent text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#12AEB5] focus:outline-none focus:ring-2 focus:ring-[#12AEB5]/20"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((prev) => !prev)}
                      aria-label={showRegPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700"
                    >
                      {showRegPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="mt-1 px-3 text-[11px] text-red-600">{fieldErrors.password}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="reg-confirm-password" className="sr-only">
                    কনফার্ম পাসওয়ার্ড
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-confirm-password"
                      type={showRegPassword ? 'text' : 'password'}
                      placeholder="কনফার্ম পাসওয়ার্ড *"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full pl-11 pr-4 py-2.5 min-h-[44px] text-sm rounded-full bg-[#F4F6F8] border border-transparent text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#12AEB5] focus:outline-none focus:ring-2 focus:ring-[#12AEB5]/20"
                      required
                    />
                  </div>
                  {fieldErrors.confirm_password && (
                    <p className="mt-1 px-3 text-[11px] text-red-600">
                      {fieldErrors.confirm_password}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={regLoading}
                  className="w-full py-3.5 px-6 min-h-[48px] bg-[#12AEB5] hover:bg-[#0E969D] text-white text-sm font-semibold rounded-full shadow-md shadow-[#12AEB5]/25 transition-colors disabled:opacity-60"
                >
                  {regLoading ? 'আবেদন পাঠানো হচ্ছে...' : 'নিবন্ধন আবেদন জমা দিন'}
                </button>
              </div>
            </form>
          )}

          {mode === 'pending_success' && (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-teal-50 text-[#12AEB5] flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">নিবন্ধন আবেদন সম্পন্ন</h2>
              <p className="text-sm text-slate-700 max-w-sm mx-auto leading-relaxed font-medium">
                {pendingMessage}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="px-8 py-3 min-h-[46px] bg-[#12AEB5] hover:bg-[#0E969D] text-white text-sm font-semibold rounded-full shadow-md shadow-[#12AEB5]/25 transition-colors"
                >
                  লগইন পাতায় ফিরে যান
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
