"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Minus,
  X,
  Search,
  RotateCcw,
  SlidersHorizontal,
  Check,
  Tag,
  Flame,
  Zap,
  ArrowRight,
  History,
  Star,
  Wheat,
  Leaf,
  Milk,
  Snowflake,
  Utensils,
  Droplets,
  Ban,
  Coffee,
  KeyRound,
  Heart,
  Award,
  Lock,
} from "lucide-react";
import { formatPhp } from "@/lib/ph-tax";
import { getStoreOperatingStatus } from "@/lib/business-date";
import { useRealtimeSubscription } from "@/lib/realtime-client";
import { useCustomerCart } from "./CustomerCartProvider";
import { useCustomerAuth } from "./CustomerAuthProvider";
import type { RecentUsualItemDto } from "@/lib/customer-repo";
import type {
  SeedCategory,
  SeedModifier,
  SeedModifierGroup,
  SeedProduct,
} from "@/prisma/seed-data";

interface CustomerPortalProps {
  initialCatalog: {
    settings: {
      storeName: string;
      formerName: string;
      branchAddress: string;
      scheduleText: string;
      holidayBannerText: string;
      busyModeExtraMins: number;
      wifiMinSpendPhp: number;
    };
    operatingStatus: {
      isOpen: boolean;
      isLateNightRush: boolean;
      statusLabel: string;
      businessDate: string;
    };
    categories: SeedCategory[];
    products: SeedProduct[];
    modifierGroups: SeedModifierGroup[];
    promotions: Array<{
      id: string;
      name: string;
      code: string;
      description: string;
      discountValue: number;
    }>;
  };
}

type NutritionFilter =
  | "ALL"
  | "RECOMMENDED"
  | "HIGH_CAFFEINE"
  | "HIGH_CARBS"
  | "LIGHT_LOW_CAL"
  | "PLANT_MILK";

const NUTRITION_FILTERS: Array<{
  id: NutritionFilter;
  label: string;
  icon: "ALL" | "STAR" | "ZAP" | "WHEAT" | "LEAF" | "MILK";
}> = [
  { id: "ALL", label: "All", icon: "ALL" },
  { id: "RECOMMENDED", label: "Recommended", icon: "STAR" },
  { id: "HIGH_CAFFEINE", label: "High Caffeine", icon: "ZAP" },
  { id: "HIGH_CARBS", label: "High Carbs · Filling", icon: "WHEAT" },
  { id: "LIGHT_LOW_CAL", label: "Light / Low Cal", icon: "LEAF" },
  { id: "PLANT_MILK", label: "Alt-Milk Friendly", icon: "MILK" },
];

const SWEETNESS_LEVELS: Array<{
  val: string;
  pct: number;
}> = [
  { val: "100%", pct: 100 },
  { val: "75%", pct: 75 },
  { val: "50%", pct: 50 },
  { val: "0%", pct: 8 },
];

const ICE_LEVELS: Array<{
  val: string;
  icon: "SNOW" | "DROP" | "BAN";
}> = [
  { val: "Regular", icon: "SNOW" },
  { val: "Less Ice", icon: "DROP" },
  { val: "No Ice", icon: "BAN" },
];

interface ProductUxMeta {
  badge: string;
  badgeIcon: "STAR" | "FLAME" | "ZAP" | "LEAF" | "COFFEE" | "UTENSILS" | "SPARKLES";
  nutritionTag: string;
  kcalLabel: string;
  isRecommended: boolean;
  isHighCaffeine: boolean;
  isHighCarbs: boolean;
  isLightLowCal: boolean;
  isPlantMilkReady: boolean;
}

function getProductUxMeta(prod: SeedProduct): ProductUxMeta {
  const n = prod.name.toLowerCase();
  const isKitchen = prod.variants.every((v) => v.prepStation === "KITCHEN");
  const isPlantMilkReady = prod.modifierGroupIds.some((id) =>
    id.includes("milk")
  );

  if (n.includes("nachos") || n.includes("quesadilla") || n.includes("wrap")) {
    return {
      badge: "Popular",
      badgeIcon: "FLAME",
      nutritionTag: "High carbs",
      kcalLabel: "480 kcal",
      isRecommended: true,
      isHighCaffeine: false,
      isHighCarbs: true,
      isLightLowCal: false,
      isPlantMilkReady: false,
    };
  }
  if (
    n.includes("cake") ||
    n.includes("pain au") ||
    n.includes("croissant") ||
    n.includes("fudge")
  ) {
    return {
      badge: "Pastry",
      badgeIcon: "SPARKLES",
      nutritionTag: "High carbs",
      kcalLabel: "390 kcal",
      isRecommended: prod.isFeatured,
      isHighCaffeine: false,
      isHighCarbs: true,
      isLightLowCal: false,
      isPlantMilkReady: false,
    };
  }
  if (n.includes("salad")) {
    return {
      badge: "Light",
      badgeIcon: "LEAF",
      nutritionTag: "Low cal",
      kcalLabel: "210 kcal",
      isRecommended: false,
      isHighCaffeine: false,
      isHighCarbs: false,
      isLightLowCal: true,
      isPlantMilkReady: false,
    };
  }
  if (n.includes("americano") || n.includes("cold brew")) {
    return {
      badge: "High Caffeine",
      badgeIcon: "ZAP",
      nutritionTag: "High caffeine",
      kcalLabel:
        n.includes("creamy") || n.includes("caramel")
          ? "190 kcal"
          : "25 kcal",
      isRecommended: prod.isFeatured || n.includes("salted"),
      isHighCaffeine: true,
      isHighCarbs: false,
      isLightLowCal: !n.includes("creamy") && !n.includes("caramel"),
      isPlantMilkReady,
    };
  }
  if (n.includes("tea") || n.includes("butterfly") || n.includes("fizz")) {
    return {
      badge: "Caffeine-Free",
      badgeIcon: "LEAF",
      nutritionTag: "Caffeine-free",
      kcalLabel: "95 kcal",
      isRecommended: false,
      isHighCaffeine: false,
      isHighCarbs: false,
      isLightLowCal: true,
      isPlantMilkReady: false,
    };
  }
  if (n.includes("matcha")) {
    return {
      badge: "Popular",
      badgeIcon: "LEAF",
      nutritionTag: "Oat & soy milk option",
      kcalLabel: "220 kcal",
      isRecommended: true,
      isHighCaffeine: true,
      isHighCarbs: false,
      isLightLowCal: false,
      isPlantMilkReady: true,
    };
  }
  if (
    n.includes("pager") ||
    n.includes("spanish") ||
    n.includes("sea salt") ||
    n.includes("hazelnut")
  ) {
    return {
      badge: "Best Seller",
      badgeIcon: "STAR",
      nutritionTag: "High caffeine",
      kcalLabel: "260 kcal",
      isRecommended: true,
      isHighCaffeine: true,
      isHighCarbs: false,
      isLightLowCal: false,
      isPlantMilkReady: true,
    };
  }
  return {
    badge: "",
    badgeIcon: isKitchen ? "UTENSILS" : "COFFEE",
    nutritionTag: isKitchen
      ? "High carbs"
      : isPlantMilkReady
      ? "Oat & soy milk option"
      : "Espresso",
    kcalLabel: isKitchen ? "360 kcal" : "230 kcal",
    isRecommended: prod.isFeatured,
    isHighCaffeine: !isKitchen,
    isHighCarbs: isKitchen,
    isLightLowCal: false,
    isPlantMilkReady,
  };
}

