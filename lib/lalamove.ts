// ============================================================================
// PAGER'S COFFEE HOUSE — LALAMOVE PH v3 API CLIENT (HMAC-SHA256)
// Supports Sandbox (`rest.sandbox.lalamove.com`) & Production (`rest.lalamove.com`)
// Automatically falls back to local rider dispatch when keys are not configured.
// ============================================================================

import crypto from "crypto";
import { STORE_COORDS, resolvePinDeliveryQuote } from "./delivery";

export interface LalamoveQuoteResult {
  mode: "LALAMOVE" | "LOCAL_FALLBACK";
  quotationId?: string;
  senderStopId?: string;
  recipientStopId?: string;
  feePhp: number;
  distanceKm: number;
  etaLabel: string;
  currency: "PHP";
}

export interface LalamoveBookingResult {
  mode: "LALAMOVE" | "LOCAL_FALLBACK";
  lalamoveOrderId?: string;
  shareLink?: string;
  riderName: string;
  feePhp: number;
}

const STORE_PHONE_E164 = "+639613792687";

export function isLalamoveConfigured(): boolean {
  return Boolean(
    process.env.LALAMOVE_API_KEY?.trim() &&
      process.env.LALAMOVE_API_SECRET?.trim()
  );
}

function getLalamoveBaseUrl(): string {
  const env = (process.env.LALAMOVE_ENV || "sandbox").toLowerCase();
  return env === "production"
    ? "https://rest.lalamove.com"
    : "https://rest.sandbox.lalamove.com";
}

function normalizePhPhoneE164(phone?: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.startsWith("63") && digits.length >= 12) return `+${digits}`;
  if (digits.startsWith("0") && digits.length >= 11) {
    return `+63${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith("9")) return `+63${digits}`;
  return STORE_PHONE_E164;
}

function buildLalamoveHeaders(
  method: "POST" | "GET",
  path: string,
  bodyStr: string
): Record<string, string> {
  const apiKey = process.env.LALAMOVE_API_KEY!.trim();
  const apiSecret = process.env.LALAMOVE_API_SECRET!.trim();
  const timestamp = Date.now().toString();
  const rawSignature = `${timestamp}\r\n${method}\r\n${path}\r\n\r\n${bodyStr}`;
  const signature = crypto
    .createHmac("sha256", apiSecret)
    .update(rawSignature)
    .digest("hex");

  return {
    Authorization: `hmac ${apiKey}:${timestamp}:${signature}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    Market: "PH",
    "Request-ID": crypto.randomUUID(),
  };
}

/**
 * Requests a live Lalamove PH motorcycle quotation from 2F GV Square Lagro.
 */
export async function requestLalamoveQuote(input: {
  destLat: number;
  destLng: number;
  destAddress: string;
}): Promise<LalamoveQuoteResult> {
  const fallback = resolvePinDeliveryQuote(input.destLat, input.destLng, 0);

  if (!isLalamoveConfigured()) {
    return {
      mode: "LOCAL_FALLBACK",
      feePhp: fallback.baseFee,
      distanceKm: fallback.distanceKm,
      etaLabel: fallback.etaLabel,
      currency: "PHP",
    };
  }

  const path = "/v3/quotations";
  const payload = {
    data: {
      serviceType: "MOTORCYCLE",
      language: "en_PH",
      stops: [
        {
          coordinates: {
            lat: String(STORE_COORDS.lat),
            lng: String(STORE_COORDS.lng),
          },
          address: STORE_COORDS.address,
        },
        {
          coordinates: {
            lat: String(input.destLat),
            lng: String(input.destLng),
          },
          address: input.destAddress || "Quezon City, Metro Manila, Philippines",
        },
      ],
      isRouteOptimized: false,
    },
  };

  const bodyStr = JSON.stringify(payload);
  const res = await fetch(`${getLalamoveBaseUrl()}${path}`, {
    method: "POST",
    headers: buildLalamoveHeaders("POST", path, bodyStr),
    body: bodyStr,
    cache: "no-store",
  });

  if (!res.ok) {
    return {
      mode: "LOCAL_FALLBACK",
      feePhp: fallback.baseFee,
      distanceKm: fallback.distanceKm,
      etaLabel: fallback.etaLabel,
      currency: "PHP",
    };
  }

  const json = await res.json();
  const data = json?.data;
  const totalFee = Number(data?.priceBreakdown?.total || fallback.baseFee);
  const distMeters = Number(data?.distance?.value || fallback.distanceKm * 1000);

  return {
    mode: "LALAMOVE",
    quotationId: data?.quotationId,
    senderStopId: data?.stops?.[0]?.stopId,
    recipientStopId: data?.stops?.[1]?.stopId,
    feePhp: Math.round(totalFee * 100) / 100,
    distanceKm: Math.max(0.2, Math.round((distMeters / 1000) * 10) / 10),
    etaLabel: fallback.etaLabel,
    currency: "PHP",
  };
}

/**
 * Books a live Lalamove PH motorcycle rider (or dispatches a local rider in fallback mode).
 */
export async function bookLalamoveOrder(input: {
  orderCode: string;
  destLat: number;
  destLng: number;
  destAddress: string;
  recipientName: string;
  recipientPhone?: string;
  remarks?: string;
}): Promise<LalamoveBookingResult> {
  const quote = await requestLalamoveQuote({
    destLat: input.destLat,
    destLng: input.destLng,
    destAddress: input.destAddress,
  });

  if (
    quote.mode !== "LALAMOVE" ||
    !quote.quotationId ||
    !quote.senderStopId ||
    !quote.recipientStopId
  ) {
    return {
      mode: "LOCAL_FALLBACK",
      riderName: "Pager's Local Rider",
      feePhp: quote.feePhp,
    };
  }

  const path = "/v3/orders";
  const payload = {
    data: {
      quotationId: quote.quotationId,
      sender: {
        stopId: quote.senderStopId,
        name: STORE_COORDS.name,
        phone: STORE_PHONE_E164,
      },
      recipients: [
        {
          stopId: quote.recipientStopId,
          name: input.recipientName || "Pager's Guest",
          phone: normalizePhPhoneE164(input.recipientPhone),
          remarks:
            input.remarks ||
            `Pager's Coffee House Order #${input.orderCode} — keep drinks upright`,
        },
      ],
      isPODEnabled: true,
      metadata: {
        orderCode: input.orderCode,
      },
    },
  };

  const bodyStr = JSON.stringify(payload);
  const res = await fetch(`${getLalamoveBaseUrl()}${path}`, {
    method: "POST",
    headers: buildLalamoveHeaders("POST", path, bodyStr),
    body: bodyStr,
    cache: "no-store",
  });

  if (!res.ok) {
    return {
      mode: "LOCAL_FALLBACK",
      riderName: "Pager's Local Rider",
      feePhp: quote.feePhp,
    };
  }

  const json = await res.json();
  const data = json?.data;

  return {
    mode: "LALAMOVE",
    lalamoveOrderId: data?.orderId,
    shareLink: data?.shareLink,
    riderName: data?.orderId
      ? `Lalamove #${String(data.orderId).slice(-6)}`
      : "Lalamove Motorcycle Rider",
    feePhp: quote.feePhp,
  };
}
