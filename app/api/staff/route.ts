import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createStaffMember, getStore, toggleStaffActive } from "@/lib/store";
import { requireStaffRole } from "@/lib/api-auth";
import { hashSecret } from "@/lib/auth";
import { isLiveDatabaseConfigured, prisma } from "@/lib/db";

const CreateStaffSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  role: z.enum(["OWNER_ADMIN", "SHIFT_MANAGER", "CASHIER", "KDS_STAFF"]),
  pinPlain: z.string().regex(/^\d{4}$/, "PIN must be exactly 4 digits"),
  passwordPlain: z.string().min(6).default("pagers2026"),
});

const ToggleStaffSchema = z.object({
  userId: z.string(),
});

export async function GET() {
  const guard = await requireStaffRole(["OWNER_ADMIN"]);
  if ("errorResponse" in guard) return guard.errorResponse;

  const store = getStore();
  return NextResponse.json({
    staff: store.users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      pinHint: u.pinPlain,
      active: u.active,
    })),
  });
}

export async function POST(req: NextRequest) {
  const guard = await requireStaffRole(["OWNER_ADMIN"]);
  if ("errorResponse" in guard) return guard.errorResponse;

  try {
    const body = await req.json();
    const parsed = CreateStaffSchema.parse(body);
    const staff = createStaffMember({
      ...parsed,
      actorId: guard.user.id,
      actorName: guard.user.name,
    });

    if (isLiveDatabaseConfigured()) {
      try {
        const [passwordHash, pinHash] = await Promise.all([
          hashSecret(parsed.passwordPlain),
          hashSecret(parsed.pinPlain),
        ]);
        await prisma.user.upsert({
          where: { email: staff.email },
          update: {
            name: staff.name,
            role: staff.role,
            passwordHash,
            pinHash,
            pinHint: staff.pinPlain,
            active: true,
          },
          create: {
            id: staff.id,
            name: staff.name,
            email: staff.email,
            role: staff.role,
            passwordHash,
            pinHash,
            pinHint: staff.pinPlain,
            active: true,
          },
        });
      } catch {
        // Non-fatal if Neon sync fails
      }
    }

    return NextResponse.json({
      ok: true,
      staff: {
        id: staff.id,
        name: staff.name,
        email: staff.email,
        role: staff.role,
        pinHint: staff.pinPlain,
        active: staff.active,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create staff" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const guard = await requireStaffRole(["OWNER_ADMIN"]);
  if ("errorResponse" in guard) return guard.errorResponse;

  try {
    const body = await req.json();
    const parsed = ToggleStaffSchema.parse(body);
    const staff = toggleStaffActive({
      userId: parsed.userId,
      actorId: guard.user.id,
      actorName: guard.user.name,
    });

    if (isLiveDatabaseConfigured()) {
      try {
        await prisma.user.update({
          where: { email: staff.email },
          data: { active: staff.active },
        });
      } catch {
        // Ignore if not in DB
      }
    }

    return NextResponse.json({ ok: true, staff });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update staff" },
      { status: 400 }
    );
  }
}
