import React from 'react';
import { Link } from 'react-router-dom';
import { Phone, MessageCircle, ArrowLeft, ShieldCheck, Headphones, HelpCircle } from 'lucide-react';
import Logo from '../components/common/Logo';

export const ForgotPasswordPage = () => {
  const helplineNumber = import.meta.env.VITE_HELPLINE_NUMBER || '+91 85150 52274';
  const whatsappNumber = import.meta.env.VITE_WHATSAPP_NUMBER || '+918515052274';

  const cleanHelplineNumber = helplineNumber.replace(/[^0-9]/g, '');
  const cleanWhatsappNumber = whatsappNumber.replace(/[^0-9]/g, '');

  const whatsappUrl = `https://wa.me/${cleanWhatsappNumber}?text=${encodeURIComponent(
    'Hello OshudWala Support, I forgot my account password. Please verify my details and help me reset my password.'
  )}`;

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EAF6ED] via-[#F6FBF7] to-[#E3F2E8] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface-pure rounded-3xl shadow-floating border border-brandBorder-subtle p-6 sm:p-8 space-y-6">
        {/* Logo */}
        <div className="flex justify-center">
          <Link to="/">
            <Logo />
          </Link>
        </div>

        {/* Header */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-forest-50 border border-forest-200/70 text-forest-700 flex items-center justify-center mx-auto">
            <Headphones className="w-6 h-6" />
          </div>
          <h1 className="text-xl sm:text-2xl font-heading font-extrabold text-forest-900">
            Forgot Password?
          </h1>
          <p className="text-xs sm:text-sm text-brandText-secondary leading-relaxed">
            For account security, password resets are verified manually by our support team. Please contact OshudWala Help Desk below with your registered phone number or email.
          </p>
        </div>

        {/* Security Note */}
        <div className="rounded-2xl bg-surface-warm border border-brandBorder-subtle p-3.5 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-forest-700 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-brandText-secondary leading-relaxed">
            Our team will check and verify your account details and share a fresh login password directly with you.
          </p>
        </div>

        {/* Contact Action Buttons */}
        <div className="space-y-3">
          <a
            href={`tel:+${cleanHelplineNumber}`}
            className="w-full py-3 px-4 rounded-2xl bg-forest-700 hover:bg-forest-800 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition-all"
          >
            <Phone className="w-4 h-4" />
            <span>Call Helpline: {helplineNumber}</span>
          </a>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition-all"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Contact on WhatsApp</span>
          </a>
        </div>

        {/* Footer Links */}
        <div className="pt-3 border-t border-brandBorder-subtle flex items-center justify-between text-xs font-semibold">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-forest-700 hover:text-forest-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Login</span>
          </Link>

          <Link
            to="/help"
            className="inline-flex items-center gap-1 text-brandText-secondary hover:text-forest-800 transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Help Center</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
