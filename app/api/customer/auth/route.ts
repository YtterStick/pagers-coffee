import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifySecret, hashSecret } from "@/lib/auth";
import {
  createCustomerSessionToken,
  getClearCustomerCookieConfig,
  getCurrentCustomerSession,
  getCustomerCookieConfig,
} from "@/lib/customer-auth";
import { getCustomerProfileWithExtras } from "@/lib/customer-repo";
import { isLiveDatabaseConfigured, prisma } from "@/lib/db";
import { getStore } from "@/lib/store";

const CustomerAuthSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("SIGNUP"),
    name: z.string().min(2),
    email: z.string().email(),
    password: z.string().min(6),
    phone: z.string().optional(),
  }),
  z.object({
    mode: z.literal("LOGIN"),
    email: z.string().email(),
    password: z.string().min(4),
  }),
  z.object({
    mode: z.literal("LOGOUT"),
  }),
]);

export async function GET() {
  const session = await getCurrentCustomerSession();
  if (!session) {
    return NextResponse.json({
      customer: null,
      savedAddresses: [],
      orders: [],
      recentUsualItems: [],
    });
  }

  const bundle = await getCustomerProfileWithExtras(session.id);
  if (!bundle) {
    return NextResponse.json({
      customer: null,
      savedAddresses: [],
      orders: [],
      recentUsualItems: [],
    });
  }

  return NextResponse.json(bundle);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CustomerAuthSchema.parse(body);

    if (parsed.mode === "LOGOUT") {
      const res = NextResponse.json({ ok: true, customer: null });
      res.cookies.set(getClearCustomerCookieConfig());
      return res;
    }

    if (parsed.mode === "SIGNUP") {
      const cleanEmail = parsed.email.trim().toLowerCase();
      const cleanPhone = parsed.phone?.trim() || undefined;
      const passwordHash = await hashSecret(parsed.password);
      let customerId = "";
      let customerName = parsed.name.trim();

      if (isLiveDatabaseConfigured()) {
        try {
          const existingEmail = await prisma.customer.findUnique({
            where: { email: cleanEmail },
          });
          if (existingEmail) {
            return NextResponse.json(
              { error: "An account with this email already exists." },
              { status: 409 }
            );
          }

          let existingPhone = null;
          if (cleanPhone) {
            existingPhone = await prisma.customer.findUnique({
              where: { phone: cleanPhone },
            });
          }

          if (existingPhone && !existingPhone.email) {
            // Upgrade guest phone record into a full customer account cleanly
            const upgraded = await prisma.customer.update({
              where: { id: existingPhone.id },
              data: {
                email: cleanEmail,
                name: customerName,
                passwordHash,
                authProvider: "CREDENTIALS",
              },
            });
            customerId = upgraded.id;
          } else if (existingPhone) {
            return NextResponse.json(
              { error: "This mobile number is already linked to another account." },
              { status: 409 }
            );
          } else {
            const created = await prisma.customer.create({
              data: {
                email: cleanEmail,
                phone: cleanPhone ?? null,
                name: customerName,
                passwordHash,
                authProvider: "CREDENTIALS",
                qrToken: `PG-CUST-${Date.now().toString(36).toUpperCase()}`,
              },
            });
            customerId = created.id;
          }
        } catch (dbErr) {
          return NextResponse.json(
            {
              error:
                dbErr instanceof Error
                  ? dbErr.message
                  : "Failed to register customer account.",
            },
            { status: 400 }
          );
        }
      } else {
        const store = getStore();
        if (store.customers.some((c) => c.email?.toLowerCase() === cleanEmail)) {
          return NextResponse.json(
            { error: "An account with this email already exists." },
            { status: 409 }
          );
        }
        customerId = `cust-${Date.now()}`;
        store.customers.push({
          id: customerId,
          email: cleanEmail,
          phone: cleanPhone,
          name: customerName,
          passwordHash,
          qrToken: `PG-CUST-${Date.now().toString(36).toUpperCase()}`,
          pointsBalance: 0,
          stampCount: 0,
          lifetimeStamps: 0,
          freeDrinkVouchers: 0,
          studentStatus: "NONE",
          lifetimeSpend: 0,
          visitCount: 0,
          savedAddresses: [],
        });
      }

      const token = await createCustomerSessionToken({
        id: customerId,
        email: cleanEmail,
        name: customerName,
        role: "CUSTOMER",
      });
      const bundle = await getCustomerProfileWithExtras(customerId);
      const res = NextResponse.json({ ok: true, ...(bundle || {}) });
      res.cookies.set(getCustomerCookieConfig(token));
      return res;
    }

    // LOGIN
    const cleanEmail = parsed.email.trim().toLowerCase();
    let authedId = "";
    let authedName = "";

    if (isLiveDatabaseConfigured()) {
      try {
        const dbCust = await prisma.customer.findUnique({
          where: { email: cleanEmail },
        });
        if (!dbCust || !dbCust.passwordHash) {
          return NextResponse.json(
            { error: "Invalid email or password." },
            { status: 401 }
          );
        }
        const ok = await verifySecret(parsed.password, dbCust.passwordHash);
        if (!ok) {
          return NextResponse.json(
            { error: "Invalid email or password." },
            { status: 401 }
          );
        }
        authedId = dbCust.id;
        authedName = dbCust.name;
      } catch {
        return NextResponse.json(
          { error: "Unable to sign in right now." },
          { status: 500 }
        );
      }
    } else {
      const store = getStore();
      const memCust = store.customers.find(
        (c) => c.email?.toLowerCase() === cleanEmail
      );
      if (!memCust) {
        return NextResponse.json(
          { error: "Invalid email or password." },
          { status: 401 }
        );
      }
      const valid = memCust.passwordHash
        ? await verifySecret(parsed.password, memCust.passwordHash)
        : memCust.passwordPlain === parsed.password;
      if (!valid) {
        return NextResponse.json(
          { error: "Invalid email or password." },
          { status: 401 }
        );
      }
      authedId = memCust.id;
      authedName = memCust.name;
    }

    const token = await createCustomerSessionToken({
      id: authedId,
      email: cleanEmail,
      name: authedName,
      role: "CUSTOMER",
    });
    const bundle = await getCustomerProfileWithExtras(authedId);
    const res = NextResponse.json({ ok: true, ...(bundle || {}) });
    res.cookies.set(getCustomerCookieConfig(token));
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Customer auth request failed",
      },
      { status: 400 }
    );
  }
}
