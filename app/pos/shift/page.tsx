"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Wallet,
  EyeOff,
  CheckCircle2,
  Calculator,
  Clock,
} from "lucide-react";
import { formatPhp } from "@/lib/ph-tax";

const PH_DENOMINATIONS = [1000, 500, 200, 100, 50, 20, 10, 5, 1];

interface ShiftState {
  businessDate: string;
  blindMode: boolean;
  shift: {
    id: string;
    status: "OPEN" | "CLOSED";
    openedByName: string;
    openingCash: number;
    expectedCash: number | null;
    actualCash?: number | null;
    variance?: number | null;
  } | null;
  summary: {
    orderCount: number;
    openingCash: number;
    expectedCash: number | null;
    actualCash: number | null;
    variance: number | null;
  };
}

export default function PosCashierShiftPage() {
  const [data, setData] = useState<ShiftState | null>(null);
  const [openingCash, setOpeningCash] = useState("5000");
  const [denomCounts, setDenomCounts] = useState<Record<string, number>>({
    "1000": 0,
    "500": 0,
    "200": 0,
    "100": 0,
    "50": 0,
    "20": 0,
    "10": 0,
    "5": 0,
    "1": 0,
  });
  const [notes, setNotes] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadShift = useCallback(async () => {
    const res = await fetch("/api/shifts");
    if (res.ok) {
      setData(await res.json());
    }
  }, []);

  useEffect(() => {
    loadShift();
  }, [loadShift]);

  const countedTotal = PH_DENOMINATIONS.reduce(
    (sum, d) => sum + d * (denomCounts[String(d)] || 0),
    0
  );

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "OPEN_SHIFT",
        openingCash: parseFloat(openingCash) || 0,
        notes: "Cashier Register Opening Float",
      }),
    });
    if (res.ok) {
      setStatusMsg("Shift opened and register unlocked.");
      loadShift();
    }
  };

  const handleSubmitBlindCount = async () => {
    const res = await fetch("/api/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CLOSE_Z_READING",
        actualCash: countedTotal,
        denominationJson: denomCounts,
        notes: notes || "End-of-Shift Blind Cash Count",
      }),
    });
    if (res.ok) {
      const json = await res.json();
      setData(json.report);
      setStatusMsg("Blind cash count submitted & Z-Reading finalized!");
    }
  };

  if (!data) {
    return (
      <div className="p-6 max-w-3xl mx-auto w-full">
        <div className="h-48 rounded-2xl bg-white/50 dark:bg-[#131B2E]/50 animate-pulse" />
      </div>
    );
  }

  const isClosed = data.shift?.status === "CLOSED";

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto w-full space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-sans font-extrabold text-2xl">
            Cashier Shift & Blind Cash Count
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            Business Date: <strong>{data.businessDate}</strong> (9:00 AM – 3:00
            AM)
          </p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-bold ${
            isClosed
              ? "bg-gray-500/20 text-gray-400"
              : "bg-matcha/15 text-matcha dark:text-green-400"
          }`}
        >
          Shift {data.shift?.status || "CLOSED"}
        </span>
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-matcha/15 border border-matcha text-matcha dark:text-green-400 text-xs font-bold">
          {statusMsg}
        </div>
      )}

      {isClosed ? (
        <div className="space-y-5">
          {/* Revealed Z-Reading Variance after Blind Cash Count */}
          {data.summary.actualCash !== null && (
            <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-2 text-xs">
              <div className="font-sans font-extrabold text-base flex items-center gap-2 text-matcha dark:text-green-400">
                <CheckCircle2 className="w-5 h-5" />
                <span>Z-Reading Variance Revealed</span>
              </div>
              <div className="flex justify-between">
                <span>Expected Drawer Cash:</span>
                <span className="font-mono font-bold">
                  {formatPhp(data.summary.expectedCash ?? 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Your Blind Counted Cash:</span>
                <span className="font-mono font-bold">
                  {formatPhp(data.summary.actualCash)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-white/10 font-bold text-sm">
                <span>Overage / Shortage Variance:</span>
                <span
                  className={`font-mono ${
                    Math.abs(data.summary.variance ?? 0) < 0.01
                      ? "text-matcha dark:text-green-400"
                      : "text-red-500"
                  }`}
                >
                  {formatPhp(data.summary.variance ?? 0)}
                </span>
              </div>
            </div>
          )}

          {/* Open New Shift */}
          <form
            onSubmit={handleOpenShift}
            className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-3 text-xs"
          >
            <div className="font-sans font-extrabold text-base flex items-center gap-2">
              <Wallet className="w-5 h-5 text-[#2563EB] dark:text-[#F5B800]" />
              <span>Open New Shift</span>
            </div>
            <label className="block font-bold">
              Starting Cash Drawer Float (₱)
            </label>
            <input
              type="number"
              step="0.01"
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono font-bold"
              required
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal font-bold text-sm"
            >
              Open Shift & Unlock Register
            </button>
          </form>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-4 text-xs">
          <div className="p-3.5 rounded-xl bg-[#F5B800]/15 border border-amber-warm/40 text-amber-warm flex items-center gap-2 font-bold">
            <EyeOff className="w-4 h-4 shrink-0" />
            <span>
              Blind Cash Count Active: Expected drawer cash is hidden until you
              submit your physical bill & coin count below.
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span>
              Declared Starting Float:{" "}
              <strong className="font-mono">
                {formatPhp(data.summary.openingCash)}
              </strong>
            </span>
            <span>
              Orders Processed:{" "}
              <strong className="font-mono">{data.summary.orderCount}</strong>
            </span>
          </div>

          <div className="font-sans font-extrabold text-base flex items-center gap-2 pt-2">
            <Calculator className="w-5 h-5 text-[#2563EB] dark:text-[#F5B800]" />
            <span>Count Physical Drawer Cash (PHP)</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {PH_DENOMINATIONS.map((d) => (
              <div
                key={d}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 flex items-center justify-between"
              >
                <span className="font-mono font-bold">₱{d}</span>
                <input
                  type="number"
                  min={0}
                  value={denomCounts[String(d)] ?? 0}
                  onChange={(e) =>
                    setDenomCounts((prev) => ({
                      ...prev,
                      [String(d)]: Math.max(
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

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#080C18] flex items-center justify-between font-bold text-sm">
            <span>Total Counted Drawer Cash:</span>
            <span className="font-mono text-xl text-[#2563EB] dark:text-[#F5B800]">
              {formatPhp(countedTotal)}
            </span>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Shift closing remarks (optional)"
            className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
          />

          <button
            onClick={handleSubmitBlindCount}
            className="w-full py-3.5 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal font-bold text-sm shadow-md"
          >
            Submit Blind Cash Count & Reveal Z-Reading
          </button>
        </div>
      )}
    </div>
  );
}
