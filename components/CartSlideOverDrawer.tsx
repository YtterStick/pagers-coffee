"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bike,
  CheckCircle2,
  Lock,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useCustomerCart } from "./CustomerCartProvider";
import { useCustomerAuth } from "./CustomerAuthProvider";
import { formatPhp } from "@/lib/ph-tax";

const MEMBER_VOUCHERS = [
  { code: "PAGERSDAY", label: "PAGERSDAY (-₱35 Large)" },
  { code: "NIGHTSTUDY", label: "NIGHTSTUDY (-₱40 ≥₱300)" },
];

export function CartSlideOverDrawer() {
  const router = useRouter();
  const {
    items,
    updateQty,
    removeItem,
    clearCart,
    cartDrawerOpen,
    setCartDrawerOpen,
    totalCount,
    itemsSubtotal,
    promoCode,
    setPromoCode,
  } = useCustomerCart();
  const { customer } = useCustomerAuth();

  if (!cartDrawerOpen) return null;

  const handleCheckout = () => {
    setCartDrawerOpen(false);
    router.push("/checkout");
  };

  const deliveryProgressPct = Math.min(
    100,
    Math.round((itemsSubtotal / 500) * 100)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Your Order Bag"
    >
      <div
        className="flex-1"
        onClick={() => setCartDrawerOpen(false)}
        aria-hidden="true"
      />
      <aside className="w-full max-w-md h-full bg-[#F6F7FB] dark:bg-[#0B1020] border-l border-slate-200 dark:border-blue-400/20 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 dark:border-blue-400/15 flex items-center justify-between bg-white dark:bg-[#131B2E]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
            </div>
            <div>
              <h2 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
                Your Order Bag
              </h2>
              <p className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                {totalCount} {totalCount === 1 ? "ITEM" : "ITEMS"} · CHOOSE
                PICK-UP OR DELIVERY NEXT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-[#F43F5E] px-2 py-1"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setCartDrawerOpen(false)}
              className="w-9 h-9 rounded-full border border-slate-200 dark:border-blue-400/20 bg-[#EEF2F9] dark:bg-[#080C18] flex items-center justify-center hover:border-[#2563EB] transition"
              aria-label="Close bag drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Free Local Delivery Progress Meter */}
        {items.length > 0 && (
          <div className="px-6 py-3 bg-[#080C18] border-b border-blue-400/20 space-y-1.5 text-[11px] font-mono">
            <div className="flex items-center justify-between text-slate-300">
              <span className="flex items-center gap-1.5 font-semibold">
                <Bike className="w-3.5 h-3.5 text-[#F5B800]" />
                {itemsSubtotal >= 500
                  ? "Unlocked: Free Local Rider Delivery!"
                  : `Add ${formatPhp(500 - itemsSubtotal)} for Free Local Delivery`}
              </span>
              <span className="text-[#F5B800] font-bold">
                {deliveryProgressPct}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[#131B2E] overflow-hidden">
              <div
                style={{ width: `${deliveryProgressPct}%` }}
                className="h-full bg-[#F5B800] transition-all duration-300"
              />
            </div>
          </div>
        )}

        {/* Item List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 flex items-center justify-center shadow-inner">
                <ShoppingBag className="w-7 h-7 text-[#2563EB] dark:text-[#F5B800]" />
              </div>
              <div className="space-y-1">
                <p className="font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
                  Your bag is empty
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-xs mx-auto">
                  Explore our espresso bar, Kyoto Uji matcha, and kitchen
                  savories to get started.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                className="px-6 py-2.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] text-xs font-extrabold shadow-md"
              >
                Browse Menu
              </button>
            </div>
          ) : (
            <>
              {items.map((item) => {
                const modSum = item.modifiers.reduce(
                  (s, m) => s + m.priceDelta,
                  0
                );
                const lineTotal =
                  (item.variant.price + modSum) * item.quantity;

                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 space-y-3 shadow-xs"
                  >
                    <div className="flex items-start gap-3">
                      {item.product.imageUrl && (
                        <img
                          src={item.product.imageUrl}
                          alt={item.product.name}
                          className="w-14 h-14 rounded-xl object-cover shrink-0 bg-[#EEF2F9] dark:bg-[#080C18]"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-sans font-extrabold text-sm text-[#0F172A] dark:text-[#F4F6FA] truncate">
                            {item.product.name}
                          </h3>
                          <span className="font-mono font-extrabold text-sm text-[#0F172A] dark:text-[#F5B800] tabular-nums shrink-0">
                            {formatPhp(lineTotal)}
                          </span>
                        </div>
                        <p className="text-xs font-mono text-[#2563EB] dark:text-blue-400 font-bold mt-0.5">
                          {item.variant.label} · {formatPhp(item.variant.price)}
                        </p>
                        {item.modifiers.length > 0 && (
                          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1">
                            {item.modifiers
                              .map((m) =>
                                m.priceDelta > 0
                                  ? `${m.name} (+₱${m.priceDelta})`
                                  : m.name
                              )
                              .join(" · ")}
                          </p>
                        )}
                        {item.notes && (
                          <p className="text-[11px] italic text-[#64748B] dark:text-[#94A3B8] mt-1">
                            &ldquo;{item.notes}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-blue-400/10">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, -1)}
                          className="w-8 h-8 rounded-full border border-slate-200 dark:border-blue-400/20 bg-[#EEF2F9] dark:bg-[#080C18] flex items-center justify-center hover:border-[#2563EB] transition"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono text-xs font-extrabold w-6 text-center tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, 1)}
                          className="w-8 h-8 rounded-full border border-slate-200 dark:border-blue-400/20 bg-[#EEF2F9] dark:bg-[#080C18] flex items-center justify-center hover:border-[#2563EB] transition"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-[#F43F5E] flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Member-Only Vouchers inside Bag Drawer */}
              {customer ? (
                <div className="p-3.5 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-[#F5B800]" />
                      <span>Your Member Vouchers</span>
                    </span>
                    {promoCode && (
                      <button
                        type="button"
                        onClick={() => setPromoCode("")}
                        className="font-mono text-[10px] text-[#F43F5E] hover:underline"
                      >
                        Remove ({promoCode})
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {MEMBER_VOUCHERS.map((chip) => {
                      const active = promoCode === chip.code;
                      return (
                        <button
                          key={chip.code}
                          type="button"
                          onClick={() =>
                            setPromoCode(active ? "" : chip.code)
                          }
                          className={`px-3 py-1.5 rounded-full font-mono text-[10px] font-bold border transition flex items-center gap-1 ${
                            active
                              ? "bg-[#2563EB] text-white border-[#2563EB]"
                              : "bg-white dark:bg-[#131B2E] border-slate-200 dark:border-blue-400/20 hover:border-[#F5B800]"
                          }`}
                        >
                          {active ? (
                            <CheckCircle2 className="w-3 h-3 text-[#10B981]" />
                          ) : (
                            <Tag className="w-3 h-3 text-[#F5B800]" />
                          )}
                          <span>{chip.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
                    <Lock className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800] shrink-0" />
                    <span>Join free to unlock member vouchers &amp; stamps.</span>
                  </div>
                  <Link
                    href="/signup?next=/checkout"
                    onClick={() => setCartDrawerOpen(false)}
                    className="px-3 py-1 rounded-full bg-[#F5B800] text-[#0B1020] font-extrabold text-[11px] shrink-0"
                  >
                    Join Now
                  </Link>
                </div>
              )}
            </>
          )}
        </div>

        {/* Sticky Footer */}
        {items.length > 0 && (
          <div className="p-6 border-t border-slate-200 dark:border-blue-400/15 bg-white dark:bg-[#131B2E] space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Subtotal (Vouchers applied at checkout)
              </span>
              <span className="font-mono font-extrabold text-2xl text-[#0F172A] dark:text-[#F5B800] tabular-nums">
                {formatPhp(itemsSubtotal)}
              </span>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleCheckout}
                className="w-full py-3.5 px-5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-sm flex items-center justify-center gap-2 transition shadow-lg"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <Link
                href="/cart"
                onClick={() => setCartDrawerOpen(false)}
                className="block text-center text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] hover:text-[#2563EB] dark:hover:text-[#F5B800] transition py-1"
              >
                View Full Basket Page
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
