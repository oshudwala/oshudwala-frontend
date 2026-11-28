
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Star, Calendar, MapPin, Stethoscope } from 'lucide-react';
import Button from '../common/Button';
import { useLanguage } from '../../context/LanguageContext';

export const DoctorCard = ({ doctor, onBook, onSelect }) => {
  const navigate = useNavigate();
  const { t } = useLanguage();

  const handleSelect = () => {
    if (onSelect) {
      onSelect(doctor);
    } else {
      navigate(`/doctors/${doctor.id}`);
    }
  };

  const handleBook = (e) => {
    e.stopPropagation();
    if (onBook) {
      onBook(doctor);
    } else {
      navigate(`/doctors/${doctor.id}`);
    }
  };

  const liveStatus = doctor.id
    ? localStorage.getItem(`oshud_doctor_status_${doctor.id}`)
    : null;

  const photo = doctor.image || doctor.imageUrl;

  return (
    <div
      onClick={handleSelect}
      className="group bg-surface-pure rounded-2xl sm:rounded-3xl p-3 xs:p-3.5 sm:p-5 border border-brandBorder-subtle hover:border-forest-300 shadow-subtle hover:shadow-card transition-all duration-300 flex flex-col justify-between cursor-pointer text-left h-full select-none"
    >
      <div>
        {/* Doctor Image - Pharmacy-style proportions */}
        <div className="relative mb-2.5 sm:mb-3.5 w-full aspect-[16/10] rounded-xl sm:rounded-2xl overflow-hidden bg-forest-50 border border-forest-100 flex items-center justify-center">
          {photo ? (
            <img
              src={photo}
              alt={doctor.name}
              className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-forest-50 text-forest-700">
              <Stethoscope className="w-8 h-8 mb-1 opacity-70" />
              <span className="text-[11px] font-bold text-forest-800 line-clamp-1">
                {(doctor.name || 'DR')
                  .replace(/^(dr\.?\s*)/i, '')
                  .slice(0, 2)
                  .toUpperCase()}
              </span>
            </div>
          )}
        </div>

        {/* Doctor Information */}
        <h3 className="font-heading font-bold text-xs xs:text-sm sm:text-base text-forest-800 group-hover:text-forest-600 transition-colors truncate">
          {doctor.name}
        </h3>

        {/* Specialization and Degrees */}
        <p className="text-[11px] text-brandText-secondary font-medium truncate mt-1">
          {doctor.specialization || doctor.specialty || 'General Physician'}
          {doctor.degrees ? ` • ${doctor.degrees.split('(')[0].trim()}` : ''}
        </p>

        {/* Clinic Location */}
        <p className="text-[11px] text-brandText-secondary flex items-center gap-1 mt-1 truncate">
          <MapPin className="w-3 h-3 text-forest-500 flex-shrink-0" />
          <span className="truncate">
            {doctor.clinicName || 'Partner Chamber, Kolkata'}
          </span>
        </p>

        {/* Rating and Experience */}
        <div className="flex items-center gap-1 sm:gap-1.5 pt-1 text-[10px] sm:text-xs">
          <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-500 fill-amber-500" />
          <span className="font-bold text-brandText-main">
            {doctor.rating || 4.8}
          </span>
          <span className="text-brandText-secondary">
            • {doctor.experienceYears || 5}+ yrs experience
          </span>
        </div>

        {/* Live Chamber Status */}
        <div className="pt-1.5 sm:pt-2 flex items-center gap-1.5 text-[10px] sm:text-xs font-semibold">
          {liveStatus === 'ON_BREAK' ? (
            <>
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span className="text-amber-700 font-bold">
                {t('on_break', 'On Break')}
              </span>
            </>
          ) : liveStatus === 'OFFLINE' ? (
            <>
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              <span className="text-slate-500 font-bold">
                {t('chamber_offline', 'Offline')}
              </span>
            </>
          ) : (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-emerald-700 font-bold">
                {liveStatus === 'IN_CONSULTATION'
                  ? t('in_chamber', 'In Chamber')
                  : t('available_today', 'Available')}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Consultation Fee and Booking Button */}
      <div className="pt-2.5 sm:pt-4 flex items-center justify-between gap-2">
        <div className="text-left min-w-0">
          <span className="text-[9px] uppercase tracking-wider font-bold text-brandText-muted block leading-none">
            {t('consultation_fee', 'Fee')}
          </span>
          <span className="font-mono font-extrabold text-xs sm:text-sm text-forest-900 mt-0.5 block">
            ₹{doctor.consultationFee || 500}
          </span>
        </div>

        <Button
          variant="primary"
          size="sm"
          leftIcon={Calendar}
          onClick={handleBook}
          className="text-[10px] xs:text-[11px] sm:text-xs py-1.5 sm:py-2 px-2.5 sm:px-3.5 font-bold rounded-xl sm:rounded-full bg-forest-800 hover:bg-forest-900 flex-1 max-w-[130px] justify-center shadow-xs"
        >
          {t('book_appointment', 'Book')}
        </Button>
      </div>
    </div>
  );
};

export default DoctorCard;
