/**
 * Resolve the effective payment method for a backend delivery/order record.
 * Reads `order.deliveryAddress.paymentMethod` first because Order.paymentMethod in Prisma
 * only models COD while rider doorstep UPI / digital selections are recorded on deliveryAddress.
 */
export const resolveDeliveryPaymentMethod = (ord = {}, delivery = {}) => {
  const addr = ord?.deliveryAddress || {};
  const raw = addr.paymentMethod || delivery?.paymentMethod || ord?.paymentMethod || 'COD';
  return String(raw).trim().toUpperCase() || 'COD';
};

const PAYMENT_TYPE_META = {
  COD: { label: 'Cash (COD)', className: 'text-amber-700' },
  CASH: { label: 'Cash (COD)', className: 'text-amber-700' },
  'CASH ON DELIVERY (COD)': { label: 'Cash (COD)', className: 'text-amber-700' },
  UPI: { label: 'UPI / QR', className: 'text-emerald-700' },
  UPI_QR: { label: 'UPI / QR', className: 'text-emerald-700' },
  QR: { label: 'UPI / QR', className: 'text-emerald-700' },
  ONLINE: { label: 'Paid Online', className: 'text-blue-700' },
  PREPAID: { label: 'Paid Online', className: 'text-blue-700' },
  RAZORPAY: { label: 'Paid Online', className: 'text-blue-700' },
  CARD: { label: 'Card / Online', className: 'text-blue-700' },
  NETBANKING: { label: 'NetBanking', className: 'text-blue-700' },
  WALLET: { label: 'Wallet / Coins', className: 'text-emerald-700' },
  COINS: { label: 'Oshud Coins', className: 'text-emerald-700' },
};

/**
 * Return display label and text color class for a delivery's payment type.
 */
export const getPaymentTypeMeta = (paymentMethod) => {
  const key = String(paymentMethod || 'COD').trim().toUpperCase();
  return PAYMENT_TYPE_META[key] || { label: key || 'COD', className: 'text-emerald-700' };
};
