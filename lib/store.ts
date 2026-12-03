// ============================================================================
// PAGER'S COFFEE HOUSE — UNIFIED OPERATIONAL STORE & TRANSACTIONAL ENGINE
// Provides full persistence across all 7 operational pillars with automatic
// Neon PostgreSQL / local pre-seeded store synchronization, ISR cache tags,
// idempotent offline sync (`clientOrderUuid`), BOM Milk Swap overrides,
// PH SC/PWD tax calculations, X/Z shift readings by `businessDate`, and
// immutable audit logging.
// ============================================================================

import { revalidateTag, unstable_cache } from "next/cache";
import {
  SEED_BOM_RECIPES,
  SEED_CATEGORIES,
  SEED_CUSTOMERS,
  SEED_DINING_TABLES,
  SEED_INGREDIENTS,
  SEED_MODIFIER_GROUPS,
  SEED_PRODUCTS,
  SEED_PROMOTIONS,
  SEED_USERS,
  SEED_WIFI_VOUCHERS,
  SeedCategory,
  SeedIngredient,
  SeedModifierGroup,
  SeedProduct,
  SeedUser,
} from "../prisma/seed-data";
import {
  DEFAULT_CUTOFF_HOUR_PHT,
  getBusinessDateString,
  getManilaTimeParts,
  getStoreOperatingStatus,
} from "./business-date";
import {
  calculateOrderPricing,
  CustomerDiscountCategory,
  roundPhp,
  SplitPaymentEntry,
  validateSplitPayments,
} from "./ph-tax";
import {
  BomRecipeRule,
  calculateOrderBomDeductions,
} from "./bom";
import { publishRealtimeEvent } from "./realtime";
import type { AppRole } from "./rbac";
import { calculateDeliveryFee } from "./delivery";
import { evaluatePromoCode } from "./promos";
import {
  calculateStampProgress,
  computeFreeDrinkVoucherDiscountPhp,
  countEligibleStampDrinks,
  evaluateVerifiedStudentDiscount,
  type StudentStatusType,
} from "./customer-stamps";
import type { DeliveryAddress } from "./delivery";

// ----------------------------------------------------------------------------
// DOMAIN INTERFACES
// ----------------------------------------------------------------------------

export interface BorrowedAmenity {
  id: string;
  name: string;
  borrowedAt: string;
  returned: boolean;
}

export interface OpenTabRecord {
  id: string;
  tableId: string;
  tableCode: string;
  tableName: string;
  zone: "INDOOR" | "OUTDOOR" | "STUDY_BAR";
  customerName: string;
  customerPhone?: string;
  borrowedAmenities: BorrowedAmenity[];
  status: "OPEN" | "SETTLED" | "VOIDED";
  businessDate: string;
  openedByName: string;
  createdAt: string;
  closedAt?: string;
  orderIds: string[];
}

export interface CurbsideVehicleInfo {
  vehicleModel: string;
  vehicleColor: string;
  plateNumber: string;
  notes?: string;
}

export interface DeliveryOrderInfo {
  label: string;
  zoneId: string;
  barangayZone: string;
  streetAddress: string;
  landmark?: string;
  contactPhone: string;
  riderInstructions?: string;
  riderStatus:
  | "FINDING_RIDER"
  | "RIDER_ASSIGNED"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED";
  riderName?: string;
  riderVehicle?: string;
  riderPlate?: string;
  etaLabel?: string;
}

export interface OrderItemModifierRecord {
  id: string;
  modifierId: string;
  modifierName: string;
  priceDelta: number;
  isMilkSwap: boolean;
  allergenTag?: string;
}

export interface OrderItemRecord {
  id: string;
  variantId: string;
  productId: string;
  productName: string;
  variantLabel: string;
  size: "S" | "M" | "L" | "REGULAR";
  temp: "HOT" | "ICED" | "BLENDED" | "NA";
  prepStation: "BARISTA" | "KITCHEN";
  prepTimeMin: number;
  stationStatus: "NEW" | "PREPARING" | "READY" | "COMPLETED";
  quantity: number;
  unitPrice: number;
  modifierTotal: number;
  lineTotal: number;
  notes?: string;
  isScPwdEligible: boolean;
  modifiers: OrderItemModifierRecord[];
  startedAt?: string;
  readyAt?: string;
  completedAt?: string;
}

