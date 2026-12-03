import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ChevronDown, Eye, RefreshCw, Trash2, X } from 'lucide-react';
import {
  extractAvailableMonths,
  formatBengaliDate,
  parseYearMonth,
  toBengaliNumber,
} from '../shared/attendance.ts';
import type {
  AttendanceRecordItem,
  AttendanceSessionSummary,
  TeacherProfile,
} from '../shared/types.ts';
import { apiRequest } from '../utils/api.ts';
import {
  isNetworkFailureError,
  loadCachedHistory,
  saveCachedHistory,
} from '../utils/offlineAttendance.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { StudentAvatar } from './StudentAvatar.tsx';

interface AttendanceHistoryProps {
  teacher: TeacherProfile;
  isOnline?: boolean;
  syncVersion?: number;
  onShowToast?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function AttendanceHistory({
  teacher,
  isOnline = true,
  syncVersion = 0,
  onShowToast,
}: AttendanceHistoryProps) {
  const [monthFilter, setMonthFilter] = useState('');
  const [sessions, setSessions] = useState<AttendanceSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSession, setDetailSession] = useState<AttendanceSessionSummary | null>(null);
  const [detailRecords, setDetailRecords] = useState<AttendanceRecordItem[]>([]);

  const [selectedDeleteMonth, setSelectedDeleteMonth] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingMonth, setDeletingMonth] = useState(false);

  const loadHistory = useCallback(
    async (month: string) => {
      setLoading(true);
      setError(null);

      if (!isOnline) {
        const cached = await loadCachedHistory(teacher.school_id, month);
        if (cached) {
          setSessions(cached);
        } else {
          setError('অফলাইনে দেখানোর জন্য এখনো হাজিরার ইতিহাস সংরক্ষিত হয়নি।');
        }
        setLoading(false);
        return;
      }

      const query = month ? `?month=${encodeURIComponent(month)}` : '';
      try {
        const res = await apiRequest<{ sessions: AttendanceSessionSummary[] }>(
          `/api/teacher/attendance/history${query}`
        );
        setSessions(res.sessions);
        await saveCachedHistory(teacher.school_id, month, res.sessions);
      } catch (err) {
        if (isNetworkFailureError(err)) {
          const cached = await loadCachedHistory(teacher.school_id, month);
          if (cached) {
            setSessions(cached);
            setLoading(false);
            return;
          }
        }
        setError(
          err instanceof Error ? err.message : 'হাজিরার ইতিহাস লোড করতে ব্যর্থ হয়েছে।'
        );
      } finally {
        setLoading(false);
      }
    },
    [teacher.school_id, isOnline]
  );

  useEffect(() => {
    loadHistory(monthFilter);
  }, [monthFilter, loadHistory, syncVersion]);

  const availableMonths = useMemo(
    () => extractAvailableMonths(sessions.map((s) => s.attendance_date)),
    [sessions]
  );

  useEffect(() => {
    if (monthFilter) {
      setSelectedDeleteMonth(monthFilter);
      return;
    }
    if (availableMonths.length === 0) {
      setSelectedDeleteMonth('');
    } else if (!availableMonths.some((m) => m.monthKey === selectedDeleteMonth)) {
      setSelectedDeleteMonth(availableMonths[0].monthKey);
    }
  }, [monthFilter, availableMonths, selectedDeleteMonth]);

  const totals = useMemo(() => {
    let present = 0;
    let absent = 0;
    let leave = 0;
    for (const s of sessions) {
      present += s.counts.present;
      absent += s.counts.absent;
      leave += s.counts.leave;
    }
    return {
      sessions: sessions.length,
      present,
      absent,
      leave,
    };
  }, [sessions]);

  const activeDeleteMonthInfo = useMemo(() => {
    const key = monthFilter || selectedDeleteMonth;
    if (!key) return null;
    const found = availableMonths.find((m) => m.monthKey === key);
    if (found) return found;
    const parsed = parseYearMonth(key);
    return parsed ? { monthKey: parsed.monthKey, labelBn: parsed.labelBn, count: sessions.length } : null;
  }, [monthFilter, selectedDeleteMonth, availableMonths, sessions.length]);

  async function handleConfirmDeleteMonth() {
    if (!activeDeleteMonthInfo || activeDeleteMonthInfo.count === 0) return;
    setDeletingMonth(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        `/api/teacher/attendance/month?month=${encodeURIComponent(activeDeleteMonthInfo.monthKey)}`,
        { method: 'DELETE' }
      );
      setDeleteDialogOpen(false);
      onShowToast?.('success', res.message);
      loadHistory(monthFilter);
    } catch (err) {
      onShowToast?.(
        'error',
        err instanceof Error ? err.message : 'মাসের হাজিরা মুছে ফেলতে সমস্যা হয়েছে।'
      );
    } finally {
      setDeletingMonth(false);
    }
  }

  function openSessionDetail(sessionId: string) {
    if (!isOnline) {
      onShowToast?.('info', 'বিস্তারিত তালিকা দেখতে ইন্টারনেট সংযোগ প্রয়োজন।');
      return;
    }
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailSession(null);
    setDetailRecords([]);

    apiRequest<{
      session: AttendanceSessionSummary;
      records: AttendanceRecordItem[];
    }>(`/api/teacher/attendance/history/${encodeURIComponent(sessionId)}`)
      .then((res) => {
        setDetailSession(res.session);
        setDetailRecords(res.records);
      })
      .catch(() => {
        setDetailOpen(false);
      })
      .finally(() => setDetailLoading(false));
  }

  return (
    <div className="space-y-6">
      <section className="indigo-royal-gradient rounded-[30px] p-6 sm:p-7 text-white shadow-[0_22px_50px_-18px_rgba(44,27,136,0.4)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">
              হাজিরার ইতিহাস ও মাসিক সারসংক্ষেপ
            </h1>
            <p className="mt-1 text-sm text-white/80">
              {teacher.school_name} · সকল জমাকৃত শুক্রবার সেশন
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <label htmlFor="history-month-filter" className="sr-only">
              মাস অনুযায়ী ফিল্টার করুন
            </label>
            <input
              id="history-month-filter"
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-full bg-white text-[#131B3A] font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#28C2F5]"
            />
            {monthFilter && (
              <button
                type="button"
                onClick={() => setMonthFilter('')}
                className="px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white bg-white/18 hover:bg-white/28 rounded-full transition-colors whitespace-nowrap"
              >
                সব মাস
              </button>
            )}
          </div>
        </div>

        {/* Summary Bento Strip */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-[20px] bg-white/14 border border-white/15 p-4">
            <p className="text-xs font-medium text-white/80">মোট সেশন</p>
            <p className="mt-1 text-2xl font-bold text-white font-mono-tabular">
              {toBengaliNumber(totals.sessions)}
            </p>
          </div>
          <div className="rounded-[20px] bg-white/14 border border-white/15 p-4">
            <p className="text-xs font-medium text-white/80">মোট উপস্থিত</p>
            <p className="mt-1 text-2xl font-bold text-[#86EFAC] font-mono-tabular">
              {toBengaliNumber(totals.present)}
            </p>
          </div>
          <div className="rounded-[20px] bg-white/14 border border-white/15 p-4">
            <p className="text-xs font-medium text-white/80">মোট অনুপস্থিত</p>
            <p className="mt-1 text-2xl font-bold text-[#FCA5A5] font-mono-tabular">
              {toBengaliNumber(totals.absent)}
            </p>
          </div>
          <div className="rounded-[20px] bg-white/14 border border-white/15 p-4">
            <p className="text-xs font-medium text-white/80">মোট ছুটি</p>
            <p className="mt-1 text-2xl font-bold text-[#7DD3FC] font-mono-tabular">
              {toBengaliNumber(totals.leave)}
            </p>
          </div>
        </div>
      </section>

      {/* Month Deletion Bar */}
      {isOnline && !loading && !error && availableMonths.length > 0 && activeDeleteMonthInfo && (
        <section className="white-ice-card rounded-[24px] p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#131B3A]">মাসিক হাজিরা ব্যবস্থাপনা</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              প্রয়োজনে নির্দিষ্ট কোনো মাসের হাজিরা আপনার তালিকা থেকে মুছে ফেলতে পারেন।
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            {!monthFilter && availableMonths.length > 1 && (
              <div className="relative">
                <label htmlFor="delete-month-select" className="sr-only">
                  মোছার জন্য মাস নির্বাচন করুন
                </label>
                <select
                  id="delete-month-select"
                  value={selectedDeleteMonth}
                  onChange={(e) => setSelectedDeleteMonth(e.target.value)}
                  className="w-full sm:w-auto appearance-none pl-4 pr-9 py-2.5 min-h-[42px] text-xs font-semibold rounded-full bg-[#EDF2FA] border border-[#D4DFF2] text-[#131B3A] focus:bg-white focus:border-[#543CE2] focus:outline-none"
                >
                  {availableMonths.map((m) => (
                    <option key={m.monthKey} value={m.monthKey}>
                      {m.labelBn} ({toBengaliNumber(m.count)}টি সেশন)
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            )}

            <button
              type="button"
              onClick={() => setDeleteDialogOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-full transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{activeDeleteMonthInfo.labelBn}-এর হাজিরা মুছুন</span>
            </button>
          </div>
        </section>
      )}

      {/* Sessions List */}
      <section className="white-ice-card rounded-[26px] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            হাজিরার ইতিহাস লোড হচ্ছে...
          </div>
        ) : error ? (
          <div className="p-6 flex items-center justify-between gap-4 text-red-900 bg-red-50">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
              <span className="text-sm font-medium">{error}</span>
            </div>
            <button
              type="button"
              onClick={() => loadHistory(monthFilter)}
              className="px-4 py-2 text-xs font-semibold bg-[#543CE2] text-white rounded-full flex items-center gap-1.5 shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>পুনরায় লোড</span>
            </button>
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-[#131B3A]">
              নির্বাচিত সময়ের জন্য কোনো হাজিরা সেশন পাওয়া যায়নি
            </p>
            <p className="mt-1 text-xs text-slate-500">
              হাজিরা জমা দিলে এখানে তারিখ অনুযায়ী পূর্ণ তালিকা দেখা যাবে।
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E3EBF7] bg-[#F4F7FD] text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-5">তারিখ (শুক্রবার)</th>
                  <th className="py-3.5 px-4">জমাদানকারী শিক্ষক</th>
                  <th className="py-3.5 px-3 text-right">উপস্থিত</th>
                  <th className="py-3.5 px-3 text-right">অনুপস্থিত</th>
                  <th className="py-3.5 px-3 text-right">ছুটি</th>
                  <th className="py-3.5 px-3 text-right">মোট</th>
                  <th className="py-3.5 px-5 text-right">বিবরণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3FA] text-sm">
                {sessions.map((sess) => (
                  <tr key={sess.id} className="hover:bg-[#F5F8FE]">
                    <td className="py-3.5 px-5 font-semibold text-[#131B3A] whitespace-nowrap">
                      {formatBengaliDate(sess.attendance_date)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {sess.created_by_name || '—'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono-tabular font-semibold text-emerald-700">
                      {toBengaliNumber(sess.counts.present)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono-tabular font-semibold text-red-600">
                      {toBengaliNumber(sess.counts.absent)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono-tabular font-semibold text-[#543CE2]">
                      {toBengaliNumber(sess.counts.leave)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono-tabular font-semibold text-[#131B3A]">
                      {toBengaliNumber(sess.counts.total)}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => openSessionDetail(sess.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 min-h-[36px] text-xs font-semibold text-white bg-[#543CE2] hover:bg-[#4127C7] rounded-full shadow-xs transition-colors whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>বিস্তারিত</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Session Detail Modal */}
      {detailOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D1430]/50 backdrop-blur-[2px]"
          onClick={() => setDetailOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="session-detail-title"
            className="w-full max-w-2xl max-h-[85vh] bg-[#F8FBFF] rounded-[28px] border border-[#D4DFF2] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="indigo-royal-gradient px-6 py-4 text-white flex items-center justify-between gap-4">
              <div>
                <h2 id="session-detail-title" className="text-lg font-bold text-white">
                  {detailSession
                    ? formatBengaliDate(detailSession.attendance_date)
                    : 'হাজিরা বিস্তারিত'}
                </h2>
                {detailSession && (
                  <p className="text-xs text-white/85 mt-0.5">
                    উপস্থিত {toBengaliNumber(detailSession.counts.present)} · অনুপস্থিত{' '}
                    {toBengaliNumber(detailSession.counts.absent)} · ছুটি{' '}
                    {toBengaliNumber(detailSession.counts.leave)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailOpen(false)}
                aria-label="বিস্তারিত বন্ধ করুন"
                className="p-2 rounded-full text-white/85 hover:text-white hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-white divide-y divide-[#EEF3FA]">
              {detailLoading ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  তালিকা লোড হচ্ছে...
                </div>
              ) : (
                detailRecords.map((rec) => {
                  const badge =
                    rec.attendance_status === 'present'
                      ? { label: 'উপস্থিত', cls: 'bg-emerald-50 text-emerald-700' }
                      : rec.attendance_status === 'absent'
                      ? { label: 'অনুপস্থিত', cls: 'bg-red-50 text-red-700' }
                      : { label: 'ছুটি', cls: 'bg-[#ECE8FF] text-[#4C33DB]' };

                  return (
                    <div
                      key={rec.id}
                      className="px-6 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <StudentAvatar
                          name={rec.student_name ?? 'শিক্ষার্থী'}
                          photoUrl={rec.photo_url}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#131B3A] truncate">
                            {rec.student_name}
                          </p>
                          <p className="text-xs text-slate-500 font-mono-tabular">
                            ID: {rec.student_id}
                            {rec.guardian_phone ? ` · ${rec.guardian_phone}` : ''}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-3.5 py-1 text-xs font-semibold rounded-full shrink-0 ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Month Delete Dialog */}
      <ConfirmDialog
        open={deleteDialogOpen}
        tone="danger"
        title="মাসের হাজিরা মুছে ফেলা নিশ্চিত করুন"
        description={
          activeDeleteMonthInfo
            ? `${teacher.school_name}-এর ${activeDeleteMonthInfo.labelBn} মাসের মোট ${toBengaliNumber(
                activeDeleteMonthInfo.count
              )}টি শুক্রবারের হাজিরা আপনার পোর্টাল তালিকা থেকে মুছে ফেলা হবে।`
            : ''
        }
        confirmLabel="হ্যাঁ, মুছে ফেলুন"
        submittingLabel="মুছে ফেলা হচ্ছে..."
        isSubmitting={deletingMonth}
        onCancel={() => setDeleteDialogOpen(false)}
        onConfirm={handleConfirmDeleteMonth}
      />
    </div>
  );
}
