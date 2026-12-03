// ============================================================================
// PAGER'S COFFEE HOUSE — CUSTOMER ACCOUNT, SAVED ADDRESSES, USUALS & STAMPS
// Uses Neon PostgreSQL via Prisma when DATABASE_URL is configured, falling
// back seamlessly to the in-memory OperationalState for isolated unit tests.
// ============================================================================

import { isLiveDatabaseConfigured, prisma } from "./db";
import type { DeliveryAddress } from "./delivery";
import { mapPrismaOrderToRecord } from "./neon-repo";
import {
  calculateStampProgress,
  countEligibleStampDrinks,
  type StudentStatusType,
} from "./customer-stamps";
import { getStore, type OrderRecord } from "./store";

export interface CustomerProfileDto {
  id: string;
  email: string;
  phone: string;
  name: string;
  qrToken: string;
  pointsBalance: number;
  stampCount: number;
  lifetimeStamps: number;
  freeDrinkVouchers: number;
  studentStatus: StudentStatusType;
  schoolName?: string;
  studentIdNo?: string;
  studentVerifiedAt?: string;
  lifetimeSpend: number;
  visitCount: number;
}

export interface RecentUsualItemDto {
  key: string;
  productId: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  size: "S" | "M" | "L" | "REGULAR";
  temp: "HOT" | "ICED" | "BLENDED" | "NA";
  imageUrl?: string;
  modifierIds: string[];
  modifierNames: string[];
  notes: string;
  unitPriceWithMods: number;
  lastOrderedAt: string;
  isAvailable: boolean;
}

export interface CustomerAccountBundle {
  customer: CustomerProfileDto;
  savedAddresses: DeliveryAddress[];
  orders: OrderRecord[];
  recentUsualItems: RecentUsualItemDto[];
}

function sanitizePublicOrderRecord(ord: OrderRecord): OrderRecord {
  const canRevealWifi = ord.paymentStatus === "PAID" && ord.grandTotal >= 150;
  return canRevealWifi ? ord : { ...ord, wifiVoucherCode: undefined };
}

function deriveRecentUsualDrinks(orders: OrderRecord[]): RecentUsualItemDto[] {
  const store = getStore();
  const seenKeys = new Set<string>();
  const usuals: RecentUsualItemDto[] = [];

  for (const ord of orders) {
    if (ord.status === "CANCELLED" || ord.status === "VOIDED") continue;
    for (const item of ord.items) {
      if (item.prepStation !== "BARISTA") continue;
      const modIds = item.modifiers.map((m) => m.modifierId).sort();
      const key = `${item.variantId}::${modIds.join(",")}::${item.notes || ""}`;
      if (seenKeys.has(key)) continue;

      let matchedProd = store.products.find((p) =>
        p.variants.some((v) => v.id === item.variantId)
      );
      if (!matchedProd && item.productId) {
        matchedProd = store.products.find((p) => p.id === item.productId);
      }
      const matchedVar = matchedProd?.variants.find(
        (v) => v.id === item.variantId
      );
      if (!matchedProd || !matchedVar) continue;

      const resolvedMods = modIds
        .map((mid) =>
          store.modifierGroups
            .flatMap((mg) => mg.modifiers)
            .find((m) => m.id === mid)
        )
        .filter((m): m is NonNullable<typeof m> => Boolean(m));

      const modTotal = resolvedMods.reduce((s, m) => s + m.priceDelta, 0);
      seenKeys.add(key);
      usuals.push({
        key,
        productId: matchedProd.id,
        productName: matchedProd.name,
        variantId: matchedVar.id,
        variantLabel: matchedVar.label,
        size: matchedVar.size,
        temp: matchedVar.temp,
        imageUrl: matchedProd.imageUrl,
        modifierIds: resolvedMods.map((m) => m.id),
        modifierNames: resolvedMods.map((m) => m.name),
        notes: item.notes || "",
        unitPriceWithMods: matchedVar.price + modTotal,
        lastOrderedAt: ord.createdAt,
        isAvailable:
          matchedProd.isAvailable &&
          matchedVar.isAvailable &&
          resolvedMods.every((m) => m.isAvailable),
      });

      if (usuals.length >= 3) return usuals;
    }
  }

  return usuals;
}

