"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Coffee,
  ChefHat,
  Clock,
  Car,
  AlertOctagon,
  CheckCircle2,
  RotateCcw,
  Sliders,
  Volume2,
  Flame,
  X,
  Bike,
  Navigation,
} from "lucide-react";
import {
  emitLocalRealtimeBroadcast,
  useRealtimeSubscription,
} from "@/lib/realtime-client";
import type { OrderItemRecord, OrderRecord } from "@/lib/store";
import type { SeedModifierGroup, SeedProduct } from "@/prisma/seed-data";

export function StationKdsBoard({
  station,
}: {
  station: "BARISTA" | "KITCHEN";
}) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [showCompleted, setShowCompleted] = useState(false);
  const [busyModeExtraMins, setBusyModeExtraMins] = useState(0);
  const [nowMs, setNowMs] = useState<number>(Date.now());
  const [curbsideAlerts, setCurbsideAlerts] = useState<OrderRecord[]>([]);
  const [inFlightIds, setInFlightIds] = useState<string[]>([]);
  const [kdsError, setKdsError] = useState<string | null>(null);

  // Track recently bumped orders so stale background GETs never revert fast clicks
  const inFlightSetRef = useRef<Set<string>>(new Set());
  const recentBumpTsRef = useRef<Map<string, number>>(new Map());
  const fetchSeqRef = useRef<number>(0);

  // Quick 86 & Busy Mode Drawer
  const [show86Drawer, setShow86Drawer] = useState(false);
  const [products, setProducts] = useState<SeedProduct[]>([]);
  const [modifierGroups, setModifierGroups] = useState<SeedModifierGroup[]>([]);

  const fetchKdsOrders = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    try {
      const res = await fetch("/api/orders/sync", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      // Drop out-of-order responses if a newer fetch already started
      if (seq !== fetchSeqRef.current) return;

      const serverOrders: OrderRecord[] = data.orders || [];
      const now = Date.now();
      setOrders((prev) => {
        const prevMap = new Map(prev.map((o) => [o.id, o]));
        return serverOrders.map((srv) => {
          const isInFlight = inFlightSetRef.current.has(srv.id);
          const lastBump = recentBumpTsRef.current.get(srv.id) || 0;
          // Preserve local optimistic/confirmed state for orders currently saving or bumped < 2.5s ago
          if ((isInFlight || now - lastBump < 2500) && prevMap.has(srv.id)) {
            return prevMap.get(srv.id)!;
          }
          return srv;
        });
      });
      setBusyModeExtraMins(data.busyModeExtraMins || 0);
      setCurbsideAlerts(
        serverOrders.filter(
          (o) =>
            o.channel === "CURBSIDE" &&
            Boolean(o.curbsideArrivedAt) &&
            o.status !== "COMPLETED" &&
            o.status !== "VOIDED"
        )
      );
    } catch {
      // Ignore transient errors
    }
  }, []);

  const fetchCatalogFor86 = useCallback(async () => {
    try {
      const res = await fetch("/api/catalog");
      if (!res.ok) return;
      const data = await res.json();
      setProducts(data.products || []);
      setModifierGroups(data.modifierGroups || []);
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    fetchKdsOrders();
    fetchCatalogFor86();

    // Local UI prep timer tick (no DB polling)
    const clockInterval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(clockInterval);
  }, [fetchKdsOrders, fetchCatalogFor86]);

  useRealtimeSubscription(
    useCallback(() => {
      fetchKdsOrders();
      fetchCatalogFor86();
    }, [fetchKdsOrders, fetchCatalogFor86])
  );

  const handleBumpTicket = async (
    orderId: string,
    nextStatus: "NEW" | "PREPARING" | "READY" | "COMPLETED"
  ) => {
    if (inFlightSetRef.current.has(orderId)) return;
    setKdsError(null);
    inFlightSetRef.current.add(orderId);
    recentBumpTsRef.current.set(orderId, Date.now());
    setInFlightIds(Array.from(inFlightSetRef.current));

    let prevTargetOrder: OrderRecord | undefined;

    // Instant 0ms optimistic update so barista sees immediate feedback
    setOrders((current) =>
      current.map((ord) => {
        if (ord.id !== orderId) return ord;
        prevTargetOrder = ord;
        const updatedItems = ord.items.map((item) =>
          item.prepStation === station
            ? { ...item, stationStatus: nextStatus }
            : item
        );
        const allCompleted = updatedItems.every(
          (i) => i.stationStatus === "COMPLETED"
        );
        const allReadyOrDone = updatedItems.every(
          (i) => i.stationStatus === "READY" || i.stationStatus === "COMPLETED"
        );
        const anyPreparing = updatedItems.some(
          (i) => i.stationStatus === "PREPARING"
        );
        const derivedStatus = allCompleted
          ? "COMPLETED"
          : allReadyOrDone
          ? "READY"
          : anyPreparing
          ? "PREPARING"
          : "NEW";
        return { ...ord, status: derivedStatus, items: updatedItems };
      })
    );

    try {
      const res = await fetch("/api/orders/sync", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          station,
          nextStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (prevTargetOrder) {
          const rollback = prevTargetOrder;
          setOrders((current) =>
            current.map((ord) => (ord.id === orderId ? rollback : ord))
          );
        }
        setKdsError(data.error || "Unable to update ticket status.");
        return;
      }
      recentBumpTsRef.current.set(orderId, Date.now());
      if (data.order) {
        setOrders((current) =>
          current.map((ord) => (ord.id === data.order.id ? data.order : ord))
        );
        emitLocalRealtimeBroadcast({
          type: "ORDER_STATUS_UPDATED",
          timestamp: new Date().toISOString(),
          orderCode: data.order.orderCode,
          orderId: data.order.id,
          status: data.order.status,
        });
      }
    } catch {
      if (prevTargetOrder) {
        const rollback = prevTargetOrder;
        setOrders((current) =>
          current.map((ord) => (ord.id === orderId ? rollback : ord))
        );
      }
      setKdsError("Network error updating ticket. Please try again.");
    } finally {
      inFlightSetRef.current.delete(orderId);
      setInFlightIds(Array.from(inFlightSetRef.current));
    }
  };

  const handleHandToRider = async (orderCode: string) => {
    setKdsError(null);
    const prevOrders = orders;
    setOrders((current) =>
      current.map((ord) =>
        ord.orderCode === orderCode && ord.deliveryInfo
          ? {
              ...ord,
              deliveryInfo: {
                ...ord.deliveryInfo,
                riderStatus: "OUT_FOR_DELIVERY",
              },
            }
          : ord
      )
    );
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderCode)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ riderStatus: "OUT_FOR_DELIVERY" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrders(prevOrders);
        setKdsError(data.error || "Unable to update rider status.");
        return;
      }
      if (data.order) {
        setOrders((current) =>
          current.map((ord) => (ord.id === data.order.id ? data.order : ord))
        );
        emitLocalRealtimeBroadcast({
          type: "ORDER_STATUS_UPDATED",
          timestamp: new Date().toISOString(),
          orderCode: data.order.orderCode,
          orderId: data.order.id,
          status: data.order.status,
        });
      }
    } catch {
      setOrders(prevOrders);
      setKdsError("Network error updating rider status.");
    }
  };

  const handleToggle86 = async (params: {
    targetType: "PRODUCT" | "MODIFIER" | "BUSY_MODE";
    targetId: string;
    isAvailable?: boolean;
    busyModeExtraMins?: number;
  }) => {
    const res = await fetch("/api/catalog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    if (res.ok) {
      emitLocalRealtimeBroadcast({
        type: "CATALOG_86_UPDATED",
        timestamp: new Date().toISOString(),
        itemId: params.targetId,
      });
      fetchCatalogFor86();
      fetchKdsOrders();
    }
  };

  // Show ONLY verified active tickets containing items for this station
  const visibleTickets = orders
    .filter((o) => {
      if (
        o.status === "PENDING_VERIFICATION" ||
        o.status === "VOIDED" ||
        o.status === "CANCELLED"
      ) {
        return false;
      }
      const stationItems = o.items.filter((i) => i.prepStation === station);
      if (stationItems.length === 0) return false;
      const allStationCompleted = stationItems.every(
        (i) => i.stationStatus === "COMPLETED"
      );
      if (!showCompleted && allStationCompleted) return false;
      return true;
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return (
    <div className="p-4 sm:p-6 space-y-4 bg-[#F6F7FB] dark:bg-[#0B1020] text-[#0F172A] dark:text-[#F4F6FA] min-h-[calc(100vh-3.5rem)]">
      {/* Curbside Downstairs Alert */}
      {curbsideAlerts.map((alertOrd) => (
        <div
          key={alertOrd.id}
          className="rounded-2xl bg-[#F5B800] text-[#0B1020] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg border border-amber-300 animate-pulse"
        >
          <div className="flex items-center gap-3">
            <Car className="w-6 h-6" />
            <div>
              <div className="font-sans font-extrabold text-sm flex items-center gap-1.5">
                <Volume2 className="w-4 h-4" />
                <span>
                  CURBSIDE OUTSIDE: #{alertOrd.orderCode} (
                  {alertOrd.curbsideInfo?.vehicleColor}{" "}
                  {alertOrd.curbsideInfo?.vehicleModel} ·{" "}
                  {alertOrd.curbsideInfo?.plateNumber})
                </span>
              </div>
              <div className="text-xs font-bold">
                Guest: {alertOrd.customerName}
              </div>
            </div>
          </div>
          <button
            onClick={() => handleBumpTicket(alertOrd.id, "COMPLETED")}
            className="px-4 py-2 rounded-full bg-[#0B1020] text-[#F4F6FA] text-xs font-bold"
          >
            Complete Station Handoff
          </button>
        </div>
      ))}

      {/* Error Banner if a KDS update fails */}
      {kdsError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{kdsError}</span>
          <button
            type="button"
            onClick={() => setKdsError(null)}
            className="p-1 rounded-full hover:bg-rose-100 dark:hover:bg-rose-500/20"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Station Header & Controls */}
      <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-[#2563EB]/20 border border-blue-200 dark:border-[#2563EB]/40 text-[#2563EB] dark:text-[#F5B800] flex items-center justify-center">
            {station === "BARISTA" ? (
              <Coffee className="w-5 h-5" />
            ) : (
              <ChefHat className="w-5 h-5" />
            )}
          </div>
          <div>
            <h1 className="font-sans font-bold text-lg text-[#0F172A] dark:text-[#F4F6FA]">
              {station === "BARISTA"
                ? "Barista Beverage Station"
                : "Kitchen Savory & Pastry Station"}
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {station === "BARISTA"
                ? "Espresso, Cold Brew, Shakes, Matcha & Teas (Milk swaps highlighted)"
                : "Wraps, Quesadillas, Nachos, Salads & Cakes · Live prep countdown"}
             </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="hidden xl:flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono text-[11px]">
            <span className="flex items-center gap-1.5 text-[#2563EB] dark:text-blue-300 font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#2563EB] inline-block" />{" "}
              NEW
            </span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span className="flex items-center gap-1.5 text-amber-600 dark:text-[#F5B800] font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#F5B800] inline-block" />{" "}
              PREPARING
            </span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span className="flex items-center gap-1.5 text-emerald-600 dark:text-[#10B981] font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#10B981] inline-block" />{" "}
              READY
            </span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span className="flex items-center gap-1.5 text-rose-600 dark:text-[#F43F5E] font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#F43F5E] animate-ping inline-block" />{" "}
              5M+ OVERDUE
            </span>
          </div>

          <button
            onClick={() => setShowCompleted((p) => !p)} 
            className={`px-3.5 py-2 rounded-full border font-semibold transition ${
              showCompleted
                ? "bg-[#2563EB] border-[#2563EB] text-white"
                : "bg-slate-50 dark:bg-[#080C18] border-slate-200 dark:border-white/10 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
            }`}
          >
            {showCompleted ? "Hide Completed" : "Show Completed"}
          </button>

          <button
            onClick={() => setShow86Drawer(true)}
            className="px-4 py-2 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-[#F43F5E] font-bold flex items-center gap-1.5 transition hover:bg-rose-100 dark:hover:bg-rose-500/20"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>
              86&apos;d Items &amp; ETA{" "}
              {busyModeExtraMins > 0 ? `(+${busyModeExtraMins}m)` : ""}
            </span>
          </button>
        </div>
      </div>

      {/* Station Ticket Grid */}
      {visibleTickets.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-16 text-center space-y-2 shadow-xs">
          <CheckCircle2 className="w-10 h-10 text-[#10B981] mx-auto" />
          <div className="font-sans font-bold text-lg text-[#0F172A] dark:text-[#F4F6FA]">
            No Pending {station === "BARISTA" ? "Drink" : "Kitchen"} Tickets
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            New orders from POS or Customer Menu appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleTickets.map((order) => {
            const elapsedSec = Math.max(
              0,
              Math.floor((nowMs - new Date(order.createdAt).getTime()) / 1000)
            );
            const elapsedMin = Math.floor(elapsedSec / 60);
            const remSec = elapsedSec % 60;
            const formattedTimer = `${String(elapsedMin).padStart(
              2,
              "0"
            )}:${String(remSec).padStart(2, "0")}`;

            const stationItems: OrderItemRecord[] = order.items.filter(
              (i) => i.prepStation === station
            );

            const statuses = stationItems.map((i) => i.stationStatus);
            const currentStationStatus = statuses.every(
              (s) => s === "COMPLETED"
            )
              ? "COMPLETED"
              : statuses.every((s) => s === "READY" || s === "COMPLETED")
              ? "READY"
              : statuses.some((s) => s === "PREPARING")
              ? "PREPARING"
              : "NEW";

            const isDone =
              currentStationStatus === "READY" ||
              currentStationStatus === "COMPLETED";

            const isOverdue = !isDone && elapsedMin >= 5;

            const topBarColorClass = isOverdue
              ? "bg-[#F43F5E] animate-pulse"
              : currentStationStatus === "READY" ||
                currentStationStatus === "COMPLETED"
              ? "bg-[#10B981]"
              : currentStationStatus === "PREPARING"
              ? "bg-[#F5B800]"
              : "bg-[#2563EB]";

            const cardBorderClass = isOverdue
              ? "border-[#F43F5E]"
              : currentStationStatus === "READY"
              ? "border-emerald-300 dark:border-emerald-500/40"
              : currentStationStatus === "PREPARING"
              ? "border-amber-300 dark:border-[#F5B800]/50"
              : "border-slate-200 dark:border-white/15";

            const headerBannerClass = isOverdue
              ? "bg-rose-50 dark:bg-rose-500/20 border-b border-rose-200 dark:border-rose-500/40"
              : currentStationStatus === "READY" ||
                currentStationStatus === "COMPLETED"
              ? "bg-emerald-50/70 dark:bg-emerald-500/15 border-b border-emerald-200 dark:border-emerald-500/30"
              : currentStationStatus === "PREPARING"
              ? "bg-amber-50/70 dark:bg-amber-500/15 border-b border-amber-200 dark:border-amber-500/30"
              : "bg-blue-50/70 dark:bg-[#2563EB]/20 border-b border-blue-200 dark:border-[#2563EB]/35";

            const statusDisplayLabel =
              currentStationStatus === "NEW"
                ? "NEW"
                : currentStationStatus;

            return (
              <div
                key={order.id}
                className={`rounded-2xl border bg-white dark:bg-[#131B2E] flex flex-col justify-between overflow-hidden shadow-sm dark:shadow-xl ${cardBorderClass}`}
              >
                <div>
                  <div className={`h-2 w-full ${topBarColorClass}`} />

                  <div
                    className={`px-4 py-3 flex items-center justify-between ${headerBannerClass}`}
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-extrabold text-lg tabular-nums text-[#0F172A] dark:text-[#F4F6FA]">
                          #{order.orderCode}
                        </span>
                        <span className="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold uppercase bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/15 text-[#475569] dark:text-slate-200">
                          {order.channel.replace(/_/g, " ")}
                        </span>
                        {order.tableCode && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-100 dark:bg-[#080C18] text-amber-800 dark:text-[#F5B800]">
                            {order.tableCode}
                          </span>
                        )}
                        {order.requiresIdCheck && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold uppercase bg-[#F5B800] text-[#0B1020]">
                            ID CHECK
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-[#475569] dark:text-slate-300 mt-0.5">
                        {order.customerName}
                      </div>
                    </div>

                    <div className="text-right">
                      <div
                        className={`flex items-center justify-end gap-1 font-mono font-extrabold text-base tabular-nums ${
                          isOverdue
                            ? "text-rose-600 dark:text-[#F43F5E] animate-pulse"
                            : currentStationStatus === "READY"
                            ? "text-emerald-600 dark:text-[#10B981]"
                            : currentStationStatus === "PREPARING"
                            ? "text-amber-600 dark:text-[#F5B800]"
                            : "text-[#2563EB] dark:text-blue-300"
                        }`}
                      >
                        <Clock className="w-4 h-4" />
                        <span>{formattedTimer}</span>
                      </div>
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                        {statusDisplayLabel}
                      </div>
                    </div>
                  </div>

                  {order.channel === "DELIVERY" && order.deliveryInfo && (
                    <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#080C18] border-b border-slate-200 dark:border-white/10 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#2563EB] dark:text-[#F5B800] flex items-center gap-1.5">
                          <Bike className="w-4 h-4" />
                          DELIVERY · SEAL CUPS
                        </span>
                        <span className="font-mono font-bold px-2 py-0.5 rounded bg-[#2563EB] text-white text-[10px] uppercase">
                          {(
                            order.deliveryInfo.riderStatus || "FINDING_RIDER"
                          ).replace(/_/g, " ")}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-[#475569] dark:text-slate-300 flex items-start gap-1">
                        <Navigation className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800] shrink-0 mt-0.5" />
                        <span>
                          {order.deliveryInfo.barangayZone} —{" "}
                          {order.deliveryInfo.streetAddress}
                        </span>
                      </div>
                      {order.deliveryInfo.riderInstructions && (
                        <div className="text-[10px] italic text-amber-700 dark:text-[#F5B800]">
                          Rider note: &ldquo;
                          {order.deliveryInfo.riderInstructions}&rdquo;
                        </div>
                      )}
                    </div>
                  )}

                  {order.channel === "CURBSIDE" && order.curbsideInfo && (
                    <div className="px-4 py-2 bg-slate-50 dark:bg-[#080C18] border-b border-slate-200 dark:border-white/10 text-xs flex items-center justify-between">
                      <span className="font-semibold text-[#0F172A] dark:text-[#F5B800] flex items-center gap-1.5">
                        <Car className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
                        {order.curbsideInfo.vehicleColor}{" "}
                        {order.curbsideInfo.vehicleModel}
                      </span>
                      <span className="font-mono font-bold px-2 py-0.5 rounded bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/15 text-[#2563EB] dark:text-[#F5B800]">
                        {order.curbsideInfo.plateNumber}
                      </span>
                    </div>
                  )}

                  <div className="p-4 space-y-2.5">
                    {stationItems.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 space-y-1.5"
                      >
                        <div className="font-sans font-bold text-sm text-[#0F172A] dark:text-[#F4F6FA]">
                          <span className="font-mono font-extrabold text-[#2563EB] dark:text-[#F5B800] mr-1.5">
                            {item.quantity}x
                          </span>
                          {item.productName}
                        </div>
                        <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                          {item.variantLabel} (Prep target: {item.prepTimeMin}m)
                        </div>

                        {item.modifiers.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {item.modifiers.map((mod) => (
                              <span
                                key={mod.id}
                                className={`px-2.5 py-1 rounded-lg text-xs font-mono ${
                                  mod.isMilkSwap || mod.allergenTag === "Soy"
                                    ? "bg-[#F5B800] text-[#0B1020] font-extrabold uppercase"
                                    : "bg-white dark:bg-[#131B2E] text-[#0F172A] dark:text-[#F4F6FA] font-semibold border border-slate-200 dark:border-white/15"
                                }`}
                              >
                                {mod.isMilkSwap ? "MILK SWAP: " : "+ "}
                                {mod.modifierName}
                              </span>
                            ))}
                          </div>
                        )}

                        {item.notes && (
                          <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/40 text-amber-800 dark:text-[#F5B800] font-semibold text-xs flex items-center gap-1.5">
                            <AlertOctagon className="w-4 h-4 shrink-0" />
                            <span>{item.notes}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Large Tap-to-Bump Footer */}
                <div className="p-3.5 border-t border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-[#080C18] flex items-center gap-2">
                  {currentStationStatus !== "NEW" && (
                    <button
                      onClick={() =>
                        handleBumpTicket(
                          order.id,
                          currentStationStatus === "COMPLETED"
                            ? "READY"
                            : currentStationStatus === "READY"
                            ? "PREPARING"
                            : "NEW"
                        )
                      }
                      className="h-11 px-3 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/15 text-xs font-semibold flex items-center gap-1 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Undo
                    </button>
                  )}

                  {currentStationStatus === "NEW" && (
                    <button
                      onClick={() => handleBumpTicket(order.id, "PREPARING")}
                      className="flex-1 h-11 rounded-xl bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition"
                    >
                      <Flame className="w-4 h-4" />
                      <span>Start Preparing</span>
                    </button>
                  )}

                  {currentStationStatus === "PREPARING" && (
                    <button
                      onClick={() => handleBumpTicket(order.id, "READY")}
                      className="flex-1 h-11 rounded-xl bg-[#10B981] hover:opacity-95 text-[#0B1020] font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Bump Ready</span>
                    </button>
                  )}

                  {currentStationStatus === "READY" &&
                    (order.channel === "DELIVERY" &&
                    order.deliveryInfo?.riderStatus !== "OUT_FOR_DELIVERY" &&
                    order.deliveryInfo?.riderStatus !== "DELIVERED" ? (
                      <>
                        <button
                          onClick={() => handleHandToRider(order.orderCode)}
                          className="flex-1 h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition"
                        >
                          <Bike className="w-4 h-4 text-[#F5B800]" />
                          <span>Hand to Rider</span>
                        </button>
                        <button
                          onClick={() =>
                            handleBumpTicket(order.id, "COMPLETED")
                          }
                          className="h-11 px-3.5 rounded-xl bg-[#10B981] text-[#0B1020] font-bold text-xs flex items-center justify-center gap-1"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Done</span>
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => handleBumpTicket(order.id, "COMPLETED")}
                        className="flex-1 h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Complete Handoff</span>
                      </button>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick 86 Drawer */}
      {show86Drawer && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex justify-end">
          <div className="w-full max-w-md bg-white dark:bg-[#131B2E] text-[#0F172A] dark:text-[#F4F6FA] h-full border-l border-slate-200 dark:border-white/10 flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <h3 className="font-sans font-bold text-base">
                Toggle 86&apos;d (Out of Stock) Items
              </h3>
              <button
                onClick={() => setShow86Drawer(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-5 text-xs flex-1">
              <div>
                <div className="font-semibold mb-2">Busy Mode Pickup ETA</div>
                <div className="grid grid-cols-3 gap-2 font-mono font-bold">
                  {[0, 10, 20].map((m) => (
                    <button
                      key={m}
                      onClick={() =>
                        handleToggle86({
                          targetType: "BUSY_MODE",
                          targetId: "default",
                          busyModeExtraMins: m,
                        })
                      }
                      className={`py-2 rounded-xl border transition ${
                        busyModeExtraMins === m
                          ? "bg-[#F5B800] text-[#0B1020] border-[#F5B800]"
                          : "bg-slate-50 dark:bg-[#080C18] border-slate-200 dark:border-white/10"
                      }`}
                    >
                      {m === 0 ? "Normal (+0m)" : `+${m} mins`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-semibold">Modifiers &amp; Milk Swaps</div>
                {modifierGroups.map((mg) => (
                  <div key={mg.id} className="space-y-1.5">
                    <div className="text-[#64748B] dark:text-[#94A3B8] font-medium">
                      {mg.name}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {mg.modifiers.map((mod) => (
                        <button
                          key={mod.id}
                          onClick={() =>
                            handleToggle86({
                              targetType: "MODIFIER",
                              targetId: mod.id,
                              isAvailable: !mod.isAvailable,
                            })
                          }
                          className={`px-2.5 py-2 rounded-lg border text-left flex justify-between font-mono ${
                            mod.isAvailable
                              ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-[#10B981]"
                              : "bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-[#F43F5E] line-through"
                          }`}
                        >
                          <span className="truncate font-sans">{mod.name}</span>
                          <span className="font-bold ml-1">
                            {mod.isAvailable ? "IN" : "86"}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="font-semibold">Menu Items</div>
                {products.map((prod) => (
                  <div
                    key={prod.id}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 flex items-center justify-between"
                  >
                    <span className="font-medium">{prod.name}</span>
                    <button
                      onClick={() =>
                        handleToggle86({
                          targetType: "PRODUCT",
                          targetId: prod.id,
                          isAvailable: !prod.isAvailable,
                        })
                      }
                      className={`px-3 py-1 rounded-lg font-mono font-bold ${
                        prod.isAvailable
                          ? "bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-[#10B981]"
                          : "bg-[#F43F5E] text-white"
                      }`}
                    >
                      {prod.isAvailable ? "Available" : "86 Sold Out"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
