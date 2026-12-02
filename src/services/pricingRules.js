/**
 * Oshud Wala — Official Platform Pricing, Fee & Discount Rules Engine
 * Mirrors backend src/modules/billing/billing.service.ts (backend is single source of truth):
 *  a. Discounted medicine amount (finalMedicineAmount = totalMrp - discount) is the base for all fees
 *  b. Fixed ₹6 packaging fee on every bill
 *  c. Platform fee tiered by finalMedicineAmount:
 *     - ₹0 – ₹999.99: ₹9
 *     - ₹1,000 – ₹1,999.99: ₹12
 *     - ₹2,000 – ₹2,999.99: ₹15
 *     - ₹3,000 – ₹3,999.99: ₹20
 *     - ₹4,000 – ₹4,999.99: ₹25
 *     - ₹5,000 and above: ₹30
 *  d. Delivery fee: <= ₹499 is ₹30, > ₹499 is ₹0 (pickup is always ₹0)
 *  e. Wallet balance can be used to pay for orders, but strictly NOT on prescription medicines.
 */

export const PACKAGING_FEE = 6; // Fixed ₹6 packaging fee on every type of bill

/**
 * Calculates platform fee based on final discounted medicine amount
 * @param {number} finalMedicineAmount
 * @returns {number}
 */
export function calculatePlatformFee(finalMedicineAmount) {
  const amount = Number(finalMedicineAmount) || 0;
  if (amount < 0) return 0;
  if (amount < 1000) return 9;
  if (amount < 2000) return 12;
  if (amount < 3000) return 15;
  if (amount < 4000) return 20;
  if (amount < 5000) return 25;
  return 30; // ₹5000 onwards
}

/**
 * Calculates delivery fee based on final discounted medicine amount.
 * Rule: <= ₹499 is ₹30 delivery charge, > ₹499 is FREE delivery (pickup always ₹0).
 * @param {number} finalMedicineAmount
 * @param {boolean} isPickup
 * @returns {number}
 */
export function calculateDeliveryFee(finalMedicineAmount, isPickup = false) {
  if (isPickup) return 0;
  const amount = Number(finalMedicineAmount) || 0;
  if (amount <= 0) return 0;
  return amount <= 499 ? 30 : 0;
}

/**
 * Calculates discount and cashback for an order
 * @param {number} subtotal
 * @param {object|null} coupon
 * @returns {{ discount: number, cashback: number, discountPercent: number, isHighValueTier: boolean }}
 */
export function calculateDiscountsAndCashback(subtotal, coupon = null) {
  const amount = Number(subtotal) || 0;
  if (amount <= 0) {
    return { discount: 0, cashback: 0, discountPercent: 0, isHighValueTier: false };
  }

  // Exact Coupon discount when coupon is applied
  if (coupon) {
    let discount = 0;
    let pct = 0;

    if (coupon.discountPaise !== undefined) {
      discount = Number(coupon.discountPaise) / 100;
      pct = amount > 0 ? Math.round((discount / amount) * 100) : 0;
    } else if (coupon.discountRupees !== undefined) {
      discount = Number(coupon.discountRupees);
      pct = amount > 0 ? Math.round((discount / amount) * 100) : 0;
    } else if (coupon.discountType === 'PERCENT' || coupon.type === 'percent') {
      pct = Number(coupon.discountValue || coupon.value) || 0;
      let calc = Math.round((amount * pct) / 100);
      const maxDiscount = coupon.maxDiscountPaise
        ? Number(coupon.maxDiscountPaise) / 100
        : (coupon.maxDiscountRupees ? Number(coupon.maxDiscountRupees) : null);
      if (maxDiscount !== null && calc > maxDiscount) {
        calc = maxDiscount;
      }
      discount = calc;
    } else if (coupon.discountType === 'FLAT' || coupon.type === 'fixed') {
      const rawVal = Number(coupon.discountValue || coupon.value) || 0;
      const flatRs = rawVal >= 100 && coupon.discountType === 'FLAT' ? rawVal / 100 : rawVal;
      discount = flatRs;
      pct = amount > 0 ? Math.round((discount / amount) * 100) : 0;
    }

    discount = Math.min(amount, Math.max(0, discount));
    return {
      discount,
      cashback: 0,
      discountPercent: pct,
      isHighValueTier: false,
    };
  }

  // High-value tier: Orders > ₹4999 get 18% direct discount + 2% wallet cashback
  if (amount > 4999) {
    const discount = Math.round((amount * 18) / 100);
    const cashback = Math.round((amount * 2) / 100);
    return {
      discount,
      cashback,
      discountPercent: 18,
      isHighValueTier: true,
    };
  }

  return {
    discount: 0,
    cashback: 0,
    discountPercent: 0,
    isHighValueTier: false,
  };
}