export interface OrderRecord {
  id: string;
  orderCode: string; // e.g. "PG-042"
  clientOrderUuid: string;
  businessDate: string; // YYYY-MM-DD (05:00 PHT cutoff)
  channel:
  | "DINE_IN"
  | "OUTDOOR"
  | "TAKEOUT"
  | "IN_STORE_PICKUP"
  | "CURBSIDE"
  | "DELIVERY";
  status: "PENDING_VERIFICATION" | "NEW" | "PREPARING" | "READY" | "COMPLETED" | "CANCELLED" | "VOIDED";
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID" | "REFUNDED";
  requiresIdCheck?: boolean;
  redeemedFreeDrinkVoucher?: boolean;
  stampsAwarded?: number;
  paymentProofUrl?: string;
  tabId?: string;
  tableCode?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  cashierName: string;
  promoCode?: string;
  curbsideInfo?: CurbsideVehicleInfo;
  curbsideArrivedAt?: string;
  deliveryInfo?: DeliveryOrderInfo;
  deliveryFee: number;
  subtotal: number;
  vatableSales: number;
  vatAmount: number;
  vatExemptSales: number;
  vatExemptionDiscount: number;
  scPwdStatutoryDiscount: number;
  promoDiscountAmount: number;
  loyaltyDiscountAmount: number;
  discountTotal: number;
  grandTotal: number;
  estimatedCogs: number;
  discountType: CustomerDiscountCategory;
  scPwdIdNo?: string;
  scPwdName?: string;
  totalPax: number;
  eligiblePax: number;
  wifiVoucherCode?: string;
  pointsEarned: number;
  pointsRedeemed: number;
  notes?: string;
  prepEtaMins: number;
  bomDeducted: boolean;
  items: OrderItemRecord[];
  payments: SplitPaymentEntry[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  createdHourPht: number;
}

export interface CustomerRecord {
  id: string;
  email?: string;
  phone?: string;
  name: string;
  passwordPlain?: string;
  passwordHash?: string;
  qrToken: string;
  pointsBalance: number;
  stampCount: number;
  lifetimeStamps: number;
  freeDrinkVouchers: number;
  studentStatus: StudentStatusType;
  schoolName?: string;
  studentIdNo?: string;
  studentVerifiedAt?: string;
  lifetimeSpend: number;
  visitCount: number;
  savedAddresses?: DeliveryAddress[];
}

export interface StockTransactionRecord {
  id: string;
  ingredientId: string;
  ingredientName: string;
  unit: "ml" | "g" | "pcs";
  type:
  | "RESTOCK"
  | "SALE_DEDUCTION"
  | "WASTE"
  | "SPOILAGE"
  | "DIAL_IN"
  | "STAFF_MEAL"
  | "ADJUSTMENT";
  quantityDelta: number;
  balanceAfter: number;
  unitCost: number;
  reason: string;
  orderCode?: string;
  actorName: string;
  businessDate: string;
  createdAt: string;
}

export interface CashMovementRecord {
  id: string;
  shiftId: string;
  businessDate: string;
  type: "CASH_IN" | "PETTY_CASH_OUT";
  amount: number;
  reason: string;
  actorName: string;
  approvedByName?: string;
  createdAt: string;
}

export interface ShiftRecord {
  id: string;
  businessDate: string;
  openedByName: string;
  closedByName?: string;
  openingCash: number;
  expectedCash: number;
  actualCash?: number;
  variance?: number;
  denominationJson?: Record<string, number>;
  notes?: string;
  status: "OPEN" | "CLOSED";
  openedAt: string;
  closedAt?: string;
}

export interface AuditLogRecord {
  id: string;
  actorId?: string;
  actorName: string;
  actorRole: AppRole;
  approvedByManagerId?: string;
  approvedByManagerName?: string;
  action: string;
  entityType: string;
  entityId: string;
  reason: string;
  metadataJson: Record<string, unknown>;
  businessDate: string;
  createdAt: string;
}

export interface ParkedOrderRecord {
  id: string;
  label: string;
  channel:
  | "DINE_IN"
  | "OUTDOOR"
  | "TAKEOUT"
  | "IN_STORE_PICKUP"
  | "CURBSIDE"
  | "DELIVERY";
  tableCode?: string;
  customerName?: string;
  customerPhone?: string;
  curbsideInfo?: CurbsideVehicleInfo;
  deliveryInfo?: DeliveryOrderInfo;
  discountType: CustomerDiscountCategory;
  promoCode?: string;
  items: Array<{
    variantId: string;
    quantity: number;
    modifierIds: string[];
    notes?: string;
    isScPwdEligible?: boolean;
  }>;
  subtotalPhp: number;
  createdByName: string;
  createdAt: string;
}

export interface StoreSettingsState {
  storeName: string;
  formerName: string;
  branchAddress: string;
  tinNumber: string;
  scheduleText: string;
  holidayBannerText: string;
  busyModeExtraMins: number;
  businessDayCutoffHour: number;
  wifiMinSpendPhp: number;
  loyaltyPhpPerPoint: number;
  loyaltyPointValuePhp: number;
}

export interface OperationalState {
  settings: StoreSettingsState;
  users: SeedUser[];
  categories: SeedCategory[];
  modifierGroups: SeedModifierGroup[];
  products: SeedProduct[];
  ingredients: SeedIngredient[];
  bomRecipes: BomRecipeRule[];
  tables: typeof SEED_DINING_TABLES;
  openTabs: OpenTabRecord[];
  parkedOrders: ParkedOrderRecord[];
  orders: OrderRecord[];
  stockTransactions: StockTransactionRecord[];
  shifts: ShiftRecord[];
  cashMovements: CashMovementRecord[];
  promotions: typeof SEED_PROMOTIONS;
  customers: CustomerRecord[];
  wifiVouchers: typeof SEED_WIFI_VOUCHERS;
  auditLogs: AuditLogRecord[];
  orderSequence: number;
}

// ----------------------------------------------------------------------------
// INITIAL SEEDED RUNTIME STATE (Pre-populated with realistic live café orders)
// ----------------------------------------------------------------------------

function createInitialState(): OperationalState {
  const now = new Date();
  const bizDate = getBusinessDateString(now, DEFAULT_CUTOFF_HOUR_PHT);
  const { hour: currentHourPht } = getManilaTimeParts(now);

  const fourMinsAgo = new Date(now.getTime() - 4 * 60 * 1000).toISOString();
  const twoMinsAgo = new Date(now.getTime() - 2 * 60 * 1000).toISOString();
  const twentyMinsAgo = new Date(now.getTime() - 20 * 60 * 1000).toISOString();
  const fortyMinsAgo = new Date(now.getTime() - 40 * 60 * 1000).toISOString();
  const twoHoursAgo = new Date(now.getTime() - 120 * 60 * 1000).toISOString();

  const initialTabs: OpenTabRecord[] = [
    {
      id: "tab-seed-t3",
      tableId: "tbl-indoor-3",
      tableCode: "T3",
      tableName: "Indoor T3",
      zone: "INDOOR",
      customerName: "Kyle Mendoza & FEU Study Group",
      customerPhone: "09178823410",
      borrowedAmenities: [
        {
          id: "am-1",
          name: "Board Game: Settlers of Catan",
          borrowedAt: fortyMinsAgo,
          returned: false,
        },
        {
          id: "am-2",
          name: "Universal Extension Cord #2",
          borrowedAt: fortyMinsAgo,
          returned: false,
        },
      ],
      status: "OPEN",
      businessDate: bizDate,
      openedByName: "Bea Cruz (Head Barista)",
      createdAt: fortyMinsAgo,
      orderIds: ["ord-seed-001"],
    },
    {
      id: "tab-seed-sb2",
      tableId: "tbl-study-2",
      tableCode: "SB2",
      tableName: "Study Bar 2",
      zone: "STUDY_BAR",
      customerName: "Miguel Soriano",
      customerPhone: "09982210443",
      borrowedAmenities: [
        {
          id: "am-3",
          name: "Comic Vol. 3: Akira Hardcover",
          borrowedAt: twentyMinsAgo,
          returned: false,
        },
      ],
      status: "OPEN",
      businessDate: bizDate,
      openedByName: "Jiro Tan (Night Barista)",
      createdAt: twentyMinsAgo,
      orderIds: [],
    },
  ];

  const initialOrders: OrderRecord[] = [
    // 1. Completed Dine-In Study Group Order
    {
      id: "ord-seed-001",
      orderCode: "PG-039",
      clientOrderUuid: "uuid-seed-039",
      businessDate: bizDate,
      channel: "DINE_IN",
      status: "COMPLETED",
      paymentStatus: "UNPAID", // On Open Tab T3
      tabId: "tab-seed-t3",
      tableCode: "T3",
      customerId: "cust-kyle",
      customerName: "Kyle Mendoza (FEU Med Student)",
      customerPhone: "09178823410",
      cashierName: "Bea Cruz (Head Barista)",
      subtotal: 410,
      vatableSales: 366.07,
      vatAmount: 43.93,
      vatExemptSales: 0,
      vatExemptionDiscount: 0,
      scPwdStatutoryDiscount: 0,
      promoDiscountAmount: 0,
      loyaltyDiscountAmount: 0,
      discountTotal: 0,
      deliveryFee: 0,
      grandTotal: 410,
      estimatedCogs: 121.35,
      discountType: "REGULAR",
      totalPax: 2,
      eligiblePax: 1,
      wifiVoucherCode: "PG-STUDY-884A",
      pointsEarned: 8,
      pointsRedeemed: 0,
      notes: "Extra napkins for study table T3",
      prepEtaMins: 10,
      bomDeducted: true,
      items: [
        {
          id: "oi-039-1",
          variantId: "var-spanish-iced-l",
          productId: "prod-spanish-latte",
          productName: "Signature Pager's Spanish Latte",
          variantLabel: "Iced L (16oz)",
          size: "L",
          temp: "ICED",
          prepStation: "BARISTA",
          prepTimeMin: 3,
          stationStatus: "COMPLETED",
          quantity: 1,
          unitPrice: 185,
          modifierTotal: 30,
          lineTotal: 215,
          notes: "50% Sweet, Less Ice",
          isScPwdEligible: true,
          modifiers: [
            {
              id: "oim-039-1a",
              modifierId: "mod-milk-full",
              modifierName: "Full-Cream Milk (Default)",
              priceDelta: 0,
              isMilkSwap: false,
              allergenTag: "Dairy",
            },
            {
              id: "oim-039-1b",
              modifierId: "mod-add-whip",
              modifierName: "Whipped Cream Crown",
              priceDelta: 30,
              isMilkSwap: false,
              allergenTag: "Dairy",
            },
          ],
          startedAt: fortyMinsAgo,
          readyAt: twentyMinsAgo,
          completedAt: twentyMinsAgo,
        },
        {
          id: "oi-039-2",
          variantId: "var-nachos-beef",
          productId: "prod-overloaded-nachos",
          productName: "GV Square Overloaded Beef Nachos",
          variantLabel: "Shareable Platter",
          size: "REGULAR",
          temp: "HOT",
          prepStation: "KITCHEN",
          prepTimeMin: 4,
          stationStatus: "COMPLETED",
          quantity: 1,
          unitPrice: 195,
          modifierTotal: 0,
          lineTotal: 195,
          isScPwdEligible: true,
          modifiers: [],
          startedAt: fortyMinsAgo,
          readyAt: twentyMinsAgo,
          completedAt: twentyMinsAgo,
        },
      ],
      payments: [],
      createdAt: fortyMinsAgo,
      updatedAt: twentyMinsAgo,
      completedAt: twentyMinsAgo,
      createdHourPht: 22,
    },
    // 2. Completed Senior Citizen Discounted Order (Paid via GCash + Cash Split)
    {
      id: "ord-seed-002",
      orderCode: "PG-040",
      clientOrderUuid: "uuid-seed-040",
      businessDate: bizDate,
      channel: "DINE_IN",
      status: "COMPLETED",
      paymentStatus: "PAID",
      tableCode: "T1",
      customerName: "Lola Remedios Santos",
      cashierName: "Bea Cruz (Head Barista)",
      subtotal: 315,
      vatableSales: 0,
      vatAmount: 0,
      vatExemptSales: 281.25,
      vatExemptionDiscount: 33.75,
      scPwdStatutoryDiscount: 56.25,
      promoDiscountAmount: 0,
      loyaltyDiscountAmount: 0,
      discountTotal: 90.0,
      deliveryFee: 0,
      grandTotal: 225.0,
      estimatedCogs: 96.4,
      discountType: "SENIOR_CITIZEN",
      scPwdIdNo: "QC-OSCA-88412",
      scPwdName: "Remedios Santos",
      totalPax: 1,
      eligiblePax: 1,
      wifiVoucherCode: "PG-STUDY-921B",
      pointsEarned: 4,
      pointsRedeemed: 0,
      prepEtaMins: 8,
      bomDeducted: true,
      items: [
        {
          id: "oi-040-1",
          variantId: "var-ayur-hot-m",
          productId: "prod-ashwagandha-tulsi",
          productName: "Ashwagandha & Tulsi Calm Tisane",
          variantLabel: "Hot Pot M (12oz)",
          size: "M",
          temp: "HOT",
          prepStation: "BARISTA",
          prepTimeMin: 3,
          stationStatus: "COMPLETED",
          quantity: 1,
          unitPrice: 140,
          modifierTotal: 0,
          lineTotal: 140,
          isScPwdEligible: true,
          modifiers: [],
          completedAt: twentyMinsAgo,
        },
        {
          id: "oi-040-2",
          variantId: "var-cake-basque",
          productId: "prod-basque-cheesecake",
          productName: "San Sebastian Burnt Basque Cheesecake",
          variantLabel: "Artisan Slice",
          size: "REGULAR",
          temp: "NA",
          prepStation: "KITCHEN",
          prepTimeMin: 2,
          stationStatus: "COMPLETED",
          quantity: 1,
          unitPrice: 175,
          modifierTotal: 0,
          lineTotal: 175,
          isScPwdEligible: true,
          modifiers: [],
          completedAt: twentyMinsAgo,
        },
      ],
      payments: [
        { method: "GCASH", amount: 125, referenceNo: "GC-77419022" },
        { method: "CASH", amount: 100, tenderedAmount: 100 },
      ],
      createdAt: twoHoursAgo,
      updatedAt: twentyMinsAgo,
      completedAt: twentyMinsAgo,
      createdHourPht: 14,
    },
    // 3. Active KDS Ticket #PG-041 (PREPARING at Kitchen & Barista — 4 mins elapsed -> Amber warning!)
    {
      id: "ord-seed-003",
      orderCode: "PG-041",
      clientOrderUuid: "uuid-seed-041",
      businessDate: bizDate,
      channel: "OUTDOOR",
      status: "PREPARING",
      paymentStatus: "PAID",
      tableCode: "O2",
      customerId: "cust-clarisse",
      customerName: "Clarisse Dizon",
      customerPhone: "09185549012",
      cashierName: "Jiro Tan (Night Barista)",
      subtotal: 440,
      vatableSales: 392.86,
      vatAmount: 47.14,
      vatExemptSales: 0,
      vatExemptionDiscount: 0,
      scPwdStatutoryDiscount: 0,
      promoDiscountAmount: 0,
      loyaltyDiscountAmount: 0,
      discountTotal: 0,
      deliveryFee: 0,
      grandTotal: 440,
      estimatedCogs: 142.8,
      discountType: "REGULAR",
      totalPax: 1,
      eligiblePax: 1,
      pointsEarned: 8,
      pointsRedeemed: 0,
      notes: "Outdoor balcony O2 — allergy note: SOY MILK ONLY",
      prepEtaMins: 10,
      bomDeducted: false,
      items: [
        {
          id: "oi-041-1",
          variantId: "var-matcha-iced-l",
          productId: "prod-uji-matcha-latte",
          productName: "Uji Ceremonial Matcha Latte",
          variantLabel: "Iced L (16oz)",
          size: "L",
          temp: "ICED",
          prepStation: "BARISTA",
          prepTimeMin: 3,
          stationStatus: "PREPARING",
          quantity: 1,
          unitPrice: 195,
          modifierTotal: 35,
          lineTotal: 230,
          notes: "DAIRY ALLERGY — Use clean pitcher for Soy Milk",
          isScPwdEligible: true,
          modifiers: [
            {
              id: "oim-041-1a",
              modifierId: "mod-milk-soy",
              modifierName: "Barista Soy Milk",
              priceDelta: 35,
              isMilkSwap: true,
              allergenTag: "Soy",
            },
          ],
          startedAt: fourMinsAgo,
        },
        {
          id: "oi-041-2",
          variantId: "var-ques-pesto",
          productId: "prod-pesto-quesadilla",
          productName: "Three-Cheese Pesto Chicken Quesadilla",
          variantLabel: "4-Wedge Skillet Plate",
          size: "REGULAR",
          temp: "HOT",
          prepStation: "KITCHEN",
          prepTimeMin: 5,
          stationStatus: "PREPARING",
          quantity: 1,
          unitPrice: 185,
          modifierTotal: 25,
          lineTotal: 210,
          notes: "Extra crispy tortilla crust",
          isScPwdEligible: true,
          modifiers: [
            {
              id: "oim-041-2a",
              modifierId: "mod-food-bacon",
              modifierName: "Crispy Smoked Bacon Bits",
              priceDelta: 25,
              isMilkSwap: false,
            },
          ],
          startedAt: fourMinsAgo,
        },
      ],
      payments: [{ method: "MAYA", amount: 440, referenceNo: "MY-9930124" }],
      createdAt: fourMinsAgo,
      updatedAt: fourMinsAgo,
      createdHourPht: currentHourPht,
    },
    // 4. Active Local Delivery Ticket #PG-042 (Foodpanda/ZUS Style Delivery Demo!)
    {
      id: "ord-seed-004",
      orderCode: "PG-042",
      clientOrderUuid: "uuid-seed-042",
      businessDate: bizDate,
      channel: "DELIVERY",
      status: "PREPARING",
      paymentStatus: "PAID",
      customerName: "Paolo Evangelista",
      customerPhone: "09173309911",
      cashierName: "Web Order",
      promoCode: "PAGERSDAY",
      deliveryInfo: {
        label: "Home",
        zoneId: "lagro-casa-milan",
        barangayZone: "Casa Milan / GV Square / Brgy. Lagro",
        streetAddress: "Unit 4B Milan St., Casa Milan Subd., Brgy. Lagro, QC",
        landmark: "Near Casa Milan Clubhouse",
        contactPhone: "09173309911",
        riderInstructions: "Call upon arrival at subdivision gate",
        riderStatus: "RIDER_ASSIGNED",
        riderName: "Kuya Marco (Pager's Fleet)",
        riderVehicle: "Honda Click 125",
        riderPlate: "482-QCA",
        etaLabel: "15–20 mins",
      },
      deliveryFee: 39,
      subtotal: 425,
      vatableSales: 348.21,
      vatAmount: 41.79,
      vatExemptSales: 0,
      vatExemptionDiscount: 0,
      scPwdStatutoryDiscount: 0,
      promoDiscountAmount: 35,
      loyaltyDiscountAmount: 0,
      discountTotal: 35,
      grandTotal: 429,
      estimatedCogs: 132.5,
      discountType: "PROMO",
      totalPax: 1,
      eligiblePax: 1,
      pointsEarned: 7,
      pointsRedeemed: 0,
      notes: "Seal drinks with spill-proof tape for rider delivery",
      prepEtaMins: 18,
      bomDeducted: false,
      items: [
        {
          id: "oi-042-1",
          variantId: "var-spanish-iced-l",
          productId: "prod-spanish-latte",
          productName: "Signature Pager's Spanish Latte",
          variantLabel: "Iced L (16oz)",
          size: "L",
          temp: "ICED",
          prepStation: "BARISTA",
          prepTimeMin: 3,
          stationStatus: "NEW",
          quantity: 1,
          unitPrice: 185,
          modifierTotal: 65,
          lineTotal: 250,
          notes: "50% Sweet, Soy Swap",
          isScPwdEligible: true,
          modifiers: [
            {
              id: "oim-042-1a",
              modifierId: "mod-milk-soy",
              modifierName: "Barista Soy Milk",
              priceDelta: 35,
              isMilkSwap: true,
              allergenTag: "Soy",
            },
            {
              id: "oim-042-1b",
              modifierId: "mod-add-whip",
              modifierName: "Whipped Cream Crown",
              priceDelta: 30,
              isMilkSwap: false,
              allergenTag: "Dairy",
            },
          ],
        },
        {
          id: "oi-042-2",
          variantId: "var-wrap-chipotle",
          productId: "prod-chipotle-chicken-wrap",
          productName: "Grilled Chipotle Chicken Study Wrap",
          variantLabel: "Toasted Regular Wrap",
          size: "REGULAR",
          temp: "HOT",
          prepStation: "KITCHEN",
          prepTimeMin: 4,
          stationStatus: "NEW",
          quantity: 1,
          unitPrice: 175,
          modifierTotal: 0,
          lineTotal: 175,
          notes: "Cut into halves for car eating",
          isScPwdEligible: true,
          modifiers: [],
        },
      ],
      payments: [{ method: "QR_PH", amount: 390, referenceNo: "QRPH-558291" }],
      createdAt: twoMinsAgo,
      updatedAt: twoMinsAgo,
      createdHourPht: currentHourPht,
    },
  ];

  const initialShift: ShiftRecord = {
    id: "shift-current-01",
    businessDate: bizDate,
    openedByName: "Marco Santos (Shift Mgr)",
    openingCash: 5000,
    expectedCash: 4750, // 5000 opening + 100 cash order - 350 petty cash ice restock
    denominationJson: {
      "1000": 3,
      "500": 2,
      "100": 7,
      "50": 4,
      "20": 5,
    },
    notes: "9:00 AM – 3:00 AM GV Square Lagro Shift",
    status: "OPEN",
    openedAt: twoHoursAgo,
  };

  const initialCashMovements: CashMovementRecord[] = [
    {
      id: "cm-seed-01",
      shiftId: "shift-current-01",
      businessDate: bizDate,
      type: "PETTY_CASH_OUT",
      amount: 350,
      reason: "Emergency Tube Ice & Distilled Water Backup (Lagro Supplier)",
      actorName: "Bea Cruz (Head Barista)",
      approvedByName: "Marco Santos (Shift Mgr)",
      createdAt: fortyMinsAgo,
    },
  ];

  const initialStockTx: StockTransactionRecord[] = [
    {
      id: "stx-seed-01",
      ingredientId: "ing-espresso-beans",
      ingredientName: "Mt. Apo House Espresso Beans",
      unit: "g",
      type: "DIAL_IN",
      quantityDelta: -36,
      balanceAfter: 8500,
      unitCost: 1.25,
      reason: "Morning 9:00 AM Espresso Grinder Calibration (2 Double Shots)",
      actorName: "Bea Cruz (Head Barista)",
      businessDate: bizDate,
      createdAt: twoHoursAgo,
    },
    {
      id: "stx-seed-02",
      ingredientId: "ing-milk-soy",
      ingredientName: "Japanese Barista Soy Milk",
      unit: "ml",
      type: "RESTOCK",
      quantityDelta: 2000,
      balanceAfter: 4200,
      unitCost: 0.15,
      reason: "Delivered by Commonwealth Specialty Dairy",
      actorName: "Marco Santos (Shift Mgr)",
      businessDate: bizDate,
      createdAt: twoHoursAgo,
    },
  ];

  const initialAuditLogs: AuditLogRecord[] = [
    {
      id: "aud-seed-01",
      actorId: "usr-cashier-bea",
      actorName: "Bea Cruz (Cashier)",
      actorRole: "CASHIER",
      action: "SC_PWD_DISCOUNT",
      entityType: "Order",
      entityId: "PG-040",
      reason: "Senior Citizen Statutory 12% VAT Exemption + 20% Discount (OSCA ID: QC-OSCA-88412)",
      metadataJson: {
        scPwdName: "Remedios Santos",
        scPwdIdNo: "QC-OSCA-88412",
        grossSubtotal: 315,
        vatExemptSales: 281.25,
        discountTotal: 90,
        grandTotal: 225,
      },
      businessDate: bizDate,
      createdAt: twoHoursAgo,
    },
    {
      id: "aud-seed-02",
      actorId: "usr-mgr-marco",
      actorName: "Marco Santos (Shift Mgr)",
      actorRole: "SHIFT_MANAGER",
      approvedByManagerId: "usr-mgr-marco",
      approvedByManagerName: "Marco Santos (Shift Mgr)",
      action: "CASH_MOVEMENT",
      entityType: "Shift",
      entityId: "shift-current-01",
      reason: "Approved Petty Cash Out ₱350.00 for Emergency Tube Ice",
      metadataJson: {
        type: "PETTY_CASH_OUT",
        amount: 350,
        expectedCashAfter: 4750,
      },
      businessDate: bizDate,
      createdAt: fortyMinsAgo,
    },
  ];

  return {
    settings: {
      storeName: "Pager's Coffee House",
      formerName: "Coffee Monster",
      branchAddress:
        "2nd Floor, GV Square, Casa Milan Subd., Commonwealth Ave, Brgy. Lagro, Quezon City",
      tinNumber: "009-482-771-000 VAT",
      scheduleText: "Mon–Sat: 9:00 AM – 3:00 AM | Sun: Closed",
      holidayBannerText:
        "✨ Pager's Day Promo Active: Use code PAGERSDAY for ₱35 OFF Large Signature Drinks!",
      busyModeExtraMins: 0,
      businessDayCutoffHour: DEFAULT_CUTOFF_HOUR_PHT,
      wifiMinSpendPhp: 150,
      loyaltyPhpPerPoint: 50,
      loyaltyPointValuePhp: 5,
    },
    users: structuredClone(SEED_USERS),
    categories: structuredClone(SEED_CATEGORIES),
    modifierGroups: structuredClone(SEED_MODIFIER_GROUPS),
    products: structuredClone(SEED_PRODUCTS),
    ingredients: structuredClone(SEED_INGREDIENTS),
    bomRecipes: structuredClone(SEED_BOM_RECIPES),
    tables: structuredClone(SEED_DINING_TABLES),
    openTabs: initialTabs,
    parkedOrders: [],
    orders: initialOrders,
    stockTransactions: initialStockTx,
    shifts: [initialShift],
    cashMovements: initialCashMovements,
    promotions: structuredClone(SEED_PROMOTIONS),
    customers: structuredClone(SEED_CUSTOMERS).map((c) => ({
      ...c,
      savedAddresses: [],
    })),
    wifiVouchers: structuredClone(SEED_WIFI_VOUCHERS),
    auditLogs: initialAuditLogs,
    orderSequence: 42,
  };
}

const globalForStore = globalThis as unknown as {
  pagersStore: OperationalState | undefined;
};

export function getStore(): OperationalState {
  if (!globalForStore.pagersStore) {
    globalForStore.pagersStore = createInitialState();
  }
  return globalForStore.pagersStore;
}

// ----------------------------------------------------------------------------
// 1. ISR-CACHED CATALOG & MENU READS (`revalidateTag("menu")`)
// ----------------------------------------------------------------------------

export function getCatalogSnapshot() {
  const store = getStore();
  const opStatus = getStoreOperatingStatus(
    new Date(),
    store.settings.businessDayCutoffHour
  );
  const zeroStockIngIds = new Set(
    store.ingredients.filter((i) => i.currentStock <= 0).map((i) => i.id)
  );

  const products = store.products.map((prod) => {
    const variants = prod.variants.map((v) => {
      const rules = store.bomRecipes.filter((r) => r.variantId === v.id);
      const blocked = rules.some((r) => zeroStockIngIds.has(r.ingredientId));
      return { ...v, isAvailable: v.isAvailable && !blocked };
    });
    const allOut = variants.length > 0 && variants.every((v) => !v.isAvailable);
    return {
      ...prod,
      isAvailable: prod.isAvailable && !allOut,
      variants,
    };
  });

  const modifierGroups = store.modifierGroups.map((mg) => ({
    ...mg,
    modifiers: mg.modifiers.map((m) => {
      const rules = store.bomRecipes.filter((r) => r.modifierId === m.id);
      const blocked = rules.some((r) => zeroStockIngIds.has(r.ingredientId));
      return { ...m, isAvailable: m.isAvailable && !blocked };
    }),
  }));

  return {
    settings: store.settings,
    operatingStatus: opStatus,
    categories: store.categories.filter((c) => c.isActive),
    products,
    modifierGroups,
    promotions: store.promotions.filter((p) => p.isActive),
    tables: store.tables,
  };
}

export const getCachedPublicMenu = unstable_cache(
  async () => {
    try {
      const { fetchCatalogFromNeon } = await import("./neon-repo");
      const neonCatalog = await fetchCatalogFromNeon();
      if (neonCatalog && neonCatalog.products.length > 0) {
        return neonCatalog;
      }
    } catch (err) {
      console.warn("[Neon] Falling back to seed catalog:", err);
    }
    return getCatalogSnapshot();
  },
  ["pagers-public-menu-catalog"],
  { tags: ["menu"], revalidate: 3600 }
);

export function safeRevalidateMenuTag() {
  try {
    revalidateTag("menu");
  } catch {
    // Next.js revalidateTag no-ops outside request context (e.g. unit tests)
  }
}

// ----------------------------------------------------------------------------
// 2. QUICK 86 (OUT-OF-STOCK TOGGLE) & BUSY MODE ETA BUMP
// ----------------------------------------------------------------------------

export async function toggleCatalogAvailability(params: {
  targetType: "PRODUCT" | "VARIANT" | "MODIFIER" | "BUSY_MODE";
  targetId: string;
  isAvailable?: boolean;
  busyModeExtraMins?: number;
  actorId?: string;
  actorName: string;
  actorRole: AppRole;
}) {
  const store = getStore();
  const bizDate = getBusinessDateString(
    new Date(),
    store.settings.businessDayCutoffHour
  );
  let itemName = params.targetId;

  if (params.targetType === "BUSY_MODE") {
    const prev = store.settings.busyModeExtraMins;
    store.settings.busyModeExtraMins = params.busyModeExtraMins ?? 0;
    store.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorId: params.actorId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: "BUSY_MODE_UPDATE",
      entityType: "StoreSetting",
      entityId: "default",
      reason: `Updated Pickup/KDS Busy Mode ETA offset from +${prev}m to +${store.settings.busyModeExtraMins}m`,
      metadataJson: { before: prev, after: store.settings.busyModeExtraMins },
      businessDate: bizDate,
      createdAt: new Date().toISOString(),
    });
  } else if (params.targetType === "PRODUCT") {
    const prod = store.products.find((p) => p.id === params.targetId);
    if (prod) {
      prod.isAvailable = params.isAvailable ?? !prod.isAvailable;
      itemName = prod.name;
    }
  } else if (params.targetType === "VARIANT") {
    for (const prod of store.products) {
      const v = prod.variants.find((vr) => vr.id === params.targetId);
      if (v) {
        v.isAvailable = params.isAvailable ?? !v.isAvailable;
        itemName = `${prod.name} (${v.label})`;
        break;
      }
    }
  } else if (params.targetType === "MODIFIER") {
    for (const mg of store.modifierGroups) {
      const m = mg.modifiers.find((mod) => mod.id === params.targetId);
      if (m) {
        m.isAvailable = params.isAvailable ?? !m.isAvailable;
        itemName = m.name;
        break;
      }
    }
  }

  if (params.targetType !== "BUSY_MODE") {
    store.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorId: params.actorId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: "CATALOG_86_TOGGLE",
      entityType: params.targetType,
      entityId: params.targetId,
      reason: `${itemName} marked ${params.isAvailable ? "AVAILABLE" : "86 / OUT OF STOCK"
        }`,
      metadataJson: { itemName, isAvailable: params.isAvailable },
      businessDate: bizDate,
      createdAt: new Date().toISOString(),
    });
  }

  safeRevalidateMenuTag();
  await publishRealtimeEvent({
    type: "CATALOG_86_UPDATED",
    timestamp: new Date().toISOString(),
    itemId: params.targetId,
    isAvailable: params.isAvailable,
    message: `${itemName} availability updated`,
  });

  return getCatalogSnapshot();
}

