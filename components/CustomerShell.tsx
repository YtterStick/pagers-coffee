"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ShoppingBag,
  Sun,
  Moon,
  MapPin,
  Clock,
  Lock,
  Phone,
  User,
  Gift,
  LogOut,
  ChevronDown,
  Radio,
  UtensilsCrossed,
  X,
  Wifi,
} from "lucide-react";
import { useTheme } from "./ThemeProvider";
import { useCustomerCart } from "./CustomerCartProvider";
import { useCustomerAuth } from "./CustomerAuthProvider";
import { PagersLogo } from "./PagersLogo";
import { DeliveryAddressModal } from "./DeliveryAddressModal";
import { CartSlideOverDrawer } from "./CartSlideOverDrawer";
import { formatPhp } from "@/lib/ph-tax";

export function CustomerShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const { totalCount, itemsSubtotal, setCartDrawerOpen } = useCustomerCart();
  const { customer, orders, logoutCustomer } = useCustomerAuth();
  const hasActiveOrder = orders.some(
    (o) =>
      o.status === "PENDING_VERIFICATION" ||
      o.status === "NEW" ||
      o.status === "PREPARING" ||
      o.status === "READY" ||
      o.deliveryInfo?.riderStatus === "OUT_FOR_DELIVERY"
  );

  const [trackCode, setTrackCode] = useState("");
  const [showTrackInput, setShowTrackInput] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackCode.trim()) return;
    setShowTrackInput(false);
    router.push(`/track/${encodeURIComponent(trackCode.trim().toUpperCase())}`);
  };

  const handleSignOut = async () => {
    setUserMenuOpen(false);
    await logoutCustomer();
    router.refresh();
  };

  const initials = customer?.name
    ? customer.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "PG";

  const stamps = customer?.stampCount ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7FB] dark:bg-[#0B1020] text-[#0F172A] dark:text-[#F4F6FA]">
      {/* Clean Starbucks-Inspired Top Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-blue-400/15 bg-white/95 dark:bg-[#0B1020]/95 backdrop-blur-md">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 h-20 flex items-center justify-between gap-4">
          {/* Left: Brand Logo + Clean Uppercase Navigation (MENU · REWARDS · TRACK ORDER) */}
          <div className="flex items-center gap-8">
            <Link href="/menu" className="shrink-0">
              <PagersLogo size="md" />
            </Link>

            <nav
              aria-label="Primary Customer Navigation"
              className="hidden md:flex items-center gap-7 text-xs font-extrabold tracking-widest uppercase"
            >
              <Link
                href="/menu"
                className={`py-7 border-b-2 transition ${
                  pathname.startsWith("/menu")
                    ? "border-[#2563EB] dark:border-[#F5B800] text-[#2563EB] dark:text-[#F5B800]"
                    : "border-transparent text-[#0F172A] dark:text-[#F4F6FA] hover:text-[#2563EB] dark:hover:text-[#F5B800]"
                }`}
              >
                Menu
              </Link>
              <Link
                href="/rewards"
                className={`py-7 border-b-2 transition flex items-center gap-1.5 ${
                  pathname.startsWith("/rewards")
                    ? "border-[#2563EB] dark:border-[#F5B800] text-[#2563EB] dark:text-[#F5B800]"
                    : "border-transparent text-[#0F172A] dark:text-[#F4F6FA] hover:text-[#2563EB] dark:hover:text-[#F5B800]"
                }`}
              >
                <span>Rewards</span>
                {customer && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#2563EB]/15 dark:bg-[#F5B800]/20 text-[#2563EB] dark:text-[#F5B800] font-mono text-[10px] leading-none">
                    {stamps}/8
                  </span>
                )}
              </Link>
              <Link
                href="/orders"
                className={`py-7 border-b-2 transition ${
                  pathname.startsWith("/orders")
                    ? "border-[#2563EB] dark:border-[#F5B800] text-[#2563EB] dark:text-[#F5B800]"
                    : "border-transparent text-[#0F172A] dark:text-[#F4F6FA] hover:text-[#2563EB] dark:hover:text-[#F5B800]"
                }`}
              >
                Orders
              </Link>
              <Link
                href="/track"
                className={`py-7 border-b-2 transition uppercase tracking-widest inline-flex items-center gap-1.5 ${
                  pathname.startsWith("/track")
                    ? "border-[#2563EB] dark:border-[#F5B800] text-[#2563EB] dark:text-[#F5B800]"
                    : "border-transparent text-[#0F172A] dark:text-[#F4F6FA] hover:text-[#2563EB] dark:hover:text-[#F5B800]"
                }`}
              >
                {hasActiveOrder && (
                  <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                )}
                <span>Track Order</span>
              </Link>
            </nav>
          </div>

          {/* Right: Find Store / Location Pill, Theme Toggle, Bag & Sign in / Join Now */}
          <div className="flex items-center gap-3">
            <div className="hidden lg:flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F4F6FA] mr-1">
              <MapPin className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
              <span>2F GV Square, Lagro</span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-full border border-slate-200 dark:border-blue-400/20 bg-white dark:bg-[#131B2E] hover:border-[#2563EB] transition"
              aria-label="Toggle Midnight or Daytime mode"
              title={
                theme === "dark"
                  ? "Switch to Daytime Light Mode"
                  : "Switch to Midnight Mode"
              }
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-[#F5B800]" />
              ) : (
                <Moon className="w-4 h-4 text-[#0F172A]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="relative px-3.5 py-2 rounded-full border border-slate-200 dark:border-blue-400/20 bg-white dark:bg-[#131B2E] hover:border-[#2563EB] text-xs font-bold flex items-center gap-1.5 transition"
              aria-label="Open bag drawer"
            >
              <ShoppingBag className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
              <span className="hidden sm:inline">
                {totalCount > 0 ? formatPhp(itemsSubtotal) : "Bag"}
              </span>
              {totalCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#F5B800] text-[#0B1020] text-[10px] font-mono font-extrabold tabular-nums leading-none">
                  {totalCount}
                </span>
              )}
            </button>

            {customer ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((o) => !o)}
                  className="flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full border border-slate-200 dark:border-blue-400/20 bg-white dark:bg-[#131B2E] hover:border-[#2563EB] transition text-xs font-bold"
                >
                  <span className="w-7 h-7 rounded-full bg-[#2563EB] text-white text-[11px] font-extrabold flex items-center justify-center">
                    {initials}
                  </span>
                  <span className="hidden sm:inline max-w-[96px] truncate">
                    {customer.name.split(" ")[0]}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {userMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setUserMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/20 shadow-2xl py-2 z-50 text-xs">
                      <div className="px-4 py-3 border-b border-slate-100 dark:border-blue-400/10 space-y-1">
                        <div className="font-extrabold text-[#0F172A] dark:text-[#F4F6FA] truncate">
                          {customer.name}
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#2563EB] dark:text-[#F5B800]">
                          <span>{customer.stampCount}/8 CUPS</span>
                          <span>{customer.freeDrinkVouchers} FREE VOUCHER</span>
                        </div>
                      </div>
                      <Link
                        href="/orders"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-slate-100 dark:hover:bg-[#1A243D] transition font-semibold"
                      >
                        <Clock className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                        <span>Order History &amp; Usuals</span>
                      </Link>
                      <Link
                        href="/account"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-slate-100 dark:hover:bg-[#1A243D] transition font-semibold"
                      >
                        <User className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                        <span>My Account</span>
                      </Link>
                      <Link
                        href="/rewards"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-slate-100 dark:hover:bg-[#1A243D] transition font-semibold"
                      >
                        <Gift className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                        <span>8-Cup Stamp Card &amp; Promos</span>
                      </Link>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="w-full text-left flex items-center gap-2.5 px-4 py-2.5 text-[#F43F5E] hover:bg-slate-100 dark:hover:bg-[#1A243D] transition font-semibold"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <Link
                href="/signup"
                className="inline-flex px-5 py-2 rounded-full bg-[#0F172A] dark:bg-[#F5B800] text-white dark:text-[#0B1020] hover:opacity-90 text-xs font-extrabold transition shrink-0 shadow-xs"
              >
                Join Now
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full">{children}</main>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 dark:border-blue-400/15 bg-white dark:bg-[#080C18] mt-16 pb-28 md:pb-8">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 py-8 flex flex-col md:flex-row items-center justify-between gap-5 text-xs text-[#64748B] dark:text-[#94A3B8]">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-5">
            <span className="flex items-center gap-1.5 font-medium">
              <MapPin className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
              2nd Floor, GV Square, Casa Milan Subd., Commonwealth Ave, Lagro QC
            </span>
            <span className="flex items-center gap-1.5 font-mono tabular-nums">
              <Phone className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
              0961 379 2687
            </span>
            <span className="flex items-center gap-1.5 font-mono text-[#10B981]">
              <Clock className="w-3.5 h-3.5" />
              MON–SAT 09:00–03:00 · SUN CLOSED
            </span>
            <span className="flex items-center gap-1.5 font-mono">
              <Wifi className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
              SSID: Pagers_Study_5G
            </span>
          </div>

          <Link
            href="/staff/login"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-blue-400/20 bg-[#EEF2F9] dark:bg-[#131B2E] text-[11px] font-mono hover:border-[#2563EB] hover:text-[#2563EB] dark:hover:text-[#F5B800] transition"
          >
            <Lock className="w-3 h-3" />
            <span>Staff Terminal</span>
          </Link>
        </div>
      </footer>

      {/* Clean Track Order Modal (Light & Dark Mode Adaptive) */}
      {showTrackInput && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Track your order"
        >
          <div
            className="fixed inset-0"
            onClick={() => setShowTrackInput(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleTrackSubmit}
            className="relative z-10 w-full max-w-sm rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-sans font-bold text-base text-[#0F172A] dark:text-white">
                  Track Your Order
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                  Enter the order code from your receipt or confirmation screen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTrackInput(false)}
                className="p-1.5 rounded-full text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-white/10 transition"
                aria-label="Close track order modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                Order Code
              </label>
              <input
                type="text"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="e.g. PG-042"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-100/80 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono text-sm text-[#0F172A] dark:text-white font-semibold uppercase placeholder:normal-case placeholder:font-sans placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
                autoFocus
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowTrackInput(false)}
                className="px-4 py-2.5 rounded-full border border-slate-200 dark:border-white/15 text-xs font-semibold text-[#475569] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 px-5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs transition"
              >
                Track Order
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile-Only Floating Bottom Navigation Dock (Menu · Rewards · Track · Bag) */}
      <div className="md:hidden fixed bottom-4 inset-x-0 z-40 flex flex-col items-center px-4 pointer-events-none">
        <nav
          aria-label="Floating Customer Dock"
          className="pointer-events-auto px-2.5 py-2 rounded-full bg-white/95 dark:bg-[#131B2E]/95 backdrop-blur-2xl border border-slate-200 dark:border-blue-400/25 shadow-xl flex items-center gap-1 sm:gap-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F4F6FA]"
        >
          <Link
            href="/menu"
            className={`px-4 py-2 rounded-full flex items-center gap-1.5 transition ${
              pathname.startsWith("/menu")
                ? "bg-[#2563EB] text-white shadow-[0_0_20px_rgba(37,99,235,0.5)]"
                : "text-[#94A3B8] hover:text-white hover:bg-white/5"
            }`}
          >
            <UtensilsCrossed className="w-3.5 h-3.5" />
            <span>Menu</span>
          </Link>

          <Link
            href="/rewards"
            className={`px-4 py-2 rounded-full flex items-center gap-1.5 transition ${
              pathname.startsWith("/rewards")
                ? "bg-[#2563EB] text-white shadow-[0_0_20px_rgba(37,99,235,0.5)]"
                : "text-[#94A3B8] hover:text-white hover:bg-white/5"
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            <span>Rewards</span>
            {customer && customer.freeDrinkVouchers > 0 ? (
              <span className="px-1.5 py-0.5 rounded-full bg-[#10B981] text-[#0B1020] text-[10px] font-mono font-extrabold leading-none">
                {customer.freeDrinkVouchers}
              </span>
            ) : (
              <span className="hidden sm:inline font-mono text-[10px] text-[#F5B800]">
                {stamps}/8
              </span>
            )}
          </Link>

          <Link
            href="/track"
            className={`px-4 py-2 rounded-full flex items-center gap-1.5 transition ${
              pathname.startsWith("/track")
                ? "bg-[#2563EB] text-white shadow-[0_0_20px_rgba(37,99,235,0.5)]"
                : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
            }`}
          >
            <Radio
              className={`w-3.5 h-3.5 ${
                hasActiveOrder ? "text-[#10B981] animate-pulse" : ""
              }`}
            />
            <span>Track</span>
          </Link>

          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            className="ml-1 px-4 py-2 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold flex items-center gap-1.5 transition shadow-[0_0_20px_rgba(245,184,0,0.35)]"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Bag</span>
            <span className="font-mono tabular-nums">({totalCount})</span>
          </button>
        </nav>
      </div>

      <CartSlideOverDrawer />
      <DeliveryAddressModal />
    </div>
  );
}
