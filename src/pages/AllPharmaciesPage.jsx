import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Building2, FileUp, ShieldCheck, X } from 'lucide-react';
import PharmacyCard from '../components/pharmacies/PharmacyCard';
import PrescriptionModal from '../components/home/PrescriptionModal';
import { pharmacyService } from '../services/pharmacyService';
import { useLanguage } from '../context/LanguageContext';

export const AllPharmaciesPage = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [pharmacies, setPharmacies] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('ALL');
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
          const active = list
            .filter((p) => Boolean(p && p.id && (p.hasMedicineService === true || p.isPrimary)))
            .sort((a, b) => {
              if (a.isPrimary && !b.isPrimary) return -1;
              if (!a.isPrimary && b.isPrimary) return 1;
              return (a.name || '').localeCompare(b.name || '');
            });
          setPharmacies(active);
        }
      } catch (err) {
        if (isMounted) setError(err?.message || 'Failed to load pharmacies');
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
    return pharmacies.filter((p) => {
      if (activeFilter === 'PRIMARY' && !p.isPrimary) return false;
      if (activeFilter === 'CLINIC' && !p.hasClinicService) return false;
      if (!q) return true;
      const haystack = `${p.name || ''} ${p.address || ''} ${p.city || ''} ${p.pincode || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [pharmacies, searchQuery, activeFilter]);

  const handleOpenPrescription = (pharmacy = null) => {
    setSelectedPharmacyForRx(pharmacy);
    setIsRxModalOpen(true);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 pb-20 animate-fade-in">
      <div className="bg-forest-50/80 border border-brandBorder-subtle rounded-3xl p-5 sm:p-7 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-forest-700 font-bold text-xs uppercase tracking-wider mb-1">
            <Building2 className="w-4 h-4" />
            <span>{t('verified_network', 'Verified Pharmacy Network')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-forest-900 tracking-tight">
            {t('all_pharmacies', 'All Pharmacies')}
          </h1>
          <p className="text-xs sm:text-sm text-brandText-secondary mt-1 max-w-2xl">
            {t('all_pharmacies_page_desc', 'Choose PharmacyHub or any partner pharmacy to view details or upload your prescription directly.')}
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

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-brandText-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('search_pharmacies_placeholder', 'Search by pharmacy name, city, area, or pincode...')}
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

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'ALL', label: `All (${pharmacies.length})` },
            { id: 'PRIMARY', label: 'PharmacyHub' },
            { id: 'CLINIC', label: 'With Clinic' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-colors border ${
                activeFilter === tab.id
                  ? 'bg-forest-800 text-white border-forest-800'
                  : 'bg-surface-pure text-forest-800 border-brandBorder-subtle hover:bg-forest-50'
              }`}
            >
              {tab.id === 'PRIMARY' && <ShieldCheck className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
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
          <h3 className="font-heading font-bold text-forest-900 text-base">No pharmacies found</h3>
          <p className="text-xs text-brandText-secondary mt-1">
            Try clearing your search or filter to see all available pharmacies.
          </p>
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

export default AllPharmaciesPage;
