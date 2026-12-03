"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Coffee,
  Gift,
  GraduationCap,
  Heart,
  KeyRound,
  Lock,
  MapPin,
  Send,
  Star,
  Store,
  Tag,
  Wifi,
} from "lucide-react";
import { CustomerShell } from "@/components/CustomerShell";
import { useCustomerAuth } from "@/components/CustomerAuthProvider";
import { useCustomerCart } from "@/components/CustomerCartProvider";
import { STAMPS_PER_REWARD } from "@/lib/customer-stamps";

const MEMBER_VOUCHERS = [
  {
    code: "PAGERSDAY",
    title: "Pager's Day Favorite",
    badge: "₱35 OFF",
    tag: "Most Popular",
    desc: "Save ₱35 when your order includes a Large (16oz) Espresso or Kyoto Uji Matcha drink.",
  },
  {
    code: "NIGHTSTUDY",
    title: "Late-Night Bundle",
    badge: "₱40 OFF",
    tag: "9PM–3AM",
    desc: "Save ₱40 on coffee and savory food orders worth ₱300 or more.",
  },
  {
    code: "CASAMILAN10",
    title: "Neighborhood Regulars",
    badge: "10% OFF",
    tag: "Lagro & QC",
    desc: "Enjoy 10% off on orders ₱250 and above for our Lagro & Casa Milan community.",
  },
];

const LOVE_TAGS = [
  "Signature Coffee",
  "Cozy Vibe",
  "Friendly Baristas",
  "Open Until 3AM",
  "Savory Food",
  "Study-Friendly",
];

