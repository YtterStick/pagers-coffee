import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getStore,
  recordStockAdjustment,
  safeRevalidateMenuTag,
} from "@/lib/store";
import { requireStaffRole } from "@/lib/api-auth";
import { isLiveDatabaseConfigured, prisma } from "@/lib/db";

const StockAdjustSchema = z.object({
  ingredientId: z.string(),
  type: z.enum([
    "RESTOCK",
    "WASTE",
    "SPOILAGE",
    "DIAL_IN",
    "STAFF_MEAL",
    "ADJUSTMENT",
  ]),
  quantity: z.number().positive(),
  unitCost: z.number().positive().optional(),
  reason: z.string().min(3),
});

export async function GET() {
  const guard = await requireStaffRole(["SHIFT_MANAGER", "OWNER_ADMIN"]);
  if ("errorResponse" in guard) return guard.errorResponse;

  const store = getStore();
  return NextResponse.json({
    ingredients: store.ingredients,
    bomRecipes: store.bomRecipes,
    stockTransactions: store.stockTransactions,
    products: store.products,
    modifierGroups: store.modifierGroups,
  });
}

export async function POST(req: NextRequest) {
  const guard = await requireStaffRole(["SHIFT_MANAGER", "OWNER_ADMIN"]);
  if ("errorResponse" in guard) return guard.errorResponse;

  try {
    const body = await req.json();
    const parsed = StockAdjustSchema.parse(body);
    const res = await recordStockAdjustment({
      ...parsed,
      actorId: guard.user.id,
      actorName: guard.user.name,
      actorRole: guard.user.role,
      approvedByManagerId: guard.user.id,
      approvedByManagerName: guard.user.name,
    });

    if (isLiveDatabaseConfigured()) {
      try {
        await prisma.ingredient.update({
          where: { id: res.ingredient.id },
          data: {
            currentStock: res.ingredient.currentStock,
            isAvailable: res.ingredient.currentStock > 0,
            unitCost: res.ingredient.unitCost,
          },
        });
        safeRevalidateMenuTag();
      } catch {
        // Ignore if ingredient only exists in seed memory
      }
    }

    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to record stock log",
      },
      { status: 400 }
    );
  }
}
