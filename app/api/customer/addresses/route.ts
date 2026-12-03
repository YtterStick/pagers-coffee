import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentCustomerSession } from "@/lib/customer-auth";
import { getCustomerProfileWithExtras } from "@/lib/customer-repo";
import { getDeliveryZoneById } from "@/lib/delivery";
import { isLiveDatabaseConfigured, prisma } from "@/lib/db";
import { getStore } from "@/lib/store";

const CreateAddressSchema = z.object({
  label: z.enum(["Home", "Work", "School / Dorm", "Other"]).default("Home"),
  zoneId: z.string().min(2),
  streetAddress: z.string().min(5),
  landmark: z.string().optional(),
  contactPhone: z.string().min(7),
  riderInstructions: z.string().optional(),
  isDefault: z.boolean().optional(),
});

const PatchAddressSchema = z.object({
  id: z.string().min(1),
  label: z.enum(["Home", "Work", "School / Dorm", "Other"]).optional(),
  zoneId: z.string().min(2).optional(),
  streetAddress: z.string().min(5).optional(),
  landmark: z.string().optional(),
  contactPhone: z.string().min(7).optional(),
  riderInstructions: z.string().optional(),
  isDefault: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const session = await getCurrentCustomerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Customer sign-in required." },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const parsed = CreateAddressSchema.parse(body);
    const zone = getDeliveryZoneById(parsed.zoneId);

    if (isLiveDatabaseConfigured()) {
      if (parsed.isDefault) {
        await prisma.savedAddress.updateMany({
          where: { customerId: session.id },
          data: { isDefault: false },
        });
      }
      const existingCount = await prisma.savedAddress.count({
        where: { customerId: session.id },
      });
      const created = await prisma.savedAddress.create({
        data: {
          customerId: session.id,
          label: parsed.label,
          zoneId: zone.id,
          barangayZone: zone.name,
          streetAddress: parsed.streetAddress.trim(),
          landmark: parsed.landmark?.trim() || null,
          contactPhone: parsed.contactPhone.trim(),
          riderInstructions: parsed.riderInstructions?.trim() || null,
          isDefault: parsed.isDefault ?? existingCount === 0,
        },
      });
      const bundle = await getCustomerProfileWithExtras(session.id);
      return NextResponse.json({
        ok: true,
        address: created,
        savedAddresses: bundle?.savedAddresses ?? [],
      });
    }

    const store = getStore();
    const cust = store.customers.find((c) => c.id === session.id);
    if (!cust) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    const newAddr = {
      id: `addr-${Date.now()}`,
      label: parsed.label,
      zoneId: zone.id,
      barangayZone: zone.name,
      streetAddress: parsed.streetAddress.trim(),
      landmark: parsed.landmark?.trim(),
      contactPhone: parsed.contactPhone.trim(),
      riderInstructions: parsed.riderInstructions?.trim(),
    };
    cust.savedAddresses = [newAddr, ...(cust.savedAddresses || [])];
    return NextResponse.json({
      ok: true,
      address: newAddr,
      savedAddresses: cust.savedAddresses,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save delivery address",
      },
      { status: 400 }
    );
  }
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
    const parsed = PatchAddressSchema.parse(body);

    if (isLiveDatabaseConfigured()) {
      const owned = await prisma.savedAddress.findFirst({
        where: { id: parsed.id, customerId: session.id },
      });
      if (!owned) {
        return NextResponse.json({ error: "Address not found." }, { status: 404 });
      }
      if (parsed.isDefault) {
        await prisma.savedAddress.updateMany({
          where: { customerId: session.id },
          data: { isDefault: false },
        });
      }
      const nextZone = parsed.zoneId
        ? getDeliveryZoneById(parsed.zoneId)
        : undefined;
      const updated = await prisma.savedAddress.update({
        where: { id: parsed.id },
        data: {
          ...(parsed.label ? { label: parsed.label } : {}),
          ...(nextZone
            ? { zoneId: nextZone.id, barangayZone: nextZone.name }
            : {}),
          ...(parsed.streetAddress
            ? { streetAddress: parsed.streetAddress.trim() }
            : {}),
          ...(parsed.landmark !== undefined
            ? { landmark: parsed.landmark.trim() || null }
            : {}),
          ...(parsed.contactPhone
            ? { contactPhone: parsed.contactPhone.trim() }
            : {}),
          ...(parsed.riderInstructions !== undefined
            ? { riderInstructions: parsed.riderInstructions.trim() || null }
            : {}),
          ...(parsed.isDefault !== undefined
            ? { isDefault: parsed.isDefault }
            : {}),
        },
      });
      const bundle = await getCustomerProfileWithExtras(session.id);
      return NextResponse.json({
        ok: true,
        address: updated,
        savedAddresses: bundle?.savedAddresses ?? [],
      });
    }

    const store = getStore();
    const cust = store.customers.find((c) => c.id === session.id);
    if (!cust) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    cust.savedAddresses = (cust.savedAddresses || []).map((a) => {
      if (a.id !== parsed.id) return a;
      const zone = getDeliveryZoneById(parsed.zoneId ?? a.zoneId);
      return {
        ...a,
        ...(parsed.label ? { label: parsed.label } : {}),
        zoneId: zone.id,
        barangayZone: parsed.zoneId ? zone.name : a.barangayZone,
        ...(parsed.streetAddress
          ? { streetAddress: parsed.streetAddress.trim() }
          : {}),
        ...(parsed.landmark !== undefined ? { landmark: parsed.landmark } : {}),
        ...(parsed.contactPhone
          ? { contactPhone: parsed.contactPhone.trim() }
          : {}),
        ...(parsed.riderInstructions !== undefined
          ? { riderInstructions: parsed.riderInstructions }
          : {}),
      };
    });
    return NextResponse.json({
      ok: true,
      savedAddresses: cust.savedAddresses,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update address",
      },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getCurrentCustomerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Customer sign-in required." },
      { status: 401 }
    );
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing address id." }, { status: 400 });
  }

  if (isLiveDatabaseConfigured()) {
    await prisma.savedAddress.deleteMany({
      where: { id, customerId: session.id },
    });
    const bundle = await getCustomerProfileWithExtras(session.id);
    return NextResponse.json({
      ok: true,
      savedAddresses: bundle?.savedAddresses ?? [],
    });
  }

  const store = getStore();
  const cust = store.customers.find((c) => c.id === session.id);
  if (cust) {
    cust.savedAddresses = (cust.savedAddresses || []).filter(
      (a) => a.id !== id
    );
  }
  return NextResponse.json({
    ok: true,
    savedAddresses: cust?.savedAddresses ?? [],
  });
}
