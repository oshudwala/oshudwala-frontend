import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Trash2,
  ShieldCheck,
  Lock,
  Mail,
  ArrowLeft,
  Printer,
  ChevronRight,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Database,
  FileCheck2,
  Copy,
  Send,
  UserX,
  Info,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export const AccountDeletionPage = () => {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [activeSection, setActiveSection] = useState('overview');
  const [requestType, setRequestType] = useState('FULL_DELETION');
  const [partialItems, setPartialItems] = useState([
    'Saved Delivery Addresses',
    'Uploaded Prescription Images',
  ]);
  const [fullName, setFullName] = useState('');
  const [contactIdentifier, setContactIdentifier] = useState('');
  const [accountRole, setAccountRole] = useState('Patient');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (user) {
      setFullName((prev) => prev || user.fullName || user.name || '');
      setContactIdentifier((prev) => prev || user.phone || user.email || '');
      const rawRole = typeof user.role === 'object' ? user.role?.name : user.role;
      if (rawRole) {
        const normalized = String(rawRole).replace('_', ' ');
        setAccountRole(normalized.charAt(0).toUpperCase() + normalized.slice(1).toLowerCase());
      }
    }
  }, [user]);

  const scrollTo = (id) => {
    setActiveSection(id);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const sections = [
    { id: 'overview', title: '1. Overview & Your Rights' },
    { id: 'request-form', title: '2. Request Deletion Online' },
    { id: 'manual-steps', title: '3. Manual Email Process' },
    { id: 'partial-erasure', title: '4. Partial Data Erasure' },
    { id: 'data-deleted', title: '5. Data Permanently Deleted' },
    { id: 'data-retained', title: '6. Statutory Data Retention' },
    { id: 'consequences', title: '7. Impact & Active Orders' },
    { id: 'contact', title: '8. Data Protection Contact' },
  ];

  const partialOptions = [
    'Saved Delivery Addresses',
    'Uploaded Prescription Images',
    'Consultation Notes & Vitals',
    'Shopping Cart & Preferences',
    'Push Notification Tokens',
  ];

  const togglePartialOption = (option) => {
    setPartialItems((prev) =>
      prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]
    );
  };

  const buildRequestPayload = () => {
    const cleanName = fullName.trim() || '[Your Full Name]';
    const cleanContact = contactIdentifier.trim() || '[Registered Phone Number / Email]';
    const scopeLabel =
      requestType === 'FULL_DELETION'
        ? 'Permanent Account Deletion & Full Data Erasure'
        : `Partial Data Erasure (${partialItems.length > 0 ? partialItems.join(', ') : 'Specified Data'})`;

    const subject =
      requestType === 'FULL_DELETION'
        ? `Account Deletion Request - ${cleanContact}`
        : `Partial Data Erasure Request - ${cleanContact}`;

    const bodyLines = [
      'Dear Oshud Wala Privacy & Data Protection Team,',
      '',
      'I am writing to formally submit a request regarding my Oshud Wala account and personal data under the Digital Personal Data Protection Act, 2023 (DPDPA).',
      '',
      `Request Type: ${scopeLabel}`,
      `Full Name: ${cleanName}`,
      `Registered Phone / Email: ${cleanContact}`,
      `Account Type: ${accountRole}`,
      user?.id ? `User ID: ${user.id}` : null,
      reason.trim() ? `Reason (Optional): ${reason.trim()}` : null,
      '',
      requestType === 'FULL_DELETION'
        ? 'I confirm that I understand permanent account deletion is irreversible once verified and processed, and any unused rewards/coins will be forfeited.'
        : 'Please erase the selected non-statutory data records listed above while keeping my account active.',
      '',
      'Please send an OTP/confirmation verification to my registered contact details to complete this request.',
      '',
      'Thank you,',
      cleanName,
    ].filter((line) => line !== null);

    return {
      subject,
      body: bodyLines.join('\n'),
    };
  };

  const copyText = async (text, successMsg) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast(successMsg, 'success');
    } catch {
      addToast('Unable to copy automatically. Please copy oshudwala@gmail.com manually.', 'info');
    }
  };

  const handleOpenEmailRequest = (e) => {
    e.preventDefault();
    if (!contactIdentifier.trim()) {
      addToast('Please enter your registered mobile number or email address.', 'warning');
      return;
    }
    if (requestType === 'PARTIAL_ERASURE' && partialItems.length === 0) {
      addToast('Please select at least one data category for partial erasure.', 'warning');
      return;
    }
    if (!confirmed) {
      addToast('Please confirm the acknowledgment checkbox before submitting.', 'warning');
      return;
    }

    const { subject, body } = buildRequestPayload();
    const mailtoUrl = `mailto:oshudwala@gmail.com?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;

    window.location.href = mailtoUrl;
    addToast('Opening your email client with the pre-filled deletion request.', 'success');
  };

  const handleCopyFormattedRequest = () => {
    if (!contactIdentifier.trim()) {
      addToast('Enter your registered mobile number or email first to personalize the template.', 'info');
    }
    const { subject, body } = buildRequestPayload();
    const formatted = `To: oshudwala@gmail.com\nSubject: ${subject}\n\n${body}`;
    copyText(formatted, 'Deletion request email template copied to clipboard!');
  };

  return (
    <div className="min-h-screen bg-surface-canvas py-10 sm:py-14 animate-fade-in">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Navigation Breadcrumb & Back button */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-brandText-secondary">
            <Link to="/" className="hover:text-forest-700 flex items-center gap-1 font-semibold">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-forest-900 font-bold">Account Deletion &amp; Data Erasure</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11px] text-brandText-muted flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-forest-600" />
              <span>Last Updated: December 2026</span>
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl border border-brandBorder-subtle bg-surface-pure hover:bg-forest-50 text-forest-800 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-forest-600" />
              <span>Print Guide</span>
            </button>
          </div>
        </div>

        {/* Hero Banner */}
        <div className="bg-gradient-to-r from-forest-900 via-forest-800 to-forest-900 text-white rounded-3xl p-8 sm:p-10 shadow-card relative overflow-hidden">
          <div className="relative z-10 max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-400/30">
              <UserX className="w-4 h-4" />
              <span>User Data Rights &amp; DPDPA 2023 Compliance</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-heading font-extrabold tracking-tight">
              Account Deletion &amp; Data Erasure
            </h1>
            <p className="text-xs sm:text-sm text-forest-100/90 leading-relaxed">
              You have complete control over your personal and healthcare data on Oshud Wala. Request permanent account closure or selective data erasure anytime by contacting{' '}
              <a
                href="mailto:oshudwala@gmail.com"
                className="font-bold text-emerald-300 underline underline-offset-2 hover:text-white"
              >
                oshudwala@gmail.com
              </a>
              .
            </p>
          </div>

          {/* Decorative backdrop */}
          <div className="absolute right-6 -bottom-10 opacity-10 pointer-events-none hidden md:block">
            <ShieldCheck className="w-52 h-52" />
          </div>
        </div>

        {/* Main Content Grid: Sticky Sidebar + Sections */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Sticky Table of Contents */}
          <div className="lg:col-span-4 sticky top-6 hidden lg:block">
            <div className="bg-surface-pure rounded-3xl p-6 border border-brandBorder-subtle shadow-card space-y-3">
              <h2 className="font-heading font-bold text-sm text-forest-900 uppercase tracking-wider">
                Erasure Guide
              </h2>
              <nav className="space-y-1">
                {sections.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => scrollTo(item.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-between ${
                      activeSection === item.id
                        ? 'bg-forest-50 text-forest-900 border-l-4 border-forest-600 font-bold'
                        : 'text-brandText-secondary hover:text-forest-900 hover:bg-surface-warm'
                    }`}
                  >
                    <span>{item.title}</span>
                    <ChevronRight className="w-3 h-3 text-gray-400" />
                  </button>
                ))}
              </nav>

              <div className="pt-4 border-t border-brandBorder-subtle text-xs text-brandText-muted space-y-1.5">
                <p>Data Protection Desk:</p>
                <a
                  href="mailto:oshudwala@gmail.com"
                  className="text-forest-700 font-bold hover:underline block"
                >
                  oshudwala@gmail.com
                </a>
                <button
                  type="button"
                  onClick={() => copyText('oshudwala@gmail.com', 'Email copied: oshudwala@gmail.com')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-forest-700 hover:text-forest-900"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy Email Address</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Full Content */}
          <div className="lg:col-span-8 bg-surface-pure rounded-3xl p-6 sm:p-10 border border-brandBorder-subtle shadow-card space-y-8 text-forest-950 text-xs sm:text-sm leading-relaxed">
            {/* Section 1 */}
            <section id="overview" className="space-y-3 border-b border-brandBorder-subtle pb-6 scroll-mt-20">
              <h2 className="font-heading font-bold text-lg text-forest-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-forest-700" />
                <span>1. Overview &amp; Your Right to Erasure</span>
              </h2>
              <p>
                At <strong>Oshud Wala</strong> (operated by <strong>Oshud Wala Health Technologies Pvt. Ltd.</strong>), we respect your right to privacy and data ownership under the <strong>Digital Personal Data Protection Act, 2023 (DPDPA)</strong> and applicable platform data safety standards for both our Web portal and Mobile applications.
              </p>
              <p>
                Whether you are a registered patient, partner clinic, doctor, pharmacist, or delivery rider, you can request either <strong>full account deletion</strong> or <strong>partial erasure of specific non-statutory personal data</strong> at any time using the request tool below or by writing directly to{' '}
                <a href="mailto:oshudwala@gmail.com" className="text-forest-700 font-bold hover:underline">
                  oshudwala@gmail.com
                </a>
                .
              </p>
            </section>

            {/* Section 2: Interactive Request Builder */}
            <section id="request-form" className="space-y-4 border-b border-brandBorder-subtle pb-8 scroll-mt-20">
              <h2 className="font-heading font-bold text-lg text-forest-900 flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-600" />
                <span>2. Submit an Account Deletion or Data Erasure Request</span>
              </h2>
              <p className="text-brandText-secondary">
                Fill out your registered account details below to generate and send an authenticated deletion request directly to{' '}
                <strong className="text-forest-900">oshudwala@gmail.com</strong>. Our verification team responds within 48 business hours.
              </p>

              <form
                onSubmit={handleOpenEmailRequest}
                className="bg-surface-warm border border-brandBorder-subtle rounded-2xl p-5 sm:p-6 space-y-5"
              >
                {/* Request Scope Selector */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-forest-900 uppercase tracking-wider">
                    Select Request Type
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setRequestType('FULL_DELETION')}
                      className={`p-3.5 rounded-xl border text-left transition-all ${
                        requestType === 'FULL_DELETION'
                          ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-500/20'
                          : 'bg-surface-pure border-brandBorder-subtle hover:border-forest-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-forest-900 text-xs sm:text-sm">
                          Delete Entire Account
                        </span>
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            requestType === 'FULL_DELETION'
                              ? 'border-rose-600 bg-rose-600'
                              : 'border-gray-300'
                          }`}
                        >
                          {requestType === 'FULL_DELETION' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </span>
                      </div>
                      <p className="text-[11px] text-brandText-secondary mt-1">
                        Permanently close account &amp; erase personal profile data.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRequestType('PARTIAL_ERASURE')}
                      className={`p-3.5 rounded-xl border text-left transition-all ${
                        requestType === 'PARTIAL_ERASURE'
                          ? 'bg-forest-50 border-forest-500 ring-2 ring-forest-500/20'
                          : 'bg-surface-pure border-brandBorder-subtle hover:border-forest-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-forest-900 text-xs sm:text-sm">
                          Partial Data Erasure
                        </span>
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            requestType === 'PARTIAL_ERASURE'
                              ? 'border-forest-600 bg-forest-600'
                              : 'border-gray-300'
                          }`}
                        >
                          {requestType === 'PARTIAL_ERASURE' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </span>
                      </div>
                      <p className="text-[11px] text-brandText-secondary mt-1">
                        Erase specific stored records while keeping your account active.
                      </p>
                    </button>
                  </div>
                </div>

                {/* Partial Data Options */}
                {requestType === 'PARTIAL_ERASURE' && (
                  <div className="space-y-2 p-4 bg-surface-pure rounded-xl border border-brandBorder-subtle">
                    <p className="text-xs font-bold text-forest-900">
                      Select Data Categories to Erase:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {partialOptions.map((option) => (
                        <label
                          key={option}
                          className="flex items-center gap-2 text-xs text-forest-900 cursor-pointer select-none p-1.5 rounded-lg hover:bg-surface-warm"
                        >
                          <input
                            type="checkbox"
                            checked={partialItems.includes(option)}
                            onChange={() => togglePartialOption(option)}
                            className="rounded border-gray-300 text-forest-700 focus:ring-forest-600"
                          />
                          <span>{option}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {/* User Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-forest-900 mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your registered name"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-brandBorder-subtle bg-surface-pure text-xs sm:text-sm text-forest-950 focus:outline-none focus:ring-2 focus:ring-forest-600/30 focus:border-forest-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-forest-900 mb-1.5">
                      Registered Phone Number or Email <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={contactIdentifier}
                      onChange={(e) => setContactIdentifier(e.target.value)}
                      placeholder="+91 98XXXXXXXX or you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-brandBorder-subtle bg-surface-pure text-xs sm:text-sm text-forest-950 focus:outline-none focus:ring-2 focus:ring-forest-600/30 focus:border-forest-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-forest-900 mb-1.5">
                      Account Type
                    </label>
                    <select
                      value={accountRole}
                      onChange={(e) => setAccountRole(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-brandBorder-subtle bg-surface-pure text-xs sm:text-sm text-forest-950 focus:outline-none focus:ring-2 focus:ring-forest-600/30 focus:border-forest-600"
                    >
                      <option value="Patient">Patient</option>
                      <option value="Doctor">Doctor</option>
                      <option value="Pharmacy">Partner Pharmacy / Pharmacist</option>
                      <option value="Clinic">Partner Clinic / Receptionist</option>
                      <option value="Rider">Delivery Rider</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-forest-900 mb-1.5">
                      Reason for Request (Optional)
                    </label>
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g., No longer needed, privacy preference..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-brandBorder-subtle bg-surface-pure text-xs sm:text-sm text-forest-950 focus:outline-none focus:ring-2 focus:ring-forest-600/30 focus:border-forest-600"
                    />
                  </div>
                </div>

                {/* Confirmation Checkbox */}
                <label className="flex items-start gap-2.5 text-xs text-brandText-secondary cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-0.5 rounded border-gray-300 text-forest-700 focus:ring-forest-600"
                  />
                  <span>
                    I verify that I am the rightful owner of this account and understand that{' '}
                    {requestType === 'FULL_DELETION'
                      ? 'permanent account deletion is irreversible once processed, and statutory pharmacy/tax records will be retained only as required by Indian law.'
                      : 'the selected non-statutory records will be permanently erased from active systems.'}
                  </span>
                </label>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 shadow-sm transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send Request to oshudwala@gmail.com</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyFormattedRequest}
                    className="px-4 py-2.5 rounded-xl border border-brandBorder-subtle bg-surface-pure hover:bg-forest-50 text-forest-900 font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors"
                  >
                    <Copy className="w-4 h-4 text-forest-700" />
                    <span>Copy Request Email Template</span>
                  </button>
                </div>
              </form>
            </section>

            {/* Section 3: Manual Steps */}
            <section id="manual-steps" className="space-y-3 border-b border-brandBorder-subtle pb-6 scroll-mt-20">
              <h2 className="font-heading font-bold text-lg text-forest-900 flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-forest-700" />
                <span>3. Step-by-Step Manual Deletion Process</span>
              </h2>
              <p>
                If you prefer not to use the form above, you can delete your account at any time from either the Oshud Wala mobile app or any email client by following these steps:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="p-4 bg-surface-warm rounded-2xl border border-brandBorder-subtle space-y-1.5">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-forest-800 text-white text-xs font-bold">
                    1
                  </span>
                  <h4 className="font-bold text-forest-900">Send Email Request</h4>
                  <p className="text-xs text-brandText-secondary">
                    Email{' '}
                    <a href="mailto:oshudwala@gmail.com" className="text-forest-700 font-bold underline">
                      oshudwala@gmail.com
                    </a>{' '}
                    with the subject <strong>&ldquo;Account Deletion Request&rdquo;</strong> and include your registered phone number or email.
                  </p>
                </div>

                <div className="p-4 bg-surface-warm rounded-2xl border border-brandBorder-subtle space-y-1.5">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-forest-800 text-white text-xs font-bold">
                    2
                  </span>
                  <h4 className="font-bold text-forest-900">Identity Verification</h4>
                  <p className="text-xs text-brandText-secondary">
                    To prevent unauthorized deletion, our support officer will verify your identity via an OTP or registered email confirmation within 48 business hours.
                  </p>
                </div>

                <div className="p-4 bg-surface-warm rounded-2xl border border-brandBorder-subtle space-y-1.5">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-forest-800 text-white text-xs font-bold">
                    3
                  </span>
                  <h4 className="font-bold text-forest-900">Confirmation &amp; Purge</h4>
                  <p className="text-xs text-brandText-secondary">
                    Once active orders/settlements conclude, all eligible personal data is permanently purged within <strong>7 to 15 business days</strong>, and a closure confirmation is sent.
                  </p>
                </div>
              </div>
            </section>

            {/* Section 4: Partial Data Erasure */}
            <section id="partial-erasure" className="space-y-3 border-b border-brandBorder-subtle pb-6 scroll-mt-20">
              <h2 className="font-heading font-bold text-lg text-forest-900 flex items-center gap-2">
                <Database className="w-5 h-5 text-forest-700" />
                <span>4. Deleting Specific Data Without Closing Your Account</span>
              </h2>
              <p>
                You do not need to delete your entire Oshud Wala account to remove specific information:
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-brandText-secondary">
                <li>
                  <strong className="text-forest-900">Saved Delivery Addresses:</strong> Remove any saved residential or clinic addresses directly from your{' '}
                  <Link to="/profile" className="text-forest-700 font-bold hover:underline">
                    Profile Settings
                  </Link>
                  .
                </li>
                <li>
                  <strong className="text-forest-900">Shopping Cart Items:</strong> Clear items immediately inside the Cart drawer or{' '}
                  <Link to="/cart" className="text-forest-700 font-bold hover:underline">
                    Cart Page
                  </Link>
                  .
                </li>
                <li>
                  <strong className="text-forest-900">Non-Statutory Medical Notes &amp; Prescriptions:</strong> Email{' '}
                  <a href="mailto:oshudwala@gmail.com" className="text-forest-700 font-bold hover:underline">
                    oshudwala@gmail.com
                  </a>{' '}
                  (or select &ldquo;Partial Data Erasure&rdquo; above) to remove specific uploaded files not tied to an active or statutorily locked pharmacy dispense record.
                </li>
              </ul>
            </section>

            {/* Section 5: Data Deleted */}
            <section id="data-deleted" className="space-y-3 border-b border-brandBorder-subtle pb-6 scroll-mt-20">
              <h2 className="font-heading font-bold text-lg text-forest-900 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                <span>5. Data Permanently Deleted Upon Account Closure</span>
              </h2>
              <p>
                When a full account deletion request is verified and completed, the following personal data is permanently removed from active production databases and object storage:
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-brandText-secondary">
                <li>
                  <strong className="text-forest-900">Identity &amp; Authentication:</strong> Full name, email address, mobile number, hashed password, active JWT refresh tokens, and login sessions.
                </li>
                <li>
                  <strong className="text-forest-900">Profile &amp; Health Metadata:</strong> Blood group, listed allergies, self-entered medical notes, and saved delivery addresses (with pincodes and landmarks).
                </li>
                <li>
                  <strong className="text-forest-900">App Preferences &amp; Engagement:</strong> Shopping cart contents, push notification device tokens (FCM), referral codes, and notification logs.
                </li>
                <li>
                  <strong className="text-forest-900">Non-Dispensed Uploads:</strong> Uploaded prescription images that were not part of a completed Schedule H/H1 pharmacy sale.
                </li>
              </ul>
            </section>

            {/* Section 6: Data Retained */}
            <section id="data-retained" className="space-y-3 border-b border-brandBorder-subtle pb-6 scroll-mt-20">
              <h2 className="font-heading font-bold text-lg text-forest-900 flex items-center gap-2">
                <Lock className="w-5 h-5 text-forest-700" />
                <span>6. Data Retained Strictly for Statutory &amp; Legal Compliance</span>
              </h2>
              <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 space-y-2">
                <p className="font-bold text-emerald-950 flex items-center gap-2 text-xs sm:text-sm">
                  <Info className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                  <span>Why Certain Healthcare &amp; Financial Logs Are Archived</span>
                </p>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  As a regulated Indian healthcare and pharmacy facilitator, Oshud Wala is legally obligated under the <strong>Drugs and Cosmetics Act, 1940 &amp; Rules, 1945</strong>, the <strong>Goods and Services Tax (GST) Act</strong>, and RBI payment audit norms to retain limited statutory records even after an account is deleted.
                </p>
              </div>

              <div className="overflow-x-auto border border-brandBorder-subtle rounded-2xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-warm border-b border-brandBorder-subtle text-forest-900">
                      <th className="py-3 px-4 font-bold">Record Category</th>
                      <th className="py-3 px-4 font-bold">Legal Basis</th>
                      <th className="py-3 px-4 font-bold">Retention &amp; Security</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brandBorder-subtle text-brandText-secondary">
                    <tr>
                      <td className="py-3 px-4 font-semibold text-forest-900">
                        Dispensed Prescription Audit Logs
                      </td>
                      <td className="py-3 px-4">Drugs &amp; Cosmetics Rules, 1945 (Schedule H/H1)</td>
                      <td className="py-3 px-4">
                        Encrypted read-only archive for up to 3 years (or as mandated by State Drug Control), never used for marketing.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-semibold text-forest-900">
                        GST Tax Invoices &amp; Payment Ledgers
                      </td>
                      <td className="py-3 px-4">Indian Income Tax &amp; GST Audit Laws</td>
                      <td className="py-3 px-4">
                        Retained up to 8 financial years in restricted accounting ledgers solely for statutory tax audits and fraud prevention.
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-semibold text-forest-900">
                        Security &amp; Fraud Prevention Logs
                      </td>
                      <td className="py-3 px-4">IT Act, 2000 / DPDPA Legitimate Uses</td>
                      <td className="py-3 px-4">
                        Minimal anonymized audit trail purged automatically once retention windows expire.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section 7: Consequences */}
            <section id="consequences" className="space-y-3 border-b border-brandBorder-subtle pb-6 scroll-mt-20">
              <h2 className="font-heading font-bold text-lg text-forest-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <span>7. Important Considerations Before Deletion</span>
              </h2>
              <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 space-y-2 text-amber-950">
                <ul className="list-disc pl-5 space-y-1.5 text-xs text-amber-900">
                  <li>
                    <strong>Active Orders &amp; Appointments:</strong> All ongoing medicine deliveries, COD settlements, refund claims, or scheduled doctor appointments must be completed or cancelled before account deletion can be finalized.
                  </li>
                  <li>
                    <strong>Oshud Coins &amp; Wallet Balances:</strong> Any promotional referral bonuses, unused Oshud Coins, or active discount coupons will be permanently forfeited upon deletion. Partner pharmacies/riders should withdraw pending wallet payouts prior to requesting closure.
                  </li>
                  <li>
                    <strong>Irreversible Action:</strong> Deleted accounts cannot be recovered. Signing up again later will register a completely new account with zero prior history.
                  </li>
                </ul>
              </div>
            </section>

            {/* Section 8: Contact */}
            <section id="contact" className="space-y-4 scroll-mt-20">
              <h2 className="font-heading font-bold text-lg text-forest-900 flex items-center gap-2">
                <Mail className="w-5 h-5 text-forest-700" />
                <span>8. Data Protection &amp; Grievance Contact</span>
              </h2>
              <p>
                For any questions regarding account deletion, data erasure status, or privacy rights under DPDPA 2023, please contact our Data Protection &amp; Grievance Desk:
              </p>

              <div className="p-5 bg-forest-50/70 border border-forest-200 rounded-2xl space-y-2 text-xs">
                <p className="font-bold text-forest-900 text-sm">
                  Oshud Wala Data Protection &amp; Grievance Desk
                </p>
                <p className="text-forest-800">
                  <strong>Company:</strong> Oshud Wala Health Technologies Pvt. Ltd.
                </p>
                <p className="text-forest-800">
                  <strong>Office:</strong> Sector V, Salt Lake City, Kolkata, West Bengal - 700091, India
                </p>
                <p className="text-forest-800 flex flex-wrap items-center gap-2">
                  <span>
                    <strong>Deletion &amp; Privacy Email:</strong>{' '}
                    <a
                      href="mailto:oshudwala@gmail.com"
                      className="text-emerald-700 font-bold hover:underline"
                    >
                      oshudwala@gmail.com
                    </a>
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('oshudwala@gmail.com', 'Email copied: oshudwala@gmail.com')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-forest-200 text-forest-800 hover:bg-forest-100 font-semibold text-[11px]"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </button>
                </p>
                <p className="text-forest-800">
                  <strong>Response SLA:</strong> Initial acknowledgement within 48 business hours; erasure completed within 7–15 business days.
                </p>
              </div>
            </section>
          </div>
        </div>

        {/* Trust Badges */}
        <div className="bg-surface-pure rounded-3xl p-6 border border-brandBorder-subtle shadow-card flex flex-wrap items-center justify-around gap-4 text-center">
          <div className="flex items-center gap-2 text-forest-900 font-bold text-xs">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>DPDPA 2023 Compliant</span>
          </div>
          <div className="flex items-center gap-2 text-forest-900 font-bold text-xs">
            <Lock className="w-4 h-4 text-emerald-600" />
            <span>Verified Identity Protection</span>
          </div>
          <div className="flex items-center gap-2 text-forest-900 font-bold text-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Zero Commercial Data Sale</span>
          </div>
          <div className="flex items-center gap-2 text-forest-900 font-bold text-xs">
            <Mail className="w-4 h-4 text-emerald-600" />
            <span>oshudwala@gmail.com</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AccountDeletionPage;
