// ============================================================================
// PAGER'S COFFEE HOUSE — LOCAL DELIVERY ZONES, GPS COORDS & FEE ENGINE
// Dispatch Origin: 2nd Flr GV Square, Casa Milan Subd., Brgy. Lagro, QC 1118
// ============================================================================

export const STORE_COORDS = {
  lat: 14.7259,
  lng: 121.0645,
  name: "Pager's Coffee House",
  address: "2F GV Square, Casa Milan Subd., Brgy. Lagro, QC",
};

export interface DeliveryZone {
  id: string;
  name: string;
  distanceKm: number;
  baseFeePhp: number;
  etaLabel: string;
  lat: number;
  lng: number;
}

export interface DeliveryAddress {
  id: string;
  label: "Home" | "Work" | "School / Dorm" | "Other";
  zoneId: string;
  barangayZone: string;
  streetAddress: string;
  landmark?: string;
  contactPhone: string;
  riderInstructions?: string;
  lat?: number;
  lng?: number;
}

export const FREE_DELIVERY_THRESHOLD_PHP = 500;

export const DELIVERY_ZONES: DeliveryZone[] = [
  {
    id: "lagro-casa-milan",
    name: "Casa Milan / GV Square / Brgy. Lagro",
    distanceKm: 0.5,
    baseFeePhp: 39,
    etaLabel: "15–20 mins",
    lat: 14.7288,
    lng: 121.0668,
  },
  {
    id: "north-fairview",
    name: "North Fairview / SM Fairview / Neopolitan",
    distanceKm: 2.1,
    baseFeePhp: 39,
    etaLabel: "20–25 mins",
    lat: 14.7346,
    lng: 121.0572,
  },
  {
    id: "west-fairview-feu",
    name: "FEU-NRMF / West Fairview / Regalado",
    distanceKm: 3.2,
    baseFeePhp: 49,
    etaLabel: "25–35 mins",
    lat: 14.7068,
    lng: 121.0679,
  },
  {
    id: "commonwealth-litex",
    name: "Commonwealth / Regalado Hive / Litex",
    distanceKm: 4.5,
    baseFeePhp: 59,
    etaLabel: "30–40 mins",
    lat: 14.6964,
    lng: 121.0846,
  },
  {
    id: "novaliches-zabarte",
    name: "Novaliches Proper / Zabarte",
    distanceKm: 5.2,
    baseFeePhp: 69,
    etaLabel: "35–45 mins",
    lat: 14.7495,
    lng: 121.0448,
  },
];

export function getDeliveryZoneById(zoneId?: string): DeliveryZone {
  return (
    DELIVERY_ZONES.find((z) => z.id === zoneId) ?? DELIVERY_ZONES[0]
  );
}

/** Haversine distance in kilometers multiplied by 1.25x road factor */
export function estimateRoadDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightKm = R * c;
  return Math.max(0.3, Math.round(straightKm * 1.25 * 10) / 10);
}

/** Match a map pin (lat, lng) to the nearest zone and calculate travel fee + ETA */
export function resolvePinDeliveryQuote(
  lat: number,
  lng: number,
  itemsNetSubtotalPhp: number
): {
  nearestZone: DeliveryZone;
  distanceKm: number;
  baseFee: number;
  effectiveFee: number;
  isFreeDelivery: boolean;
  etaLabel: string;
} {
  const distanceKm = estimateRoadDistanceKm(
    STORE_COORDS.lat,
    STORE_COORDS.lng,
    lat,
    lng
  );
  let nearestZone = DELIVERY_ZONES[0];
  let bestDist = Infinity;
  for (const z of DELIVERY_ZONES) {
    const d = Math.hypot(z.lat - lat, z.lng - lng);
    if (d < bestDist) {
      bestDist = d;
      nearestZone = z;
    }
  }
  const baseFee =
    distanceKm <= 2.2
      ? 39
      : distanceKm <= 3.5
      ? 49
      : distanceKm <= 4.8
      ? 59
      : 69;
  const isFreeDelivery = Math.max(0, itemsNetSubtotalPhp) >= FREE_DELIVERY_THRESHOLD_PHP;
  const effectiveFee = isFreeDelivery ? 0 : baseFee;
  const minMins = Math.round(12 + distanceKm * 4.5);
  const maxMins = minMins + 8;

  return {
    nearestZone,
    distanceKm,
    baseFee,
    effectiveFee,
    isFreeDelivery,
    etaLabel: `${minMins}–${maxMins} mins`,
  };
}

export function calculateDeliveryFee(
  zoneId: string | undefined,
  itemsNetSubtotalPhp: number
): {
  zone: DeliveryZone;
  baseFee: number;
  effectiveFee: number;
  isFreeDelivery: boolean;
  amountToFreeDelivery: number;
} {
  const zone = getDeliveryZoneById(zoneId);
  const net = Math.max(0, itemsNetSubtotalPhp);
  const isFreeDelivery = net >= FREE_DELIVERY_THRESHOLD_PHP;
  const effectiveFee = isFreeDelivery ? 0 : zone.baseFeePhp;
  const amountToFreeDelivery = Math.max(
    0,
    Math.round((FREE_DELIVERY_THRESHOLD_PHP - net) * 100) / 100
  );

  return {
    zone,
    baseFee: zone.baseFeePhp,
    effectiveFee,
    isFreeDelivery,
    amountToFreeDelivery,
  };
}
