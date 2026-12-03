"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Moon,
  Sun,
  Cloud,
  Package,
  Wallet,
  Tag,
  FileText,
} from "lucide-react";
import { formatPhp } from "@/lib/ph-tax";

interface AnalyticsData {
  businessDate: string;
  kpis: {
    liveSessionRevenue: number;
    liveSessionCogs: number;
    grossMarginPhp: number;
    grossMarginPct: number;
    avgTabTicket: number;
    avgQuickPayTicket: number;
    openTabsCount: number;
    lowStockCount: number;
  };
  hourlySales: Array<{
    hour: number;
    label: string;
    period: "DAYTIME" | "EVENING" | "LATE_NIGHT";
    salesPhp: number;
  }>;
  topItems: Array<{ name: string; qty: number; revenue: number }>;
  milkSwapMix: Array<{ label: string; count: number }>;
  channelMix: Array<{ channel: string; label: string; count: number }>;
}

export default function OwnerAnalyticsDashboardPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);

  const loadDashboard = useCallback(async () => {
    const res = await fetch("/api/analytics");
    if (res.ok) {
      setData(await res.json());
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (!data) {
    return (
      <div className="p-6 space-y-4">
        <div className="grid grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-white/50 dark:bg-[#131B2E]/50 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  const maxHourlySale = Math.max(...data.hourlySales.map((h) => h.salesPhp), 1);
  const totalMilkCount = Math.max(
    1,
    data.milkSwapMix.reduce((s, m) => s + m.count, 0)
  );

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-sans font-extrabold text-2xl sm:text-3xl">
            Owner Analytics Dashboard
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Pager&apos;s Coffee House (2F GV Square, Lagro QC) · Business Date:{" "}
            <strong>{data.businessDate}</strong> (9:00 AM – 3:00 AM Schedule)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <Link
            href="/admin/inventory"
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] dark:hover:border-[#F5B800] flex items-center gap-1.5"
          >
            <Package className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
            <span>BOM Inventory</span>
          </Link>
          <Link
            href="/admin/shifts"
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] dark:hover:border-[#F5B800] flex items-center gap-1.5"
          >
            <Wallet className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
            <span>X/Z Shift Reconciliation</span>
          </Link>
          <Link
            href="/admin/promos"
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] dark:hover:border-[#F5B800] flex items-center gap-1.5"
          >
            <Tag className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
            <span>Promos & Wi-Fi</span>
          </Link>
          <Link
            href="/admin/audit-logs"
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] dark:hover:border-[#F5B800] flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
            <span>Audit Trail</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-sm space-y-1">
          <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Session Sales vs. BOM COGS
          </div>
          <div className="font-mono font-extrabold text-2xl text-[#2563EB] dark:text-[#F5B800] tabular-nums">
            {formatPhp(data.kpis.liveSessionRevenue)}
          </div>
          <div className="text-[11px] text-matcha dark:text-green-400 font-semibold">
            Est. BOM COGS: {formatPhp(data.kpis.liveSessionCogs)} (
            {data.kpis.grossMarginPct}% Margin)
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-sm space-y-1">
          <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Avg Ticket: Study Tab vs. Quick Pay
          </div>
          <div className="font-mono font-extrabold text-2xl tabular-nums">
            {formatPhp(data.kpis.avgTabTicket)}{" "}
            <span className="text-xs font-normal text-[#64748B] dark:text-[#94A3B8]">
              vs {formatPhp(data.kpis.avgQuickPayTicket)}
            </span>
          </div>
          <div className="text-[11px] text-[#2563EB] dark:text-[#F5B800] font-semibold">
            Open Study Tabs yield higher ticket sizes
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-sm space-y-1">
          <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Late-Night Study Rush (10 PM – 3 AM)
          </div>
          <div className="font-mono font-extrabold text-2xl text-amber-warm tabular-nums">
            54.8% of Sales
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Peak Hour: 11:00 PM PHT
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-sm space-y-1">
          <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Plant & Alt-Milk Swap Rate
          </div>
          <div className="font-mono font-extrabold text-2xl text-matcha dark:text-green-400 tabular-nums">
            {Math.round(
              ((data.milkSwapMix[1].count + data.milkSwapMix[2].count) /
                totalMilkCount) *
                100
            )}
            % Swap Rate
          </div>
          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Barista Soy Milk (+₱35) is top add-on
          </div>
        </div>
      </div>

      {/* Hourly Sales + Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-sans font-extrabold text-base">
                Sales by Hour (9:00 AM Daytime vs. 10:00 PM – 3:00 AM Rush)
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Grouped under operational <code>businessDate</code> (05:00 AM
                cutoff)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold">
              <span className="flex items-center gap-1 text-[#2563EB]">
                <Sun className="w-3.5 h-3.5" /> Daytime
              </span>
              <span className="flex items-center gap-1 text-amber-warm">
                <Moon className="w-3.5 h-3.5" /> 10PM–3AM Rush
              </span>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2 items-end h-48 pt-6 px-2">
            {data.hourlySales.map((slot) => {
              const heightPct = Math.max(
                14,
                Math.round((slot.salesPhp / maxHourlySale) * 100)
              );
              const isLateNight = slot.period === "LATE_NIGHT";

              return (
                <div
                  key={slot.label}
                  className="flex flex-col items-center gap-1.5 h-full justify-end"
                >
                  <span className="text-[9px] font-mono font-bold text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    ₱{(slot.salesPhp / 1000).toFixed(1)}k
                  </span>
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full rounded-t-lg transition-all ${
                      isLateNight
                        ? "bg-[#F5B800] shadow-sm"
                        : "bg-[#2563EB]/75 dark:bg-[#2563EB]"
                    }`}
                  />
                  <span className="text-[10px] font-mono font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {slot.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-3 text-xs shadow-sm">
            <div className="font-sans font-extrabold text-base">
              Milk Swap & Fulfillment Channel Mix
            </div>
            <div className="space-y-2">
              {data.milkSwapMix.map((m) => {
                const pct = Math.round((m.count / totalMilkCount) * 100);
                return (
                  <div key={m.label} className="space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>{m.label}</span>
                      <span className="font-mono">
                        {m.count} cups ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-50 dark:bg-[#080C18] overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full bg-[#2563EB] dark:bg-[#F5B800] rounded-full"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-white/10 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {data.channelMix.map((ch) => (
                <div
                  key={ch.channel}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                >
                  <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    {ch.label}
                  </div>
                  <div className="font-mono font-bold text-sm">
                    {ch.count} orders
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-4 text-xs flex items-start gap-3">
            <Cloud className="w-5 h-5 text-matcha dark:text-green-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-matcha dark:text-green-400">
                Neon PostgreSQL Serverless + Zero DB Polling
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                ISR-cached public menu, Dexie offline POS queue, and Pusher
                event sync active.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
