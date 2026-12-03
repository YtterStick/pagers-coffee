import { NextRequest, NextResponse } from "next/server";
import { getAnalyticsDashboard, getStore } from "@/lib/store";
import { requireStaffRole } from "@/lib/api-auth";
import { isLiveDatabaseConfigured, prisma } from "@/lib/db";
import {
  getBusinessDateObject,
  getBusinessDateString,
  getManilaTimeParts,
} from "@/lib/business-date";
import { roundPhp } from "@/lib/ph-tax";

type RangeKey = "today" | "7d" | "all";

const CHANNEL_LABELS: Record<string, string> = {
  DINE_IN: "Indoor Study Lounge",
  OUTDOOR: "Outdoor Al-Fresco",
  CURBSIDE: "2nd-Flr Curbside Run",
  IN_STORE_PICKUP: "Web Pre-Order Pickup",
  TAKEOUT: "Counter Takeout",
  DELIVERY: "Local Delivery",
};

const SCHEDULE_BUCKETS: Array<{
  hour: number;
  matchHours: number[];
  label: string;
  period: "DAYTIME" | "EVENING" | "LATE_NIGHT";
}> = [
  { hour: 9, matchHours: [5, 6, 7, 8, 9, 10], label: "9 AM", period: "DAYTIME" },
  { hour: 11, matchHours: [11, 12], label: "11 AM", period: "DAYTIME" },
  { hour: 13, matchHours: [13, 14], label: "1 PM", period: "DAYTIME" },
  { hour: 15, matchHours: [15, 16], label: "3 PM", period: "DAYTIME" },
  { hour: 17, matchHours: [17, 18], label: "5 PM", period: "DAYTIME" },
  { hour: 19, matchHours: [19, 20], label: "7 PM", period: "EVENING" },
  { hour: 21, matchHours: [21], label: "9 PM", period: "EVENING" },
  { hour: 22, matchHours: [22], label: "10 PM", period: "LATE_NIGHT" },
  { hour: 23, matchHours: [23], label: "11 PM", period: "LATE_NIGHT" },
  { hour: 0, matchHours: [0], label: "12 AM", period: "LATE_NIGHT" },
  { hour: 1, matchHours: [1], label: "1 AM", period: "LATE_NIGHT" },
  { hour: 2, matchHours: [2, 3, 4], label: "2 AM", period: "LATE_NIGHT" },
];

