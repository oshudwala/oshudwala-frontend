import { doctorApi } from './api/doctor.api';
import { doctorsData } from '../data/doctorsData';

export const doctorService = {
  /**
   * Get doctors affiliated with a specific pharmacy chamber
   * GET /api/v1/doctors/pharmacy/:pharmacyId (Authentication required)
   */
  async getDoctorsByPharmacy(pharmacyId) {
    try {
      const data = await doctorApi.getDoctorsByPharmacy(pharmacyId);
      return { doctors: Array.isArray(data) ? data : [], isMock: false };
    } catch (err) {
      console.warn('Backend /doctors/pharmacy error:', err.message);
      return { doctors: [], isMock: false, error: err.message };
    }
  },

  /**
   * Get all registered specializations
   * GET /api/v1/specializations (Authentication required)
   */
  async getSpecializations() {
    try {
      const data = await doctorApi.getSpecializations();
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.warn('Backend /specializations error:', err.message);
      return [];
    }
  },

  /**
   * Super Admin: Onboard a new doctor
   * POST /api/v1/doctors/onboard
   */
  async onboardDoctor(doctorData) {
    return await doctorApi.onboardDoctor(doctorData);
  },

  /**
   * General Doctor Directory from real backend GET /api/v1/doctors
   */
  async getDoctors({ specialization, search, pharmacyId } = {}) {
    if (pharmacyId) {
      return await this.getDoctorsByPharmacy(pharmacyId);
    }

    try {
      const params = {};
      if (search && search.trim()) params.q = search.trim();
      const data = await doctorApi.getDoctors(params);
      const items = Array.isArray(data) ? data : (data?.doctors || data?.items || []);

      if (items.length > 0) {
        const savedImages = (() => {
          try {
            const raw = null;
            return raw ? JSON.parse(raw) : {};
          } catch {
            return {};
          }
        })();

        const savedFeatured = (() => {
          try {
            const raw = localStorage.getItem('oshud_featured_doctors');
            return raw ? JSON.parse(raw) : [];
          } catch {
            return [];
          }
        })();

        const savedOrders = (() => {
          try {
            const raw = localStorage.getItem('oshud_featured_doctors_order');
            return raw ? JSON.parse(raw) : {};
          } catch {
            return {};
          }
        })();

        let mapped = items.map((doc, idx) => {
          const specNames = doc.specializations
            ?.map((s) => s.specialization?.name || s.name)
            .filter(Boolean)
            .join(', ') || 'General Medicine';

          const primaryChamber = doc.pharmacies?.[0]?.pharmacy?.name || 'Partner Health Desk';
          const feePaise = doc.pharmacies?.[0]?.consultationFeePaise || 50000;
          const docPhoto =
            savedImages[doc.id] ||
            (doc.userId && savedImages[doc.userId]) ||
            doc.imageUrl ||
            doc.photoUrl ||
            doc.user?.imageUrl ||
            '';

          const isDocFeatured = Boolean(
            doc.isFeatured ||
            (Array.isArray(savedFeatured) && (savedFeatured.includes(doc.id) || (doc.userId && savedFeatured.includes(doc.userId))))
          );

          const explicitOrder = savedOrders[doc.id] || (doc.userId && savedOrders[doc.userId]);
          const arrayOrder = Array.isArray(savedFeatured) && savedFeatured.indexOf(doc.id) !== -1 ? savedFeatured.indexOf(doc.id) + 1 : null;
          const docOrder = Number(explicitOrder || arrayOrder || (isDocFeatured ? idx + 1 : 9999));

          return {
            id: doc.id,
            name: doc.fullName,
            fullName: doc.fullName,
            specialty: specNames,
            specialization: specNames,
            specializations: doc.specializations || [],
            degree: doc.qualifications || 'MBBS',
            experience: doc.experienceYears ? `${doc.experienceYears}+ years exp` : 'Certified Specialist',
            fee: `₹${(feePaise / 100).toFixed(0)}`,
            consultationFee: Math.round(feePaise / 100),
            clinicName: primaryChamber,
            clinicId: doc.pharmacies?.[0]?.pharmacy?.id,
            image: docPhoto,
            imageUrl: docPhoto,
            isFeatured: isDocFeatured,
            featuredOrder: docOrder,
            rating: 4.9,
            reviews: 'Verified Doctor',
            nextAvailable: 'Available Today',
            raw: doc,
          };
        });

        // Sort so that featured doctors respect their order number
        mapped.sort((a, b) => {
          if (a.isFeatured && b.isFeatured) {
            return (a.featuredOrder || 9999) - (b.featuredOrder || 9999);
          }
          if (a.isFeatured) return -1;
          if (b.isFeatured) return 1;
          return 0;
        });

        if (specialization && specialization !== 'All') {
          mapped = mapped.filter((d) =>
            d.specialization.toLowerCase().includes(specialization.toLowerCase())
          );
        }

        return { doctors: mapped, isMock: false };
      }
      return { doctors: [], isMock: false };
    } catch (err) {
      console.warn('Backend /doctors fetch error:', err.message);
      return { doctors: [], isMock: false, error: err.message };
    }
  },

  async getDoctorById(id) {
    try {
      const data = await doctorApi.getDoctorById(id);
      if (data) {
        const savedImages = (() => {
          try {
            const raw = null;
            return raw ? JSON.parse(raw) : {};
          } catch {
            return {};
          }
        })();

        const specNames = data.specializations
          ?.map((s) => s.specialization?.name || s.name)
          .filter(Boolean)
          .join(', ') || 'General Medicine';

        const docPhoto =
          savedImages[data.id] ||
          (data.userId && savedImages[data.userId]) ||
          data.imageUrl ||
          data.photoUrl ||
          '';

        const chambers = (data.pharmacies || []).map((p) => {
          const cln = p.pharmacy || {};
          const addr = [cln.line1, cln.line2, cln.city].filter(Boolean).join(', ') || cln.city || 'Kolkata';
          const chDuty = p.dutyStatus || 'AVAILABLE';
          return {
            id: p.id, // pharmacyDoctorId
            pharmacyId: p.pharmacyId,
            clinicName: cln.name || 'Partner Health Chamber',
            address: addr,
            city: cln.city || 'Kolkata',
            phone: cln.phone || '',
            fee: `₹${((p.consultationFeePaise || 50000) / 100).toFixed(0)}`,
            feePaise: p.consultationFeePaise || 50000,
            schedules: p.schedules || [],
            dutyStatus: chDuty,
            isUnavailable: Boolean(p.isUnavailable || chDuty === 'OFFLINE'),
          };
        });

        return {
          doctor: {
            id: data.id,
            name: data.fullName,
            fullName: data.fullName,
            specialty: specNames,
            specialization: specNames,
            degree: data.qualifications || 'MBBS',
            qualifications: data.qualifications || 'MBBS',
            experience: data.experienceYears ? `${data.experienceYears}+ years experience` : 'Experienced Specialist',
            experienceYears: data.experienceYears ?? null,
            fee: chambers[0]?.fee || '₹500',
            feePaise: chambers[0]?.feePaise || 50000,
            clinicName: chambers[0]?.clinicName || 'Partner Chamber',
            clinicId: chambers[0]?.pharmacyId,
            pharmacyDoctorId: chambers[0]?.id,
            bio: data.bio || 'Dedicated medical professional with extensive diagnostic and patient care experience.',
            languages: data.languages?.length ? data.languages.join(', ') : 'English, Bengali, Hindi',
            image: docPhoto,
            imageUrl: docPhoto,
            dutyStatus:
              chambers.length > 0
                ? chambers.every((ch) => ch.isUnavailable || ch.dutyStatus === 'OFFLINE')
                  ? 'OFFLINE'
                  : 'AVAILABLE'
                : data.dutyStatus || 'AVAILABLE',
            isUnavailable:
              chambers.length > 0
                ? chambers.every((ch) => ch.isUnavailable || ch.dutyStatus === 'OFFLINE')
                : Boolean(data.isUnavailable || data.dutyStatus === 'OFFLINE'),
            rating: 4.9,
            chambers,
            raw: data,
          },
          isMock: false,
        };
      }
    } catch (err) {
      console.warn('Backend /doctors/:id fetch failed:', err.message);
    }
    return { doctor: null, isMock: false };
  },

  /**
   * Chamber queue appointment booking via backend API
   */
  async bookAppointment({
    doctorId,
    pharmacyDoctorId,
    slotId,
    clinicId,
    date,
    slotTime,
    startMinute,
    endMinute,
    patientName,
    patientPhone,
    patientAge,
    patientGender,
    reason,
    notes,
    visitNotes,
  }) {
    try {
      const cleanNotes = (visitNotes ?? notes)?.trim?.() || visitNotes || notes || undefined;
      const cleanAge =
        patientAge !== undefined && patientAge !== null && String(patientAge).trim() !== ''
          ? Number(patientAge)
          : undefined;
      const payload = {
        slotId: slotId || undefined,
        pharmacyDoctorId: pharmacyDoctorId || undefined,
        date: date || undefined,
        slotDate: date || undefined,
        slotTime: slotTime || undefined,
        startMinute: startMinute !== undefined ? startMinute : undefined,
        endMinute: endMinute !== undefined ? endMinute : undefined,
        reason: reason || cleanNotes || 'Consultation',
        ...(cleanNotes ? { visitNotes: cleanNotes, notes: cleanNotes } : {}),
        ...(cleanAge !== undefined && Number.isFinite(cleanAge) ? { patientAge: cleanAge } : {}),
        ...(patientGender ? { patientGender } : {}),
        patientName,
        patientPhone,
        idempotencyKey: `APT-BOOK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      const res = await doctorApi.bookAppointment(payload);
      return res;
    } catch (err) {
      console.warn('Backend bookAppointment error:', err.message);
      throw err;
    }
  },

  /**
   * Patient appointments list from real backend (normalized for consistent UI)
   */
  async getUserAppointments() {
    const savedDoctorImages = (() => {
      try {
        const raw = null;
        return raw ? JSON.parse(raw) : {};
      } catch {
        return {};
      }
    })();

    const normalizeAppointment = (a) => {
      if (!a) return null;
      const doc = a.pharmacyDoctor?.doctor;
      const pharm = a.pharmacyDoctor?.pharmacy;
      const doctorId = a.doctorId || doc?.id || '';
      const doctorUserId = doc?.userId || a.doctorUserId || '';
      const doctorImage =
        a.doctorImage ||
        doc?.imageUrl ||
        doc?.photoUrl ||
        (doctorId && savedDoctorImages[doctorId]) ||
        (doctorUserId && savedDoctorImages[doctorUserId]) ||
        '';

      const specNames = Array.isArray(doc?.specializations)
        ? doc.specializations.map((s) => s.specialization?.name || s.name).filter(Boolean).join(', ')
        : '';

      const rawDate = a.date || a.appointmentDate || '';
      const dateIso = rawDate ? String(rawDate).slice(0, 10) : '';

      const rawToken = a.tokenNumber ?? a.token ?? '';
      const tokenStr = rawToken === '' || rawToken === null || rawToken === undefined
        ? '—'
        : String(rawToken).startsWith('#')
          ? String(rawToken)
          : `#${rawToken}`;

      const feePaise = Number(a.consultationFeePaise ?? a.pharmacyDoctor?.consultationFeePaise);
      let feeLabel = '—';
      if (typeof a.fee === 'string' && a.fee.trim()) {
        feeLabel = a.fee.trim().startsWith('₹') ? a.fee.trim() : `₹${a.fee.trim()}`;
      } else if (Number.isFinite(Number(a.fee)) && Number(a.fee) > 0) {
        feeLabel = `₹${Math.round(Number(a.fee))}`;
      } else if (Number.isFinite(feePaise) && feePaise > 0) {
        feeLabel = `₹${Math.round(feePaise / 100)}`;
      }

      const clinicAddr =
        a.clinicAddress ||
        [pharm?.line1, pharm?.line2, pharm?.city, pharm?.state, pharm?.pincode]
          .filter(Boolean)
          .join(', ') ||
        pharm?.city ||
        '';

      return {
        ...a,
        doctorId,
        clinicId: a.clinicId || pharm?.id || '',
        date: dateIso,
        tokenNumber: tokenStr,
        status: String(a.status || 'BOOKED').toUpperCase(),
        doctorName: a.doctorName || doc?.fullName || 'Specialist Doctor',
        doctorImage,
        doctorQualifications: a.doctorQualifications || doc?.qualifications || '',
        doctorSpecialization: a.doctorSpecialization || specNames || 'General Consultation',
        clinicName: a.clinicName || pharm?.name || 'Partner Clinic Chamber',
        clinicAddress: clinicAddr,
        clinicPhone: a.clinicPhone || pharm?.phone || '',
        fee: feeLabel,
        appointmentTime: a.appointmentTime || a.scheduleLabel || a.slotTime || 'Live Serial Queue',
        patientName: a.patientName || a.patient?.fullName || 'Patient',
        patientPhone: a.patientPhone || a.patient?.phone || '',
        patientAge: a.patientAge ?? null,
        patientGender: a.patientGender ?? null,
        visitNotes: a.visitNotes ?? a.notes ?? null,
        currentServingToken: a.currentServingToken || null,
        queueStatus: a.queueStatus || null,
      };
    };

    try {
      const data = await doctorApi.getMyAppointments();
      if (Array.isArray(data) && data.length > 0) {
        return data.map(normalizeAppointment).filter(Boolean);
      }
    } catch (err) {
      console.warn('Backend /appointments/my fetch notice:', err.message);
    }
    return [];
  },
};

export default doctorService;


// --- Fast in-memory + sessionStorage cache & in-flight deduplication ---
const __doctorCacheWrapped = true;
const __memCache = new Map();
const __inFlight = new Map();
const __TTL = 120_000; // 2 minutes

const __readCache = (key) => {
  const mem = __memCache.get(key);
  if (mem && mem.exp > Date.now()) return mem.val;
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.exp > Date.now()) {
        __memCache.set(key, parsed);
        return parsed.val;
      }
    }
  } catch {}
  return null;
};

