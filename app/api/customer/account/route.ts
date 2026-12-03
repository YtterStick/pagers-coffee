import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCustomerSession } from "@/lib/customer-auth";
import { getCustomerProfileWithExtras } from "@/lib/customer-repo";
import { isLiveDatabaseConfigured, prisma } from "@/lib/db";
import { getStore } from "@/lib/store";

const AccountPatchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPDATE_PROFILE"),
    name: z.string().min(2),
    phone: z.string().optional(),
  }),
  z.object({
    action: z.literal("SUBMIT_STUDENT_VERIFICATION"),
    schoolName: z.string().min(2),
    studentIdNo: z.string().min(3),
  }),
]);

export async function GET() {
  const session = await getCurrentCustomerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Customer sign-in required." },
      { status: 401 }
    );
  }

  const bundle = await getCustomerProfileWithExtras(session.id);
  if (!bundle) {
    return NextResponse.json(
      { error: "Customer account not found." },
      { status: 404 }
    );
  }
  return NextResponse.json(bundle);
}

export async function PATCH(req: NextRequest) {
  const session = await getCurrentCustomerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Customer sign-in required." },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const parsed = AccountPatchSchema.parse(body);

    if (isLiveDatabaseConfigured()) {
      const existing = await prisma.customer.findUnique({
        where: { id: session.id },
      });
      if (!existing) {
        return NextResponse.json(
          { error: "Customer account not found." },
          { status: 404 }
        );
      }

      if (parsed.action === "UPDATE_PROFILE") {
        await prisma.customer.update({
          where: { id: session.id },
          data: {
            name: parsed.name.trim(),
            phone: parsed.phone?.trim() || existing.phone,
          },
        });
      } else {
        if (existing.studentStatus === "STUDENT_VERIFIED") {
          return NextResponse.json(
            { error: "Your student ID is already verified." },
            { status: 400 }
          );
        }
        await prisma.customer.update({
          where: { id: session.id },
          data: {
            schoolName: parsed.schoolName.trim(),
            studentIdNo: parsed.studentIdNo.trim(),
            studentStatus: "PENDING",
          },
        });
      }
    } else {
      const store = getStore();
      const memCust = store.customers.find((c) => c.id === session.id);
      if (!memCust) {
        return NextResponse.json(
          { error: "Customer account not found." },
          { status: 404 }
        );
      }
      if (parsed.action === "UPDATE_PROFILE") {
        memCust.name = parsed.name.trim();
        if (parsed.phone?.trim()) memCust.phone = parsed.phone.trim();
      } else if (memCust.studentStatus !== "STUDENT_VERIFIED") {
        memCust.schoolName = parsed.schoolName.trim();
        memCust.studentIdNo = parsed.studentIdNo.trim();
        memCust.studentStatus = "PENDING";
      }
    }

    const updated = await getCustomerProfileWithExtras(session.id);
    return NextResponse.json({ ok: true, ...(updated || {}) });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update account",
      },
      { status: 400 }
    );
  }
}
