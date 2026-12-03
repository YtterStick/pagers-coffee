"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Wifi,
  WifiOff,
  RefreshCw,
  Plus,
  Minus,
  Trash2,
  Printer,
  Tag,
  CreditCard,
  Car,
  Bike,
  AlertTriangle,
  CheckCircle2,
  Search,
  Receipt,
  StickyNote,
  X,
  ExternalLink,
  PauseCircle,
  Wallet,
  Percent,
  IdCard,
} from "lucide-react";
import { evaluatePromoCode } from "@/lib/promos";
import {
  calculateOrderPricing,
  CustomerDiscountCategory,
  formatPhp,
  roundPhp,
  SplitPaymentEntry,
  validateSplitPayments,
} from "@/lib/ph-tax";
import {
  calculateDeliveryFee,
  DELIVERY_ZONES,
  getDeliveryZoneById,
} from "@/lib/delivery";
import {
  cacheCatalogToDexie,
  enqueueOrderInDexie,
  flushDexieOfflineQueue,
  getCachedCatalogFromDexie,
  getPendingOfflineOrders,
  QueuedOfflineOrder,
} from "@/lib/dexie-pos";
import {
  emitLocalRealtimeBroadcast,
  useRealtimeSubscription,
} from "@/lib/realtime-client";
import type { CreateOrderInput, OrderRecord } from "@/lib/store";
import type {
  SeedCategory,
  SeedModifier,
  SeedModifierGroup,
  SeedProduct,
  SeedVariant,
} from "@/prisma/seed-data";

interface CartLineItem {
  cartItemId: string;
  product: SeedProduct;
  variant: SeedVariant;
  selectedModifiers: SeedModifier[];
  quantity: number;
  notes: string;
  isScPwdEligible: boolean;
}

interface IngredientStockMeta {
  id: string;
  name: string;
  currentStock: number;
  reorderThreshold: number;
  unit: string;
  isAvailable: boolean;
}

const QUICK_BARISTA_NOTES = [
  "50% Sweet",
  "25% Sweet",
  "Less Ice",
  "No Ice",
  "Extra Hot",
  "Sub Clean Pitcher",
];

