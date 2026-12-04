import React, { useState, useEffect } from 'react';
import {
  UserCheck,
  Phone,
  User,
  Mail,
  Stethoscope,
  Calendar,
  Loader2,
  CheckCircle2,
  Printer,
  Sparkles,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import apiClient from '../../services/api/client';
import { clinicApi } from '../../services/api/clinic.api';

const getTodayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const unwrap = (res) =>
  res && typeof res === 'object' && 'data' in res
    ? res.data && typeof res.data === 'object' && 'data' in res.data
      ? res.data.data
      : res.data
    : res;

export const printTokenSlip = ({ clinicName, doctorName, patientName, patientPhone, tokenNumber, date, status }) => {
  const w = window.open('', '_blank', 'width=420,height=600');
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
  const [pharmacyDoctorId, setPharmacyDoctorId] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [reason, setReason] = useState('Walk-in Consultation');

  const [lookupStatus, setLookupStatus] = useState('IDLE'); // IDLE | SEARCHING | FOUND | NEW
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
          setDoctors(docs);
          if (docs.length > 0) setPharmacyDoctorId(docs[0].pharmacyDoctorId);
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

  // Auto-lookup patient as soon as 10 digits are entered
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
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phone]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (cleanPhone.length < 10 || !fullName.trim() || !pharmacyDoctorId) {
      addToast('Valid 10-digit phone, patient name, and doctor are required.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.post('/appointments/walk-in/book', {
        pharmacyDoctorId,
        phone: cleanPhone,
        fullName: fullName.trim(),
        email: email.trim() || undefined,
        date,
        reason: reason.trim() || 'Walk-in Consultation',
      });
      const appt = unwrap(res);
      const selectedDoc = doctors.find((d) => d.pharmacyDoctorId === pharmacyDoctorId);
      const receipt = {
        clinicName: clinic.name,
        doctorName: selectedDoc?.name || 'Doctor',
        patientName: fullName.trim(),
        patientPhone: cleanPhone,
        tokenNumber: appt?.tokenNumber || 1,
        date,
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
          <span>Fast Walk-in Registration</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Enter patient mobile number — existing patient details auto-fill instantly; new patients are registered automatically.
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

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
              Patient Phone (10 digits) *
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="tel"
                required
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="Enter 10-digit mobile"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
              />
            </div>
            {lookupStatus === 'SEARCHING' && (
              <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" /> Checking existing records...
              </p>
            )}
            {lookupStatus === 'FOUND' && (
              <p className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Existing patient found — auto-filled!
              </p>
            )}
            {lookupStatus === 'NEW' && (
              <p className="text-[11px] text-amber-700 font-semibold mt-1 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> New patient — account will be created automatically.
              </p>
            )}
          </div>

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
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Date *</label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Select Doctor *</label>
            <div className="relative">
              <Stethoscope className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <select
                required
                disabled={loadingDocs}
                value={pharmacyDoctorId}
                onChange={(e) => setPharmacyDoctorId(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
              >
                {doctors.length === 0 ? (
                  <option value="">No active doctors found</option>
                ) : (
                  doctors.map((d) => (
                    <option key={d.pharmacyDoctorId} value={d.pharmacyDoctorId}>
                      Dr. {d.name} ({d.specialty}) — {d.fee}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="sm:col-span-2">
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

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting || doctors.length === 0}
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
