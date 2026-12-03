import { calculateDeliveryFee, FREE_DELIVERY_THRESHOLD_PHP } from "../delivery";
import { evaluatePromoCode } from "../promos";
import { describe, expect, it } from "vitest";
import {
  getBusinessDateString,
  getBusinessDayUtcWindow,
  getStoreOperatingStatus,
  shouldSuggestDarkModePht,
} from "../business-date";
import {
  calculateOrderPricing,
  validateSplitPayments,
} from "../ph-tax";
import {
  BomRecipeRule,
  calculateOrderBomDeductions,
} from "../bom";
import {
  canAccessRoute,
  getDefaultRouteForRole,
  verifySessionToken,
} from "../rbac";
import {
  createCustomerSessionToken,
  verifyCustomerSessionToken,
} from "../customer-auth";
import {
  calculateStampProgress,
  computeFreeDrinkVoucherDiscountPhp,
  countEligibleStampDrinks,
  evaluateVerifiedStudentDiscount,
} from "../customer-stamps";
import {
  getCatalogSnapshot,
  getStore,
  recordStockAdjustment,
} from "../store";

describe("Operational Business Day Engine (9:00 AM – 3:00 AM PHT, 05:00 Cutoff)", () => {
  it("assigns late-night orders between 00:00 and 04:59 PHT to the previous calendar day", () => {
    // 2026-11-24 02:15:00 PHT is 2026-11-23 18:15:00 UTC
    const lateNightOrder = new Date("2026-11-23T18:15:00.000Z");
    expect(getBusinessDateString(lateNightOrder, 5)).toBe("2026-11-23");

    // 2026-11-24 04:59:59 PHT is 2026-11-23 20:59:59 UTC
    const justBeforeCutoff = new Date("2026-11-23T20:59:59.000Z");
    expect(getBusinessDateString(justBeforeCutoff, 5)).toBe("2026-11-23");
  });

  it("assigns orders at or after 05:00 PHT to the current calendar day", () => {
    // 2026-11-24 05:00:00 PHT is 2026-11-23 21:00:00 UTC
    const atCutoff = new Date("2026-11-23T21:00:00.000Z");
    expect(getBusinessDateString(atCutoff, 5)).toBe("2026-11-24");

    // 2026-11-24 09:30:00 PHT is 2026-11-24 01:30:00 UTC
    const morningOpening = new Date("2026-11-24T01:30:00.000Z");
    expect(getBusinessDateString(morningOpening, 5)).toBe("2026-11-24");
  });

  it("computes the 24-hour UTC window for a given businessDate", () => {
    const window = getBusinessDayUtcWindow("2026-11-23", 5);
    expect(window.startUtc.toISOString()).toBe("2026-11-22T21:00:00.000Z");
    expect(window.endUtc.toISOString()).toBe("2026-11-23T20:59:59.999Z");
  });

  it("auto-suggests Dark Mode after 6:00 PM PHT until 5:00 AM PHT", () => {
    // 5:30 PM PHT (09:30 UTC) -> Light mode
    expect(shouldSuggestDarkModePht(new Date("2026-11-23T09:30:00.000Z"))).toBe(false);
    // 6:15 PM PHT (10:15 UTC) -> Dark mode
    expect(shouldSuggestDarkModePht(new Date("2026-11-23T10:15:00.000Z"))).toBe(true);
    // 1:30 AM PHT (17:30 UTC previous day) -> Dark mode
    expect(shouldSuggestDarkModePht(new Date("2026-11-23T17:30:00.000Z"))).toBe(true);
  });

  it("correctly reports store open during Sunday 1:30 AM (Saturday night's shift)", () => {
    // Sunday 2026-11-29 01:30 AM PHT = Saturday 2026-11-28 17:30 UTC
    // Belongs to Saturday 2026-11-28 businessDate!
    const satLateNight = new Date("2026-11-28T17:30:00.000Z");
    const status = getStoreOperatingStatus(satLateNight, 5);
    expect(status.businessDate).toBe("2026-11-28");
    expect(status.isOpen).toBe(true);
    expect(status.isLateNightRush).toBe(true);
  });
});