// ----------------------------------------------------------------------------
// 2B. AUTO-86 MENU SYNC WHEN AN INGREDIENT HITS 0 STOCK
// ----------------------------------------------------------------------------

export async function syncIngredientZeroStockToMenu(): Promise<{
  autoDisabledIds: string[];
}> {
  const store = getStore();
  const outIngredientIds = new Set(
    store.ingredients.filter((i) => i.currentStock <= 0).map((i) => i.id)
  );

  for (const ing of store.ingredients) {
    ing.isAvailable = ing.currentStock > 0;
  }

  let changed = false;
  const autoDisabledIds: string[] = [];

  // 1. Check variants whose recipe items require any zero-stock ingredient
  for (const prod of store.products) {
    let productVariantRestored = false;
    for (const v of prod.variants) {
      const varRules = store.bomRecipes.filter((r) => r.variantId === v.id);
      if (varRules.length === 0) continue;
      const missingReq = varRules.some((r) => outIngredientIds.has(r.ingredientId));
      if (missingReq && v.isAvailable) {
        v.isAvailable = false;
        changed = true;
        autoDisabledIds.push(v.id);
      } else if (!missingReq && !v.isAvailable) {
        // Re-enable if all required ingredients were restocked > 0
        v.isAvailable = true;
        changed = true;
        productVariantRestored = true;
      }
    }
    const allVariantsOut =
      prod.variants.length > 0 && prod.variants.every((v) => !v.isAvailable);
    if (allVariantsOut && prod.isAvailable) {
      prod.isAvailable = false;
      changed = true;
      autoDisabledIds.push(prod.id);
    } else if (!allVariantsOut && !prod.isAvailable && productVariantRestored) {
      prod.isAvailable = true;
      changed = true;
    }
  }

  // 2. Check modifiers whose recipe items require any zero-stock ingredient
  for (const mg of store.modifierGroups) {
    for (const mod of mg.modifiers) {
      const modRules = store.bomRecipes.filter((r) => r.modifierId === mod.id);
      if (modRules.length === 0) continue;
      const missingReq = modRules.some((r) => outIngredientIds.has(r.ingredientId));
      if (missingReq && mod.isAvailable) {
        mod.isAvailable = false;
        changed = true;
        autoDisabledIds.push(mod.id);
      } else if (!missingReq && !mod.isAvailable) {
        mod.isAvailable = true;
        changed = true;
      }
    }
  }

  if (changed) {
    safeRevalidateMenuTag();
    await publishRealtimeEvent({
      type: "CATALOG_86_UPDATED",
      timestamp: new Date().toISOString(),
      message: `BOM Auto-86 triggered for ${autoDisabledIds.length} dependent item(s)`,
    });
  }

  return { autoDisabledIds };
}

