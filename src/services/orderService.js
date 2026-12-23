import apiClient from './api';
import { formatOrderAddress } from '../utils/addressFormat';
import { formatOrderTimeIST } from '../utils/dateFormat';


const USER_ORDERS_CACHE_PREFIX = 'ow_user_orders_v1_';
let __userOrdersMemCache = { key: null, data: null };
let __userOrdersInflight = null;

const getActiveOrdersUserKey = () => {
  try {
    const raw = localStorage.getItem('oshud_user');
    if (!raw) return 'anon';
    const u = JSON.parse(raw);
    return u?.id || u?.userId || u?.phone || 'anon';
  } catch {
    return 'anon';
  }
};

const readUserOrdersCache = () => {
  const key = getActiveOrdersUserKey();
  if (key === 'anon') return [];
  if (__userOrdersMemCache.key === key && Array.isArray(__userOrdersMemCache.data)) {
    return __userOrdersMemCache.data;
  }
  try {
    const raw = sessionStorage.getItem(USER_ORDERS_CACHE_PREFIX + key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        __userOrdersMemCache = { key, data: parsed };
        return parsed;
      }
    }
  } catch {}
  return [];
};

const writeUserOrdersCache = (list) => {
  const key = getActiveOrdersUserKey();
  if (key === 'anon' || !Array.isArray(list)) return;
  __userOrdersMemCache = { key, data: list };
  try {
    sessionStorage.setItem(USER_ORDERS_CACHE_PREFIX + key, JSON.stringify(list));
  } catch {}
};

const clearUserOrdersCache = () => {
  const key = getActiveOrdersUserKey();
  __userOrdersMemCache = { key: null, data: null };
  try {
    if (key !== 'anon') sessionStorage.removeItem(USER_ORDERS_CACHE_PREFIX + key);
  } catch {}
};

const isUuid = (val) =>
  typeof val === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val);

