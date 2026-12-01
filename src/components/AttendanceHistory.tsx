import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Eye, RefreshCw, X } from 'lucide-react';
import { formatBengaliDate, toBengaliNumber } from '../shared/attendance.ts';
import type {
  AttendanceRecordItem,
  AttendanceSessionSummary,
  TeacherProfile,
} from '../shared/types.ts';
import { apiRequest } from '../utils/api.ts';
import { StudentAvatar } from './StudentAvatar.tsx';

interface AttendanceHistoryProps {
  teacher: TeacherProfile;
}

export function AttendanceHistory({ teacher }: AttendanceHistoryProps) {
  const [monthFilter, setMonthFilter] = useState('');
  const [sessions, setSessions] = useState<AttendanceSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSession, setDetailSession] = useState<AttendanceSessionSummary | null>(null);
  const [detailRecords, setDetailRecords] = useState<AttendanceRecordItem[]>([]);

  function loadHistory(month: string) {
    setLoading(true);
    setError(null);
    const query = month ? `?month=${encodeURIComponent(month)}` : '';
    apiRequest<{ sessions: AttendanceSessionSummary[] }>(
      `/api/teacher/attendance/history${query}`
    )
      .then((res) => setSessions(res.sessions))
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : 'হাজিরার ইতিহাস লোড করতে ব্যর্থ হয়েছে।'
        )
      )
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadHistory(monthFilter);
  }, [monthFilter, teacher.school_id]);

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

  function openSessionDetail(sessionId: string) {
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
      <section className="rounded-[28px] overflow-hidden shadow-lg shadow-teal-900/5 bg-white border border-teal-100/80">
        <div className="teal-header-gradient px-6 pt-6 pb-9 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white">
              হাজিরার ইতিহাস ও মাসিক সারসংক্ষেপ
            </h1>
            <p className="mt-1 text-sm text-white/85">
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
              className="px-4 py-2 min-h-[42px] text-sm font-semibold rounded-full bg-white text-slate-900 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-white/60"
            />
            {monthFilter && (
              <button
                type="button"
                onClick={() => setMonthFilter('')}
                className="px-4 py-2 min-h-[42px] text-xs font-semibold text-white bg-white/20 hover:bg-white/30 rounded-full transition-colors whitespace-nowrap"
              >
                সব মাস
              </button>
            )}
          </div>
        </div>

        {/* Summary Strip overlapping white sheet */}
        <div className="-mt-5 relative z-10 bg-white rounded-t-[24px] p-5 sm:p-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl bg-[#F4F6F8] p-4">
              <p className="text-xs font-semibold text-slate-500">মোট সেশন</p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900 font-mono-tabular">
                {toBengaliNumber(totals.sessions)}
              </p>
            </div>
            <div className="rounded-2xl bg-emerald-50 p-4">
              <p className="text-xs font-semibold text-emerald-700">মোট উপস্থিত</p>
              <p className="mt-1.5 text-2xl font-bold text-emerald-700 font-mono-tabular">
                {toBengaliNumber(totals.present)}
              </p>
            </div>
            <div className="rounded-2xl bg-red-50 p-4">
              <p className="text-xs font-semibold text-red-700">মোট অনুপস্থিত</p>
              <p className="mt-1.5 text-2xl font-bold text-red-600 font-mono-tabular">
                {toBengaliNumber(totals.absent)}
              </p>
            </div>
            <div className="rounded-2xl bg-sky-50 p-4">
              <p className="text-xs font-semibold text-sky-700">মোট ছুটি</p>
              <p className="mt-1.5 text-2xl font-bold text-sky-700 font-mono-tabular">
                {toBengaliNumber(totals.leave)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Sessions List */}
      <section className="bg-white rounded-[24px] border border-teal-100/80 shadow-sm overflow-hidden">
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
              className="px-4 py-2 text-xs font-semibold bg-[#12AEB5] text-white rounded-full flex items-center gap-1.5 shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>পুনরায় লোড</span>
            </button>
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-800">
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
                <tr className="border-b border-slate-200 bg-[#F4F6F8] text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-5">তারিখ (শুক্রবার)</th>
                  <th className="py-3.5 px-4">জমাদানকারী শিক্ষক</th>
                  <th className="py-3.5 px-3 text-right">উপস্থিত</th>
                  <th className="py-3.5 px-3 text-right">অনুপস্থিত</th>
                  <th className="py-3.5 px-3 text-right">ছুটি</th>
                  <th className="py-3.5 px-3 text-right">মোট</th>
                  <th className="py-3.5 px-5 text-right">বিবরণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sessions.map((sess) => (
                  <tr key={sess.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-5 font-semibold text-slate-900 whitespace-nowrap">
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
                    <td className="py-3.5 px-3 text-right font-mono-tabular font-semibold text-sky-700">
                      {toBengaliNumber(sess.counts.leave)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono-tabular font-semibold text-slate-900">
                      {toBengaliNumber(sess.counts.total)}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => openSessionDetail(sess.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#12AEB5] hover:bg-[#0E969D] rounded-full transition-colors whitespace-nowrap"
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
          onClick={() => setDetailOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="session-detail-title"
            className="w-full max-w-2xl max-h-[85vh] bg-white rounded-[28px] border border-teal-100 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="teal-header-gradient px-6 py-4 text-white flex items-center justify-between gap-4">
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
                className="p-2 rounded-full text-white/80 hover:text-white hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {detailLoading ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  তালিকা লোড হচ্ছে...
                </div>
              ) : (
                detailRecords.map((rec) => {
                  const badge =
                    rec.attendance_status === 'present'
                      ? { label: 'উপস্থিত', cls: 'bg-emerald-50 text-emerald-800' }
                      : rec.attendance_status === 'absent'
                      ? { label: 'অনুপস্থিত', cls: 'bg-red-50 text-red-800' }
                      : { label: 'ছুটি', cls: 'bg-sky-50 text-sky-800' };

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
                          <p className="text-sm font-semibold text-slate-900 truncate">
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
    </div>
  );
}
