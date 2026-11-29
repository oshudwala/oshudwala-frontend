import apiClient from './client';

export const deliveryApi = {
  /**
   * Super Admin or Pharmacy assigns ready orders to a rider
   * POST /deliveries/assign
   */
  async assignDeliveries(riderId, orderIds) {
    const ids = Array.isArray(orderIds) ? orderIds : [orderIds];
    try {
      const res = await apiClient.post('/deliveries/assign', {
        riderId,
        orderIds: ids,
      });
      return res.data?.data || res.data;
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to assign rider';
      throw new Error(msg);
    }
  },

  /**
   * Fetch active pickup QR for an order
   * GET /deliveries/order/:orderId/pickup-qr
   */
  async getOrderPickupQr(orderId) {
    try {
      const res = await apiClient.get(`/deliveries/order/${orderId}/pickup-qr`);
      const data = res.data?.data || res.data;
      if (data?.qrToken) {
        return {
          orderId: data.orderId || orderId,
          orderNumber: data.orderNumber || orderId,
          token: data.qrToken,
          qrToken: data.qrToken,
          generatedAt: Date.now(),
          expiresAt: data.expiresAt
            ? new Date(data.expiresAt).getTime()
            : Date.now() + 15 * 60 * 1000,
          durationMinutes: data.durationMinutes || 15,
          assignedRider: data.assignedRider,
          items: data.items,
          isBackendVerified: true,
        };
      }
      throw new Error(data?.message || 'Authentic pickup QR not available');
    } catch (err) {
      const errMsg =
        err.response?.data?.message ||
        err.message ||
        'No delivery rider has been assigned by Admin to this order yet.';
      const customError = new Error(errMsg);
      customError.status = err.response?.status;
      customError.isNoRider =
        err.response?.status === 400 ||
        errMsg.toLowerCase().includes('rider') ||
        errMsg.toLowerCase().includes('assigned');
      throw customError;
    }
  },

  /**
   * Rider fetches their active assigned deliveries
   * GET /deliveries/my
   */
  async getMyDeliveries() {
    const res = await apiClient.get('/deliveries/my');
    return res.data?.data || res.data || [];
  },

  /**
   * Rider scans pickup QR to verify handover and mark order as OUT_FOR_DELIVERY
   * POST /deliveries/pickup-qr/scan
   */
  async scanPickupQr(qrToken) {
    try {
      const res = await apiClient.post('/deliveries/pickup-qr/scan', { qrToken });
      return res.data?.data || res.data;
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Invalid or unauthorized pickup QR code.';
      throw new Error(msg);
    }
  },

  /**
   * Rider submits patient OTP to mark order as DELIVERED
   * POST /deliveries/:deliveryId/complete
   */
  async completeDelivery(deliveryIdOrOrderId, otp, paymentMethod = 'COD') {
    try {
      const res = await apiClient.post(`/deliveries/${deliveryIdOrOrderId}/complete`, {
        otp,
        paymentMethod: (paymentMethod || 'COD').toUpperCase(),
      });
      return res.data?.data || res.data;
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to complete delivery. Please verify OTP.';
      throw new Error(msg);
    }
  },
};

export default deliveryApi;