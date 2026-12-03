"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Users, ShieldCheck, Plus } from "lucide-react";
import type { AppRole } from "@/lib/rbac";

interface StaffRow {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  pinHint: string;
  active: boolean;
}

export default function AdminStaffManagementPage() {
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AppRole>("CASHIER");
  const [pinPlain, setPinPlain] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadStaff = useCallback(async () => {
    const res = await fetch("/api/staff");
    if (res.ok) {
      const data = await res.json();
      setStaff(data.staff || []);
    }
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, role, pinPlain }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to create staff");
      return;
    }
    setName("");
    setEmail("");
    setPinPlain("");
    loadStaff();
  };

  const handleToggle = async (userId: string) => {
    await fetch("/api/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    loadStaff();
  };

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="font-sans font-extrabold text-2xl sm:text-3xl">
          Staff Accounts & RBAC PIN Directory (Owner Only)
        </h1>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          Manage Cashier, Barista/Kitchen KDS, Shift Manager, and Owner accounts
          with isolated 4-digit terminal PINs.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-5 space-y-3 text-xs"
      >
        <div className="font-sans font-extrabold text-base flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
          <span>Add Staff Member</span>
        </div>
        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500 text-red-500 font-bold">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input
            type="text"
            placeholder="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
            required
          />
          <input
            type="email"
            placeholder="staff@pagerscoffee.ph"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
            required
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as AppRole)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-semibold"
          >
            <option value="CASHIER">CASHIER (/pos)</option>
            <option value="KDS_STAFF">KDS_STAFF (/kds/*)</option>
            <option value="SHIFT_MANAGER">SHIFT_MANAGER</option>
            <option value="OWNER_ADMIN">OWNER_ADMIN</option>
          </select>
          <input
            type="text"
            maxLength={4}
            placeholder="4-Digit PIN"
            value={pinPlain}
            onChange={(e) => setPinPlain(e.target.value.replace(/\D/g, ""))}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono font-bold"
            required
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal font-bold"
          >
            + Create Account
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {staff.map((u) => (
          <div
            key={u.id}
            className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-4 flex items-center justify-between gap-4 text-xs"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />
                <span className="font-bold text-sm">{u.name}</span>
              </div>
              <div className="text-[#64748B] dark:text-[#94A3B8]">
                {u.email}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <span className="px-2 py-0.5 rounded bg-[#2563EB]/15 text-[#2563EB] dark:text-[#F5B800] font-mono font-bold text-[10px]">
                  {u.role}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-50 dark:bg-[#080C18] font-mono font-bold text-[10px]">
                  PIN: {u.pinHint}
                </span>
              </div>
            </div>

            <button
              onClick={() => handleToggle(u.id)}
              className={`px-3 py-1.5 rounded-xl font-bold ${
                u.active
                  ? "bg-matcha/15 text-matcha dark:text-green-400"
                  : "bg-red-500/15 text-red-500"
              }`}
            >
              {u.active ? "Active" : "Disabled"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
