import apiClient from './client';
import accountRegistry from './accountRegistry';
import { clinicApi } from './clinic.api';

const PATIENT_RECORDS_KEY = 'oshud_patient_records';
const DOCTOR_STATUS_KEY_PREFIX = 'oshud_doctor_status_';
const DOCTOR_CLINICS_KEY_PREFIX = 'oshud_doctor_associated_clinics_';

// Initial realistic EHR Patient Records
const INITIAL_PATIENT_RECORDS = [];

// Initial Doctor Associated Clinics
const DEFAULT_ASSOCIATED_CLINICS = [
  {
    id: 'cln-apollo',
    name: 'Apollo Clinic, Salt Lake Kolkata',
    address: 'Block DC, Sector 1, Salt Lake City, Kolkata 700064',
    city: 'Kolkata',
    phone: '+91 33 4012 3456',
    chamber: 'Room 204 (2nd Floor)',
    phoneExt: 'Ext 204',
    deskStaff: 'Ananya Roy (Front Desk Receptionist)',
    consultationFee: 600,
    status: 'PRIMARY_CHAMBER',
    schedule: [
      { day: 'Monday', morning: '09:30 AM – 01:30 PM', evening: '05:00 PM – 08:30 PM', isOff: false },
      { day: 'Tuesday', morning: '09:30 AM – 01:30 PM', evening: '05:00 PM – 08:30 PM', isOff: false },
      { day: 'Wednesday', morning: '09:30 AM – 01:30 PM', evening: 'Chamber Closed', isOff: false },
      { day: 'Thursday', morning: '09:30 AM – 01:30 PM', evening: '05:00 PM – 08:30 PM', isOff: false },
      { day: 'Friday', morning: '09:30 AM – 01:30 PM', evening: '05:00 PM – 08:30 PM', isOff: false },
      { day: 'Saturday', morning: '10:00 AM – 02:00 PM', evening: 'Chamber Closed', isOff: false },
      { day: 'Sunday', morning: 'Weekly Off', evening: 'Weekly Off', isOff: true },
    ],
  },
  {
    id: 'cln-bm-birla',
    name: 'BM Birla Heart Research Polyclinic',
    address: '1/1 National Library Avenue, Alipore, Kolkata 700027',
    city: 'Kolkata',
    phone: '+91 33 2456 7890',
    chamber: 'OPD Block C, Chamber 12',
    phoneExt: 'Ext 112',
    deskStaff: 'Central Hospital OPD Desk',
    consultationFee: 900,
    status: 'SECONDARY_CHAMBER',
    schedule: [
      { day: 'Monday', morning: 'Chamber Closed', evening: 'Chamber Closed', isOff: true },
      { day: 'Tuesday', morning: 'Chamber Closed', evening: 'Chamber Closed', isOff: true },
      { day: 'Wednesday', morning: '02:30 PM – 06:30 PM', evening: 'Chamber Closed', isOff: false },
      { day: 'Thursday', morning: 'Chamber Closed', evening: 'Chamber Closed', isOff: true },
      { day: 'Friday', morning: 'Chamber Closed', evening: 'Chamber Closed', isOff: true },
      { day: 'Saturday', morning: '03:00 PM – 07:00 PM', evening: 'Chamber Closed', isOff: false },
      { day: 'Sunday', morning: 'Weekly Off', evening: 'Weekly Off', isOff: true },
    ],
  },
];

