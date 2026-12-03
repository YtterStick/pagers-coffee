"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  KeyRound,
  Lock,
  ArrowLeft,
  Delete,
  ShieldCheck,
  AlertCircle,
  Unlock,
  Sun,
  Moon,
} from "lucide-react";
import { canAccessRoute, type AppRole } from "@/lib/rbac";
import { PagersLogo } from "@/components/PagersLogo";
import { useTheme } from "@/components/ThemeProvider";

function formatRoleLabel(role: AppRole): string {
  switch (role) {
    case "OWNER_ADMIN":
      return "Owner";
    case "SHIFT_MANAGER":
      return "Manager";
    case "CASHIER":
      return "Cashier";
    case "KDS_STAFF":
      return "Barista / Kitchen";
    default:
      return role;
  }
}

interface StaffHint {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  pinHint?: string;
}

function StaffLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const { theme, toggleTheme } = useTheme();

  const [tab, setTab] = useState<"PIN" | "EMAIL">("PIN");
  const [pin, setPin] = useState("");
  const [email, setEmail] = useState("aria@pagerscoffee.ph");
  const [password, setPassword] = useState("pagers2026");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [staffHints, setStaffHints] = useState<StaffHint[]>([]);

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((d) => {
        if (d.staffList) setStaffHints(d.staffList);
      })
      .catch(() => {});
  }, []);

  const submitPin = async (fullPin: string) => {
    if (fullPin.length < 4) {
      setError("Enter your 4-digit Staff Terminal PIN.");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "PIN_SWITCH", pin: fullPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid PIN");
        setPin("");
        return;
      }
      const userRole = data.user.role as AppRole;
      const destination =
        nextPath && canAccessRoute(userRole, nextPath)
          ? nextPath
          : data.redirectTo;
      router.push(destination);
      router.refresh();
    } catch {
      setError("Network error while verifying PIN");
      setPin("");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (isSubmitting) return;
    setError(null);
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      submitPin(next);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "EMAIL_PASSWORD", email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        return;
      }
      const userRole = data.user.role as AppRole;
      const destination =
        nextPath && canAccessRoute(userRole, nextPath)
          ? nextPath
          : data.redirectTo;
      router.push(destination);
      router.refresh();
    } catch {
      setError("Authentication request failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-[#0B1020] text-[#0F172A] dark:text-[#F4F6FA] flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle theme"
        className="fixed top-4 right-4 z-20 p-2.5 rounded-full bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-sm hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
      >
        {theme === "dark" ? (
          <Sun className="w-4 h-4 text-[#F5B800]" />
        ) : (
          <Moon className="w-4 h-4 text-[#2563EB]" />
        )}
      </button>

      <div className="w-full max-w-md space-y-5 relative z-10">
        {/* Header */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="px-5 py-3.5 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-sm">
            <PagersLogo
              size="lg"
              showSubtitle
              subtitle="Staff & POS Terminal · 2F GV Square"
            />
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Enter your 4-digit terminal PIN or manager credentials
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-6 shadow-sm dark:shadow-2xl space-y-5">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#080C18] text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setTab("PIN");
                setError(null);
              }}
              className={`py-2.5 rounded-lg flex items-center justify-center gap-1.5 transition ${
                tab === "PIN"
                  ? "bg-white dark:bg-[#2563EB] text-[#0F172A] dark:text-white shadow-xs"
                  : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>4-Digit PIN</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("EMAIL");
                setError(null);
              }}
              className={`py-2.5 rounded-lg flex items-center justify-center gap-1.5 transition ${
                tab === "EMAIL"
                  ? "bg-white dark:bg-[#2563EB] text-[#0F172A] dark:text-white shadow-xs"
                  : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Manager Email</span>
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {tab === "PIN" ? (
            <div className="space-y-4">
              {/* 4-dot PIN display */}
              <div className="flex justify-center gap-3 py-1">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className={`w-14 h-14 rounded-2xl border-2 flex items-center justify-center font-mono text-2xl font-extrabold transition ${
                      pin.length > idx
                        ? "border-[#2563EB] bg-[#2563EB]/10 dark:bg-[#2563EB]/20 text-[#2563EB] dark:text-[#F5B800]"
                        : "border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#080C18] text-[#94A3B8]"
                    }`}
                  >
                    {pin.length > idx ? "•" : ""}
                  </div>
                ))}
              </div>

              {/* Clean Touch Keypad */}
              <div className="grid grid-cols-3 gap-2.5">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleDigit(d)}
                    className="h-14 rounded-2xl bg-slate-50 dark:bg-[#080C18] hover:bg-slate-100 dark:hover:bg-[#1A243D] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB] font-mono text-xl font-bold text-[#0F172A] dark:text-[#F4F6FA] active:scale-95 transition"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setPin("");
                    setError(null);
                  }}
                  className="h-14 rounded-2xl bg-slate-50 dark:bg-[#080C18] hover:bg-slate-100 dark:hover:bg-[#1A243D] border border-slate-200 dark:border-white/10 font-mono text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleDigit("0")}
                  className="h-14 rounded-2xl bg-slate-50 dark:bg-[#080C18] hover:bg-slate-100 dark:hover:bg-[#1A243D] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB] font-mono text-xl font-bold text-[#0F172A] dark:text-[#F4F6FA] active:scale-95 transition"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => setPin((p) => p.slice(0, -1))}
                  className="h-14 rounded-2xl bg-slate-50 dark:bg-[#080C18] hover:bg-slate-100 dark:hover:bg-[#1A243D] border border-slate-200 dark:border-white/10 flex items-center justify-center text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  aria-label="Backspace"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>

              {/* Clock In / Unlock CTA */}
              <button
                type="button"
                disabled={isSubmitting || pin.length < 4}
                onClick={() => submitPin(pin)}
                className="w-full py-3.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-40 shadow-sm"
              >
                <Unlock className="w-4 h-4" />
                <span>
                  {isSubmitting ? "Unlocking Terminal..." : "Clock In / Unlock"}
                </span>
              </button>

              {/* Quick Demo Staff Cards */}
              {staffHints.length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-2">
                  <div className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                    <span>Quick Role Switch</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {staffHints.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => {
                          if (s.pinHint) {
                            setPin(s.pinHint);
                            submitPin(s.pinHint);
                          }
                        }}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] dark:hover:border-[#F5B800] text-left transition flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F4F6FA] truncate">
                            {s.name.split(" (")[0]}
                          </div>
                          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            {formatRoleLabel(s.role)}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-[#F5B800]/15 text-amber-700 dark:text-[#F5B800] font-mono text-xs font-bold shrink-0">
                          {s.pinHint}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold mb-1 text-[#0F172A] dark:text-slate-200">
                  Staff Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-[#0F172A] dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold mb-1 text-[#0F172A] dark:text-slate-200">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-[#0F172A] dark:text-white focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-sm transition shadow-sm"
              >
                {isSubmitting ? "Signing In..." : "Clock In / Unlock"}
              </button>
            </form>
          )}
        </div>

        <div className="text-center">
          <Link
            href="/menu"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-[#2563EB] dark:hover:text-[#F5B800] transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Customer Menu</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function StaffLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F6F7FB] dark:bg-[#0B1020] text-[#0F172A] dark:text-[#F4F6FA] flex items-center justify-center text-sm font-sans">
          Loading Staff Terminal...
        </div>
      }
    >
      <StaffLoginContent />
    </Suspense>
  );
}
