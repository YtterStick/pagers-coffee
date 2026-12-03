// ============================================================================
// PAGER'S COFFEE HOUSE — PHILIPPINE PRICING, VAT & SC/PWD TAX ENGINE
// Complies with Philippine BIR / RA 9994 (Expanded Senior Citizens Act) &
// RA 10754 (PWD VAT Exemption & 20% Statutory Discount).
// All currency values rounded to 2 decimal places (PHP ₱).
// ============================================================================

export type CustomerDiscountCategory =
  | "REGULAR"
  | "SENIOR_CITIZEN"
  | "PWD"
  | "PROMO"
  | "LOYALTY_REDEMPTION";

export interface TaxableLineItem {
  id: string;
  name: string;
  unitPrice: number; // VAT-inclusive base variant price in PHP
  modifierTotal: number; // VAT-inclusive sum of selected modifiers per unit
  quantity: number;
  isScPwdEligible?: boolean; // Defaults to true for food/drinks consumed by SC/PWD
}

export interface OrderPricingInput {
  items: TaxableLineItem[];
  discountType?: CustomerDiscountCategory;
  scPwdIdNo?: string;
  scPwdName?: string;
  totalPax?: number; // Total diners sharing the order (default 1)
  eligiblePax?: number; // Number of SC/PWD cardholders (default 1)
  promoDiscountPhp?: number; // Additional or alternative promo discount in PHP
  promoCode?: string;
  loyaltyPointsRedeemed?: number;
  loyaltyPointValuePhp?: number; // Default ₱5.00 per point
  deliveryFeePhp?: number; // Local delivery fee (₱0 when >= ₱500 or Pick-Up)
}

export interface OrderPricingBreakdown {
  grossSubtotal: number; // Sum of all line totals (VAT-inclusive menu price)
  vatableSales: number; // Net sales subject to 12% VAT
  vatAmount: number; // 12% output VAT amount
  vatExemptSales: number; // Sales exempted from 12% VAT (SC/PWD share)
  vatExemptionDiscount: number; // The 12% VAT removed from SC/PWD eligible share
  scPwdStatutoryDiscount: number; // 20% discount on VAT-exempt sales
  promoDiscountAmount: number;
  loyaltyDiscountAmount: number;
  totalDiscount: number; // Total reduction from grossSubtotal
  deliveryFee: number;
  grandTotal: number; // Final amount payable in PHP
  pointsEarned: number; // 1 point per ₱50 net spend
}

export interface SplitPaymentEntry {
  method: "CASH" | "GCASH" | "MAYA" | "QR_PH" | "CARD";
  amount: number;
  tenderedAmount?: number;
  referenceNo?: string;
}

export interface SplitPaymentValidationResult {
  isValid: boolean;
  totalPaid: number;
  remainingBalance: number;
  changeDue: number;
  error?: string;
}

export const PH_VAT_RATE = 0.12;
export const PH_VAT_DIVISOR = 1.12;
export const SC_PWD_DISCOUNT_RATE = 0.2;

/**
 * Banker/commercial 2-decimal rounding helper for PHP currency.
 */
