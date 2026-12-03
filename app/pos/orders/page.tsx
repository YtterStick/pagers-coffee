"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  PauseCircle,
  Play,
  Trash2,
  Printer,
  Ban,
  Receipt,
  X,
  Bike,
  CheckCircle2,
  ShieldAlert,
  IdCard,
  Banknote,
  Image as ImageIcon,
} from "lucide-react";
import { formatPhp } from "@/lib/ph-tax";
import { ManagerPinOverrideModal } from "@/components/ManagerPinOverrideModal";
import { emitLocalRealtimeBroadcast } from "@/lib/realtime-client";
import type { OrderRecord, ParkedOrderRecord } from "@/lib/store";
import type { SessionUser } from "@/lib/rbac";

export default function PosOrdersAndParkedPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [parkedOrders, setParkedOrders] = useState<ParkedOrderRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [voidTarget, setVoidTarget] = useState<OrderRecord | null>(null);
  const [managerDirectReason, setManagerDirectReason] = useState("");
  const [reprintOrder, setReprintOrder] = useState<OrderRecord | null>(null);
  const [expandedProofOrderId, setExpandedProofOrderId] = useState<string | null>(
    null
  );
  const [message, setMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [authRes, parkedRes, ordersRes] = await Promise.all([
      fetch("/api/auth"),
      fetch("/api/parked-orders"),
      fetch("/api/orders/sync"),
    ]);
    if (authRes.ok) {
      const a = await authRes.json();
      setUser(a.currentUser);
    }
    if (parkedRes.ok) {
      const p = await parkedRes.json();
      setParkedOrders(p.parkedOrders || []);
    }
    if (ordersRes.ok) {
      const o = await ordersRes.json();
      setOrders(o.orders || []);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleResumeParked = async (parked: ParkedOrderRecord) => {
    window.sessionStorage.setItem(
      "pagers_resume_parked_order",
      JSON.stringify(parked)
    );
    await fetch(`/api/parked-orders?id=${encodeURIComponent(parked.id)}`, {
      method: "DELETE",
    });
    router.push("/pos");
  };

  const handleDeleteParked = async (id: string) => {
    await fetch(`/api/parked-orders?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    loadData();
  };

  const executeVoid = async (
    orderId: string,
    reason: string,
    managerOverridePin?: string
  ) => {
    const res = await fetch("/api/orders/sync", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId,
        station: "ALL",
        nextStatus: "VOIDED",
        voidReason: reason,
        managerOverridePin,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessage(
        `Order #${data.order.orderCode} voided/refunded and logged to Audit Trail.`
      );
      setVoidTarget(null);
      setManagerDirectReason("");
      loadData();
    } else {
      setMessage(`Error: ${data.error}`);
    }
  };

  const handleDispatchDeliveryRider = async (ord: OrderRecord) => {
    try {
      const lalaRes = await fetch("/api/delivery/lalamove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BOOK",
          orderCode: ord.orderCode,
          zoneId: ord.deliveryInfo?.zoneId,
          destAddress: ord.deliveryInfo?.streetAddress,
          recipientName: ord.customerName,
          recipientPhone: ord.deliveryInfo?.contactPhone,
          remarks: ord.deliveryInfo?.riderInstructions,
        }),
      });
      const lalaData = lalaRes.ok ? await lalaRes.json() : null;
      const booking = lalaData?.booking;

      const res = await fetch(
        `/api/orders/${encodeURIComponent(ord.orderCode)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            riderStatus: "OUT_FOR_DELIVERY",
            riderName: booking?.riderName,
          }),
        }
      );
      const data = await res.json();
      if (res.ok) {
        emitLocalRealtimeBroadcast({
          type: "ORDER_STATUS_UPDATED",
          timestamp: new Date().toISOString(),
          orderCode: ord.orderCode,
          orderId: data.order?.id,
          message:
            booking?.mode === "LALAMOVE"
              ? `Lalamove rider booked for #${ord.orderCode}`
              : `Rider dispatched for #${ord.orderCode}`,
        });
        setMessage(
          booking?.mode === "LALAMOVE"
            ? `Lalamove rider booked for #${ord.orderCode}${
                booking.shareLink ? ` · Track: ${booking.shareLink}` : ""
              }`
            : `Local rider dispatched for #${ord.orderCode}.`
        );
        loadData();
      }
    } catch {
      await handleRiderStatus(ord.orderCode, "OUT_FOR_DELIVERY");
    }
  };

  const handleRiderStatus = async (
    orderCode: string,
    riderStatus: "OUT_FOR_DELIVERY" | "DELIVERED"
  ) => {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderCode)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ riderStatus }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessage(
        riderStatus === "OUT_FOR_DELIVERY"
          ? `Order #${orderCode} handed to rider — Customer Tracker updated!`
          : `Order #${orderCode} marked Delivered.`
      );
      loadData();
    } else {
      setMessage(`Error: ${data.error || "Unable to update rider status"}`);
    }
  };

  const handlePaymentAction = async (
    orderCode: string,
    paymentAction: "APPROVE_PAYMENT" | "MARK_CASH_PAID" | "REJECT_PAYMENT",
    reason?: string
  ) => {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderCode)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentAction, reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || "Failed to update payment status.");
      return;
    }

    if (paymentAction === "APPROVE_PAYMENT") {
      emitLocalRealtimeBroadcast({
        type: "ORDER_CREATED",
        timestamp: new Date().toISOString(),
        orderCode,
        status: "NEW",
        station: "ALL",
        message: `Online payment approved for #${orderCode} — sent to KDS`,
      });
      setMessage(
        `Approved online payment for #${orderCode} & routed ticket to KDS.`
      );
    } else if (paymentAction === "MARK_CASH_PAID") {
      emitLocalRealtimeBroadcast({
        type: "ORDER_STATUS_UPDATED",
        timestamp: new Date().toISOString(),
        orderCode,
        status: data.order?.status || "NEW",
        station: "ALL",
        message: `Cash payment settled for #${orderCode}`,
      });
      setMessage(`Marked #${orderCode} as PAID (Cash).`);
    } else {
      emitLocalRealtimeBroadcast({
        type: "ORDER_STATUS_UPDATED",
        timestamp: new Date().toISOString(),
        orderCode,
        status: "CANCELLED",
        station: "ALL",
        message: `Payment rejected for #${orderCode}`,
      });
      setMessage(`Rejected unverified payment for #${orderCode}.`);
    }
    loadData();
  };

  const pendingVerificationOrders = orders.filter(
    (o) => o.status === "PENDING_VERIFICATION"
  );

  const isManagerOrOwner =
    user?.role === "SHIFT_MANAGER" || user?.role === "OWNER_ADMIN";

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-sans font-extrabold text-2xl">
            Parked Orders &amp; Today&apos;s Tickets
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Verify online GCash/Maya references, resume held orders, reprint
            thermal receipts, or void/refund with Manager PIN override.
          </p>
        </div>
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 text-xs font-bold">
          {message}
        </div>
      )}

      {/* Pending Online Payment Verification */}
      {pendingVerificationOrders.length > 0 && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/35 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-sans font-extrabold text-base text-[#F5B800]">
              <ShieldAlert className="w-5 h-5" />
              <span>
                Pending Online Payment Verification (
                {pendingVerificationOrders.length})
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Tickets stay off KDS until Cashier/Manager verifies payment
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingVerificationOrders.map((ord) => (
              <div
                key={ord.id}
                className="p-4 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 space-y-3 text-xs shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-extrabold text-sm text-[#2563EB] dark:text-[#F5B800]">
                        #{ord.orderCode}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#EEF2F9] dark:bg-[#080C18] font-mono font-bold text-[10px]">
                        {ord.channel.replace(/_/g, " ")}
                      </span>
                      {ord.requiresIdCheck && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 text-[#F5B800] font-bold text-[10px]">
                          <IdCard className="w-3 h-3" /> ID CHECK (Smile Card)
                        </span>
                      )}
                    </div>
                    <div className="font-bold mt-1">
                      {ord.customerName}
                      {ord.customerPhone ? ` · ${ord.customerPhone}` : ""}
                    </div>
                  </div>
                  <div className="font-mono font-extrabold text-base text-[#2563EB] dark:text-[#F5B800]">
                    {formatPhp(ord.grandTotal)}
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 space-y-1">
                  <div className="font-mono font-bold text-[11px]">
                    {ord.payments.length > 0
                      ? ord.payments
                          .map(
                            (p) =>
                              `${p.method} Ref: ${
                                p.referenceNo || "Missing"
                              } (${formatPhp(p.amount)})`
                          )
                          .join(" · ")
                      : "Pending digital payment reference"}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {ord.items
                      .map((i) => `${i.quantity}x ${i.productName}`)
                      .join(", ")}
                  </div>
                </div>

                {ord.paymentProofUrl && (
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedProofOrderId((prev) =>
                          prev === ord.id ? null : ord.id
                        )
                      }
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#2563EB] dark:text-[#F5B800] hover:underline"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>
                        {expandedProofOrderId === ord.id
                          ? "Hide Receipt Screenshot"
                          : "View Receipt Screenshot"}
                      </span>
                    </button>
                    {expandedProofOrderId === ord.id && (
                      <div className="mt-2 p-2 rounded-lg bg-white border border-slate-200">
                        <img
                          src={ord.paymentProofUrl}
                          alt={`Payment proof for ${ord.orderCode}`}
                          className="max-h-56 w-auto mx-auto rounded object-contain"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      handlePaymentAction(ord.orderCode, "APPROVE_PAYMENT")
                    }
                    className="flex-1 py-2 px-3 rounded-lg bg-[#10B981] text-[#0B1020] font-extrabold inline-flex items-center justify-center gap-1.5 hover:opacity-95"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve &amp; Send to KDS
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePaymentAction(
                        ord.orderCode,
                        "REJECT_PAYMENT",
                        "Payment reference could not be verified"
                      )
                    }
                    className="py-2 px-3 rounded-lg bg-rose-500/15 text-[#F43F5E] font-bold inline-flex items-center justify-center gap-1 hover:bg-rose-500/25"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Parked / Held Orders */}
      <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-5 space-y-3">
        <div className="flex items-center gap-2 font-sans font-extrabold text-base">
          <PauseCircle className="w-5 h-5 text-[#F5B800]" />
          <span>Parked / Held Orders ({parkedOrders.length})</span>
        </div>

        {parkedOrders.length === 0 ? (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            No held orders right now. Use &ldquo;Park&rdquo; on the POS register
            to hold an order while a customer steps away.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {parkedOrders.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-bold text-sm">{p.label}</div>
                  <div className="text-[#64748B] dark:text-[#94A3B8]">
                    {p.channel} · {p.items.length} item(s) ·{" "}
                    <span className="font-mono font-bold text-[#2563EB] dark:text-[#F5B800]">
                      {formatPhp(p.subtotalPhp)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleResumeParked(p)}
                    className="px-3 py-2 rounded-lg bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold flex items-center gap-1"
                  >
                    <Play className="w-3.5 h-3.5" /> Resume
                  </button>
                  <button
                    onClick={() => handleDeleteParked(p.id)}
                    className="p-2 rounded-lg text-[#F43F5E] hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Today's Orders */}
      <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-blue-400/10 font-sans font-extrabold text-base">
          Active &amp; Completed Orders ({orders.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#EEF2F9] dark:bg-[#080C18] uppercase font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
              <tr>
                <th className="px-4 py-3">Ticket</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Guest</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-blue-400/10">
              {orders.map((ord) => (
                <tr key={ord.id}>
                  <td className="px-4 py-3 font-mono font-bold text-[#2563EB] dark:text-[#F5B800]">
                    #{ord.orderCode}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${
                          ord.channel === "DELIVERY"
                            ? "bg-[#2563EB] text-white"
                            : "bg-[#EEF2F9] dark:bg-[#080C18]"
                        }`}
                      >
                        {ord.channel.replace(/_/g, " ")}
                      </span>
                      {ord.tableCode ? (
                        <span className="font-mono text-[11px]">
                          ({ord.tableCode})
                        </span>
                      ) : null}
                    </div>
                    {ord.channel === "DELIVERY" && ord.deliveryInfo && (
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-xs truncate">
                        <span className="font-bold text-[#2563EB] dark:text-[#F5B800]">
                          {ord.deliveryInfo.barangayZone}:
                        </span>{" "}
                        {ord.deliveryInfo.streetAddress}
                        {ord.deliveryInfo.riderStatus && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-[#F5B800] font-mono text-[9px] font-bold uppercase">
                            {ord.deliveryInfo.riderStatus.replace(/_/g, " ")}
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{ord.customerName}</div>
                    {ord.requiresIdCheck && (
                      <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded bg-amber-500/20 text-[#F5B800] font-bold text-[10px]">
                        <IdCard className="w-3 h-3" />
                        <span>ID CHECK: School ID / Smile Card</span>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          ord.status === "VOIDED" || ord.status === "CANCELLED"
                            ? "bg-rose-500/15 text-[#F43F5E]"
                            : ord.status === "PENDING_VERIFICATION"
                            ? "bg-amber-500/20 text-[#F5B800]"
                            : ord.status === "COMPLETED"
                            ? "bg-emerald-500/15 text-[#10B981]"
                            : "bg-[#2563EB]/20 text-blue-300"
                        }`}
                      >
                        {ord.status.replace(/_/g, " ")}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          ord.paymentStatus === "PAID"
                            ? "bg-emerald-500/15 text-[#10B981]"
                            : ord.paymentStatus === "REFUNDED"
                            ? "bg-rose-500/15 text-[#F43F5E]"
                            : "bg-amber-500/20 text-[#F59E0B]"
                        }`}
                      >
                        {ord.paymentStatus}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                    {formatPhp(ord.grandTotal)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      {ord.paymentStatus === "UNPAID" &&
                        ord.status !== "PENDING_VERIFICATION" &&
                        ord.status !== "VOIDED" &&
                        ord.status !== "CANCELLED" && (
                          <button
                            onClick={() =>
                              handlePaymentAction(
                                ord.orderCode,
                                "MARK_CASH_PAID"
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[#10B981] text-[#0B1020] font-extrabold inline-flex items-center gap-1"
                          >
                            <Banknote className="w-3.5 h-3.5" /> Mark Cash Paid
                          </button>
                        )}
                      {ord.channel === "DELIVERY" &&
                        ord.status !== "VOIDED" &&
                        ord.status !== "COMPLETED" &&
                        ord.deliveryInfo?.riderStatus !== "DELIVERED" &&
                        (ord.deliveryInfo?.riderStatus ===
                        "OUT_FOR_DELIVERY" ? (
                          <button
                            onClick={() =>
                              handleRiderStatus(ord.orderCode, "DELIVERED")
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[#10B981] text-[#0B1020] font-extrabold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Mark
                            Delivered
                          </button>
                        ) : (
                          <button
                            onClick={() => handleDispatchDeliveryRider(ord)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#2563EB] text-white font-bold inline-flex items-center gap-1"
                          >
                            <Bike className="w-3.5 h-3.5 text-[#F5B800]" />{" "}
                            Dispatch / Book Rider
                          </button>
                        ))}
                      <button
                        onClick={() => setReprintOrder(ord)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 font-bold inline-flex items-center gap-1"
                      >
                        <Receipt className="w-3.5 h-3.5" /> Receipt
                      </button>
                      {ord.status !== "VOIDED" && (
                        <button
                          onClick={() => setVoidTarget(ord)}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-[#F43F5E] font-bold inline-flex items-center gap-1"
                        >
                          <Ban className="w-3.5 h-3.5" /> Void / Refund
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Void / Refund Gate: Cashier gets Manager PIN Override Modal; Manager/Owner enters reason */}
      {voidTarget && !isManagerOrOwner && (
        <ManagerPinOverrideModal
          title={`Manager Override Required — Void #${voidTarget.orderCode}`}
          subtitle={`Cashiers require a Shift Manager (2222) or Owner (1111) 4-digit PIN to void/refund ${formatPhp(
            voidTarget.grandTotal
          )}.`}
          onApproved={async ({ pin, reason }) => {
            await executeVoid(voidTarget.id, reason, pin);
          }}
          onCancel={() => setVoidTarget(null)}
        />
      )}

      {voidTarget && isManagerOrOwner && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-5 space-y-4 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="font-sans font-extrabold text-base">
                Void Order #{voidTarget.orderCode}
              </h3>
              <button onClick={() => setVoidTarget(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              value={managerDirectReason}
              onChange={(e) => setManagerDirectReason(e.target.value)}
              placeholder="Mandatory reason for audit log..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15"
            />
            <button
              disabled={managerDirectReason.trim().length < 3}
              onClick={() =>
                executeVoid(voidTarget.id, managerDirectReason.trim())
              }
              className="w-full py-3 rounded-xl bg-[#F43F5E] text-white font-extrabold disabled:opacity-40"
            >
              Confirm Void / Refund
            </button>
          </div>
        </div>
      )}

      {/* Reprint Thermal Preview */}
      {reprintOrder && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-5 space-y-4">
            <div className="flex justify-between items-center">
              <span className="font-sans font-extrabold text-sm">
                Reprint #{reprintOrder.orderCode}
              </span>
              <button onClick={() => setReprintOrder(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div
              id="thermal-print-root"
              className="bg-white text-black p-4 font-mono text-[11px] rounded-xl border border-gray-300 space-y-2"
            >
              <div className="text-center font-bold border-b border-dashed border-gray-400 pb-2">
                PAGER&apos;S COFFEE HOUSE — REPRINT
              </div>
              <div className="font-bold">
                #{reprintOrder.orderCode} · {reprintOrder.channel}
              </div>
              <div className="text-[10px]">
                Status: {reprintOrder.status} · Payment:{" "}
                {reprintOrder.paymentStatus}
              </div>
              {reprintOrder.requiresIdCheck && (
                <div className="border border-dashed border-gray-500 px-2 py-1 text-center font-bold text-[10px]">
                  ** ID CHECK REQUIRED: School ID / Smile Card **
                </div>
              )}
              {reprintOrder.items.map((i) => (
                <div key={i.id} className="flex justify-between">
                  <span>
                    {i.quantity}x {i.productName}
                  </span>
                  <span>{formatPhp(i.lineTotal)}</span>
                </div>
              ))}
              {reprintOrder.discountTotal > 0 && (
                <div className="flex justify-between">
                  <span>
                    DISCOUNT
                    {reprintOrder.promoCode ? ` (${reprintOrder.promoCode})` : ""}
                  </span>
                  <span>-{formatPhp(reprintOrder.discountTotal)}</span>
                </div>
              )}
              {reprintOrder.deliveryFee > 0 && (
                <div className="flex justify-between">
                  <span>DELIVERY FEE</span>
                  <span>{formatPhp(reprintOrder.deliveryFee)}</span>
                </div>
              )}
              <div className="border-t border-dashed border-gray-400 pt-1 flex justify-between font-bold">
                <span>TOTAL</span>
                <span>{formatPhp(reprintOrder.grandTotal)}</span>
              </div>
              {reprintOrder.payments.length > 0 && (
                <div className="border-t border-dashed border-gray-400 pt-1 space-y-0.5 text-[10px]">
                  {reprintOrder.payments.map((p, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>
                        {p.method}
                        {p.referenceNo ? ` (${p.referenceNo})` : ""}
                      </span>
                      <span>{formatPhp(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button
              onClick={() => window.print()}
              className="w-full py-2.5 rounded-xl bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-xs flex items-center justify-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> Print Receipt
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
