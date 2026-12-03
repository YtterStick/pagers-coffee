import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore, safeRevalidateMenuTag } from "@/lib/store";
import { requireStaffRole } from "@/lib/api-auth";
import { isLiveDatabaseConfigured, prisma } from "@/lib/db";

const MarketingActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_PROMO"),
    name: z.string().min(2),
    code: z.string().min(3),
    description: z.string().min(3),
    type: z.enum([
      "PERCENTAGE",
      "FIXED_AMOUNT",
      "BUNDLE_COMBO",
      "PAGERS_DAY",
    ]),
    discountValue: z.number().positive(),
    minSpendPhp: z.number().min(0).default(150),
  }),
  z.object({
    action: z.literal("TOGGLE_PROMO"),
    promoId: z.string(),
  }),
  z.object({
    action: z.literal("GENERATE_WIFI_VOUCHERS"),
    count: z.number().int().min(1).max(50).default(5),
    durationMinutes: z.number().int().min(30).default(120),
    batchName: z.string().default("Study Hub 2-Hr Pool"),
  }),
  z.object({
    action: z.literal("REGISTER_LOYALTY"),
    phone: z.string().min(10),
    name: z.string().min(2),
  }),
  z.object({
    action: z.literal("VERIFY_STUDENT"),
    customerId: z.string().min(1),
  }),
  z.object({
    action: z.literal("REJECT_STUDENT"),
    customerId: z.string().min(1),
  }),
]);

export async function GET(req: NextRequest) {
  const phoneLookup = req.nextUrl.searchParams.get("phone");
  const store = getStore();

  // Allow customer/cashier loyalty point lookup by exact phone number
  if (phoneLookup) {
    const cleanPhone = phoneLookup.trim();
    if (isLiveDatabaseConfigured()) {
      try {
        const dbCust = await prisma.customer.findUnique({
          where: { phone: cleanPhone },
        });
        if (dbCust) {
          return NextResponse.json({
            customer: {
              name: dbCust.name,
              phone: dbCust.phone,
              pointsBalance: dbCust.pointsBalance,
              stampCount: dbCust.stampCount,
              freeDrinkVouchers: dbCust.freeDrinkVouchers,
              studentStatus: dbCust.studentStatus,
            },
          });
        }
      } catch {
        // Fallback to memory store
      }
    }
    const customer = store.customers.find((c) => c.phone === cleanPhone);
    return NextResponse.json({
      customer: customer
        ? {
            name: customer.name,
            phone: customer.phone,
            pointsBalance: customer.pointsBalance,
            stampCount: customer.stampCount,
            freeDrinkVouchers: customer.freeDrinkVouchers,
            studentStatus: customer.studentStatus,
          }
        : null,
    });
  }

  const guard = await requireStaffRole(["OWNER_ADMIN"]);
  if ("errorResponse" in guard) return guard.errorResponse;

  let mergedCustomers = store.customers;
  if (isLiveDatabaseConfigured()) {
    try {
      const dbCustomers = await prisma.customer.findMany({
        orderBy: [{ studentStatus: "asc" }, { createdAt: "desc" }],
        take: 100,
      });
      if (dbCustomers.length > 0) {
        mergedCustomers = dbCustomers.map((c) => ({
          id: c.id,
          email: c.email ?? undefined,
          phone: c.phone ?? undefined,
          name: c.name,
          qrToken: c.qrToken,
          pointsBalance: c.pointsBalance,
          stampCount: c.stampCount,
          lifetimeStamps: c.lifetimeStamps,
          freeDrinkVouchers: c.freeDrinkVouchers,
          studentStatus: c.studentStatus,
          schoolName: c.schoolName ?? undefined,
          studentIdNo: c.studentIdNo ?? undefined,
          studentVerifiedAt: c.studentVerifiedAt?.toISOString(),
          lifetimeSpend: Number(c.lifetimeSpend),
          visitCount: c.visitCount,
        }));
      }
    } catch {
      // Fallback to in-memory store
    }
  }

  return NextResponse.json({
    promotions: store.promotions,
    customers: mergedCustomers,
    wifiVouchers: store.wifiVouchers,
    settings: store.settings,
  });
}

