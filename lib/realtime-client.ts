"use client";

// ============================================================================
// PAGER'S COFFEE HOUSE — CLIENT REAL-TIME SUBSCRIBER (Pusher + BroadcastChannel)
// Zero database polling (`setInterval` hitting Neon Postgres is strictly banned).
// Listens to Pusher Channels in production + BroadcastChannel across browser tabs.
// ============================================================================

import { useEffect } from "react";
import PusherClient from "pusher-js";
import type { RealtimeEventType, RealtimePayload } from "./realtime";

const LOCAL_BROADCAST_CHANNEL = "pagers-realtime-bus";
const PUSHER_CHANNEL_NAME = "pagers-ops";

const ALL_EVENTS: RealtimeEventType[] = [
  "ORDER_CREATED",
  "ORDER_STATUS_UPDATED",
  "CURBSIDE_ARRIVED",
  "CATALOG_86_UPDATED",
  "TAB_UPDATED",
  "SHIFT_UPDATED",
];

/**
 * Broadcasts an event across open tabs on the same workstation/device immediately.
 */
export function emitLocalRealtimeBroadcast(payload: RealtimePayload) {
  if (typeof window === "undefined") return;
  try {
    if ("BroadcastChannel" in window) {
      const bc = new BroadcastChannel(LOCAL_BROADCAST_CHANNEL);
      bc.postMessage(payload);
      bc.close();
    }
  } catch {
    // Ignore if BroadcastChannel is unsupported
  }
}

/**
 * React hook subscribing to real-time KDS, POS, 86, and Curbside events
 * via Pusher Channels + local BroadcastChannel (with zero Postgres polling).
 */
export function useRealtimeSubscription(
  onEvent: (payload: RealtimePayload) => void
) {
  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Local multi-tab BroadcastChannel listener (instant POS <-> KDS <-> Tracker sync)
    let bc: BroadcastChannel | null = null;
    if ("BroadcastChannel" in window) {
      bc = new BroadcastChannel(LOCAL_BROADCAST_CHANNEL);
      bc.onmessage = (ev) => {
        if (ev.data && ev.data.type) {
          onEvent(ev.data as RealtimePayload);
        }
      };
    }

    // 2. Pusher Channels WebSocket listener (when NEXT_PUBLIC_PUSHER_KEY is configured)
    const pusherKey = process.env.NEXT_PUBLIC_PUSHER_KEY;
    const pusherCluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap1";
    let pusher: PusherClient | null = null;

    if (pusherKey && pusherKey !== "your-pusher-key") {
      try {
        pusher = new PusherClient(pusherKey, {
          cluster: pusherCluster,
        });
        const channel = pusher.subscribe(PUSHER_CHANNEL_NAME);
        for (const eventName of ALL_EVENTS) {
          channel.bind(eventName, (data: RealtimePayload) => {
            onEvent(data);
          });
        }
      } catch (err) {
        console.warn("[PusherClient] Init warning:", err);
      }
    }

    return () => {
      if (bc) bc.close();
      if (pusher) {
        pusher.unsubscribe(PUSHER_CHANNEL_NAME);
        pusher.disconnect();
      }
    };
  }, [onEvent]);
}
