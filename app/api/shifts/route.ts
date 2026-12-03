import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  closeShiftWithZReading,
  getShiftReadingReport,
  openNewShift,
  recordCashMovement,
} from "@/lib/store";
import { requireStaffRole, verifyManagerPin } from "@/lib/api-auth";

const ShiftActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CASH_MOVEMENT"),
    type: z.enum(["CASH_IN", "PETTY_CASH_OUT"]),
    amount: z.number().positive(),
    reason: z.string().min(3),
    managerOverridePin: z.string().optional(),
  }),
  z.object({
    action: z.literal("CLOSE_Z_READING"),
    actualCash: z.number().min(0),
    notes: z.string().optional(),
    denominationJson: z.record(z.string(), z.number()).optional(),
  }),
  z.object({
    action: z.literal("OPEN_SHIFT"),
    openingCash: z.number().min(0),
    notes: z.string().optional(),
  }),
]);

export async function GET(req: NextRequest) {
  const guard = await requireStaffRole([
    "CASHIER",
    "SHIFT_MANAGER",
    "OWNER_ADMIN",
  ]);
  if ("errorResponse" in guard) return guard.errorResponse;

  const bizDate = req.nextUrl.searchParams.get("businessDate") || undefined;
  const report = getShiftReadingReport(bizDate);

  // Enforce Blind Cash Count for CASHIER while shift is OPEN:
  // Hide expectedCash, cashSales, and variance until Z-Reading is submitted!
  if (guard.user.role === "CASHIER" && report.shift?.status === "OPEN") {
    return NextResponse.json({
      ...report,
      blindMode: true,
      shift: {
        ...report.shift,
        expectedCash: null,
      },
      summary: {
        ...report.summary,
        expectedCash: null,
        cashSales: null,
        variance: null,
      },
    });
  }

  return NextResponse.json({
    ...report,
    blindMode: false,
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
    const parsed = ShiftActionSchema.parse(body);

    if (parsed.action === "CASH_MOVEMENT") {
      let approvedByManagerId: string | undefined = guard.user.id;
      let approvedByName = guard.user.name;

      if (guard.user.role === "CASHIER") {
        if (!parsed.managerOverridePin) {
          return NextResponse.json(
            {
              error:
                "MANAGER_PIN_REQUIRED: Cash drawer movements require Manager PIN approval.",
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
        approvedByName = mgr.name;
      }

      const report = await recordCashMovement({
        type: parsed.type,
        amount: parsed.amount,
        reason: parsed.reason,
        actorId: guard.user.id,
        actorName: guard.user.name,
        actorRole: guard.user.role,
        approvedByManagerId,
        approvedByName,
      });
      return NextResponse.json({ ok: true, report });
    }

    if (parsed.action === "CLOSE_Z_READING") {
      const report = await closeShiftWithZReading({
        actualCash: parsed.actualCash,
        notes: parsed.notes,
        denominationJson: parsed.denominationJson,
        actorId: guard.user.id,
        actorName: guard.user.name,
        actorRole: guard.user.role,
      });
      return NextResponse.json({ ok: true, report });
    }

    const report = await openNewShift({
      openingCash: parsed.openingCash,
      notes: parsed.notes,
      actorName: guard.user.name,
    });
    return NextResponse.json({ ok: true, report });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to process shift action",
      },
      { status: 400 }
    );
  }
}