export async function deductBomAndAuto86ForOrder(
  order: OrderRecord,
  actorName: string
): Promise<void> {
  if (order.bomDeducted) return;
  const store = getStore();
  const nowIso = new Date().toISOString();

  const bomResult = calculateOrderBomDeductions(
    order.items.map((i) => ({
      variantId: i.variantId,
      quantity: i.quantity,
      selectedModifierIds: i.modifiers.map((m) => m.modifierId),
    })),
    store.bomRecipes
  );

  for (const deduction of bomResult.deductions) {
    const ing = store.ingredients.find((g) => g.id === deduction.ingredientId);
    if (ing) {
      ing.currentStock = Math.max(
        0,
        Math.round((ing.currentStock - deduction.totalQuantity) * 1000) / 1000
      );

      store.stockTransactions.unshift({
        id: `stx-${Date.now()}-${ing.id}`,
        ingredientId: ing.id,
        ingredientName: ing.name,
        unit: ing.unit,
        type: "SALE_DEDUCTION",
        quantityDelta: -deduction.totalQuantity,
        balanceAfter: ing.currentStock,
        unitCost: ing.unitCost,
        reason:
          deduction.replacedIngredientIds.length > 0
            ? `Order #${order.orderCode} BOM Deduction (Milk Swap Override applied)`
            : `Order #${order.orderCode} BOM Auto-Deduction`,
        orderCode: order.orderCode,
        actorName,
        businessDate: order.businessDate,
        createdAt: nowIso,
      });
    }
  }

  order.bomDeducted = true;
  order.estimatedCogs = bomResult.totalEstimatedCogsPhp;
  await syncIngredientZeroStockToMenu();
}

// ----------------------------------------------------------------------------
// 3. IDEMPOTENT ORDER CREATION & OFFLINE DEXIE SYNC (`clientOrderUuid`)
// ----------------------------------------------------------------------------

export interface CreateOrderInput {
  clientOrderUuid: string;
  source?: "POS" | "WEB";
  channel:
  | "DINE_IN"
  | "OUTDOOR"
  | "TAKEOUT"
  | "IN_STORE_PICKUP"
  | "CURBSIDE"
  | "DELIVERY";
  tabId?: string;
  tableCode?: string;
  authenticatedCustomerId?: string;
  redeemFreeDrinkVoucher?: boolean;
  applyStudentDiscount?: boolean;
  customerPhone?: string;
  customerName?: string;
  cashierId?: string;
  cashierName?: string;
  actorRole?: AppRole;
  approvedByManagerId?: string;
  approvedByManagerName?: string;
  curbsideInfo?: CurbsideVehicleInfo;
  deliveryInfo?: {
    label: string;
    zoneId: string;
    barangayZone?: string;
    streetAddress: string;
    landmark?: string;
    contactPhone: string;
    riderInstructions?: string;
  };
  discountType?: CustomerDiscountCategory;
  scPwdIdNo?: string;
  scPwdName?: string;
  totalPax?: number;
  eligiblePax?: number;
  promoCode?: string;
  paymentProofUrl?: string;
  loyaltyPointsToRedeem?: number;
  notes?: string;
  settleImmediately?: boolean;
  items: Array<{
    variantId: string;
    quantity: number;
    modifierIds: string[];
    notes?: string;
    isScPwdEligible?: boolean;
  }>;
  payments?: SplitPaymentEntry[];
}

