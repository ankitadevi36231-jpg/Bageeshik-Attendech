import {
  CalendarCheck2,
  History,
  LayoutDashboard,
  LogOut,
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

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-teal-100/80 z-30 shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
          <img
            src={BAGISHIK_LOGO_URL}
            alt="বাগীশিক লোগো"
            className="w-10 h-10 rounded-full object-cover border border-teal-100 bg-white shrink-0 shadow-sm"
          />
          <span className="text-[15px] font-bold leading-snug tracking-tight text-slate-900">
            বাগীশিক Attendance Portal
          </span>
        </div>

        <div className="px-5 py-4 border-b border-slate-100">
          <p className="text-xs font-medium text-slate-400">অনুমোদিত স্কুল</p>
          <p className="mt-1 text-sm font-bold text-slate-900 leading-snug">
            {teacher.school_name}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 truncate">{teacher.union_name}</p>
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
                    ? 'bg-[#12AEB5] text-white shadow-sm shadow-[#12AEB5]/25'
                    : 'text-slate-600 hover:bg-[#F4F6F8] hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-white' : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3">
          <div className="px-2">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {teacherDisplayName}
            </p>
            <p className="text-xs text-slate-500 font-mono-tabular">
              {teacher.phone_number}
            </p>
          </div>
          <button
            type="button"
            disabled={loggingOut}
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-slate-700 bg-[#F4F6F8] hover:bg-red-50 hover:text-red-700 rounded-full transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{loggingOut ? 'লগআউট হচ্ছে...' : 'নিরাপদ লগআউট'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header (compact, <= 56px, cyan-teal branded) */}
      <header className="lg:hidden sticky top-0 z-30 teal-header-gradient text-white px-4 h-14 flex items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={BAGISHIK_LOGO_URL}
            alt="বাগীশিক লোগো"
            className="w-8 h-8 rounded-full object-cover border border-white/40 bg-white shrink-0"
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
          className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 rounded-full transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>লগআউট</span>
        </button>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Desktop Context Top Bar */}
        <div className="hidden lg:flex bg-white/85 backdrop-blur-md border-b border-teal-100/80 px-8 h-16 items-center justify-between gap-8 sticky top-0 z-20">
          <div className="flex items-center gap-2 text-sm text-slate-500 min-w-0">
            <span className="truncate">{teacher.union_name}</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-slate-900 truncate">
              {teacher.school_name}
            </span>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <span className="text-sm text-slate-600 whitespace-nowrap">
              শিক্ষক: <strong className="text-slate-900">{teacherDisplayName}</strong>
            </span>
            {activeTab !== 'attendance' && (
              <button
                type="button"
                onClick={() => onSelectTab('attendance')}
                className="px-5 py-2 text-xs font-semibold bg-[#12AEB5] hover:bg-[#0E969D] text-white rounded-full shadow-sm shadow-[#12AEB5]/20 transition-colors whitespace-nowrap shrink-0"
              >
                শুক্রবার হাজিরা নিন
              </button>
            )}
          </div>
        </div>

        <main className="flex-1 px-4 py-5 pb-24 lg:px-8 lg:py-7 lg:pb-10 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="মোবাইল নেভিগেশন"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-teal-100 grid grid-cols-4 h-[60px]"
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
                active ? 'text-[#12AEB5]' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[84px]">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
