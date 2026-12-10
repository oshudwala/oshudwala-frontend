import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Search, Building2, FileUp, ArrowLeft, X, Sparkles } from 'lucide-react';
import PharmacyCard from '../components/pharmacies/PharmacyCard';
import PrescriptionModal from '../components/home/PrescriptionModal';
import { pharmacyService } from '../services/pharmacyService';
import { useLanguage } from '../context/LanguageContext';

export const FeaturedPharmaciesPage = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [pharmacies, setPharmacies] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isRxModalOpen, setIsRxModalOpen] = useState(false);
  const [selectedPharmacyForRx, setSelectedPharmacyForRx] = useState(null);

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      setIsLoading(true);
      setError('');
      try {
        const res = await pharmacyService.getPharmacies();
        if (isMounted) {
          if (res?.error) setError(res.error);
          const list = Array.isArray(res?.pharmacies) ? res.pharmacies : [];
          const savedPharmOrders = (() => {
            try {
              const raw = localStorage.getItem('oshud_featured_pharmacies_order');
              return raw ? JSON.parse(raw) : {};
            } catch {
              return {};
            }
          })();
          const savedPharmList = (() => {
            try {
              const raw = localStorage.getItem('oshud_featured_pharmacies');
              return raw ? JSON.parse(raw) : [];
            } catch {
              return [];
            }
          })();

          const featured = list
            .filter((p) => (p.hasMedicineService === true || p.isPrimary) && Boolean(p.isFeatured))
            .sort((a, b) => {
              const orderA = Number(
                a.pharmOrder ??
                  a.featuredOrder ??
                  savedPharmOrders[a.id] ??
                  (Array.isArray(savedPharmList) && savedPharmList.indexOf(a.id) !== -1
                    ? savedPharmList.indexOf(a.id) + 1
                    : 9999)
              );
              const orderB = Number(
                b.pharmOrder ??
                  b.featuredOrder ??
                  savedPharmOrders[b.id] ??
                  (Array.isArray(savedPharmList) && savedPharmList.indexOf(b.id) !== -1
                    ? savedPharmList.indexOf(b.id) + 1
                    : 9999)
              );
              return orderA - orderB;
            });

          setPharmacies(featured);
        }
      } catch (err) {
        if (isMounted) setError(err?.message || 'Failed to load featured pharmacies');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, []);

  const filteredPharmacies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pharmacies;
    return pharmacies.filter((p) => {
      const haystack = `${p.name || ''} ${p.address || ''} ${p.city || ''} ${p.pincode || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [pharmacies, searchQuery]);

  const handleOpenPrescription = (pharmacy = null) => {
    setSelectedPharmacyForRx(pharmacy);
    setIsRxModalOpen(true);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 pb-20 animate-fade-in">
      <div className="flex items-center justify-between mb-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-forest-700 hover:text-forest-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('back_to_home', 'Back to Home')}</span>
        </Link>
        <Link
          to="/pharmacies"
          className="text-xs sm:text-sm font-bold text-forest-700 hover:text-forest-900 underline underline-offset-4"
        >
          {t('view_all_pharmacies', 'View All Pharmacies')}
        </Link>
      </div>

      <div className="bg-forest-50/80 border border-brandBorder-subtle rounded-3xl p-5 sm:p-7 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-forest-700 font-bold text-xs uppercase tracking-wider mb-1">
            <Sparkles className="w-4 h-4" />
            <span>{t('top_rated_partners', 'Top Rated Partners')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-forest-900 tracking-tight">
            {t('featured_pharmacies', 'Featured Pharmacies')}
          </h1>
          <p className="text-xs sm:text-sm text-brandText-secondary mt-1 max-w-2xl">
            {t('featured_pharmacies_subtitle', 'Trusted, certified partner pharmacies delivering near you')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleOpenPrescription(null)}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-forest-700 hover:bg-forest-800 text-white font-bold text-xs sm:text-sm transition-colors shadow-sm flex-shrink-0"
        >
          <FileUp className="w-4 h-4" />
          <span>{t('upload_prescription', 'Upload Prescription')}</span>
        </button>
      </div>

      <div className="relative mb-6">
        <Search className="w-4 h-4 text-brandText-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t('search_pharmacies_placeholder', 'Search featured pharmacies by name, city, or pincode...')}
          className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-surface-pure border border-brandBorder-subtle focus:border-forest-500 focus:outline-none text-sm text-brandText-main"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-brandText-muted hover:text-forest-800"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="bg-surface-pure rounded-3xl p-4 border border-brandBorder-subtle animate-pulse space-y-3">
              <div className="w-full aspect-[16/10] bg-forest-50 rounded-2xl" />
              <div className="h-4 w-3/4 bg-forest-100 rounded" />
              <div className="h-3 w-1/2 bg-forest-50 rounded" />
              <div className="h-8 w-full bg-forest-50 rounded-xl" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="text-center py-12 bg-surface-pure rounded-3xl border border-brandBorder-subtle">
          <p className="text-sm font-semibold text-rose-600">{error}</p>
        </div>
      ) : filteredPharmacies.length === 0 ? (
        <div className="text-center py-14 bg-surface-pure rounded-3xl border border-brandBorder-subtle px-4">
          <Building2 className="w-10 h-10 text-forest-300 mx-auto mb-3" />
          <h3 className="font-heading font-bold text-forest-900 text-base">No featured pharmacies found</h3>
          <p className="text-xs text-brandText-secondary mt-1 mb-4">
            Explore all active pharmacies on Oshud Wala.
          </p>
          <Link
            to="/pharmacies"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-forest-700 text-white font-bold text-xs"
          >
            Browse All Pharmacies
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          {filteredPharmacies.map((pharmacy) => (
            <PharmacyCard
              key={pharmacy.id}
              pharmacy={pharmacy}
              onSelect={(pharm) => navigate(`/pharmacies/${pharm.id}`)}
              onUploadPrescription={(pharm) => handleOpenPrescription(pharm)}
            />
          ))}
        </div>
      )}

      <PrescriptionModal
        isOpen={isRxModalOpen}
        onClose={() => {
          setIsRxModalOpen(false);
          setSelectedPharmacyForRx(null);
        }}
        selectedPharmacy={selectedPharmacyForRx}
      />
    </div>
  );
};

export default FeaturedPharmaciesPage;
