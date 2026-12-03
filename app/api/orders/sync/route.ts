import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

export const dynamic = "force-dynamic";
import {
  createOrSyncOrder,
  deductBomAndAuto86ForOrder,
  getStore,
  updateOrderStationStatus,
} from "@/lib/store";
import {
  createOrSyncOrderInNeon,
  fetchRecentOrdersFromNeon,
  mapPrismaOrderToRecord,
} from "@/lib/neon-repo";
import { isLiveDatabaseConfigured, prisma } from "@/lib/db";
import { getCurrentSessionUser } from "@/lib/auth";
import { getCurrentCustomerSession } from "@/lib/customer-auth";
import { requireStaffRole, verifyManagerPin } from "@/lib/api-auth";

const CreateOrderSchema = z.object({
  clientOrderUuid: z.string().min(4),
  source: z.enum(["POS", "WEB"]).default("WEB"),
  channel: z.enum([
    "DINE_IN",
    "OUTDOOR",
    "TAKEOUT",
    "IN_STORE_PICKUP",
    "CURBSIDE",
    "DELIVERY",
  ]),
  tabId: z.string().optional(),
  tableCode: z.string().optional(),
  customerPhone: z.string().optional(),
  customerName: z.string().optional(),
  cashierName: z.string().optional(),
  curbsideInfo: z
    .object({
      vehicleModel: z.string(),
      vehicleColor: z.string(),
      plateNumber: z.string(),
      notes: z.string().optional(),
    })
    .optional(),
  deliveryInfo: z
    .object({
      label: z.string(),
      zoneId: z.string(),
      barangayZone: z.string().optional(),
      streetAddress: z.string().min(5),
      landmark: z.string().optional(),
      contactPhone: z.string().min(7),
      riderInstructions: z.string().optional(),
    })
    .optional(),
  discountType: z
    .enum([
      "REGULAR",
      "SENIOR_CITIZEN",
      "PWD",
      "PROMO",
      "LOYALTY_REDEMPTION",
    ])
    .optional(),
  scPwdIdNo: z.string().optional(),
  scPwdName: z.string().optional(),
  totalPax: z.number().int().min(1).optional(),
  eligiblePax: z.number().int().min(1).optional(),
  promoCode: z.string().optional(),
  redeemFreeDrinkVoucher: z.boolean().optional(),
  applyStudentDiscount: z.boolean().optional(),
  paymentProofUrl: z.string().max(400000).optional(),
  loyaltyPointsToRedeem: z.number().int().min(0).optional(),
  notes: z.string().optional(),
  settleImmediately: z.boolean().optional(),
  items: z
    .array(
      z.object({
        variantId: z.string(),
        quantity: z.number().int().min(1),
        modifierIds: z.array(z.string()).default([]),
        notes: z.string().optional(),
        isScPwdEligible: z.boolean().optional(),
      })
    )
    .min(1),
  payments: z
    .array(
      z.object({
        method: z.enum(["CASH", "GCASH", "MAYA", "QR_PH", "CARD"]),
        amount: z.number().positive(),
        tenderedAmount: z.number().optional(),
        referenceNo: z.string().optional(),
      })
    )
    .optional(),
});

const UpdateStationStatusSchema = z.object({
  orderId: z.string(),
  station: z.enum(["BARISTA", "KITCHEN", "ALL"]),
  nextStatus: z.enum([
    "NEW",
    "PREPARING",
    "READY",
    "COMPLETED",
    "VOIDED",
    "REFUNDED",
  ]),
  voidReason: z.string().optional(),
  managerOverridePin: z.string().optional(),
});

