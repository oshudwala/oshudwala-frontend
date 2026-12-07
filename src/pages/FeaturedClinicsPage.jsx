import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, MapPin } from 'lucide-react';
import ClinicCard from '../components/clinics/ClinicCard';
import FeaturedDirectoryLayout from '../components/common/FeaturedDirectoryLayout';
import { fetchFeaturedClinics } from '../utils/featured';
import { useLanguage } from '../context/LanguageContext';

export const FeaturedClinicsPage = () => {
  const navigate = useNavigate();
  const { t, isBengali } = useLanguage();

  const [clinics, setClinics] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('All');

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      setIsLoading(true);
      try {
        const list = await fetchFeaturedClinics();
        if (isMounted) setClinics(list);
      } catch (err) {
        console.warn('FeaturedClinicsPage fetch error:', err);
        if (isMounted) setClinics([]);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, []);

  const cities = useMemo(() => {
    const unique = Array.from(
      new Set(clinics.map((c) => (c.city || '').trim()).filter(Boolean))
    );
    return ['All', ...unique];
  }, [clinics]);

  const filteredClinics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clinics.filter((c) => {
      if (selectedCity !== 'All' && (c.city || '').trim() !== selectedCity) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        c.name,
        c.address,
        c.city,
        c.pincode,
        ...(c.doctorNames || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [clinics, searchQuery, selectedCity]);

  const hasActiveFilters = Boolean(searchQuery.trim() || selectedCity !== 'All');

  return (
    <FeaturedDirectoryLayout
      icon={Building2}
      eyebrow="Chambers & Healthcare Desks"
      title={t('featured_clinics', 'Featured Clinics')}
      subtitle={t(
        'featured_clinics_subtitle',
        'Certified partner clinics offering in-person consultations with live token tracking'
      )}
      backLabel={t('back_to_home', 'Back to Home')}
      secondaryLinkTo="/appointments/clinics"
      secondaryLinkLabel={t('view_all_clinics_directory', 'Browse All Clinics')}
      totalCount={clinics.length}
      countLabel={clinics.length === 1 ? 'Clinic' : 'Clinics'}
      isLoading={isLoading}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder={
        isBengali
          ? 'ক্লিনিক বা চেম্বারের নাম, এলাকা, ডাক্তার বা পিনকোড খুঁজুন...'
          : 'Search featured clinics by name, locality, doctor, or pincode...'
      }
      filterOptions={cities}
      selectedFilter={selectedCity}
      onFilterChange={setSelectedCity}
      FilterChipIcon={MapPin}
      filteredCount={filteredClinics.length}
      hasActiveFilters={hasActiveFilters}
      onResetFilters={() => {
        setSearchQuery('');
        setSelectedCity('All');
      }}
      emptyTitle={
        hasActiveFilters
          ? 'No matching featured clinics found'
          : 'No featured clinics available right now'
      }
      emptyDescription={
        hasActiveFilters
          ? 'Try clearing your search or city filter, or explore all active partner clinics.'
          : 'Explore all active clinics and chambers in our appointments directory.'
      }
      emptyCtaTo="/appointments/clinics"
      emptyCtaLabel="Browse All Clinics"
    >
      {filteredClinics.map((clinic) => (
        <ClinicCard
          key={clinic.id}
          clinic={clinic}
          onSelect={(cln) => navigate(`/clinics/${cln.id}`)}
        />
      ))}
    </FeaturedDirectoryLayout>
  );
};

export default FeaturedClinicsPage;
