import { NextResponse } from "next/server";
import { getAnalyticsDashboard, getStore } from "@/lib/store";
import { requireStaffRole } from "@/lib/api-auth";

export async function GET() {
  const guard = await requireStaffRole(["OWNER_ADMIN"]);
  if ("errorResponse" in guard) return guard.errorResponse;

  const store = getStore();
  const dashboard = getAnalyticsDashboard();
  return NextResponse.json({
    ...dashboard,
    auditLogs: store.auditLogs,
    users: store.users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      active: u.active,
    })),
  });
}