describe("Philippine Pricing, 12% VAT & Senior Citizen / PWD Discount Math", () => {
  it("calculates standard 12% VAT breakdown on regular orders", () => {
    const res = calculateOrderPricing({
      items: [
        {
          id: "1",
          name: "Iced Spanish Latte (L)",
          unitPrice: 185,
          modifierTotal: 30, // +Whipped Cream
          quantity: 1,
        },
      ],
      discountType: "REGULAR",
    });

    expect(res.grossSubtotal).toBe(215.0);
    expect(res.vatableSales).toBe(191.96);
    expect(res.vatAmount).toBe(23.04);
    expect(res.vatExemptSales).toBe(0);
    expect(res.totalDiscount).toBe(0);
    expect(res.grandTotal).toBe(215.0);
    expect(res.pointsEarned).toBe(4);
  });

  it("applies 12% VAT exemption + 20% discount for Senior Citizen / PWD solo order", () => {
    // ₱224.00 gross -> VAT exempt sales = 224 / 1.12 = ₱200.00
    // VAT exemption = ₱24.00
    // 20% SC/PWD discount = 200 * 0.20 = ₱40.00
    // Total discount = ₱64.00 -> Net payable = ₱160.00
    const res = calculateOrderPricing({
      items: [
        {
          id: "1",
          name: "Chicken Pesto Quesadilla",
          unitPrice: 195,
          modifierTotal: 29,
          quantity: 1,
        },
      ],
      discountType: "SENIOR_CITIZEN",
      scPwdIdNo: "QC-SC-2026-88412",
      scPwdName: "Lola Remedios Santos",
    });

    expect(res.grossSubtotal).toBe(224.0);
    expect(res.vatExemptSales).toBe(200.0);
    expect(res.vatExemptionDiscount).toBe(24.0);
    expect(res.scPwdStatutoryDiscount).toBe(40.0);
    expect(res.totalDiscount).toBe(64.0);
    expect(res.grandTotal).toBe(160.0);
  });

  it("applies proportional SC/PWD discount on shared group orders (1 SC out of 2 pax)", () => {
    // Gross = ₱448.00 shared by 2 pax, 1 is PWD
    // Eligible share = ₱224.00 -> VAT-exempt = ₱200.00, SC/PWD discount = ₱40.00 (pay ₱160)
    // Regular share = ₱224.00 -> Vatable = ₱200.00, VAT = ₱24.00 (pay ₱224)
    // Total payable = ₱160 + ₱224 = ₱384.00
    const res = calculateOrderPricing({
      items: [
        {
          id: "1",
          name: "Overloaded Beef Nachos + Drinks",
          unitPrice: 448,
          modifierTotal: 0,
          quantity: 1,
        },
      ],
      discountType: "PWD",
      scPwdIdNo: "QC-PWD-11902",
      scPwdName: "Marco Villanueva",
      totalPax: 2,
      eligiblePax: 1,
    });

    expect(res.vatExemptSales).toBe(200.0);
    expect(res.scPwdStatutoryDiscount).toBe(40.0);
    expect(res.vatableSales).toBe(200.0);
    expect(res.vatAmount).toBe(24.0);
    expect(res.grandTotal).toBe(384.0);
  });

  it("validates split payments across Cash and GCash", () => {
    const check = validateSplitPayments(350, [
      { method: "GCASH", amount: 200, referenceNo: "GC-9928311" },
      { method: "CASH", amount: 150, tenderedAmount: 200 },
    ]);

    expect(check.isValid).toBe(true);
    expect(check.totalPaid).toBe(400);
    expect(check.changeDue).toBe(50);
  });
});