export default function SplitScreenTouchPosPage() {
  const [categories, setCategories] = useState<SeedCategory[]>([]);
  const [products, setProducts] = useState<SeedProduct[]>([]);
  const [modifierGroups, setModifierGroups] = useState<SeedModifierGroup[]>([]);
  const [tables, setTables] = useState<
    Array<{ id: string; code: string; name: string; zone: string }>
  >([]);
  const [ingredients, setIngredients] = useState<IngredientStockMeta[]>([]);
  const [bomRecipes, setBomRecipes] = useState<
    Array<{ variantId?: string | null; ingredientId: string }>
  >([]);

  const [activeCategoryId, setActiveCategoryId] =
    useState<string>("cat-espresso");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  // Active Open Shift Gate
  const [hasOpenShift, setHasOpenShift] = useState<boolean | null>(null);
  const [openFloatInput, setOpenFloatInput] = useState("5000");
  const [shiftOpeningError, setShiftOpeningError] = useState<string | null>(
    null
  );

  // Offline-First Dexie Queue State
  const [isOnline, setIsOnline] = useState(true);
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [queuedOrders, setQueuedOrders] = useState<QueuedOfflineOrder[]>([]);
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);

  // Curbside Banner
  const [curbsideBanner, setCurbsideBanner] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Fast Single-Screen Modifier Modal
  const [activeProduct, setActiveProduct] = useState<SeedProduct | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [selectedModIds, setSelectedModIds] = useState<string[]>([]);
  const [itemNote, setItemNote] = useState("");
  const [itemQty, setItemQty] = useState(1);

  // Ticket State (Fixed Right Panel)
  const [cart, setCart] = useState<CartLineItem[]>([]);
  const [channel, setChannel] = useState<
    "DINE_IN" | "TAKEOUT" | "IN_STORE_PICKUP" | "CURBSIDE" | "DELIVERY"
  >("DINE_IN");
  const [selectedTableCode, setSelectedTableCode] = useState<string>("T1");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [curbsideVehicle, setCurbsideVehicle] = useState("");
  const [curbsidePlate, setCurbsidePlate] = useState("");
  const [deliveryZoneId, setDeliveryZoneId] = useState<string>(
    DELIVERY_ZONES[0].id
  );
  const [deliveryStreet, setDeliveryStreet] = useState("");
  const [deliveryLandmark, setDeliveryLandmark] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");

  // Discount / Promo / SC-PWD Drawer Toggle inside Ticket
  const [showPromoPanel, setShowPromoPanel] = useState(false);
  const [discountType, setDiscountType] =
    useState<CustomerDiscountCategory>("REGULAR");
  const [scPwdName, setScPwdName] = useState("");
  const [scPwdIdNo, setScPwdIdNo] = useState("");
  const [totalPax, setTotalPax] = useState(1);
  const [eligiblePax, setEligiblePax] = useState(1);
  const [promoCode, setPromoCode] = useState("");

  // Payment Tender Modal
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [payments, setPayments] = useState<SplitPaymentEntry[]>([]);
  const [payMethod, setPayMethod] = useState<
    "CASH" | "GCASH" | "MAYA" | "QR_PH" | "CARD"
  >("CASH");
  const [cashTenderInput, setCashTenderInput] = useState("");
  const [payRefInput, setPayRefInput] = useState("");
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Last Completed Order (Thermal Receipt / Cup Label Modal)
  const [lastOrder, setLastOrder] = useState<OrderRecord | null>(null);
  const [printMode, setPrintMode] = useState<"RECEIPT" | "CUP_LABEL">(
    "RECEIPT"
  );

  const effectiveOnline = isOnline && !simulateOffline;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const refreshQueueCount = useCallback(async () => {
    const pending = await getPendingOfflineOrders();
    setQueuedOrders(pending);
  }, []);

  const checkOpenShift = useCallback(async () => {
    try {
      const res = await fetch("/api/shifts");
      if (!res.ok) return;
      const data = await res.json();
      setHasOpenShift(data.shift?.status === "OPEN");
    } catch {
      setHasOpenShift(true); // Allow offline queue if offline
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await fetch("/api/catalog");
      if (!res.ok) throw new Error("Offline");
      const data = await res.json();
      setCategories(data.categories || []);
      setProducts(data.products || []);
      setModifierGroups(data.modifierGroups || []);
      setTables(data.tables || []);
      setIngredients(data.ingredients || []);
      setBomRecipes(data.bomRecipes || []);
      await cacheCatalogToDexie(data);
    } catch {
      const cached = await getCachedCatalogFromDexie<{
        categories: SeedCategory[];
        products: SeedProduct[];
        modifierGroups: SeedModifierGroup[];
        tables: Array<{ id: string; code: string; name: string; zone: string }>;
      }>();
      if (cached) {
        setCategories(cached.categories || []);
        setProducts(cached.products || []);
        setModifierGroups(cached.modifierGroups || []);
        setTables(cached.tables || []);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
    checkOpenShift();
    refreshQueueCount();

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    setIsOnline(navigator.onLine);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [loadCatalog, checkOpenShift, refreshQueueCount]);

  // Resume parked order from /pos/orders via sessionStorage
  useEffect(() => {
    if (products.length === 0) return;
    try {
      const raw = window.sessionStorage.getItem("pagers_resume_parked_order");
      if (!raw) return;
      window.sessionStorage.removeItem("pagers_resume_parked_order");
      const parked = JSON.parse(raw);

      if (parked.channel) {
        setChannel(parked.channel);
      }
      if (parked.tableCode) setSelectedTableCode(parked.tableCode);
      if (parked.customerName) setCustomerName(parked.customerName);
      if (parked.customerPhone) setCustomerPhone(parked.customerPhone);
      if (parked.promoCode) setPromoCode(parked.promoCode);
      if (parked.discountType) setDiscountType(parked.discountType);

      const rebuilt: CartLineItem[] = [];
      const allMods = modifierGroups.flatMap((g) => g.modifiers);
      for (const item of parked.items || []) {
        let foundProd: SeedProduct | undefined;
        let foundVar: SeedVariant | undefined;
        for (const p of products) {
          const v = p.variants.find((vr) => vr.id === item.variantId);
          if (v) {
            foundProd = p;
            foundVar = v;
            break;
          }
        }
        if (foundProd && foundVar) {
          rebuilt.push({
            cartItemId: `resumed-${Date.now()}-${Math.random()
              .toString(36)
              .slice(2, 6)}`,
            product: foundProd,
            variant: foundVar,
            selectedModifiers: (item.modifierIds || [])
              .map((mid: string) => allMods.find((m) => m.id === mid))
              .filter(Boolean),
            quantity: item.quantity || 1,
            notes: item.notes || "",
            isScPwdEligible: item.isScPwdEligible !== false,
          });
        }
      }
      if (rebuilt.length > 0) {
        setCart(rebuilt);
        showToast(`Resumed parked order: ${parked.label}`);
      }
    } catch {
      // Ignore storage error
    }
  }, [products, modifierGroups]);

  const handleFlushQueue = useCallback(async () => {
    if (!effectiveOnline) return;
    setIsSyncingQueue(true);
    try {
      const res = await flushDexieOfflineQueue();
      await refreshQueueCount();
      if (res.syncedCount > 0) {
        emitLocalRealtimeBroadcast({
          type: "ORDER_CREATED",
          timestamp: new Date().toISOString(),
        });
        showToast(`Synced ${res.syncedCount} offline order(s) to KDS!`);
        loadCatalog();
      }
    } finally {
      setIsSyncingQueue(false);
    }
  }, [effectiveOnline, refreshQueueCount, loadCatalog]);

  useEffect(() => {
    if (effectiveOnline && queuedOrders.length > 0) {
      handleFlushQueue();
    }
  }, [effectiveOnline, queuedOrders.length, handleFlushQueue]);

  useRealtimeSubscription(
    useCallback(
      (payload) => {
        if (payload.type === "CURBSIDE_ARRIVED") {
          setCurbsideBanner(
            payload.message ||
              `Curbside Arrival: Order #${payload.orderCode} is outside GV Square!`
          );
        } else if (payload.type === "CATALOG_86_UPDATED") {
          loadCatalog();
        }
      },
      [loadCatalog]
    )
  );

  const handleOpenShiftNow = async (e: React.FormEvent) => {
    e.preventDefault();
    setShiftOpeningError(null);
    const floatAmt = parseFloat(openFloatInput);
    if (isNaN(floatAmt) || floatAmt < 0) {
      setShiftOpeningError("Enter a valid starting cash float.");
      return;
    }
    const res = await fetch("/api/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "OPEN_SHIFT",
        openingCash: floatAmt,
        notes: "POS Register Shift Open",
      }),
    });
    if (res.ok) {
      setHasOpenShift(true);
      showToast(`Shift opened with ${formatPhp(floatAmt)} starting float.`);
    } else {
      const d = await res.json();
      setShiftOpeningError(d.error || "Could not open shift");
    }
  };

  // Stock badge helper for product tiles
  const getProductStockBadge = (prod: SeedProduct) => {
    const isSoldOut =
      !prod.isAvailable || prod.variants.every((v) => !v.isAvailable);
    if (isSoldOut) return { label: "SOLD OUT", tone: "OUT" as const };

    const variantIds = new Set(prod.variants.map((v) => v.id));
    const linkedIngIds = bomRecipes
      .filter((r) => r.variantId && variantIds.has(r.variantId))
      .map((r) => r.ingredientId);

    const hasLow = linkedIngIds.some((id) => {
      const ing = ingredients.find((g) => g.id === id);
      return ing && ing.currentStock <= ing.reorderThreshold;
    });

    if (hasLow) return { label: "Low Stock", tone: "LOW" as const };
    return { label: "In Stock", tone: "OK" as const };
  };

  // 1-Tap Fast Modifier Modal
  const openProductModifierModal = (product: SeedProduct) => {
    const firstAvailVar =
      product.variants.find((v) => v.isAvailable) || product.variants[0];
    if (!firstAvailVar) return;

    const defaults: string[] = [];
    for (const mgId of product.modifierGroupIds) {
      const mg = modifierGroups.find((g) => g.id === mgId);
      if (mg) {
        const defMod = mg.modifiers.find((m) => m.isDefault && m.isAvailable);
        if (defMod) defaults.push(defMod.id);
      }
    }

    setActiveProduct(product);
    setSelectedVariantId(firstAvailVar.id);
    setSelectedModIds(defaults);
    setItemNote("");
    setItemQty(1);
  };

  const toggleModifierSelection = (mg: SeedModifierGroup, mod: SeedModifier) => {
    if (!mod.isAvailable) return;
    if (mg.maxSelect === 1) {
      const groupModIds = mg.modifiers.map((m) => m.id);
      setSelectedModIds((prev) => [
        ...prev.filter((id) => !groupModIds.includes(id)),
        mod.id,
      ]);
    } else {
      setSelectedModIds((prev) => {
        if (prev.includes(mod.id)) return prev.filter((id) => id !== mod.id);
        const currentInGroup = prev.filter((id) =>
          mg.modifiers.some((m) => m.id === id)
        );
        if (currentInGroup.length >= mg.maxSelect) return prev;
        return [...prev, mod.id];
      });
    }
  };

  const confirmAddToCart = () => {
    if (!activeProduct) return;
    const variant = activeProduct.variants.find(
      (v) => v.id === selectedVariantId
    );
    if (!variant) return;

    const allMods = modifierGroups
      .flatMap((g) => g.modifiers)
      .filter((m) => selectedModIds.includes(m.id));

    setCart((prev) => [
      ...prev,
      {
        cartItemId: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product: activeProduct,
        variant,
        selectedModifiers: allMods,
        quantity: itemQty,
        notes: itemNote.trim(),
        isScPwdEligible: true,
      },
    ]);
    setActiveProduct(null);
  };

  const posPromoEval = useMemo(() => {
    return evaluatePromoCode(
      promoCode,
      cart.map((item) => {
        const modSum = item.selectedModifiers.reduce(
          (m, mod) => m + mod.priceDelta,
          0
        );
        return {
          productId: item.product.id,
          categoryId: item.product.categoryId,
          productName: item.product.name,
          size: item.variant.size,
          prepStation: item.variant.prepStation,
          lineTotal: (item.variant.price + modSum) * item.quantity,
        };
      })
    );
  }, [cart, promoCode]);

  const promoDiscountValue = posPromoEval.discountPhp;

  const posDeliveryCalc = useMemo(() => {
    if (channel !== "DELIVERY") return null;
    const rawSub = cart.reduce((s, item) => {
      const modSum = item.selectedModifiers.reduce(
        (m, mod) => m + mod.priceDelta,
        0
      );
      return s + (item.variant.price + modSum) * item.quantity;
    }, 0);
    return calculateDeliveryFee(
      deliveryZoneId,
      Math.max(0, rawSub - promoDiscountValue)
    );
  }, [channel, deliveryZoneId, cart, promoDiscountValue]);

  const pricing = useMemo(() => {
    try {
      return calculateOrderPricing({
        items: cart.map((c) => ({
          id: c.cartItemId,
          name: c.product.name,
          unitPrice: c.variant.price,
          modifierTotal: c.selectedModifiers.reduce(
            (s, m) => s + m.priceDelta,
            0
          ),
          quantity: c.quantity,
          isScPwdEligible: c.isScPwdEligible,
        })),
        discountType,
        scPwdIdNo:
          discountType === "SENIOR_CITIZEN" || discountType === "PWD"
            ? scPwdIdNo || "PENDING-ID"
            : undefined,
        scPwdName:
          discountType === "SENIOR_CITIZEN" || discountType === "PWD"
            ? scPwdName || "Cardholder"
            : undefined,
        totalPax,
        eligiblePax,
        promoDiscountPhp: promoDiscountValue,
        promoCode: promoCode || undefined,
        deliveryFeePhp: posDeliveryCalc ? posDeliveryCalc.effectiveFee : 0,
      });
    } catch {
      return calculateOrderPricing({ items: [] });
    }
  }, [
    cart,
    discountType,
    scPwdIdNo,
    scPwdName,
    totalPax,
    eligiblePax,
    promoDiscountValue,
    promoCode,
    posDeliveryCalc,
  ]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (searchQuery.trim()) {
        return p.name.toLowerCase().includes(searchQuery.toLowerCase());
      }
      return p.categoryId === activeCategoryId;
    });
  }, [products, activeCategoryId, searchQuery]);

  // Hold / Park Order
  const handleParkOrder = async () => {
    if (cart.length === 0) return;
    const label =
      customerName.trim() ||
      (channel === "DINE_IN" ? `Table ${selectedTableCode}` : channel);

    const res = await fetch("/api/parked-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label,
        channel,
        tableCode: channel === "DINE_IN" ? selectedTableCode : undefined,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        curbsideInfo: undefined,
        discountType,
        promoCode: promoCode || undefined,
        items: cart.map((c) => ({
          variantId: c.variant.id,
          quantity: c.quantity,
          modifierIds: c.selectedModifiers.map((m) => m.id),
          notes: c.notes || undefined,
          isScPwdEligible: c.isScPwdEligible,
        })),
        subtotalPhp: pricing.grandTotal,
      }),
    });

    if (res.ok) {
      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      showToast(`Order parked for "${label}" (view in Orders & Parked)`);
    }
  };

  // Payment calculation helpers in modal
  const alreadyPaidSplit = roundPhp(
    payments.reduce((s, p) => s + p.amount, 0)
  );
  const remainingDue = Math.max(
    0,
    roundPhp(pricing.grandTotal - alreadyPaidSplit)
  );
  const tenderedNumber = parseFloat(cashTenderInput || "0") || 0;
  const computedChange =
    payMethod === "CASH" && tenderedNumber > remainingDue
      ? roundPhp(tenderedNumber - remainingDue)
      : 0;

  const handleAddSplit = () => {
    setCheckoutError(null);
    const amt = parseFloat(cashTenderInput);
    if (isNaN(amt) || amt <= 0) {
      setCheckoutError("Enter a valid tender amount.");
      return;
    }
    const applied =
      payMethod === "CASH" && amt > remainingDue && remainingDue > 0
        ? remainingDue
        : amt;
    setPayments((prev) => [
      ...prev,
      {
        method: payMethod,
        amount: applied,
        tenderedAmount: payMethod === "CASH" ? amt : applied,
        referenceNo: payRefInput.trim() || undefined,
      },
    ]);
    setCashTenderInput("");
    setPayRefInput("");
  };

  const handleCompleteOrder = async () => {
    setCheckoutError(null);
    if (cart.length === 0) return;

    if (
      (discountType === "SENIOR_CITIZEN" || discountType === "PWD") &&
      (!scPwdIdNo.trim() || !scPwdName.trim())
    ) {
      setCheckoutError(
        "Senior Citizen / PWD requires Full Name and OSCA/PWD ID Number."
      );
      return;
    }

    if (
      channel === "DELIVERY" &&
      (!deliveryStreet.trim() || !customerPhone.trim())
    ) {
      setCheckoutError(
        "Delivery orders require Street Address and Contact Mobile #."
      );
      return;
    }

    let finalPayments = [...payments];
    if (remainingDue > 0.01) {
      const entered = parseFloat(cashTenderInput || String(remainingDue));
      if (isNaN(entered) || entered < remainingDue) {
        setCheckoutError(
          `Tendered amount must cover remaining balance (${formatPhp(
            remainingDue
          )}).`
        );
        return;
      }
      finalPayments.push({
        method: payMethod,
        amount: remainingDue,
        tenderedAmount: payMethod === "CASH" ? entered : remainingDue,
        referenceNo: payRefInput.trim() || undefined,
      });
    }

    const check = validateSplitPayments(pricing.grandTotal, finalPayments);
    if (!check.isValid) {
      setCheckoutError(check.error || "Payment validation failed.");
      return;
    }

    const clientOrderUuid =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `uuid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const payload: CreateOrderInput = {
      clientOrderUuid,
      source: "POS",
      channel,
      tableCode: channel === "DINE_IN" ? selectedTableCode : undefined,
      customerName:
        customerName.trim() ||
        (discountType === "SENIOR_CITIZEN" || discountType === "PWD"
          ? scPwdName.trim()
          : "Walk-In Guest"),
      customerPhone: customerPhone.trim() || undefined,
      curbsideInfo:
        channel === "CURBSIDE"
          ? {
              vehicleModel: curbsideVehicle.trim() || "Car",
              vehicleColor: "Outside",
              plateNumber: curbsidePlate.trim().toUpperCase() || "TBA",
            }
          : undefined,
      deliveryInfo:
        channel === "DELIVERY"
          ? {
              label: "Walk-In / Phone Delivery",
              zoneId: deliveryZoneId,
              barangayZone: getDeliveryZoneById(deliveryZoneId).name,
              streetAddress: deliveryStreet.trim(),
              landmark: deliveryLandmark.trim() || undefined,
              contactPhone: customerPhone.trim(),
              riderInstructions: deliveryInstructions.trim() || undefined,
            }
          : undefined,
      discountType,
      scPwdIdNo: scPwdIdNo.trim() || undefined,
      scPwdName: scPwdName.trim() || undefined,
      totalPax,
      eligiblePax,
      promoCode: posPromoEval.isValid ? posPromoEval.code : undefined,
      settleImmediately: true,
      items: cart.map((c) => ({
        variantId: c.variant.id,
        quantity: c.quantity,
        modifierIds: c.selectedModifiers.map((m) => m.id),
        notes: c.notes || undefined,
        isScPwdEligible: c.isScPwdEligible,
      })),
      payments: finalPayments,
    };

    if (!effectiveOnline) {
      const queued = await enqueueOrderInDexie(payload, pricing.grandTotal);
      await refreshQueueCount();
      setCart([]);
      setPayments([]);
      setShowCheckoutModal(false);
      setLastOrder({
        id: queued.clientOrderUuid,
        orderCode: queued.localTicketHint,
        clientOrderUuid: queued.clientOrderUuid,
        businessDate: new Date().toISOString().slice(0, 10),
        channel: payload.channel,
        status: "NEW",
        paymentStatus: "PAID",
        tableCode: payload.tableCode,
        customerName: payload.customerName,
        cashierName: "Offline Queue",
        deliveryFee: pricing.deliveryFee,
        deliveryInfo: payload.deliveryInfo
          ? {
              ...payload.deliveryInfo,
              barangayZone: getDeliveryZoneById(deliveryZoneId).name,
              riderStatus: "FINDING_RIDER",
            }
          : undefined,
        subtotal: pricing.grossSubtotal,
        vatableSales: pricing.vatableSales,
        vatAmount: pricing.vatAmount,
        vatExemptSales: pricing.vatExemptSales,
        vatExemptionDiscount: pricing.vatExemptionDiscount,
        scPwdStatutoryDiscount: pricing.scPwdStatutoryDiscount,
        promoDiscountAmount: pricing.promoDiscountAmount,
        loyaltyDiscountAmount: pricing.loyaltyDiscountAmount,
        discountTotal: pricing.totalDiscount,
        grandTotal: pricing.grandTotal,
        estimatedCogs: 0,
        discountType,
        scPwdIdNo: payload.scPwdIdNo,
        scPwdName: payload.scPwdName,
        totalPax,
        eligiblePax,
        pointsEarned: pricing.pointsEarned,
        pointsRedeemed: 0,
        prepEtaMins: 10,
        bomDeducted: false,
        items: cart.map((c, idx) => ({
          id: `off-item-${idx}`,
          variantId: c.variant.id,
          productId: c.product.id,
          productName: c.product.name,
          variantLabel: c.variant.label,
          size: c.variant.size,
          temp: c.variant.temp,
          prepStation: c.variant.prepStation,
          prepTimeMin: c.variant.prepTimeMin,
          stationStatus: "NEW",
          quantity: c.quantity,
          unitPrice: c.variant.price,
          modifierTotal: c.selectedModifiers.reduce(
            (s, m) => s + m.priceDelta,
            0
          ),
          lineTotal:
            (c.variant.price +
              c.selectedModifiers.reduce((s, m) => s + m.priceDelta, 0)) *
            c.quantity,
          notes: c.notes,
          isScPwdEligible: c.isScPwdEligible,
          modifiers: c.selectedModifiers.map((m) => ({
            id: m.id,
            modifierId: m.id,
            modifierName: m.name,
            priceDelta: m.priceDelta,
            isMilkSwap: m.isMilkSwap,
            allergenTag: m.allergenTag,
          })),
        })),
        payments: finalPayments,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdHourPht: 12,
      });
      return;
    }

    try {
      const res = await fetch("/api/orders/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (String(data.error).includes("NO_OPEN_SHIFT")) {
          setHasOpenShift(false);
          setShowCheckoutModal(false);
        }
        setCheckoutError(data.error || "Failed to place order");
        return;
      }

      emitLocalRealtimeBroadcast({
        type: "ORDER_CREATED",
        timestamp: new Date().toISOString(),
        orderCode: data.order.orderCode,
        orderId: data.order.id,
      });

      setLastOrder(data.order);
      setCart([]);
      setDeliveryStreet("");
      setDeliveryLandmark("");
      setDeliveryInstructions("");
      setPayments([]);
      setCashTenderInput("");
      setPayRefInput("");
      setShowCheckoutModal(false);
      loadCatalog();
    } catch {
      await enqueueOrderInDexie(payload, pricing.grandTotal);
      await refreshQueueCount();
      setCart([]);
      setPayments([]);
      setShowCheckoutModal(false);
    }
  };

  return (
    <div className="h-[calc(100vh-52px)] overflow-hidden flex flex-col">
      {/* Live Curbside Alert / Toast */}
      {curbsideBanner && (
        <div className="bg-[#F5B800] text-charcoal px-4 py-2 flex items-center justify-between text-xs font-bold shrink-0">
          <div className="flex items-center gap-2">
            <Car className="w-4 h-4" />
            <span>{curbsideBanner}</span>
          </div>
          <button
            onClick={() => setCurbsideBanner(null)}
            className="px-2.5 py-1 rounded bg-charcoal text-[#0F172A] dark:text-[#F4F6FA] text-[11px]"
          >
            Acknowledge
          </button>
        </div>
      )}

      {toastMsg && (
        <div className="bg-matcha text-white px-4 py-1.5 text-xs font-bold flex items-center justify-between shrink-0">
          <span>{toastMsg}</span>
          <button onClick={() => setToastMsg(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SPLIT-SCREEN: 65% Left Catalog Grid / 35% Right Fixed Order Ticket */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT/CENTER (65% -> 8 cols): Search, Categories & Dense Touch Tiles */}
        <div className="lg:col-span-8 flex flex-col h-full min-h-0 p-3 gap-2.5 overflow-hidden">
          {/* Top Register Toolbar */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Quick search SKU / item..."
                className="w-full pl-9 pr-3 h-10 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 text-xs focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
              />
            </div>

            <div
              className={`h-10 px-3 rounded-xl text-[11px] font-bold border flex items-center gap-1.5 ${
                effectiveOnline
                  ? "bg-matcha/15 text-matcha dark:text-green-400 border-matcha/30"
                  : "bg-[#F5B800]/20 text-[#2563EB] dark:text-[#F5B800] border-amber-warm/40"
              }`}
            >
              {effectiveOnline ? (
                <>
                  <Wifi className="w-3.5 h-3.5" />
                  <span>Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>Offline ({queuedOrders.length} queued)</span>
                </>
              )}
            </div>

            <button
              onClick={() => setSimulateOffline((p) => !p)}
              className={`h-10 px-3 rounded-xl text-[11px] font-semibold border ${
                simulateOffline
                  ? "bg-[#F5B800] text-charcoal border-amber-warm"
                  : "bg-white dark:bg-[#131B2E] border-slate-200 dark:border-white/10"
              }`}
            >
              {simulateOffline ? "Reconnect Wi-Fi" : "Sim Offline"}
            </button>

            {queuedOrders.length > 0 && effectiveOnline && (
              <button
                onClick={handleFlushQueue}
                disabled={isSyncingQueue}
                className="h-10 px-3 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal text-[11px] font-bold flex items-center gap-1"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    isSyncingQueue ? "animate-spin" : ""
                  }`}
                />
                <span>Sync ({queuedOrders.length})</span>
              </button>
            )}
          </div>

          {/* Compact Single-Row Category Pills (Active Pill in Electric Cobalt) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0">
            {categories.map((cat) => {
              const selected = !searchQuery && activeCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    setSearchQuery("");
                    setActiveCategoryId(cat.id);
                  }}
                  className={`h-11 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 shrink-0 ${
                    selected
                      ? "bg-[#2563EB] text-white shadow-sm border border-[#2563EB]"
                      : "bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 text-[#64748B] dark:text-[#94A3B8] hover:border-[#2563EB] hover:text-[#0F172A] dark:hover:text-[#F4F6FA]"
                  }`}
                >
                  <span>{cat.name}</span>
                  <span className="text-[10px] opacity-75">
                    {cat.station === "BARISTA" ? "☕" : "🍳"}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Dense Touch-Friendly Product Tile Grid (Name + Price + Stock Indicator ONLY) */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            {isLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-28 rounded-xl bg-white/40 dark:bg-[#131B2E]/40 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 content-start">
                {filteredProducts.map((prod) => {
                  const prices = prod.variants.map((v) => v.price);
                  const minPrice = Math.min(...prices);
                  const maxPrice = Math.max(...prices);
                  const stockBadge = getProductStockBadge(prod);
                  const isSoldOut = stockBadge.tone === "OUT";

                  const isBaristaTile =
                    prod.variants[0]?.prepStation === "BARISTA";
                  return (
                    <button
                      key={prod.id}
                      disabled={isSoldOut}
                      onClick={() => openProductModifierModal(prod)}
                      className={`min-h-[108px] p-3 rounded-xl border border-l-4 ${
                        isBaristaTile
                          ? "border-l-[#2563EB]"
                          : "border-l-[#F5B800]"
                      } text-left flex flex-col justify-between gap-2 transition ${
                        isSoldOut
                          ? "opacity-45 cursor-not-allowed bg-[#EEF2F9] dark:bg-[#080C18] border-rose-500/30"
                          : "bg-white dark:bg-[#131B2E] border-slate-200 dark:border-blue-400/15 hover:border-[#2563EB] dark:hover:border-[#F5B800] active:scale-[0.98] shadow-xs"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {prod.imageUrl && (
                          <img
                            src={prod.imageUrl}
                            alt={prod.name}
                            loading="lazy"
                            className="w-11 h-11 rounded-lg object-cover shrink-0 bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15"
                          />
                        )}
                        <span className="font-sans font-bold text-xs sm:text-sm leading-tight text-[#0F172A] dark:text-[#F4F6FA] line-clamp-2">
                          {prod.name}
                        </span>
                      </div>

                      <div className="pt-2 flex items-center justify-between gap-1">
                        <span className="font-mono font-extrabold text-sm text-[#2563EB] dark:text-[#F5B800] tabular-nums">
                          {minPrice === maxPrice
                            ? formatPhp(minPrice)
                            : `${formatPhp(minPrice)}+`}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[9px] font-bold uppercase ${
                            stockBadge.tone === "OUT"
                              ? "bg-[#F43F5E] text-white"
                              : stockBadge.tone === "LOW"
                              ? "bg-amber-500/20 text-[#F59E0B]"
                              : "bg-emerald-500/15 text-[#10B981]"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              stockBadge.tone === "OUT"
                                ? "bg-white"
                                : stockBadge.tone === "LOW"
                                ? "bg-[#F59E0B]"
                                : "bg-[#10B981]"
                            }`}
                          />
                          {stockBadge.label}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT (35% -> 4 cols): Fixed Order Ticket Panel */}
        <div className="lg:col-span-4 h-full min-h-0 flex flex-col bg-white dark:bg-[#131B2E] border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-blue-400/15">
          {/* Ticket Header: Order Type (Dine-In, Takeout, Pick-Up, Curbside, Delivery) */}
          <div className="p-3 border-b border-slate-200 dark:border-blue-400/15 space-y-2 shrink-0 bg-[#EEF2F9]/60 dark:bg-[#080C18]/60">
            <div className="grid grid-cols-5 gap-1 text-[10px] font-bold">
              {(
                [
                  { id: "DINE_IN", label: "Dine-In" },
                  { id: "TAKEOUT", label: "Takeout" },
                  { id: "IN_STORE_PICKUP", label: "Pick-Up" },
                  { id: "CURBSIDE", label: "Curbside" },
                  { id: "DELIVERY", label: "Delivery" },
                ] as const
              ).map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => setChannel(ch.id)}
                  className={`py-2 rounded-lg border transition ${
                    channel === ch.id
                      ? "bg-[#2563EB] text-white border-[#2563EB] shadow-xs"
                      : "bg-white dark:bg-[#131B2E] border-slate-200 dark:border-blue-400/15 text-[#64748B] dark:text-[#94A3B8]"
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-12 gap-1.5 text-xs">
              {channel === "DINE_IN" && (
                <select
                  value={selectedTableCode}
                  onChange={(e) => setSelectedTableCode(e.target.value)}
                  className="col-span-4 px-2 py-1.5 rounded-lg bg-white dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 font-mono font-bold"
                >
                  {tables.map((t) => (
                    <option key={t.id} value={t.code}>
                      {t.code}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                placeholder="Customer Name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className={`${
                  channel === "DINE_IN" ? "col-span-8" : "col-span-7"
                } px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15`}
              />
              {channel !== "DINE_IN" && (
                <input
                  type="text"
                  placeholder="0917..."
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="col-span-5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 font-mono"
                />
              )}
            </div>

            {channel === "CURBSIDE" && (
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <input
                  type="text"
                  placeholder="Vehicle (e.g. White Civic)"
                  value={curbsideVehicle}
                  onChange={(e) => setCurbsideVehicle(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15"
                />
                <input
                  type="text"
                  placeholder="Plate # (ABC 1234)"
                  value={curbsidePlate}
                  onChange={(e) =>
                    setCurbsidePlate(e.target.value.toUpperCase())
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 font-mono uppercase"
                />
              </div>
            )}

            {channel === "DELIVERY" && (
              <div className="p-2 rounded-xl bg-pager-blue/[0.06] dark:bg-pager-blue/15 border border-pager-blue/25 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-bold text-pager-blue dark:text-pager-gold flex items-center gap-1">
                    <Bike className="w-3.5 h-3.5" /> Rider Delivery
                  </span>
                  <select
                    value={deliveryZoneId}
                    onChange={(e) => setDeliveryZoneId(e.target.value)}
                    className="flex-1 px-2 py-1 rounded-lg bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-semibold"
                  >
                    {DELIVERY_ZONES.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name} ({formatPhp(z.baseFeePhp)})
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  placeholder="Street, House/Unit # & Subd. *"
                  value={deliveryStreet}
                  onChange={(e) => setDeliveryStreet(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#080C18] border border-pager-blue/30"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    placeholder="Landmark (optional)"
                    value={deliveryLandmark}
                    onChange={(e) => setDeliveryLandmark(e.target.value)}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                  />
                  <input
                    type="text"
                    placeholder="Rider Note (optional)"
                    value={deliveryInstructions}
                    onChange={(e) => setDeliveryInstructions(e.target.value)}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Scrollable Ticket Line Items */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
            {cart.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center text-xs text-[#64748B] dark:text-[#94A3B8] px-6">
                Tap any menu tile on the left to customize and add items to the
                ticket.
              </div>
            ) : (
              cart.map((item) => {
                const modSum = item.selectedModifiers.reduce(
                  (s, m) => s + m.priceDelta,
                  0
                );
                const lineTotal =
                  (item.variant.price + modSum) * item.quantity;

                return (
                  <div
                    key={item.cartItemId}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-xs space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold truncate">
                          {item.product.name}
                        </div>
                        <div className="text-[11px] text-[#2563EB] dark:text-[#F5B800] font-semibold">
                          {item.variant.label} · {formatPhp(item.variant.price)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold tabular-nums">
                          {formatPhp(lineTotal)}
                        </span>
                        <button
                          onClick={() =>
                            setCart((prev) =>
                              prev.filter(
                                (c) => c.cartItemId !== item.cartItemId
                              )
                            )
                          }
                          className="text-red-500 hover:bg-red-500/10 p-1 rounded"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Indented Modifiers */}
                    {item.selectedModifiers.length > 0 && (
                      <div className="pl-3 space-y-0.5 border-l-2 border-[#2563EB]/40 text-[11px]">
                        {item.selectedModifiers.map((m) => (
                          <div
                            key={m.id}
                            className={`flex justify-between ${
                              m.isMilkSwap
                                ? "text-[#2563EB] dark:text-[#F5B800] font-bold"
                                : "text-[#64748B] dark:text-[#94A3B8]"
                            }`}
                          >
                            <span>+ {m.name}</span>
                            {m.priceDelta > 0 && (
                              <span className="font-mono">
                                +₱{m.priceDelta}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {item.notes && (
                      <div className="pl-3 text-[10px] italic text-[#64748B] dark:text-[#94A3B8]">
                        &ldquo;{item.notes}&rdquo;
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        {item.variant.prepStation}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() =>
                            setCart((prev) =>
                              prev
                                .map((c) =>
                                  c.cartItemId === item.cartItemId
                                    ? { ...c, quantity: c.quantity - 1 }
                                    : c
                                )
                                .filter((c) => c.quantity > 0)
                            )
                          }
                          className="w-7 h-7 rounded-lg bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 flex items-center justify-center"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono font-bold w-5 text-center tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((c) =>
                                c.cartItemId === item.cartItemId
                                  ? { ...c, quantity: c.quantity + 1 }
                                  : c
                              )
                            )
                          }
                          className="w-7 h-7 rounded-lg bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 flex items-center justify-center"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pinned Ticket Footer: Promo / SC-PWD Toggle + Totals + Action Buttons */}
          <div className="p-3 border-t border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-[#080C18]/50 space-y-2 shrink-0 text-xs">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowPromoPanel((p) => !p)}
                className="text-[11px] font-bold text-[#2563EB] dark:text-[#F5B800] flex items-center gap-1 hover:underline"
              >
                <Percent className="w-3.5 h-3.5" />
                <span>
                  {showPromoPanel
                    ? "Hide Promo / SC-PWD"
                    : "Promo / SC-PWD Discount"}
                </span>
              </button>
              {discountType !== "REGULAR" && (
                <span className="px-2 py-0.5 rounded bg-matcha/15 text-matcha dark:text-green-400 font-bold text-[10px]">
                  {discountType}
                </span>
              )}
            </div>

            {showPromoPanel && (
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/10 space-y-2">
                <div className="grid grid-cols-3 gap-1 font-bold text-[10px]">
                  {(
                    [
                      { id: "REGULAR", label: "Regular" },
                      { id: "SENIOR_CITIZEN", label: "Senior (20%)" },
                      { id: "PWD", label: "PWD (20%)" },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      onClick={() => setDiscountType(d.id)}
                      className={`py-1.5 rounded-lg border ${
                        discountType === d.id
                          ? "bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal border-[#2563EB]"
                          : "border-slate-200 dark:border-white/10"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
                {(discountType === "SENIOR_CITIZEN" ||
                  discountType === "PWD") && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      placeholder="Cardholder Name"
                      value={scPwdName}
                      onChange={(e) => setScPwdName(e.target.value)}
                      className="px-2 py-1 rounded bg-slate-50 dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 text-[11px]"
                    />
                    <input
                      type="text"
                      placeholder="OSCA / PWD ID #"
                      value={scPwdIdNo}
                      onChange={(e) => setScPwdIdNo(e.target.value)}
                      className="px-2 py-1 rounded bg-slate-50 dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 font-mono text-[11px]"
                    />
                  </div>
                )}
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="Promo (PAGERSDAY)"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    className="flex-1 px-2 py-1 rounded bg-slate-50 dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 font-mono text-[11px] uppercase"
                  />
                  <button
                    type="button"
                    onClick={() => setPromoCode("PAGERSDAY")}
                    className="px-2 py-1 rounded bg-[#2563EB]/15 text-[#2563EB] dark:text-[#F5B800] font-bold text-[10px]"
                  >
                    PAGERSDAY
                  </button>
                  <button
                    type="button"
                    onClick={() => setPromoCode("SMILECARD30")}
                    className="px-2 py-1 rounded bg-pager-blue/15 text-pager-blue dark:text-pager-gold font-bold text-[10px]"
                  >
                    SMILE30
                  </button>
                </div>
                {promoCode.trim() && (
                  <div
                    className={`rounded-lg px-2 py-1.5 text-[10px] font-bold flex items-center gap-1.5 ${
                      !posPromoEval.isValid
                        ? "bg-[#F5B800]/15 text-amber-800 dark:text-[#F5B800] border border-amber-warm/30"
                        : posPromoEval.requiresIdCheck
                        ? "bg-pager-gold/20 text-amber-900 dark:text-pager-gold border border-pager-gold/40"
                        : "bg-matcha/15 text-matcha dark:text-green-400 border border-matcha/30"
                    }`}
                  >
                    {posPromoEval.requiresIdCheck && (
                      <IdCard className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {!posPromoEval.isValid
                        ? posPromoEval.reason || "Promo code requirements not met."
                        : posPromoEval.requiresIdCheck
                        ? `ID Check: School ID / Smile Card Required (-${formatPhp(
                            posPromoEval.discountPhp
                          )})`
                        : `Promo ${posPromoEval.code} active (-${formatPhp(
                            posPromoEval.discountPhp
                          )})`}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-0.5 text-[11px]">
              <div className="flex justify-between text-[#64748B] dark:text-[#94A3B8]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatPhp(pricing.grossSubtotal)}
                </span>
              </div>
              {pricing.totalDiscount > 0 && (
                <div className="flex justify-between text-matcha dark:text-green-400 font-semibold">
                  <span>Discounts</span>
                  <span className="font-mono tabular-nums">
                    -{formatPhp(pricing.totalDiscount)}
                  </span>
                </div>
              )}
              {channel === "DELIVERY" && posDeliveryCalc && (
                <div className="flex justify-between text-pager-blue dark:text-pager-gold font-semibold">
                  <span>Rider Delivery ({posDeliveryCalc.zone.name})</span>
                  <span className="font-mono tabular-nums">
                    {posDeliveryCalc.isFreeDelivery
                      ? "FREE"
                      : formatPhp(pricing.deliveryFee)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#64748B] dark:text-[#94A3B8]">
                <span>12% VAT (Included)</span>
                <span className="font-mono tabular-nums">
                  {formatPhp(pricing.vatAmount)}
                </span>
              </div>
              <div className="flex items-baseline justify-between pt-1 border-t border-slate-200 dark:border-blue-400/15">
                <span className="font-sans font-extrabold text-sm">
                  Grand Total
                </span>
                <span className="font-mono font-extrabold text-xl text-[#2563EB] dark:text-[#F5B800] tabular-nums">
                  {formatPhp(pricing.grandTotal)}
                </span>
              </div>
            </div>

            {/* Action Buttons: Hold/Park | Clear | Marigold Charge / Pay */}
            <div className="grid grid-cols-12 gap-1.5 pt-1">
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={handleParkOrder}
                className="col-span-3 h-12 rounded-xl bg-white dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 font-bold text-[11px] flex flex-col items-center justify-center disabled:opacity-40 hover:border-[#F5B800]"
              >
                <PauseCircle className="w-4 h-4 text-[#F5B800]" />
                <span>Park</span>
              </button>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setCart([])}
                className="col-span-2 h-12 rounded-xl bg-white dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/15 font-bold text-[11px] text-[#F43F5E] disabled:opacity-40"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => {
                  setCheckoutError(null);
                  setPayments([]);
                  setCashTenderInput(String(pricing.grandTotal));
                  setShowCheckoutModal(true);
                }}
                className="col-span-7 h-12 rounded-xl bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-40 transition"
              >
                <CreditCard className="w-4 h-4" />
                <span>CHARGE / PAY {formatPhp(pricing.grandTotal)}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ====================================================================
          OPEN SHIFT GATE MODAL (Requires Starting Cash Float)
          ==================================================================== */}
      {hasOpenShift === false && effectiveOnline && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleOpenShiftNow}
            className="w-full max-w-md rounded-2xl bg-[#F6F7FB] dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center gap-2.5 text-[#2563EB] dark:text-[#F5B800]">
              <Wallet className="w-6 h-6" />
              <h3 className="font-sans font-extrabold text-lg text-espresso dark:text-[#F4F6FA]">
                Open Shift Required Before Payments
              </h3>
            </div>
            <p className="text-[#64748B] dark:text-[#94A3B8]">
              Declare your starting cash drawer float to activate the POS
              register for today&apos;s shift.
            </p>
            {shiftOpeningError && (
              <div className="p-2.5 rounded-lg bg-red-500/15 text-red-500 font-bold">
                {shiftOpeningError}
              </div>
            )}
            <div className="flex gap-2">
              {["3000", "5000", "10000"].map((amt) => (
                <button
                  type="button"
                  key={amt}
                  onClick={() => setOpenFloatInput(amt)}
                  className={`flex-1 py-2 rounded-xl border font-mono font-bold ${
                    openFloatInput === amt
                      ? "bg-[#F5B800] text-charcoal border-amber-warm"
                      : "bg-white dark:bg-[#080C18] border-slate-200 dark:border-white/10"
                  }`}
                >
                  ₱{Number(amt).toLocaleString()}
                </button>
              ))}
            </div>
            <input
              type="number"
              step="0.01"
              value={openFloatInput}
              onChange={(e) => setOpenFloatInput(e.target.value)}
              className="w-full px-3.5 py-3 rounded-xl bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono font-bold text-base"
              required
            />
            <button
              type="submit"
              className="w-full py-3.5 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal font-bold text-sm"
            >
              Start Shift & Unlock Register
            </button>
          </form>
        </div>
      )}

      {/* ====================================================================
          FAST SINGLE-SCREEN MODIFIER MATRIX MODAL
          ==================================================================== */}
      {activeProduct && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3">
          <div className="w-full max-w-3xl rounded-2xl bg-[#F6F7FB] dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <h3 className="font-sans font-extrabold text-base">
                {activeProduct.name}
              </h3>
              <button
                onClick={() => setActiveProduct(null)}
                className="p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-charcoal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 text-xs flex-1">
              {/* Column 1: Variants & Milk Swap */}
              <div className="space-y-3">
                <div>
                  <div className="font-bold uppercase text-[10px] text-[#64748B] dark:text-[#94A3B8] mb-1.5">
                    Temp & Size
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {activeProduct.variants.map((v) => (
                      <button
                        key={v.id}
                        disabled={!v.isAvailable}
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`p-2.5 rounded-xl border text-left flex justify-between items-center ${
                          !v.isAvailable
                            ? "opacity-40 cursor-not-allowed"
                            : selectedVariantId === v.id
                            ? "bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal font-bold border-[#2563EB]"
                            : "bg-white dark:bg-[#080C18] border-slate-200 dark:border-white/10"
                        }`}
                      >
                        <span>{v.label}</span>
                        <span className="font-mono font-bold">
                          {formatPhp(v.price)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {activeProduct.modifierGroupIds.slice(0, 1).map((mgId) => {
                  const mg = modifierGroups.find((g) => g.id === mgId);
                  if (!mg) return null;
                  return (
                    <div key={mg.id}>
                      <div className="font-bold uppercase text-[10px] text-[#64748B] dark:text-[#94A3B8] mb-1.5">
                        {mg.name}
                      </div>
                      <div className="grid grid-cols-1 gap-1.5">
                        {mg.modifiers.map((m) => {
                          const active = selectedModIds.includes(m.id);
                          return (
                            <button
                              key={m.id}
                              disabled={!m.isAvailable}
                              onClick={() => toggleModifierSelection(mg, m)}
                              className={`p-2.5 rounded-xl border text-left flex justify-between items-center ${
                                !m.isAvailable
                                  ? "opacity-40 cursor-not-allowed"
                                  : active
                                  ? "bg-[#2563EB]/15 dark:bg-[#F5B800]/20 border-2 border-[#2563EB] dark:border-amber-warm font-bold"
                                  : "bg-white dark:bg-[#080C18] border-slate-200 dark:border-white/10"
                              }`}
                            >
                              <span>
                                {m.name} {!m.isAvailable && "(86 OUT)"}
                              </span>
                              <span className="font-mono font-bold text-[#2563EB] dark:text-[#F5B800]">
                                {m.priceDelta > 0
                                  ? `+₱${m.priceDelta}`
                                  : "Incl."}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Column 2: Syrups, Add-Ons & Notes */}
              <div className="space-y-3">
                {activeProduct.modifierGroupIds.slice(1).map((mgId) => {
                  const mg = modifierGroups.find((g) => g.id === mgId);
                  if (!mg) return null;
                  return (
                    <div key={mg.id}>
                      <div className="font-bold uppercase text-[10px] text-[#64748B] dark:text-[#94A3B8] mb-1.5">
                        {mg.name}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {mg.modifiers.map((m) => {
                          const active = selectedModIds.includes(m.id);
                          return (
                            <button
                              key={m.id}
                              disabled={!m.isAvailable}
                              onClick={() => toggleModifierSelection(mg, m)}
                              className={`px-2.5 py-2 rounded-lg border text-left flex justify-between items-center text-[11px] ${
                                !m.isAvailable
                                  ? "opacity-40 cursor-not-allowed"
                                  : active
                                  ? "bg-[#2563EB]/15 dark:bg-[#F5B800]/20 border-2 border-[#2563EB] dark:border-amber-warm font-bold"
                                  : "bg-white dark:bg-[#080C18] border-slate-200 dark:border-white/10"
                              }`}
                            >
                              <span className="truncate">{m.name}</span>
                              <span className="font-mono text-[#2563EB] dark:text-[#F5B800] ml-1 shrink-0">
                                +₱{m.priceDelta}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <div>
                  <div className="font-bold uppercase text-[10px] text-[#64748B] dark:text-[#94A3B8] mb-1.5">
                    Special Notes
                  </div>
                  <div className="flex flex-wrap gap-1 mb-1.5">
                    {QUICK_BARISTA_NOTES.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          setItemNote((p) =>
                            p.includes(chip) ? p : p ? `${p}, ${chip}` : chip
                          )
                        }
                        className="px-2 py-1 rounded bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-[10px]"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={itemNote}
                    onChange={(e) => setItemNote(e.target.value)}
                    placeholder="Custom barista note..."
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/10"
                  />
                </div>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#080C18] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setItemQty((q) => Math.max(1, q - 1))}
                  className="w-11 h-11 rounded-xl border border-slate-200 dark:border-white/10 font-bold text-lg"
                >
                  -
                </button>
                <span className="font-mono font-bold text-base w-6 text-center">
                  {itemQty}
                </span>
                <button
                  onClick={() => setItemQty((q) => q + 1)}
                  className="w-11 h-11 rounded-xl border border-slate-200 dark:border-white/10 font-bold text-lg"
                >
                  +
                </button>
              </div>
              <button
                onClick={confirmAddToCart}
                className="flex-1 h-11 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal font-extrabold text-sm"
              >
                Add to Ticket (
                {formatPhp(
                  ((activeProduct.variants.find(
                    (v) => v.id === selectedVariantId
                  )?.price ?? 0) +
                    modifierGroups
                      .flatMap((g) => g.modifiers)
                      .filter((m) => selectedModIds.includes(m.id))
                      .reduce((s, m) => s + m.priceDelta, 0)) *
                    itemQty
                )}
                )
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          PAYMENT TENDER MODAL (Cash Quick Denoms + Change + GCash/Maya/Card)
          ==================================================================== */}
      {showCheckoutModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#F6F7FB] dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <h3 className="font-sans font-extrabold text-lg">
                Payment Tender
              </h3>
              <button
                onClick={() => setShowCheckoutModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-charcoal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-2 p-3.5 rounded-xl bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/10">
                <div>
                  <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    Amount Due
                  </div>
                  <div className="font-mono font-extrabold text-lg text-[#2563EB] dark:text-[#F5B800] tabular-nums">
                    {formatPhp(remainingDue)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    Tendered
                  </div>
                  <div className="font-mono font-bold text-lg tabular-nums">
                    {formatPhp(tenderedNumber)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    Change Due
                  </div>
                  <div className="font-mono font-extrabold text-lg text-matcha dark:text-green-400 tabular-nums">
                    {formatPhp(computedChange)}
                  </div>
                </div>
              </div>

              {checkoutError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/40 text-red-500 font-bold">
                  {checkoutError}
                </div>
              )}

              <div className="grid grid-cols-5 gap-1.5 font-bold">
                {(["CASH", "GCASH", "MAYA", "QR_PH", "CARD"] as const).map(
                  (m) => (
                    <button
                      key={m}
                      onClick={() => setPayMethod(m)}
                      className={`py-2.5 rounded-xl border ${
                        payMethod === m
                          ? "bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal border-[#2563EB]"
                          : "bg-white dark:bg-[#080C18] border-slate-200 dark:border-white/10"
                      }`}
                    >
                      {m.replace("_", " ")}
                    </button>
                  )
                )}
              </div>

              {payMethod === "CASH" && (
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: "Exact", val: remainingDue },
                    { label: "₱200", val: 200 },
                    { label: "₱500", val: 500 },
                    { label: "₱1,000", val: 1000 },
                  ].map((d) => (
                    <button
                      key={d.label}
                      type="button"
                      onClick={() => setCashTenderInput(String(d.val))}
                      className="h-11 rounded-xl bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono font-bold hover:border-[#2563EB] dark:hover:border-[#F5B800]"
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-12 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={cashTenderInput}
                  onChange={(e) => setCashTenderInput(e.target.value)}
                  placeholder="Amount (₱)"
                  className="col-span-5 px-3 py-2.5 rounded-xl bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono font-bold"
                />
                <input
                  type="text"
                  value={payRefInput}
                  onChange={(e) => setPayRefInput(e.target.value)}
                  placeholder={
                    payMethod === "CASH" ? "Optional note" : "Reference #"
                  }
                  className="col-span-4 px-3 py-2.5 rounded-xl bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono"
                />
                <button
                  type="button"
                  onClick={handleAddSplit}
                  className="col-span-3 rounded-xl bg-slate-50 dark:bg-[#080C18] border border-[#2563EB] text-[#2563EB] dark:text-[#F5B800] font-bold"
                >
                  + Split Pay
                </button>
              </div>

              {payments.length > 0 && (
                <div className="space-y-1">
                  {payments.map((p, idx) => (
                    <div
                      key={idx}
                      className="flex justify-between px-3 py-1.5 rounded-lg bg-white dark:bg-[#080C18] border border-slate-200 dark:border-white/10 font-mono"
                    >
                      <span>
                        {p.method} {p.referenceNo ? `(${p.referenceNo})` : ""}
                      </span>
                      <span>{formatPhp(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={handleCompleteOrder}
                className="w-full h-12 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal font-extrabold text-sm shadow-lg"
              >
                Complete Payment & Send to KDS
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          58mm/80mm THERMAL RECEIPT & STICKY CUP LABEL MODAL
          ==================================================================== */}
      {lastOrder && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#F6F7FB] dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-matcha dark:text-green-400" />
                <span className="font-sans font-extrabold text-sm">
                  #{lastOrder.orderCode} Paid & Sent to KDS
                </span>
              </div>
              <button onClick={() => setLastOrder(null)} className="p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 pt-3">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-50 dark:bg-[#080C18] text-xs font-bold">
                <button
                  onClick={() => setPrintMode("RECEIPT")}
                  className={`py-1.5 rounded-lg flex items-center justify-center gap-1 ${
                    printMode === "RECEIPT"
                      ? "bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal"
                      : ""
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5" /> 80mm Receipt
                </button>
                <button
                  onClick={() => setPrintMode("CUP_LABEL")}
                  className={`py-1.5 rounded-lg flex items-center justify-center gap-1 ${
                    printMode === "CUP_LABEL"
                      ? "bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal"
                      : ""
                  }`}
                >
                  <StickyNote className="w-3.5 h-3.5" /> Cup Label
                </button>
              </div>
            </div>

            <div className="p-5">
              <div
                id="thermal-print-root"
                className="mx-auto w-full max-w-[310px] rounded-xl bg-white text-black p-4 font-mono text-[11px] leading-snug shadow-inner border border-gray-300"
              >
                {printMode === "RECEIPT" ? (
                  <div className="space-y-2">
                    <div className="text-center border-b border-dashed border-gray-400 pb-2">
                      <div className="font-bold text-sm">
                        PAGER&apos;S COFFEE HOUSE
                      </div>
                      <div className="text-[10px]">
                        2F GV Square, Casa Milan, Lagro, QC
                      </div>
                      <div className="text-[10px]">
                        VAT REG TIN: 009-482-771-000
                      </div>
                    </div>

                    <div className="border-b border-dashed border-gray-400 pb-2 text-[10px]">
                      <div className="flex justify-between font-bold text-xs">
                        <span>#{lastOrder.orderCode}</span>
                        <span>{lastOrder.channel}</span>
                      </div>
                      <div>Guest: {lastOrder.customerName}</div>
                      {lastOrder.tableCode && (
                        <div>Table: {lastOrder.tableCode}</div>
                      )}
                    </div>

                    <div className="border-b border-dashed border-gray-400 pb-2 space-y-1">
                      {lastOrder.items.map((item) => (
                        <div key={item.id}>
                          <div className="flex justify-between font-bold">
                            <span>
                              {item.quantity}x {item.productName}
                            </span>
                            <span>{formatPhp(item.lineTotal)}</span>
                          </div>
                          <div className="text-[10px] pl-2">
                            {item.variantLabel}
                          </div>
                          {item.modifiers.map((m) => (
                            <div key={m.id} className="text-[10px] pl-2">
                              + {m.modifierName}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>

                    <div className="space-y-0.5 text-[10px]">
                      <div className="flex justify-between">
                        <span>VATable Sales:</span>
                        <span>{formatPhp(lastOrder.vatableSales)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>12% VAT:</span>
                        <span>{formatPhp(lastOrder.vatAmount)}</span>
                      </div>
                      <div className="flex justify-between font-bold text-xs pt-1">
                        <span>TOTAL:</span>
                        <span>{formatPhp(lastOrder.grandTotal)}</span>
                      </div>
                    </div>

                    {lastOrder.wifiVoucherCode && (
                      <div className="border border-black p-2 text-center mt-2">
                        <div className="font-bold text-[10px]">
                          FREE 2-HR STUDY WI-FI VOUCHER
                        </div>
                        <div className="font-bold text-sm tracking-wider">
                          {lastOrder.wifiVoucherCode}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {lastOrder.items.map((item, idx) => (
                      <div
                        key={item.id}
                        className="border-2 border-black p-2.5 rounded space-y-1"
                      >
                        <div className="flex justify-between font-bold text-xs border-b border-black pb-1">
                          <span>#{lastOrder.orderCode}</span>
                          <span>{lastOrder.channel}</span>
                          <span>
                            {idx + 1}/{lastOrder.items.length}
                          </span>
                        </div>
                        <div className="font-bold text-xs">
                          {item.variantLabel} {item.productName}
                        </div>
                        <div className="text-[10px] font-bold">
                          {item.modifiers
                            .map((m) => m.modifierName)
                            .join(" | ") || "Standard"}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
              <Link
                href={`/track/${lastOrder.orderCode}`}
                className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080C18] text-xs font-bold flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Tracker</span>
              </Link>
              <div className="flex gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-4 py-2.5 rounded-xl bg-[#2563EB] dark:bg-[#F5B800] text-white dark:text-charcoal text-xs font-bold flex items-center gap-1"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print</span>
                </button>
                <button
                  onClick={() => setLastOrder(null)}
                  className="px-4 py-2.5 rounded-xl bg-matcha text-white text-xs font-bold"
                >
                  Next Order
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
