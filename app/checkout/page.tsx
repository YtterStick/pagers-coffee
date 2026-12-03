"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bike,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coffee,
  Gift,
  GraduationCap,
  IdCard,
  MapPin,
  ShieldCheck,
  Store,
  Tag,
  Ticket,
  Upload,
  Utensils,
  Wifi,
  X,
} from "lucide-react";
import { CustomerShell } from "@/components/CustomerShell";
import {
  LiveDeliveryMap,
  type LiveRouteQuote,
} from "@/components/LiveDeliveryMap";
import {
  type CheckoutChannel,
  useCustomerCart,
} from "@/components/CustomerCartProvider";
import { useCustomerAuth } from "@/components/CustomerAuthProvider";
import { calculateOrderPricing, formatPhp, roundPhp } from "@/lib/ph-tax";
import {
  calculateDeliveryFee,
  FREE_DELIVERY_THRESHOLD_PHP,
  getDeliveryZoneById,
  resolvePinDeliveryQuote,
} from "@/lib/delivery";
import { evaluatePromoCode } from "@/lib/promos";
import {
  computeFreeDrinkVoucherDiscountPhp,
  evaluateVerifiedStudentDiscount,
} from "@/lib/customer-stamps";
import { getStoreOperatingStatus } from "@/lib/business-date";
import { emitLocalRealtimeBroadcast } from "@/lib/realtime-client";

const FULFILLMENT_CARDS: Array<{
  id: CheckoutChannel;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: "DINE_IN",
    label: "Dine-In",
    desc: "Enjoy inside our study lounge",
    icon: <Utensils className="w-4 h-4" />,
  },
  {
    id: "IN_STORE_PICKUP",
    label: "In-Store Pick-Up",
    desc: "Ready in 8–12 mins at counter",
    icon: <Store className="w-4 h-4" />,
  },
  {
    id: "DELIVERY",
    label: "Local Delivery",
    desc: "₱39 flat nearby · Free ₱500+",
    icon: <Bike className="w-4 h-4" />,
  },
];