describe("Ingredient BOM & Milk Swap Override (replacesIngredientId)", () => {
  const sampleRules: BomRecipeRule[] = [
    {
      id: "r1",
      variantId: "var-spanish-latte-l",
      ingredientId: "ing-espresso-beans",
      ingredientName: "House Espresso Beans",
      unit: "g",
      quantity: 18,
      unitCost: 1.2,
    },
    {
      id: "r2",
      variantId: "var-spanish-latte-l",
      ingredientId: "ing-full-cream-milk",
      ingredientName: "Full-Cream Milk",
      unit: "ml",
      quantity: 220,
      unitCost: 0.09,
    },
    {
      id: "r3",
      modifierId: "mod-soy-milk",
      ingredientId: "ing-soy-milk",
      ingredientName: "Barista Soy Milk",
      unit: "ml",
      quantity: 200,
      unitCost: 0.14,
      replacesIngredientId: "ing-full-cream-milk",
    },
  ];

  it("skips Full-Cream Milk and deducts Barista Soy Milk matching base volume when Soy Milk swap is selected", () => {
    const result = calculateOrderBomDeductions(
      [
        {
          variantId: "var-spanish-latte-l",
          quantity: 2,
          selectedModifierIds: ["mod-soy-milk"],
        },
      ],
      sampleRules
    );

    const fullCream = result.deductions.find(
      (d) => d.ingredientId === "ing-full-cream-milk"
    );
    const soyMilk = result.deductions.find(
      (d) => d.ingredientId === "ing-soy-milk"
    );
    const espresso = result.deductions.find(
      (d) => d.ingredientId === "ing-espresso-beans"
    );

    expect(fullCream).toBeUndefined();
    expect(soyMilk).toBeDefined();
    // 220ml base volume * 2 cups = 440ml Soy Milk
    expect(soyMilk?.totalQuantity).toBe(440);
    expect(soyMilk?.replacedIngredientIds).toContain("ing-full-cream-milk");
    expect(espresso?.totalQuantity).toBe(36);
  });

  it("auto-marks dependent menu variants and modifiers as Sold Out (86) when ingredient stock reaches 0", async () => {
    const store = getStore();
    const soyIng = store.ingredients.find((i) => i.id === "ing-milk-soy")!;
    const initialStock = soyIng.currentStock;

    await recordStockAdjustment({
      ingredientId: "ing-milk-soy",
      type: "WASTE",
      quantity: initialStock,
      reason: "Test zero-stock auto-86",
      actorName: "Test Manager",
      actorRole: "SHIFT_MANAGER",
    });

    const soyMod = store.modifierGroups
      .flatMap((g) => g.modifiers)
      .find((m) => m.id === "mod-milk-soy");
    expect(soyIng.currentStock).toBe(0);
    expect(soyMod?.isAvailable).toBe(false);

    // Restocking restores availability automatically
    await recordStockAdjustment({
      ingredientId: "ing-milk-soy",
      type: "RESTOCK",
      quantity: 3000,
      reason: "Restock soy milk",
      actorName: "Test Manager",
      actorRole: "SHIFT_MANAGER",
    });
    expect(soyMod?.isAvailable).toBe(true);
  });
});

describe("Strict RBAC Role & Route Separation", () => {
  it("enforces allowed routes and defaults for all 4 staff roles", () => {
    expect(getDefaultRouteForRole("CASHIER")).toBe("/pos");
    expect(getDefaultRouteForRole("KDS_STAFF")).toBe("/kds/barista");
    expect(getDefaultRouteForRole("SHIFT_MANAGER")).toBe("/admin/shifts");
    expect(getDefaultRouteForRole("OWNER_ADMIN")).toBe("/admin/dashboard");

    // Cashier
    expect(canAccessRoute("CASHIER", "/pos")).toBe(true);
    expect(canAccessRoute("CASHIER", "/pos/orders")).toBe(true);
    expect(canAccessRoute("CASHIER", "/pos/shift")).toBe(true);
    expect(canAccessRoute("CASHIER", "/kds/barista")).toBe(false);
    expect(canAccessRoute("CASHIER", "/admin/dashboard")).toBe(false);

    // KDS Staff
    expect(canAccessRoute("KDS_STAFF", "/kds/barista")).toBe(true);
    expect(canAccessRoute("KDS_STAFF", "/kds/kitchen")).toBe(true);
    expect(canAccessRoute("KDS_STAFF", "/pos")).toBe(false);
    expect(canAccessRoute("KDS_STAFF", "/admin/shifts")).toBe(false);

    // Shift Manager
    expect(canAccessRoute("SHIFT_MANAGER", "/pos")).toBe(true);
    expect(canAccessRoute("SHIFT_MANAGER", "/kds/kitchen")).toBe(true);
    expect(canAccessRoute("SHIFT_MANAGER", "/admin/inventory")).toBe(true);
    expect(canAccessRoute("SHIFT_MANAGER", "/admin/shifts")).toBe(true);
    expect(canAccessRoute("SHIFT_MANAGER", "/admin/dashboard")).toBe(false);
    expect(canAccessRoute("SHIFT_MANAGER", "/admin/menu")).toBe(false);

    // Owner Admin
    expect(canAccessRoute("OWNER_ADMIN", "/admin/dashboard")).toBe(true);
    expect(canAccessRoute("OWNER_ADMIN", "/admin/menu")).toBe(true);
    expect(canAccessRoute("OWNER_ADMIN", "/admin/staff")).toBe(true);
    expect(canAccessRoute("OWNER_ADMIN", "/admin/audit-logs")).toBe(true);
  });
});

