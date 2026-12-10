import React, { useState, useRef, useEffect, Suspense, lazy } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import TopSearchBar from '../components/home/TopSearchBar';
import HeroBanner from '../components/home/HeroBanner';
import OrderChannels from '../components/home/OrderChannels';
const DoctorsAndClinicsDirectory = lazy(() => import('../components/home/DoctorsAndClinicsDirectory'));
const FeaturedDoctors = lazy(() => import('../components/home/FeaturedDoctors'));
const FeaturedClinics = lazy(() => import('../components/home/FeaturedClinics'));
const FeaturedPharmacies = lazy(() => import('../components/home/FeaturedPharmacies'));
const AllPharmaciesSection = lazy(() => import('../components/home/AllPharmaciesSection'));
const CategoryGrid = lazy(() => import('../components/home/CategoryGrid'));
const HowItWorks = lazy(() => import('../components/home/HowItWorks'));
const WhyChooseUs = lazy(() => import('../components/home/WhyChooseUs'));
const FaqSection = lazy(() => import('../components/home/FaqSection'));
const PrescriptionModal = lazy(() => import('../components/home/PrescriptionModal'));
import FloatingOrderBar from '../components/common/FloatingOrderBar';
import { useLanguage } from '../context/LanguageContext';

export const HomePage = () => {
  const navigate = useNavigate();
  const [isPrescriptionModalOpen, setIsPrescriptionModalOpen] = useState(false);
  const [selectedPharmacyForRx, setSelectedPharmacyForRx] = useState(null);
  const location = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('uploadPrescription') === '1') {
      setIsPrescriptionModalOpen(true);
      navigate('/', { replace: true });
    }
  }, [location.search, navigate]);
  const [showStickyQuickActions, setShowStickyQuickActions] = useState(false);
  const orderChannelsRef = useRef(null);
  const { t } = useLanguage();

  useEffect(() => {
    const checkOrderChannelsVisibility = () => {
      const el = orderChannelsRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const headerHeight = parseInt(
        getComputedStyle(document.documentElement).getPropertyValue('--header-height') || '68',
        10
      );
      // Sticky TopSearchBar (Row 1) is ~72px tall below Header
      const topCoveredBoundary = headerHeight + 72;
      // MobileBottomNav sits at bottom (~76px height)
      const bottomVisibleBoundary = window.innerHeight - 76;

      const isVisible =
        rect.bottom > topCoveredBoundary + 12 && rect.top < bottomVisibleBoundary;

      setShowStickyQuickActions(!isVisible);
    };

    checkOrderChannelsVisibility();
    window.addEventListener('scroll', checkOrderChannelsVisibility, { passive: true });
    window.addEventListener('resize', checkOrderChannelsVisibility, { passive: true });

    let resizeObserver;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(checkOrderChannelsVisibility);
      resizeObserver.observe(document.body);
    }

    return () => {
      window.removeEventListener('scroll', checkOrderChannelsVisibility);
      window.removeEventListener('resize', checkOrderChannelsVisibility);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, []);

  return (
    <div className="space-y-2 pb-12 animate-fade-in">
      {/* SECTION 1 — SLEEK TOP SEARCH BAR, VOICE RECOGNITION & CART PILL */}
      <TopSearchBar
        onOpenPrescription={() => setIsPrescriptionModalOpen(true)}
        showMobileQuickActions={showStickyQuickActions}
      />

      {/* SECTION 2 — PROMOTIONAL BANNER */}
      <HeroBanner onOpenPrescription={() => setIsPrescriptionModalOpen(true)} />

      {/* SECTION 3 — GET YOUR MEDICINES VIA (Prescription, Call, WhatsApp) */}
      <div ref={orderChannelsRef}>
        <OrderChannels onOpenPrescription={() => setIsPrescriptionModalOpen(true)} />
      </div>

      {/* SECTION 3.5 — REGISTERED DIRECTORY CARDS (Find Doctors & Explore Clinics) */}
      <Suspense fallback={null}>
      <DoctorsAndClinicsDirectory />

      {/* SECTION 4 — FEATURED DOCTORS */}
      <FeaturedDoctors
        onBookDoctor={(doc) => navigate(`/doctors/${doc.id}`)}
      />

      {/* SECTION 4.5 — FEATURED CLINICS (with doctors available for appointment) */}
      <FeaturedClinics
        onBookDoctor={(doc) => navigate(`/doctors/${doc.id}`)}
      />

      {/* SECTION 5 — FEATURED PHARMACIES */}
      <FeaturedPharmacies
        onUploadPrescription={(pharm) => {
          setSelectedPharmacyForRx(pharm || null);
          setIsPrescriptionModalOpen(true);
        }}
      />

      {/* SECTION 5.5 — ALL PHARMACIES (including PharmacyHub) */}
      <AllPharmaciesSection
        onUploadPrescription={(pharm) => {
          setSelectedPharmacyForRx(pharm || null);
          setIsPrescriptionModalOpen(true);
        }}
      />

      {/* SECTION 6 — CATEGORIES */}
      <CategoryGrid />

      {/* SECTION 7 — HOW IT WORKS */}
      {/* <HowItWorks /> */}

      {/* SECTION 8 — WHY CHOOSE OSHUD WALA */}
      <WhyChooseUs />

      {/* SECTION 9 — FAQ */}
      <FaqSection />

      {/* SECTION 10 — HEALTHCARE SAFETY & LEGAL COMPLIANCE BAR */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="bg-forest-50/80 border border-brandBorder-subtle rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-forest-100 text-forest-800 flex items-center justify-center flex-shrink-0 shadow-xs">
              <ShieldCheck className="w-6 h-6 text-forest-700" />
            </div>
            <div>
              <p className="font-heading font-extrabold text-forest-900 text-sm">
                {t('safety_title', 'Certified Patient Safety & Data Confidentiality')}
              </p>
              <p className="text-brandText-secondary text-[11px] sm:text-xs mt-0.5 max-w-xl">
                {t('safety_desc', 'Every prescription is verified by registered pharmacists. Medical consultations and deliveries are governed by official healthcare standards and privacy safeguards.')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0 w-full sm:w-auto justify-end">
            <Link
              to="/privacy-policy"
              className="px-4 py-2 rounded-xl bg-surface-pure hover:bg-forest-100 border border-brandBorder-subtle text-forest-900 font-bold text-xs transition-colors shadow-xs"
            >
              {t('privacy_policy', 'Privacy Policy')}
            </Link>
            <Link
              to="/terms-conditions"
              className="px-4 py-2 rounded-xl bg-forest-800 hover:bg-forest-900 text-white font-bold text-xs transition-colors shadow-xs"
            >
              {t('terms_conditions', 'Terms & Conditions')}
            </Link>
          </div>
        </div>
      </div>

      {/* MODALS */}
      <PrescriptionModal
        isOpen={isPrescriptionModalOpen}
        onClose={() => {
          setIsPrescriptionModalOpen(false);
          setSelectedPharmacyForRx(null);
        }}
        selectedPharmacy={selectedPharmacyForRx}
      />

      {/* Persistent floating quick-action bar when scrolling */}
      </Suspense>

      <FloatingOrderBar onOpenPrescription={() => setIsPrescriptionModalOpen(true)} />
    </div>
  );
};

export default HomePage;
