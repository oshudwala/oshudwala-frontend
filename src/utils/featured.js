import { pharmacyService } from '../services/pharmacyService';
import { doctorService } from '../services/doctorService';

const readJsonStorage = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const resolveOrderRank = (id, explicitOrder, savedOrders, savedList) => {
  const listRank =
    Array.isArray(savedList) && savedList.indexOf(id) !== -1
      ? savedList.indexOf(id) + 1
      : 9999;
  return Number(explicitOrder ?? savedOrders?.[id] ?? listRank);
};

/**
 * Formats a minute-of-day integer (e.g. 540) to a 12-hour clock string (e.g. "09:00 AM").
 */
export const formatMinTo12h = (mins) => {
  const n = Number(mins);
  if (!Number.isFinite(n)) return '';
  const h24 = Math.floor(n / 60) % 24;
  const m = n % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
};

/**
 * Derives live clinic chamber hours from explicit clinic hours or active doctor schedules.
 */
export const deriveLiveClinicTiming = (c) => {
  if (c?.openingTime && c?.closingTime) return `${c.openingTime} - ${c.closingTime}`;
  if (c?.raw?.openingTime && c?.raw?.closingTime) {
    return `${c.raw.openingTime} - ${c.raw.closingTime}`;
  }
  const allSchedules = (c?.raw?.doctors || []).flatMap((d) =>
    Array.isArray(d?.schedules) ? d.schedules.filter((sch) => sch?.isActive !== false) : []
  );
  if (allSchedules.length > 0) {
    const minStart = Math.min(
      ...allSchedules.map((sch) => Number(sch.startMinute)).filter(Number.isFinite)
    );
    const maxEnd = Math.max(
      ...allSchedules.map((sch) => Number(sch.endMinute)).filter(Number.isFinite)
    );
    if (Number.isFinite(minStart) && Number.isFinite(maxEnd)) {
      return `${formatMinTo12h(minStart)} - ${formatMinTo12h(maxEnd)}`;
    }
  }
  return c?.timing && c.timing !== '09:00 AM - 09:00 PM' ? c.timing : 'Check Schedule';
};

/**
 * Fetches, filters, sorts, and normalizes featured clinics for home carousel and directory page.
 */
export const fetchFeaturedClinics = async () => {
  const res = await pharmacyService.getPharmacies();
  const allPharmacies = Array.isArray(res?.pharmacies) ? res.pharmacies : [];
  const savedDoctorImages = readJsonStorage('oshud_doctor_images', {});
  const savedClinOrders = readJsonStorage('oshud_featured_clinics_order', {});
  const savedClinList = readJsonStorage('oshud_featured_clinics', []);

  const clinicEntities = allPharmacies.filter(
    (p) => (p.hasClinicService || (p.doctorsCount && p.doctorsCount > 0)) && Boolean(p.isFeatured)
  );

  clinicEntities.sort((a, b) => {
    const orderA = resolveOrderRank(a.id, a.clinOrder ?? a.featuredOrder, savedClinOrders, savedClinList);
    const orderB = resolveOrderRank(b.id, b.clinOrder ?? b.featuredOrder, savedClinOrders, savedClinList);
    return orderA - orderB;
  });

  return clinicEntities.map((c) => ({
    id: c.id,
    name: c.name,
    address: c.address || `${c.city || 'Durgapur'}, ${c.state || 'WB'}`,
    city: c.city || 'Durgapur',
    pincode: c.pincode || '713216',
    isPrimary: Boolean(c.isPrimary),
    isFeatured: Boolean(c.isFeatured),
    chamberCount: `${c.doctorsCount > 0 ? c.doctorsCount : 2} Chambers`,
    image: c.image || c.logoUrl || c.imageUrl || '',
    rating: c.rating || 4.8,
    reviewCount: c.reviewsCount || 85,
    distance: 'Express Hub',
    timing: deriveLiveClinicTiming(c),
    receptionistName: c.receptionistName,
    doctorNames: c.doctorNames || [],
    doctors:
      c.raw?.doctors?.map((d) => {
        const docId = d.doctor?.id || d.id;
        const docPhoto = savedDoctorImages[docId] || d.doctor?.imageUrl || d.doctor?.photoUrl || '';
        return {
          id: docId,
          name: d.doctor?.fullName || 'Assigned Specialist',
          fullName: d.doctor?.fullName || 'Assigned Specialist',
          specialty: 'Chamber Specialist',
          specialization: 'Chamber Specialist',
          degree: d.doctor?.qualifications || 'MBBS',
          fee: `₹${((d.consultationFeePaise || 50000) / 100).toFixed(0)}`,
          image: docPhoto,
          imageUrl: docPhoto,
          rating: 4.9,
          schedules: Array.isArray(d.schedules) ? d.schedules : [],
          timing:
            Array.isArray(d.schedules) && d.schedules.length > 0
              ? `${formatMinTo12h(d.schedules[0].startMinute)} - ${formatMinTo12h(d.schedules[0].endMinute)}`
              : 'Check Schedule',
          reviews: '100+ patients',
          nextAvailable: 'Today',
        };
      }) || [],
  }));
};

/**
 * Fetches, filters, and sorts featured doctors in admin-configured order.
 */
export const fetchFeaturedDoctors = async () => {
  const res = await doctorService.getDoctors();
  if (!Array.isArray(res?.doctors) || res.doctors.length === 0) {
    return [];
  }

  const savedOrders = readJsonStorage('oshud_featured_doctors_order', {});
  const savedList = readJsonStorage('oshud_featured_doctors', []);
  const featured = res.doctors.filter((d) => Boolean(d.isFeatured));

  featured.sort((a, b) => {
    const orderA = resolveOrderRank(a.id, a.featuredOrder, savedOrders, savedList);
    const orderB = resolveOrderRank(b.id, b.featuredOrder, savedOrders, savedList);
    return orderA - orderB;
  });

  return featured;
};