const __writeCache = (key, val) => {
  const entry = { val, exp: Date.now() + __TTL };
  __memCache.set(key, entry);
  try { sessionStorage.setItem(key, JSON.stringify(entry)); } catch {}
};

if (typeof doctorService.getDoctors === 'function') {
  const _origGetDoctors = doctorService.getDoctors.bind(doctorService);
  doctorService.getDoctors = async (params = {}) => {
    const key = 'ow_docs_' + JSON.stringify(params || {});
    const cached = __readCache(key);
    if (cached) return cached;
    if (__inFlight.has(key)) return __inFlight.get(key);
    const p = _origGetDoctors(params)
      .then((res) => {
        if (res && !res.error) __writeCache(key, res);
        return res;
      })
      .finally(() => __inFlight.delete(key));
    __inFlight.set(key, p);
    return p;
  };
}

if (typeof doctorService.getDoctorById === 'function') {
  const _origGetDoctorById = doctorService.getDoctorById.bind(doctorService);
  doctorService.getDoctorById = async (id) => {
    const key = 'ow_doc_' + id;
    const cached = __readCache(key);
    if (cached) return cached;
    if (__inFlight.has(key)) return __inFlight.get(key);
    const p = _origGetDoctorById(id)
      .then((res) => {
        if (res && !res.error) __writeCache(key, res);
        return res;
      })
      .finally(() => __inFlight.delete(key));
    __inFlight.set(key, p);
    return p;
  };
}
