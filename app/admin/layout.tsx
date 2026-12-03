"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Coffee,
  Tag,
  Package,
  Wallet,
  Users,
  FileText,
  Monitor,
  ChefHat,
  KeyRound,
  LogOut,
  Sun,
  Moon,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import type { SessionUser } from "@/lib/rbac";

export default function AdminWorkspaceLayout({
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

  const isOwner = user?.role === "OWNER_ADMIN";

  const formatRole = (role?: string) => {
    if (role === "OWNER_ADMIN") return "Owner";
    if (role === "SHIFT_MANAGER") return "Manager";
    if (role === "CASHIER") return "Cashier";
    if (role === "KDS_STAFF") return "Barista / Kitchen";
    return role || "";
  };

  const navLinks = [
    ...(isOwner
      ? [
          { href: "/admin/dashboard", label: "Dashboard", icon: BarChart3 },
          { href: "/admin/menu", label: "Menu & Prices", icon: Coffee },
          { href: "/admin/promos", label: "Promos & Wi-Fi", icon: Tag },
        ]
      : []),
    { href: "/admin/inventory", label: "Inventory", icon: Package },
    { href: "/admin/shifts", label: "Shifts & Z-Read", icon: Wallet },
    ...(isOwner
      ? [
          { href: "/admin/staff", label: "Staff & Roles", icon: Users },
          { href: "/admin/audit-logs", label: "Audit Logs", icon: FileText },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7FB] dark:bg-[#0B1020] text-[#0F172A] dark:text-[#F4F6FA]">
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#131B2E]/95 backdrop-blur-xl px-4 h-16 flex items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
          <Link
            href={isOwner ? "/admin/dashboard" : "/admin/shifts"}
            className="flex items-center gap-2.5 shrink-0"
          >
            <img
              src="/images/pagers-logo.jpg"
              alt="Pager's Backoffice"
              className="w-8 h-8 rounded-xl object-cover border border-slate-200 dark:border-white/15"
            />
            <span className="font-sans font-bold text-sm hidden xl:inline">
              Pager&apos;s Admin
            </span>
          </Link>

          <nav className="flex items-center gap-1">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition ${
                    active
                      ? "bg-[#2563EB] text-white shadow-xs"
                      : "text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-white/5 hover:text-[#0F172A] dark:hover:text-[#F4F6FA]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 text-xs shrink-0">
          <Link
            href="/pos"
            className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#080C18] hover:border-[#2563EB] dark:hover:border-[#F5B800] font-semibold hidden md:flex items-center gap-1.5 transition"
          >
            <Monitor className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
            <span>POS</span>
          </Link>
          <Link
            href="/kds/barista"
            className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#080C18] hover:border-[#2563EB] dark:hover:border-[#F5B800] font-semibold hidden md:flex items-center gap-1.5 transition"
          >
            <ChefHat className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
            <span>KDS</span>
          </Link>

          {user && (
            <div className="hidden lg:flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-[#080C18] border border-slate-200 dark:border-white/10">
              <span className="font-semibold">{user.name.split(" (")[0]}</span>
              <span className="text-[11px] font-medium text-[#2563EB] dark:text-[#F5B800]">
                · {formatRole(user.role)}
              </span>
            </div>
          )}

          <Link
            href="/staff/login"
            className="p-2 rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#080C18] hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
            title="Switch Staff PIN"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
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

      <main className="flex-1 max-w-[1600px] w-full mx-auto">{children}</main>
    </div>
  );
}
