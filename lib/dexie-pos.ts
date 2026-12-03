"use client";

// ============================================================================
// PAGER'S COFFEE HOUSE — DEXIE.JS INDEXEDDB OFFLINE-FIRST POS ENGINE
// Caches the POS catalog locally and queues orders with conflict-safe
// idempotency keys (`clientOrderUuid`) when internet connectivity drops.
// ============================================================================

import Dexie, { type Table } from "dexie";
import type { CreateOrderInput } from "./store";

export interface QueuedOfflineOrder {
  clientOrderUuid: string;
  payload: CreateOrderInput;
  syncStatus: "QUEUED" | "SYNCING" | "SYNCED" | "FAILED";
  localTicketHint: string;
  grandTotalPhp: number;
  customerName: string;
  createdAt: string;
  lastError?: string;
  syncedOrderCode?: string;
}

export interface CachedCatalogEntry {
  id: string; // "active-catalog"
  dataJson: string;
  updatedAt: string;
}

class PagersPosDatabase extends Dexie {
  queuedOrders!: Table<QueuedOfflineOrder, string>;
  cachedCatalog!: Table<CachedCatalogEntry, string>;

  constructor() {
    super("PagersCoffeeHousePosDB");
    this.version(1).stores({
      queuedOrders: "clientOrderUuid, syncStatus, createdAt",
      cachedCatalog: "id, updatedAt",
    });
  }
}

export const posDb =
  typeof window !== "undefined" ? new PagersPosDatabase() : null;

/**
 * Saves the latest POS catalog snapshot into IndexedDB for instant offline access.
 */
export async function cacheCatalogToDexie(catalogData: unknown): Promise<void> {
  if (!posDb) return;
  try {
    await posDb.cachedCatalog.put({
      id: "active-catalog",
      dataJson: JSON.stringify(catalogData),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("[Dexie] Catalog cache warning:", err);
  }
}

/**
 * Loads the cached POS catalog from IndexedDB if offline.
 */
export async function getCachedCatalogFromDexie<T>(): Promise<T | null> {
  if (!posDb) return null;
  try {
    const entry = await posDb.cachedCatalog.get("active-catalog");
    if (!entry) return null;
    return JSON.parse(entry.dataJson) as T;
  } catch {
    return null;
  }
}

/**
 * Enqueues an order in IndexedDB so it is never lost even if Wi-Fi drops mid-shift.
 */
export async function enqueueOrderInDexie(
  payload: CreateOrderInput,
  grandTotalPhp: number
): Promise<QueuedOfflineOrder> {
  const entry: QueuedOfflineOrder = {
    clientOrderUuid: payload.clientOrderUuid,
    payload,
    syncStatus: "QUEUED",
    localTicketHint: `OFF-${payload.clientOrderUuid.slice(-4).toUpperCase()}`,
    grandTotalPhp,
    customerName: payload.customerName || "Walk-In Guest",
    createdAt: new Date().toISOString(),
  };

  if (posDb) {
    await posDb.queuedOrders.put(entry);
  }
  return entry;
}

/**
 * Returns all pending (`QUEUED` or `FAILED`) offline orders in IndexedDB.
 */
export async function getPendingOfflineOrders(): Promise<QueuedOfflineOrder[]> {
  if (!posDb) return [];
  try {
    const all = await posDb.queuedOrders.toArray();
    return all
      .filter((o) => o.syncStatus === "QUEUED" || o.syncStatus === "FAILED")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

/**
 * Synchronizes all queued offline orders in Dexie against `/api/orders/sync`
 * using `clientOrderUuid` for conflict-safe idempotency.
 */
export async function flushDexieOfflineQueue(): Promise<{
  syncedCount: number;
  remainingCount: number;
}> {
  if (!posDb) return { syncedCount: 0, remainingCount: 0 };

  const pending = await getPendingOfflineOrders();
  if (pending.length === 0) {
    return { syncedCount: 0, remainingCount: 0 };
  }

  let syncedCount = 0;

  for (const item of pending) {
    try {
      await posDb.queuedOrders.update(item.clientOrderUuid, {
        syncStatus: "SYNCING",
      });

      const res = await fetch("/api/orders/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.payload),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }

      const data = await res.json();
      await posDb.queuedOrders.update(item.clientOrderUuid, {
        syncStatus: "SYNCED",
        syncedOrderCode: data.order?.orderCode,
        lastError: undefined,
      });
      syncedCount += 1;
    } catch (err) {
      await posDb.queuedOrders.update(item.clientOrderUuid, {
        syncStatus: "FAILED",
        lastError: err instanceof Error ? err.message : "Network offline",
      });
    }
  }

  const remaining = await getPendingOfflineOrders();
  return { syncedCount, remainingCount: remaining.length };
}
