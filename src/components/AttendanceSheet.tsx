import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  CloudOff,
  Edit3,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  formatBengaliDate,
  formatBengaliMonthYear,
  getCurrentDhakaDate,
  getDefaultFridayForMonth,
  getFridaysInMonth,
  padTwo,
  summarizeAttendance,
  toBengaliNumber,
} from '../shared/attendance.ts';
import type {
  AttendanceRecordItem,
  AttendanceSessionSummary,
  AttendanceStatus,
  SchoolStudentRow,
  TeacherProfile,
} from '../shared/types.ts';
import { ApiError, apiRequest } from '../utils/api.ts';
import {
  enqueueOfflineAttendance,
  getQueuedAttendanceForDate,
  isNetworkFailureError,
  loadCachedHistory,
  loadCachedStudents,
  loadOfflineAttendanceQueue,
  makeQueueItemId,
  removeQueuedAttendance,
  saveCachedStudents,
  saveOfflineAttendanceQueue,
  type OfflineAttendanceQueueItem,
} from '../utils/offlineAttendance.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { StudentAvatar } from './StudentAvatar.tsx';

interface AttendanceSheetProps {
  teacher: TeacherProfile;
  initialDate?: string;
  isOnline: boolean;
  offlineQueue: OfflineAttendanceQueueItem[];
  syncVersion: number;
  onQueueUpdated: () => Promise<void> | void;
  onSyncNow: () => void;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
  onSubmitted: () => void;
}

