import {
  CalendarCheck2,
  History,
  LayoutDashboard,
  LogOut,
  Plus,
  UserCircle2,
} from 'lucide-react';
import type { TeacherProfile } from '../shared/types.ts';

const BAGISHIK_LOGO_URL = 'https://i.postimg.cc/SK2kSqgd/Screenshot-20261128-211346.jpg';

export type DashboardTab = 'overview' | 'attendance' | 'history' | 'profile';

interface DashboardShellProps {
  teacher: TeacherProfile;
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  onLogout: () => void;
  loggingOut: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: DashboardTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
  { id: 'attendance', label: 'শুক্রবার হাজিরা', icon: CalendarCheck2 },
  { id: 'history', label: 'হাজিরার ইতিহাস', icon: History },
  { id: 'profile', label: 'প্রোফাইল', icon: UserCircle2 },
];

export function DashboardShell({
  teacher,
  activeTab,
  onSelectTab,
  onLogout,
  loggingOut,
  children,
}: DashboardShellProps) {
  const teacherDisplayName = teacher.display_name || teacher.full_name;
  const teacherInitial = teacherDisplayName.trim().slice(0, 1) || 'শ';

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Sidebar: Deep Royal Indigo matching Middle Screen */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 indigo-royal-gradient text-white z-30 shadow-xl shadow-[#2C1B88]/20 overflow-hidden">
        <div className="px-5 py-5 border-b border-white/15 flex items-center gap-3">
          <img
            src={BAGISHIK_LOGO_URL}
            alt="বাগীশিক লোগো"
            className="w-10 h-10 rounded-full object-cover border-2 border-white/70 bg-white shrink-0 shadow-sm"
          />
          <span className="text-[15px] font-bold leading-snug tracking-tight text-white">
            বাগীশিক Attendance Portal
          </span>
        </div>

        <div className="px-4 py-4 border-b border-white/10">
          <div className="rounded-2xl bg-white/12 border border-white/15 p-3.5 backdrop-blur-xs">
            <p className="text-[11px] font-semibold text-white/75">অনুমোদিত স্কুল</p>
            <p className="mt-1 text-sm font-bold text-white leading-snug">
              {teacher.school_name}
            </p>
            <p className="mt-0.5 text-xs text-white/75 truncate">{teacher.union_name}</p>
          </div>
        </div>

        <nav aria-label="প্রধান নেভিগেশন" className="flex-1 px-3 py-4 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 min-h-[44px] rounded-full text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#4127C7] shadow-md'
                    : 'text-white/85 hover:bg-white/12 hover:text-white'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[#543CE2]' : 'text-white/75'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/15 space-y-3">
          <div className="flex items-center gap-2.5 px-1">
            <div
              aria-hidden="true"
              className="w-9 h-9 rounded-full bg-[#28C2F5] text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-sm"
            >
              {teacherInitial}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {teacherDisplayName}
              </p>
              <p className="text-xs text-white/75 font-mono-tabular">
                {teacher.phone_number}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loggingOut}
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-white/14 hover:bg-red-500/80 rounded-full transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{loggingOut ? 'লগআউট হচ্ছে...' : 'নিরাপদ লগআউট'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header (Royal Indigo matching Middle Reference Screen, <= 56px) */}
      <header className="lg:hidden sticky top-0 z-30 indigo-royal-gradient text-white px-4 h-14 flex items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={BAGISHIK_LOGO_URL}
            alt="বাগীশিক লোগো"
            className="w-8 h-8 rounded-full object-cover border border-white/60 bg-white shrink-0"
          />
          <span className="text-sm font-bold text-white truncate">
            বাগীশিক Attendance Portal
          </span>
        </div>
        <button
          type="button"
          disabled={loggingOut}
          onClick={onLogout}
          aria-label="লগআউট করুন"
          className="flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] text-xs font-semibold text-white bg-white/15 hover:bg-white/25 rounded-full transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>লগআউট</span>
        </button>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Desktop Top Bar */}
        <div className="hidden lg:flex bg-[#F7FAFF]/90 backdrop-blur-md border-b border-[#D4DFF2] px-8 h-16 items-center justify-between gap-8 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <div
              aria-hidden="true"
              className="w-9 h-9 rounded-full bg-[#ECE8FF] border border-[#D4C8FF] text-[#4E37E2] font-bold text-sm flex items-center justify-center shrink-0"
            >
              {teacherInitial}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#131B3A] truncate">
                {teacherDisplayName}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {teacher.union_name} · {teacher.school_name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeTab !== 'attendance' && (
              <button
                type="button"
                onClick={() => onSelectTab('attendance')}
                className="px-5 py-2.5 text-xs font-semibold bg-[#543CE2] hover:bg-[#4127C7] text-white rounded-full shadow-md shadow-[#543CE2]/25 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>শুক্রবার হাজিরা নিন</span>
              </button>
            )}
          </div>
        </div>

        <main className="flex-1 px-4 py-5 pb-24 lg:px-8 lg:py-7 lg:pb-10 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (Deep Royal Indigo bar with Cyan active accent matching Middle Screen) */}
      <nav
        aria-label="মোবাইল নেভিগেশন"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#4329CA]/95 backdrop-blur-md border-t border-white/15 grid grid-cols-4 h-[60px] items-center px-2 text-white"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                active ? 'text-[#28C2F5]' : 'text-white/75 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[82px]">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