const normalizeOrder = (o) => {
  if (!o) return null;
  const subtotal = o.subtotal !== undefined ? Number(o.subtotal) : Number(o.subtotalPaise || 0) / 100;
  const deliveryFee = o.deliveryFee !== undefined ? Number(o.deliveryFee) : Number(o.deliveryFeePaise || 0) / 100;
  const discount = o.discount !== undefined ? Number(o.discount) : Number(o.couponDiscountPaise || 0) / 100;

  const addr = o.deliveryAddress || {};

  let coinDiscount =
    Number(o.coinDiscount || 0) > 0
      ? Number(o.coinDiscount)
      : Number(o.coinDiscountPaise || 0) > 0
      ? Number(o.coinDiscountPaise) / 100
      : Number(o.coinsUsed || 0) > 0
      ? Number(o.coinsUsed) / 100
      : Number(addr.coinDiscount || 0) > 0
      ? Number(addr.coinDiscount)
      : Number(addr.coinsUsed || 0) > 0
      ? Number(addr.coinsUsed) / 100
      : 0;

  const packageFee =
    o.packageFee !== undefined && o.packageFee !== null
      ? Number(o.packageFee)
      : o.packagingFee !== undefined && o.packagingFee !== null
      ? Number(o.packagingFee)
      : o.packagingFeePaise !== undefined && o.packagingFeePaise !== null
      ? Number(o.packagingFeePaise) / 100
      : addr.packageFee !== undefined && addr.packageFee !== null
      ? Number(addr.packageFee)
      : addr.packagingFee !== undefined && addr.packagingFee !== null
      ? Number(addr.packagingFee)
      : addr.packagingFeePaise !== undefined && addr.packagingFeePaise !== null
      ? Number(addr.packagingFeePaise) / 100
      : (subtotal > 0 ? 6 : 0);

  const subtotalRs = subtotal;
  const defaultPlatformFee =
    subtotalRs <= 0 ? 0 :
    subtotalRs < 999 ? 9 :
    subtotalRs < 1999 ? 12 :
    subtotalRs < 2999 ? 15 :
    subtotalRs < 3999 ? 20 :
    subtotalRs < 5000 ? 25 : 30;

  const platformFee =
    o.platformFee !== undefined && o.platformFee !== null
      ? Number(o.platformFee)
      : o.platformFeePaise !== undefined && o.platformFeePaise !== null
      ? Number(o.platformFeePaise) / 100
      : addr.platformFee !== undefined && addr.platformFee !== null
      ? Number(addr.platformFee)
      : addr.platformFeePaise !== undefined && addr.platformFeePaise !== null
      ? Number(addr.platformFeePaise) / 100
      : defaultPlatformFee;

  let total = o.total !== undefined ? Number(o.total) : Number(o.totalPaise || 0) / 100;
  const preCoinTotal = Math.max(0, subtotal - discount + deliveryFee + packageFee + platformFee);
  const rawDiff = Number((preCoinTotal - total).toFixed(2));
  if (coinDiscount <= 0 && total > 0 && rawDiff >= 0.01 && rawDiff <= Math.max(0, subtotal - discount) + 0.01) {
    coinDiscount = rawDiff;
  }
  const coinsUsed = Number(o.coinsUsed || o.coinDiscountPaise || addr.coinsUsed || Math.round(coinDiscount * 100) || 0);
  const expectedTotal = Math.max(0, preCoinTotal - coinDiscount);

  if (total <= 0 || ((packageFee > 0 || platformFee > 0) && Math.abs(total - (subtotal - discount - coinDiscount + deliveryFee)) < 0.05)) {
    total = expectedTotal;
  }
  const fullAddress = formatOrderAddress(o, '');

  const rawItems = o.items || [];
  const normalizedItems = rawItems.map((it) => {
    const qty = Number(it.qty || it.quantity || 1);
    const price =
      it.price !== undefined
        ? Number(it.price)
        : Number(it.unitPricePaise || it.mrpPaise || 0) / 100;
    return {
      id: it.id,
      name: it.name || it.nameSnapshot || it.product?.name || 'Prescription Medicine',
      qty,
      quantity: qty,
      price,
      unitPrice: price,
      lineTotal: Number(it.lineTotal || (it.lineTotalPaise ? it.lineTotalPaise / 100 : price * qty)),
      requiresPrescription: Boolean(it.requiresPrescription),
      form: it.form || it.packaging || 'Pack',
    };
  });

  const otp = o.deliveryOtp || addr.deliveryOtp || '9876';
  const isCancelled = o.status === 'CANCELLED' || o.status === 'REJECTED';

  const placedTs = o.placedAt || o.createdAt || null;
  const acceptedTs = o.acceptedAt || null;
  const readyTs = o.readyAt || null;
  const pickedUpTs = o.pickedUpAt || o.delivery?.pickedUpAt || null;
  const deliveredTs = o.deliveredAt || o.delivery?.deliveredAt || null;
  const cancelledTs = o.cancelledAt || null;

  const rawTimeline = Array.isArray(o.timeline) && o.timeline.length > 0 ? o.timeline : null;
  const normalizedTimeline = rawTimeline
    ? rawTimeline.map((step) => {
        if (step?.timestamp) {
          const ist = formatOrderTimeIST(step.timestamp);
          if (ist) {
            const riderSuffix =
              typeof step.time === 'string' && step.time.includes('(')
                ? ` ${step.time.slice(step.time.indexOf('('))}`
                : '';
            return { ...step, time: `${ist}${riderSuffix}` };
          }
        }
        return step;
      })
    : isCancelled
    ? [
        {
          status: 'Order Placed & Confirmed',
          timestamp: placedTs,
          time: formatOrderTimeIST(placedTs, 'Placed'),
          completed: true,
        },
        {
          status: o.status === 'REJECTED' ? 'Order Rejected' : 'Order Cancelled',
          timestamp: cancelledTs,
          time: formatOrderTimeIST(cancelledTs, 'Cancelled'),
          completed: true,
        },
      ]
    : [
        {
          status: 'Order Placed & Confirmed',
          timestamp: placedTs,
          time: formatOrderTimeIST(placedTs, 'Placed'),
          completed: true,
        },
        {
          status: 'Pharmacy Approved & Packed',
          timestamp: acceptedTs || readyTs,
          time:
            o.status !== 'PENDING_PHARMACY_REVIEW'
              ? formatOrderTimeIST(acceptedTs || readyTs, 'Completed')
              : 'In Review',
          completed: o.status !== 'PENDING_PHARMACY_REVIEW',
        },
        {
          status: 'Rider Out For Delivery',
          timestamp: pickedUpTs,
          time: ['OUT_FOR_DELIVERY', 'SHIPPED', 'PICKED_UP', 'DELIVERED'].includes(o.status)
            ? formatOrderTimeIST(pickedUpTs, 'Dispatched')
            : 'Pending',
          completed: ['OUT_FOR_DELIVERY', 'SHIPPED', 'PICKED_UP', 'DELIVERED'].includes(o.status),
        },
        {
          status: 'Delivered to Doorstep',
          timestamp: deliveredTs,
          time:
            o.status === 'DELIVERED'
              ? formatOrderTimeIST(deliveredTs, 'Delivered')
              : 'Pending',
          completed: o.status === 'DELIVERED',
        },
      ];

  return {
    ...o,
    id: o.orderNumber || o.id,
    backendId: o.id,
    orderNumber: o.orderNumber || o.id,
    status: o.status,
    placedAt: placedTs,
    createdAt: placedTs,
    acceptedAt: acceptedTs,
    readyAt: readyTs,
    pickedUpAt: pickedUpTs,
    deliveredAt: deliveredTs,
    cancelReason: o.cancelReason || null,
    cancelledAt: cancelledTs,
    cancelledByRole: o.cancelledByRole || null,
    cancelledByLabel: o.cancelledByLabel || null,
    cancelledByName: o.cancelledByName || null,
    total,
    subtotal,
    deliveryFee,
    packageFee,
    packagingFee: packageFee,
    platformFee,
    discount,
    coinDiscount,
    coinsUsed,
    deliveryOtp: otp,
    address: fullAddress,
    area: o.area || addr.area || '',
    landmark: o.landmark || addr.landmark || '',
    city: o.city || addr.city || '',
    state: o.state || addr.state || '',
    pincode: o.pincode || addr.pincode || '',
    customerName: o.customerName || addr.fullName || 'Customer',
    customerPhone: o.customerPhone || addr.phone || '',
    pharmacyName: o.pharmacyName || o.pharmacy?.name || 'Licensed Partner Pharmacy',
    pharmacyAddress: o.pharmacyAddress || [o.pharmacy?.line1, o.pharmacy?.city].filter(Boolean).join(', ') || '',
    pharmacyPhone: o.pharmacyPhone || o.pharmacy?.phone || '',
    pharmacyGstin: o.pharmacyGstin || o.pharmacy?.gstin || '',
    pharmacyCode: o.pharmacyCode || o.pharmacy?.pharmacyCode || '',
    pharmacyLicense: o.pharmacyLicense || o.pharmacy?.licenseNumber || '',
    items: normalizedItems,
    timeline: normalizedTimeline,
  };
};