/**
 * Calculates maximum wallet balance eligible for deduction.
 * Rule: Wallet balance CAN be used in bills, but strictly NOT on prescription medicines.
 * @param {Array} items
 * @param {number} availableWalletBalance
 * @returns {{ eligibleAmount: number, prescriptionAmount: number, maxWalletDeduction: number }}
 */
export function calculateWalletEligibility(items = [], availableWalletBalance = 0) {
  const walletBalance = Number(availableWalletBalance) || 0;
  if (walletBalance <= 0 || !Array.isArray(items) || items.length === 0) {
    return { eligibleAmount: 0, prescriptionAmount: 0, maxWalletDeduction: 0 };
  }

  let nonPrescriptionTotal = 0;
  let prescriptionTotal = 0;

  items.forEach((item) => {
    const itemTotal = (Number(item.price) || 0) * (Number(item.quantity || item.qty) || 1);
    const isRxRequired = Boolean(
      item.prescriptionRequired ||
      item.isPrescription ||
      item.requiresPrescription ||
      item.schedule === 'H' ||
      item.schedule === 'H1'
    );

    if (isRxRequired) {
      prescriptionTotal += itemTotal;
    } else {
      nonPrescriptionTotal += itemTotal;
    }
  });

  const maxWalletDeduction = Math.min(nonPrescriptionTotal, walletBalance);

  return {
    eligibleAmount: nonPrescriptionTotal,
    prescriptionAmount: prescriptionTotal,
    maxWalletDeduction,
  };
}

/**
 * Comprehensive Bill Calculator for an Order
 * All fees are calculated on finalMedicineAmount (after discount).
 * @param {object} params
 * @returns {object} Full bill breakdown
 */
export function calculateOrderBill({
  items = [],
  customSubtotal = null,
  appliedCoupon = null,
  deliveryFee = null,
  isPickup = false,
  walletAmountToUse = 0,
  availableWalletBalance = 0,
}) {
  // 1. Calculate Total MRP / Subtotal
  let totalMrp = 0;
  if (customSubtotal !== null && customSubtotal !== undefined) {
    totalMrp = Number(customSubtotal) || 0;
  } else if (Array.isArray(items) && items.length > 0) {
    totalMrp = items.reduce(
      (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity || item.qty) || 1),
      0
    );
  }

  // 2. Discount and Cashback (calculated FIRST)
  const { discount, cashback, discountPercent, isHighValueTier } = calculateDiscountsAndCashback(
    totalMrp,
    appliedCoupon
  );

  // 3. Final discounted medicine amount (base for all fees & pharmacy earning)
  const finalMedicineAmount = Math.max(0, totalMrp - discount);

  // 4. Fixed Packaging Fee: ₹6 on every bill
  const packagingFee = totalMrp > 0 ? PACKAGING_FEE : 0;

  // 5. Platform Fee based on finalMedicineAmount slab
  const platformFee = totalMrp > 0 ? calculatePlatformFee(finalMedicineAmount) : 0;

  // 6. Delivery Fee based on finalMedicineAmount (<= ₹499 => ₹30, > ₹499 => ₹0)
  let resolvedDeliveryFee = 0;
  if (isPickup) {
    resolvedDeliveryFee = 0;
  } else if (deliveryFee !== null && deliveryFee !== undefined) {
    resolvedDeliveryFee = Number(deliveryFee) || 0;
  } else {
    resolvedDeliveryFee = calculateDeliveryFee(finalMedicineAmount, isPickup);
  }

  // 7. Wallet Eligibility & Deduction (Not applicable on Rx drugs)
  const { eligibleAmount, prescriptionAmount, maxWalletDeduction } = calculateWalletEligibility(
    items,
    availableWalletBalance
  );

  const walletDeduction = Math.min(Number(walletAmountToUse) || 0, maxWalletDeduction);

  // 8. Net Final Patient Payable
  const grossPayable = finalMedicineAmount + packagingFee + platformFee + resolvedDeliveryFee;
  const finalTotal = Math.max(0, grossPayable - walletDeduction);

  return {
    totalMrp,
    subtotal: totalMrp,
    finalMedicineAmount: Number(finalMedicineAmount.toFixed(2)),
    pharmacyEarning: Number(finalMedicineAmount.toFixed(2)),
    packagingFee,
    platformFee,
    deliveryFee: resolvedDeliveryFee,
    discount,
    cashback,
    discountPercent,
    isHighValueTier,
    walletDeduction,
    maxWalletDeduction,
    prescriptionAmount,
    nonPrescriptionAmount: eligibleAmount,
    finalTotal: Number(finalTotal.toFixed(2)),
  };
}

export default {
  PACKAGING_FEE,
  calculatePlatformFee,
  calculateDeliveryFee,
  calculateDiscountsAndCashback,
  calculateWalletEligibility,
  calculateOrderBill,
};
