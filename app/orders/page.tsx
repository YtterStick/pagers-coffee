"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Clock,
  Coffee,
  History,
  Lock,
  RotateCcw,
  ShoppingBag,
  Store,
  Bike,
  Car,
  Utensils,
} from "lucide-react";
import { CustomerShell } from "@/components/CustomerShell";
import { useCustomerAuth } from "@/components/CustomerAuthProvider";
import { useCustomerCart } from "@/components/CustomerCartProvider";
import { formatPhp } from "@/lib/ph-tax";
import type { OrderRecord } from "@/lib/store";
import type { RecentUsualItemDto } from "@/lib/customer-repo";
import type { SeedModifier, SeedProduct } from "@/prisma/seed-data";

export default function CustomerOrdersPage() {
  const router = useRouter();
  const { customer, orders, recentUsualItems, isLoading } = useCustomerAuth();
  const { addItem, setCartDrawerOpen } = useCustomerCart();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);

  const handleReorderUsual = async (usual: RecentUsualItemDto) => {
    setStatusMessage(null);
    setReorderingId(usual.key);
    try {
      const res = await fetch("/api/catalog");
      const catalog = await res.json();
      const products: SeedProduct[] = catalog.products || [];
      const allMods: SeedModifier[] = (catalog.modifierGroups || []).flatMap(
        (g: { modifiers: SeedModifier[] }) => g.modifiers
      );
      const prod = products.find((p) => p.id === usual.productId);
      const variant = prod?.variants.find((v) => v.id === usual.variantId);
      if (!prod || !variant || !variant.isAvailable || !prod.isAvailable) {
        setStatusMessage("This item is currently unavailable.");
        return;
      }
      const mods = usual.modifierIds
        .map((mid) => allMods.find((m) => m.id === mid))
        .filter((m): m is SeedModifier => Boolean(m && m.isAvailable));

      addItem({
        product: prod,
        variant,
        modifiers: mods,
        quantity: 1,
        notes: usual.notes || "",
      });
      setCartDrawerOpen(true);
    } catch {
      router.push("/menu");
    } finally {
      setReorderingId(null);
    }
  };

  const handleReorderOrder = async (ord: OrderRecord) => {
    setStatusMessage(null);
    setReorderingId(ord.id);
    try {
      const res = await fetch("/api/catalog");
      const catalog = await res.json();
      const products: SeedProduct[] = catalog.products || [];
      const allMods: SeedModifier[] = (catalog.modifierGroups || []).flatMap(
        (g: { modifiers: SeedModifier[] }) => g.modifiers
      );

      let added = 0;
      for (const item of ord.items) {
        const prod = products.find((p) =>
          p.variants.some((v) => v.id === item.variantId)
        );
        const variant = prod?.variants.find((v) => v.id === item.variantId);
        if (!prod || !variant || !variant.isAvailable || !prod.isAvailable)
          continue;

        const mods = item.modifiers
          .map((im) => allMods.find((m) => m.id === im.modifierId))
          .filter((m): m is SeedModifier => Boolean(m && m.isAvailable));

        addItem({
          product: prod,
          variant,
          modifiers: mods,
          quantity: item.quantity,
          notes: item.notes || "",
        });
        added += 1;
      }

      if (added > 0) {
        setCartDrawerOpen(true);
      } else {
        setStatusMessage(
          "Items from this order are currently unavailable. Browse the menu for fresh options."
        );
      }
    } catch {
      router.push("/menu");
    } finally {
      setReorderingId(null);
    }
  };

  const renderChannelIcon = (channel: string) => {
    const cls = "w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]";
    if (channel === "DELIVERY") return <Bike className={cls} />;
    if (channel === "CURBSIDE") return <Car className={cls} />;
    if (channel === "DINE_IN") return <Utensils className={cls} />;
    return <Store className={cls} />;
  };

  const getStatusBadgeClasses = (status: string) => {
    if (status === "COMPLETED" || status === "READY") {
      return "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-[#10B981]";
    }
    if (status === "CANCELLED" || status === "VOIDED") {
      return "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-[#F43F5E]";
    }
    if (status === "PENDING_VERIFICATION") {
      return "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-[#F5B800]";
    }
    return "bg-blue-50 dark:bg-[#2563EB]/20 text-[#2563EB] dark:text-blue-300";
  };

  return (
    <CustomerShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-sans font-extrabold text-2xl sm:text-3xl text-[#0F172A] dark:text-[#F4F6FA]">
              Order History
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8]">
              View your past orders, track active drinks, and reorder your
              favorites in one tap.
            </p>
          </div>
          <Link
            href="/menu"
            className="px-5 py-2.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs inline-flex items-center gap-1.5 transition"
          >
            <Coffee className="w-4 h-4" />
            <span>Browse Menu</span>
          </Link>
        </div>

        {statusMessage && (
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs font-semibold text-amber-800 dark:text-[#F5B800]">
            {statusMessage}
          </div>
        )}

        {isLoading ? (
          <div className="space-y-3">
            <div className="h-32 rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 animate-pulse" />
            <div className="h-44 rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 animate-pulse" />
          </div>
        ) : !customer ? (
          <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-10 text-center space-y-4 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-[#080C18] flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5 text-[#2563EB] dark:text-[#F5B800]" />
            </div>
            <div className="space-y-1">
              <h2 className="font-sans font-bold text-lg text-[#0F172A] dark:text-white">
                Join Pager&apos;s to View Order History
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-sm mx-auto">
                Create a free account with a username to save your past orders,
                reorder your usuals, and collect 8-cup stamps.
              </p>
            </div>
            <Link
              href="/signup?next=/orders"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs transition"
            >
              <span>Join Now</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Your Usuals Shelf */}
            {recentUsualItems.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
                  <h2 className="font-sans font-bold text-base text-[#0F172A] dark:text-white">
                    Your Usuals
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {recentUsualItems.slice(0, 6).map((usual) => (
                    <div
                      key={usual.key}
                      className="p-3.5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 flex items-center gap-3 shadow-xs"
                    >
                      {usual.imageUrl && (
                        <img
                          src={usual.imageUrl}
                          alt={usual.productName}
                          className="w-14 h-14 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-[#080C18]"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-xs text-[#0F172A] dark:text-white truncate">
                          {usual.productName}
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          {usual.variantLabel}
                        </div>
                        <div className="font-mono text-xs font-bold text-[#2563EB] dark:text-[#F5B800] mt-0.5">
                          {formatPhp(usual.unitPriceWithMods)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!usual.isAvailable || reorderingId === usual.key}
                        onClick={() => handleReorderUsual(usual)}
                        className="px-3 py-1.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] text-[11px] font-bold shrink-0 disabled:opacity-40 inline-flex items-center gap-1 transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>
                          {reorderingId === usual.key ? "..." : "Reorder"}
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Full Order History */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-sans font-bold text-base text-[#0F172A] dark:text-white">
                  Past &amp; Active Orders ({orders.length})
                </h2>
              </div>

              {orders.length === 0 ? (
                <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-10 text-center space-y-3">
                  <ShoppingBag className="w-8 h-8 mx-auto text-[#64748B] dark:text-[#94A3B8]" />
                  <div className="font-semibold text-sm text-[#0F172A] dark:text-white">
                    No orders yet
                  </div>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Once you place an order, it will show up here for easy
                    tracking and reordering.
                  </p>
                  <Link
                    href="/menu"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs"
                  >
                    <span>Order Your First Drink</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-4 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-white/10">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono font-bold text-sm text-[#0F172A] dark:text-white">
                            #{ord.orderCode}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${getStatusBadgeClasses(
                              ord.status
                            )}`}
                          >
                            {ord.status.replace(/_/g, " ")}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            {renderChannelIcon(ord.channel)}
                            <span>{ord.channel.replace(/_/g, " ")}</span>
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          <Clock className="w-3.5 h-3.5" />
                          <span>
                            {new Date(ord.createdAt).toLocaleString("en-PH", {
                              month: "short",
                              day: "numeric",
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5 text-xs">
                        {ord.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-[#0F172A] dark:text-white">
                                {item.quantity}× {item.productName}
                              </span>
                              <span className="text-[#64748B] dark:text-[#94A3B8]">
                                {" "}
                                ({item.variantLabel})
                              </span>
                              {item.modifiers.length > 0 && (
                                <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                  {item.modifiers
                                    .map((m) => m.modifierName)
                                    .join(", ")}
                                </div>
                              )}
                            </div>
                            <span className="font-mono text-xs font-semibold text-[#0F172A] dark:text-white shrink-0 tabular-nums">
                              {formatPhp(item.lineTotal)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mr-2">
                            Total
                          </span>
                          <span className="font-mono font-extrabold text-base text-[#0F172A] dark:text-[#F5B800] tabular-nums">
                            {formatPhp(ord.grandTotal)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <Link
                            href={`/track/${ord.orderCode}`}
                            className="px-4 py-2 rounded-full border border-slate-200 dark:border-white/15 hover:border-[#2563EB] dark:hover:border-[#F5B800] text-xs font-semibold text-[#0F172A] dark:text-white transition"
                          >
                            Track Order
                          </Link>
                          <button
                            type="button"
                            disabled={reorderingId === ord.id}
                            onClick={() => handleReorderOrder(ord)}
                            className="px-4 py-2 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs inline-flex items-center gap-1.5 transition disabled:opacity-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>
                              {reorderingId === ord.id
                                ? "Adding..."
                                : "Reorder"}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </CustomerShell>
  );
}
