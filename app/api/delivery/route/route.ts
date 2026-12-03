import { NextRequest, NextResponse } from "next/server";
import {
  FREE_DELIVERY_THRESHOLD_PHP,
  STORE_COORDS,
  resolvePinDeliveryQuote,
} from "@/lib/delivery";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const destLat = Number(searchParams.get("destLat"));
  const destLng = Number(searchParams.get("destLng"));
  const subtotal = Number(searchParams.get("subtotal") || "0");

  if (!Number.isFinite(destLat) || !Number.isFinite(destLng)) {
    return NextResponse.json(
      { error: "Valid destLat and destLng query params are required." },
      { status: 400 }
    );
  }

  const fallback = resolvePinDeliveryQuote(destLat, destLng, subtotal);
  const apiKey = process.env.ORS_API_KEY;

  if (!apiKey) {
    return NextResponse.json({
      source: "FALLBACK",
      coordinates: [
        [STORE_COORDS.lat, STORE_COORDS.lng],
        [destLat, destLng],
      ],
      distanceKm: fallback.distanceKm,
      durationMins: Math.round(10 + fallback.distanceKm * 4),
      etaLabel: fallback.etaLabel,
      baseFee: fallback.baseFee,
      effectiveFee: fallback.effectiveFee,
      isFreeDelivery: fallback.isFreeDelivery,
    });
  }

  try {
    const orsUrl = `https://api.openrouteservice.org/v2/directions/driving-car?start=${STORE_COORDS.lng},${STORE_COORDS.lat}&end=${destLng},${destLat}`;
    const res = await fetch(orsUrl, {
      headers: {
        Authorization: apiKey,
        Accept: "application/geo+json, application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`ORS returned ${res.status}`);
    }

    const data = await res.json();
    const feature = data?.features?.[0];
    const summary = feature?.properties?.summary;
    const rawCoords: Array<[number, number]> =
      feature?.geometry?.coordinates || [];

    if (!summary || rawCoords.length < 2) {
      throw new Error("Incomplete ORS geometry");
    }

    // ORS returns [lng, lat]; Leaflet expects [lat, lng]
    const coordinates: Array<[number, number]> = rawCoords.map(
      ([lng, lat]) => [lat, lng]
    );
    const distanceKm = Math.max(
      0.2,
      Math.round((summary.distance / 1000) * 10) / 10
    );
    const driveMins = Math.max(3, Math.round(summary.duration / 60));
    const minEta = driveMins + 10; // includes barista prep + rider handoff
    const maxEta = minEta + 7;

    // Real distance-based rider fare in PHP
    const baseFee =
      distanceKm <= 2.2
        ? 39
        : distanceKm <= 3.5
        ? 49
        : distanceKm <= 4.8
        ? 59
        : distanceKm <= 6.5
        ? 69
        : 69 + Math.ceil(distanceKm - 6.5) * 12;

    const isFreeDelivery = Math.max(0, subtotal) >= FREE_DELIVERY_THRESHOLD_PHP;
    const effectiveFee = isFreeDelivery ? 0 : baseFee;

    return NextResponse.json({
      source: "OPENROUTESERVICE",
      coordinates,
      distanceKm,
      durationMins: driveMins,
      etaLabel: `${minEta}–${maxEta} mins`,
      baseFee,
      effectiveFee,
      isFreeDelivery,
    });
  } catch {
    return NextResponse.json({
      source: "FALLBACK",
      coordinates: [
        [STORE_COORDS.lat, STORE_COORDS.lng],
        [destLat, destLng],
      ],
      distanceKm: fallback.distanceKm,
      durationMins: Math.round(10 + fallback.distanceKm * 4),
      etaLabel: fallback.etaLabel,
      baseFee: fallback.baseFee,
      effectiveFee: fallback.effectiveFee,
      isFreeDelivery: fallback.isFreeDelivery,
    });
  }
}
