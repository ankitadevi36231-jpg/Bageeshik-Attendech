import { useCallback, useEffect, useState } from 'react';
import { AttendanceHistory } from './components/AttendanceHistory.tsx';
import { AttendanceSheet } from './components/AttendanceSheet.tsx';
import { AuthView } from './components/AuthView.tsx';
import { DashboardOverview } from './components/DashboardOverview.tsx';
import { DashboardShell, type DashboardTab } from './components/DashboardShell.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { ToastContainer, type ToastMessage } from './components/Toast.tsx';
import type { TeacherProfile } from './shared/types.ts';
import { apiRequest } from './utils/api.ts';

export default function App() {
  const [initializing, setInitializing] = useState(true);
  const [supabaseConfigured, setSupabaseConfigured] = useState(true);
  const [teacher, setTeacher] = useState<TeacherProfile | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [attendanceInitialDate, setAttendanceInitialDate] = useState<string | undefined>(
    undefined
  );
  const [loggingOut, setLoggingOut] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback(
    (type: 'success' | 'error' | 'info', text: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, text }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const health = await apiRequest<{ ok: boolean; supabaseConfigured: boolean }>(
          '/api/health'
        );
        if (cancelled) return;
        setSupabaseConfigured(health.supabaseConfigured);

        if (health.supabaseConfigured) {
          try {
            const sessionRes = await apiRequest<{
              authenticated: boolean;
              teacher: TeacherProfile | null;
            }>('/api/auth/session');
            if (!cancelled) {
              setTeacher(sessionRes.authenticated ? sessionRes.teacher : null);
            }
          } catch {
            if (!cancelled) setTeacher(null);
          }
        }
      } catch {
        // Network error handled silently at bootstrap
      } finally {
        if (!cancelled) setInitializing(false);
      }
    }

    bootstrap();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
      setTeacher(null);
      setActiveTab('overview');
      showToast('info', 'সফলভাবে লগআউট সম্পন্ন হয়েছে।');
    } catch {
      showToast('error', 'লগআউট করতে সমস্যা হয়েছে।');
    } finally {
      setLoggingOut(false);
    }
  }

  if (initializing) {
    return (
      <div className="min-h-screen bg-[#E8EFF9] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-2xl bg-[#543CE2] animate-pulse shadow-md shadow-[#543CE2]/25" />
          <p className="text-sm font-semibold text-[#131B3A]">
            বাগীশিক Attendance Portal লোড হচ্ছে...
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      {!teacher ? (
        <AuthView
          supabaseConfigured={supabaseConfigured}
          onLoginSuccess={(loggedInTeacher) => {
            setTeacher(loggedInTeacher);
            setActiveTab('overview');
          }}
          onShowToast={showToast}
        />
      ) : (
        <DashboardShell
          teacher={teacher}
          activeTab={activeTab}
          onSelectTab={(tab) => {
            if (tab !== 'attendance') {
              setAttendanceInitialDate(undefined);
            }
            setActiveTab(tab);
          }}
          onLogout={handleLogout}
          loggingOut={loggingOut}
        >
          {activeTab === 'overview' && (
            <DashboardOverview
              teacher={teacher}
              onStartAttendance={(dateStr) => {
                setAttendanceInitialDate(dateStr);
                setActiveTab('attendance');
              }}
              onOpenHistory={() => setActiveTab('history')}
            />
          )}

          {activeTab === 'attendance' && (
            <AttendanceSheet
              teacher={teacher}
              initialDate={attendanceInitialDate}
              onShowToast={showToast}
              onSubmitted={() => {
                // Keep teacher on sheet to view submitted read-only summary
              }}
            />
          )}

          {activeTab === 'history' && <AttendanceHistory teacher={teacher} />}

          {activeTab === 'profile' && (
            <ProfileView
              teacher={teacher}
              onLogout={handleLogout}
              loggingOut={loggingOut}
            />
          )}
        </DashboardShell>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
