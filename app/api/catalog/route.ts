import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getCatalogSnapshot,
  getStore,
  toggleCatalogAvailability,
} from "@/lib/store";
import { fetchCatalogFromNeon } from "@/lib/neon-repo";
import { getCurrentSessionUser } from "@/lib/auth";
import { requireStaffRole } from "@/lib/api-auth";
import { getStoreOperatingStatus } from "@/lib/business-date";

const Toggle86Schema = z.object({
  targetType: z.enum(["PRODUCT", "VARIANT", "MODIFIER", "BUSY_MODE"]),
  targetId: z.string(),
  isAvailable: z.boolean().optional(),
  busyModeExtraMins: z.number().min(0).max(60).optional(),
});

export async function GET() {
  const store = getStore();
  const session = await getCurrentSessionUser();

  let snapshot = null;
  try {
    snapshot = await fetchCatalogFromNeon();
  } catch {
    snapshot = null;
  }
  const memoryCatalog = getCatalogSnapshot();
  const activeCatalog =
    snapshot && snapshot.products.length > 0 ? snapshot : memoryCatalog;

  // Merge availability conservatively: if EITHER Neon OR in-memory BOM is out, mark Sold Out
  const memProdMap = new Map(memoryCatalog.products.map((p) => [p.id, p]));
  const mergedProducts = activeCatalog.products.map((p) => {
    const local = memProdMap.get(p.id);
    if (!local) return p;
    const variants = p.variants.map((v) => {
      const localVar = local.variants.find((lv) => lv.id === v.id);
      return localVar
        ? {
            ...v,
            isAvailable: v.isAvailable && localVar.isAvailable,
            price: localVar.price,
          }
        : v;
    });
    const allOut = variants.length > 0 && variants.every((v) => !v.isAvailable);
    return {
      ...p,
      isAvailable: p.isAvailable && local.isAvailable && !allOut,
      variants,
    };
  });

  // Always return fresh dynamic operating status in Asia/Manila
  const liveOperatingStatus = getStoreOperatingStatus(
    new Date(),
    activeCatalog.settings.businessDayCutoffHour ?? 5
  );

  // Never expose staff PINs or internal tab data to public callers
  return NextResponse.json({
    ...activeCatalog,
    operatingStatus: liveOperatingStatus,
    products: mergedProducts,
    ...(session
      ? {
          openTabs: store.openTabs.filter((t) => t.status === "OPEN"),
          customers: store.customers,
          bomRecipes: store.bomRecipes,
          ingredients: store.ingredients.map((i) => ({
            id: i.id,
            name: i.name,
            currentStock: i.currentStock,
            reorderThreshold: i.reorderThreshold,
            unit: i.unit,
            isAvailable: i.isAvailable,
          })),
        }
      : {}),
  });
}

export async function PATCH(req: NextRequest) {
  const guard = await requireStaffRole([
    "KDS_STAFF",
    "SHIFT_MANAGER",
    "OWNER_ADMIN",
  ]);
  if ("errorResponse" in guard) return guard.errorResponse;

  try {
    const body = await req.json();
    const parsed = Toggle86Schema.parse(body);
    const updated = await toggleCatalogAvailability({
      ...parsed,
      actorId: guard.user.id,
      actorName: guard.user.name,
      actorRole: guard.user.role,
    });
    return NextResponse.json({ ok: true, catalog: updated });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update 86 status",
      },
      { status: 400 }
    );
  }
}
