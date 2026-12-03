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
  action: z.literal("ADJUST_STOCK").optional(),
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

const CreateIngredientSchema = z.object({
  action: z.literal("CREATE_INGREDIENT"),
  name: z.string().min(2),
  sku: z.string().min(2),
  category: z.string().min(2),
  unit: z.enum(["ml", "g", "pcs"]),
  currentStock: z.number().min(0),
  reorderThreshold: z.number().min(0),
  unitCost: z.number().positive(),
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

    if (body?.action === "CREATE_INGREDIENT") {
      const parsed = CreateIngredientSchema.parse(body);
      const store = getStore();
      const skuUpper = parsed.sku.trim().toUpperCase();
      if (store.ingredients.some((i) => i.sku.toUpperCase() === skuUpper)) {
        return NextResponse.json(
          { error: `SKU "${skuUpper}" already exists.` },
          { status: 400 }
        );
      }

      const newId = `ing-${Date.now().toString(36)}`;
      const created = {
        id: newId,
        name: parsed.name.trim(),
        sku: skuUpper,
        category: parsed.category.trim(),
        unit: parsed.unit,
        currentStock: parsed.currentStock,
        reorderThreshold: parsed.reorderThreshold,
        unitCost: parsed.unitCost,
        isAvailable: parsed.currentStock > 0,
      };
      store.ingredients.push(created);

      if (isLiveDatabaseConfigured()) {
        try {
          await prisma.ingredient.create({
            data: {
              id: created.id,
              name: created.name,
              sku: created.sku,
              category: created.category,
              unit: created.unit,
              currentStock: created.currentStock,
              reorderThreshold: created.reorderThreshold,
              unitCost: created.unitCost,
              isAvailable: created.isAvailable,
            },
          });
          safeRevalidateMenuTag();
        } catch {
          // Non-fatal if running in memory/demo mode
        }
      }

      return NextResponse.json({ ok: true, ingredient: created });
    }

    const parsed = StockAdjustSchema.parse(body);
    const res = await recordStockAdjustment({
      ingredientId: parsed.ingredientId,
      type: parsed.type,
      quantity: parsed.quantity,
      unitCost: parsed.unitCost,
      reason: parsed.reason,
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
