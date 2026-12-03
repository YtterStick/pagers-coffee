import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { deleteParkedOrder, listParkedOrders, parkOrder } from "@/lib/store";
import { requireStaffRole } from "@/lib/api-auth";

const ParkOrderSchema = z.object({
  label: z.string().min(1),
  channel: z.enum([
    "DINE_IN",
    "OUTDOOR",
    "TAKEOUT",
    "IN_STORE_PICKUP",
    "CURBSIDE",
    "DELIVERY",
  ]),
  tableCode: z.string().optional(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  curbsideInfo: z
    .object({
      vehicleModel: z.string(),
      vehicleColor: z.string(),
      plateNumber: z.string(),
      notes: z.string().optional(),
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
    .default("REGULAR"),
  promoCode: z.string().optional(),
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
  subtotalPhp: z.number().min(0),
});

export async function GET() {
  const guard = await requireStaffRole([
    "CASHIER",
    "SHIFT_MANAGER",
    "OWNER_ADMIN",
  ]);
  if ("errorResponse" in guard) return guard.errorResponse;

  return NextResponse.json({ parkedOrders: listParkedOrders() });
}

export async function POST(req: NextRequest) {
  const guard = await requireStaffRole([
    "CASHIER",
    "SHIFT_MANAGER",
    "OWNER_ADMIN",
  ]);
  if ("errorResponse" in guard) return guard.errorResponse;

  try {
    const body = await req.json();
    const parsed = ParkOrderSchema.parse(body);
    const parked = parkOrder({
      ...parsed,
      createdByName: guard.user.name,
    });
    return NextResponse.json({ ok: true, parkedOrder: parked });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to park order" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const guard = await requireStaffRole([
    "CASHIER",
    "SHIFT_MANAGER",
    "OWNER_ADMIN",
  ]);
  if ("errorResponse" in guard) return guard.errorResponse;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing parked order id" }, { status: 400 });
  }
  deleteParkedOrder(id);
  return NextResponse.json({ ok: true });
}
