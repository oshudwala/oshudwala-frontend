import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, HelpCircle, Phone } from 'lucide-react';

const FAQS = [
  {
    q: 'How do I book a doctor appointment on Oshud Wala?',
    a: 'Go to the Appointments page, choose your preferred clinic or doctor, select an available consultation date, and confirm your booking to receive your live queue token immediately.',
  },
  {
    q: 'How does the Live Queue Token work?',
    a: 'Once booked, your token number is tracked in real time under Appointments → My Appointments. You can see the currently serving token and estimated wait time before arriving at the clinic.',
  },
  {
    q: 'How do I upload a prescription to order medicines?',
    a: 'Add your medicines to the cart or visit the Shop/Checkout page and attach a clear photo or PDF of your doctor’s prescription. Our partner pharmacy will verify and pack your order.',
  },
  {
    q: 'Can I cancel my doctor appointment?',
    a: 'Yes, you can cancel an upcoming appointment from the Appointments page before it is marked Completed. Completed appointments are locked and cannot be cancelled.',
  },
  {
    q: 'What payment methods are accepted?',
    a: 'You can pay at the clinic desk for consultations or choose Cash on Delivery / online payment options available at checkout for medicine orders.',
  },
];

const FaqPage = () => {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 sm:py-12 space-y-6">
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Frequently Asked Questions</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-forest-900">
          How can we help you?
        </h1>
        <p className="text-xs sm:text-sm text-brandText-secondary">
          Quick answers about doctor bookings, live queue tokens, prescriptions, and medicine delivery.
        </p>
      </div>

      <div className="space-y-3">
        {FAQS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div
              key={idx}
              className="bg-surface-pure rounded-2xl border border-brandBorder-subtle shadow-sm overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left"
              >
                <span className="font-bold text-sm sm:text-base text-forest-900">{item.q}</span>
                <ChevronDown
                  className={`w-4 h-4 text-forest-700 flex-shrink-0 transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div className="px-5 pb-4 text-xs sm:text-sm text-brandText-secondary leading-relaxed border-t border-brandBorder-subtle/60 pt-3">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div>
          <p className="font-bold text-sm text-forest-900">Still have questions?</p>
          <p className="text-xs text-brandText-secondary">Our support team is available Mon–Sat, 10 AM – 6 PM.</p>
        </div>
        <Link
          to="/help"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors"
        >
          <Phone className="w-3.5 h-3.5" />
          <span>Visit Help Center</span>
        </Link>
      </div>
    </div>
  );
};

export default FaqPage;
