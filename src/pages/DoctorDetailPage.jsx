import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  User,
  Star,
  MapPin,
  Calendar,
  Clock,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Stethoscope,
  Phone,
  Building2,
  Share2,
  ChevronRight,
  ArrowLeft,
  Award,
  Globe,
  FileText,
} from 'lucide-react';
import { doctorService } from '../services/doctorService';
import Button from '../components/common/Button';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';

export const DoctorDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { t, isBengali } = useLanguage();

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

  if (!doctor) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <Stethoscope className="w-12 h-12 text-forest-500 mx-auto" />
        <h2 className="text-xl font-heading font-bold text-forest-800">Doctor not found</h2>
        <p className="text-xs text-brandText-secondary">The doctor you are looking for is unavailable or invalid.</p>
        <Button variant="primary" size="sm" onClick={() => navigate('/appointments')}>
          Back to Doctors
        </Button>
      </div>
    );
  }

  const chambers = doctor.chambers || [];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fade-in">
      {/* Breadcrumb & Navigation */}
      <div className="flex items-center justify-between text-xs text-brandText-secondary">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/appointments')}
            className="flex items-center gap-1 font-semibold text-forest-700 hover:text-forest-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Doctors</span>
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-brandBorder-subtle" />
          <span className="text-forest-900 font-bold truncate max-w-[200px]">{doctor.name}</span>
        </div>

        <button
          onClick={handleShare}
          className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-forest-50 hover:bg-forest-100 text-forest-800 font-bold transition-all"
        >
          <Share2 className="w-3.5 h-3.5 text-forest-600" />
          <span>Share</span>
        </button>
      </div>

      {/* Top Section: Doctor Details Hero Card */}
      <div className="bg-surface-pure rounded-3xl p-6 sm:p-8 border border-brandBorder-subtle shadow-card space-y-6">
        <div className="flex flex-col sm:flex-row gap-6 items-start">
          {/* Doctor Image */}
          <div className="relative w-32 h-32 sm:w-40 sm:h-40 rounded-3xl overflow-hidden bg-forest-50 border border-forest-200 shadow-sm flex-shrink-0">
            {doctor.image ? (
              <img
                src={doctor.image}
                alt={doctor.name}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-forest-700">
                <Stethoscope className="w-10 h-10 mb-1 opacity-70" />
                <span className="text-xs font-bold uppercase">{doctor.name?.slice(0, 2)}</span>
              </div>
            )}
            <div className="absolute bottom-2 right-2 bg-emerald-600 text-white p-1 rounded-full shadow-xs">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Doctor Meta & Badges */}
          <div className="space-y-3 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-0.5 rounded-full text-xs font-bold bg-forest-100 text-forest-800 border border-forest-200">
                {doctor.specialization || 'General Physician'}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                {doctor.rating || 4.9} Verified
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-forest-900 tracking-tight">
              {doctor.name}
            </h1>

            <p className="text-xs sm:text-sm font-semibold text-forest-700">
              {doctor.qualifications || doctor.degree || 'MBBS'}
            </p>

            <div className="flex flex-wrap items-center gap-4 text-xs text-brandText-secondary pt-1">
              <span className="flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-forest-600" />
                <span>{doctor.experienceYears || 8}+ Years Experience</span>
              </span>
              <span className="flex items-center gap-1">
                <Globe className="w-3.5 h-3.5 text-forest-600" />
                <span>{doctor.languages || 'English, Bengali, Hindi'}</span>
              </span>
            </div>

            {/* Bio / About */}
            {doctor.bio && (
              <p className="text-xs text-brandText-secondary leading-relaxed pt-2 border-t border-brandBorder-light">
                {doctor.bio}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Available Chambers Section */}
      <div className="space-y-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-heading font-extrabold text-forest-800">
            Available Chambers & Visiting Clinics
          </h2>
          <p className="text-xs text-brandText-secondary mt-1">
            Dr. {doctor.name} consults at the following partner chambers. Choose a chamber to view exact date and time slots.
          </p>
        </div>

        {chambers.length === 0 ? (
          <div className="bg-surface-pure rounded-3xl p-8 border border-brandBorder-subtle text-center space-y-3">
            <Building2 className="w-10 h-10 text-forest-400 mx-auto" />
            <h3 className="font-heading font-bold text-sm text-forest-800">
              No active chamber assignments currently
            </h3>
            <p className="text-xs text-brandText-secondary max-w-sm mx-auto">
              Please check back shortly or explore other specialist doctors with active schedules today.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {chambers.map((ch) => {
              const scheduleList = ch.schedules || [];
              return (
                <div
                  key={ch.id}
                  className="bg-surface-pure rounded-3xl p-6 border border-brandBorder-subtle shadow-subtle hover:border-forest-300 hover:shadow-card transition-all flex flex-col justify-between space-y-5 text-left"
                >
                  <div className="space-y-3">
                    {/* Chamber Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-forest-600 bg-forest-50 px-2 py-0.5 rounded-full border border-forest-200">
                          Chamber Location
                        </span>
                        <h3 className="font-heading font-bold text-base sm:text-lg text-forest-900 mt-1">
                          {ch.clinicName}
                        </h3>
                      </div>
                      <span className="font-heading font-extrabold text-base text-forest-800 font-sans">
                        {ch.fee}
                      </span>
                    </div>

                    {/* Address & Contact */}
                    <div className="space-y-1.5 text-xs text-brandText-secondary">
                      <p className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-forest-600 flex-shrink-0 mt-0.5" />
                        <span>{ch.address}</span>
                      </p>
                      {ch.phone && (
                        <p className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-forest-600 flex-shrink-0" />
                          <span>{ch.phone}</span>
                        </p>
                      )}
                    </div>

                    {/* Visiting Timings / Schedule Badges */}
                    <div className="pt-2 border-t border-brandBorder-light space-y-1.5">
                      <p className="text-[11px] font-bold text-forest-800 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-forest-600" />
                        <span>Visiting Schedule:</span>
                      </p>
                      {scheduleList.length === 0 ? (
                        <p className="text-[11px] text-brandText-secondary italic">
                          Daily Evening Sessions (05:00 PM - 08:00 PM)
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {scheduleList.map((s, idx) => (
                            <span
                              key={idx}
                              className="px-2.5 py-1 rounded-xl bg-forest-50 text-[11px] font-semibold text-forest-800 border border-forest-200/80"
                            >
                              <strong>{dayNames[s.dayOfWeek] || 'Day'}:</strong>{' '}
                              {formatMinute(s.startMinute)} - {formatMinute(s.endMinute)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Book Appointment CTA */}
                  <div className="pt-2">
                    <Button
                      variant="primary"
                      size="md"
                      rightIcon={ArrowRight}
                      onClick={() =>
                        navigate(
                          `/appointments/book?doctor=${doctor.id}&chamber=${ch.id}&clinic=${ch.pharmacyId}`
                        )
                      }
                      className="w-full font-bold shadow-sm"
                    >
                      Book Appointment at this Chamber
                    </Button>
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

export default DoctorDetailPage;
