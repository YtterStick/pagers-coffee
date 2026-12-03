// ============================================================================
// PAGER'S COFFEE HOUSE — PRISMA DATABASE SEED SCRIPT
// Populates Neon PostgreSQL with complete menu, modifiers, BOM recipes,
// milk swap overrides, users, tables, promos, loyalty & Wi-Fi vouchers.
// Run via: npm run db:seed
// ============================================================================

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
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
} from "./seed-data";
import { getBusinessDateObject } from "../lib/business-date";

const prisma = new PrismaClient();

async function main() {
  console.log("☕ Seeding Pager's Coffee House (GV Square, Lagro, QC)...");
  const bizDate = getBusinessDateObject();

  // 1. Store Setting
  await prisma.storeSetting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      storeName: "Pager's Coffee House",
      formerName: "Coffee Monster",
      branchAddress:
        "2nd Floor, GV Square, Casa Milan Subd., Commonwealth Ave, Brgy. Lagro, Quezon City",
      tinNumber: "009-482-771-000 VAT",
      operatingHoursJson: {
        schedule: "Mon–Sat: 9:00 AM – 3:00 AM | Sun: Closed",
        openHourPht: 9,
        closeHourPht: 3,
      },
      holidayBannerText:
        "✨ Pager's Day Promo Active: Use code PAGERSDAY for ₱35 OFF Large Signature Drinks!",
      busyModeExtraMins: 0,
      businessDayCutoffHour: 5,
      wifiMinSpendPhp: 150,
      loyaltyPhpPerPoint: 50,
      loyaltyPointValuePhp: 5,
    },
  });

  // 2. Users (RBAC + 4-digit PINs)
  for (const u of SEED_USERS) {
    const passwordHash = await bcrypt.hash(u.passwordPlain, 10);
    const pinHash = await bcrypt.hash(u.pinPlain, 10);
    await prisma.user.upsert({
      where: { email: u.email },
      update: {
        name: u.name,
        role: u.role,
        passwordHash,
        pinHash,
        pinHint: u.pinPlain,
        active: u.active,
      },
      create: {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        passwordHash,
        pinHash,
        pinHint: u.pinPlain,
        active: u.active,
      },
    });
  }

  // 3. Categories
  for (const cat of SEED_CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, station: cat.station, sortOrder: cat.sortOrder },
      create: cat,
    });
  }

  // 4. Modifier Groups & Modifiers
  for (const mg of SEED_MODIFIER_GROUPS) {
    await prisma.modifierGroup.upsert({
      where: { slug: mg.slug },
      update: {
        name: mg.name,
        minSelect: mg.minSelect,
        maxSelect: mg.maxSelect,
        isRequired: mg.isRequired,
      },
      create: {
        id: mg.id,
        name: mg.name,
        slug: mg.slug,
        minSelect: mg.minSelect,
        maxSelect: mg.maxSelect,
        isRequired: mg.isRequired,
      },
    });

    for (const mod of mg.modifiers) {
      await prisma.modifier.upsert({
        where: { id: mod.id },
        update: {
          name: mod.name,
          priceDelta: mod.priceDelta,
          isMilkSwap: mod.isMilkSwap,
          isDefault: mod.isDefault,
          allergenTag: mod.allergenTag,
        },
        create: mod,
      });
    }
  }

  // 5. Products, Variants & ProductModifierGroups
  for (const prod of SEED_PRODUCTS) {
    await prisma.product.upsert({
      where: { slug: prod.slug },
      update: {
        name: prod.name,
        description: prod.description,
        imageUrl: prod.imageUrl ?? null,
        dietaryTags: prod.dietaryTags,
        isFeatured: prod.isFeatured,
        isAvailable: prod.isAvailable,
      },
      create: {
        id: prod.id,
        categoryId: prod.categoryId,
        name: prod.name,
        slug: prod.slug,
        description: prod.description,
        imageUrl: prod.imageUrl ?? null,
        dietaryTags: prod.dietaryTags,
        isFeatured: prod.isFeatured,
        isAvailable: prod.isAvailable,
        sortOrder: prod.sortOrder,
      },
    });

    for (const v of prod.variants) {
      await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {
          label: v.label,
          price: v.price,
          prepStation: v.prepStation,
          prepTimeMin: v.prepTimeMin,
        },
        create: v,
      });
    }

    for (let idx = 0; idx < prod.modifierGroupIds.length; idx++) {
      const mgId = prod.modifierGroupIds[idx];
      await prisma.productModifierGroup.upsert({
        where: {
          productId_modifierGroupId: {
            productId: prod.id,
            modifierGroupId: mgId,
          },
        },
        update: { sortOrder: idx },
        create: {
          productId: prod.id,
          modifierGroupId: mgId,
          sortOrder: idx,
        },
      });
    }
  }

  // 6. Ingredients & BOM Recipes (with replacesIngredientId for Milk Swap)
  for (const ing of SEED_INGREDIENTS) {
    await prisma.ingredient.upsert({
      where: { sku: ing.sku },
      update: {
        name: ing.name,
        currentStock: ing.currentStock,
        reorderThreshold: ing.reorderThreshold,
        unitCost: ing.unitCost,
      },
      create: ing,
    });
  }

  for (const r of SEED_BOM_RECIPES) {
    await prisma.recipeItem.upsert({
      where: { id: r.id },
      update: {
        quantity: r.quantity,
        replacesIngredientId: r.replacesIngredientId ?? null,
      },
      create: {
        id: r.id,
        variantId: r.variantId ?? null,
        modifierId: r.modifierId ?? null,
        ingredientId: r.ingredientId,
        quantity: r.quantity,
        replacesIngredientId: r.replacesIngredientId ?? null,
      },
    });
  }

  // 7. Dining Tables
  for (const tbl of SEED_DINING_TABLES) {
    await prisma.diningTable.upsert({
      where: { code: tbl.code },
      update: { name: tbl.name, zone: tbl.zone, capacity: tbl.capacity },
      create: tbl,
    });
  }

  // 8. Promotions, Customers & Wi-Fi Vouchers
  for (const promo of SEED_PROMOTIONS) {
    await prisma.promotion.upsert({
      where: { code: promo.code },
      update: {
        name: promo.name,
        description: promo.description,
        discountValue: promo.discountValue,
        isActive: promo.isActive,
      },
      create: promo,
    });
  }

  for (const cust of SEED_CUSTOMERS) {
    const passwordHash = await bcrypt.hash(cust.passwordPlain, 10);
    await prisma.customer.upsert({
      where: { phone: cust.phone },
      update: {
        email: cust.email,
        name: cust.name,
        passwordHash,
        pointsBalance: cust.pointsBalance,
        stampCount: cust.stampCount,
        lifetimeStamps: cust.lifetimeStamps,
        freeDrinkVouchers: cust.freeDrinkVouchers,
        studentStatus: cust.studentStatus,
        schoolName: cust.schoolName ?? null,
        studentIdNo: cust.studentIdNo ?? null,
        studentVerifiedAt:
          cust.studentStatus === "STUDENT_VERIFIED" ? new Date() : null,
        lifetimeSpend: cust.lifetimeSpend,
      },
      create: {
        id: cust.id,
        email: cust.email,
        phone: cust.phone,
        name: cust.name,
        passwordHash,
        authProvider: "CREDENTIALS",
        qrToken: cust.qrToken,
        pointsBalance: cust.pointsBalance,
        stampCount: cust.stampCount,
        lifetimeStamps: cust.lifetimeStamps,
        freeDrinkVouchers: cust.freeDrinkVouchers,
        studentStatus: cust.studentStatus,
        schoolName: cust.schoolName ?? null,
        studentIdNo: cust.studentIdNo ?? null,
        studentVerifiedAt:
          cust.studentStatus === "STUDENT_VERIFIED" ? new Date() : null,
        lifetimeSpend: cust.lifetimeSpend,
        visitCount: cust.visitCount,
      },
    });
  }

  for (const v of SEED_WIFI_VOUCHERS) {
    await prisma.wifiVoucher.upsert({
      where: { code: v.code },
      update: {},
      create: {
        id: v.id,
        code: v.code,
        durationMinutes: v.durationMinutes,
        batchName: v.batchName,
        isUsed: v.isUsed,
        assignedOrderId: v.assignedOrderId,
        assignedAt: v.isUsed ? new Date() : null,
      },
    });
  }

  console.log(
    `✅ Seed complete for Pager's Coffee House! Business Date: ${bizDate
      .toISOString()
      .slice(0, 10)}`
  );
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
