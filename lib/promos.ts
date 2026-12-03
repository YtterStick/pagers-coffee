// ============================================================================
// PAGER'S COFFEE HOUSE — STRICT PROMO CODE VALIDATOR
// Shared identically between Web Cart/Checkout, POS, and Neon/Store Backend.
// ============================================================================

import { roundPhp } from "./ph-tax";

export interface PromoCartLine {
  productId?: string;
  categoryId?: string;
  productName: string;
  size: "S" | "M" | "L" | "REGULAR";
  prepStation: "BARISTA" | "KITCHEN";
  lineTotal: number;
}

export interface PromoEvaluationResult {
  code?: string;
  isValid: boolean;
  discountPhp: number;
  requiresIdCheck: boolean;
  reason?: string;
}

const ESPRESSO_OR_MATCHA_NAME_RX =
  /matcha|latte|macchiato|americano|espresso|cold brew/i;

function getManilaHour(now: Date): number {
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    hour12: false,
  }).format(now);
  const parsed = Number(hourStr);
  return Number.isFinite(parsed) ? parsed % 24 : now.getHours();
}

export function isLateNightBundleWindow(now: Date = new Date()): boolean {
  const hour = getManilaHour(now);
  // Active strictly from 9:00 PM (21:00) through 3:00 AM (02:59) Asia/Manila
  return hour >= 21 || hour < 3;
}

export function evaluatePromoCode(
  rawCode: string | undefined,
  items: PromoCartLine[],
  now: Date = new Date()
): PromoEvaluationResult {
  const code = rawCode?.trim().toUpperCase();
  if (!code) {
    return {
      isValid: false,
      discountPhp: 0,
      requiresIdCheck: false,
    };
  }

  const rawSubtotal = roundPhp(
    items.reduce((sum, item) => sum + item.lineTotal, 0)
  );

  if (code === "PAGERSDAY") {
    const hasLargeEspressoOrMatcha = items.some((i) => {
      if (i.size !== "L") return false;
      const isEspresso = i.categoryId === "cat-espresso";
      const isMatcha = i.productId === "prod-uji-matcha-latte";
      const matchesName =
        i.prepStation === "BARISTA" &&
        ESPRESSO_OR_MATCHA_NAME_RX.test(i.productName) &&
        !i.productName.toLowerCase().includes("frappe") &&
        !i.productName.toLowerCase().includes("choco");
      return isEspresso || isMatcha || matchesName;
    });

    if (!hasLargeEspressoOrMatcha) {
      return {
        code,
        isValid: false,
        discountPhp: 0,
        requiresIdCheck: false,
        reason: "Requires at least 1 Large Espresso or Matcha drink.",
      };
    }

    return {
      code,
      isValid: true,
      discountPhp: Math.min(35, rawSubtotal),
      requiresIdCheck: false,
    };
  }

  if (code === "SMILECARD30") {
    const hasLargeDrink = items.some(
      (i) => i.size === "L" && i.prepStation === "BARISTA"
    );
    if (!hasLargeDrink) {
      return {
        code,
        isValid: false,
        discountPhp: 0,
        requiresIdCheck: false,
        reason:
          "Requires at least 1 Large beverage (School ID / Smile Card check required).",
      };
    }

    return {
      code,
      isValid: true,
      discountPhp: Math.min(30, rawSubtotal),
      requiresIdCheck: true,
    };
  }

  if (code === "NIGHTSTUDY") {
    if (!isLateNightBundleWindow(now)) {
      return {
        code,
        isValid: false,
        discountPhp: 0,
        requiresIdCheck: false,
        reason: "Only active from 9:00 PM to 3:00 AM (PHT).",
      };
    }
    if (rawSubtotal < 300) {
      return {
        code,
        isValid: false,
        discountPhp: 0,
        requiresIdCheck: false,
        reason: "Requires ₱300 minimum subtotal (9:00 PM – 3:00 AM PHT).",
      };
    }
    return {
      code,
      isValid: true,
      discountPhp: 40,
      requiresIdCheck: false,
    };
  }

  if (code === "CASAMILAN10") {
    if (rawSubtotal < 250) {
      return {
        code,
        isValid: false,
        discountPhp: 0,
        requiresIdCheck: false,
        reason: "Requires ₱250 minimum subtotal.",
      };
    }
    return {
      code,
      isValid: true,
      discountPhp: roundPhp(rawSubtotal * 0.1),
      requiresIdCheck: false,
    };
  }

  return {
    code,
    isValid: false,
    discountPhp: 0,
    requiresIdCheck: false,
    reason: "Promo code not recognized.",
  };
}
