import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarCheck2,
  CloudOff,
  RefreshCw,
} from 'lucide-react';
import { formatBengaliDate, toBengaliNumber } from '../shared/attendance.ts';
import type { DashboardOverviewData, TeacherProfile } from '../shared/types.ts';
import { apiRequest } from '../utils/api.ts';
import {
  isNetworkFailureError,
  loadCachedDashboard,
  saveCachedDashboard,
} from '../utils/offlineAttendance.ts';

interface DashboardOverviewProps {
  teacher: TeacherProfile;
  isOnline?: boolean;
  pendingSyncCount?: number;
  syncVersion?: number;
  onStartAttendance: (dateStr?: string) => void;
  onOpenHistory: () => void;
  onOpenDownload?: () => void;
}

export function DashboardOverview({
  teacher,
  isOnline = true,
  pendingSyncCount = 0,
  syncVersion = 0,
  onStartAttendance,
  onOpenHistory,
  onOpenDownload,
}: DashboardOverviewProps) {
  const [data, setData] = useState<DashboardOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (!isOnline) {
      const cached = await loadCachedDashboard(teacher.school_id);
      if (cached) {
        setData(cached);
      } else {
        setError('অফলাইনে দেখানোর জন্য এখনো ড্যাশবোর্ডের তথ্য সংরক্ষিত হয়নি।');
      }
      setLoading(false);
      return;
    }

    try {
      const res = await apiRequest<DashboardOverviewData>('/api/teacher/dashboard');
      setData(res);
      await saveCachedDashboard(teacher.school_id, res);
    } catch (err) {
      if (isNetworkFailureError(err)) {
        const cached = await loadCachedDashboard(teacher.school_id);
        if (cached) {
          setData(cached);
          setLoading(false);
          return;
        }
      }
      setError(
        err instanceof Error ? err.message : 'ড্যাশবোর্ডের তথ্য লোড করা যায়নি।'
      );
    } finally {
      setLoading(false);
    }
  }, [teacher.school_id, isOnline]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, teacher.id, syncVersion]);

  const teacherDisplayName = teacher.display_name || teacher.full_name;
  const teacherInitial = teacherDisplayName.trim().slice(0, 1) || 'শ';

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-80 rounded-[32px] bg-[#624CEB]/25 animate-pulse" />
        <div className="h-64 rounded-[26px] bg-white border border-[#D4DFF2] animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="white-ice-card rounded-[26px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 text-red-900">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <div>
            <h2 className="font-bold text-base">তথ্য লোড করতে সমস্যা হয়েছে</h2>
            <p className="text-sm text-red-700 mt-1">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="px-5 py-2.5 min-h-[44px] bg-[#543CE2] hover:bg-[#4127C7] text-white text-sm font-semibold rounded-full transition-colors flex items-center gap-2 shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          <span>আবার চেষ্টা করুন</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {pendingSyncCount > 0 && (
        <div className="rounded-[24px] px-5 py-3.5 bg-amber-50 border border-amber-200 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium">
            <CloudOff className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {toBengaliNumber(pendingSyncCount)}টি অফলাইন হাজিরা সার্ভারে পাঠানোর অপেক্ষায়
              আছে। ইন্টারনেট চালু থাকলে স্বয়ংক্রিয়ভাবে জমা হবে।
            </span>
          </div>
          {onOpenDownload && (
            <button
              type="button"
              onClick={onOpenDownload}
              className="self-start sm:self-center px-4 py-1.5 text-xs font-semibold text-white bg-[#543CE2] hover:bg-[#4127C7] rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              অবস্থা দেখুন
            </button>
          )}
        </div>
      )}

      {/* Main Royal Indigo-Violet Panel matching Middle Reference Screen */}
      <section className="indigo-royal-gradient rounded-[32px] p-6 sm:p-8 text-white relative overflow-hidden shadow-[0_24px_54px_-18px_rgba(44,27,136,0.45)]">
        {/* Subtle concentric arcs */}
        <svg
          aria-hidden="true"
          viewBox="0 0 420 260"
          className="absolute right-0 top-0 h-full opacity-15 pointer-events-none"
        >
          <circle cx="360" cy="40" r="140" fill="none" stroke="white" strokeWidth="1.2" />
          <circle cx="360" cy="40" r="105" fill="none" stroke="white" strokeWidth="1.2" />
          <circle cx="360" cy="40" r="70" fill="none" stroke="white" strokeWidth="1.2" />
        </svg>

        <div className="relative z-10 space-y-6">
          {/* Greeting Row */}
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-[28px] font-bold text-white leading-tight">
                স্বাগতম, {teacherDisplayName}
              </h1>
              <p className="mt-1 text-sm text-white/80">
                {teacher.school_name} · {teacher.union_name}
              </p>
            </div>
            <div
              aria-hidden="true"
              className="w-11 h-11 rounded-full bg-white/20 border-2 border-white/60 text-white font-bold text-base flex items-center justify-center shrink-0"
            >
              {teacherInitial}
            </div>
          </div>

          {/* Highlighted Translucent Violet Card (like Mobile App Design card) */}
          <div className="rounded-[24px] bg-white/14 border border-white/18 backdrop-blur-xs p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-white/80">
                <span>সর্বশেষ শুক্রবার</span>
                <span aria-hidden="true">·</span>
                <span>{formatBengaliDate(data.latestFriday)}</span>
              </div>
              <h2 className="mt-1 text-lg font-bold text-white">
                {data.latestFridaySubmitted
                  ? 'শুক্রবারের হাজিরা জমা সম্পন্ন হয়েছে'
                  : 'শুক্রবারের হাজিরা এখনো নেওয়া বাকি'}
              </h2>
              {data.latestFridaySession ? (
                <p className="mt-1.5 text-xs sm:text-sm text-white/85 font-mono-tabular">
                  উপস্থিত {toBengaliNumber(data.latestFridaySession.counts.present)} · অনুপস্থিত{' '}
                  {toBengaliNumber(data.latestFridaySession.counts.absent)} · ছুটি{' '}
                  {toBengaliNumber(data.latestFridaySession.counts.leave)}
                </p>
              ) : (
                <p className="mt-1.5 text-xs sm:text-sm text-white/85">
                  ক্লাস শেষে সকল শিক্ষার্থীর হাজিরা জমা দিন।
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onStartAttendance(data.latestFriday)}
              className="px-6 py-3 min-h-[46px] bg-white text-[#4127C7] hover:bg-[#EEF3FB] text-sm font-bold rounded-full shadow-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <CalendarCheck2 className="w-4 h-4" />
              <span>
                {data.latestFridaySubmitted ? 'হাজিরা দেখুন' : 'এখনই হাজিরা নিন'}
              </span>
            </button>
          </div>

          {/* Monthly Review Header with Electric Cyan Calendar Button */}
          <div className="flex items-center justify-between gap-4 pt-1">
            <div>
              <h2 className="text-lg font-bold text-white">মাসিক পর্যালোচনা</h2>
              <p className="text-xs text-white/75">{data.monthlySummary.monthLabelBn}</p>
            </div>
            <button
              type="button"
              onClick={() => onStartAttendance(data.latestFriday)}
              aria-label="শুক্রবার ক্যালেন্ডার ও হাজিরা খুলুন"
              className="w-11 h-11 rounded-full bg-[#28C2F5] hover:bg-[#14B2E6] text-white shadow-lg shadow-[#28C2F5]/35 flex items-center justify-center transition-colors shrink-0"
            >
              <Calendar className="w-5 h-5" />
            </button>
          </div>

          {/* 4 Translucent Indigo Bento Metric Tiles (matching 22 Done / 7 In progress / 10 Ongoing / 12 Waiting) */}
          <div
            aria-label="স্কুল পরিসংখ্যান"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3.5"
          >
            <div className="rounded-[22px] bg-white/14 border border-white/15 p-5 text-center">
              <p className="text-3xl font-bold text-white font-mono-tabular">
                {toBengaliNumber(data.totalStudents)}
              </p>
              <p className="mt-1.5 text-xs font-medium text-white/80">মোট শিক্ষার্থী</p>
            </div>

            <div className="rounded-[22px] bg-white/14 border border-white/15 p-5 text-center">
              <p className="text-3xl font-bold text-white font-mono-tabular">
                {toBengaliNumber(data.monthlySummary.submittedSessions)}/
                {toBengaliNumber(data.monthlySummary.totalFridays)}
              </p>
              <p className="mt-1.5 text-xs font-medium text-white/80">চলতি মাসের ক্লাস</p>
            </div>

            <div className="rounded-[22px] bg-white/14 border border-white/15 p-5 text-center">
              <p className="text-3xl font-bold text-white font-mono-tabular">
                {toBengaliNumber(data.monthlySummary.averageAttendanceRate)}%
              </p>
              <p className="mt-1.5 text-xs font-medium text-white/80">গড় উপস্থিতি হার</p>
            </div>

            <div className="rounded-[22px] bg-white/14 border border-white/15 p-5 text-center">
              <p className="text-3xl font-bold text-white font-mono-tabular">
                {toBengaliNumber(data.monthlySummary.totalPresent)}
              </p>
              <p className="mt-1.5 text-xs font-medium text-white/80">মাসিক মোট উপস্থিত</p>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Attendance Sessions Table on Cool Ice-White Card */}
      <section className="white-ice-card rounded-[28px] p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#131B3A]">সাম্প্রতিক হাজিরা সেশন</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              আপনার স্কুলের সর্বশেষ শুক্রবারগুলোর সারসংক্ষেপ
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#543CE2] hover:text-[#4127C7] whitespace-nowrap"
          >
            <span>সব ইতিহাস দেখুন</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {data.recentSessions.length === 0 ? (
          <div className="py-10 text-center rounded-2xl bg-[#EDF2FA]">
            <p className="text-sm font-semibold text-[#131B3A]">
              এখনো কোনো হাজিরা সেশন জমা দেওয়া হয়নি
            </p>
            <p className="mt-1 text-xs text-slate-500">
              প্রথম শুক্রবারের হাজিরা নিলে এখানে তা দেখা যাবে।
            </p>
            <button
              type="button"
              onClick={() => onStartAttendance(data.latestFriday)}
              className="mt-4 px-5 py-2.5 text-xs font-semibold bg-[#543CE2] hover:bg-[#4127C7] text-white rounded-full transition-colors"
            >
              প্রথম হাজিরা শুরু করুন
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E3EBF7] text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-3">শুক্রবারের তারিখ</th>
                  <th className="py-2.5 px-2 text-right">উপস্থিত</th>
                  <th className="py-2.5 px-2 text-right">অনুপস্থিত</th>
                  <th className="py-2.5 px-2 text-right">ছুটি</th>
                  <th className="py-2.5 pl-2 text-right">মোট</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3FA] text-sm">
                {data.recentSessions.map((sess) => (
                  <tr key={sess.id} className="hover:bg-[#F5F8FE]">
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-[#131B3A]">
                        {formatBengaliDate(sess.attendance_date)}
                      </p>
                      {sess.created_by_name && (
                        <p className="text-xs text-slate-500">
                          শিক্ষক: {sess.created_by_name}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-tabular font-semibold text-emerald-700">
                      {toBengaliNumber(sess.counts.present)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-tabular font-semibold text-red-600">
                      {toBengaliNumber(sess.counts.absent)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-tabular font-semibold text-[#543CE2]">
                      {toBengaliNumber(sess.counts.leave)}
                    </td>
                    <td className="py-3 pl-2 text-right font-mono-tabular font-semibold text-[#131B3A]">
                      {toBengaliNumber(sess.counts.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
