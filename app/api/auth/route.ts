import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createSessionToken,
  getClearSessionCookieConfig,
  getCurrentSessionUser,
  getDefaultRouteForRole,
  getSessionCookieConfig,
  type AppRole,
} from "@/lib/auth";
import { getStore } from "@/lib/store";
import { isLiveDatabaseConfigured, prisma } from "@/lib/db";

const AuthRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("EMAIL_PASSWORD"),
    email: z.string().email(),
    password: z.string().min(4),
  }),
  z.object({
    mode: z.literal("PIN_SWITCH"),
    pin: z.string().length(4),
  }),
  z.object({
    mode: z.literal("MANAGER_OVERRIDE"),
    pin: z.string().length(4),
  }),
  z.object({
    mode: z.literal("LOGOUT"),
  }),
]);

async function findStaffUsers() {
  const store = getStore();
  if (isLiveDatabaseConfigured()) {
    try {
      const dbUsers = await prisma.user.findMany({ where: { active: true } });
      if (dbUsers.length > 0) {
        return dbUsers.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role as AppRole,
          pinPlain: u.pinHint || "",
          passwordPlain: "pagers2026",
          passwordHash: u.passwordHash,
          pinHash: u.pinHash,
          active: u.active,
        }));
      }
    } catch {
      // Fallback to in-memory store
    }
  }
  return store.users.filter((u) => u.active).map((u) => ({
    ...u,
    passwordHash: "",
    pinHash: "",
  }));
}

export async function GET() {
  const current = await getCurrentSessionUser();
  const isDev = process.env.NODE_ENV !== "production";
  const users = isDev ? await findStaffUsers() : [];

  return NextResponse.json({
    currentUser: current,
    staffList: isDev
      ? users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          pinHint: u.pinPlain,
        }))
      : [],
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = AuthRequestSchema.parse(body);

    if (parsed.mode === "LOGOUT") {
      const res = NextResponse.json({ ok: true });
      res.cookies.set(getClearSessionCookieConfig());
      return res;
    }

    const users = await findStaffUsers();

    if (parsed.mode === "MANAGER_OVERRIDE") {
      const manager = users.find(
        (u) =>
          u.pinPlain === parsed.pin &&
          (u.role === "SHIFT_MANAGER" || u.role === "OWNER_ADMIN")
      );
      if (!manager) {
        return NextResponse.json(
          {
            error:
              "Invalid Manager PIN. Requires SHIFT_MANAGER (2222) or OWNER_ADMIN (1111).",
          },
          { status: 403 }
        );
      }
      return NextResponse.json({
        ok: true,
        manager: {
          id: manager.id,
          name: manager.name,
          role: manager.role,
        },
      });
    }

    let matchedUser = undefined;
    if (parsed.mode === "EMAIL_PASSWORD") {
      const storeUser = users.find(
        (u) => u.email.toLowerCase() === parsed.email.toLowerCase()
      );
      if (storeUser) {
        if (storeUser.passwordHash) {
          const { verifySecret } = await import("@/lib/auth");
          const ok = await verifySecret(parsed.password, storeUser.passwordHash);
          if (ok) matchedUser = storeUser;
        } else if (storeUser.passwordPlain === parsed.password) {
          matchedUser = storeUser;
        }
      }
    } else {
      matchedUser = users.find((u) => u.pinPlain === parsed.pin);
      if (!matchedUser) {
        // Also verify against hashed pins if user was created via /admin/staff without pinPlain in memory
        const { verifySecret } = await import("@/lib/auth");
        for (const u of users) {
          if (u.pinHash && (await verifySecret(parsed.pin, u.pinHash))) {
            matchedUser = u;
            break;
          }
        }
      }
    }

    if (!matchedUser) {
      return NextResponse.json(
        {
          error:
            parsed.mode === "PIN_SWITCH"
              ? "Invalid 4-digit Staff PIN. Try 1111 (Owner), 2222 (Manager), 3333 (Cashier), or 4444 (KDS)."
              : "Invalid email or password.",
        },
        { status: 401 }
      );
    }

    const sessionUser = {
      id: matchedUser.id,
      name: matchedUser.name,
      email: matchedUser.email,
      role: matchedUser.role,
    };

    const token = await createSessionToken(sessionUser);
    const cookieCfg = getSessionCookieConfig(token);

    const res = NextResponse.json({
      ok: true,
      user: sessionUser,
      redirectTo: getDefaultRouteForRole(sessionUser.role),
    });
    res.cookies.set(cookieCfg);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Authentication failed" },
      { status: 400 }
    );
  }
}
