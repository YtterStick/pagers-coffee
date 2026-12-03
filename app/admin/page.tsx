import { redirect } from "next/navigation";
import { getCurrentSessionUser } from "@/lib/auth";
import { getDefaultRouteForRole } from "@/lib/rbac";

export default async function AdminRootRedirectPage() {
  const user = await getCurrentSessionUser();
  if (!user) {
    redirect("/staff/login?next=/admin");
  }
  redirect(getDefaultRouteForRole(user.role));
}
