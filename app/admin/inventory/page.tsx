"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Package,
  AlertTriangle,
  PlusCircle,
  ArrowDownCircle,
  GitBranch,
  History,
  CheckCircle2,
  FlaskConical,
} from "lucide-react";
import { formatPhp } from "@/lib/ph-tax";
import type { BomRecipeRule } from "@/lib/bom";
import type { StockTransactionRecord } from "@/lib/store";
import type { SeedIngredient } from "@/prisma/seed-data";

export default function InventoryBomPage() {
  const [ingredients, setIngredients] = useState<SeedIngredient[]>([]);
  const [bomRecipes, setBomRecipes] = useState<BomRecipeRule[]>([]);
  const [transactions, setTransactions] = useState<StockTransactionRecord[]>(
    []
  );
  const [isLoading, setIsLoading] = useState(true);

  // Stock Log Form State
  const [selectedIngId, setSelectedIngId] = useState("ing-milk-soy");
  const [txType, setTxType] = useState<
    "RESTOCK" | "WASTE" | "SPOILAGE" | "DIAL_IN" | "STAFF_MEAL" | "ADJUSTMENT"
  >("RESTOCK");
  const [qtyInput, setQtyInput] = useState("2000");
  const [unitCostInput, setUnitCostInput] = useState("");
  const [reasonInput, setReasonInput] = useState("");
  const [formMsg, setFormMsg] = useState<string | null>(null);

  const loadInventory = useCallback(async () => {
    try {
      const res = await fetch("/api/inventory");
      if (!res.ok) return;
      const data = await res.json();
      setIngredients(data.ingredients || []);
      setBomRecipes(data.bomRecipes || []);
      setTransactions(data.stockTransactions || []);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const handleRecordStockTx = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    const qty = parseFloat(qtyInput);
    if (isNaN(qty) || qty <= 0) return;

    const res = await fetch("/api/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ingredientId: selectedIngId,
        type: txType,
        quantity: qty,
        unitCost: unitCostInput ? parseFloat(unitCostInput) : undefined,
        reason: reasonInput.trim(),
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setFormMsg(
        `✓ Recorded ${txType} for ${data.ingredient.name} (New Balance: ${data.ingredient.currentStock}${data.ingredient.unit})`
      );
      setReasonInput("");
      loadInventory();
    } else {
      setFormMsg(`Error: ${data.error}`);
    }
  };

  const lowStockList = ingredients.filter(
    (i) => i.currentStock <= i.reorderThreshold
  );

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Page Title & Low Stock Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-sans font-extrabold text-2xl sm:text-3xl">
            Ingredient-Level Inventory & BOM Recipes
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Atomic order completion deduction (`Decimal(12,3)`), Milk Swap{" "}
            <code>replacesIngredientId</code> overrides, and mandatory waste
            logging.
          </p>
        </div>

        {lowStockList.length > 0 && (
          <div className="px-4 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-amber-600 dark:text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.12)] text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#F59E0B]" />
            <span>
              {lowStockList.length} Ingredient(s) at or below Reorder Threshold:{" "}
              {lowStockList.map((i) => i.name).join(", ")}
            </span>
          </div>
        )}
      </div>

      {/* Top Grid: Left 8 Cols = Raw Ingredients Table, Right 4 Cols = Restock / Waste / Dial-In Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2 font-sans font-extrabold text-base">
              <Package className="w-5 h-5 text-[#2563EB] dark:text-[#F5B800]" />
              <span>Raw Ingredients Stock (`ml`, `g`, `pcs`)</span>
            </div>
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {ingredients.length} Tracked SKUs
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#080C18] text-[#64748B] dark:text-[#94A3B8] uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Ingredient / SKU</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Current Stock</th>
                  <th className="px-4 py-3 text-right">Reorder At</th>
                  <th className="px-4 py-3 text-right">Unit Cost (₱)</th>
                  <th className="px-4 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-parchment-border dark:divide-charcoal-border">
                {isLoading
                  ? Array.from({ length: 6 }).map((_, i) => (
                      <tr key={i}>
                        <td colSpan={6} className="p-4">
                          <div className="h-6 bg-slate-50 dark:bg-[#080C18] rounded animate-pulse" />
                        </td>
                      </tr>
                    ))
                  : ingredients.map((ing) => {
                      const isLow = ing.currentStock <= ing.reorderThreshold;
                      return (
                        <tr
                          key={ing.id}
                          className="hover:bg-slate-50/40 dark:hover:bg-charcoal/40"
                        >
                          <td className="px-4 py-3">
                            <div className="font-bold">{ing.name}</div>
                            <div className="text-[10px] font-mono text-[#64748B] dark:text-[#F4F6FA]/50">
                              {ing.sku}
                            </div>
                          </td>
                          <td className="px-4 py-3">{ing.category}</td>
                          <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                            {ing.currentStock.toLocaleString()} {ing.unit}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                            {ing.reorderThreshold.toLocaleString()} {ing.unit}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            ₱{ing.unitCost.toFixed(2)}/{ing.unit}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {ing.currentStock <= 0 ? (
                              <span className="px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/35 text-[#F43F5E] font-mono font-bold text-[10px]">
                                SOLD OUT
                              </span>
                            ) : isLow ? (
                              <span className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/35 text-amber-600 dark:text-amber-300 font-mono font-bold text-[10px]">
                                LOW STOCK
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[#10B981] font-mono font-bold text-[10px]">
                                HEALTHY
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right 4 Cols: Supplier Restock & Waste/Dial-In Log Form */}
        <div className="lg:col-span-4 space-y-5">
          <form
            onSubmit={handleRecordStockTx}
            className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-4 text-xs shadow-sm"
          >
            <div className="flex items-center gap-2 font-sans font-extrabold text-base">
              <PlusCircle className="w-5 h-5 text-[#2563EB] dark:text-[#F5B800]" />
              <span>Log Restock, Waste or Grinder Dial-In</span>
            </div>

            {formMsg && (
              <div className="p-3 rounded-xl bg-matcha/15 border border-matcha text-matcha dark:text-green-400 font-bold">
                {formMsg}
              </div>
            )}

            <div>
              <label className="block font-bold mb-1">Select Ingredient</label>
              <select
                value={selectedIngId}
                onChange={(e) => setSelectedIngId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-semibold"
              >
                {ingredients.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({i.currentStock} {i.unit})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold mb-1">Transaction Type</label>
              <div className="grid grid-cols-3 gap-1.5 font-bold">
                {(
                  [
                    "RESTOCK",
                    "WASTE",
                    "SPOILAGE",
                    "DIAL_IN",
                    "STAFF_MEAL",
                    "ADJUSTMENT",
                  ] as const
                ).map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setTxType(t)}
                    className={`py-2 rounded-lg border text-[10px] ${
                      txType === t
                        ? "bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal border-[#2563EB]"
                        : "bg-slate-50 dark:bg-[#080C18] border-slate-200 dark:border-white/10"
                    }`}
                  >
                    {t.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold mb-1">
                  Quantity (
                  {ingredients.find((i) => i.id === selectedIngId)?.unit})
                </label>
                <input
                  type="number"
                  step="0.001"
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono font-bold"
                  required
                />
              </div>
              <div>
                <label className="block font-bold mb-1">
                  Unit Cost ₱ (Optional)
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="For COGS update"
                  value={unitCostInput}
                  onChange={(e) => setUnitCostInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold mb-1">
                Mandatory Reason / Supplier Reference
              </label>
              <input
                type="text"
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder="e.g. Morning 9 AM espresso calibration / Supplier Invoice #882"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal font-bold shadow-md"
            >
              Commit Stock Transaction & Audit Log
            </button>
          </form>

          {/* Milk Swap Override Architecture Card */}
          <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 font-sans font-extrabold text-sm text-[#2563EB] dark:text-[#F5B800]">
              <GitBranch className="w-4 h-4" />
              <span>Milk Swap BOM Override (`replacesIngredientId`)</span>
            </div>
            <p className="text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              When a customer orders an{" "}
              <strong>Iced L Signature Spanish Latte</strong> and selects{" "}
              <strong>Barista Soy Milk (+₱35)</strong> or{" "}
              <strong>Non-Fat Skim Milk (+₱20)</strong>, the BOM engine detects{" "}
              <code>replacesIngredientId = &quot;ing-milk-full&quot;</code>:
            </p>
            <div className="space-y-1.5 pt-1">
              {bomRecipes
                .filter((r) => Boolean(r.replacesIngredientId))
                .map((rule) => (
                  <div
                    key={rule.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono text-[11px]"
                  >
                    <div>
                      Modifier: <strong>{rule.modifierId}</strong>
                    </div>
                    <div className="text-matcha dark:text-green-400">
                      ✓ Deducts: {rule.ingredientName} (matches base ml)
                    </div>
                    <div className="text-amber-warm">
                      ✗ Skips Base: Full-Cream Barista Milk (
                      {rule.replacesIngredientId})
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom: Stock Transaction Ledger (Grouped by businessDate) */}
      <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 font-sans font-extrabold text-base">
            <History className="w-5 h-5 text-[#2563EB] dark:text-[#F5B800]" />
            <span>Recent Stock Transactions & BOM Auto-Deductions</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-[#080C18] text-[#64748B] dark:text-[#94A3B8] uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Business Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Ingredient</th>
                <th className="px-4 py-3 text-right">Qty Delta</th>
                <th className="px-4 py-3 text-right">Balance After</th>
                <th className="px-4 py-3">Reason / Order Ticket</th>
                <th className="px-4 py-3">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-parchment-border dark:divide-charcoal-border">
              {transactions.slice(0, 15).map((tx) => (
                <tr key={tx.id}>
                  <td className="px-4 py-2.5 font-mono">{tx.businessDate}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        tx.type === "RESTOCK"
                          ? "bg-matcha/15 text-matcha dark:text-green-400"
                          : tx.type === "SALE_DEDUCTION"
                          ? "bg-[#2563EB]/15 text-[#2563EB] dark:text-[#F5B800]"
                          : "bg-red-500/15 text-red-500"
                      }`}
                    >
                      {tx.type}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-semibold">
                    {tx.ingredientName}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums ${
                      tx.quantityDelta > 0
                        ? "text-matcha dark:text-green-400"
                        : "text-amber-warm"
                    }`}
                  >
                    {tx.quantityDelta > 0
                      ? `+${tx.quantityDelta}`
                      : tx.quantityDelta}{" "}
                    {tx.unit}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {tx.balanceAfter} {tx.unit}
                  </td>
                  <td className="px-4 py-2.5">{tx.reason}</td>
                  <td className="px-4 py-2.5 text-[#64748B] dark:text-[#94A3B8]">
                    {tx.actorName}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
