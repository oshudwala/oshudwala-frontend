import { pharmacyApi } from './api/pharmacy.api';
import { pharmaciesData } from '../data/pharmaciesData';

export const pharmacyService = {
  /**
   * Fetch active pharmacies from backend API
   * GET /api/v1/pharmacies (Requires authentication)
   */
  async getPharmacies() {
    try {
      const data = await pharmacyApi.getPharmacies();
      const items = Array.isArray(data) ? data : data?.pharmacies || data?.items || [];

      if (items.length > 0) {
        const savedImages = (() => {
          try {
            const raw = localStorage.getItem('oshud_facility_images');
            return raw ? JSON.parse(raw) : {};
          } catch {
            return {};
          }
        })();

        const savedFeaturedClins = (() => {
          try {
            const raw = localStorage.getItem('oshud_featured_clinics');
            return raw ? JSON.parse(raw) : [];
          } catch {
            return [];
          }
        })();

        const savedFeaturedPharms = (() => {
          try {
            const raw = localStorage.getItem('oshud_featured_pharmacies');
            return raw ? JSON.parse(raw) : [];
          } catch {
            return [];
          }
        })();

        const savedClinOrders = (() => {
          try {
            const raw = localStorage.getItem('oshud_featured_clinics_order');
            return raw ? JSON.parse(raw) : {};
          } catch {
            return {};
          }
        })();

        const savedPharmOrders = (() => {
          try {
            const raw = localStorage.getItem('oshud_featured_pharmacies_order');
            return raw ? JSON.parse(raw) : {};
          } catch {
            return {};
          }
        })();

        return {
          pharmacies: items.map((p, idx) => {
            const activeReceptionist =
              p.staff?.find((s) => s.staffRole === 'RECEPTIONIST' && s.isActive !== false)?.user?.fullName ||
              p.staff?.find((s) => s.isActive !== false)?.user?.fullName || null;
            const assignedDoctorNames =
              p.doctors?.map((d) => d.doctor?.fullName).filter(Boolean) || [];

            const facilityImage =
              savedImages[p.id] ||
              p.logoUrl ||
              p.coverUrl ||
              p.imageUrl ||
              '';

            const isClinFeatured = Boolean(
              (p.isFeatured && p.hasClinicService) ||
              (p.hasClinicService && Array.isArray(savedFeaturedClins) && savedFeaturedClins.includes(p.id))
            );
            const isPharmFeatured = Boolean(
              (p.isFeatured && p.hasMedicineService !== false) ||
              (p.hasMedicineService !== false && Array.isArray(savedFeaturedPharms) && savedFeaturedPharms.includes(p.id))
            );

            const explicitClinOrder = savedClinOrders[p.id];
            const arrayClinOrder = Array.isArray(savedFeaturedClins) && savedFeaturedClins.indexOf(p.id) !== -1 ? savedFeaturedClins.indexOf(p.id) + 1 : null;
            const clinOrder = Number(explicitClinOrder || arrayClinOrder || (isClinFeatured ? idx + 1 : 9999));

            const explicitPharmOrder = savedPharmOrders[p.id];
            const arrayPharmOrder = Array.isArray(savedFeaturedPharms) && savedFeaturedPharms.indexOf(p.id) !== -1 ? savedFeaturedPharms.indexOf(p.id) + 1 : null;
            const pharmOrder = Number(explicitPharmOrder || arrayPharmOrder || (isPharmFeatured ? idx + 1 : 9999));

            const isItemFeatured = Boolean(isClinFeatured || isPharmFeatured);
            const featuredOrder = p.hasClinicService ? clinOrder : pharmOrder;

            return {
              id: p.id,
              name: p.name,
              phone: p.phone,
              email: p.email,
              address: `${p.line1 || ''}${p.line2 ? `, ${p.line2}` : ''}, ${p.city || ''}, ${p.state || ''} - ${p.pincode || ''}`.replace(/^,\s*/, ''),
              city: p.city,
              state: p.state,
              pincode: p.pincode,
              rating: p.rating || 4.8,
              reviewsCount: p.reviewsCount || 120,
              image: facilityImage,
              imageUrl: facilityImage,
              logoUrl: facilityImage || p.logoUrl || '',
              isPrimary: Boolean(p.isPrimary),
              isFeatured: isItemFeatured,
              isClinFeatured,
              isPharmFeatured,
              clinOrder,
              pharmOrder,
              featuredOrder,
              hasClinicService: Boolean(p.hasClinicService),
              hasMedicineService: Boolean(p.hasMedicineService !== false),
              deliveryTime: '30-45 mins',
              receptionistName: activeReceptionist,
              doctorNames: assignedDoctorNames,
              doctorsCount: p.doctors?.length || 0,
              isVerifiedBackend: true,
              raw: p,
            };
          }),
          isMock: false,
        };
      }
      return { pharmacies: [], isMock: false };
    } catch (err) {
      console.warn('Backend /pharmacies fetch error:', err.message);
      return {
        pharmacies: [],
        isMock: false,
        error: err.message,
      };
    }
  },

  async getPharmacyById(id) {
    try {
      const data = await pharmacyApi.getPharmacyById(id);
      if (data) {
        const savedFacilityImages = (() => {
          try {
            const raw = localStorage.getItem('oshud_facility_images');
            return raw ? JSON.parse(raw) : {};
          } catch {
            return {};
          }
        })();
        const savedDoctorImages = (() => {
          try {
            const raw = localStorage.getItem('oshud_doctor_images');
            return raw ? JSON.parse(raw) : {};
          } catch {
            return {};
          }
        })();

        const facilityImage = savedFacilityImages[data.id] || data.logoUrl || data.coverUrl || data.imageUrl || '';
        const address = `${data.line1 || ''}${data.line2 ? `, ${data.line2}` : ''}, ${data.city || ''}, ${data.state || ''} - ${data.pincode || ''}`.replace(/^,\s*/, '');

        const doctors = (data.doctors || []).map((d) => {
          const doc = d.doctor || {};
          const docId = doc.id || d.id;
          const docPhoto = savedDoctorImages[docId] || doc.imageUrl || doc.photoUrl || '';
          const specNames = doc.specializations?.map((s) => s.specialization?.name || s.name).filter(Boolean).join(', ') || 'Chamber Specialist';

          return {
            id: docId,
            pharmacyDoctorId: d.id,
            doctorId: docId,
            name: doc.fullName || 'Doctor Specialist',
            fullName: doc.fullName || 'Doctor Specialist',
            specialty: specNames,
            specialization: specNames,
            degree: doc.qualifications || 'MBBS',
            qualifications: doc.qualifications || 'MBBS',
            experience: doc.experienceYears ? `${doc.experienceYears}+ yrs exp` : 'Experienced',
            fee: `₹${((d.consultationFeePaise || 50000) / 100).toFixed(0)}`,
            feePaise: d.consultationFeePaise || 50000,
            image: docPhoto,
            imageUrl: docPhoto,
            rating: 4.9,
            schedules: d.schedules || [],
          };
        });

        return {
          pharmacy: {
            ...data,
            id: data.id,
            name: data.name,
            phone: data.phone,
            email: data.email,
            address,
            city: data.city,
            pincode: data.pincode,
            state: data.state,
            image: facilityImage,
            imageUrl: facilityImage,
            rating: 4.8,
            reviewCount: 94,
            timing: '09:00 AM - 09:00 PM',
            chamberCount: `${doctors.length} Chambers`,
            doctors,
          },
          isMock: false,
        };
      }
    } catch (err) {
      console.warn('Backend /pharmacies/:id error, falling back:', err.message);
    }

    try {
      const data = await pharmacyApi.getPharmacies();
      const items = Array.isArray(data) ? data : [];
      const match = items.find((p) => p.id === id);
      if (match) {
        return { pharmacy: match, isMock: false };
      }
    } catch {}

    return { pharmacy: null, isMock: false };
  },

  // Admin capabilities
  createPharmacy: (data) => pharmacyApi.adminCreatePharmacy(data),
  setPrimaryPharmacy: (id) => pharmacyApi.adminSetPrimary(id),
  getMyPharmacy: () => pharmacyApi.getMyPharmacy(),
};

