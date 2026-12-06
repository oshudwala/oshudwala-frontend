/**
 * Format structured delivery address fields into a consistent display string
 * across patient, pharmacy, admin, and rider delivery workflows.
 */
export const formatOrderAddress = (orderOrAddr, fallback = 'Home Delivery Address') => {
  if (!orderOrAddr) return fallback;

  const addr = orderOrAddr.deliveryAddress && typeof orderOrAddr.deliveryAddress === 'object'
    ? orderOrAddr.deliveryAddress
    : orderOrAddr;

  const line1 = String(addr.line1 || '').trim();
  const line2 = String(addr.line2 || '').trim();
  const area = String(addr.area || orderOrAddr.area || '').trim();
  const city = String(addr.city || orderOrAddr.city || '').trim();
  const state = String(addr.state || orderOrAddr.state || '').trim();
  const pincode = String(addr.pincode || orderOrAddr.pincode || '').trim();

  const parts = [
    line1,
    line2 && line2.toLowerCase() !== area.toLowerCase() ? line2 : '',
    area,
    city,
    state,
  ].filter(Boolean);

  if (parts.length > 0) {
    const base = parts.join(', ');
    return pincode ? `${base} - ${pincode}` : base;
  }

  const rawAddress = String(orderOrAddr.address || orderOrAddr.deliveryAddressText || '').trim();
  return rawAddress || fallback;
};

export default formatOrderAddress;
