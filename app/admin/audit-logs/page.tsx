"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileText } from "lucide-react";
import type { AuditLogRecord } from "@/lib/store";

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [actionFilter, setActionFilter] = useState<string>("ALL");

  const loadLogs = useCallback(async () => {
    const res = await fetch("/api/analytics");
    if (res.ok) {
      const data = await res.json();
      setLogs(data.auditLogs || []);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const actionTypes = ["ALL", ...Array.from(new Set(logs.map((l) => l.action)))];
  const filtered =
    actionFilter === "ALL"
      ? logs
      : logs.filter((l) => l.action === actionFilter);

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-sans font-extrabold text-2xl sm:text-3xl flex items-center gap-2">
            <FileText className="w-6 h-6 text-[#2563EB] dark:text-[#F5B800]" />
            <span>Immutable Audit Trail (Owner Only)</span>
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Every void, refund, SC/PWD/manual discount, price change, cash
            movement, and inventory adjustment with actor & manager override IDs.
          </p>
        </div>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 text-xs font-bold"
        >
          {actionTypes.map((a) => (
            <option key={a} value={a}>
              Filter: {a}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-[#080C18] text-[#64748B] dark:text-[#94A3B8] uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Timestamp / BizDate</th>
                <th className="px-4 py-3">Actor (`userId`)</th>
                <th className="px-4 py-3">Manager Override</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Reason & Snapshot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-parchment-border dark:divide-charcoal-border">
              {filtered.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 font-mono whitespace-nowrap">
                    <div>{new Date(log.createdAt).toLocaleString("en-PH")}</div>
                    <div className="text-[10px] text-[#64748B] dark:text-[#F4F6FA]/50">
                      BizDate: {log.businessDate}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold">{log.actorName}</div>
                    <div className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                      {log.actorRole} {log.actorId ? `· ${log.actorId}` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {log.approvedByManagerName ? (
                      <div>
                        <div className="font-semibold text-amber-warm">
                          {log.approvedByManagerName}
                        </div>
                        {log.approvedByManagerId && (
                          <div className="text-[10px] font-mono text-[#64748B] dark:text-[#F4F6FA]/50">
                            {log.approvedByManagerId}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[#64748B] dark:text-[#F4F6FA]/40">
                        —
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded bg-[#2563EB]/15 text-[#2563EB] dark:text-[#F5B800] font-mono font-bold text-[10px]">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono">
                    {log.entityType} #{log.entityId}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{log.reason}</div>
                    <div className="text-[10px] font-mono text-[#64748B] dark:text-[#F4F6FA]/50 truncate max-w-md">
                      {JSON.stringify(log.metadataJson)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
