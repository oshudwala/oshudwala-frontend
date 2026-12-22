import React from 'react';
import { Link } from 'react-router-dom';
import { Facebook, Instagram, Youtube, Linkedin, Twitter, ArrowUpRight } from 'lucide-react';
import Logo from '../common/Logo';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';

export const Footer = () => {
  const { t, isBengali } = useLanguage();
  const { user, isPatient } = useAuth();

  return (
    <footer className="bg-forest-900 text-white pt-16 pb-28 lg:pb-10 border-t border-forest-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 lg:gap-8 pb-12 border-b border-forest-800/80">

          {/* Brand Info */}
          <div className="lg:col-span-1 space-y-4">
            <Logo variant="dark" />

            <p className="text-xs text-forest-200/90 leading-relaxed max-w-sm">
              {t(
                'footer_tagline',
                'Your trusted healthcare partner for medicines, doctor appointments, and verified pharmacy care. Closer to you, wherever you are.'
              )}
            </p>

            {/* Social Icons */}
            <div className="flex items-center gap-2.5 pt-2">
              {[
                {
                  icon: Facebook,
                  href: "https://www.facebook.com/share/1JqxSs2YNp/?ref=1/",
                  label: "Facebook",
                },
                {
                  icon: Instagram,
                  href: "https://www.instagram.com/oshudwala/",
                  label: "Instagram",
                },
                {
                  icon: Youtube,
                  href: null,
                  label: "YouTube",
                },
                {
                  icon: Linkedin,
                  href: "https://www.linkedin.com/in/injamul-mullick-674509454/",
                  label: "LinkedIn",
                },
                {
                  icon: Twitter,
                  href: null,
                  label: "X",
                },
              ].map((s) => {
                const Icon = s.icon;

                return (
                  <a
                    key={s.label}
                    href={s.href || undefined}
                    target={s.href ? "_blank" : undefined}
                    rel={s.href ? "noopener noreferrer" : undefined}
                    aria-label={s.label}
                    title={s.label}
                    className="w-8 h-8 rounded-full bg-forest-800 hover:bg-forest-600 flex items-center justify-center text-forest-200 hover:text-white transition-colors"
                    onClick={!s.href ? (e) => e.preventDefault() : undefined}
                  >
                    <Icon className="w-4 h-4" />
                  </a>
                );
              })}
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="font-heading font-bold text-sm text-white mb-4 tracking-wide">
              {t('quick_links', 'Quick Links')}
            </h4>

            <ul className="space-y-2.5 text-xs text-forest-200">
              <li>
                <Link to="/" className="hover:text-emerald-300 transition-colors">
                  {t('nav_home', 'Home')}
                </Link>
              </li>

              <li>
                <Link to="/appointments" className="hover:text-emerald-300 transition-colors">
                  {t('nav_appointments', 'Appointments')}
                </Link>
              </li>

              <li>
                <Link to="/shop" className="hover:text-emerald-300 transition-colors">
                  {t('nav_shop', 'Shop')}
                </Link>
              </li>

              <li>
                <Link to="/orders" className="hover:text-emerald-300 transition-colors">
                  {t('nav_orders', 'Orders')}
                </Link>
              </li>

              {(isPatient || user?.role === 'PATIENT') && (
                <li>
                  <Link to="/refers" className="hover:text-emerald-300 transition-colors">
                    {t('nav_refers', 'Refers')}
                  </Link>
                </li>
              )}
            </ul>
          </div>

          {/* Healthcare Services */}
          <div>
            <h4 className="font-heading font-bold text-sm text-white mb-4 tracking-wide">
              {t('services', 'Healthcare')}
            </h4>

            <ul className="space-y-2.5 text-xs text-forest-200">
              <li>
                <Link to="/appointments/doctors" className="hover:text-emerald-300 transition-colors">
                  {t('find_doctors_title', 'Find Doctors')}
                </Link>
              </li>

              <li>
                <Link to="/appointments/clinics" className="hover:text-emerald-300 transition-colors">
                  {t('explore_clinics_title', 'Explore Clinics')}
                </Link>
              </li>

              <li>
                <Link to="/?uploadPrescription=1" className="hover:text-emerald-300 transition-colors">
                  {t('upload_prescription', 'Upload Prescription')}
                </Link>
              </li>

              <li>
                <Link to="/shop" className="hover:text-emerald-300 transition-colors">
                  {t('categories_title', 'Medicine Categories')}
                </Link>
              </li>

              <li>
                <Link to="/appointments/my-appointments" className="hover:text-emerald-300 transition-colors">
                  {t('live_queue_tokens', 'Live Queue Tokens')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Support */}
          <div>
            <h4 className="font-heading font-bold text-sm text-white mb-4 tracking-wide">
              {t('contact_support', 'Support')}
            </h4>

            <ul className="space-y-2.5 text-xs text-forest-200">
              <li>
                <Link to="/help" className="hover:text-emerald-300 transition-colors">
                  {isBengali ? 'সাহায্য কেন্দ্র' : 'Help Center'}
                </Link>
              </li>

              <li>
                <Link to="/#faq" className="hover:text-emerald-300 transition-colors">
                  {t('faqs_title', 'FAQs')}
                </Link>
              </li>

              <li>
                <a
                  href="https://wa.me/918515052274"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-emerald-300 transition-colors flex items-center gap-1"
                >
                  {t('contact_support', 'Contact Support')}
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </li>

              <li>
                <Link to="/terms-conditions" className="hover:text-emerald-300 transition-colors">
                  {t('terms_conditions', 'Terms & Conditions')}
                </Link>
              </li>

              <li>
                <Link to="/privacy-policy" className="hover:text-emerald-300 transition-colors">
                  {t('privacy_policy', 'Privacy Policy')}
                </Link>
              </li>

              <li>
                <Link to="/account-deletion" className="hover:text-emerald-300 transition-colors">
                  {t('account_deletion', 'Account Deletion')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Download Our App */}
          <div className="space-y-3">
            <h4 className="font-heading font-bold text-sm text-white mb-4 tracking-wide">
              {isBengali ? 'অ্যাপ ডাউনলোড করুন' : 'Download Our App'}
            </h4>

            <p className="text-xs text-forest-200 leading-snug">
              {isBengali
                ? 'আইওএস এবং অ্যান্ড্রয়েডে দ্রুত ওষুধ ডেলিভারি ও সিরিয়াল ট্র্যাকিং অভিজ্ঞতা উপভোগ করুন।'
                : 'Experience fast medicine delivery and queue tracking on iOS & Android.'}
            </p>

            <div className="space-y-2.5 pt-1">
              {/* Google Play Badge */}
              <a
                href="https://play.google.com/store/apps/details?id=com.oshudwala.mobile"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-forest-800 hover:bg-forest-700/80 border border-forest-700 transition-all text-white"
              >
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M3.609 1.814L13.792 12 3.61 22.186a1.996 1.996 0 0 1-.61-.735V2.55c.162-.295.385-.548.609-.736zm11.305 11.308l2.67-2.67-12.44-7.072 9.77 9.742zm2.67-2.67l3.87 2.2a1.44 1.44 0 0 1 0 2.496l-3.87 2.2-2.385-2.448 2.385-2.448zm-12.44 7.072l12.44-7.072-2.67-2.67-9.77 9.742z" />
                </svg>

                <div className="text-left">
                  <p className="text-[9px] uppercase tracking-wider text-forest-300 leading-none">
                    GET IT ON
                  </p>
                  <p className="text-xs font-bold leading-tight">Google Play</p>
                </div>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-forest-300 gap-3">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <p>{t('footer_rights', '© 2026 Oshud Wala. All rights reserved.')}</p>

            <span className="hidden sm:inline text-forest-700">•</span>

            <Link
              to="/privacy-policy"
              className="hover:text-emerald-300 transition-colors underline-offset-2 hover:underline"
            >
              {t('privacy_policy', 'Privacy Policy')}
            </Link>

            <span className="hidden sm:inline text-forest-700">•</span>

            <Link
              to="/terms-conditions"
              className="hover:text-emerald-300 transition-colors underline-offset-2 hover:underline"
            >
              {t('terms_conditions', 'Terms & Conditions')}
            </Link>

            <span className="hidden sm:inline text-forest-700">•</span>

            <Link
              to="/account-deletion"
              className="hover:text-emerald-300 transition-colors underline-offset-2 hover:underline"
            >
              {t('account_deletion', 'Account Deletion ')}
            </Link>
          </div>

          <p className="text-emerald-400 font-medium">
            {isBengali ? 'উন্নত স্বাস্থ্যসেবায় একটি সুস্থ আগামী।' : 'Better Healthcare. A Healthier Tomorrow.'}
          </p>
        </div>

        {/* Developer Credit - Bottom Center */}
        <div className="mt-6 pt-4 border-t border-forest-800/60 flex items-center justify-center gap-2 text-center">
          <span className="text-xs text-forest-300/90 tracking-wide">
            Developed by
          </span>
          <a
            href="https://sctecnoit.in"
            target="_blank"
            rel="noopener noreferrer"
            title="SCTECNOIT"
            className="inline-flex items-center"
          >
            <img
              src="/sctecnoit-logo.png"
              alt="SCTECNOIT"
              className="h-12 sm:h-14 w-auto object-contain -my-2 select-none transition-transform duration-200 hover:scale-105"
              style={{
                filter: 'brightness(1.06) contrast(1.35) invert(1) hue-rotate(180deg) saturate(1.3)',
                mixBlendMode: 'screen',
              }}
            />
          </a>
        </div>

      </div>
    </footer>
  );
};

export default Footer;
