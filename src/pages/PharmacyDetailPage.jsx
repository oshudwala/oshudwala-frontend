import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  MapPin,
  Phone,
  Clock,
  Star,
  ShieldCheck,
  FileUp,
  ShoppingBag,
  Stethoscope,
  CheckCircle2,
} from 'lucide-react';
import { pharmacyService } from '../services/pharmacyService';
import { pharmacyApi } from '../services/api/pharmacy.api';
import PrescriptionModal from '../components/home/PrescriptionModal';
import { useLanguage } from '../context/LanguageContext';

export const PharmacyDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [pharmacy, setPharmacy] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRxModalOpen, setIsRxModalOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      setIsLoading(true);
      try {
        const res = await pharmacyService.getPharmacyById(id);
        if (isMounted) setPharmacy(res?.pharmacy || null);
      } catch {
        if (isMounted) setPharmacy(null);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, [id]);

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-pulse space-y-5">
        <div className="h-5 w-32 bg-forest-100 rounded" />
        <div className="h-64 w-full bg-forest-50 rounded-3xl" />
        <div className="h-32 w-full bg-forest-50 rounded-3xl" />
      </div>
    );
  }

  if (!pharmacy) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <Building2 className="w-12 h-12 text-forest-300 mx-auto mb-3" />
        <h1 className="text-xl font-heading font-extrabold text-forest-900">Pharmacy Not Found</h1>
        <p className="text-sm text-brandText-secondary mt-1 mb-5">
          This pharmacy may be inactive or unavailable right now.
        </p>
        <Link
          to="/pharmacies"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-forest-700 text-white font-bold text-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Pharmacies</span>
        </Link>
      </div>
    );
  }

  const liveStatus = pharmacyApi.getPharmacyStatus(pharmacy.id);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 pb-20 animate-fade-in">
      <button
        type="button"
        onClick={() => navigate('/pharmacies')}
        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-forest-700 hover:text-forest-900 mb-5 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t('back_to_all_pharmacies', 'Back to All Pharmacies')}</span>
      </button>

      <div className="bg-surface-pure rounded-3xl border border-brandBorder-subtle shadow-card overflow-hidden mb-6">
        <div className="grid grid-cols-1 md:grid-cols-5">
          <div className="md:col-span-2 bg-forest-50 relative min-h-[210px] flex items-center justify-center">
            {pharmacy.image ? (
              <img
                src={pharmacy.image}
                alt={pharmacy.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-forest-700 p-8 text-center">
                <Building2 className="w-14 h-14 mb-2 opacity-60" />
                <span className="font-heading font-bold text-sm">{pharmacy.name}</span>
              </div>
            )}
            {pharmacy.isPrimary && (
              <div className="absolute top-3 left-3 bg-forest-800 text-white px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-sm">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Primary PharmacyHub</span>
              </div>
            )}
          </div>

          <div className="md:col-span-3 p-5 sm:p-7 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-bold">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  {pharmacy.rating || 4.8} ({pharmacy.reviewCount || 94} reviews)
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                    liveStatus === 'CLOSED'
                      ? 'bg-rose-50 text-rose-700'
                      : liveStatus === 'BUSY'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      liveStatus === 'CLOSED'
                        ? 'bg-rose-500'
                        : liveStatus === 'BUSY'
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                  />
                  {liveStatus === 'CLOSED'
                    ? 'Closed for Delivery'
                    : liveStatus === 'BUSY'
                    ? 'High Volume'
                    : 'Open for Delivery'}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-forest-900">
                {pharmacy.name}
              </h1>

              {pharmacy.address && (
                <p className="text-xs sm:text-sm text-brandText-secondary flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-forest-600 flex-shrink-0 mt-0.5" />
                  <span>{pharmacy.address}</span>
                </p>
              )}

              <div className="flex flex-wrap gap-4 pt-1 text-xs sm:text-sm text-brandText-secondary">
                {pharmacy.phone && (
                  <a href={`tel:${pharmacy.phone}`} className="inline-flex items-center gap-1.5 hover:text-forest-800 font-semibold">
                    <Phone className="w-4 h-4 text-forest-600" />
                    <span>{pharmacy.phone}</span>
                  </a>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-forest-600" />
                  <span>{pharmacy.timing || '09:00 AM - 09:00 PM'}</span>
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsRxModalOpen(true)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-forest-700 hover:bg-forest-800 text-white font-bold text-sm transition-colors shadow-sm"
              >
                <FileUp className="w-4 h-4" />
                <span>{t('upload_prescription', 'Upload Prescription')}</span>
              </button>

              <Link
                to={`/shop?pharmacy=${pharmacy.id}`}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-forest-50 hover:bg-forest-100 text-forest-800 border border-forest-200 font-bold text-sm transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{t('browse_medicines', 'Browse Medicines')}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-surface-pure rounded-3xl border border-brandBorder-subtle p-5 sm:p-6 mb-6">
        <h2 className="text-base sm:text-lg font-heading font-extrabold text-forest-900 mb-4">
          Available Services
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-2xl bg-forest-50/70 border border-forest-100 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-forest-700 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm text-forest-900">Prescription Fulfillment</p>
              <p className="text-xs text-brandText-secondary mt-0.5">Upload prescription images or PDF directly to this pharmacy.</p>
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-forest-50/70 border border-forest-100 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-forest-700 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm text-forest-900">Genuine Medicine Delivery</p>
              <p className="text-xs text-brandText-secondary mt-0.5">Verified stock dispensed by registered pharmacists.</p>
            </div>
          </div>
          {pharmacy.hasClinicService && (
            <div className="p-4 rounded-2xl bg-forest-50/70 border border-forest-100 flex items-start gap-3">
              <Stethoscope className="w-5 h-5 text-forest-700 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-sm text-forest-900">Doctor Chambers</p>
                <p className="text-xs text-brandText-secondary mt-0.5">
                  {pharmacy.doctors?.length || 0} specialist(s) available for consultation.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {Array.isArray(pharmacy.doctors) && pharmacy.doctors.length > 0 && (
        <div className="bg-surface-pure rounded-3xl border border-brandBorder-subtle p-5 sm:p-6">
          <h2 className="text-base sm:text-lg font-heading font-extrabold text-forest-900 mb-4">
            Available Doctors
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {pharmacy.doctors.map((doc) => (
              <Link
                key={doc.id}
                to={`/doctors/${doc.id}`}
                className="p-4 rounded-2xl border border-brandBorder-subtle hover:border-forest-300 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm text-forest-900 truncate">{doc.fullName || doc.name}</p>
                  <p className="text-xs text-brandText-secondary truncate">{doc.specialty}</p>
                </div>
                <span className="text-xs font-bold text-forest-700 flex-shrink-0">{doc.fee}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <PrescriptionModal
        isOpen={isRxModalOpen}
        onClose={() => setIsRxModalOpen(false)}
        selectedPharmacy={pharmacy}
      />
    </div>
  );
};

export default PharmacyDetailPage;
