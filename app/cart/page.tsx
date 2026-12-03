"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  Tag,
  Wifi,
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  Lock,
  Ticket,
  Check,
} from "lucide-react";
import { CustomerShell } from "@/components/CustomerShell";
import { useCustomerCart } from "@/components/CustomerCartProvider";
import { useCustomerAuth } from "@/components/CustomerAuthProvider";
import { calculateOrderPricing, formatPhp } from "@/lib/ph-tax";
import { evaluatePromoCode } from "@/lib/promos";

const MEMBER_VOUCHERS = [
  { code: "PAGERSDAY", label: "₱35 OFF Large Espresso or Matcha" },
  { code: "NIGHTSTUDY", label: "₱40 OFF orders ₱300+" },
  { code: "CASAMILAN10", label: "10% OFF local order" },
];

export default function CustomerCartPage() {
  const {
    items,
    updateQty,
    removeItem,
    clearCart,
    promoCode,
    setPromoCode,
  } = useCustomerCart();
  const { customer } = useCustomerAuth();

  const { pricing, promoEval } = useMemo(() => {
    const activeCode = customer ? promoCode : "";
    const pEval = evaluatePromoCode(
      activeCode,
      items.map((c) => ({
        productId: c.product.id,
        categoryId: c.product.categoryId,
        productName: c.product.name,
        size: c.variant.size,
        prepStation: c.variant.prepStation,
        lineTotal:
          (c.variant.price +
            c.modifiers.reduce((s, m) => s + m.priceDelta, 0)) *
          c.quantity,
      }))
    );

    const calc = calculateOrderPricing({
      items: items.map((c) => ({
        id: c.id,
        name: c.product.name,
        unitPrice: c.variant.price,
        modifierTotal: c.modifiers.reduce((s, m) => s + m.priceDelta, 0),
        quantity: c.quantity,
      })),
      promoDiscountPhp: pEval.isValid ? pEval.discountPhp : 0,
      promoCode: pEval.isValid ? pEval.code : undefined,
      deliveryFeePhp: 0,
    });

    return {
      pricing: calc,
      promoEval: pEval,
    };
  }, [items, promoCode, customer]);

  return (
    <CustomerShell>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/menu"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#64748B] dark:text-[#94A3B8] hover:text-[#2563EB] dark:hover:text-[#F5B800] transition"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Menu
          </Link>
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="text-xs font-semibold text-[#64748B] hover:text-[#F43F5E] flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear Bag
            </button>
          )}
        </div>

        <h1 className="font-sans font-extrabold text-2xl sm:text-3xl text-[#0F172A] dark:text-[#F4F6FA]">
          Your Order Bag
        </h1>

        {items.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/10 p-12 text-center space-y-4">
            <ShoppingBag className="w-10 h-10 mx-auto text-[#2563EB] dark:text-[#F5B800] opacity-80" />
            <div className="font-sans font-extrabold text-lg text-[#0F172A] dark:text-[#F4F6FA]">
              Your bag is empty
            </div>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-xs mx-auto">
              Add signature iced lattes, Kyoto Uji matcha, or kitchen savories
              from the menu.
            </p>
            <Link
              href="/menu"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] text-xs font-extrabold transition"
            >
              Browse Menu
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Items */}
            <div className="space-y-3">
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
                    className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3.5">
                      {item.product.imageUrl && (
                        <img
                          src={item.product.imageUrl}
                          alt={item.product.name}
                          className="w-16 h-16 rounded-xl object-cover shrink-0 bg-[#EEF2F9] dark:bg-[#080C18]"
                        />
                      )}
                      <div className="space-y-1">
                        <div className="font-sans font-bold text-sm text-[#0F172A] dark:text-[#F4F6FA]">
                          {item.product.name}
                        </div>
                        <div className="text-xs font-mono font-bold text-[#2563EB] dark:text-blue-400">
                          {item.variant.label} · {formatPhp(item.variant.price)}
                        </div>
                        {item.modifiers.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {item.modifiers.map((m, idx) => (
                              <span
                                key={`${m.id}-${idx}`}
                                className="px-2 py-0.5 rounded-full bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 text-[11px]"
                              >
                                {m.name}
                                {m.priceDelta > 0 ? ` (+₱${m.priceDelta})` : ""}
                              </span>
                            ))}
                          </div>
                        )}
                        {item.notes && (
                          <div className="text-[11px] italic text-[#64748B] dark:text-[#94A3B8]">
                            &ldquo;{item.notes}&rdquo;
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, -1)}
                          className="w-8 h-8 rounded-full border border-slate-200 dark:border-blue-400/15 bg-[#EEF2F9] dark:bg-[#080C18] flex items-center justify-center hover:border-[#2563EB]"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono font-bold w-5 text-center tabular-nums text-xs">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, 1)}
                          className="w-8 h-8 rounded-full border border-slate-200 dark:border-blue-400/15 bg-[#EEF2F9] dark:bg-[#080C18] flex items-center justify-center hover:border-[#2563EB]"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="font-mono font-bold text-sm w-20 text-right tabular-nums text-[#0F172A] dark:text-[#F5B800]">
                        {formatPhp(lineTotal)}
                      </span>

                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="p-2 text-[#64748B] hover:text-[#F43F5E] rounded-full"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Member Vouchers */}
            <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/10 p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <label className="font-bold flex items-center gap-1.5 text-[#0F172A] dark:text-[#F4F6FA]">
                  <Ticket className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                  <span>Your Member Vouchers</span>
                </label>
                {customer && promoCode && (
                  <button
                    type="button"
                    onClick={() => setPromoCode("")}
                    className="text-[11px] font-bold text-[#64748B] hover:text-[#F43F5E]"
                  >
                    Remove
                  </button>
                )}
              </div>

              {customer ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    {MEMBER_VOUCHERS.map((v) => {
                      const isApplied =
                        promoCode.trim().toUpperCase() === v.code;
                      return (
                        <button
                          key={v.code}
                          type="button"
                          onClick={() =>
                            setPromoCode(isApplied ? "" : v.code)
                          }
                          className={`px-3.5 py-2 rounded-xl text-[11px] font-bold border transition inline-flex items-center gap-1.5 ${
                            isApplied
                              ? "bg-[#2563EB] text-white border-[#2563EB]"
                              : "bg-[#EEF2F9] dark:bg-[#080C18] border-slate-200 dark:border-blue-400/15 text-[#0F172A] dark:text-[#F4F6FA] hover:border-[#2563EB]"
                          }`}
                        >
                          {isApplied ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Tag className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                          )}
                          <span className="font-mono">{v.code}</span>
                          <span className="opacity-80 font-sans">
                            · {v.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {promoCode.trim() && !promoEval.isValid && promoEval.reason && (
                    <div className="text-[11px] font-semibold text-[#F59E0B] flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{promoEval.reason}</span>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-3.5 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
                    <Lock className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800] shrink-0" />
                    <span>
                      Vouchers (₱35 OFF Pager&apos;s Day, ₱40 OFF Study Bundle)
                      are available for members.
                    </span>
                  </div>
                  <Link
                    href="/signup?next=/cart"
                    className="px-4 py-2 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-[11px] transition shrink-0"
                  >
                    Join Now
                  </Link>
                </div>
              )}
            </div>

            {/* Summary */}
            <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/10 p-5 space-y-2.5 text-xs">
              <div className="flex justify-between text-[#64748B] dark:text-[#94A3B8]">
                <span>Items Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatPhp(pricing.grossSubtotal)}
                </span>
              </div>
              {pricing.promoDiscountAmount > 0 && (
                <div className="flex justify-between text-[#10B981] font-bold">
                  <span>Member Voucher ({promoEval.code})</span>
                  <span className="font-mono tabular-nums">
                    -{formatPhp(pricing.promoDiscountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#64748B] dark:text-[#94A3B8]">
                <span>Includes 12% VAT</span>
                <span className="font-mono tabular-nums">
                  {formatPhp(pricing.vatAmount)}
                </span>
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-blue-400/10 flex items-baseline justify-between">
                <span className="font-sans font-extrabold text-base">
                  Subtotal Estimate
                </span>
                <span className="font-mono font-extrabold text-xl text-[#0F172A] dark:text-[#F5B800] tabular-nums">
                  {formatPhp(pricing.grandTotal)}
                </span>
              </div>

              <div className="pt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span>
                  Visiting our 2F GV Square café? Ask our barista for 2-Hr
                  Study Hub Wi-Fi on in-store orders ₱150+.
                </span>
              </div>

              <Link
                href="/checkout"
                className="mt-4 w-full py-3.5 px-5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-sm flex items-center justify-center gap-2 transition shadow-md"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </CustomerShell>
  );
}
