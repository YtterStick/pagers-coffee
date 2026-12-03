import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getStore,
  recordStockAdjustment,
  safeRevalidateMenuTag,
} from "@/lib/store";
import { requireStaffRole } from "@/lib/api-auth";
import { isLiveDatabaseConfigured, prisma } from "@/lib/db";
import { getBusinessDateObject } from "@/lib/business-date";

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

  if (isLiveDatabaseConfigured()) {
    try {
      const [dbIngredients, dbRecipes, dbTx] = await Promise.all([
        prisma.ingredient.findMany({ orderBy: { name: "asc" } }),
        prisma.recipeItem.findMany({ include: { ingredient: true } }),
        prisma.stockTransaction.findMany({
          orderBy: { createdAt: "desc" },
          take: 200,
          include: {
            ingredient: { select: { name: true, unit: true } },
            actor: { select: { name: true } },
          },
        }),
      ]);

      return NextResponse.json({
        ingredients: dbIngredients.map((i) => ({
          id: i.id,
          name: i.name,
          sku: i.sku,
          category: i.category,
          unit: i.unit as "ml" | "g" | "pcs",
          currentStock: Number(i.currentStock),
          reorderThreshold: Number(i.reorderThreshold),
          unitCost: Number(i.unitCost),
          isAvailable: i.isAvailable,
        })),
        bomRecipes: dbRecipes.map((r) => ({
          id: r.id,
          variantId: r.variantId,
          modifierId: r.modifierId,
          ingredientId: r.ingredientId,
          ingredientName: r.ingredient.name,
          unit: r.ingredient.unit as "ml" | "g" | "pcs",
          quantity: Number(r.quantity),
          unitCost: Number(r.ingredient.unitCost),
          replacesIngredientId: r.replacesIngredientId,
        })),
        stockTransactions: dbTx.map((t) => ({
          id: t.id,
          ingredientId: t.ingredientId,
          ingredientName: t.ingredient.name,
          unit: t.ingredient.unit as "ml" | "g" | "pcs",
          type: t.type,
          quantityDelta: Number(t.quantityDelta),
          balanceAfter: Number(t.balanceAfter),
          unitCost: Number(t.unitCost ?? 0),
          reason: t.reason,
          actorName: t.actor?.name || "System / POS",
          businessDate: t.businessDate.toISOString().slice(0, 10),
          createdAt: t.createdAt.toISOString(),
        })),
        products: store.products,
        modifierGroups: store.modifierGroups,
      });
    } catch {
      // Fall back to in-memory store if DB query fails
    }
  }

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
        await prisma.stockTransaction.create({
          data: {
            ingredientId: res.ingredient.id,
            type: parsed.type,
            quantityDelta: res.transaction.quantityDelta,
            balanceAfter: res.ingredient.currentStock,
            unitCost: res.ingredient.unitCost,
            reason: parsed.reason.trim(),
            actorId: guard.user.id,
            businessDate: getBusinessDateObject(new Date(), 5),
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