export async function GET() {
  const guard = await requireStaffRole([
    "CASHIER",
    "KDS_STAFF",
    "SHIFT_MANAGER",
    "OWNER_ADMIN",
  ]);
  if ("errorResponse" in guard) return guard.errorResponse;

  const store = getStore();
  let orders = store.orders;

  try {
    const neonOrders = await fetchRecentOrdersFromNeon(50);
    if (neonOrders.length > 0) {
      const seen = new Set(store.orders.map((o) => o.orderCode));
      const missing = neonOrders.filter((no) => !seen.has(no.orderCode));
      if (missing.length > 0) {
        orders = [...store.orders, ...missing].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
      }
    }
  } catch {
    // Fall back to in-memory store
  }

  return NextResponse.json({
    orders,
    busyModeExtraMins: store.settings.busyModeExtraMins,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CreateOrderSchema.parse(body);
    const session = await getCurrentSessionUser();
    const customerSession = await getCurrentCustomerSession();

    if (parsed.source === "POS") {
      if (
        !session ||
        !["CASHIER", "SHIFT_MANAGER", "OWNER_ADMIN"].includes(session.role)
      ) {
        return NextResponse.json(
          { error: "Staff authentication required to submit POS orders." },
          { status: 401 }
        );
      }
      const store = getStore();
      const activeShift = store.shifts.find((s) => s.status === "OPEN");
      if (!activeShift && !parsed.tabId) {
        return NextResponse.json(
          {
            error:
              "NO_OPEN_SHIFT: Open a shift with a Starting Cash Float before accepting POS payments.",
          },
          { status: 400 }
        );
      }
    }

    // Enforce online e-wallet Reference Number upfront before hitting Neon
    if (parsed.source === "WEB" && parsed.payments) {
      const missingRef = parsed.payments.some(
        (p) =>
          ["GCASH", "MAYA", "QR_PH"].includes(p.method) &&
          (!p.referenceNo || p.referenceNo.trim().length < 4)
      );
      if (missingRef) {
        return NextResponse.json(
          {
            error:
              "GCash / Maya / QR PH orders require a valid reference number (min 4 characters).",
          },
          { status: 400 }
        );
      }
    }

    const enrichedInput = {
      ...parsed,
      authenticatedCustomerId:
        parsed.source === "WEB" && customerSession
          ? customerSession.id
          : undefined,
      cashierId: session?.id,
      cashierName:
        session?.name ||
        parsed.cashierName ||
        (parsed.source === "WEB" ? "Web Pre-Order" : "POS Cashier"),
      actorRole: session?.role,
    };

    // Persist to Neon PostgreSQL first when DATABASE_URL is configured
    let neonResult = null;
    try {
      neonResult = await createOrSyncOrderInNeon(enrichedInput);
    } catch (neonErr) {
      console.warn("[Neon] Order sync warning:", neonErr);
    }

    const result = neonResult ?? (await createOrSyncOrder(enrichedInput));
    if (neonResult) {
      const store = getStore();
      if (
        !store.orders.some(
          (o) => o.clientOrderUuid === result.order.clientOrderUuid
        )
      ) {
        const orderCopy = {
          ...result.order,
          bomDeducted: false,
        };
        store.orders.unshift(orderCopy);
        // Only deduct BOM when order actually entered Kitchen/Barista (not PENDING_VERIFICATION)
        if (result.order.bomDeducted && orderCopy.status !== "PENDING_VERIFICATION") {
          await deductBomAndAuto86ForOrder(orderCopy, orderCopy.cashierName);
        }
        const activeShift = store.shifts.find((s) => s.status === "OPEN");
        if (activeShift && orderCopy.paymentStatus === "PAID") {
          const cashAdded = (orderCopy.payments || [])
            .filter((p) => p.method === "CASH")
            .reduce((s, p) => s + p.amount, 0);
          activeShift.expectedCash =
            Math.round((activeShift.expectedCash + cashAdded) * 100) / 100;
        }
      }
    }

    return NextResponse.json({
      ok: true,
      persistedToNeon: Boolean(neonResult),
      order: result.order,
      isDuplicateSync: result.isDuplicateSync,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to sync order",
      },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const guard = await requireStaffRole([
    "CASHIER",
    "KDS_STAFF",
    "SHIFT_MANAGER",
    "OWNER_ADMIN",
  ]);
  if ("errorResponse" in guard) return guard.errorResponse;

  try {
    const body = await req.json();
    const parsed = UpdateStationStatusSchema.parse(body);

    const isVoidOrRefund =
      parsed.nextStatus === "VOIDED" || parsed.nextStatus === "REFUNDED";

    let approvedByManagerId: string | undefined;
    let approvedByManagerName: string | undefined;

    if (isVoidOrRefund) {
      if (
        guard.user.role !== "SHIFT_MANAGER" &&
        guard.user.role !== "OWNER_ADMIN"
      ) {
        if (!parsed.managerOverridePin) {
          return NextResponse.json(
            {
              error:
                "MANAGER_PIN_REQUIRED: Voids and refunds require a Shift Manager or Owner 4-digit PIN override.",
            },
            { status: 403 }
          );
        }
        const mgr = await verifyManagerPin(parsed.managerOverridePin);
        if (!mgr) {
          return NextResponse.json(
            { error: "Invalid Manager override PIN." },
            { status: 403 }
          );
        }
        approvedByManagerId = mgr.id;
        approvedByManagerName = mgr.name;
      } else {
        approvedByManagerId = guard.user.id;
        approvedByManagerName = guard.user.name;
      }
    } else if (guard.user.role === "CASHIER") {
      return NextResponse.json(
        { error: "Forbidden: Cashiers cannot bump KDS kitchen/barista tickets." },
        { status: 403 }
      );
    }

    // Hydrate from Neon if order is not in local memory cache
    const store = getStore();
    if (
      !store.orders.some((o) => o.id === parsed.orderId) &&
      isLiveDatabaseConfigured()
    ) {
      const dbOrder = await prisma.order.findUnique({
        where: { id: parsed.orderId },
        include: {
          items: { include: { modifiers: true } },
          payments: true,
        },
      });
      if (dbOrder) {
        store.orders.unshift(mapPrismaOrderToRecord(dbOrder));
      }
    }

    const order = await updateOrderStationStatus({
      orderId: parsed.orderId,
      station: parsed.station,
      nextStatus: parsed.nextStatus,
      actorId: guard.user.id,
      actorName: guard.user.name,
      actorRole: guard.user.role,
      approvedByManagerId,
      approvedByManagerName,
      voidReason: parsed.voidReason,
    });

    // Persist station & order status updates directly to Neon PostgreSQL
    if (isLiveDatabaseConfigured()) {
      try {
        const now = new Date();
        if (parsed.nextStatus === "VOIDED" || parsed.nextStatus === "REFUNDED") {
          await prisma.order.updateMany({
            where: { id: order.id },
            data: {
              status: "VOIDED",
              paymentStatus: "REFUNDED",
              ...(parsed.voidReason ? { notes: `VOID: ${parsed.voidReason}` } : {}),
            },
          });
        } else {
          await prisma.orderItem.updateMany({
            where:
              parsed.station === "ALL"
                ? { orderId: order.id }
                : { orderId: order.id, prepStation: parsed.station },
            data: {
              stationStatus: parsed.nextStatus,
              ...(parsed.nextStatus === "PREPARING" ? { startedAt: now } : {}),
              ...(parsed.nextStatus === "READY" ? { readyAt: now } : {}),
              ...(parsed.nextStatus === "COMPLETED" ? { completedAt: now } : {}),
            },
          });

          await prisma.order.updateMany({
            where: { id: order.id },
            data: {
              status: order.status,
              ...(order.status === "COMPLETED" ? { completedAt: now } : {}),
            },
          });
        }
      } catch (dbErr) {
        console.warn("[KDS PATCH] Neon sync warning:", dbErr);
      }
    }

    return NextResponse.json({ ok: true, order });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update order status",
      },
      { status: 400 }
    );
  }
}
