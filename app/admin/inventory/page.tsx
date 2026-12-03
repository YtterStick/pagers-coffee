"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Package,
  AlertTriangle,
  Plus,
  Search,
  X,
  ArrowRight,
  GitBranch,
  History,
  CheckCircle2,
  SlidersHorizontal,
  Coffee,
  Trash2,
  Coins,
  ArrowUpRight,
  ArrowDownRight,
  Check,
} from "lucide-react";
import { formatPhp } from "@/lib/ph-tax";
import { getBusinessDateString } from "@/lib/business-date";
import type { BomRecipeRule } from "@/lib/bom";
import type { StockTransactionRecord } from "@/lib/store";
import type { SeedIngredient } from "@/prisma/seed-data";

type StockTxType =
  | "RESTOCK"
  | "WASTE"
  | "SPOILAGE"
  | "DIAL_IN"
  | "STAFF_MEAL"
  | "ADJUSTMENT";

type ActiveTab = "STOCK" | "BOM";
type LedgerFilter = "ALL" | "MANUAL" | "POS";

const CATEGORIES = [
  "All",
  "Coffee",
  "Dairy & Alt Milk",
  "Tea & Cocoa",
  "Syrups & Toppings",
  "Kitchen",
  "Bakery",
  "Packaging",
] as const;

const TX_TYPES: Array<{
  id: StockTxType;
  label: string;
  submitLabel: string;
  isDeduction: boolean;
}> = [
  {
    id: "RESTOCK",
    label: "RESTOCK",
    submitLabel: "Record Restock",
    isDeduction: false,
  },
  {
    id: "WASTE",
    label: "WASTE",
    submitLabel: "Log Waste",
    isDeduction: true,
  },
  {
    id: "SPOILAGE",
    label: "SPOILAGE",
    submitLabel: "Log Spoilage",
    isDeduction: true,
  },
  {
    id: "DIAL_IN",
    label: "DIAL IN",
    submitLabel: "Log Dial-In",
    isDeduction: true,
  },
  {
    id: "STAFF_MEAL",
    label: "STAFF MEAL",
    submitLabel: "Log Staff Meal",
    isDeduction: true,
  },
  {
    id: "ADJUSTMENT",
    label: "ADJUSTMENT",
    submitLabel: "Record Adjustment",
    isDeduction: false,
  },
];

function getQuickUnitChips(unit: "ml" | "g" | "pcs"): Array<{
  label: string;
  amount: number;
}> {
  if (unit === "g") {
    return [
      { label: "+100g", amount: 100 },
      { label: "+500g", amount: 500 },
      { label: "+1kg", amount: 1000 },
    ];
  }
  if (unit === "ml") {
    return [
      { label: "+500ml", amount: 500 },
      { label: "+1L", amount: 1000 },
      { label: "+2L", amount: 2000 },
    ];
  }
  return [
    { label: "+5 pcs", amount: 5 },
    { label: "+10 pcs", amount: 10 },
    { label: "+25 pcs", amount: 25 },
  ];
}

function formatTxTypeBadge(type: StockTransactionRecord["type"]): string {
  switch (type) {
    case "SALE_DEDUCTION":
      return "POS AUTO-DEDUCT";
    case "DIAL_IN":
      return "DIAL IN";
    case "STAFF_MEAL":
      return "STAFF MEAL";
    default:
      return type;
  }
}

