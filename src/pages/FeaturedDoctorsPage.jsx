import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Stethoscope } from 'lucide-react';
import DoctorCard from '../components/doctors/DoctorCard';
import FeaturedDirectoryLayout from '../components/common/FeaturedDirectoryLayout';
import { extractSpecializationNames } from '../components/common/MultiSpecializationSelect';
import { fetchFeaturedDoctors } from '../utils/featured';
import { useLanguage } from '../context/LanguageContext';

export const FeaturedDoctorsPage = () => {
  const navigate = useNavigate();
  const { t, isBengali } = useLanguage();

  const [doctors, setDoctors] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState('All');

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      setIsLoading(true);
      try {
        const list = await fetchFeaturedDoctors();
        if (isMounted) setDoctors(list);
      } catch (err) {
        console.warn('FeaturedDoctorsPage fetch error:', err);
        if (isMounted) setDoctors([]);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, []);

  const specializations = useMemo(() => {
    const unique = new Set();
    doctors.forEach((doc) => {
      const specs = extractSpecializationNames(doc);
      if (specs.length > 0) {
        specs.forEach((s) => unique.add(s));
      } else if (doc.specialization) {
        unique.add(doc.specialization);
      }
    });
    return ['All', ...Array.from(unique)];
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return doctors.filter((doc) => {
      const docSpecs = extractSpecializationNames(doc);
      const specText =
        docSpecs.length > 0
          ? docSpecs.join(', ')
          : doc.specialization || doc.specialty || '';

      if (
        selectedSpecialty !== 'All' &&
        !docSpecs.some((s) => s.toLowerCase() === selectedSpecialty.toLowerCase()) &&
        !specText.toLowerCase().includes(selectedSpecialty.toLowerCase())
      ) {
        return false;
      }

      if (!q) return true;
      const haystack = [
        doc.fullName,
        doc.name,
        specText,
        doc.degree,
        doc.clinicName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [doctors, searchQuery, selectedSpecialty]);

  const hasActiveFilters = Boolean(searchQuery.trim() || selectedSpecialty !== 'All');

  return (
    <FeaturedDirectoryLayout
      icon={Stethoscope}
      eyebrow="Verified Clinical Specialists"
      title={t('featured_doctors', 'Featured Doctors')}
      subtitle={t('featured_doctors_subtitle', 'Consult experienced doctors for better care')}
      backLabel={t('back_to_home', 'Back to Home')}
      secondaryLinkTo="/appointments/doctors"
      secondaryLinkLabel={t('browse_all_doctors', 'Browse All Doctors')}
      totalCount={doctors.length}
      countLabel={doctors.length === 1 ? 'Doctor' : 'Doctors'}
      isLoading={isLoading}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder={
        isBengali
          ? 'ডাক্তারের নাম, বিশেষজ্ঞতা, ডিগ্রি বা ক্লিনিক খুঁজুন...'
          : 'Search featured doctors by name, specialization, qualification, or clinic...'
      }
      filterOptions={specializations}
      selectedFilter={selectedSpecialty}
      onFilterChange={setSelectedSpecialty}
      filteredCount={filteredDoctors.length}
      hasActiveFilters={hasActiveFilters}
      onResetFilters={() => {
        setSearchQuery('');
        setSelectedSpecialty('All');
      }}
      emptyTitle={
        hasActiveFilters
          ? 'No matching featured doctors found'
          : 'No featured doctors available right now'
      }
      emptyDescription={
        hasActiveFilters
          ? 'Try clearing your search or specialization filter, or browse our full doctor directory.'
          : 'Explore all verified specialists in our appointments directory.'
      }
      emptyCtaTo="/appointments/doctors"
      emptyCtaLabel="Browse All Doctors"
    >
      {filteredDoctors.map((doctor) => (
        <DoctorCard
          key={doctor.id}
          doctor={doctor}
          onBook={(doc) => navigate(`/doctors/${doc.id}`)}
          onSelect={(doc) => navigate(`/doctors/${doc.id}`)}
        />
      ))}
    </FeaturedDirectoryLayout>
  );
};

export default FeaturedDoctorsPage;
