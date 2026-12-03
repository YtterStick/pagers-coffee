import { NextRequest, NextResponse } from "next/server";
import {
  canAccessRoute,
  getDefaultRouteForRole,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/rbac";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    const loginUrl = new URL("/staff/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const user = await verifySessionToken(token);
  if (!user) {
    const loginUrl = new URL("/staff/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    const res = NextResponse.redirect(loginUrl);
    res.cookies.delete(SESSION_COOKIE_NAME);
    return res;
  }

  if (!canAccessRoute(user.role, pathname)) {
    const target = getDefaultRouteForRole(user.role);
    const deniedUrl = new URL(target, request.url);
    deniedUrl.searchParams.set("denied", "1");
    return NextResponse.redirect(deniedUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/pos/:path*", "/kds/:path*", "/admin/:path*"],
};
