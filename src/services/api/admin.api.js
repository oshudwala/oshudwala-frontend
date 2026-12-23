import axios from 'axios';
import apiClient, { API_BASE_URL } from './client';
import accountRegistry from './accountRegistry';

async function resolveDoctorSpecializationData(data = {}) {
  const ids = [];
  if (Array.isArray(data.specializationIds)) {
    data.specializationIds.filter(Boolean).forEach((id) => {
      if (!ids.includes(id)) ids.push(id);
    });
  } else if (data.specializationId) {
    ids.push(data.specializationId);
  }

  const requestedNames = Array.isArray(data.specializations)
    ? data.specializations
        .map((s) => (typeof s === 'string' ? s : s?.name || s?.specialization?.name))
        .map((s) => (typeof s === 'string' ? s.trim() : ''))
        .filter(Boolean)
    : typeof data.specialization === 'string'
    ? data.specialization
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  if (ids.length === 0 && requestedNames.length === 0) {
    requestedNames.push('General Physician');
  }

  if (requestedNames.length > 0) {
    try {
      const specRes = await apiClient.get('/specializations');
      const rawSpecs = specRes.data?.data || specRes.data || [];
      const existingSpecs = Array.isArray(rawSpecs) ? [...rawSpecs] : [];

      for (const rawName of requestedNames) {
        const match = existingSpecs.find(
          (s) => s.name?.trim().toLowerCase() === rawName.toLowerCase()
        );
        if (match?.id) {
          if (!ids.includes(match.id)) ids.push(match.id);
        } else {
          try {
            const createRes = await apiClient.post('/specializations', { name: rawName });
            const created = createRes.data?.data || createRes.data;
            if (created?.id) {
              existingSpecs.push(created);
              if (!ids.includes(created.id)) ids.push(created.id);
            }
          } catch {}
        }
      }
    } catch (specErr) {
      console.warn('Specialization resolution notice:', specErr.message);
    }
  }

  const displayString =
    requestedNames.length > 0
      ? Array.from(new Set(requestedNames)).join(', ')
      : data.specialization || 'General Physician';

  return {
    specializationIds: ids,
    displayString,
    specializationList: displayString
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

/**
 * Helper to register a user account directly in PostgreSQL via the public /auth/register API,
 * and then update their role to roleName (DOCTOR, RIDER, PHARMACY, RECEPTIONIST)
 * using the active Super Admin token via /admin/users/:id/access.
 * 
 * Note: We use direct axios.post(`${API_BASE_URL}/auth/register`) so the logged-in
 * Super Admin's session token is NEVER overwritten.
 */
async function registerUserInDatabase({ fullName, phone, email, password, roleName }) {
  const cleanPhone = String(phone || '').replace(/[^0-9]/g, '');
  const cleanEmail = email && email.includes('@') ? email.trim().toLowerCase() : `${roleName.toLowerCase()}.${cleanPhone}@oshudwala.local`;
  const cleanPassword = password || 'Password123';
  const cleanName = fullName ? fullName.trim() : 'User';

  // 1. First, check if a user with this phone or email already exists in PostgreSQL
  try {
    const listRes = await apiClient.get('/admin/users', { params: { limit: 500 } });
    const users = listRes.data?.data?.users || listRes.data?.data || listRes.data?.users || listRes.data || [];
    if (Array.isArray(users)) {
      const existing = users.find(
        (u) =>
          (cleanPhone && u.phone && String(u.phone).replace(/[^0-9]/g, '') === cleanPhone) ||
          (cleanEmail && u.email && u.email.toLowerCase() === cleanEmail)
      );
      if (existing) {
        throw new Error('Already used credentials. This phone number or email is already assigned to another profile.');
      }
    }
  } catch (err) {
    if (err.message?.includes('Already used credentials')) {
      throw err;
    }
    console.warn('Backend list users pre-check notice:', err.message);
  }

  // 2. Check local account registry as well
  const regMatch = (cleanPhone && accountRegistry.findAccountByPhone(cleanPhone)) || (cleanEmail && accountRegistry.findAccountByEmail(cleanEmail));
  if (regMatch) {
    throw new Error('Already used credentials. This phone number or email is already assigned to another profile.');
  }

  // 3. Register brand new user via POST /api/v1/auth/register
  let userId = null;
  try {
    const regResponse = await axios.post(
      `${API_BASE_URL}/auth/register`,
      {
        fullName: cleanName,
        phone: cleanPhone,
        ...(cleanEmail ? { email: cleanEmail } : {}),
        password: cleanPassword,
      },
      {
        headers: { 'Content-Type': 'application/json' },
      }
    );
    const regData = regResponse.data?.data || regResponse.data;
    userId = regData?.user?.id;
  } catch (regError) {
    console.warn('Register endpoint notice:', regError.response?.data || regError.message);
    if (
      regError.response?.status === 400 ||
      regError.response?.status === 409 ||
      regError.response?.data?.message?.toLowerCase().includes('already exists') ||
      regError.response?.data?.message?.toLowerCase().includes('already registered')
    ) {
      throw new Error('Already used credentials. This phone number or email is already assigned to another profile.');
    }
    const errorMsg =
      regError.response?.data?.message ||
      (Array.isArray(regError.response?.data?.errors) && regError.response.data.errors[0]?.message) ||
      regError.message ||
      'Failed to register account in database.';
    throw new Error(errorMsg);
  }

  if (!userId) {
    throw new Error('Could not create user profile in database.');
  }

  // 4. Promote role to roleName (DOCTOR, RIDER, PHARMACY, RECEPTIONIST) using Super Admin's token
  try {
    await apiClient.put(`/admin/users/${userId}/access`, {
      roleName: roleName,
      status: 'ACTIVE',
    });
  } catch (roleError) {
    console.warn(`Failed to assign role ${roleName}:`, roleError.response?.data || roleError.message);
  }

  return { userId, fullName: cleanName, phone: cleanPhone, email: cleanEmail };
}

/**
 * Ensure image data URLs are compressed and lightweight before sending over HTTP
 * to prevent HTTP 413 (Content Too Large) errors from Render / Express.
 */
async function ensureOptimizedImageUrl(dataUrl, maxWidth = 480, maxHeight = 480, quality = 0.72) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;

  // Standard web links (http/https) are already short strings
  if (dataUrl.startsWith('http://') || dataUrl.startsWith('https://')) {
    return dataUrl;
  }

  // If already under 35KB, it's safe to send
  if (dataUrl.startsWith('data:image') && dataUrl.length < 35 * 1024) {
    return dataUrl;
  }

  // Compress oversized base64 data URLs in browser
  if (dataUrl.startsWith('data:image') && typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          let compressed = canvas.toDataURL('image/jpeg', quality);
          if (compressed.length > 45 * 1024) {
            compressed = canvas.toDataURL('image/jpeg', 0.55);
          }
          resolve(compressed);
        };
        img.onerror = () => resolve(dataUrl.slice(0, 30000));
        img.src = dataUrl;
      });
    } catch {
      return dataUrl.slice(0, 30000);
    }
  }

  return dataUrl;
}

/**
 * Clean up image dictionaries so old uncompressed images (> 50KB) don't accumulate
 * and blow past the settings API request limit.
 */
function cleanImageMap(imgMap) {
  if (!imgMap || typeof imgMap !== 'object') return {};
  const cleaned = {};
  for (const [id, url] of Object.entries(imgMap)) {
    if (typeof url === 'string') {
      if (url.startsWith('http://') || url.startsWith('https://')) {
        cleaned[id] = url;
      } else if (url.startsWith('data:image') && url.length < 50 * 1024) {
        cleaned[id] = url;
      }
    }
  }
  return cleaned;
}

// Clean up any bloated local storage entries from previous uncompressed uploads
try {
  if (typeof window !== 'undefined' && window.localStorage) {
    ['oshud_facility_images', 'oshud_doctor_images'].forEach((storageKey) => {
      const raw = localStorage.getItem(storageKey);
      if (raw && raw.length > 80 * 1024) {
        try {
          const parsed = JSON.parse(raw);
          const cleaned = cleanImageMap(parsed);
          localStorage.setItem(storageKey, JSON.stringify(cleaned));
        } catch {}
      }
    });
  }
} catch {}

// In-memory cache for ultra-fast instant rendering
let cachedEntities = null;
let lastEntitiesFetch = 0;
const ENTITIES_CACHE_TTL = 15000; // 15 seconds

const isUUID = (str) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(str || ''));

const extractErrorMessage = (err, fallbackMessage = 'Operation failed') => {
  const data = err?.response?.data;
  if (data?.errors && Array.isArray(data.errors) && data.errors.length > 0) {
    const errorDetails = data.errors
      .map((e) => (typeof e === 'string' ? e : e.message || (e.field ? `${e.field}: invalid` : '')))
      .filter(Boolean)
      .join(', ');
    if (errorDetails) return errorDetails;
  }
  if (data?.message) {
    return data.message;
  }
  return err?.message || fallbackMessage;
};

