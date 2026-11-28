import apiClient from './client';

export const referralApi = {
  /**
   * Get current patient's referral code, coin balance, and referral ledger
   * GET /referrals/my
   */
  getMyReferral: async () => {
    const res = await apiClient.get('/referrals/my');
    return res.data?.data || res.data;
  },

  /**
   * Apply someone else's referral code to current account (new patient before 1st order)
   * POST /referrals/apply
   */
  applyReferral: async (referralCodeOrId) => {
    const res = await apiClient.post('/referrals/apply', {
      referralCode: referralCodeOrId,
      code: referralCodeOrId,
      referrerId: referralCodeOrId,
    });
    return res.data?.data || res.data;
  },

  /**
   * Super Admin reward endpoint
   * POST /referrals/:id/reward
   */
  rewardReferral: async (id, rewardCoins = 5000) => {
    const res = await apiClient.post(`/referrals/${id}/reward`, { rewardCoins });
    return res.data?.data || res.data;
  },
};

export default referralApi;
