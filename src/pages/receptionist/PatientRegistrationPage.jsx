import React, { useState, useEffect, useMemo } from 'react';
import {
  UserCheck,
  Phone,
  User,
  Mail,
  Stethoscope,
  Calendar,
  Clock,
  Loader2,
  CheckCircle2,
  Printer,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import apiClient from '../../services/api/client';
import { clinicApi } from '../../services/api/clinic.api';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const toIsoDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const getTodayIso = () => toIsoDate(new Date());

const unwrap = (res) =>
  res && typeof res === 'object' && 'data' in res
    ? res.data && typeof res.data === 'object' && 'data' in res.data
      ? res.data.data
      : res.data
    : res;

export const printTokenSlip = ({
  clinicName,
  doctorName,
  patientName,
  patientPhone,
  tokenNumber,
  date,
  scheduleLabel,
  status,
}) => {
  const w = window.open('', '_blank', 'width=420,height=620');
  if (!w) return;
  w.document.write(`
    <html>
      <head>
        <title>Token #${tokenNumber} - ${clinicName || 'Oshud Wala'}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; padding: 24px; color: #0f172a; }
          .card { border: 2px dashed #047857; border-radius: 16px; padding: 20px; text-align: center; }
          .token { font-size: 48px; font-weight: 900; color: #047857; margin: 12px 0; }
          .row { display: flex; justify-content: space-between; font-size: 13px; padding: 6px 0; border-bottom: 1px solid #e2e8f0; }
          .label { color: #64748b; font-weight: 600; }
          .val { font-weight: 700; }
          .footer { margin-top: 16px; font-size: 11px; color: #64748b; }
        </style>
      </head>
      <body>
        <div class="card">
          <div style="font-size:12px;font-weight:700;color:#047857;text-transform:uppercase;">${clinicName || 'Oshud Wala Clinic'}</div>
          <div class="token">#${tokenNumber}</div>
          <div style="font-size:12px;color:#475569;margin-bottom:16px;">Live Serial Queue Token</div>
          <div class="row"><span class="label">Patient</span><span class="val">${patientName || 'Patient'}</span></div>
          <div class="row"><span class="label">Phone</span><span class="val">${patientPhone || 'N/A'}</span></div>
          <div class="row"><span class="label">Doctor</span><span class="val">Dr. ${doctorName || 'Doctor'}</span></div>
          <div class="row"><span class="label">Date</span><span class="val">${date || getTodayIso()}</span></div>
          ${scheduleLabel ? `<div class="row"><span class="label">Slot / Schedule</span><span class="val">${scheduleLabel}</span></div>` : ''}
          <div class="row"><span class="label">Status</span><span class="val">${status || 'BOOKED'}</span></div>
          <div class="footer">Please keep this slip ready. You can save as PDF from the Print dialog.</div>
        </div>
        <script>window.onload = function() { window.print(); };</script>
      </body>
    </html>
  `);
  w.document.close();
};

export const PatientRegistrationPage = () => {
  const { addToast } = useToast();

  const [clinic, setClinic] = useState({ name: 'Clinic' });
  const [doctors, setDoctors] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(true);

  // Step 1: Mobile -> Full Patient Details
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [lookupStatus, setLookupStatus] = useState('IDLE'); // IDLE | SEARCHING | FOUND | NEW

  // Step 2 -> Step 3 -> Step 4: Doctor & Schedule -> Date -> Slots on that Date
  const [pharmacyDoctorId, setPharmacyDoctorId] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [reason, setReason] = useState('Walk-in Consultation');

  const [submitting, setSubmitting] = useState(false);
  const [bookedReceipt, setBookedReceipt] = useState(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [profile, docs] = await Promise.all([
          clinicApi.getClinicProfile(),
          clinicApi.getClinicDoctors(),
        ]);
        if (mounted) {
          if (profile?.name) setClinic(profile);
          setDoctors(Array.isArray(docs) ? docs : []);
        }
      } catch {
        addToast('Failed to load clinic doctors', 'error');
      } finally {
        if (mounted) setLoadingDocs(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [addToast]);

  // Step 1: Auto-lookup patient as soon as 10-digit phone is entered
  useEffect(() => {
    const clean = phone.replace(/\D/g, '');
    if (clean.length < 10) {
      setLookupStatus('IDLE');
      return;
    }
    let cancelled = false;
    setLookupStatus('SEARCHING');
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.get('/appointments/walk-in/lookup', { params: { phone: clean } });
        const data = unwrap(res);
        if (cancelled) return;
        if (data?.found && data?.patient) {
          setFullName(data.patient.fullName || '');
          setEmail(data.patient.email || '');
          setLookupStatus('FOUND');
        } else {
          setLookupStatus('NEW');
        }
      } catch {
        if (!cancelled) setLookupStatus('NEW');
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phone]);

  const phoneReady = phone.replace(/\D/g, '').length === 10;
  const detailsReady = phoneReady && fullName.trim().length > 0;

  const selectedDoctor = useMemo(
    () => doctors.find((d) => d.pharmacyDoctorId === pharmacyDoctorId) || null,
    [doctors, pharmacyDoctorId]
  );

  const doctorSchedules = useMemo(
    () => (Array.isArray(selectedDoctor?.schedules) ? selectedDoctor.schedules.filter((s) => s.isActive !== false) : []),
    [selectedDoctor]
  );

  // Upcoming 14 days matching doctor's schedule days
  const availableDates = useMemo(() => {
    if (!selectedDoctor) return [];
    const allowedDays = new Set(doctorSchedules.map((s) => Number(s.dayOfWeek)));
    const today = new Date();
    const dates = [];

    for (let i = 0; i < 14; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const dow = d.getDay();
      if (allowedDays.size === 0 || allowedDays.has(dow)) {
        const daySlots = doctorSchedules.filter((s) => Number(s.dayOfWeek) === dow);
        dates.push({
          iso: toIsoDate(d),
          dayOfWeek: dow,
          dayLabel: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAY_LABELS[dow],
          dateLabel: `${d.getDate()} ${MONTH_LABELS[d.getMonth()]}`,
          slotCount: daySlots.length,
        });
      }
      if (dates.length >= 7) break;
    }
    return dates;
  }, [selectedDoctor, doctorSchedules]);

  // Reset date & slot whenever doctor changes
  useEffect(() => {
    if (!selectedDoctor) {
      setSelectedDate('');
      setSelectedScheduleId('');
      return;
    }
    setSelectedDate(availableDates[0]?.iso || getTodayIso());
    setSelectedScheduleId('');
  }, [selectedDoctor, availableDates]);

  // All slots / schedules available on the selected date (supports multiple slots in one day)
  const slotsForSelectedDate = useMemo(() => {
    if (!selectedDoctor || !selectedDate) return [];
    const [y, m, day] = selectedDate.split('-').map(Number);
    const dow = new Date(y, m - 1, day).getDay();
    return doctorSchedules.filter((s) => Number(s.dayOfWeek) === dow);
  }, [selectedDoctor, selectedDate, doctorSchedules]);

  useEffect(() => {
    if (slotsForSelectedDate.length > 0) {
      setSelectedScheduleId(slotsForSelectedDate[0].id);
    } else {
      setSelectedScheduleId('');
    }
  }, [slotsForSelectedDate]);

  const selectedSlot = useMemo(
    () => slotsForSelectedDate.find((s) => s.id === selectedScheduleId) || null,
    [slotsForSelectedDate, selectedScheduleId]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (cleanPhone.length < 10 || !fullName.trim()) {
      addToast('First enter 10-digit mobile number and patient full name.', 'warning');
      return;
    }
    if (!pharmacyDoctorId) {
      addToast('Please choose a doctor.', 'warning');
      return;
    }
    if (!selectedDate) {
      addToast('Please choose an available date.', 'warning');
      return;
    }
    if (slotsForSelectedDate.length > 0 && !selectedScheduleId) {
      addToast('Please choose a time slot for the selected date.', 'warning');
      return;
    }

    const scheduleLabel = selectedSlot
      ? `${selectedSlot.startTime} - ${selectedSlot.endTime}`
      : '';

    setSubmitting(true);
    try {
      const res = await apiClient.post('/appointments/walk-in/book', {
        pharmacyDoctorId,
        phone: cleanPhone,
        fullName: fullName.trim(),
        email: email.trim() || undefined,
        date: selectedDate,
        reason: scheduleLabel
          ? `${reason.trim() || 'Walk-in Consultation'} (${scheduleLabel})`
          : reason.trim() || 'Walk-in Consultation',
      });
      const appt = unwrap(res);
      const receipt = {
        clinicName: clinic.name,
        doctorName: selectedDoctor?.name || 'Doctor',
        patientName: fullName.trim(),
        patientPhone: cleanPhone,
        tokenNumber: appt?.tokenNumber || 1,
        date: selectedDate,
        scheduleLabel,
        status: appt?.status || 'BOOKED',
      };
      setBookedReceipt(receipt);
      addToast(`Walk-in Token #${receipt.tokenNumber} booked!`, 'success');
      setPhone('');
      setFullName('');
      setEmail('');
      setLookupStatus('IDLE');
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || 'Walk-in booking failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-emerald-700" />
          <span>Walk-in Patient Registration</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          1. Mobile Number & Details → 2. Choose Doctor (View Weekly Schedule) → 3. Choose Date → 4. Choose Time Slot & Issue Token.
        </p>
      </div>

      {bookedReceipt && (
        <div className="bg-emerald-50 border border-emerald-200 p-5 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-white font-black text-lg flex items-center justify-center">
              #{bookedReceipt.tokenNumber}
            </div>
            <div>
              <p className="font-bold text-sm text-emerald-950 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                Token Issued for {bookedReceipt.patientName}
              </p>
              <p className="text-xs text-emerald-800">
                Dr. {bookedReceipt.doctorName} • {bookedReceipt.date}
                {bookedReceipt.scheduleLabel ? ` • ${bookedReceipt.scheduleLabel}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => printTokenSlip(bookedReceipt)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
          >
            <Printer className="w-4 h-4" />
            <span>Download / Print PDF</span>
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-6">
        {/* STEP 1: MOBILE NUMBER FIRST -> FULL PATIENT DETAILS */}
        <div className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
            Step 1 — Mobile Number & Patient Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                1. Mobile Number (10 digits) *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="First enter 10-digit mobile number"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
                />
              </div>
              {lookupStatus === 'SEARCHING' && (
                <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" /> Looking up patient record...
                </p>
              )}
              {lookupStatus === 'FOUND' && (
                <p className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Existing patient found — details auto-filled!
                </p>
              )}
              {lookupStatus === 'NEW' && (
                <p className="text-[11px] text-amber-700 font-semibold mt-1 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> New patient — fill full details below.
                </p>
              )}
            </div>

            {phoneReady && (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Full Name *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Patient full name"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Email (Optional)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="patient@email.com"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* STEP 2: CHOOSE DOCTOR & VIEW FULL SCHEDULE (WHEN & WHICH DAYS) */}
        {detailsReady && (
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
              <Stethoscope className="w-3.5 h-3.5" />
              <span>Step 2 — Choose Doctor & View Doctor Schedule</span>
            </h2>
            <select
              required
              disabled={loadingDocs}
              value={pharmacyDoctorId}
              onChange={(e) => setPharmacyDoctorId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
            >
              <option value="">-- Choose a clinic doctor --</option>
              {doctors.map((d) => (
                <option key={d.pharmacyDoctorId} value={d.pharmacyDoctorId}>
                  Dr. {d.name} ({d.specialty}) — {d.fee}
                </option>
              ))}
            </select>

            {selectedDoctor && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="text-[11px] font-bold text-slate-700">
                  Dr. {selectedDoctor.name} — Available Days & Timings:
                </p>
                {doctorSchedules.length === 0 ? (
                  <p className="text-xs text-amber-700">
                    No weekly schedule configured yet for this doctor.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {doctorSchedules.map((sch) => (
                      <span
                        key={sch.id}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700"
                      >
                        {sch.dayName}: {sch.startTime} – {sch.endTime}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 3: CHOOSE AVAILABLE DATE */}
        {detailsReady && selectedDoctor && (
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>Step 3 — Choose Available Date</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              {availableDates.map((d) => {
                const active = selectedDate === d.iso;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => setSelectedDate(d.iso)}
                    className={`px-3.5 py-2 rounded-xl border text-left transition-all ${
                      active
                        ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    <span className="block text-[10px] font-bold uppercase opacity-80">{d.dayLabel}</span>
                    <span className="block text-xs font-black">{d.dateLabel}</span>
                    <span className="block text-[10px] opacity-80">
                      {d.slotCount > 0 ? `${d.slotCount} slot(s)` : 'Open queue'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 4: CHOOSE TIME SLOT ON SELECTED DATE (MULTIPLE SLOTS PER DAY SUPPORTED) */}
        {detailsReady && selectedDoctor && selectedDate && (
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Step 4 — Choose Slot on {selectedDate}</span>
            </h2>

            {slotsForSelectedDate.length === 0 ? (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  No fixed slot on this date — walk-in token will be issued in live serial queue.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {slotsForSelectedDate.map((sch, idx) => {
                  const active = selectedScheduleId === sch.id;
                  return (
                    <button
                      key={sch.id}
                      type="button"
                      onClick={() => setSelectedScheduleId(sch.id)}
                      className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between ${
                        active
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-950 ring-1 ring-emerald-600'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold">
                          Slot {idx + 1}: {sch.startTime} – {sch.endTime}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {sch.dayName} • {sch.slotDurationMinutes ? `${sch.slotDurationMinutes}m interval` : 'Serial Queue'}
                        </p>
                      </div>
                      {active && <CheckCircle2 className="w-4 h-4 text-emerald-700" />}
                    </button>
                  );
                })}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Visit Note</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Fever, Follow-up, General checkup"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting || !detailsReady || !pharmacyDoctorId || !selectedDate}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
            <span>{submitting ? 'Generating Token...' : 'Issue Live Token'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export default PatientRegistrationPage;
