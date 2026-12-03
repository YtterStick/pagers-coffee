import { NextResponse } from "next/server";
import { getCurrentSessionUser, type AppRole, type SessionUser } from "./auth";
import { getStore } from "./store";
import { isLiveDatabaseConfigured, prisma } from "./db";

export async function requireStaffRole(
  allowedRoles: AppRole[]
): Promise<{ user: SessionUser } | { errorResponse: NextResponse }> {
  const user = await getCurrentSessionUser();
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { error: "Authentication required. Please sign in at /staff/login." },
        { status: 401 }
      ),
    };
  }
  if (!allowedRoles.includes(user.role)) {
    return {
      errorResponse: NextResponse.json(
        { error: `Forbidden: role ${user.role} cannot perform this action.` },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function verifyManagerPin(pin: string): Promise<{
  id: string;
  name: string;
  role: AppRole;
} | null> {
  if (!pin || pin.length !== 4) return null;

  if (isLiveDatabaseConfigured()) {
    try {
      const managers = await prisma.user.findMany({
        where: {
          active: true,
          role: { in: ["SHIFT_MANAGER", "OWNER_ADMIN"] },
        },
      });
      const hit = managers.find((m) => m.pinHint === pin);
      if (hit) {
        return {
          id: hit.id,
          name: hit.name,
          role: hit.role as AppRole,
        };
      }
      const { verifySecret } = await import("./auth");
      for (const m of managers) {
        if (m.pinHash && (await verifySecret(pin, m.pinHash))) {
          return {
            id: m.id,
            name: m.name,
            role: m.role as AppRole,
          };
        }
      }
    } catch {
      // Fallback to store users
    }
  }

  const store = getStore();
  const match = store.users.find(
    (u) =>
      u.active &&
      u.pinPlain === pin &&
      (u.role === "SHIFT_MANAGER" || u.role === "OWNER_ADMIN")
  );
  return match
    ? { id: match.id, name: match.name, role: match.role }
    : null;
}
