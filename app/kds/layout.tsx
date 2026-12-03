"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Coffee,
  ChefHat,
  KeyRound,
  LogOut,
  Monitor,
  BarChart3,
  Clock,
  Sun,
  Moon,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import type { SessionUser } from "@/lib/rbac";

export default function KdsWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [clockText, setClockText] = useState("");

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((d) => {
        if (d.currentUser) setUser(d.currentUser);
      })
      .catch(() => {});

    const updateClock = () => {
      setClockText(
        new Intl.DateTimeFormat("en-PH", {
          timeZone: "Asia/Manila",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        }).format(new Date())
      );
    };
    updateClock();
    const t = setInterval(updateClock, 1000);
    return () => clearInterval(t);
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "LOGOUT" }),
    });
    router.push("/staff/login");
    router.refresh();
  };

  const canJumpPosOrAdmin =
    user?.role === "SHIFT_MANAGER" || user?.role === "OWNER_ADMIN";

  const formatRole = (role?: string) => {
    if (role === "OWNER_ADMIN") return "Owner";
    if (role === "SHIFT_MANAGER") return "Manager";
    if (role === "CASHIER") return "Cashier";
    if (role === "KDS_STAFF") return "Barista / Kitchen";
    return role || "";
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7FB] dark:bg-[#0B1020] text-[#0F172A] dark:text-[#F4F6FA]">
      <header className="h-14 shrink-0 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#131B2E] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/images/pagers-logo.jpg"
              alt="Pager's KDS"
              className="w-8 h-8 rounded-xl object-cover border border-slate-200 dark:border-white/15"
            />
            <div className="hidden sm:block leading-none">
              <div className="font-sans font-bold text-sm text-[#0F172A] dark:text-[#F4F6FA]">
                Pager&apos;s KDS
              </div>
              <div className="text-[11px] text-emerald-600 dark:text-[#10B981] flex items-center gap-1 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                <span>Live Queue</span>
              </div>
            </div>
          </div>

          <nav className="flex items-center gap-1">
            <Link
              href="/kds/barista"
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition ${
                pathname.startsWith("/kds/barista")
                  ? "bg-[#2563EB] text-white shadow-xs"
                  : "text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-white/5 hover:text-[#0F172A] dark:hover:text-white"
              }`}
            >
              <Coffee className="w-3.5 h-3.5" />
              <span>Barista</span>
            </Link>
            <Link
              href="/kds/kitchen"
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition ${
                pathname.startsWith("/kds/kitchen")
                  ? "bg-[#2563EB] text-white shadow-xs"
                  : "text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-white/5 hover:text-[#0F172A] dark:hover:text-white"
              }`}
            >
              <ChefHat className="w-3.5 h-3.5" />
              <span>Kitchen</span>
            </Link>

            {canJumpPosOrAdmin && (
              <>
                <Link
                  href="/pos"
                  className="px-3 py-1.5 rounded-full text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-white/5 hover:text-[#0F172A] dark:hover:text-white hidden md:flex items-center gap-1.5 transition"
                >
                  <Monitor className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                  <span>POS</span>
                </Link>
                <Link
                  href={
                    user?.role === "OWNER_ADMIN"
                      ? "/admin/dashboard"
                      : "/admin/shifts"
                  }
                  className="px-3 py-1.5 rounded-full text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-white/5 hover:text-[#0F172A] dark:hover:text-white hidden md:flex items-center gap-1.5 transition"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                  <span>Backoffice</span>
                </Link>
              </>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {clockText && (
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono font-semibold text-[#0F172A] dark:text-[#F5B800] tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
              <span>{clockText}</span>
            </div>
          )}

          {user && (
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-[#080C18] border border-slate-200 dark:border-white/10">
              <span className="font-semibold">{user.name.split(" (")[0]}</span>
              <span className="text-[11px] font-medium text-[#2563EB] dark:text-[#F5B800]">
                · {formatRole(user.role)}
              </span>
            </div>
          )}

          <Link
            href="/staff/login?next=/kds/barista"
            className="px-3 py-1.5 rounded-full bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] dark:hover:border-[#F5B800] font-semibold flex items-center gap-1.5 transition"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
            <span className="hidden sm:inline">Switch PIN</span>
          </Link>

          <button
            onClick={toggleTheme}
            className="p-2 rounded-full bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? (
              <Sun className="w-3.5 h-3.5 text-[#F5B800]" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-[#2563EB]" />
            )}
          </button>

          <button
            onClick={handleLogout}
            className="p-2 rounded-full bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 hover:border-[#F43F5E] text-[#F43F5E] transition"
            title="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <div className="flex-1">{children}</div>
    </div>
  );
}
