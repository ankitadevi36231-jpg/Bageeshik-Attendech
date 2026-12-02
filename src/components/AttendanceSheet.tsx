import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Phone,
  RotateCcw,
  Search,
  Send,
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
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { StudentAvatar } from './StudentAvatar.tsx';

interface AttendanceSheetProps {
  teacher: TeacherProfile;
  initialDate?: string;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
  onSubmitted: () => void;
}

export function AttendanceSheet({
  teacher,
  initialDate,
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

  const [selections, setSelections] = useState<Record<string, AttendanceStatus | undefined>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStudentsLoading(true);
    setStudentsError(null);

    apiRequest<{ students: SchoolStudentRow[] }>('/api/teacher/students')
      .then((res) => {
        if (!cancelled) {
          setStudents(res.students);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStudentsError(
            err instanceof Error ? err.message : 'শিক্ষার্থীদের তালিকা লোড করা যায়নি।'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setStudentsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [teacher.school_id]);

  function checkSessionForDate(dateStr: string) {
    if (!dateStr) return;
    setSessionLoading(true);
    setExistingSession(null);
    setExistingRecords([]);

    apiRequest<{
      exists: boolean;
      session?: AttendanceSessionSummary;
      records?: AttendanceRecordItem[];
    }>(`/api/teacher/attendance/session?date=${encodeURIComponent(dateStr)}`)
      .then((res) => {
        if (res.exists && res.session) {
          setExistingSession(res.session);
          setExistingRecords(res.records ?? []);
        } else {
          setExistingSession(null);
          setExistingRecords([]);
          setSelections({});
        }
      })
      .catch((err) => {
        onShowToast(
          'error',
          err instanceof Error ? err.message : 'তারিখের সেশন যাচাই করা যায়নি।'
        );
      })
      .finally(() => {
        setSessionLoading(false);
      });
  }

  useEffect(() => {
    checkSessionForDate(selectedDate);
  }, [selectedDate]);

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

  async function handleConfirmSubmit() {
    if (!summary.isComplete || !selectedDate) return;
    setSubmitting(true);
    try {
      const payloadRecords: Record<string, AttendanceStatus> = {};
      for (const id of studentIds) {
        const st = selections[id];
        if (st) payloadRecords[id] = st;
      }

      await apiRequest('/api/teacher/attendance/submit', {
        method: 'POST',
        body: JSON.stringify({
          attendance_date: selectedDate,
          records: payloadRecords,
        }),
      });

      setConfirmOpen(false);
      onShowToast('success', 'শুক্রবারের হাজিরা সফলভাবে সংরক্ষণ করা হয়েছে।');
      checkSessionForDate(selectedDate);
      onSubmitted();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DUPLICATE_SESSION') {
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

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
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
        </section>
      )}

      {/* Active Roll-Call Sheet */}
      {!studentsLoading && !sessionLoading && !studentsError && !existingSession && (
        <section className="space-y-4">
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
                  <Send className="w-4 h-4" />
                  <span>হাজিরা জমা দিন</span>
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={confirmOpen}
        title="হাজিরা জমা নিশ্চিত করুন"
        description={`${teacher.school_name}-এর ${formatBengaliDate(
          selectedDate
        )} তারিখের হাজিরা স্থায়ীভাবে সংরক্ষণ করা হবে।`}
        confirmLabel="হ্যাঁ, জমা দিন"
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
    </div>
  );
}
