import apiClient from './client';

const PHARM_ORDERS_CACHE_PREFIX = 'ow_pharm_orders_v1_';
const __pharmOrdersMem = new Map();
const __pharmOrdersInflight = new Map();

const getOrderActorKey = (pharmacyId = '') => {
  try {
    const raw = localStorage.getItem('oshud_user');
    const u = raw ? JSON.parse(raw) : null;
    const uid = u?.id || u?.userId || 'anon';
    return uid + '::' + (pharmacyId || 'default');
  } catch {
    return 'anon::' + (pharmacyId || 'default');
  }
};

const readPharmOrdersCache = (pharmacyId = '') => {
  const key = getOrderActorKey(pharmacyId);
  if (key.startsWith('anon::')) return [];
  if (__pharmOrdersMem.has(key)) return __pharmOrdersMem.get(key);
  try {
    const raw = sessionStorage.getItem(PHARM_ORDERS_CACHE_PREFIX + key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        __pharmOrdersMem.set(key, parsed);
        return parsed;
      }
    }
  } catch {}
  return [];
};

const writePharmOrdersCache = (pharmacyId, list) => {
  const key = getOrderActorKey(pharmacyId);
  if (key.startsWith('anon::') || !Array.isArray(list)) return;
  __pharmOrdersMem.set(key, list);
  try {
    sessionStorage.setItem(PHARM_ORDERS_CACHE_PREFIX + key, JSON.stringify(list));
  } catch {}
};

const clearPharmOrdersCache = () => {
  __pharmOrdersMem.clear();
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(PHARM_ORDERS_CACHE_PREFIX)) sessionStorage.removeItem(k);
    }
  } catch {}
};

export const orderApi = {
  getCachedPharmacyOrders(pharmacyId) {
    return readPharmOrdersCache(pharmacyId);
  },

  clearCache() {
    clearPharmOrdersCache();
  },

  /**
   * Get orders for the primary pharmacy (or specific pharmacy)
   * GET /orders or GET /orders/pharmacy/:pharmacyId
   */
  async getPharmacyOrders(pharmacyId) {
    const endpoint = pharmacyId ? `/orders/pharmacy/${pharmacyId}` : '/orders';
    const key = getOrderActorKey(pharmacyId);
    if (__pharmOrdersInflight.has(key)) return __pharmOrdersInflight.get(key);
    const req = apiClient
      .get(endpoint)
      .then((res) => {
        const list = res.data?.data || res.data || [];
        if (Array.isArray(list)) writePharmOrdersCache(pharmacyId, list);
        return list;
      })
      .finally(() => {
        __pharmOrdersInflight.delete(key);
      });
    __pharmOrdersInflight.set(key, req);
    return req;
  },

  /**
   * Patient gets their own placed orders
   * GET /orders/my
   */
  async getMyOrders() {
    const res = await apiClient.get('/orders/my');
    return res.data?.data || res.data || [];
  },

  /**
   * Register and bill a walk-in / in-store counter order
   * POST /orders/walk-in
   */
  async lookupPatientByPhone(phone) {
    const clean = String(phone || '').replace(/[^0-9]/g, '');
    const normalized =
      clean.length === 12 && clean.startsWith('91')
        ? clean.slice(2)
        : clean.length === 11 && clean.startsWith('0')
          ? clean.slice(1)
          : clean;
    if (normalized.length < 10) return { exists: false, patient: null };
    const response = await apiClient.get('/patients/lookup', { params: { phone: normalized } });
    return response.data?.data || response.data;
  },

  async createWalkInOrder(orderData) {
    const res = await apiClient.post('/orders/walk-in', orderData);
    clearPharmOrdersCache();
    return res.data?.data || res.data;
  },

  /**
   * Place COD / cart order for patient
   * POST /orders
   */
  async placeOrder(payload) {
    const res = await apiClient.post('/orders', payload);
    clearPharmOrdersCache();
    return res.data?.data || res.data;
  },

  /**
   * Transition order status (ACCEPTED, PREPARING, READY_FOR_PICKUP, REJECTED)
   * PATCH /orders/:id/status
   */
  async updateOrderStatus(orderId, status, reason) {
    const res = await apiClient.patch(`/orders/${orderId}/status`, { status, reason });
    clearPharmOrdersCache();
    return res.data?.data || res.data;
  },

  /**
   * Verify prescription for an order (PHARMACY role)
   * PATCH /orders/:id/verify-prescription
   */
  async verifyOrderPrescription(orderId) {
    const res = await apiClient.patch(`/orders/${orderId}/verify-prescription`);
    clearPharmOrdersCache();
    return res.data?.data || res.data;
  },

  /**
   * Cancel order
   * PATCH /orders/:id/cancel
   */
  async cancelOrder(orderId, cancelReason) {
    const res = await apiClient.patch(
      `/orders/${orderId}/cancel`,
      { cancelReason },
      { timeout: 45000 }
    );
    return res.data?.data || res.data;
  },

  /**
   * Download order invoice PDF
   * GET /orders/:id/invoice.pdf
   */
  async downloadInvoicePdf(orderId, orderNumber = 'invoice') {
    const res = await apiClient.get(`/orders/${orderId}/invoice.pdf`, {
      responseType: 'blob',
    });
    const blob = new Blob([res.data], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Invoice-${orderNumber}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    return true;
  },
};

export default orderApi;
