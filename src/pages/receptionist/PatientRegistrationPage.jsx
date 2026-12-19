import React, { useState, useEffect, useMemo } from 'react';
import {
  UserCheck, Phone, User, Mail, Stethoscope, Calendar,
  Clock, Loader2,
  CheckCircle2, Printer, Sparkles, AlertCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import apiClient from '../../services/api/client';
import { clinicApi } from '../../services/api/clinic.api';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const toIsoDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const unwrap = (res) =>
  res && typeof res === 'object' && 'data' in res
    ? res.data && typeof res.data === 'object' && 'data' in res.data
      ? res.data.data
      : res.data
    : res;

const describeDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${DAY_LABELS[dt.getDay()]}, ${d} ${MONTH_LABELS[m - 1]}`;
};

const sessionsText = (sessions = []) => sessions.map((s) => `${s.startTime} – ${s.endTime}`).join(', ');

export const printTokenSlip = ({
  clinicName, doctorName, patientName, patientPhone, tokenNumber, date, scheduleLabel, status,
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
          .row { display: flex; justify-content: space-between; font-size: 13px; padding: 6px 0; border-bottom: 1px solid #e2e8f0; gap: 12px; }
          .label { color: #64748b; font-weight: 600; }
          .val { font-weight: 700; text-align: right; }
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
          <div class="row"><span class="label">Date</span><span class="val">${date || ''}</span></div>
          ${scheduleLabel ? `<div class="row"><span class="label">Consultation hours</span><span class="val">${scheduleLabel}</span></div>` : ''}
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

  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [patientGender, setPatientGender] = useState('Male');
  const [lookupStatus, setLookupStatus] = useState('IDLE');

  const [pharmacyDoctorId, setPharmacyDoctorId] = useState('');
  const [sessionDays, setSessionDays] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionsError, setSessionsError] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSessionIdx, setSelectedSessionIdx] = useState(0);
  const [reason, setReason] = useState('');
  const [visitNotes, setVisitNotes] = useState('');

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
    return () => { mounted = false; };
  }, [addToast]);

  // Step 1: patient lookup by mobile
  useEffect(() => {
    const clean = phone.replace(/\D/g, '');
    if (clean.length < 10) {
      setLookupStatus('IDLE');
      return undefined;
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
          if (data.patient.age != null) setPatientAge(String(data.patient.age));
          if (data.patient.gender) {
            const g = String(data.patient.gender).trim().toLowerCase();
            setPatientGender(g === 'female' ? 'Female' : g === 'other' ? 'Other' : 'Male');
          }
          if (data.patient.visitNotes || data.patient.medicalNotes) {
            setVisitNotes(data.patient.visitNotes || data.patient.medicalNotes || '');
          }
          setLookupStatus('FOUND');
        } else {
          setLookupStatus('NEW');
        }
      } catch {
        if (!cancelled) setLookupStatus('NEW');
      }
    }, 200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [phone]);

  const phoneReady = phone.replace(/\D/g, '').length === 10;
  const detailsReady = phoneReady && fullName.trim().length > 0;

  const selectedDoctor = useMemo(
    () => doctors.find((d) => d.pharmacyDoctorId === pharmacyDoctorId) || null,
    [doctors, pharmacyDoctorId]
  );

  // Step 2: load the doctor's REAL consultation sessions for this clinic (next 30 days)
  useEffect(() => {
    setSessionDays([]);
    setSelectedDate('');
    setSessionsError('');
    if (!pharmacyDoctorId) return undefined;
    let cancelled = false;
    setLoadingSessions(true);
    const from = new Date();
    const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 29);
    (async () => {
      try {
        const res = await apiClient.get(`/appointments/sessions/${pharmacyDoctorId}`, {
          params: { from: toIsoDate(from), to: toIsoDate(to) },
        });
        const data = unwrap(res);
        if (cancelled) return;
        const days = Array.isArray(data?.days) ? data.days : [];
        setSessionDays(days);
        if (days.length > 0) setSelectedDate(days[0].date);
      } catch (err) {
        if (!cancelled) {
          setSessionsError(err?.response?.data?.message || err?.message || 'Could not load consultation timings');
        }
      } finally {
        if (!cancelled) setLoadingSessions(false);
      }
    })();
    return () => { cancelled = true; };
  }, [pharmacyDoctorId]);

  const selectedDay = useMemo(
    () => sessionDays.find((d) => d.date === selectedDate) || null,
    [sessionDays, selectedDate]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (cleanPhone.length < 10 || !fullName.trim()) {
      addToast('Enter a 10-digit mobile number and the patient name.', 'warning');
      return;
    }
    if (!pharmacyDoctorId) {
      addToast('Please choose a doctor.', 'warning');
      return;
    }
    if (!selectedDay) {
      addToast('Please choose a consultation date.', 'warning');
      return;
    }
    if (!reason.trim()) {
      addToast('Enter the reason or symptoms for consultation.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.post('/appointments/walk-in/book', {
        pharmacyDoctorId,
        phone: cleanPhone,
        fullName: fullName.trim(),
        email: email.trim() || undefined,
        patientAge: patientAge.trim() ? Number(patientAge.trim()) : undefined,
        patientGender: patientGender || undefined,
        date: selectedDay.date,
        reason: (() => { const s = selectedDay?.sessions?.[selectedSessionIdx]; const base = reason.trim(); return s ? `[${s.startTime} – ${s.endTime}] ${base}` : base; })(),
        visitNotes: visitNotes.trim() || undefined,
      });
      const appt = unwrap(res);
      const receipt = {
        clinicName: clinic.name,
        doctorName: selectedDoctor?.name || 'Doctor',
        patientName: fullName.trim(),
        patientPhone: cleanPhone,
        tokenNumber: appt?.tokenNumber ?? '—',
        date: selectedDay.date,
        scheduleLabel: sessionsText(selectedDay.sessions),
        status: appt?.status || 'BOOKED',
      };
      setBookedReceipt(receipt);
      addToast(`Appointment booked. Token #${receipt.tokenNumber}`, 'success');
      setPhone('');
      setFullName('');
      setEmail('');
      setPatientAge('');
      setPatientGender('Male');
      setReason('');
      setVisitNotes('');
      setLookupStatus('IDLE');
    } catch (err) {
      addToast(err?.response?.data?.message || err?.message || 'Booking failed', 'error');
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
          {clinic.name}: 1. Patient mobile → 2. Doctor &amp; consultation timings → 3. Date → Book Appointment.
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
                Appointment confirmed for {bookedReceipt.patientName}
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
        {/* STEP 1 */}
        <div className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
            Step 1: Mobile Number &amp; Patient Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Mobile Number (10 digits) *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit mobile number"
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
                  <CheckCircle2 className="w-3 h-3" /> Existing patient found, details filled.
                </p>
              )}
              {lookupStatus === 'NEW' && (
                <p className="text-[11px] text-amber-700 font-semibold mt-1 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> New patient. Please fill the details below.
                </p>
              )}
            </div>

            {phoneReady && (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Full Name *</label>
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
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Email (Optional)</label>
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
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Age (Optional)</label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={patientAge}
                    onChange={(e) => setPatientAge(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
                    placeholder="e.g. 35"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Gender</label>
                  <select
                    value={patientGender}
                    onChange={(e) => setPatientGender(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </>
            )}
          </div>
        </div>

        {/* STEP 2 */}
        {detailsReady && (
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
              <Stethoscope className="w-3.5 h-3.5" />
              <span>Step 2: Choose Doctor</span>
            </h2>
            <select
              required
              disabled={loadingDocs}
              value={pharmacyDoctorId}
              onChange={(e) => setPharmacyDoctorId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
            >
              <option value="">-- Choose a doctor at {clinic.name} --</option>
              {doctors.map((d) => (
                <option key={d.pharmacyDoctorId} value={d.pharmacyDoctorId}>
                  Dr. {d.name}{d.specialty ? ` (${d.specialty})` : ''}{d.fee ? ` · ${d.fee}` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* STEP 3: consultation timings + date */}
        {detailsReady && selectedDoctor && (
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>Step 3: Consultation Timings &amp; Date</span>
            </h2>

            {loadingSessions && (
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading consultation timings...
              </p>
            )}

            {sessionsError && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{sessionsError}</span>
              </div>
            )}

            {!loadingSessions && !sessionsError && sessionDays.length === 0 && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  Dr. {selectedDoctor.name} has no consultation scheduled at {clinic.name} in the next 30 days.
                </span>
              </div>
            )}

            {sessionDays.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {sessionDays.map((day) => {
                  const active = selectedDate === day.date;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => { setSelectedDate(day.date); setSelectedSessionIdx(0); }}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-emerald-50 border-emerald-600 ring-1 ring-emerald-600 text-emerald-950'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                      }`}
                    >
                      <p className="text-xs font-black">{describeDate(day.date)}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5">{sessionsText(day.sessions)}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedDay && Array.isArray(selectedDay.sessions) && selectedDay.sessions.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-slate-100">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Step 4: Choose Time Slot on {describeDate(selectedDay.date)}</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedDay.sessions.map((sess, idx) => {
                    const isPicked = selectedSessionIdx === idx;
                    return (
                      <button
                        key={`${sess.startTime}-${sess.endTime}-${idx}`}
                        type="button"
                        onClick={() => setSelectedSessionIdx(idx)}
                        className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between ${
                          isPicked
                            ? "bg-emerald-50 border-emerald-600 ring-1 ring-emerald-600 text-emerald-950"
                            : "bg-white border-slate-200 text-slate-700 hover:border-emerald-300"
                        }`}
                      >
                        <div>
                          <p className="text-xs font-black">Slot {idx + 1}: {sess.startTime} – {sess.endTime}</p>
                          <p className="text-[11px] text-slate-500">Live Serial Queue</p>
                        </div>
                        {isPicked && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedDay && (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Reason / Symptoms for Consultation *
                  </label>
                  <input
                    type="text"
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Fever & cough for 3 days, Follow-up"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Additional Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={visitNotes}
                    onChange={(e) => setVisitNotes(e.target.value)}
                    placeholder="Allergies, chronic conditions, prior prescriptions..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs resize-none"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting || !detailsReady || !pharmacyDoctorId || !selectedDay}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
            <span>{submitting ? 'Booking...' : 'Book Appointment'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export default PatientRegistrationPage;