export async function POST(req: NextRequest) {
  const guard = await requireStaffRole(["OWNER_ADMIN"]);
  if ("errorResponse" in guard) return guard.errorResponse;

  try {
    const store = getStore();
    const body = await req.json();
    const parsed = MarketingActionSchema.parse(body);

    if (parsed.action === "CREATE_PROMO") {
      const newPromo = {
        id: `promo-${Date.now()}`,
        name: parsed.name,
        code: parsed.code.toUpperCase().trim(),
        description: parsed.description,
        type: parsed.type,
        discountValue: parsed.discountValue,
        rulesJson: { minSpendPhp: parsed.minSpendPhp, badgeText: parsed.name },
        scheduleJson: {
          daysOfWeek: [1, 2, 3, 4, 5, 6],
          startHourPht: 9,
          endHourPht: 3,
          isPagersDay: parsed.type === "PAGERS_DAY",
        },
        isActive: true,
      };
      store.promotions.unshift(newPromo);
      safeRevalidateMenuTag();
      return NextResponse.json({ ok: true, promotion: newPromo });
    }

    if (parsed.action === "TOGGLE_PROMO") {
      const promo = store.promotions.find((p) => p.id === parsed.promoId);
      if (promo) {
        promo.isActive = !promo.isActive;
        safeRevalidateMenuTag();
      }
      return NextResponse.json({ ok: true, promotion: promo });
    }

    if (parsed.action === "GENERATE_WIFI_VOUCHERS") {
      const created = [];
      for (let i = 0; i < parsed.count; i++) {
        const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
        const voucher = {
          id: `wifi-${Date.now()}-${i}`,
          code: `PG-WIFI-${rand}`,
          durationMinutes: parsed.durationMinutes,
          batchName: parsed.batchName,
          assignedOrderId: null,
          isUsed: false,
        };
        store.wifiVouchers.push(voucher);
        created.push(voucher);
      }
      return NextResponse.json({ ok: true, created });
    }

    if (parsed.action === "REGISTER_LOYALTY") {
      const cleanPhone = parsed.phone.trim();
      let cust = store.customers.find((c) => c.phone === cleanPhone);
      if (!cust) {
        cust = {
          id: `cust-${Date.now()}`,
          phone: cleanPhone,
          name: parsed.name.trim(),
          qrToken: `PG-LOYAL-${cleanPhone}`,
          pointsBalance: 10,
          stampCount: 0,
          lifetimeStamps: 0,
          freeDrinkVouchers: 0,
          studentStatus: "NONE",
          lifetimeSpend: 0,
          visitCount: 1,
        };
        store.customers.unshift(cust);
      }
      return NextResponse.json({ ok: true, customer: cust });
    }

    if (
      parsed.action === "VERIFY_STUDENT" ||
      parsed.action === "REJECT_STUDENT"
    ) {
      const nextStatus =
        parsed.action === "VERIFY_STUDENT" ? "STUDENT_VERIFIED" : "REJECTED";
      const nowDate = new Date();
      const memCust = store.customers.find((c) => c.id === parsed.customerId);
      if (memCust) {
        memCust.studentStatus = nextStatus;
        if (nextStatus === "STUDENT_VERIFIED") {
          memCust.studentVerifiedAt = nowDate.toISOString();
        }
      }
      if (isLiveDatabaseConfigured()) {
        try {
          const updated = await prisma.customer.update({
            where: { id: parsed.customerId },
            data: {
              studentStatus: nextStatus,
              studentVerifiedAt:
                nextStatus === "STUDENT_VERIFIED" ? nowDate : null,
            },
          });
          return NextResponse.json({
            ok: true,
            customer: {
              id: updated.id,
              name: updated.name,
              studentStatus: updated.studentStatus,
            },
          });
        } catch {
          // Ignore if only in memory
        }
      }
      return NextResponse.json({ ok: true, customer: memCust });
    }
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to process marketing action",
      },
      { status: 400 }
    );
  }
}
