// ============================================================================
// PAGER'S COFFEE HOUSE — PRISMA CLIENT SINGLETON (Neon Serverless Pooled)
// Uses DATABASE_URL (-pooler) at runtime and DIRECT_URL for Prisma migrations.
// ============================================================================

import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Checks whether a live Neon PostgreSQL DATABASE_URL is configured (not placeholder).
 */
export function isLiveDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL;
  if (!url) return false;
  if (url.includes("neondb_owner:password@ep-pagers-coffee")) return false;
  return url.startsWith("postgres://") || url.startsWith("postgresql://");
}
