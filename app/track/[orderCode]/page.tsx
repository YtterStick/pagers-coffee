"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Bike,
  Car,
  CheckCircle2,
  Clock,
  Wifi,
  MapPin,
  ArrowLeft,
  Store,
  BellRing,
  ShieldAlert,
  IdCard,
  Utensils,
  Copy,
  Check,
  RefreshCw,
  Star,
} from "lucide-react";
import { CustomerShell } from "@/components/CustomerShell";
import { LiveDeliveryMap } from "@/components/LiveDeliveryMap";
import { formatPhp } from "@/lib/ph-tax";
import { getDeliveryZoneById } from "@/lib/delivery";
import {
  emitLocalRealtimeBroadcast,
  useRealtimeSubscription,
} from "@/lib/realtime-client";
import type { OrderRecord } from "@/lib/store";

export default function LiveOrderTrackerPage() {
  const params = useParams<{ orderCode: string }>();
  const orderCode = params.orderCode || "PG-042";

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [storeAddress, setStoreAddress] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [isConfirmingReceived, setIsConfirmingReceived] = useState(false);
  const [copiedWifi, setCopiedWifi] = useState(false);

  const loadOrder = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderCode)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setOrder(data.order);
      setStoreAddress(data.storeAddress || "");
    } finally {
      setIsLoading(false);
      if (manual) setIsRefreshing(false);
    }
  }, [orderCode]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  // Automatic cross-device live refresh every 6 seconds while order is active
  useEffect(() => {
    if (
      !order ||
      order.status === "COMPLETED" ||
      order.status === "CANCELLED" ||
      order.status === "VOIDED"
    ) {
      return;
    }
    const timer = setInterval(() => {
      loadOrder();
    }, 6000);
    return () => clearInterval(timer);
  }, [order, loadOrder]);

  const handleConfirmReceived = async () => {
    if (!order) return;
    setIsConfirmingReceived(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(order.orderCode)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "CONFIRM_RECEIVED" }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        setOrder(data.order);
        emitLocalRealtimeBroadcast({
          type: "ORDER_STATUS_UPDATED",
          timestamp: new Date().toISOString(),
          orderCode: data.order.orderCode,
          orderId: data.order.id,
          status: "COMPLETED",
        });
      }
    } finally {
      setIsConfirmingReceived(false);
    }
  };

  useRealtimeSubscription(
    useCallback(
      (payload) => {
        if (
          !payload.orderCode ||
          payload.orderCode.toUpperCase() === orderCode.toUpperCase()
        ) {
          loadOrder();
        }
      },
      [orderCode, loadOrder]
    )
  );

  const handleCurbsideCheckIn = async () => {
    if (!order) return;
    setIsCheckingIn(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(order.orderCode)}`,
        { method: "POST" }
      );
      if (res.ok) {
        const data = await res.json();
        setOrder(data.order);
        emitLocalRealtimeBroadcast({
          type: "CURBSIDE_ARRIVED",
          timestamp: new Date().toISOString(),
          orderCode: data.order.orderCode,
          orderId: data.order.id,
          curbsideInfo: data.order.curbsideInfo,
          message: `CURBSIDE ARRIVAL: #${data.order.orderCode} (${
            data.order.curbsideInfo?.vehicleColor || ""
          } ${data.order.curbsideInfo?.vehicleModel || "Vehicle"} · Plate ${
            data.order.curbsideInfo?.plateNumber || "N/A"
          }) is downstairs at GV Square!`,
        });
      }
    } finally {
      setIsCheckingIn(false);
    }
  };

  const handleCopyWifi = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedWifi(true);
    setTimeout(() => setCopiedWifi(false), 2000);
  };

  const isDelivery = order?.channel === "DELIVERY";
  const isPendingVerification = order?.status === "PENDING_VERIFICATION";
  const isCancelled =
    order?.status === "CANCELLED" || order?.status === "VOIDED";

  const timelineSteps = [
    {
      key: "PLACED",
      label: "Order Received",
      desc: "Sent to Pager's Coffee House at 2F GV Square",
    },
    {
      key: "PAYMENT",
      label: "Payment Confirmed",
      desc: isPendingVerification
        ? "Waiting for cashier GCash / Maya reference check"
        : order?.paymentStatus === "PAID"
        ? "Payment verified — stamps & rewards updated"
        : "Settle with cash at handoff",
    },
    {
      key: "PREPPING",
      label: "Preparing Your Order",
      desc: "Our baristas and kitchen are handcrafting your items",
    },
    {
      key: "READY",
      label: isDelivery ? "Out for Delivery" : "Ready for Pickup",
      desc: isDelivery
        ? order?.deliveryInfo?.riderStatus === "OUT_FOR_DELIVERY"
          ? `${order.deliveryInfo.riderName || "Your rider"} is on the way`
          : "Packed and queued for rider pickup"
        : order?.channel === "CURBSIDE"
        ? "Tap 'I'm Outside' below when you arrive at GV Square"
        : order?.channel === "DINE_IN"
        ? "Ready to be served at your table"
        : "Show your order code at the espresso bar counter",
    },
  ];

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

  const activeIdx = order ? getActiveStepIndex(order) : 0;

  const canRevealWifi =
    Boolean(order) &&
    order!.paymentStatus === "PAID" &&
    order!.grandTotal >= 150 &&
    Boolean(order!.wifiVoucherCode);

  return (
    <CustomerShell>
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/menu"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#64748B] dark:text-[#94A3B8] hover:text-[#2563EB] dark:hover:text-[#F5B800] transition"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Menu
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadOrder(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-[#475569] dark:text-slate-300 hover:border-[#2563EB] transition"
            >
              <RefreshCw
                className={`w-3 h-3 ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-[11px] font-semibold text-emerald-700 dark:text-[#10B981]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
              Live Updates
            </span>
          </div>
        </div>

        {isLoading ? (
          <div className="h-64 rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 animate-pulse" />
        ) : !order ? (
          <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-10 text-center space-y-4 shadow-xs">
            <h1 className="font-sans font-bold text-xl text-[#0F172A] dark:text-[#F4F6FA]">
              Order #{orderCode} Not Found
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Double-check your order code or browse the menu to place a new
              order.
            </p>
            <Link
              href="/menu"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] text-xs font-bold transition"
            >
              Browse Menu
            </Link>
          </div>
        ) : (
          <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-6 sm:p-7 space-y-6 shadow-sm">
            {/* Order Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-white/10">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-[#080C18] text-[#0F172A] dark:text-slate-200 border border-slate-200 dark:border-white/10">
                    {isDelivery ? (
                      <Bike className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                    ) : order.channel === "CURBSIDE" ? (
                      <Car className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                    ) : order.channel === "DINE_IN" ? (
                      <Utensils className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                    ) : (
                      <Store className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                    )}
                    <span>{order.channel.replace(/_/g, " ")}</span>
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      order.paymentStatus === "PAID"
                        ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-[#10B981]"
                        : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-[#F5B800]"
                    }`}
                  >
                    {order.paymentStatus === "PAID" ? "Paid" : "Pending Payment"}
                  </span>
                </div>
                <h1 className="font-mono font-extrabold text-2xl sm:text-3xl text-[#0F172A] dark:text-white tabular-nums tracking-tight">
                  Order #{order.orderCode}
                </h1>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {order.customerName || "Guest"}
                  {order.tableCode ? ` · Table ${order.tableCode}` : ""}
                </p>
              </div>

              <div className="text-right">
                <div className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                  {isDelivery ? "Estimated arrival" : "Estimated ready"}
                </div>
                <div className="font-mono font-bold text-base text-[#0F172A] dark:text-[#10B981] flex items-center gap-1.5 justify-end tabular-nums mt-0.5">
                  <Clock className="w-4 h-4 text-[#2563EB] dark:text-[#10B981]" />
                  <span>
                    {isDelivery && order.deliveryInfo
                      ? getDeliveryZoneById(order.deliveryInfo.zoneId).etaLabel
                      : `~${order.prepEtaMins} mins`}
                  </span>
                </div>
              </div>
            </div>

            {isPendingVerification && (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-xs space-y-1">
                <div className="font-bold text-amber-800 dark:text-[#F5B800] flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Payment Verification In Progress</span>
                </div>
                <p className="text-amber-900/80 dark:text-slate-300">
                  Our cashier is confirming your{" "}
                  {order.payments[0]?.method?.replace("_", " ")} reference{" "}
                  <strong className="font-mono text-[#0F172A] dark:text-white">
                    {order.payments[0]?.referenceNo || "submitted"}
                  </strong>
                  . Preparation starts immediately once verified.
                </p>
              </div>
            )}

            {isCancelled && (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold text-rose-700 dark:text-[#F43F5E]">
                Order #{order.orderCode} is {order.status}. Contact 0961 379
                2687 if you need assistance.
              </div>
            )}

            {order.requiresIdCheck && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-xs font-medium text-[#0F172A] dark:text-slate-200 flex items-center gap-2">
                <IdCard className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800] shrink-0" />
                <span>
                  School ID / Smile Card reminder: Please present your ID at
                  pickup.
                </span>
              </div>
            )}

            {/* Clean 4-Step Progress Timeline */}
            {!isCancelled && (
              <div className="space-y-3">
                {timelineSteps.map((step, idx) => {
                  const isDone = idx < activeIdx;
                  const isCurrent = idx === activeIdx;
                  return (
                    <div
                      key={step.key}
                      className={`p-3.5 rounded-2xl border flex items-start gap-3 transition ${
                        isCurrent
                          ? "bg-blue-50/70 dark:bg-[#2563EB]/15 border-[#2563EB]/40 dark:border-[#F5B800]/50"
                          : isDone
                          ? "bg-slate-50 dark:bg-[#080C18]/60 border-slate-200 dark:border-white/10"
                          : "border-transparent opacity-50"
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                          isCurrent
                            ? "bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-[#0B1020]"
                            : isDone
                            ? "bg-[#10B981] text-white dark:text-[#0B1020]"
                            : "bg-slate-200 dark:bg-white/10 text-[#64748B] dark:text-slate-400"
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        ) : isCurrent ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <span>{idx + 1}</span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-xs text-[#0F172A] dark:text-white">
                          {step.label}
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                          {step.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Curbside Check-In */}
            {order.channel === "CURBSIDE" && !isPendingVerification && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 space-y-3">
                <div className="flex items-center gap-2 font-mono font-semibold text-xs text-[#0F172A] dark:text-white">
                  <Car className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
                  <span>
                    {order.curbsideInfo?.vehicleColor}{" "}
                    {order.curbsideInfo?.vehicleModel} ·{" "}
                    {order.curbsideInfo?.plateNumber}
                  </span>
                </div>
                {order.curbsideArrivedAt ? (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-[#10B981] text-xs font-semibold flex items-center gap-2">
                    <BellRing className="w-4 h-4" />
                    <span>
                      Our barista has been notified and is heading downstairs!
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleCurbsideCheckIn}
                    disabled={isCheckingIn}
                    className="w-full py-3 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs flex items-center justify-center gap-2 transition"
                  >
                    <Car className="w-4 h-4" />
                    <span>
                      {isCheckingIn
                        ? "Notifying Barista..."
                        : "I'm Outside GV Square"}
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Live Interactive Delivery Map */}
            {isDelivery && order.deliveryInfo && (
              <LiveDeliveryMap
                destLat={getDeliveryZoneById(order.deliveryInfo.zoneId).lat}
                destLng={getDeliveryZoneById(order.deliveryInfo.zoneId).lng}
                destLabel={order.deliveryInfo.streetAddress}
                showRider
                riderProgress={
                  order.deliveryInfo.riderStatus === "DELIVERED"
                    ? 1
                    : order.deliveryInfo.riderStatus === "OUT_FOR_DELIVERY"
                    ? 0.65
                    : order.status === "READY"
                    ? 0.15
                    : 0
                }
                riderName={order.deliveryInfo.riderName || "Local Rider"}
                deliveryFeePhp={order.deliveryFee}
                etaLabel={
                  getDeliveryZoneById(order.deliveryInfo.zoneId).etaLabel
                }
                heightClass="h-60"
              />
            )}

            {/* Delivery Rider Card */}
            {isDelivery && order.deliveryInfo && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 space-y-1.5 text-xs">
                <div className="font-semibold text-[#0F172A] dark:text-white flex items-center justify-between">
                  <span>
                    {order.deliveryInfo.riderName || "Assigning local rider..."}
                  </span>
                  <span className="text-[11px] font-mono font-bold uppercase text-[#2563EB] dark:text-[#F5B800]">
                    {(order.deliveryInfo.riderStatus || "RIDER_ASSIGNED").replace(
                      /_/g,
                      " "
                    )}
                  </span>
                </div>
                <p className="text-[#64748B] dark:text-[#94A3B8]">
                  {order.deliveryInfo.streetAddress} (
                  {order.deliveryInfo.barangayZone})
                </p>
              </div>
            )}

            {/* In-Store Study Hub Wi-Fi Note */}
            {canRevealWifi && order.channel === "DINE_IN" ? (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/35 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Wifi className="w-5 h-5 text-emerald-600 dark:text-[#10B981] shrink-0" />
                  <div>
                    <div className="text-[11px] font-medium text-emerald-800 dark:text-[#94A3B8]">
                      In-Store Study Hub Wi-Fi · SSID: Pagers_Study_5G
                    </div>
                    <div className="font-mono font-bold text-base tracking-widest text-emerald-700 dark:text-[#10B981]">
                      {order.wifiVoucherCode}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyWifi(order.wifiVoucherCode!)}
                  className="px-3.5 py-2 rounded-full bg-[#F5B800] text-[#0B1020] text-xs font-bold inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedWifi ? "Copied" : "Copy"}</span>
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 flex items-center gap-2.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                <Wifi className="w-4 h-4 text-[#10B981] shrink-0" />
                <span>
                  Studying at our 2F GV Square lounge? Enjoy 2-Hour Study Hub
                  Wi-Fi with any ₱150+ in-store order.
                </span>
              </div>
            )}

            {/* Customer "Order Received" Confirmation or Completed Thank-You Card */}
            {!isCancelled && !isPendingVerification && (
              order.status === "COMPLETED" ? (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-emerald-800 dark:text-[#10B981] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Order Received — Enjoy your Pager&apos;s Coffee!</span>
                    </div>
                    <p className="text-[11px] text-emerald-800/80 dark:text-slate-300">
                      Loved your order? Share a quick rating to claim our limited-edition Clicker Keychain pass.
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
              ) : (order.status === "READY" ||
                  order.status === "PREPARING" ||
                  order.deliveryInfo?.riderStatus === "OUT_FOR_DELIVERY") && (
                <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-[#2563EB]/15 border border-[#2563EB]/30 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                      Already got your order?
                    </div>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-300">
                      Confirm once you&apos;ve received your drinks and food.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isConfirmingReceived}
                    onClick={handleConfirmReceived}
                    className="px-4 py-2.5 rounded-full bg-[#10B981] hover:opacity-95 text-[#0B1020] font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {isConfirmingReceived
                        ? "Confirming..."
                        : "Confirm Order Received"}
                    </span>
                  </button>
                </div>
              )
            )}

            {/* Order Summary */}
            <div className="pt-4 border-t border-slate-200 dark:border-white/10 space-y-2 text-xs">
              {order.items.map((item) => (
                <div key={item.id} className="flex justify-between gap-3">
                  <div>
                    <span className="font-semibold text-[#0F172A] dark:text-white">
                      {item.quantity}x {item.productName} ({item.variantLabel})
                    </span>
                    {item.modifiers.length > 0 && (
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {item.modifiers.map((m) => m.modifierName).join(", ")}
                      </div>
                    )}
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[#0F172A] dark:text-white shrink-0">
                    {formatPhp(item.lineTotal)}
                  </span>
                </div>
              ))}
              {order.discountTotal > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-[#10B981] font-semibold">
                  <span>Discounts &amp; Rewards</span>
                  <span className="font-mono tabular-nums">
                    -{formatPhp(order.discountTotal)}
                  </span>
                </div>
              )}
              {isDelivery && (
                <div className="flex justify-between text-[#64748B] dark:text-[#94A3B8]">
                  <span>Rider Delivery</span>
                  <span className="font-mono tabular-nums">
                    {order.deliveryFee > 0
                      ? formatPhp(order.deliveryFee)
                      : "Free"}
                  </span>
                </div>
              )}
              <div className="pt-2.5 border-t border-slate-200 dark:border-white/10 flex justify-between font-bold text-sm text-[#0F172A] dark:text-white">
                <span>Total</span>
                <span className="font-mono tabular-nums text-[#2563EB] dark:text-[#F5B800] text-base">
                  {formatPhp(order.grandTotal)}
                </span>
              </div>
            </div>

            {storeAddress && (
              <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800] shrink-0" />
                <span>{storeAddress}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </CustomerShell>
  );
}
