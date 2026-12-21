import React, { useEffect, useState } from 'react';
import { X, Download } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.oshudwala.mobile';
const DISMISS_STORAGE_KEY = 'ow_app_download_banner_dismissed_at';
const DISMISS_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const isStandaloneOrWebView = () => {
  if (typeof window === 'undefined') return true;
  const ua = navigator.userAgent || '';
  const isWebView = /;\s*wv\)/i.test(ua) || /OshudWalaApp/i.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true;
  return isWebView || isStandalone;
};

export const AppDownloadBanner = () => {
  const { isBengali } = useLanguage();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isStandaloneOrWebView()) return;

    try {
      const dismissedAt = Number(localStorage.getItem(DISMISS_STORAGE_KEY) || 0);
      if (dismissedAt && Date.now() - dismissedAt < DISMISS_TTL_MS) {
        return;
      }
    } catch {}

    const timer = setTimeout(() => {
      setVisible(true);
    }, 1200);

    return () => clearTimeout(timer);
  }, []);

  const handleDismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {}
  };

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-3 right-3 sm:left-auto sm:right-4 sm:top-4 z-[60] sm:max-w-sm animate-fade-in"
    >
      <div className="bg-forest-900 text-white rounded-2xl border border-forest-700 shadow-2xl p-3.5 sm:p-4 flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center flex-shrink-0 text-emerald-300">
          <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3.609 1.814L13.792 12 3.61 22.186a1.996 1.996 0 0 1-.61-.735V2.55c.162-.295.385-.548.609-.736zm11.305 11.308l2.67-2.67-12.44-7.072 9.77 9.742zm2.67-2.67l3.87 2.2a1.44 1.44 0 0 1 0 2.496l-3.87 2.2-2.385-2.448 2.385-2.448zm-12.44 7.072l12.44-7.072-2.67-2.67-9.77 9.742z" />
          </svg>
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <p className="font-heading font-bold text-xs sm:text-sm text-white leading-tight">
              {isBengali ? 'আমাদের অ্যাপ এখন প্লে স্টোরে!' : 'Get the Oshud Wala App'}
            </p>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Close app download notification"
              className="text-forest-300 hover:text-white p-0.5 rounded-lg hover:bg-forest-800 transition-colors flex-shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-[11px] sm:text-xs text-forest-200 leading-snug">
            {isBengali
              ? 'দ্রুত ওষুধ অর্ডার ও লাইভ ডাক্তার সিরিয়াল ট্র্যাক করতে আমাদের অ্যান্ড্রয়েড অ্যাপ ডাউনলোড করুন।'
              : 'Our Android app is live on Google Play. Download now for faster medicine delivery & live queue tracking.'}
          </p>

          <div className="flex items-center gap-2 pt-1">
            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleDismiss}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-forest-950 font-bold text-xs transition-colors shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isBengali ? 'অ্যাপ ডাউনলোড করুন' : 'Download App'}</span>
            </a>

            <button
              type="button"
              onClick={handleDismiss}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-forest-300 hover:text-white hover:bg-forest-800 transition-colors"
            >
              {isBengali ? 'পরে' : 'Not now'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AppDownloadBanner;
