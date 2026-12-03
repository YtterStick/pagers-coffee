import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createOpenTab,
  getStore,
  settleOpenTab,
  updateTabAmenities,
} from "@/lib/store";
import { requireStaffRole } from "@/lib/api-auth";

const CreateTabSchema = z.object({
  tableId: z.string(),
  customerName: z.string().min(1),
  customerPhone: z.string().optional(),
  borrowedAmenities: z.array(z.string()).optional(),
});

const PatchTabSchema = z.object({
  action: z.enum(["AMENITY", "SETTLE"]),
  tabId: z.string(),
  amenityName: z.string().optional(),
  toggleReturnAmenityId: z.string().optional(),
  confirmAmenitiesReturned: z.boolean().optional(),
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

export async function GET() {
  const guard = await requireStaffRole([
    "CASHIER",
    "SHIFT_MANAGER",
    "OWNER_ADMIN",
  ]);
  if ("errorResponse" in guard) return guard.errorResponse;

  const store = getStore();
  return NextResponse.json({
    openTabs: store.openTabs,
    tables: store.tables,
    orders: store.orders.filter((o) => Boolean(o.tabId)),
  });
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
    const parsed = CreateTabSchema.parse(body);
    const tab = await createOpenTab({
      ...parsed,
      openedByName: guard.user.name,
    });
    return NextResponse.json({ ok: true, tab });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to open tab" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const guard = await requireStaffRole([
    "CASHIER",
    "SHIFT_MANAGER",
    "OWNER_ADMIN",
  ]);
  if ("errorResponse" in guard) return guard.errorResponse;

  try {
    const body = await req.json();
    const parsed = PatchTabSchema.parse(body);

    if (parsed.action === "AMENITY") {
      const tab = await updateTabAmenities({
        tabId: parsed.tabId,
        amenityName: parsed.amenityName,
        toggleReturnAmenityId: parsed.toggleReturnAmenityId,
      });
      return NextResponse.json({ ok: true, tab });
    }

    const result = await settleOpenTab({
      tabId: parsed.tabId,
      payments: parsed.payments ?? [],
      confirmAmenitiesReturned: parsed.confirmAmenitiesReturned ?? false,
      actorName: guard.user.name,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update tab" },
      { status: 400 }
    );
  }
}
