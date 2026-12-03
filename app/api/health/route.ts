import { NextResponse } from "next/server";
import { prisma, isLiveDatabaseConfigured } from "@/lib/db";

export async function GET() {
  if (!isLiveDatabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "DATABASE_URL is not configured for Neon" },
      { status: 500 }
    );
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    const [products, categories, ingredients, users, orders, tables] =
      await Promise.all([
        prisma.product.count(),
        prisma.category.count(),
        prisma.ingredient.count(),
        prisma.user.count(),
        prisma.order.count(),
        prisma.diningTable.count(),
      ]);

    return NextResponse.json({
      ok: true,
      service: "neon-postgres",
      branch: process.env.NEON_BRANCH || "production",
      branchId: process.env.NEON_BRANCH_ID || null,
      counts: {
        products,
        categories,
        ingredients,
        users,
        orders,
        tables,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Neon query failed",
      },
      { status: 500 }
    );
  }
}
