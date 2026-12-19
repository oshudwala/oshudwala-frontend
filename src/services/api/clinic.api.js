import apiClient from './client';
import { doctorApi } from './doctor.api';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const formatMinutes = (mins) => {
  if (typeof mins !== 'number') return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
};

const normalizeSchedules = (schedules = []) => {
  if (!Array.isArray(schedules)) return [];
  return schedules.map((s) => {
    const rawCap = Number(s.slotCapacity || 0);
    const dur = Number(s.slotDurationMinutes || 0);
    const resolvedCap = rawCap <= 0 || (rawCap === 1 && dur >= 60) ? 25 : rawCap;
    return {
      id: s.id,
      dayOfWeek: s.dayOfWeek,
      dayName: DAY_NAMES[s.dayOfWeek] || 'Daily',
      startMinute: s.startMinute,
      endMinute: s.endMinute,
      startTime: formatMinutes(s.startMinute),
      endTime: formatMinutes(s.endMinute),
      slotDurationMinutes: s.slotDurationMinutes,
      slotCapacity: resolvedCap,
    };
  });
};

let __myPharmacyCache = null;
let __myPharmacyAt = 0;
let __myPharmacyPromise = null;

const resolveMyPharmacy = async (forceRefresh = false) => {
  const now = Date.now();
  if (!forceRefresh && __myPharmacyCache && now - __myPharmacyAt < 30000) {
    return __myPharmacyCache;
  }
  if (!forceRefresh && __myPharmacyPromise) {
    return __myPharmacyPromise;
  }
  __myPharmacyPromise = (async () => {
    const res = await apiClient.get('/pharmacies/my');
    const list = Array.isArray(res?.data?.data)
      ? res.data.data
      : Array.isArray(res?.data)
      ? res.data
      : Array.isArray(res)
      ? res
      : [];
    const entry = list[0] || null;
    const pharmacy = entry?.pharmacy || entry || null;
    __myPharmacyCache = { pharmacy, staffEntry: entry };
    __myPharmacyAt = Date.now();
    return __myPharmacyCache;
  })().finally(() => {
    __myPharmacyPromise = null;
  });
  return __myPharmacyPromise;
};


const __clinicCache = {
  doctors: null,
  doctorsAt: 0,
  doctorsPromise: null,
};
const CACHE_TTL_MS = 10000;
export const clearClinicCache = () => {
  __clinicCache.doctors = null;
  __clinicCache.doctorsAt = 0;
  __clinicCache.doctorsPromise = null;
};

