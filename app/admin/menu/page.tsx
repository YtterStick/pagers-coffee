"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Camera,
  Check,
  ChefHat,
  Coffee,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { formatPhp } from "@/lib/ph-tax";
import type { SeedCategory, SeedProduct } from "@/prisma/seed-data";

const ITEMS_PER_PAGE = 8;

export default function AdminMenuPriceEditorPage() {
  const [categories, setCategories] = useState<SeedCategory[]>([]);
  const [products, setProducts] = useState<SeedProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "SOLD_OUT">("ALL");
  const [page, setPage] = useState(1);

  // Add Product Slide-Over Drawer
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCategoryId, setNewCategoryId] = useState("cat-espresso");
  const [newPrice, setNewPrice] = useState("165");
  const [newStation, setNewStation] = useState<"BARISTA" | "KITCHEN">("BARISTA");
  const [newDesc, setNewDesc] = useState("");
  const [newImageUrl, setNewImageUrl] = useState("");
  const [isAdding, setIsAdding] = useState(false);

  // Edit Photo Modal
  const [photoTarget, setPhotoTarget] = useState<SeedProduct | null>(null);
  const [photoUrlDraft, setPhotoUrlDraft] = useState("");
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await fetch("/api/catalog", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setCategories(data.categories || []);
      setProducts(data.products || []);
      const pDrafts: Record<string, string> = {};
      for (const p of data.products || []) {
        for (const v of p.variants || []) {
          pDrafts[v.id] = String(v.price);
        }
      }
      setPriceDrafts(pDrafts);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Reset to page 1 on filter change
  useEffect(() => {
    setPage(1);
  }, [searchQuery, selectedCategoryId, statusFilter]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, c.name);
    }
    return map;
  }, [categories]);

  const kpis = useMemo(() => {
    const totalProducts = products.length;
    const totalVariants = products.reduce(
      (s, p) => s + (p.variants?.length ?? 0),
      0
    );
    const activeCount = products.filter((p) => p.isAvailable).length;
    const soldOutCount = totalProducts - activeCount;
    return {
      totalProducts,
      totalVariants,
      activeCount,
      soldOutCount,
      categoriesCount: categories.length,
    };
  }, [products, categories]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategoryId !== "ALL" && p.categoryId !== selectedCategoryId) {
        return false;
      }
      if (statusFilter === "ACTIVE" && !p.isAvailable) return false;
      if (statusFilter === "SOLD_OUT" && p.isAvailable) return false;
      if (!q) return true;
      const catName = (categoryNameMap.get(p.categoryId) || "").toLowerCase();
      const variantMatch = p.variants.some(
        (v) =>
          v.label.toLowerCase().includes(q) || v.sku.toLowerCase().includes(q)
      );
      return (
        p.name.toLowerCase().includes(q) ||
        catName.includes(q) ||
        variantMatch
      );
    });
  }, [products, searchQuery, selectedCategoryId, statusFilter, categoryNameMap]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProducts.length / ITEMS_PER_PAGE)
  );
  const safePage = Math.min(page, totalPages);
  const paginatedProducts = filteredProducts.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const handleSavePrice = async (variantId: string, productName: string, variantLabel: string) => {
    const num = parseFloat(priceDrafts[variantId] || "0");
    if (isNaN(num) || num <= 0) {
      setMessage({
        type: "error",
        text: "Please enter a valid price greater than ₱0.",
      });
      return;
    }

    setSavingVariantId(variantId);
    try {
      const res = await fetch("/api/menu-admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId, newPrice: num }),
      });
      if (res.ok) {
        setMessage({
          type: "success",
          text: `Updated ${productName} (${variantLabel}) to ${formatPhp(num)}.`,
        });
        await loadCatalog();
      } else {
        setMessage({
          type: "error",
          text: "Could not save price update. Please try again.",
        });
      }
    } finally {
      setSavingVariantId(null);
    }
  };

  const handleSavePhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoTarget) return;
    setIsSavingPhoto(true);
    try {
      const res = await fetch("/api/menu-admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: photoTarget.id,
          imageUrl: photoUrlDraft.trim(),
        }),
      });
      if (res.ok) {
        setMessage({
          type: "success",
          text: `Updated menu photo for ${photoTarget.name}.`,
        });
        setPhotoTarget(null);
        await loadCatalog();
      } else {
        setMessage({
          type: "error",
          text: "Could not update photo. Please check the image path.",
        });
      }
    } finally {
      setIsSavingPhoto(false);
    }
  };

  const handleToggleAvailability = async (
    product: SeedProduct,
    isAvailable: boolean
  ) => {
    const res = await fetch("/api/catalog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "PRODUCT",
        targetId: product.id,
        isAvailable,
      }),
    });
    if (res.ok) {
      setMessage({
        type: "success",
        text: `${product.name} is now marked ${
          isAvailable ? "Active on Menu" : "Sold Out (86)"
        }.`,
      });
      await loadCatalog();
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAdding(true);
    try {
      const res = await fetch("/api/menu-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryId: newCategoryId,
          name: newName.trim(),
          description:
            newDesc.trim() ||
            "Freshly prepared at Pager's Coffee House Lagro QC.",
          imageUrl: newImageUrl.trim() || undefined,
          price: parseFloat(newPrice) || 150,
          size: newStation === "BARISTA" ? "M" : "REGULAR",
          temp: newStation === "BARISTA" ? "ICED" : "HOT",
          prepStation: newStation,
          prepTimeMin: newStation === "BARISTA" ? 3 : 4,
          dietaryTags: ["New"],
        }),
      });
      if (res.ok) {
        setMessage({
          type: "success",
          text: `Added "${newName.trim()}" to the live menu.`,
        });
        setNewName("");
        setNewDesc("");
        setNewImageUrl("");
        setNewPrice("165");
        setIsAddDrawerOpen(false);
        await loadCatalog();
      } else {
        setMessage({
          type: "error",
          text: "Could not add menu item. Please check all fields.",
        });
      }
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-sans font-extrabold text-2xl sm:text-3xl tracking-tight text-[#0F172A] dark:text-white">
            Menu &amp; Price Management
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Manage café drinks, pastries, pricing tiers, item photos, and sold-out
            (86) availability across POS and customer ordering.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddDrawerOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-[#080C18] font-bold text-xs flex items-center gap-2 shadow-sm hover:brightness-110 transition self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Menu Item</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {message && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            message.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
              : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-400"
          }`}
        >
          <span>{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>Total Menu Items</span>
            <Coffee className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
          </div>
          <div className="font-mono font-extrabold text-2xl text-[#0F172A] dark:text-white">
            {kpis.totalProducts}
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {kpis.totalVariants} size &amp; temp options
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(statusFilter === "ACTIVE" ? "ALL" : "ACTIVE")
          }
          className="text-left p-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 hover:border-emerald-500/40 shadow-sm space-y-1 transition"
        >
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>Active on Menu</span>
            <Sparkles className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="font-mono font-extrabold text-2xl text-emerald-600 dark:text-emerald-400">
            {kpis.activeCount}
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Visible to guests &amp; cashiers
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(statusFilter === "SOLD_OUT" ? "ALL" : "SOLD_OUT")
          }
          className="text-left p-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 hover:border-rose-500/40 shadow-sm space-y-1 transition"
        >
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>Sold Out (86)</span>
            <EyeOff className="w-4 h-4 text-rose-500" />
          </div>
          <div
            className={`font-mono font-extrabold text-2xl ${
              kpis.soldOutCount > 0
                ? "text-rose-600 dark:text-rose-400"
                : "text-[#0F172A] dark:text-white"
            }`}
          >
            {kpis.soldOutCount}
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Click to filter unavailable items
          </div>
        </button>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>Menu Categories</span>
            <Layers className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
          </div>
          <div className="font-mono font-extrabold text-2xl text-[#0F172A] dark:text-white">
            {kpis.categoriesCount}
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Espresso, Cold Brew, Kitchen &amp; more
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-4 space-y-3 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search drinks, pastries, or item code..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-xs focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
            />
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-xs font-bold self-start">
            {(
              [
                { key: "ALL", label: "All Items" },
                { key: "ACTIVE", label: "Active" },
                { key: "SOLD_OUT", label: "Sold Out" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`px-3 py-1.5 rounded-lg transition ${
                  statusFilter === opt.key
                    ? "bg-[#2563EB] text-white dark:bg-[#F5B800] dark:text-[#080C18] shadow-sm"
                    : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategoryId("ALL")}
            className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition ${
              selectedCategoryId === "ALL"
                ? "bg-[#2563EB] text-white dark:bg-[#F5B800] dark:text-[#080C18]"
                : "bg-slate-100 dark:bg-[#080C18] text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
            }`}
          >
            All Categories
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCategoryId(c.id)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition ${
                selectedCategoryId === c.id
                  ? "bg-[#2563EB] text-white dark:bg-[#F5B800] dark:text-[#080C18]"
                  : "bg-slate-100 dark:bg-[#080C18] text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* Menu Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-44 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 animate-pulse"
            />
          ))}
        </div>
      ) : paginatedProducts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-12 text-center space-y-2">
          <Coffee className="w-8 h-8 mx-auto text-[#64748B] opacity-50" />
          <div className="font-bold text-sm text-[#0F172A] dark:text-white">
            No menu items match your filters
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Try clearing your search query or switching back to All Categories.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {paginatedProducts.map((prod) => {
            const categoryLabel =
              categoryNameMap.get(prod.categoryId) || "Menu Item";
            const station = prod.variants[0]?.prepStation ?? "BARISTA";
            return (
              <div
                key={prod.id}
                className={`rounded-2xl bg-white dark:bg-[#131B2E] border p-5 space-y-4 shadow-sm transition ${
                  prod.isAvailable
                    ? "border-slate-200 dark:border-white/10"
                    : "border-rose-500/30 opacity-85"
                }`}
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoTarget(prod);
                        setPhotoUrlDraft(prod.imageUrl || "");
                      }}
                      title="Change product photo"
                      className="relative group w-16 h-16 rounded-2xl overflow-hidden bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 shrink-0 flex items-center justify-center"
                    >
                      {prod.imageUrl ? (
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Coffee className="w-6 h-6 text-[#2563EB] dark:text-[#F5B800]" />
                      )}
                      <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                        <Camera className="w-4 h-4" />
                      </span>
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-white truncate">
                          {prod.name}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#080C18] text-[#64748B] dark:text-[#94A3B8] font-semibold">
                          {categoryLabel}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#080C18] text-[#64748B] dark:text-[#94A3B8] font-semibold inline-flex items-center gap-1">
                          {station === "BARISTA" ? (
                            <Coffee className="w-3 h-3 text-[#2563EB] dark:text-[#F5B800]" />
                          ) : (
                            <ChefHat className="w-3 h-3 text-[#2563EB] dark:text-[#F5B800]" />
                          )}
                          {station === "BARISTA" ? "Barista" : "Kitchen"}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoTarget(prod);
                            setPhotoUrlDraft(prod.imageUrl || "");
                          }}
                          className="px-2 py-0.5 rounded-full bg-blue-500/10 text-[#2563EB] dark:text-[#F5B800] dark:bg-[#F5B800]/10 font-bold inline-flex items-center gap-1 hover:brightness-110 transition"
                        >
                          <ImageIcon className="w-3 h-3" />
                          Edit Photo
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Availability Pill */}
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleAvailability(prod, !prod.isAvailable)
                    }
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 transition ${
                      prod.isAvailable
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/25"
                        : "bg-rose-500 text-white hover:bg-rose-600"
                    }`}
                  >
                    {prod.isAvailable ? "Active on Menu" : "Sold Out (86)"}
                  </button>
                </div>

                {/* Variants & Prices */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {prod.variants.map((v) => {
                    const draftVal = priceDrafts[v.id] ?? String(v.price);
                    const isDirty = parseFloat(draftVal) !== v.price;
                    const isSaving = savingVariantId === v.id;

                    return (
                      <div
                        key={v.id}
                        className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F172A] dark:text-white truncate">
                            {v.label}
                          </div>
                          <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                            {v.size} · {v.temp}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono font-bold text-[#64748B] dark:text-[#94A3B8]">
                            ₱
                          </span>
                          <input
                            type="number"
                            step="1"
                            min="1"
                            value={draftVal}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [v.id]: e.target.value,
                              }))
                            }
                            className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 font-mono font-bold text-right text-[#0F172A] dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
                          />
                          <button
                            type="button"
                            disabled={!isDirty || isSaving}
                            onClick={() =>
                              handleSavePrice(v.id, prod.name, v.label)
                            }
                            className={`px-2.5 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 transition ${
                              isDirty
                                ? "bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-[#080C18] shadow-sm"
                                : "bg-slate-200 dark:bg-white/10 text-[#64748B] dark:text-[#94A3B8] opacity-60 cursor-default"
                            }`}
                          >
                            <Check className="w-3 h-3" />
                            {isSaving ? "..." : "Save"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Footer */}
      {!isLoading && filteredProducts.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B] dark:text-[#94A3B8] shadow-sm">
          <span>
            Showing{" "}
            <strong className="text-[#0F172A] dark:text-white font-mono">
              {(safePage - 1) * ITEMS_PER_PAGE + 1}–
              {Math.min(safePage * ITEMS_PER_PAGE, filteredProducts.length)}
            </strong>{" "}
            of{" "}
            <strong className="text-[#0F172A] dark:text-white font-mono">
              {filteredProducts.length}
            </strong>{" "}
            menu items
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080C18] font-semibold text-[#0F172A] dark:text-white disabled:opacity-40 hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
            >
              Previous
            </button>
            <span className="font-mono text-[11px] px-2">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080C18] font-semibold text-[#0F172A] dark:text-white disabled:opacity-40 hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Slide-Over Drawer: Add Menu Item */}
      {isAddDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#0F172A] h-full shadow-2xl border-l border-slate-200 dark:border-white/10 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <div>
                <h2 className="font-sans font-extrabold text-lg text-[#0F172A] dark:text-white">
                  Add New Menu Item
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Publishes immediately to POS and customer menu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddDrawerOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleAddProduct}
              className="p-6 space-y-4 overflow-y-auto flex-1 text-xs"
            >
              <div className="space-y-1.5">
                <label className="font-bold text-[#0F172A] dark:text-slate-200 block">
                  Item Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Iced Sea Salt Oat Latte"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="font-bold text-[#0F172A] dark:text-slate-200 block">
                    Category
                  </label>
                  <select
                    value={newCategoryId}
                    onChange={(e) => setNewCategoryId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-[#0F172A] dark:text-slate-200 block">
                    Prep Station
                  </label>
                  <select
                    value={newStation}
                    onChange={(e) =>
                      setNewStation(e.target.value as "BARISTA" | "KITCHEN")
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                  >
                    <option value="BARISTA">Barista Bar</option>
                    <option value="KITCHEN">Kitchen</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#0F172A] dark:text-slate-200 block">
                  Starting Price (₱)
                </label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#0F172A] dark:text-slate-200 block">
                  Menu Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Short tasting notes or ingredients for guests..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#0F172A] dark:text-slate-200 block">
                  Photo Path or URL (Optional)
                </label>
                <input
                  type="text"
                  placeholder="/images/menu/spanish-latte.jpg"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono"
                />
              </div>

              <div className="pt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddDrawerOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAdding}
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-[#080C18] font-bold disabled:opacity-50"
                >
                  {isAdding ? "Publishing..." : "Publish Menu Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Product Photo */}
      {photoTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <div>
                <h3 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-white">
                  Update Photo — {photoTarget.name}
                </h3>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  Enter a local menu photo path or hosted image URL.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePhoto} className="p-5 space-y-4 text-xs">
              <div className="flex items-center justify-center h-44 rounded-2xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 overflow-hidden">
                {photoUrlDraft.trim() ? (
                  <img
                    src={photoUrlDraft.trim()}
                    alt={photoTarget.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="text-center text-[#64748B] dark:text-[#94A3B8] space-y-1">
                    <ImageIcon className="w-7 h-7 mx-auto opacity-40" />
                    <div>No photo preview</div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#0F172A] dark:text-slate-200 block">
                  Image Path / URL
                </label>
                <input
                  type="text"
                  value={photoUrlDraft}
                  onChange={(e) => setPhotoUrlDraft(e.target.value)}
                  placeholder="/images/menu/spanish-latte.jpg"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPhotoTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPhoto}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-[#080C18] font-bold disabled:opacity-50"
                >
                  {isSavingPhoto ? "Saving..." : "Save Photo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