function renderBadgeIcon(icon: ProductUxMeta["badgeIcon"]) {
  const cls = "w-3 h-3 shrink-0";
  switch (icon) {
    case "STAR":
      return <Star className={cls} />;
    case "FLAME":
      return <Flame className={cls} />;
    case "ZAP":
      return <Zap className={cls} />;
    case "LEAF":
      return <Leaf className={cls} />;
    case "UTENSILS":
      return <Utensils className={cls} />;
    case "COFFEE":
      return <Coffee className={cls} />;
    default:
      return <Award className={cls} />;
  }
}

function renderNutritionFilterIcon(
  icon: (typeof NUTRITION_FILTERS)[number]["icon"]
) {
  const cls = "w-3.5 h-3.5 shrink-0";
  switch (icon) {
    case "STAR":
      return <Star className={cls} />;
    case "ZAP":
      return <Zap className={cls} />;
    case "WHEAT":
      return <Wheat className={cls} />;
    case "LEAF":
      return <Leaf className={cls} />;
    case "MILK":
      return <Milk className={cls} />;
    default:
      return null;
  }
}

function renderTempIcon(temp: string) {
  const cls = "w-3 h-3";
  if (temp === "HOT") return <Flame className={`${cls} text-amber-400`} />;
  if (temp === "ICED" || temp === "BLENDED")
    return <Snowflake className={`${cls} text-sky-300`} />;
  return <Utensils className={`${cls} text-amber-300`} />;
}

