"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Wallet,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  FileCheck2,
  Printer,
  AlertCircle,
  CheckCircle2,
  Calculator,
} from "lucide-react";
import { formatPhp, roundPhp } from "@/lib/ph-tax";
import type { CashMovementRecord, ShiftRecord } from "@/lib/store";

interface ShiftReportResponse {
  businessDate: string;
  cutoffHourPht: number;
  shift: ShiftRecord;
  cashMovements: CashMovementRecord[];
  summary: {
    orderCount: number;
    voidCount: number;
    grossSales: number;
    netSales: number;
    totalVat: number;
    totalVatExempt: number;
    totalScPwdDiscount: number;
    totalPromoDiscount: number;
    openingCash: number;
    cashSales: number;
    cashInTotal: number;
    pettyCashOutTotal: number;
    expectedCash: number;
    actualCash: number | null;
    variance: number | null;
    paymentBreakdown: Record<
      "CASH" | "GCASH" | "MAYA" | "QR_PH" | "CARD",
      number
    >;
  };
}

const PH_DENOMINATIONS = [1000, 500, 200, 100, 50, 20, 10, 5, 1];

export default function ShiftsReconciliationPage() {
  const [report, setReport] = useState<ShiftReportResponse | null>(null);
  const [readingMode, setReadingMode] = useState<"X_READING" | "Z_READING">(
    "X_READING"
  );

  // Petty Cash / Cash In Form
  const [mvType, setMvType] = useState<"PETTY_CASH_OUT" | "CASH_IN">(
    "PETTY_CASH_OUT"
  );
  const [mvAmount, setMvAmount] = useState("");
  const [mvReason, setMvReason] = useState("");
  const [mvApprover, setMvApprover] = useState("Marco Santos (Shift Mgr)");

  // Z-Reading Physical Cash Count Denomination Breakdown
  const [denomCounts, setDenomCounts] = useState<Record<string, number>>({
    "1000": 3,
    "500": 2,
    "200": 2,
    "100": 3,
    "50": 1,
    "20": 0,
    "10": 0,
    "5": 0,
    "1": 0,
  });
  const [zNotes, setZNotes] = useState("");
  const [blindCountEnabled, setBlindCountEnabled] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    const res = await fetch("/api/shifts");
    if (res.ok) {
      const data = await res.json();
      setReport(data);
    }
  }, []);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const countedDrawerCash = PH_DENOMINATIONS.reduce(
    (sum, d) => sum + d * (denomCounts[String(d)] || 0),
    0
  );

  const handleCashMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    const amt = parseFloat(mvAmount);
    if (isNaN(amt) || amt <= 0) return;

    const res = await fetch("/api/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CASH_MOVEMENT",
        type: mvType,
        amount: amt,
        reason: mvReason,
        approvedByName: mvApprover,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setReport(data.report);
      setMvAmount("");
      setMvReason("");
      setStatusMessage(`✓ Recorded ${mvType} of ${formatPhp(amt)}`);
    }
  };

  const handleCloseZReading = async () => {
    setStatusMessage(null);
    const res = await fetch("/api/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CLOSE_Z_READING",
        actualCash: countedDrawerCash,
        denominationJson: denomCounts,
        notes: zNotes || "3:00 AM End-of-Business-Day Closing Count",
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setReport(data.report);
      setReadingMode("Z_READING");
      setStatusMessage(
        "✓ Z-Reading finalized and logged to Immutable Audit Log!"
      );
    }
  };

  const handleReopenShift = async () => {
    const res = await fetch("/api/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "OPEN_SHIFT",
        openingCash: 5000,
        notes: "New 9:00 AM Opening Float",
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setReport(data.report);
      setStatusMessage("✓ Opened new operational shift with ₱5,000.00 float.");
    }
  };

  if (!report) {
    return (
      <div className="p-6">
        <div className="h-64 rounded-2xl bg-white/50 dark:bg-[#131B2E]/50 animate-pulse" />
      </div>
    );
  }

  const liveVariance = roundPhp(
    countedDrawerCash - report.summary.expectedCash
  );

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-[#2563EB]/15 text-[#2563EB] dark:bg-[#F5B800]/20 dark:text-[#F5B800] mb-1">
            <Clock className="w-3.5 h-3.5" />
            <span>
              Business Date: {report.businessDate} (9:00 AM – 3:00 AM • 05:00
              PHT Cutoff)
            </span>
          </div>
          <h1 className="font-sans font-extrabold text-2xl sm:text-3xl">
            Shift Cash Drawer & Late-Night X/Z Reconciliation
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Orders placed between 12:00 AM and 04:59 AM PHT reconcile under the
            same operational business day.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {report.shift?.status === "CLOSED" && (
            <button
              onClick={handleReopenShift}
              className="px-4 py-2.5 rounded-xl bg-matcha text-white text-xs font-bold"
            >
              + Open New Shift Float
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="px-4 py-2.5 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal text-xs font-bold flex items-center gap-2"
          >
            <Printer className="w-4 h-4" />
            <span>Print {readingMode.replace("_", "-")}</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-2xl bg-matcha/15 border border-matcha text-matcha dark:text-green-400 text-xs font-bold">
          {statusMessage}
        </div>
      )}

      {/* Main 12-Col Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 4 Cols: Denomination Calculator & Petty Cash Form */}
        <div className="lg:col-span-5 space-y-5">
          {/* Physical Drawer Count Denomination Calculator */}
          <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-4 text-xs shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-sans font-extrabold text-base">
                <Calculator className="w-5 h-5 text-[#2563EB] dark:text-[#F5B800]" />
                <span>Blind Cash Count (PHP)</span>
              </div>
              <div className="flex items-center gap-2">
                {report.shift?.status === "OPEN" && (
                  <button
                    type="button"
                    onClick={() => setBlindCountEnabled((p) => !p)}
                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[10px] font-bold"
                  >
                    {blindCountEnabled ? "Blind: ON" : "Blind: OFF"}
                  </button>
                )}
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                    report.shift?.status === "OPEN"
                      ? "bg-matcha/15 text-matcha dark:text-green-400"
                      : "bg-gray-500/20 text-gray-400"
                  }`}
                >
                  Shift {report.shift?.status}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {PH_DENOMINATIONS.map((denom) => (
                <div
                  key={denom}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 flex items-center justify-between"
                >
                  <span className="font-mono font-bold">₱{denom}</span>
                  <input
                    type="number"
                    min={0}
                    value={denomCounts[String(denom)] ?? 0}
                    onChange={(e) =>
                      setDenomCounts((prev) => ({
                        ...prev,
                        [String(denom)]: Math.max(
                          0,
                          parseInt(e.target.value || "0", 10)
                        ),
                      }))
                    }
                    className="w-14 text-right font-mono font-bold bg-white dark:bg-[#131B2E] px-1.5 py-1 rounded border border-slate-200 dark:border-white/10"
                  />
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 space-y-1.5">
              <div className="flex justify-between">
                <span>Actual Counted Drawer Cash:</span>
                <span className="font-mono font-bold text-[#2563EB] dark:text-[#F5B800] tabular-nums">
                  {formatPhp(countedDrawerCash)}
                </span>
              </div>
              {report.shift?.status === "OPEN" && blindCountEnabled ? (
                <div className="text-[11px] text-amber-warm font-semibold pt-1 border-t border-slate-200 dark:border-white/10">
                  Blind Count Active: Expected Cash &amp; Variance are hidden
                  until Z-Reading close.
                </div>
              ) : (
                <>
                  <div className="flex justify-between">
                    <span>Expected Drawer Cash:</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatPhp(report.summary.expectedCash)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-white/10 font-bold">
                    <span>Cash Variance (Over / Short):</span>
                    <span
                      className={`font-mono tabular-nums ${
                        Math.abs(liveVariance) < 0.01
                          ? "text-matcha dark:text-green-400"
                          : "text-red-500"
                      }`}
                    >
                      {liveVariance >= 0
                        ? `+${formatPhp(liveVariance)}`
                        : formatPhp(liveVariance)}
                    </span>
                  </div>
                </>
              )}
            </div>

            <input
              type="text"
              value={zNotes}
              onChange={(e) => setZNotes(e.target.value)}
              placeholder="Closing Shift Notes / Variance Explanation..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
            />

            <button
              onClick={handleCloseZReading}
              className="w-full py-3 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal font-bold shadow-md"
            >
              Close Business Day & Generate Final Z-Reading
            </button>
          </div>

          {/* Petty Cash / Cash In Log Form */}
          <form
            onSubmit={handleCashMovement}
            className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-3.5 text-xs shadow-sm"
          >
            <div className="font-sans font-extrabold text-base">
              Petty Cash Out / Cash Float In
            </div>
            <div className="grid grid-cols-2 gap-2 font-bold">
              <button
                type="button"
                onClick={() => setMvType("PETTY_CASH_OUT")}
                className={`py-2.5 rounded-xl border flex items-center justify-center gap-1.5 ${
                  mvType === "PETTY_CASH_OUT"
                    ? "bg-[#F5B800] text-charcoal border-amber-warm"
                    : "bg-slate-50 dark:bg-[#080C18] border-slate-200 dark:border-white/10"
                }`}
              >
                <ArrowUpRight className="w-4 h-4" /> Petty Cash Out
              </button>
              <button
                type="button"
                onClick={() => setMvType("CASH_IN")}
                className={`py-2.5 rounded-xl border flex items-center justify-center gap-1.5 ${
                  mvType === "CASH_IN"
                    ? "bg-matcha text-white border-matcha"
                    : "bg-slate-50 dark:bg-[#080C18] border-slate-200 dark:border-white/10"
                }`}
              >
                <ArrowDownLeft className="w-4 h-4" /> Cash Float In
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.01"
                placeholder="Amount (₱)"
                value={mvAmount}
                onChange={(e) => setMvAmount(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono font-bold"
                required
              />
              <input
                type="text"
                placeholder="Approved By (Manager)"
                value={mvApprover}
                onChange={(e) => setMvApprover(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                required
              />
            </div>

            <input
              type="text"
              placeholder="Mandatory Reason (e.g. Emergency Tube Ice & Distilled Water)"
              value={mvReason}
              onChange={(e) => setMvReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
              required
            />

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-[#2563EB] text-[#2563EB] dark:text-[#F5B800] font-bold"
            >
              Record Drawer Movement
            </button>
          </form>
        </div>

        {/* Right 7 Cols: Official X-Reading & Z-Reading Report & Petty Cash Log */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-4">
              <div>
                <h2 className="font-sans font-extrabold text-lg">
                  {readingMode === "X_READING"
                    ? "X-Reading (Mid-Shift Live Snapshot)"
                    : "Z-Reading (End-of-Business-Day Final Report)"}
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Pager&apos;s Coffee House • 2F GV Square, Lagro QC • Business
                  Date: <strong>{report.businessDate}</strong>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-50 dark:bg-[#080C18] text-xs font-bold">
                <button
                  onClick={() => setReadingMode("X_READING")}
                  className={`px-3 py-1.5 rounded-lg ${
                    readingMode === "X_READING"
                      ? "bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal"
                      : ""
                  }`}
                >
                  X-Reading
                </button>
                <button
                  onClick={() => setReadingMode("Z_READING")}
                  className={`px-3 py-1.5 rounded-lg ${
                    readingMode === "Z_READING"
                      ? "bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal"
                      : ""
                  }`}
                >
                  Z-Reading
                </button>
              </div>
            </div>

            {/* Thermal-Printable Reading Report (#thermal-print-root) */}
            <div
              id="thermal-print-root"
              className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono"
            >
              {/* Sales & VAT Column */}
              <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 space-y-2">
                <div className="font-bold text-[#2563EB] dark:text-[#F5B800] border-b border-slate-200 dark:border-white/10 pb-1">
                  1. SALES & BIR VAT SUMMARY
                </div>
                <div className="flex justify-between">
                  <span>Completed Orders:</span>
                  <span className="font-bold">{report.summary.orderCount}</span>
                </div>
                <div className="flex justify-between">
                  <span>Voided Orders:</span>
                  <span>{report.summary.voidCount}</span>
                </div>
                <div className="flex justify-between">
                  <span>Gross Sales:</span>
                  <span className="font-bold">
                    {formatPhp(report.summary.grossSales)}
                  </span>
                </div>
                <div className="flex justify-between text-matcha dark:text-green-400">
                  <span>Less SC/PWD Discounts:</span>
                  <span>-{formatPhp(report.summary.totalScPwdDiscount)}</span>
                </div>
                <div className="flex justify-between text-matcha dark:text-green-400">
                  <span>Less Promo/Loyalty:</span>
                  <span>-{formatPhp(report.summary.totalPromoDiscount)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-1 border-t border-slate-200 dark:border-white/10">
                  <span>Net Sales:</span>
                  <span className="text-[#2563EB] dark:text-[#F5B800]">
                    {formatPhp(report.summary.netSales)}
                  </span>
                </div>
                <div className="flex justify-between pt-1 text-[11px]">
                  <span>12% Output VAT:</span>
                  <span>{formatPhp(report.summary.totalVat)}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span>SC/PWD VAT-Exempt Sales:</span>
                  <span>{formatPhp(report.summary.totalVatExempt)}</span>
                </div>
              </div>

              {/* Drawer & Tender Column */}
              <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 space-y-2">
                <div className="font-bold text-[#2563EB] dark:text-[#F5B800] border-b border-slate-200 dark:border-white/10 pb-1">
                  2. CASH DRAWER & TENDER MIX
                </div>
                <div className="flex justify-between">
                  <span>Opening Cash Float:</span>
                  <span>{formatPhp(report.summary.openingCash)}</span>
                </div>
                <div className="flex justify-between">
                  <span>+ Cash Sales:</span>
                  <span>{formatPhp(report.summary.cashSales)}</span>
                </div>
                <div className="flex justify-between">
                  <span>+ Cash Float In:</span>
                  <span>{formatPhp(report.summary.cashInTotal)}</span>
                </div>
                <div className="flex justify-between text-amber-warm">
                  <span>- Petty Cash Out:</span>
                  <span>-{formatPhp(report.summary.pettyCashOutTotal)}</span>
                </div>
                <div className="flex justify-between font-bold pt-1 border-t border-slate-200 dark:border-white/10">
                  <span>Expected Drawer Cash:</span>
                  <span>{formatPhp(report.summary.expectedCash)}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>Actual Counted Cash:</span>
                  <span>
                    {formatPhp(
                      report.summary.actualCash ?? countedDrawerCash
                    )}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-sm">
                  <span>Variance:</span>
                  <span
                    className={
                      Math.abs(report.summary.variance ?? liveVariance) < 0.01
                        ? "text-matcha dark:text-green-400"
                        : "text-red-500"
                    }
                  >
                    {formatPhp(report.summary.variance ?? liveVariance)}
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-white/10 space-y-1 text-[11px]">
                  <div className="font-bold">Non-Cash E-Wallet / Card:</div>
                  <div className="flex justify-between">
                    <span>GCash:</span>
                    <span>
                      {formatPhp(report.summary.paymentBreakdown.GCASH)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Maya:</span>
                    <span>
                      {formatPhp(report.summary.paymentBreakdown.MAYA)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>QR PH:</span>
                    <span>
                      {formatPhp(report.summary.paymentBreakdown.QR_PH)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Credit/Debit Card:</span>
                    <span>
                      {formatPhp(report.summary.paymentBreakdown.CARD)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Petty Cash Movements Table */}
            <div className="space-y-2 text-xs">
              <div className="font-bold">
                Petty Cash & Drawer Movements ({report.businessDate})
              </div>
              {report.cashMovements.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-xl bg-slate-50/50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 flex items-center justify-between"
                >
                  <div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold mr-2 ${
                        m.type === "PETTY_CASH_OUT"
                          ? "bg-[#F5B800]/20 text-amber-warm"
                          : "bg-matcha/15 text-matcha dark:text-green-400"
                      }`}
                    >
                      {m.type}
                    </span>
                    <span className="font-semibold">{m.reason}</span>
                    <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                      Logged by {m.actorName} • Approved by {m.approvedByName}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-sm tabular-nums">
                    {m.type === "PETTY_CASH_OUT" ? "-" : "+"}
                    {formatPhp(m.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