export default function RewardsPage() {
  const router = useRouter();
  const { customer } = useCustomerAuth();
  const { promoCode, setPromoCode } = useCustomerCart();

  // Interactive Account-Gated Feedback Survey State
  const [drinkRating, setDrinkRating] = useState(5);
  const [serviceRating, setServiceRating] = useState(5);
  const [overallRating, setOverallRating] = useState(5);
  const [selectedHighlights, setSelectedHighlights] = useState<string[]>([
    "Signature Coffee",
  ]);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [keychainClaimCode, setKeychainClaimCode] = useState<string | null>(
    null
  );

  const stamps = customer?.stampCount ?? 0;
  const freeDrinks = customer?.freeDrinkVouchers ?? 0;
  const cupsRemaining = STAMPS_PER_REWARD - stamps;
  const progressPct = Math.min(
    100,
    Math.round((stamps / STAMPS_PER_REWARD) * 100)
  );

  useEffect(() => {
    if (!customer) {
      setKeychainClaimCode(null);
      return;
    }
    try {
      const saved = window.localStorage.getItem(
        `pagers_keychain_claim_${customer.id}`
      );
      if (saved) setKeychainClaimCode(saved);
    } catch {
      // ignore storage errors
    }
  }, [customer]);

  const handleUseVoucher = (code: string) => {
    if (!customer) {
      router.push("/signup?next=/rewards");
      return;
    }
    setPromoCode(code);
    router.push("/menu");
  };

  const toggleHighlight = (tag: string) => {
    setSelectedHighlights((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmitSurvey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || feedbackComment.trim().length < 5) return;
    const code = `PG-KEY-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
    setKeychainClaimCode(code);
    try {
      window.localStorage.setItem(
        `pagers_keychain_claim_${customer.id}`,
        code
      );
    } catch {
      // ignore
    }
  };

  const renderStarRow = (
    label: string,
    value: number,
    onChange: (n: number) => void
  ) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-xs font-semibold text-[#0F172A] dark:text-slate-200">
        {label}
      </span>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-label={`${label} ${n} out of 5 stars`}
            className="p-0.5 transition hover:scale-110"
          >
            <Star
              className={`w-5 h-5 ${
                n <= value
                  ? "fill-[#F5B800] text-[#F5B800]"
                  : "text-slate-300 dark:text-slate-600"
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <CustomerShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        {/* Friendly Café Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2563EB]/15 border border-[#2563EB]/30 text-[#2563EB] dark:text-[#F5B800] text-xs font-bold">
              <Coffee className="w-3.5 h-3.5" />
              <span>Pager&apos;s Coffee Rewards</span>
            </span>
            <h1 className="font-display text-3xl sm:text-5xl text-[#0F172A] dark:text-[#F4F6FA] tracking-wide leading-tight">
              Collect 8 Cups, Enjoy{" "}
              <span className="text-[#F5B800]">1 Free Drink.</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8] max-w-xl">
              Earn a cup stamp on every paid handcrafted drink. Fill all 8 slots
              to enjoy any drink on the house, plus unlock member vouchers at
              checkout.
            </p>
          </div>

          <Link
            href="/menu"
            className="px-5 py-3 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-xs inline-flex items-center gap-2 self-start md:self-auto shadow-md"
          >
            <Coffee className="w-4 h-4" />
            <span>Browse Menu</span>
          </Link>
        </div>

        {/* ====================================================================
            1. DIGITAL 8-CUP STAMP CARD (Light & Dark Mode Adaptive)
            ==================================================================== */}
        <section className="rounded-[28px] bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/20 p-6 sm:p-8 space-y-6 text-[#0F172A] dark:text-[#F4F6FA] shadow-sm dark:shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#2563EB] dark:text-[#F5B800]">
                <Award className="w-4 h-4" />
                <span>
                  {customer
                    ? `Hi, ${customer.name}!`
                    : "Pager's Digital Stamp Card"}
                </span>
              </div>
              <div className="font-sans font-extrabold text-2xl sm:text-3xl text-[#0F172A] dark:text-white">
                {customer
                  ? `${stamps} of ${STAMPS_PER_REWARD} Cups Collected`
                  : "Join free to start collecting cup stamps"}
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {customer
                  ? cupsRemaining === 1
                    ? "Just 1 more paid drink to unlock your next Free Craft Drink!"
                    : `${cupsRemaining} more paid drinks until your next Free Craft Drink.`
                  : "Create an account in seconds so every paid drink automatically counts toward a free cup."}
              </p>
            </div>

            {customer ? (
              <div className="px-5 py-3 rounded-2xl bg-[#F8FAFC] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/20 text-right">
                <div className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Available Free Drinks
                </div>
                <div className="font-mono font-extrabold text-xl text-[#2563EB] dark:text-[#F5B800] tabular-nums mt-0.5">
                  {freeDrinks} Free Drink{freeDrinks === 1 ? "" : "s"}
                </div>
              </div>
            ) : (
              <Link
                href="/signup?next=/rewards"
                className="px-6 py-2.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] text-xs font-extrabold shadow-sm transition"
              >
                Join Now
              </Link>
            )}
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[#64748B] dark:text-[#94A3B8]">
                Your Stamp Progress
              </span>
              <span className="font-mono text-[#2563EB] dark:text-[#F5B800] font-bold">
                {stamps}/{STAMPS_PER_REWARD} Cups
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/20 overflow-hidden">
              <div
                style={{ width: `${Math.max(4, progressPct)}%` }}
                className="h-full bg-gradient-to-r from-[#2563EB] via-[#3B82F6] to-[#F5B800] transition-all duration-500"
              />
            </div>
          </div>

          {/* 8 Visual Coffee Cup Slots */}
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-3">
            {Array.from({ length: STAMPS_PER_REWARD }).map((_, idx) => {
              const filled = idx < stamps;
              const isRewardSlot = idx === STAMPS_PER_REWARD - 1;
              return (
                <div
                  key={idx}
                  className={`aspect-square rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all ${
                    filled
                      ? "bg-[#F5B800] border-[#F5B800] text-[#0B1020] shadow-sm"
                      : isRewardSlot
                      ? "bg-amber-50 dark:bg-[#080C18] border-dashed border-amber-400 dark:border-[#F5B800]/50 text-amber-600 dark:text-[#F5B800]"
                      : "bg-[#F8FAFC] dark:bg-[#080C18]/80 border-slate-200 dark:border-blue-400/20 text-[#64748B] dark:text-[#94A3B8]/70"
                  }`}
                >
                  {isRewardSlot && !filled ? (
                    <Gift className="w-6 h-6 text-amber-500 dark:text-[#F5B800]" />
                  ) : (
                    <Coffee className="w-6 h-6" />
                  )}
                  <span className="font-mono text-[10px] font-extrabold">
                    {filled ? "Stamped" : isRewardSlot ? "Free" : `#${idx + 1}`}
                  </span>
                </div>
              );
            })}
          </div>

          {customer && freeDrinks > 0 && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/40 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300 font-bold">
                <Gift className="w-4 h-4 shrink-0" />
                <span>
                  You have {freeDrinks} Free Drink reward
                  {freeDrinks === 1 ? "" : "s"} ready to use at Checkout!
                </span>
              </div>
              <Link
                href="/menu"
                className="px-4 py-2 rounded-full bg-[#10B981] text-[#0B1020] font-extrabold inline-flex items-center gap-1"
              >
                <span>Order a Drink</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </section>

        {/* ====================================================================
            2. MEMBER VOUCHERS (Unlocked for Signed-In Accounts at Checkout)
            ==================================================================== */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-[#2563EB] dark:text-[#F5B800]" />
                <h2 className="font-sans font-extrabold text-xl text-[#0F172A] dark:text-[#F4F6FA]">
                  Member Vouchers
                </h2>
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {customer
                  ? "Select any voucher below or pick it directly at Checkout when placing your order."
                  : "Available exclusively for Pager's members at Checkout once you create an account."}
              </p>
            </div>
            {customer && promoCode && (
              <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 font-mono text-[11px] font-bold text-[#10B981]">
                Selected: {promoCode}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {MEMBER_VOUCHERS.map((voucher) => {
              const isApplied = Boolean(customer) && promoCode === voucher.code;
              return (
                <div
                  key={voucher.code}
                  className={`relative rounded-3xl bg-white dark:bg-[#131B2E] border-2 flex flex-col justify-between overflow-hidden transition-all shadow-sm ${
                    isApplied
                      ? "border-[#F5B800] ring-2 ring-[#F5B800]/30"
                      : "border-slate-200 dark:border-blue-400/20"
                  }`}
                >
                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#2563EB]/15 text-[#2563EB] dark:text-blue-300 text-[11px] font-bold">
                        {voucher.tag}
                      </span>
                      <span className="font-display text-lg text-[#2563EB] dark:text-[#F5B800]">
                        {voucher.badge}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
                        {voucher.title}
                      </h3>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed mt-1">
                        {voucher.desc}
                      </p>
                    </div>
                  </div>

                  <div className="p-4 bg-[#EEF2F9]/60 dark:bg-[#080C18]/70 border-t border-dashed border-slate-200 dark:border-blue-400/20 flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                      {customer ? voucher.code : "Members Only"}
                    </span>

                    {customer ? (
                      <button
                        type="button"
                        onClick={() => handleUseVoucher(voucher.code)}
                        className="px-4 py-2 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] text-xs font-extrabold transition inline-flex items-center gap-1"
                      >
                        {isApplied ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Applied</span>
                          </>
                        ) : (
                          <>
                            <span>Use Voucher</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    ) : (
                      <Link
                        href="/signup?next=/rewards"
                        className="px-4 py-2 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold transition inline-flex items-center gap-1.5"
                      >
                        <Lock className="w-3 h-3" />
                        <span>Join to Unlock</span>
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ====================================================================
            3. ACCOUNT-GATED CUSTOMER FEEDBACK SURVEY (Light & Dark Mode Adaptive)
            ==================================================================== */}
        <section
          id="feedback"
          className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/20 p-6 sm:p-8 text-[#0F172A] dark:text-white shadow-sm dark:shadow-xl space-y-6"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 dark:bg-[#F5B800]/15 border border-amber-200 dark:border-[#F5B800]/35 text-xs font-bold text-amber-700 dark:text-[#F5B800]">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Limited Edition Clicker Keychain Survey</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl tracking-wide text-[#0F172A] dark:text-white leading-tight">
                Tell us what you LOVE about PAGER&apos;S!
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                Rate your experience and share what you love about Pager&apos;s
                Coffee House to receive a claim pass for our limited-edition
                3D-printed Pager clicker keychain at our 2F GV Square store.
              </p>

              {!customer ? (
                <div className="p-5 rounded-2xl bg-[#F8FAFC] dark:bg-[#080C18]/90 border border-slate-200 dark:border-blue-400/20 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#F5B800]">
                    <Lock className="w-4 h-4 shrink-0 text-[#2563EB] dark:text-[#F5B800]" />
                    <span>Member Account Required to Submit Feedback</span>
                  </div>
                  <p className="text-xs text-[#64748B] dark:text-slate-300">
                    Join Pager&apos;s with a username so we can link your survey
                    and issue your personal keychain claim pass.
                  </p>
                  <Link
                    href="/signup?next=/rewards#feedback"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-xs shadow-xs transition"
                  >
                    <span>Join Now to Take Survey</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : keychainClaimCode ? (
                <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-400/35 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>Thank you for your feedback, {customer.name}!</span>
                  </div>
                  <div className="font-mono text-base font-extrabold text-[#2563EB] dark:text-[#F5B800] tracking-wider">
                    KEYCHAIN PASS: {keychainClaimCode}
                  </div>
                  <p className="text-xs text-emerald-800/80 dark:text-blue-100">
                    Show this pass to our barista on your next visit to 2F GV
                    Square, Lagro to claim your Limited Edition Pager Clicker
                    Keychain (while supplies last).
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmitSurvey} className="space-y-4">
                  {/* Star Rating Survey Block */}
                  <div className="p-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#080C18]/80 border border-slate-200 dark:border-blue-400/20 divide-y divide-slate-200 dark:divide-blue-400/10">
                    {renderStarRow(
                      "Coffee & Food Quality",
                      drinkRating,
                      setDrinkRating
                    )}
                    {renderStarRow(
                      "Store Vibe & Barista Service",
                      serviceRating,
                      setServiceRating
                    )}
                    {renderStarRow(
                      "Overall Experience",
                      overallRating,
                      setOverallRating
                    )}
                  </div>

                  {/* Quick Highlight Tags */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                      What stood out most?
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {LOVE_TAGS.map((tag) => {
                        const active = selectedHighlights.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleHighlight(tag)}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                              active
                                ? "bg-[#F5B800] text-[#0B1020] border-[#F5B800]"
                                : "bg-[#F8FAFC] dark:bg-[#080C18] text-[#475569] dark:text-slate-300 border-slate-200 dark:border-blue-400/20 hover:border-[#F5B800]"
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Written Feedback */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#0F172A] dark:text-slate-200 flex items-center gap-1.5">
                      <Heart className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                      <span>Tell us what you LOVE about Pager&apos;s *</span>
                    </label>
                    <textarea
                      value={feedbackComment}
                      onChange={(e) => setFeedbackComment(e.target.value)}
                      rows={3}
                      required
                      minLength={5}
                      placeholder="Share your favorite drink, hangout memory, or suggestion..."
                      className="w-full px-4 py-3 rounded-2xl bg-[#F8FAFC] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/25 text-xs text-[#0F172A] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="px-6 py-3 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-xs inline-flex items-center gap-2 shadow-sm transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit Survey &amp; Claim Keychain Pass</span>
                  </button>
                </form>
              )}
            </div>

            <div className="lg:col-span-5 flex items-center justify-center lg:justify-end">
              <div className="p-5 rounded-3xl bg-[#F8FAFC] dark:bg-white text-[#0F172A] border border-slate-200 dark:border-2 dark:border-[#F5B800] shadow-xs dark:shadow-2xl space-y-3 max-w-xs w-full">
                <div className="flex items-center gap-3.5">
                  <img
                    src="/images/pagers-logo.jpg"
                    alt="Limited Edition Pager's Coffee Clicker Keychain"
                    className="w-20 h-20 rounded-2xl object-cover shrink-0 border border-slate-200"
                  />
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#2563EB]/10 text-[#2563EB] text-[10px] font-extrabold">
                      <KeyRound className="w-3 h-3" />
                      <span>In-Store Claim</span>
                    </span>
                    <div className="font-sans font-extrabold text-sm leading-tight">
                      Pager&apos;s Mascot Clicker Keychain
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Custom 3D-printed smiling blue &amp; yellow pager clicker
                  keychain. Complete the quick member survey and show your pass
                  at the 2F GV Square counter.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ====================================================================
            4. IN-STORE EXCLUSIVES: SMILE CARD & 2-HR STUDY HUB WI-FI
            ==================================================================== */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Store className="w-5 h-5 text-[#2563EB] dark:text-[#F5B800]" />
            <div>
              <h2 className="font-sans font-extrabold text-xl text-[#0F172A] dark:text-[#F4F6FA]">
                Visit Us In-Store for Exclusive Lounge Perks
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Available exclusively when you visit our café at 2F GV Square,
                Casa Milan Subd., Lagro QC (Open 9:00 AM – 3:00 AM).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-6 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
                  <div className="w-9 h-9 rounded-xl bg-[#2563EB]/15 text-[#2563EB] dark:text-[#F5B800] flex items-center justify-center">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <span>Smile Card &amp; Student Perk</span>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#2563EB]/15 text-[#2563EB] dark:text-[#F5B800] text-[11px] font-bold">
                  In-Store Only
                </span>
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                Present your valid School ID at our 2F GV Square counter to
                upgrade your Smile Card and enjoy{" "}
                <strong className="text-[#0F172A] dark:text-white">
                  ₱30 OFF Large Beverages
                </strong>{" "}
                plus exclusive Pager&apos;s Day Buy 1 Take 1 deals in-store.
              </p>
              <div className="px-3.5 py-2 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800] shrink-0" />
                <span>Ask our cashier to upgrade your Smile Card on-site</span>
              </div>
            </div>

            <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-6 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-[#10B981] flex items-center justify-center">
                    <Wifi className="w-5 h-5" />
                  </div>
                  <span>2-Hour Study Hub Wi-Fi</span>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-[#10B981] text-[11px] font-bold">
                  In-Store Lounge
                </span>
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                Staying to study or work until 3:00 AM? Spend{" "}
                <strong className="text-[#0F172A] dark:text-white">
                  ₱150 or more in-store
                </strong>{" "}
                to receive a complimentary 2-hour high-speed Study Hub Wi-Fi
                access slip right at the counter.
              </p>
              <div className="px-3.5 py-2 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] flex items-center justify-between">
                <span>Network: Pagers_Study_5G</span>
                <span className="text-[#10B981] font-bold">
                  2F Study Bar &amp; Outlets
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </CustomerShell>
  );
}
