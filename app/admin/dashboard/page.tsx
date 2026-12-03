"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  Coffee,
  FileText,
  Flame,
  Moon,
  Package,
  RefreshCw,
  ShoppingBag,
  Sun,
  Tag,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { formatPhp } from "@/lib/ph-tax";

type RangeKey = "today" | "7d" | "all";

interface AnalyticsData {
  source?: "neon" | "memory";
  range?: RangeKey;
  businessDate: string;
  kpis: {
    liveSessionRevenue: number;
    liveSessionCogs: number;
    grossMarginPhp: number;
    grossMarginPct: number;
    orderCount: number;
    avgTicket: number;
    avgTabTicket: number;
    avgQuickPayTicket: number;
    tabOrderCount: number;
    quickPayOrderCount: number;
    lateNightSharePct: number;
    peakHourLabel: string;
    peakHourRevenue: number;
    openTabsCount: number;
    pendingVerificationCount: number;
    activeQueueCount: number;
    lowStockCount: number;
    totalInventoryValuePhp: number;
  };
  hourlySales: Array<{
    hour: number;
    label: string;
    period: "DAYTIME" | "EVENING" | "LATE_NIGHT";
    salesPhp: number;
    ordersCount?: number;
  }>;
  topItems: Array<{ name: string; qty: number; revenue: number }>;
  milkSwapMix: Array<{ label: string; count: number }>;
  channelMix: Array<{
    channel: string;
    label: string;
    count: number;
    revenue?: number;
  }>;
  lowStockIngredients?: Array<{
    id: string;
    name: string;
    sku: string;
    category: string;
    unit: string;
    currentStock: number;
    reorderThreshold: number;
  }>;
  recentOrders?: Array<{
    orderCode: string;
    channel: string;
    status: string;
    paymentStatus: string;
    grandTotal: number;
    customerName: string;
    createdAt: string;
  }>;
}

const RANGE_LABELS: Record<RangeKey, string> = {
  today: "Today's Session",
  "7d": "Last 7 Days",
  all: "All Time",
};

function formatChannelShort(channel: string): string {
  switch (channel) {
    case "DINE_IN":
      return "Study Lounge";
    case "OUTDOOR":
      return "Al-Fresco";
    case "CURBSIDE":
      return "Curbside";
    case "IN_STORE_PICKUP":
      return "Web Pickup";
    case "TAKEOUT":
      return "Takeout";
    case "DELIVERY":
      return "Delivery";
    default:
      return channel;
  }
}

function formatStatusBadge(status: string): string {
  switch (status) {
    case "PENDING_VERIFICATION":
      return "Verify Pay";
    case "COMPLETED":
      return "Completed";
    case "PREPARING":
      return "Preparing";
    case "READY":
      return "Ready";
    case "NEW":
      return "In Queue";
    default:
      return status;
  }
}

export default function OwnerAnalyticsDashboardPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [range, setRange] = useState<RangeKey>("today");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadDashboard = useCallback(async (selectedRange: RangeKey) => {
    setIsRefreshing(true);
    try {
      const res = await fetch(`/api/analytics?range=${selectedRange}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(range);
  }, [loadDashboard, range]);

  if (!data) {
    return (
      <div className="p-4 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-8 w-72 rounded-xl bg-slate-200 dark:bg-[#131B2E] animate-pulse" />
            <div className="h-4 w-96 rounded-lg bg-slate-200 dark:bg-[#131B2E] animate-pulse" />
          </div>
          <div className="h-10 w-64 rounded-xl bg-slate-200 dark:bg-[#131B2E] animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-32 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-72 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 animate-pulse" />
          <div className="lg:col-span-5 h-72 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 animate-pulse" />
        </div>
      </div>
    );
  }

  const maxHourlySale = Math.max(...data.hourlySales.map((h) => h.salesPhp), 1);
  const totalMilkCount = data.milkSwapMix.reduce((s, m) => s + m.count, 0);
  const altMilkCount = data.milkSwapMix
    .slice(1)
    .reduce((s, m) => s + m.count, 0);
  const altMilkPct =
    totalMilkCount > 0 ? Math.round((altMilkCount / totalMilkCount) * 100) : 0;

  const topAltMilk = data.milkSwapMix
    .slice(1)
    .sort((a, b) => b.count - a.count)[0];

  const lowStockList = data.lowStockIngredients ?? [];
  const recentOrders = data.recentOrders ?? [];

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-sans font-extrabold text-2xl sm:text-3xl tracking-tight text-[#0F172A] dark:text-white">
              Owner Analytics Dashboard
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {data.source === "neon" ? "Live Store Data" : "Local Session"}
            </span>
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Pager&apos;s Coffee House (2F GV Square, Lagro QC) · Business Date:{" "}
            <strong className="text-[#0F172A] dark:text-slate-200">
              {data.businessDate}
            </strong>{" "}
            (9:00 AM – 3:00 AM Schedule)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Range Switcher */}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-xs font-bold">
            {(["today", "7d", "all"] as RangeKey[]).map((key) => {
              const active = range === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRange(key)}
                  className={`px-3 py-1.5 rounded-lg transition ${
                    active
                      ? "bg-[#2563EB] text-white dark:bg-[#F5B800] dark:text-[#080C18] shadow-sm"
                      : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
                  }`}
                >
                  {RANGE_LABELS[key]}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => loadDashboard(range)}
            disabled={isRefreshing}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] dark:hover:border-[#F5B800] text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800] ${
                isRefreshing ? "animate-spin" : ""
              }`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Quick Admin Navigation + Live Floor Operations Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <Link
            href="/admin/inventory"
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] dark:hover:border-[#F5B800] flex items-center gap-1.5 transition"
          >
            <Package className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
            <span>Inventory & Stock</span>
          </Link>
          <Link
            href="/admin/shifts"
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] dark:hover:border-[#F5B800] flex items-center gap-1.5 transition"
          >
            <Wallet className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
            <span>X/Z Shift Reconciliation</span>
          </Link>
          <Link
            href="/admin/promos"
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] dark:hover:border-[#F5B800] flex items-center gap-1.5 transition"
          >
            <Tag className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
            <span>Promos & Wi-Fi</span>
          </Link>
          <Link
            href="/admin/audit-logs"
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] dark:hover:border-[#F5B800] flex items-center gap-1.5 transition"
          >
            <FileText className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
            <span>Audit Trail</span>
          </Link>
        </div>

        {/* Live Floor Status Pills */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
            <span className="text-[#64748B] dark:text-[#94A3B8]">
              Active Queue:
            </span>
            <strong className="font-mono text-[#0F172A] dark:text-white">
              {data.kpis.activeQueueCount}
            </strong>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
            <span className="text-[#64748B] dark:text-[#94A3B8]">
              Open Study Tabs:
            </span>
            <strong className="font-mono text-[#0F172A] dark:text-white">
              {data.kpis.openTabsCount}
            </strong>
          </div>
          {data.kpis.pendingVerificationCount > 0 && (
            <Link
              href="/pos"
              className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-[#F5B800] font-bold flex items-center gap-1.5 hover:bg-amber-500/20 transition"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                {data.kpis.pendingVerificationCount} Payment
                {data.kpis.pendingVerificationCount === 1 ? "" : "s"} to Verify
              </span>
            </Link>
          )}
        </div>
      </div>

      {/* 4 Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Sales & Gross Margin */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>{RANGE_LABELS[range]} Sales</span>
            <TrendingUp className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
          </div>
          <div className="font-mono font-extrabold text-2xl text-[#2563EB] dark:text-[#F5B800] tabular-nums">
            {formatPhp(data.kpis.liveSessionRevenue)}
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              COGS: {formatPhp(data.kpis.liveSessionCogs)} (
              {data.kpis.grossMarginPct}% Margin)
            </span>
            <span className="font-mono text-[#64748B] dark:text-[#94A3B8]">
              {data.kpis.orderCount} orders
            </span>
          </div>
        </div>

        {/* Card 2: Average Ticket */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>Average Ticket Size</span>
            <ShoppingBag className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
          </div>
          <div className="font-mono font-extrabold text-2xl tabular-nums text-[#0F172A] dark:text-white">
            {formatPhp(data.kpis.avgTicket)}
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] flex items-center justify-between gap-2">
            <span>
              Study Tab:{" "}
              <strong className="font-mono text-[#0F172A] dark:text-slate-200">
                {data.kpis.tabOrderCount > 0
                  ? formatPhp(data.kpis.avgTabTicket)
                  : "—"}
              </strong>
            </span>
            <span>
              Quick Pay:{" "}
              <strong className="font-mono text-[#0F172A] dark:text-slate-200">
                {data.kpis.quickPayOrderCount > 0
                  ? formatPhp(data.kpis.avgQuickPayTicket)
                  : "—"}
              </strong>
            </span>
          </div>
        </div>

        {/* Card 3: Late-Night Study Rush */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>Late-Night Rush (10 PM – 3 AM)</span>
            <Moon className="w-4 h-4 text-[#F5B800]" />
          </div>
          <div className="font-mono font-extrabold text-2xl text-amber-600 dark:text-[#F5B800] tabular-nums">
            {data.kpis.lateNightSharePct}% of Sales
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Peak Hour:{" "}
            <strong className="text-[#0F172A] dark:text-slate-200">
              {data.kpis.peakHourLabel}
            </strong>{" "}
            {data.kpis.peakHourRevenue > 0 && (
              <span className="font-mono">
                ({formatPhp(data.kpis.peakHourRevenue)})
              </span>
            )}
          </div>
        </div>

        {/* Card 4: Inventory & Milk Swaps */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>Stock Valuation & Alerts</span>
            <Package className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="font-mono font-extrabold text-2xl text-[#0F172A] dark:text-white tabular-nums">
            {formatPhp(data.kpis.totalInventoryValuePhp)}
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <Link
              href="/admin/inventory"
              className={`font-bold inline-flex items-center gap-1 hover:underline ${
                data.kpis.lowStockCount > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {data.kpis.lowStockCount > 0
                ? `${data.kpis.lowStockCount} Low Stock Alerts`
                : "All Stock Healthy"}
              <ArrowUpRight className="w-3 h-3" />
            </Link>
            <span className="text-[#64748B] dark:text-[#94A3B8]">
              {altMilkPct}% Alt-Milk
            </span>
          </div>
        </div>
      </div>

      {/* Main Analytics Row: Hourly Sales + Channel & Milk Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Hourly Sales Bar Chart */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-white">
                Sales by Hour (9:00 AM Daytime vs. 10:00 PM – 3:00 AM Rush)
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Grouped by Philippine operational day (5:00 AM daily cutoff)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold">
              <span className="flex items-center gap-1 text-[#2563EB]">
                <Sun className="w-3.5 h-3.5" /> Daytime
              </span>
              <span className="flex items-center gap-1 text-amber-600 dark:text-[#F5B800]">
                <Moon className="w-3.5 h-3.5" /> 10PM–3AM Rush
              </span>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-1.5 sm:gap-2 items-end h-52 pt-6 px-1">
            {data.hourlySales.map((slot) => {
              const heightPct =
                slot.salesPhp > 0
                  ? Math.max(
                      12,
                      Math.round((slot.salesPhp / maxHourlySale) * 100)
                    )
                  : 4;
              const isLateNight = slot.period === "LATE_NIGHT";

              return (
                <div
                  key={slot.label}
                  title={`${slot.label}: ${formatPhp(slot.salesPhp)}${
                    typeof slot.ordersCount === "number"
                      ? ` (${slot.ordersCount} orders)`
                      : ""
                  }`}
                  className="flex flex-col items-center gap-1.5 h-full justify-end group"
                >
                  <span className="text-[9px] font-mono font-bold text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {slot.salesPhp > 0
                      ? slot.salesPhp >= 1000
                        ? `₱${(slot.salesPhp / 1000).toFixed(1)}k`
                        : `₱${Math.round(slot.salesPhp)}`
                      : "—"}
                  </span>
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full rounded-t-lg transition-all ${
                      slot.salesPhp === 0
                        ? "bg-slate-200 dark:bg-white/10"
                        : isLateNight
                        ? "bg-[#F5B800] shadow-sm group-hover:brightness-110"
                        : "bg-[#2563EB]/80 dark:bg-[#2563EB] group-hover:brightness-110"
                    }`}
                  />
                  <span className="text-[10px] font-mono font-semibold text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                    {slot.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Milk Swap & Channel Mix */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-4 text-xs shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-white">
              Milk Swap & Channel Mix
            </h2>
            {topAltMilk && topAltMilk.count > 0 && (
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                Top swap: {topAltMilk.label}
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            {totalMilkCount === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-2">
                No beverage milk usage recorded in this period yet.
              </p>
            ) : (
              data.milkSwapMix.map((m) => {
                const pct = Math.round((m.count / totalMilkCount) * 100);
                return (
                  <div key={m.label} className="space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span className="text-[#0F172A] dark:text-slate-200">
                        {m.label}
                      </span>
                      <span className="font-mono text-[#64748B] dark:text-[#94A3B8]">
                        {m.count} cups ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-[#080C18] overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full bg-[#2563EB] dark:bg-[#F5B800] rounded-full transition-all"
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-white/10 grid grid-cols-2 sm:grid-cols-3 gap-2">
            {data.channelMix.map((ch) => (
              <div
                key={ch.channel}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
              >
                <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                  {ch.label}
                </div>
                <div className="font-mono font-bold text-sm text-[#0F172A] dark:text-white">
                  {ch.count} orders
                </div>
                {typeof ch.revenue === "number" && ch.revenue > 0 && (
                  <div className="font-mono text-[10px] text-[#2563EB] dark:text-[#F5B800]">
                    {formatPhp(ch.revenue)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Operational Row: Top Sellers + Recent Orders + Low Stock Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Selling Items */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#F5B800]" />
              <h2 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-white">
                Top Selling Items
              </h2>
            </div>
            <Link
              href="/admin/menu"
              className="text-xs font-bold text-[#2563EB] dark:text-[#F5B800] hover:underline"
            >
              Menu Editor
            </Link>
          </div>
          {data.topItems.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              <Coffee className="w-7 h-7 mx-auto mb-2 opacity-40" />
              No item sales recorded in this period yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/5">
              {data.topItems.map((item, idx) => (
                <div
                  key={item.name}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 dark:hover:bg-white/[0.02]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-mono font-bold text-[11px] shrink-0 ${
                        idx === 0
                          ? "bg-[#F5B800] text-[#080C18]"
                          : "bg-slate-100 dark:bg-[#080C18] text-[#64748B] dark:text-[#94A3B8]"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0F172A] dark:text-white truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {item.qty} sold
                      </div>
                    </div>
                  </div>
                  <div className="font-mono font-bold text-[#0F172A] dark:text-white tabular-nums shrink-0">
                    {formatPhp(item.revenue)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Orders */}
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
            <h2 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-white">
              Recent Tickets
            </h2>
            <Link
              href="/pos"
              className="text-xs font-bold text-[#2563EB] dark:text-[#F5B800] hover:underline"
            >
              Open POS
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              No orders found for this period.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/5">
              {recentOrders.map((ord) => (
                <div
                  key={ord.orderCode}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 dark:hover:bg-white/[0.02]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#0F172A] dark:text-white">
                        {ord.orderCode}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-[#080C18] text-[#64748B] dark:text-[#94A3B8]">
                        {formatChannelShort(ord.channel)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                      {ord.customerName} · {formatStatusBadge(ord.status)}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-[#0F172A] dark:text-white tabular-nums shrink-0">
                    {formatPhp(ord.grandTotal)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low Stock Watchlist */}
        <div className="lg:col-span-3 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
            <h2 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-white">
              Low Stock Watch
            </h2>
            <Link
              href="/admin/inventory"
              className="text-xs font-bold text-[#2563EB] dark:text-[#F5B800] hover:underline"
            >
              Restock
            </Link>
          </div>
          {lowStockList.length === 0 ? (
            <div className="p-8 text-center text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
              All raw ingredients are above reorder levels.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/5">
              {lowStockList.map((ing) => (
                <div
                  key={ing.id}
                  className="px-5 py-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A] dark:text-white truncate">
                      {ing.name}
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      Reorder at {ing.reorderThreshold.toLocaleString()}{" "}
                      {ing.unit}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                    {ing.currentStock.toLocaleString()} {ing.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
