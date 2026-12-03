// ============================================================================
// PAGER'S COFFEE HOUSE — CUSTOMER SESSION AUTH (Strict Isolation from Staff RBAC)
// Uses distinct cookie `pagers_customer_session` and `role: "CUSTOMER"` claim.
// Staff RBAC (`lib/rbac.ts`) strictly rejects `"CUSTOMER"` tokens.
// ============================================================================

import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getJwtSecretKey } from "./rbac";

export const CUSTOMER_COOKIE_NAME =
  process.env.CUSTOMER_COOKIE_NAME || "pagers_customer_session";

export interface CustomerSessionPayload {
  id: string;
  email: string;
  name: string;
  role: "CUSTOMER";
}

export async function createCustomerSessionToken(
  customer: CustomerSessionPayload
): Promise<string> {
  return new SignJWT({
    sub: customer.id,
    email: customer.email,
    name: customer.name,
    role: "CUSTOMER",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getJwtSecretKey());
}

export async function verifyCustomerSessionToken(
  token: string
): Promise<CustomerSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey());
    if (!payload.sub || payload.role !== "CUSTOMER") return null;
    return {
      id: String(payload.sub),
      email: String(payload.email || ""),
      name: String(payload.name || ""),
      role: "CUSTOMER",
    };
  } catch {
    return null;
  }
}

export async function getCurrentCustomerSession(): Promise<CustomerSessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(CUSTOMER_COOKIE_NAME)?.value;
    if (!token) return null;
    return verifyCustomerSessionToken(token);
  } catch {
    return null;
  }
}

export function getCustomerCookieConfig(token: string) {
  return {
    name: CUSTOMER_COOKIE_NAME,
    value: token,
    httpOnly: true,
    path: "/",
    sameSite: "lax" as const,
    maxAge: 30 * 24 * 60 * 60,
  };
}

export function getClearCustomerCookieConfig() {
  return {
    name: CUSTOMER_COOKIE_NAME,
    value: "",
    httpOnly: true,
    path: "/",
    sameSite: "lax" as const,
    maxAge: 0,
  };
}
