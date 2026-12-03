"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Coffee, Lock, Mail } from "lucide-react";
import { CustomerShell } from "@/components/CustomerShell";
import { useCustomerAuth } from "@/components/CustomerAuthProvider";

function CustomerLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const { refreshCustomer } = useCustomerAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [oauthNotice, setOauthNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const safeRedirect =
    nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
      ? nextPath
      : "/menu";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOauthNotice(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/customer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "LOGIN", email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid email or password.");
        return;
      }
      await refreshCustomer();
      router.push(safeRedirect);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword("coffee2026");
    setError(null);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-7 sm:p-8 space-y-6 shadow-xl">
        <div className="space-y-1.5 text-center">
          <div className="w-11 h-11 mx-auto rounded-2xl bg-[#2563EB]/15 border border-[#2563EB]/30 text-[#2563EB] dark:text-[#F5B800] flex items-center justify-center mb-3">
            <Coffee className="w-5 h-5" />
          </div>
          <h1 className="font-sans font-extrabold text-2xl text-[#0F172A] dark:text-[#F4F6FA]">
            Welcome back
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Sign in to collect cup stamps, unlock student perks, and reorder
            your usual.
          </p>
        </div>

        {/* Clean Google Sign-In UI Hook */}
        <button
          type="button"
          onClick={() =>
            setOauthNotice(
              "Google Sign-In is ready for OAuth client keys in production. Sign in with email & password below."
            )
          }
          className="w-full py-2.5 px-4 rounded-full border border-slate-200 dark:border-blue-400/20 bg-[#EEF2F9] dark:bg-[#080C18] hover:border-[#2563EB] text-xs font-bold flex items-center justify-center gap-2 transition"
        >
          <span className="font-mono font-extrabold text-[#2563EB] dark:text-[#F5B800]">
            G
          </span>
          <span>Continue with Google</span>
        </button>

        {oauthNotice && (
          <div className="rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/20 px-3.5 py-2.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {oauthNotice}
          </div>
        )}

        <div className="relative flex items-center">
          <div className="flex-1 border-t border-slate-200 dark:border-blue-400/10" />
          <span className="px-3 text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
            or with email
          </span>
          <div className="flex-1 border-t border-slate-200 dark:border-blue-400/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-[#F43F5E] font-semibold">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-xs flex items-center justify-center gap-2 transition disabled:opacity-60 shadow-md"
          >
            <span>{submitting ? "Signing in..." : "Sign In"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        <div className="text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
          New to Pager&apos;s?{" "}
          <Link
            href={
              nextPath
                ? `/signup?next=${encodeURIComponent(nextPath)}`
                : "/signup"
            }
            className="font-bold text-[#2563EB] dark:text-[#F5B800] hover:underline"
          >
            Create an account
          </Link>
        </div>

        {/* Discreet Demo Accounts */}
        <div className="pt-4 border-t border-slate-200 dark:border-blue-400/10 space-y-2 text-[11px]">
          <div className="font-mono font-semibold text-[#64748B] dark:text-[#94A3B8]">
            QUICK DEMO ACCOUNTS (PW: coffee2026)
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => fillDemo("kyle@feu.edu.ph")}
              className="px-2.5 py-1 rounded-full bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 hover:border-[#2563EB] transition"
            >
              Kyle (Student Verified · 1 Free Drink)
            </button>
            <button
              type="button"
              onClick={() => fillDemo("clarisse@pagers.ph")}
              className="px-2.5 py-1 rounded-full bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 hover:border-[#2563EB] transition"
            >
              Clarisse (3/8 Cups)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CustomerLoginPage() {
  return (
    <CustomerShell>
      <Suspense
        fallback={
          <div className="max-w-md mx-auto p-12 text-xs">Loading...</div>
        }
      >
        <CustomerLoginForm />
      </Suspense>
    </CustomerShell>
  );
}
