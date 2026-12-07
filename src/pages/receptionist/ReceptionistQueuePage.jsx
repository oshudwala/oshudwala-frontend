import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar,
  Clock,
  Users,
  Stethoscope,
  Play,
  SkipForward,
  CheckCircle2,
  RotateCcw,
  ArrowLeft,
  Radio,
  Loader2,
  Phone,
  RefreshCw,
  Ticket,
  BellRing,
  XCircle,
  Printer,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { doctorApi } from '../../services/api/doctor.api';
import apiClient from '../../services/api/client';
import { printTokenSlip } from './PatientRegistrationPage';
import CancelAppointmentModal from '../../components/appointments/CancelAppointmentModal';

const QUEUE_CANCEL_REASONS = [
  'Patient requested cancellation',
  'Doctor unavailable / schedule changed',
  'Duplicate or incorrect booking',
  'Patient did not arrive',
];

const getTodayIso = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const unwrap = (res) =>
  res && typeof res === 'object' && 'data' in res
    ? res.data && typeof res.data === 'object' && 'data' in res.data
      ? res.data.data
      : res.data
    : res;

export const ReceptionistQueuePage = () => {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [selectedDate, setSelectedDate] = useState(getTodayIso());
  const [clinic, setClinic] = useState({ id: null, name: 'Clinic Operations Desk', city: '' });
  const [doctors, setDoctors] = useState([]);
  const [appointmentsByDoctor, setAppointmentsByDoctor] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [cancelledIds, setCancelledIds] = useState(() => new Set());
  const [cancelTarget, setCancelTarget] = useState(null);

  // When a doctor is clicked ("Manage Queue"), open dedicated queue view
  const [activeDoctorId, setActiveDoctorId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [selectedSessionKey, setSelectedSessionKey] = useState('ALL');

  // 1. Load clinic + real backend doctors
  useEffect(() => {
    let isMounted = true;
    const loadClinicAndDoctors = async () => {
      setLoading(true);
      try {
        const myRes = await apiClient.get('/pharmacies/my');
        const rawMy = unwrap(myRes);
        const myList = Array.isArray(rawMy) ? rawMy : rawMy?.pharmacies || (rawMy ? [rawMy] : []);
        const staffEntry = myList[0] || null;
        const ph = staffEntry?.pharmacy || staffEntry || null;

        if (!ph?.id) {
          if (isMounted) {
            setDoctors([]);
            setLoading(false);
          }
          return;
        }

        const detailRes = await apiClient.get(`/pharmacies/${ph.id}`);
        const phDetail = unwrap(detailRes) || ph;
        let realDocs = (phDetail?.doctors || [])
          .filter((pd) => pd.isActive !== false)
          .map((pd) => ({
            id: pd.id,
            pharmacyDoctorId: pd.id,
            doctorId: pd.doctor?.id || pd.doctorId,
            name: pd.doctor?.fullName || pd.fullName || 'Doctor',
            specialty: pd.doctor?.specialization || 'General Physician',
            qualification: pd.doctor?.qualifications || '',
          }));

        // If logged in as RECEPTIONIST with a specific assigned doctor, restrict to that doctor
        const assignedPdId = staffEntry?.licenseNo || null;
        if (user?.role === 'RECEPTIONIST' && assignedPdId) {
          realDocs = realDocs.filter((d) => d.pharmacyDoctorId === assignedPdId);
        }

        if (isMounted) {
          setClinic({ id: ph.id, name: ph.name, city: ph.city || '' });
          setDoctors(realDocs);
          // If receptionist is assigned to only 1 doctor, open their queue directly
          if (user?.role === 'RECEPTIONIST' && realDocs.length === 1) {
            setSelectedSessionKey('ALL'); setActiveDoctorId(realDocs[0].pharmacyDoctorId);
          }
        }
      } catch (err) {
        console.error('Failed to load clinic doctors:', err);
        addToast('Failed to load clinic doctors', 'error');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadClinicAndDoctors();
    return () => {
      isMounted = false;
    };
  }, [user, addToast]);

  // 2. Fetch real appointments for all clinic doctors for the selectedDate
  const fetchQueuesForDate = useCallback(
    async (docList = doctors, dateStr = selectedDate, showSpinner = false) => {
      if (!Array.isArray(docList) || docList.length === 0) return;
      if (showSpinner) setRefreshing(true);

      try {
        const entries = await Promise.all(
          docList.map(async (doc) => {
            try {
              const appts = await doctorApi.getPharmacyDoctorAppointments(doc.pharmacyDoctorId, dateStr);
              const list = Array.isArray(appts) ? appts : [];
              const sorted = list
                .filter((a) => a.status !== 'CANCELLED')
                .sort((a, b) => (a.tokenNumber || 0) - (b.tokenNumber || 0));
              return [doc.pharmacyDoctorId, sorted];
            } catch {
              return [doc.pharmacyDoctorId, []];
            }
          })
        );

        const map = {};
        for (const [pdId, list] of entries) {
          map[pdId] = list;
        }
        setAppointmentsByDoctor(map);
      } finally {
        if (showSpinner) setRefreshing(false);
      }
    },
    [doctors, selectedDate]
  );

  useEffect(() => {
    if (doctors.length === 0) return;
    fetchQueuesForDate(doctors, selectedDate, true);

    const handleSocketUpdate = () => fetchQueuesForDate(doctors, selectedDate, false);
    window.addEventListener('oshud_queue_updated', handleSocketUpdate);
    const interval = setInterval(() => fetchQueuesForDate(doctors, selectedDate, false), 15000);
    return () => {
      window.removeEventListener('oshud_queue_updated', handleSocketUpdate);
      clearInterval(interval);
    };
  }, [doctors, selectedDate, fetchQueuesForDate]);

  // Optimistic local state helper (0ms instant UI feedback)
  const applyLocalStatus = (pdId, updatesMap) => {
    setAppointmentsByDoctor((prev) => {
      const list = prev[pdId] || [];
      return {
        ...prev,
        [pdId]: list.map((a) => (updatesMap[a.id] ? { ...a, status: updatesMap[a.id] } : a)),
      };
    });
  };

  // Queue Action Handlers (0ms Optimistic UI + Real Backend API)
  
  const activeDoctorObj = doctors.find((d) => d.pharmacyDoctorId === activeDoctorId) || null;
  const activeDaySessions = (() => {
    if (!activeDoctorObj || !Array.isArray(activeDoctorObj.schedules) || !selectedDate) return [];
    const [yy, mm, dd] = selectedDate.split("-").map(Number);
    const dow = new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay();
    return activeDoctorObj.schedules
      .filter((s) => s.isActive !== false && Number(s.dayOfWeek) === dow)
      .sort((a, b) => (a.startMinute || 0) - (b.startMinute || 0))
      .map((s) => ({
        key: s.id || `${s.startMinute}-${s.endMinute}`,
        startMinute: s.startMinute,
        endMinute: s.endMinute,
        label: `${s.startTime} – ${s.endTime}`,
      }));
  })();

  const matchesSelectedSession = (appt) => {
    if (selectedSessionKey === "ALL") return true;
    const sess = activeDaySessions.find((s) => s.key === selectedSessionKey);
    if (!sess) return true;
    const sm = appt?.slot?.startMinute ?? appt?.slotObj?.startMinute;
    if (typeof sm === "number") {
      return sm >= sess.startMinute && sm < sess.endMinute;
    }
    if (appt?.reason && String(appt.reason).includes(sess.label)) return true;
    return true;
  };

  const updateStatus = async (appointmentId, newStatus, successMsg) => {
    const pdId = activeDoctorId;
    const prevSnapshot = appointmentsByDoctor;
    if (pdId) applyLocalStatus(pdId, { [appointmentId]: newStatus });
    addToast(successMsg, 'success');

    setActionLoadingId(appointmentId);
    try {
      await doctorApi.updateAppointmentStatus(appointmentId, newStatus);
    } catch (err) {
      setAppointmentsByDoctor(prevSnapshot);
      addToast(err?.response?.data?.message || err?.message || 'Action failed', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleCallNext = async (docQueue) => {
    const currentServing = docQueue.find((a) => a.status === 'IN_CONSULTATION');
    const nextWaiting = docQueue.find((a) => a.status === 'BOOKED' || a.status === 'CHECKED_IN');

    if (!nextWaiting && !currentServing) {
      addToast('No waiting patients in queue', 'info');
      return;
    }

    const pdId = activeDoctorId;
    const prevSnapshot = appointmentsByDoctor;
    const localUpdates = {};
    if (currentServing) localUpdates[currentServing.id] = 'COMPLETED';
    if (nextWaiting) localUpdates[nextWaiting.id] = 'IN_CONSULTATION';
    if (pdId) applyLocalStatus(pdId, localUpdates);

    addToast(
      nextWaiting
        ? `Now serving Token #${nextWaiting.tokenNumber}`
        : 'Current patient marked Completed. Queue is clear!',
      'success'
    );

    setActionLoadingId('CALL_NEXT');
    try {
      const calls = [];
      if (currentServing) calls.push(doctorApi.updateAppointmentStatus(currentServing.id, 'COMPLETED'));
      if (nextWaiting) calls.push(doctorApi.updateAppointmentStatus(nextWaiting.id, 'IN_CONSULTATION'));
      await Promise.all(calls);
    } catch (err) {
      setAppointmentsByDoctor(prevSnapshot);
      addToast(err?.response?.data?.message || 'Failed to advance queue', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleStartChamber = async () => {
    if (!activeDoctorId) return;
    setActionLoadingId('START_CHAMBER');
    try {
      const res = await apiClient.post(`/appointments/queue/${activeDoctorId}/start`, {
        date: selectedDate,
      });
      const data = unwrap(res);
      addToast(
        `Chamber started! Notified ${data?.notifiedCount ?? 0} waiting patient(s).`,
        'success'
      );
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to start chamber', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleCancelAppointment = (appt) => {
    setCancelTarget(appt);
  };

  const handleConfirmCancelAppointment = async (appt, cancelReason) => {
    if (!appt?.id || actionLoadingId === appt.id || cancelledIds.has(appt.id)) return;
    const pdId = activeDoctorId;
    const prevSnapshot = appointmentsByDoctor;
    setActionLoadingId(appt.id);
    setCancelledIds((prev) => new Set(prev).add(appt.id));
    if (pdId) {
      setAppointmentsByDoctor((prev) => ({
        ...prev,
        [pdId]: (prev[pdId] || []).filter((a) => a.id !== appt.id),
      }));
    }
    try {
      await apiClient.patch(`/appointments/${appt.id}/cancel`, {
        cancelReason: cancelReason || 'Cancelled by clinic reception',
      });
      addToast(`Token #${appt.tokenNumber} cancelled & queue re-numbered`, 'success');
      setCancelTarget(null);
      await fetchQueuesForDate(doctors, selectedDate, false);
    } catch (err) {
      setCancelledIds((prev) => {
        const next = new Set(prev);
        next.delete(appt.id);
        return next;
      });
      setAppointmentsByDoctor(prevSnapshot);
      addToast(err?.response?.data?.message || 'Failed to cancel appointment', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const activeDoctor = useMemo(
    () => doctors.find((d) => d.pharmacyDoctorId === activeDoctorId) || null,
    [doctors, activeDoctorId]
  );

  const activeQueue = useMemo(
    () => (activeDoctorId ? appointmentsByDoctor[activeDoctorId] || [] : []),
    [appointmentsByDoctor, activeDoctorId]
  );

  if (loading) {
    return (
      <div className="p-10 flex items-center justify-center gap-2 text-emerald-800 font-semibold">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Loading clinic live queue...</span>
      </div>
    );
  }

  // =========================================================================
  // VIEW B: DEDICATED DOCTOR QUEUE MANAGEMENT SCREEN ("Manage Queue")
  // =========================================================================
  if (activeDoctor) {
    const serving = activeQueue.find((a) => a.status === 'IN_CONSULTATION') || null;
    const waitingList = activeQueue.filter((a) => a.status === 'BOOKED' || a.status === 'CHECKED_IN');
    const nextUp = waitingList[0] || null;
    const completedList = activeQueue.filter((a) => a.status === 'COMPLETED');
    const skippedList = activeQueue.filter((a) => a.status === 'NO_SHOW');

    const filteredQueue = activeQueue.filter((a) => {
      if (statusFilter === 'ACTIVE') return a.status !== 'COMPLETED';
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'WAITING') return a.status === 'BOOKED' || a.status === 'CHECKED_IN';
      if (statusFilter === 'SERVING') return a.status === 'IN_CONSULTATION';
      if (statusFilter === 'COMPLETED') return a.status === 'COMPLETED';
      if (statusFilter === 'SKIPPED') return a.status === 'NO_SHOW';
      return true;
    });

    return (
      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Top Bar */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setActiveDoctorId(null);
                setStatusFilter('ALL');
              }}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700"
              title="Back to all doctors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                Dr. {activeDoctor.name} — Queue Control
              </h1>
              <p className="text-xs text-slate-500">
                {activeDoctor.specialty} • {clinic.name}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
              <Calendar className="w-4 h-4 text-emerald-700" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none"
              />
            </div>

            <button
              onClick={() => fetchQueuesForDate(doctors, selectedDate, true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>

            <button
              onClick={handleStartChamber}
              disabled={actionLoadingId === 'START_CHAMBER'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs disabled:opacity-50"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Start Chamber (Notify All)</span>
            </button>

            <button
              onClick={() => handleCallNext(activeQueue)}
              disabled={actionLoadingId === 'CALL_NEXT' || (!serving && !nextUp)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{serving ? 'Complete & Call Next' : 'Start / Call Next'}</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 text-center">
            <span className="text-[10px] font-bold uppercase text-slate-500">Total Booked</span>
            <p className="text-2xl font-black text-slate-900 mt-1">{activeQueue.length}</p>
          </div>
          <div className="bg-emerald-700 text-white p-4 rounded-2xl text-center shadow-xs">
            <span className="text-[10px] font-bold uppercase text-emerald-200">Now Serving</span>
            <p className="text-2xl font-black mt-1">{serving ? `#${serving.tokenNumber}` : '—'}</p>
          </div>
          <div className="bg-amber-50 p-4 rounded-2xl border border-amber-200 text-center">
            <span className="text-[10px] font-bold uppercase text-amber-700">Waiting</span>
            <p className="text-2xl font-black text-amber-900 mt-1">{waitingList.length}</p>
          </div>
          <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-200 text-center">
            <span className="text-[10px] font-bold uppercase text-emerald-700">Completed</span>
            <p className="text-2xl font-black text-emerald-900 mt-1">{completedList.length}</p>
          </div>
          <div className="bg-rose-50 p-4 rounded-2xl border border-rose-200 text-center">
            <span className="text-[10px] font-bold uppercase text-rose-700">Skipped</span>
            <p className="text-2xl font-black text-rose-900 mt-1">{skippedList.length}</p>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'ACTIVE', label: `Active Queue (${activeQueue.length - completedList.length})` },
            { id: 'SERVING', label: `Serving (${serving ? 1 : 0})` },
            { id: 'WAITING', label: `Waiting (${waitingList.length})` },
            { id: 'SKIPPED', label: `Skipped (${skippedList.length})` },
            { id: 'COMPLETED', label: `History (${completedList.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                statusFilter === tab.id
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Patient Token List */}
        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
          {filteredQueue.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-xs">
              No patients found for <strong>{selectedDate}</strong> in this filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredQueue.map((appt) => {
                const isServing = appt.status === 'IN_CONSULTATION';
                const isWaiting = appt.status === 'BOOKED' || appt.status === 'CHECKED_IN';
                const isCompleted = appt.status === 'COMPLETED';
                const isSkipped = appt.status === 'NO_SHOW';
                const busy = actionLoadingId === appt.id;

                return (
                  <div
                    key={appt.id}
                    className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isServing ? 'bg-emerald-50/60' : ''
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-lg ${
                          isServing
                            ? 'bg-emerald-700 text-white'
                            : isCompleted
                            ? 'bg-slate-100 text-slate-500'
                            : isSkipped
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        #{appt.tokenNumber}
                      </div>
                      <div>
                        <p className="font-bold text-sm text-slate-900">
                          {appt.patient?.fullName || appt.patientName || 'Patient'}
                        </p>
                        <p className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            {appt.patient?.phone || appt.patientPhone || 'N/A'}
                          </span>
                          <span>•</span>
                          <span className="font-semibold uppercase text-[10px]">{appt.status}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          printTokenSlip({
                            clinicName: clinic.name,
                            doctorName: activeDoctor.name,
                            patientName: appt.patient?.fullName || appt.patientName || 'Patient',
                            patientPhone: appt.patient?.phone || appt.patientPhone || 'N/A',
                            tokenNumber: appt.tokenNumber,
                            date: selectedDate,
                            status: appt.status,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                        title="Download / Print PDF Token"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                      {isWaiting && (
                        <>
                          <button
                            disabled={busy}
                            onClick={() => updateStatus(appt.id, 'IN_CONSULTATION', `Calling Token #${appt.tokenNumber}`)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Call Now</span>
                          </button>
                          <button
                            disabled={busy}
                            onClick={() => updateStatus(appt.id, 'NO_SHOW', `Skipped Token #${appt.tokenNumber}`)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-bold hover:bg-amber-100 disabled:opacity-50"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                            <span>Skip</span>
                          </button>
                        </>
                      )}

                      {isServing && (
                        <>
                          <button
                            disabled={busy}
                            onClick={() => updateStatus(appt.id, 'COMPLETED', `Completed Token #${appt.tokenNumber}`)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Complete</span>
                          </button>
                          <button
                            disabled={busy}
                            onClick={() => updateStatus(appt.id, 'NO_SHOW', `Skipped Token #${appt.tokenNumber}`)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-bold hover:bg-amber-100 disabled:opacity-50"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                            <span>Skip</span>
                          </button>
                        </>
                      )}

                      {!isCompleted && (
                        <button
                          type="button"
                          disabled={busy || cancelledIds.has(appt.id) || cancelTarget?.id === appt.id}
                          onClick={() => handleCancelAppointment(appt)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{busy ? 'Cancelling...' : 'Cancel'}</span>
                        </button>
                      )}

                      {(isSkipped || isCompleted) && (
                        <button
                          disabled={busy}
                          onClick={() => updateStatus(appt.id, 'IN_CONSULTATION', `Recalled Token #${appt.tokenNumber}`)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold hover:bg-slate-100 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Recall / Prev</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <CancelAppointmentModal
          appointment={
            cancelTarget
              ? {
                  id: cancelTarget.id,
                  tokenNumber: cancelTarget.tokenNumber,
                  doctorName: activeDoctor?.name ? `Dr. ${activeDoctor.name}` : 'Clinic Doctor',
                  patientName: cancelTarget.patient?.fullName || cancelTarget.patientName || 'Patient',
                  patientPhone: cancelTarget.patient?.phone || cancelTarget.patientPhone || '',
                  clinicName: clinic?.name || '',
                  date: selectedDate,
                }
              : null
          }
          isOpen={Boolean(cancelTarget)}
          isSubmitting={Boolean(cancelTarget && actionLoadingId === cancelTarget.id)}
          title="Cancel Queue Token?"
          subtitle="Remaining tokens in this queue will automatically re-number."
          reasons={QUEUE_CANCEL_REASONS}
          keepLabel="Keep Token"
          confirmLabel="Confirm Cancel"
          onClose={() => !actionLoadingId && setCancelTarget(null)}
          onConfirm={handleConfirmCancelAppointment}
        />
      </div>
    );
  }

  // =========================================================================
  // VIEW A: DATE PICKER + ALL DOCTORS SUMMARY CARDS
  // =========================================================================
  const totalBookedAll = Object.values(appointmentsByDoctor).reduce((sum, list) => sum + list.length, 0);

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Header with Date Picker */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-5 h-5 text-emerald-700" />
            <span>Live Token Queue — {clinic.name}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Select a date to see total bookings per doctor, then click <strong>Manage Queue</strong> to control tokens.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
            <Calendar className="w-4 h-4 text-emerald-700" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-xs font-bold text-emerald-950 focus:outline-none"
            />
          </div>

          <button
            onClick={() => fetchQueuesForDate(doctors, selectedDate, true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
            <Radio className="w-3 h-3 animate-pulse" />
            Total: {totalBookedAll}
          </span>
        </div>
      </div>

      {/* Doctor Cards Grid */}
      {doctors.length === 0 ? (
        <div className="bg-white p-12 rounded-3xl border border-slate-200 text-center text-slate-500 text-xs">
          No active doctors found for this clinic. Please add or assign doctors first.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {doctors.map((doc) => {
            const list = appointmentsByDoctor[doc.pharmacyDoctorId] || [];
            const serving = list.find((a) => a.status === 'IN_CONSULTATION');
            const waiting = list.filter((a) => a.status === 'BOOKED' || a.status === 'CHECKED_IN').length;
            const completed = list.filter((a) => a.status === 'COMPLETED').length;

            return (
              <div
                key={doc.pharmacyDoctorId}
                className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs hover:border-emerald-300 transition-all flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-bold text-sm text-slate-900">Dr. {doc.name}</h2>
                      <p className="text-xs text-slate-500">{doc.specialty}</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 text-xs font-black">
                    {list.length} Booked
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                    <span className="text-[10px] font-bold text-emerald-700 uppercase block">Serving</span>
                    <span className="text-sm font-black text-emerald-950">
                      {serving ? `#${serving.tokenNumber}` : '—'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-100">
                    <span className="text-[10px] font-bold text-amber-700 uppercase block">Waiting</span>
                    <span className="text-sm font-black text-amber-950">{waiting}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">Done</span>
                    <span className="text-sm font-black text-slate-800">{completed}</span>
                  </div>
                </div>

                <button
                  onClick={() => setActiveDoctorId(doc.pharmacyDoctorId)}
                  className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Ticket className="w-4 h-4" />
                  <span>Manage Queue</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ReceptionistQueuePage;
