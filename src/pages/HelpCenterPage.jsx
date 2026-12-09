import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Phone, Mail, Clock } from 'lucide-react';

const HelpCenterPage = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-[75vh] bg-slate-50/70 pb-12">
      {/* Top Header Bar */}
      <div className="bg-white border-b border-slate-200/80 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="p-2 -ml-2 rounded-full text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-heading font-extrabold text-slate-900 leading-tight">
              Need help?
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              We are here for your health &amp; happiness
            </p>
          </div>
        </div>
      </div>

      {/* Support Cards */}
      <div className="max-w-2xl mx-auto px-4 pt-5 space-y-4">
        {/* Card 1: Customer Support */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0">
              <Phone className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Customer Support
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  24×7 Available
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                Talk to our support team for order, delivery, appointment or payment issues.
              </p>
              <div className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-600 mt-3.5">
                <Clock className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>Timings: <strong>24×7 Available</strong> &nbsp;|&nbsp; All Days</span>
              </div>
              <a
                href="tel:+918515052274"
                className="mt-4 w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm transition-colors shadow-sm"
              >
                <Phone className="w-4 h-4" />
                <span>8515052274</span>
              </a>
            </div>
          </div>
        </div>

        {/* Card 2: Email Us */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Email Us
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                  24×7 Support
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                Email our support team for order, delivery, appointment or payment issues.
              </p>
              <a
                href="mailto:oshudwala@gmail.com"
                className="mt-4 w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm transition-colors shadow-sm"
              >
                <Mail className="w-4 h-4" />
                <span>oshudwala@gmail.com</span>
              </a>
            </div>
          </div>
        </div>

        {/* Card 3: Pharmacy / On-Ground Assistance */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center flex-shrink-0">
              <Phone className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Pharmacy Assistance
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[11px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                  24×7 Available
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                Reach out to our Oshud Wala partner pharmacy desk directly for on-ground help.
              </p>
              <div className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-600 mt-3.5">
                <Clock className="w-4 h-4 text-sky-600 flex-shrink-0" />
                <span>Timings: <strong>24×7 Available</strong> &nbsp;|&nbsp; All Days</span>
              </div>
              <a
                href="tel:+918515052274"
                className="mt-4 w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm transition-colors shadow-sm"
              >
                <Phone className="w-4 h-4" />
                <span>8515052274</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HelpCenterPage;
