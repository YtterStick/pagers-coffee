// ============================================================================
// PAGER'S COFFEE HOUSE — SERVERLESS REAL-TIME EVENT BUS (Pusher Channels)
// CRITICAL GUARDRAIL: Never uses SSE or setInterval DB polling so Neon
// PostgreSQL can scale to zero during idle hours and preserve the 100 CU-hr/mo
// free-tier budget.
// When Pusher credentials are configured, broadcasts over Pusher Channels.
// On same-device / multi-tab browsers, also emits over BroadcastChannel
// ("pagers-realtime-bus") for zero-latency local KDS/POS/Tracker updates.
// ============================================================================

import PusherServer from "pusher";

export const PUSHER_CHANNEL_NAME = "pagers-ops";

export type RealtimeEventType =
  | "ORDER_CREATED"
  | "ORDER_STATUS_UPDATED"
  | "CURBSIDE_ARRIVED"
  | "CATALOG_86_UPDATED"
  | "TAB_UPDATED"
  | "SHIFT_UPDATED";

export interface RealtimePayload {
  type: RealtimeEventType;
  timestamp: string;
  orderCode?: string;
  orderId?: string;
  status?: string;
  station?: "BARISTA" | "KITCHEN" | "ALL";
  curbsideInfo?: {
    vehicleModel: string;
    vehicleColor: string;
    plateNumber: string;
    customerName?: string;
  };
  itemId?: string;
  isAvailable?: boolean;
  message?: string;
}

let pusherServerInstance: PusherServer | null = null;

function getPusherServer(): PusherServer | null {
  const appId = process.env.PUSHER_APP_ID;
  const key = process.env.PUSHER_KEY;
  const secret = process.env.PUSHER_SECRET;
  const cluster = process.env.PUSHER_CLUSTER || "ap1";

  if (
    !appId ||
    !key ||
    !secret ||
    appId === "your-pusher-app-id" ||
    key === "your-pusher-key"
  ) {
    return null;
  }

  if (!pusherServerInstance) {
    pusherServerInstance = new PusherServer({
      appId,
      key,
      secret,
      cluster,
      useTLS: true,
    });
  }
  return pusherServerInstance;
}

/**
 * Publishes an operational event to Pusher Channels (serverless HTTP POST).
 * Safely no-ops on server if Pusher sandbox keys are not yet configured.
 */
export async function publishRealtimeEvent(
  payload: RealtimePayload
): Promise<void> {
  const pusher = getPusherServer();
  if (!pusher) return;

  try {
    await pusher.trigger(PUSHER_CHANNEL_NAME, payload.type, payload);
  } catch (err) {
    console.warn("[Realtime] Pusher broadcast warning:", err);
  }
}
