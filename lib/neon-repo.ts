 // ============================================================================
// PAGER'S COFFEE HOUSE — NEON POSTGRESQL PRISMA REPOSITORY
// Wires Neon PostgreSQL (via pooled DATABASE_URL) for catalog reads,
// idempotent order creation (`clientOrderUuid`), KDS status + atomic BOM
// stock deduction, 86 availability toggles, and inventory restock/waste logs.
// ============================================================================

import { prisma, isLiveDatabaseConfigured } from "./db";
import { getBusinessDateObject, getBusinessDateString, getManilaTimeParts, getStoreOperatingStatus } from "./business-date";
import { calculateOrderPricing, roundPhp, validateSplitPayments } from "./ph-tax";
import { BomRecipeRule, calculateOrderBomDeductions } from "./bom";
import { calculateDeliveryFee } from "./delivery";
import { evaluatePromoCode } from "./promos";
import {
  calculateStampProgress,
  computeFreeDrinkVoucherDiscountPhp,
  countEligibleStampDrinks,
  evaluateVerifiedStudentDiscount,
} from "./customer-stamps";
import type { CreateOrderInput, OrderRecord } from "./store";

export async function fetchCatalogFromNeon() {
  if (!isLiveDatabaseConfigured()) return null;

  const [
    settingsRow,
    categories,
    products,
    modifierGroups,
    promotions,
    tables,
    ingredientRows,
    recipeRows,
  ] = await Promise.all([
    prisma.storeSetting.findUnique({ where: { id: "default" } }),
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.product.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        variants: true,
        modifierGroups: { orderBy: { sortOrder: "asc" } },
      },
    }),
    prisma.modifierGroup.findMany({
      include: { modifiers: { orderBy: { sortOrder: "asc" } } },
    }),
    prisma.promotion.findMany({ where: { isActive: true } }),
    prisma.diningTable.findMany({ where: { isActive: true } }),
    prisma.ingredient.findMany({ select: { id: true, currentStock: true } }),
    prisma.recipeItem.findMany({
      select: { variantId: true, modifierId: true, ingredientId: true },
    }),
  ]);

  const cutoff = settingsRow?.businessDayCutoffHour ?? 5;
  const opStatus = getStoreOperatingStatus(new Date(), cutoff);
  const zeroStockIds = new Set(
    ingredientRows
      .filter((i) => Number(i.currentStock) <= 0)
      .map((i) => i.id)
  );

  return {
    settings: {
      storeName: settingsRow?.storeName ?? "Pager's Coffee House",
      formerName: settingsRow?.formerName ?? "Coffee Monster",
      branchAddress:
        settingsRow?.branchAddress ??
        "2nd Floor, GV Square, Casa Milan Subd., Commonwealth Ave, Brgy. Lagro, Quezon City",
      tinNumber: settingsRow?.tinNumber ?? "009-482-771-000 VAT",
      scheduleText: "Mon–Sat: 9:00 AM – 3:00 AM | Sun: Closed",
      holidayBannerText: settingsRow?.holidayBannerText ?? "",
      busyModeExtraMins: settingsRow?.busyModeExtraMins ?? 0,
      businessDayCutoffHour: cutoff,
      wifiMinSpendPhp: Number(settingsRow?.wifiMinSpendPhp ?? 150),
      loyaltyPhpPerPoint: Number(settingsRow?.loyaltyPhpPerPoint ?? 50),
      loyaltyPointValuePhp: Number(settingsRow?.loyaltyPointValuePhp ?? 5),
    },
    operatingStatus: opStatus,
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      station: c.station,
      sortOrder: c.sortOrder,
      isActive: c.isActive,
    })),
    products: products.map((p) => {
      const variants = p.variants.map((v) => {
        const blocked = recipeRows.some(
          (r) => r.variantId === v.id && zeroStockIds.has(r.ingredientId)
        );
        return {
          id: v.id,
          productId: v.productId,
          sku: v.sku,
          label: v.label,
          size: v.size,
          temp: v.temp,
          price: Number(v.price),
          prepStation: v.prepStation,
          prepTimeMin: v.prepTimeMin,
          isAvailable: v.isAvailable && !blocked,
        };
      });
      const allOut =
        variants.length > 0 && variants.every((v) => !v.isAvailable);
      return {
        id: p.id,
        categoryId: p.categoryId,
        name: p.name,
        slug: p.slug,
        description: p.description,
        imageUrl: p.imageUrl ?? undefined,
        dietaryTags: p.dietaryTags,
        isFeatured: p.isFeatured,
        isAvailable: p.isAvailable && !allOut,
        sortOrder: p.sortOrder,
        modifierGroupIds: p.modifierGroups.map((mg) => mg.modifierGroupId),
        variants,
      };
    }),
    modifierGroups: modifierGroups.map((mg) => ({
      id: mg.id,
      name: mg.name,
      slug: mg.slug,
      minSelect: mg.minSelect,
      maxSelect: mg.maxSelect,
      isRequired: mg.isRequired,
      modifiers: mg.modifiers.map((m) => {
        const blocked = recipeRows.some(
          (r) => r.modifierId === m.id && zeroStockIds.has(r.ingredientId)
        );
        return {
          id: m.id,
          modifierGroupId: m.modifierGroupId,
          name: m.name,
          priceDelta: Number(m.priceDelta),
          isAvailable: m.isAvailable && !blocked,
          isMilkSwap: m.isMilkSwap,
          isDefault: m.isDefault,
          allergenTag: m.allergenTag ?? undefined,
          sortOrder: m.sortOrder,
        };
      }),
    })),
    promotions: promotions.map((p) => ({
      id: p.id,
      name: p.name,
      code: p.code,
      description: p.description,
      type: p.type,
      discountValue: Number(p.discountValue),
      rulesJson: (p.rulesJson as Record<string, unknown>) || {},
      scheduleJson: (p.scheduleJson as Record<string, unknown>) || {},
      isActive: p.isActive,
    })),
    tables: tables.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      zone: t.zone,
      capacity: t.capacity,
      isActive: t.isActive,
    })),
  };
}

