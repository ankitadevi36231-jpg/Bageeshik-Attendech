import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppDownloadView } from './components/AppDownloadView.tsx';
import { AttendanceHistory } from './components/AttendanceHistory.tsx';
import { AttendanceSheet } from './components/AttendanceSheet.tsx';
import { AuthView } from './components/AuthView.tsx';
import { DashboardOverview } from './components/DashboardOverview.tsx';
import { DashboardShell, type DashboardTab } from './components/DashboardShell.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { ToastContainer, type ToastMessage } from './components/Toast.tsx';
import { toBengaliNumber } from './shared/attendance.ts';
import type {
  AttendanceSessionSummary,
  SchoolStudentRow,
  TeacherProfile,
} from './shared/types.ts';
import { apiRequest } from './utils/api.ts';
import {
  clearCachedTeacherProfile,
  getQueuedItemsForSchool,
  isNetworkFailureError,
  loadCachedTeacherProfile,
  loadOfflineAttendanceQueue,
  saveCachedHistory,
  saveCachedStudents,
  saveCachedTeacherProfile,
  syncOfflineAttendanceQueue,
  type OfflineAttendanceQueueItem,
} from './utils/offlineAttendance.ts';
import { useOnlineStatus, usePWAInstall } from './utils/usePWAInstall.ts';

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

  const pwaInstall = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [offlineQueue, setOfflineQueue] = useState<OfflineAttendanceQueueItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncVersion, setSyncVersion] = useState(0);
  const syncInFlightRef = useRef(false);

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

  const refreshOfflineQueue = useCallback(async () => {
    const queue = await loadOfflineAttendanceQueue();
    setOfflineQueue(queue);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const storedQueue = await loadOfflineAttendanceQueue();
      if (!cancelled) {
        setOfflineQueue(storedQueue);
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const cached = await loadCachedTeacherProfile();
        if (!cancelled) {
          setTeacher(cached);
          setInitializing(false);
        }
        return;
      }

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
              if (sessionRes.authenticated && sessionRes.teacher) {
                setTeacher(sessionRes.teacher);
                await saveCachedTeacherProfile(sessionRes.teacher);
              } else {
                setTeacher(null);
                await clearCachedTeacherProfile();
              }
            }
          } catch (err) {
            if (!cancelled) {
              if (isNetworkFailureError(err)) {
                const cached = await loadCachedTeacherProfile();
                setTeacher(cached);
              } else {
                setTeacher(null);
              }
            }
          }
        }
      } catch (err) {
        if (!cancelled && isNetworkFailureError(err)) {
          const cached = await loadCachedTeacherProfile();
          setTeacher(cached);
        }
      } finally {
        if (!cancelled) setInitializing(false);
      }
    }

    bootstrap();

    return () => {
      cancelled = true;
    };
  }, []);

  const schoolPendingItems = useMemo(() => {
    if (!teacher) return [];
    return getQueuedItemsForSchool(offlineQueue, teacher.school_id);
  }, [offlineQueue, teacher]);

  const handleSyncOfflineQueue = useCallback(
    async (manualTrigger = false) => {
      if (!teacher || !isOnline || syncInFlightRef.current) return;

      const currentQueue = await loadOfflineAttendanceQueue();
      const pendingForSchool = getQueuedItemsForSchool(currentQueue, teacher.school_id);
      if (pendingForSchool.length === 0) {
        setOfflineQueue(currentQueue);
        return;
      }

      syncInFlightRef.current = true;
      setSyncing(true);
      try {
        const result = await syncOfflineAttendanceQueue(teacher.school_id);
        setOfflineQueue(result.queue);

        if (result.syncedDates.length > 0 || result.skippedDates.length > 0) {
          setSyncVersion((v) => v + 1);
        }

        if (result.syncedDates.length > 0) {
          showToast(
            'success',
            `অফলাইনে সংরক্ষিত ${toBengaliNumber(
              result.syncedDates.length
            )}টি হাজিরা মূল সার্ভারে জমা সম্পন্ন হয়েছে।`
          );
        } else if (result.authRequired) {
          showToast(
            'error',
            'অফলাইন হাজিরা পাঠাতে অনুগ্রহ করে পুনরায় লগইন করুন।'
          );
        } else if (manualTrigger && result.remainingCount > 0) {
          showToast(
            'error',
            'কিছু অফলাইন হাজিরা এখনো পাঠানো যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।'
          );
        }
      } finally {
        syncInFlightRef.current = false;
        setSyncing(false);
      }
    },
    [teacher, isOnline, showToast]
  );

  // Auto-sync queued attendance when internet is available, window gains focus, or tab becomes visible
  useEffect(() => {
    if (!teacher || !isOnline) return;
    if (schoolPendingItems.length > 0) {
      handleSyncOfflineQueue(false);
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleSyncOfflineQueue(false);
      }
    };
    const onFocus = () => {
      handleSyncOfflineQueue(false);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [teacher, isOnline, schoolPendingItems.length, handleSyncOfflineQueue]);

  // Pre-warm offline student list & session history whenever authenticated & online
  useEffect(() => {
    if (!teacher || !isOnline) return;
    let cancelled = false;
    const schoolId = teacher.school_id;

    apiRequest<{ students: SchoolStudentRow[] }>('/api/teacher/students')
      .then((res) => {
        if (!cancelled) return saveCachedStudents(schoolId, res.students);
      })
      .catch(() => {
        // Silent background cache warm-up
      });

    apiRequest<{ sessions: AttendanceSessionSummary[] }>('/api/teacher/attendance/history')
      .then((res) => {
        if (!cancelled) return saveCachedHistory(schoolId, '', res.sessions);
      })
      .catch(() => {
        // Silent background cache warm-up
      });

    return () => {
      cancelled = true;
    };
  }, [teacher?.school_id, isOnline, syncVersion]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      if (!isNetworkFailureError(err)) {
        showToast('error', 'লগআউট করতে সমস্যা হয়েছে।');
        setLoggingOut(false);
        return;
      }
    }

    await clearCachedTeacherProfile();
    setTeacher(null);
    setActiveTab('overview');
    showToast('info', 'সফলভাবে লগআউট সম্পন্ন হয়েছে।');
    setLoggingOut(false);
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
          pwaInstall={pwaInstall}
          onLoginSuccess={(loggedInTeacher) => {
            setTeacher(loggedInTeacher);
            saveCachedTeacherProfile(loggedInTeacher);
            refreshOfflineQueue();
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
          isOnline={isOnline}
          pendingSyncCount={schoolPendingItems.length}
        >
          {activeTab === 'overview' && (
            <DashboardOverview
              teacher={teacher}
              isOnline={isOnline}
              pendingSyncCount={schoolPendingItems.length}
              syncVersion={syncVersion}
              onStartAttendance={(dateStr) => {
                setAttendanceInitialDate(dateStr);
                setActiveTab('attendance');
              }}
              onOpenHistory={() => setActiveTab('history')}
              onOpenDownload={() => setActiveTab('download')}
            />
          )}

          {activeTab === 'attendance' && (
            <AttendanceSheet
              teacher={teacher}
              initialDate={attendanceInitialDate}
              isOnline={isOnline}
              offlineQueue={offlineQueue}
              syncVersion={syncVersion}
              onQueueUpdated={refreshOfflineQueue}
              onSyncNow={() => handleSyncOfflineQueue(true)}
              onShowToast={showToast}
              onSubmitted={() => {
                // Keep teacher on sheet to view submitted or offline-queued summary
              }}
            />
          )}

          {activeTab === 'history' && (
            <AttendanceHistory
              teacher={teacher}
              isOnline={isOnline}
              syncVersion={syncVersion}
              onShowToast={showToast}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              teacher={teacher}
              onLogout={handleLogout}
              loggingOut={loggingOut}
            />
          )}

          {activeTab === 'download' && (
            <AppDownloadView
              pwaInstall={pwaInstall}
              isOnline={isOnline}
              pendingItems={schoolPendingItems}
              syncing={syncing}
              onSyncNow={() => handleSyncOfflineQueue(true)}
              onShowToast={showToast}
            />
          )}
        </DashboardShell>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
