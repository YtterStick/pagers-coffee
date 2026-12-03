// ============================================================================
// PAGER'S COFFEE HOUSE — 8-CUP DIGITAL STAMP CARD & STUDENT VERIFICATION MATH
// Pure edge/client/server helpers (no DB or Node imports).
// ============================================================================

import { roundPhp } from "./ph-tax";

export const STAMPS_PER_REWARD = 8;
export const VERIFIED_STUDENT_DISCOUNT_PHP = 30;

export type StudentStatusType =
  | "NONE"
  | "PENDING"
  | "STUDENT_VERIFIED"
  | "REJECTED";

export function calculateStampProgress(
  currentStampCount: number,
  cupsEarned: number
): { nextStampCount: number; unlockedVouchers: number } {
  const safeCurrent = Math.max(0, Math.floor(currentStampCount));
  const safeEarned = Math.max(0, Math.floor(cupsEarned));
  const total = safeCurrent + safeEarned;
  return {
    nextStampCount: total % STAMPS_PER_REWARD,
    unlockedVouchers: Math.floor(total / STAMPS_PER_REWARD),
  };
}

export function countEligibleStampDrinks(
  items: Array<{ prepStation: "BARISTA" | "KITCHEN"; quantity: number }>,
  redeemedFreeDrinkVoucher: boolean
): number {
  const baristaQty = items
    .filter((i) => i.prepStation === "BARISTA")
    .reduce((sum, i) => sum + i.quantity, 0);
  return Math.max(0, baristaQty - (redeemedFreeDrinkVoucher ? 1 : 0));
}

export function computeFreeDrinkVoucherDiscountPhp(
  items: Array<{
    prepStation: "BARISTA" | "KITCHEN";
    unitPrice: number;
    modifierTotal: number;
    quantity: number;
  }>
): number {
  const drinkPrices = items
    .filter((i) => i.prepStation === "BARISTA" && i.quantity > 0)
    .map((i) => roundPhp(i.unitPrice + i.modifierTotal));
  if (drinkPrices.length === 0) return 0;
  return roundPhp(Math.max(...drinkPrices));
}

export function evaluateVerifiedStudentDiscount(
  studentStatus: StudentStatusType | string | undefined,
  items: Array<{
    prepStation: "BARISTA" | "KITCHEN";
    size: "S" | "M" | "L" | "REGULAR";
  }>
): number {
  if (studentStatus !== "STUDENT_VERIFIED") return 0;
  const hasLargeDrink = items.some(
    (i) => i.prepStation === "BARISTA" && i.size === "L"
  );
  return hasLargeDrink ? VERIFIED_STUDENT_DISCOUNT_PHP : 0;
}
