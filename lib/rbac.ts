// ============================================================================
// PAGER'S COFFEE HOUSE — EDGE-SAFE RBAC & ROUTE GUARD UTILITIES
// Safe for Next.js Middleware (Edge Runtime): uses `jose` only (no bcrypt/prisma/headers).
// ============================================================================

import { jwtVerify } from "jose";

export type AppRole =
  | "OWNER_ADMIN"
  | "SHIFT_MANAGER"
  | "CASHIER"
  | "KDS_STAFF";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: AppRole;
}

export const SESSION_COOKIE_NAME =
  process.env.SESSION_COOKIE_NAME || "pagers_session";

export function getJwtSecretKey(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "pagers-coffee-house-lagro-qc-midnight-literary-lounge-secret-2026";
  return new TextEncoder().encode(secret);
}

export async function verifySessionToken(
  token: string
): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey());
    if (!payload.sub || !payload.role) return null;
    const role = String(payload.role) as AppRole;
    if (
      role !== "OWNER_ADMIN" &&
      role !== "SHIFT_MANAGER" &&
      role !== "CASHIER" &&
      role !== "KDS_STAFF"
    ) {
      return null;
    }
    return {
      id: String(payload.sub),
      name: String(payload.name || ""),
      email: String(payload.email || ""),
      role,
    };
  } catch {
    return null;
  }
}

export function getDefaultRouteForRole(role: AppRole): string {
  switch (role) {
    case "OWNER_ADMIN":
      return "/admin/dashboard";
    case "SHIFT_MANAGER":
      return "/admin/shifts";
    case "CASHIER":
      return "/pos";
    case "KDS_STAFF":
      return "/kds/barista";
    default:
      return "/staff/login";
  }
}

export function canAccessRoute(role: AppRole, pathname: string): boolean {
  // Public routes
  if (
    pathname === "/" ||
    pathname.startsWith("/menu") ||
    pathname.startsWith("/cart") ||
    pathname.startsWith("/checkout") ||
    pathname.startsWith("/track") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/account") ||
    pathname.startsWith("/rewards") ||
    pathname.startsWith("/staff/login")
  ) {
    return true;
  }

  // POS workspace: CASHIER, SHIFT_MANAGER, OWNER_ADMIN
  if (pathname === "/pos" || pathname.startsWith("/pos/")) {
    return (
      role === "CASHIER" ||
      role === "SHIFT_MANAGER" ||
      role === "OWNER_ADMIN"
    );
  }

  // Dual KDS workspace: KDS_STAFF, SHIFT_MANAGER, OWNER_ADMIN
  if (pathname === "/kds" || pathname.startsWith("/kds/")) {
    return (
      role === "KDS_STAFF" ||
      role === "SHIFT_MANAGER" ||
      role === "OWNER_ADMIN"
    );
  }

  // Admin: Shift Manager & Owner Admin
  if (
    pathname === "/admin" ||
    pathname === "/admin/inventory" ||
    pathname.startsWith("/admin/inventory/") ||
    pathname === "/admin/shifts" ||
    pathname.startsWith("/admin/shifts/")
  ) {
    return role === "SHIFT_MANAGER" || role === "OWNER_ADMIN";
  }

  // All other /admin/* routes (dashboard, menu, promos, marketing, staff, audit-logs): OWNER_ADMIN only
  if (pathname.startsWith("/admin/")) {
    return role === "OWNER_ADMIN";
  }

  return true;
}

export const ROLE_PERMISSIONS: Record<AppRole, string[]> = {
  OWNER_ADMIN: [
    "pos:access",
    "kds:access",
    "orders:void",
    "orders:refund",
    "orders:discount",
    "menu:86",
    "menu:edit",
    "inventory:view",
    "inventory:adjust",
    "shifts:open_close",
    "shifts:x_reading",
    "shifts:z_reading",
    "shifts:petty_cash_approve",
    "marketing:manage",
    "analytics:view",
    "audit:view",
    "users:manage",
  ],
  SHIFT_MANAGER: [
    "pos:access",
    "kds:access",
    "orders:void",
    "orders:refund",
    "orders:discount",
    "menu:86",
    "inventory:view",
    "inventory:adjust",
    "shifts:open_close",
    "shifts:x_reading",
    "shifts:z_reading",
    "shifts:petty_cash_approve",
  ],
  CASHIER: [
    "pos:access",
    "orders:discount",
    "shifts:open_close",
  ],
  KDS_STAFF: [
    "kds:access",
    "menu:86",
  ],
};

export function hasPermission(role: AppRole, permission: string): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
