import React, { useRef, useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ArrowRight, FileUp, Building2 } from 'lucide-react';
import PharmacyCard from '../pharmacies/PharmacyCard';
import { pharmacyService } from '../../services/pharmacyService';
import { useLanguage } from '../../context/LanguageContext';

export const AllPharmaciesSection = ({ onUploadPrescription }) => {
  const navigate = useNavigate();
  const scrollContainerRef = useRef(null);
  const { t } = useLanguage();
  const [pharmaciesList, setPharmaciesList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchAll = async () => {
      setIsLoading(true);
      try {
        const res = await pharmacyService.getPharmacies();
        if (isMounted) {
          const list = Array.isArray(res?.pharmacies) ? res.pharmacies : [];
          const activePharmacies = list
            .filter((p) => Boolean(p && p.id && (p.hasMedicineService === true || p.isPrimary)))
            .sort((a, b) => {
              if (a.isPrimary && !b.isPrimary) return -1;
              if (!a.isPrimary && b.isPrimary) return 1;
              return (a.name || '').localeCompare(b.name || '');
            });
          setPharmaciesList(activePharmacies);
        }
      } catch (err) {
        console.warn('AllPharmaciesSection fetch error:', err);
        if (isMounted) setPharmaciesList([]);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchAll();
    return () => {
      isMounted = false;
    };
  }, []);

  const scroll = (direction) => {
    if (scrollContainerRef.current) {
      const { scrollLeft, clientWidth } = scrollContainerRef.current;
      const scrollAmount = clientWidth * 0.75;
      scrollContainerRef.current.scrollTo({
        left: direction === 'left' ? scrollLeft - scrollAmount : scrollLeft + scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  if (isLoading) {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative">
        <div className="flex items-end justify-between mb-6">
          <div className="space-y-2">
            <div className="h-6 w-44 bg-forest-100 rounded-lg animate-pulse" />
            <div className="h-4 w-72 bg-forest-50 rounded-lg animate-pulse" />
          </div>
          <div className="h-4 w-24 bg-forest-50 rounded-lg animate-pulse" />
        </div>
        <div className="flex gap-3 sm:gap-5 overflow-hidden">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="w-[210px] xs:w-[235px] sm:w-[285px] lg:w-[310px] flex-shrink-0 bg-surface-pure rounded-3xl p-4 border border-brandBorder-subtle animate-pulse space-y-3"
            >
              <div className="w-full aspect-[16/10] bg-forest-50/80 rounded-2xl" />
              <div className="h-4 w-3/4 bg-forest-100 rounded" />
              <div className="h-3 w-1/2 bg-forest-50 rounded" />
              <div className="h-8 w-full bg-forest-50 rounded-xl" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (pharmaciesList.length === 0) {
    return null;
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
        <div>
          <Link to="/pharmacies" className="inline-flex items-center gap-2 group">
            <Building2 className="w-5 h-5 text-forest-700" />
            <h2 className="text-xl sm:text-2xl font-heading font-extrabold text-forest-800 group-hover:text-forest-600 tracking-tight transition-colors">
              {t('all_pharmacies', 'All Pharmacies')}
            </h2>
          </Link>
          <p className="text-xs sm:text-sm text-brandText-secondary mt-1">
            {t('all_pharmacies_subtitle', 'Browse PharmacyHub and all verified partner pharmacies or upload your prescription directly')}
          </p>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 self-start sm:self-auto">
          {onUploadPrescription && (
            <button
              type="button"
              onClick={() => onUploadPrescription(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-forest-700 hover:bg-forest-800 text-white font-bold text-xs transition-colors shadow-xs"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>{t('upload_prescription', 'Upload Prescription')}</span>
            </button>
          )}
          <Link
            to="/pharmacies"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-forest-700 hover:text-forest-800 group transition-colors"
          >
            <span>{t('view_all', 'View All')}</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>
      </div>

      <div className="relative group">
        <button
          type="button"
          onClick={() => scroll('left')}
          className="hidden sm:flex absolute -left-3 sm:-left-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white shadow-card border border-brandBorder-subtle text-forest-800 items-center justify-center hover:bg-forest-50 hover:scale-105 transition-all z-10 focus:outline-none"
          aria-label="Previous pharmacies"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div
          ref={scrollContainerRef}
          className="flex gap-3 sm:gap-5 overflow-x-auto no-scrollbar scroll-smooth pb-3 sm:pb-4 pt-1 snap-x snap-mandatory"
        >
          {pharmaciesList.map((pharmacy) => (
            <div
              key={pharmacy.id}
              className="w-[215px] xs:w-[240px] sm:w-[285px] lg:w-[310px] flex-shrink-0 snap-start"
            >
              <PharmacyCard
                pharmacy={pharmacy}
                onSelect={(pharm) => navigate(`/pharmacies/${pharm.id}`)}
                onUploadPrescription={onUploadPrescription ? (pharm) => onUploadPrescription(pharm) : undefined}
              />
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => scroll('right')}
          className="hidden sm:flex absolute -right-3 sm:-right-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white shadow-card border border-brandBorder-subtle text-forest-800 items-center justify-center hover:bg-forest-50 hover:scale-105 transition-all z-10 focus:outline-none"
          aria-label="Next pharmacies"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </section>
  );
};

export default AllPharmaciesSection;
