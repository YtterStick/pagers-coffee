"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Tag, Wifi, Users, QrCode } from "lucide-react";
import { formatPhp } from "@/lib/ph-tax";

interface PromoItem {
  id: string;
  name: string;
  code: string;
  description: string;
  type: "PERCENTAGE" | "FIXED_AMOUNT" | "BUNDLE_COMBO" | "PAGERS_DAY";
  discountValue: number;
  isActive: boolean;
}

interface LoyaltyMember {
  id: string;
  email?: string;
  phone?: string;
  name: string;
  qrToken: string;
  pointsBalance: number;
  stampCount?: number;
  freeDrinkVouchers?: number;
  studentStatus?: "NONE" | "PENDING" | "STUDENT_VERIFIED" | "REJECTED";
  schoolName?: string;
  studentIdNo?: string;
  lifetimeSpend: number;
  visitCount: number;
}

interface WifiVoucherItem {
  id: string;
  code: string;
  durationMinutes: number;
  batchName: string;
  assignedOrderId: string | null;
  isUsed: boolean;
}

export default function AdminPromosLoyaltyWifiPage() {
  const [promotions, setPromotions] = useState<PromoItem[]>([]);
  const [customers, setCustomers] = useState<LoyaltyMember[]>([]);
  const [vouchers, setVouchers] = useState<WifiVoucherItem[]>([]);

  const [promoName, setPromoName] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [promoDesc, setPromoDesc] = useState("");
  const [promoType, setPromoType] = useState<
    "PAGERS_DAY" | "BUNDLE_COMBO" | "PERCENTAGE" | "FIXED_AMOUNT"
  >("PAGERS_DAY");
  const [promoValue, setPromoValue] = useState("35");

  const [custPhone, setCustPhone] = useState("");
  const [custName, setCustName] = useState("");

  const [voucherDuration, setVoucherDuration] = useState(120);
  const [voucherCount, setVoucherCount] = useState(5);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/marketing");
    if (res.ok) {
      const data = await res.json();
      setPromotions(data.promotions || []);
      setCustomers(data.customers || []);
      setVouchers(data.wifiVouchers || []);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoName.trim() || !promoCode.trim()) return;
    await fetch("/api/marketing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_PROMO",
        name: promoName,
        code: promoCode,
        description:
          promoDesc ||
          `₱${promoValue} discount for Pager's Coffee House guests`,
        type: promoType,
        discountValue: parseFloat(promoValue) || 30,
      }),
    });
    setPromoName("");
    setPromoCode("");
    setPromoDesc("");
    loadData();
  };

  const handleTogglePromo = async (promoId: string) => {
    await fetch("/api/marketing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "TOGGLE_PROMO", promoId }),
    });
    loadData();
  };

  const handleRegisterCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custPhone.trim() || !custName.trim()) return;
    await fetch("/api/marketing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "REGISTER_LOYALTY",
        phone: custPhone,
        name: custName,
      }),
    });
    setCustPhone("");
    setCustName("");
    loadData();
  };

  const handleStudentReview = async (
    customerId: string,
    action: "VERIFY_STUDENT" | "REJECT_STUDENT"
  ) => {
    await fetch("/api/marketing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, customerId }),
    });
    loadData();
  };

  const handleGenerateVouchers = async () => {
    await fetch("/api/marketing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "GENERATE_WIFI_VOUCHERS",
        count: voucherCount,
        durationMinutes: voucherDuration,
        batchName:
          voucherDuration >= 240
            ? "4-Hr Midnight Crammer Pool"
            : "2-Hr Study Hub Pool",
      }),
    });
    loadData();
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="font-sans font-extrabold text-2xl sm:text-3xl">
          Promotions (&ldquo;Pager&apos;s Day&rdquo;), Loyalty & Wi-Fi Vouchers
        </h1>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          Manage recurring deals, late-night study bundles (10 PM–2 AM), PH
          mobile loyalty points (`09XX`), and single-use receipt Wi-Fi voucher
          pools.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-4 text-xs shadow-sm">
          <div className="flex items-center gap-2 font-sans font-extrabold text-base">
            <Tag className="w-5 h-5 text-[#2563EB] dark:text-[#F5B800]" />
            <span>Promo Engine & Pager&apos;s Day Deals</span>
          </div>

          <form onSubmit={handleCreatePromo} className="space-y-2.5">
            <input
              type="text"
              placeholder="Promo Name (e.g. Pager's Day Friday)"
              value={promoName}
              onChange={(e) => setPromoName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Code (PAGERSFRI)"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono uppercase"
                required
              />
              <input
                type="number"
                placeholder="Value (₱ or %)"
                value={promoValue}
                onChange={(e) => setPromoValue(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono font-bold"
                required
              />
            </div>
            <select
              value={promoType}
              onChange={(e) =>
                setPromoType(e.target.value as typeof promoType)
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-semibold"
            >
              <option value="PAGERS_DAY">Pager&apos;s Day Special (₱ Off)</option>
              <option value="BUNDLE_COMBO">
                Late-Night Study Bundle (10 PM – 2 AM)
              </option>
              <option value="PERCENTAGE">Percentage Discount (%)</option>
              <option value="FIXED_AMOUNT">Fixed Peso Discount (₱)</option>
            </select>
            <input
              type="text"
              placeholder="Description shown on Customer Menu"
              value={promoDesc}
              onChange={(e) => setPromoDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal font-bold"
            >
              + Create & Publish Promo
            </button>
          </form>

          <div className="space-y-2.5 pt-2">
            {promotions.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{p.name}</span>
                  <button
                    onClick={() => handleTogglePromo(p.id)}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[10px] ${
                      p.isActive
                        ? "bg-matcha/15 text-matcha dark:text-green-400"
                        : "bg-gray-500/20 text-gray-400"
                    }`}
                  >
                    {p.isActive ? "ACTIVE" : "PAUSED"}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#2563EB] text-white font-mono font-bold text-[10px]">
                    {p.code}
                  </span>
                  <span className="text-[11px] font-semibold text-[#2563EB] dark:text-[#F5B800]">
                    {p.type === "PERCENTAGE"
                      ? `${p.discountValue}% OFF`
                      : `₱${p.discountValue} OFF`}
                  </span>
                </div>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {p.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-4 text-xs shadow-sm">
          <div className="flex items-center gap-2 font-sans font-extrabold text-base">
            <Users className="w-5 h-5 text-[#2563EB] dark:text-[#F5B800]" />
            <span>Customer Loyalty (`09XX` Mobile & QR)</span>
          </div>

          <form onSubmit={handleRegisterCustomer} className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="PH Mobile (0917XXXXXXX)"
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono"
                required
              />
              <input
                type="text"
                placeholder="Full Name"
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-[#2563EB] text-[#2563EB] dark:text-[#F5B800] font-bold"
            >
              + Enroll Member (Includes 10 Welcome Pts)
            </button>
          </form>

          <div className="space-y-2.5">
            {customers.map((c) => (
              <div
                key={c.id}
                className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-sm">{c.name}</span>
                      {c.studentStatus === "PENDING" && (
                        <span className="px-2 py-0.5 rounded-full bg-[#F5B800]/20 text-amber-800 dark:text-[#F5B800] font-bold text-[10px]">
                          STUDENT PENDING
                        </span>
                      )}
                      {c.studentStatus === "STUDENT_VERIFIED" && (
                        <span className="px-2 py-0.5 rounded-full bg-matcha/15 text-matcha dark:text-green-400 font-bold text-[10px]">
                          STUDENT VERIFIED
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {c.phone || c.email} · {c.visitCount} visits · Spend:{" "}
                      {formatPhp(c.lifetimeSpend)}
                    </div>
                    {c.schoolName && (
                      <div className="text-[11px] text-[#2563EB] dark:text-[#F5B800] font-semibold mt-0.5">
                        {c.schoolName} · ID: {c.studentIdNo || "N/A"}
                      </div>
                    )}
                    <div className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8] mt-0.5 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1">
                        <QrCode className="w-3 h-3" /> {c.qrToken}
                      </span>
                      <span>
                        Cups: {c.stampCount ?? 0}/8 · Vouchers:{" "}
                        {c.freeDrinkVouchers ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono font-extrabold text-lg text-matcha dark:text-green-400 tabular-nums">
                      {c.pointsBalance} pts
                    </div>
                    <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      = {formatPhp(c.pointsBalance * 5)} reward
                    </div>
                  </div>
                </div>

                {c.studentStatus === "PENDING" && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleStudentReview(c.id, "VERIFY_STUDENT")}
                      className="flex-1 py-1.5 rounded-lg bg-matcha text-white font-bold text-[11px]"
                    >
                      Approve Student (-₱30 Large)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStudentReview(c.id, "REJECT_STUDENT")}
                      className="px-3 py-1.5 rounded-lg bg-red-500/15 text-red-500 font-bold text-[11px]"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-4 text-xs shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-sans font-extrabold text-base">
              <Wifi className="w-5 h-5 text-matcha dark:text-green-400" />
              <span>Study Hub Wi-Fi Voucher Pool</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-matcha/15 text-matcha dark:text-green-400 font-bold text-[10px]">
              {vouchers.filter((v) => !v.isUsed).length} Available
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <select
              value={voucherDuration}
              onChange={(e) => setVoucherDuration(Number(e.target.value))}
              className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-semibold"
            >
              <option value={120}>2 Hours (120m)</option>
              <option value={240}>4 Hours (240m)</option>
            </select>
            <select
              value={voucherCount}
              onChange={(e) => setVoucherCount(Number(e.target.value))}
              className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-semibold"
            >
              <option value={5}>+5 Codes</option>
              <option value={10}>+10 Codes</option>
            </select>
            <button
              onClick={handleGenerateVouchers}
              className="rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal font-bold"
            >
              Generate
            </button>
          </div>

          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {vouchers.map((v) => (
              <div
                key={v.id}
                className="px-3 py-2.5 rounded-xl bg-slate-50/70 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 flex items-center justify-between"
              >
                <div>
                  <div className="font-mono font-bold text-sm">{v.code}</div>
                  <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    {v.batchName} · {v.durationMinutes} mins
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    v.isUsed
                      ? "bg-gray-500/20 text-gray-400"
                      : "bg-matcha/15 text-matcha dark:text-green-400"
                  }`}
                >
                  {v.isUsed ? "ASSIGNED" : "READY"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
