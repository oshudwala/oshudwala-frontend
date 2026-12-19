import { resolveImageUrl, handleImageError } from '../utils/imageUrl';
import apiClient from "../services/api/client";
import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  Calendar,
  CalendarClock,
  History,
  Search,
  Filter,
  Building2,
  X,
} from 'lucide-react';
import { doctorService } from '../services/doctorService';
import DoctorCard from '../components/doctors/DoctorCard';
import ClinicCard from '../components/clinics/ClinicCard';
import MyAppointmentCard from '../components/appointments/MyAppointmentCard';
import CancelAppointmentModal from '../components/appointments/CancelAppointmentModal';
import { pharmacyService } from '../services/pharmacyService';
import Button from '../components/common/Button';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';

const TERMINAL_STATUSES = new Set(['COMPLETED', 'CANCELLED', 'NO_SHOW']);

const getIstTodayIso = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

const resolveAppointmentsTab = (urlTab, defaultTab) => {
  if (urlTab === 'clinics') return 'clinics';
  if (urlTab === 'my-appointments') return 'my-appointments';
  if (urlTab === 'doctors' || urlTab === 'find') return 'find';
  if (defaultTab === 'clinics' || defaultTab === 'my-appointments') return defaultTab;
  return 'find';
};

export const AppointmentsPage = ({ defaultTab = 'find' }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const highlightedDoctorId = searchParams.get('doctor');
  const urlTab = searchParams.get('tab');
  const { addToast } = useToast();
  const { t, isBengali } = useLanguage();

  const [activeTab, setActiveTab] = useState(() => resolveAppointmentsTab(urlTab, defaultTab));

  const [doctors, setDoctors] = useState([]);
  const [clinics, setClinics] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [clinicSearchQuery, setClinicSearchQuery] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState('All');
  const [userAppointments, setUserAppointments] = useState([]);
  const [loadingAppointments, setLoadingAppointments] = useState(true);
  const [appointmentFilter, setAppointmentFilter] = useState('upcoming');
  const [appointmentSearch, setAppointmentSearch] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  // Respond to URL route or query tab changes
  useEffect(() => {
    setActiveTab(resolveAppointmentsTab(urlTab, defaultTab));
  }, [urlTab, defaultTab]);

  const specialties = [
    'All',
    'General Physician',
    'Cardiologist',
    'Dermatologist',
    'Pediatrician',
    'Gynecologist',
    'Orthopedic'
  ];

  useEffect(() => {
    const fetchDocs = async () => {
      const res = await doctorService.getDoctors({
        specialization: selectedSpecialty === 'All' ? '' : selectedSpecialty,
        search: searchQuery
      });
      setDoctors(res?.doctors || []);
    };
    fetchDocs();
  }, [selectedSpecialty, searchQuery]);

  useEffect(() => {
    const fetchClinics = async () => {
      try {
        const res = await pharmacyService.getPharmacies();
        const allPharmacies = Array.isArray(res?.pharmacies) ? res.pharmacies : [];
        const savedDoctorImages = (() => {
          try {
            const raw = null;
            return raw ? JSON.parse(raw) : {};
          } catch {
            return {};
          }
        })();

        // Single Entity rule: Only pharmacies offering clinic doctor chamber services
        const clinicEntities = allPharmacies.filter(
          (p) => p.hasClinicService || (p.doctorsCount && p.doctorsCount > 0)
        );
        const formatted = clinicEntities.map((c) => ({
          id: c.id,
          name: c.name,
          address: c.address || `${c.city || 'Durgapur'}, ${c.state || 'WB'}`,
          city: c.city,
          pincode: c.pincode,
          isPrimary: Boolean(c.isPrimary),
          isFeatured: Boolean(c.isFeatured),
          chamberCount: `${c.doctorsCount > 0 ? c.doctorsCount : 2} Chambers`,
          image: resolveImageUrl(c.image || c.logoUrl || c.coverUrl || c.imageUrl || ''),
          imageUrl: resolveImageUrl(c.image || c.logoUrl || c.coverUrl || c.imageUrl || ''),
          rating: c.rating || 4.8,
          reviewCount: c.reviewsCount || 85,
          distance: 'Express Hub',
          timing: '09:00 AM - 09:00 PM',
          receptionistName: c.receptionistName,
          doctorNames: c.doctorNames || [],
          doctors: c.raw?.doctors?.map((d) => {
            const docId = d.doctor?.id || d.id;
            const docPhoto = savedDoctorImages[docId] || d.doctor?.imageUrl || d.doctor?.photoUrl || '';
            return {
              id: docId,
              name: d.doctor?.fullName || 'Assigned Specialist',
              fullName: d.doctor?.fullName || 'Assigned Specialist',
              specialty: 'Chamber Specialist',
              degree: d.doctor?.qualifications || 'MBBS',
              fee: `₹${((d.consultationFeePaise || 50000) / 100).toFixed(0)}`,
              image: docPhoto,
              imageUrl: docPhoto,
              rating: 4.9,
            };
          }) || [],
        }));
        setClinics(formatted);
      } catch (e) {
        setClinics([]);
      }
    };
    fetchClinics();

    const fetchUserAppointments = async () => {
      setLoadingAppointments(true);
      try {
        const myApts = await doctorService.getUserAppointments();
        setUserAppointments(Array.isArray(myApts) ? myApts : []);
      } catch {
        setUserAppointments([]);
      } finally {
        setLoadingAppointments(false);
      }
    };
    fetchUserAppointments();
  }, []);

  const todayIso = useMemo(() => getIstTodayIso(), []);

  // Build quick doctor-image fallback lookup by doctorId or normalized fullName from loaded directory
  const doctorImageLookup = useMemo(() => {
    const map = {};
    doctors.forEach((d) => {
      const photo = d.image || d.imageUrl || '';
      if (!photo) return;
      if (d.id) map[d.id] = photo;
      const nameKey = String(d.fullName || d.name || '').trim().toLowerCase();
      if (nameKey) map[nameKey] = photo;
    });
    return map;
  }, [doctors]);

  const appointmentGroups = useMemo(() => {
    const upcoming = [];
    const today = [];
    const history = [];

    const sortByDateAsc = (a, b) => {
      const da = a.date || '9999-99-99';
      const db = b.date || '9999-99-99';
      if (da !== db) return da.localeCompare(db);
      return Number(String(a.tokenNumber).replace(/\D/g, '') || 0) - Number(String(b.tokenNumber).replace(/\D/g, '') || 0);
    };
    const sortByDateDesc = (a, b) => {
      const da = a.date || '';
      const db = b.date || '';
      if (da !== db) return db.localeCompare(da);
      return Number(String(a.tokenNumber).replace(/\D/g, '') || 0) - Number(String(b.tokenNumber).replace(/\D/g, '') || 0);
    };

    userAppointments.forEach((apt) => {
      const status = String(apt.status || 'BOOKED').toUpperCase();
      const isTerminal = TERMINAL_STATUSES.has(status);
      const isPast = Boolean(apt.date && apt.date < todayIso);

      if (apt.date === todayIso) {
        today.push(apt);
      }

      if (!isTerminal && !isPast) {
        upcoming.push(apt);
      } else {
        history.push(apt);
      }
    });

    upcoming.sort(sortByDateAsc);
    today.sort(sortByDateAsc);
    history.sort(sortByDateDesc);

    return { upcoming, today, history };
  }, [userAppointments, todayIso]);

  const filteredAppointments = useMemo(() => {
    const baseList = appointmentGroups[appointmentFilter] || appointmentGroups.upcoming;
    const q = appointmentSearch.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter((apt) => {
      const haystack = [
        apt.doctorName,
        apt.doctorSpecialization,
        apt.clinicName,
        apt.clinicAddress,
        apt.tokenNumber,
        apt.patientName,
        apt.id,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [appointmentGroups, appointmentFilter, appointmentSearch]);

  useEffect(() => {
    if (highlightedDoctorId) {
      navigate(`/doctors/${highlightedDoctorId}`);
    }
  }, [highlightedDoctorId, navigate]);

  const handleCancelAppointment = (appointment) => {
    setCancelTarget(appointment);
  };

  const handleConfirmCancelAppointment = async (appointment, cancelReason) => {
    if (!appointment?.id) return;
    setCancelling(true);
    try {
      const id = appointment.id;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id));
      if (isUuid) {
        await apiClient.patch(`/appointments/${id}/cancel`, {
          cancelReason: cancelReason || 'Cancelled by patient',
        });
      }
      const updated = userAppointments.map((a) =>
        a.id === id ? { ...a, status: 'CANCELLED' } : a
      );
      setUserAppointments(updated);
      localStorage.setItem('oshud_appointments', JSON.stringify(updated));
      addToast('Appointment cancelled successfully.', 'success');
      setCancelTarget(null);
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to cancel appointment.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const filteredClinics = clinics.filter((c) => {
    const q = clinicSearchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name?.toLowerCase().includes(q) ||
      c.city?.toLowerCase().includes(q) ||
      c.address?.toLowerCase().includes(q) ||
      c.receptionistName?.toLowerCase().includes(q) ||
      c.doctorNames?.some((n) => n.toLowerCase().includes(q))
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-forest-800">
            {isBengali ? 'চিকিৎসক পরামর্শ ও অ্যাপয়েন্টমেন্ট' : 'Doctor Consultations & Appointments'}
          </h1>
          <p className="text-xs sm:text-sm text-brandText-secondary mt-1">
            {isBengali
              ? 'বিশ্বস্ত ডাক্তার বুক করুন, ক্লিনিকের লাইভ টোকেন ট্র্যাক করুন এবং দীর্ঘ লাইনের ঝামেলা এড়ান'
              : 'Book trusted doctors, track live clinic queue tokens, and skip waiting rooms'}
          </p>
        </div>

        {/* 3-Tab Switcher with dedicated route links */}
        <nav
          aria-label="Appointments sections"
          className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto rounded-2xl p-1 bg-surface-pure border border-brandBorder-subtle shadow-subtle text-[11px] sm:text-xs font-bold gap-1 sm:gap-0"
        >
          <Link
            to="/appointments/doctors"
            className={`text-center px-2 sm:px-4 py-2 rounded-xl transition-all whitespace-nowrap truncate ${
              activeTab === 'find'
                ? 'bg-forest-600 text-white shadow-sm'
                : 'text-brandText-secondary hover:text-forest-700'
            }`}
          >
            {isBengali ? 'ডাক্তারগণ' : 'Find Doctors'} ({doctors.length})
          </Link>
          <Link
            to="/appointments/clinics"
            className={`text-center px-2 sm:px-4 py-2 rounded-xl transition-all whitespace-nowrap truncate ${
              activeTab === 'clinics'
                ? 'bg-forest-600 text-white shadow-sm'
                : 'text-brandText-secondary hover:text-forest-700'
            }`}
          >
            {isBengali ? 'ক্লিনিক ও চেম্বার' : 'Explore Clinics'} ({clinics.length})
          </Link>
          <Link
            to="/appointments/my-appointments"
            className={`text-center px-2 sm:px-4 py-2 rounded-xl transition-all whitespace-nowrap truncate ${
              activeTab === 'my-appointments'
                ? 'bg-forest-600 text-white shadow-sm'
                : 'text-brandText-secondary hover:text-forest-700'
            }`}
          >
            {isBengali ? 'আমার অ্যাপয়েন্টমেন্ট' : 'My Appointments'} ({userAppointments.length})
          </Link>
        </nav>
      </div>

      {activeTab === 'find' ? (
        /* Find Doctors View */
        <div className="space-y-6">
          {/* Search & Specialty Filters Bar */}
          <div className="bg-surface-pure p-4 sm:p-5 rounded-2xl border border-brandBorder-subtle shadow-subtle space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-brandText-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={isBengali ? "ডাক্তারের নাম, বিশেষজ্ঞতা বা চেম্বার খুঁজুন..." : "Search doctors by name, specialty, or clinic name..."}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 text-brandText-main"
              />
            </div>

            {/* Specialty Pills */}
            <div className="flex gap-2 overflow-x-auto no-scrollbar pt-1 border-t border-brandBorder-light">
              {specialties.map((spec) => (
                <button
                  key={spec}
                  type="button"
                  onClick={() => setSelectedSpecialty(spec)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                    selectedSpecialty === spec
                      ? 'bg-forest-700 text-white shadow-subtle font-bold'
                      : 'bg-forest-50 text-forest-800 hover:bg-forest-100'
                  }`}
                >
                  {spec === 'All' ? (isBengali ? 'সব' : 'All') : t(spec, spec)}
                </button>
              ))}
            </div>
          </div>

          {/* Doctors Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {doctors.map((doctor) => (
              <DoctorCard
                key={doctor.id}
                doctor={doctor}
                onBook={(doc) => navigate(`/doctors/${doc.id}`)}
                onSelect={(doc) => navigate(`/doctors/${doc.id}`)}
              />
            ))}
          </div>
        </div>
      ) : activeTab === 'clinics' ? (
        /* Explore Clinics View */
        <div className="space-y-6">
          {/* Clinic Search Bar */}
          <div className="bg-surface-pure p-4 sm:p-5 rounded-2xl border border-brandBorder-subtle shadow-subtle">
            <div className="relative">
              <Search className="w-4 h-4 text-brandText-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={isBengali ? "ক্লিনিক বা চেম্বারের নাম, এলাকা বা ঠিকানা খুঁজুন..." : "Search partner clinics by name, locality, or address..."}
                value={clinicSearchQuery}
                onChange={(e) => setClinicSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 text-brandText-main"
              />
            </div>
          </div>

          {/* Clinics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredClinics.map((clinic) => (
              <ClinicCard
                key={clinic.id}
                clinic={clinic}
                onSelect={(cln) => navigate(`/clinics/${cln.id}`)}
              />
            ))}
          </div>
        </div>
      ) : (
        /* My Appointments & Live Queue Tokens View */
        <div className="space-y-6">
          {/* Sub-filters (Upcoming / Today / History) + Search Toolbar */}
          <div className="bg-surface-pure rounded-2xl border border-brandBorder-subtle shadow-subtle p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
            <div className="grid grid-cols-3 lg:inline-flex w-full lg:w-auto items-center gap-1 sm:gap-2 p-1 lg:p-0 rounded-xl bg-surface-warm lg:bg-transparent border lg:border-0 border-brandBorder-subtle">
              {[
                {
                  key: 'upcoming',
                  label: isBengali ? 'আসন্ন' : 'Upcoming',
                  count: appointmentGroups.upcoming.length,
                  icon: CalendarClock,
                },
                {
                  key: 'today',
                  label: isBengali ? 'আজকের' : 'Today',
                  count: appointmentGroups.today.length,
                  icon: Calendar,
                },
                {
                  key: 'history',
                  label: isBengali ? 'পূর্ববর্তী' : 'History',
                  count: appointmentGroups.history.length,
                  icon: History,
                },
              ].map(({ key, label, count, icon: TabIcon }) => {
                const isActive = appointmentFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAppointmentFilter(key)}
                    className={`flex items-center justify-center gap-1 sm:gap-2 px-1.5 sm:px-4 py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all border ${
                      isActive
                        ? 'bg-forest-700 text-white border-forest-700 shadow-sm'
                        : 'bg-transparent lg:bg-surface-warm text-brandText-secondary border-transparent lg:border-brandBorder-subtle hover:border-forest-400 hover:text-forest-800'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5 hidden sm:inline-block flex-shrink-0" />
                    <span className="truncate">{label}</span>
                    <span
                      className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-extrabold flex-shrink-0 ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-forest-50 text-forest-800'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="w-4 h-4 text-brandText-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={appointmentSearch}
                onChange={(e) => setAppointmentSearch(e.target.value)}
                placeholder={
                  isBengali
                    ? 'ডাক্তার, ক্লিনিক বা টোকেন খুঁজুন...'
                    : 'Search doctor, clinic, or token...'
                }
                className="w-full pl-10 pr-9 py-2 text-xs sm:text-sm bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 text-brandText-main"
              />
              {appointmentSearch && (
                <button
                  type="button"
                  onClick={() => setAppointmentSearch('')}
                  aria-label="Clear appointment search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-brandText-muted hover:text-forest-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Content States */}
          {loadingAppointments ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="bg-surface-pure rounded-3xl border border-brandBorder-subtle p-6 animate-pulse space-y-4"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-forest-50" />
                    <div className="flex-1 space-y-2">
                      <div className="h-5 w-44 bg-forest-100 rounded" />
                      <div className="h-3.5 w-32 bg-forest-50 rounded" />
                      <div className="h-3.5 w-48 bg-forest-50 rounded" />
                    </div>
                  </div>
                  <div className="h-24 rounded-2xl bg-forest-50" />
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="h-12 rounded-xl bg-forest-50/70" />
                    <div className="h-12 rounded-xl bg-forest-50/70" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredAppointments.length === 0 ? (
            <div className="bg-surface-pure rounded-3xl p-10 sm:p-12 text-center border border-brandBorder-subtle shadow-subtle max-w-md mx-auto space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-forest-50 border border-mint-border text-forest-700 mx-auto flex items-center justify-center">
                {appointmentFilter === 'history' ? (
                  <History className="w-7 h-7" />
                ) : (
                  <Calendar className="w-7 h-7" />
                )}
              </div>
              <h3 className="font-heading font-bold text-lg text-forest-900">
                {appointmentSearch.trim()
                  ? 'No matching appointments'
                  : appointmentFilter === 'today'
                    ? 'No appointments scheduled today'
                    : appointmentFilter === 'history'
                      ? 'No past appointment history yet'
                      : 'No upcoming appointments'}
              </h3>
              <p className="text-xs sm:text-sm text-brandText-secondary leading-relaxed">
                {appointmentSearch.trim()
                  ? 'Try clearing your search term or switching between Upcoming, Today, and History tabs.'
                  : appointmentFilter === 'history'
                    ? 'Completed, cancelled, or past consultations will appear here for your records.'
                    : 'Book an in-clinic consultation with a verified specialist to receive your live queue token.'}
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2.5">
                {appointmentSearch.trim() && (
                  <Button variant="outline" size="sm" onClick={() => setAppointmentSearch('')}>
                    Clear Search
                  </Button>
                )}
                <Button variant="primary" size="sm" onClick={() => navigate('/appointments/doctors')}>
                  Find a Doctor
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {filteredAppointments.map((apt) => {
                const nameKey = String(apt.doctorName || '').trim().toLowerCase();
                const fallbackImg =
                  (apt.doctorId && doctorImageLookup[apt.doctorId]) ||
                  (nameKey && doctorImageLookup[nameKey]) ||
                  '';

                return (
                  <MyAppointmentCard
                    key={apt.id}
                    appointment={apt}
                    todayIso={todayIso}
                    fallbackDoctorImage={fallbackImg}
                    onCancel={handleCancelAppointment}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      <CancelAppointmentModal
        appointment={cancelTarget}
        isOpen={Boolean(cancelTarget)}
        isSubmitting={cancelling}
        onClose={() => !cancelling && setCancelTarget(null)}
        onConfirm={handleConfirmCancelAppointment}
      />
    </div>
  );
};

export default AppointmentsPage;
