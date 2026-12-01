import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  RefreshCw,
  Users,
} from 'lucide-react';
import { formatBengaliDate, toBengaliNumber } from '../shared/attendance.ts';
import type { DashboardOverviewData, TeacherProfile } from '../shared/types.ts';
import { apiRequest } from '../utils/api.ts';

interface DashboardOverviewProps {
  teacher: TeacherProfile;
  onStartAttendance: (dateStr?: string) => void;
  onOpenHistory: () => void;
}

export function DashboardOverview({
  teacher,
  onStartAttendance,
  onOpenHistory,
}: DashboardOverviewProps) {
  const [data, setData] = useState<DashboardOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function loadDashboard() {
    setLoading(true);
    setError(null);
    apiRequest<DashboardOverviewData>('/api/teacher/dashboard')
      .then((res) => setData(res))
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : 'ড্যাশবোর্ডের তথ্য লোড করা যায়নি।'
        )
      )
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadDashboard();
  }, [teacher.id]);

  const teacherDisplayName = teacher.display_name || teacher.full_name;

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-32 rounded-[28px] bg-white border border-teal-100 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-[24px] bg-white border border-teal-100 animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 rounded-[24px] bg-white border border-teal-100 animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-[24px] border border-red-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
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
          className="px-5 py-2.5 min-h-[42px] bg-[#12AEB5] hover:bg-[#0E969D] text-white text-sm font-semibold rounded-full transition-colors flex items-center gap-2 shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          <span>আবার চেষ্টা করুন</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Curved Cyan-Teal Hero Card */}
      <section className="rounded-[28px] overflow-hidden shadow-lg shadow-teal-900/5 bg-white border border-teal-100/80">
        <div className="teal-header-gradient px-6 pt-7 pb-10 text-white relative overflow-hidden">
          <svg
            aria-hidden="true"
            viewBox="0 0 400 120"
            className="absolute right-0 top-0 h-full opacity-15 pointer-events-none"
          >
            <circle cx="340" cy="25" r="55" fill="none" stroke="white" strokeWidth="1.5" />
            <circle cx="340" cy="25" r="35" fill="none" stroke="white" strokeWidth="1.5" />
          </svg>
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-white/85">
                <span>{teacher.union_name}</span>
                <span aria-hidden="true">·</span>
                <span>শিক্ষক: {teacherDisplayName}</span>
              </div>
              <h1 className="mt-1.5 text-xl sm:text-2xl font-bold text-white">
                {teacher.school_name}
              </h1>
              {teacher.school_address && (
                <p className="mt-1 text-sm text-white/80">{teacher.school_address}</p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onStartAttendance(data.latestFriday)}
              className="px-6 py-3 min-h-[46px] bg-white text-[#0C8E96] hover:bg-teal-50 text-sm font-bold rounded-full shadow-md transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <CalendarCheck2 className="w-4 h-4" />
              <span>
                {data.latestFridaySubmitted
                  ? 'শুক্রবার হাজিরা দেখুন'
                  : 'শুক্রবার হাজিরা নিন'}
              </span>
            </button>
          </div>
        </div>

        {/* Overlapping 4-Column KPI Strip */}
        <div className="-mt-5 relative z-20 bg-white rounded-t-[24px] p-5 sm:p-6">
          <div
            aria-label="স্কুল পরিসংখ্যান"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3.5"
          >
            <div className="rounded-2xl bg-[#F4F6F8] p-4">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">মোট শিক্ষার্থী</span>
                <Users className="w-4 h-4 text-[#12AEB5]" />
              </div>
              <p className="mt-2.5 text-2xl sm:text-3xl font-bold text-slate-900 font-mono-tabular">
                {toBengaliNumber(data.totalStudents)}
              </p>
              <p className="mt-1 text-xs text-slate-500">নিবন্ধিত শিক্ষার্থী</p>
            </div>

            <div className="rounded-2xl bg-[#F4F6F8] p-4">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">সর্বশেষ শুক্রবার</span>
                {data.latestFridaySubmitted ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-600" />
                )}
              </div>
              <p
                className={`mt-2.5 text-lg sm:text-xl font-bold ${
                  data.latestFridaySubmitted ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {data.latestFridaySubmitted ? 'জমা সম্পন্ন' : 'হাজিরা বাকি'}
              </p>
              <p className="mt-1 text-xs text-slate-500 truncate">
                {formatBengaliDate(data.latestFriday)}
              </p>
            </div>

            <div className="rounded-2xl bg-[#F4F6F8] p-4">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">চলতি মাসের ক্লাস</span>
                <CalendarCheck2 className="w-4 h-4 text-[#12AEB5]" />
              </div>
              <p className="mt-2.5 text-2xl sm:text-3xl font-bold text-slate-900 font-mono-tabular">
                {toBengaliNumber(data.monthlySummary.submittedSessions)} /{' '}
                {toBengaliNumber(data.monthlySummary.totalFridays)}
              </p>
              <p className="mt-1 text-xs text-slate-500">{data.monthlySummary.monthLabelBn}</p>
            </div>

            <div className="rounded-2xl bg-[#F4F6F8] p-4">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">গড় উপস্থিতি হার</span>
                <span className="text-xs font-mono-tabular text-[#12AEB5] font-bold">%</span>
              </div>
              <p className="mt-2.5 text-2xl sm:text-3xl font-bold text-slate-900 font-mono-tabular">
                {toBengaliNumber(data.monthlySummary.averageAttendanceRate)}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                উপস্থিত {toBengaliNumber(data.monthlySummary.totalPresent)} জন
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Latest Friday Status & Monthly Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-[24px] border border-teal-100/80 shadow-sm p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              সর্বশেষ শুক্রবারের ক্লাস অবস্থা
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              তারিখ: {formatBengaliDate(data.latestFriday)}
            </p>

            {data.latestFridaySession ? (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-2xl bg-emerald-50 p-3">
                    <p className="text-xs font-semibold text-emerald-800">উপস্থিত</p>
                    <p className="mt-1 text-xl font-bold text-emerald-700 font-mono-tabular">
                      {toBengaliNumber(data.latestFridaySession.counts.present)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-red-50 p-3">
                    <p className="text-xs font-semibold text-red-800">অনুপস্থিত</p>
                    <p className="mt-1 text-xl font-bold text-red-700 font-mono-tabular">
                      {toBengaliNumber(data.latestFridaySession.counts.absent)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-sky-50 p-3">
                    <p className="text-xs font-semibold text-sky-800">ছুটি</p>
                    <p className="mt-1 text-xl font-bold text-sky-700 font-mono-tabular">
                      {toBengaliNumber(data.latestFridaySession.counts.leave)}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  জমা দিয়েছেন:{' '}
                  <span className="font-semibold text-slate-700">
                    {data.latestFridaySession.created_by_name || teacherDisplayName}
                  </span>
                </p>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 leading-relaxed">
                এই শুক্রবারের ({formatBengaliDate(data.latestFriday)}) হাজিরা এখনো নেওয়া
                হয়নি। ক্লাস শেষে সকল শিক্ষার্থীর হাজিরা জমা দিন।
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => onStartAttendance(data.latestFriday)}
              className="w-full py-3 px-5 min-h-[44px] text-sm font-semibold text-white bg-[#12AEB5] hover:bg-[#0E969D] rounded-full shadow-sm shadow-[#12AEB5]/20 transition-colors flex items-center justify-center gap-2"
            >
              <span>
                {data.latestFridaySubmitted
                  ? 'অন্য শুক্রবারের হাজিরা দেখুন'
                  : 'এখনই হাজিরা নিন'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Recent Attendance Sessions */}
        <div className="lg:col-span-7 bg-white rounded-[24px] border border-teal-100/80 shadow-sm p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">সাম্প্রতিক হাজিরা সেশন</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                আপনার স্কুলের সর্বশেষ শুক্রবারগুলোর সারসংক্ষেপ
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenHistory}
              className="text-xs font-semibold text-[#12AEB5] hover:text-[#0C8E96] whitespace-nowrap"
            >
              সব ইতিহাস দেখুন
            </button>
          </div>

          {data.recentSessions.length === 0 ? (
            <div className="py-10 text-center rounded-2xl bg-[#F4F6F8]">
              <p className="text-sm font-semibold text-slate-700">
                এখনো কোনো হাজিরা সেশন জমা দেওয়া হয়নি
              </p>
              <p className="mt-1 text-xs text-slate-500">
                প্রথম শুক্রবারের হাজিরা নিলে এখানে তা দেখা যাবে।
              </p>
              <button
                type="button"
                onClick={() => onStartAttendance(data.latestFriday)}
                className="mt-4 px-5 py-2.5 text-xs font-semibold bg-[#12AEB5] hover:bg-[#0E969D] text-white rounded-full transition-colors"
              >
                প্রথম হাজিরা শুরু করুন
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 pr-3">শুক্রবারের তারিখ</th>
                    <th className="py-2.5 px-2 text-right">উপস্থিত</th>
                    <th className="py-2.5 px-2 text-right">অনুপস্থিত</th>
                    <th className="py-2.5 px-2 text-right">ছুটি</th>
                    <th className="py-2.5 pl-2 text-right">মোট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.recentSessions.map((sess) => (
                    <tr key={sess.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-900">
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
                      <td className="py-3 px-2 text-right font-mono-tabular font-semibold text-sky-700">
                        {toBengaliNumber(sess.counts.leave)}
                      </td>
                      <td className="py-3 pl-2 text-right font-mono-tabular font-semibold text-slate-900">
                        {toBengaliNumber(sess.counts.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
