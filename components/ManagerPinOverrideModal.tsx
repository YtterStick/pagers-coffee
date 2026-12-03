"use client";

import React, { useState } from "react";
import { ShieldAlert, Delete, X, AlertCircle } from "lucide-react";
import type { AppRole } from "@/lib/rbac";

interface ManagerPinOverrideModalProps {
  title: string;
  subtitle: string;
  requireReason?: boolean;
  defaultReason?: string;
  onApproved: (result: {
    pin: string;
    reason: string;
    manager: { id: string; name: string; role: AppRole };
  }) => void | Promise<void>;
  onCancel: () => void;
}

export function ManagerPinOverrideModal({
  title,
  subtitle,
  requireReason = true,
  defaultReason = "",
  onApproved,
  onCancel,
}: ManagerPinOverrideModalProps) {
  const [pin, setPin] = useState("");
  const [reason, setReason] = useState(defaultReason);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const handleDigit = (d: string) => {
    setError(null);
    setPin((prev) => (prev + d).slice(0, 4));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (pin.length !== 4) {
      setError("Enter a 4-digit Shift Manager or Owner PIN.");
      return;
    }
    if (requireReason && reason.trim().length < 3) {
      setError("Please provide a reason for the audit trail.");
      return;
    }

    setIsVerifying(true);
    setError(null);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "MANAGER_OVERRIDE", pin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid Manager PIN");
        setPin("");
        return;
      }
      await onApproved({
        pin,
        reason: reason.trim() || "Manager PIN Override",
        manager: data.manager,
      });
    } catch {
      setError("Network error verifying Manager PIN");
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/20 shadow-2xl overflow-hidden text-[#0F172A] dark:text-[#F4F6FA]">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-blue-400/10 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[#F5B800]">
            <ShieldAlert className="w-5 h-5" />
            <h3 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
              {title}
            </h3>
          </div>
          <button
            onClick={onCancel}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#080C18]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <p className="text-[#64748B] dark:text-[#94A3B8]">{subtitle}</p>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-[#F43F5E] font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {requireReason && (
            <div>
              <label className="block font-bold mb-1 text-[#64748B] dark:text-[#94A3B8]">
                Mandatory Audit Reason
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Wrong drink size rung up / Customer changed order"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 focus:outline-none focus:border-[#2563EB]"
                required
              />
            </div>
          )}

          <div className="flex justify-center gap-3 py-1">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`w-12 h-12 rounded-xl border-2 flex items-center justify-center font-mono text-xl font-extrabold ${
                  pin.length > i
                    ? "border-[#2563EB] bg-[#2563EB]/20 text-[#2563EB] dark:text-[#F5B800]"
                    : "border-slate-200 dark:border-blue-400/15 bg-[#EEF2F9] dark:bg-[#080C18]"
                }`}
              >
                {pin.length > i ? "•" : ""}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                className="h-12 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 font-mono text-lg font-bold hover:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPin("")}
              className="h-12 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/10 font-mono font-bold text-[#64748B] dark:text-[#94A3B8]"
            >
              CLEAR
            </button>
            <button
              type="button"
              onClick={() => handleDigit("0")}
              className="h-12 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 font-mono text-lg font-bold hover:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => setPin((p) => p.slice(0, -1))}
              className="h-12 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/10 flex items-center justify-center"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>

          <button
            type="submit"
            disabled={isVerifying || pin.length < 4}
            className="w-full py-3 rounded-xl bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-sm disabled:opacity-40 shadow-md"
          >
            {isVerifying
              ? "Verifying Manager PIN..."
              : "Authorize & Execute Override"}
          </button>
        </form>
      </div>
    </div>
  );
}
