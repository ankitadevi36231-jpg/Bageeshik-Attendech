import {
  CalendarCheck2,
  Download,
  History,
  Home,
  LogOut,
  User,
  WifiOff,
} from 'lucide-react';
import type { TeacherProfile } from '../shared/types.ts';
import { toBengaliNumber } from '../shared/attendance.ts';

const BAGISHIK_LOGO_URL = 'https://i.postimg.cc/SK2kSqgd/Screenshot-20261128-211346.jpg';

export type DashboardTab = 'overview' | 'attendance' | 'history' | 'profile' | 'download';

interface DashboardShellProps {
  teacher: TeacherProfile;
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  onLogout: () => void;
  loggingOut: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  children: React.ReactNode;
}

export function DashboardShell({
  teacher,
  activeTab,
  onSelectTab,
  onLogout,
  loggingOut,
  isOnline,
  pendingSyncCount,
  children,
}: DashboardShellProps) {
  const teacherDisplayName = teacher.display_name || teacher.full_name;
  const teacherInitial = teacherDisplayName.trim().slice(0, 1) || 'শ';

  return (
    <div className="min-h-screen flex flex-col">
      {/* Unified Responsive Top Header (Royal Indigo on Mobile, Frosted Ice-Blue on Desktop) */}
      <header className="sticky top-0 z-30 bg-gradient-to-r from-[#684EF0] via-[#5239E0] to-[#4127C7] lg:bg-none lg:bg-[#F7FAFF]/95 lg:backdrop-blur-md lg:border-b lg:border-[#D4DFF2] text-white lg:text-[#131B3A] px-4 lg:px-8 h-14 lg:h-16 flex items-center justify-between gap-4 shadow-sm lg:shadow-none">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={BAGISHIK_LOGO_URL}
            alt="বাগীশিক লোগো"
            className="w-8 h-8 lg:w-9 lg:h-9 rounded-full object-cover border border-white/60 lg:border-[#D4DFF2] bg-white shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm lg:text-[15px] font-bold truncate">
              বাগীশিক Attendance Portal
            </p>
            <p className="hidden lg:block text-xs text-slate-500 truncate">
              {teacher.union_name} · {teacher.school_name}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {!isOnline && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/25 lg:bg-amber-100 text-amber-100 lg:text-amber-800 text-[11px] font-semibold">
              <WifiOff className="w-3 h-3" />
              <span className="hidden sm:inline">অফলাইন</span>
            </span>
          )}

          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/14 lg:bg-[#EDF2FA] text-xs font-semibold">
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-full bg-[#28C2F5] lg:bg-[#543CE2] text-white text-[11px] font-bold flex items-center justify-center shrink-0"
            >
              {teacherInitial}
            </span>
            <span className="truncate max-w-[140px]">{teacherDisplayName}</span>
          </div>

          <button
            type="button"
            disabled={loggingOut}
            onClick={onLogout}
            aria-label="লগআউট করুন"
            className="flex items-center gap-1.5 px-3.5 py-1.5 lg:px-4 lg:py-2 min-h-[36px] text-xs font-semibold text-white lg:text-[#131B3A] bg-white/15 hover:bg-white/25 lg:bg-[#EDF2FA] lg:hover:bg-red-50 lg:hover:text-red-700 rounded-full transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{loggingOut ? 'লগআউট...' : 'লগআউট'}</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 px-4 py-5 pb-28 sm:px-6 lg:px-8 lg:py-7 lg:pb-32 max-w-5xl w-full mx-auto">
        {children}
      </main>

      {/* Floating Dark Bottom Navigation Bar with Protruding Center Royal-Indigo Circle */}
      <div className="fixed bottom-3 sm:bottom-5 inset-x-0 z-40 px-3 sm:px-4 pointer-events-none">
        <nav
          aria-label="প্রধান নেভিগেশন"
          className="pointer-events-auto max-w-[440px] mx-auto bg-[#1B1C20] rounded-[22px] h-[64px] px-2 grid grid-cols-5 items-center shadow-[0_18px_40px_-10px_rgba(13,20,48,0.48)] border border-white/5"
        >
          {/* Slot 1: Home / Overview */}
          <button
            type="button"
            onClick={() => onSelectTab('overview')}
            aria-current={activeTab === 'overview' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 transition-colors ${
              activeTab === 'overview'
                ? 'text-[#4B74FF]'
                : 'text-[#A0A6B5] hover:text-white'
            }`}
          >
            <Home
              className="w-5 h-5"
              fill={activeTab === 'overview' ? 'currentColor' : 'none'}
            />
            <span className="text-[11px] font-semibold leading-none">হোম</span>
          </button>

          {/* Slot 2: History */}
          <button
            type="button"
            onClick={() => onSelectTab('history')}
            aria-current={activeTab === 'history' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 transition-colors ${
              activeTab === 'history'
                ? 'text-[#4B74FF]'
                : 'text-[#A0A6B5] hover:text-white'
            }`}
          >
            <History className="w-5 h-5" />
            <span className="text-[11px] font-semibold leading-none">ইতিহাস</span>
          </button>

          {/* Slot 3: Center Protruding Circular Attendance Action Button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => onSelectTab('attendance')}
              aria-label="শুক্রবার হাজিরা নিন"
              aria-current={activeTab === 'attendance' ? 'page' : undefined}
              className={`-mt-7 w-[62px] h-[62px] rounded-full bg-[#5B3DF5] hover:bg-[#4F32DF] text-white border-[5px] flex items-center justify-center transition-all active:scale-95 shadow-[0_10px_24px_-4px_rgba(91,61,245,0.6)] ${
                activeTab === 'attendance'
                  ? 'border-[#DCE4FF] ring-2 ring-[#5B3DF5]/40'
                  : 'border-[#BCC8FA]'
              }`}
            >
              <CalendarCheck2 className="w-6 h-6" />
            </button>
          </div>

          {/* Slot 4: Profile */}
          <button
            type="button"
            onClick={() => onSelectTab('profile')}
            aria-current={activeTab === 'profile' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 transition-colors ${
              activeTab === 'profile'
                ? 'text-[#4B74FF]'
                : 'text-[#A0A6B5] hover:text-white'
            }`}
          >
            <User
              className="w-5 h-5"
              fill={activeTab === 'profile' ? 'currentColor' : 'none'}
            />
            <span className="text-[11px] font-semibold leading-none">প্রোফাইল</span>
          </button>

          {/* Slot 5: App Download / Offline Sync */}
          <button
            type="button"
            onClick={() => onSelectTab('download')}
            aria-current={activeTab === 'download' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 py-1.5 transition-colors ${
              activeTab === 'download'
                ? 'text-[#4B74FF]'
                : 'text-[#A0A6B5] hover:text-white'
            }`}
          >
            <Download className="w-5 h-5" />
            <span className="text-[11px] font-semibold leading-none">ডাউনলোড</span>
            {pendingSyncCount > 0 && (
              <span
                aria-label={`${toBengaliNumber(pendingSyncCount)}টি অফলাইন হাজিরা সিঙ্কের অপেক্ষায়`}
                className="absolute top-1 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#28C2F5] text-[#0E1635] text-[10px] font-bold flex items-center justify-center"
              >
                {toBengaliNumber(pendingSyncCount)}
              </span>
            )}
          </button>
        </nav>
      </div>
    </div>
  );
}