export default function CustomerCheckoutPage() {
  const router = useRouter();
  const {
    items,
    clearCart,
    promoCode,
    setPromoCode,
    customerName,
    setCustomerName,
    customerPhone,
    setCustomerPhone,
    checkoutChannel,
    setCheckoutChannel,
    dineInTableCode,
    setDineInTableCode,
    selectedAddress,
    addAddress,
    updateAddress,
    setAddressModalOpen,
  } = useCustomerCart();
  const { customer, refreshCustomer } = useCustomerAuth();

  const [findSeatSelf, setFindSeatSelf] = useState(true);
  const [vehicleModel, setVehicleModel] = useState("");
  const [vehicleColor, setVehicleColor] = useState("");
  const [plateNumber, setPlateNumber] = useState("");
  const [riderNote, setRiderNote] = useState("");
  const [applyStampVoucher, setApplyStampVoucher] = useState(false);

  const [payGroup, setPayGroup] = useState<"COUNTER_OR_COD" | "EWALLET">(
    "COUNTER_OR_COD"
  );
  const [ewalletBrand, setEwalletBrand] = useState<"GCASH" | "MAYA">("GCASH");
  const [payRef, setPayRef] = useState("");
  const [paymentProofUrl, setPaymentProofUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [isEditingMapPin, setIsEditingMapPin] = useState(false);
  const [showUnlockConfirm, setShowUnlockConfirm] = useState(false);
  const [customPin, setCustomPin] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [pendingMapAddress, setPendingMapAddress] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);
  const [savingMapAddress, setSavingMapAddress] = useState(false);
  const [liveRouteQuote, setLiveRouteQuote] = useState<LiveRouteQuote | null>(
    null
  );
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);

  // Sync map pin whenever the user switches or saves a delivery address in the modal
  useEffect(() => {
    setCustomPin(null);
    setPendingMapAddress(null);
    setIsEditingMapPin(false);
    setShowUnlockConfirm(false);
  }, [
    selectedAddress?.id,
    selectedAddress?.streetAddress,
    selectedAddress?.lat,
    selectedAddress?.lng,
  ]);

  // Ensure legacy CURBSIDE selection falls back cleanly to In-Store Pick-Up
  useEffect(() => {
    if (checkoutChannel === "CURBSIDE") {
      setCheckoutChannel("IN_STORE_PICKUP");
    }
  }, [checkoutChannel, setCheckoutChannel]);
  const [customVoucherInput, setCustomVoucherInput] = useState("");
  const [isPreOrderConfirmed, setIsPreOrderConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const memberVoucherCatalog = useMemo(
    () => [
      {
        code: "PAGERSDAY",
        title: "Pager's Day Favorite",
        badge: "₱35 OFF",
        desc: "Valid when your bag includes at least one Large Espresso or Matcha drink.",
      },
      {
        code: "NIGHTSTUDY",
        title: "Late-Night Bundle",
        badge: "₱40 OFF",
        desc: "Save ₱40 on coffee and savory food orders worth ₱300 or more.",
      },
      {
        code: "CASAMILAN10",
        title: "Neighborhood Regulars",
        badge: "10% OFF",
        desc: "Enjoy 10% off on orders ₱250 and above for Lagro & Casa Milan.",
      },
    ],
    []
  );

  const evaluatedVouchers = useMemo(() => {
    const promoItems = items.map((c) => ({
      productId: c.product.id,
      categoryId: c.product.categoryId,
      productName: c.product.name,
      size: c.variant.size,
      prepStation: c.variant.prepStation,
      lineTotal:
        (c.variant.price +
          c.modifiers.reduce((s, m) => s + m.priceDelta, 0)) *
        c.quantity,
    }));
    const list = memberVoucherCatalog.map((v) => ({
      ...v,
      evalResult: evaluatePromoCode(v.code, promoItems),
    }));
    list.sort((a, b) => {
      if (a.evalResult.isValid !== b.evalResult.isValid) {
        return a.evalResult.isValid ? -1 : 1;
      }
      return b.evalResult.discountPhp - a.evalResult.discountPhp;
    });
    return list;
  }, [items, memberVoucherCatalog]);

  const eligibleVouchers = evaluatedVouchers.filter(
    (v) => v.evalResult.isValid
  );
  const ineligibleVouchers = evaluatedVouchers.filter(
    (v) => !v.evalResult.isValid
  );

  const [opStatus, setOpStatus] = useState(() =>
    getStoreOperatingStatus(new Date())
  );

  useEffect(() => {
    setOpStatus(getStoreOperatingStatus(new Date()));
    const timer = setInterval(
      () => setOpStatus(getStoreOperatingStatus(new Date())),
      60000
    );
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (selectedAddress) {
      setRiderNote(selectedAddress.riderInstructions || "");
      if (!customerPhone && selectedAddress.contactPhone) {
        setCustomerPhone(selectedAddress.contactPhone);
      }
    }
  }, [selectedAddress, customerPhone, setCustomerPhone]);

  const selectedZone = selectedAddress
    ? getDeliveryZoneById(selectedAddress.zoneId)
    : getDeliveryZoneById();

  const {
    pricing,
    deliveryCalc,
    promoEval,
    autoStudentOff,
    voucherOff,
  } = useMemo(() => {
    const rawSub = items.reduce((s, item) => {
      const mSum = item.modifiers.reduce((m, mod) => m + mod.priceDelta, 0);
      return s + (item.variant.price + mSum) * item.quantity;
    }, 0);

    const pEval = evaluatePromoCode(
      promoCode,
      items.map((c) => ({
        productId: c.product.id,
        categoryId: c.product.categoryId,
        productName: c.product.name,
        size: c.variant.size,
        prepStation: c.variant.prepStation,
        lineTotal:
          (c.variant.price +
            c.modifiers.reduce((s, m) => s + m.priceDelta, 0)) *
          c.quantity,
      }))
    );

    const studentOff = !pEval.isValid
      ? evaluateVerifiedStudentDiscount(
          customer?.studentStatus,
          items.map((c) => ({
            prepStation: c.variant.prepStation,
            size: c.variant.size,
          }))
        )
      : 0;

    const canUseVoucher =
      applyStampVoucher && (customer?.freeDrinkVouchers ?? 0) > 0;
    const voucherDiscount = canUseVoucher
      ? computeFreeDrinkVoucherDiscountPhp(
          items.map((c) => ({
            prepStation: c.variant.prepStation,
            unitPrice: c.variant.price,
            modifierTotal: c.modifiers.reduce((s, m) => s + m.priceDelta, 0),
            quantity: c.quantity,
          }))
        )
      : 0;

    const totalPromoOrReward = roundPhp(
      (pEval.isValid ? pEval.discountPhp : studentOff) + voucherDiscount
    );

    const netItems = Math.max(0, rawSub - totalPromoOrReward);
    const baseDCalc =
      checkoutChannel === "DELIVERY"
        ? calculateDeliveryFee(selectedAddress?.zoneId, netItems)
        : null;

    const dCalc =
      baseDCalc && liveRouteQuote
        ? {
            ...baseDCalc,
            baseFee: liveRouteQuote.baseFee,
            effectiveFee: baseDCalc.isFreeDelivery ? 0 : liveRouteQuote.baseFee,
          }
        : baseDCalc;

    const calc = calculateOrderPricing({
      items: items.map((c) => ({
        id: c.id,
        name: c.product.name,
        unitPrice: c.variant.price,
        modifierTotal: c.modifiers.reduce((s, m) => s + m.priceDelta, 0),
        quantity: c.quantity,
      })),
      promoDiscountPhp: totalPromoOrReward,
      promoCode: pEval.isValid
        ? pEval.code
        : studentOff > 0
        ? "STUDENT_VERIFIED"
        : undefined,
      deliveryFeePhp: dCalc ? dCalc.effectiveFee : 0,
    });

    return {
      pricing: calc,
      deliveryCalc: dCalc,
      promoEval: pEval,
      autoStudentOff: studentOff,
      voucherOff: voucherDiscount,
    };
  }, [
    items,
    promoCode,
    checkoutChannel,
    selectedAddress?.zoneId,
    liveRouteQuote,
    customer?.studentStatus,
    customer?.freeDrinkVouchers,
    applyStampVoucher,
  ]);

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setPaymentProofUrl(canvas.toDataURL("image/jpeg", 0.72));
        }
      };
      if (typeof reader.result === "string") {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const activePaymentMethod: "CASH" | "GCASH" | "MAYA" =
    payGroup === "COUNTER_OR_COD" ? "CASH" : ewalletBrand;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (items.length === 0) {
      setError("Your bag is empty.");
      return;
    }
    if (!opStatus.isOpen && !isPreOrderConfirmed) {
      setError(
        `Store is currently closed (${opStatus.statusLabel}). Confirm Pre-Order mode above to schedule for opening.`
      );
      return;
    }
    if (!customerName.trim()) {
      setError("Please enter your name.");
      return;
    }

    const activePhone = (
      customerPhone ||
      selectedAddress?.contactPhone ||
      ""
    ).trim();

    if (checkoutChannel === "DELIVERY") {
      if (!selectedAddress || !selectedAddress.streetAddress.trim()) {
        setError("Please select or enter a delivery address.");
        return;
      }
      if (activePhone.length < 7) {
        setError("Local delivery requires a valid mobile number.");
        return;
      }
    }

    if (
      checkoutChannel === "CURBSIDE" &&
      (!vehicleModel.trim() || !plateNumber.trim())
    ) {
      setError("Curbside pickup requires your Vehicle Model and Plate Number.");
      return;
    }

    if (
      pricing.grandTotal > 0 &&
      activePaymentMethod !== "CASH" &&
      payRef.trim().length < 4
    ) {
      setError(
        `Please enter your ${activePaymentMethod} Reference Number (min 4 characters).`
      );
      return;
    }

    const preOrderPrefix =
      !opStatus.isOpen && isPreOrderConfirmed
        ? "[PRE-ORDER FOR OPENING] "
        : "";

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/orders/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientOrderUuid: `web-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 7)}`,
          source: "WEB",
          channel: checkoutChannel,
          tableCode:
            checkoutChannel === "DINE_IN"
              ? findSeatSelf || !dineInTableCode.trim()
                ? "OPEN-SEAT"
                : dineInTableCode.trim().toUpperCase()
              : undefined,
          customerName: customerName.trim(),
          customerPhone: activePhone || undefined,
          curbsideInfo:
            checkoutChannel === "CURBSIDE"
              ? {
                  vehicleModel: vehicleModel.trim(),
                  vehicleColor: vehicleColor.trim() || "Unspecified",
                  plateNumber: plateNumber.trim().toUpperCase(),
                }
              : undefined,
          deliveryInfo:
            checkoutChannel === "DELIVERY" && selectedAddress
              ? {
                  label: selectedAddress.label,
                  zoneId: selectedAddress.zoneId,
                  barangayZone: selectedZone.name,
                  streetAddress: selectedAddress.streetAddress,
                  landmark: selectedAddress.landmark || undefined,
                  contactPhone: activePhone,
                  riderInstructions: riderNote.trim() || undefined,
                }
              : undefined,
          promoCode: promoEval.isValid ? promoEval.code : undefined,
          redeemFreeDrinkVoucher: voucherOff > 0,
          applyStudentDiscount: true,
          paymentProofUrl:
            pricing.grandTotal > 0 &&
            activePaymentMethod !== "CASH" &&
            paymentProofUrl
              ? paymentProofUrl
              : undefined,
          notes: `${preOrderPrefix}${notes.trim()}`.trim() || undefined,
          items: items.map((c) => ({
            variantId: c.variant.id,
            quantity: c.quantity,
            modifierIds: c.modifiers.map((m) => m.id),
            notes: c.notes || undefined,
          })),
          payments:
            pricing.grandTotal > 0
              ? [
                  {
                    method: activePaymentMethod,
                    amount: pricing.grandTotal,
                    referenceNo:
                      activePaymentMethod === "CASH"
                        ? undefined
                        : payRef.trim(),
                  },
                ]
              : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to place order.");
        return;
      }

      emitLocalRealtimeBroadcast({
        type:
          data.order.status === "PENDING_VERIFICATION"
            ? "ORDER_STATUS_UPDATED"
            : "ORDER_CREATED",
        timestamp: new Date().toISOString(),
        orderCode: data.order.orderCode,
        orderId: data.order.id,
        status: data.order.status,
      });

      clearCart();
      if (customer) {
        await refreshCustomer();
      }
      router.push(`/track/${data.order.orderCode}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <CustomerShell>
        <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
          <h1 className="font-sans font-extrabold text-2xl text-[#0F172A] dark:text-[#F4F6FA]">
            Nothing to check out yet
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Add your handcrafted coffee or kitchen savories first.
          </p>
          <Link
            href="/menu"
            className="inline-block px-6 py-3 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] text-xs font-extrabold"
          >
            Back to Menu
          </Link>
        </div>
      </CustomerShell>
    );
  }

  return (
    <CustomerShell>
      <form
        onSubmit={handleSubmit}
        className="max-w-5xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8"
      >
        <div className="lg:col-span-7 space-y-6">
          <Link
            href="/menu"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#64748B] dark:text-[#94A3B8] hover:text-[#2563EB] dark:hover:text-[#F5B800]"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Menu
          </Link>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-sans font-extrabold text-2xl sm:text-3xl text-[#0F172A] dark:text-[#F4F6FA]">
              Checkout
            </h1>
            <span
              className={`px-3 py-1 rounded-full font-mono text-[11px] font-bold border ${
                opStatus.isOpen
                  ? "bg-emerald-500/15 text-[#10B981] border-emerald-500/30"
                  : "bg-amber-500/15 text-[#F59E0B] border-amber-500/30"
              }`}
            >
              {opStatus.statusLabel}
            </span>
          </div>

          {/* Sleek Guest Loyalty Prompt */}
          {!customer && (
            <div className="rounded-2xl bg-[#2563EB]/10 dark:bg-[#2563EB]/15 border border-[#2563EB]/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-[#0F172A] dark:text-[#F4F6FA]">
                <Coffee className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800] shrink-0" />
                <span>Sign in to earn a stamp &amp; save your usual order.</span>
              </div>
              <Link
                href="/login?next=/checkout"
                className="px-4 py-1.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-[11px] shrink-0"
              >
                Sign In
              </Link>
            </div>
          )}

          {/* Pre-Order Gate if Outside Open Hours */}
          {!opStatus.isOpen && (
            <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-amber-500/40 p-4 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#F59E0B]">
                <Clock className="w-4 h-4" />
                <span>
                  Pager&apos;s Coffee House is currently closed (
                  {opStatus.statusLabel}).
                </span>
              </div>
              <label className="flex items-center gap-2.5 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={isPreOrderConfirmed}
                  onChange={(e) => setIsPreOrderConfirmed(e.target.checked)}
                  className="w-4 h-4 accent-[#2563EB] rounded"
                />
                <span>
                  Schedule as Pre-Order for next opening (9:00 AM PHT).
                </span>
              </label>
            </div>
          )}

          {/* Step 1: 4 Fulfillment Options */}
          <section className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-6 space-y-4">
            <h2 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
              1. How would you like your order?
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {FULFILLMENT_CARDS.map((card) => {
                const active = checkoutChannel === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setCheckoutChannel(card.id)}
                    className={`p-4 rounded-2xl border text-left transition flex items-start gap-3 ${
                      active
                        ? "border-[#2563EB] bg-[#2563EB]/10 dark:bg-[#2563EB]/20 ring-1 ring-[#2563EB]"
                        : "border-slate-200 dark:border-blue-400/10 bg-[#EEF2F9]/60 dark:bg-[#080C18] hover:border-[#2563EB]/50"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? "bg-[#2563EB] text-white"
                          : "bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 text-[#64748B] dark:text-[#94A3B8]"
                      }`}
                    >
                      {card.icon}
                    </div>
                    <div>
                      <div className="font-sans font-bold text-sm text-[#0F172A] dark:text-[#F4F6FA]">
                        {card.label}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                        {card.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Channel-Specific Details */}
            {checkoutChannel === "DINE_IN" && (
              <div className="p-4 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0F172A] dark:text-[#F4F6FA]">
                    Table Number
                  </span>
                  <button
                    type="button"
                    onClick={() => setFindSeatSelf((s) => !s)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold border transition ${
                      findSeatSelf
                        ? "bg-[#2563EB] text-white border-[#2563EB]"
                        : "bg-white dark:bg-[#131B2E] border-slate-200 dark:border-blue-400/20"
                    }`}
                  >
                    {findSeatSelf
                      ? "I'll find a seat ✓"
                      : "Or click to find seat myself"}
                  </button>
                </div>
                {!findSeatSelf && (
                  <input
                    type="text"
                    value={dineInTableCode}
                    onChange={(e) => setDineInTableCode(e.target.value)}
                    placeholder="Optional Table # (e.g., T3, SB2, O1)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 font-mono uppercase focus:outline-none focus:border-[#2563EB]"
                  />
                )}
              </div>
            )}

            {checkoutChannel === "IN_STORE_PICKUP" && (
              <div className="p-4 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 flex items-center gap-3 text-xs">
                <MapPin className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800] shrink-0" />
                <div>
                  <div className="font-bold text-[#0F172A] dark:text-[#F4F6FA]">
                    2nd Floor, GV Square, Lagro QC · Est. 8–12 mins
                  </div>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Present your #PG ticket code at the espresso bar counter.
                  </p>
                </div>
              </div>
            )}

            {checkoutChannel === "CURBSIDE" && (
              <div className="p-4 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <input
                  type="text"
                  required
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder="Vehicle (e.g. Honda Civic)"
                  className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 focus:outline-none focus:border-[#2563EB]"
                />
                <input
                  type="text"
                  value={vehicleColor}
                  onChange={(e) => setVehicleColor(e.target.value)}
                  placeholder="Color (e.g. White)"
                  className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 focus:outline-none focus:border-[#2563EB]"
                />
                <input
                  type="text"
                  required
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                  placeholder="Plate # (ABC 1234)"
                  className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 font-mono uppercase focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            )}

            {checkoutChannel === "DELIVERY" && (
              <div className="p-4 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 space-y-3 text-xs">
                {selectedAddress ? (
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="font-bold text-[#0F172A] dark:text-[#F4F6FA]">
                        {selectedAddress.label} · {selectedZone.name} (
                        {liveRouteQuote?.etaLabel || selectedZone.etaLabel})
                      </div>
                      <p className="text-[#64748B] dark:text-[#94A3B8]">
                        {selectedAddress.streetAddress}
                      </p>
                      <p className="text-[11px] font-mono text-[#2563EB] dark:text-[#F5B800] font-bold">
                        {deliveryCalc?.isFreeDelivery
                          ? "Free Delivery unlocked (₱500+)"
                          : `Rider fee: ${formatPhp(
                              deliveryCalc?.baseFee ?? selectedZone.baseFeePhp
                            )} · Free at ${formatPhp(
                              FREE_DELIVERY_THRESHOLD_PHP
                            )}+`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingMapPin((v) => !v);
                          setShowUnlockConfirm(false);
                          if (isEditingMapPin) {
                            setCustomPin(null);
                            setPendingMapAddress(null);
                          }
                        }}
                        className={`px-3.5 py-1.5 rounded-full border font-bold transition ${
                          isEditingMapPin
                            ? "border-[#2563EB] bg-[#2563EB] text-white"
                            : "border-slate-200 dark:border-blue-400/20 hover:border-[#2563EB]"
                        }`}
                      >
                        {isEditingMapPin ? "Editing Pin..." : "Adjust Pin"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddressModalOpen(true)}
                        className="px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-blue-400/20 hover:border-[#2563EB] font-bold"
                      >
                        Saved Addresses
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAddressModalOpen(true)}
                    className="w-full py-3 px-4 rounded-full border border-dashed border-[#2563EB] dark:border-[#F5B800] text-[#2563EB] dark:text-[#F5B800] font-bold"
                  >
                    + Enter Delivery Address
                  </button>
                )}

                {/* Confirmation prompt when user taps locked map */}
                {showUnlockConfirm && !isEditingMapPin && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                        Do you want to change your delivery location?
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-slate-300">
                        Unlock the map to search or move the pin, or pick from
                        your saved addresses.
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingMapPin(true);
                          setShowUnlockConfirm(false);
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-[11px] transition"
                      >
                        Unlock Map &amp; Move Pin
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowUnlockConfirm(false);
                          setAddressModalOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#080C18] text-[11px] font-semibold text-[#0F172A] dark:text-white hover:border-[#2563EB] transition"
                      >
                        Saved Addresses
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowUnlockConfirm(false)}
                        className="px-2.5 py-1.5 text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                      >
                        Keep Current
                      </button>
                    </div>
                  </div>
                )}

                {/* Clear, Spacious Street Map (Locked by default so pin only moves when user chooses to change address) */}
                <LiveDeliveryMap
                  destLat={customPin?.lat ?? selectedAddress?.lat ?? selectedZone.lat}
                  destLng={customPin?.lng ?? selectedAddress?.lng ?? selectedZone.lng}
                  destLabel={
                    pendingMapAddress?.label ||
                    selectedAddress?.streetAddress ||
                    selectedZone.name
                  }
                  interactive={isEditingMapPin}
                  onRequestEdit={() => setShowUnlockConfirm(true)}
                  onPinChange={(lat, lng, pickedLabel) => {
                    setCustomPin({ lat, lng });
                    const q = resolvePinDeliveryQuote(
                      lat,
                      lng,
                      pricing.grossSubtotal
                    );
                    setPendingMapAddress({
                      lat,
                      lng,
                      label:
                        pickedLabel ||
                        selectedAddress?.streetAddress ||
                        `Pinned near ${q.nearestZone.name}`,
                    });
                  }}
                  onQuoteChange={(quote) => setLiveRouteQuote(quote)}
                  cartSubtotalPhp={pricing.grossSubtotal}
                  heightClass="h-72 sm:h-80"
                />

                {/* Save / Cancel Bar when Editing Location on Map */}
                {(isEditingMapPin || pendingMapAddress) && (
                  <div className="p-3.5 rounded-2xl bg-blue-50/90 dark:bg-[#2563EB]/15 border border-[#2563EB]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                        {pendingMapAddress
                          ? "Save this new pinned delivery location?"
                          : "Search an address above or tap/drag the gold star pin on the map"}
                      </div>
                      <div className="text-[11px] text-[#475569] dark:text-slate-300 truncate">
                        {pendingMapAddress
                          ? pendingMapAddress.label
                          : "Your address and travel fee will update once you save."}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {pendingMapAddress && selectedAddress && (
                        <button
                          type="button"
                          disabled={savingMapAddress}
                          onClick={async () => {
                            setSavingMapAddress(true);
                            try {
                              const q = resolvePinDeliveryQuote(
                                pendingMapAddress.lat,
                                pendingMapAddress.lng,
                                pricing.grossSubtotal
                              );
                              await updateAddress(selectedAddress.id, {
                                zoneId: q.nearestZone.id,
                                barangayZone: q.nearestZone.name,
                                streetAddress: pendingMapAddress.label,
                                lat: pendingMapAddress.lat,
                                lng: pendingMapAddress.lng,
                              });
                              setPendingMapAddress(null);
                              setIsEditingMapPin(false);
                            } finally {
                              setSavingMapAddress(false);
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-[11px] transition disabled:opacity-50"
                        >
                          {savingMapAddress
                            ? "Saving..."
                            : "Update Current Address"}
                        </button>
                      )}
                      {pendingMapAddress && (
                        <button
                          type="button"
                          disabled={savingMapAddress}
                          onClick={async () => {
                            setSavingMapAddress(true);
                            try {
                              const q = resolvePinDeliveryQuote(
                                pendingMapAddress.lat,
                                pendingMapAddress.lng,
                                pricing.grossSubtotal
                              );
                              await addAddress({
                                label: "Other",
                                zoneId: q.nearestZone.id,
                                barangayZone: q.nearestZone.name,
                                streetAddress: pendingMapAddress.label,
                                contactPhone:
                                  customerPhone ||
                                  selectedAddress?.contactPhone ||
                                  "09170000000",
                                lat: pendingMapAddress.lat,
                                lng: pendingMapAddress.lng,
                              });
                              setPendingMapAddress(null);
                              setIsEditingMapPin(false);
                            } finally {
                              setSavingMapAddress(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#080C18] text-[11px] font-semibold text-[#0F172A] dark:text-white hover:border-[#2563EB] transition disabled:opacity-50"
                        >
                          Save as New Address
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setCustomPin(null);
                          setPendingMapAddress(null);
                          setIsEditingMapPin(false);
                        }}
                        className="px-3 py-1.5 rounded-full text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  Road distance rate from 2F GV Square Lagro: 0–2.2 km ₱39 ·
                  2.3–3.5 km ₱49 · 3.6–4.8 km ₱59 · 4.9–6.5 km ₱69 · +₱12/km
                  beyond · Free on orders ₱500+.
                </p>

                <input
                  type="text"
                  value={riderNote}
                  onChange={(e) => setRiderNote(e.target.value)}
                  placeholder="Gate pass, guardhouse note, or landmarks (optional)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            )}
          </section>

          {/* Guest / Customer Details */}
          <section className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-6 space-y-4 text-xs">
            <h2 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
              2. Contact Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#64748B] dark:text-[#94A3B8] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Juan Dela Cruz"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#64748B] dark:text-[#94A3B8] mb-1">
                  Mobile Number{" "}
                  {checkoutChannel === "DELIVERY" ? "*" : "(Optional)"}
                </label>
                <input
                  type="tel"
                  required={checkoutChannel === "DELIVERY"}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0917 000 0000"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 font-mono focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Order note for barista / kitchen (optional)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 focus:outline-none focus:border-[#2563EB]"
            />
          </section>

          {/* Step 2: Member Vouchers & Rewards (Signed-In Accounts Only) */}
          <section className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-6 space-y-4 text-xs">
            <h2 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
              3. Member Vouchers &amp; Rewards
            </h2>

            {!customer ? (
              <div className="p-4 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-bold text-[#0F172A] dark:text-[#F4F6FA]">
                    Member Vouchers Available with an Account
                  </div>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Join free to unlock Pager&apos;s Day &amp; Night Bundle
                    vouchers and collect cup stamps on this order.
                  </p>
                </div>
                <Link
                  href="/signup?next=/checkout"
                  className="px-4 py-2 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-xs shrink-0"
                >
                  Join Now
                </Link>
              </div>
            ) : (
              <>
                {customer.freeDrinkVouchers > 0 && (
                  <label className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3 cursor-pointer">
                    <div className="flex items-center gap-2.5">
                      <Gift className="w-4 h-4 text-[#10B981] shrink-0" />
                      <div>
                        <div className="font-bold text-[#0F172A] dark:text-[#F4F6FA]">
                          Redeem 1 Free Drink Stamp Reward (
                          {customer.freeDrinkVouchers} available)
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          Covers your highest-priced barista drink in this
                          order.
                        </div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={applyStampVoucher}
                      onChange={(e) => setApplyStampVoucher(e.target.checked)}
                      className="w-4 h-4 accent-[#10B981] rounded"
                    />
                  </label>
                )}

                {/* Sleek Voucher Selector Trigger (Opens Live-Evaluated Voucher Picker Modal) */}
                <div className="space-y-2">
                  {promoEval.isValid && promoCode.trim() ? (
                    <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/35 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-[#10B981] flex items-center justify-center shrink-0">
                          <Ticket className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-xs text-[#0F172A] dark:text-white">
                              {promoEval.code}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-[#10B981] font-mono text-[10px] font-bold">
                              Saving {formatPhp(promoEval.discountPhp)}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                            {memberVoucherCatalog.find(
                              (v) => v.code === promoEval.code
                            )?.title || "Member Voucher Applied"}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setVoucherModalOpen(true)}
                          className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[#080C18] text-[11px] font-semibold text-[#0F172A] dark:text-white hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
                        >
                          Change
                        </button>
                        <button
                          type="button"
                          onClick={() => setPromoCode("")}
                          className="p-1.5 rounded-full text-[#64748B] hover:text-[#F43F5E] transition"
                          aria-label="Remove voucher"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setVoucherModalOpen(true)}
                      className="w-full p-4 rounded-2xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50/70 dark:bg-[#080C18] hover:border-[#2563EB] dark:hover:border-[#F5B800] flex items-center justify-between gap-3 text-left transition group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-[#2563EB]/20 text-[#2563EB] dark:text-[#F5B800] flex items-center justify-center shrink-0">
                          <Ticket className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-semibold text-xs text-[#0F172A] dark:text-white">
                            Apply a Member Voucher
                          </div>
                          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                            {eligibleVouchers.length > 0
                              ? `${eligibleVouchers.length} voucher${
                                  eligibleVouchers.length === 1 ? "" : "s"
                                } eligible — save up to ${formatPhp(
                                  eligibleVouchers[0].evalResult.discountPhp
                                )}`
                              : "View available member vouchers or enter a code"}
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] dark:text-[#F5B800] shrink-0">
                        <span>Choose</span>
                        <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </button>
                  )}

                  {promoCode.trim() && !promoEval.isValid && promoEval.reason && (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-[11px] text-amber-800 dark:text-[#F5B800] font-medium flex items-center justify-between gap-2">
                      <span>{promoEval.reason}</span>
                      <button
                        type="button"
                        onClick={() => setVoucherModalOpen(true)}
                        className="font-bold underline shrink-0"
                      >
                        Pick another
                      </button>
                    </div>
                  )}
                </div>

                {/* Choose a Voucher Modal */}
                {voucherModalOpen && (
                  <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Choose a Member Voucher"
                  >
                    <div
                      className="fixed inset-0"
                      onClick={() => setVoucherModalOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="relative z-10 w-full max-w-md max-h-[85vh] rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                        <div>
                          <h3 className="font-sans font-bold text-base text-[#0F172A] dark:text-white">
                            Choose a Voucher
                          </h3>
                          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            Savings are calculated automatically for your bag
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setVoucherModalOpen(false)}
                          className="p-1.5 rounded-full text-[#64748B] hover:bg-slate-100 dark:hover:bg-white/10 transition"
                          aria-label="Close voucher picker"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="p-5 overflow-y-auto space-y-5 flex-1">
                        {/* Manual Code Input */}
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={customVoucherInput}
                            onChange={(e) =>
                              setCustomVoucherInput(e.target.value.toUpperCase())
                            }
                            placeholder="Have a voucher code?"
                            className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-100/80 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono text-xs uppercase text-[#0F172A] dark:text-white placeholder:normal-case placeholder:font-sans placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
                          />
                          <button
                            type="button"
                            disabled={!customVoucherInput.trim()}
                            onClick={() => {
                              setPromoCode(customVoucherInput.trim().toUpperCase());
                              setCustomVoucherInput("");
                              setVoucherModalOpen(false);
                            }}
                            className="px-4 py-2.5 rounded-xl bg-[#0F172A] dark:bg-[#F5B800] text-white dark:text-[#0B1020] font-bold text-xs disabled:opacity-40 transition"
                          >
                            Apply
                          </button>
                        </div>

                        {/* Eligible Vouchers */}
                        {eligibleVouchers.length > 0 && (
                          <div className="space-y-2.5">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                              Available for this order ({eligibleVouchers.length})
                            </div>
                            {eligibleVouchers.map((v, idx) => {
                              const selected =
                                promoCode.trim().toUpperCase() === v.code;
                              const isBest = idx === 0;
                              return (
                                <button
                                  key={v.code}
                                  type="button"
                                  onClick={() => {
                                    setPromoCode(selected ? "" : v.code);
                                    setVoucherModalOpen(false);
                                  }}
                                  className={`w-full p-4 rounded-2xl border text-left transition flex items-start justify-between gap-3 ${
                                    selected
                                      ? "border-[#2563EB] dark:border-[#F5B800] bg-blue-50/70 dark:bg-[#2563EB]/15"
                                      : "border-slate-200 dark:border-white/10 bg-white dark:bg-[#080C18] hover:border-[#2563EB] dark:hover:border-[#F5B800]"
                                  }`}
                                >
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-sans font-bold text-xs text-[#0F172A] dark:text-white">
                                        {v.title}
                                      </span>
                                      {isBest && (
                                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-[#10B981] text-[10px] font-bold">
                                          Best Value
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                                      {v.desc}
                                    </p>
                                    <div className="flex items-center gap-2 pt-0.5">
                                      <span className="font-mono text-[11px] font-bold text-[#2563EB] dark:text-[#F5B800]">
                                        {v.code}
                                      </span>
                                      <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-[#10B981]">
                                        · Saves {formatPhp(v.evalResult.discountPhp)}
                                      </span>
                                    </div>
                                  </div>
                                  <span
                                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                                      selected
                                        ? "bg-[#2563EB] dark:bg-[#F5B800] border-[#2563EB] dark:border-[#F5B800] text-white dark:text-[#0B1020]"
                                        : "border-slate-300 dark:border-white/25"
                                    }`}
                                  >
                                    {selected && (
                                      <Check className="w-3 h-3 stroke-[3]" />
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Not Yet Eligible Vouchers */}
                        {ineligibleVouchers.length > 0 && (
                          <div className="space-y-2.5">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                              Add items to unlock
                            </div>
                            {ineligibleVouchers.map((v) => (
                              <div
                                key={v.code}
                                className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-[#080C18]/60 opacity-70 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-sans font-bold text-xs text-[#0F172A] dark:text-white">
                                    {v.title}
                                  </span>
                                  <span className="font-mono text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                                    {v.badge}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                  {v.evalResult.reason || v.desc}
                                </p>
                                <div className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                  Code: {v.code}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Step 3: Payment Method */}
          <section className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-6 space-y-4 text-xs">
            <h2 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA]">
              4. Payment Method
            </h2>

            {pricing.grandTotal <= 0 ? (
              <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center gap-2 text-[#10B981] font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Covered 100% by your Free Drink Voucher — no payment needed!
                </span>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPayGroup("COUNTER_OR_COD")}
                    className={`p-4 rounded-2xl border text-left transition ${
                      payGroup === "COUNTER_OR_COD"
                        ? "border-[#2563EB] bg-[#2563EB]/10 dark:bg-[#2563EB]/20 ring-1 ring-[#2563EB]"
                        : "border-slate-200 dark:border-blue-400/10 bg-[#EEF2F9]/60 dark:bg-[#080C18]"
                    }`}
                  >
                    <div className="font-bold text-sm text-[#0F172A] dark:text-[#F4F6FA]">
                      {checkoutChannel === "DELIVERY"
                        ? "Cash on Delivery"
                        : "Pay at Counter"}
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                      Settle with cash or card upon handoff
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPayGroup("EWALLET")}
                    className={`p-4 rounded-2xl border text-left transition ${
                      payGroup === "EWALLET"
                        ? "border-[#2563EB] bg-[#2563EB]/10 dark:bg-[#2563EB]/20 ring-1 ring-[#2563EB]"
                        : "border-slate-200 dark:border-blue-400/10 bg-[#EEF2F9]/60 dark:bg-[#080C18]"
                    }`}
                  >
                    <div className="font-bold text-sm text-[#0F172A] dark:text-[#F4F6FA]">
                      GCash / Maya
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                      Send now &amp; upload reference # for verification
                    </div>
                  </button>
                </div>

                {payGroup === "EWALLET" && (
                  <div className="p-4 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-[#0F172A] dark:text-[#F4F6FA]">
                          Pager&apos;s Coffee House · 0961 379 2687
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          Total to transfer:{" "}
                          <strong className="font-mono text-[#0F172A] dark:text-[#F5B800]">
                            {formatPhp(pricing.grandTotal)}
                          </strong>
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        {(["GCASH", "MAYA"] as const).map((brand) => (
                          <button
                            key={brand}
                            type="button"
                            onClick={() => setEwalletBrand(brand)}
                            className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold border ${
                              ewalletBrand === brand
                                ? "bg-[#2563EB] text-white border-[#2563EB]"
                                : "bg-white dark:bg-[#131B2E] border-slate-200 dark:border-blue-400/20"
                            }`}
                          >
                            {brand}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {ewalletBrand} Reference Number *
                      </label>
                      <input
                        type="text"
                        required
                        value={payRef}
                        onChange={(e) => setPayRef(e.target.value)}
                        placeholder="e.g., 9012 4481 223"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 font-mono focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/20 hover:border-[#2563EB] cursor-pointer font-semibold">
                        <Upload className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
                        <span>
                          {paymentProofUrl
                            ? "Change Receipt Screenshot"
                            : "Upload Receipt Screenshot (Optional)"}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleReceiptUpload}
                          className="hidden"
                        />
                      </label>
                      {paymentProofUrl && (
                        <div className="flex items-center gap-2">
                          <img
                            src={paymentProofUrl}
                            alt="Receipt preview"
                            className="w-9 h-9 rounded-lg object-cover border border-slate-200"
                          />
                          <button
                            type="button"
                            onClick={() => setPaymentProofUrl("")}
                            className="text-[#F43F5E]"
                            aria-label="Remove proof image"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        {/* Sticky Order Summary */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-6 space-y-4 shadow-xl">
            <h2 className="font-sans font-extrabold text-lg text-[#0F172A] dark:text-[#F4F6FA]">
              Order Summary
            </h2>

            <div className="space-y-2.5 text-xs max-h-60 overflow-y-auto pr-1">
              {items.map((item) => {
                const modSum = item.modifiers.reduce(
                  (s, m) => s + m.priceDelta,
                  0
                );
                return (
                  <div
                    key={item.id}
                    className="flex justify-between gap-2 pb-2 border-b border-slate-100 dark:border-blue-400/10"
                  >
                    <div>
                      <div className="font-bold text-[#0F172A] dark:text-[#F4F6FA]">
                        {item.quantity}x {item.product.name}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {item.variant.label}
                        {item.modifiers.length > 0 &&
                          ` · ${item.modifiers.map((m) => m.name).join(", ")}`}
                      </div>
                    </div>
                    <span className="font-mono font-bold tabular-nums">
                      {formatPhp(
                        (item.variant.price + modSum) * item.quantity
                      )}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1.5 text-xs pt-1">
              <div className="flex justify-between text-[#64748B] dark:text-[#94A3B8]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatPhp(pricing.grossSubtotal)}
                </span>
              </div>
              {pricing.promoDiscountAmount > 0 && (
                <div className="flex justify-between text-[#10B981] font-bold">
                  <span>
                    Rewards &amp; Promos
                    {voucherOff > 0 ? " (Incl. Free Drink)" : ""}
                  </span>
                  <span className="font-mono tabular-nums">
                    -{formatPhp(pricing.promoDiscountAmount)}
                  </span>
                </div>
              )}
              {checkoutChannel === "DELIVERY" && deliveryCalc && (
                <div className="flex justify-between text-[#64748B] dark:text-[#94A3B8]">
                  <span>Rider Delivery</span>
                  <span className="font-mono font-bold tabular-nums">
                    {deliveryCalc.isFreeDelivery
                      ? "FREE"
                      : formatPhp(pricing.deliveryFee)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#64748B] dark:text-[#94A3B8]">
                <span>12% VAT Included</span>
                <span className="font-mono tabular-nums">
                  {formatPhp(pricing.vatAmount)}
                </span>
              </div>
              <div className="flex items-baseline justify-between pt-3 border-t border-slate-200 dark:border-blue-400/10">
                <span className="font-sans font-extrabold text-base">
                  Total
                </span>
                <span className="font-mono font-extrabold text-2xl text-[#0F172A] dark:text-[#F5B800] tabular-nums">
                  {formatPhp(pricing.grandTotal)}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 text-[11px] flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
              <Wifi className="w-4 h-4 text-[#10B981] shrink-0" />
              <span>
                Visiting in-store? Ask our barista for your free 2-Hr Study Hub
                Wi-Fi slip on in-store orders ₱150+.
              </span>
            </div>

            {error && (
              <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs font-semibold text-[#F43F5E]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || (!opStatus.isOpen && !isPreOrderConfirmed)}
              className="w-full py-4 px-5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 shadow-lg"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? "Placing Order..."
                  : pricing.grandTotal <= 0
                  ? "Place Free Reward Order"
                  : `Place Order · ${formatPhp(pricing.grandTotal)}`}
              </span>
            </button>
          </div>
        </div>
      </form>
    </CustomerShell>
  );
}
