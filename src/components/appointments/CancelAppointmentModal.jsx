import React, { useState, useEffect } from 'react';
import { AlertTriangle, Building2, Calendar, Clock, Stethoscope, Ticket, X, XCircle } from 'lucide-react';
import Button from '../common/Button';

const DEFAULT_CANCEL_REASONS = [
  'Change of plans / unavailable',
  'Rescheduling to another date',
  'Booked wrong doctor or clinic',
  'Feeling better / visit not needed',
];

/**
 * Clean confirmation dialog for cancelling a scheduled doctor appointment.
 */
export const CancelAppointmentModal = ({
  appointment,
  isOpen,
  isSubmitting = false,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (isOpen) setReason('');
  }, [isOpen, appointment?.id]);

  if (!isOpen || !appointment) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onConfirm(appointment, reason.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-appointment-title"
    >
      <div
        className="fixed inset-0 bg-forest-900/60 backdrop-blur-sm transition-opacity"
        onClick={() => !isSubmitting && onClose()}
      />

      <div className="relative z-10 w-full sm:max-w-md bg-surface-pure rounded-t-3xl sm:rounded-3xl border border-brandBorder-subtle shadow-floating overflow-hidden animate-scale-up">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 bg-rose-50/70 border-b border-rose-100">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 border border-rose-200 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="cancel-appointment-title"
                className="font-heading font-extrabold text-base sm:text-lg text-forest-900 leading-snug"
              >
                Cancel Appointment?
              </h3>
              <p className="text-xs text-brandText-secondary mt-0.5">
                This will release your queue token so other patients can book this slot.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-full text-brandText-muted hover:text-forest-900 hover:bg-white/80 transition-colors"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Appointment Summary */}
        <div className="px-5 sm:px-6 pt-4">
          <div className="rounded-2xl bg-surface-warm border border-brandBorder-subtle p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-forest-900 truncate">
                <Stethoscope className="w-3.5 h-3.5 text-forest-600 flex-shrink-0" />
                <span className="truncate">{appointment.doctorName}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-forest-700 text-white text-[11px] font-extrabold flex-shrink-0">
                <Ticket className="w-3 h-3" />
                <span>{appointment.tokenNumber}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-brandText-secondary">
              <span className="inline-flex items-center gap-1 truncate">
                <Building2 className="w-3 h-3 text-forest-500 flex-shrink-0" />
                <span className="truncate">{appointment.clinicName}</span>
              </span>
              {appointment.date && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-forest-500 flex-shrink-0" />
                  <span>{appointment.date}</span>
                </span>
              )}
              {appointment.appointmentTime && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-forest-500 flex-shrink-0" />
                  <span>{appointment.appointmentTime}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-5 sm:px-6 py-4 space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-forest-900 block">
              Reason for cancellation (optional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DEFAULT_CANCEL_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setReason(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                    reason === preset
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : 'bg-surface-warm border-brandBorder-subtle text-brandText-secondary hover:border-rose-200 hover:text-forest-800'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              disabled={isSubmitting}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Write a short note (optional)..."
              className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-rose-400 focus:bg-surface-pure text-brandText-main"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 pt-1 pb-2 sm:pb-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={onClose}
              className="w-full sm:w-auto text-xs font-bold"
            >
              Keep Booking
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              isLoading={isSubmitting}
              leftIcon={XCircle}
              className="w-full sm:w-auto text-xs font-bold px-4"
            >
              Confirm Cancel
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CancelAppointmentModal;
