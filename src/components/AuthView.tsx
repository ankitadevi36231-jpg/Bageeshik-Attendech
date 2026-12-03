import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Download,
  Droplets,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  Phone,
  School,
  Share,
  Smartphone,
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
import type { PWAInstallState } from '../utils/usePWAInstall.ts';

interface AuthViewProps {
  supabaseConfigured: boolean;
  pwaInstall?: PWAInstallState;
  onLoginSuccess: (teacher: TeacherProfile) => void;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const BAGISHIK_LOGO_URL = 'https://i.postimg.cc/SK2kSqgd/Screenshot-20261128-211346.jpg';

export function AuthView({
  supabaseConfigured,
  pwaInstall,
  onLoginSuccess,
  onShowToast,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'pending_success'>('login');
  const [showInstallGuide, setShowInstallGuide] = useState(false);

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
    'আপনার আবেদনটি যাচাই ও অনুমোদনের জন্য জমা নেওয়া হয়েছে। অনুমোদন সম্পন্ন হলেই লগইন করতে পারবেন।'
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
        res.message ||
          'আপনার আবেদনটি যাচাই ও অনুমোদনের জন্য জমা নেওয়া হয়েছে। অনুমোদন সম্পন্ন হলেই লগইন করতে পারবেন।'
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

  const cardWidthClass = mode === 'register' ? 'max-w-[580px]' : 'max-w-[450px]';

  return (
    <div className="min-h-screen flex items-center justify-center p-0 sm:p-6">
      <main
        className={`w-full ${cardWidthClass} min-h-screen sm:min-h-0 sm:rounded-[34px] overflow-hidden shadow-[0_26px_65px_-22px_rgba(24,33,82,0.22)] border border-[#D4DFF2]/85 bg-[#F8FBFF] flex flex-col transition-all`}
      >
        {/* Cool Ice-White Top with Bauhaus Geometric Circle Art matching Left Reference Screen */}
        <div className="px-7 pt-7 pb-5 flex items-center justify-between gap-4 border-b border-[#E3EBF7]">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <img
                src={BAGISHIK_LOGO_URL}
                alt="বাগীশিক লোগো"
                className="w-9 h-9 rounded-full object-cover border-2 border-white shadow-sm bg-white shrink-0"
              />
              <span className="text-sm font-bold tracking-tight text-[#131B3A]">
                বাগীশিক Attendance Portal
              </span>
            </div>
            <h1 className="mt-3.5 text-xl sm:text-2xl font-bold leading-snug text-[#131B3A]">
              {mode === 'login'
                ? 'আপনার একাউন্টে লগইন করুন'
                : mode === 'register'
                ? 'নতুন শিক্ষক একাউন্ট তৈরি করুন'
                : 'আবেদন পাঠানো হয়েছে'}
            </h1>
          </div>

          {/* Animated Gita Upadesh Artwork Showcase */}
          <div className="relative w-24 h-28 sm:w-28 sm:h-32 shrink-0 flex items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#543CE2]/35 via-[#F59E0B]/45 to-[#22B8F0]/35 blur-md animate-aura-pulse pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full border border-dashed border-[#F59E0B]/45 animate-aura-spin pointer-events-none"
            />
            <div className="relative w-full h-full rounded-[24px] p-[2.5px] bg-gradient-to-br from-[#F59E0B] via-[#684EF0] to-[#22B8F0] shadow-[0_12px_28px_-8px_rgba(84,60,226,0.45)] animate-divine-float">
              <div className="w-full h-full rounded-[21px] overflow-hidden bg-[#FFF8EB]">
                <img
                  src="/assets/aistudio/image_dfa97cdf.png"
                  alt="শ্রীকৃষ্ণ ও অর্জুনের গীতা উপদেশ"
                  className="w-full h-full object-cover object-top animate-divine-image select-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Crisp White Form Area */}
        <div className="flex-1 bg-white px-6 sm:px-8 pt-6 pb-8">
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
              <div className="mb-5">
                <h2 className="text-2xl font-bold text-[#131B3A]">লগইন</h2>
                <p className="mt-1 text-xs text-slate-500">
                  একাউন্ট নেই?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setLoginError(null);
                    }}
                    className="font-semibold text-[#543CE2] hover:text-[#3E27C4] underline-offset-2 hover:underline"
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
                  <Phone className="w-4 h-4 text-[#543CE2]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-phone"
                    name="phone_number"
                    type="tel"
                    autoComplete="tel"
                    placeholder="মোবাইল নাম্বার (01XXXXXXXXX)"
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
                    className="w-full pl-11 pr-4 py-3 min-h-[48px] text-sm rounded-full bg-[#EDF2FA] border border-transparent text-[#131B3A] placeholder:text-slate-400 focus:bg-white focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15 font-mono-tabular transition-colors"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="sr-only">
                  পাসওয়ার্ড
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#543CE2]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    name="password"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="পাসওয়ার্ড লিখুন"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full pl-11 pr-12 py-3 min-h-[48px] text-sm rounded-full bg-[#EDF2FA] border border-transparent text-[#131B3A] placeholder:text-slate-400 focus:bg-white focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15 transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    aria-label={showLoginPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-[#131B3A] rounded-full"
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
                  className="w-full py-3.5 px-6 min-h-[48px] indigo-royal-gradient hover:opacity-95 text-white text-sm font-semibold rounded-full shadow-lg shadow-[#543CE2]/25 transition-all disabled:opacity-60"
                >
                  {loginLoading ? 'যাচাই করা হচ্ছে...' : 'লগইন করুন'}
                </button>
              </div>

              {pwaInstall && !pwaInstall.isInstalled && (
                <div className="pt-3 border-t border-[#E3EBF7]">
                  <button
                    type="button"
                    onClick={async () => {
                      if (pwaInstall.isInstallable) {
                        const res = await pwaInstall.install();
                        if (res === 'accepted') {
                          onShowToast('success', 'অ্যাপটি আপনার ডিভাইসে ইনস্টল হচ্ছে।');
                          return;
                        }
                      }
                      setShowInstallGuide((prev) => !prev);
                    }}
                    className="w-full py-2.5 px-4 min-h-[42px] bg-[#EDF2FA] hover:bg-[#E1E9F7] text-[#131B3A] text-xs font-semibold rounded-full transition-colors flex items-center justify-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5 text-[#543CE2]" />
                    <span>ফোনে অ্যাপ ডাউনলোড ও ইনস্টল করুন (Android / iOS)</span>
                  </button>

                  {showInstallGuide && (
                    <div className="mt-3 rounded-2xl bg-[#F4F7FD] border border-[#DCE5F5] p-3.5 text-xs text-slate-600 space-y-2">
                      <p className="font-bold text-[#131B3A] flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-[#543CE2]" />
                        <span>ইনস্টল করার নিয়ম</span>
                      </p>
                      {pwaInstall.isIOS ? (
                        <p className="leading-relaxed flex items-start gap-1.5">
                          <Share className="w-3.5 h-3.5 text-[#543CE2] shrink-0 mt-0.5" />
                          <span>
                            Safari ব্রাউজারে <strong>Share</strong> আইকন ট্যাপ করে{' '}
                            <strong>Add to Home Screen</strong> নির্বাচন করুন।
                          </span>
                        </p>
                      ) : (
                        <p className="leading-relaxed">
                          Chrome ব্রাউজারের ডান দিকের <strong>⋮ মেনু</strong> থেকে{' '}
                          <strong>Install app</strong> বা <strong>Add to Home screen</strong>{' '}
                          নির্বাচন করুন।
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegisterSubmit} noValidate className="space-y-3.5">
              <div className="mb-4">
                <h2 className="text-2xl font-bold text-[#131B3A]">নিবন্ধন</h2>
                <p className="mt-1 text-xs text-slate-500">
                  ইতিমধ্যে একাউন্ট আছে?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setRegError(null);
                    }}
                    className="font-semibold text-[#543CE2] hover:text-[#3E27C4] underline-offset-2 hover:underline"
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
                    <User className="w-4 h-4 text-[#543CE2]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-full-name"
                      type="text"
                      placeholder="পূর্ণ নাম *"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full pl-11 pr-4 py-2.5 min-h-[44px] text-sm rounded-full bg-[#EDF2FA] border border-transparent text-[#131B3A] placeholder:text-slate-400 focus:bg-white focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15"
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
                    <User className="w-4 h-4 text-[#543CE2]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-display-name"
                      type="text"
                      placeholder="ডিসপ্লে নাম (ঐচ্ছিক)"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full pl-11 pr-4 py-2.5 min-h-[44px] text-sm rounded-full bg-[#EDF2FA] border border-transparent text-[#131B3A] placeholder:text-slate-400 focus:bg-white focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label htmlFor="reg-phone" className="sr-only">
                    মোবাইল নাম্বার
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#543CE2]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-phone"
                      type="tel"
                      placeholder="মোবাইল নাম্বার *"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 min-h-[44px] text-sm rounded-full bg-[#EDF2FA] border border-transparent text-[#131B3A] placeholder:text-slate-400 focus:bg-white focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15 font-mono-tabular"
                      required
                    />
                  </div>
                  {fieldErrors.phone_number && (
                    <p className="mt-1 px-3 text-[11px] text-red-600">
                      {fieldErrors.phone_number}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-4">
                  <label htmlFor="reg-gender" className="sr-only">
                    জেন্ডার
                  </label>
                  <div className="relative">
                    <Users className="w-4 h-4 text-[#543CE2]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="reg-gender"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full appearance-none pl-10 pr-9 py-2.5 min-h-[44px] text-sm rounded-full bg-[#EDF2FA] border border-transparent text-[#131B3A] focus:bg-white focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15"
                    >
                      {GENDER_OPTIONS.map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <label htmlFor="reg-blood" className="sr-only">
                    রক্তের গ্রুপ
                  </label>
                  <div className="relative">
                    <Droplets className="w-4 h-4 text-[#543CE2]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="reg-blood"
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value)}
                      className="w-full appearance-none pl-10 pr-8 py-2.5 min-h-[44px] text-sm rounded-full bg-[#EDF2FA] border border-transparent text-[#131B3A] focus:bg-white focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15"
                    >
                      {BLOOD_GROUP_OPTIONS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-union" className="sr-only">
                    ইউনিয়ন নির্বাচন
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-[#543CE2]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="reg-union"
                      value={unionId}
                      onChange={(e) => setUnionId(e.target.value)}
                      disabled={unionsLoading || !supabaseConfigured}
                      className="w-full appearance-none pl-10 pr-9 py-2.5 min-h-[44px] text-sm rounded-full bg-[#EDF2FA] border border-transparent text-[#131B3A] focus:bg-white focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15 disabled:opacity-60"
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
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    <School className="w-4 h-4 text-[#543CE2]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="reg-school"
                      value={schoolId}
                      onChange={(e) => setSchoolId(e.target.value)}
                      disabled={!unionId || schoolsLoading || !supabaseConfigured}
                      className="w-full appearance-none pl-10 pr-9 py-2.5 min-h-[44px] text-sm rounded-full bg-[#EDF2FA] border border-transparent text-[#131B3A] focus:bg-white focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15 disabled:opacity-60"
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
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    <Lock className="w-4 h-4 text-[#543CE2]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-password"
                      type={showRegPassword ? 'text' : 'password'}
                      placeholder="পাসওয়ার্ড (৬+ অক্ষর) *"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full pl-11 pr-11 py-2.5 min-h-[44px] text-sm rounded-full bg-[#EDF2FA] border border-transparent text-[#131B3A] placeholder:text-slate-400 focus:bg-white focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((prev) => !prev)}
                      aria-label={showRegPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-[#131B3A]"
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
                    <Lock className="w-4 h-4 text-[#543CE2]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-confirm-password"
                      type={showRegPassword ? 'text' : 'password'}
                      placeholder="কনফার্ম পাসওয়ার্ড *"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full pl-11 pr-4 py-2.5 min-h-[44px] text-sm rounded-full bg-[#EDF2FA] border border-transparent text-[#131B3A] placeholder:text-slate-400 focus:bg-white focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15"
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
                  className="w-full py-3.5 px-6 min-h-[48px] indigo-royal-gradient hover:opacity-95 text-white text-sm font-semibold rounded-full shadow-lg shadow-[#543CE2]/25 transition-all disabled:opacity-60"
                >
                  {regLoading ? 'আবেদন পাঠানো হচ্ছে...' : 'নিবন্ধন আবেদন জমা দিন'}
                </button>
              </div>
            </form>
          )}

          {mode === 'pending_success' && (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#E6F8FE] text-[#0284C7] flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-bold text-[#131B3A]">নিবন্ধন আবেদন সম্পন্ন</h2>
              <p className="text-sm text-slate-600 max-w-sm mx-auto leading-relaxed font-medium">
                {pendingMessage}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="px-8 py-3 min-h-[46px] indigo-royal-gradient hover:opacity-95 text-white text-sm font-semibold rounded-full shadow-lg shadow-[#543CE2]/25 transition-all"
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
