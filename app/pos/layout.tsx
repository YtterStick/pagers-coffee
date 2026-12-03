"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Monitor,
  ClipboardList,
  Wallet,
  ChefHat,
  BarChart3,
  KeyRound,
  LogOut,
  Sun,
  Moon,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import type { SessionUser } from "@/lib/rbac";

export default function PosWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((d) => {
        if (d.currentUser) setUser(d.currentUser);
      })
      .catch(() => {});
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

  const canJumpKds =
    user?.role === "SHIFT_MANAGER" || user?.role === "OWNER_ADMIN";
  const canJumpAdmin =
    user?.role === "SHIFT_MANAGER" || user?.role === "OWNER_ADMIN";

  const links = [
    { href: "/pos", label: "Register", icon: Monitor },
    { href: "/pos/orders", label: "Orders & Parked", icon: ClipboardList },
    { href: "/pos/shift", label: "Shift & Blind Count", icon: Wallet },
  ];

  const formatRole = (role?: string) => {
    if (role === "OWNER_ADMIN") return "Owner";
    if (role === "SHIFT_MANAGER") return "Manager";
    if (role === "CASHIER") return "Cashier";
    if (role === "KDS_STAFF") return "Barista / Kitchen";
    return role || "";
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7FB] dark:bg-[#0B1020] text-[#0F172A] dark:text-[#F4F6FA]">
      <header className="h-14 shrink-0 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#131B2E] px-3 sm:px-5 flex items-center justify-between gap-2 print:hidden">
        <div className="flex items-center gap-3">
          <Link href="/pos" className="flex items-center gap-2.5 shrink-0">
            <img
              src="/images/pagers-logo.jpg"
              alt="Pager's POS"
              className="w-8 h-8 rounded-xl object-cover border border-slate-200 dark:border-white/15"
            />
            <span className="font-sans font-bold text-sm hidden sm:inline">
              Pager&apos;s POS
            </span>
          </Link>

          <nav className="flex items-center gap-1">
            {links.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/pos"
                  ? pathname === "/pos"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition ${
                    active
                      ? "bg-[#2563EB] text-white shadow-xs"
                      : "text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-white/5 hover:text-[#0F172A] dark:hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            {canJumpKds && (
              <Link
                href="/kds/barista"
                className="px-3 py-1.5 rounded-full text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-white/5 hover:text-[#0F172A] dark:hover:text-white hidden md:flex items-center gap-1.5 transition"
              >
                <ChefHat className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                <span>KDS</span>
              </Link>
            )}

            {canJumpAdmin && (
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
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {user && (
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-[#080C18] border border-slate-200 dark:border-white/10">
              <span className="font-semibold">{user.name.split(" (")[0]}</span>
              <span className="text-[11px] font-medium text-[#2563EB] dark:text-[#F5B800]">
                · {formatRole(user.role)}
              </span>
            </div>
          )}

          <Link
            href="/staff/login?next=/pos"
            className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#080C18] hover:border-[#2563EB] dark:hover:border-[#F5B800] font-semibold flex items-center gap-1.5 transition"
            title="Switch Cashier PIN"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
            <span className="hidden sm:inline">Switch PIN</span>
          </Link>

          <button
            onClick={toggleTheme}
            className="p-2 rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#080C18] hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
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
            className="p-2 rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#080C18] hover:border-[#F43F5E] text-[#F43F5E] transition"
            title="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col">{children}</div>
    </div>
  );
}