export const adminApi = {
  // Read in-memory cached entities synchronously
  getCachedEntities() {
    return cachedEntities;
  },

  // Check if fresh cache is ready
  hasCachedEntities() {
    return Boolean(cachedEntities && Date.now() - lastEntitiesFetch < ENTITIES_CACHE_TTL);
  },

  // Invalidate in-memory cache on mutations
  invalidateCache() {
    cachedEntities = null;
    lastEntitiesFetch = 0;
  },

  // Validate whether phone or email is already assigned to ANY profile
  async validateCredentialsAvailable({
    phone,
    email,
    excludeId = null,
    excludeUserId = null,
    originalPhone = null,
    originalEmail = null,
  }) {
    const normalizePhone = (p) => {
      if (!p) return '';
      const digits = String(p).replace(/[^0-9]/g, '');
      return digits.length >= 10 ? digits.slice(-10) : digits;
    };

    const cleanPhone = normalizePhone(phone);
    const cleanEmail = email && typeof email === 'string' && email.includes('@') ? email.trim().toLowerCase() : '';
    let cleanOrigPhone = normalizePhone(originalPhone);
    let cleanOrigEmail = originalEmail && typeof originalEmail === 'string' && originalEmail.includes('@') ? originalEmail.trim().toLowerCase() : '';

    // If originalPhone / originalEmail was not passed, resolve from existing registered accounts
    if (excludeId || excludeUserId) {
      const getAcc = (accId) =>
        (accountRegistry.findAccountById && accountRegistry.findAccountById(accId)) ||
        (accountRegistry.findAccount && accountRegistry.findAccount(accId)) ||
        null;
      const localAcc = (excludeId && getAcc(excludeId)) || (excludeUserId && getAcc(excludeUserId));
      if (localAcc) {
        if (!cleanOrigPhone && localAcc.phone) cleanOrigPhone = normalizePhone(localAcc.phone);
        if (!cleanOrigEmail && localAcc.email) cleanOrigEmail = localAcc.email.trim().toLowerCase();
      }
    }

    // Determine if phone/email actually changed from existing values
    const shouldCheckPhone = Boolean(cleanPhone && cleanPhone.length === 10 && cleanPhone !== cleanOrigPhone);
    const shouldCheckEmail = Boolean(cleanEmail && cleanEmail !== cleanOrigEmail);

    // If neither phone nor email changed (e.g. updating name, fee, image, status), NO conflict check is needed!
    if (!shouldCheckPhone && !shouldCheckEmail) return true;

    // 1. Check in all loaded entities (doctors, pharmacies, clinics, riders, receptionists, users)
    const entities = await this.fetchAllEntities();
    const allProfiles = [
      ...(entities.doctors || []).map((d) => ({
        id: d.id,
        userId: d.userId,
        phone: d.phone || d.user?.phone,
        email: d.email || d.user?.email,
        name: d.fullName,
        role: 'Doctor',
      })),
      ...(entities.pharmacies || []).map((p) => ({
        id: p.id,
        userId: p.userId,
        phone: p.phone || p.owner?.phone,
        email: p.email || p.owner?.email,
        name: p.name,
        role: 'Pharmacy',
      })),
      ...(entities.clinics || []).map((c) => ({
        id: c.id,
        userId: c.userId,
        phone: c.phone || c.manager?.phone,
        email: c.email || c.manager?.email,
        name: c.name,
        role: 'Clinic',
      })),
      ...(entities.riders || []).map((r) => ({
        id: r.id,
        userId: r.userId,
        phone: r.phone || r.user?.phone,
        email: r.email || r.user?.email,
        name: r.fullName,
        role: 'Rider',
      })),
      ...(entities.receptionists || []).map((rc) => ({
        id: rc.id,
        userId: rc.userId,
        phone: rc.phone || rc.user?.phone,
        email: rc.email || rc.user?.email,
        name: rc.fullName,
        role: 'Receptionist',
      })),
      ...(entities.users || []).map((u) => ({
        id: u.id,
        userId: u.id,
        phone: u.phone,
        email: u.email,
        name: u.fullName,
        role: 'User',
      })),
    ];

    const isExcluded = (p) =>
      Boolean(
        (excludeId && (p.id === excludeId || p.userId === excludeId)) ||
        (excludeUserId && (p.id === excludeUserId || p.userId === excludeUserId)) ||
        (cleanOrigPhone && p.phone && normalizePhone(p.phone) === cleanOrigPhone) ||
        (cleanOrigEmail && p.email && p.email.trim().toLowerCase() === cleanOrigEmail) ||
        p.status === 'DEACTIVATED' ||
        p.status === 'CLOSED' ||
        accountRegistry.isEntityRemoved(p.id, p.userId)
      );

    if (shouldCheckPhone) {
      const phoneMatch = allProfiles.find(
        (p) =>
          !isExcluded(p) &&
          p.phone &&
          normalizePhone(p.phone) === cleanPhone
      );
      if (phoneMatch) {
        throw new Error(`Already used credentials. Mobile number is already assigned to another user.`);
      }
    }

    if (shouldCheckEmail) {
      const emailMatch = allProfiles.find(
        (p) =>
          !isExcluded(p) &&
          p.email &&
          p.email.trim().toLowerCase() === cleanEmail
      );
      if (emailMatch) {
        throw new Error(`Already used credentials. Email address is already assigned to another user.`);
      }
    }

    // 2. Double check directly with backend users list
    try {
      const usersRes = await apiClient.get('/admin/users', { params: { limit: 500 } });
      const backendUsers = usersRes.data?.data?.users || usersRes.data?.data || usersRes.data?.users || usersRes.data || [];
      if (Array.isArray(backendUsers)) {
        if (shouldCheckPhone) {
          const uPhoneMatch = backendUsers.find(
            (u) =>
              u.id !== excludeId &&
              u.id !== excludeUserId &&
              (!cleanOrigPhone || normalizePhone(u.phone) !== cleanOrigPhone) &&
              (!cleanOrigEmail || u.email?.trim().toLowerCase() !== cleanOrigEmail) &&
              u.status !== 'DEACTIVATED' &&
              !accountRegistry.isEntityRemoved(u.id) &&
              u.phone &&
              normalizePhone(u.phone) === cleanPhone
          );
          if (uPhoneMatch) {
            throw new Error(`Already used credentials. Mobile number is already assigned to another user.`);
          }
        }

        if (shouldCheckEmail) {
          const uEmailMatch = backendUsers.find(
            (u) =>
              u.id !== excludeId &&
              u.id !== excludeUserId &&
              (!cleanOrigPhone || normalizePhone(u.phone) !== cleanOrigPhone) &&
              (!cleanOrigEmail || u.email?.trim().toLowerCase() !== cleanOrigEmail) &&
              u.status !== 'DEACTIVATED' &&
              !accountRegistry.isEntityRemoved(u.id) &&
              u.email &&
              u.email.trim().toLowerCase() === cleanEmail
          );
          if (uEmailMatch) {
            throw new Error(`Already used credentials. Email address is already assigned to another user.`);
          }
        }
      }
    } catch (err) {
      if (err.message?.includes('Already used credentials')) {
        throw err;
      }
    }

    // 3. Double check with local accounts registry
    if (shouldCheckPhone) {
      const localPhoneMatch = accountRegistry.findAccountByPhone(cleanPhone);
      if (
        localPhoneMatch &&
        !accountRegistry.isEntityRemoved(localPhoneMatch.id, localPhoneMatch.userId) &&
        localPhoneMatch.status !== 'DEACTIVATED' &&
        localPhoneMatch.id !== excludeId &&
        localPhoneMatch.userId !== excludeUserId &&
        (!cleanOrigPhone || normalizePhone(localPhoneMatch.phone) !== cleanOrigPhone)
      ) {
        throw new Error(`Already used credentials. Mobile number is already assigned to another user.`);
      }
    }

    if (shouldCheckEmail) {
      const localEmailMatch = accountRegistry.findAccountByEmail(cleanEmail);
      if (
        localEmailMatch &&
        !accountRegistry.isEntityRemoved(localEmailMatch.id, localEmailMatch.userId) &&
        localEmailMatch.status !== 'DEACTIVATED' &&
        localEmailMatch.id !== excludeId &&
        localEmailMatch.userId !== excludeUserId &&
        (!cleanOrigEmail || localEmailMatch.email?.trim().toLowerCase() !== cleanOrigEmail)
      ) {
        throw new Error(`Already used credentials. Email address is already assigned to another user.`);
      }
    }

    return true;
  },

  // Consolidated fast parallel fetcher for ALL network entities
  async fetchAllEntities(forceRefresh = false) {
    if (!forceRefresh && cachedEntities && Date.now() - lastEntitiesFetch < ENTITIES_CACHE_TTL) {
      return cachedEntities;
    }

    const local = accountRegistry.getEntities();
    let backendUsers = [];
    let backendDoctors = [];
    let backendPharmacies = [];
    let backendRiders = [];
    let backendLocations = [];
    let backendSettings = [];

    // Parallel fetch real backend endpoints only (No failing 404 routes!)
    try {
      const [usersRes, docsRes, pharmsRes, ridersRes, locationsRes, settingsRes] = await Promise.allSettled([
        apiClient.get('/admin/users', { params: { limit: 500 } }),
        apiClient.get('/doctors'),
        apiClient.get('/pharmacies'),
        apiClient.get('/riders'),
        apiClient.get('/locations/admin/all').catch(() => apiClient.get('/locations')),
        apiClient.get('/admin/settings'),
      ]);

      if (usersRes.status === 'fulfilled') {
        const d = usersRes.value.data?.data || usersRes.value.data;
        backendUsers = Array.isArray(d?.users) ? d.users : Array.isArray(d) ? d : [];
      }
      if (docsRes.status === 'fulfilled') {
        const d = docsRes.value.data?.data || docsRes.value.data;
        backendDoctors = Array.isArray(d?.doctors) ? d.doctors : Array.isArray(d) ? d : [];
      }
      if (pharmsRes.status === 'fulfilled') {
        const d = pharmsRes.value.data?.data || pharmsRes.value.data;
        backendPharmacies = Array.isArray(d?.pharmacies) ? d.pharmacies : Array.isArray(d) ? d : [];
      }
      if (ridersRes.status === 'fulfilled') {
        const d = ridersRes.value.data?.data || ridersRes.value.data;
        backendRiders = Array.isArray(d?.riders) ? d.riders : Array.isArray(d) ? d : [];
      }
      if (locationsRes.status === 'fulfilled') {
        const d = locationsRes.value.data?.data || locationsRes.value.data;
        backendLocations = Array.isArray(d?.items) ? d.items : Array.isArray(d) ? d : [];
      }
      if (settingsRes.status === 'fulfilled') {
        backendSettings = settingsRes.value.data?.data || settingsRes.value.data || [];
      }
    } catch (e) {
      console.warn('Backend fetch all entities notice:', e.message);
    }

    // Extract platform settings mappings
    const getSettingVal = (k) => {
      const s = Array.isArray(backendSettings) ? backendSettings.find((item) => item.key === k) : null;
      if (s?.value) return s.value;
      try {
        const raw = localStorage.getItem(`oshud_${k}`);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    };

    const featuredDocs = getSettingVal('featured_doctors') || [];
    const featuredClins = getSettingVal('featured_clinics') || [];
    const featuredPharms = getSettingVal('featured_pharmacies') || [];
    const doctorImages = getSettingVal('doctor_images') || {};
    const facilityImages = getSettingVal('facility_images') || {};

    const isRemoved = (id, userId) => accountRegistry.isEntityRemoved(id, userId);

    // 1. DOCTORS (Backend first as source of truth)
    const doctors = [];
    const seenDocIds = new Set();
    const seenDocEmails = new Set();
    const seenDocPhones = new Set();

    backendDoctors.forEach((bd) => {
      if (isRemoved(bd.id, bd.userId)) return;
      const cleanEmail = bd.email ? bd.email.trim().toLowerCase() : '';
      const cleanPhone = bd.phone ? String(bd.phone).replace(/[^0-9]/g, '') : '';
      const localMatch = local.doctors.find(
        (ld) =>
          ld.id === bd.id ||
          ld.userId === bd.userId ||
          (cleanEmail && ld.email?.toLowerCase() === cleanEmail) ||
          (cleanPhone && ld.phone && String(ld.phone).replace(/[^0-9]/g, '') === cleanPhone)
      );

      const feePaise = bd.pharmacies?.[0]?.consultationFeePaise ?? bd.consultationFeePaise ?? localMatch?.consultationFeePaise ?? 0;
      const specList = Array.isArray(bd.specializations)
        ? bd.specializations.map((s) => s.specialization?.name || s.name).filter(Boolean)
        : [];
      const specName = specList.length > 0 ? specList.join(', ') : (bd.specialization || 'General Physician');
      const userStatus = bd.user?.status || (bd.isVerified ? 'ACTIVE' : 'ACTIVE');

      const docImage =
        doctorImages[bd.id] ||
        (bd.userId && doctorImages[bd.userId]) ||
        bd.imageUrl ||
        bd.photoUrl ||
        localMatch?.imageUrl ||
        '';

      const isDocFeatured = Boolean(
        bd.isFeatured ||
        (Array.isArray(featuredDocs) && (featuredDocs.includes(bd.id) || (bd.userId && featuredDocs.includes(bd.userId)))) ||
        localMatch?.isFeatured
      );

      doctors.push({
        id: bd.id,
        userId: bd.userId || bd.user?.id || bd.id,
        fullName: bd.fullName || bd.name,
        email: bd.email || bd.user?.email || '',
        phone: bd.phone || bd.user?.phone || '',
        imageUrl: docImage,
        registrationNumber: bd.registrationNumber || '',
        qualifications: bd.qualifications || '',
        experienceYears: bd.experienceYears ?? null,
        specialization: specName,
        specializations: bd.specializations?.length
          ? bd.specializations
          : specName.split(',').map((s) => ({ specialization: { name: s.trim() } })),
        pharmacies: bd.pharmacies || [],
        consultationFeePaise: feePaise,
        status: userStatus,
        user: { id: bd.userId || bd.user?.id || bd.id, email: bd.email || bd.user?.email, phone: bd.phone || bd.user?.phone, status: userStatus },
        isFeatured: isDocFeatured,
      });

      seenDocIds.add(bd.id);
      if (bd.userId) seenDocIds.add(bd.userId);
      if (bd.user?.id) seenDocIds.add(bd.user.id);
      if (cleanEmail) seenDocEmails.add(cleanEmail);
      if (cleanPhone) seenDocPhones.add(cleanPhone);
    });

    backendUsers.filter((u) => u.role?.name === 'DOCTOR' || u.role === 'DOCTOR').forEach((u) => {
      if (isRemoved(u.id)) return;
      const cleanEmail = u.email ? u.email.trim().toLowerCase() : '';
      const cleanPhone = u.phone ? String(u.phone).replace(/[^0-9]/g, '') : '';
      if (seenDocIds.has(u.id) || (cleanEmail && seenDocEmails.has(cleanEmail)) || (cleanPhone && seenDocPhones.has(cleanPhone))) return;

      const localMatch = local.doctors.find(
        (ld) =>
          ld.id === u.id ||
          ld.userId === u.id ||
          (cleanEmail && ld.email?.toLowerCase() === cleanEmail) ||
          (cleanPhone && ld.phone && String(ld.phone).replace(/[^0-9]/g, '') === cleanPhone)
      );

      const docImage =
        doctorImages[u.id] ||
        u.imageUrl ||
        localMatch?.imageUrl ||
        '';

      const isDocFeatured = Boolean(
        (Array.isArray(featuredDocs) && featuredDocs.includes(u.id)) ||
        localMatch?.isFeatured
      );

      doctors.push({
        id: u.id,
        userId: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        imageUrl: docImage,
        registrationNumber: localMatch?.registrationNumber || '',
        qualifications: localMatch?.qualifications || '',
        experienceYears: localMatch?.experienceYears ?? null,
        specialization: 'General Physician',
        consultationFeePaise: localMatch?.consultationFeePaise ?? 0,
        status: u.status || 'ACTIVE',
        user: { id: u.id, email: u.email, phone: u.phone, status: u.status || 'ACTIVE' },
        isFeatured: isDocFeatured,
      });

      seenDocIds.add(u.id);
      if (cleanEmail) seenDocEmails.add(cleanEmail);
      if (cleanPhone) seenDocPhones.add(cleanPhone);
    });

    // 2. PHARMACIES (Backend first as source of truth - entities with medicine service)
    const pharmacies = [];
    const seenPharmIds = new Set();
    const seenPharmEmails = new Set();

    backendPharmacies.forEach((bp) => {
      if (isRemoved(bp.id, bp.ownerId)) return;
      // Single Entity rule: hasMedicineService !== false
      if (bp.hasMedicineService === false) return;

      const cleanEmail = bp.email ? bp.email.trim().toLowerCase() : '';
      const localMatch = local.pharmacies.find(
        (lp) => lp.id === bp.id || (cleanEmail && lp.email?.toLowerCase() === cleanEmail)
      );

      const ownerUser = bp.staff?.find((s) => s.staffRole === 'OWNER')?.user || {
        id: bp.id,
        fullName: bp.ownerName || bp.name,
        email: bp.email,
        phone: bp.phone,
        status: bp.status || 'ACTIVE',
      };

      const pharmImage =
        facilityImages[bp.id] ||
        bp.logoUrl ||
        bp.coverUrl ||
        bp.imageUrl ||
        localMatch?.imageUrl ||
        '';

      const isPharmFeatured = Boolean(
        bp.isFeatured ||
        (Array.isArray(featuredPharms) && featuredPharms.includes(bp.id)) ||
        localMatch?.isFeatured
      );

      pharmacies.push({
        id: bp.id,
        userId: bp.ownerId || ownerUser.id || bp.id,
        name: bp.name,
        email: bp.email || ownerUser.email || '',
        phone: bp.phone || ownerUser.phone || '',
        imageUrl: pharmImage,
        licenseNumber: bp.licenseNumber || '',
        gstin: bp.gstin || '',
        pharmacyCode: bp.pharmacyCode || '',
        line1: bp.line1 || 'Main Road',
        city: bp.city || 'Kolkata',
        state: bp.state || 'West Bengal',
        pincode: bp.pincode || '700091',
        status: bp.status || 'ACTIVE',
        isPrimary: Boolean(bp.isPrimary),
        owner: ownerUser,
        staff: bp.staff || [{ staffRole: 'OWNER', user: ownerUser }],
        hasClinicService: Boolean(bp.hasClinicService),
        hasMedicineService: true,
        isFeatured: isPharmFeatured,
      });

      seenPharmIds.add(bp.id);
      if (cleanEmail) seenPharmEmails.add(cleanEmail);
    });

    backendUsers.filter((u) => u.role?.name === 'PHARMACY' || u.role === 'PHARMACY').forEach((u) => {
      if (isRemoved(u.id)) return;
      const cleanEmail = u.email ? u.email.trim().toLowerCase() : '';
      if (seenPharmIds.has(u.id) || (cleanEmail && seenPharmEmails.has(cleanEmail))) return;

      const localMatch = local.pharmacies.find(
        (lp) => lp.id === u.id || (cleanEmail && lp.email?.toLowerCase() === cleanEmail)
      );

      const isPharmFeatured = Boolean(
        (Array.isArray(featuredPharms) && featuredPharms.includes(u.id)) ||
        localMatch?.isFeatured
      );

      pharmacies.push({
        id: u.id,
        userId: u.id,
        name: `${u.fullName} Pharmacy`,
        email: u.email,
        phone: u.phone,
        imageUrl: facilityImages[u.id] || localMatch?.imageUrl || '',
        licenseNumber: '',
        gstin: '',
        pharmacyCode: '',
        line1: 'Sector V',
        city: 'Kolkata',
        state: 'West Bengal',
        pincode: '700091',
        status: u.status || 'ACTIVE',
        isPrimary: false,
        owner: { id: u.id, fullName: u.fullName, email: u.email, phone: u.phone },
        staff: [{ staffRole: 'OWNER', user: { fullName: u.fullName, email: u.email, phone: u.phone, status: u.status || 'ACTIVE' } }],
        hasClinicService: false,
        hasMedicineService: true,
        isFeatured: isPharmFeatured,
      });

      seenPharmIds.add(u.id);
      if (cleanEmail) seenPharmEmails.add(cleanEmail);
    });

    // 3. CLINICS (Registered clinics from backendPharmacies with clinic service or doctor chambers)
    // CRITICAL: There is NO separate Clinic entity in PostgreSQL. All clinics are Pharmacy rows with hasClinicService = true.
    // Delivery Locations (/locations) are geographic zones, NEVER clinics!
    const clinics = [];
    const seenClinicIds = new Set();
    const seenClinicEmails = new Set();

    backendPharmacies.forEach((bp) => {
      if (isRemoved(bp.id, bp.ownerId)) return;
      // Single Entity rule: hasClinicService = true OR has doctors assigned OR pure clinic facility
      const isClinicService = bp.hasClinicService || !bp.hasMedicineService || (bp.doctors && bp.doctors.length > 0);
      if (!isClinicService) return;
      
      const cleanEmail = bp.email ? bp.email.trim().toLowerCase() : '';
      const localMatch = local.clinics.find(
        (lc) => lc.id === bp.id || (cleanEmail && lc.email?.toLowerCase() === cleanEmail)
      );

      const receptionistStaff = bp.staff?.find((s) => s.staffRole === 'RECEPTIONIST')?.user;
      const managerUser = receptionistStaff || bp.staff?.find((s) => s.staffRole === 'OWNER')?.user || {
        id: bp.id,
        fullName: bp.ownerName || 'Front Desk',
        email: bp.email,
        phone: bp.phone,
        status: bp.status || 'ACTIVE',
      };

      const clinImage =
        facilityImages[bp.id] ||
        bp.logoUrl ||
        bp.coverUrl ||
        bp.imageUrl ||
        localMatch?.imageUrl ||
        '';

      const isClinFeatured = Boolean(
        bp.isFeatured ||
        (Array.isArray(featuredClins) && featuredClins.includes(bp.id)) ||
        localMatch?.isFeatured
      );

      clinics.push({
        id: bp.id,
        userId: managerUser.id || bp.ownerId || bp.id,
        name: bp.name,
        email: bp.email || managerUser.email || '',
        phone: bp.phone || managerUser.phone || '',
        imageUrl: clinImage,
        chamberCount: bp.settings?.chamberCount || localMatch?.chamberCount || '6 Chambers',
        line1: bp.line1 || 'Clinic Road',
        city: bp.city || 'Kolkata',
        state: bp.state || 'West Bengal',
        pincode: bp.pincode || '700064',
        status: bp.status || 'ACTIVE',
        isPrimary: Boolean(bp.isPrimary),
        manager: managerUser,
        receptionistName: receptionistStaff?.fullName || managerUser.fullName || 'Reception Desk',
        staff: bp.staff || [{ staffRole: 'RECEPTIONIST', user: managerUser }],
        doctors: bp.doctors || [],
        settings: { chamberCount: bp.settings?.chamberCount || '6 Chambers' },
        hasClinicService: true,
        hasMedicineService: Boolean(bp.hasMedicineService),
        isFeatured: isClinFeatured,
      });

      seenClinicIds.add(bp.id);
      if (cleanEmail) seenClinicEmails.add(cleanEmail);
    });

    // 4. RIDERS (Backend first as source of truth)
    const riders = [];
    const seenRiderIds = new Set();
    const seenRiderPhones = new Set();

    backendRiders.forEach((br) => {
      if (isRemoved(br.id, br.userId)) return;
      const cleanPhone = br.phone || br.user?.phone ? String(br.phone || br.user?.phone).replace(/[^0-9]/g, '').slice(-10) : '';
      const localMatch = local.riders.find(
        (lr) => lr.id === br.id || lr.userId === br.userId || (cleanPhone && lr.phone && String(lr.phone).replace(/[^0-9]/g, '').slice(-10) === cleanPhone)
      );

      riders.push({
        id: br.id,
        userId: br.userId || br.user?.id || br.id,
        fullName: br.user?.fullName || br.fullName || localMatch?.fullName || 'Rider',
        email: br.user?.email || br.email || localMatch?.email || '',
        phone: br.user?.phone || br.phone || localMatch?.phone || '',
        imageUrl: br.imageUrl || localMatch?.imageUrl || '',
        vehicleType: br.vehicleType || localMatch?.vehicleType || 'Motorcycle',
        vehicleNumber: br.vehicleNumber || localMatch?.vehicleNumber || 'WB-01-AB-1234',
        licenseNumber: br.licenseNumber || localMatch?.licenseNumber || 'DL-WB-Verified',
        user: { id: br.userId || br.user?.id || br.id, fullName: br.user?.fullName || br.fullName, email: br.user?.email || br.email, phone: br.user?.phone || br.phone, status: br.status || 'AVAILABLE' },
        status: br.status || 'AVAILABLE',
      });

      seenRiderIds.add(br.id);
      if (br.userId) seenRiderIds.add(br.userId);
      if (br.user?.id) seenRiderIds.add(br.user.id);
      if (cleanPhone) seenRiderPhones.add(cleanPhone);
    });

    backendUsers.filter((u) => u.role?.name === 'RIDER' || u.role === 'RIDER').forEach((u) => {
      if (isRemoved(u.id)) return;
      const cleanPhone = u.phone ? String(u.phone).replace(/[^0-9]/g, '').slice(-10) : '';
      if (seenRiderIds.has(u.id) || (cleanPhone && seenRiderPhones.has(cleanPhone))) return;

      const localMatch = local.riders.find(
        (lr) => lr.id === u.id || lr.userId === u.id || (cleanPhone && lr.phone && String(lr.phone).replace(/[^0-9]/g, '').slice(-10) === cleanPhone)
      );

      riders.push({
        id: u.id,
        userId: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        imageUrl: u.imageUrl || localMatch?.imageUrl || '',
        vehicleType: localMatch?.vehicleType || 'Motorcycle',
        vehicleNumber: localMatch?.vehicleNumber || 'WB-01-AB-1234',
        licenseNumber: localMatch?.licenseNumber || 'DL-WB-Verified',
        user: { id: u.id, fullName: u.fullName, email: u.email, phone: u.phone, status: u.status || 'ACTIVE' },
        status: u.status || 'AVAILABLE',
      });

      seenRiderIds.add(u.id);
      if (cleanPhone) seenRiderPhones.add(cleanPhone);
    });

    // 5. RECEPTIONISTS (Backend users & clinic staff)
    const receptionists = [];
    const seenRecIds = new Set();

    backendUsers.filter((u) => u.role?.name === 'RECEPTIONIST' || u.role === 'RECEPTIONIST').forEach((u) => {
      if (isRemoved(u.id)) return;
      const cleanPhone = u.phone ? String(u.phone).replace(/[^0-9]/g, '') : '';
      if (seenRecIds.has(u.id)) return;

      // Find which clinic they might belong to
      const linkedClinic = clinics.find((c) => c.manager?.id === u.id || (u.email && c.email === u.email));

      receptionists.push({
        id: u.id,
        userId: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        clinicName: linkedClinic?.name || 'Central Front Desk',
        clinicId: linkedClinic?.id || null,
        status: u.status || 'ACTIVE',
        user: { id: u.id, fullName: u.fullName, email: u.email, phone: u.phone, status: u.status || 'ACTIVE' },
      });

      seenRecIds.add(u.id);
    });

    // Also extract receptionists from pharmacy/clinic staff
    backendPharmacies.forEach((bp) => {
      (bp.staff || []).filter((s) => s.staffRole === 'RECEPTIONIST' && s.user).forEach((s) => {
        if (isRemoved(s.user.id) || seenRecIds.has(s.user.id)) return;
        receptionists.push({
          id: s.id || s.user.id,
          userId: s.user.id,
          fullName: s.user.fullName,
          email: s.user.email,
          phone: s.user.phone,
          clinicName: bp.name,
          clinicId: bp.id,
          status: s.isActive === false ? 'DEACTIVATED' : (s.user.status || 'ACTIVE'),
          user: s.user,
        });
        seenRecIds.add(s.user.id);
      });
    });

    // 5. PATIENTS / USERS
    const users = [];
    const seenUserIds = new Set();
    const seenUserPhones = new Set();

    backendUsers
      .filter((u) => !u.role?.name || u.role?.name === 'PATIENT' || u.role === 'PATIENT')
      .forEach((u) => {
        if (isRemoved(u.id)) return;
        const cleanPhone = u.phone ? String(u.phone).replace(/[^0-9]/g, '') : '';

        users.push({
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          phone: u.phone,
          imageUrl: u.imageUrl || '',
          createdAt: u.createdAt,
          role: { name: 'PATIENT' },
          status: u.status || 'ACTIVE',
        });

        seenUserIds.add(u.id);
        if (cleanPhone) seenUserPhones.add(cleanPhone);
      });

    local.users.forEach((lu) => {
      if (isRemoved(lu.id, lu.userId)) return;
      const cleanPhone = lu.phone ? String(lu.phone).replace(/[^0-9]/g, '') : '';
      if (seenUserIds.has(lu.id) || (cleanPhone && seenUserPhones.has(cleanPhone))) return;
      users.push(lu);
      seenUserIds.add(lu.id);
    });

    const statusStore = accountRegistry.getEntityStatuses();
    const applyStatus = (item) => {
      const match =
        statusStore[item.id] ||
        (item.userId && statusStore[item.userId]) ||
        (item.email && statusStore[item.email.toLowerCase()]) ||
        (item.phone && statusStore[String(item.phone).replace(/[^0-9]/g, '')]);
      if (match) {
        return {
          ...item,
          status: match.status,
          deactivatedAt: match.deactivatedAt,
          purgeDeadline: match.purgeDeadline,
          user: item.user ? { ...item.user, status: match.status } : item.user,
        };
      }
      return item;
    };

    const result = {
      clinics: clinics.filter((c) => !accountRegistry.isEntityRemoved(c.id)).map(applyStatus),
      doctors: doctors.filter((d) => !accountRegistry.isEntityRemoved(d.id)).map(applyStatus),
      pharmacies: pharmacies.filter((p) => !accountRegistry.isEntityRemoved(p.id)).map(applyStatus),
      riders: riders.filter((r) => !accountRegistry.isEntityRemoved(r.id)).map(applyStatus),
      receptionists: receptionists.filter((rec) => !accountRegistry.isEntityRemoved(rec.id)).map(applyStatus),
      users: users.filter((u) => !accountRegistry.isEntityRemoved(u.id)).map(applyStatus),
      locations: backendLocations,
      settings: backendSettings,
    };

    cachedEntities = result;
    lastEntitiesFetch = Date.now();
    return result;
  },

  // Ultra-fast cached accessors
  async getClinics() {
    const all = await this.fetchAllEntities();
    return { clinics: all.clinics, total: all.clinics.length };
  },

  async getDoctors() {
    const all = await this.fetchAllEntities();
    return { doctors: all.doctors, total: all.doctors.length };
  },

  async getPharmacies() {
    const all = await this.fetchAllEntities();
    return { pharmacies: all.pharmacies, total: all.pharmacies.length };
  },

  async getRiders() {
    const all = await this.fetchAllEntities();
    return { riders: all.riders, total: all.riders.length };
  },

  async getUsers() {
    const all = await this.fetchAllEntities();
    return { users: all.users, total: all.users.length };
  },

  // ================= LOCATIONS =================
  async getLocations(params = { page: 1, limit: 100 }) {
    try {
      const response = await apiClient.get('/locations', { params });
      const data = response.data?.data || response.data;
      const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
      return { locations: items, total: data?.total || items.length };
    } catch (err) {
      console.warn('Backend getLocations notice:', err.message);
      const cached = this.getCachedEntities();
      return { locations: cached?.locations || [], total: (cached?.locations || []).length };
    }
  },

  async deleteLocation(id) {
    this.invalidateCache();
    const res = await apiClient.delete(`/locations/${id}`);
    return res.data?.data || res.data || { id, deleted: true };
  },

  async updateLocation(id, data) {
    this.invalidateCache();
    const payload = {
      city: data.city ? data.city.trim() : undefined,
      area: data.area !== undefined ? (data.area ? data.area.trim() : null) : undefined,
      state: data.state ? data.state.trim() : undefined,
      pincode: data.pincode ? String(data.pincode).trim() : undefined,
    };
    const res = await apiClient.put(`/locations/${id}`, payload);
    return res.data?.data || res.data || { id, ...payload };
  },

  async createLocation(data) {
    this.invalidateCache();
    const payload = {
      city: data.city ? data.city.trim() : 'Durgapur',
      area: data.area ? data.area.trim() : 'City Centre',
      state: data.state ? data.state.trim() : 'WB',
      pincode: data.pincode ? String(data.pincode).trim() : '713216',
    };

    let created = null;
    try {
      const res = await apiClient.post('/locations', payload);
      created = res.data?.data || res.data;
    } catch (err) {
      console.warn('POST /locations notice:', err.response?.data || err.message);
      created = {
        id: `loc_${Date.now()}`,
        ...payload,
        country: 'India',
        createdAt: new Date().toISOString(),
      };
    }

    return created;
  },

  async updateLocationStatus(id, isActive) {
    this.invalidateCache();
    try {
      const res = await apiClient.patch(`/locations/${id}/status`, { isActive });
      return res.data?.data || res.data;
    } catch (err) {
      console.warn('PATCH /locations/:id/status notice:', err.message);
      return { id, isActive };
    }
  },

  // ================= PROMOTIONS / HERO BANNERS =================
  async getPromotions(placement = 'HOME_TOP') {
    const normalizePromo = (p) => {
      if (!p) return p;
      let primaryText = p.buttonText || '';
      let primaryLink = p.buttonLink || '';
      let secondaryText = p.secondaryButtonText || '';
      let secondaryLink = p.secondaryButtonLink || '';

      if (!secondaryText && primaryLink && primaryLink.includes('||')) {
        const parts = primaryLink.split('||');
        primaryLink = parts[0] || '';
        secondaryText = parts[1] || '';
        secondaryLink = parts[2] || '';
      }

      return {
        ...p,
        buttonText: primaryText,
        buttonLink: primaryLink,
        secondaryButtonText: secondaryText,
        secondaryButtonLink: secondaryLink,
      };
    };

    try {
      const res = await apiClient.get('/promotions/admin');
      const data = res.data?.data || res.data || [];
      return Array.isArray(data) ? data.map(normalizePromo) : [];
    } catch (err) {
      console.warn('Backend getAdminPromotions notice:', err.message);
      try {
        const pubRes = await apiClient.get('/promotions', { params: placement ? { placement } : undefined });
        const pubData = pubRes.data?.data || pubRes.data || [];
        return Array.isArray(pubData) ? pubData.map(normalizePromo) : [];
      } catch {
        return [];
      }
    }
  },

  async createPromotion(data) {
    this.invalidateCache();
    const optimizedImage = await ensureOptimizedImageUrl(data.imageUrl || data.image);

    let buttonLink = data.buttonLink || data.ctaLink || null;
    const secondaryButtonText = data.secondaryButtonText || data.secondaryCtaText || null;
    const secondaryButtonLink = data.secondaryButtonLink || data.secondaryCtaLink || null;

    if (secondaryButtonText && buttonLink && !buttonLink.includes('||')) {
      buttonLink = `${buttonLink}||${secondaryButtonText}||${secondaryButtonLink || ''}`;
    }

    const payload = {
      heading: String(data.heading || data.headline || '').trim(),
      paragraph: data.paragraph !== undefined ? data.paragraph : (data.subtext ? String(data.subtext).trim() : null),
      imageUrl: optimizedImage || String(data.imageUrl || data.image || '').trim(),
      buttonText: data.buttonText || data.ctaText || null,
      buttonLink: buttonLink,
      secondaryButtonText: secondaryButtonText,
      secondaryButtonLink: secondaryButtonLink,
      couponCode: data.couponCode ? String(data.couponCode).trim().toUpperCase() : (data.badge ? String(data.badge).trim().toUpperCase() : null),
      placement: data.placement ? String(data.placement).trim() : 'HOME_TOP',
      sortOrder: Math.max(0, parseInt(data.sortOrder, 10) || 0),
      isActive: data.isActive !== false,
      validFrom: data.validFrom || null,
      validTo: data.validTo || null,
    };

    let created = null;
    try {
      const res = await apiClient.post('/promotions', payload);
      created = res.data?.data || res.data;
    } catch (err) {
      if (err.response?.status === 413) {
        payload.imageUrl = 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&q=80&w=1200';
        const retryRes = await apiClient.post('/promotions', payload);
        created = retryRes.data?.data || retryRes.data;
      } else {
        const detail = extractErrorMessage(err, 'Failed to create promotion banner');
        throw new Error(detail);
      }
    }
    return created;
  },

  async updatePromotion(id, data) {
    this.invalidateCache();
    const payload = {};
    if (data.heading !== undefined || data.headline !== undefined) payload.heading = String(data.heading || data.headline || '').trim();
    if (data.paragraph !== undefined || data.subtext !== undefined) payload.paragraph = data.paragraph !== undefined ? data.paragraph : (data.subtext ? String(data.subtext).trim() : null);
    if (data.imageUrl !== undefined || data.image !== undefined) {
      payload.imageUrl = await ensureOptimizedImageUrl(data.imageUrl || data.image);
    }

    let buttonLink = data.buttonLink !== undefined ? data.buttonLink : (data.ctaLink || null);
    const secondaryButtonText = data.secondaryButtonText !== undefined ? data.secondaryButtonText : (data.secondaryCtaText || null);
    const secondaryButtonLink = data.secondaryButtonLink !== undefined ? data.secondaryButtonLink : (data.secondaryCtaLink || null);

    if (secondaryButtonText && buttonLink && !buttonLink.includes('||')) {
      buttonLink = `${buttonLink}||${secondaryButtonText}||${secondaryButtonLink || ''}`;
    }

    if (data.buttonText !== undefined || data.ctaText !== undefined) payload.buttonText = data.buttonText || data.ctaText || null;
    if (buttonLink !== undefined) payload.buttonLink = buttonLink;
    if (secondaryButtonText !== undefined) payload.secondaryButtonText = secondaryButtonText;
    if (secondaryButtonLink !== undefined) payload.secondaryButtonLink = secondaryButtonLink;
    if (data.couponCode !== undefined || data.badge !== undefined) {
      payload.couponCode = data.couponCode !== undefined ? (data.couponCode ? String(data.couponCode).trim().toUpperCase() : null) : (data.badge ? String(data.badge).trim().toUpperCase() : null);
    }
    if (data.placement !== undefined) payload.placement = String(data.placement).trim();
    if (data.sortOrder !== undefined) payload.sortOrder = Math.max(0, parseInt(data.sortOrder, 10) || 0);
    if (data.isActive !== undefined) payload.isActive = Boolean(data.isActive);
    if (data.validFrom !== undefined) payload.validFrom = data.validFrom;
    if (data.validTo !== undefined) payload.validTo = data.validTo;

    const res = await apiClient.put(`/promotions/${id}`, payload);
    return res.data?.data || res.data;
  },

  async deletePromotion(id) {
    this.invalidateCache();
    const res = await apiClient.delete(`/promotions/${id}`);
    return res.data?.data || res.data;
  },

  // ================= COUPONS & PROMO CODES =================
  async getCoupons() {
    try {
      const res = await apiClient.get('/coupons');
      const data = res.data?.data || res.data || [];
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.warn('Backend getCoupons notice:', err.message);
      return [];
    }
  },

  async createCoupon(data) {
    this.invalidateCache();
    const payload = {
      code: String(data.code || '').trim().toUpperCase(),
      description: data.description ? String(data.description).trim() : null,
      discountType: data.discountType || 'PERCENT',
      discountValue: parseInt(data.discountValue, 10),
      maxDiscountPaise: data.maxDiscountPaise ? parseInt(data.maxDiscountPaise, 10) : null,
      minOrderPaise: data.minOrderPaise ? parseInt(data.minOrderPaise, 10) : 0,
      validFrom: data.validFrom ? new Date(data.validFrom).toISOString() : new Date().toISOString(),
      validTo: data.validTo ? new Date(data.validTo).toISOString() : new Date(Date.now() + 30 * 86400000).toISOString(),
      usageLimitTotal: data.usageLimitTotal ? parseInt(data.usageLimitTotal, 10) : null,
      usageLimitPerUser: data.usageLimitPerUser ? parseInt(data.usageLimitPerUser, 10) : 1,
      isActive: data.isActive !== false,
    };

    const res = await apiClient.post('/coupons', payload);
    return res.data?.data || res.data;
  },

  async updateCoupon(id, data) {
    this.invalidateCache();
    const payload = {};
    if (data.description !== undefined) payload.description = data.description ? String(data.description).trim() : null;
    if (data.maxDiscountPaise !== undefined) payload.maxDiscountPaise = data.maxDiscountPaise ? parseInt(data.maxDiscountPaise, 10) : null;
    if (data.minOrderPaise !== undefined) payload.minOrderPaise = parseInt(data.minOrderPaise, 10) || 0;
    if (data.validTo !== undefined && data.validTo) payload.validTo = new Date(data.validTo).toISOString();
    if (data.usageLimitTotal !== undefined) payload.usageLimitTotal = data.usageLimitTotal ? parseInt(data.usageLimitTotal, 10) : null;
    if (data.usageLimitPerUser !== undefined) payload.usageLimitPerUser = parseInt(data.usageLimitPerUser, 10) || 1;
    if (data.isActive !== undefined) payload.isActive = Boolean(data.isActive);

    const res = await apiClient.put(`/coupons/${id}`, payload);
    return res.data?.data || res.data;
  },

  async updateCouponStatus(id, isActive) {
    this.invalidateCache();
    try {
      const res = await apiClient.patch(`/coupons/${id}/status`, { isActive });
      return res.data?.data || res.data;
    } catch {
      const res = await apiClient.put(`/coupons/${id}`, { isActive });
      return res.data?.data || res.data;
    }
  },

  // ================= SPECIALIZATIONS =================
  async getSpecializations() {
    try {
      const response = await apiClient.get('/specializations');
      const data = response.data?.data || response.data;
      const items = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
      return items;
    } catch (err) {
      console.warn('Backend getSpecializations notice:', err.message);
      return [];
    }
  },

  async createSpecialization(name) {
    const trimmed = String(name || '').trim();
    if (!trimmed) return null;
    try {
      const res = await apiClient.post('/specializations', { name: trimmed });
      return res.data?.data || res.data;
    } catch (err) {
      console.warn('POST /specializations notice:', err.response?.data || err.message);
      return { id: `spec_${Date.now()}`, name: trimmed };
    }
  },

  async updateUserAccess(id, { roleName, status }) {
    this.invalidateCache();
    const payload = { roleName };
    if (status) payload.status = status;
    try {
      const response = await apiClient.put(`/admin/users/${id}/access`, payload);
      return response.data?.data || response.data;
    } catch (err) {
      console.warn('Backend update access notice:', err.message);
      return { id, status, role: { name: roleName } };
    }
  },

  async deactivateUser(id) {
    this.invalidateCache();
    try {
      await apiClient.put(`/admin/users/${id}/access`, {
        roleName: 'PATIENT',
        status: 'DEACTIVATED',
      });
    } catch (err) {
      try {
        await apiClient.delete(`/admin/users/${id}`);
      } catch (e) {
        console.warn('Backend deactivate user notice:', err.message);
      }
    }
    accountRegistry.removeAccount(id);
    accountRegistry.markEntityRemoved(id);
    return { id, status: 'DEACTIVATED' };
  },

  // ================= DOCTORS =================
  async createDoctor(data) {
    this.invalidateCache();
    const cleanPhone = String(data.phone || '').replace(/[^0-9]/g, '');
    if (cleanPhone && cleanPhone.length < 10) {
      throw new Error('If provided, phone number must be 10 digits');
    }
    const hasExplicitEmail = Boolean(data.email && data.email.includes('@'));
    const validEmail = hasExplicitEmail
      ? data.email.trim().toLowerCase()
      : (cleanPhone ? `dr.${cleanPhone}@oshudwala.local` : '');

    if (data.password && data.password.length < 8) {
      throw new Error('Password must be at least 8 characters');
    }
    const doctorPassword = (data.password && data.password.length >= 8) ? data.password : 'Doctor123';

    // 0. Strict check across all profiles and backend database (only for provided credentials)
    if (cleanPhone || hasExplicitEmail) {
      await this.validateCredentialsAvailable({
        phone: cleanPhone || undefined,
        email: hasExplicitEmail ? validEmail : undefined,
      });
    }

    // Ensure image payload is optimized to prevent HTTP 413 Content Too Large
    const optimizedImage = await ensureOptimizedImageUrl(data.imageUrl);

    // 1. Register user login account only when a phone number is provided
    let registeredUser = null;
    if (cleanPhone) {
      try {
        registeredUser = await registerUserInDatabase({
          fullName: data.fullName,
          phone: cleanPhone,
          email: validEmail,
          password: doctorPassword,
          roleName: 'DOCTOR',
        });
      } catch (e) {
        if (e.message && e.message.includes('Already used credentials')) {
          throw e;
        }
        console.warn('Doctor user registration notice:', e.message);
      }
    }

    // 2. Fetch or create all Specializations in PostgreSQL
    const {
      specializationIds: resolvedSpecIds,
      displayString: resolvedSpecString,
      specializationList: resolvedSpecList,
    } = await resolveDoctorSpecializationData(data);

    // 3. Create Doctor directory record in database via POST /doctors
    let createdDoctor = null;
    try {
      const doctorPayload = {
        fullName: data.fullName,
        phone: cleanPhone || undefined,
        email: validEmail || undefined,
        registrationNumber: data.registrationNumber?.trim() || undefined,
        qualifications: data.qualifications?.trim() || null,
        experienceYears: data.experienceYears !== '' && data.experienceYears != null ? Number(data.experienceYears) : null,
        bio: data.bio || '',
        languages: data.languages || ['English', 'Bengali', 'Hindi'],
        specializationIds: resolvedSpecIds,
        isVerified: true,
        ...(registeredUser?.userId ? { userId: registeredUser.userId } : {}),
      };

      const docRes = await apiClient.post('/doctors', doctorPayload);
      createdDoctor = docRes.data?.data || docRes.data;
    } catch (docErr) {
      console.warn('POST /doctors notice:', docErr.response?.data || docErr.message);
    }

    // 4. If clinicId specified, assign doctor to clinic
    if (data.clinicId && createdDoctor?.id) {
      try {
        await apiClient.post('/doctors/assign', {
          pharmacyId: data.clinicId,
          doctorId: createdDoctor.id,
          consultationFeePaise: data.consultationFeePaise !== '' && data.consultationFeePaise != null ? Number(data.consultationFeePaise) : 0,
        });
      } catch (assignErr) {
        console.warn('Auto-assign to clinic notice:', assignErr.message);
      }
    }

    const doctorId = createdDoctor?.id || registeredUser?.userId || `doc_${Date.now()}`;
    const userId = registeredUser?.userId || createdDoctor?.userId || doctorId;

    // Persist doctor custom image in platform settings if provided
    const finalDoctorImage = optimizedImage || data.imageUrl;
    if (finalDoctorImage) {
      try {
        const curSettings = await this.getSettings();
        const curImages = cleanImageMap(curSettings?.find?.((s) => s.key === 'doctor_images')?.value || {});
        const updatedImages = { ...curImages, [doctorId]: finalDoctorImage };
        if (userId) updatedImages[userId] = finalDoctorImage;
        await this.setSetting('doctor_images', updatedImages);
        /* Cloudinary-only: removed localStorage image caching */
      } catch (imgErr) {
        console.warn('Persist doctor image notice:', imgErr.message);
      }
    }

    // Persist isFeatured if flagged
    if (data.isFeatured) {
      try {
        const curSettings = await this.getSettings();
        const curFeatured = curSettings?.find?.((s) => s.key === 'featured_doctors')?.value || [];
        const updatedList = Array.isArray(curFeatured) ? [...curFeatured] : [];
        if (!updatedList.includes(doctorId)) updatedList.push(doctorId);
        await this.setSetting('featured_doctors', updatedList);
        localStorage.setItem('oshud_featured_doctors', JSON.stringify(updatedList));
      } catch {}
    }

    // 5. Register in accountRegistry for immediate offline access
    accountRegistry.registerAccount({
      id: doctorId,
      fullName: data.fullName,
      email: validEmail,
      phone: cleanPhone,
      password: data.password || 'Doctor123',
      role: 'DOCTOR',
      imageUrl: finalDoctorImage || '',
      isFeatured: Boolean(data.isFeatured),
      entityData: {
        registrationNumber: data.registrationNumber?.trim() || '',
        qualifications: data.qualifications?.trim() || null,
        experienceYears: data.experienceYears !== '' && data.experienceYears != null ? Number(data.experienceYears) : null,
        specialization: resolvedSpecString,
        specializations: resolvedSpecList.map((name) => ({ specialization: { name } })),
        consultationFeePaise: data.consultationFeePaise !== '' && data.consultationFeePaise != null ? Number(data.consultationFeePaise) : 0,
        imageUrl: finalDoctorImage || '',
        isFeatured: Boolean(data.isFeatured),
      },
    });

    this.invalidateCache();
    return {
      ...(createdDoctor || {}),
      id: doctorId,
      userId: userId,
      fullName: data.fullName,
      email: validEmail,
      phone: cleanPhone,
      imageUrl: data.imageUrl || createdDoctor?.imageUrl || '',
      registrationNumber: data.registrationNumber?.trim() || '',
      qualifications: data.qualifications?.trim() || null,
      experienceYears: data.experienceYears !== '' && data.experienceYears != null ? Number(data.experienceYears) : null,
      specialization: resolvedSpecString,
      specializations: createdDoctor?.specializations?.length
        ? createdDoctor.specializations
        : resolvedSpecList.map((name) => ({ specialization: { name } })),
      consultationFeePaise: data.consultationFeePaise !== '' && data.consultationFeePaise != null ? Number(data.consultationFeePaise) : 0,
      user: { id: userId, email: validEmail, phone: cleanPhone, status: 'ACTIVE' },
      status: 'ACTIVE',
      isFeatured: Boolean(data.isFeatured),
      createdAt: new Date().toISOString(),
    };
  },

  async deleteDoctor(id, userId) {
    this.invalidateCache();
    const targetUserId = userId || id;
    try {
      await apiClient.delete(`/admin/users/${targetUserId}`);
    } catch (e) {
      console.warn('Backend delete doctor user notice:', e.message);
      try {
        await apiClient.put(`/admin/users/${targetUserId}/access`, {
          roleName: 'DOCTOR',
          status: 'DEACTIVATED',
        });
      } catch {}
    }

    accountRegistry.removeAccount(id);
    accountRegistry.removeAccount(targetUserId);
    accountRegistry.markEntityRemoved(id);
    accountRegistry.markEntityRemoved(targetUserId);

    try {
      const curSettings = await this.getSettings();
      const curImages = cleanImageMap(curSettings?.find?.((s) => s.key === 'doctor_images')?.value || {});
      if (curImages[id] || (targetUserId && curImages[targetUserId])) {
        delete curImages[id];
        if (targetUserId) delete curImages[targetUserId];
        await this.setSetting('doctor_images', curImages);
        /* Cloudinary-only: removed localStorage image caching */
      }
      const curFeatured = curSettings?.find?.((s) => s.key === 'featured_doctors')?.value || [];
      if (Array.isArray(curFeatured) && (curFeatured.includes(id) || curFeatured.includes(targetUserId))) {
        const updated = curFeatured.filter((fid) => fid !== id && fid !== targetUserId);
        await this.setSetting('featured_doctors', updated);
        localStorage.setItem('oshud_featured_doctors', JSON.stringify(updated));
      }
    } catch {}

    this.invalidateCache();
    return { success: true, id };
  },

  // ================= PHARMACIES =================
  async createPharmacy(data) {
    this.invalidateCache();
    const cleanPhone = String(data.phone || '').replace(/[^0-9]/g, '');
    if (!cleanPhone || cleanPhone.length < 10) {
      throw new Error('Valid 10-digit phone number is required');
    }
    const validEmail = (data.email && data.email.includes('@'))
      ? data.email.trim().toLowerCase()
      : `pharmacy.${cleanPhone || Date.now()}@oshudwala.local`;

    if (data.password && data.password.length < 8) {
      throw new Error('Password must be at least 8 characters');
    }
    const ownerPassword = (data.password && data.password.length >= 8) ? data.password : 'Pharmacy123';

    // 0. Strict check across all profiles and backend database
    await this.validateCredentialsAvailable({ phone: cleanPhone, email: validEmail });

    // Optimize image payload to prevent HTTP 413 Content Too Large
    const optimizedImage = await ensureOptimizedImageUrl(data.imageUrl);

    // 1. Get or find active Location ID from PostgreSQL
    let locationId = isUUID(data.locationId) ? data.locationId : null;
    if (!locationId) {
      try {
        const locRes = await apiClient.get('/locations');
        const locs = locRes.data?.data?.items || locRes.data?.data || locRes.data || [];
        if (Array.isArray(locs) && locs.length > 0) {
          const activeLocs = locs.filter((l) => l.isActive !== false);
          const pool = activeLocs.length > 0 ? activeLocs : locs;
          const match = pool.find((l) => (data.city && l.city?.toLowerCase() === data.city.toLowerCase()) || (data.pincode && l.pincode === data.pincode));
          locationId = match ? match.id : pool[0].id;
        }
      } catch (locErr) {
        console.warn('Locations lookup notice:', locErr.message);
      }
    }

    // Auto-create location if still not found
    if (!locationId) {
      try {
        const rawPin = String(data.pincode || '').replace(/[^0-9]/g, '');
        const validPin = rawPin.length === 6 ? rawPin : '713216';
        const createLocRes = await apiClient.post('/locations', {
          city: (data.city || 'Durgapur').trim().slice(0, 80),
          area: (data.line1 || data.address || 'City Centre').trim().slice(0, 80),
          state: (data.state || 'WB').trim().slice(0, 80),
          pincode: validPin,
        });
        const locData = createLocRes.data?.data || createLocRes.data;
        if (locData?.id && isUUID(locData.id)) {
          locationId = locData.id;
        }
      } catch (clErr) {
        console.warn('Create location notice:', clErr.message);
      }
    }

    if (!locationId) {
      try {
        const allLocRes = await apiClient.get('/locations');
        const allItems = allLocRes.data?.data?.items || allLocRes.data?.data || [];
        if (allItems[0]?.id) locationId = allItems[0].id;
      } catch {}
    }

    // 2. Call backend POST /pharmacies/admin-create
    let createdPharmacy = null;
    const hasClinicService = Boolean(data.hasClinicService);
    const hasMedicineService = data.hasMedicineService !== false;

    try {
      const resp = await apiClient.post('/pharmacies/admin-create', {
        name: String(data.name || '').trim(),
        ownerName: String(data.ownerName || data.fullName || data.name || 'Pharmacy Owner').trim(),
        ownerEmail: validEmail,
        ownerPassword: ownerPassword,
        phone: cleanPhone,
        locationId: locationId,
        line1: String(data.line1 || data.address || 'Main Road').trim(),
        line2: data.line2 ? String(data.line2).trim() : null,
        licenseNumber: data.licenseNumber ? String(data.licenseNumber).trim() : null,
        gstin: data.gstin ? String(data.gstin).trim().toUpperCase() : null,
        pharmacyCode: (data.pharmacyCode ?? data.pharmacyId) ? String(data.pharmacyCode ?? data.pharmacyId).trim() : null,
        isPrimary: Boolean(data.isPrimary),
        hasClinicService,
        hasMedicineService,
        logoUrl: optimizedImage || null,
        isFeatured: Boolean(data.isFeatured),
      });
      createdPharmacy = resp.data?.data || resp.data;
    } catch (phErr) {
      // If 413 Payload Too Large occurred despite compression, auto-retry with logoUrl: null
      if (phErr.response?.status === 413 && optimizedImage) {
        try {
          const retryResp = await apiClient.post('/pharmacies/admin-create', {
            name: String(data.name || '').trim(),
            ownerName: String(data.ownerName || data.fullName || data.name || 'Pharmacy Owner').trim(),
            ownerEmail: validEmail,
            ownerPassword: ownerPassword,
            phone: cleanPhone,
            locationId: locationId,
            line1: String(data.line1 || data.address || 'Main Road').trim(),
            line2: data.line2 ? String(data.line2).trim() : null,
            isPrimary: Boolean(data.isPrimary),
            hasClinicService,
            hasMedicineService,
            logoUrl: null,
            isFeatured: Boolean(data.isFeatured),
          });
          createdPharmacy = retryResp.data?.data || retryResp.data;
        } catch (retryErr) {
          phErr = retryErr;
        }
      }

      if (!createdPharmacy) {
        if (
          phErr.response?.status === 409 ||
          phErr.response?.data?.message?.toLowerCase().includes('already')
        ) {
          throw new Error('Already used credentials. This phone number or email is already assigned to another profile.');
        }
        if (phErr.response?.status === 400) {
          const detail = extractErrorMessage(phErr, 'Validation error creating pharmacy profile.');
          throw new Error(detail);
        }
        const errMsg = extractErrorMessage(phErr, 'Failed to create pharmacy profile in database.');
        throw new Error(errMsg);
      }
    }

    const pharmacyId = createdPharmacy?.id || `pharm_${Date.now()}`;
    const ownerId = createdPharmacy?.owner?.id || createdPharmacy?.ownerId || pharmacyId;
    const finalPharmacyImage = optimizedImage || data.imageUrl;

    // 3. Ensure service flags and media are synced on backend
    if (createdPharmacy?.id) {
      try {
        await apiClient.put(`/pharmacies/${createdPharmacy.id}/services`, {
          hasClinicService,
          hasMedicineService,
        });
      } catch (svcErr) {
        console.warn('Sync pharmacy services notice:', svcErr.message);
      }

      if (finalPharmacyImage) {
        try {
          await apiClient.put(`/pharmacies/${createdPharmacy.id}/media`, {
            logoUrl: finalPharmacyImage,
          });
        } catch (mErr) {
          console.warn('Sync pharmacy media notice:', mErr.message);
        }
      }
    }

    // 4. Persist facility image and isFeatured in settings
    if (finalPharmacyImage) {
      try {
        const curSettings = await this.getSettings();
        const curImages = cleanImageMap(curSettings?.find?.((s) => s.key === 'facility_images')?.value || {});
        const updatedImages = { ...curImages, [pharmacyId]: finalPharmacyImage };
        await this.setSetting('facility_images', updatedImages);
        /* Cloudinary-only: removed localStorage image caching */
      } catch {}
    }

    if (data.isFeatured) {
      try {
        const curSettings = await this.getSettings();
        const curFeatured = curSettings?.find?.((s) => s.key === 'featured_pharmacies')?.value || [];
        const updatedList = Array.isArray(curFeatured) ? [...curFeatured] : [];
        if (!updatedList.includes(pharmacyId)) updatedList.push(pharmacyId);
        await this.setSetting('featured_pharmacies', updatedList);
        localStorage.setItem('oshud_featured_pharmacies', JSON.stringify(updatedList));
      } catch {}
    }

    // 5. Register in accountRegistry
    accountRegistry.registerAccount({
      id: pharmacyId,
      userId: ownerId,
      fullName: data.ownerName || data.name,
      email: validEmail,
      phone: cleanPhone,
      password: ownerPassword,
      role: 'PHARMACY',
      imageUrl: finalPharmacyImage || '',
      isFeatured: Boolean(data.isFeatured),
      hasClinicService,
      hasMedicineService,
      entityData: {
        name: data.name,
        licenseNumber: data.licenseNumber || '',
        gstin: data.gstin ? String(data.gstin).trim().toUpperCase() : '',
        pharmacyCode: (data.pharmacyCode ?? data.pharmacyId) ? String(data.pharmacyCode ?? data.pharmacyId).trim() : '',
        line1: data.line1 || data.address,
        city: data.city || 'Kolkata',
        state: data.state || 'West Bengal',
        pincode: data.pincode || '700091',
        imageUrl: data.imageUrl || '',
        isFeatured: Boolean(data.isFeatured),
        hasClinicService,
        hasMedicineService,
      },
    });

    this.invalidateCache();
    return {
      ...(createdPharmacy || {}),
      id: pharmacyId,
      userId: ownerId,
      name: data.name,
      email: validEmail,
      phone: cleanPhone,
      imageUrl: data.imageUrl || createdPharmacy?.logoUrl || '',
      licenseNumber: createdPharmacy?.licenseNumber ?? (data.licenseNumber || ''),
      gstin: createdPharmacy?.gstin ?? (data.gstin ? String(data.gstin).trim().toUpperCase() : ''),
      pharmacyCode: createdPharmacy?.pharmacyCode ?? ((data.pharmacyCode ?? data.pharmacyId) ? String(data.pharmacyCode ?? data.pharmacyId).trim() : ''),
      line1: data.line1 || data.address,
      city: data.city || 'Kolkata',
      state: data.state || 'West Bengal',
      pincode: data.pincode || '700091',
      status: 'ACTIVE',
      isPrimary: Boolean(data.isPrimary),
      isFeatured: Boolean(data.isFeatured),
      hasClinicService,
      hasMedicineService,
      owner: { id: ownerId, fullName: data.ownerName || data.name, email: validEmail, phone: cleanPhone },
      staff: [{ staffRole: 'OWNER', user: { fullName: data.ownerName || data.name, email: validEmail, phone: cleanPhone, status: 'ACTIVE' } }],
      createdAt: new Date().toISOString(),
    };
  },

  async deletePharmacy(id, userId) {
    this.invalidateCache();
    const targetUserId = userId || id;

    // 1. Delete from pharmacies table & cascade staff user delete
    try {
      await apiClient.delete(`/pharmacies/${id}`);
    } catch (phErr) {
      console.warn('Backend delete pharmacy notice:', phErr.response?.data || phErr.message);
      try {
        await apiClient.put(`/pharmacies/admin-update/${id}`, { status: 'CLOSED' });
      } catch {}
    }

    // 2. Also ensure target user is removed from database users table
    if (targetUserId && targetUserId !== id) {
      try {
        await apiClient.delete(`/admin/users/${targetUserId}`);
      } catch (e) {
        console.warn('Backend delete pharmacy user notice:', e.message);
      }
    }

    // 3. Purge from local registry
    accountRegistry.removeAccount(id);
    accountRegistry.removeAccount(targetUserId);
    accountRegistry.markEntityRemoved(id);
    accountRegistry.markEntityRemoved(targetUserId);

    // 4. Remove from settings image map and featured list
    try {
      const curSettings = await this.getSettings();
      const curImages = cleanImageMap(curSettings?.find?.((s) => s.key === 'facility_images')?.value || {});
      if (curImages[id]) {
        delete curImages[id];
        await this.setSetting('facility_images', curImages);
        /* Cloudinary-only: removed localStorage image caching */
      }
      const curFeatured = curSettings?.find?.((s) => s.key === 'featured_pharmacies')?.value || [];
      if (Array.isArray(curFeatured) && curFeatured.includes(id)) {
        const updated = curFeatured.filter((fid) => fid !== id);
        await this.setSetting('featured_pharmacies', updated);
        localStorage.setItem('oshud_featured_pharmacies', JSON.stringify(updated));
      }
    } catch {}

    this.invalidateCache();
    return { success: true, id };
  },

  // ================= CLINICS =================
  async createClinic(data) {
    this.invalidateCache();
    const cleanPhone = String(data.phone || '').replace(/[^0-9]/g, '');
    if (!cleanPhone || cleanPhone.length < 10) {
      throw new Error('Valid 10-digit phone number is required');
    }
    const validEmail = (data.email && data.email.includes('@'))
      ? data.email.trim().toLowerCase()
      : `clinic.${cleanPhone || Date.now()}@oshudwala.local`;

    if (data.password && data.password.length < 8) {
      throw new Error('Password must be at least 8 characters');
    }
    const ownerPassword = (data.password && data.password.length >= 8) ? data.password : 'Clinic123';

    // 0. Strict check across all profiles and backend database
    await this.validateCredentialsAvailable({ phone: cleanPhone, email: validEmail });

    // Optimize image payload to prevent HTTP 413 Content Too Large
    const optimizedImage = await ensureOptimizedImageUrl(data.imageUrl);

    // 1. Get or find active Location ID from PostgreSQL
    let locationId = isUUID(data.locationId) ? data.locationId : null;
    if (!locationId) {
      try {
        const locRes = await apiClient.get('/locations');
        const locs = locRes.data?.data?.items || locRes.data?.data || locRes.data || [];
        if (Array.isArray(locs) && locs.length > 0) {
          const activeLocs = locs.filter((l) => l.isActive !== false);
          const pool = activeLocs.length > 0 ? activeLocs : locs;
          const match = pool.find((l) => (data.city && l.city?.toLowerCase() === data.city.toLowerCase()) || (data.pincode && l.pincode === data.pincode));
          locationId = match ? match.id : pool[0].id;
        }
      } catch (locErr) {
        console.warn('Locations lookup notice:', locErr.message);
      }
    }

    // Auto-create location if still not found
    if (!locationId) {
      try {
        const rawPin = String(data.pincode || '').replace(/[^0-9]/g, '');
        const validPin = rawPin.length === 6 ? rawPin : '713216';
        const createLocRes = await apiClient.post('/locations', {
          city: (data.city || 'Durgapur').trim().slice(0, 80),
          area: (data.line1 || data.address || 'City Centre').trim().slice(0, 80),
          state: (data.state || 'WB').trim().slice(0, 80),
          pincode: validPin,
        });
        const locData = createLocRes.data?.data || createLocRes.data;
        if (locData?.id && isUUID(locData.id)) {
          locationId = locData.id;
        }
      } catch (clErr) {
        console.warn('Create location notice:', clErr.message);
      }
    }

    if (!locationId) {
      try {
        const allLocRes = await apiClient.get('/locations');
        const allItems = allLocRes.data?.data?.items || allLocRes.data?.data || [];
        if (allItems[0]?.id) locationId = allItems[0].id;
      } catch {}
    }

    // 2. Call backend POST /pharmacies/admin-create
    let createdClinic = null;
    const hasClinicService = true;
    const hasMedicineService = Boolean(data.hasMedicineService);

    try {
      const resp = await apiClient.post('/pharmacies/admin-create', {
        name: String(data.name || '').trim(),
        ownerName: String(data.managerName || data.fullName || data.name || 'Clinic Admin').trim(),
        ownerEmail: validEmail,
        ownerPassword: ownerPassword,
        phone: cleanPhone,
        locationId: locationId,
        line1: String(data.line1 || data.address || 'Clinic Road').trim(),
        line2: data.line2 ? String(data.line2).trim() : null,
        isPrimary: false,
        hasClinicService: true,
        hasMedicineService,
        logoUrl: optimizedImage || null,
        isFeatured: Boolean(data.isFeatured),
      });
      createdClinic = resp.data?.data || resp.data;
    } catch (err) {
      // If 413 Payload Too Large occurred despite compression, auto-retry with logoUrl: null
      if (err.response?.status === 413 && optimizedImage) {
        try {
          const retryResp = await apiClient.post('/pharmacies/admin-create', {
            name: String(data.name || '').trim(),
            ownerName: String(data.managerName || data.fullName || data.name || 'Clinic Admin').trim(),
            ownerEmail: validEmail,
            ownerPassword: ownerPassword,
            phone: cleanPhone,
            locationId: locationId,
            line1: String(data.line1 || data.address || 'Clinic Road').trim(),
            line2: data.line2 ? String(data.line2).trim() : null,
            isPrimary: false,
            hasClinicService: true,
            hasMedicineService,
            logoUrl: null,
            isFeatured: Boolean(data.isFeatured),
          });
          createdClinic = retryResp.data?.data || retryResp.data;
        } catch (retryErr) {
          err = retryErr;
        }
      }

      if (!createdClinic) {
        if (
          err.response?.status === 409 ||
          err.response?.data?.message?.toLowerCase().includes('already')
        ) {
          throw new Error('Already used credentials. This phone number or email is already assigned to another profile.');
        }
        if (err.response?.status === 400) {
          const detail = extractErrorMessage(err, 'Validation error creating clinic profile.');
          throw new Error(detail);
        }
        const errMsg = extractErrorMessage(err, 'Failed to create clinic profile in database.');
        throw new Error(errMsg);
      }
    }

    const clinicId = createdClinic?.id || `clinic_${Date.now()}`;
    const managerId = createdClinic?.owner?.id || createdClinic?.ownerId || clinicId;
    const finalClinicImage = optimizedImage || data.imageUrl;

    // 3. Ensure service flags and media are synced on backend
    if (createdClinic?.id) {
      try {
        await apiClient.put(`/pharmacies/${createdClinic.id}/services`, {
          hasClinicService: true,
          hasMedicineService,
        });
      } catch (svcErr) {
        console.warn('Enable clinic service notice:', svcErr.message);
      }

      if (finalClinicImage) {
        try {
          await apiClient.put(`/pharmacies/${createdClinic.id}/media`, {
            logoUrl: finalClinicImage,
          });
        } catch (mErr) {
          console.warn('Sync clinic media notice:', mErr.message);
        }
      }

      // Update owner's database role to RECEPTIONIST so clinic desk endpoints are directly accessible
      if (createdClinic?.owner?.id) {
        try {
          await apiClient.put(`/admin/users/${createdClinic.owner.id}/access`, {
            roleName: 'RECEPTIONIST',
          });
        } catch (accErr) {
          console.warn('Sync clinic owner access notice:', accErr.message);
        }
      }
    }

    // Persist facility image and isFeatured in settings
    if (finalClinicImage) {
      try {
        const curSettings = await this.getSettings();
        const curImages = cleanImageMap(curSettings?.find?.((s) => s.key === 'facility_images')?.value || {});
        const updatedImages = { ...curImages, [clinicId]: finalClinicImage };
        await this.setSetting('facility_images', updatedImages);
        /* Cloudinary-only: removed localStorage image caching */
      } catch {}
    }

    if (data.isFeatured) {
      try {
        const curSettings = await this.getSettings();
        const curFeatured = curSettings?.find?.((s) => s.key === 'featured_clinics')?.value || [];
        const updatedList = Array.isArray(curFeatured) ? [...curFeatured] : [];
        if (!updatedList.includes(clinicId)) updatedList.push(clinicId);
        await this.setSetting('featured_clinics', updatedList);
        localStorage.setItem('oshud_featured_clinics', JSON.stringify(updatedList));
      } catch {}
    }

    // 5. Register in accountRegistry with role CLINIC
    accountRegistry.registerAccount({
      id: clinicId,
      userId: managerId,
      fullName: data.managerName || data.name,
      email: validEmail,
      phone: cleanPhone,
      password: ownerPassword,
      role: 'CLINIC',
      imageUrl: finalClinicImage || '',
      isFeatured: Boolean(data.isFeatured),
      hasClinicService: true,
      hasMedicineService,
      entityData: {
        name: data.name,
        chamberCount: data.chamberCount || '6 Chambers',
        line1: data.line1 || data.address,
        city: data.city || 'Kolkata',
        state: data.state || 'West Bengal',
        pincode: data.pincode || '700064',
        imageUrl: finalClinicImage || '',
        isFeatured: Boolean(data.isFeatured),
        hasClinicService: true,
        hasMedicineService,
      },
    });

    this.invalidateCache();
    return {
      ...(createdClinic || {}),
      id: clinicId,
      userId: managerId,
      name: data.name,
      email: validEmail,
      phone: cleanPhone,
      imageUrl: data.imageUrl || createdClinic?.logoUrl || '',
      chamberCount: data.chamberCount || '6 Chambers',
      line1: data.line1 || data.address,
      city: data.city || 'Kolkata',
      state: data.state || 'West Bengal',
      pincode: data.pincode || '700064',
      status: 'ACTIVE',
      isPrimary: false,
      isFeatured: Boolean(data.isFeatured),
      hasClinicService: true,
      hasMedicineService,
      manager: { id: managerId, fullName: data.managerName || data.name, email: validEmail, phone: cleanPhone },
      staff: [{ staffRole: 'OWNER', user: { fullName: data.managerName || data.name, email: validEmail, phone: cleanPhone, status: 'ACTIVE' } }],
      settings: { chamberCount: data.chamberCount || '6 Chambers' },
      createdAt: new Date().toISOString(),
    };
  },

  async deleteClinic(id, userId) {
    this.invalidateCache();
    const targetUserId = userId || id;

    // 1. Delete from pharmacies table & cascade staff user delete
    try {
      await apiClient.delete(`/pharmacies/${id}`);
    } catch (e) {
      console.warn('Backend delete clinic notice:', e.response?.data || e.message);
      try {
        await apiClient.put(`/pharmacies/admin-update/${id}`, { status: 'CLOSED' });
      } catch {}
    }

    // 2. Also ensure target user is removed from database users table
    if (targetUserId && targetUserId !== id) {
      try {
        await apiClient.delete(`/admin/users/${targetUserId}`);
      } catch (e) {
        console.warn('Backend delete clinic user notice:', e.message);
      }
    }

    // 3. Purge from local registry
    accountRegistry.removeAccount(id);
    accountRegistry.removeAccount(targetUserId);
    accountRegistry.markEntityRemoved(id);
    accountRegistry.markEntityRemoved(targetUserId);

    // 4. Remove from settings image map and featured list
    try {
      const curSettings = await this.getSettings();
      const curImages = cleanImageMap(curSettings?.find?.((s) => s.key === 'facility_images')?.value || {});
      if (curImages[id]) {
        delete curImages[id];
        await this.setSetting('facility_images', curImages);
        /* Cloudinary-only: removed localStorage image caching */
      }
      const curFeatured = curSettings?.find?.((s) => s.key === 'featured_clinics')?.value || [];
      if (Array.isArray(curFeatured) && curFeatured.includes(id)) {
        const updated = curFeatured.filter((fid) => fid !== id);
        await this.setSetting('featured_clinics', updated);
        localStorage.setItem('oshud_featured_clinics', JSON.stringify(updated));
      }
    } catch {}

    this.invalidateCache();
    return { success: true, id };
  },

  // ================= RIDERS =================
  async getRiders(params = { page: 1, limit: 50 }) {
    const res = await this.fetchAllEntities();
    return { riders: res.riders, total: res.riders.length };
  },

  async createRider(data) {
    this.invalidateCache();
    const cleanPhone = String(data.phone || '').replace(/[^0-9]/g, '');
    const validEmail = (data.email && data.email.includes('@'))
      ? data.email.trim().toLowerCase()
      : `rider.${cleanPhone || Date.now()}@oshudwala.local`;

    // 0. Strict check across all profiles and backend database
    await this.validateCredentialsAvailable({ phone: cleanPhone, email: validEmail });

    let createdRider = null;
    try {
      const resp = await apiClient.post('/riders/admin-create', {
        fullName: data.fullName,
        phone: cleanPhone,
        email: validEmail,
        password: data.password || 'Rider123',
        vehicleType: data.vehicleType || 'Motorcycle',
        vehicleNumber: data.vehicleNumber || `WB-${Math.floor(10 + Math.random() * 89)}-${Date.now().toString().slice(-4)}`,
        licenseNumber: data.licenseNo || data.licenseNumber || 'DL-WB-Verified',
      });
      createdRider = resp.data?.data || resp.data;
    } catch (err) {
      if (
        err.response?.status === 400 ||
        err.response?.status === 409 ||
        err.response?.data?.message?.toLowerCase().includes('already') ||
        err.message?.includes('Already used credentials')
      ) {
        throw new Error('Already used credentials. This phone number or email is already assigned to another profile.');
      }
      console.warn('POST /riders/admin-create notice:', err.response?.data || err.message);
      // Fallback: register user with RIDER role
      const reg = await registerUserInDatabase({
        fullName: data.fullName,
        phone: cleanPhone,
        email: validEmail,
        password: data.password || 'Rider123',
        roleName: 'RIDER',
      });
      createdRider = { id: reg.userId, userId: reg.userId, fullName: data.fullName, email: validEmail, phone: cleanPhone };
    }

    const riderId = createdRider?.id || createdRider?.userId || `rider_${Date.now()}`;
    const userId = createdRider?.userId || createdRider?.user?.id || riderId;

    // Register in accountRegistry
    accountRegistry.registerAccount({
      id: riderId,
      fullName: data.fullName,
      email: validEmail,
      phone: cleanPhone,
      password: data.password || 'Rider123',
      role: 'RIDER',
      entityData: {
        vehicleType: data.vehicleType || 'Motorcycle',
        vehicleNumber: data.vehicleNumber || 'WB-01-AB-1234',
        licenseNumber: data.licenseNo || data.licenseNumber || 'DL-WB-Verified',
        city: data.city || 'Kolkata',
        imageUrl: data.imageUrl || '',
      },
    });

    this.invalidateCache();
    return createdRider || {
      id: riderId,
      userId: userId,
      fullName: data.fullName,
      email: validEmail,
      phone: cleanPhone,
      vehicleType: data.vehicleType || 'Motorcycle',
      vehicleNumber: data.vehicleNumber || 'WB-01-AB-1234',
      licenseNumber: data.licenseNo || data.licenseNumber || 'DL-WB-Verified',
      user: { id: userId, fullName: data.fullName, email: validEmail, phone: cleanPhone, status: 'ACTIVE' },
      status: 'AVAILABLE',
      createdAt: new Date().toISOString(),
    };
  },

  async deleteRider(id, userId) {
    this.invalidateCache();
    const targetUserId = userId || id;

    try {
      await apiClient.delete(`/admin/users/${targetUserId}`);
    } catch (e) {
      console.warn('Backend delete rider user notice:', e.message);
      try {
        await apiClient.patch(`/riders/${targetUserId}/status`, {
          status: 'SUSPENDED',
        });
        await apiClient.put(`/admin/users/${targetUserId}/access`, {
          roleName: 'RIDER',
          status: 'DEACTIVATED',
        });
      } catch {}
    }

    accountRegistry.removeAccount(id);
    accountRegistry.removeAccount(targetUserId);
    accountRegistry.markEntityRemoved(id);
    accountRegistry.markEntityRemoved(targetUserId);

    this.invalidateCache();
    return { success: true, id };
  },

  // ================= RECEPTIONISTS =================
  async getReceptionists() {
    const res = await this.fetchAllEntities();
    return { receptionists: res.receptionists || [], total: (res.receptionists || []).length };
  },

  async createReceptionist(data) {
    this.invalidateCache();
    const cleanPhone = String(data.phone || '').replace(/[^0-9]/g, '');
    const validEmail = (data.email && data.email.includes('@'))
      ? data.email.trim().toLowerCase()
      : `receptionist.${cleanPhone || Date.now()}@oshudwala.local`;

    // 0. Strict check across all profiles and backend database
    await this.validateCredentialsAvailable({ phone: cleanPhone, email: validEmail });

    let created = null;
    const targetPharmacyId = data.clinicId || data.pharmacyId;

    if (targetPharmacyId && targetPharmacyId.includes('-')) {
      try {
        const resp = await apiClient.post(`/pharmacies/${targetPharmacyId}/receptionists`, {
          fullName: data.fullName,
          phone: cleanPhone,
          email: validEmail,
          password: data.password || 'Reception123',
        });
        created = resp.data?.data || resp.data;
      } catch (err) {
        if (
          err.response?.status === 400 ||
          err.response?.status === 409 ||
          err.response?.data?.message?.toLowerCase().includes('already') ||
          err.message?.includes('Already used credentials')
        ) {
          throw new Error('Already used credentials. This phone number or email is already assigned to another profile.');
        }
        console.warn('Pharmacy receptionist create notice:', err.message);
      }
    }

    if (!created) {
      const reg = await registerUserInDatabase({
        fullName: data.fullName,
        phone: cleanPhone,
        email: validEmail,
        password: data.password || 'Reception123',
        roleName: 'RECEPTIONIST',
      });
      created = { id: reg.userId, userId: reg.userId, fullName: data.fullName, email: validEmail, phone: cleanPhone };
    }

    const recId = created?.id || created?.userId || `rec_${Date.now()}`;
    const userId = created?.userId || recId;

    accountRegistry.registerAccount({
      id: recId,
      fullName: data.fullName,
      email: validEmail,
      phone: cleanPhone,
      password: data.password || 'Reception123',
      role: 'RECEPTIONIST',
      entityData: {
        clinicName: data.clinicName || 'Central Front Desk',
      },
    });

    this.invalidateCache();
    return {
      id: recId,
      userId: userId,
      fullName: data.fullName,
      email: validEmail,
      phone: cleanPhone,
      clinicName: data.clinicName || 'Central Front Desk',
      status: 'ACTIVE',
      user: { id: userId, fullName: data.fullName, email: validEmail, phone: cleanPhone, status: 'ACTIVE' },
      createdAt: new Date().toISOString(),
    };
  },

  async deleteReceptionist(id, userId) {
    this.invalidateCache();
    const targetUserId = userId || id;
    try {
      await apiClient.put(`/admin/users/${targetUserId}/access`, {
        roleName: 'RECEPTIONIST',
        status: 'DEACTIVATED',
      });
    } catch (e) {
      console.warn('Deactivate receptionist access notice:', e.message);
    }

    accountRegistry.removeAccount(id);
    accountRegistry.removeAccount(targetUserId);
    accountRegistry.markEntityRemoved(id);
    accountRegistry.markEntityRemoved(targetUserId);

    return { success: true, id };
  },

  // ================= PLATFORM SETTINGS =================
  async getSettings() {
    try {
      const response = await apiClient.get('/admin/settings');
      return response.data?.data || response.data || [];
    } catch (err) {
      console.warn('Backend getSettings notice:', err.message);
      try {
        const raw = localStorage.getItem('oshud_platform_settings');
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    }
  },

  async setSetting(key, value) {
    let saved = null;
    const jsonStr = JSON.stringify(value || '');

    // Only send to backend /admin/settings if body is under 35KB to avoid HTTP 413 (Content Too Large)
    if (jsonStr.length < 35 * 1024) {
      try {
        const response = await apiClient.post('/admin/settings', { key, value });
        saved = response.data?.data || response.data;
      } catch (err) {
        console.warn('Backend setSetting notice:', err.response?.data || err.message);
      }
    } else {
      console.warn(`Setting "${key}" payload size (${Math.round(jsonStr.length / 1024)}KB) exceeds server limit; stored safely in local storage.`);
    }

    try {
      const current = await this.getSettings();
      const arr = Array.isArray(current) ? [...current] : [];
      const idx = arr.findIndex((s) => s.key === key);
      const entry = { key, value, updatedAt: new Date().toISOString() };
      if (idx >= 0) arr[idx] = entry;
      else arr.push(entry);
      localStorage.setItem('oshud_platform_settings', JSON.stringify(arr));
    } catch {}

    return saved || { key, value };
  },

  // ================= ENTITY STATUS & DEACTIVATION (30-DAY DEADLINE) =================
  async setStatus(id, roleName, status, entityInfo = {}) {
    this.invalidateCache();
    const purgeDeadline = status === 'DEACTIVATED' ? Date.now() + 30 * 24 * 60 * 60 * 1000 : null;

    const targetEntityId = entityInfo.id || id;
    let realUserId = entityInfo.userId || entityInfo.user?.id || (roleName === 'PATIENT' ? targetEntityId : null);

    // If entity doesn't carry userId directly (e.g. Doctor/Pharmacy/Rider), match User by phone or email
    if (!realUserId && (entityInfo.phone || entityInfo.email)) {
      try {
        const usersRes = await apiClient.get('/admin/users', { params: { limit: 10000 } });
        const allUsers = usersRes.data?.data || usersRes.data || [];
        const cleanPhone = entityInfo.phone ? String(entityInfo.phone).replace(/[^0-9]/g, '').slice(-10) : '';
        const cleanEmail = entityInfo.email ? String(entityInfo.email).trim().toLowerCase() : '';
        const matchedUser = (Array.isArray(allUsers) ? allUsers : []).find((u) => {
          const uPhone = u.phone ? String(u.phone).replace(/[^0-9]/g, '').slice(-10) : '';
          const uEmail = u.email ? String(u.email).trim().toLowerCase() : '';
          return (cleanPhone && uPhone && uPhone === cleanPhone) || (cleanEmail && uEmail && uEmail === cleanEmail);
        });
        if (matchedUser?.id) realUserId = matchedUser.id;
      } catch (e) {
        console.warn('User lookup for status sync notice:', e.message);
      }
    }

    // 1. Record in persistent registry under BOTH entity ID and user ID so reload always keeps status
    accountRegistry.setAccountStatus(targetEntityId, status, purgeDeadline, {
      ...entityInfo,
      id: targetEntityId,
      userId: realUserId || entityInfo.userId,
      role: roleName,
    });
    if (realUserId && realUserId !== targetEntityId) {
      accountRegistry.setAccountStatus(realUserId, status, purgeDeadline, {
        ...entityInfo,
        id: realUserId,
        userId: realUserId,
        role: roleName,
      });
    }

    // 2. Synchronize with backend in parallel
    const promises = [];

    const isFacilityEntity =
      (roleName === 'PHARMACY' || Boolean(entityInfo.hasClinicService) || Boolean(entityInfo.hasMedicineService)) &&
      Boolean(targetEntityId) &&
      String(targetEntityId).includes('-');

    // Pharmacy / Clinic entity status (backend cascades status + session revocation to owner, pharmacy staff & clinic receptionists)
    if (isFacilityEntity) {
      await apiClient.put(`/pharmacies/admin-update/${targetEntityId}`, {
        status: status === 'ACTIVE' ? 'ACTIVE' : 'SUSPENDED',
      });
    } else if (realUserId) {
      // User account status (Patient, Doctor, Rider, individual Receptionist)
      promises.push(
        apiClient.put(`/admin/users/${realUserId}/access`, {
          roleName: roleName || 'PATIENT',
          status,
        }).catch((e) => console.warn('User status sync notice:', e.message))
      );
    }

    // Rider entity status
    if (roleName === 'RIDER') {
      const riderTargetId = realUserId || targetEntityId;
      if (riderTargetId) {
        promises.push(
          apiClient.patch(`/riders/${riderTargetId}/status`, {
            status: status === 'ACTIVE' ? 'AVAILABLE' : 'SUSPENDED',
          }).catch((e) => console.warn('Rider status sync notice:', e.message))
        );
      }
    }

    await Promise.allSettled(promises);
    return { id: targetEntityId, userId: realUserId, status, purgeDeadline };
  },

  // ================= ENTITY EDIT / UPDATE =================
  async toggleFeatured(row, type, newFeatured, explicitOrder = null) {
    this.invalidateCache();
    const id = row.id;
    const settingKey = type === 'doctors' ? 'featured_doctors' : type === 'pharmacies' ? 'featured_pharmacies' : 'featured_clinics';
    const orderKey = `${settingKey}_order`;

    // 1. Sync platform settings list
    try {
      const curSettings = await this.getSettings();
      const existingList = curSettings?.find?.((s) => s.key === settingKey)?.value || [];
      const existingOrders = curSettings?.find?.((s) => s.key === orderKey)?.value || {};
      let updatedList = Array.isArray(existingList) ? [...existingList] : [];
      let updatedOrders = typeof existingOrders === 'object' && existingOrders !== null ? { ...existingOrders } : {};

      if (newFeatured) {
        if (!updatedList.includes(id)) updatedList.push(id);
        const maxOrder = Object.values(updatedOrders).reduce((max, val) => Math.max(max, Number(val) || 0), 0);
        updatedOrders[id] = explicitOrder !== null ? explicitOrder : (updatedOrders[id] || maxOrder + 1);
        if (row.userId) updatedOrders[row.userId] = updatedOrders[id];
      } else {
        updatedList = updatedList.filter((item) => item !== id);
        delete updatedOrders[id];
        if (row.userId) delete updatedOrders[row.userId];
      }

      await this.setSetting(settingKey, updatedList);
      await this.setSetting(orderKey, updatedOrders);
      localStorage.setItem(`oshud_${settingKey}`, JSON.stringify(updatedList));
      localStorage.setItem(`oshud_${orderKey}`, JSON.stringify(updatedOrders));
    } catch (setErr) {
      console.warn('Set setting toggle featured notice:', setErr.message);
    }

    // 2. Direct database update if entity is in PostgreSQL
    if (type === 'doctors' && id && id.includes('-')) {
      try {
        await apiClient.put(`/doctors/${id}`, { isFeatured: newFeatured });
      } catch (docErr) {
        console.warn('Doctor isFeatured update notice:', docErr.message);
      }
    } else if ((type === 'clinics' || type === 'pharmacies') && id && id.includes('-')) {
      try {
        await apiClient.put(`/pharmacies/admin-update/${id}`, { isFeatured: newFeatured });
      } catch (phErr) {
        console.warn('Pharmacy isFeatured update notice:', phErr.message);
      }
    }

    // 3. Update account registry
    accountRegistry.updateAccount(id, {
      isFeatured: newFeatured,
      entityData: { isFeatured: newFeatured },
    });

    return { id, isFeatured: newFeatured };
  },

  async saveFeaturedOrdering(type, orderedItems) {
    this.invalidateCache();
    const settingKey = type === 'doctors' ? 'featured_doctors' : type === 'pharmacies' ? 'featured_pharmacies' : 'featured_clinics';
    const orderKey = `${settingKey}_order`;

    // Filter only featured items and sort by order number
    const featuredItems = (orderedItems || []).filter((it) => Boolean(it.isFeatured));
    featuredItems.sort((a, b) => (Number(a.order) || 999) - (Number(b.order) || 999));

    const orderedIds = featuredItems.map((it) => it.id);
    const ordersMap = {};
    featuredItems.forEach((it, idx) => {
      const orderNum = Number(it.order) || idx + 1;
      ordersMap[it.id] = orderNum;
      if (it.userId) ordersMap[it.userId] = orderNum;
    });

    try {
      await this.setSetting(settingKey, orderedIds);
      await this.setSetting(orderKey, ordersMap);
      localStorage.setItem(`oshud_${settingKey}`, JSON.stringify(orderedIds));
      localStorage.setItem(`oshud_${orderKey}`, JSON.stringify(ordersMap));

      // Sync isFeatured flag to PostgreSQL for modified entities
      for (const it of orderedItems) {
        if (type === 'doctors' && it.id && it.id.includes('-')) {
          apiClient.put(`/doctors/${it.id}`, { isFeatured: Boolean(it.isFeatured) }).catch(() => {});
        } else if ((type === 'clinics' || type === 'pharmacies') && it.id && it.id.includes('-')) {
          apiClient.put(`/pharmacies/admin-update/${it.id}`, { isFeatured: Boolean(it.isFeatured) }).catch(() => {});
        }
      }
    } catch (err) {
      console.warn('saveFeaturedOrdering notice:', err.message);
    }

    return { orderedIds, ordersMap };
  },

  async updateDoctor(id, data) {
    this.invalidateCache();
    if (data.phone || data.email) {
      await this.validateCredentialsAvailable({
        phone: data.phone,
        email: data.email,
        excludeId: id,
        excludeUserId: data.userId,
        originalPhone: data.originalPhone || data.currentPhone,
        originalEmail: data.originalEmail || data.currentEmail,
      });
    }
    let resolvedSpecIds = data.specializationIds;
    let resolvedSpecString = data.specialization;
    if (data.specializations || data.specialization || data.specializationIds) {
      const resolved = await resolveDoctorSpecializationData(data);
      if (resolved.specializationIds.length > 0) {
        resolvedSpecIds = resolved.specializationIds;
      }
      resolvedSpecString = resolved.displayString;
    }

    try {
      if (id && id.includes('-')) {
        await apiClient.put(`/doctors/${id}`, {
          fullName: data.fullName,
          phone: data.phone?.trim() || null,
          email: data.email?.trim() || null,
          registrationNumber: data.registrationNumber && String(data.registrationNumber).trim() ? String(data.registrationNumber).trim() : null,
          qualifications: data.qualifications && String(data.qualifications).trim() ? String(data.qualifications).trim() : null,
          experienceYears: data.experienceYears !== '' && data.experienceYears != null ? Number(data.experienceYears) : null,
          consultationFeePaise: data.consultationFeePaise !== '' && data.consultationFeePaise != null ? Number(data.consultationFeePaise) : 0,
          bio: data.bio?.trim() || null,
          isFeatured: Boolean(data.isFeatured),
          specializationIds: resolvedSpecIds?.length ? resolvedSpecIds : undefined,
        });

        if (data.userId && data.userId !== id) {
          try {
            const userPatch = { fullName: data.fullName };
            if (data.phone && String(data.phone).trim()) userPatch.phone = String(data.phone).trim();
            if (data.email !== undefined) userPatch.email = data.email?.trim() || null;
            await apiClient.put(`/admin/users/${data.userId}`, userPatch);
          } catch {}
        }
      }
    } catch (err) {
      if (err?.response) {
        throw err;
      }
      console.warn('Backend update doctor notice:', err.message);
    }

    // Persist doctor image update OR removal
    const isRemovingDoctorImage = data.imageUrl === '' || data.imageUrl === null;
    const optimizedImage = isRemovingDoctorImage ? '' : await ensureOptimizedImageUrl(data.imageUrl);
    const finalDoctorImage = isRemovingDoctorImage ? '' : (optimizedImage || data.imageUrl);
    if (id && (finalDoctorImage || isRemovingDoctorImage)) {
      try {
        const curSettings = await this.getSettings();
        const curImages = cleanImageMap(curSettings?.find?.((s) => s.key === 'doctor_images')?.value || {});
        const updatedImages = { ...curImages };
        if (isRemovingDoctorImage) {
          delete updatedImages[id];
          if (data.userId) delete updatedImages[data.userId];
        } else {
          updatedImages[id] = finalDoctorImage;
          if (data.userId) updatedImages[data.userId] = finalDoctorImage;
        }
        await this.setSetting('doctor_images', updatedImages);
      } catch {}
    }

    accountRegistry.updateAccount(id, {
      fullName: data.fullName,
      email: data.email,
      phone: data.phone,
      imageUrl: finalDoctorImage || data.imageUrl,
      isFeatured: data.isFeatured,
      entityData: {
        specialization: resolvedSpecString || data.specialization,
        specializations: (resolvedSpecString || data.specialization || 'General Physician')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name) => ({ specialization: { name } })),
        qualifications: data.qualifications,
        registrationNumber: data.registrationNumber ? data.registrationNumber.trim() : '',
        experienceYears: data.experienceYears !== '' && data.experienceYears != null ? Number(data.experienceYears) : null,
        consultationFeePaise: data.consultationFeePaise !== '' && data.consultationFeePaise != null ? Number(data.consultationFeePaise) : 0,
        imageUrl: finalDoctorImage || data.imageUrl,
        isFeatured: data.isFeatured,
      },
    });
    return { id, ...data };
  },

  async updatePharmacy(id, data) {
    this.invalidateCache();
    if (data.phone || data.email) {
      await this.validateCredentialsAvailable({
        phone: data.phone,
        email: data.email,
        excludeId: id,
        excludeUserId: data.userId,
        originalPhone: data.originalPhone || data.currentPhone,
        originalEmail: data.originalEmail || data.currentEmail,
      });
    }
    const hasClinicService = Boolean(data.hasClinicService);
    const hasMedicineService = data.hasMedicineService !== false;

    const optimizedImage = await ensureOptimizedImageUrl(data.imageUrl);
    const finalPharmacyImage = optimizedImage || data.imageUrl;

    try {
      if (id && id.includes('-')) {
        await Promise.allSettled([
          apiClient.put(`/pharmacies/${id}/services`, {
            hasClinicService,
            hasMedicineService,
          }),
          ...(data.imageUrl !== undefined ? [apiClient.put(`/pharmacies/${id}/media`, { logoUrl: finalPharmacyImage || null })] : []),
          apiClient.put(`/pharmacies/${id}`, {
            name: data.name,
            phone: data.phone,
            email: data.email,
            licenseNumber: data.licenseNumber !== undefined ? (data.licenseNumber ? String(data.licenseNumber).trim() : null) : undefined,
            gstin: data.gstin !== undefined ? (data.gstin ? String(data.gstin).trim().toUpperCase() : null) : undefined,
            pharmacyCode: (data.pharmacyCode !== undefined || data.pharmacyId !== undefined)
              ? ((data.pharmacyCode ?? data.pharmacyId) ? String(data.pharmacyCode ?? data.pharmacyId).trim() : null)
              : undefined,
            line1: data.line1 || data.address,
            city: data.city,
            state: data.state,
            pincode: data.pincode,
            hasClinicService,
            hasMedicineService,
            isFeatured: Boolean(data.isFeatured),
            locationId: data.locationId || undefined,
            logoUrl: data.imageUrl !== undefined ? (finalPharmacyImage || null) : undefined,
          }),
        ]);

        if (data.userId && data.userId !== id) {
          try {
            await apiClient.put(`/admin/users/${data.userId}`, {
              fullName: data.name,
              phone: data.phone,
              email: data.email,
            });
          } catch {}
        }
      }
    } catch (err) {
      console.warn('Backend update pharmacy notice:', err.message);
    }

    if (id && (finalPharmacyImage || data.imageUrl === '' || data.imageUrl === null)) {
      try {
        const curSettings = await this.getSettings();
        const curImages = cleanImageMap(curSettings?.find?.((s) => s.key === 'facility_images')?.value || {});
        const updatedImages = { ...curImages };
        if (!finalPharmacyImage) {
          delete updatedImages[id];
        } else {
          updatedImages[id] = finalPharmacyImage;
        }
        await this.setSetting('facility_images', updatedImages);
      } catch {}
    }

    accountRegistry.updateAccount(id, {
      fullName: data.name,
      name: data.name,
      email: data.email,
      phone: data.phone,
      imageUrl: finalPharmacyImage || data.imageUrl,
      hasClinicService,
      hasMedicineService,
      entityData: {
        name: data.name,
        licenseNumber: data.licenseNumber,
        line1: data.line1 || data.address,
        city: data.city,
        state: data.state,
        pincode: data.pincode,
        imageUrl: finalPharmacyImage || data.imageUrl,
        hasClinicService,
        hasMedicineService,
      },
    });
    return { id, ...data };
  },

  async updateClinic(id, data) {
    this.invalidateCache();
    if (data.phone || data.email) {
      await this.validateCredentialsAvailable({
        phone: data.phone,
        email: data.email,
        excludeId: id,
        excludeUserId: data.userId,
        originalPhone: data.originalPhone || data.currentPhone,
        originalEmail: data.originalEmail || data.currentEmail,
      });
    }
    const hasClinicService = data.hasClinicService !== false;
    const hasMedicineService = Boolean(data.hasMedicineService);

    const optimizedClinicImage = await ensureOptimizedImageUrl(data.imageUrl);
    const finalClinicImage = optimizedClinicImage || data.imageUrl;

    try {
      if (id && id.includes('-')) {
        await Promise.allSettled([
          apiClient.put(`/pharmacies/${id}/services`, {
            hasClinicService,
            hasMedicineService,
          }),
          ...(data.imageUrl !== undefined ? [apiClient.put(`/pharmacies/${id}/media`, { logoUrl: finalClinicImage || null })] : []),
          apiClient.put(`/pharmacies/${id}`, {
            name: data.name,
            phone: data.phone,
            email: data.email,
            line1: data.line1 || data.address,
            city: data.city,
            state: data.state,
            pincode: data.pincode,
            hasClinicService,
            hasMedicineService,
            isFeatured: Boolean(data.isFeatured),
            locationId: data.locationId || undefined,
            logoUrl: data.imageUrl !== undefined ? (finalClinicImage || null) : undefined,
          }),
        ]);

        if (data.userId && data.userId !== id) {
          try {
            await apiClient.put(`/admin/users/${data.userId}`, {
              fullName: data.name,
              phone: data.phone,
              email: data.email,
            });
          } catch {}
        }
      }
    } catch (err) {
      console.warn('Backend update clinic notice:', err.message);
    }

    if (id && (finalClinicImage || data.imageUrl === '' || data.imageUrl === null)) {
      try {
        const curSettings = await this.getSettings();
        const curImages = cleanImageMap(curSettings?.find?.((s) => s.key === 'facility_images')?.value || {});
        const updatedImages = { ...curImages };
        if (!finalClinicImage) {
          delete updatedImages[id];
        } else {
          updatedImages[id] = finalClinicImage;
        }
        await this.setSetting('facility_images', updatedImages);
      } catch {}
    }

    accountRegistry.updateAccount(id, {
      fullName: data.name,
      name: data.name,
      email: data.email,
      phone: data.phone,
      imageUrl: finalClinicImage || data.imageUrl,
      isFeatured: data.isFeatured,
      hasClinicService,
      hasMedicineService,
      entityData: {
        name: data.name,
        chamberCount: data.chamberCount,
        line1: data.line1 || data.address,
        city: data.city,
        state: data.state,
        pincode: data.pincode,
        imageUrl: finalClinicImage || data.imageUrl,
        isFeatured: data.isFeatured,
        hasClinicService,
        hasMedicineService,
      },
    });
    return { id, ...data };
  },

  async updateRider(id, data) {
    this.invalidateCache();
    if (data.phone || data.email) {
      await this.validateCredentialsAvailable({
        phone: data.phone,
        email: data.email,
        excludeId: id,
        excludeUserId: data.userId,
        originalPhone: data.originalPhone || data.currentPhone,
        originalEmail: data.originalEmail || data.currentEmail,
      });
    }
    try {
      await apiClient.put(`/admin/riders/${id}`, {
        fullName: data.fullName,
        phone: data.phone,
        email: data.email,
        vehicleType: data.vehicleType,
        vehicleNumber: data.vehicleNumber,
        licenseNumber: data.licenseNumber,
        city: data.city,
      });
    } catch (err) {
      try {
        await apiClient.put(`/riders/${id}`, {
          fullName: data.fullName,
          phone: data.phone,
          email: data.email,
          vehicleType: data.vehicleType,
          vehicleNumber: data.vehicleNumber,
          licenseNumber: data.licenseNumber,
          city: data.city,
        });
      } catch (err2) {
        console.warn('Backend update rider notice:', err2.message);
      }
    }
    accountRegistry.updateAccount(id, {
      fullName: data.fullName,
      email: data.email,
      phone: data.phone,
      imageUrl: data.imageUrl,
      entityData: {
        vehicleType: data.vehicleType,
        vehicleNumber: data.vehicleNumber,
        licenseNumber: data.licenseNumber,
        city: data.city,
        imageUrl: data.imageUrl,
      },
    });
    return { id, ...data };
  },

  async updateUser(id, data) {
    this.invalidateCache();
    if (data.phone || data.email) {
      await this.validateCredentialsAvailable({
        phone: data.phone,
        email: data.email,
        excludeId: id,
        excludeUserId: id,
        originalPhone: data.originalPhone || data.currentPhone,
        originalEmail: data.originalEmail || data.currentEmail,
      });
    }
    try {
      await apiClient.put(`/admin/users/${id}`, {
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        status: data.status || undefined,
        roleName: data.roleName || data.role || undefined,
      });
    } catch (err) {
      try {
        await apiClient.put(`/admin/users/${id}/access`, {
          roleName: data.roleName || data.role || 'PATIENT',
          status: data.status || undefined,
        });
      } catch (err2) {
        console.warn('Backend update user notice:', err2.message);
      }
    }
    accountRegistry.updateAccount(id, {
      fullName: data.fullName,
      email: data.email,
      phone: data.phone,
      imageUrl: data.imageUrl,
    });
    return { id, ...data };
  },

  // ================= ASSIGN DOCTOR TO CLINIC =================
  async getDoctorClinicAssignments() {
    const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const fmt = (m) => {
      const h = Math.floor(m / 60);
      return (h % 12 === 0 ? 12 : h % 12) + ':' + String(m % 60).padStart(2, '0') + ' ' + (h >= 12 ? 'PM' : 'AM');
    };
    const listOf = (res) => {
      const d = res?.data?.data ?? res?.data ?? res;
      return Array.isArray(d) ? d : (d?.pharmacies || d?.items || d?.clinics || []);
    };
    const lr = await apiClient.get('/pharmacies?_t=' + Date.now());
    const clinics = listOf(lr);
    const out = [];
    await Promise.all(clinics.map(async (c) => {
      let detail = c;
      try {
        const dr = await apiClient.get('/pharmacies/' + c.id + '?_t=' + Date.now());
        detail = dr?.data?.data ?? dr?.data ?? c;
      } catch { /* keep list entry */ }
      const pds = Array.isArray(detail?.doctors) ? detail.doctors : [];
      await Promise.all(pds.map(async (pd) => {
        let schedules = Array.isArray(pd.schedules) ? pd.schedules : null;
        if (!schedules) {
          try {
            const sr = await apiClient.get('/schedules/pharmacy-doctor/' + pd.id);
            const sd = sr?.data?.data ?? sr?.data ?? {};
            schedules = Array.isArray(sd) ? sd : (sd.schedules || []);
          } catch { schedules = []; }
        }
        schedules = schedules.filter((s) => s.isActive !== false);
        const uniqTypes = [...new Set(schedules.map((s) => s.recurrenceType || 'WEEKLY'))];
        const scheduleType = uniqTypes.length > 1
          ? 'MIXED_SLOTS'
          : uniqTypes.includes('DAILY') ? 'DAILY'
          : uniqTypes.includes('MONTHLY_WEEK_DAY') ? 'MONTHLY_SPECIFIC_WEEKDAY'
          : uniqTypes.includes('SPECIFIC_DATE') ? 'SPECIFIC_DATE_EXCEPTION'
          : 'WEEKLY_CUSTOM';
        const days = uniqTypes.includes('DAILY') ? DAYS : [...new Set(schedules.map((s) => DAYS[s.dayOfWeek]).filter(Boolean))];
        const times = [...new Set(schedules.map((s) => fmt(s.startMinute) + ' - ' + fmt(s.endMinute)))];
        const groupedSummary = (() => {
          if (!schedules.length) return 'No schedule set';
          const ord = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', 5: 'Last' };
          const grp = new Map();
          schedules.forEach((s) => {
            const rec = s.recurrenceType || 'WEEKLY';
            const feeTag = s.consultationFeePaise != null ? ' • ₹' + Math.round(Number(s.consultationFeePaise) / 100) : '';
            const capTag = s.slotCapacity ? ' • ' + s.slotCapacity + ' seats' : '';
            const timeTag = fmt(s.startMinute) + '–' + fmt(s.endMinute);
            const dtIso = s.specificDate ? String(s.specificDate).slice(0, 10) : '';
            const k = rec === 'MONTHLY_WEEK_DAY'
              ? `M|${s.dayOfWeek}|${s.startMinute}|${s.endMinute}|${s.slotCapacity}|${s.consultationFeePaise ?? ''}`
              : rec === 'SPECIFIC_DATE'
              ? `S|${dtIso}|${s.startMinute}|${s.endMinute}|${s.slotCapacity}|${s.consultationFeePaise ?? ''}`
              : `${rec}|${s.startMinute}|${s.endMinute}|${s.slotCapacity}|${s.consultationFeePaise ?? ''}`;
            if (!grp.has(k)) grp.set(k, { rec, timeTag, capTag, feeTag, days: new Set(), weeks: new Set(), dtIso, startMinute: s.startMinute });
            const item = grp.get(k);
            if (s.dayOfWeek != null) item.days.add(DAYS[s.dayOfWeek]);
            if (s.weekOfMonth != null) item.weeks.add(Number(s.weekOfMonth));
          });
          return Array.from(grp.values())
            .sort((a, b) => a.startMinute - b.startMinute)
            .map((g) => {
              if (g.rec === 'DAILY') return `Daily (${g.timeTag}${g.capTag}${g.feeTag})`;
              if (g.rec === 'SPECIFIC_DATE') return `${g.dtIso} (${g.timeTag}${g.capTag}${g.feeTag})`;
              if (g.rec === 'MONTHLY_WEEK_DAY') {
                const wks = [...g.weeks].sort((a, b) => a - b).map((w) => ord[w] || ('W' + w)).join('&');
                const dLbl = [...g.days][0] || '';
                return `Monthly ${wks} ${dLbl} (${g.timeTag}${g.capTag}${g.feeTag})`;
              }
              return `${[...g.days].filter(Boolean).join(', ')} (${g.timeTag}${g.capTag}${g.feeTag})`;
            })
            .join(' | ');
        })();
        const first = schedules[0];
        const doc = pd.doctor || {};
        out.push({
          id: pd.id,
          pharmacyDoctorId: pd.id,
          clinicId: c.id,
          clinicName: c.name,
          clinicAddress: [c.line1, c.line2, c.city].filter(Boolean).join(', '),
          doctorId: pd.doctorId || doc.id,
          doctorName: doc.fullName || pd.fullName || '',
          doctorSpecialization: doc.specialization || '',
          doctorQualifications: doc.qualifications || '',
          consultationFee: Math.round((pd.consultationFeePaise || 0) / 100),
          feeSummary: (() => {
            const base = Math.round((pd.consultationFeePaise || 0) / 100);
            const fees = [...new Set(schedules.map((s) => (s.consultationFeePaise != null ? Math.round(Number(s.consultationFeePaise) / 100) : base)))];
            if (fees.length <= 1) return `₹${fees[0] ?? base}`;
            return `₹${Math.min(...fees)} – ₹${Math.max(...fees)}`;
          })(),
          chamberNo: '',
          startTime: first ? fmt(first.startMinute) : '',
          endTime: first ? fmt(first.endMinute) : '',
          timeSlot: times.join(', '),
          scheduleType,
          scheduleSummary: groupedSummary,
          availableDays: days,
          maxCapacity: first?.slotCapacity || 25,
          schedules,
          status: pd.isActive === false ? 'INACTIVE' : 'ACTIVE',
          createdAt: pd.createdAt || '',
        });
      }));
    }));
    return out;
  },

  async assignDoctorToClinic(payload) {
    const DAY_INDEX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
    const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const pad = (n) => String(n).padStart(2, '0');
    const toMin = (h, m, ap) => ((Number(h) % 12) + (/pm/i.test(ap) ? 12 : 0)) * 60 + Number(m);
    const dayIdx = (v) => DAY_INDEX[String(v || '').slice(0, 3).toLowerCase()];
    const weekNum = (v) => {
      const m = String(v || '').match(/\d/);
      if (m) return Number(m[0]);
      if (/last/i.test(String(v || ''))) return 5;
      return null;
    };
    const uniq = (arr) => [...new Set(arr.filter((n) => n !== undefined && n !== null))];
    const errText = (e) => {
      const d = e?.response?.data;
      const list = Array.isArray(d?.errors) && d.errors.length ? d.errors.map((x) => x.message).join(', ') : '';
      return list || d?.message || e?.message || 'failed';
    };
    const parseRange = (text) => {
      const m = String(text || '').match(/(\d{1,2}):(\d{2})\s*(AM|PM)\s*(?:-|–|to)\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
      if (!m) return null;
      const s = toMin(m[1], m[2], m[3]);
      const e = toMin(m[4], m[5], m[6]);
      return s < e ? { start: s, end: e } : null;
    };
    const buildDefs = (type, det, fallbackDays) => {
      const out = [];
      if (type === 'DAILY') {
        out.push({ recurrenceType: 'DAILY', dayOfWeek: 0, label: 'Daily' });
      } else if (type === 'WEEKLY_CUSTOM') {
        uniq((det.weeklyCustomDays || fallbackDays || []).map(dayIdx)).forEach((d) =>
          out.push({ recurrenceType: 'WEEKLY', dayOfWeek: d, label: DAY_NAMES[d] })
        );
      } else if (type === 'WEEKLY_SPECIFIC_DAY') {
        uniq([dayIdx(det.weeklySpecificDay || (fallbackDays || [])[0])]).forEach((d) =>
          out.push({ recurrenceType: 'WEEKLY', dayOfWeek: d, label: DAY_NAMES[d] })
        );
      } else if (type === 'MONTHLY_SPECIFIC_WEEKDAY') {
        const d = dayIdx(det.monthlyWeekday);
        if (d !== undefined) {
          uniq((det.monthlyWeeks || []).map(weekNum)).forEach((w) =>
            out.push({ recurrenceType: 'MONTHLY_WEEK_DAY', dayOfWeek: d, weekOfMonth: w, label: 'Week ' + w + ' ' + DAY_NAMES[d] })
          );
        }
      } else if (type === 'SPECIFIC_DATE_EXCEPTION') {
        const ds = String(det.exceptionDate || '');
        if (/^\d{4}-\d{2}-\d{2}$/.test(ds)) {
          out.push({ recurrenceType: 'SPECIFIC_DATE', dayOfWeek: new Date(ds + 'T00:00:00Z').getUTCDay(), specificDate: ds, label: ds });
        }
      }
      return out;
    };

    const clinicId = payload.clinicId || payload.pharmacyId;
    const feePaise = payload.consultationFeePaise != null
      ? Number(payload.consultationFeePaise)
      : (Number(payload.consultationFee) || 0) * 100;

    // 1. Assign doctor to clinic
    const assignRes = await apiClient.post('/doctors/assign', {
      pharmacyId: clinicId,
      doctorId: payload.doctorId,
      consultationFeePaise: feePaise,
    });
    const aData = assignRes?.data?.data ?? assignRes?.data ?? {};
    let pdId = aData?.pharmacyDoctorId || aData?.pharmacyDoctor?.id || (aData?.doctorId === payload.doctorId ? aData?.id : null) || null;
    if (!pdId) {
      try {
        const det = await apiClient.get('/pharmacies/' + clinicId);
        const detail = det?.data?.data ?? det?.data ?? {};
        const hit = (detail.doctors || []).find((pd) => pd.doctorId === payload.doctorId || pd.doctor?.id === payload.doctorId);
        pdId = hit?.id || null;
      } catch {}
    }

    // 2. Build independent schedule entries (each slot can have its own recurrence, days/weeks/date, capacity, and fee)
    const scheduleResult = { created: 0, skipped: 0, failed: [], note: '' };
    const nowD = new Date();
    const validFrom = nowD.getFullYear() + '-' + pad(nowD.getMonth() + 1) + '-' + pad(nowD.getDate());
    const entries = [];

    if (Array.isArray(payload.timeSlots) && payload.timeSlots.length > 0) {
      payload.timeSlots.forEach((slot) => {
        const rng = parseRange(`${slot.startTime || ''} - ${slot.endTime || ''}`);
        if (!rng) return;
        const sType = slot.scheduleType || payload.scheduleType || 'WEEKLY_CUSTOM';
        const sDet = slot.scheduleType
          ? {
              weeklyCustomDays: slot.weeklyCustomDays,
              weeklySpecificDay: slot.weeklySpecificDay,
              monthlyWeeks: slot.monthlyWeeks,
              monthlyWeekday: slot.monthlyWeekday,
              exceptionDate: slot.exceptionDate,
            }
          : (payload.scheduleDetails || {});
        const defs = buildDefs(sType, sDet, payload.availableDays);
        const rawFee = slot.fee !== '' && slot.fee != null ? Number(slot.fee) : null;
        const slotFeePaise = rawFee != null && Number.isFinite(rawFee) && rawFee >= 0 ? Math.round(rawFee * 100) : null;
        const rawCap = slot.maxCapacity !== '' && slot.maxCapacity != null
          ? Number(slot.maxCapacity)
          : Number(payload.maxCapacity ?? payload.maxPatients ?? payload.slotCapacity ?? 25);
        const slotCapacity = Math.max(1, Math.min(200, Number.isFinite(rawCap) && rawCap > 0 ? Math.round(rawCap) : 25));
        defs.forEach((df) => {
          entries.push({ ...df, start: rng.start, end: rng.end, slotCapacity, feePaise: slotFeePaise });
        });
      });
    } else {
      const defs = buildDefs(payload.scheduleType || 'WEEKLY_CUSTOM', payload.scheduleDetails || {}, payload.availableDays);
      const parts = String(payload.timeSlot || ((payload.startTime || '') + ' - ' + (payload.endTime || ''))).split(/[,;|]/);
      const cap = Math.max(1, Math.min(200, Number(payload.maxCapacity ?? payload.maxPatients ?? payload.slotCapacity ?? 25) || 25));
      parts.forEach((part) => {
        const rng = parseRange(part);
        if (!rng) return;
        defs.forEach((df) => entries.push({ ...df, start: rng.start, end: rng.end, slotCapacity: cap, feePaise: null }));
      });
    }

    if (!pdId) {
      scheduleResult.note = 'Doctor assigned, but assignment id was not found, so no schedule was created.';
    } else if (entries.length === 0) {
      scheduleResult.note = 'Doctor assigned without consultation timings (check days and time format). Patients cannot book until a schedule exists.';
    } else {
      let existing = [];
      try {
        const sr = await apiClient.get('/schedules/pharmacy-doctor/' + pdId);
        const sd = sr?.data?.data ?? sr?.data ?? {};
        existing = Array.isArray(sd) ? sd : (sd.schedules || []);
      } catch { existing = []; }

      for (const item of entries) {
        const dup = existing.some((x) =>
          x.isActive !== false &&
          x.recurrenceType === item.recurrenceType &&
          Number(x.dayOfWeek) === item.dayOfWeek &&
          (x.weekOfMonth || null) === (item.weekOfMonth || null) &&
          String(x.specificDate || '').slice(0, 10) === (item.specificDate || '') &&
          x.startMinute === item.start && x.endMinute === item.end
        );
        if (dup) { scheduleResult.skipped += 1; continue; }

        const resolvedDuration = Math.min(Math.max(item.end - item.start, 5), 240);
        try {
          await apiClient.post('/schedules', {
            pharmacyDoctorId: pdId,
            recurrenceType: item.recurrenceType,
            dayOfWeek: item.dayOfWeek,
            ...(item.weekOfMonth ? { weekOfMonth: item.weekOfMonth } : {}),
            ...(item.specificDate ? { specificDate: item.specificDate } : {}),
            startMinute: item.start,
            endMinute: item.end,
            slotDurationMinutes: resolvedDuration,
            slotCapacity: item.slotCapacity,
            ...(item.feePaise != null ? { consultationFeePaise: item.feePaise } : {}),
            validFrom,
          });
          scheduleResult.created += 1;
        } catch (e) {
          scheduleResult.failed.push(item.label + ' ' + Math.floor(item.start / 60) + ':' + pad(item.start % 60) + ': ' + errText(e));
        }
      }

      if (scheduleResult.created > 0) {
        try {
          const toD = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate() + 30);
          const toIso = toD.getFullYear() + '-' + pad(toD.getMonth() + 1) + '-' + pad(toD.getDate());
          await apiClient.post('/schedules/generate-slots', {
            pharmacyDoctorId: pdId,
            fromDate: validFrom,
            toDate: toIso,
          });
        } catch {}
      }
    }

    payload = { ...payload, scheduleResult };
    try {
      Object.keys(sessionStorage).forEach((k) => {
        if (k.startsWith('ow_doc') || k.startsWith('ow_pharm')) sessionStorage.removeItem(k);
      });
    } catch {}
    return { id: pdId || `assign_${Date.now()}`, ...payload, status: 'ACTIVE', createdAt: new Date().toISOString() };
  },

  async removeDoctorClinicAssignment(id) {
    // Backend hard-deletes if the doctor-clinic has no appointment history, otherwise deactivates it.
    await apiClient.delete('/doctors/assign/' + id);
    try {
      Object.keys(sessionStorage).forEach((k) => {
        if (k.startsWith('ow_doc')) sessionStorage.removeItem(k);
      });
    } catch {}
    return await this.getDoctorClinicAssignments();
  },

  async toggleAssignmentStatus(id) {
    const list = await this.getDoctorClinicAssignments();
    const cur = list.find((a) => a.id === id);
    if (!cur) throw new Error('Assignment not found');
    await apiClient.patch('/doctors/assign/' + id + '/status', { isActive: cur.status !== 'ACTIVE' });
    return await this.getDoctorClinicAssignments();
  },

  async updateDoctorClinicSchedule(pharmacyDoctorId, payload) {
    const DAY_INDEX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
    const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const pad = (n) => String(n).padStart(2, '0');
    const toMin = (h, m, ap) => ((Number(h) % 12) + (/pm/i.test(ap) ? 12 : 0)) * 60 + Number(m);
    const dayIdx = (v) => DAY_INDEX[String(v || '').slice(0, 3).toLowerCase()];
    const weekNum = (v) => {
      const m = String(v || '').match(/\d/);
      if (m) return Number(m[0]);
      if (/last/i.test(String(v || ''))) return 5;
      return null;
    };
    const uniq = (arr) => [...new Set(arr.filter((n) => n !== undefined && n !== null))];
    const errText = (e) => {
      const d = e?.response?.data;
      const list = Array.isArray(d?.errors) && d.errors.length ? d.errors.map((x) => x.message).join(', ') : '';
      return list || d?.message || e?.message || 'failed';
    };
    const parseRange = (text) => {
      const m = String(text || '').match(/(\d{1,2}):(\d{2})\s*(AM|PM)\s*(?:-|–|to)\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
      if (!m) return null;
      const s = toMin(m[1], m[2], m[3]);
      const e = toMin(m[4], m[5], m[6]);
      return s < e ? { start: s, end: e } : null;
    };
    const buildDefs = (type, det, fallbackDays) => {
      const out = [];
      if (type === 'DAILY') {
        out.push({ recurrenceType: 'DAILY', dayOfWeek: 0, label: 'Daily' });
      } else if (type === 'WEEKLY_CUSTOM') {
        uniq((det.weeklyCustomDays || fallbackDays || []).map(dayIdx)).forEach((d) =>
          out.push({ recurrenceType: 'WEEKLY', dayOfWeek: d, label: DAY_NAMES[d] })
        );
      } else if (type === 'WEEKLY_SPECIFIC_DAY') {
        uniq([dayIdx(det.weeklySpecificDay || (fallbackDays || [])[0])]).forEach((d) =>
          out.push({ recurrenceType: 'WEEKLY', dayOfWeek: d, label: DAY_NAMES[d] })
        );
      } else if (type === 'MONTHLY_SPECIFIC_WEEKDAY') {
        const d = dayIdx(det.monthlyWeekday);
        if (d !== undefined) {
          uniq((det.monthlyWeeks || []).map(weekNum)).forEach((w) =>
            out.push({ recurrenceType: 'MONTHLY_WEEK_DAY', dayOfWeek: d, weekOfMonth: w, label: 'Week ' + w + ' ' + DAY_NAMES[d] })
          );
        }
      } else if (type === 'SPECIFIC_DATE_EXCEPTION') {
        const ds = String(det.exceptionDate || '');
        if (/^\d{4}-\d{2}-\d{2}$/.test(ds)) {
          out.push({ recurrenceType: 'SPECIFIC_DATE', dayOfWeek: new Date(ds + 'T00:00:00Z').getUTCDay(), specificDate: ds, label: ds });
        }
      }
      return out;
    };

    const nowD = new Date();
    const validFrom = nowD.getFullYear() + '-' + pad(nowD.getMonth() + 1) + '-' + pad(nowD.getDate());
    const entries = [];

    if (Array.isArray(payload.timeSlots) && payload.timeSlots.length > 0) {
      payload.timeSlots.forEach((slot) => {
        const rng = parseRange(`${slot.startTime || ''} - ${slot.endTime || ''}`);
        if (!rng) return;
        const sType = slot.scheduleType || payload.scheduleType || 'WEEKLY_CUSTOM';
        const sDet = slot.scheduleType
          ? {
              weeklyCustomDays: slot.weeklyCustomDays,
              weeklySpecificDay: slot.weeklySpecificDay,
              monthlyWeeks: slot.monthlyWeeks,
              monthlyWeekday: slot.monthlyWeekday,
              exceptionDate: slot.exceptionDate,
            }
          : (payload.scheduleDetails || {});
        const defs = buildDefs(sType, sDet, payload.availableDays);
        const rawFee = slot.fee !== '' && slot.fee != null ? Number(slot.fee) : null;
        const slotFeePaise = rawFee != null && Number.isFinite(rawFee) && rawFee >= 0 ? Math.round(rawFee * 100) : null;
        const rawCap = slot.maxCapacity !== '' && slot.maxCapacity != null
          ? Number(slot.maxCapacity)
          : Number(payload.maxCapacity ?? payload.slotCapacity ?? 25);
        const slotCapacity = Math.max(1, Math.min(200, Number.isFinite(rawCap) && rawCap > 0 ? Math.round(rawCap) : 25));
        defs.forEach((df) => {
          entries.push({ ...df, start: rng.start, end: rng.end, slotCapacity, feePaise: slotFeePaise });
        });
      });
    }

    if (entries.length === 0) {
      throw new Error('Please configure at least one valid consultation slot with timing and days/date.');
    }

    // 0. Update clinic-level default consultation fee if provided
    if (payload.clinicId && payload.doctorId && payload.consultationFee != null && payload.consultationFee !== '') {
      const clinicFeePaise = Math.max(0, Math.round(Number(payload.consultationFee) * 100));
      if (Number.isFinite(clinicFeePaise)) {
        await apiClient.post('/doctors/assign', {
          pharmacyId: payload.clinicId,
          doctorId: payload.doctorId,
          consultationFeePaise: clinicFeePaise,
        });
      }
    }

    // 1. Fetch existing active schedules
    let oldActive = [];
    try {
      const sr = await apiClient.get('/schedules/pharmacy-doctor/' + pharmacyDoctorId);
      const sd = sr?.data?.data ?? sr?.data ?? {};
      const list = Array.isArray(sd) ? sd : (sd.schedules || []);
      oldActive = list.filter((s) => s.isActive !== false);
    } catch { oldActive = []; }

    // 2. Deactivate old schedules (cleans future unbooked slots cleanly)
    for (const old of oldActive) {
      try { await apiClient.delete('/schedules/' + old.id); } catch {}
    }

    // 3. Create every independent slot rule
    const scheduleResult = { created: 0, failed: [] };
    for (const item of entries) {
      const resolvedDuration = Math.min(Math.max(item.end - item.start, 5), 240);
      try {
        await apiClient.post('/schedules', {
          pharmacyDoctorId,
          recurrenceType: item.recurrenceType,
          dayOfWeek: item.dayOfWeek,
          ...(item.weekOfMonth ? { weekOfMonth: item.weekOfMonth } : {}),
          ...(item.specificDate ? { specificDate: item.specificDate } : {}),
          startMinute: item.start,
          endMinute: item.end,
          slotDurationMinutes: resolvedDuration,
          slotCapacity: item.slotCapacity,
          ...(item.feePaise != null ? { consultationFeePaise: item.feePaise } : {}),
          validFrom,
        });
        scheduleResult.created += 1;
      } catch (e) {
        scheduleResult.failed.push(item.label + ' ' + Math.floor(item.start / 60) + ':' + pad(item.start % 60) + ': ' + errText(e));
      }
    }

    // Rollback safety if all failed (e.g. clash with another clinic)
    if (scheduleResult.created === 0 && oldActive.length > 0) {
      for (const old of oldActive) {
        try {
          await apiClient.post('/schedules', {
            pharmacyDoctorId,
            recurrenceType: old.recurrenceType || 'WEEKLY',
            dayOfWeek: Number(old.dayOfWeek ?? 0),
            ...(old.weekOfMonth ? { weekOfMonth: Number(old.weekOfMonth) } : {}),
            ...(old.specificDate ? { specificDate: String(old.specificDate).slice(0, 10) } : {}),
            startMinute: Number(old.startMinute),
            endMinute: Number(old.endMinute),
            slotDurationMinutes: Math.min(Math.max(Number(old.slotDurationMinutes || (old.endMinute - old.startMinute)), 5), 240),
            slotCapacity: Number(old.slotCapacity || 25),
            ...(old.consultationFeePaise != null ? { consultationFeePaise: Number(old.consultationFeePaise) } : {}),
            validFrom,
          });
        } catch {}
      }
      throw new Error('Could not update schedule: ' + (scheduleResult.failed[0] || 'Timing conflict'));
    }

    // 4. Regenerate 30 days of booking slots
    try {
      const toD = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate() + 30);
      const toIso = toD.getFullYear() + '-' + pad(toD.getMonth() + 1) + '-' + pad(toD.getDate());
      await apiClient.post('/schedules/generate-slots', {
        pharmacyDoctorId,
        fromDate: validFrom,
        toDate: toIso,
      });
    } catch {}

    try {
      Object.keys(sessionStorage).forEach((k) => {
        if (k.startsWith('ow_doc') || k.startsWith('ow_pharm')) sessionStorage.removeItem(k);
      });
    } catch {}

    const assignments = await this.getDoctorClinicAssignments();
    return { assignments, scheduleResult };
  },

  // ==============================================================
  // SETTLEMENTS & WALLET (REAL BACKEND INTEGRATION)
  // ==============================================================
  async fetchAdminFinanceOverview(month) {
    try {
      const res = await apiClient.get('/wallet/admin/overview', {
        params: month ? { month } : {},
      });
      return res.data?.data || res.data;
    } catch (err) {
      console.warn('Backend fetchAdminFinanceOverview note:', err.message);
      return null;
    }
  },

  async disburseToRider(riderId, amount, note = '') {
    const res = await apiClient.post('/wallet/admin/disburse', {
      riderId,
      amount: Number(amount),
      note,
    });
    return res.data?.data || res.data;
  },

  async fetchAdminPharmacyWallets() {
    try {
      const res = await apiClient.get('/wallet/admin/pharmacies');
      const data = res.data?.data || res.data || [];
      const list = Array.isArray(data) ? data : [];
      return list.map((pw) => ({
        pharmacyId: pw.pharmacyId,
        pharmacyName: pw.pharmacyName || '',
        walletId: pw.walletId || null,
        ownerKey: pw.ownerKey || null,
        staffUserIds: Array.isArray(pw.staffUserIds) ? pw.staffUserIds : [],
        availableBalancePaise: Number(pw.availableBalancePaise || 0),
        availableBalance:
          typeof pw.availableBalance === 'number'
            ? pw.availableBalance
            : Number(pw.availableBalancePaise || 0) / 100,
        heldBalancePaise: Number(pw.heldBalancePaise || 0),
        heldBalance:
          typeof pw.heldBalance === 'number'
            ? pw.heldBalance
            : Number(pw.heldBalancePaise || 0) / 100,
        totalWithdrawnPaise: Number(pw.totalWithdrawnPaise || 0),
        totalWithdrawn:
          typeof pw.totalWithdrawn === 'number'
            ? pw.totalWithdrawn
            : Number(pw.totalWithdrawnPaise || 0) / 100,
        pendingWithdrawalPaise: Number(pw.pendingWithdrawalPaise || 0),
        pendingWithdrawal:
          typeof pw.pendingWithdrawal === 'number'
            ? pw.pendingWithdrawal
            : Number(pw.pendingWithdrawalPaise || 0) / 100,
      }));
    } catch (err) {
      console.warn('Backend fetchAdminPharmacyWallets note:', err.message);
      return [];
    }
  },

  // ==============================================================
  // CASH WORKFLOW & HUB DEPOSIT VERIFICATION
  // ==============================================================
  async fetchAdminCashRiders() {
    try {
      const res = await apiClient.get('/cash/admin/riders');
      return res.data?.data || res.data || [];
    } catch (err) {
      console.warn('Backend fetchAdminCashRiders note:', err.message);
      return [];
    }
  },

  async fetchAdminDeposits(riderId) {
    try {
      const res = await apiClient.get('/cash/deposits', {
        params: riderId ? { riderId } : {},
      });
      return res.data?.data || res.data || [];
    } catch (err) {
      console.warn('Backend fetchAdminDeposits note:', err.message);
      return [];
    }
  },

  async verifyCashDeposit(depositId, decision = 'VERIFIED', password = '', rejectionReason = '') {
    const res = await apiClient.patch(`/cash/deposits/${depositId}/verify`, {
      decision,
      password,
      rejectionReason: decision === 'REJECTED' ? rejectionReason : undefined,
    });
    return res.data?.data || res.data;
  },

  // ==============================================================
  // RIDER WITHDRAWALS VERIFICATION (PASSWORD PROTECTED)
  // ==============================================================
  async fetchAdminWithdrawals() {
    let list = [];
    try {
      const res = await apiClient.get('/wallet/withdrawals');
      const data = res.data?.data || res.data || [];
      if (Array.isArray(data)) {
        list = data.map((w) => {
          const amt = Number(w.amountPaise || 0) / 100 || Number(w.amount || 0);
          const rawMethod = w.payoutDetails?.method || w.method || 'UPI';
          const upi = w.payoutDetails?.upiId || w.upiId || '';
          const riderUser = w.wallet?.user || w.rider;
          const isPharmacy = w.wallet?.ownerType === 'PHARMACY' || Boolean(w.wallet?.pharmacy) || rawMethod === 'OFFLINE_SETTLEMENT';
          const pharmName = w.wallet?.pharmacy?.name || (w.wallet?.ownerType === 'PHARMACY' ? w.wallet?.user?.fullName : null) || w.payoutDetails?.pharmacyName || 'Partner Pharmacy';
          const pharmPhone = w.wallet?.pharmacy?.phone || (w.wallet?.ownerType === 'PHARMACY' ? w.wallet?.user?.phone : null) || '';

          return {
            id: w.id,
            amount: amt,
            amountPaise: w.amountPaise,
            status: (w.status === 'REQUESTED' || w.status === 'WAITING_VERIFICATION') ? 'WAITING_VERIFICATION' : w.status,
            rawStatus: w.status,
            method: rawMethod,
            paymentMethod: rawMethod === 'OFFLINE_SETTLEMENT' || rawMethod === 'OFFLINE'
              ? 'Offline Reconcile & Settlement'
              : rawMethod === 'OFFLINE_CASH'
              ? 'Offline Cash in Hand'
              : `UPI (${upi || 'Direct'})`,
            upiId: upi,
            note: w.payoutDetails?.note || w.payoutDetails?.notes || w.note || '',
            requestedAt: w.requestedAt || w.createdAt || Date.now(),
            date: new Date(w.requestedAt || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
            time: new Date(w.requestedAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            entityType: isPharmacy ? 'PHARMACY' : 'RIDER',
            requestedById: w.requestedById || w.wallet?.userId || null,
            pharmacyId: w.wallet?.pharmacyId || w.wallet?.pharmacy?.id || w.payoutDetails?.pharmacyId,
            pharmacyName: pharmName,
            pharmacyPhone: pharmPhone,
            pharmacy: isPharmacy ? {
              id: w.wallet?.pharmacyId || w.wallet?.pharmacy?.id,
              name: pharmName,
              phone: pharmPhone,
            } : null,
            rider: !isPharmacy && riderUser ? {
              id: riderUser.id,
              fullName: riderUser.fullName || 'Rider',
              phone: riderUser.phone || '',
              email: riderUser.email || '',
              vehicle: riderUser.riderProfile?.vehicleNumber
                ? `${riderUser.riderProfile.vehicleNumber} (${riderUser.riderProfile.vehicleType || 'Motorcycle'})`
                : 'Delivery Courier Partner',
            } : null,
            riderName: !isPharmacy ? (riderUser?.fullName || w.riderName || 'Rider') : pharmName,
            riderPhone: !isPharmacy ? (riderUser?.phone || w.riderPhone || '') : pharmPhone,
          };
        });
      }
    } catch (err) {
      console.warn('Backend fetchAdminWithdrawals note:', err.message);
    }

    // Merge from local finance store for seamless synchronization
    try {
      const raw = localStorage.getItem('oshud_rider_finance_store');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.withdrawals)) {
          const seen = new Set(list.map((w) => w.id));
          parsed.withdrawals.forEach((w) => {
            if (!seen.has(w.id)) {
              seen.add(w.id);
              list.push(w);
            }
          });
        }
      }
    } catch (e) {
      console.warn('Local finance store read note:', e);
    }

    return list;
  },

  async reviewRiderWithdrawal(withdrawalId, decision = 'PAID', password = '', method = 'BANK_TRANSFER', referenceNo = null, rejectionReason = '') {
    let backendResult = null;
    try {
      const res = await apiClient.patch(`/wallet/withdrawals/${withdrawalId}/review`, {
        decision,
        password,
        method,
        referenceNo,
        rejectionReason: decision === 'REJECTED' ? rejectionReason : undefined,
      });
      backendResult = res.data?.data || res.data;
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      console.warn('Backend reviewRiderWithdrawal note:', msg);
      if (err.response?.status === 401 || msg?.toLowerCase()?.includes('password')) {
        throw new Error(msg || 'Invalid Super Admin password. Verification rejected.');
      }
    }

    // Always update local finance store to keep UI reactivity in sync
    try {
      const raw = localStorage.getItem('oshud_rider_finance_store');
      if (raw) {
        const store = JSON.parse(raw);
        if (Array.isArray(store.withdrawals)) {
          const item = store.withdrawals.find((w) => w.id === withdrawalId);
          if (item) {
            item.status = decision === 'PAID' ? 'PAID' : 'REJECTED';
            item.rawStatus = decision;
            item.reviewedAt = new Date().toISOString();
            item.referenceNo = referenceNo || `DISB-${Math.floor(100000 + Math.random() * 900000)}`;
            item.disbursedBy = 'SUPER_ADMIN';
            localStorage.setItem('oshud_rider_finance_store', JSON.stringify(store));
          }
        }
      }
    } catch (e) {}

    return backendResult || { success: true };
  },

  // ==============================================================
  // ADMIN PHARMACIES & ORDERS (REAL DATABASE QUERIES)
  // ==============================================================
  async fetchPharmacies() {
    try {
      const res = await apiClient.get('/pharmacies');
      const data = res.data?.data || res.data || [];
      const list = Array.isArray(data) ? data : [];
      return list.map((p) => ({
        id: p.id,
        userId: p.ownerId || p.userId || p.id,
        name: p.name,
        email: p.email || '',
        phone: p.phone || '',
        line1: p.line1 || 'Sector V',
        city: p.city || 'Kolkata',
        state: p.state || 'West Bengal',
        pincode: p.pincode || '700091',
        licenseNumber: p.licenseNumber || '',
        gstin: p.gstin || '',
        pharmacyCode: p.pharmacyCode || '',
        status: p.status || 'ACTIVE',
        isPrimary: Boolean(p.isPrimary),
        imageUrl: p.logoUrl || p.imageUrl || '',
      }));
    } catch (err) {
      console.warn('Backend fetchPharmacies note:', err.message);
      return [];
    }
  },

  async fetchAdminOrders() {
    try {
      const res = await apiClient.get('/orders');
      const data = res.data?.data || res.data || [];
      const list = Array.isArray(data) ? data : [];
      return list.map((o) => {
        const subtotal = typeof o.subtotal === 'number' ? o.subtotal : (Number(o.subtotalPaise || 0) / 100);
        const total = typeof o.total === 'number' ? o.total : (Number(o.totalPaise || 0) / 100);
        const deliveryFee = typeof o.deliveryFee === 'number' ? o.deliveryFee : (Number(o.deliveryFeePaise || 0) / 100);
        const packagingFee = typeof o.packagingFee === 'number' ? o.packagingFee : 6;
        const platformFee = typeof o.platformFee === 'number' ? o.platformFee : Math.min(30, Math.max(9, Math.round(subtotal * 0.05)));
        const addr = o.deliveryAddress || {};
        const riderUser = o.assignedRider || (o.delivery?.rider ? {
          id: o.delivery.rider.id,
          userId: o.delivery.rider.id,
          name: o.delivery.rider.fullName,
          fullName: o.delivery.rider.fullName,
          phone: o.delivery.rider.phone,
        } : null);

        return {
          ...o,
          id: o.orderNumber || o.id,
          backendId: o.backendId || o.id,
          orderNumber: o.orderNumber || o.id,
          total,
          subtotal,
          deliveryFee,
          packagingFee,
          platformFee,
          paymentMethod: addr?.paymentMethod || o.paymentMethod || 'COD',
          customerName: o.customerName || addr.fullName || o.patient?.fullName || 'Customer',
          customerPhone: o.customerPhone || addr.phone || o.patient?.phone || '',
          address:
            o.address ||
            ([
              addr.line1,
              addr.line2 && addr.line2 !== addr.area ? addr.line2 : '',
              addr.area,
              addr.landmark ? `Near ${addr.landmark}` : '',
              addr.city,
              addr.state,
            ]
              .filter(Boolean)
              .join(', ') + (addr.pincode ? ` - ${addr.pincode}` : '')) ||
            addr.line1 ||
            '',
          area: o.area || addr.area || addr.city || '',
          landmark: o.landmark || addr.landmark || '',
          pharmacyId: o.pharmacyId || o.pharmacy?.id,
          pharmacyName: o.pharmacyName || o.pharmacy?.name || 'Licensed Partner Pharmacy',
          pharmacyPhone: o.pharmacyPhone || o.pharmacy?.phone || '',
          assignedRider: riderUser,
          rider: riderUser,
          items: Array.isArray(o.items) ? o.items.map((it) => ({
            id: it.id,
            name: it.name || it.nameSnapshot || it.product?.name || 'Prescription Medicine',
            quantity: it.quantity || it.qty || 1,
            qty: it.quantity || it.qty || 1,
            price: typeof it.price === 'number' ? it.price : (Number(it.unitPricePaise || it.mrpPaise || 0) / 100),
            unitPrice: typeof it.unitPrice === 'number' ? it.unitPrice : (Number(it.unitPricePaise || it.mrpPaise || 0) / 100),
            lineTotal: typeof it.lineTotal === 'number' ? it.lineTotal : (Number(it.lineTotalPaise || 0) / 100),
          })) : [],
          status: o.status || 'DELIVERED',
          placedAt: o.placedAt || o.createdAt || null,
          createdAt: o.placedAt || o.createdAt || null,
          acceptedAt: o.acceptedAt || null,
          readyAt: o.readyAt || null,
          pickedUpAt: o.pickedUpAt || o.delivery?.pickedUpAt || null,
          deliveredAt: o.deliveredAt || o.delivery?.deliveredAt || null,
          cancelledAt: o.cancelledAt || null,
        };
      });
    } catch (err) {
      console.warn('Backend fetchAdminOrders note:', err.message);
      return [];
    }
  },

  // Super Admin: Change password for any staff / user account
  async resetStaffPassword(targetId, password, meta = {}) {
    if (!targetId) {
      throw new Error('Staff account ID is missing');
    }
    const cleanPassword = String(password || '');
    if (cleanPassword.length < 6) {
      throw new Error('Password must be at least 6 characters long');
    }
    try {
      const res = await apiClient.put(`/admin/users/${targetId}/password`, {
        password: cleanPassword,
        ...(meta?.entityType ? { entityType: meta.entityType } : {}),
        ...(meta?.phone ? { phone: meta.phone } : {}),
        ...(meta?.email ? { email: meta.email } : {}),
      });
      return res.data?.data || res.data || { success: true };
    } catch (err) {
      throw new Error(extractApiError(err, 'Failed to update staff password'));
    }
  },
};

export default adminApi;
