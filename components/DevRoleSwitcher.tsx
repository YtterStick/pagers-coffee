"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Wrench, X } from "lucide-react";

const DEV_ROLES = [
  { label: "Customer Portal", path: "/menu", pin: null },
  { label: "Cashier (3333)", path: "/pos", pin: "3333" },
  { label: "Barista/KDS (4444)", path: "/kds/barista", pin: "4444" },
  { label: "Shift Manager (2222)", path: "/admin/shifts", pin: "2222" },
  { label: "Owner Admin (1111)", path: "/admin/dashboard", pin: "1111" },
];

export function DevRoleSwitcher() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  if (process.env.NODE_ENV === "production") {
    return null;
  }

  const switchRole = async (pin: string | null, path: string) => {
    if (pin) {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "PIN_SWITCH", pin }),
      });
    } else {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "LOGOUT" }),
      });
    }
    setOpen(false);
    router.push(path);
    router.refresh();
  };

  return (
    <div className="fixed bottom-3 left-3 z-50 print:hidden">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="px-2.5 py-1.5 rounded-full bg-white/95 dark:bg-[#131B2E]/95 text-[#2563EB] dark:text-[#F5B800] border border-slate-200 dark:border-white/10 shadow-lg text-[10px] font-mono font-bold flex items-center gap-1 hover:border-[#2563EB] dark:hover:border-[#F5B800] opacity-75 hover:opacity-100 transition"
          title="Dev Role Switcher"
        >
          <Wrench className="w-3 h-3" />
          <span>DEV</span>
        </button>
      ) : (
        <div className="w-56 rounded-2xl bg-white dark:bg-[#131B2E] text-[#0F172A] dark:text-[#F4F6FA] border border-slate-200 dark:border-white/10 p-3 shadow-2xl space-y-2 text-xs">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-1.5">
            <span className="font-mono font-bold text-[11px] text-[#2563EB] dark:text-[#F5B800]">
              Dev Role Switcher
            </span>
            <button
              onClick={() => setOpen(false)}
              className="p-1 rounded-full text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition"
              aria-label="Close Dev Role Switcher"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-1.5">
            {DEV_ROLES.map((r) => (
              <button
                key={r.label}
                onClick={() => switchRole(r.pin, r.path)}
                className="w-full text-left px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#080C18] text-[#0F172A] dark:text-[#F4F6FA] border border-slate-200/80 dark:border-white/10 hover:bg-[#F5B800] hover:text-[#0B1020] hover:border-[#F5B800] font-semibold transition text-[11px]"
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