export async function createOrSyncOrderInNeon(
  input: CreateOrderInput
): Promise<{ order: OrderRecord; isDuplicateSync: boolean } | null> {
  if (!isLiveDatabaseConfigured()) return null;

  // Idempotency check in Neon PostgreSQL
  const existing = await prisma.order.findUnique({
    where: { clientOrderUuid: input.clientOrderUuid },
    include: {
      items: { include: { modifiers: true } },
      payments: true,
      discounts: true,
    },
  });

  if (existing) {
    return {
      order: mapPrismaOrderToRecord(existing),
      isDuplicateSync: true,
    };
  }

  const now = new Date();
  const bizDateStr = getBusinessDateString(now, 5);
  const bizDateObj = getBusinessDateObject(now, 5);
  const { hour: currentHourPht } = getManilaTimeParts(now);

  const variantIds = input.items.map((i) => i.variantId);
  const modIds = input.items.flatMap((i) => i.modifierIds);

  const [variants, modifiers, recipeRows, settingsRow, authCustomer] =
    await Promise.all([
      prisma.productVariant.findMany({
        where: { id: { in: variantIds } },
        include: { product: true },
      }),
      prisma.modifier.findMany({ where: { id: { in: modIds } } }),
      prisma.recipeItem.findMany({
        where: {
          OR: [
            { variantId: { in: variantIds } },
            { modifierId: { in: modIds } },
          ],
        },
        include: { ingredient: true },
      }),
      prisma.storeSetting.findUnique({ where: { id: "default" } }),
      input.authenticatedCustomerId
        ? prisma.customer.findUnique({
            where: { id: input.authenticatedCustomerId },
          })
        : Promise.resolve(null),
    ]);

  const resolvedItems = input.items.map((rawItem) => {
    const foundVar = variants.find((v) => v.id === rawItem.variantId);
    if (!foundVar) {
      throw new Error(`Invalid product variant: ${rawItem.variantId}`);
    }
    const resolvedMods = rawItem.modifierIds
      .map((mid) => modifiers.find((m) => m.id === mid))
      .filter((m): m is NonNullable<typeof m> => Boolean(m));

    const modifierTotal = roundPhp(
      resolvedMods.reduce((sum, m) => sum + Number(m.priceDelta), 0)
    );
    const unitPrice = Number(foundVar.price);
    const lineTotal = roundPhp((unitPrice + modifierTotal) * rawItem.quantity);

    return {
      variant: foundVar,
      modifiers: resolvedMods,
      quantity: rawItem.quantity,
      unitPrice,
      modifierTotal,
      lineTotal,
      notes: rawItem.notes,
      isScPwdEligible: rawItem.isScPwdEligible !== false,
    };
  });

  const rawSubtotal = resolvedItems.reduce((s, i) => s + i.lineTotal, 0);
  const promoEval = evaluatePromoCode(
    input.promoCode,
    resolvedItems.map((i) => ({
      productId: i.variant.productId,
      categoryId: i.variant.product.categoryId,
      productName: i.variant.product.name,
      size: i.variant.size,
      prepStation: i.variant.prepStation,
      lineTotal: i.lineTotal,
    }))
  );

  let effectivePromoCode = promoEval.isValid ? promoEval.code : undefined;
  let effectivePromoPhp = promoEval.discountPhp;
  let requiresIdCheck = promoEval.requiresIdCheck;

  if (!promoEval.isValid && input.applyStudentDiscount !== false && authCustomer) {
    const verifiedStudentOff = evaluateVerifiedStudentDiscount(
      authCustomer.studentStatus,
      resolvedItems.map((i) => ({
        prepStation: i.variant.prepStation,
        size: i.variant.size,
      }))
    );
    if (verifiedStudentOff > 0) {
      effectivePromoCode = "STUDENT_VERIFIED";
      effectivePromoPhp = verifiedStudentOff;
      requiresIdCheck = false;
    }
  }

  let shouldRedeemVoucher = false;
  let voucherDiscountPhp = 0;
  if (
    input.redeemFreeDrinkVoucher &&
    authCustomer &&
    authCustomer.freeDrinkVouchers > 0
  ) {
    const candidate = computeFreeDrinkVoucherDiscountPhp(
      resolvedItems.map((i) => ({
        prepStation: i.variant.prepStation,
        unitPrice: i.unitPrice,
        modifierTotal: i.modifierTotal,
        quantity: i.quantity,
      }))
    );
    if (candidate > 0) {
      shouldRedeemVoucher = true;
      voucherDiscountPhp = candidate;
    }
  }

  const combinedPromoAndVoucherPhp = roundPhp(
    effectivePromoPhp + voucherDiscountPhp
  );

  const deliveryFeeCalc =
    input.channel === "DELIVERY"
      ? calculateDeliveryFee(
          input.deliveryInfo?.zoneId,
          Math.max(0, rawSubtotal - combinedPromoAndVoucherPhp)
        )
      : null;

  const pricing = calculateOrderPricing({
    items: resolvedItems.map((i, idx) => ({
      id: `${idx}`,
      name: i.variant.product.name,
      unitPrice: i.unitPrice,
      modifierTotal: i.modifierTotal,
      quantity: i.quantity,
      isScPwdEligible: i.isScPwdEligible,
    })),
    discountType: input.discountType ?? "REGULAR",
    scPwdIdNo: input.scPwdIdNo,
    scPwdName: input.scPwdName,
    totalPax: input.totalPax ?? 1,
    eligiblePax: input.eligiblePax ?? 1,
    promoDiscountPhp: combinedPromoAndVoucherPhp,
    promoCode: effectivePromoCode,
    loyaltyPointsRedeemed: input.loyaltyPointsToRedeem ?? 0,
    loyaltyPointValuePhp: Number(settingsRow?.loyaltyPointValuePhp ?? 5),
    deliveryFeePhp: deliveryFeeCalc?.effectiveFee ?? 0,
  });

  const bomRules: BomRecipeRule[] = recipeRows.map((r) => ({
    id: r.id,
    variantId: r.variantId,
    modifierId: r.modifierId,
    ingredientId: r.ingredientId,
    ingredientName: r.ingredient.name,
    unit: r.ingredient.unit,
    quantity: Number(r.quantity),
    unitCost: Number(r.ingredient.unitCost),
    replacesIngredientId: r.replacesIngredientId,
  }));

  const bomResult = calculateOrderBomDeductions(
    resolvedItems.map((i) => ({
      variantId: i.variant.id,
      quantity: i.quantity,
      selectedModifierIds: i.modifiers.map((m) => m.id),
    })),
    bomRules
  );

  const isChargingToTab = Boolean(input.tabId && !input.settleImmediately);
  const payments = input.payments ?? [];
  if (!isChargingToTab && pricing.grandTotal > 0 && payments.length > 0) {
    const check = validateSplitPayments(pricing.grandTotal, payments);
    if (!check.isValid) {
      throw new Error(check.error || "Invalid payment split.");
    }
  }

  const isOnlineEwallet =
    input.source === "WEB" &&
    pricing.grandTotal > 0 &&
    payments.some((p) => ["GCASH", "MAYA", "QR_PH"].includes(p.method));
  if (isOnlineEwallet) {
    const missingRef = payments.some(
      (p) =>
        ["GCASH", "MAYA", "QR_PH"].includes(p.method) &&
        (!p.referenceNo || p.referenceNo.trim().length < 4)
    );
    if (missingRef) {
      throw new Error(
        "GCash / Maya / QR PH orders require a valid reference number (min 4 characters)."
      );
    }
  }

  const initialStatus = isOnlineEwallet ? "PENDING_VERIFICATION" : "NEW";
  const initialPaymentStatus =
    pricing.grandTotal <= 0 || (input.source === "POS" && !isChargingToTab)
      ? "PAID"
      : "UNPAID";
  const shouldDeductBom = !isChargingToTab && !isOnlineEwallet;
  const shouldIssueWifi =
    initialPaymentStatus === "PAID" &&
    pricing.grandTotal >= Number(settingsRow?.wifiMinSpendPhp ?? 150);

  const orderCount = await prisma.order.count();
  const orderCode = `PG-${String(100 + orderCount + 1).padStart(3, "0")}`;

  const created = await prisma.$transaction(async (tx) => {
    let assignedWifiCode: string | undefined;
    if (shouldIssueWifi) {
      const freeVoucher = await tx.wifiVoucher.findFirst({
        where: { isUsed: false },
      });
      if (freeVoucher) {
        assignedWifiCode = freeVoucher.code;
        await tx.wifiVoucher.update({
          where: { id: freeVoucher.id },
          data: { isUsed: true, assignedAt: now },
        });
      } else {
        assignedWifiCode = `PG-WIFI-${Math.random()
          .toString(36)
          .slice(2, 6)
          .toUpperCase()}`;
        await tx.wifiVoucher.create({
          data: {
            code: assignedWifiCode,
            durationMinutes: 120,
            isUsed: true,
            assignedAt: now,
          },
        });
      }
    }

    let customerId: string | undefined;
    let stampsAwarded = 0;

    if (authCustomer) {
      customerId = authCustomer.id;
      const cupsEarned =
        initialPaymentStatus === "PAID"
          ? countEligibleStampDrinks(
              resolvedItems.map((i) => ({
                prepStation: i.variant.prepStation,
                quantity: i.quantity,
              })),
              shouldRedeemVoucher
            )
          : 0;
      const stampProgress =
        cupsEarned > 0
          ? calculateStampProgress(authCustomer.stampCount, cupsEarned)
          : null;
      const voucherDelta =
        (stampProgress?.unlockedVouchers ?? 0) - (shouldRedeemVoucher ? 1 : 0);

      await tx.customer.update({
        where: { id: authCustomer.id },
        data: {
          pointsBalance: Math.max(
            0,
            authCustomer.pointsBalance -
              (input.loyaltyPointsToRedeem ?? 0) +
              pricing.pointsEarned
          ),
          lifetimeSpend: { increment: pricing.grandTotal },
          visitCount: { increment: 1 },
          ...(cupsEarned > 0
            ? {
                stampCount: stampProgress!.nextStampCount,
                lifetimeStamps: { increment: cupsEarned },
              }
            : {}),
          ...(voucherDelta !== 0
            ? { freeDrinkVouchers: Math.max(0, authCustomer.freeDrinkVouchers + voucherDelta) }
            : {}),
        },
      });
      stampsAwarded = cupsEarned;
    } else if (input.customerPhone?.trim()) {
      const phone = input.customerPhone.trim();
      const existingByPhone = await tx.customer.findUnique({ where: { phone } });
      const cupsEarned =
        initialPaymentStatus === "PAID"
          ? countEligibleStampDrinks(
              resolvedItems.map((i) => ({
                prepStation: i.variant.prepStation,
                quantity: i.quantity,
              })),
              false
            )
          : 0;
      if (existingByPhone) {
        const stampProgress =
          cupsEarned > 0
            ? calculateStampProgress(existingByPhone.stampCount, cupsEarned)
            : null;
        const cust = await tx.customer.update({
          where: { id: existingByPhone.id },
          data: {
            pointsBalance: {
              increment:
                pricing.pointsEarned - (input.loyaltyPointsToRedeem ?? 0),
            },
            lifetimeSpend: { increment: pricing.grandTotal },
            visitCount: { increment: 1 },
            ...(cupsEarned > 0
              ? {
                  stampCount: stampProgress!.nextStampCount,
                  lifetimeStamps: { increment: cupsEarned },
                  freeDrinkVouchers: {
                    increment: stampProgress!.unlockedVouchers,
                  },
                }
              : {}),
          },
        });
        customerId = cust.id;
        stampsAwarded = cupsEarned;
      } else {
        const stampProgress =
          cupsEarned > 0 ? calculateStampProgress(0, cupsEarned) : null;
        const cust = await tx.customer.create({
          data: {
            phone,
            name: input.customerName?.trim() || `Guest (${phone.slice(-4)})`,
            qrToken: `PG-LOYAL-${phone}`,
            pointsBalance: Math.max(
              0,
              pricing.pointsEarned - (input.loyaltyPointsToRedeem ?? 0)
            ),
            stampCount: stampProgress?.nextStampCount ?? 0,
            lifetimeStamps: cupsEarned,
            freeDrinkVouchers: stampProgress?.unlockedVouchers ?? 0,
            lifetimeSpend: pricing.grandTotal,
            visitCount: 1,
          },
        });
        customerId = cust.id;
        stampsAwarded = cupsEarned;
      }
    }

    const maxPrepTime = Math.max(
      5,
      ...resolvedItems.map((i) => i.variant.prepTimeMin + 4)
    );

    const order = await tx.order.create({
      data: {
        orderCode,
        clientOrderUuid: input.clientOrderUuid,
        businessDate: bizDateObj,
        channel: input.channel,
        status: initialStatus,
        paymentStatus: initialPaymentStatus,
        tableCode: input.tableCode,
        customerId,
        customerName:
          input.customerName || authCustomer?.name || "Walk-In Guest",
        promoCode: effectivePromoCode,
        requiresIdCheck,
        redeemedFreeDrinkVoucher: shouldRedeemVoucher,
        stampsAwarded,
        paymentProofUrl: input.paymentProofUrl,
        curbsideInfoJson: input.curbsideInfo
          ? (input.curbsideInfo as unknown as Record<string, string>)
          : undefined,
        deliveryInfoJson:
          input.channel === "DELIVERY" && input.deliveryInfo
            ? {
                label: input.deliveryInfo.label,
                zoneId: deliveryFeeCalc?.zone.id ?? input.deliveryInfo.zoneId,
                barangayZone:
                  deliveryFeeCalc?.zone.name ??
                  input.deliveryInfo.barangayZone ??
                  "Lagro, QC",
                streetAddress: input.deliveryInfo.streetAddress,
                landmark: input.deliveryInfo.landmark || "",
                contactPhone: input.deliveryInfo.contactPhone,
                riderInstructions: input.deliveryInfo.riderInstructions || "",
                riderStatus: "RIDER_ASSIGNED",
                riderName: "Kuya Marco (Pager's Fleet)",
                riderVehicle: "Honda Click 125",
                riderPlate: "482-QCA",
                etaLabel: deliveryFeeCalc?.zone.etaLabel ?? "20–30 mins",
              }
            : undefined,
        deliveryFee: pricing.deliveryFee,
        subtotal: pricing.grossSubtotal,
        discountTotal: pricing.totalDiscount,
        vatAmount: pricing.vatAmount,
        vatExemptSales: pricing.vatExemptSales,
        grandTotal: pricing.grandTotal,
        estimatedCogs: bomResult.totalEstimatedCogsPhp,
        wifiVoucherCode: assignedWifiCode,
        notes: input.notes,
        prepEtaMins: maxPrepTime + (settingsRow?.busyModeExtraMins ?? 0),
        bomDeducted: shouldDeductBom,
        items: {
          create: resolvedItems.map((item) => ({
            variantId: item.variant.id,
            productName: item.variant.product.name,
            variantLabel: item.variant.label,
            prepStation: item.variant.prepStation,
            stationStatus: "NEW",
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            modifierTotal: item.modifierTotal,
            lineTotal: item.lineTotal,
            notes: item.notes,
            isScPwdEligible: item.isScPwdEligible,
            modifiers: {
              create: item.modifiers.map((m) => ({
                modifierId: m.id,
                modifierName: m.name,
                priceDelta: Number(m.priceDelta),
                isMilkSwap: m.isMilkSwap,
                allergenTag: m.allergenTag,
              })),
            },
          })),
        },
        payments:
          !isChargingToTab && payments.length > 0
            ? {
              create: payments.map((p) => ({
                businessDate: bizDateObj,
                method: p.method,
                amount: p.amount,
                tenderedAmount: p.tenderedAmount,
                referenceNo: p.referenceNo,
              })),
            }
            : undefined,
        discounts:
          pricing.totalDiscount > 0
            ? {
              create: {
                type: input.discountType ?? "REGULAR",
                scPwdIdNo: input.scPwdIdNo,
                scPwdName: input.scPwdName,
                paxCount: input.totalPax ?? 1,
                eligibleCount: input.eligiblePax ?? 1,
                vatExemptAmount: pricing.vatExemptSales,
                discountAmount: pricing.totalDiscount,
                promoCode: effectivePromoCode,
              },
            }
            : undefined,
      },
      include: {
        items: { include: { modifiers: true } },
        payments: true,
        discounts: true,
      },
    });

    // Deduct BOM raw ingredients immediately unless awaiting payment verification or Open Tab
    if (shouldDeductBom) {
      for (const ded of bomResult.deductions) {
        const ing = await tx.ingredient.findUnique({
          where: { id: ded.ingredientId },
        });
        if (ing) {
          const nextStock = Math.max(
            0,
            Math.round((Number(ing.currentStock) - ded.totalQuantity) * 1000) /
            1000
          );
          await tx.ingredient.update({
            where: { id: ing.id },
            data: {
              currentStock: nextStock,
              isAvailable: nextStock > 0,
            },
          });
          await tx.stockTransaction.create({
            data: {
              ingredientId: ing.id,
              type: "SALE_DEDUCTION",
              quantityDelta: -ded.totalQuantity,
              balanceAfter: nextStock,
              unitCost: ing.unitCost,
              reason: `Order #${order.orderCode} BOM Auto-Deduction`,
              orderId: order.id,
              businessDate: bizDateObj,
            },
          });
          if (nextStock <= 0) {
            const linkedRules = await tx.recipeItem.findMany({
              where: { ingredientId: ing.id },
            });
            for (const rule of linkedRules) {
              if (rule.variantId) {
                await tx.productVariant.update({
                  where: { id: rule.variantId },
                  data: { isAvailable: false },
                });
              }
              if (rule.modifierId) {
                await tx.modifier.update({
                  where: { id: rule.modifierId },
                  data: { isAvailable: false },
                });
              }
            }
          }
        }
      }
    }

    if (
      input.discountType === "SENIOR_CITIZEN" ||
      input.discountType === "PWD" ||
      pricing.totalDiscount > 0
    ) {
      await tx.auditLog.create({
        data: {
          actorId: input.cashierId,
          actorName: input.cashierName || "Bea Cruz (Cashier)",
          actorRole: input.actorRole || "CASHIER",
          approvedByManagerId: input.approvedByManagerId,
          approvedByManagerName: input.approvedByManagerName,
          action:
            input.discountType === "SENIOR_CITIZEN" ||
              input.discountType === "PWD"
              ? "SC_PWD_DISCOUNT"
              : "PROMO_DISCOUNT",
          entityType: "Order",
          entityId: order.orderCode,
          reason: `Applied ${input.discountType || "PROMO"} discount`,
          metadataJson: {
            orderCode: order.orderCode,
            grandTotal: pricing.grandTotal,
            discountTotal: pricing.totalDiscount,
          },
          businessDate: bizDateObj,
        },
      });
    }

    return order;
  });

  return {
    order: {
      ...mapPrismaOrderToRecord(created),
      vatableSales: pricing.vatableSales,
      vatExemptionDiscount: pricing.vatExemptionDiscount,
      scPwdStatutoryDiscount: pricing.scPwdStatutoryDiscount,
      promoDiscountAmount: pricing.promoDiscountAmount,
      loyaltyDiscountAmount: pricing.loyaltyDiscountAmount,
      pointsEarned: pricing.pointsEarned,
      createdHourPht: currentHourPht,
      businessDate: bizDateStr,
    },
    isDuplicateSync: false,
  };
}

