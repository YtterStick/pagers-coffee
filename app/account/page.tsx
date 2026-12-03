"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Coffee,
  Copy,
  GraduationCap,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
  User,
  Wifi,
} from "lucide-react";
import { CustomerShell } from "@/components/CustomerShell";
import { useCustomerAuth } from "@/components/CustomerAuthProvider";
import { useCustomerCart } from "@/components/CustomerCartProvider";
import { formatPhp } from "@/lib/ph-tax";
import { STAMPS_PER_REWARD } from "@/lib/customer-stamps";
import type { OrderRecord } from "@/lib/store";
import type { SeedModifier, SeedProduct } from "@/prisma/seed-data";

export default function CustomerAccountPage() {
  const router = useRouter();
  const {
    customer,
    savedAddresses,
    orders,
    isLoading,
    refreshCustomer,
  } = useCustomerAuth();
  const {
    addItem,
    setCartDrawerOpen,
    setAddressModalOpen,
    deleteAddress,
  } = useCustomerCart();

  const [nameInput, setNameInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedWifiCode, setCopiedWifiCode] = useState<string | null>(null);

  useEffect(() => {
    if (customer) {
      setNameInput(customer.name);
      setPhoneInput(customer.phone || "");
    }
  }, [customer]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    const res = await fetch("/api/customer/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPDATE_PROFILE",
        name: nameInput,
        phone: phoneInput || undefined,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      await refreshCustomer();
      setStatusMessage("Profile details updated.");
    } else {
      setStatusMessage(data.error || "Unable to update profile.");
    }
  };

  const handleReorderOrder = async (ord: OrderRecord) => {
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
          "Items from this order are currently unavailable. Browse /menu to customize a fresh drink."
        );
      }
    } catch {
      router.push("/menu");
    }
  };

  const handleCopyWifi = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedWifiCode(code);
    setTimeout(() => setCopiedWifiCode(null), 2000);
  };

  return (
    <CustomerShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        {isLoading ? (
          <div className="h-48 rounded-3xl bg-white/70 dark:bg-[#131B2E]/70 animate-pulse" />
        ) : !customer ? (
          <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/10 p-10 text-center space-y-4">
            <User className="w-10 h-10 mx-auto text-[#2563EB] dark:text-[#F5B800]" />
            <h1 className="font-sans font-extrabold text-2xl text-[#0F172A] dark:text-[#F4F6FA]">
              Sign in to view your account
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-md mx-auto">
              Access your 8-cup digital stamp card, one-time student
              verification, saved delivery addresses, and 1-tap order history.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                href="/login?next=/account"
                className="px-6 py-2.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] text-xs font-extrabold"
              >
                Sign In
              </Link>
              <Link
                href="/signup?next=/account"
                className="px-6 py-2.5 rounded-full border border-slate-200 dark:border-blue-400/20 text-xs font-bold"
              >
                Create Account
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-sans font-extrabold text-3xl text-[#0F172A] dark:text-[#F4F6FA]">
                  {customer.name}
                </h1>
                <p className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                  {customer.email || customer.phone} ·{" "}
                  {customer.lifetimeStamps} TOTAL CUPS STAMPED
                </p>
              </div>
              <Link
                href="/menu"
                className="px-5 py-2.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] text-xs font-extrabold shadow-xs"
              >
                Order Now
              </Link>
            </div>

            {statusMessage && (
              <div className="rounded-2xl bg-[#2563EB]/15 border border-[#2563EB]/30 px-4 py-3 text-xs font-semibold text-[#0F172A] dark:text-[#F4F6FA]">
                {statusMessage}
              </div>
            )}

            {/* Collectible Cobalt-to-Navy 8-Cup Stamp Card */}
            <section className="rounded-3xl bg-gradient-to-br from-[#1E3A8A] via-[#131B2E] to-[#080C18] border border-blue-400/25 p-6 space-y-4 text-[#F4F6FA] shadow-xl">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-sans font-extrabold text-base text-white">
                    8-Cup Stamp Card ({customer.stampCount}/{STAMPS_PER_REWARD})
                  </h2>
                  <p className="text-xs text-slate-300">
                    {customer.freeDrinkVouchers > 0
                      ? `${customer.freeDrinkVouchers} Free Drink voucher ready at checkout`
                      : `${
                          STAMPS_PER_REWARD - customer.stampCount
                        } paid drinks away from a free beverage`}
                  </p>
                </div>
                <Link
                  href="/rewards"
                  className="text-xs font-mono font-bold text-[#F5B800] hover:underline"
                >
                  View Perks →
                </Link>
              </div>
              <div className="grid grid-cols-8 gap-2">
                {Array.from({ length: STAMPS_PER_REWARD }).map((_, idx) => {
                  const filled = idx < customer.stampCount;
                  return (
                    <div
                      key={idx}
                      className={`h-12 rounded-xl border flex items-center justify-center transition ${
                        filled
                          ? "bg-[#F5B800] border-[#F5B800] text-[#0B1020] shadow-md"
                          : "bg-[#080C18]/80 border-blue-400/20 text-[#94A3B8]/60"
                      }`}
                    >
                      <Coffee className="w-4 h-4" />
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Profile & One-Time Student Verification */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <form
                onSubmit={handleSaveProfile}
                className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/10 p-6 space-y-4 text-xs"
              >
                <div className="flex items-center gap-2 font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
                  <User className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
                  <span>Profile Details</span>
                </div>
                <div className="space-y-1.5">
                  <label className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    Username / Full Name (For Pickup &amp; Delivery)
                  </label>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="0917 000 0000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 font-mono focus:outline-none focus:border-[#2563EB] tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold transition"
                >
                  Save Profile
                </button>
              </form>

              <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/10 p-6 space-y-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
                    <GraduationCap className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
                    <span>Smile Card &amp; Student Perk</span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#2563EB]/15 text-[#2563EB] dark:text-[#F5B800] text-[11px] font-bold">
                    In-Store Only
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 space-y-2">
                  <div className="font-bold text-[#0F172A] dark:text-[#F4F6FA]">
                    ₱30 OFF Large Drinks &amp; Pager&apos;s Day B1T1
                  </div>
                  <p className="text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                    Our Smile Card &amp; Student discount is available
                    exclusively at our physical store. Simply present your valid
                    School ID at our 2F GV Square, Lagro counter to upgrade your
                    Smile Card.
                  </p>
                </div>
              </div>
            </div>

            {/* Saved Delivery Addresses */}
            <section className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/10 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
                  <MapPin className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
                  <span>Saved Delivery Addresses</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAddressModalOpen(true)}
                  className="px-4 py-1.5 rounded-full border border-slate-200 dark:border-blue-400/20 hover:border-[#2563EB] text-xs font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Address
                </button>
              </div>

              {savedAddresses.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  No saved addresses yet. Add your Casa Milan / Lagro / Fairview
                  address for faster delivery checkout.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {savedAddresses.map((addr) => (
                    <div
                      key={addr.id}
                      className="p-4 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="font-bold text-[#0F172A] dark:text-[#F4F6FA]">
                          {addr.label} · {addr.barangayZone}
                        </div>
                        <p className="text-[#64748B] dark:text-[#94A3B8]">
                          {addr.streetAddress}
                        </p>
                        <p className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {addr.contactPhone}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteAddress(addr.id)}
                        className="p-1.5 rounded-full hover:bg-rose-500/10 text-[#64748B] hover:text-[#F43F5E]"
                        aria-label={`Remove ${addr.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Order History & Study Wi-Fi Codes */}
            <section className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/10 p-6 space-y-4">
              <div className="flex items-center gap-2 font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
                <Clock className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
                <span>Order History ({orders.length})</span>
              </div>

              {orders.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Your past orders and Study Wi-Fi vouchers will appear here.
                </p>
              ) : (
                <div className="space-y-3">
                  {orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-4 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-extrabold text-sm text-[#0F172A] dark:text-[#F5B800]">
                            #{ord.orderCode}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 font-mono text-[10px] font-bold">
                            {ord.channel.replace(/_/g, " ")}
                          </span>
                          <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            {ord.status.replace(/_/g, " ")}
                          </span>
                        </div>
                        <div className="font-mono font-extrabold text-sm tabular-nums text-[#0F172A] dark:text-[#F4F6FA]">
                          {formatPhp(ord.grandTotal)}
                        </div>
                      </div>

                      <div className="text-[#64748B] dark:text-[#94A3B8]">
                        {ord.items
                          .map((i) => `${i.quantity}x ${i.productName}`)
                          .join(", ")}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {ord.wifiVoucherCode && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyWifi(ord.wifiVoucherCode!)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[#10B981] font-mono text-[11px] font-bold"
                            >
                              <Wifi className="w-3 h-3" />
                              <span>Wi-Fi: {ord.wifiVoucherCode}</span>
                              <Copy className="w-3 h-3" />
                              {copiedWifiCode === ord.wifiVoucherCode && (
                                <span className="font-sans">Copied</span>
                              )}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleReorderOrder(ord)}
                            className="px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-blue-400/20 hover:border-[#2563EB] font-bold inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" /> Reorder
                          </button>
                          <Link
                            href={`/track/${ord.orderCode}`}
                            className="px-3.5 py-1.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold"
                          >
                            Track
                          </Link>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </CustomerShell>
  );
}
