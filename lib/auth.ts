// ============================================================================
// PAGER'S COFFEE HOUSE — ZERO-COST SESSION AUTH & RBAC (jose + bcryptjs)
// Supports:
// 1. Email/Password login for OWNER_ADMIN & SHIFT_MANAGER
// 2. Fast 4-digit PIN terminal switch for CASHIER & KDS_STAFF
// 3. Manager PIN Override verification for Cashier Void/Refund/Petty Cash
// ============================================================================

import { SignJWT } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import {
  type AppRole,
  type SessionUser,
  SESSION_COOKIE_NAME,
  getJwtSecretKey,
  verifySessionToken,
  canAccessRoute,
  getDefaultRouteForRole,
  ROLE_PERMISSIONS,
  hasPermission,
} from "./rbac";

export {
  type AppRole,
  type SessionUser,
  SESSION_COOKIE_NAME,
  verifySessionToken,
  canAccessRoute,
  getDefaultRouteForRole,
  ROLE_PERMISSIONS,
  hasPermission,
};

export async function hashSecret(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifySecret(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("18h") // Matches Pager's 18-hour operating day (9 AM - 3 AM)
    .sign(getJwtSecretKey());
}

export async function getCurrentSessionUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    return verifySessionToken(token);
  } catch {
    return null;
  }
}

export function getSessionCookieConfig(token: string) {
  return {
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    path: "/",
    sameSite: "lax" as const,
    maxAge: 18 * 60 * 60,
  };
}

export function getClearSessionCookieConfig() {
  return {
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    path: "/",
    sameSite: "lax" as const,
    maxAge: 0,
  };
}
