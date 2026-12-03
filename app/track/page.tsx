"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bike,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  MapPin,
  Search,
  ShieldAlert,
  Store,
  Utensils,
  Wifi,
  RefreshCw,
  Star,
} from "lucide-react";
import { CustomerShell } from "@/components/CustomerShell";
import { LiveDeliveryMap } from "@/components/LiveDeliveryMap";
import { useCustomerAuth } from "@/components/CustomerAuthProvider";
import { formatPhp } from "@/lib/ph-tax";
import { getDeliveryZoneById } from "@/lib/delivery";
import { useRealtimeSubscription } from "@/lib/realtime-client";
import type { OrderRecord } from "@/lib/store";

const ACTIVE_STATUSES = new Set([
  "PENDING_VERIFICATION",
  "NEW",
  "PREPARING",
  "READY",
]);

export default function AccountLiveTrackPage() {
  const router = useRouter();
  const { customer, orders, isLoading, refreshCustomer } = useCustomerAuth();
  const [selectedOrderCode, setSelectedOrderCode] = useState<string | null>(
    null
  );
  const [simulatedProgress, setSimulatedProgress] = useState(0.45);
  const [manualCode, setManualCode] = useState("");
  const [showLookup, setShowLookup] = useState(false);
  const [isConfirmingReceived, setIsConfirmingReceived] = useState(false);
  const [justReceivedCode, setJustReceivedCode] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Refresh live when KDS/POS updates an order
  useRealtimeSubscription(() => {
    refreshCustomer();
  });

  // Auto-refresh active orders every 6s across devices (phone + store iPad)
  useEffect(() => {
    if (!customer) return;
    const timer = setInterval(() => {
      refreshCustomer();
    }, 6000);
    return () => clearInterval(timer);
  }, [customer, refreshCustomer]);

  const handleConfirmReceived = async (code: string) => {
    setIsConfirmingReceived(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(code)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CONFIRM_RECEIVED" }),
      });
      if (res.ok) {
        setJustReceivedCode(code);
        await refreshCustomer();
      }
    } finally {
      setIsConfirmingReceived(false);
    }
  };

  const activeOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          ACTIVE_STATUSES.has(o.status) ||
          o.deliveryInfo?.riderStatus === "OUT_FOR_DELIVERY"
      ),
    [orders]
  );

  const trackedOrder: OrderRecord | null = useMemo(() => {
    if (activeOrders.length === 0) return null;
    if (selectedOrderCode) {
      const match = activeOrders.find(
        (o) => o.orderCode === selectedOrderCode
      );
      if (match) return match;
    }
    return activeOrders[0];
  }, [activeOrders, selectedOrderCode]);

  // Smooth live rider animation when out for delivery
  useEffect(() => {
    if (!trackedOrder) return;
    if (trackedOrder.deliveryInfo?.riderStatus === "DELIVERED") {
      setSimulatedProgress(1);
      return;
    }
    if (trackedOrder.deliveryInfo?.riderStatus === "OUT_FOR_DELIVERY") {
      setSimulatedProgress(0.35);
      const timer = setInterval(() => {
        setSimulatedProgress((prev) => (prev >= 0.92 ? 0.35 : prev + 0.04));
      }, 2500);
      return () => clearInterval(timer);
    }
    if (trackedOrder.status === "READY") {
      setSimulatedProgress(0.15);
    } else {
      setSimulatedProgress(0);
    }
  }, [trackedOrder]);

  const handleManualLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualCode.trim().toUpperCase();
    if (!clean) return;
    router.push(`/track/${encodeURIComponent(clean)}`);
  };

  const getActiveStepIndex = (ord: OrderRecord) => {
    if (ord.status === "PENDING_VERIFICATION") return 0;
    if (
      ord.status === "COMPLETED" ||
      ord.status === "READY" ||
      ord.deliveryInfo?.riderStatus === "OUT_FOR_DELIVERY" ||
      ord.deliveryInfo?.riderStatus === "DELIVERED"
    ) {
      return 3;
    }
    if (ord.status === "PREPARING") return 2;
    return 1;
  };

  const isDelivery = trackedOrder?.channel === "DELIVERY";
  const zone = getDeliveryZoneById(trackedOrder?.deliveryInfo?.zoneId);
  const activeIdx = trackedOrder ? getActiveStepIndex(trackedOrder) : 0;

  const timelineSteps = trackedOrder
    ? [
        {
          key: "PLACED",
          label: "Order Received",
          desc: "Sent to Pager's Coffee House at 2F GV Square",
        },
        {
          key: "PAYMENT",
          label: "Payment Confirmed",
          desc:
            trackedOrder.status === "PENDING_VERIFICATION"
              ? "Cashier is checking your GCash / Maya reference"
              : trackedOrder.paymentStatus === "PAID"
              ? "Paid & confirmed — stamps updated"
              : "Settle with cash on handoff",
        },
        {
          key: "PREPPING",
          label: "Preparing Your Order",
          desc: "Our baristas and kitchen are crafting your items",
        },
        {
          key: "READY",
          label: isDelivery ? "Out for Delivery" : "Ready for Pickup",
          desc: isDelivery
            ? trackedOrder.deliveryInfo?.riderStatus === "OUT_FOR_DELIVERY"
              ? `${
                  trackedOrder.deliveryInfo.riderName || "Your rider"
                } is on the way`
              : "Packed and waiting for rider pickup"
            : trackedOrder.channel === "CURBSIDE"
            ? "Ready — open order details to notify barista downstairs"
            : "Ready at the 2F GV Square espresso bar counter",
        },
      ]
    : [];

  return (
    <CustomerShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-[#10B981]">
              <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
              <span>Live Order Tracking</span>
            </div>
            <h1 className="font-sans font-extrabold text-2xl sm:text-3xl text-[#0F172A] dark:text-[#F4F6FA]">
              Track Your Order
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {customer && (
              <button
                type="button"
                onClick={async () => {
                  setIsRefreshing(true);
                  await refreshCustomer();
                  setIsRefreshing(false);
                }}
                className="px-3 py-1.5 rounded-full bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 text-xs font-semibold text-[#475569] dark:text-slate-300 hover:border-[#2563EB] inline-flex items-center gap-1.5 transition"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                />
                <span>Refresh</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowLookup((s) => !s)}
              className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-[#2563EB] dark:hover:text-[#F5B800] inline-flex items-center gap-1.5 transition"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Have a receipt code?</span>
            </button>
          </div>
        </div>

        {/* Optional Receipt Code Lookup (Collapsed by default) */}
        {showLookup && (
          <form
            onSubmit={handleManualLookup}
            className="p-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 flex flex-wrap items-center gap-2.5 shadow-xs"
          >
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Enter receipt code (e.g. PG-042)"
              className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl bg-slate-100/80 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono text-xs uppercase text-[#0F172A] dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
            />
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs transition"
            >
              Look Up
            </button>
          </form>
        )}

        {justReceivedCode && (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-emerald-800 dark:text-[#10B981] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Order #{justReceivedCode} marked as received! Enjoy your
                  Pager&apos;s Coffee.
                </span>
              </div>
              <p className="text-[11px] text-emerald-800/80 dark:text-slate-300">
                Rate your experience to claim our limited-edition Clicker
                Keychain pass.
              </p>
            </div>
            <Link
              href="/rewards#feedback"
              className="px-4 py-2 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <Star className="w-3.5 h-3.5" />
              <span>Rate Experience</span>
            </Link>
          </div>
        )}

        {isLoading ? (
          <div className="h-80 rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 animate-pulse" />
        ) : !customer ? (
          <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-10 text-center space-y-4 shadow-xs">
            <img
              src="/images/pagers-logo.jpg"
              alt="Pager's Coffee House"
              className="w-16 h-16 rounded-2xl object-cover mx-auto border border-slate-200 dark:border-white/15"
            />
            <div className="space-y-1">
              <h2 className="font-sans font-bold text-lg text-[#0F172A] dark:text-white">
                Sign in to Track Your Orders Automatically
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-sm mx-auto">
                No need to type order codes — your active drinks, delivery map,
                and live rider status appear here automatically.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <Link
                href="/signup?next=/track"
                className="px-6 py-2.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs inline-flex items-center gap-1.5 transition"
              >
                <span>Join Now</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/login?next=/track"
                className="px-5 py-2.5 rounded-full border border-slate-200 dark:border-white/15 text-xs font-semibold text-[#0F172A] dark:text-white hover:border-[#2563EB] transition"
              >
                Sign In
              </Link>
            </div>
          </div>
        ) : !trackedOrder ? (
          <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-10 text-center space-y-4 shadow-xs">
            <Coffee className="w-10 h-10 mx-auto text-[#2563EB] dark:text-[#F5B800]" />
            <div className="space-y-1">
              <h2 className="font-sans font-bold text-lg text-[#0F172A] dark:text-white">
                No Active Orders Right Now
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-sm mx-auto">
                Place an order from the menu and you can track preparation and
                live rider delivery right here on the map.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <Link
                href="/menu"
                className="px-6 py-2.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs inline-flex items-center gap-1.5 transition"
              >
                <span>Order Now</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              {orders.length > 0 && (
                <Link
                  href="/orders"
                  className="px-5 py-2.5 rounded-full border border-slate-200 dark:border-white/15 text-xs font-semibold text-[#0F172A] dark:text-white hover:border-[#2563EB] transition"
                >
                  View Past Orders ({orders.length})
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Switch tabs if multiple active orders */}
            {activeOrders.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {activeOrders.map((ord) => {
                  const active = ord.orderCode === trackedOrder.orderCode;
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setSelectedOrderCode(ord.orderCode)}
                      className={`px-4 py-2 rounded-full text-xs font-semibold border whitespace-nowrap transition ${
                        active
                          ? "bg-[#2563EB] text-white border-[#2563EB]"
                          : "bg-white dark:bg-[#131B2E] border-slate-200 dark:border-white/10 text-[#475569] dark:text-slate-300"
                      }`}
                    >
                      Order #{ord.orderCode} ·{" "}
                      {ord.status.replace(/_/g, " ")}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Foodpanda-Style Live Map Card */}
            <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 sm:p-6 space-y-5 shadow-sm">
              {/* Top Status Header */}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-[#080C18] text-[#0F172A] dark:text-slate-200 border border-slate-200 dark:border-white/10">
                      {isDelivery ? (
                        <Bike className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                      ) : trackedOrder.channel === "CURBSIDE" ? (
                        <Car className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                      ) : trackedOrder.channel === "DINE_IN" ? (
                        <Utensils className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                      ) : (
                        <Store className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                      )}
                      <span>{trackedOrder.channel.replace(/_/g, " ")}</span>
                    </span>
                    <span className="font-mono text-xs font-bold text-[#2563EB] dark:text-[#F5B800]">
                      #{trackedOrder.orderCode}
                    </span>
                  </div>
                  <h2 className="font-sans font-bold text-xl text-[#0F172A] dark:text-white">
                    {timelineSteps[activeIdx]?.label || "In Progress"}
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {timelineSteps[activeIdx]?.desc}
                  </p>
                </div>

                <div className="text-right">
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {isDelivery ? "Estimated arrival" : "Estimated ready"}
                  </div>
                  <div className="font-mono font-extrabold text-lg text-[#0F172A] dark:text-[#10B981] flex items-center gap-1.5 justify-end tabular-nums">
                    <Clock className="w-4 h-4 text-[#2563EB] dark:text-[#10B981]" />
                    <span>
                      {isDelivery
                        ? zone.etaLabel
                        : `~${trackedOrder.prepEtaMins} mins`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Actual Interactive Map (Live Rider & Travel Fee HUD for Delivery) */}
              {isDelivery && (
                <LiveDeliveryMap
                  destLat={zone.lat}
                  destLng={zone.lng}
                  destLabel={
                    trackedOrder.deliveryInfo?.streetAddress || zone.name
                  }
                  showRider
                  riderProgress={simulatedProgress}
                  riderName={
                    trackedOrder.deliveryInfo?.riderName ||
                    "Pager's Local Rider"
                  }
                  deliveryFeePhp={trackedOrder.deliveryFee}
                  etaLabel={zone.etaLabel}
                  heightClass="h-64 sm:h-80"
                />
              )}

              {trackedOrder.status === "PENDING_VERIFICATION" && (
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-xs space-y-1">
                  <div className="font-bold text-amber-800 dark:text-[#F5B800] flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Payment Verification In Progress</span>
                  </div>
                  <p className="text-amber-900/80 dark:text-slate-300">
                    Our cashier is confirming your payment reference. Your order
                    will start preparing as soon as it&apos;s verified.
                  </p>
                </div>
              )}

              {/* 4-Step Progress Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {timelineSteps.map((step, idx) => {
                  const isDone = idx < activeIdx;
                  const isCurrent = idx === activeIdx;
                  return (
                    <div
                      key={step.key}
                      className={`p-3.5 rounded-2xl border transition ${
                        isCurrent
                          ? "bg-blue-50/70 dark:bg-[#2563EB]/15 border-[#2563EB]/40 dark:border-[#F5B800]/50"
                          : isDone
                          ? "bg-slate-50 dark:bg-[#080C18]/60 border-slate-200 dark:border-white/10"
                          : "border-slate-200/60 dark:border-white/5 opacity-50"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                            isCurrent
                              ? "bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-[#0B1020]"
                              : isDone
                              ? "bg-[#10B981] text-white dark:text-[#0B1020]"
                              : "bg-slate-200 dark:bg-white/10 text-[#64748B]"
                          }`}
                        >
                          {isDone ? (
                            <Check className="w-3 h-3 stroke-[3]" />
                          ) : isCurrent ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            idx + 1
                          )}
                        </span>
                        <span className="font-semibold text-xs text-[#0F172A] dark:text-white truncate">
                          {step.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
                        {step.desc}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Order Items & Travel Fee Breakdown */}
              <div className="pt-4 border-t border-slate-200 dark:border-white/10 grid grid-cols-1 md:grid-cols-12 gap-5 text-xs">
                <div className="md:col-span-7 space-y-2">
                  <div className="font-semibold text-[#0F172A] dark:text-white">
                    Items in this order
                  </div>
                  {trackedOrder.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex justify-between gap-3 text-[#475569] dark:text-slate-300"
                    >
                      <span>
                        <strong className="text-[#0F172A] dark:text-white">
                          {item.quantity}× {item.productName}
                        </strong>{" "}
                        ({item.variantLabel})
                      </span>
                      <span className="font-mono font-semibold text-[#0F172A] dark:text-white shrink-0">
                        {formatPhp(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="md:col-span-5 p-4 rounded-2xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 space-y-2">
                  {isDelivery && (
                    <div className="flex justify-between text-[#64748B] dark:text-[#94A3B8]">
                      <span>Travel Fee ({zone.distanceKm} km)</span>
                      <span className="font-mono font-semibold text-[#0F172A] dark:text-white">
                        {trackedOrder.deliveryFee > 0
                          ? formatPhp(trackedOrder.deliveryFee)
                          : "FREE"}
                      </span>
                    </div>
                  )}
                  {trackedOrder.discountTotal > 0 && (
                    <div className="flex justify-between text-emerald-600 dark:text-[#10B981] font-semibold">
                      <span>Discounts</span>
                      <span className="font-mono">
                        -{formatPhp(trackedOrder.discountTotal)}
                      </span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex justify-between font-bold text-sm text-[#0F172A] dark:text-white">
                    <span>Total</span>
                    <span className="font-mono text-[#2563EB] dark:text-[#F5B800]">
                      {formatPhp(trackedOrder.grandTotal)}
                    </span>
                  </div>
                  {trackedOrder.status !== "PENDING_VERIFICATION" && (
                    <button
                      type="button"
                      disabled={isConfirmingReceived}
                      onClick={() =>
                        handleConfirmReceived(trackedOrder.orderCode)
                      }
                      className="mt-2 w-full py-2.5 rounded-full bg-[#10B981] hover:opacity-95 text-[#0B1020] font-bold text-xs inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {isConfirmingReceived
                          ? "Confirming..."
                          : "Confirm Order Received"}
                      </span>
                    </button>
                  )}
                  <Link
                    href={`/track/${trackedOrder.orderCode}`}
                    className="mt-2 w-full py-2 rounded-full border border-slate-200 dark:border-white/15 hover:border-[#2563EB] dark:hover:border-[#F5B800] text-center font-semibold text-[11px] block text-[#0F172A] dark:text-white transition"
                  >
                    Open Full Receipt &amp; Details
                  </Link>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                  <span>
                    {isDelivery && trackedOrder.deliveryInfo
                      ? `${trackedOrder.deliveryInfo.streetAddress} (${trackedOrder.deliveryInfo.barangayZone})`
                      : "2F GV Square, Casa Milan Subd., Brgy. Lagro, QC"}
                  </span>
                </span>
                <span className="flex items-center gap-1.5">
                  <Wifi className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>2-Hr Study Hub Wi-Fi available in-store</span>
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </CustomerShell>
  );
}
