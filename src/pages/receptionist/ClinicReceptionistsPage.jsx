import React, { useState, useEffect, useCallback } from 'react';
import {
  UserPlus,
  KeyRound,
  Trash2,
  Stethoscope,
  Users,
  Loader2,
  CheckCircle2,
  X,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import apiClient from '../../services/api/client';

const unwrap = (res) => (res && typeof res === "object" && "data" in res ? (res.data && typeof res.data === "object" && "data" in res.data ? res.data.data : res.data) : res);

export const ClinicReceptionistsPage = () => {
  const { addToast } = useToast();

  const [pharmacy, setPharmacy] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [receptionists, setReceptionists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Create form
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
    pharmacyDoctorId: '',
  });

  // Password modal
  const [pwTarget, setPwTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const myRes = await apiClient.get('/pharmacies/my');
      const rawMy = unwrap(myRes);
      const list = Array.isArray(rawMy) ? rawMy : (rawMy?.pharmacies || (rawMy ? [rawMy] : []));
      const ph = list[0]?.pharmacy || list[0] || null;
      if (!ph?.id) {
        setPharmacy(null);
        setLoading(false);
        return;
      }
      setPharmacy(ph);

      // Fetch doctors linked to this pharmacy + receptionists
      const [detailRes, recRes] = await Promise.all([
        apiClient.get(`/pharmacies/${ph.id}`).catch(() => null),
        apiClient.get(`/pharmacies/${ph.id}/receptionists`).catch(() => []),
      ]);

      const phDetail = unwrap(detailRes) || ph;
      const docList = (phDetail?.doctors || []).map((pd) => ({
        pharmacyDoctorId: pd.id,
        name: pd.doctor?.fullName || pd.fullName || 'Doctor',
        specialization: pd.doctor?.specialization || '',
      }));
      setDoctors(docList);

      const rawRec = unwrap(recRes);
      const recList = Array.isArray(rawRec) ? rawRec : (rawRec?.receptionists || rawRec?.staff || []);
      setReceptionists(recList);
    } catch (err) {
      console.error('Failed to load receptionists:', err);
      addToast('Failed to load clinic receptionists', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!pharmacy?.id) {
      addToast("Clinic profile not loaded. Please refresh and try again.", "error");
      return;
    }
    if (!form.fullName.trim() || form.phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').length !== 10 || form.password.length < 8) {
      addToast('Name, 10-digit phone, and password (min 8 chars) are required.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const createdRes = await apiClient.post(`/pharmacies/${pharmacy.id}/receptionists`, {
        fullName: form.fullName.trim(),
        phone: form.phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''),
        email: form.email.trim() || undefined,
        password: form.password,
      });
      const created = unwrap(createdRes);
      const staffId = created?.staff?.id || created?.id;

      if (form.pharmacyDoctorId && staffId) {
        await apiClient.patch(`/pharmacies/${pharmacy.id}/receptionists/${staffId}/assign-doctor`, {
          pharmacyDoctorId: form.pharmacyDoctorId,
        });
      }

      addToast('Receptionist created successfully!', 'success');
      setForm({ fullName: '', phone: '', email: '', password: '', pharmacyDoctorId: '' });
      setShowCreate(false);
      loadData();
    } catch (err) {
      addToast((Array.isArray(err?.response?.data?.errors) && err.response.data.errors.length ? err.response.data.errors.map((x) => x.message).join(', ') : '') || err?.response?.data?.message || err?.message || 'Failed to create receptionist', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignDoctor = async (staffId, pharmacyDoctorId) => {
    if (!pharmacy?.id) return;
    try {
      await apiClient.patch(`/pharmacies/${pharmacy.id}/receptionists/${staffId}/assign-doctor`, {
        pharmacyDoctorId: pharmacyDoctorId || null,
      });
      addToast('Assigned doctor updated!', 'success');
      loadData();
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to assign doctor', 'error');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!pharmacy?.id || !pwTarget) return;
    if (newPassword.trim().length < 6) {
      addToast('Password must be at least 6 characters', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.patch(`/pharmacies/${pharmacy.id}/receptionists/${pwTarget.id}/password`, {
        password: newPassword.trim(),
      });
      addToast('Password updated successfully!', 'success');
      setPwTarget(null);
      setNewPassword('');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to update password', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (rec) => {
    if (!pharmacy?.id) return;
    const name = rec.user?.fullName || 'this receptionist';
    if (!window.confirm(`Delete ${name}? They will no longer be able to log in.`)) return;
    try {
      await apiClient.delete(`/pharmacies/${pharmacy.id}/receptionists/${rec.id}`);
      addToast('Receptionist deleted', 'success');
      loadData();
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to delete receptionist', 'error');
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center gap-2 text-forest-700 font-semibold">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Loading receptionists...</span>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-700" />
            <span>Manage Receptionists</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Create receptionists, assign them to a specific doctor, change passwords, or remove access.
          </p>
        </div>
        <button
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-colors"
        >
          <UserPlus className="w-4 h-4" />
          <span>{showCreate ? 'Close Form' : 'Add Receptionist'}</span>
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="bg-white p-6 rounded-3xl border border-emerald-200 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-800">New Receptionist Account</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="e.g. Rahul Das"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Phone (Login ID) *</label>
              <input
                type="tel"
                required
                maxLength={10}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="10-digit mobile"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Email (Optional)</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="rahul@clinic.com"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Min 6 characters"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Assign to Doctor</label>
              <select
                value={form.pharmacyDoctorId}
                onChange={(e) => setForm({ ...form, pharmacyDoctorId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">All Clinic Doctors (Unrestricted)</option>
                {doctors.map((d) => (
                  <option key={d.pharmacyDoctorId} value={d.pharmacyDoctorId}>
                    Dr. {d.name} {d.specialization ? `(${d.specialization})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create Receptionist'}
            </button>
          </div>
        </form>
      )}

      {/* Receptionist List */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
        {receptionists.length === 0 ? (
          <div className="p-10 text-center text-slate-500 text-xs">
            No receptionists added yet. Click <strong>Add Receptionist</strong> above to create one.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {receptionists.map((rec) => {
              const assignedId = rec.licenseNo || '';
              return (
                <div key={rec.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-bold text-sm text-slate-900">{rec.user?.fullName || 'Receptionist'}</p>
                    <p className="text-xs text-slate-500">
                      {rec.user?.phone} {rec.user?.email ? `• ${rec.user.email}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex items-center gap-1.5">
                      <Stethoscope className="w-3.5 h-3.5 text-emerald-700" />
                      <select
                        value={assignedId}
                        onChange={(e) => handleAssignDoctor(rec.id, e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50 font-medium"
                      >
                        <option value="">All Doctors</option>
                        {doctors.map((d) => (
                          <option key={d.pharmacyDoctorId} value={d.pharmacyDoctorId}>
                            Dr. {d.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      onClick={() => {
                        setPwTarget(rec);
                        setNewPassword('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Password</span>
                    </button>

                    <button
                      onClick={() => handleDelete(rec)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Password Change Modal */}
      {pwTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleChangePassword} className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                Change Password — {pwTarget.user?.fullName}
              </h3>
              <button type="button" onClick={() => setPwTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password (min 6 chars)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPwTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Update</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ClinicReceptionistsPage;