export async function createOrSyncOrder(
  input: CreateOrderInput
): Promise<{ order: OrderRecord; isDuplicateSync: boolean }> {
  const store = getStore();

  // 1. Conflict-safe Idempotency Check for Offline POS Dexie Sync Queue
  const existingOrder = store.orders.find(
    (o) => o.clientOrderUuid === input.clientOrderUuid
  );
  if (existingOrder) {
    return { order: existingOrder, isDuplicateSync: true };
  }

  const now = new Date();
  const bizDate = getBusinessDateString(
    now,
    store.settings.businessDayCutoffHour
  );
  const { hour: currentHourPht } = getManilaTimeParts(now);

  // 2. Resolve Variants & Modifiers from Catalog
  const resolvedItems: OrderItemRecord[] = [];
  for (let idx = 0; idx < input.items.length; idx++) {
    const rawItem = input.items[idx];
    let foundProd: SeedProduct | undefined;
    let foundVar = undefined;

    for (const p of store.products) {
      const v = p.variants.find((vr) => vr.id === rawItem.variantId);
      if (v) {
        foundProd = p;
        foundVar = v;
        break;
      }
    }

    if (!foundProd || !foundVar) {
      throw new Error(`Invalid product variant: ${rawItem.variantId}`);
    }

    const resolvedMods: OrderItemModifierRecord[] = [];
    for (const modId of rawItem.modifierIds) {
      for (const mg of store.modifierGroups) {
        const m = mg.modifiers.find((mod) => mod.id === modId);
        if (m) {
          resolvedMods.push({
            id: `oim-${Date.now()}-${idx}-${m.id}`,
            modifierId: m.id,
            modifierName: m.name,
            priceDelta: m.priceDelta,
            isMilkSwap: m.isMilkSwap,
            allergenTag: m.allergenTag,
          });
          break;
        }
      }
    }

    const modifierTotal = roundPhp(
      resolvedMods.reduce((sum, m) => sum + m.priceDelta, 0)
    );
    const lineTotal = roundPhp(
      (foundVar.price + modifierTotal) * rawItem.quantity
    );

    resolvedItems.push({
      id: `oi-${Date.now()}-${idx}`,
      variantId: foundVar.id,
      productId: foundProd.id,
      productName: foundProd.name,
      variantLabel: foundVar.label,
      size: foundVar.size,
      temp: foundVar.temp,
      prepStation: foundVar.prepStation,
      prepTimeMin: foundVar.prepTimeMin,
      stationStatus: "NEW",
      quantity: rawItem.quantity,
      unitPrice: foundVar.price,
      modifierTotal,
      lineTotal,
      notes: rawItem.notes,
      isScPwdEligible: rawItem.isScPwdEligible !== false,
      modifiers: resolvedMods,
    });
  }

  const existingCust = input.authenticatedCustomerId
    ? store.customers.find((c) => c.id === input.authenticatedCustomerId)
    : input.customerPhone?.trim()
      ? store.customers.find((c) => c.phone === input.customerPhone!.trim())
      : undefined;

  // 3. Evaluate Promo Code + Auto Verified Student Discount + Free Drink Voucher
  const rawSubtotal = resolvedItems.reduce((s, i) => s + i.lineTotal, 0);
  const promoEval = evaluatePromoCode(
    input.promoCode,
    resolvedItems.map((i) => {
      const prod = store.products.find((p) => p.id === i.productId);
      return {
        productId: i.productId,
        categoryId: prod?.categoryId,
        productName: i.productName,
        size: i.size,
        prepStation: i.prepStation,
        lineTotal: i.lineTotal,
      };
    })
  );

  let effectivePromoCode = promoEval.isValid ? promoEval.code : undefined;
  let effectivePromoPhp = promoEval.discountPhp;
  let requiresIdCheck = promoEval.requiresIdCheck;

  if (!promoEval.isValid && input.applyStudentDiscount !== false && existingCust) {
    const verifiedStudentOff = evaluateVerifiedStudentDiscount(
      existingCust.studentStatus,
      resolvedItems
    );
    if (verifiedStudentOff > 0) {
      effectivePromoCode = "STUDENT_VERIFIED";
      effectivePromoPhp = verifiedStudentOff;
      requiresIdCheck = false;
    }
  }

  let shouldRedeemVoucher = false;
  let voucherDiscountPhp = 0;
  if (
    input.redeemFreeDrinkVoucher &&
    existingCust &&
    existingCust.freeDrinkVouchers > 0
  ) {
    const candidate = computeFreeDrinkVoucherDiscountPhp(resolvedItems);
    if (candidate > 0) {
      shouldRedeemVoucher = true;
      voucherDiscountPhp = candidate;
    }
  }

  const combinedPromoAndVoucherPhp = roundPhp(
    effectivePromoPhp + voucherDiscountPhp
  );

  // 4. Calculate Philippine VAT & SC/PWD Tax Breakdown + Delivery Fee
  const deliveryFeeCalc =
    input.channel === "DELIVERY"
      ? calculateDeliveryFee(
        input.deliveryInfo?.zoneId,
        Math.max(0, rawSubtotal - combinedPromoAndVoucherPhp)
      )
      : null;

  const pricing = calculateOrderPricing({
    items: resolvedItems.map((i) => ({
      id: i.id,
      name: i.productName,
      unitPrice: i.unitPrice,
      modifierTotal: i.modifierTotal,
      quantity: i.quantity,
      isScPwdEligible: i.isScPwdEligible,
    })),
    discountType: input.discountType ?? "REGULAR",
    scPwdIdNo: input.scPwdIdNo,
    scPwdName: input.scPwdName,
    totalPax: input.totalPax ?? 1,
    eligiblePax: input.eligiblePax ?? 1,
    promoDiscountPhp: combinedPromoAndVoucherPhp,
    promoCode: effectivePromoCode,
    loyaltyPointsRedeemed: input.loyaltyPointsToRedeem ?? 0,
    loyaltyPointValuePhp: store.settings.loyaltyPointValuePhp,
    deliveryFeePhp: deliveryFeeCalc?.effectiveFee ?? 0,
  });

  // 5. Calculate BOM Ingredients & Estimated COGS (with Milk Swap Override)
  const bomResult = calculateOrderBomDeductions(
    resolvedItems.map((i) => ({
      variantId: i.variantId,
      quantity: i.quantity,
      selectedModifierIds: i.modifiers.map((m) => m.modifierId),
    })),
    store.bomRecipes
  );

  // 6. Validate Payments & Online Payment Verification Rules
  const isChargingToTab = Boolean(input.tabId && !input.settleImmediately);
  const activeShift = store.shifts.find((s) => s.status === "OPEN");
  if (input.source === "POS" && !isChargingToTab && !activeShift) {
    throw new Error(
      "NO_OPEN_SHIFT: Open a shift with a Starting Cash Float before accepting POS payments."
    );
  }
  const payments = input.payments ?? [];
  if (!isChargingToTab && pricing.grandTotal > 0 && payments.length > 0) {
    const paymentCheck = validateSplitPayments(pricing.grandTotal, payments);
    if (!paymentCheck.isValid) {
      throw new Error(paymentCheck.error || "Invalid payment split.");
    }
  }

  const isOnlineEwallet =
    input.source === "WEB" &&
    pricing.grandTotal > 0 &&
    payments.some((p) => ["GCASH", "MAYA", "QR_PH"].includes(p.method));
  if (isOnlineEwallet) {
    const missingRef = payments.some(
      (p) =>
        ["GCASH", "MAYA", "QR_PH"].includes(p.method) &&
        (!p.referenceNo || p.referenceNo.trim().length < 4)
    );
    if (missingRef) {
      throw new Error(
        "GCash / Maya / QR PH orders require a valid reference number (min 4 characters)."
      );
    }
  }

  const initialStatus: OrderRecord["status"] = isOnlineEwallet
    ? "PENDING_VERIFICATION"
    : "NEW";
  const initialPaymentStatus: OrderRecord["paymentStatus"] =
    pricing.grandTotal <= 0 || (input.source === "POS" && !isChargingToTab)
      ? "PAID"
      : "UNPAID";
  const shouldDeductBom = !isChargingToTab && !isOnlineEwallet;
  const shouldIssueWifi =
    initialPaymentStatus === "PAID" &&
    pricing.grandTotal >= store.settings.wifiMinSpendPhp;

  // 7. Generate Sequential Ticket Code (#PG-043)
  store.orderSequence += 1;
  const orderCode = `PG-${String(store.orderSequence).padStart(3, "0")}`;
  const orderId = `ord-${Date.now()}`;

  // 8. Assign Unique 2-Hour Study Wi-Fi Voucher ONLY when PAID & >= ₱150
  let assignedWifiCode: string | undefined;
  if (shouldIssueWifi) {
    assignedWifiCode = assignUniqueWifiVoucher(store, orderId);
  }

  // 9. Update Customer Loyalty & 8-Cup Stamp Card (Paid-only stamp awarding)
  let linkedCustomerId: string | undefined;
  let stampsAwarded = 0;
  let cust = existingCust;
  if (!cust && input.customerPhone?.trim()) {
    const cleanPhone = input.customerPhone.trim();
    cust = {
      id: `cust-${Date.now()}`,
      phone: cleanPhone,
      name: input.customerName?.trim() || `Guest (${cleanPhone.slice(-4)})`,
      qrToken: `PG-LOYAL-${cleanPhone}`,
      pointsBalance: 0,
      stampCount: 0,
      lifetimeStamps: 0,
      freeDrinkVouchers: 0,
      studentStatus: "NONE",
      lifetimeSpend: 0,
      visitCount: 0,
      savedAddresses: [],
    };
    store.customers.push(cust);
  }

  if (cust) {
    linkedCustomerId = cust.id;
    const redeemedPts = input.loyaltyPointsToRedeem ?? 0;
    cust.pointsBalance = Math.max(
      0,
      cust.pointsBalance - redeemedPts + pricing.pointsEarned
    );
    cust.lifetimeSpend = roundPhp(cust.lifetimeSpend + pricing.grandTotal);
    cust.visitCount += 1;
    if (shouldRedeemVoucher) {
      cust.freeDrinkVouchers = Math.max(0, cust.freeDrinkVouchers - 1);
    }
    if (initialPaymentStatus === "PAID") {
      const cupsEarned = countEligibleStampDrinks(
        resolvedItems,
        shouldRedeemVoucher
      );
      if (cupsEarned > 0) {
        const progress = calculateStampProgress(cust.stampCount, cupsEarned);
        cust.stampCount = progress.nextStampCount;
        cust.lifetimeStamps += cupsEarned;
        cust.freeDrinkVouchers += progress.unlockedVouchers;
        stampsAwarded = cupsEarned;
      }
    }
  }

  // 10. Link to Open Tab if applicable
  let resolvedTableCode = input.tableCode;
  if (input.tabId) {
    const tab = store.openTabs.find((t) => t.id === input.tabId);
    if (tab) {
      tab.orderIds.push(orderId);
      resolvedTableCode = tab.tableCode;
    }
  }

  // 11. Update Active Shift Expected Cash only when actually PAID in CASH
  if (activeShift && initialPaymentStatus === "PAID") {
    const cashNetAdded = payments
      .filter((p) => p.method === "CASH")
      .reduce((sum, p) => sum + p.amount, 0);
    activeShift.expectedCash = roundPhp(
      activeShift.expectedCash + cashNetAdded
    );
  }

  const maxPrepTime = Math.max(
    5,
    ...resolvedItems.map((i) => i.prepTimeMin + 4)
  );

  const newOrder: OrderRecord = {
    id: orderId,
    orderCode,
    clientOrderUuid: input.clientOrderUuid,
    businessDate: bizDate,
    channel: input.channel,
    status: initialStatus,
    paymentStatus: initialPaymentStatus,
    requiresIdCheck,
    redeemedFreeDrinkVoucher: shouldRedeemVoucher,
    stampsAwarded,
    paymentProofUrl: input.paymentProofUrl,
    tabId: input.tabId,
    tableCode: resolvedTableCode,
    customerId: linkedCustomerId,
    customerName: input.customerName || cust?.name || "Walk-In Guest",
    customerPhone: input.customerPhone,
    cashierName: input.cashierName || "Bea Cruz (Head Barista)",
    promoCode: effectivePromoCode,
    curbsideInfo: input.curbsideInfo,
    deliveryInfo:
      input.channel === "DELIVERY" && input.deliveryInfo
        ? {
          label: input.deliveryInfo.label,
          zoneId: deliveryFeeCalc?.zone.id ?? input.deliveryInfo.zoneId,
          barangayZone:
            deliveryFeeCalc?.zone.name ??
            input.deliveryInfo.barangayZone ??
            "Lagro, QC",
          streetAddress: input.deliveryInfo.streetAddress,
          landmark: input.deliveryInfo.landmark,
          contactPhone: input.deliveryInfo.contactPhone,
          riderInstructions: input.deliveryInfo.riderInstructions,
          riderStatus: "RIDER_ASSIGNED",
          riderName: "Kuya Marco (Pager's Fleet)",
          riderVehicle: "Honda Click 125",
          riderPlate: "482-QCA",
          etaLabel: deliveryFeeCalc?.zone.etaLabel ?? "20–30 mins",
        }
        : undefined,
    deliveryFee: pricing.deliveryFee,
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
    estimatedCogs: bomResult.totalEstimatedCogsPhp,
    discountType: input.discountType ?? "REGULAR",
    scPwdIdNo: input.scPwdIdNo,
    scPwdName: input.scPwdName,
    totalPax: input.totalPax ?? 1,
    eligiblePax: input.eligiblePax ?? 1,
    wifiVoucherCode: assignedWifiCode,
    pointsEarned: pricing.pointsEarned,
    pointsRedeemed: input.loyaltyPointsToRedeem ?? 0,
    notes: input.notes,
    prepEtaMins: maxPrepTime + store.settings.busyModeExtraMins,
    bomDeducted: false,
    items: resolvedItems,
    payments: isChargingToTab ? [] : payments,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    createdHourPht: currentHourPht,
  };

  store.orders.unshift(newOrder);

  // Deduct BOM raw ingredients immediately only when order enters Kitchen/Barista (not awaiting verification)
  if (shouldDeductBom) {
    await deductBomAndAuto86ForOrder(newOrder, newOrder.cashierName);
  }

  // 12. Audit Log if SC/PWD or Manual Promo Discount Applied
  if (
    input.discountType === "SENIOR_CITIZEN" ||
    input.discountType === "PWD" ||
    pricing.totalDiscount > 0
  ) {
    store.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorId: input.cashierId,
      actorName: newOrder.cashierName,
      actorRole: input.actorRole || "CASHIER",
      approvedByManagerId: input.approvedByManagerId,
      approvedByManagerName: input.approvedByManagerName,
      action:
        input.discountType === "SENIOR_CITIZEN" || input.discountType === "PWD"
          ? "SC_PWD_DISCOUNT"
          : "PROMO_DISCOUNT",
      entityType: "Order",
      entityId: newOrder.orderCode,
      reason:
        input.discountType === "SENIOR_CITIZEN" || input.discountType === "PWD"
          ? `${input.discountType} Discount (${input.scPwdName} / ID: ${input.scPwdIdNo})`
          : `Applied Discount (Promo: ${input.promoCode || "Loyalty"})`,
      metadataJson: {
        orderCode: newOrder.orderCode,
        subtotal: newOrder.subtotal,
        discountTotal: newOrder.discountTotal,
        grandTotal: newOrder.grandTotal,
      },
      businessDate: bizDate,
      createdAt: now.toISOString(),
    });
  }

  await publishRealtimeEvent({
    type: initialStatus === "NEW" ? "ORDER_CREATED" : "ORDER_STATUS_UPDATED",
    timestamp: now.toISOString(),
    orderCode: newOrder.orderCode,
    orderId: newOrder.id,
    status: newOrder.status,
    message:
      initialStatus === "PENDING_VERIFICATION"
        ? `Online order #${newOrder.orderCode} awaiting cashier payment verification`
        : undefined,
  });

  return { order: newOrder, isDuplicateSync: false };
}

// ----------------------------------------------------------------------------
// 4. KDS STATION BUMPING & ATOMIC BOM STOCK DEDUCTION
// ----------------------------------------------------------------------------

export async function updateOrderStationStatus(params: {
  orderId: string;
  station: "BARISTA" | "KITCHEN" | "ALL";
  nextStatus: "NEW" | "PREPARING" | "READY" | "COMPLETED" | "VOIDED" | "REFUNDED";
  actorId?: string;
  actorName: string;
  actorRole?: AppRole;
  approvedByManagerId?: string;
  approvedByManagerName?: string;
  voidReason?: string;
}): Promise<OrderRecord> {
  const store = getStore();
  const order = store.orders.find(
    (o) => o.id === params.orderId || o.orderCode === params.orderId
  );
  if (!order) {
    throw new Error(`Order ${params.orderId} not found.`);
  }

  const nowIso = new Date().toISOString();
  const bizDate = getBusinessDateString(
    new Date(),
    store.settings.businessDayCutoffHour
  );

  if (params.nextStatus === "VOIDED" || params.nextStatus === "REFUNDED") {
    const prevStatus = order.status;
    order.status = "VOIDED";
    order.paymentStatus = "REFUNDED";
    order.updatedAt = nowIso;

    store.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorId: params.actorId,
      actorName: params.actorName,
      actorRole: params.actorRole ?? "SHIFT_MANAGER",
      approvedByManagerId: params.approvedByManagerId ?? params.actorId,
      approvedByManagerName: params.approvedByManagerName ?? params.actorName,
      action: params.nextStatus === "REFUNDED" ? "ORDER_REFUND" : "ORDER_VOID",
      entityType: "Order",
      entityId: order.orderCode,
      reason: params.voidReason || "Manager authorized void/refund",
      metadataJson: {
        previousStatus: prevStatus,
        grandTotal: order.grandTotal,
      },
      businessDate: bizDate,
      createdAt: nowIso,
    });

    await publishRealtimeEvent({
      type: "ORDER_STATUS_UPDATED",
      timestamp: nowIso,
      orderCode: order.orderCode,
      orderId: order.id,
      status: order.status,
    });
    return order;
  }

  // Update matching station items
  for (const item of order.items) {
    if (params.station === "ALL" || item.prepStation === params.station) {
      item.stationStatus = params.nextStatus;
      if (params.nextStatus === "PREPARING" && !item.startedAt) {
        item.startedAt = nowIso;
      } else if (params.nextStatus === "READY") {
        item.readyAt = nowIso;
      } else if (params.nextStatus === "COMPLETED") {
        item.completedAt = nowIso;
      }
    }
  }

  // Compute aggregate order status from all station items
  const allStatuses = order.items.map((i) => i.stationStatus);
  if (allStatuses.every((s) => s === "COMPLETED")) {
    order.status = "COMPLETED";
    order.completedAt = nowIso;
  } else if (
    allStatuses.every((s) => s === "READY" || s === "COMPLETED")
  ) {
    order.status = "READY";
  } else if (
    allStatuses.some(
      (s) => s === "PREPARING" || s === "READY" || s === "COMPLETED"
    )
  ) {
    order.status = "PREPARING";
  } else {
    order.status = "NEW";
  }

  order.updatedAt = nowIso;

  // Fallback BOM Auto-Deduction if not yet deducted (e.g., seeded/unpaid tab orders)
  if (
    (order.status === "READY" || order.status === "COMPLETED") &&
    !order.bomDeducted
  ) {
    await deductBomAndAuto86ForOrder(order, params.actorName);
  }

  await publishRealtimeEvent({
    type: "ORDER_STATUS_UPDATED",
    timestamp: nowIso,
    orderCode: order.orderCode,
    orderId: order.id,
    status: order.status,
    station: params.station,
  });

  return order;
}

