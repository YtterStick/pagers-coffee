# Pager's Coffee House (formerly Coffee Monster)
**Café Management, Offline-First Touch POS, Dual-Station KDS, BOM Inventory, Shift Reconciliation & Customer Ordering System**

- **Location:** 2nd Floor, GV Square, Casa Milan Subdivision, Commonwealth Ave, Brgy. Lagro, Quezon City, Philippines
- **Operating Hours:** 9:00 AM to 3:00 AM (Monday – Saturday)
- **Operational Business Day Cutoff:** `05:00 AM Asia/Manila` (Orders between `00:00` and `04:59` PHT reconcile under the previous calendar day's `businessDate`).

---

## Architecture & Free-Tier Cloud Guardrails
1. **Database & ORM:** Neon PostgreSQL (`ap-southeast-1` Singapore) + Prisma ORM (`prisma/schema.prisma`)
   - `DATABASE_URL`: Neon pooled connection (`-pooler`) for serverless Route Handlers.
   - `DIRECT_URL`: Neon direct connection for Prisma CLI migrations (`npx prisma migrate deploy`).
   - Uses `Decimal(10, 2)` for PHP (`₱`) currency/tax fields and `Decimal(12, 3)` for inventory/BOM quantities.
2. **Real-Time Serverless Event Bus (Zero DB Polling):**
   - Uses **Pusher Channels** (`lib/realtime.ts` & `lib/realtime-client.ts`) + browser `BroadcastChannel` for instant KDS ticket routing, 86 out-of-stock sync, and 2nd-floor Curbside `"I'm Outside"` alerts.
   - **Never** uses long-lived SSE or `setInterval` database polling so Neon scales to zero during idle hours and stays 100% within the 100 CU-hours/month free tier.
3. **ISR Menu Caching:**
   - Public `/menu` catalog reads are cached with Next.js `unstable_cache` (`tags: ["menu"]`) and only revalidated via `revalidateTag("menu")` when a manager/barista toggles an 86 status or updates a promotion.
4. **Offline-First Touch POS:**
   - Backed by **Dexie.js** IndexedDB (`lib/dexie-pos.ts`) to cache the full catalog and queue orders offline with conflict-safe idempotency keys (`clientOrderUuid`) synced to `/api/orders/sync`.

---

## Quick Start & Verification
```bash
# 1. Install dependencies
npm install

# 2. Validate Prisma schema & generate client
npx prisma validate
npx prisma generate

# 3. Run unit tests (Business Date 05:00 cutoff, PH SC/PWD Tax Math, BOM Milk Swap override)
npm test

# 4. Build production bundle or start dev server
npm run build
npm run dev
```

## Staff Demo Credentials & Fast 4-Digit POS PINs
| Staff Name | Role | Email | Password | 4-Digit POS PIN |
| :--- | :--- | :--- | :--- | :--- |
| **Aria Reyes** | `OWNER_ADMIN` | `aria@pagerscoffee.ph` | `pagers2026` | `1111` |
| **Marco Santos** | `SHIFT_MANAGER` | `marco@pagerscoffee.ph` | `pagers2026` | `2222` |
| **Bea Cruz** | `BARISTA_CASHIER` | `bea@pagerscoffee.ph` | `pagers2026` | `1234` |
| **Jiro Tan** | `BARISTA_CASHIER` | `jiro@pagerscoffee.ph` | `pagers2026` | `4321` |
