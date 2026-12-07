import apiClient, { tokenStorage } from './client';

// Backend er error response theke readable message banay.
// Backend pathay: { message: "Validation Error", errors: [{ field: "body.gender", message: "..." }] }
export const getApiErrorMessage = (error, fallback = 'Something went wrong') => {
  const data = error?.data ?? error?.response?.data;
  const list = Array.isArray(data?.errors) ? data.errors : [];
  if (list.length > 0) {
    return list
      .map((e) => (e?.field ? `${String(e.field).replace(/^body\./, '')}: ${e.message}` : e?.message))
      .filter(Boolean)
      .join(', ');
  }
  return data?.message || error?.message || fallback;
};

export const userApi = {
  // Backend er profile response ta session er user e boshay.
  // GET ar PUT dujon ei ek function diye jay, tai session sob somoy ek rokom thake.
  _syncProfileToSession(profile) {
    if (!profile) return;
    const currentUser = tokenStorage.getUser() || {};
    const pp = 'patientProfile' in profile ? profile.patientProfile : currentUser.patientProfile;
    const balance = profile.coinAccount?.balance;

    tokenStorage.setSession({
      user: {
        ...currentUser,
        id: profile.id ?? currentUser.id,
        fullName: profile.fullName ?? currentUser.fullName,
        phone: profile.phone ?? currentUser.phone,
        // null mane "mushe dewa hoyeche", tai ?? na diye 'in' diye dekhi
        email: 'email' in profile ? profile.email : currentUser.email,
        role: profile.role?.name || profile.role || currentUser.role,
        referralCode: profile.referralCode ?? currentUser.referralCode,
        coinAccount: profile.coinAccount ?? currentUser.coinAccount,
        coins: balance !== undefined ? Number(balance) : Number(currentUser.coins ?? 0),
        gender: pp?.gender ?? null,
        dateOfBirth: pp?.dateOfBirth ?? null,
        bloodGroup: pp?.bloodGroup ?? null,
        allergies: pp?.allergies ?? null,
        medicalNotes: pp?.medicalNotes ?? null,
        patientProfile: pp ?? null,
      },
    });
  },

  /**
   * GET /api/v1/users/profile
   */
  async getMe() {
    const response = await apiClient.get('/users/profile');
    const profile = response.data?.data || response.data;
    this._syncProfileToSession(profile);
    return profile;
  },

  async getProfile() {
    return this.getMe();
  },

  /**
   * PUT /api/v1/users/profile
   * Backend GET er motoi full profile ferot dey, tai shorashori session sync.
   */
  async updateProfile(profileData) {
    const response = await apiClient.put('/users/profile', profileData);
    const updated = response.data?.data || response.data;
    this._syncProfileToSession(updated);
    return updated;
  },

  /** GET /api/v1/users/addresses */
  async getAddresses() {
    const response = await apiClient.get('/users/addresses');
    return response.data?.data || response.data || [];
  },

  /** POST /api/v1/users/addresses */
  async addAddress(addressData) {
    const response = await apiClient.post('/users/addresses', addressData);
    return response.data?.data || response.data;
  },

  /** PUT /api/v1/users/addresses/:id, update howa address ferot ashe */
  async updateAddress(id, addressData) {
    const response = await apiClient.put(`/users/addresses/${id}`, addressData);
    return response.data?.data || response.data;
  },

  /** DELETE /api/v1/users/addresses/:id (soft delete) */
  async deleteAddress(id) {
    const response = await apiClient.delete(`/users/addresses/${id}`);
    return response.data?.data || response.data;
  },
};

export default userApi;