export function AttendanceSheet({
  teacher,
  initialDate,
  isOnline,
  offlineQueue,
  syncVersion,
  onQueueUpdated,
  onSyncNow,
  onShowToast,
  onSubmitted,
}: AttendanceSheetProps) {
  const dhakaToday = useMemo(() => getCurrentDhakaDate(), []);
  const initialYear = initialDate ? Number(initialDate.slice(0, 4)) : dhakaToday.year;
  const initialMonth = initialDate ? Number(initialDate.slice(5, 7)) : dhakaToday.month;

  const [selectedMonth, setSelectedMonth] = useState(
    `${initialYear}-${padTwo(initialMonth)}`
  );
  const [selectedDate, setSelectedDate] = useState(() => {
    if (initialDate) return initialDate;
    return getDefaultFridayForMonth(dhakaToday.year, dhakaToday.month, dhakaToday.dateStr);
  });

  const fridaysInSelectedMonth = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split('-');
    return getFridaysInMonth(Number(yStr), Number(mStr));
  }, [selectedMonth]);

  const [students, setStudents] = useState<SchoolStudentRow[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsError, setStudentsError] = useState<string | null>(null);

  const [sessionLoading, setSessionLoading] = useState(true);
  const [existingSession, setExistingSession] = useState<AttendanceSessionSummary | null>(null);
  const [existingRecords, setExistingRecords] = useState<AttendanceRecordItem[]>([]);
  const [teacherDeleted, setTeacherDeleted] = useState(false);

  const [monthSessionCount, setMonthSessionCount] = useState(0);
  const [deleteMonthOpen, setDeleteMonthOpen] = useState(false);
  const [deletingMonth, setDeletingMonth] = useState(false);

  const [selections, setSelections] = useState<Record<string, AttendanceStatus | undefined>>({});
  const [editingQueuedDate, setEditingQueuedDate] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const queuedItem = useMemo(
    () => getQueuedAttendanceForDate(offlineQueue, teacher.school_id, selectedDate),
    [offlineQueue, teacher.school_id, selectedDate]
  );

  useEffect(() => {
    let cancelled = false;
    setStudentsLoading(true);
    setStudentsError(null);

    async function loadStudents() {
      if (!isOnline) {
        const cached = await loadCachedStudents(teacher.school_id);
        if (!cancelled) {
          if (cached) {
            setStudents(cached);
          } else {
            setStudentsError(
              'অফলাইনে ব্যবহারের জন্য এখনো শিক্ষার্থীর তালিকা সংরক্ষিত হয়নি। অনলাইনে এসে একবার পেজটি খুলুন।'
            );
          }
          setStudentsLoading(false);
        }
        return;
      }

      try {
        const res = await apiRequest<{ students: SchoolStudentRow[] }>('/api/teacher/students');
        await saveCachedStudents(teacher.school_id, res.students);
        if (!cancelled) {
          setStudents(res.students);
        }
      } catch (err) {
        if (isNetworkFailureError(err)) {
          const cached = await loadCachedStudents(teacher.school_id);
          if (!cancelled) {
            if (cached) {
              setStudents(cached);
            } else {
              setStudentsError(
                'ইন্টারনেট সংযোগ না থাকায় শিক্ষার্থীর তালিকা লোড করা যায়নি।'
              );
            }
          }
        } else if (!cancelled) {
          setStudentsError(
            err instanceof Error ? err.message : 'শিক্ষার্থীদের তালিকা লোড করা যায়নি।'
          );
        }
      } finally {
        if (!cancelled) setStudentsLoading(false);
      }
    }

    loadStudents();

    return () => {
      cancelled = true;
    };
  }, [teacher.school_id, isOnline]);

  function refreshMonthSessionCount(monthStr: string) {
    if (!monthStr) return;
    if (!isOnline) {
      loadCachedHistory(teacher.school_id, monthStr).then((cached) => {
        setMonthSessionCount(cached ? cached.length : 0);
      });
      return;
    }
    apiRequest<{ sessions: AttendanceSessionSummary[] }>(
      `/api/teacher/attendance/history?month=${encodeURIComponent(monthStr)}`
    )
      .then((res) => setMonthSessionCount(res.sessions.length))
      .catch(() => setMonthSessionCount(0));
  }

  async function findCachedSessionForDate(
    dateStr: string
  ): Promise<AttendanceSessionSummary | null> {
    const monthStr = dateStr.slice(0, 7);
    const allCached =
      (await loadCachedHistory(teacher.school_id, '')) ??
      (await loadCachedHistory(teacher.school_id, monthStr));
    if (!allCached) return null;
    return allCached.find((s) => s.attendance_date === dateStr) ?? null;
  }

  function checkSessionForDate(dateStr: string) {
    if (!dateStr) return;
    setSessionLoading(true);
    setExistingSession(null);
    setExistingRecords([]);
    setTeacherDeleted(false);
    setEditingQueuedDate(null);

    if (!isOnline) {
      findCachedSessionForDate(dateStr)
        .then((cachedSess) => {
          if (cachedSess) {
            setExistingSession(cachedSess);
            setExistingRecords([]);
          } else {
            setExistingSession(null);
            setExistingRecords([]);
            setSelections({});
          }
        })
        .finally(() => setSessionLoading(false));
      return;
    }

    apiRequest<{
      exists: boolean;
      teacherDeleted?: boolean;
      session?: AttendanceSessionSummary;
      records?: AttendanceRecordItem[];
    }>(`/api/teacher/attendance/session?date=${encodeURIComponent(dateStr)}`)
      .then((res) => {
        if (res.exists && res.session) {
          setExistingSession(res.session);
          setExistingRecords(res.records ?? []);
          setTeacherDeleted(false);
        } else {
          setExistingSession(null);
          setExistingRecords([]);
          setTeacherDeleted(Boolean(res.teacherDeleted));
          setSelections({});
        }
      })
      .catch(async (err) => {
        if (isNetworkFailureError(err)) {
          const cachedSess = await findCachedSessionForDate(dateStr);
          if (cachedSess) {
            setExistingSession(cachedSess);
            setExistingRecords([]);
          } else {
            setExistingSession(null);
            setExistingRecords([]);
            setSelections({});
          }
        } else {
          onShowToast(
            'error',
            err instanceof Error ? err.message : 'তারিখের সেশন যাচাই করা যায়নি।'
          );
        }
      })
      .finally(() => {
        setSessionLoading(false);
      });
  }

  useEffect(() => {
    checkSessionForDate(selectedDate);
  }, [selectedDate, syncVersion, isOnline]);

  useEffect(() => {
    refreshMonthSessionCount(selectedMonth);
  }, [selectedMonth, teacher.school_id, syncVersion, isOnline]);

  function handleMonthChange(newMonth: string) {
    setSelectedMonth(newMonth);
    const [yStr, mStr] = newMonth.split('-');
    const nextFriday = getDefaultFridayForMonth(
      Number(yStr),
      Number(mStr),
      dhakaToday.dateStr
    );
    if (nextFriday) {
      setSelectedDate(nextFriday);
    }
  }

  const studentIds = useMemo(() => students.map((s) => s.id), [students]);
  const summary = useMemo(
    () => summarizeAttendance(studentIds, selections),
    [studentIds, selections]
  );

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        (s.guardian_phone ?? '').toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  function markStudent(studentId: string, status: AttendanceStatus) {
    setSelections((prev) => ({
      ...prev,
      [studentId]: status,
    }));
  }

  function handleMarkAllPresent() {
    const next: Record<string, AttendanceStatus> = {};
    for (const s of students) {
      next[s.id] = 'present';
    }
    setSelections(next);
  }

  function handleResetSelections() {
    setSelections({});
  }

  async function saveCurrentSelectionOffline(payloadRecords: Record<string, AttendanceStatus>) {
    await enqueueOfflineAttendance({
      id: makeQueueItemId(teacher.school_id, selectedDate),
      schoolId: teacher.school_id,
      teacherId: teacher.id,
      teacherName: teacher.display_name || teacher.full_name,
      attendanceDate: selectedDate,
      records: payloadRecords,
      counts: {
        total: summary.total,
        present: summary.present,
        absent: summary.absent,
        leave: summary.leave,
      },
      queuedAt: new Date().toISOString(),
      status: 'pending',
    });
    await onQueueUpdated();
    setEditingQueuedDate(null);
    setConfirmOpen(false);
    onShowToast(
      'success',
      'হাজিরাটি অফলাইনে সংরক্ষণ করা হয়েছে। ইন্টারনেট সংযোগ ফিরলেই মূল অ্যাডমিন প্যানেলে জমা হয়ে যাবে।'
    );
    onSubmitted();
  }

  async function handleConfirmSubmit() {
    if (!summary.isComplete || !selectedDate) return;
    setSubmitting(true);
    try {
      const payloadRecords: Record<string, AttendanceStatus> = {};
      for (const id of studentIds) {
        const st = selections[id];
        if (st) payloadRecords[id] = st;
      }

      if (!isOnline) {
        await saveCurrentSelectionOffline(payloadRecords);
        return;
      }

      await apiRequest('/api/teacher/attendance/submit', {
        method: 'POST',
        body: JSON.stringify({
          attendance_date: selectedDate,
          records: payloadRecords,
        }),
      });

      // Clear any matching queued entry if teacher edited and submitted online
      const currentQueue = await loadOfflineAttendanceQueue();
      const cleaned = removeQueuedAttendance(currentQueue, teacher.school_id, selectedDate);
      if (cleaned.length !== currentQueue.length) {
        await saveOfflineAttendanceQueue(cleaned);
        await onQueueUpdated();
      }

      setEditingQueuedDate(null);
      setConfirmOpen(false);
      onShowToast('success', 'শুক্রবারের হাজিরা সফলভাবে সংরক্ষণ করা হয়েছে।');
      checkSessionForDate(selectedDate);
      refreshMonthSessionCount(selectedMonth);
      onSubmitted();
    } catch (err) {
      if (isNetworkFailureError(err)) {
        const payloadRecords: Record<string, AttendanceStatus> = {};
        for (const id of studentIds) {
          const st = selections[id];
          if (st) payloadRecords[id] = st;
        }
        await saveCurrentSelectionOffline(payloadRecords);
      } else if (
        err instanceof ApiError &&
        (err.code === 'DUPLICATE_SESSION' || err.code === 'TEACHER_DELETED_SESSION')
      ) {
        setConfirmOpen(false);
        onShowToast('error', err.message);
        checkSessionForDate(selectedDate);
      } else {
        onShowToast(
          'error',
          err instanceof Error ? err.message : 'হাজিরা জমা দিতে সমস্যা হয়েছে।'
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDeleteMonth() {
    if (!selectedMonth) return;
    setDeletingMonth(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        `/api/teacher/attendance/month?month=${encodeURIComponent(selectedMonth)}`,
        { method: 'DELETE' }
      );
      setDeleteMonthOpen(false);
      onShowToast('success', res.message);
      checkSessionForDate(selectedDate);
      refreshMonthSessionCount(selectedMonth);
    } catch (err) {
      onShowToast(
        'error',
        err instanceof Error ? err.message : 'মাসের হাজিরা মুছে ফেলতে সমস্যা হয়েছে।'
      );
    } finally {
      setDeletingMonth(false);
    }
  }

  const [yNum, mNum] = selectedMonth.split('-').map(Number);

  return (
    <div className="space-y-6">
      {/* Schedule Header & Tall Pill Friday Selector matching Right Reference Screen */}
      <section className="ice-card rounded-[30px] p-5 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {teacher.school_name} · সকল শিক্ষার্থী ({toBengaliNumber(students.length)} জন)
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#131B3A]">
              {formatBengaliMonthYear(yNum, mNum)}
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
            <div>
              <label htmlFor="attendance-month" className="sr-only">
                মাস নির্বাচন করুন
              </label>
              <input
                id="attendance-month"
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) handleMonthChange(e.target.value);
                }}
                className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-full bg-white border border-[#D4DFF2] text-[#131B3A] font-mono-tabular focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15"
              />
            </div>

            <div className="min-w-[235px]">
              <label htmlFor="attendance-friday-select" className="sr-only">
                শুক্রবার নির্বাচন করুন
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-[#543CE2] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="attendance-friday-select"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full appearance-none pl-11 pr-9 py-2.5 min-h-[44px] text-sm font-semibold rounded-full bg-white border border-[#D4DFF2] text-[#131B3A] focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15"
                >
                  {fridaysInSelectedMonth.map((f) => (
                    <option key={f.dateStr} value={f.dateStr}>
                      {f.shortLabelBn}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {monthSessionCount > 0 && isOnline && (
              <button
                type="button"
                onClick={() => setDeleteMonthOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-full transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>এই মাসের হাজিরা মুছুন</span>
              </button>
            )}
          </div>
        </div>

        {/* Tall Vertical Pill Friday Selector (matching 12 Wed / 13 Thu / 14 Fri pills) */}
        <div className="mt-6 flex items-center gap-3 overflow-x-auto pb-1">
          {fridaysInSelectedMonth.map((f) => {
            const active = f.dateStr === selectedDate;
            const dayNum = Number(f.dateStr.slice(8, 10));
            return (
              <button
                key={f.dateStr}
                type="button"
                onClick={() => setSelectedDate(f.dateStr)}
                className={`min-w-[74px] px-4 py-3.5 rounded-full flex flex-col items-center justify-center gap-1 transition-all shrink-0 ${
                  active
                    ? 'bg-[#543CE2] text-white shadow-lg shadow-[#543CE2]/30'
                    : 'bg-white text-[#131B3A] border border-[#DCE5F5] hover:border-[#543CE2]/50'
                }`}
              >
                <span className="text-lg font-bold font-mono-tabular leading-none">
                  {toBengaliNumber(dayNum)}
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    active ? 'text-white/85' : 'text-slate-500'
                  }`}
                >
                  শুক্র
                </span>
              </button>
            );
          })}
        </div>

        {/* Subtle Coral-Red Active Timeline Marker from Right Reference Screen */}
        <div aria-hidden="true" className="mt-5 flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 ring-4 ring-red-100 shrink-0" />
          <span className="h-[1.5px] flex-1 bg-red-400/70 rounded-full" />
        </div>
      </section>

      {(studentsLoading || sessionLoading) && (
        <div className="white-ice-card rounded-[24px] p-8 text-center text-sm text-slate-500">
          শিক্ষার্থী ও হাজিরার তথ্য লোড হচ্ছে...
        </div>
      )}

      {!studentsLoading && studentsError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-[24px] p-5 text-sm text-red-900 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <p>{studentsError}</p>
        </div>
      )}

      {/* Existing Session (Duplicate Prevention & Read-only View) */}
      {!studentsLoading && !sessionLoading && existingSession && (
        <section className="space-y-4">
          <div className="indigo-royal-gradient rounded-[26px] p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg shadow-[#4127C7]/20">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#28C2F5] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-white">
                  এই শুক্রবারের হাজিরা ইতিমধ্যে জমা দেওয়া হয়েছে
                </h2>
                <p className="mt-1 text-sm text-white/85">
                  তারিখ: {formatBengaliDate(existingSession.attendance_date)}
                  {existingSession.created_by_name
                    ? ` · জমা দিয়েছেন: ${existingSession.created_by_name}`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 text-sm font-mono-tabular shrink-0">
              <span className="text-[#86EFAC] font-bold">
                উপস্থিত: {toBengaliNumber(existingSession.counts.present)}
              </span>
              <span className="text-[#FCA5A5] font-bold">
                অনুপস্থিত: {toBengaliNumber(existingSession.counts.absent)}
              </span>
              <span className="text-[#7DD3FC] font-bold">
                ছুটি: {toBengaliNumber(existingSession.counts.leave)}
              </span>
            </div>
          </div>

          {existingRecords.length > 0 ? (
            <div className="white-ice-card rounded-[26px] overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E3EBF7] flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#131B3A]">
                  জমাকৃত হাজিরা তালিকা ({toBengaliNumber(existingRecords.length)} জন)
                </h3>
              </div>
              <div className="divide-y divide-[#EEF3FA]">
                {existingRecords.map((rec) => {
                  const statusLabel =
                    rec.attendance_status === 'present'
                      ? 'উপস্থিত'
                      : rec.attendance_status === 'absent'
                      ? 'অনুপস্থিত'
                      : 'ছুটি';
                  const statusClasses =
                    rec.attendance_status === 'present'
                      ? 'bg-emerald-50 text-emerald-700'
                      : rec.attendance_status === 'absent'
                      ? 'bg-red-50 text-red-700'
                      : 'bg-[#ECE8FF] text-[#4C33DB]';

                  return (
                    <div
                      key={rec.id}
                      className="px-6 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <StudentAvatar
                          name={rec.student_name ?? 'শিক্ষার্থী'}
                          photoUrl={rec.photo_url}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#131B3A] truncate">
                            {rec.student_name}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono-tabular">ID: {rec.student_id}</span>
                            {rec.guardian_phone && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">
                                  অভিভাবক: {rec.guardian_phone}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`px-3.5 py-1.5 text-xs font-semibold rounded-full shrink-0 ${statusClasses}`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="white-ice-card rounded-[24px] p-5 text-xs text-slate-500 text-center">
              অফলাইন মোডে সংরক্ষিত সারাংশ দেখানো হচ্ছে। বিস্তারিত তালিকা দেখতে ইন্টারনেট সংযোগ চালু করুন।
            </div>
          )}
        </section>
      )}

      {/* Deleted by Teacher for this Friday */}
      {!studentsLoading && !sessionLoading && !existingSession && teacherDeleted && (
        <div className="white-ice-card rounded-[26px] p-8 text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-full bg-red-50 text-red-600 flex items-center justify-center">
            <Trash2 className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-[#131B3A]">
            এই তারিখের হাজিরা পোর্টাল থেকে মুছে ফেলা হয়েছে
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {formatBengaliDate(selectedDate)} তারিখের হাজিরা আপনার তালিকা থেকে মুছে ফেলা হয়েছে।
            অন্য কোনো নতুন শুক্রবার নির্বাচন করে হাজিরা নিতে পারেন।
          </p>
        </div>
      )}

      {/* Offline Queued Attendance Summary Card */}
      {!studentsLoading &&
        !sessionLoading &&
        !existingSession &&
        !teacherDeleted &&
        queuedItem &&
        editingQueuedDate !== selectedDate && (
          <section className="space-y-4">
            <div className="rounded-[26px] p-5 bg-amber-50 border border-amber-200 text-amber-950 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <CloudOff className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#131B3A]">
                    এই শুক্রবারের হাজিরা অফলাইনে সংরক্ষিত আছে
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    তারিখ: {formatBengaliDate(queuedItem.attendanceDate)} · ইন্টারনেট সংযোগ
                    পেলেই স্বয়ংক্রিয়ভাবে মূল অ্যাডমিন প্যানেলে জমা হয়ে যাবে।
                  </p>
                  <p className="mt-1.5 text-xs font-bold font-mono-tabular text-[#131B3A]">
                    উপস্থিত: {toBengaliNumber(queuedItem.counts.present)} · অনুপস্থিত:{' '}
                    {toBengaliNumber(queuedItem.counts.absent)} · ছুটি:{' '}
                    {toBengaliNumber(queuedItem.counts.leave)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelections(queuedItem.records);
                    setEditingQueuedDate(selectedDate);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-[#131B3A] bg-white hover:bg-[#EDF2FA] border border-[#D4DFF2] rounded-full transition-colors whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>তথ্য পরিবর্তন করুন</span>
                </button>

                {isOnline && (
                  <button
                    type="button"
                    onClick={onSyncNow}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[#543CE2] hover:bg-[#4127C7] rounded-full shadow-md shadow-[#543CE2]/25 transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>এখনই সার্ভারে পাঠান</span>
                  </button>
                )}
              </div>
            </div>

            {students.length > 0 && (
              <div className="white-ice-card rounded-[26px] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E3EBF7]">
                  <h3 className="text-sm font-bold text-[#131B3A]">
                    অফলাইনে সংরক্ষিত তালিকা ({toBengaliNumber(students.length)} জন)
                  </h3>
                </div>
                <div className="divide-y divide-[#EEF3FA]">
                  {students.map((st) => {
                    const status = queuedItem.records[st.id];
                    const statusLabel =
                      status === 'present'
                        ? 'উপস্থিত'
                        : status === 'absent'
                        ? 'অনুপস্থিত'
                        : status === 'leave'
                        ? 'ছুটি'
                        : '—';
                    const statusClasses =
                      status === 'present'
                        ? 'bg-emerald-50 text-emerald-700'
                        : status === 'absent'
                        ? 'bg-red-50 text-red-700'
                        : 'bg-[#ECE8FF] text-[#4C33DB]';

                    return (
                      <div
                        key={st.id}
                        className="px-6 py-3.5 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <StudentAvatar
                            name={st.name}
                            photoUrl={st.photo_url}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#131B3A] truncate">
                              {st.name}
                            </p>
                            <p className="text-xs text-slate-500 font-mono-tabular">
                              ID: {st.id}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-3.5 py-1.5 text-xs font-semibold rounded-full shrink-0 ${statusClasses}`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

      {/* Active Roll-Call Sheet */}
      {!studentsLoading &&
        !sessionLoading &&
        !studentsError &&
        !existingSession &&
        !teacherDeleted &&
        (!queuedItem || editingQueuedDate === selectedDate) && (
        <section className="space-y-4">
          {!isOnline && (
            <div className="rounded-[22px] px-4 py-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-center gap-2.5">
              <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                আপনি বর্তমানে অফলাইনে আছেন। এখান থেকে হাজিরা জমা দিলে ডিভাইসে সংরক্ষণ হয়ে থাকবে এবং নেট ফিরলে স্বয়ংক্রিয়ভাবে মূল অ্যাডমিন প্যানেলে চলে যাবে।
              </span>
            </div>
          )}

          {students.length === 0 ? (
            <div className="white-ice-card rounded-[26px] p-8 text-center">
              <p className="text-base font-bold text-[#131B3A]">
                এই স্কুলে এখনো কোনো শিক্ষার্থী যুক্ত করা হয়নি
              </p>
              <p className="mt-1 text-sm text-slate-500">
                মূল বাগীশিক অ্যাডমিন প্যানেল থেকে শিক্ষার্থী যুক্ত হলে এখানে স্বয়ংক্রিয়ভাবে
                তালিকা দেখাবে।
              </p>
            </div>
          ) : (
            <>
              {/* Live Summary Bar */}
              <div className="white-ice-card rounded-[26px] p-5">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="rounded-2xl bg-[#EDF2FA] px-4 py-3">
                    <p className="text-xs font-medium text-slate-500">মোট শিক্ষার্থী</p>
                    <p className="mt-0.5 text-lg font-bold text-[#131B3A] font-mono-tabular">
                      {toBengaliNumber(summary.total)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-emerald-50 px-4 py-3">
                    <p className="text-xs font-medium text-emerald-800">উপস্থিত (Present)</p>
                    <p className="mt-0.5 text-lg font-bold text-emerald-700 font-mono-tabular">
                      {toBengaliNumber(summary.present)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-red-50 px-4 py-3">
                    <p className="text-xs font-medium text-red-800">অনুপস্থিত (Absent)</p>
                    <p className="mt-0.5 text-lg font-bold text-red-700 font-mono-tabular">
                      {toBengaliNumber(summary.absent)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#ECE8FF] px-4 py-3">
                    <p className="text-xs font-medium text-[#4C33DB]">ছুটি (Leave)</p>
                    <p className="mt-0.5 text-lg font-bold text-[#4C33DB] font-mono-tabular">
                      {toBengaliNumber(summary.leave)}
                    </p>
                  </div>
                  <div
                    className={`col-span-2 sm:col-span-1 rounded-2xl px-4 py-3 ${
                      summary.unmarked === 0 ? 'bg-[#E6F8FE]' : 'bg-amber-50'
                    }`}
                  >
                    <p
                      className={`text-xs font-medium ${
                        summary.unmarked === 0 ? 'text-[#0369A1]' : 'text-amber-800'
                      }`}
                    >
                      বাকি আছে
                    </p>
                    <p
                      className={`mt-0.5 text-lg font-bold font-mono-tabular ${
                        summary.unmarked === 0 ? 'text-[#0284C7]' : 'text-amber-700'
                      }`}
                    >
                      {toBengaliNumber(summary.unmarked)}
                    </p>
                  </div>
                </div>

                {/* Search + Bulk Actions */}
                <div className="mt-4 pt-4 border-t border-[#E3EBF7] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="নাম, আইডি বা অভিভাবকের নাম্বার দিয়ে খুঁজুন..."
                      aria-label="শিক্ষার্থী খুঁজুন"
                      className="w-full pl-11 pr-4 py-2.5 min-h-[44px] text-sm rounded-full bg-[#EDF2FA] border border-transparent text-[#131B3A] placeholder:text-slate-400 focus:bg-white focus:border-[#543CE2] focus:outline-none focus:ring-2 focus:ring-[#543CE2]/15"
                    />
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleMarkAllPresent}
                      className="flex-1 sm:flex-initial px-5 py-2.5 min-h-[44px] text-xs font-semibold text-white bg-[#543CE2] hover:bg-[#4127C7] rounded-full shadow-md shadow-[#543CE2]/20 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <CheckCheck className="w-4 h-4" />
                      <span>সকলকে উপস্থিত চিহ্নিত করুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetSelections}
                      aria-label="নির্বাচন রিসেট করুন"
                      className="px-4 py-2.5 min-h-[44px] text-xs font-semibold text-[#131B3A] bg-[#EDF2FA] hover:bg-[#DCE6F6] rounded-full transition-colors flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>রিসেট</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Unified Student Cards */}
              <div className="space-y-3">
                {filteredStudents.length === 0 ? (
                  <div className="white-ice-card rounded-[24px] p-8 text-center text-sm text-slate-500">
                    আপনার অনুসন্ধানের সাথে মিলে এমন কোনো শিক্ষার্থী পাওয়া যায়নি।
                  </div>
                ) : (
                  filteredStudents.map((student, index) => {
                    const currentStatus = selections[student.id];

                    return (
                      <div
                        key={student.id}
                        className="white-ice-card rounded-[22px] p-4 sm:px-6 sm:py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-[#543CE2]/40 transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span className="w-6 text-xs font-mono-tabular text-slate-400 shrink-0">
                            {toBengaliNumber(index + 1)}.
                          </span>
                          <StudentAvatar
                            name={student.name}
                            photoUrl={student.photo_url}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="text-base font-bold text-[#131B3A] truncate">
                              {student.name}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                              <span className="font-mono-tabular">
                                আইডি: {student.id}
                              </span>
                              {student.class_name && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{student.class_name}</span>
                                </>
                              )}
                              {student.guardian_phone && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <a
                                    href={`tel:${student.guardian_phone}`}
                                    className="inline-flex items-center gap-1 text-slate-600 hover:text-[#543CE2] font-mono-tabular"
                                  >
                                    <Phone className="w-3 h-3" />
                                    <span>{student.guardian_phone}</span>
                                  </a>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* 3 Clear Tap-Friendly Attendance Buttons */}
                        <div
                          role="group"
                          aria-label={`${student.name}-এর হাজিরা`}
                          className="grid grid-cols-3 gap-2 md:w-[330px] shrink-0"
                        >
                          <button
                            type="button"
                            onClick={() => markStudent(student.id, 'present')}
                            aria-pressed={currentStatus === 'present'}
                            className={`px-3 py-2.5 min-h-[44px] rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                              currentStatus === 'present'
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'bg-[#EDF2FA] text-[#131B3A] hover:bg-emerald-50 hover:text-emerald-800'
                            }`}
                          >
                            উপস্থিত
                          </button>

                          <button
                            type="button"
                            onClick={() => markStudent(student.id, 'absent')}
                            aria-pressed={currentStatus === 'absent'}
                            className={`px-3 py-2.5 min-h-[44px] rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                              currentStatus === 'absent'
                                ? 'bg-red-600 text-white shadow-sm'
                                : 'bg-[#EDF2FA] text-[#131B3A] hover:bg-red-50 hover:text-red-800'
                            }`}
                          >
                            অনুপস্থিত
                          </button>

                          <button
                            type="button"
                            onClick={() => markStudent(student.id, 'leave')}
                            aria-pressed={currentStatus === 'leave'}
                            className={`px-3 py-2.5 min-h-[44px] rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                              currentStatus === 'leave'
                                ? 'bg-[#543CE2] text-white shadow-sm'
                                : 'bg-[#EDF2FA] text-[#131B3A] hover:bg-[#ECE8FF] hover:text-[#4C33DB]'
                            }`}
                          >
                            ছুটি
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Submit Footer Card */}
              <div className="white-ice-card rounded-[26px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-[#131B3A]">
                    তারিখ: {formatBengaliDate(selectedDate)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {summary.isComplete
                      ? 'সকল শিক্ষার্থীর হাজিরা নির্বাচিত হয়েছে। এখন জমা দিতে পারেন।'
                      : `জমা দিতে আরও ${toBengaliNumber(summary.unmarked)} জন শিক্ষার্থীর হাজিরা নির্বাচন করুন।`}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!summary.isComplete}
                  onClick={() => setConfirmOpen(true)}
                  className="px-7 py-3 min-h-[46px] indigo-royal-gradient hover:opacity-95 text-white text-sm font-semibold rounded-full shadow-lg shadow-[#543CE2]/25 transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:bg-none disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed"
                >
                  {isOnline ? <Send className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
                  <span>{isOnline ? 'হাজিরা জমা দিন' : 'অফলাইনে জমা রাখুন'}</span>
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={confirmOpen}
        title={isOnline ? 'হাজিরা জমা নিশ্চিত করুন' : 'অফলাইনে সংরক্ষণ নিশ্চিত করুন'}
        description={
          isOnline
            ? `${teacher.school_name}-এর ${formatBengaliDate(
                selectedDate
              )} তারিখের হাজিরা স্থায়ীভাবে সংরক্ষণ করা হবে।`
            : `ইন্টারনেট না থাকায় ${teacher.school_name}-এর ${formatBengaliDate(
                selectedDate
              )} তারিখের হাজিরা ডিভাইসে জমা রাখা হবে এবং নেট ফিরলেই স্বয়ংক্রিয়ভাবে সার্ভারে পাঠানো হবে।`
        }
        confirmLabel={isOnline ? 'হ্যাঁ, জমা দিন' : 'হ্যাঁ, অফলাইনে রাখুন'}
        isSubmitting={submitting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmSubmit}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
          <div className="rounded-2xl bg-[#EDF2FA] p-2.5">
            <p className="text-[11px] font-medium text-slate-500">মোট</p>
            <p className="text-base font-bold text-[#131B3A] font-mono-tabular">
              {toBengaliNumber(summary.total)}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50 p-2.5">
            <p className="text-[11px] font-medium text-emerald-800">উপস্থিত</p>
            <p className="text-base font-bold text-emerald-700 font-mono-tabular">
              {toBengaliNumber(summary.present)}
            </p>
          </div>
          <div className="rounded-2xl bg-red-50 p-2.5">
            <p className="text-[11px] font-medium text-red-800">অনুপস্থিত</p>
            <p className="text-base font-bold text-red-700 font-mono-tabular">
              {toBengaliNumber(summary.absent)}
            </p>
          </div>
          <div className="rounded-2xl bg-[#ECE8FF] p-2.5">
            <p className="text-[11px] font-medium text-[#4C33DB]">ছুটি</p>
            <p className="text-base font-bold text-[#4C33DB] font-mono-tabular">
              {toBengaliNumber(summary.leave)}
            </p>
          </div>
        </div>
      </ConfirmDialog>

      {/* Confirm Month Deletion Dialog */}
      <ConfirmDialog
        open={deleteMonthOpen}
        tone="danger"
        title="মাসের হাজিরা মুছে ফেলা নিশ্চিত করুন"
        description={`${teacher.school_name}-এর ${formatBengaliMonthYear(
          yNum,
          mNum
        )} মাসের মোট ${toBengaliNumber(
          monthSessionCount
        )}টি শুক্রবারের হাজিরা আপনার পোর্টাল তালিকা থেকে মুছে ফেলা হবে।`}
        confirmLabel="হ্যাঁ, মুছে ফেলুন"
        submittingLabel="মুছে ফেলা হচ্ছে..."
        isSubmitting={deletingMonth}
        onCancel={() => setDeleteMonthOpen(false)}
        onConfirm={handleConfirmDeleteMonth}
      />
    </div>
  );
}
