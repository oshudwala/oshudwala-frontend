import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Building2, Stethoscope } from 'lucide-react';
import Button from '../common/Button';
import { useLanguage } from '../../context/LanguageContext';
import { extractSpecializationNames } from '../common/MultiSpecializationSelect';

const getAvailabilityDisplay = (liveStatus, fallbackLabel, t) => {
  const normalized = String(liveStatus || '').trim().toUpperCase();
  if (false && normalized === 'ON_BREAK') {
    return {
      text: t('on_break', 'On Break'),
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      dotClass: 'bg-amber-500',
    };
  }
  if (normalized === 'OFFLINE') {
    return {
      text: t('chamber_offline', 'Offline'),
      badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
      dotClass: 'bg-slate-400',
    };
  }
  if (normalized === 'IN_CONSULTATION' || normalized === 'IN CHAMBER') {
    return {
      text: t('in_chamber', 'In Chamber'),
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dotClass: 'bg-emerald-600 animate-pulse',
    };
  }
  return {
    text: normalized === 'AVAILABLE' ? t('available_today', 'Available') : (fallbackLabel || t('available_today', 'Available')),
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500 animate-pulse',
  };
};

const formatConsultationFee = (doctor) => {
  const raw = doctor?.consultationFee ?? doctor?.fee;
  if (raw === undefined || raw === null || raw === '') return '₹500';
  const str = String(raw).trim();
  return str.startsWith('₹') ? str : `₹${str}`;
};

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

  const liveStatus =
    doctor.dutyStatus ||
    doctor.liveStatus ||
    (doctor.isUnavailable ? 'OFFLINE' : null) ||
    (doctor.id ? localStorage.getItem(`oshud_doctor_status_${doctor.id}`) : null);

  const photo = doctor.image || doctor.imageUrl;
  const specializations = extractSpecializationNames(doctor);
  const clinicName = doctor.clinicName || 'Partner Chamber';
  const availability = getAvailabilityDisplay(liveStatus, doctor.availability || doctor.nextAvailable, t);
  const feeDisplay = formatConsultationFee(doctor);

  return (
    <div
      onClick={handleSelect}
      className="group bg-surface-pure rounded-2xl sm:rounded-3xl p-3 xs:p-3.5 sm:p-4 border border-brandBorder-subtle hover:border-forest-300 shadow-subtle hover:shadow-card transition-all duration-300 flex flex-col justify-between cursor-pointer text-left h-full select-none"
    >
      <div>
        {/* Top: Photo */}
        <div className="relative mb-3 w-full aspect-[16/10] rounded-xl sm:rounded-2xl overflow-hidden bg-forest-50 border border-forest-100 flex items-center justify-center">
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

        {/* Row 1: Name (Left) & Clinic Name (Right) */}
        <div className="flex items-start justify-between gap-2">
          <h3
            title={doctor.name}
            className="font-heading font-bold text-xs xs:text-sm sm:text-base text-forest-900 group-hover:text-forest-700 transition-colors truncate min-w-0 flex-1"
          >
            {doctor.name}
          </h3>
          <div
            title={clinicName}
            className="inline-flex items-center justify-end gap-1 text-[10px] sm:text-xs font-semibold text-brandText-secondary max-w-[46%] shrink-0 text-right pt-0.5"
          >
            <Building2 className="w-3 h-3 text-forest-600 shrink-0 hidden xs:inline-block" />
            <span className="truncate">{clinicName}</span>
          </div>
        </div>

        {/* Row 2: Specialization (Left) & Availability (Right) */}
        <div className="flex items-start justify-between gap-2 mt-1.5">
          <div className="min-w-0 flex-1" title={specializations.join(', ')}>
            {specializations.length > 1 ? (
              <div className="flex flex-wrap gap-1">
                {specializations.slice(0, 2).map((spec) => (
                  <span
                    key={spec}
                    className="inline-block px-1.5 py-0.5 rounded-md bg-forest-50 border border-forest-100 text-[9px] sm:text-[10px] font-semibold text-forest-800 truncate max-w-[115px]"
                  >
                    {spec}
                  </span>
                ))}
                {specializations.length > 2 && (
                  <span className="inline-block px-1.5 py-0.5 rounded-md bg-forest-100/80 text-[9px] sm:text-[10px] font-bold text-forest-800">
                    +{specializations.length - 2}
                  </span>
                )}
              </div>
            ) : (
              <p className="text-[11px] sm:text-xs font-semibold text-forest-700 truncate">
                {specializations[0]}
              </p>
            )}
          </div>

          <div
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold border shrink-0 whitespace-nowrap ${availability.badgeClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${availability.dotClass}`} />
            <span>{availability.text}</span>
          </div>
        </div>
      </div>

      {/* Bottom Row: Fee (Left) & Appointment Button (Right) */}
      <div className="pt-2.5 sm:pt-3 mt-3 border-t border-brandBorder-light/80 flex items-center justify-between gap-2">
        <div className="text-left min-w-0">
          <span className="text-[9px] uppercase tracking-wider font-bold text-brandText-muted block leading-none">
            {t('consultation_fee', 'Fee')}
          </span>
          <span className="font-mono font-extrabold text-xs sm:text-sm text-forest-900 mt-0.5 block">
            {feeDisplay}
          </span>
        </div>

        <Button
          variant="primary"
          size="sm"
          leftIcon={Calendar}
          onClick={handleBook}
          className="text-[10px] xs:text-[11px] sm:text-xs py-1.5 sm:py-2 px-2.5 sm:px-3.5 font-bold rounded-xl sm:rounded-full bg-forest-800 hover:bg-forest-900 shrink-0 justify-center shadow-xs"
        >
          {t('appointment', 'Appointment')}
        </Button>
      </div>
    </div>
  );
};

export default DoctorCard;
