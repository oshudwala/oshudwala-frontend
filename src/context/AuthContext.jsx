import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../services/api/auth.api';
import { userApi } from '../services/api/user.api';
import apiClient, { tokenStorage, onSessionExpired } from '../services/api/client';
import accountRegistry from '../services/api/accountRegistry';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => authApi.getCurrentUser());
  const [token, setToken] = useState(() => tokenStorage.getAccessToken());
  const [isLoading, setIsLoading] = useState(true);

  // Helper to normalize user role
  const normalizeRole = (role) => {
    if (!role) return 'PATIENT';
    if (typeof role === 'object' && role !== null) {
      if (role.name) return normalizeRole(role.name);
      if (role.role) return normalizeRole(role.role);
    }
    const str = String(role).trim().toUpperCase();
    if (str === 'ADMIN' || str === 'SUPERADMIN' || str === 'SUPER_ADMIN') return 'SUPER_ADMIN';
    if (str === 'DOCTOR') return 'DOCTOR';
    if (str === 'PHARMACY' || str === 'PHARMACIST') return 'PHARMACY';
    if (str === 'RIDER' || str === 'DRIVER') return 'RIDER';
    if (str === 'RECEPTIONIST' || str === 'CLINIC') return 'CLINIC';
    if (str === 'PATIENT') return 'PATIENT';
    if (str.includes('ADMIN')) return 'SUPER_ADMIN';
    if (str === '[OBJECT OBJECT]') return 'SUPER_ADMIN';
    return 'PATIENT';
  };

  // Helper to dynamically distinguish between Pharmacy and Clinic accounts
  const resolveClinicOrPharmacyRole = async (baseRole, userProfile) => {
    let effectiveRole = normalizeRole(baseRole);
    if (effectiveRole === 'PHARMACY' || effectiveRole === 'CLINIC' || effectiveRole === 'RECEPTIONIST') {
      // Fast path: backend login/profile already returned live facility flags (0 extra HTTP calls)
      if (
        userProfile &&
        typeof userProfile.hasClinicAccess === 'boolean' &&
        typeof userProfile.hasPharmacyAccess === 'boolean' &&
        (userProfile.hasClinicAccess || userProfile.hasPharmacyAccess)
      ) {
        if (userProfile.hasClinicAccess && !userProfile.hasPharmacyAccess) return 'CLINIC';
        if (userProfile.hasPharmacyAccess) return 'PHARMACY';
      }
      try {
        // 1. Check accountRegistry by phone, email, or id
        const matched = accountRegistry.findAccount(userProfile?.phone) ||
                        accountRegistry.findAccount(userProfile?.email) ||
                        accountRegistry.findAccountById(userProfile?.id);
        // Do not early-return from localStorage; always verify live flags from /pharmacies/my first
        const entities = accountRegistry.getEntities();
        const isClinicEntity = entities.clinics?.some(
          (c) =>
            c.id === userProfile?.id ||
            c.userId === userProfile?.id ||
            (c.email && userProfile?.email && c.email.toLowerCase() === userProfile.email.toLowerCase()) ||
            (c.phone && userProfile?.phone && c.phone === userProfile.phone)
        );
        // Backend /pharmacies/my is the source of truth for dual Clinic + Pharmacy access

        // 2. Query /pharmacies/my to inspect facility services (independent dual access)
        const myPharmacies = await apiClient.get('/pharmacies/my').then((r) => r.data?.data || r.data).catch(() => null);
        const facilities = Array.isArray(myPharmacies) ? myPharmacies : myPharmacies ? [myPharmacies] : [];
        if (facilities.length > 0) {
          const hasClinic = facilities.some((f) => Boolean(f?.hasClinicService));
          const hasPharmacy = facilities.some((f) => Boolean(f?.hasMedicineService || f?.isPrimary));
          if (userProfile && typeof userProfile === 'object') {
            userProfile.hasClinicAccess = hasClinic;
            userProfile.hasPharmacyAccess = hasPharmacy;
            userProfile.hasClinicService = hasClinic;
            userProfile.hasMedicineService = hasPharmacy;
          }
          if (hasClinic && !hasPharmacy) return 'CLINIC';
          if (hasPharmacy) return 'PHARMACY';
        }
      } catch (err) {
        console.warn('Could not check clinic vs pharmacy service:', err.message);
      }
    }
    return effectiveRole;
  };

  // Synchronize profile with backend
  const refreshUserProfile = useCallback(async () => {
    const cachedUser = tokenStorage.getUser();
    const currentToken = tokenStorage.getAccessToken();
    if (!currentToken) {
      setIsLoading(false);
      return null;
    }

    // Remove fake sessions created by the old login fallback
    if (/^(oshud_token_|token_patient_)/.test(currentToken)) {
      tokenStorage.clearSession();
      setUser(null);
      setToken(null);
      setIsLoading(false);
      return null;
    }

    // If local or mock session, or cached user exists without remote JWT, preserve it immediately
    const isRemoteJwt = typeof currentToken === 'string' && currentToken.split('.').length === 3;
    if (!isRemoteJwt && cachedUser) {
      setUser(cachedUser);
      setToken(currentToken);
      setIsLoading(false);
      return cachedUser;
    }

    try {
      const profile = await userApi.getProfile();
      const effectiveRole = await resolveClinicOrPharmacyRole(
        profile.role?.name || profile.role || cachedUser?.role,
        profile
      );

      const normalizedUser = {
        id: profile.id,
        name: profile.fullName,
        fullName: profile.fullName,
        email: profile.email,
        phone: profile.phone,
        hasClinicAccess: Boolean(profile.hasClinicAccess || profile.hasClinicService),
        hasPharmacyAccess: Boolean(profile.hasPharmacyAccess || profile.hasMedicineService),
        hasClinicService: Boolean(profile.hasClinicAccess || profile.hasClinicService),
        hasMedicineService: Boolean(profile.hasPharmacyAccess || profile.hasMedicineService),
        role: effectiveRole,
        referralCode: profile.referralCode ?? cachedUser?.referralCode,
        coinAccount: profile.coinAccount ?? cachedUser?.coinAccount,
        coins: Number(profile.coinAccount?.balance ?? cachedUser?.coins ?? 0),
        bloodGroup: profile.patientProfile?.bloodGroup ?? null,
        allergies: profile.patientProfile?.allergies,
        age: profile.age ?? null,
        gender: profile.gender ?? profile.patientProfile?.gender ?? null,
        dateOfBirth: profile.patientProfile?.dateOfBirth ?? null,
        visitNotes: profile.visitNotes ?? profile.patientProfile?.medicalNotes ?? null,
        medicalNotes: profile.visitNotes ?? profile.patientProfile?.medicalNotes,
        patientProfile: profile.patientProfile,
        avatar:
          profile.avatar ||
          cachedUser?.avatar ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200',
      };
      setUser(normalizedUser);
      setToken(currentToken);
      tokenStorage.setSession({ user: normalizedUser });
      return normalizedUser;
    } catch (err) {
      console.warn('Failed to hydrate backend profile:', err.message);
      const message = err.response?.data?.message || err.message || '';
      if (message.includes('suspended by the Super Admin')) {
        sessionStorage.setItem('oshud_suspended_message', message);
        tokenStorage.clearSession();
        setUser(null);
        setToken(null);
        if (window.location.pathname !== '/login') {
          window.location.assign('/login');
        }
        return null;
      }
      // If we have an active session cached (e.g. Patient, Doctor, Rider, Pharmacy, Admin), preserve it!
      if (cachedUser) {
        setUser(cachedUser);
        setToken(currentToken);
        return cachedUser;
      }
      if (isRemoteJwt && (err.status === 401 || err.isExpired)) {
        setUser(null);
        setToken(null);
        tokenStorage.clearSession();
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Log out as soon as the backend says the account is suspended
  useEffect(() => {
    const id = apiClient.interceptors.response.use(
      (response) => response,
      (error) => {
        const message = error?.response?.data?.message || error?.message || '';
        if (message.includes('suspended by the Super Admin') && tokenStorage.getAccessToken()) {
          sessionStorage.setItem('oshud_suspended_message', message);
          tokenStorage.clearSession();
          setUser(null);
          setToken(null);
          window.location.assign('/login');
        }
        return Promise.reject(error);
      }
    );
    return () => apiClient.interceptors.response.eject(id);
  }, []);

  // Hydrate session on app start
  useEffect(() => {
    refreshUserProfile();
  }, [refreshUserProfile]);

  // Re-verify active status when returning to an open tab so suspended accounts log out immediately
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      if (!tokenStorage.getAccessToken()) return;
      userApi.getProfile().catch(() => {});
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, []);

  // Subscribe to automatic session expiry events from Axios interceptor
  useEffect(() => {
    const unsubscribe = onSessionExpired(() => {
      setUser(null);
      setToken(null);
    });
    return unsubscribe;
  }, []);

  const login = async ({ identifier, email, phone, password }) => {
    setIsLoading(true);
    try {
      const loginId = identifier || phone || email;
      const res = await authApi.login({ identifier: loginId, password });
      setToken(res.accessToken);
      const backendRole = normalizeRole(res.user?.role);

      // Fast path: /auth/login already returned full profile + facility flags (saves 2 sequential HTTP roundtrips!)
      const hasInlineProfile =
        res.user &&
        typeof res.user.hasClinicAccess === 'boolean' &&
        typeof res.user.hasPharmacyAccess === 'boolean';

      if (hasInlineProfile) {
        const effectiveRole = await resolveClinicOrPharmacyRole(backendRole, res.user);
        const userObj = {
          id: res.user.id,
          name: res.user.fullName,
          fullName: res.user.fullName,
          email: res.user.email,
          phone: res.user.phone,
          hasClinicAccess: Boolean(res.user.hasClinicAccess),
          hasPharmacyAccess: Boolean(res.user.hasPharmacyAccess),
          hasClinicService: Boolean(res.user.hasClinicAccess),
          hasMedicineService: Boolean(res.user.hasPharmacyAccess),
          role: effectiveRole,
          bloodGroup: res.user.patientProfile?.bloodGroup ?? null,
          patientProfile: res.user.patientProfile || null,
          avatar:
            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200',
        };
        setUser(userObj);
        tokenStorage.setSession({ user: userObj, accessToken: res.accessToken });
        // Background warm-up for Super Admin so dashboard loads immediately
        if (effectiveRole === 'SUPER_ADMIN') {
          import('../services/api/admin.api').then((m) => m.adminApi?.fetchAllEntities?.(false)).catch(() => {});
        }
        return { user: userObj, token: res.accessToken };
      }

      // Fallback hydration during backend rollout
      try {
        const fullProfile = await userApi.getProfile();
        const effectiveRole = await resolveClinicOrPharmacyRole(
          fullProfile.role?.name || fullProfile.role || backendRole,
          fullProfile
        );
        const userObj = {
          id: fullProfile.id,
          name: fullProfile.fullName,
          fullName: fullProfile.fullName,
          email: fullProfile.email,
          phone: fullProfile.phone,
          hasClinicAccess: Boolean(fullProfile.hasClinicAccess || fullProfile.hasClinicService),
          hasPharmacyAccess: Boolean(fullProfile.hasPharmacyAccess || fullProfile.hasMedicineService),
          hasClinicService: Boolean(fullProfile.hasClinicAccess || fullProfile.hasClinicService),
          hasMedicineService: Boolean(fullProfile.hasPharmacyAccess || fullProfile.hasMedicineService),
          role: effectiveRole,
          bloodGroup: fullProfile.patientProfile?.bloodGroup ?? null,
          patientProfile: fullProfile.patientProfile,
          avatar:
            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200',
        };
        setUser(userObj);
        tokenStorage.setSession({ user: userObj, accessToken: res.accessToken });
        return { user: userObj, token: res.accessToken };
      } catch {
        const loginProfile = { ...(res.user || {}) };
      const effectiveRole = await resolveClinicOrPharmacyRole(backendRole, loginProfile);
        const fallbackUser = {
          ...res.user,
          name: res.user?.fullName,
          role: effectiveRole,
        hasClinicAccess: Boolean(loginProfile?.hasClinicAccess || loginProfile?.hasClinicService),
        hasPharmacyAccess: Boolean(loginProfile?.hasPharmacyAccess || loginProfile?.hasMedicineService),
        hasClinicService: Boolean(loginProfile?.hasClinicAccess || loginProfile?.hasClinicService),
        hasMedicineService: Boolean(loginProfile?.hasPharmacyAccess || loginProfile?.hasMedicineService),
        };
        setUser(fallbackUser);
        tokenStorage.setSession({ user: fallbackUser, accessToken: res.accessToken });
        return { user: fallbackUser, token: res.accessToken };
      }
    } finally {
      setIsLoading(false);
    }
  };

  const register = async ({ fullName, name, email, phone, password }) => {
    setIsLoading(true);
    try {
      const res = await authApi.register({
        fullName: fullName || name,
        email,
        phone,
        password,
      });
      setToken(res.accessToken);

      try {
        const fullProfile = await userApi.getProfile();
        const userObj = {
          id: fullProfile.id,
          name: fullProfile.fullName,
          fullName: fullProfile.fullName,
          email: fullProfile.email,
          phone: fullProfile.phone,
          role: normalizeRole(fullProfile.role?.name || fullProfile.role || res.user?.role),
          bloodGroup: fullProfile.patientProfile?.bloodGroup ?? null,
          patientProfile: fullProfile.patientProfile,
          avatar:
            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200',
        };
        setUser(userObj);
        return { user: userObj, token: res.accessToken };
      } catch {
        const fallbackUser = {
          ...res.user,
          name: res.user?.fullName,
          role: normalizeRole(res.user?.role),
        };
        setUser(fallbackUser);
        return { user: fallbackUser, token: res.accessToken };
      }
    } finally {
      setIsLoading(false);
    }
  };

  const sendOtp = async (phone) => {
    return await authApi.sendOtp(phone);
  };

  const verifyLoginOtp = async ({ phone, otp }) => {
    setIsLoading(true);
    try {
      const res = await authApi.verifyLoginOtp({ phone, otp });
      setToken(res.accessToken);
      const userObj = {
        ...res.user,
        name: res.user?.fullName || res.user?.name,
        fullName: res.user?.fullName || res.user?.name,
        role: normalizeRole(res.user?.role || 'PATIENT'),
      };
      setUser(userObj);
      tokenStorage.setSession({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        sessionId: res.sessionId,
        user: userObj,
      });
      return { user: userObj, token: res.accessToken };
    } finally {
      setIsLoading(false);
    }
  };

  const registerWithOtp = async ({ fullName, phone, email, otp, password }) => {
    setIsLoading(true);
    try {
      const res = await authApi.registerWithOtp({ fullName, phone, email, otp, password });
      setToken(res.accessToken);
      const userObj = {
        ...res.user,
        name: res.user?.fullName || res.user?.name || fullName,
        fullName: res.user?.fullName || res.user?.name || fullName,
        role: normalizeRole(res.user?.role || 'PATIENT'),
      };
      setUser(userObj);
      tokenStorage.setSession({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        sessionId: res.sessionId,
        user: userObj,
      });
      return { user: userObj, token: res.accessToken };
    } finally {
      setIsLoading(false);
    }
  };

  const verifyOtp = async ({ phone, otp, fullName, email, isNewUser, password }) => {
    if (isNewUser) {
      return await registerWithOtp({ fullName, phone, email, otp, password });
    }
    return await verifyLoginOtp({ phone, otp });
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch (err) {
      console.warn('Backend logout error:', err.message);
    } finally {
      setUser(null);
      setToken(null);
    }
  };

  // Demo / quick switch login helper for workspace testing & verification
  const demoLogin = (targetRole) => {
    const roleUpper = normalizeRole(targetRole);
    const demoProfiles = {
      SUPER_ADMIN: {
        id: 'usr-admin-01',
        name: 'Rajiv Sen',
        fullName: 'Rajiv Sen',
        email: 'rajiv.sen@oshudwala.in',
        phone: '+91 98301 22334',
        role: 'SUPER_ADMIN',
        avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&q=80&w=200',
      },
      DOCTOR: {
        id: 'usr-doc-01',
        name: 'Dr. Priya Sharma',
        fullName: 'Dr. Priya Sharma',
        email: 'dr.priya@oshudwala.in',
        phone: '+91 98302 33445',
        role: 'DOCTOR',
        specialization: 'MBBS, MD (General Medicine)',
        clinic: 'Apollo Clinic, Salt Lake Kolkata',
        room: 'Room 204',
        avatar: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&q=80&w=200',
      },
      PHARMACY: {
        id: 'usr-pharm-01',
        name: 'Subhash Bose',
        fullName: 'Subhash Bose (Chief Pharmacist)',
        email: 'medplus.sector5@oshudwala.in',
        phone: '+91 98303 44556',
        role: 'PHARMACY',
        pharmacyName: 'MedPlus Pharmacy - Sector V',
        license: 'WB-BIO-2023-9942',
        avatar: 'https://images.unsplash.com/photo-1582750433449-648ed127bb54?auto=format&fit=crop&q=80&w=200',
      },
      RIDER: {
        id: 'usr-rider-01',
        name: 'Rahul Das',
        fullName: 'Rahul Das',
        email: 'rahul.rider@oshudwala.in',
        phone: '+91 98304 55667',
        role: 'RIDER',
        gender: 'male',
        vehicle: 'Hero Electric (WB-02-AZ-4921)',
        zone: 'Kolkata South & Salt Lake',
        avatar: '/avatars/male-rider.svg',
      },
      CLINIC: {
        id: 'usr-clinic-01',
        name: 'Apollo Clinic Salt Lake',
        fullName: 'Apollo Clinic Operations Desk',
        email: 'desk.saltlake@apolloclinic.com',
        phone: '+91 98305 66778',
        role: 'CLINIC',
        clinic: 'Apollo Clinic, Salt Lake Kolkata',
        avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=200',
      },
      RECEPTIONIST: {
        id: 'usr-clinic-01',
        name: 'Apollo Clinic Salt Lake',
        fullName: 'Apollo Clinic Operations Desk',
        email: 'desk.saltlake@apolloclinic.com',
        phone: '+91 98305 66778',
        role: 'CLINIC',
        clinic: 'Apollo Clinic, Salt Lake Kolkata',
        avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=200',
      },
      PATIENT: {
        id: 'usr-patient-01',
        name: 'Ayon Paul',
        fullName: 'Ayon Paul',
        email: 'ayon.paul@example.com',
        phone: '+91 98300 11223',
        role: 'PATIENT',
        bloodGroup: 'B+',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200',
      },
    };

    const targetUser = demoProfiles[roleUpper] || demoProfiles.PATIENT;
    const fakeToken = `demo_jwt_token_${roleUpper.toLowerCase()}_${Date.now()}`;
    tokenStorage.setSession({
      accessToken: fakeToken,
      refreshToken: fakeToken,
      sessionId: `demo_session_${roleUpper}`,
      user: targetUser,
    });
    setUser(targetUser);
    setToken(fakeToken);
    return targetUser;
  };

  const updateUserProfile = async (updatedFields = {}) => {
    // Shudhu je field gulo pathano hoyeche (undefined na) segulo backend e jabe.
    // Tai ekta field pathale onno field mushe jay na.
    const payload = {};
    const newName = updatedFields.name ?? updatedFields.fullName;
    if (newName !== undefined) payload.fullName = newName;
    ['email', 'gender', 'dateOfBirth', 'bloodGroup', 'allergies', 'medicalNotes'].forEach((key) => {
      if (updatedFields[key] !== undefined) payload[key] = updatedFields[key];
    });

    const updated = await userApi.updateProfile(payload);
    const pp = updated?.patientProfile ?? null;

    // null mane "mushe dewa hoyeche", tai ?? null, || na
    const nextUser = {
      ...user,
      name: updated?.fullName ?? user?.name,
      fullName: updated?.fullName ?? user?.fullName,
      email: updated?.email ?? null,
      gender: pp?.gender ?? null,
      dateOfBirth: pp?.dateOfBirth ?? null,
      bloodGroup: pp?.bloodGroup ?? null,
      allergies: pp?.allergies ?? null,
      medicalNotes: pp?.medicalNotes ?? null,
      patientProfile: pp,
    };
    setUser(nextUser);
    tokenStorage.setSession({ user: nextUser });
    return updated;
  };

  // Helper function to resolve navigation target based on role
  const getRoleDefaultPath = (roleToCheck) => {
    const role = normalizeRole(roleToCheck || user?.role);
    switch (role) {
      case 'SUPER_ADMIN':
        return '/admin';
      case 'DOCTOR':
        return '/doctor';
      case 'PHARMACY':
      case 'PHARMACIST':
        return '/pharmacy';
      case 'RIDER':
        return '/rider';
      case 'CLINIC':
      case 'RECEPTIONIST':
        return '/clinic';
      case 'PATIENT':
      default:
        return '/';
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token && !!user,
        isLoading,
        login,
        register,
        sendOtp,
        verifyOtp,
        verifyLoginOtp,
        registerWithOtp,
        logout,
        demoLogin,
        updateUserProfile,
        refreshUserProfile,
        getRoleDefaultPath,
        isSuperAdmin: normalizeRole(user?.role) === 'SUPER_ADMIN',
        isDoctor: normalizeRole(user?.role) === 'DOCTOR',
        isPharmacy: ['PHARMACY', 'PHARMACIST'].includes(normalizeRole(user?.role)),
        isRider: normalizeRole(user?.role) === 'RIDER',
        isClinic: ['CLINIC', 'RECEPTIONIST'].includes(normalizeRole(user?.role)),
        isReceptionist: ['CLINIC', 'RECEPTIONIST'].includes(normalizeRole(user?.role)),
        isPatient: normalizeRole(user?.role) === 'PATIENT',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