// ----------------------------------------------------------------------------
// 5. 2ND-FLOOR CURBSIDE CHECK-IN ("I'M OUTSIDE — BRING ORDER DOWN")
// ----------------------------------------------------------------------------

export async function triggerCurbsideArrival(
  orderCode: string
): Promise<OrderRecord> {
  const store = getStore();
  const order = store.orders.find(
    (o) => o.orderCode.toUpperCase() === orderCode.trim().toUpperCase()
  );
  if (!order) {
    throw new Error(`Order ${orderCode} not found.`);
  }

  const nowIso = new Date().toISOString();
  order.curbsideArrivedAt = nowIso;
  order.updatedAt = nowIso;

  await publishRealtimeEvent({
    type: "CURBSIDE_ARRIVED",
    timestamp: nowIso,
    orderCode: order.orderCode,
    orderId: order.id,
    curbsideInfo: {
      vehicleModel: order.curbsideInfo?.vehicleModel || "Customer Vehicle",
      vehicleColor: order.curbsideInfo?.vehicleColor || "Unspecified",
      plateNumber: order.curbsideInfo?.plateNumber || "N/A",
      customerName: order.customerName,
    },
    message: `🚗 CURBSIDE ARRIVAL: #${order.orderCode} (${order.curbsideInfo?.vehicleColor || ""
      } ${order.curbsideInfo?.vehicleModel || "Car"} • Plate ${order.curbsideInfo?.plateNumber || "N/A"
      }) is waiting downstairs at GV Square!`,
  });

  return order;
}

export async function updateDeliveryRiderStatus(params: {
  orderCode: string;
  riderStatus:
  | "FINDING_RIDER"
  | "RIDER_ASSIGNED"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED";
  actorName: string;
}): Promise<OrderRecord> {
  const store = getStore();
  const order = store.orders.find(
    (o) => o.orderCode.toUpperCase() === params.orderCode.trim().toUpperCase()
  );
  if (!order) {
    throw new Error(`Order ${params.orderCode} not found.`);
  }
  if (!order.deliveryInfo) {
    throw new Error(`Order #${order.orderCode} is not a Delivery order.`);
  }

  const nowIso = new Date().toISOString();
  order.deliveryInfo.riderStatus = params.riderStatus;
  order.updatedAt = nowIso;

  if (params.riderStatus === "OUT_FOR_DELIVERY" && order.status !== "COMPLETED") {
    order.status = "READY";
    for (const item of order.items) {
      item.stationStatus = "READY";
      if (!item.readyAt) item.readyAt = nowIso;
    }
  } else if (params.riderStatus === "DELIVERED") {
    order.status = "COMPLETED";
    order.completedAt = nowIso;
    for (const item of order.items) {
      item.stationStatus = "COMPLETED";
      if (!item.completedAt) item.completedAt = nowIso;
    }
  }

  await publishRealtimeEvent({
    type: "ORDER_STATUS_UPDATED",
    timestamp: nowIso,
    orderCode: order.orderCode,
    orderId: order.id,
    status: order.status,
    message: `Delivery #${order.orderCode} rider status: ${params.riderStatus}`,
  });

  return order;
}

export function assignUniqueWifiVoucher(
  store: ReturnType<typeof getStore>,
  orderId: string
): string {
  const freeVoucher = store.wifiVouchers.find((v) => !v.isUsed);
  if (freeVoucher) {
    freeVoucher.isUsed = true;
    freeVoucher.assignedOrderId = orderId;
    return freeVoucher.code;
  }
  const generatedCode = `PG-WIFI-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
  store.wifiVouchers.push({
    id: `wifi-${Date.now()}`,
    code: generatedCode,
    durationMinutes: 120,
    batchName: "Study Hub 2-Hr Pool",
    isUsed: true,
    assignedOrderId: orderId,
  });
  return generatedCode;
}

export async function verifyOrderPayment(params: {
  orderCode: string;
  action: "APPROVE_PAYMENT" | "MARK_CASH_PAID" | "REJECT_PAYMENT";
  actorId?: string;
  actorName: string;
  actorRole: AppRole;
  reason?: string;
}): Promise<OrderRecord> {
  const store = getStore();
  const order = store.orders.find(
    (o) =>
      o.orderCode.toUpperCase() === params.orderCode.trim().toUpperCase() ||
      o.id === params.orderCode
  );
  if (!order) {
    throw new Error(`Order ${params.orderCode} not found.`);
  }

  const nowIso = new Date().toISOString();
  const bizDate = getBusinessDateString(
    new Date(),
    store.settings.businessDayCutoffHour
  );

  if (params.action === "APPROVE_PAYMENT") {
    if (order.status !== "PENDING_VERIFICATION") {
      throw new Error(`Order #${order.orderCode} is not pending verification.`);
    }
    order.status = "NEW";
    order.paymentStatus = "PAID";
    order.updatedAt = nowIso;
    for (const item of order.items) {
      item.stationStatus = "NEW";
    }
    await deductBomAndAuto86ForOrder(order, params.actorName);
    if (
      order.grandTotal >= store.settings.wifiMinSpendPhp &&
      !order.wifiVoucherCode
    ) {
      order.wifiVoucherCode = assignUniqueWifiVoucher(store, order.id);
    }

    if (order.customerId && (order.stampsAwarded ?? 0) === 0) {
      const cust = store.customers.find((c) => c.id === order.customerId);
      const cupsEarned = countEligibleStampDrinks(
        order.items,
        Boolean(order.redeemedFreeDrinkVoucher)
      );
      if (cust && cupsEarned > 0) {
        const progress = calculateStampProgress(cust.stampCount, cupsEarned);
        cust.stampCount = progress.nextStampCount;
        cust.lifetimeStamps += cupsEarned;
        cust.freeDrinkVouchers += progress.unlockedVouchers;
        order.stampsAwarded = cupsEarned;
      }
    }

    store.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorId: params.actorId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: "PAYMENT_VERIFIED",
      entityType: "Order",
      entityId: order.orderCode,
      reason:
        params.reason ||
        `Approved online e-wallet payment for #${order.orderCode}`,
      metadataJson: {
        orderCode: order.orderCode,
        grandTotal: order.grandTotal,
        wifiVoucherCode: order.wifiVoucherCode,
      },
      businessDate: bizDate,
      createdAt: nowIso,
    });

    await publishRealtimeEvent({
      type: "ORDER_CREATED",
      timestamp: nowIso,
      orderCode: order.orderCode,
      orderId: order.id,
      status: order.status,
    });
    return order;
  }

  if (params.action === "MARK_CASH_PAID") {
    order.paymentStatus = "PAID";
    order.updatedAt = nowIso;
    const activeShift = store.shifts.find((s) => s.status === "OPEN");
    if (activeShift) {
      const cashAdded = (order.payments || [])
        .filter((p) => p.method === "CASH")
        .reduce((sum, p) => sum + p.amount, 0);
      activeShift.expectedCash = roundPhp(
        activeShift.expectedCash + (cashAdded || order.grandTotal)
      );
    }
    if (
      order.grandTotal >= store.settings.wifiMinSpendPhp &&
      !order.wifiVoucherCode
    ) {
      order.wifiVoucherCode = assignUniqueWifiVoucher(store, order.id);
    }

    if (order.customerId && (order.stampsAwarded ?? 0) === 0) {
      const cust = store.customers.find((c) => c.id === order.customerId);
      const cupsEarned = countEligibleStampDrinks(
        order.items,
        Boolean(order.redeemedFreeDrinkVoucher)
      );
      if (cust && cupsEarned > 0) {
        const progress = calculateStampProgress(cust.stampCount, cupsEarned);
        cust.stampCount = progress.nextStampCount;
        cust.lifetimeStamps += cupsEarned;
        cust.freeDrinkVouchers += progress.unlockedVouchers;
        order.stampsAwarded = cupsEarned;
      }
    }

    store.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorId: params.actorId,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: "CASH_COLLECTED",
      entityType: "Order",
      entityId: order.orderCode,
      reason: params.reason || `Collected cash payment for #${order.orderCode}`,
      metadataJson: {
        orderCode: order.orderCode,
        grandTotal: order.grandTotal,
        wifiVoucherCode: order.wifiVoucherCode,
      },
      businessDate: bizDate,
      createdAt: nowIso,
    });

    await publishRealtimeEvent({
      type: "ORDER_STATUS_UPDATED",
      timestamp: nowIso,
      orderCode: order.orderCode,
      orderId: order.id,
      status: order.status,
    });
    return order;
  }

  // REJECT_PAYMENT
  order.status = "CANCELLED";
  order.paymentStatus = "UNPAID";
  order.updatedAt = nowIso;
  store.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: "PAYMENT_REJECTED",
    entityType: "Order",
    entityId: order.orderCode,
    reason:
      params.reason ||
      `Rejected online payment reference for #${order.orderCode}`,
    metadataJson: { orderCode: order.orderCode },
    businessDate: bizDate,
    createdAt: nowIso,
  });
  await publishRealtimeEvent({
    type: "ORDER_STATUS_UPDATED",
    timestamp: nowIso,
    orderCode: order.orderCode,
    orderId: order.id,
    status: order.status,
  });
  return order;
}

// ----------------------------------------------------------------------------
// 6. OPEN TABS & STUDY-HUB BORROWED AMENITIES
// ----------------------------------------------------------------------------

export async function createOpenTab(params: {
  tableId: string;
  customerName: string;
  customerPhone?: string;
  borrowedAmenities?: string[];
  openedByName: string;
}): Promise<OpenTabRecord> {
  const store = getStore();
  const table = store.tables.find(
    (t) => t.id === params.tableId || t.code === params.tableId
  );
  if (!table) {
    throw new Error("Selected table/zone not found.");
  }

  const nowIso = new Date().toISOString();
  const bizDate = getBusinessDateString(
    new Date(),
    store.settings.businessDayCutoffHour
  );

  const newTab: OpenTabRecord = {
    id: `tab-${Date.now()}`,
    tableId: table.id,
    tableCode: table.code,
    tableName: table.name,
    zone: table.zone,
    customerName: params.customerName.trim(),
    customerPhone: params.customerPhone?.trim(),
    borrowedAmenities: (params.borrowedAmenities ?? []).map((name, i) => ({
      id: `am-${Date.now()}-${i}`,
      name,
      borrowedAt: nowIso,
      returned: false,
    })),
    status: "OPEN",
    businessDate: bizDate,
    openedByName: params.openedByName,
    createdAt: nowIso,
    orderIds: [],
  };

  store.openTabs.unshift(newTab);
  return newTab;
}

export async function updateTabAmenities(params: {
  tabId: string;
  amenityName?: string;
  toggleReturnAmenityId?: string;
}): Promise<OpenTabRecord> {
  const store = getStore();
  const tab = store.openTabs.find((t) => t.id === params.tabId);
  if (!tab) throw new Error("Open Tab not found.");

  if (params.amenityName?.trim()) {
    tab.borrowedAmenities.push({
      id: `am-${Date.now()}`,
      name: params.amenityName.trim(),
      borrowedAt: new Date().toISOString(),
      returned: false,
    });
  }

  if (params.toggleReturnAmenityId) {
    const am = tab.borrowedAmenities.find(
      (a) => a.id === params.toggleReturnAmenityId
    );
    if (am) {
      am.returned = !am.returned;
    }
  }

  return tab;
}

export async function settleOpenTab(params: {
  tabId: string;
  payments: SplitPaymentEntry[];
  confirmAmenitiesReturned: boolean;
  actorName: string;
}): Promise<{ tab: OpenTabRecord; settledOrders: OrderRecord[] }> {
  const store = getStore();
  const tab = store.openTabs.find((t) => t.id === params.tabId);
  if (!tab) throw new Error("Open Tab not found.");

  const unreturned = tab.borrowedAmenities.filter((a) => !a.returned);
  if (unreturned.length > 0 && !params.confirmAmenitiesReturned) {
    throw new Error(
      `Please collect borrowed study-hub amenities before closing tab: ${unreturned
        .map((a) => a.name)
        .join(", ")}`
    );
  }

  for (const am of tab.borrowedAmenities) {
    am.returned = true;
  }

  const tabOrders = store.orders.filter(
    (o) => o.tabId === tab.id && o.status !== "VOIDED"
  );
  const totalTabDue = roundPhp(
    tabOrders
      .filter((o) => o.paymentStatus !== "PAID")
      .reduce((sum, o) => sum + o.grandTotal, 0)
  );

  if (totalTabDue > 0) {
    const check = validateSplitPayments(totalTabDue, params.payments);
    if (!check.isValid) {
      throw new Error(check.error || "Payment does not cover Open Tab balance.");
    }
  }

  const nowIso = new Date().toISOString();
  tab.status = "SETTLED";
  tab.closedAt = nowIso;

  for (const ord of tabOrders) {
    if (ord.paymentStatus !== "PAID") {
      ord.paymentStatus = "PAID";
      ord.payments = params.payments;
      ord.updatedAt = nowIso;
      await deductBomAndAuto86ForOrder(ord, params.actorName);
    }
  }

  // Update active shift expected cash
  const activeShift = store.shifts.find((s) => s.status === "OPEN");
  if (activeShift) {
    const cashAdded = params.payments
      .filter((p) => p.method === "CASH")
      .reduce((sum, p) => sum + p.amount, 0);
    activeShift.expectedCash = roundPhp(activeShift.expectedCash + cashAdded);
  }

  return { tab, settledOrders: tabOrders };
}

