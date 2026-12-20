import { resolveImageUrl, handleImageError } from '../utils/imageUrl';
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Building2,
  MapPin,
  Clock,
  Phone,
  Mail,
  Star,
  Users,
  Calendar,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  Share2,
  Stethoscope,
  ShieldCheck,
  CheckCircle2,
  User,
} from 'lucide-react';
import { pharmacyService } from '../services/pharmacyService';
import apiClient from "../services/api/client";
import Button from '../components/common/Button';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';

export const ClinicDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { t, isBengali } = useLanguage();

  const [clinic, setClinic] = useState(null);
  const [availabilityMap, setAvailabilityMap] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchClinic = async () => {
      setLoading(true);
      try {
        const [clinicRes, availRes] = await Promise.allSettled([
          pharmacyService.getPharmacyById(id),
          apiClient.get('/doctors/availability'),
        ]);
        if (isMounted) {
          if (clinicRes.status === 'fulfilled' && clinicRes.value?.pharmacy) {
            setClinic(clinicRes.value.pharmacy);
          }
          if (availRes.status === 'fulfilled') {
            const rawAvail = availRes.value?.data?.data || availRes.value?.data || {};
            if (rawAvail && typeof rawAvail === 'object') {
              setAvailabilityMap(rawAvail);
            }
          }
        }
      } catch (err) {
        console.warn('Could not load clinic details:', err.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    if (id) fetchClinic();
    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${clinic?.name} on Oshud Wala`,
          text: `Explore verified consultation chambers and book doctors at ${clinic?.name}.`,
          url: window.location.href,
        });
      } catch {}
    } else {
      navigator.clipboard.writeText(window.location.href);
      addToast('Clinic link copied to clipboard!', 'success');
    }
  };

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const formatMinute = (min) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    const period = h >= 12 ? 'PM' : 'AM';
    const displayH = h % 12 === 0 ? 12 : h % 12;
    const displayM = m < 10 ? `0${m}` : m;
    return `${displayH}:${displayM} ${period}`;
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div className="h-6 w-32 bg-forest-100/60 rounded-xl animate-pulse" />
        <div className="bg-surface-pure rounded-3xl p-8 border border-brandBorder-subtle shadow-subtle space-y-6 animate-pulse">
          <div className="flex flex-col sm:flex-row gap-6 items-start">
            <div className="w-32 h-32 rounded-3xl bg-forest-100/70" />
            <div className="space-y-3 flex-1">
              <div className="h-6 w-48 bg-forest-100/80 rounded-lg" />
              <div className="h-4 w-32 bg-forest-100/60 rounded-lg" />
              <div className="h-4 w-64 bg-forest-100/50 rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!clinic) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <Building2 className="w-12 h-12 text-forest-500 mx-auto" />
        <h2 className="text-xl font-heading font-bold text-forest-800">Clinic not found</h2>
        <p className="text-xs text-brandText-secondary">The clinic or chamber location could not be found.</p>
        <Button variant="primary" size="sm" onClick={() => navigate('/appointments?tab=clinics')}>
          Back to Clinics
        </Button>
      </div>
    );
  }

  const doctors = clinic.doctors || [];

  const hasCoords =
    clinic.latitude !== null &&
    clinic.latitude !== undefined &&
    clinic.latitude !== '' &&
    clinic.longitude !== null &&
    clinic.longitude !== undefined &&
    clinic.longitude !== '' &&
    Number.isFinite(Number(clinic.latitude)) &&
    Number.isFinite(Number(clinic.longitude)) &&
    !(Number(clinic.latitude) === 0 && Number(clinic.longitude) === 0);

  const structuredAddressParts = [
    clinic.name,
    clinic.line1,
    clinic.line2,
    clinic.landmark,
    clinic.city,
    clinic.state,
    clinic.pincode,
  ]
    .filter((part) => typeof part === 'string' && part.trim().length > 0)
    .map((part) => part.trim());

  const locationQuery =
    structuredAddressParts.length > 0
      ? structuredAddressParts.join(', ')
      : [clinic.name, clinic.address].filter(Boolean).join(', ');

  const mapsUrl = hasCoords
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${Number(clinic.latitude)},${Number(clinic.longitude)}`)}`
    : locationQuery
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locationQuery)}`
      : null;

  const cleanPhone = String(clinic.phone || '').replace(/[^+\d]/g, '');
  const telUrl = cleanPhone ? `tel:${cleanPhone}` : null;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fade-in">
      {/* Breadcrumb & Navigation */}
      <div className="flex items-center justify-between text-xs text-brandText-secondary">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/appointments?tab=clinics')}
            className="flex items-center gap-1 font-semibold text-forest-700 hover:text-forest-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Clinics</span>
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-brandBorder-subtle" />
          <span className="text-forest-900 font-bold truncate max-w-[200px]">{clinic.name}</span>
        </div>

        <button
          onClick={handleShare}
          className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-forest-50 hover:bg-forest-100 text-forest-800 font-bold transition-all"
        >
          <Share2 className="w-3.5 h-3.5 text-forest-600" />
          <span>Share</span>
        </button>
      </div>

      {/* Top Section: Clinic Hero Card */}
      <div className="bg-surface-pure rounded-3xl p-6 sm:p-8 border border-brandBorder-subtle shadow-card space-y-6">
        <div className="flex flex-col sm:flex-row gap-6 items-start">
          {/* Clinic Photo */}
          <div className="relative w-full sm:w-44 h-36 sm:h-44 rounded-3xl overflow-hidden bg-forest-50 border border-forest-200 shadow-sm flex-shrink-0">
            {resolveImageUrl(clinic.image || clinic.imageUrl || clinic.logoUrl || clinic.coverUrl) ? (
              <img
                src={resolveImageUrl(clinic.image || clinic.imageUrl || clinic.logoUrl || clinic.coverUrl)} onError={handleImageError}
                alt={clinic.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-forest-700">
                <Building2 className="w-12 h-12 text-forest-600 mb-1" />
                <span className="text-xs font-bold text-center px-2">{clinic.name}</span>
              </div>
            )}
            {clinic.isPrimary && (
              <div className="absolute top-2 left-2 bg-forest-900/90 text-white backdrop-blur-xs px-2.5 py-0.5 rounded-full text-[10px] font-bold shadow-sm">
                Primary Hub
              </div>
            )}
          </div>

          {/* Clinic Info */}
          <div className="space-y-3 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-forest-800 bg-forest-100 px-2.5 py-0.5 rounded-full border border-forest-200">
                <Building2 className="w-3.5 h-3.5 text-forest-600" />
                {doctors.length} Registered Doctor{doctors.length === 1 ? '' : 's'}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                {clinic.rating || 4.8} ({clinic.reviewCount || 85} reviews)
              </span>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                Open Today
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-forest-900 tracking-tight">
              {clinic.name}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs text-brandText-secondary">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-forest-600" />
                <span>{clinic.timing || '09:00 AM - 09:00 PM'}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {mapsUrl ? (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${clinic.name} location on map`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-forest-50 hover:bg-forest-100 text-forest-800 border border-forest-200 font-bold text-xs sm:text-sm transition-all shadow-xs"
                >
                  <MapPin className="w-4 h-4 text-forest-600" />
                  <span>Location</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Location unavailable"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-forest-50 text-forest-400 border border-forest-100 font-bold text-xs sm:text-sm cursor-not-allowed opacity-70"
                >
                  <MapPin className="w-4 h-4" />
                  <span>Location</span>
                </button>
              )}

              {telUrl ? (
                <a
                  href={telUrl}
                  aria-label={`Call ${clinic.name}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-forest-600 hover:bg-forest-700 text-white font-bold text-xs sm:text-sm transition-all shadow-subtle hover:shadow-card"
                >
                  <Phone className="w-4 h-4" />
                  <span>Call</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Phone number unavailable"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-forest-100 text-forest-400 font-bold text-xs sm:text-sm cursor-not-allowed opacity-70"
                >
                  <Phone className="w-4 h-4" />
                  <span>Call</span>
                </button>
              )}
            </div>

            {clinic.receptionistName && (
              <div className="pt-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest-800 bg-forest-50 px-3 py-1 rounded-xl border border-forest-200">
                  <User className="w-3.5 h-3.5 text-forest-600" />
                  <span>Reception Desk Desk: <strong>{clinic.receptionistName}</strong></span>
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Registered Doctors Section */}
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl sm:text-2xl font-heading font-extrabold text-forest-800">
              Doctors Practicing at this Clinic
            </h2>
            <p className="text-xs text-brandText-secondary mt-1">
              Click &quot;Book Appointment&quot; on any doctor to directly schedule a consultation at {clinic.name}.
            </p>
          </div>
          <span className="text-xs font-bold text-forest-700 bg-forest-50 px-3 py-1 rounded-full border border-forest-200">
            {doctors.length} Doctor{doctors.length === 1 ? '' : 's'}
          </span>
        </div>

        {doctors.length === 0 ? (
          <div className="bg-surface-pure rounded-3xl p-8 border border-brandBorder-subtle text-center space-y-3">
            <Stethoscope className="w-10 h-10 text-forest-400 mx-auto" />
            <h3 className="font-heading font-bold text-sm text-forest-800">
              No doctors assigned to this clinic yet
            </h3>
            <p className="text-xs text-brandText-secondary max-w-sm mx-auto">
              Please check back soon or browse our global doctor directory for available specialists.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {doctors.map((doc) => {
              const scheduleList = doc.schedules || [];
              const targetChamberId = doc.pharmacyDoctorId || doc.id;

              return (
                <div
                  key={doc.id}
                  className="bg-surface-pure rounded-3xl p-5 border border-brandBorder-subtle shadow-subtle hover:border-forest-300 hover:shadow-card transition-all flex flex-col justify-between space-y-4 text-left"
                >
                  <div className="space-y-3">
                    {/* Doctor Header */}
                    <div className="flex items-center gap-3.5">
                      <div className="w-14 h-14 rounded-2xl overflow-hidden bg-forest-50 border border-forest-100 flex-shrink-0">
                        {doc.image ? (
                          <img
                            src={doc.image}
                            alt={doc.name}
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-forest-700 font-bold text-xs">
                            DR
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-heading font-bold text-sm sm:text-base text-forest-900 truncate">
                          {doc.name}
                        </h3>
                        <p className="text-xs text-forest-600 font-semibold truncate">
                          {doc.specialization}
                        </p>
                        <p className="text-[11px] text-brandText-secondary truncate">
                          {doc.degree}
                        </p>
                      </div>
                    </div>

                    {/* Visiting Schedule at this Clinic */}
                    <div className="p-3 bg-surface-warm rounded-2xl border border-brandBorder-subtle space-y-1.5 text-xs">
                      <p className="text-[10px] uppercase font-bold text-brandText-secondary tracking-wider flex items-center gap-1">
                        <Clock className="w-3 h-3 text-forest-600" />
                        <span>Clinic Visiting Hours</span>
                      </p>
                      {scheduleList.length === 0 ? (
                        <p className="text-[11px] text-forest-800 font-medium italic">
                          Daily Evening Sessions (05:00 PM - 08:00 PM)
                        </p>
                      ) : (
                        <div className="space-y-1 pt-0.5">
                          {scheduleList.slice(0, 3).map((s, idx) => (
                            <div key={idx} className="flex justify-between text-[11px] text-forest-800 font-semibold">
                              <span>{dayNames[s.dayOfWeek] || 'Day'}:</span>
                              <span>{formatMinute(s.startMinute)} - {formatMinute(s.endMinute)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Consultation Fee */}
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-brandText-secondary">Consultation Fee:</span>
                      <span className="font-heading font-extrabold text-forest-800 text-sm">
                        {doc.fee}
                      </span>
                    </div>
                  </div>

                  {/* Direct Redirect to Appointment Page for this doctor AT THIS CLINIC */}
                  <div className="pt-2">
                    {(() => {
                      const chamberEntry = availabilityMap[targetChamberId];
                      const globalEntry = doc.id && availabilityMap[doc.id]?.scope === 'GLOBAL' ? availabilityMap[doc.id] : null;
                      const isUnavailableHere = chamberEntry
                        ? chamberEntry.status === 'OFFLINE'
                        : globalEntry
                        ? globalEntry.status === 'OFFLINE'
                        : Boolean(doc.dutyStatus === 'OFFLINE' || doc.isUnavailable);
                      return (
                        <Button
                          variant={isUnavailableHere ? 'outline' : 'primary'}
                          size="sm"
                          disabled={isUnavailableHere}
                          rightIcon={isUnavailableHere ? undefined : ArrowRight}
                          onClick={() => {
                            if (isUnavailableHere) return;
                            navigate(
                              `/appointments/book?doctor=${doc.id}&clinic=${clinic.id}&chamber=${targetChamberId}`
                            );
                          }}
                          className={`w-full font-bold shadow-xs ${isUnavailableHere ? 'opacity-60 cursor-not-allowed text-rose-700 border-rose-200 bg-rose-50' : ''}`}
                        >
                          {isUnavailableHere ? 'Unavailable at this Clinic' : 'Book Appointment'}
                        </Button>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default ClinicDetailPage;