export function CustomerMenuPortal({ initialCatalog }: CustomerPortalProps) {
  const [catalog, setCatalog] = useState(initialCatalog);
  const [activeCategory, setActiveCategory] = useState<string>("ALL");
  const [nutritionFilter, setNutritionFilter] =
    useState<NutritionFilter>("ALL");
  const [search, setSearch] = useState("");
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [isBannerPaused, setIsBannerPaused] = useState(false);
  const [appliedBannerCode, setAppliedBannerCode] = useState<string | null>(
    null
  );
  const [justAddedUpsellId, setJustAddedUpsellId] = useState<string | null>(
    null
  );

  // Keychain Feedback Perk State (per signed-in account)
  const [keychainClaimCode, setKeychainClaimCode] = useState<string | null>(
    null
  );

  const menuSectionRef = useRef<HTMLDivElement | null>(null);

  const { addItem, setCartDrawerOpen, promoCode, setPromoCode } =
    useCustomerCart();
  const { customer, orders, recentUsualItems } = useCustomerAuth();

  // Login Gate Modal when guest clicks "Add to Bag"
  const [loginPromptItemName, setLoginPromptItemName] = useState<string | null>(
    null
  );

  // Slide-Over Cup Customizer Drawer State
  const [customizingProduct, setCustomizingProduct] =
    useState<SeedProduct | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [selectedModIds, setSelectedModIds] = useState<string[]>([]);
  const [extraShots, setExtraShots] = useState(0);
  const [sweetness, setSweetness] = useState("100%");
  const [iceLevel, setIceLevel] = useState("Regular");
  const [customNotes, setCustomNotes] = useState("");
  const [customQty, setCustomQty] = useState(1);

  const [liveOpStatus, setLiveOpStatus] = useState(
    initialCatalog.operatingStatus
  );

  // Restore saved keychain claim code for the signed-in member
  useEffect(() => {
    if (!customer) {
      setKeychainClaimCode(null);
      return;
    }
    try {
      const saved = window.localStorage.getItem(
        `pagers_keychain_claim_${customer.id}`
      );
      setKeychainClaimCode(saved || null);
    } catch {
      // ignore storage errors
    }
  }, [customer]);

  // Sync live Asia/Manila clock & fresh BOM inventory stock on mount
  useEffect(() => {
    setLiveOpStatus(getStoreOperatingStatus(new Date()));
    const clockTimer = setInterval(() => {
      setLiveOpStatus(getStoreOperatingStatus(new Date()));
    }, 60000);

    fetch("/api/catalog")
      .then((r) => r.json())
      .then((data) => {
        if (data.products) {
          setCatalog((prev) => ({
            ...prev,
            products: data.products,
            modifierGroups: data.modifierGroups,
            settings: data.settings,
            promotions: data.promotions || prev.promotions,
            operatingStatus: data.operatingStatus || prev.operatingStatus,
          }));
          if (data.operatingStatus) setLiveOpStatus(data.operatingStatus);
        }
      })
      .catch(() => {});

    return () => clearInterval(clockTimer);
  }, []);

  // Refresh catalog automatically if staff marks items 86'd / Sold Out
  useRealtimeSubscription((payload) => {
    if (payload.type === "CATALOG_86_UPDATED") {
      fetch("/api/catalog")
        .then((r) => r.json())
        .then((data) => {
          if (data.products) {
            setCatalog((prev) => ({
              ...prev,
              products: data.products,
              modifierGroups: data.modifierGroups,
              settings: data.settings,
              promotions: data.promotions || prev.promotions,
              operatingStatus: data.operatingStatus || prev.operatingStatus,
            }));
          }
        })
        .catch(() => {});
    }
  });

  // Build Auto-Sliding Starbucks-Style Top Campaign Banner Slides
  const bannerSlides = useMemo(() => {
    const activePromos = catalog.promotions || [];
    const slides = activePromos.map((p, idx) => {
      const isPagersDay =
        p.code.toUpperCase().includes("PAGER") || idx === 0;
      const isNightStudy = p.code.toUpperCase().includes("NIGHT");
      return {
        id: p.id,
        eyebrow: customer
          ? `MEMBER VOUCHER · ${p.code}`
          : "PAGER'S SPECIAL OFFER",
        headline: isPagersDay ? "Happy Pager's Day!" : p.name,
        subheadline: p.description,
        badgeText:
          p.discountValue <= 15
            ? `${p.discountValue}% OFF`
            : `₱${p.discountValue} OFF`,
        ctaLabel: customer
          ? promoCode === p.code
            ? `${p.code} Applied — Browse Menu`
            : `Apply ${p.code} & Order Now`
          : "Browse the Menu",
        promoCode: p.code,
        drinkCaption: isPagersDay
          ? "Pager's Signature Latte & Kyoto Uji Matcha"
          : isNightStudy
          ? "Late-Night Espresso + Loaded Nachos Bundle"
          : "Sea Salt Foam Hazelnut & House Specialties",
        cupImage: isPagersDay
          ? "/images/menu/pagers-signature-latte.jpg"
          : isNightStudy
          ? "/images/menu/salted-caramel-cold-brew.jpg"
          : "/images/menu/sea-salt-hazelnut.jpg",
      };
    });

    if (slides.length === 0) {
      slides.push({
        id: "default-happy-pagers-day",
        eyebrow: "PAGER'S COFFEE HOUSE · 2F GV SQUARE, LAGRO",
        headline: "Happy Pager's Day!",
        subheadline:
          "Brewed fresh till 3:00 AM. Handcrafted double-shot espresso, ceremonial Kyoto Uji matcha, and our cozy 2-Hr Study Hub lounge in-store.",
        badgeText: "9AM–3AM",
        ctaLabel: "Discover the Flavors",
        promoCode: "",
        drinkCaption: "Pager's Signature Latte & Sea Salt Foam Hazelnut",
        cupImage: "/images/menu/pagers-signature-latte.jpg",
      });
    }

    return slides;
  }, [catalog.promotions, promoCode, customer]);

  // Smooth Auto-Slide Timer (No < > arrows; pauses on hover)
  useEffect(() => {
    if (bannerSlides.length <= 1 || isBannerPaused) return;
    const interval = setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % bannerSlides.length);
    }, 5500);
    return () => clearInterval(interval);
  }, [bannerSlides.length, isBannerPaused]);

  const currentBanner =
    bannerSlides[activeSlideIdx % bannerSlides.length] || bannerSlides[0];

  const handleBannerAction = () => {
    if (customer && currentBanner.promoCode) {
      setPromoCode(currentBanner.promoCode);
      setAppliedBannerCode(currentBanner.promoCode);
      setTimeout(() => setAppliedBannerCode(null), 2500);
    }
    menuSectionRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Recommended / Trending 3:4 Portrait Drops
  const recommendedDrops = useMemo(() => {
    const picks = catalog.products.filter(
      (p) => p.isFeatured || getProductUxMeta(p).isRecommended
    );
    return (picks.length >= 4 ? picks : catalog.products).slice(0, 6);
  }, [catalog.products]);

  // Study Bite Upsells inside Drink Customizer
  const studyBiteUpsells = useMemo(() => {
    return catalog.products
      .filter(
        (p) =>
          p.isAvailable &&
          p.variants.some((v) => v.isAvailable && v.prepStation === "KITCHEN")
      )
      .slice(0, 3);
  }, [catalog.products]);

  const filteredProducts = useMemo(() => {
    return catalog.products.filter((p) => {
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchText =
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q);
        if (!matchText) return false;
      }
      if (activeCategory !== "ALL" && p.categoryId !== activeCategory) {
        return false;
      }
      if (nutritionFilter !== "ALL") {
        const ux = getProductUxMeta(p);
        if (nutritionFilter === "RECOMMENDED" && !ux.isRecommended) return false;
        if (nutritionFilter === "HIGH_CAFFEINE" && !ux.isHighCaffeine)
          return false;
        if (nutritionFilter === "HIGH_CARBS" && !ux.isHighCarbs) return false;
        if (nutritionFilter === "LIGHT_LOW_CAL" && !ux.isLightLowCal)
          return false;
        if (nutritionFilter === "PLANT_MILK" && !ux.isPlantMilkReady)
          return false;
      }
      return true;
    });
  }, [catalog.products, activeCategory, nutritionFilter, search]);

  const isDrinkProduct = (prod: SeedProduct | null) => {
    if (!prod) return false;
    return prod.variants.some((v) => v.prepStation === "BARISTA");
  };

  const handlePairUpsell = (prod: SeedProduct, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!customer) {
      setLoginPromptItemName(prod.name);
      return;
    }
    const firstVar =
      prod.variants.find((v) => v.isAvailable) || prod.variants[0];
    if (!firstVar || !firstVar.isAvailable) return;
    addItem({
      product: prod,
      variant: firstVar,
      modifiers: [],
      quantity: 1,
      notes: "",
    });
    setJustAddedUpsellId(prod.id);
    setTimeout(() => setJustAddedUpsellId(null), 1400);
  };

  const openCustomizer = (prod: SeedProduct) => {
    const firstVar =
      prod.variants.find((v) => v.isAvailable) || prod.variants[0];
    if (!firstVar) return;
    const defaults: string[] = [];
    for (const mgId of prod.modifierGroupIds) {
      const mg = catalog.modifierGroups.find((g) => g.id === mgId);
      const def = mg?.modifiers.find((m) => m.isDefault && m.isAvailable);
      if (def) defaults.push(def.id);
    }
    setCustomizingProduct(prod);
    setSelectedVariantId(firstVar.id);
    setSelectedModIds(defaults);
    setExtraShots(0);
    setSweetness("100%");
    setIceLevel("Regular");
    setCustomNotes("");
    setCustomQty(1);
  };

  const extraShotModifier = useMemo(() => {
    if (!customizingProduct) return null;
    for (const mgId of customizingProduct.modifierGroupIds) {
      const mg = catalog.modifierGroups.find((g) => g.id === mgId);
      const found = mg?.modifiers.find(
        (m) =>
          m.id === "mod-add-shot" ||
          m.name.toLowerCase().includes("espresso shot")
      );
      if (found) return found;
    }
    return null;
  }, [customizingProduct, catalog.modifierGroups]);

  const toggleMod = (mg: SeedModifierGroup, mod: SeedModifier) => {
    if (!mod.isAvailable) return;
    if (mg.maxSelect === 1) {
      const groupIds = mg.modifiers.map((m) => m.id);
      setSelectedModIds((prev) => [
        ...prev.filter((id) => !groupIds.includes(id)),
        mod.id,
      ]);
    } else {
      setSelectedModIds((prev) =>
        prev.includes(mod.id)
          ? prev.filter((id) => id !== mod.id)
          : [...prev, mod.id]
      );
    }
  };

  const customizerLineTotal = useMemo(() => {
    if (!customizingProduct) return 0;
    const v = customizingProduct.variants.find(
      (item) => item.id === selectedVariantId
    );
    if (!v) return 0;
    const modSum = catalog.modifierGroups
      .flatMap((g) => g.modifiers)
      .filter((m) => selectedModIds.includes(m.id))
      .reduce((sum, m) => sum + m.priceDelta, 0);
    const shotSum =
      extraShotModifier && extraShots > 0
        ? extraShotModifier.priceDelta * extraShots
        : 0;
    return (v.price + modSum + shotSum) * customQty;
  }, [
    customizingProduct,
    selectedVariantId,
    selectedModIds,
    extraShotModifier,
    extraShots,
    customQty,
    catalog.modifierGroups,
  ]);

  const addToWebCart = () => {
    if (!customizingProduct) return;
    if (!customer) {
      setLoginPromptItemName(customizingProduct.name);
      return;
    }
    const variant = customizingProduct.variants.find(
      (v) => v.id === selectedVariantId
    );
    if (!variant || !variant.isAvailable) return;
    const mods = catalog.modifierGroups
      .flatMap((g) => g.modifiers)
      .filter((m) => selectedModIds.includes(m.id));
    if (extraShotModifier && extraShotModifier.isAvailable && extraShots > 0) {
      for (let i = 0; i < extraShots; i += 1) {
        mods.push(extraShotModifier);
      }
    }

    const noteParts: string[] = [];
    if (isDrinkProduct(customizingProduct)) {
      if (sweetness !== "100%") noteParts.push(`${sweetness} Sweet`);
      if (variant.temp !== "HOT" && iceLevel !== "Regular") {
        noteParts.push(iceLevel);
      }
    }
    if (customNotes.trim()) noteParts.push(customNotes.trim());

    addItem({
      product: customizingProduct,
      variant,
      modifiers: mods,
      quantity: customQty,
      notes: noteParts.join(" · "),
    });
    setCustomizingProduct(null);
    setCartDrawerOpen(true);
  };

  const handleReorderUsual = (usual: RecentUsualItemDto) => {
    const prod = catalog.products.find((p) => p.id === usual.productId);
    const variant = prod?.variants.find((v) => v.id === usual.variantId);
    if (!prod || !variant || !variant.isAvailable || !prod.isAvailable) return;

    const allMods = catalog.modifierGroups.flatMap((mg) => mg.modifiers);
    const resolvedMods = usual.modifierIds
      .map((mid) => allMods.find((m) => m.id === mid))
      .filter((m): m is SeedModifier => Boolean(m && m.isAvailable));

    addItem({
      product: prod,
      variant,
      modifiers: resolvedMods,
      quantity: 1,
      notes: usual.notes,
    });
    setCartDrawerOpen(true);
  };

  const activeVariantObj = customizingProduct?.variants.find(
    (v) => v.id === selectedVariantId
  );

  const selectedModNames = useMemo(() => {
    const all = catalog.modifierGroups.flatMap((g) => g.modifiers);
    return selectedModIds
      .map((id) => all.find((m) => m.id === id)?.name)
      .filter(Boolean);
  }, [catalog.modifierGroups, selectedModIds]);

  const customizingSizesAndTemps = useMemo(() => {
    if (!customizingProduct)
      return { temps: [] as string[], sizes: [] as string[] };
    const temps = Array.from(
      new Set(customizingProduct.variants.map((v) => v.temp))
    );
    const sizes = Array.from(
      new Set(customizingProduct.variants.map((v) => v.size))
    );
    return { temps, sizes };
  }, [customizingProduct]);

  const selectByTempOrSize = (targetTemp: string, targetSize: string) => {
    if (!customizingProduct) return;
    const exact = customizingProduct.variants.find(
      (v) => v.temp === targetTemp && v.size === targetSize && v.isAvailable
    );
    if (exact) {
      setSelectedVariantId(exact.id);
      return;
    }
    const fallbackByProp = customizingProduct.variants.find(
      (v) =>
        (v.temp === targetTemp || v.size === targetSize) && v.isAvailable
    );
    if (fallbackByProp) setSelectedVariantId(fallbackByProp.id);
  };

  return (
    <>
    <div className="space-y-10 pb-12">
      {/* ====================================================================
          1. BIGGER, AUTO-SLIDING STARBUCKS-STYLE TOP PROMO BANNER (NO < >)
          ==================================================================== */}
      <section
        onMouseEnter={() => setIsBannerPaused(true)}
        onMouseLeave={() => setIsBannerPaused(false)}
        className="relative w-full overflow-hidden bg-gradient-to-r from-[#0D2159] via-[#1D4ED8] to-[#0B1536] text-white border-b border-blue-400/20"
      >
        <img
          src="/images/hero-pagers-cafe.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity pointer-events-none"
        />
        <svg
          className="absolute right-0 top-0 h-full w-2/3 opacity-25 pointer-events-none"
          viewBox="0 0 800 420"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M150 370C320 340 380 120 550 110C720 100 740 250 850 220"
            stroke="#F5B800"
            strokeWidth="30"
            strokeLinecap="round"
          />
          <path
            d="M180 400C350 370 410 150 580 140C750 130 770 280 880 250"
            stroke="#3B82F6"
            strokeWidth="12"
            strokeLinecap="round"
          />
        </svg>

        <div className="relative z-10 max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 h-[520px] sm:h-[460px] grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 items-center">
          {/* Left / Center Campaign Copy & Outlined Pill CTA (Fixed heights so slides never shift layout) */}
          <div className="md:col-span-7 flex flex-col items-center text-center space-y-3.5">
            <div className="inline-flex flex-wrap items-center justify-center gap-2">
              <span className="px-3.5 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 font-mono text-[11px] font-bold tracking-wider uppercase text-[#F5B800]">
                {currentBanner.eyebrow}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-mono text-[11px] font-bold border ${
                  liveOpStatus.isOpen
                    ? "bg-emerald-500/20 border-emerald-400/35 text-emerald-300"
                    : "bg-amber-500/20 border-amber-400/35 text-amber-200"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    liveOpStatus.isOpen
                      ? "bg-emerald-400 animate-pulse"
                      : "bg-amber-400"
                  }`}
                />
                <span>{liveOpStatus.statusLabel}</span>
              </span>
            </div>

            <div className="h-[84px] sm:h-[124px] flex items-center justify-center">
              <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl text-white tracking-wide leading-[1.06] drop-shadow-md line-clamp-2">
                {currentBanner.headline}
              </h1>
            </div>

            <p className="text-xs sm:text-base text-blue-100 max-w-lg leading-relaxed h-[38px] sm:h-[48px] line-clamp-2">
              {currentBanner.subheadline}
            </p>

            <div className="pt-1.5">
              <button
                type="button"
                onClick={handleBannerAction}
                className="px-8 py-3 rounded-full border-2 border-white bg-white/10 hover:bg-[#F5B800] hover:border-[#F5B800] hover:text-[#0B1020] text-white font-extrabold text-xs sm:text-sm tracking-wide transition shadow-xl backdrop-blur-xs inline-flex items-center gap-2"
              >
                {appliedBannerCode ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Code {appliedBannerCode} Applied!</span>
                  </>
                ) : (
                  <span>{currentBanner.ctaLabel}</span>
                )}
              </button>
            </div>
          </div>

          {/* Right: Fixed-Size Hero Cup Showcase (Zero resize on slide change) */}
          <div className="md:col-span-5 flex items-center justify-center">
            <div className="relative flex items-center gap-4 sm:gap-5">
              <div className="hidden sm:flex flex-col items-center p-3 rounded-2xl bg-white text-[#0F172A] shadow-2xl border-2 border-[#F5B800] -rotate-6 shrink-0 w-[108px]">
                <img
                  src="/images/pagers-logo.jpg"
                  alt="Pager's Coffee Mascot"
                  className="w-20 h-20 rounded-xl object-cover shrink-0"
                />
                <span className="font-display text-[11px] text-[#2563EB] uppercase mt-1">
                  PAGER&apos;S
                </span>
                <span className="font-display text-[11px] text-[#F5B800] uppercase -mt-1">
                  COFFEE
                </span>
              </div>

              <div className="relative w-48 h-56 sm:w-64 sm:h-72 rounded-3xl overflow-hidden border-2 border-white/35 shadow-[0_24px_60px_rgba(0,0,0,0.55)] bg-[#080C18] shrink-0">
                <img
                  src={currentBanner.cupImage}
                  alt={currentBanner.drinkCaption}
                  className="w-full h-full object-cover object-center"
                />
              </div>

              <div className="flex flex-col justify-between h-56 sm:h-72 py-2 w-20 sm:w-36 shrink-0">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#F5B800] text-[#0B1020] border-2 border-white shadow-xl flex flex-col items-center justify-center rotate-12 shrink-0">
                  <span className="font-display text-xs sm:text-sm leading-none text-center px-1">
                    {currentBanner.badgeText}
                  </span>
                </div>

                <div className="hidden sm:block w-36 text-left">
                  <p className="text-xs font-bold text-white leading-snug drop-shadow-xs line-clamp-2 h-8">
                    {currentBanner.drinkCaption}
                  </p>
                  <p className="text-[10px] font-mono text-[#F5B800] mt-0.5 truncate">
                    2F GV Square · Lagro
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Minimal Auto-Slide Indicator Dots */}
        {bannerSlides.length > 1 && (
          <div className="relative z-10 pb-4 flex items-center justify-center gap-2">
            {bannerSlides.map((slide, idx) => {
              const active = idx === activeSlideIdx % bannerSlides.length;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveSlideIdx(idx)}
                  aria-label={`View banner ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    active
                      ? "w-8 bg-[#F5B800]"
                      : "w-2 bg-white/35 hover:bg-white/60"
                  }`}
                />
              );
            })}
          </div>
        )}
      </section>

      {/* ====================================================================
          2. BELOW-BANNER DISCOVERY: RECOMMENDED & MENU
          ==================================================================== */}
      <div className="max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-12 space-y-10">
        {/* A. RECOMMENDED FOR TONIGHT (3:4 Editorial Portrait Shelf) */}
        {!search.trim() &&
          activeCategory === "ALL" &&
          nutritionFilter === "ALL" && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Flame className="w-5 h-5 text-[#F5B800]" />
                  <div>
                    <h2 className="font-sans font-extrabold text-lg sm:text-xl text-[#0F172A] dark:text-[#F4F6FA] leading-none">
                      Recommended for Tonight
                    </h2>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                      Most-ordered drinks &amp; filling savories at 2F GV Square
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  <span>SWIPE</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2">
                {recommendedDrops.map((prod, idx) => {
                  const prices = prod.variants.map((v) => v.price);
                  const minPrice = Math.min(...prices);
                  const isSoldOut =
                    !prod.isAvailable ||
                    prod.variants.every((v) => !v.isAvailable);
                  const ux = getProductUxMeta(prod);

                  return (
                    <div
                      key={prod.id}
                      onClick={() => {
                        if (!isSoldOut) openCustomizer(prod);
                      }}
                      className={`snap-start shrink-0 w-60 sm:w-64 aspect-[3/4] relative rounded-3xl overflow-hidden border border-slate-200 dark:border-blue-400/20 bg-[#080C18] flex flex-col justify-between p-4 group transition-all ${
                        isSoldOut
                          ? "opacity-55 cursor-not-allowed"
                          : "cursor-pointer hover:-translate-y-1 hover:border-[#F5B800] shadow-lg"
                      }`}
                    >
                      {prod.imageUrl && (
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          loading="lazy"
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#060A14] via-[#0B1020]/55 to-black/15" />

                      <div className="relative z-10 flex items-center justify-between gap-2">
                        {ux.badge ? (
                          <span className="px-2.5 py-1 rounded-full bg-[#080C18]/85 backdrop-blur-md border border-white/15 font-mono text-[10px] font-extrabold text-[#F5B800] inline-flex items-center gap-1">
                            {renderBadgeIcon(ux.badgeIcon)}
                            <span>{ux.badge}</span>
                          </span>
                        ) : (
                          <span />
                        )}
                        <span className="w-7 h-7 rounded-full bg-[#2563EB] text-white font-mono text-[11px] font-extrabold flex items-center justify-center shadow-md">
                          #{idx + 1}
                        </span>
                      </div>

                      <div className="relative z-10 space-y-1.5 pt-6">
                        <h3 className="font-sans font-extrabold text-base text-white leading-tight">
                          {prod.name}
                        </h3>
                        <p className="text-[11px] text-slate-300">
                          {ux.nutritionTag} · {ux.kcalLabel}
                        </p>
                        <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-2">
                          <span className="font-mono font-extrabold text-base text-[#F5B800] tabular-nums">
                            {formatPhp(minPrice)}
                          </span>
                          <button
                            type="button"
                            disabled={isSoldOut}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!isSoldOut) openCustomizer(prod);
                            }}
                            className="px-3.5 py-1.5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-xs inline-flex items-center gap-1"
                          >
                            {!isSoldOut && <Plus className="w-3.5 h-3.5" />}
                            <span>{isSoldOut ? "Sold Out" : "Add"}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

        {/* C. REDESIGNED 2-ROW SEARCH & CATEGORY COMMAND BAR (Zero Squished Pills!) */}
        <div
          ref={menuSectionRef}
          className="sticky top-20 z-30 rounded-3xl bg-white/95 dark:bg-[#131B2E]/95 backdrop-blur-xl border border-slate-200 dark:border-blue-400/20 p-4 shadow-lg space-y-3.5"
        >
          {/* Row 1: Dedicated Prominent Search Bar + Dietary/Nutrition Filters */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 lg:max-w-md">
              <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#2563EB] dark:text-[#F5B800]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search espresso, Uji matcha, nachos, wraps..."
                className="w-full pl-11 pr-20 py-2.5 rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18] border border-slate-200 dark:border-blue-400/20 text-xs sm:text-sm text-[#0F172A] dark:text-[#F4F6FA] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-[#131B2E] text-[#94A3B8]"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 font-mono text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  {filteredProducts.length}
                </span>
              </div>
            </div>

            {/* Crisp Lucide-Icon Dietary & Nutrition Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {NUTRITION_FILTERS.map((nf) => {
                const active = nutritionFilter === nf.id;
                return (
                  <button
                    key={nf.id}
                    type="button"
                    onClick={() => setNutritionFilter(nf.id)}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap border inline-flex items-center gap-1.5 transition ${
                      active
                        ? "bg-[#F5B800] text-[#0B1020] border-[#F5B800] shadow-xs"
                        : "bg-[#EEF2F9]/70 dark:bg-[#080C18] border-slate-200 dark:border-blue-400/15 text-[#64748B] dark:text-[#94A3B8] hover:border-[#F5B800] hover:text-[#0F172A] dark:hover:text-white"
                    }`}
                  >
                    {renderNutritionFilterIcon(nf.icon)}
                    <span>{nf.label}</span>
                  </button>
                );
              })}

              {promoCode && (
                <span className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 font-mono text-[11px] font-bold text-[#10B981] inline-flex items-center gap-1 shrink-0">
                  <Tag className="w-3 h-3" />
                  <span>{promoCode}</span>
                </span>
              )}
            </div>
          </div>

          {/* Row 2: Dedicated Full-Width Category Strip (Zero Overlap with Search!) */}
          <div className="pt-2.5 border-t border-slate-200/80 dark:border-blue-400/10 flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveCategory("ALL")}
              className={`px-4 py-2 rounded-full text-xs font-extrabold whitespace-nowrap transition border ${
                activeCategory === "ALL"
                  ? "bg-[#2563EB] text-white border-[#2563EB] shadow-sm"
                  : "bg-[#EEF2F9]/70 dark:bg-[#080C18] border-slate-200 dark:border-blue-400/15 text-[#64748B] dark:text-[#94A3B8] hover:border-[#2563EB] hover:text-[#0F172A] dark:hover:text-white"
              }`}
            >
              All Menu ({catalog.products.length})
            </button>
            {catalog.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-4 py-2 rounded-full text-xs font-extrabold whitespace-nowrap transition border ${
                  activeCategory === cat.id
                    ? "bg-[#2563EB] text-white border-[#2563EB] shadow-sm"
                    : "bg-[#EEF2F9]/70 dark:bg-[#080C18] border-slate-200 dark:border-blue-400/15 text-[#64748B] dark:text-[#94A3B8] hover:border-[#2563EB] hover:text-[#0F172A] dark:hover:text-white"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* D. FULL INTERACTIVE MENU GRID (Zero 1-Tap, Crisp Icons, Nutrition/Carbs Badges) */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-12 text-center space-y-3">
            <Coffee className="w-8 h-8 mx-auto text-[#F5B800]" />
            <div className="font-sans font-extrabold text-lg">
              No items match that filter
            </div>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setActiveCategory("ALL");
                setNutritionFilter("ALL");
              }}
              className="px-5 py-2.5 rounded-full bg-[#F5B800] text-[#0B1020] text-xs font-extrabold"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6">
            {filteredProducts.map((prod) => {
              const prices = prod.variants.map((v) => v.price);
              const minPrice = Math.min(...prices);
              const isSoldOut =
                !prod.isAvailable || prod.variants.every((v) => !v.isAvailable);
              const ux = getProductUxMeta(prod);
              const uniqueTemps = Array.from(
                new Set(prod.variants.map((v) => v.temp))
              );

              return (
                <div
                  key={prod.id}
                  onClick={() => {
                    if (!isSoldOut) openCustomizer(prod);
                  }}
                  className={`group rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/15 p-3.5 flex flex-col justify-between transition-all duration-200 ${
                    isSoldOut
                      ? "opacity-60 cursor-not-allowed"
                      : "cursor-pointer hover:-translate-y-1 hover:border-[#2563EB] dark:hover:border-[#F5B800]/60 shadow-xs hover:shadow-2xl"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#EEF2F9] dark:bg-[#080C18]">
                      {prod.imageUrl ? (
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Coffee className="w-7 h-7 text-[#94A3B8]/40" />
                        </div>
                      )}

                      {/* Minimal Top-Left Tag (Popular / Best Seller only) */}
                      {ux.isRecommended && ux.badge && (
                        <div className="absolute top-2.5 left-2.5 pointer-events-none">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#080C18]/80 backdrop-blur-sm text-[11px] font-semibold text-white">
                            {ux.badge}
                          </span>
                        </div>
                      )}

                      {isSoldOut && (
                        <div className="absolute inset-0 bg-[#080C18]/80 backdrop-blur-[2px] flex items-center justify-center">
                          <span className="px-3.5 py-1.5 rounded-full bg-[#F43F5E] text-white font-mono text-xs font-extrabold uppercase tracking-wider">
                            Sold Out
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1 px-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-sans font-bold text-sm sm:text-base text-[#0F172A] dark:text-[#F4F6FA] leading-snug group-hover:text-[#2563EB] dark:group-hover:text-[#F5B800] transition-colors">
                          {prod.name}
                        </h3>
                        <div className="flex items-center gap-1 pt-0.5 shrink-0 opacity-80">
                          {uniqueTemps.map((t) => (
                            <span key={t} title={t}>
                              {renderTempIcon(t)}
                            </span>
                          ))}
                        </div>
                      </div>

                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8] line-clamp-2 leading-relaxed">
                        {prod.description}
                      </p>

                      <p className="pt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {ux.nutritionTag} · {ux.kcalLabel}
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 px-1 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">
                        {prod.variants.length > 1 ? "FROM" : "PRICE"}
                      </div>
                      <span className="font-mono font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA] tabular-nums">
                        {formatPhp(minPrice)}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isSoldOut}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isSoldOut) openCustomizer(prod);
                      }}
                      aria-label={
                        isSoldOut
                          ? `${prod.name} Sold Out`
                          : `Customize ${prod.name}`
                      }
                      className={`h-9 px-4 rounded-full flex items-center gap-1 font-extrabold text-xs transition ${
                        isSoldOut
                          ? "bg-slate-200 dark:bg-[#080C18] text-slate-400 cursor-not-allowed"
                          : "bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] shadow-xs"
                      }`}
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* E. MEMBER FEEDBACK SURVEY CALLOUT (Light & Dark Mode Adaptive) */}
        <section className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-blue-400/20 p-6 sm:p-8 text-[#0F172A] dark:text-white shadow-sm dark:shadow-xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 dark:bg-[#F5B800]/15 border border-amber-200 dark:border-[#F5B800]/35 text-xs font-bold text-amber-700 dark:text-[#F5B800]">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Limited Edition Clicker Keychain Survey</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl tracking-wide text-[#0F172A] dark:text-white leading-tight">
                Tell us what you LOVE about PAGER&apos;S!
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8] max-w-xl leading-relaxed">
                Rate our drinks, food, and store vibe in our quick member
                survey to unlock a claim pass for our custom 3D-printed smiling
                blue &amp; yellow Pager clicker keychain at the 2F GV Square
                counter.
              </p>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                {customer ? (
                  <Link
                    href="/rewards#feedback"
                    className="px-6 py-3 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-xs inline-flex items-center gap-2 shadow-sm transition"
                  >
                    <Star className="w-4 h-4" />
                    <span>
                      {keychainClaimCode
                        ? `View Your Keychain Pass (${keychainClaimCode})`
                        : "Take Quick Rating Survey"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                ) : (
                  <Link
                    href="/signup?next=/rewards#feedback"
                    className="px-6 py-3 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-extrabold text-xs inline-flex items-center gap-2 shadow-sm transition"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Join Now to Rate &amp; Claim Keychain</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 flex items-center justify-center lg:justify-end">
              <div className="p-4 rounded-3xl bg-[#F8FAFC] dark:bg-white/95 text-[#0F172A] border border-slate-200 dark:border-2 dark:border-[#F5B800] shadow-xs dark:shadow-2xl flex items-center gap-4 max-w-xs">
                <img
                  src="/images/pagers-logo.jpg"
                  alt="Limited Edition Pager's Coffee Clicker Keychain"
                  className="w-20 h-20 rounded-2xl object-cover shrink-0 border border-slate-200"
                />
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#2563EB]/10 text-[#2563EB] text-[10px] font-extrabold">
                    <Heart className="w-3 h-3" />
                    <span>Member Survey</span>
                  </span>
                  <div className="font-sans font-extrabold text-sm leading-tight">
                    Pager&apos;s Mascot Clicker Keychain
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Limited Edition · Claim in-store at 2F GV Square
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>

      {/* ====================================================================
          3. CLEAN SLIDE-OVER DRINK & FOOD CUSTOMIZER (ZERO GAP BUG)
          ==================================================================== */}
      {customizingProduct && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Customize ${customizingProduct.name}`}
        >
          <div
            className="flex-1"
            onClick={() => setCustomizingProduct(null)}
            aria-hidden="true"
          />
          <aside className="w-full max-w-md h-full bg-white dark:bg-[#0E1526] border-l border-slate-200 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden">
            {/* Compact Editorial Photo Header */}
            <div className="relative h-48 w-full shrink-0 bg-[#080C18] overflow-hidden">
              {customizingProduct.imageUrl && (
                <img
                  src={customizingProduct.imageUrl}
                  alt={customizingProduct.name}
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

              <button
                type="button"
                onClick={() => setCustomizingProduct(null)}
                className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 text-white backdrop-blur-sm flex items-center justify-center transition"
                aria-label="Close customizer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="absolute bottom-4 inset-x-5 space-y-1">
                <h3 className="font-sans font-bold text-xl text-white leading-tight">
                  {customizingProduct.name}
                </h3>
                <p className="text-xs text-slate-200/90 line-clamp-1">
                  {customizingProduct.description}
                </p>
                <p className="text-[11px] text-slate-300/80">
                  {getProductUxMeta(customizingProduct).nutritionTag} ·{" "}
                  {getProductUxMeta(customizingProduct).kcalLabel}
                </p>
              </div>
            </div>

            {/* Scrollable Options Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 divide-y divide-slate-200/80 dark:divide-white/10 text-sm">
              {/* Temperature & Size */}
              {customizingProduct.variants.length > 1 && (
                <div className="pb-5 space-y-4">
                  {customizingSizesAndTemps.temps.length > 1 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F4F6FA]">
                          Temperature
                        </span>
                        <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          Required
                        </span>
                      </div>
                      <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-[#080C18] gap-1">
                        {customizingSizesAndTemps.temps.map((t) => {
                          const label =
                            t === "HOT"
                              ? "Hot"
                              : t === "ICED"
                              ? "Iced"
                              : t === "BLENDED"
                              ? "Blended"
                              : "Regular";
                          const active = activeVariantObj?.temp === t;
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() =>
                                selectByTempOrSize(
                                  t,
                                  activeVariantObj?.size || "M"
                                )
                              }
                              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                                active
                                  ? "bg-white dark:bg-[#1B2642] text-[#0F172A] dark:text-white shadow-xs"
                                  : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
                              }`}
                            >
                              {renderTempIcon(t)}
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F4F6FA]">
                        Size
                      </span>
                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        Required
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(customizingSizesAndTemps.temps.length > 1 &&
                      activeVariantObj
                        ? customizingProduct.variants.filter(
                            (v) => v.temp === activeVariantObj.temp
                          )
                        : customizingProduct.variants
                      ).map((v) => {
                        const sizeName =
                          v.size === "S"
                            ? "Small"
                            : v.size === "M"
                            ? "Medium"
                            : v.size === "L"
                            ? "Large"
                            : "Regular";
                        const ozLabel =
                          v.size === "M"
                            ? "12 oz"
                            : v.size === "L"
                            ? "16 oz"
                            : v.label;
                        const active = selectedVariantId === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            disabled={!v.isAvailable}
                            onClick={() => setSelectedVariantId(v.id)}
                            className={`p-3 rounded-xl border text-left transition ${
                              !v.isAvailable
                                ? "opacity-40 cursor-not-allowed bg-slate-50 dark:bg-[#080C18] border-slate-200 dark:border-white/5"
                                : active
                                ? "border-[#2563EB] dark:border-[#F5B800] bg-[#2563EB]/5 dark:bg-[#F5B800]/10"
                                : "border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-[#0F172A] dark:text-white">
                                {sizeName}
                              </span>
                              <span className="font-mono text-xs font-semibold text-[#0F172A] dark:text-[#F5B800] tabular-nums">
                                {formatPhp(v.price)}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                              {v.isAvailable ? ozLabel : "Sold Out"}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Extra Espresso Shots Stepper (0, +1, +2, +3 Shots — ZUS / Starbucks style) */}
              {isDrinkProduct(customizingProduct) && extraShotModifier && (
                <div className="py-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F4F6FA]">
                      Extra Espresso Shots
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                      {extraShotModifier.isAvailable
                        ? `Standard shot included · +₱${extraShotModifier.priceDelta} per extra shot`
                        : "Currently unavailable"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={!extraShotModifier.isAvailable || extraShots <= 0}
                      onClick={() => setExtraShots((s) => Math.max(0, s - 1))}
                      className="w-8 h-8 rounded-full border border-slate-200 dark:border-white/15 flex items-center justify-center text-[#0F172A] dark:text-white disabled:opacity-30 hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
                      aria-label="Remove extra espresso shot"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono text-xs font-bold w-8 text-center tabular-nums text-[#0F172A] dark:text-white">
                      {extraShots === 0 ? "0" : `+${extraShots}`}
                    </span>
                    <button
                      type="button"
                      disabled={!extraShotModifier.isAvailable || extraShots >= 3}
                      onClick={() => setExtraShots((s) => Math.min(3, s + 1))}
                      className="w-8 h-8 rounded-full border border-slate-200 dark:border-white/15 flex items-center justify-center text-[#0F172A] dark:text-white disabled:opacity-30 hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
                      aria-label="Add extra espresso shot"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Ice & Sweetness (Clean Segmented Controls) */}
              {isDrinkProduct(customizingProduct) && (
                <div className="py-4 space-y-4">
                  {activeVariantObj?.temp !== "HOT" && (
                    <div className="space-y-2">
                      <span className="block text-xs font-semibold text-[#0F172A] dark:text-[#F4F6FA]">
                        Ice Level
                      </span>
                      <div className="grid grid-cols-3 p-1 rounded-xl bg-slate-100 dark:bg-[#080C18] gap-1">
                        {ICE_LEVELS.map((ice) => {
                          const active = iceLevel === ice.val;
                          return (
                            <button
                              key={ice.val}
                              type="button"
                              onClick={() => setIceLevel(ice.val)}
                              className={`py-2 px-2 rounded-lg text-xs font-semibold transition ${
                                active
                                  ? "bg-white dark:bg-[#1B2642] text-[#0F172A] dark:text-white shadow-xs"
                                  : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
                              }`}
                            >
                              {ice.val}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F4F6FA]">
                        Sweetness
                      </span>
                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {sweetness === "100%"
                          ? "Regular"
                          : sweetness === "75%"
                          ? "Less sweet"
                          : sweetness === "50%"
                          ? "Half sweet"
                          : "No sugar"}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 p-1 rounded-xl bg-slate-100 dark:bg-[#080C18] gap-1">
                      {SWEETNESS_LEVELS.map((lvl) => {
                        const active = sweetness === lvl.val;
                        return (
                          <button
                            key={lvl.val}
                            type="button"
                            onClick={() => setSweetness(lvl.val)}
                            className={`py-2 rounded-lg font-mono text-xs font-semibold transition ${
                              active
                                ? "bg-white dark:bg-[#1B2642] text-[#0F172A] dark:text-white shadow-xs"
                                : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
                            }`}
                          >
                            {lvl.val}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Modifier Groups (Milk, Syrups, Toppings — excluding Extra Espresso Shot which has its own stepper) */}
              {customizingProduct.modifierGroupIds.map((mgId) => {
                const mg = catalog.modifierGroups.find((g) => g.id === mgId);
                if (!mg) return null;
                const visibleMods = mg.modifiers.filter(
                  (m) => !extraShotModifier || m.id !== extraShotModifier.id
                );
                if (visibleMods.length === 0) return null;
                const isSingleSelect = mg.maxSelect === 1;

                return (
                  <div key={mg.id} className="py-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F4F6FA]">
                        {mg.name}
                      </span>
                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {mg.isRequired ? "Required" : "Optional"}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {visibleMods.map((m) => {
                        const active = selectedModIds.includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            disabled={!m.isAvailable}
                            onClick={() => toggleMod(mg, m)}
                            className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between transition ${
                              !m.isAvailable
                                ? "opacity-40 cursor-not-allowed"
                                : active
                                ? "bg-slate-100/90 dark:bg-white/[0.06]"
                                : "hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                            }`}
                          >
                            <span className="flex items-center gap-2.5 text-xs text-[#0F172A] dark:text-[#F4F6FA]">
                              <span
                                className={`w-4 h-4 flex items-center justify-center border transition ${
                                  isSingleSelect ? "rounded-full" : "rounded"
                                } ${
                                  active
                                    ? "bg-[#2563EB] dark:bg-[#F5B800] border-[#2563EB] dark:border-[#F5B800] text-white dark:text-[#0B1020]"
                                    : "border-slate-300 dark:border-white/25"
                                }`}
                              >
                                {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                              </span>
                              <span className={active ? "font-semibold" : "font-medium"}>
                                {m.name} {!m.isAvailable && "(Out)"}
                              </span>
                            </span>
                            <span className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                              {m.priceDelta > 0 ? `+₱${m.priceDelta}` : "Included"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Pair With a Bite */}
              {isDrinkProduct(customizingProduct) &&
                studyBiteUpsells.length > 0 && (
                  <div className="py-4 space-y-2.5">
                    <span className="block text-xs font-semibold text-[#0F172A] dark:text-[#F4F6FA]">
                      Pair with a bite
                    </span>
                    <div className="space-y-2">
                      {studyBiteUpsells.map((bite) => {
                        const bitePrice = bite.variants[0]?.price ?? 140;
                        return (
                          <div
                            key={bite.id}
                            className="flex items-center justify-between gap-2.5 py-1"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {bite.imageUrl && (
                                <img
                                  src={bite.imageUrl}
                                  alt={bite.name}
                                  className="w-10 h-10 rounded-lg object-cover shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="font-medium text-xs text-[#0F172A] dark:text-[#F4F6FA] truncate">
                                  {bite.name}
                                </div>
                                <div className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                  {formatPhp(bitePrice)}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => handlePairUpsell(bite, e)}
                              className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/15 hover:border-[#2563EB] dark:hover:border-[#F5B800] text-[#0F172A] dark:text-white font-semibold text-[11px] shrink-0 inline-flex items-center gap-1 transition"
                            >
                              {justAddedUpsellId === bite.id ? (
                                <>
                                  <Check className="w-3 h-3 text-[#10B981]" />
                                  <span>Added</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  <span>Add</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Special Instructions */}
              <div className="pt-4 space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#F4F6FA]">
                  Note for barista
                </label>
                <input
                  type="text"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Optional (e.g., extra hot, ice on the side)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100/80 dark:bg-[#080C18] border border-slate-200 dark:border-white/10 text-xs text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
                />
              </div>
            </div>

            {/* Sticky Bottom Bar */}
            <div className="px-5 py-4 bg-white dark:bg-[#0E1526] border-t border-slate-200 dark:border-white/10 space-y-2.5 shrink-0">
              <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                {activeVariantObj?.label || "Standard"}
                {extraShots > 0
                  ? ` · +${extraShots} Espresso ${extraShots === 1 ? "Shot" : "Shots"}`
                  : ""}
                {isDrinkProduct(customizingProduct)
                  ? ` · ${sweetness} Sweet${
                      activeVariantObj?.temp !== "HOT" ? ` · ${iceLevel}` : ""
                    }`
                  : ""}
                {selectedModNames.length > 0
                  ? ` · ${selectedModNames.join(", ")}`
                  : ""}
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomQty((q) => Math.max(1, q - 1))}
                    className="w-9 h-9 rounded-full border border-slate-200 dark:border-white/15 flex items-center justify-center text-[#0F172A] dark:text-white hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono font-bold text-sm w-6 text-center tabular-nums text-[#0F172A] dark:text-white">
                    {customQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomQty((q) => q + 1)}
                    className="w-9 h-9 rounded-full border border-slate-200 dark:border-white/15 flex items-center justify-center text-[#0F172A] dark:text-white hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={addToWebCart}
                  className="flex-1 py-3 px-5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs sm:text-sm flex items-center justify-between transition"
                >
                  <span>Add to Bag</span>
                  <span className="font-mono tabular-nums font-extrabold">
                    {formatPhp(customizerLineTotal)}
                  </span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Login Required Modal when Guest clicks Add to Bag */}
      {loginPromptItemName && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Sign in required to order"
        >
          <div
            className="fixed inset-0"
            onClick={() => setLoginPromptItemName(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-sm rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 p-6 shadow-2xl space-y-5 text-center">
            <button
              type="button"
              onClick={() => setLoginPromptItemName(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full text-[#64748B] hover:bg-slate-100 dark:hover:bg-white/10 transition"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <img
              src="/images/pagers-logo.jpg"
              alt="Pager's Coffee House"
              className="w-16 h-16 rounded-2xl object-cover mx-auto border border-slate-200 dark:border-white/15 shadow-xs"
            />

            <div className="space-y-1.5">
              <h3 className="font-sans font-bold text-lg text-[#0F172A] dark:text-white">
                Join Pager&apos;s to Order
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                Create a free account or sign in to add{" "}
                <strong className="text-[#0F172A] dark:text-white">
                  {loginPromptItemName}
                </strong>{" "}
                to your bag, unlock member vouchers, and collect 8-cup stamps.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <Link
                href="/signup?next=/menu"
                onClick={() => setLoginPromptItemName(null)}
                className="w-full py-3 px-5 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] font-bold text-xs flex items-center justify-center gap-1.5 transition"
              >
                <span>Join Now</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/login?next=/menu"
                onClick={() => setLoginPromptItemName(null)}
                className="w-full py-2.5 px-5 rounded-full border border-slate-200 dark:border-white/15 hover:border-[#2563EB] dark:hover:border-[#F5B800] text-[#0F172A] dark:text-white font-semibold text-xs flex items-center justify-center transition"
              >
                Already have an account? Sign in
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
