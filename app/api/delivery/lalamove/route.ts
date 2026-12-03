import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  bookLalamoveOrder,
  isLalamoveConfigured,
  requestLalamoveQuote,
} from "@/lib/lalamove";
import { requireStaffRole } from "@/lib/api-auth";
import { getDeliveryZoneById } from "@/lib/delivery";

const LalamoveActionSchema = z.object({
  action: z.enum(["QUOTE", "BOOK"]),
  orderCode: z.string().optional(),
  zoneId: z.string().optional(),
  destLat: z.number().optional(),
  destLng: z.number().optional(),
  destAddress: z.string().optional(),
  recipientName: z.string().optional(),
  recipientPhone: z.string().optional(),
  remarks: z.string().optional(),
});

export async function GET() {
  return NextResponse.json({
    configured: isLalamoveConfigured(),
    env: (process.env.LALAMOVE_ENV || "sandbox").toLowerCase(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = LalamoveActionSchema.parse(body);

    const zone = getDeliveryZoneById(parsed.zoneId);
    const destLat = parsed.destLat ?? zone.lat;
    const destLng = parsed.destLng ?? zone.lng;
    const destAddress = parsed.destAddress || zone.name;

    if (parsed.action === "QUOTE") {
      const quote = await requestLalamoveQuote({
        destLat,
        destLng,
        destAddress,
      });
      return NextResponse.json({ quote });
    }

    // Booking a real rider requires authenticated Cashier / Manager / Owner / KDS staff
    const guard = await requireStaffRole([
      "CASHIER",
      "SHIFT_MANAGER",
      "OWNER_ADMIN",
      "KDS_STAFF",
    ]);
    if ("errorResponse" in guard) return guard.errorResponse;

    const booking = await bookLalamoveOrder({
      orderCode: parsed.orderCode || "PG-DEL",
      destLat,
      destLng,
      destAddress,
      recipientName: parsed.recipientName || "Pager's Guest",
      recipientPhone: parsed.recipientPhone,
      remarks: parsed.remarks,
    });

    return NextResponse.json({ booking });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid Lalamove request", issues: err.issues },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Unable to process Lalamove delivery request" },
      { status: 500 }
    );
  }
}