// ----------------------------------------------------------------------------
// 7. INGREDIENT RESTOCK & WASTE / SPOILAGE / DIAL-IN LOGGING
// ----------------------------------------------------------------------------

export async function recordStockAdjustment(params: {
  ingredientId: string;
  type:
  | "RESTOCK"
  | "WASTE"
  | "SPOILAGE"
  | "DIAL_IN"
  | "STAFF_MEAL"
  | "ADJUSTMENT";
  quantity: number; // Positive number; automatically negated for WASTE/SPOILAGE/DIAL_IN/STAFF_MEAL
  unitCost?: number;
  reason: string;
  actorId?: string;
  actorName: string;
  actorRole: AppRole;
  approvedByManagerId?: string;
  approvedByManagerName?: string;
}) {
  const store = getStore();
  const ing = store.ingredients.find((i) => i.id === params.ingredientId);
  if (!ing) throw new Error("Ingredient not found.");
  if (!params.reason.trim()) {
    throw new Error("A mandatory reason code is required for stock logs.");
  }

  const isDeduction =
    params.type === "WASTE" ||
    params.type === "SPOILAGE" ||
    params.type === "DIAL_IN" ||
    params.type === "STAFF_MEAL";

  const delta = isDeduction
    ? -Math.abs(params.quantity)
    : params.type === "RESTOCK"
      ? Math.abs(params.quantity)
      : params.quantity;

  const beforeStock = ing.currentStock;
  ing.currentStock = Math.max(
    0,
    Math.round((ing.currentStock + delta) * 1000) / 1000
  );
  if (params.unitCost && params.unitCost > 0) {
    ing.unitCost = params.unitCost;
  }

  const nowIso = new Date().toISOString();
  const bizDate = getBusinessDateString(
    new Date(),
    store.settings.businessDayCutoffHour
  );

  const tx: StockTransactionRecord = {
    id: `stx-${Date.now()}`,
    ingredientId: ing.id,
    ingredientName: ing.name,
    unit: ing.unit,
    type: params.type,
    quantityDelta: delta,
    balanceAfter: ing.currentStock,
    unitCost: ing.unitCost,
    reason: params.reason.trim(),
    actorName: params.actorName,
    businessDate: bizDate,
    createdAt: nowIso,
  };

  store.stockTransactions.unshift(tx);

  store.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    approvedByManagerId: params.approvedByManagerId,
    approvedByManagerName: params.approvedByManagerName,
    action: `STOCK_${params.type}`,
    entityType: "Ingredient",
    entityId: ing.sku,
    reason: `${ing.name}: ${delta > 0 ? `+${delta}` : delta}${ing.unit} (${params.reason
      })`,
    metadataJson: {
      ingredientName: ing.name,
      beforeStock,
      afterStock: ing.currentStock,
      unitCost: ing.unitCost,
    },
    businessDate: bizDate,
    createdAt: nowIso,
  });

  await syncIngredientZeroStockToMenu();

  return { ingredient: ing, transaction: tx };
}

// ----------------------------------------------------------------------------
// 8. SHIFTS, PETTY CASH & X/Z-READING RECONCILIATION BY `businessDate`
// ----------------------------------------------------------------------------

export function getShiftReadingReport(businessDate?: string) {
  const store = getStore();
  const targetBizDate =
    businessDate ||
    getBusinessDateString(new Date(), store.settings.businessDayCutoffHour);

  const dayOrders = store.orders.filter(
    (o) => o.businessDate === targetBizDate && o.status !== "VOIDED"
  );
  const voidedOrders = store.orders.filter(
    (o) => o.businessDate === targetBizDate && o.status === "VOIDED"
  );

  const paymentBreakdown: Record<
    "CASH" | "GCASH" | "MAYA" | "QR_PH" | "CARD",
    number
  > = {
    CASH: 0,
    GCASH: 0,
    MAYA: 0,
    QR_PH: 0,
    CARD: 0,
  };

  for (const ord of dayOrders) {
    if (ord.paymentStatus === "PAID") {
      for (const p of ord.payments) {
        paymentBreakdown[p.method] = roundPhp(
          paymentBreakdown[p.method] + p.amount
        );
      }
    }
  }

  const dayMovements = store.cashMovements.filter(
    (m) => m.businessDate === targetBizDate
  );
  const cashInTotal = roundPhp(
    dayMovements
      .filter((m) => m.type === "CASH_IN")
      .reduce((s, m) => s + m.amount, 0)
  );
  const pettyCashOutTotal = roundPhp(
    dayMovements
      .filter((m) => m.type === "PETTY_CASH_OUT")
      .reduce((s, m) => s + m.amount, 0)
  );

  const shift =
    store.shifts.find((s) => s.businessDate === targetBizDate) ||
    store.shifts[0];
  const openingCash = shift?.openingCash ?? 5000;
  const expectedCash = roundPhp(
    openingCash + paymentBreakdown.CASH + cashInTotal - pettyCashOutTotal
  );

  if (shift) {
    shift.expectedCash = expectedCash;
  }

  const grossSales = roundPhp(dayOrders.reduce((s, o) => s + o.subtotal, 0));
  const netSales = roundPhp(dayOrders.reduce((s, o) => s + o.grandTotal, 0));
  const totalVat = roundPhp(dayOrders.reduce((s, o) => s + o.vatAmount, 0));
  const totalVatExempt = roundPhp(
    dayOrders.reduce((s, o) => s + o.vatExemptSales, 0)
  );
  const totalScPwdDiscount = roundPhp(
    dayOrders.reduce(
      (s, o) => s + o.vatExemptionDiscount + o.scPwdStatutoryDiscount,
      0
    )
  );
  const totalPromoDiscount = roundPhp(
    dayOrders.reduce(
      (s, o) => s + o.promoDiscountAmount + o.loyaltyDiscountAmount,
      0
    )
  );

  return {
    businessDate: targetBizDate,
    cutoffHourPht: store.settings.businessDayCutoffHour,
    shift,
    cashMovements: dayMovements,
    summary: {
      orderCount: dayOrders.length,
      voidCount: voidedOrders.length,
      grossSales,
      netSales,
      totalVat,
      totalVatExempt,
      totalScPwdDiscount,
      totalPromoDiscount,
      openingCash,
      cashSales: paymentBreakdown.CASH,
      cashInTotal,
      pettyCashOutTotal,
      expectedCash,
      actualCash: shift?.actualCash ?? null,
      variance: shift?.variance ?? null,
      paymentBreakdown,
    },
  };
}

export async function recordCashMovement(params: {
  type: "CASH_IN" | "PETTY_CASH_OUT";
  amount: number;
  reason: string;
  actorId?: string;
  actorName: string;
  actorRole?: AppRole;
  approvedByManagerId?: string;
  approvedByName?: string;
}) {
  const store = getStore();
  const activeShift = store.shifts.find((s) => s.status === "OPEN");
  if (!activeShift) {
    throw new Error("No open shift found. Please open a shift first.");
  }

  const nowIso = new Date().toISOString();
  const movement: CashMovementRecord = {
    id: `cm-${Date.now()}`,
    shiftId: activeShift.id,
    businessDate: activeShift.businessDate,
    type: params.type,
    amount: roundPhp(params.amount),
    reason: params.reason.trim(),
    actorName: params.actorName,
    approvedByName: params.approvedByName || "Marco Santos (Shift Mgr)",
    createdAt: nowIso,
  };

  store.cashMovements.unshift(movement);

  store.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole || "SHIFT_MANAGER",
    approvedByManagerId: params.approvedByManagerId ?? params.actorId,
    approvedByManagerName: params.approvedByName || "Marco Santos (Shift Mgr)",
    action: "CASH_MOVEMENT",
    entityType: "Shift",
    entityId: activeShift.id,
    reason: `${params.type}: ₱${params.amount.toFixed(2)} — ${params.reason}`,
    metadataJson: { ...movement },
    businessDate: activeShift.businessDate,
    createdAt: nowIso,
  });

  return getShiftReadingReport(activeShift.businessDate);
}

export async function closeShiftWithZReading(params: {
  actualCash: number;
  notes?: string;
  denominationJson?: Record<string, number>;
  actorId?: string;
  actorName: string;
  actorRole?: AppRole;
}) {
  const store = getStore();
  const report = getShiftReadingReport();
  const shift = report.shift;
  if (!shift) throw new Error("Shift not found.");

  const nowIso = new Date().toISOString();
  shift.actualCash = roundPhp(params.actualCash);
  shift.variance = roundPhp(shift.actualCash - report.summary.expectedCash);
  shift.closedByName = params.actorName;
  shift.closedAt = nowIso;
  shift.status = "CLOSED";
  if (params.notes) shift.notes = params.notes;
  if (params.denominationJson) shift.denominationJson = params.denominationJson;

  store.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole || "SHIFT_MANAGER",
    action: "Z_READING_CLOSE",
    entityType: "Shift",
    entityId: shift.id,
    reason: `Z-Reading Finalized for Business Date ${shift.businessDate
      } (Variance: ₱${shift.variance.toFixed(2)})`,
    metadataJson: {
      expectedCash: report.summary.expectedCash,
      actualCash: shift.actualCash,
      variance: shift.variance,
    },
    businessDate: shift.businessDate,
    createdAt: nowIso,
  });

  return getShiftReadingReport(shift.businessDate);
}

export async function openNewShift(params: {
  openingCash: number;
  notes?: string;
  actorName: string;
}) {
  const store = getStore();
  const bizDate = getBusinessDateString(
    new Date(),
    store.settings.businessDayCutoffHour
  );
  const existingOpen = store.shifts.find((s) => s.status === "OPEN");
  if (existingOpen) {
    existingOpen.status = "CLOSED";
    existingOpen.closedAt = new Date().toISOString();
  }

  const newShift: ShiftRecord = {
    id: `shift-${Date.now()}`,
    businessDate: bizDate,
    openedByName: params.actorName,
    openingCash: roundPhp(params.openingCash),
    expectedCash: roundPhp(params.openingCash),
    notes: params.notes || "9:00 AM – 3:00 AM Operational Shift",
    status: "OPEN",
    openedAt: new Date().toISOString(),
  };

  store.shifts.unshift(newShift);
  return getShiftReadingReport(bizDate);
}

// ----------------------------------------------------------------------------
// 9. OWNER ANALYTICS DASHBOARD (DAYTIME VS. LATE-NIGHT 10 PM – 3 AM RUSH)
// ----------------------------------------------------------------------------

