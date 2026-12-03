// ============================================================================
// PAGER'S COFFEE HOUSE — BILL OF MATERIALS (BOM) & MILK SWAP OVERRIDE ENGINE
// Supports base variant recipes + modifier recipe overrides via `replacesIngredientId`.
// Example: Base "L Iced Spanish Latte" uses 220ml Full-Cream Milk.
// When the customer selects "Soy Milk" (replacesIngredientId = Full-Cream Milk),
// Full-Cream Milk is skipped and 220ml Soy Milk is deducted instead.
// ============================================================================

export interface BomRecipeRule {
  id: string;
  variantId?: string | null;
  modifierId?: string | null;
  ingredientId: string;
  ingredientName: string;
  unit: "ml" | "g" | "pcs";
  quantity: number; // Base quantity per 1 item unit
  unitCost: number; // PHP cost per base unit
  replacesIngredientId?: string | null;
}

export interface BomOrderItemInput {
  variantId: string;
  quantity: number;
  selectedModifierIds: string[];
}

export interface IngredientDeductionSummary {
  ingredientId: string;
  ingredientName: string;
  unit: "ml" | "g" | "pcs";
  totalQuantity: number;
  estimatedCostPhp: number;
  replacedIngredientIds: string[];
}

export interface OrderBomCalculationResult {
  deductions: IngredientDeductionSummary[];
  totalEstimatedCogsPhp: number;
}

/**
 * Calculates exact ingredient deductions and COGS for an entire order,
 * applying `replacesIngredientId` milk-swap overrides per line item.
 */
export function calculateOrderBomDeductions(
  orderItems: BomOrderItemInput[],
  allRecipeRules: BomRecipeRule[]
): OrderBomCalculationResult {
  const aggregated = new Map<string, IngredientDeductionSummary>();

  for (const item of orderItems) {
    const baseVariantRules = allRecipeRules.filter(
      (r) => r.variantId === item.variantId
    );
    const modifierRules = allRecipeRules.filter(
      (r) =>
        r.modifierId != null && item.selectedModifierIds.includes(r.modifierId)
    );

    // Identify all base ingredient IDs replaced by selected modifiers (e.g. Soy Milk replaces Full-Cream Milk)
    const replacedSet = new Set<string>();
    for (const modRule of modifierRules) {
      if (modRule.replacesIngredientId) {
        replacedSet.add(modRule.replacesIngredientId);
      }
    }

    // 1. Add non-replaced base variant recipe rules
    for (const baseRule of baseVariantRules) {
      if (replacedSet.has(baseRule.ingredientId)) {
        continue; // Skip Full-Cream Milk when Soy or Non-Fat Milk swap is active!
      }
      addDeduction(aggregated, baseRule, item.quantity, []);
    }

    // 2. Add modifier recipe rules (including the replacement milk or extra syrups/toppings)
    for (const modRule of modifierRules) {
      // If a milk-swap modifier replaces a base milk ingredient, match the base variant's milk volume
      // if the base variant had a specific volume, or use the modifier rule's quantity.
      let effectiveSingleQty = modRule.quantity;
      if (modRule.replacesIngredientId) {
        const replacedBase = baseVariantRules.find(
          (b) => b.ingredientId === modRule.replacesIngredientId
        );
        if (replacedBase && replacedBase.quantity > 0) {
          effectiveSingleQty = replacedBase.quantity;
        }
      }

      addDeduction(
        aggregated,
        { ...modRule, quantity: effectiveSingleQty },
        item.quantity,
        modRule.replacesIngredientId ? [modRule.replacesIngredientId] : []
      );
    }
  }

  const deductions = Array.from(aggregated.values()).map((d) => ({
    ...d,
    totalQuantity: Math.round(d.totalQuantity * 1000) / 1000,
    estimatedCostPhp: Math.round(d.estimatedCostPhp * 100) / 100,
  }));

  const totalEstimatedCogsPhp =
    Math.round(
      deductions.reduce((sum, d) => sum + d.estimatedCostPhp, 0) * 100
    ) / 100;

  return {
    deductions,
    totalEstimatedCogsPhp,
  };
}

function addDeduction(
  map: Map<string, IngredientDeductionSummary>,
  rule: BomRecipeRule,
  multiplier: number,
  replacedIds: string[]
) {
  const qtyToAdd = rule.quantity * multiplier;
  const costToAdd = qtyToAdd * rule.unitCost;

  const existing = map.get(rule.ingredientId);
  if (existing) {
    existing.totalQuantity += qtyToAdd;
    existing.estimatedCostPhp += costToAdd;
    for (const rId of replacedIds) {
      if (!existing.replacedIngredientIds.includes(rId)) {
        existing.replacedIngredientIds.push(rId);
      }
    }
  } else {
    map.set(rule.ingredientId, {
      ingredientId: rule.ingredientId,
      ingredientName: rule.ingredientName,
      unit: rule.unit,
      totalQuantity: qtyToAdd,
      estimatedCostPhp: costToAdd,
      replacedIngredientIds: [...replacedIds],
    });
  }
}
