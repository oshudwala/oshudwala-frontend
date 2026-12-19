import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Calendar,
  Clock,
  MapPin,
  Phone,
  Stethoscope,
  Ticket,
  User,
  XCircle,
  ArrowUpRight,
} from 'lucide-react';

const STATUS_META = {
  BOOKED: {
    label: 'Confirmed',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  CONFIRMED: {
    label: 'Confirmed',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  CHECKED_IN: {
    label: 'Checked In',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  IN_CONSULTATION: {
    label: 'In Consultation',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500 animate-pulse',
  },
  COMPLETED: {
    label: 'Completed',
    badgeClass: 'bg-forest-50 text-forest-800 border-mint-border',
    dotClass: 'bg-forest-600',
  },
  CANCELLED: {
    label: 'Cancelled',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  NO_SHOW: {
    label: 'Missed',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  },
};

const formatDisplayDate = (dateIso, todayIso) => {
  if (!dateIso) return 'Scheduled';
  if (dateIso === todayIso) return 'Today';
  const parsed = new Date(`${dateIso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const getDoctorInitials = (name) => {
  const clean = String(name || '')
    .replace(/^dr\.?\s+/i, '')
    .trim();
  if (!clean) return 'DR';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const MyAppointmentCard = ({
  appointment,
  todayIso,
  fallbackDoctorImage = '',
  onCancel,
}) => {
  const status = String(appointment.status || 'BOOKED').toUpperCase();
  const isTerminal = ['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes(status);
  const isPastDate = Boolean(appointment.date && todayIso && appointment.date < todayIso);
  const isActiveVisit = !isTerminal && !isPastDate;

  const resolvedImage = appointment.doctorImage || fallbackDoctorImage || '';
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedImage]);

  const statusMeta = STATUS_META[status] || STATUS_META.BOOKED;
  const displayDate = formatDisplayDate(appointment.date, todayIso);
  const shortRef = appointment.id ? String(appointment.id).slice(0, 12) : '—';

  return (
    <article className="bg-surface-pure rounded-3xl border border-brandBorder-subtle shadow-subtle hover:shadow-card transition-all duration-200 overflow-hidden flex flex-col justify-between">
      {/* Top Section */}
      <div className="p-5 sm:p-6 space-y-4">
        {/* Doctor Header + Status */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden bg-forest-50 border border-mint-border flex-shrink-0 flex items-center justify-center shadow-sm">
              {resolvedImage && !imgFailed ? (
                <img
                  src={resolvedImage}
                  alt={appointment.doctorName}
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover object-top"
                  loading="lazy"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-forest-50 to-mint-soft text-forest-700">
                  <span className="font-heading font-extrabold text-sm tracking-tight">
                    {getDoctorInitials(appointment.doctorName)}
                  </span>
                  <Stethoscope className="w-3.5 h-3.5 text-forest-500 mt-0.5" />
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-heading font-bold text-base sm:text-lg text-forest-900 truncate">
                  {appointment.doctorName}
                </h3>
                {appointment.doctorQualifications && (
                  <span className="text-[11px] font-semibold text-brandText-secondary truncate">
                    ({appointment.doctorQualifications})
                  </span>
                )}
              </div>

              <p className="text-xs font-semibold text-forest-700 line-clamp-1">
                {appointment.doctorSpecialization || 'General Consultation'}
              </p>

              <p className="text-xs text-brandText-secondary flex items-center gap-1.5 truncate">
                <Building2 className="w-3.5 h-3.5 text-forest-500 flex-shrink-0" />
                <span className="truncate">{appointment.clinicName}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${statusMeta.badgeClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
              <span>{statusMeta.label}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brandText-secondary">
              <Calendar className="w-3 h-3 text-forest-500" />
              <span>{displayDate}</span>
            </span>
          </div>
        </div>

        {/* Live Queue Token Strip (Active) OR Summary Strip (History) */}
        {isActiveVisit ? (
          <div className="rounded-2xl bg-gradient-to-br from-forest-800 to-forest-900 text-white p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-forest-200 flex items-center gap-1">
                  <Ticket className="w-3 h-3 text-emerald-300" />
                  <span>Your Queue Token</span>
                </p>
                <p className="text-2xl sm:text-3xl font-heading font-extrabold tracking-tight text-white mt-0.5">
                  {appointment.tokenNumber}
                </p>
              </div>

              <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-wider text-forest-200">
                  Now Serving
                </p>
                <p className="text-lg sm:text-xl font-heading font-extrabold text-emerald-300 mt-0.5">
                  {appointment.currentServingToken
                    ? appointment.currentServingToken
                    : appointment.queueStatus === 'PAUSED'
                      ? 'Paused'
                      : 'Queue Open'}
                </p>
              </div>
            </div>

            <div className="border-t border-white/15 pt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-forest-100">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-300" />
                <span>
                  {displayDate} &bull; {appointment.appointmentTime}
                </span>
              </span>
              {appointment.estimatedWait && (
                <span className="font-semibold text-emerald-300">
                  Est. Wait: {appointment.estimatedWait}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-surface-warm border border-brandBorder-subtle px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="px-2.5 py-1 rounded-xl bg-surface-pure border border-brandBorder-subtle text-xs font-extrabold text-forest-800">
                Token {appointment.tokenNumber}
              </div>
              <div className="text-xs text-brandText-secondary flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-forest-500" />
                <span>
                  {displayDate} &bull; {appointment.appointmentTime}
                </span>
              </div>
            </div>

            <span className="text-[11px] font-bold text-brandText-secondary">
              {status === 'COMPLETED'
                ? 'Consultation Done'
                : status === 'CANCELLED'
                  ? 'Booking Cancelled'
                  : status === 'NO_SHOW'
                    ? 'Marked Missed'
                    : 'Past Schedule'}
            </span>
          </div>
        )}

        {/* Visit Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="bg-surface-warm rounded-xl border border-brandBorder-light px-3 py-2.5 flex items-start gap-2">
            <MapPin className="w-3.5 h-3.5 text-forest-600 mt-0.5 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-brandText-muted">
                Chamber Location
              </p>
              <p className="font-semibold text-brandText-main line-clamp-1">
                {appointment.clinicAddress || appointment.clinicName}
              </p>
            </div>
          </div>

          <div className="bg-surface-warm rounded-xl border border-brandBorder-light px-3 py-2.5 flex items-start gap-2">
            <User className="w-3.5 h-3.5 text-forest-600 mt-0.5 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-brandText-muted">
                Patient
              </p>
              <p className="font-semibold text-brandText-main truncate">
                {appointment.patientName}
                {appointment.patientAge != null || appointment.patientGender
                  ? ` (${[appointment.patientAge != null ? `${appointment.patientAge}y` : '', appointment.patientGender || ''].filter(Boolean).join(', ')})`
                  : ''}
                {appointment.patientPhone ? ` • ${appointment.patientPhone}` : ''}
              </p>
            </div>
          </div>

          <div className="bg-surface-warm rounded-xl border border-brandBorder-light px-3 py-2.5 flex items-center justify-between gap-2">
            <span className="text-brandText-secondary font-medium">Consultation Fee</span>
            <span className="font-bold text-forest-800">
              {appointment.fee && appointment.fee !== '—' ? `${appointment.fee} (At Desk)` : 'Clinic Desk'}
            </span>
          </div>

          <div
            className="bg-surface-warm rounded-xl border border-brandBorder-light px-3 py-2.5 flex items-center justify-between gap-2"
            title={appointment.id}
          >
            <span className="text-brandText-secondary font-medium">Reference</span>
            <span className="font-mono text-[11px] font-semibold text-brandText-main truncate">
              {shortRef}
            </span>
          </div>
        </div>

        {appointment.clinicPhone && (
          <div className="flex items-center gap-1.5 text-[11px] text-brandText-secondary">
            <Phone className="w-3 h-3 text-forest-600" />
            <span>Clinic Desk: {appointment.clinicPhone}</span>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="px-5 sm:px-6 py-3.5 bg-surface-warm border-t border-brandBorder-light flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {appointment.doctorId && (
            <Link
              to={`/doctors/${appointment.doctorId}`}
              className="inline-flex items-center gap-1 text-xs font-bold text-forest-700 hover:text-forest-900 transition-colors"
            >
              <span>{isTerminal || isPastDate ? 'Book Again' : 'Doctor Profile'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          )}
          {appointment.clinicId && (
            <Link
              to={`/clinics/${appointment.clinicId}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brandText-secondary hover:text-forest-800 transition-colors"
            >
              <span>View Clinic</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {isActiveVisit && onCancel ? (
          <button
            type="button"
            onClick={() => onCancel(appointment)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200/70 transition-colors"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>Cancel Booking</span>
          </button>
        ) : (
          <span className="text-[11px] font-bold uppercase tracking-wider text-brandText-muted">
            {statusMeta.label}
          </span>
        )}
      </div>
    </article>
  );
};

export default MyAppointmentCard;