export const orderService = {
  /**
   * Place an order with verified pharmacy
   * POST /api/v1/orders
   */
  async placeOrder({
    items,
    address,
    addressId,
    paymentMethod,
    deliverySlot,
    prescriptionId,
    prescriptionFileName,
    couponCode,
    subtotal,
    totalMrp,
    packagingFee,
    platformFee,
    deliveryFee,
    discount,
    cashback,
    walletDeducted,
    coinsUsed,
    useCoins,
    total,
  }) {
    const formattedItems = Array.isArray(items)
      ? items.map((it) => ({
          productId: it.productId || it.id,
          id: it.id,
          name: it.name || it.title || 'Medicine Item',
          price: it.price !== undefined ? Number(it.price) : Number(it.unitPrice || it.mrp || 0),
          mrp: it.mrp !== undefined ? Number(it.mrp) : Number(it.price || 0),
          quantity: Math.max(1, parseInt(it.quantity || it.qty, 10) || 1),
          qty: Math.max(1, parseInt(it.quantity || it.qty, 10) || 1),
          image: it.image || (Array.isArray(it.images) ? it.images[0] : null) || (Array.isArray(it.imageUrls) ? it.imageUrls[0] : null) || null,
          prescriptionRequired: Boolean(it.prescriptionRequired || it.requiresPrescription || it.isPrescription),
          requiresPrescription: Boolean(it.prescriptionRequired || it.requiresPrescription || it.isPrescription),
          category: it.category || it.categorySlug || null,
          categoryId: it.categoryId || null,
        }))
      : undefined;

    const payload = {
      addressId: isUuid(addressId) ? addressId : undefined,
      prescriptionId: isUuid(prescriptionId) ? prescriptionId : null,
      couponCode: couponCode ? String(couponCode).trim().toUpperCase() : null,
      items: formattedItems,
      // Metadata / slip details
      address,
      paymentMethod: paymentMethod || 'Cash on Delivery (COD)',
      deliverySlot: deliverySlot || 'Standard Delivery',
      subtotal: totalMrp || subtotal,
      packagingFee: packagingFee || 6,
      platformFee: platformFee || 9,
      deliveryFee,
      discount,
      cashback,
      coinsUsed: Number(coinsUsed || (walletDeducted ? Math.round(walletDeducted * 100) : 0)),
      useCoins: Boolean(useCoins || walletDeducted > 0),
      walletDeducted,
      total,
    };

    try {
      const response = await apiClient.post('/orders', payload);
      return response.data?.data || response.data;
    } catch (err) {
      const errorMsg = err.response?.data?.message || err.message;
      console.warn('Backend order placement API returned:', errorMsg);

      // If backend gave an explicit error (coupon issue, empty cart, validation), throw so user sees it
      if (err.response && (err.response.status === 400 || err.response.status === 422 || err.response.status === 409)) {
        throw new Error(errorMsg || 'Order placement failed. Please verify your order details.');
      }

      // If network offline or completely unhandled server error, throw clear error
      if (err.response?.status === 401) {
        throw new Error('Please sign in to complete your checkout.');
      }

      throw new Error(errorMsg || 'Failed to place order. Please check network connection.');
    }
  },

  /**
   * Retrieve active and past orders for authenticated user
   * GET /api/v1/orders
   */
  getCachedUserOrders() {
    return readUserOrdersCache();
  },

  clearOrdersCache() {
    clearUserOrdersCache();
  },

  async getUserOrders() {
    if (__userOrdersInflight) return __userOrdersInflight;
    __userOrdersInflight = (async () => {
      try {
        let response;
        try {
          response = await apiClient.get('/orders/my');
        } catch {
          response = await apiClient.get('/orders');
        }
        const raw = response?.data?.data || response?.data || [];
        const list = Array.isArray(raw) ? raw : [];
        const normalized = list.map(normalizeOrder).filter(Boolean);
        writeUserOrdersCache(normalized);
        return normalized;
      } catch (err) {
        console.warn('orderService.getUserOrders notice:', err.message);
        return readUserOrdersCache();
      } finally {
        __userOrdersInflight = null;
      }
    })();
    return __userOrdersInflight;
  },

  /**
   * Get single order details
   * GET /api/v1/orders/:id
   */
  async getOrderById(id) {
    const response = await apiClient.get(`/orders/${id}`);
    const data = response.data?.data || response.data;
    return normalizeOrder(data);
  },

  /**
   * Cancel an undelivered order
   * PATCH /api/v1/orders/:id/cancel
   */
  async cancelOrder(orderId, cancelReason = '') {
    const response = await apiClient.patch(
      `/orders/${orderId}/cancel`,
      { cancelReason: cancelReason?.trim() || undefined },
      { timeout: 45000 }
    );
    const data = response.data?.data || response.data;
    clearUserOrdersCache();
    return normalizeOrder(data);
  },
};

export default orderService;