describe("Foodpanda-Style Local Delivery Fee & Order Pricing", () => {
  it("computes zone delivery fees and waives fee at ₱500+ net subtotal", () => {
    const lagroUnder = calculateDeliveryFee("lagro-casa-milan", 340);
    expect(lagroUnder.baseFee).toBe(39);
    expect(lagroUnder.effectiveFee).toBe(39);
    expect(lagroUnder.isFreeDelivery).toBe(false);
    expect(lagroUnder.amountToFreeDelivery).toBe(160);

    const fairviewFee = calculateDeliveryFee("north-fairview", 200);
    expect(fairviewFee.effectiveFee).toBe(39);

    const freeAtThreshold = calculateDeliveryFee(
      "novaliches-zabarte",
      FREE_DELIVERY_THRESHOLD_PHP
    );
    expect(freeAtThreshold.baseFee).toBe(69);
    expect(freeAtThreshold.effectiveFee).toBe(0);
    expect(freeAtThreshold.isFreeDelivery).toBe(true);
    expect(freeAtThreshold.amountToFreeDelivery).toBe(0);
  });

  it("adds deliveryFee after VAT/discounts and excludes delivery fee from loyalty points", () => {
    const breakdown = calculateOrderPricing({
      items: [
        {
          id: "dl-1",
          name: "Signature Spanish Latte",
          unitPrice: 165,
          modifierTotal: 0,
          quantity: 2,
        },
      ],
      deliveryFeePhp: 49,
    });

    expect(breakdown.grossSubtotal).toBe(330);
    expect(breakdown.deliveryFee).toBe(49);
    expect(breakdown.grandTotal).toBe(379);
    expect(breakdown.pointsEarned).toBe(6);
  });
});

describe("Live Store Operating Hours (Asia/Manila)", () => {
  it("reflects Closed on Sunday & pre-9AM and Open Now during Mon-Sat 9AM-3AM PHT", () => {
    const sunAfternoon = getStoreOperatingStatus(
      new Date("2026-11-22T14:00:00+08:00")
    );
    expect(sunAfternoon.isOpen).toBe(false);
    expect(sunAfternoon.statusLabel).toBe("Closed · Opens Mon 9:00 AM");

    const monEarlyMorning = getStoreOperatingStatus(
      new Date("2026-11-23T07:00:00+08:00")
    );
    expect(monEarlyMorning.isOpen).toBe(false);
    expect(monEarlyMorning.statusLabel).toBe("Closed · Opens Mon 9:00 AM");

    const tueEarlyMorning = getStoreOperatingStatus(
      new Date("2026-11-24T07:00:00+08:00")
    );
    expect(tueEarlyMorning.isOpen).toBe(false);
    expect(tueEarlyMorning.statusLabel).toBe("Closed · Opens Today 9:00 AM");

    const monOpen = getStoreOperatingStatus(
      new Date("2026-11-23T10:00:00+08:00")
    );
    expect(monOpen.isOpen).toBe(true);
    expect(monOpen.statusLabel).toContain("Open Now");
  });
});