export function getAnalyticsDashboard() {
  const store = getStore();
  const bizDate = getBusinessDateString(
    new Date(),
    store.settings.businessDayCutoffHour
  );
  const validOrders = store.orders.filter((o) => o.status !== "VOIDED");

  const totalRevenue = roundPhp(
    validOrders.reduce((s, o) => s + o.grandTotal, 0)
  );
  const totalEstimatedCogs = roundPhp(
    validOrders.reduce((s, o) => s + o.estimatedCogs, 0)
  );
  const grossMarginPhp = roundPhp(totalRevenue - totalEstimatedCogs);
  const grossMarginPct =
    totalRevenue > 0 ? roundPhp((grossMarginPhp / totalRevenue) * 100) : 0;

  // Quick Pay vs Open Tab Average Ticket Size
  const tabOrders = validOrders.filter((o) => Boolean(o.tabId));
  const quickPayOrders = validOrders.filter((o) => !o.tabId);
  const avgTabTicket =
    tabOrders.length > 0
      ? roundPhp(
        tabOrders.reduce((s, o) => s + o.grandTotal, 0) / tabOrders.length
      )
      : 395;
  const avgQuickPayTicket =
    quickPayOrders.length > 0
      ? roundPhp(
        quickPayOrders.reduce((s, o) => s + o.grandTotal, 0) /
        quickPayOrders.length
      )
      : 265;

  // Hourly Sales Profile across Pager's 9:00 AM – 3:00 AM schedule
  const scheduleHours = [
    { hour: 9, label: "9 AM", period: "DAYTIME", baseSales: 1450 },
    { hour: 11, label: "11 AM", period: "DAYTIME", baseSales: 2180 },
    { hour: 13, label: "1 PM", period: "DAYTIME", baseSales: 2940 },
    { hour: 15, label: "3 PM", period: "DAYTIME", baseSales: 3420 },
    { hour: 17, label: "5 PM", period: "DAYTIME", baseSales: 3890 },
    { hour: 19, label: "7 PM", period: "EVENING", baseSales: 4750 },
    { hour: 21, label: "9 PM", period: "EVENING", baseSales: 5620 },
    { hour: 22, label: "10 PM", period: "LATE_NIGHT", baseSales: 6840 },
    { hour: 23, label: "11 PM", period: "LATE_NIGHT", baseSales: 7490 },
    { hour: 0, label: "12 AM", period: "LATE_NIGHT", baseSales: 6910 },
    { hour: 1, label: "1 AM", period: "LATE_NIGHT", baseSales: 5380 },
    { hour: 2, label: "2 AM", period: "LATE_NIGHT", baseSales: 3290 },
  ];

  const hourlySales = scheduleHours.map((slot) => {
    const liveDelta = validOrders
      .filter((o) => o.createdHourPht === slot.hour)
      .reduce((s, o) => s + o.grandTotal, 0);
    return {
      ...slot,
      salesPhp: roundPhp(slot.baseSales + liveDelta),
    };
  });

  // Top Items & Milk Swap Breakdown
  const itemCounts = new Map<
    string,
    { name: string; qty: number; revenue: number }
  >();
  let fullCreamCount = 18;
  let soyMilkCount = 11;
  let nonFatCount = 6;

  for (const ord of validOrders) {
    for (const item of ord.items) {
      const curr = itemCounts.get(item.productName) || {
        name: item.productName,
        qty: 0,
        revenue: 0,
      };
      curr.qty += item.quantity;
      curr.revenue = roundPhp(curr.revenue + item.lineTotal);
      itemCounts.set(item.productName, curr);

      for (const mod of item.modifiers) {
        if (mod.modifierId === "mod-milk-soy") soyMilkCount += item.quantity;
        else if (mod.modifierId === "mod-milk-nonfat")
          nonFatCount += item.quantity;
        else if (mod.modifierId === "mod-milk-full")
          fullCreamCount += item.quantity;
      }
    }
  }

  // Channel mix
  const channelMix = [
    { channel: "DINE_IN", label: "Indoor Study Lounge", count: 24 + validOrders.filter((o) => o.channel === "DINE_IN").length },
    { channel: "OUTDOOR", label: "Outdoor Al-Fresco", count: 11 + validOrders.filter((o) => o.channel === "OUTDOOR").length },
    { channel: "CURBSIDE", label: "2nd-Flr Curbside Run", count: 7 + validOrders.filter((o) => o.channel === "CURBSIDE").length },
    { channel: "IN_STORE_PICKUP", label: "Web Pre-Order Pickup", count: 9 + validOrders.filter((o) => o.channel === "IN_STORE_PICKUP").length },
    { channel: "TAKEOUT", label: "Counter Takeout", count: 8 + validOrders.filter((o) => o.channel === "TAKEOUT").length },
  ];

  const lowStockIngredients = store.ingredients.filter(
    (i) => i.currentStock <= i.reorderThreshold
  );

  return {
    businessDate: bizDate,
    kpis: {
      liveSessionRevenue: totalRevenue,
      liveSessionCogs: totalEstimatedCogs,
      grossMarginPhp,
      grossMarginPct,
      avgTabTicket,
      avgQuickPayTicket,
      openTabsCount: store.openTabs.filter((t) => t.status === "OPEN").length,
      lowStockCount: lowStockIngredients.length,
    },
    hourlySales,
    topItems: Array.from(itemCounts.values()).sort(
      (a, b) => b.revenue - a.revenue
    ),
    milkSwapMix: [
      { label: "Full-Cream Milk (Default)", count: fullCreamCount },
      { label: "Japanese Barista Soy Milk (+₱35)", count: soyMilkCount },
      { label: "Non-Fat Skim Milk (+₱20)", count: nonFatCount },
    ],
    channelMix,
    lowStockIngredients,
  };
}

// ----------------------------------------------------------------------------
// 10. PARKED / HELD ORDERS, MENU PRICE EDITOR & STAFF ADMIN
// ----------------------------------------------------------------------------

export function listParkedOrders(): ParkedOrderRecord[] {
  return getStore().parkedOrders;
}

export function parkOrder(
  input: Omit<ParkedOrderRecord, "id" | "createdAt">
): ParkedOrderRecord {
  const store = getStore();
  const parked: ParkedOrderRecord = {
    ...input,
    id: `park-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  store.parkedOrders.unshift(parked);
  return parked;
}

export function deleteParkedOrder(id: string): boolean {
  const store = getStore();
  const prevLen = store.parkedOrders.length;
  store.parkedOrders = store.parkedOrders.filter((p) => p.id !== id);
  return store.parkedOrders.length < prevLen;
}

export async function updateVariantPrice(params: {
  variantId: string;
  newPrice: number;
  actorId?: string;
  actorName: string;
  actorRole: AppRole;
}) {
  const store = getStore();
  const bizDate = getBusinessDateString(
    new Date(),
    store.settings.businessDayCutoffHour
  );

  let updatedLabel = params.variantId;
  let oldPrice = 0;

  for (const prod of store.products) {
    const v = prod.variants.find((vr) => vr.id === params.variantId);
    if (v) {
      oldPrice = v.price;
      v.price = roundPhp(params.newPrice);
      updatedLabel = `${prod.name} (${v.label})`;
      break;
    }
  }

  store.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: "PRICE_UPDATE",
    entityType: "ProductVariant",
    entityId: params.variantId,
    reason: `Updated price for ${updatedLabel}: ₱${oldPrice.toFixed(
      2
    )} → ₱${params.newPrice.toFixed(2)}`,
    metadataJson: { before: oldPrice, after: params.newPrice },
    businessDate: bizDate,
    createdAt: new Date().toISOString(),
  });

  safeRevalidateMenuTag();
  await publishRealtimeEvent({
    type: "CATALOG_86_UPDATED",
    timestamp: new Date().toISOString(),
    itemId: params.variantId,
    message: `Price updated for ${updatedLabel}`,
  });

  return getCatalogSnapshot();
}

export async function updateProductImage(params: {
  productId: string;
  imageUrl?: string;
  actorId?: string;
  actorName: string;
  actorRole: AppRole;
}) {
  const store = getStore();
  const bizDate = getBusinessDateString(
    new Date(),
    store.settings.businessDayCutoffHour
  );

  const normalized = params.imageUrl?.trim() || undefined;
  let productName = params.productId;
  let beforeUrl: string | undefined;

  const prod = store.products.find((p) => p.id === params.productId);
  if (!prod) {
    throw new Error(`Product ${params.productId} not found.`);
  }
  productName = prod.name;
  beforeUrl = prod.imageUrl;
  prod.imageUrl = normalized;

  store.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: "IMAGE_UPDATE",
    entityType: "Product",
    entityId: params.productId,
    reason: `Updated photo URL for ${productName}`,
    metadataJson: { before: beforeUrl ?? null, after: normalized ?? null },
    businessDate: bizDate,
    createdAt: new Date().toISOString(),
  });

  safeRevalidateMenuTag();
  await publishRealtimeEvent({
    type: "CATALOG_86_UPDATED",
    timestamp: new Date().toISOString(),
    itemId: params.productId,
    message: `Image updated for ${productName}`,
  });

  return getCatalogSnapshot();
}

export async function createProductWithVariant(params: {
  categoryId: string;
  name: string;
  description: string;
  imageUrl?: string;
  price: number;
  size: "S" | "M" | "L" | "REGULAR";
  temp: "HOT" | "ICED" | "BLENDED" | "NA";
  prepStation: "BARISTA" | "KITCHEN";
  prepTimeMin: number;
  dietaryTags: string[];
  actorId?: string;
  actorName: string;
  actorRole: AppRole;
}) {
  const store = getStore();
  const bizDate = getBusinessDateString(
    new Date(),
    store.settings.businessDayCutoffHour
  );
  const ts = Date.now();
  const slug =
    params.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") +
    "-" +
    String(ts).slice(-4);
  const productId = `prod-${ts}`;
  const variantId = `var-${ts}`;

  const newProduct: SeedProduct = {
    id: productId,
    categoryId: params.categoryId,
    name: params.name.trim(),
    slug,
    description: params.description.trim(),
    imageUrl: params.imageUrl?.trim() || undefined,
    dietaryTags: params.dietaryTags,
    isFeatured: false,
    isAvailable: true,
    sortOrder: store.products.length + 1,
    modifierGroupIds:
      params.prepStation === "BARISTA"
        ? ["mg-milk-swap", "mg-extra-syrups", "mg-drink-addons"]
        : ["mg-food-addons"],
    variants: [
      {
        id: variantId,
        productId,
        sku: `CUSTOM-${String(ts).slice(-5)}`,
        label:
          params.temp === "NA"
            ? params.size
            : `${params.temp === "HOT" ? "Hot" : params.temp === "ICED" ? "Iced" : "Blended"} ${params.size}`,
        size: params.size,
        temp: params.temp,
        price: roundPhp(params.price),
        prepStation: params.prepStation,
        prepTimeMin: params.prepTimeMin,
        isAvailable: true,
      },
    ],
  };

  store.products.push(newProduct);

  store.auditLogs.unshift({
    id: `aud-${ts}`,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: "MENU_ITEM_CREATE",
    entityType: "Product",
    entityId: productId,
    reason: `Added new menu item: ${newProduct.name} (₱${params.price.toFixed(
      2
    )})`,
    metadataJson: { productId, variantId, price: params.price },
    businessDate: bizDate,
    createdAt: new Date().toISOString(),
  });

  safeRevalidateMenuTag();
  await publishRealtimeEvent({
    type: "CATALOG_86_UPDATED",
    timestamp: new Date().toISOString(),
    itemId: productId,
    message: `Added ${newProduct.name} to menu`,
  });

  return newProduct;
}

export function createStaffMember(params: {
  name: string;
  email: string;
  role: AppRole;
  pinPlain: string;
  passwordPlain?: string;
  actorId?: string;
  actorName: string;
}): SeedUser {
  const store = getStore();
  if (store.users.some((u) => u.email.toLowerCase() === params.email.toLowerCase())) {
    throw new Error("A staff account with this email already exists.");
  }
  if (store.users.some((u) => u.pinPlain === params.pinPlain && u.active)) {
    throw new Error("This 4-digit PIN is already assigned to another active staff member.");
  }

  const user: SeedUser = {
    id: `usr-${Date.now()}`,
    name: params.name.trim(),
    email: params.email.trim().toLowerCase(),
    role: params.role,
    passwordPlain: params.passwordPlain || "pagers2026",
    pinPlain: params.pinPlain,
    active: true,
  };
  store.users.push(user);

  const bizDate = getBusinessDateString(
    new Date(),
    store.settings.businessDayCutoffHour
  );
  store.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: "OWNER_ADMIN",
    action: "STAFF_CREATE",
    entityType: "User",
    entityId: user.id,
    reason: `Created ${user.role} account for ${user.name}`,
    metadataJson: { email: user.email, role: user.role },
    businessDate: bizDate,
    createdAt: new Date().toISOString(),
  });

  return user;
}

export function toggleStaffActive(params: {
  userId: string;
  actorId?: string;
  actorName: string;
}): SeedUser {
  const store = getStore();
  const user = store.users.find((u) => u.id === params.userId);
  if (!user) throw new Error("Staff member not found.");
  user.active = !user.active;

  const bizDate = getBusinessDateString(
    new Date(),
    store.settings.businessDayCutoffHour
  );
  store.auditLogs.unshift({
    id: `aud-${Date.now()}`,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: "OWNER_ADMIN",
    action: "STAFF_STATUS_TOGGLE",
    entityType: "User",
    entityId: user.id,
    reason: `Marked ${user.name} (${user.role}) as ${user.active ? "ACTIVE" : "DISABLED"
      }`,
    metadataJson: { active: user.active },
    businessDate: bizDate,
    createdAt: new Date().toISOString(),
  });

  return user;
}
