"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Coffee, Image as ImageIcon, Plus, Save } from "lucide-react";
import { formatPhp } from "@/lib/ph-tax";
import type { SeedCategory, SeedProduct } from "@/prisma/seed-data";

export default function AdminMenuPriceEditorPage() {
  const [categories, setCategories] = useState<SeedCategory[]>([]);
  const [products, setProducts] = useState<SeedProduct[]>([]);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [imageDrafts, setImageDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  // Add Product Form
  const [newName, setNewName] = useState("");
  const [newCategoryId, setNewCategoryId] = useState("cat-espresso");
  const [newPrice, setNewPrice] = useState("165");
  const [newStation, setNewStation] = useState<"BARISTA" | "KITCHEN">(
    "BARISTA"
  );
  const [newDesc, setNewDesc] = useState("");
  const [newImageUrl, setNewImageUrl] = useState("");

  const loadCatalog = useCallback(async () => {
    const res = await fetch("/api/catalog");
    if (!res.ok) return;
    const data = await res.json();
    setCategories(data.categories || []);
    setProducts(data.products || []);
    const pDrafts: Record<string, string> = {};
    const imgDrafts: Record<string, string> = {};
    for (const p of data.products || []) {
      imgDrafts[p.id] = p.imageUrl || "";
      for (const v of p.variants || []) {
        pDrafts[v.id] = String(v.price);
      }
    }
    setPriceDrafts(pDrafts);
    setImageDrafts(imgDrafts);
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const handleSavePrice = async (variantId: string) => {
    const num = parseFloat(priceDrafts[variantId] || "0");
    if (isNaN(num) || num <= 0) return;

    const res = await fetch("/api/menu-admin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ variantId, newPrice: num }),
    });
    if (res.ok) {
      setMessage(
        `Updated price to ${formatPhp(num)} (logged to Audit Trail & menu cache revalidated).`
      );
      loadCatalog();
    }
  };

  const handleSaveImage = async (productId: string) => {
    const url = (imageDrafts[productId] || "").trim();
    const res = await fetch("/api/menu-admin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, imageUrl: url }),
    });
    if (res.ok) {
      setMessage(
        "Updated product photo URL (logged to Audit Trail & menu cache revalidated)."
      );
      loadCatalog();
    }
  };

  const handleToggleAvailability = async (
    productId: string,
    isAvailable: boolean
  ) => {
    await fetch("/api/catalog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "PRODUCT",
        targetId: productId,
        isAvailable,
      }),
    });
    loadCatalog();
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/menu-admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categoryId: newCategoryId,
        name: newName,
        description:
          newDesc || "Freshly prepared at Pager's Coffee House Lagro QC.",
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
      setNewName("");
      setNewDesc("");
      setNewImageUrl("");
      setMessage("Added new menu item and revalidated live menu!");
      loadCatalog();
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="font-sans font-extrabold text-2xl sm:text-3xl">
          Menu, Photos &amp; Price Management (Owner Only)
        </h1>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          Every price or photo change updates POS &amp; Digital Menu immediately
          and records an audit entry.
        </p>
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-matcha/15 border border-matcha text-matcha dark:text-green-400 text-xs font-bold">
          {message}
        </div>
      )}

      {/* Add Menu Item */}
      <form
        onSubmit={handleAddProduct}
        className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-3 text-xs"
      >
        <div className="font-sans font-extrabold text-base flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
          <span>Add New Menu Item</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input
            type="text"
            placeholder="Item Name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
            required
          />
          <select
            value={newCategoryId}
            onChange={(e) => setNewCategoryId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={newStation}
            onChange={(e) =>
              setNewStation(e.target.value as "BARISTA" | "KITCHEN")
            }
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
          >
            <option value="BARISTA">Barista KDS</option>
            <option value="KITCHEN">Kitchen KDS</option>
          </select>
          <input
            type="number"
            step="0.01"
            placeholder="Base Price (₱)"
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono font-bold"
            required
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal font-bold"
          >
            + Add Item
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            placeholder="Short customer-facing menu description..."
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
          />
          <input
            type="text"
            placeholder="Optional Image URL (e.g. /images/menu/spanish-latte.jpg)"
            value={newImageUrl}
            onChange={(e) => setNewImageUrl(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono"
          />
        </div>
      </form>

      {/* Variant Price & Photo Editor */}
      <div className="space-y-3">
        {products.map((prod) => (
          <div
            key={prod.id}
            className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-4 space-y-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {prod.imageUrl ? (
                  <img
                    src={prod.imageUrl}
                    alt={prod.name}
                    loading="lazy"
                    className="w-14 h-14 rounded-xl object-cover shrink-0 bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-slate-50 dark:bg-[#080C18] flex items-center justify-center shrink-0">
                    <Coffee className="w-5 h-5 text-[#2563EB] dark:text-[#F5B800]" />
                  </div>
                )}
                <div>
                  <span className="font-sans font-extrabold text-base block">
                    {prod.name}
                  </span>
                  <div className="flex items-center gap-1.5 mt-1">
                    <ImageIcon className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                    <input
                      type="text"
                      value={imageDrafts[prod.id] ?? ""}
                      onChange={(e) =>
                        setImageDrafts((prev) => ({
                          ...prev,
                          [prod.id]: e.target.value,
                        }))
                      }
                      placeholder="/images/menu/..."
                      className="w-56 sm:w-72 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveImage(prod.id)}
                      className="px-2.5 py-1 rounded-lg bg-pager-blue text-white font-bold text-[11px] flex items-center gap-1"
                    >
                      <Save className="w-3 h-3" /> Photo
                    </button>
                  </div>
                </div>
              </div>

              <button
                onClick={() =>
                  handleToggleAvailability(prod.id, !prod.isAvailable)
                }
                className={`px-3 py-1 rounded-lg font-bold ${
                  prod.isAvailable
                    ? "bg-matcha/15 text-matcha dark:text-green-400"
                    : "bg-red-500 text-white"
                }`}
              >
                {prod.isAvailable ? "Active on Menu" : "86 Sold Out"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {prod.variants.map((v) => (
                <div
                  key={v.id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold">{v.label}</div>
                    <div className="text-[10px] font-mono text-[#64748B] dark:text-[#F4F6FA]/50">
                      {v.sku}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="font-mono font-bold">₱</span>
                    <input
                      type="number"
                      step="1"
                      value={priceDrafts[v.id] ?? v.price}
                      onChange={(e) =>
                        setPriceDrafts((prev) => ({
                          ...prev,
                          [v.id]: e.target.value,
                        }))
                      }
                      className="w-16 px-2 py-1 rounded bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 font-mono font-bold text-right"
                    />
                    <button
                      onClick={() => handleSavePrice(v.id)}
                      className="p-1.5 rounded bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal"
                      title="Save Price"
                    >
                      <Save className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