export default function InventoryStockControlPage() {
  const [ingredients, setIngredients] = useState<SeedIngredient[]>([]);
  const [bomRecipes, setBomRecipes] = useState<BomRecipeRule[]>([]);
  const [transactions, setTransactions] = useState<StockTransactionRecord[]>(
    []
  );
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>("STOCK");

  // Table Filters & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [ingredientsPage, setIngredientsPage] = useState(1);

  // Ledger Filter & Pagination
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>("ALL");
  const [ledgerPage, setLedgerPage] = useState(1);

  const ITEMS_PER_PAGE = 10;

  // Slide-Over Stock Movement Drawer State
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedIngId, setSelectedIngId] = useState("");
  const [txType, setTxType] = useState<StockTxType>("RESTOCK");
  const [qtyInput, setQtyInput] = useState("1000");
  const [unitCostInput, setUnitCostInput] = useState("");
  const [reasonInput, setReasonInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  // Add Ingredient Modal State
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSku, setNewSku] = useState("");
  const [newCategory, setNewCategory] = useState("Coffee");
  const [newUnit, setNewUnit] = useState<"ml" | "g" | "pcs">("g");
  const [newStock, setNewStock] = useState("1000");
  const [newReorder, setNewReorder] = useState("300");
  const [newCost, setNewCost] = useState("1.00");
  const [addingIngredient, setAddingIngredient] = useState(false);

  const loadInventory = useCallback(async () => {
    try {
      const res = await fetch("/api/inventory", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const loadedIngredients: SeedIngredient[] = data.ingredients || [];
      setIngredients(loadedIngredients);
      setBomRecipes(data.bomRecipes || []);
      setTransactions(data.stockTransactions || []);
      if (loadedIngredients.length > 0) {
        setSelectedIngId((prev) => prev || loadedIngredients[0].id);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const openMovementDrawer = (
    ingredientId?: string,
    presetType: StockTxType = "RESTOCK"
  ) => {
    const targetId =
      ingredientId || lowStockList[0]?.id || ingredients[0]?.id || "";
    const targetIng = ingredients.find((i) => i.id === targetId);
    setSelectedIngId(targetId);
    setTxType(presetType);
    if (presetType === "RESTOCK") {
      setQtyInput(
        targetIng?.unit === "pcs" ? "25" : targetIng?.unit === "g" ? "1000" : "2000"
      );
    } else if (presetType === "DIAL_IN") {
      setQtyInput("36");
    } else {
      setQtyInput(targetIng?.unit === "pcs" ? "1" : "100");
    }
    setUnitCostInput("");
    setReasonInput("");
    setToastMsg(null);
    setDrawerOpen(true);
  };

  const handleRecordStockTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(qtyInput);
    if (isNaN(qty) || qty <= 0) return;

    setIsSubmitting(true);
    setToastMsg(null);
    try {
      const showCostField = txType === "RESTOCK" || txType === "ADJUSTMENT";
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ingredientId: selectedIngId,
          type: txType,
          quantity: qty,
          unitCost:
            showCostField && unitCostInput
              ? parseFloat(unitCostInput)
              : undefined,
          reason: reasonInput.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setToastMsg({
          tone: "success",
          text: `Recorded ${txType.replace("_", " ")} for ${
            data.ingredient.name
          } (New Balance: ${data.ingredient.currentStock.toLocaleString()} ${
            data.ingredient.unit
          })`,
        });
        setReasonInput("");
        setUnitCostInput("");
        setDrawerOpen(false);
        await loadInventory();
      } else {
        setToastMsg({
          tone: "error",
          text: data.error || "Unable to record stock movement.",
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingIngredient(true);
    setToastMsg(null);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_INGREDIENT",
          name: newName,
          sku: newSku,
          category: newCategory,
          unit: newUnit,
          currentStock: parseFloat(newStock) || 0,
          reorderThreshold: parseFloat(newReorder) || 0,
          unitCost: parseFloat(newCost) || 1,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setAddModalOpen(false);
        setNewName("");
        setNewSku("");
        setToastMsg({
          tone: "success",
          text: `Added ${data.ingredient.name} (${data.ingredient.sku}) to inventory.`,
        });
        await loadInventory();
      } else {
        setToastMsg({
          tone: "error",
          text: data.error || "Unable to add ingredient.",
        });
      }
    } finally {
      setAddingIngredient(false);
    }
  };

  // KPI Metrics
  const todayBizDate = useMemo(() => getBusinessDateString(new Date(), 5), []);

  const lowStockList = useMemo(
    () => ingredients.filter((i) => i.currentStock <= i.reorderThreshold),
    [ingredients]
  );

  const totalInventoryValue = useMemo(
    () =>
      ingredients.reduce(
        (sum, ing) => sum + ing.currentStock * ing.unitCost,
        0
      ),
    [ingredients]
  );

  const todayWasteCost = useMemo(() => {
    return transactions
      .filter(
        (tx) =>
          tx.businessDate === todayBizDate &&
          (tx.type === "WASTE" || tx.type === "SPOILAGE")
      )
      .reduce(
        (sum, tx) => sum + Math.abs(tx.quantityDelta) * (tx.unitCost || 0),
        0
      );
  }, [transactions, todayBizDate]);

  const todayDialInGrams = useMemo(() => {
    return transactions
      .filter(
        (tx) =>
          tx.businessDate === todayBizDate &&
          tx.type === "DIAL_IN" &&
          tx.unit === "g"
      )
      .reduce((sum, tx) => sum + Math.abs(tx.quantityDelta), 0);
  }, [transactions, todayBizDate]);

  // Filtered & Sorted Raw Ingredients (Low Stock / Sold Out pinned to top)
  const visibleIngredients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ingredients
      .filter((ing) => {
        if (selectedCategory !== "All" && ing.category !== selectedCategory) {
          return false;
        }
        if (lowStockOnly && ing.currentStock > ing.reorderThreshold) {
          return false;
        }
        if (q) {
          return (
            ing.name.toLowerCase().includes(q) ||
            ing.sku.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const aOut = a.currentStock <= 0 ? 0 : a.currentStock <= a.reorderThreshold ? 1 : 2;
        const bOut = b.currentStock <= 0 ? 0 : b.currentStock <= b.reorderThreshold ? 1 : 2;
        if (aOut !== bOut) return aOut - bOut;
        return a.name.localeCompare(b.name);
      });
  }, [ingredients, selectedCategory, lowStockOnly, searchQuery]);

  // Chronologically Sorted & Filtered Ledger
  const visibleTransactions = useMemo(() => {
    const sorted = [...transactions].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return sorted.filter((tx) => {
      if (ledgerFilter === "POS") return tx.type === "SALE_DEDUCTION";
      if (ledgerFilter === "MANUAL") return tx.type !== "SALE_DEDUCTION";
      return true;
    });
  }, [transactions, ledgerFilter]);

  // Reset pages to 1 when filters change
  useEffect(() => {
    setIngredientsPage(1);
  }, [searchQuery, selectedCategory, lowStockOnly]);

  useEffect(() => {
    setLedgerPage(1);
  }, [ledgerFilter]);

  const totalIngredientPages = Math.max(
    1,
    Math.ceil(visibleIngredients.length / ITEMS_PER_PAGE)
  );
  const safeIngredientsPage = Math.min(ingredientsPage, totalIngredientPages);
  const paginatedIngredients = useMemo(() => {
    const start = (safeIngredientsPage - 1) * ITEMS_PER_PAGE;
    return visibleIngredients.slice(start, start + ITEMS_PER_PAGE);
  }, [visibleIngredients, safeIngredientsPage]);

  const totalLedgerPages = Math.max(
    1,
    Math.ceil(visibleTransactions.length / ITEMS_PER_PAGE)
  );
  const safeLedgerPage = Math.min(ledgerPage, totalLedgerPages);
  const paginatedTransactions = useMemo(() => {
    const start = (safeLedgerPage - 1) * ITEMS_PER_PAGE;
    return visibleTransactions.slice(start, start + ITEMS_PER_PAGE);
  }, [visibleTransactions, safeLedgerPage]);

  // Drawer Selected Ingredient & Live Balance Preview
  const activeIngredient = useMemo(
    () => ingredients.find((i) => i.id === selectedIngId) || null,
    [ingredients, selectedIngId]
  );

  const activeTxMeta =
    TX_TYPES.find((t) => t.id === txType) || TX_TYPES[0];

  const parsedQty = parseFloat(qtyInput);
  const previewDelta =
    !isNaN(parsedQty) && parsedQty > 0
      ? activeTxMeta.isDeduction
        ? -parsedQty
        : parsedQty
      : 0;
  const previewNewBalance = activeIngredient
    ? Math.max(
        0,
        Math.round((activeIngredient.currentStock + previewDelta) * 1000) / 1000
      )
    : 0;

  const substitutionRules = useMemo(
    () => bomRecipes.filter((r) => Boolean(r.replacesIngredientId)),
    [bomRecipes]
  );

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Header & Primary Action */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-sans font-extrabold text-2xl sm:text-3xl text-[#0F172A] dark:text-[#F4F6FA]">
            Inventory &amp; Stock Control
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            Track raw ingredients, monitor reorder thresholds, and log restocks,
            waste, and grinder dial-ins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Secondary View Switcher: Stock & Ledger vs. BOM & Milk Swaps */}
          <div className="inline-flex p-1 rounded-full bg-slate-100 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab("STOCK")}
              className={`px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition ${
                activeTab === "STOCK"
                  ? "bg-white dark:bg-[#131B2E] text-[#0F172A] dark:text-white shadow-xs"
                  : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Stock &amp; Ledger</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("BOM")}
              className={`px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition ${
                activeTab === "BOM"
                  ? "bg-white dark:bg-[#131B2E] text-[#0F172A] dark:text-white shadow-xs"
                  : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>BOM &amp; Milk Swaps</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => openMovementDrawer(undefined, "RESTOCK")}
            className="px-4 py-2.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Log Stock Movement</span>
          </button>
        </div>
      </div>

      {/* Feedback Toast */}
      {toastMsg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            toastMsg.tone === "success"
              ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-800 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-800 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {toastMsg.tone === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{toastMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4-Card KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-4 animate-pulse"
            >
              <div className="h-3 w-28 bg-slate-200 dark:bg-white/10 rounded mb-3" />
              <div className="h-7 w-24 bg-slate-200 dark:bg-white/10 rounded" />
            </div>
          ))
        ) : (
          <>
            <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-4 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
                <span>Total Inventory Value</span>
                <Coins className="w-4 h-4 text-[#F5B800]" />
              </div>
              <div className="font-mono font-extrabold text-2xl text-[#0F172A] dark:text-white tabular-nums">
                {formatPhp(totalInventoryValue)}
              </div>
              <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Across {ingredients.length} active ingredients
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveTab("STOCK");
                setLowStockOnly((prev) => !prev);
              }}
              className={`rounded-2xl border p-4 shadow-xs space-y-1 text-left transition ${
                lowStockOnly
                  ? "bg-amber-50 dark:bg-amber-500/15 border-amber-400 dark:border-[#F5B800]"
                  : "bg-white dark:bg-[#131B2E] border-slate-200 dark:border-white/10 hover:border-amber-400 dark:hover:border-[#F5B800]"
              }`}
            >
              <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
                <span>Low Stock Alerts</span>
                <AlertTriangle
                  className={`w-4 h-4 ${
                    lowStockList.length > 0
                      ? "text-[#F59E0B]"
                      : "text-[#10B981]"
                  }`}
                />
              </div>
              <div
                className={`font-mono font-extrabold text-2xl tabular-nums ${
                  lowStockList.length > 0
                    ? "text-amber-600 dark:text-[#F5B800]"
                    : "text-[#10B981]"
                }`}
              >
                {lowStockList.length} SKU{lowStockList.length === 1 ? "" : "s"}
              </div>
              <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {lowStockOnly
                  ? "Showing low stock only · Click to reset"
                  : "Click to filter low stock items"}
              </div>
            </button>

            <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-4 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
                <span>Today&apos;s Waste &amp; Spoilage</span>
                <Trash2 className="w-4 h-4 text-[#F43F5E]" />
              </div>
              <div className="font-mono font-extrabold text-2xl text-[#0F172A] dark:text-white tabular-nums">
                {formatPhp(todayWasteCost)}
              </div>
              <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Logged for {todayBizDate}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-4 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
                <span>Grinder Dial-In</span>
                <Coffee className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
              </div>
              <div className="font-mono font-extrabold text-2xl text-[#0F172A] dark:text-white tabular-nums">
                {todayDialInGrams.toLocaleString()} g
              </div>
              <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Espresso calibration beans today
              </div>
            </div>
          </>
        )}
      </div>

      {/* Actionable Low Stock Alert Banner */}
      {!isLoading && lowStockList.length > 0 && activeTab === "STOCK" && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#F59E0B]" />
            <span>
              <strong>
                {lowStockList.length} ingredient
                {lowStockList.length === 1 ? "" : "s"}
              </strong>{" "}
              at or below reorder level:{" "}
              {lowStockList.map((i) => i.name).join(", ")}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLowStockOnly((v) => !v)}
              className="px-3 py-1.5 rounded-full border border-amber-300 dark:border-amber-400/40 bg-white dark:bg-[#080C18] text-amber-800 dark:text-amber-200 font-semibold text-[11px] transition hover:border-amber-500"
            >
              {lowStockOnly ? "Show All SKUs" : "Filter Low Stock"}
            </button>
            <button
              type="button"
              onClick={() => openMovementDrawer(lowStockList[0].id, "RESTOCK")}
              className="px-3.5 py-1.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-[11px] transition"
            >
              Quick Restock
            </button>
          </div>
        </div>
      )}

      {activeTab === "STOCK" ? (
        <div className="space-y-6">
          {/* Full-Width Raw Ingredients Table */}
          <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 overflow-hidden shadow-sm">
            {/* Table Toolbar */}
            <div className="p-4 border-b border-slate-200 dark:border-white/10 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="relative flex-1 lg:max-w-sm">
                  <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search ingredient name or SKU..."
                    className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-xs text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="p-1 rounded-full text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white absolute right-2 top-1/2 -translate-y-1/2"
                      aria-label="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex p-0.5 rounded-full bg-slate-100 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setLowStockOnly(false)}
                      className={`px-3 py-1 rounded-full transition ${
                        !lowStockOnly
                          ? "bg-white dark:bg-[#131B2E] text-[#0F172A] dark:text-white shadow-xs"
                          : "text-[#64748B] dark:text-[#94A3B8]"
                      }`}
                    >
                      All ({ingredients.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLowStockOnly(true)}
                      className={`px-3 py-1 rounded-full transition ${
                        lowStockOnly
                          ? "bg-[#F5B800] text-[#0B1020] font-bold"
                          : "text-[#64748B] dark:text-[#94A3B8]"
                      }`}
                    >
                      Low Stock Only ({lowStockList.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAddModalOpen(true)}
                    className="px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080C18] hover:border-[#2563EB] dark:hover:border-[#F5B800] text-xs font-semibold text-[#0F172A] dark:text-white inline-flex items-center gap-1.5 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Ingredient</span>
                  </button>
                </div>
              </div>

              {/* Category Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
                {CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap border transition ${
                        active
                          ? "bg-[#2563EB] text-white border-[#2563EB]"
                          : "bg-slate-50 dark:bg-[#080C18] border-slate-200 dark:border-white/10 text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#080C18] text-[#64748B] dark:text-[#94A3B8] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Ingredient / SKU</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 min-w-[180px]">Stock Level</th>
                    <th className="px-4 py-3 text-right">Reorder At</th>
                    <th className="px-4 py-3 text-right">Unit Cost (₱)</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
                  {isLoading ? (
                    Array.from({ length: 6 }).map((_, i) => (
                      <tr key={i}>
                        <td colSpan={7} className="p-4">
                          <div className="h-7 bg-slate-100 dark:bg-[#080C18] rounded-lg animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : visibleIngredients.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No ingredients match your current filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedIngredients.map((ing) => {
                      const isOut = ing.currentStock <= 0;
                      const isLow = ing.currentStock <= ing.reorderThreshold;
                      const targetScale = Math.max(ing.reorderThreshold * 3, 1);
                      const healthPct = Math.min(
                        100,
                        Math.max(0, (ing.currentStock / targetScale) * 100)
                      );

                      return (
                        <tr
                          key={ing.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition"
                        >
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#0F172A] dark:text-white">
                              {ing.name}
                            </div>
                            <div className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                              {ing.sku}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#475569] dark:text-slate-300">
                            {ing.category}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                                {ing.currentStock.toLocaleString()} {ing.unit}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#080C18] overflow-hidden">
                              <div
                                style={{ width: `${Math.max(4, healthPct)}%` }}
                                className={`h-full rounded-full transition-all ${
                                  isOut
                                    ? "bg-[#F43F5E]"
                                    : isLow
                                    ? "bg-[#F5B800]"
                                    : "bg-[#10B981]"
                                }`}
                              />
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                            {ing.reorderThreshold.toLocaleString()} {ing.unit}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0F172A] dark:text-slate-200">
                            ₱{ing.unitCost.toFixed(2)}/{ing.unit}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {isOut ? (
                              <span className="px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-500/35 text-[#F43F5E] font-mono font-bold text-[10px]">
                                SOLD OUT
                              </span>
                            ) : isLow ? (
                              <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-[#F5B800] font-mono font-bold text-[10px]">
                                LOW STOCK
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-[#10B981] font-mono font-bold text-[10px]">
                                HEALTHY
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  openMovementDrawer(ing.id, "RESTOCK")
                                }
                                className="px-2.5 py-1.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-[11px] transition"
                              >
                                Restock
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openMovementDrawer(ing.id, "WASTE")
                                }
                                className="px-2.5 py-1.5 rounded-full border border-slate-200 dark:border-white/15 hover:border-[#F43F5E] text-[#64748B] dark:text-slate-300 hover:text-[#F43F5E] font-semibold text-[11px] transition"
                              >
                                Log Waste
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Raw Ingredients Pagination Footer */}
            {!isLoading && visibleIngredients.length > 0 && (
              <div className="px-4 py-3 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                <span>
                  Showing{" "}
                  <strong className="text-[#0F172A] dark:text-white font-mono">
                    {(safeIngredientsPage - 1) * ITEMS_PER_PAGE + 1}–
                    {Math.min(
                      safeIngredientsPage * ITEMS_PER_PAGE,
                      visibleIngredients.length
                    )}
                  </strong>{" "}
                  of{" "}
                  <strong className="text-[#0F172A] dark:text-white font-mono">
                    {visibleIngredients.length}
                  </strong>{" "}
                  ingredients
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeIngredientsPage <= 1}
                    onClick={() =>
                      setIngredientsPage((p) => Math.max(1, p - 1))
                    }
                    className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080C18] font-semibold text-[#0F172A] dark:text-white disabled:opacity-40 hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
                  >
                    Previous
                  </button>
                  <span className="font-mono text-[11px] px-2">
                    Page {safeIngredientsPage} / {totalIngredientPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeIngredientsPage >= totalIngredientPages}
                    onClick={() =>
                      setIngredientsPage((p) =>
                        Math.min(totalIngredientPages, p + 1)
                      )
                    }
                    className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080C18] font-semibold text-[#0F172A] dark:text-white disabled:opacity-40 hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom: Stock Movement Ledger */}
          <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-sans font-bold text-base text-[#0F172A] dark:text-white">
                <History className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
                <span>Stock Movement Ledger</span>
              </div>

              <div className="inline-flex p-0.5 rounded-full bg-slate-100 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-[11px] font-semibold">
                {(
                  [
                    { id: "ALL", label: "All Movements" },
                    {
                      id: "MANUAL",
                      label: "Manual Logs (Restock / Waste / Dial-In)",
                    },
                    { id: "POS", label: "POS Auto-Deductions" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLedgerFilter(tab.id)}
                    className={`px-3 py-1 rounded-full transition ${
                      ledgerFilter === tab.id
                        ? "bg-white dark:bg-[#131B2E] text-[#0F172A] dark:text-white shadow-xs"
                        : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-[#080C18] text-[#64748B] dark:text-[#94A3B8] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Ingredient</th>
                    <th className="px-4 py-3 text-right">Qty Change</th>
                    <th className="px-4 py-3 text-right">Balance After</th>
                    <th className="px-4 py-3">Reason / Order Ticket</th>
                    <th className="px-4 py-3 text-right">Actor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
                  {isLoading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                      <tr key={i}>
                        <td colSpan={7} className="p-4">
                          <div className="h-6 bg-slate-100 dark:bg-[#080C18] rounded animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : visibleTransactions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No stock movements recorded for this filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedTransactions.map((tx) => {
                      const isPositive = tx.quantityDelta > 0;
                      const isWaste =
                        tx.type === "WASTE" || tx.type === "SPOILAGE";
                      const isPos = tx.type === "SALE_DEDUCTION";

                      return (
                        <tr
                          key={tx.id}
                          className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]"
                        >
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                            {new Date(tx.createdAt).toLocaleString("en-PH", {
                              month: "short",
                              day: "numeric",
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-md font-mono font-bold text-[10px] whitespace-nowrap ${
                                tx.type === "RESTOCK"
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-[#10B981]"
                                  : isPos
                                  ? "bg-slate-100 dark:bg-white/10 text-[#475569] dark:text-slate-300"
                                  : isWaste
                                  ? "bg-rose-500/15 text-rose-700 dark:text-[#F43F5E]"
                                  : "bg-amber-500/15 text-amber-700 dark:text-[#F5B800]"
                              }`}
                            >
                              {formatTxTypeBadge(tx.type)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-[#0F172A] dark:text-white">
                            {tx.ingredientName}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                              isPositive
                                ? "text-emerald-600 dark:text-[#10B981]"
                                : isWaste
                                ? "text-rose-600 dark:text-[#F43F5E]"
                                : "text-[#64748B] dark:text-[#94A3B8]"
                            }`}
                          >
                            <span className="inline-flex items-center gap-0.5">
                              {isPositive ? (
                                <ArrowUpRight className="w-3 h-3" />
                              ) : (
                                <ArrowDownRight className="w-3 h-3" />
                              )}
                              {isPositive
                                ? `+${tx.quantityDelta.toLocaleString()}`
                                : tx.quantityDelta.toLocaleString()}{" "}
                              {tx.unit}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-slate-200 whitespace-nowrap">
                            {tx.balanceAfter.toLocaleString()} {tx.unit}
                          </td>
                          <td className="px-4 py-2.5 text-[#475569] dark:text-slate-300">
                            {tx.reason}
                          </td>
                          <td className="px-4 py-2.5 text-right text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                            {tx.actorName}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Stock Movement Ledger Pagination Footer */}
            {!isLoading && visibleTransactions.length > 0 && (
              <div className="px-4 py-3 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                <span>
                  Showing{" "}
                  <strong className="text-[#0F172A] dark:text-white font-mono">
                    {(safeLedgerPage - 1) * ITEMS_PER_PAGE + 1}–
                    {Math.min(
                      safeLedgerPage * ITEMS_PER_PAGE,
                      visibleTransactions.length
                    )}
                  </strong>{" "}
                  of{" "}
                  <strong className="text-[#0F172A] dark:text-white font-mono">
                    {visibleTransactions.length}
                  </strong>{" "}
                  movements
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeLedgerPage <= 1}
                    onClick={() => setLedgerPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080C18] font-semibold text-[#0F172A] dark:text-white disabled:opacity-40 hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
                  >
                    Previous
                  </button>
                  <span className="font-mono text-[11px] px-2">
                    Page {safeLedgerPage} / {totalLedgerPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeLedgerPage >= totalLedgerPages}
                    onClick={() =>
                      setLedgerPage((p) => Math.min(totalLedgerPages, p + 1))
                    }
                    className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080C18] font-semibold text-[#0F172A] dark:text-white disabled:opacity-40 hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Secondary Tab: BOM & Milk Substitution Rules (Plain Café Operations Language) */
        <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-6 space-y-5 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-sans font-bold text-base text-[#0F172A] dark:text-white">
                <GitBranch className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
                <span>Milk Substitution &amp; Recipe Rules</span>
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-2xl">
                When a guest customizes a drink with an alternative milk (such
                as Non-Fat Skim Milk or Japanese Barista Soy Milk), the POS
                automatically swaps out the standard Full-Cream Barista Milk
                deduction so both milk inventories stay accurate.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {substitutionRules.map((rule) => {
              const replacedIng = ingredients.find(
                (i) => i.id === rule.replacesIngredientId
              );
              return (
                <div
                  key={rule.id}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 space-y-2.5 text-xs"
                >
                  <div className="font-bold text-[#0F172A] dark:text-white">
                    {rule.ingredientName}
                  </div>
                  <div className="space-y-1 text-[11px]">
                    <div className="flex items-center gap-1.5 text-emerald-700 dark:text-[#10B981] font-semibold">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Deducts {rule.ingredientName} (matches drink milk
                        volume)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#64748B] dark:text-[#94A3B8]">
                      <X className="w-3.5 h-3.5 shrink-0 text-[#F59E0B]" />
                      <span>
                        Replaces{" "}
                        {replacedIng?.name || "Full-Cream Barista Milk"}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Slide-Over Smart Stock Movement Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Log Stock Movement"
        >
          <div
            className="flex-1"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="w-full max-w-md h-full bg-white dark:bg-[#0E1526] border-l border-slate-200 dark:border-white/10 shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
                <h2 className="font-sans font-bold text-base text-[#0F172A] dark:text-white">
                  Log Stock Movement
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-full text-[#64748B] hover:bg-slate-100 dark:hover:bg-white/10 transition"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleRecordStockTx}
              className="flex-1 overflow-y-auto p-5 space-y-5 text-xs"
            >
              {/* Ingredient Selector */}
              <div className="space-y-1.5">
                <label className="block font-semibold text-[#0F172A] dark:text-slate-200">
                  Ingredient
                </label>
                <select
                  value={selectedIngId}
                  onChange={(e) => setSelectedIngId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-semibold text-[#0F172A] dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
                >
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.currentStock.toLocaleString()} {i.unit})
                    </option>
                  ))}
                </select>
              </div>

              {/* Transaction Type Segmented Buttons */}
              <div className="space-y-1.5">
                <label className="block font-semibold text-[#0F172A] dark:text-slate-200">
                  Movement Type
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {TX_TYPES.map((t) => {
                    const active = txType === t.id;
                    return (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() => setTxType(t.id)}
                        className={`py-2 px-2 rounded-xl border text-[11px] font-bold transition ${
                          active
                            ? "bg-[#F5B800] text-[#0B1020] border-[#F5B800]"
                            : "bg-slate-50 dark:bg-[#080C18] border-slate-200 dark:border-white/10 text-[#64748B] dark:text-slate-300 hover:border-[#F5B800]"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity Input + Quick-Add Unit Chips */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-[#0F172A] dark:text-slate-200">
                    Quantity ({activeIngredient?.unit || "unit"})
                  </label>
                  {activeIngredient && (
                    <div className="flex items-center gap-1">
                      {getQuickUnitChips(activeIngredient.unit).map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() =>
                            setQtyInput((prev) => {
                              const cur = parseFloat(prev);
                              return String(
                                (isNaN(cur) ? 0 : cur) + chip.amount
                              );
                            })
                          }
                          className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#080C18] border border-slate-200 dark:border-white/15 font-mono text-[10px] font-bold text-[#2563EB] dark:text-[#F5B800] hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono text-sm font-bold text-[#0F172A] dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
                  required
                />
              </div>

              {/* Conditional Unit Cost (Only for RESTOCK and ADJUSTMENT) */}
              {(txType === "RESTOCK" || txType === "ADJUSTMENT") && (
                <div className="space-y-1.5">
                  <label className="block font-semibold text-[#0F172A] dark:text-slate-200">
                    Unit Cost (₱ per {activeIngredient?.unit || "unit"},
                    Optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder={`Current: ₱${
                      activeIngredient?.unitCost.toFixed(2) || "0.00"
                    }`}
                    value={unitCostInput}
                    onChange={(e) => setUnitCostInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono text-[#0F172A] dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
                  />
                </div>
              )}

              {/* Mandatory Reason / Supplier Reference */}
              <div className="space-y-1.5">
                <label className="block font-semibold text-[#0F172A] dark:text-slate-200">
                  Reason / Supplier Reference *
                </label>
                <input
                  type="text"
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder={
                    txType === "RESTOCK"
                      ? "e.g., Supplier Delivery Invoice #882"
                      : txType === "DIAL_IN"
                      ? "e.g., Morning 9 AM espresso calibration"
                      : "e.g., Spilled pitcher during rush"
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
                  required
                  minLength={3}
                />
              </div>

              {/* Live Balance Preview Card */}
              {activeIngredient && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 space-y-1">
                  <div className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    Balance Preview
                  </div>
                  <div className="flex items-center gap-2 font-mono text-sm font-bold text-[#0F172A] dark:text-white">
                    <span>
                      Current: {activeIngredient.currentStock.toLocaleString()}{" "}
                      {activeIngredient.unit}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#F5B800] shrink-0" />
                    <span
                      className={
                        previewDelta >= 0
                          ? "text-emerald-600 dark:text-[#10B981]"
                          : "text-rose-600 dark:text-[#F43F5E]"
                      }
                    >
                      New Balance: {previewNewBalance.toLocaleString()}{" "}
                      {activeIngredient.unit}
                    </span>
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="px-4 py-3 rounded-full border border-slate-200 dark:border-white/15 text-xs font-semibold text-[#64748B] dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-3 px-5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs shadow-sm transition disabled:opacity-50"
                >
                  {isSubmitting ? "Saving..." : activeTxMeta.submitLabel}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* Add Ingredient Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Add Ingredient"
        >
          <div
            className="fixed inset-0"
            onClick={() => setAddModalOpen(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleCreateIngredient}
            className="relative z-10 w-full max-w-md rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-sans font-bold text-base text-[#0F172A] dark:text-white">
                Add New Ingredient
              </h2>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1.5 rounded-full text-[#64748B] hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">
                  Ingredient Name *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Oatside Barista Oat Milk"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">SKU *</label>
                <input
                  type="text"
                  required
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value.toUpperCase())}
                  placeholder="ING-MLK-OAT"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono uppercase"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Category *</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                >
                  {CATEGORIES.filter((c) => c !== "All").map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Unit *</label>
                <select
                  value={newUnit}
                  onChange={(e) =>
                    setNewUnit(e.target.value as "ml" | "g" | "pcs")
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                >
                  <option value="ml">ml (Milliliters)</option>
                  <option value="g">g (Grams)</option>
                  <option value="pcs">pcs (Pieces)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Unit Cost (₱) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Starting Stock *
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  required
                  value={newStock}
                  onChange={(e) => setNewStock(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Reorder At *
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  required
                  value={newReorder}
                  onChange={(e) => setNewReorder(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="px-4 py-2.5 rounded-full border border-slate-200 dark:border-white/15 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addingIngredient}
                className="flex-1 py-2.5 px-5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold transition disabled:opacity-50"
              >
                {addingIngredient ? "Adding..." : "Save Ingredient"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