export async function fetchRecentOrdersFromNeon(
  limit = 50
): Promise<OrderRecord[]> {
  if (!isLiveDatabaseConfigured()) return [];
  const rows = await prisma.order.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      items: { include: { modifiers: true } },
      payments: true,
    },
  });
  return rows.map((row) => mapPrismaOrderToRecord(row));
}

export function mapPrismaOrderToRecord(o: {
  id: string;
  orderCode: string;
  clientOrderUuid: string;
  businessDate: Date;
  channel: OrderRecord["channel"];
  status: OrderRecord["status"] | "PARKED";
  paymentStatus: OrderRecord["paymentStatus"];
  tabId: string | null;
  tableCode: string | null;
  customerId: string | null;
  customerName: string | null;
  promoCode: string | null;
  requiresIdCheck?: boolean;
  redeemedFreeDrinkVoucher?: boolean;
  stampsAwarded?: number;
  paymentProofUrl?: string | null;
  curbsideInfoJson: unknown;
  curbsideArrivedAt: Date | null;
  deliveryInfoJson: unknown;
  deliveryFee: unknown;
  subtotal: unknown;
  discountTotal: unknown;
  vatAmount: unknown;
  vatExemptSales: unknown;
  grandTotal: unknown;
  estimatedCogs: unknown;
  wifiVoucherCode: string | null;
  notes: string | null;
  prepEtaMins: number;
  bomDeducted: boolean;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
  items: Array<{
    id: string;
    variantId: string;
    productName: string;
    variantLabel: string;
    prepStation: "BARISTA" | "KITCHEN";
    stationStatus:
      | "PARKED"
      | "PENDING_VERIFICATION"
      | "NEW"
      | "PREPARING"
      | "READY"
      | "COMPLETED"
      | "CANCELLED"
      | "VOIDED";
    quantity: number;
    unitPrice: unknown;
    modifierTotal: unknown;
    lineTotal: unknown;
    notes: string | null;
    isScPwdEligible: boolean;
    startedAt: Date | null;
    readyAt: Date | null;
    completedAt: Date | null;
    modifiers: Array<{
      id: string;
      modifierId: string;
      modifierName: string;
      priceDelta: unknown;
      isMilkSwap: boolean;
      allergenTag: string | null;
    }>;
  }>;
  payments: Array<{
    method: "CASH" | "GCASH" | "MAYA" | "QR_PH" | "CARD";
    amount: unknown;
    tenderedAmount: unknown;
    referenceNo: string | null;
  }>;
}): OrderRecord {
  const grandTotal = Number(o.grandTotal);
  return {
    id: o.id,
    orderCode: o.orderCode,
    clientOrderUuid: o.clientOrderUuid,
    businessDate: o.businessDate.toISOString().slice(0, 10),
    channel: o.channel,
    status: o.status === "PARKED" ? "NEW" : o.status,
    paymentStatus: o.paymentStatus,
    tabId: o.tabId ?? undefined,
    tableCode: o.tableCode ?? undefined,
    customerId: o.customerId ?? undefined,
    customerName: o.customerName ?? undefined,
    cashierName: "Bea Cruz (Cashier)",
    promoCode: o.promoCode ?? undefined,
    requiresIdCheck: Boolean(o.requiresIdCheck),
    redeemedFreeDrinkVoucher: Boolean(o.redeemedFreeDrinkVoucher),
    stampsAwarded: o.stampsAwarded ?? 0,
    paymentProofUrl: o.paymentProofUrl ?? undefined,
    curbsideInfo: (o.curbsideInfoJson as OrderRecord["curbsideInfo"]) ?? undefined,
    curbsideArrivedAt: o.curbsideArrivedAt?.toISOString(),
    deliveryInfo: (o.deliveryInfoJson as OrderRecord["deliveryInfo"]) ?? undefined,
    deliveryFee: Number(o.deliveryFee ?? 0),
    subtotal: Number(o.subtotal),
    vatableSales: roundPhp(grandTotal / 1.12),
    vatAmount: Number(o.vatAmount),
    vatExemptSales: Number(o.vatExemptSales),
    vatExemptionDiscount: 0,
    scPwdStatutoryDiscount: 0,
    promoDiscountAmount: Number(o.discountTotal),
    loyaltyDiscountAmount: 0,
    discountTotal: Number(o.discountTotal),
    grandTotal,
    estimatedCogs: Number(o.estimatedCogs),
    discountType: "REGULAR",
    totalPax: 1,
    eligiblePax: 1,
    wifiVoucherCode: o.wifiVoucherCode ?? undefined,
    pointsEarned: Math.floor(grandTotal / 50),
    pointsRedeemed: 0,
    notes: o.notes ?? undefined,
    prepEtaMins: o.prepEtaMins,
    bomDeducted: o.bomDeducted,
    items: o.items.map((item) => ({
      id: item.id,
      variantId: item.variantId,
      productId: item.variantId,
      productName: item.productName,
      variantLabel: item.variantLabel,
      size: "M",
      temp: "ICED",
      prepStation: item.prepStation,
      prepTimeMin: 3,
      stationStatus:
        item.stationStatus === "PENDING_VERIFICATION"
          ? "NEW"
          : item.stationStatus === "PARKED" ||
            item.stationStatus === "CANCELLED" ||
            item.stationStatus === "VOIDED"
          ? "COMPLETED"
          : item.stationStatus,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      modifierTotal: Number(item.modifierTotal),
      lineTotal: Number(item.lineTotal),
      notes: item.notes ?? undefined,
      isScPwdEligible: item.isScPwdEligible,
      modifiers: item.modifiers.map((m) => ({
        id: m.id,
        modifierId: m.modifierId,
        modifierName: m.modifierName,
        priceDelta: Number(m.priceDelta),
        isMilkSwap: m.isMilkSwap,
        allergenTag: m.allergenTag ?? undefined,
      })),
      startedAt: item.startedAt?.toISOString(),
      readyAt: item.readyAt?.toISOString(),
      completedAt: item.completedAt?.toISOString(),
    })),
    payments: o.payments.map((p) => ({
      method: p.method,
      amount: Number(p.amount),
      tenderedAmount: p.tenderedAmount ? Number(p.tenderedAmount) : undefined,
      referenceNo: p.referenceNo ?? undefined,
    })),
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    completedAt: o.completedAt?.toISOString(),
    createdHourPht: getManilaTimeParts(o.createdAt).hour,
  };
}
