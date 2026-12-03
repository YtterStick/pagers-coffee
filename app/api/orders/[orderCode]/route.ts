import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getStore,
  safeRevalidateMenuTag,
  triggerCurbsideArrival,
  updateDeliveryRiderStatus,
  verifyOrderPayment,
  type OrderRecord,
} from "@/lib/store";
import { isLiveDatabaseConfigured, prisma } from "@/lib/db";
import { mapPrismaOrderToRecord } from "@/lib/neon-repo";
import { requireStaffRole } from "@/lib/api-auth";
import { awardStampsForOrderInNeon } from "@/lib/customer-repo";
import { calculateOrderBomDeductions, type BomRecipeRule } from "@/lib/bom";
import { getBusinessDateObject } from "@/lib/business-date";

const RiderStatusSchema = z.object({
  riderStatus: z.enum([
    "FINDING_RIDER",
    "RIDER_ASSIGNED",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
  ]),
});

const PaymentVerificationSchema = z.object({
  paymentAction: z.enum(["APPROVE_PAYMENT", "MARK_CASH_PAID", "REJECT_PAYMENT"]),
  reason: z.string().optional(),
});

const PatchOrderSchema = z.union([
  RiderStatusSchema,
  PaymentVerificationSchema,
]);

function sanitizePublicOrder(order: OrderRecord): OrderRecord {
  const canRevealWifi =
    order.paymentStatus === "PAID" && order.grandTotal >= 150;
  return canRevealWifi ? order : { ...order, wifiVoucherCode: undefined };
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orderCode: string }> }
) {
  const { orderCode } = await context.params;
  const code = orderCode.trim().toUpperCase();
  const store = getStore();
  let order: OrderRecord | undefined;

  // Always read freshest state from Neon PostgreSQL first when connected
  if (isLiveDatabaseConfigured()) {
    try {
      const dbOrder = await prisma.order.findUnique({
        where: { orderCode: code },
        include: {
          items: { include: { modifiers: true } },
          payments: true,
        },
      });
      if (dbOrder) {
        order = mapPrismaOrderToRecord(dbOrder);
      }
    } catch {
      // Fall back to in-memory store
    }
  }

  if (!order) {
    order = store.orders.find((o) => o.orderCode.toUpperCase() === code);
  }

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  return NextResponse.json({
    order: sanitizePublicOrder(order),
    storeAddress: store.settings.branchAddress,
    busyModeExtraMins: store.settings.busyModeExtraMins,
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ orderCode: string }> }
) {
  try {
    const { orderCode } = await context.params;
    const code = orderCode.trim().toUpperCase();
    let action: string | undefined;
    try {
      const body = await req.json();
      action = body?.action;
    } catch {
      // Empty body defaults to legacy curbside check-in
    }

    if (action === "CONFIRM_RECEIVED") {
      const store = getStore();
      let target = store.orders.find((o) => o.orderCode.toUpperCase() === code);

      if (!target && isLiveDatabaseConfigured()) {
        const dbOrder = await prisma.order.findUnique({
          where: { orderCode: code },
          include: {
            items: { include: { modifiers: true } },
            payments: true,
          },
        });
        if (dbOrder) {
          target = mapPrismaOrderToRecord(dbOrder);
          store.orders.unshift(target);
        }
      }

      if (!target) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 });
      }

      const now = new Date();
      target.status = "COMPLETED";
      target.completedAt = now.toISOString();
      target.items = target.items.map((item) => ({
        ...item,
        stationStatus: "COMPLETED",
        completedAt: now.toISOString(),
      }));
      if (target.deliveryInfo) {
        target.deliveryInfo = {
          ...target.deliveryInfo,
          riderStatus: "DELIVERED",
        };
      }

      if (isLiveDatabaseConfigured()) {
        try {
          await prisma.orderItem.updateMany({
            where: { orderId: target.id },
            data: { stationStatus: "COMPLETED", completedAt: now },
          });
          await prisma.order.updateMany({
            where: { orderCode: target.orderCode },
            data: {
              status: "COMPLETED",
              completedAt: now,
              ...(target.deliveryInfo
                ? {
                    deliveryInfoJson: target.deliveryInfo as unknown as Record<
                      string,
                      string
                    >,
                  }
                : {}),
            },
          });
        } catch {
          // Non-fatal fallback
        }
      }

      return NextResponse.json({ ok: true, order: sanitizePublicOrder(target) });
    }

    const updated = await triggerCurbsideArrival(orderCode);
    if (isLiveDatabaseConfigured()) {
      try {
        await prisma.order.updateMany({
          where: { orderCode: updated.orderCode },
          data: { curbsideArrivedAt: new Date(updated.curbsideArrivedAt!) },
        });
      } catch {
        // Ignore
      }
    }
    return NextResponse.json({ ok: true, order: sanitizePublicOrder(updated) });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to update order status",
      },
      { status: 400 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ orderCode: string }> }
) {
  const guard = await requireStaffRole([
    "CASHIER",
    "KDS_STAFF",
    "SHIFT_MANAGER",
    "OWNER_ADMIN",
  ]);
  if ("errorResponse" in guard) return guard.errorResponse;

  try {
    const { orderCode } = await context.params;
    const code = orderCode.trim().toUpperCase();
    const body = await req.json();
    const parsed = PatchOrderSchema.parse(body);

    const store = getStore();
    if (
      !store.orders.some((o) => o.orderCode.toUpperCase() === code) &&
      isLiveDatabaseConfigured()
    ) {
      const dbOrder = await prisma.order.findUnique({
        where: { orderCode: code },
        include: {
          items: { include: { modifiers: true } },
          payments: true,
        },
      });
      if (dbOrder) {
        store.orders.unshift(mapPrismaOrderToRecord(dbOrder));
      }
    }

    if ("paymentAction" in parsed) {
      if (guard.user.role === "KDS_STAFF") {
        return NextResponse.json(
          {
            error:
              "Forbidden: Barista/Kitchen KDS staff cannot verify or collect payments.",
          },
          { status: 403 }
        );
      }

      const updated = await verifyOrderPayment({
        orderCode: code,
        action: parsed.paymentAction,
        actorId: guard.user.id,
        actorName: guard.user.name,
        actorRole: guard.user.role,
        reason: parsed.reason,
      });

      if (isLiveDatabaseConfigured()) {
        try {
          await prisma.order.updateMany({
            where: { orderCode: updated.orderCode },
            data: {
              status: updated.status,
              paymentStatus: updated.paymentStatus,
              bomDeducted: updated.bomDeducted,
              wifiVoucherCode: updated.wifiVoucherCode ?? null,
            },
          });

          if (updated.wifiVoucherCode) {
            await prisma.wifiVoucher.upsert({
              where: { code: updated.wifiVoucherCode },
              update: { isUsed: true, assignedAt: new Date() },
              create: {
                code: updated.wifiVoucherCode,
                durationMinutes: 120,
                isUsed: true,
                assignedAt: new Date(),
              },
            });
          }

          if (
            parsed.paymentAction === "APPROVE_PAYMENT" ||
            parsed.paymentAction === "MARK_CASH_PAID"
          ) {
            const awarded = await awardStampsForOrderInNeon(updated.orderCode);
            if (awarded > 0) {
              updated.stampsAwarded = awarded;
            }
          }

          if (parsed.paymentAction === "APPROVE_PAYMENT") {
            const recipeRows = await prisma.recipeItem.findMany({
              where: {
                OR: [
                  {
                    variantId: {
                      in: updated.items.map((i) => i.variantId),
                    },
                  },
                  {
                    modifierId: {
                      in: updated.items.flatMap((i) =>
                        i.modifiers.map((m) => m.modifierId)
                      ),
                    },
                  },
                ],
              },
              include: { ingredient: true },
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
              updated.items.map((i) => ({
                variantId: i.variantId,
                quantity: i.quantity,
                selectedModifierIds: i.modifiers.map((m) => m.modifierId),
              })),
              bomRules
            );
            const bizDateObj = getBusinessDateObject(new Date(), 5);
            for (const ded of bomResult.deductions) {
              const ing = await prisma.ingredient.findUnique({
                where: { id: ded.ingredientId },
              });
              if (ing) {
                const nextStock = Math.max(
                  0,
                  Math.round(
                    (Number(ing.currentStock) - ded.totalQuantity) * 1000
                  ) / 1000
                );
                await prisma.ingredient.update({
                  where: { id: ing.id },
                  data: { currentStock: nextStock, isAvailable: nextStock > 0 },
                });
                await prisma.stockTransaction.create({
                  data: {
                    ingredientId: ing.id,
                    type: "SALE_DEDUCTION",
                    quantityDelta: -ded.totalQuantity,
                    balanceAfter: nextStock,
                    unitCost: ing.unitCost,
                    reason: `Order #${updated.orderCode} BOM Deduction (Verified)`,
                    orderId: updated.id,
                    businessDate: bizDateObj,
                  },
                });
              }
            }
            safeRevalidateMenuTag();
          }
        } catch {
          // Ignore if order only exists in seed memory
        }
      }

      return NextResponse.json({ ok: true, order: updated });
    }

    const updated = await updateDeliveryRiderStatus({
      orderCode: code,
      riderStatus: parsed.riderStatus,
      actorName: guard.user.name,
    });

    if (isLiveDatabaseConfigured()) {
      try {
        await prisma.order.updateMany({
          where: { orderCode: updated.orderCode },
          data: {
            status: updated.status,
            deliveryInfoJson: updated.deliveryInfo as unknown as Record<
              string,
              string
            >,
          },
        });
      } catch {
        // Ignore if order only exists in seed memory
      }
    }

    return NextResponse.json({ ok: true, order: updated });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update order",
      },
      { status: 400 }
    );
  }
}