export const clinicApi = {
  /**
   * 1. Get authenticated clinic/pharmacy profile from real DB
   */
  async getClinicProfile(currentUser = null) {
    const { pharmacy, staffEntry } = await resolveMyPharmacy();
    if (!pharmacy?.id) {
      return {
        id: null,
        name: currentUser?.clinicName || currentUser?.fullName || 'My Clinic',
        city: '',
        phone: currentUser?.phone || '',
        email: currentUser?.email || '',
        assignedPharmacyDoctorId: null,
      };
    }
    return {
      id: pharmacy.id,
      name: pharmacy.name,
      city: pharmacy.city || '',
      state: pharmacy.state || '',
      address: [pharmacy.line1, pharmacy.line2, pharmacy.city].filter(Boolean).join(', '),
      phone: pharmacy.phone || '',
      email: pharmacy.email || '',
      assignedPharmacyDoctorId: staffEntry?.licenseNo || null,
    };
  },

  /**
   * 2. Get all registered doctors for this clinic from real DB (with live schedules)
   */
  async getClinicDoctors(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && __clinicCache.doctors && now - __clinicCache.doctorsAt < CACHE_TTL_MS) {
      return __clinicCache.doctors;
    }
    if (!forceRefresh && __clinicCache.doctorsPromise) {
      return __clinicCache.doctorsPromise;
    }
    __clinicCache.doctorsPromise = (async () => {
    const { pharmacy, staffEntry } = await resolveMyPharmacy();
    if (!pharmacy?.id) return [];

    const detailRes = await apiClient.get(`/pharmacies/${pharmacy.id}`);
    const phDetail = detailRes?.data?.data || detailRes?.data || detailRes || pharmacy;
    const rawPds = Array.isArray(phDetail?.doctors) ? phDetail.doctors : [];

    const doctors = await Promise.all(
      rawPds
        .filter((pd) => pd.isActive !== false)
        .map(async (pd) => {
          let schedules = [];
          if (Array.isArray(pd.schedules) && pd.schedules.length > 0) {
            schedules = normalizeSchedules(pd.schedules);
          } else {
            try {
              const schRes = await apiClient.get(`/schedules/pharmacy-doctor/${pd.id}`);
              const schData = schRes?.data?.data ?? schRes?.data ?? schRes;
              const rawSch = Array.isArray(schData) ? schData : (schData?.schedules || schData?.items || []);
              schedules = normalizeSchedules(rawSch);
            } catch {
              schedules = [];
            }
          }

          const doc = pd.doctor || {};
          const specNamesList = Array.isArray(doc.specializations)
            ? doc.specializations.map((s) => s.specialization?.name || s.name).filter(Boolean)
            : [];
          const specDisplay =
            specNamesList.length > 0
              ? specNamesList.join(', ')
              : (doc.specialization || 'General Physician');
          const feeRupees = pd.consultationFeePaise
            ? Math.round(pd.consultationFeePaise / 100)
            : pd.consultationFee || 0;

          return {
            id: pd.id, // pharmacyDoctorId (used for queue, schedules, appointments)
            pharmacyDoctorId: pd.id,
            doctorId: doc.id || pd.doctorId,
            pharmacyId: pharmacy.id,
            name: doc.fullName || pd.fullName || 'Doctor',
            fullName: doc.fullName || pd.fullName || 'Doctor',
            specialty: specDisplay,
            specialization: specDisplay,
            specializations: doc.specializations || specDisplay.split(',').map((s) => ({ specialization: { name: s.trim() } })),
            qualification: doc.qualifications || doc.degree || '',
            qualifications: doc.qualifications || doc.degree || '',
            registrationNumber: doc.registrationNumber || '',
            experienceYears: doc.experienceYears ?? null,
            phone: doc.phone || '',
            email: doc.email || '',
            fee: feeRupees > 0 ? `₹${feeRupees}` : '',
            consultationFee: feeRupees,
            isActive: pd.isActive !== false,
            status: pd.isActive === false ? 'INACTIVE' : 'AVAILABLE',
            schedules,
            hasSchedule: schedules.length > 0,
            scheduleSummary:
              schedules.length > 0
                ? schedules.map((s) => `${s.dayName} ${s.startTime}-${s.endTime}`).join(', ')
                : 'No schedule set',
          };
        })
    );

    // If logged in as RECEPTIONIST with a specific assigned doctor, restrict to that doctor
    if (staffEntry?.staffRole === 'RECEPTIONIST' && staffEntry?.licenseNo) {
      return doctors.filter((d) => d.pharmacyDoctorId === staffEntry.licenseNo);
    }

    __clinicCache.doctors = doctors;
      __clinicCache.doctorsAt = Date.now();
      return doctors;
    })().finally(() => { __clinicCache.doctorsPromise = null; });
    return __clinicCache.doctorsPromise;
  },

  /**
   * 3. Get platform-wide registered doctors not yet assigned to this clinic
   */
  async getAvailablePlatformDoctors() {
    const [allRes, currentClinicDoctors] = await Promise.all([
      apiClient.get('/doctors'),
      this.getClinicDoctors(),
    ]);
    const raw = allRes?.data?.data || allRes?.data || allRes;
    const allDocs = Array.isArray(raw) ? raw : raw?.doctors || raw?.items || [];
    const existingDoctorIds = new Set(currentClinicDoctors.map((d) => d.doctorId));

    return allDocs
      .filter((d) => !existingDoctorIds.has(d.id))
      .map((d) => {
        const specNames = Array.isArray(d.specializations)
          ? d.specializations.map((s) => s.specialization?.name || s.name).filter(Boolean).join(', ')
          : '';
        const specDisplay = specNames || d.specialization || 'General Physician';
        return {
          id: d.id,
          doctorId: d.id,
          name: d.fullName || d.name || 'Doctor',
          fullName: d.fullName || d.name || 'Doctor',
          specialty: specDisplay,
          specialization: specDisplay,
          specializations: d.specializations || [],
          qualification: d.qualifications || d.degree || '',
          phone: d.phone || '',
          email: d.email || '',
        };
      });
  },

  /**
   * 4. Add/Onboard or Assign a doctor to this clinic in real DB
   */
  async addDoctorToClinic(_clinicId, doctorData) {
    const { pharmacy } = await resolveMyPharmacy();
    if (!pharmacy?.id) throw new Error('No active clinic found for your account.');

    const feePaise = Math.round(Number(doctorData.consultationFee || doctorData.fee || 500) * 100);

    let result;
    if (doctorData.doctorId || doctorData.existingDoctorId) {
      const res = await apiClient.post('/doctors/assign', {
        pharmacyId: pharmacy.id,
        doctorId: doctorData.doctorId || doctorData.existingDoctorId,
        consultationFeePaise: feePaise,
      });
      result = res?.data?.data || res?.data || res;
    } else {
      const requestedSpecs = Array.isArray(doctorData.specializations)
        ? doctorData.specializations.map((s) => String(s).trim()).filter(Boolean)
        : String(doctorData.specialization || doctorData.specialty || 'General Physician')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

      const res = await apiClient.post('/doctors/onboard', {
        pharmacyId: pharmacy.id,
        fullName: String(doctorData.fullName || doctorData.name || '').trim(),
        specializations: requestedSpecs.length > 0 ? requestedSpecs : ['General Physician'],
        specialization: requestedSpecs.join(', ') || 'General Physician',
        specializationIds: Array.isArray(doctorData.specializationIds) && doctorData.specializationIds.length > 0
          ? doctorData.specializationIds
          : undefined,
        qualifications: doctorData.qualifications || doctorData.qualification || 'MBBS',
        registrationNumber: doctorData.registrationNumber || undefined,
        experienceYears: doctorData.experienceYears !== undefined && doctorData.experienceYears !== null && doctorData.experienceYears !== '' ? Number(doctorData.experienceYears) : undefined,
        phone: String(doctorData.phone || '').trim() || undefined,
        email: doctorData.email ? String(doctorData.email).trim() : undefined,
        consultationFeePaise: feePaise,
      });
      result = res?.data?.data || res?.data || res;
    }

    const updated = await this.getClinicDoctors(true);
    window.dispatchEvent(new CustomEvent('oshud_clinic_doctors_updated', { detail: updated }));
    return result;
  },

  /**
   * 5. Deactivate / Remove a doctor from this clinic in real DB
   */
  async removeDoctorFromClinic(_clinicId, pharmacyDoctorId) {
    await apiClient.patch(`/doctors/assign/${pharmacyDoctorId}/status`, {
      isActive: false,
    });
    const updated = await this.getClinicDoctors(true);
    window.dispatchEvent(new CustomEvent('oshud_clinic_doctors_updated', { detail: updated }));
    return updated;
  },

  /**
   * 6. Update doctor status, profile/specializations, fee, or schedule in real DB
   */
  async updateClinicDoctor(_clinicId, pharmacyDoctorId, updates = {}) {
    if (typeof updates.isActive === 'boolean' || updates.status) {
      const isActive =
        typeof updates.isActive === 'boolean'
          ? updates.isActive
          : updates.status !== 'INACTIVE' && updates.status !== 'OFF_DUTY';
      await apiClient.patch(`/doctors/assign/${pharmacyDoctorId}/status`, { isActive });
    }

    if (updates.doctorId && (updates.fullName || updates.specializations || updates.specializationIds || updates.specialization)) {
      let resolvedSpecIds = Array.isArray(updates.specializationIds) ? [...updates.specializationIds] : [];
      const specNames = Array.isArray(updates.specializations)
        ? updates.specializations.map((s) => String(s).trim()).filter(Boolean)
        : typeof updates.specialization === 'string'
        ? updates.specialization.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

      if (specNames.length > 0 && resolvedSpecIds.length === 0) {
        try {
          const specRes = await apiClient.get('/specializations');
          const rawSpecs = specRes.data?.data || specRes.data || [];
          const existingSpecs = Array.isArray(rawSpecs) ? [...rawSpecs] : [];
          for (const rawName of specNames) {
            const match = existingSpecs.find((s) => s.name?.trim().toLowerCase() === rawName.toLowerCase());
            if (match?.id) {
              if (!resolvedSpecIds.includes(match.id)) resolvedSpecIds.push(match.id);
            } else {
              try {
                const createRes = await apiClient.post('/specializations', { name: rawName });
                const created = createRes.data?.data || createRes.data;
                if (created?.id) {
                  existingSpecs.push(created);
                  if (!resolvedSpecIds.includes(created.id)) resolvedSpecIds.push(created.id);
                }
              } catch {}
            }
          }
        } catch {}
      }

      await apiClient.put(`/doctors/${updates.doctorId}`, {
        fullName: updates.fullName,
        phone: updates.phone ? String(updates.phone).replace(/[^0-9]/g, '') : undefined,
        email: updates.email || undefined,
        qualifications: updates.qualifications,
        registrationNumber: updates.registrationNumber !== undefined ? (updates.registrationNumber?.trim() || null) : undefined,
        experienceYears: updates.experienceYears !== undefined ? (updates.experienceYears !== null && updates.experienceYears !== '' ? Number(updates.experienceYears) : null) : undefined,
        specializationIds: resolvedSpecIds.length > 0 ? resolvedSpecIds : undefined,
      });
    }

    if (updates.doctorId && (updates.fee !== undefined || updates.consultationFee !== undefined)) {
      const { pharmacy } = await resolveMyPharmacy();
      if (pharmacy?.id) {
        await apiClient.post('/doctors/assign', {
          pharmacyId: pharmacy.id,
          doctorId: updates.doctorId,
          consultationFeePaise: Math.round(Number(updates.consultationFee ?? updates.fee ?? 500) * 100),
        });
      }
    }

    if (updates.schedule && typeof updates.schedule === 'object') {
      await apiClient.post('/schedules', {
        pharmacyDoctorId,
        slotCapacity: Number(updates.schedule.slotCapacity ?? updates.schedule.maxCapacity ?? 25) || 25,
        ...updates.schedule,
      });
    }

    const updated = await this.getClinicDoctors(true);
    window.dispatchEvent(new CustomEvent('oshud_clinic_doctors_updated', { detail: updated }));
    return updated;
  },

  /**
   * 7. Fetch all real appointments for this clinic's doctors for today
   */

  async getAllAppointments(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== "ALL")
    );
    const res = await apiClient.get("/appointments", { params: cleanParams });
    const data = res?.data?.data || res?.data || res;
    return {
      items: Array.isArray(data?.items) ? data.items : [],
      pagination: data?.pagination || { page: 1, limit: 25, total: 0, totalPages: 0 },
    };
  },

  async exportAppointmentsCsv(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== "ALL")
    );
    const res = await apiClient.get("/appointments/export", {
      params: cleanParams,
      responseType: "blob",
    });
    const blob = new Blob([res.data], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const suffix = cleanParams.date || (cleanParams.dateFrom ? `${cleanParams.dateFrom}_to_${cleanParams.dateTo || "now"}` : "all");
    a.download = `appointments-${suffix}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async getClinicAppointments(_clinicId, dateStr = new Date().toISOString().slice(0, 10)) {
    const doctors = await this.getClinicDoctors();
    if (doctors.length === 0) return [];

    const allLists = await Promise.all(
      doctors.map(async (doc) => {
        try {
          const appts = await doctorApi.getPharmacyDoctorAppointments(doc.pharmacyDoctorId, dateStr);
          return (Array.isArray(appts) ? appts : []).map((a) => ({
            ...a,
            doctorId: doc.doctorId,
            pharmacyDoctorId: doc.pharmacyDoctorId,
            doctorName: doc.name,
            doctorSpecialty: doc.specialty,
            patientName: a.patient?.fullName || a.patientName || 'Patient',
            patientPhone: a.patient?.phone || a.patientPhone || '',
            slotObj: a.slot && typeof a.slot === 'object' ? a.slot : null,
            slot:
              a.slot && typeof a.slot === 'object'
                ? `${formatMinutes(a.slot.startMinute)} - ${formatMinutes(a.slot.endMinute)}`
                : a.slot || 'Live Serial Queue',
            date: a.appointmentDate ? String(a.appointmentDate).slice(0, 10) : dateStr,
          }));
        } catch {
          return [];
        }
      })
    );

    return allLists
      .flat()
      .sort((a, b) => (a.tokenNumber || 0) - (b.tokenNumber || 0));
  },

  /**
   * 8. Create a real appointment in DB using live serial queue slot
   */
  async createAppointment(_clinicId, appointmentData) {
    const pdId = appointmentData.pharmacyDoctorId || appointmentData.doctorId;
    const dateStr = appointmentData.date || appointmentData.slotDate || new Date().toISOString().slice(0, 10);

    let slotId = appointmentData.slotId;
    if (!slotId && pdId) {
      const slots = await doctorApi.getDoctorSlots(pdId, { date: dateStr });
      const slotList = Array.isArray(slots) ? slots : slots?.slots || [];
      const openSlot = slotList.find(
        (s) => s.status === 'OPEN' && (s.availableCapacity > 0 || s.capacity > (s.bookedCount || 0))
      );
      slotId = openSlot?.id;
    }

    if (!slotId) {
      throw new Error('No open queue slot available for this doctor on the selected date.');
    }

    return await doctorApi.bookAppointment({
      pharmacyDoctorId: pdId,
      slotId,
      reason: appointmentData.reason || appointmentData.symptoms || 'Walk-in Consultation',
    });
  },

  /**
   * 9. Check-in an appointment in real DB
   */
  async checkInAppointment(_clinicId, appointmentId) {
    return await doctorApi.updateAppointmentStatus(appointmentId, 'CHECKED_IN');
  },

  /**
   * 10. Fetch real prescriptions for this clinic
   */
  async getClinicPrescriptions() {
    const res = await apiClient.get('/prescriptions');
    const data = res?.data?.data || res?.data || res;
    return Array.isArray(data) ? data : data?.prescriptions || data?.items || [];
  },

  /**
   * 11. Assign a prescription to a real database doctorId
   */
  async assignPrescriptionToDoctor(prescriptionId, { doctorId, doctorName, pharmacyDoctorId, note }) {
    const res = await apiClient.patch(`/prescriptions/${prescriptionId}/assign-doctor`, {
      doctorId,
      doctorName,
      pharmacyDoctorId,
      note,
    });
    return res?.data?.data || res?.data || res;
  },
};

export default clinicApi;
