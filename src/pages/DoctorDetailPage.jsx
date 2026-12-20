
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  MapPin,
  Clock,
  ArrowRight,
  Stethoscope,
  Phone,
  Building2,
  Share2,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react';
import { doctorService } from '../services/doctorService';
import Button from '../components/common/Button';
import { useToast } from '../context/ToastContext';

export const DoctorDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [doctor, setDoctor] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const fetchDoc = async () => {
      setLoading(true);

      try {
        const res = await doctorService.getDoctorById(id);

        if (res?.doctor && isMounted) {
          setDoctor(res.doctor);
        }
      } catch (err) {
        console.warn('Could not load doctor details:', err.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    if (id) fetchDoc();

    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Dr. ${doctor?.name} on Oshud Wala`,
          text: `Consult with Dr. ${doctor?.name} (${doctor?.specialization}) at partner clinics across Kolkata.`,
          url: window.location.href,
        });
      } catch {}
    } else {
      navigator.clipboard.writeText(window.location.href);
      addToast('Doctor link copied to clipboard!', 'success');
    }
  };

  const dayNames = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];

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
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="h-6 w-32 bg-forest-100/60 rounded-xl animate-pulse" />

        <div className="bg-surface-pure rounded-2xl sm:rounded-3xl p-4 sm:p-8 border border-brandBorder-subtle shadow-subtle animate-pulse">
          <div className="flex items-center gap-4 sm:gap-6">
            <div className="w-24 h-24 sm:w-36 sm:h-36 rounded-2xl bg-forest-100/70 flex-shrink-0" />

            <div className="space-y-3 flex-1">
              <div className="h-5 w-32 bg-forest-100/80 rounded-lg" />
              <div className="h-7 w-48 max-w-full bg-forest-100/80 rounded-lg" />
              <div className="h-4 w-28 bg-forest-100/60 rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!doctor) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <Stethoscope className="w-12 h-12 text-forest-500 mx-auto" />

        <h2 className="text-xl font-heading font-bold text-forest-800">
          Doctor not found
        </h2>

        <p className="text-xs text-brandText-secondary">
          The doctor you are looking for is unavailable or invalid.
        </p>

        <Button
          variant="primary"
          size="sm"
          onClick={() => navigate('/appointments')}
        >
          Back to Doctors
        </Button>
      </div>
    );
  }

  const chambers = doctor.chambers || [];

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 sm:space-y-9 animate-fade-in">

      {/* Breadcrumb & Navigation */}
      <div className="flex items-center justify-between gap-3 text-xs text-brandText-secondary">

        <div className="flex items-center gap-1.5 min-w-0">
          <button
            onClick={() => navigate('/appointments')}
            className="flex items-center gap-1.5 font-semibold text-forest-700 hover:text-forest-900 transition-colors flex-shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Doctors</span>
          </button>

          <ChevronRight className="w-3.5 h-3.5 text-brandBorder-subtle flex-shrink-0" />

          <span className="text-forest-900 font-bold truncate">
            {doctor.name}
          </span>
        </div>

        <button
          onClick={handleShare}
          className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-forest-50 hover:bg-forest-100 text-forest-800 font-bold transition-all flex-shrink-0"
        >
          <Share2 className="w-3.5 h-3.5 text-forest-600" />
          <span>Share</span>
        </button>
      </div>

      {/* Doctor Profile Section */}
      <section className="relative overflow-hidden bg-surface-pure rounded-2xl sm:rounded-3xl border border-brandBorder-subtle shadow-subtle">

        {/* Subtle background accent */}
        <div className="absolute top-0 right-0 w-40 h-40 bg-forest-50/70 rounded-full blur-3xl pointer-events-none" />

        <div className="relative p-4 sm:p-6 lg:p-8">

          <div className="flex items-center gap-4 sm:gap-6 lg:gap-8">

            {/* Doctor Image */}
            <div className="relative w-[104px] h-[116px] xs:w-28 xs:h-32 sm:w-36 sm:h-40 lg:w-40 lg:h-44 rounded-xl sm:rounded-2xl overflow-hidden bg-forest-50 border border-forest-100 shadow-sm flex-shrink-0">

              {doctor.image ? (
                <img
                  src={doctor.image}
                  alt={doctor.name}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-forest-700">
                  <Stethoscope className="w-8 h-8 sm:w-10 sm:h-10 mb-1 opacity-70" />

                  <span className="text-xs font-bold uppercase">
                    {doctor.name?.slice(0, 2)}
                  </span>
                </div>
              )}
            </div>

            {/* Doctor Information */}
            <div className="flex-1 min-w-0 space-y-2 sm:space-y-3">

              <div>
                <span className="inline-flex max-w-full items-center px-2.5 sm:px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-forest-50 text-forest-800 border border-forest-100">
                  <span className="truncate">
                    {doctor.specialization || 'General Physician'}
                  </span>
                </span>
              </div>

              <div className="space-y-1.5">
                <h1 className="text-lg xs:text-xl sm:text-2xl lg:text-3xl font-heading font-extrabold text-forest-900 leading-tight tracking-tight break-words">
                  {doctor.name}
                </h1>

                <p className="text-xs sm:text-sm font-semibold text-forest-700 leading-relaxed">
                  {doctor.qualifications || doctor.degree || 'MBBS'}
                </p>
              </div>

            </div>
          </div>

        </div>
      </section>

      {/* Available Chambers Section */}
      <section className="space-y-4 sm:space-y-5">

        <div className="space-y-1.5">
          <h2 className="text-lg sm:text-2xl font-heading font-extrabold text-forest-800">
            Available Chambers & Visiting Clinics
          </h2>

          <p className="text-xs sm:text-sm text-brandText-secondary leading-relaxed max-w-2xl">
            Dr. {doctor.name} consults at the following partner chambers. Choose a chamber to view exact date and time slots.
          </p>
        </div>

        {chambers.length === 0 ? (
          <div className="bg-surface-pure rounded-2xl sm:rounded-3xl p-6 sm:p-8 border border-brandBorder-subtle text-center space-y-3">
            <Building2 className="w-10 h-10 text-forest-400 mx-auto" />

            <h3 className="font-heading font-bold text-sm text-forest-800">
              No active chamber assignments currently
            </h3>

            <p className="text-xs text-brandText-secondary max-w-sm mx-auto leading-relaxed">
              Please check back shortly or explore other specialist doctors with active schedules today.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-5">

            {chambers.map((ch) => {
              const scheduleList = ch.schedules || [];

              return (
                <div
                  key={ch.id}
                  className="bg-surface-pure rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-brandBorder-subtle shadow-subtle hover:border-forest-300 hover:shadow-card transition-all flex flex-col justify-between gap-5 text-left"
                >

                  <div className="space-y-4">

                    {/* Chamber Header */}
                    <div className="flex items-start justify-between gap-3">

                      <div className="min-w-0">
                        <span className="inline-flex text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-forest-600 bg-forest-50 px-2.5 py-1 rounded-full border border-forest-100">
                          Chamber Location
                        </span>

                        <h3 className="font-heading font-bold text-base sm:text-lg text-forest-900 mt-2 break-words">
                          {ch.clinicName}
                        </h3>
                      </div>

                      <span className="font-heading font-extrabold text-base sm:text-lg text-forest-800 font-sans flex-shrink-0">
                        {ch.fee}
                      </span>
                    </div>

                    {/* Address & Contact */}
                    <div className="space-y-2 text-xs sm:text-sm text-brandText-secondary">

                      <p className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-forest-600 flex-shrink-0 mt-0.5" />
                        <span className="leading-relaxed">
                          {ch.address}
                        </span>
                      </p>

                      {ch.phone && (
                        <p className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-forest-600 flex-shrink-0" />
                          <span>{ch.phone}</span>
                        </p>
                      )}
                    </div>

                    {/* Visiting Schedule */}
                    <div className="pt-3 border-t border-brandBorder-light space-y-2">

                      <p className="text-xs font-bold text-forest-800 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-forest-600" />
                        <span>Visiting Schedule</span>
                      </p>

                      {scheduleList.length === 0 ? (
                        <p className="text-xs text-brandText-secondary italic">
                          Schedule not set yet — check with clinic
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">

                          {scheduleList.map((s, idx) => (
                            <span
                              key={idx}
                              className="px-2.5 py-1.5 rounded-lg bg-forest-50 text-[10px] sm:text-[11px] font-semibold text-forest-800 border border-forest-100"
                            >
                              <strong>
                                {dayNames[s.dayOfWeek] || 'Day'}:
                              </strong>{' '}

                              {formatMinute(s.startMinute)} - {formatMinute(s.endMinute)}
                            </span>
                          ))}

                        </div>
                      )}
                    </div>
                  </div>

                  {/* Book Appointment CTA */}
                  <div className="pt-1">
                    {(() => {
                      const isChamberUnavailable = Boolean(ch.dutyStatus === 'OFFLINE' || ch.isUnavailable);
                      return (
                        <Button
                          variant={isChamberUnavailable ? 'outline' : 'primary'}
                          size="md"
                          disabled={isChamberUnavailable}
                          rightIcon={isChamberUnavailable ? undefined : ArrowRight}
                          onClick={() => {
                            if (isChamberUnavailable) return;
                            navigate(
                              `/appointments/book?doctor=${doctor.id}&chamber=${ch.id}&clinic=${ch.pharmacyId}`
                            );
                          }}
                          className={`w-full font-bold shadow-sm ${isChamberUnavailable ? 'opacity-60 cursor-not-allowed text-rose-700 border-rose-200 bg-rose-50' : ''}`}
                        >
                          {isChamberUnavailable ? 'Unavailable at this Clinic' : 'Book Appointment at this Chamber'}
                        </Button>
                      );
                    })()}
                  </div>

                </div>
              );
            })}

          </div>
        )}
      </section>
    </div>
  );
};

export default DoctorDetailPage;