export async function getCustomerProfileWithExtras(
  customerId: string
): Promise<CustomerAccountBundle | null> {
  if (isLiveDatabaseConfigured()) {
    try {
      const dbCust = await prisma.customer.findUnique({
        where: { id: customerId },
        include: {
          savedAddresses: {
            orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
          },
          orders: {
            orderBy: { createdAt: "desc" },
            take: 25,
            include: {
              items: { include: { modifiers: true } },
              payments: true,
            },
          },
        },
      });

      if (dbCust) {
        const mappedOrders = dbCust.orders.map((o) =>
          sanitizePublicOrderRecord(mapPrismaOrderToRecord(o))
        );
        const savedAddresses: DeliveryAddress[] = dbCust.savedAddresses.map(
          (a) => ({
            id: a.id,
            label:
              (a.label as DeliveryAddress["label"]) || "Home",
            zoneId: a.zoneId,
            barangayZone: a.barangayZone,
            streetAddress: a.streetAddress,
            landmark: a.landmark ?? undefined,
            contactPhone: a.contactPhone,
            riderInstructions: a.riderInstructions ?? undefined,
          })
        );

        return {
          customer: {
            id: dbCust.id,
            email: dbCust.email ?? "",
            phone: dbCust.phone ?? "",
            name: dbCust.name,
            qrToken: dbCust.qrToken,
            pointsBalance: dbCust.pointsBalance,
            stampCount: dbCust.stampCount,
            lifetimeStamps: dbCust.lifetimeStamps,
            freeDrinkVouchers: dbCust.freeDrinkVouchers,
            studentStatus: dbCust.studentStatus as StudentStatusType,
            schoolName: dbCust.schoolName ?? undefined,
            studentIdNo: dbCust.studentIdNo ?? undefined,
            studentVerifiedAt: dbCust.studentVerifiedAt?.toISOString(),
            lifetimeSpend: Number(dbCust.lifetimeSpend),
            visitCount: dbCust.visitCount,
          },
          savedAddresses,
          orders: mappedOrders,
          recentUsualItems: deriveRecentUsualDrinks(mappedOrders),
        };
      }
    } catch {
      // Fall back to in-memory store
    }
  }

  const store = getStore();
  const memCust = store.customers.find((c) => c.id === customerId);
  if (!memCust) return null;

  const memOrders = store.orders
    .filter(
      (o) =>
        o.customerId === memCust.id ||
        (memCust.phone && o.customerPhone === memCust.phone)
    )
    .map(sanitizePublicOrderRecord);

  return {
    customer: {
      id: memCust.id,
      email: memCust.email ?? "",
      phone: memCust.phone ?? "",
      name: memCust.name,
      qrToken: memCust.qrToken,
      pointsBalance: memCust.pointsBalance,
      stampCount: memCust.stampCount ?? 0,
      lifetimeStamps: memCust.lifetimeStamps ?? 0,
      freeDrinkVouchers: memCust.freeDrinkVouchers ?? 0,
      studentStatus: (memCust.studentStatus as StudentStatusType) ?? "NONE",
      schoolName: memCust.schoolName,
      studentIdNo: memCust.studentIdNo,
      studentVerifiedAt: memCust.studentVerifiedAt,
      lifetimeSpend: memCust.lifetimeSpend,
      visitCount: memCust.visitCount,
    },
    savedAddresses: memCust.savedAddresses ?? [],
    orders: memOrders,
    recentUsualItems: deriveRecentUsualDrinks(memOrders),
  };
}

export async function awardStampsForOrderInStore(
  order: OrderRecord
): Promise<void> {
  if (
    order.paymentStatus !== "PAID" ||
    order.status === "CANCELLED" ||
    order.status === "VOIDED" ||
    (order.stampsAwarded ?? 0) > 0 ||
    !order.customerId
  ) {
    return;
  }

  const cupsEarned = countEligibleStampDrinks(
    order.items,
    Boolean(order.redeemedFreeDrinkVoucher)
  );
  if (cupsEarned <= 0) return;

  const store = getStore();
  const cust = store.customers.find((c) => c.id === order.customerId);
  if (!cust) return;

  const progress = calculateStampProgress(cust.stampCount ?? 0, cupsEarned);
  cust.stampCount = progress.nextStampCount;
  cust.lifetimeStamps = (cust.lifetimeStamps ?? 0) + cupsEarned;
  cust.freeDrinkVouchers =
    (cust.freeDrinkVouchers ?? 0) + progress.unlockedVouchers;
  order.stampsAwarded = cupsEarned;
}

export async function awardStampsForOrderInNeon(
  orderCode: string
): Promise<number> {
  if (!isLiveDatabaseConfigured()) return 0;

  try {
    return await prisma.$transaction(async (tx) => {
      const dbOrder = await tx.order.findUnique({
        where: { orderCode: orderCode.trim().toUpperCase() },
        include: { items: true },
      });
      if (
        !dbOrder ||
        dbOrder.paymentStatus !== "PAID" ||
        dbOrder.status === "CANCELLED" ||
        dbOrder.status === "VOIDED" ||
        dbOrder.stampsAwarded > 0 ||
        !dbOrder.customerId
      ) {
        return 0;
      }

      const cupsEarned = countEligibleStampDrinks(
        dbOrder.items,
        dbOrder.redeemedFreeDrinkVoucher
      );
      if (cupsEarned <= 0) return 0;

      const dbCust = await tx.customer.findUnique({
        where: { id: dbOrder.customerId },
      });
      if (!dbCust) return 0;

      const progress = calculateStampProgress(dbCust.stampCount, cupsEarned);

      await tx.customer.update({
        where: { id: dbCust.id },
        data: {
          stampCount: progress.nextStampCount,
          lifetimeStamps: { increment: cupsEarned },
          freeDrinkVouchers: { increment: progress.unlockedVouchers },
        },
      });

      await tx.order.update({
        where: { id: dbOrder.id },
        data: { stampsAwarded: cupsEarned },
      });

      return cupsEarned;
    });
  } catch {
    return 0;
  }
}