export default pharmacyService;


const __pharmacyCacheWrapped = true;
const __pMemCache = new Map();
const __pInFlight = new Map();
const __pTTL = 120_000;

const __pReadCache = (key) => {
  const mem = __pMemCache.get(key);
  if (mem && mem.exp > Date.now()) return mem.val;
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.exp > Date.now()) {
        __pMemCache.set(key, parsed);
        return parsed.val;
      }
    }
  } catch {}
  return null;
};

const __pWriteCache = (key, val) => {
  const entry = { val, exp: Date.now() + __pTTL };
  __pMemCache.set(key, entry);
  try { sessionStorage.setItem(key, JSON.stringify(entry)); } catch {}
};

if (typeof pharmacyService.getPharmacies === 'function') {
  const _origGetPharmacies = pharmacyService.getPharmacies.bind(pharmacyService);
  pharmacyService.getPharmacies = async (params = {}) => {
    const key = 'ow_pharms_' + JSON.stringify(params || {});
    const cached = __pReadCache(key);
    if (cached) return cached;
    if (__pInFlight.has(key)) return __pInFlight.get(key);
    const req = _origGetPharmacies(params)
      .then((res) => {
        if (res && !res.error) __pWriteCache(key, res);
        return res;
      })
      .finally(() => __pInFlight.delete(key));
    __pInFlight.set(key, req);
    return req;
  };
}

if (typeof pharmacyService.getPharmacyById === 'function') {
  const _origGetPharmacyById = pharmacyService.getPharmacyById.bind(pharmacyService);
  pharmacyService.getPharmacyById = async (id) => {
    const key = 'ow_pharm_' + id;
    const cached = __pReadCache(key);
    if (cached) return cached;
    if (__pInFlight.has(key)) return __pInFlight.get(key);
    const req = _origGetPharmacyById(id)
      .then((res) => {
        if (res && !res.error) __pWriteCache(key, res);
        return res;
      })
      .finally(() => __pInFlight.delete(key));
    __pInFlight.set(key, req);
    return req;
  };
}