describe("Strict Promo Code Validation (PAGERSDAY & SMILECARD30)", () => {
  it("enforces Large Espresso/Matcha requirement for PAGERSDAY", () => {
    const mediumLatteOnly = evaluatePromoCode("PAGERSDAY", [
      {
        productId: "prod-spanish-latte",
        categoryId: "cat-espresso",
        productName: "Signature Spanish Latte",
        size: "M",
        prepStation: "BARISTA",
        lineTotal: 165,
      },
    ]);
    expect(mediumLatteOnly.isValid).toBe(false);
    expect(mediumLatteOnly.discountPhp).toBe(0);

    const kitchenFoodOnly = evaluatePromoCode("PAGERSDAY", [
      {
        productId: "prod-loaded-nachos",
        categoryId: "cat-kitchen",
        productName: "Pager's Loaded Nachos w/ Queso & Salsa",
        size: "REGULAR",
        prepStation: "KITCHEN",
        lineTotal: 220,
      },
    ]);
    expect(kitchenFoodOnly.isValid).toBe(false);
    expect(kitchenFoodOnly.discountPhp).toBe(0);

    const largeEspresso = evaluatePromoCode("PAGERSDAY", [
      {
        productId: "prod-spanish-latte",
        categoryId: "cat-espresso",
        productName: "Signature Spanish Latte",
        size: "L",
        prepStation: "BARISTA",
        lineTotal: 185,
      },
    ]);
    expect(largeEspresso.isValid).toBe(true);
    expect(largeEspresso.discountPhp).toBe(35);
    expect(largeEspresso.requiresIdCheck).toBe(false);

    const largeMatcha = evaluatePromoCode("PAGERSDAY", [
      {
        productId: "prod-uji-matcha-latte",
        categoryId: "cat-non-coffee",
        productName: "Uji Matcha Latte",
        size: "L",
        prepStation: "BARISTA",
        lineTotal: 200,
      },
    ]);
    expect(largeMatcha.isValid).toBe(true);
    expect(largeMatcha.discountPhp).toBe(35);
    expect(largeMatcha.requiresIdCheck).toBe(false);
  });

  it("enforces Large beverage requirement and attaches requiresIdCheck on SMILECARD30", () => {
    const regularSize = evaluatePromoCode("SMILECARD30", [
      {
        productId: "prod-spanish-latte",
        categoryId: "cat-espresso",
        productName: "Signature Spanish Latte",
        size: "M",
        prepStation: "BARISTA",
        lineTotal: 165,
      },
    ]);
    expect(regularSize.isValid).toBe(false);
    expect(regularSize.discountPhp).toBe(0);
    expect(regularSize.requiresIdCheck).toBe(false);

    const largeBeverage = evaluatePromoCode("SMILECARD30", [
      {
        productId: "prod-spanish-latte",
        categoryId: "cat-espresso",
        productName: "Signature Spanish Latte",
        size: "L",
        prepStation: "BARISTA",
        lineTotal: 185,
      },
    ]);
    expect(largeBeverage.isValid).toBe(true);
    expect(largeBeverage.discountPhp).toBe(30);
    expect(largeBeverage.requiresIdCheck).toBe(true);
  });
});

describe("Inventory BOM Auto-86 on Zero Stock in Catalog Snapshot", () => {
  it("disables dependent products/variants in getCatalogSnapshot() when BOM ingredient stock hits 0", async () => {
    const store = getStore();
    const matchaIng = store.ingredients.find((i) => i.id === "ing-uji-matcha")!;
    const initialMatchaStock = matchaIng.currentStock;

    await recordStockAdjustment({
      ingredientId: "ing-uji-matcha",
      type: "WASTE",
      quantity: initialMatchaStock,
      reason: "Test zero-stock BOM catalog sync (variant)",
      actorName: "Test Manager",
      actorRole: "SHIFT_MANAGER",
    });

    const soldOutCatalog = getCatalogSnapshot();
    const soldOutMatcha = soldOutCatalog.products.find(
      (p) => p.id === "prod-uji-matcha-latte"
    );
    const soldOutVariant = soldOutMatcha?.variants.find(
      (v) => v.id === "var-matcha-iced-l"
    );
    expect(soldOutVariant?.isAvailable).toBe(false);
    expect(soldOutMatcha?.isAvailable).toBe(false);

    // Restock restores variant and product catalog availability
    await recordStockAdjustment({
      ingredientId: "ing-uji-matcha",
      type: "RESTOCK",
      quantity: initialMatchaStock,
      reason: "Restore matcha stock after test",
      actorName: "Test Manager",
      actorRole: "SHIFT_MANAGER",
    });

    const restoredCatalog = getCatalogSnapshot();
    const restoredMatcha = restoredCatalog.products.find(
      (p) => p.id === "prod-uji-matcha-latte"
    );
    const restoredVariant = restoredMatcha?.variants.find(
      (v) => v.id === "var-matcha-iced-l"
    );
    expect(restoredVariant?.isAvailable).toBe(true);
    expect(restoredMatcha?.isAvailable).toBe(true);

    // Single-variant item (Basque Cheesecake) also marks parent product unavailable when all variants are 86'd
    const basqueIng = store.ingredients.find((i) => i.id === "ing-cake-basque")!;
    const initialBasqueStock = basqueIng.currentStock;

    await recordStockAdjustment({
      ingredientId: "ing-cake-basque",
      type: "WASTE",
      quantity: initialBasqueStock,
      reason: "Test zero-stock BOM catalog sync (full product)",
      actorName: "Test Manager",
      actorRole: "SHIFT_MANAGER",
    });

    const basqueOutCatalog = getCatalogSnapshot();
    const basqueOutProd = basqueOutCatalog.products.find(
      (p) => p.id === "prod-basque-cheesecake"
    );
    const basqueOutVar = basqueOutProd?.variants.find(
      (v) => v.id === "var-cake-basque"
    );
    expect(basqueOutVar?.isAvailable).toBe(false);
    expect(basqueOutProd?.isAvailable).toBe(false);

    await recordStockAdjustment({
      ingredientId: "ing-cake-basque",
      type: "RESTOCK",
      quantity: initialBasqueStock,
      reason: "Restore basque cheesecake stock after test",
      actorName: "Test Manager",
      actorRole: "SHIFT_MANAGER",
    });

    const basqueRestoredCatalog = getCatalogSnapshot();
    const basqueRestoredProd = basqueRestoredCatalog.products.find(
      (p) => p.id === "prod-basque-cheesecake"
    );
    expect(basqueRestoredProd?.isAvailable).toBe(true);
  });
});

