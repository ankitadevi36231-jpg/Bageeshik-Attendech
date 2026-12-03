import { useState } from 'react';
import {
  CheckCircle2,
  CloudOff,
  Download,
  RefreshCw,
  Share,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { formatBengaliDate, toBengaliNumber } from '../shared/attendance.ts';
import type { OfflineAttendanceQueueItem } from '../utils/offlineAttendance.ts';
import type { PWAInstallState } from '../utils/usePWAInstall.ts';

interface AppDownloadViewProps {
  pwaInstall: PWAInstallState;
  isOnline: boolean;
  pendingItems: OfflineAttendanceQueueItem[];
  syncing: boolean;
  onSyncNow: () => void;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function AppDownloadView({
  pwaInstall,
  isOnline,
  pendingItems,
  syncing,
  onSyncNow,
  onShowToast,
}: AppDownloadViewProps) {
  const [showManualGuide, setShowManualGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  async function handleInstallClick() {
    if (pwaInstall.isInstalled) {
      onShowToast('info', 'অ্যাপটি ইতিমধ্যে আপনার ডিভাইসে ইনস্টল করা আছে।');
      return;
    }

    if (pwaInstall.isInstallable) {
      setInstalling(true);
      try {
        const result = await pwaInstall.install();
        if (result === 'accepted') {
          onShowToast('success', 'বাগীশিক Attendance অ্যাপটি আপনার ডিভাইসে ইনস্টল হচ্ছে।');
        } else if (result === 'unavailable') {
          setShowManualGuide(true);
        }
      } finally {
        setInstalling(false);
      }
      return;
    }

    setShowManualGuide(true);
  }

  return (
    <div className="space-y-6">
      {/* Main Royal Indigo App Download Banner */}
      <section className="indigo-royal-gradient rounded-[32px] p-6 sm:p-8 text-white relative overflow-hidden shadow-[0_24px_54px_-18px_rgba(44,27,136,0.45)]">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <img
              src="/pwa-192x192.png"
              alt="বাগীশিক অ্যাপ আইকন"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-[22px] bg-white p-1 shadow-xl shrink-0"
            />
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-[11px] font-semibold text-white/95">
                <Smartphone className="w-3.5 h-3.5 text-[#28C2F5]" />
                <span>Android ও iPhone (iOS) অ্যাপ</span>
              </span>
              <h1 className="mt-2.5 text-xl sm:text-2xl font-bold text-white">
                বাগীশিক Attendance Portal অ্যাপ
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-white/85 max-w-xl leading-relaxed">
                এক ক্লিকেই পুরো পোর্টালটি আপনার ফোনে অ্যাপ হিসেবে ইনস্টল করুন। ইনস্টল করার পর
                ইন্টারনেট ছাড়াও (অফলাইন) হাজিরা জমা রাখা যাবে এবং নেট ফিরলে স্বয়ংক্রিয়ভাবে মূল
                সার্ভারে পৌঁছে যাবে।
              </p>
            </div>
          </div>

          <div className="shrink-0 flex flex-col sm:flex-row gap-3">
            {pwaInstall.isInstalled ? (
              <div className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-full bg-emerald-500/25 border border-emerald-300/40 text-white text-sm font-bold whitespace-nowrap">
                <CheckCircle2 className="w-5 h-5 text-[#86EFAC]" />
                <span>অ্যাপ ইনস্টল সম্পন্ন</span>
              </div>
            ) : (
              <button
                type="button"
                disabled={installing}
                onClick={handleInstallClick}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 min-h-[50px] bg-white hover:bg-[#EEF3FB] text-[#4127C7] text-sm font-bold rounded-full shadow-xl transition-all active:scale-95 whitespace-nowrap disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>
                  {installing
                    ? 'প্রস্তুত হচ্ছে...'
                    : pwaInstall.isIOS
                    ? 'iPhone / iPad-এ ইনস্টল করুন'
                    : 'অ্যাপ ডাউনলোড ও ইনস্টল করুন'}
                </span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* iOS / Android Install Instructions Card (Always visible on iOS or when tapped) */}
      {(pwaInstall.isIOS || showManualGuide) && !pwaInstall.isInstalled && (
        <section className="white-ice-card rounded-[26px] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-bold text-[#131B3A]">
              {pwaInstall.isIOS
                ? 'iPhone / iPad (Safari)-এ ইনস্টল করার নিয়ম'
                : 'ব্রাউজার থেকে অ্যাপ ইনস্টল করার নিয়ম'}
            </h2>
            {showManualGuide && !pwaInstall.isIOS && (
              <button
                type="button"
                onClick={() => setShowManualGuide(false)}
                className="text-xs font-semibold text-slate-500 hover:text-[#131B3A]"
              >
                বন্ধ করুন
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* iOS Guide */}
            <div className="rounded-2xl bg-[#EDF2FA] p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#131B3A]">
                <Share className="w-4 h-4 text-[#543CE2]" />
                <span>iPhone / iPad (iOS Safari)</span>
              </div>
              <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>
                  অ্যাপটি <strong>Safari</strong> ব্রাউজারে খুলুন।
                </li>
                <li>
                  নিচের বা ওপরের বার থেকে <strong>Share (শেয়ার)</strong> আইকনে ট্যাপ করুন।
                </li>
                <li>
                  নিচে স্ক্রল করে <strong>Add to Home Screen</strong> চাপুন এবং{' '}
                  <strong>Add</strong> দিন।
                </li>
              </ol>
            </div>

            {/* Android / Desktop Guide */}
            <div className="rounded-2xl bg-[#EDF2FA] p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#131B3A]">
                <Download className="w-4 h-4 text-[#543CE2]" />
                <span>Android Chrome / Desktop</span>
              </div>
              <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>
                  <strong>Chrome</strong> ব্রাউজারে ওপরে ডান পাশের <strong>⋮ মেনু</strong>{' '}
                  ট্যাপ করুন (অথবা অ্যাড্রেস বারের ইনস্টল আইকনে চাপুন)।
                </li>
                <li>
                  <strong>Install app</strong> বা <strong>Add to Home screen</strong> নির্বাচন
                  করুন।
                </li>
                <li>
                  <strong>Install</strong> চাপলেই ফোনের হোম স্ক্রিনে পূর্ণাঙ্গ অ্যাপ যুক্ত হবে।
                </li>
              </ol>
            </div>
          </div>
        </section>
      )}

      {/* Offline Mode & Sync Status Card */}
      <section className="white-ice-card rounded-[26px] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
                isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
              }`}
            >
              {isOnline ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-[#131B3A]">
                {isOnline ? 'ইন্টারনেট সংযোগ সক্রিয়' : 'বর্তমানে অফলাইন মোডে আছেন'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOnline
                  ? 'এখন হাজিরা দিলে সরাসরি সার্ভারে জমা হবে এবং অপেক্ষমাণ অফলাইন তথ্যও সিঙ্ক হবে।'
                  : 'এখন নেওয়া হাজিরা ডিভাইসে সুরক্ষিতভাবে সংরক্ষিত থাকবে; নেট ফিরলেই স্বয়ংক্রিয়ভাবে জমা হবে।'}
              </p>
            </div>
          </div>

          {pendingItems.length > 0 && isOnline && (
            <button
              type="button"
              disabled={syncing}
              onClick={onSyncNow}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-xs font-semibold bg-[#543CE2] hover:bg-[#4127C7] text-white rounded-full shadow-md shadow-[#543CE2]/25 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'সিঙ্ক হচ্ছে...' : 'এখনই সিঙ্ক করুন'}</span>
            </button>
          )}
        </div>

        <div className="border-t border-[#E3EBF7] pt-4">
          <p className="text-xs font-semibold text-slate-600 mb-3">
            অফলাইনে অপেক্ষমাণ হাজিরা ({toBengaliNumber(pendingItems.length)}টি)
          </p>

          {pendingItems.length === 0 ? (
            <div className="rounded-2xl bg-[#EDF2FA] p-4 text-center text-xs text-slate-500">
              কোনো অফলাইন হাজিরা অপেক্ষমাণ নেই — সকল তথ্য সার্ভারে হালনাগাদ আছে।
            </div>
          ) : (
            <div className="space-y-2.5">
              {pendingItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-[#EDF2FA] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CloudOff className="w-4 h-4 text-[#543CE2] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#131B3A]">
                        {formatBengaliDate(item.attendanceDate)}
                      </p>
                      <p className="text-xs text-slate-600 font-mono-tabular">
                        উপস্থিত {toBengaliNumber(item.counts.present)} · অনুপস্থিত{' '}
                        {toBengaliNumber(item.counts.absent)} · ছুটি{' '}
                        {toBengaliNumber(item.counts.leave)}
                      </p>
                      {item.lastError && (
                        <p className="text-[11px] text-red-600 mt-0.5">{item.lastError}</p>
                      )}
                    </div>
                  </div>
                  <span className="self-start sm:self-center px-3 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 shrink-0">
                    সিঙ্কের অপেক্ষায়
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