export const doctorApi = {
  // ================= DUTY STATUS (Persisted & Synced Across All Profiles) =================
  getDutyStatus(doctorId = 'default') {
    try {
      const specific = localStorage.getItem(`${DOCTOR_STATUS_KEY_PREFIX}${doctorId}`);
      if (specific) return specific;
      const global = localStorage.getItem('oshud_current_doctor_status');
      if (global) return global;
    } catch {}
    return 'AVAILABLE';
  },

  updateDutyStatus(newStatus, doctorId = 'default', doctorName = '') {
    const statusUpper = String(newStatus).toUpperCase();
    try {
      localStorage.setItem(`${DOCTOR_STATUS_KEY_PREFIX}${doctorId}`, statusUpper);
      localStorage.setItem('oshud_current_doctor_status', statusUpper);

      // 1. Update status in local account registry so other users/admins see it
      accountRegistry.updateEntityData('doctors', doctorId, { status: statusUpper });

      // 2. Broadcast cross-tab and cross-component custom event
      window.dispatchEvent(
        new CustomEvent('oshud_doctor_status_changed', {
          detail: { doctorId, status: statusUpper, doctorName },
        })
      );
    } catch (e) {
      console.warn('Failed to persist doctor duty status:', e);
    }

    // 3. Optional real backend sync
    apiClient.put('/doctors/status', { status: statusUpper }).catch(() => {});

    return statusUpper;
  },

  // ================= EHR PATIENT RECORDS =================
  getPatientRecords() {
    try {
      const raw = localStorage.getItem(PATIENT_RECORDS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Error reading patient records from storage:', e);
    }
    // Seed defaults if empty
    try {
      localStorage.setItem(PATIENT_RECORDS_KEY, JSON.stringify(INITIAL_PATIENT_RECORDS));
    } catch {}
    return INITIAL_PATIENT_RECORDS;
  },

  savePatientRecord(record) {
    const records = this.getPatientRecords();
    const cleanPhone = String(record.phone || record.patientPhone || '').replace(/[^0-9]/g, '');
    const cleanName = (record.name || record.patientName || 'Patient').trim();

    // Check if patient already exists by phone or ID
    const existingIndex = records.findIndex(
      (p) =>
        (p.id && (p.id === record.id || p.id === record.patientId)) ||
        (cleanPhone.length >= 10 && p.phone && p.phone.replace(/[^0-9]/g, '').slice(-10) === cleanPhone.slice(-10))
    );

    const nowFormatted = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const newVisitEntry = {
      id: `VST-${Date.now()}`,
      date: nowFormatted,
      doctorName: record.doctorName || 'Dr. Priya Sharma',
      clinicName: record.clinicName || 'Apollo Clinic, Salt Lake Kolkata',
      symptoms: record.symptoms || record.chiefComplaint || 'General Checkup',
      diagnosis: record.diagnosis || 'Clinical Consultation',
      vitals: {
        bp: record.vitals?.bp || record.bp || '120/80',
        pulse: record.vitals?.pulse || record.pulse || '74',
        temp: record.vitals?.temp || record.temp || '98.4',
        weight: record.vitals?.weight || record.weight || '68',
        spO2: record.vitals?.spO2 || record.spO2 || '99',
      },
      prescription: {
        medicines: record.prescription?.medicines || record.medicines || [],
        advice: record.prescription?.advice || record.advice || 'Follow-up as needed.',
      },
    };

    let savedPatientObj = null;

    if (existingIndex >= 0) {
      const existing = records[existingIndex];
      savedPatientObj = {
        ...existing,
        name: cleanName || existing.name,
        age: Number(record.age) || existing.age,
        gender: record.gender || existing.gender,
        bloodGroup: record.bloodGroup || existing.bloodGroup || 'O+',
        chronicConditions: record.chronicConditions || existing.chronicConditions || 'None',
        allergies: record.allergies || existing.allergies || 'None Known',
        visits: (existing.visits || 0) + 1,
        lastVisit: nowFormatted,
        latestVitals: newVisitEntry.vitals,
        history: [newVisitEntry, ...(existing.history || [])],
      };
      records[existingIndex] = savedPatientObj;
    } else {
      const generatedId = `PAT-${Math.floor(1000 + Math.random() * 9000)}`;
      savedPatientObj = {
        id: generatedId,
        name: cleanName,
        phone: record.phone || record.patientPhone || '',
        age: Number(record.age) || 30,
        gender: record.gender || 'Male',
        bloodGroup: record.bloodGroup || 'O+',
        chronicConditions: record.chronicConditions || 'None Reported',
        allergies: record.allergies || 'None Known',
        visits: 1,
        lastVisit: nowFormatted,
        latestVitals: newVisitEntry.vitals,
        history: [newVisitEntry],
      };
      records.unshift(savedPatientObj);
    }

    try {
      localStorage.setItem(PATIENT_RECORDS_KEY, JSON.stringify(records));
      window.dispatchEvent(
        new CustomEvent('oshud_patient_records_updated', { detail: savedPatientObj })
      );
    } catch (e) {
      console.warn('Failed to save patient EHR record:', e);
    }

    return savedPatientObj;
  },

  // ================= ASSOCIATED CLINICS & TIMETABLE SCHEDULE =================
  getAssociatedClinics(doctorId = 'default') {
    const key = `${DOCTOR_CLINICS_KEY_PREFIX}${doctorId}`;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Error reading associated clinics:', e);
    }

    // Default seeded associated clinics
    try {
      localStorage.setItem(key, JSON.stringify(DEFAULT_ASSOCIATED_CLINICS));
    } catch {}
    return DEFAULT_ASSOCIATED_CLINICS;
  },

  saveAssociatedClinics(doctorId = 'default', clinics) {
    const key = `${DOCTOR_CLINICS_KEY_PREFIX}${doctorId}`;
    try {
      localStorage.setItem(key, JSON.stringify(clinics));
      window.dispatchEvent(
        new CustomEvent('oshud_doctor_clinics_updated', { detail: clinics })
      );
    } catch (e) {
      console.warn('Failed to save associated clinics:', e);
    }
    return clinics;
  },

  addAssociatedClinic(doctorId = 'default', clinicData) {
    const current = this.getAssociatedClinics(doctorId);
    const newClinic = {
      id: clinicData.id || `cln-${Date.now()}`,
      name: clinicData.name,
      address: clinicData.address || clinicData.line1 || 'City Center, Kolkata',
      city: clinicData.city || 'Kolkata',
      phone: clinicData.phone || '+91 33 2200 1100',
      chamber: clinicData.chamber || 'Room 101',
      phoneExt: clinicData.phoneExt || 'Ext 101',
      deskStaff: clinicData.deskStaff || 'Reception Desk Coordinator',
      consultationFee: Number(clinicData.consultationFee || clinicData.fee) || 500,
      status: current.length === 0 ? 'PRIMARY_CHAMBER' : 'SECONDARY_CHAMBER',
      schedule: clinicData.schedule || [
        { day: 'Monday', morning: '09:30 AM – 01:30 PM', evening: '05:00 PM – 08:30 PM', isOff: false },
        { day: 'Tuesday', morning: '09:30 AM – 01:30 PM', evening: '05:00 PM – 08:30 PM', isOff: false },
        { day: 'Wednesday', morning: '09:30 AM – 01:30 PM', evening: '05:00 PM – 08:30 PM', isOff: false },
        { day: 'Thursday', morning: '09:30 AM – 01:30 PM', evening: '05:00 PM – 08:30 PM', isOff: false },
        { day: 'Friday', morning: '09:30 AM – 01:30 PM', evening: '05:00 PM – 08:30 PM', isOff: false },
        { day: 'Saturday', morning: '10:00 AM – 02:00 PM', evening: 'Chamber Closed', isOff: false },
        { day: 'Sunday', morning: 'Weekly Off', evening: 'Weekly Off', isOff: true },
      ],
    };

    const updated = [newClinic, ...current.filter((c) => c.id !== newClinic.id)];
    return this.saveAssociatedClinics(doctorId, updated);
  },

  updateClinicDetails(doctorId = 'default', clinicId, updateFields) {
    const current = this.getAssociatedClinics(doctorId);
    const updated = current.map((c) => {
      if (c.id === clinicId) {
        return {
          ...c,
          ...updateFields,
          schedule: updateFields.schedule || c.schedule,
        };
      }
      return c;
    });
    return this.saveAssociatedClinics(doctorId, updated);
  },

  removeAssociatedClinic(doctorId = 'default', clinicId) {
    const current = this.getAssociatedClinics(doctorId);
    const updated = current.filter((c) => c.id !== clinicId);
    return this.saveAssociatedClinics(doctorId, updated);
  },

  // ================= REAL BACKEND SPECIALIZATIONS & PHARMACIES =================
  async getDoctorsByPharmacy(pharmacyId) {
    if (!pharmacyId) return [];
    try {
      const response = await apiClient.get(`/doctors/pharmacy/${pharmacyId}`);
      return response.data?.data || response.data || [];
    } catch {
      return [];
    }
  },

  /**
   * Get global doctor directory
   * GET /api/v1/doctors
   */
  async getDoctors(params = {}) {
    const response = await apiClient.get('/doctors', { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Super Admin: Create global doctor profile
   * POST /api/v1/doctors
   * Body: {"fullName": "...", "phone": "...", "registrationNumber": "...", "specializationIds": ["uuid"]}
   */
  async createDoctor(doctorData) {
    const response = await apiClient.post('/doctors', doctorData);
    return response.data?.data || response.data;
  },

  /**
   * Assign doctor to pharmacy chamber
   * POST /api/v1/doctors/assign
   * Body: {"pharmacyId": "uuid", "doctorId": "uuid", "consultationFeePaise": 50000}
   */
  async assignDoctor(assignmentData) {
    const response = await apiClient.post('/doctors/assign', assignmentData);
    return response.data?.data || response.data;
  },

  async onboardDoctor(doctorData) {
    const response = await apiClient.post('/doctors/onboard', doctorData);
    return response.data?.data || response.data;
  },

  async getSpecializations() {
    try {
      const response = await apiClient.get('/specializations');
      return response.data?.data || response.data || [];
    } catch {
      return [];
    }
  },

  async createSpecialization(specData) {
    const response = await apiClient.post('/specializations', specData);
    return response.data?.data || response.data;
  },

  /**
   * Get single doctor by ID with chambers and schedules
   * GET /api/v1/doctors/:id
   */
  async getDoctorById(id) {
    const response = await apiClient.get(`/doctors/${id}`);
    return response.data?.data || response.data;
  },

  /**
   * Get slots for a doctor chamber on a specific date
   * GET /api/v1/schedules/slots/:pharmacyDoctorId
   */
  async getDoctorSlots(pharmacyDoctorId, params = {}) {
    const response = await apiClient.get(`/schedules/slots/${pharmacyDoctorId}`, { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Book appointment with a doctor
   * POST /api/v1/appointments
   */
  async bookAppointment(payload) {
    const response = await apiClient.post('/appointments', payload);
    return response.data?.data || response.data;
  },

  /**
   * Get current patient's appointments
   * GET /api/v1/appointments/my
   */
  async getMyAppointments() {
    const response = await apiClient.get('/appointments/my');
    return response.data?.data || response.data || [];
  },

  /**
   * Get appointments for a clinic/pharmacy doctor (for receptionist/doctor queue)
   * GET /api/v1/appointments/pharmacy-doctor/:pharmacyDoctorId
   */
  async getPharmacyDoctorAppointments(pharmacyDoctorId, date) {
    const params = date ? { date } : {};
    const response = await apiClient.get(`/appointments/pharmacy-doctor/${pharmacyDoctorId}`, { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Get live queue for a pharmacyDoctorId
   * GET /api/v1/appointments/queue/:pharmacyDoctorId
   */
  async getLiveQueue(pharmacyDoctorId, date) {
    const params = date ? { date } : {};
    const response = await apiClient.get(`/appointments/queue/${pharmacyDoctorId}`, { params });
    return response.data?.data || response.data;
  },

  /**
   * Update appointment status (CHECKED_IN, IN_CONSULTATION, COMPLETED, NO_SHOW)
   * PATCH /api/v1/appointments/:id/status
   */
  async updateAppointmentStatus(appointmentId, status, doctorNotes) {
    const response = await apiClient.patch(`/appointments/${appointmentId}/status`, {
      status,
      ...(doctorNotes ? { doctorNotes } : {}),
    });
    return response.data?.data || response.data;
  },

  /**
   * Update queue status (OPEN, PAUSED, CLOSED)
   * PATCH /api/v1/appointments/queue/:pharmacyDoctorId/status
   */
  async updateQueueStatus(pharmacyDoctorId, queueDate, status) {
    const response = await apiClient.patch(`/appointments/queue/${pharmacyDoctorId}/status`, {
      queueDate,
      status,
    });
    return response.data?.data || response.data;
  },
};

export default doctorApi;