export async function GET(request: NextRequest) {
  const guard = await requireStaffRole(["OWNER_ADMIN"]);
  if ("errorResponse" in guard) return guard.errorResponse;

  const rangeParam = request.nextUrl.searchParams.get("range");
  const range: RangeKey =
    rangeParam === "7d" || rangeParam === "all" ? rangeParam : "today";

  if (!isLiveDatabaseConfigured()) {
    const store = getStore();
    const dashboard = getAnalyticsDashboard();
    return NextResponse.json({
      source: "memory",
      range,
      ...dashboard,
      kpis: {
        ...dashboard.kpis,
        orderCount: store.orders.filter((o) => o.status !== "VOIDED").length,
        avgTicket:
          store.orders.filter((o) => o.status !== "VOIDED").length > 0
            ? roundPhp(
                dashboard.kpis.liveSessionRevenue /
                  store.orders.filter((o) => o.status !== "VOIDED").length
              )
            : 0,
        tabOrderCount: store.orders.filter(
          (o) => o.status !== "VOIDED" && Boolean(o.tabId)
        ).length,
        quickPayOrderCount: store.orders.filter(
          (o) => o.status !== "VOIDED" && !o.tabId
        ).length,
        lateNightSharePct: 0,
        peakHourLabel: "11 PM",
        peakHourRevenue: 0,
        pendingVerificationCount: store.orders.filter(
          (o) => o.status === "PENDING_VERIFICATION"
        ).length,
        activeQueueCount: store.orders.filter((o) =>
          ["NEW", "PREPARING", "READY"].includes(o.status)
        ).length,
        totalInventoryValuePhp: roundPhp(
          store.ingredients.reduce(
            (s, i) => s + i.currentStock * i.unitCost,
            0
          )
        ),
      },
      recentOrders: store.orders
        .filter((o) => o.status !== "VOIDED")
        .slice(0, 8)
        .map((o) => ({
          orderCode: o.orderCode,
          channel: o.channel,
          status: o.status,
          paymentStatus: o.paymentStatus,
          grandTotal: o.grandTotal,
          customerName: o.customerName ?? "Walk-in Guest",
          createdAt: o.createdAt,
        })),
      auditLogs: store.auditLogs,
      users: store.users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        active: u.active,
      })),
    });
  }

  const now = new Date();
  const bizDateStr = getBusinessDateString(now, 5);
  const bizDateObj = getBusinessDateObject(now, 5);
  const sevenDaysAgo = new Date(bizDateObj);
  sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);

  const orderWhere =
    range === "today"
      ? { businessDate: bizDateObj, status: { not: "VOIDED" as const } }
      : range === "7d"
      ? {
          businessDate: { gte: sevenDaysAgo },
          status: { not: "VOIDED" as const },
        }
      : { status: { not: "VOIDED" as const } };

  const [
    orders,
    openTabsCount,
    pendingVerificationCount,
    activeQueueCount,
    ingredients,
    auditLogs,
    users,
  ] = await Promise.all([
    prisma.order.findMany({
      where: orderWhere,
      orderBy: { createdAt: "desc" },
      include: {
        items: {
          include: {
            modifiers: true,
          },
        },
      },
    }),
    prisma.openTab.count({ where: { status: "OPEN" } }),
    prisma.order.count({ where: { status: "PENDING_VERIFICATION" } }),
    prisma.order.count({
      where: { status: { in: ["NEW", "PREPARING", "READY"] } },
    }),
    prisma.ingredient.findMany({ orderBy: { name: "asc" } }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.user.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
      },
    }),
  ]);

  const liveSessionRevenue = roundPhp(
    orders.reduce((sum, o) => sum + Number(o.grandTotal), 0)
  );
  const liveSessionCogs = roundPhp(
    orders.reduce((sum, o) => sum + Number(o.estimatedCogs), 0)
  );
  const grossMarginPhp = roundPhp(liveSessionRevenue - liveSessionCogs);
  const grossMarginPct =
    liveSessionRevenue > 0
      ? roundPhp((grossMarginPhp / liveSessionRevenue) * 100)
      : 0;

  const tabOrders = orders.filter((o) => Boolean(o.tabId));
  const quickPayOrders = orders.filter((o) => !o.tabId);
  const avgTicket =
    orders.length > 0 ? roundPhp(liveSessionRevenue / orders.length) : 0;
  const avgTabTicket =
    tabOrders.length > 0
      ? roundPhp(
          tabOrders.reduce((s, o) => s + Number(o.grandTotal), 0) /
            tabOrders.length
        )
      : 0;
  const avgQuickPayTicket =
    quickPayOrders.length > 0
      ? roundPhp(
          quickPayOrders.reduce((s, o) => s + Number(o.grandTotal), 0) /
            quickPayOrders.length
        )
      : 0;

  // Hourly sales across Pager's 9:00 AM – 3:00 AM PHT operational schedule
  const hourlySales = SCHEDULE_BUCKETS.map((bucket) => {
    const bucketOrders = orders.filter((o) => {
      const phtHour = getManilaTimeParts(o.createdAt).hour;
      return bucket.matchHours.includes(phtHour);
    });
    const salesPhp = roundPhp(
      bucketOrders.reduce((s, o) => s + Number(o.grandTotal), 0)
    );
    return {
      hour: bucket.hour,
      label: bucket.label,
      period: bucket.period,
      salesPhp,
      ordersCount: bucketOrders.length,
    };
  });

  const lateNightRevenue = roundPhp(
    hourlySales
      .filter((h) => h.period === "LATE_NIGHT")
      .reduce((s, h) => s + h.salesPhp, 0)
  );
  const lateNightSharePct =
    liveSessionRevenue > 0
      ? roundPhp((lateNightRevenue / liveSessionRevenue) * 100)
      : 0;

  const peakBucket = hourlySales.reduce(
    (best, curr) => (curr.salesPhp > best.salesPhp ? curr : best),
    hourlySales[0]
  );

  // Top Items & Milk Swap Breakdown
  const itemCounts = new Map<
    string,
    { name: string; qty: number; revenue: number }
  >();
  let fullCreamCount = 0;
  let soyMilkCount = 0;
  let nonFatCount = 0;
  let oatMilkCount = 0;

  for (const ord of orders) {
    for (const item of ord.items) {
      const curr = itemCounts.get(item.productName) || {
        name: item.productName,
        qty: 0,
        revenue: 0,
      };
      curr.qty += item.quantity;
      curr.revenue = roundPhp(curr.revenue + Number(item.lineTotal));
      itemCounts.set(item.productName, curr);

      const milkMod = item.modifiers.find(
        (m) =>
          m.isMilkSwap ||
          m.modifierId.includes("milk") ||
          m.modifierName.toLowerCase().includes("milk")
      );

      if (milkMod) {
        const lower = milkMod.modifierName.toLowerCase();
        if (lower.includes("soy")) soyMilkCount += item.quantity;
        else if (lower.includes("non-fat") || lower.includes("skim"))
          nonFatCount += item.quantity;
        else if (lower.includes("oat")) oatMilkCount += item.quantity;
        else fullCreamCount += item.quantity;
      } else if (item.prepStation === "BARISTA") {
        fullCreamCount += item.quantity;
      }
    }
  }

  const milkSwapMix = [
    { label: "Full-Cream Milk (Default)", count: fullCreamCount },
    { label: "Barista Soy Milk", count: soyMilkCount },
    { label: "Non-Fat Skim Milk", count: nonFatCount },
    ...(oatMilkCount > 0
      ? [{ label: "Oat Milk", count: oatMilkCount }]
      : []),
  ];

  // Channel mix
  const channelOrder = [
    "DINE_IN",
    "TAKEOUT",
    "IN_STORE_PICKUP",
    "OUTDOOR",
    "CURBSIDE",
    "DELIVERY",
  ];
  const channelMix = channelOrder.map((ch) => {
    const matched = orders.filter((o) => o.channel === ch);
    return {
      channel: ch,
      label: CHANNEL_LABELS[ch] ?? ch,
      count: matched.length,
      revenue: roundPhp(
        matched.reduce((s, o) => s + Number(o.grandTotal), 0)
      ),
    };
  });

  // Low stock & inventory valuation
  const mappedIngredients = ingredients.map((i) => ({
    id: i.id,
    name: i.name,
    sku: i.sku,
    category: i.category,
    unit: i.unit,
    currentStock: Number(i.currentStock),
    reorderThreshold: Number(i.reorderThreshold),
    unitCost: Number(i.unitCost),
  }));

  const lowStockIngredients = mappedIngredients.filter(
    (i) => i.currentStock <= i.reorderThreshold
  );
  const totalInventoryValuePhp = roundPhp(
    mappedIngredients.reduce((s, i) => s + i.currentStock * i.unitCost, 0)
  );

  return NextResponse.json({
    source: "neon",
    range,
    businessDate: bizDateStr,
    kpis: {
      liveSessionRevenue,
      liveSessionCogs,
      grossMarginPhp,
      grossMarginPct,
      orderCount: orders.length,
      avgTicket,
      avgTabTicket,
      avgQuickPayTicket,
      tabOrderCount: tabOrders.length,
      quickPayOrderCount: quickPayOrders.length,
      lateNightSharePct,
      peakHourLabel:
        peakBucket && peakBucket.salesPhp > 0 ? peakBucket.label : "—",
      peakHourRevenue: peakBucket?.salesPhp ?? 0,
      openTabsCount,
      pendingVerificationCount,
      activeQueueCount,
      lowStockCount: lowStockIngredients.length,
      totalInventoryValuePhp,
    },
    hourlySales,
    topItems: Array.from(itemCounts.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8),
    milkSwapMix,
    channelMix,
    lowStockIngredients: lowStockIngredients.slice(0, 8),
    recentOrders: orders.slice(0, 8).map((o) => ({
      orderCode: o.orderCode,
      channel: o.channel,
      status: o.status,
      paymentStatus: o.paymentStatus,
      grandTotal: Number(o.grandTotal),
      customerName: o.customerName ?? "Walk-in Guest",
      createdAt: o.createdAt.toISOString(),
    })),
    auditLogs: auditLogs.map((l) => ({
      id: l.id,
      actorId: l.actorId,
      actorName: l.actorName,
      actorRole: l.actorRole,
      approvedByManagerId: l.approvedByManagerId,
      approvedByManagerName: l.approvedByManagerName,
      action: l.action,
      entityType: l.entityType,
      entityId: l.entityId,
      reason: l.reason,
      metadataJson: l.metadataJson,
      businessDate: l.businessDate.toISOString().slice(0, 10),
      createdAt: l.createdAt.toISOString(),
    })),
    users,
  });
}
