import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Search,
  Download,
  RefreshCw,
  Loader2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { clinicApi } from '../../services/api/clinic.api';
import apiClient from '../../services/api/client';
import CancelAppointmentModal from '../../components/appointments/CancelAppointmentModal';

const CLINIC_CANCEL_REASONS = [
  'Patient requested cancellation',
  'Doctor unavailable / schedule changed',
  'Duplicate or incorrect booking',
  'Patient did not arrive',
];

const STATUS_BADGE = {
  BOOKED: 'bg-blue-50 text-blue-700 border-blue-200',
  CHECKED_IN: 'bg-amber-50 text-amber-700 border-amber-200',
  IN_CONSULTATION: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-slate-100 text-slate-700 border-slate-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  NO_SHOW: 'bg-orange-50 text-orange-700 border-orange-200',
};

export const ReceptionistAppointmentsPage = () => {
  const { addToast } = useToast();

  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [cancelledIds, setCancelledIds] = useState(() => new Set());
  const [cancelTarget, setCancelTarget] = useState(null);
  const [error, setError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [date, setDate] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [pharmacyDoctorId, setPharmacyDoctorId] = useState('');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);

  useEffect(() => {
    clinicApi
      .getClinicDoctors()
      .then((docs) => setDoctors(Array.isArray(docs) ? docs : []))
      .catch(() => setDoctors([]));
  }, []);

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await clinicApi.getAllAppointments({
        page,
        limit: 20,
        search: search.trim() || undefined,
        date: date || undefined,
        dateFrom: !date && dateFrom ? dateFrom : undefined,
        dateTo: !date && dateTo ? dateTo : undefined,
        pharmacyDoctorId: pharmacyDoctorId || undefined,
        status: status !== 'ALL' ? status : undefined,
      });
      setAppointments(res.items || []);
      setPagination(res.pagination || { page: 1, limit: 20, total: 0, totalPages: 0 });
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load appointments.');
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  }, [page, search, date, dateFrom, dateTo, pharmacyDoctorId, status]);

  useEffect(() => {
    const t = setTimeout(fetchAppointments, 200);
    return () => clearTimeout(t);
  }, [fetchAppointments]);

  const handleExport = async (mode = 'filtered') => {
    setExporting(true);
    try {
      const params =
        mode === 'all'
          ? {}
          : {
              search: search.trim() || undefined,
              date: date || undefined,
              dateFrom: !date && dateFrom ? dateFrom : undefined,
              dateTo: !date && dateTo ? dateTo : undefined,
              pharmacyDoctorId: pharmacyDoctorId || undefined,
              status: status !== 'ALL' ? status : undefined,
            };
      await clinicApi.exportAppointmentsCsv(params);
      addToast('Appointments CSV downloaded from database.', 'success');
    } catch {
      addToast('Failed to export appointments CSV.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleStatusUpdate = async (id, nextStatus) => {
    if (actionLoadingId === id) return;
    setActionLoadingId(id);
    try {
      await apiClient.patch(`/appointments/${id}/status`, { status: nextStatus });
      addToast(`Appointment marked ${nextStatus}`, 'success');
      fetchAppointments();
    } catch (err) {
      addToast(err?.response?.data?.message || 'Status update failed', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmCancel = async (appointment, cancelReason) => {
    if (!appointment?.id || actionLoadingId === appointment.id || cancelledIds.has(appointment.id)) {
      return;
    }
    const id = appointment.id;
    setActionLoadingId(id);
    setCancelledIds((prev) => new Set(prev).add(id));
    try {
      await apiClient.patch(`/appointments/${id}/cancel`, {
        cancelReason: cancelReason || 'Cancelled by clinic desk',
      });
      setAppointments((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status: 'CANCELLED' } : item))
      );
      addToast(`Appointment #${appointment.tokenNumber ?? ''} cancelled & queue re-numbered`, 'success');
      setCancelTarget(null);
      fetchAppointments();
    } catch (err) {
      setCancelledIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      addToast(err?.response?.data?.message || 'Cancellation failed', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setDate('');
    setDateFrom('');
    setDateTo('');
    setPharmacyDoctorId('');
    setStatus('ALL');
    setPage(1);
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-emerald-700" />
            <span>All Clinic Appointments</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Live database records • {pagination.total} total matching appointment(s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchAppointments}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('filtered')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>Export Filtered CSV</span>
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('all')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export All CSV</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search patient name, phone, or token #"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
        </div>

        <div>
          <input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setDateFrom('');
              setDateTo('');
              setPage(1);
            }}
            title="Exact Date"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
        </div>

        <div>
          <select
            value={pharmacyDoctorId}
            onChange={(e) => {
              setPharmacyDoctorId(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="">All Doctors</option>
            {doctors.map((d) => (
              <option key={d.pharmacyDoctorId} value={d.pharmacyDoctorId}>
                Dr. {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="BOOKED">Booked</option>
            <option value="CHECKED_IN">Checked In</option>
            <option value="IN_CONSULTATION">In Consultation</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="NO_SHOW">No Show</option>
          </select>
        </div>

        <button
          type="button"
          onClick={resetFilters}
          className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600"
        >
          Clear Filters
        </button>

        {/* Date Range Row */}
        <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
          <span className="font-bold">Date Range:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDate('');
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
          />
          <span>to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDate('');
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {error && (
          <div className="p-4 bg-rose-50 text-rose-700 text-xs font-semibold flex items-center gap-2 border-b border-rose-200">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                <th className="py-3 px-4">Token</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Doctor</th>
                <th className="py-3 px-4">Clinic</th>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    Loading live appointments...
                  </td>
                </tr>
              ) : appointments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No appointments found for the selected filters.
                  </td>
                </tr>
              ) : (
                appointments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-black text-emerald-700">#{a.tokenNumber ?? '-'}</td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900">{a.patientName}</p>
                      <p className="text-[11px] text-slate-500">{a.patientPhone || 'N/A'}</p>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800">Dr. {a.doctorName}</td>
                    <td className="py-3 px-4 text-slate-600">{a.clinicName}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-800">{a.appointmentDate}</p>
                      <p className="text-[11px] text-slate-500">{a.appointmentTime}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          STATUS_BADGE[a.status] || 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {a.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5">
                      {['BOOKED', 'CHECKED_IN'].includes(a.status) && (
                        <button
                          type="button"
                          disabled={actionLoadingId === a.id || cancelledIds.has(a.id) || cancelTarget?.id === a.id}
                          onClick={() => setCancelTarget(a)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {actionLoadingId === a.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          <span>{actionLoadingId === a.id ? 'Cancelling...' : 'Cancel'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong> ({pagination.total}{' '}
              records)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <CancelAppointmentModal
        appointment={
          cancelTarget
            ? {
                ...cancelTarget,
                doctorName: cancelTarget.doctorName ? `Dr. ${cancelTarget.doctorName}` : 'Clinic Doctor',
              }
            : null
        }
        isOpen={Boolean(cancelTarget)}
        isSubmitting={Boolean(cancelTarget && actionLoadingId === cancelTarget.id)}
        title="Cancel Clinic Appointment?"
        subtitle="Cancelling this booking notifies the patient and auto-updates remaining queue tokens."
        reasons={CLINIC_CANCEL_REASONS}
        keepLabel="Keep Appointment"
        confirmLabel="Confirm Cancel"
        onClose={() => !actionLoadingId && setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />
    </div>
  );
};

export default ReceptionistAppointmentsPage;
