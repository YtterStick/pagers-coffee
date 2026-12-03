"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, AtSign, Coffee, Lock, Mail } from "lucide-react";
import { CustomerShell } from "@/components/CustomerShell";
import { useCustomerAuth } from "@/components/CustomerAuthProvider";

function CustomerSignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const { refreshCustomer } = useCustomerAuth();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [oauthNotice, setOauthNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const safeRedirect =
    nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
      ? nextPath
      : "/account";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOauthNotice(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/customer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "SIGNUP",
          name: username.trim(),
          email,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to create account.");
        return;
      }
      await refreshCustomer();
      router.push(safeRedirect);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-7 sm:p-8 space-y-6 shadow-xl">
        <div className="space-y-1.5 text-center">
          <div className="w-11 h-11 mx-auto rounded-2xl bg-[#2563EB]/15 border border-[#2563EB]/30 text-[#2563EB] dark:text-[#F5B800] flex items-center justify-center mb-3">
            <Coffee className="w-5 h-5" />
          </div>
          <h1 className="font-sans font-extrabold text-2xl text-[#0F172A] dark:text-[#F4F6FA]">
            Join Pager&apos;s Rewards
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Create your account with a username to collect 8-cup stamps, view
            order history, and unlock student discounts. You can add your full
            name &amp; delivery details anytime in Account.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setOauthNotice(
              "Google Sign-In is ready for OAuth client keys in production. Register with a username & email below."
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
            or register with email
          </span>
          <div className="flex-1 border-t border-slate-200 dark:border-blue-400/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Username *
            </label>
            <div className="relative">
              <AtSign className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="jamie_qc"
                minLength={2}
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 font-mono focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Email Address *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jamie@example.com"
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Password (min 6 characters) *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                minLength={6}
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
            <span>{submitting ? "Creating account..." : "Create Account"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        <div className="text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
          Already have an account?{" "}
          <Link
            href={
              nextPath
                ? `/login?next=${encodeURIComponent(nextPath)}`
                : "/login"
            }
            className="font-bold text-[#2563EB] dark:text-[#F5B800] hover:underline"
          >
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function CustomerSignupPage() {
  return (
    <CustomerShell>
      <Suspense
        fallback={
          <div className="max-w-md mx-auto p-12 text-xs">Loading...</div>
        }
      >
        <CustomerSignupForm />
      </Suspense>
    </CustomerShell>
  );
}