export function roundPhp(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Formats a number as Philippine Peso (`₱1,234.50`).
 */
export function formatPhp(amount: number): string {
  return `₱${roundPhp(amount).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Calculates full Philippine VAT, SC/PWD 12% VAT exemption + 20% discount,
 * promo discounts, loyalty redemption, and grand total.
 */
export function calculateOrderPricing(
  input: OrderPricingInput
): OrderPricingBreakdown {
  const grossSubtotal = roundPhp(
    input.items.reduce((sum, item) => {
      const lineUnit = roundPhp(item.unitPrice + item.modifierTotal);
      return sum + roundPhp(lineUnit * item.quantity);
    }, 0)
  );

  if (grossSubtotal <= 0) {
    return {
      grossSubtotal: 0,
      vatableSales: 0,
      vatAmount: 0,
      vatExemptSales: 0,
      vatExemptionDiscount: 0,
      scPwdStatutoryDiscount: 0,
      promoDiscountAmount: 0,
      loyaltyDiscountAmount: 0,
      totalDiscount: 0,
      deliveryFee: 0,
      grandTotal: 0,
      pointsEarned: 0,
    };
  }

  const isScOrPwd =
    input.discountType === "SENIOR_CITIZEN" || input.discountType === "PWD";

  let vatableSales = 0;
  let vatAmount = 0;
  let vatExemptSales = 0;
  let vatExemptionDiscount = 0;
  let scPwdStatutoryDiscount = 0;

  if (isScOrPwd) {
    if (!input.scPwdIdNo?.trim() || !input.scPwdName?.trim()) {
      throw new Error(
        "Senior Citizen / PWD discount requires both ID Number and Full Name."
      );
    }

    const totalPax = Math.max(1, Math.floor(input.totalPax ?? 1));
    const eligiblePax = Math.min(
      totalPax,
      Math.max(1, Math.floor(input.eligiblePax ?? 1))
    );
    const shareRatio = eligiblePax / totalPax;

    const eligibleItemsGross = roundPhp(
      input.items
        .filter((i) => i.isScPwdEligible !== false)
        .reduce(
          (sum, i) => sum + roundPhp((i.unitPrice + i.modifierTotal) * i.quantity),
          0
        )
    );

    const eligibleShareGross = roundPhp(eligibleItemsGross * shareRatio);
    const regularShareGross = roundPhp(grossSubtotal - eligibleShareGross);

    // Statutory PH formula for SC/PWD share:
    // 1) Remove 12% VAT: vatExemptSales = eligibleShareGross / 1.12
    // 2) 20% SC/PWD Discount: vatExemptSales * 0.20
    // 3) Net payable for SC/PWD share: vatExemptSales - scPwdStatutoryDiscount
    vatExemptSales = roundPhp(eligibleShareGross / PH_VAT_DIVISOR);
    vatExemptionDiscount = roundPhp(eligibleShareGross - vatExemptSales);
    scPwdStatutoryDiscount = roundPhp(vatExemptSales * SC_PWD_DISCOUNT_RATE);

    if (regularShareGross > 0) {
      vatableSales = roundPhp(regularShareGross / PH_VAT_DIVISOR);
      vatAmount = roundPhp(regularShareGross - vatableSales);
    }
  } else {
    // Regular VAT-inclusive transaction
    vatableSales = roundPhp(grossSubtotal / PH_VAT_DIVISOR);
    vatAmount = roundPhp(grossSubtotal - vatableSales);
  }

  const afterStatutoryTotal = roundPhp(
    grossSubtotal - vatExemptionDiscount - scPwdStatutoryDiscount
  );

  // Promo discount (if applicable; cannot reduce below 0)
  const rawPromo = Math.max(0, input.promoDiscountPhp ?? 0);
  const promoDiscountAmount = roundPhp(
    Math.min(afterStatutoryTotal, rawPromo)
  );

  const afterPromoTotal = roundPhp(afterStatutoryTotal - promoDiscountAmount);

  // Loyalty points redemption
  const pointValue = input.loyaltyPointValuePhp ?? 5;
  const rawLoyalty = Math.max(0, (input.loyaltyPointsRedeemed ?? 0) * pointValue);
  const loyaltyDiscountAmount = roundPhp(
    Math.min(afterPromoTotal, rawLoyalty)
  );

  // Re-adjust vatableSales & vatAmount proportionally if promo/loyalty reduced regular sales
  if (!isScOrPwd && (promoDiscountAmount > 0 || loyaltyDiscountAmount > 0)) {
    const netRegularPayable = roundPhp(
      grossSubtotal - promoDiscountAmount - loyaltyDiscountAmount
    );
    vatableSales = roundPhp(netRegularPayable / PH_VAT_DIVISOR);
    vatAmount = roundPhp(netRegularPayable - vatableSales);
  }

  const totalDiscount = roundPhp(
    vatExemptionDiscount +
      scPwdStatutoryDiscount +
      promoDiscountAmount +
      loyaltyDiscountAmount
  );

  const deliveryFee = roundPhp(Math.max(0, input.deliveryFeePhp ?? 0));
  const netItemsPayable = roundPhp(Math.max(0, grossSubtotal - totalDiscount));
  const grandTotal = roundPhp(netItemsPayable + deliveryFee);
  const pointsEarned = Math.floor(netItemsPayable / 50);

  return {
    grossSubtotal,
    vatableSales,
    vatAmount,
    vatExemptSales,
    vatExemptionDiscount,
    scPwdStatutoryDiscount,
    promoDiscountAmount,
    loyaltyDiscountAmount,
    totalDiscount,
    deliveryFee,
    grandTotal,
    pointsEarned,
  };
}

/**
 * Validates single or split payments across CASH, GCASH, MAYA, QR_PH, and CARD.
 */
export function validateSplitPayments(
  grandTotal: number,
  payments: SplitPaymentEntry[]
): SplitPaymentValidationResult {
  if (!payments.length) {
    return {
      isValid: false,
      totalPaid: 0,
      remainingBalance: roundPhp(grandTotal),
      changeDue: 0,
      error: "At least one payment entry is required.",
    };
  }

  for (const p of payments) {
    if (p.amount <= 0) {
      return {
        isValid: false,
        totalPaid: 0,
        remainingBalance: roundPhp(grandTotal),
        changeDue: 0,
        error: `Payment amount for ${p.method} must be greater than ₱0.00.`,
      };
    }
  }

  const totalPaid = roundPhp(
    payments.reduce((sum, p) => {
      const effective =
        p.method === "CASH" && p.tenderedAmount && p.tenderedAmount > p.amount
          ? p.tenderedAmount
          : p.amount;
      return sum + effective;
    }, 0)
  );

  const nonCashTotal = roundPhp(
    payments
      .filter((p) => p.method !== "CASH")
      .reduce((sum, p) => sum + p.amount, 0)
  );

  if (nonCashTotal - grandTotal > 0.01) {
    return {
      isValid: false,
      totalPaid,
      remainingBalance: 0,
      changeDue: 0,
      error: "Non-cash payments (GCash/Maya/QR PH/Card) cannot exceed the grand total.",
    };
  }

  const diff = roundPhp(totalPaid - grandTotal);
  if (diff < -0.01) {
    return {
      isValid: false,
      totalPaid,
      remainingBalance: roundPhp(Math.abs(diff)),
      changeDue: 0,
      error: `Insufficient payment. Still short by ${formatPhp(Math.abs(diff))}.`,
    };
  }

  return {
    isValid: true,
    totalPaid,
    remainingBalance: 0,
    changeDue: Math.max(0, diff),
  };
}