describe("Milk Swap Pricing Sync, 8-Cup Stamp Card, Student Auto-Discount & Auth Isolation", () => {
  it("keeps Milk Swap modifier pricing aligned with inventory BOM costs (0 / 20 / 35)", () => {
    const catalog = getCatalogSnapshot();
    const milkGroup = catalog.modifierGroups.find(
      (g) => g.id === "mg-milk-swap"
    );
    expect(milkGroup).toBeDefined();
    const full = milkGroup!.modifiers.find((m) => m.id === "mod-milk-full");
    const nonFat = milkGroup!.modifiers.find(
      (m) => m.id === "mod-milk-nonfat"
    );
    const soy = milkGroup!.modifiers.find((m) => m.id === "mod-milk-soy");
    expect(full?.priceDelta).toBe(0);
    expect(nonFat?.priceDelta).toBe(20);
    expect(soy?.priceDelta).toBe(35);
  });

  it("rolls over 8-cup stamps into redeemable Free Drink vouchers cleanly", () => {
    const first = calculateStampProgress(6, 2);
    expect(first.nextStampCount).toBe(0);
    expect(first.unlockedVouchers).toBe(1);

    const overflow = calculateStampProgress(7, 3);
    expect(overflow.nextStampCount).toBe(2);
    expect(overflow.unlockedVouchers).toBe(1);

    const cupsAwardedWithRedemption = countEligibleStampDrinks(
      [
        { prepStation: "BARISTA", quantity: 2 },
        { prepStation: "KITCHEN", quantity: 1 },
      ],
      true
    );
    expect(cupsAwardedWithRedemption).toBe(1);

    const freeCupDiscount = computeFreeDrinkVoucherDiscountPhp([
      { prepStation: "BARISTA", unitPrice: 185, modifierTotal: 35, quantity: 1 },
      { prepStation: "KITCHEN", unitPrice: 220, modifierTotal: 0, quantity: 1 },
    ]);
    expect(freeCupDiscount).toBe(220);
  });

  it("auto-applies ₱30 OFF Large drinks ONLY when customer status is STUDENT_VERIFIED", () => {
    expect(
      evaluateVerifiedStudentDiscount("STUDENT_VERIFIED", [
        { prepStation: "BARISTA", size: "L" },
      ])
    ).toBe(30);
    expect(
      evaluateVerifiedStudentDiscount("STUDENT_VERIFIED", [
        { prepStation: "BARISTA", size: "M" },
      ])
    ).toBe(0);
    expect(
      evaluateVerifiedStudentDiscount("PENDING", [
        { prepStation: "BARISTA", size: "L" },
      ])
    ).toBe(0);
  });

  it("enforces strict separation between Customer JWT tokens and Staff RBAC JWT tokens", async () => {
    const customerToken = await createCustomerSessionToken({
      id: "cust-kyle",
      email: "kyle@feu.edu.ph",
      name: "Kyle Mendoza",
      role: "CUSTOMER",
    });

    const parsedCustomer = await verifyCustomerSessionToken(customerToken);
    expect(parsedCustomer?.role).toBe("CUSTOMER");
    expect(parsedCustomer?.id).toBe("cust-kyle");

    // Staff session verifier must strictly reject Customer tokens
    const rejectedAsStaff = await verifySessionToken(customerToken);
    expect(rejectedAsStaff).toBeNull();
  });
});

