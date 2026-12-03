"use client";

import React, { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import {
  Bike,
  Crosshair,
  Loader2,
  Lock,
  MapPin,
  Navigation,
  Search,
  X,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import {
  STORE_COORDS,
  estimateRoadDistanceKm,
  resolvePinDeliveryQuote,
} from "@/lib/delivery";
import { formatPhp } from "@/lib/ph-tax";

export interface LiveRouteQuote {
  source: "OPENROUTESERVICE" | "FALLBACK";
  coordinates: Array<[number, number]>;
  distanceKm: number;
  durationMins: number;
  etaLabel: string;
  baseFee: number;
  effectiveFee: number;
  isFreeDelivery: boolean;
}

interface GeocodeSuggestion {
  id: string;
  name: string;
  label: string;
  lat: number;
  lng: number;
}

export interface LiveDeliveryMapProps {
  /** Customer destination coordinates */
  destLat: number;
  destLng: number;
  destLabel?: string;
  /** Live rider progress 0..1 (0 = at GV Square store, 1 = arrived at customer) */
  riderProgress?: number;
  /** Show animated rider marker & live travel HUD */
  showRider?: boolean;
  riderName?: string;
  /** Interactive pin mode (when unlocked / editing location) */
  interactive?: boolean;
  /** Optional callback when user clicks a locked map and wants to change address */
  onRequestEdit?: () => void;
  onPinChange?: (lat: number, lng: number, label?: string) => void;
  /** Called whenever OpenRouteService calculates an updated road distance & fee */
  onQuoteChange?: (quote: LiveRouteQuote) => void;
  /** Optional subtotal to calculate real-time fee preview */
  cartSubtotalPhp?: number;
  /** Explicit delivery fee override (e.g. for an existing order) */
  deliveryFeePhp?: number;
  etaLabel?: string;
  heightClass?: string;
}

export function LiveDeliveryMap({
  destLat,
  destLng,
  destLabel = "Your Delivery Location",
  riderProgress = 0,
  showRider = false,
  riderName = "Local Rider",
  interactive = false,
  onRequestEdit,
  onPinChange,
  onQuoteChange,
  cartSubtotalPhp = 0,
  deliveryFeePhp,
  etaLabel,
  heightClass = "h-72 sm:h-80",
}: LiveDeliveryMapProps) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const tileLayerRef = useRef<import("leaflet").TileLayer | null>(null);
  const destMarkerRef = useRef<import("leaflet").Marker | null>(null);
  const riderMarkerRef = useRef<import("leaflet").Marker | null>(null);
  const routeCasingRef = useRef<import("leaflet").Polyline | null>(null);
  const routeLineRef = useRef<import("leaflet").Polyline | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [liveRoute, setLiveRoute] = useState<LiveRouteQuote | null>(null);
  const [isRouting, setIsRouting] = useState(false);

  // Interactive PH Address Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const skipNextSearchRef = useRef(false);

  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;
  const onPinChangeRef = useRef(onPinChange);
  onPinChangeRef.current = onPinChange;
  const onRequestEditRef = useRef(onRequestEdit);
  onRequestEditRef.current = onRequestEdit;
  const onQuoteChangeRef = useRef(onQuoteChange);
  onQuoteChangeRef.current = onQuoteChange;

  const fallbackQuote = resolvePinDeliveryQuote(
    destLat,
    destLng,
    cartSubtotalPhp
  );
  const displayDistanceKm =
    liveRoute?.distanceKm ??
    estimateRoadDistanceKm(STORE_COORDS.lat, STORE_COORDS.lng, destLat, destLng);
  const displayFee =
    typeof deliveryFeePhp === "number"
      ? deliveryFeePhp
      : liveRoute?.effectiveFee ?? fallbackQuote.effectiveFee;
  const displayEta = etaLabel || liveRoute?.etaLabel || fallbackQuote.etaLabel;

  // Fetch real street-by-street route from OpenRouteService via our server API
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function fetchRoute() {
      setIsRouting(true);
      try {
        const res = await fetch(
          `/api/delivery/route?destLat=${encodeURIComponent(
            destLat
          )}&destLng=${encodeURIComponent(destLng)}&subtotal=${encodeURIComponent(
            cartSubtotalPhp
          )}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data: LiveRouteQuote = await res.json();
        if (active && Array.isArray(data.coordinates)) {
          setLiveRoute(data);
          onQuoteChangeRef.current?.(data);
        }
      } catch {
        // ignore abort / network errors; fallback stays active
      } finally {
        if (active) setIsRouting(false);
      }
    }

    fetchRoute();
    return () => {
      active = false;
      controller.abort();
    };
  }, [destLat, destLng, cartSubtotalPhp]);

  // Debounced PH Geocode Search (interactive mode)
  useEffect(() => {
    if (!interactive) return;
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(
          `/api/delivery/geocode?q=${encodeURIComponent(q)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setSuggestions(data.results || []);
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, interactive]);

  // Initialize Leaflet map once on client
  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        center: [
          (STORE_COORDS.lat + destLat) / 2,
          (STORE_COORDS.lng + destLng) / 2,
        ],
        zoom: 14,
        zoomControl: true,
        attributionControl: false,
      });

      tileLayerRef.current = L.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxZoom: 19,
          attribution: "&copy; OpenStreetMap contributors",
        }
      ).addTo(map);

      // Pager's Coffee House Store Pin (2F GV Square, Lagro QC)
      const storeIcon = L.divIcon({
        className: "pagers-map-pin",
        html: `<div title="Pager's Coffee House · 2F GV Square" style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:#2563EB;border:3px solid #F5B800;box-shadow:0 6px 18px rgba(37,99,235,0.45);color:#fff;font-weight:800;font-size:13px;font-family:sans-serif;">P</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });

      L.marker([STORE_COORDS.lat, STORE_COORDS.lng], { icon: storeIcon }).addTo(
        map
      );

      // Customer Destination Pin (no auto-opening popup covering the streets!)
      const destIcon = L.divIcon({
        className: "pagers-dest-pin",
        html: `<div title="Delivery Pin" style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:#F5B800;border:3px solid #0B1020;box-shadow:0 6px 16px rgba(11,16,32,0.45);color:#0B1020;font-weight:800;font-size:13px;">★</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      const destMarker = L.marker([destLat, destLng], {
        icon: destIcon,
        draggable: interactiveRef.current,
      }).addTo(map);

      destMarker.on("dragend", () => {
        if (!interactiveRef.current) return;
        const pos = destMarker.getLatLng();
        onPinChangeRef.current?.(pos.lat, pos.lng);
      });

      map.on("click", (ev) => {
        if (interactiveRef.current) {
          onPinChangeRef.current?.(ev.latlng.lat, ev.latlng.lng);
        } else if (onRequestEditRef.current) {
          onRequestEditRef.current();
        }
      });

      destMarkerRef.current = destMarker;

      // High-contrast road polyline (dark outer casing + bright inner path so streets & route are both crystal clear)
      routeCasingRef.current = L.polyline(
        [
          [STORE_COORDS.lat, STORE_COORDS.lng],
          [destLat, destLng],
        ],
        {
          color: "#1E3A8A",
          weight: 8,
          opacity: 0.7,
          lineCap: "round",
          lineJoin: "round",
        }
      ).addTo(map);

      routeLineRef.current = L.polyline(
        [
          [STORE_COORDS.lat, STORE_COORDS.lng],
          [destLat, destLng],
        ],
        {
          color: "#3B82F6",
          weight: 4.5,
          opacity: 1,
          lineCap: "round",
          lineJoin: "round",
        }
      ).addTo(map);

      const bounds = L.latLngBounds([
        [STORE_COORDS.lat, STORE_COORDS.lng],
        [destLat, destLng],
      ]);
      map.fitBounds(bounds, { padding: [52, 52], maxZoom: 16 });

      mapRef.current = map;
      setMapReady(true);
    }

    initMap();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        destMarkerRef.current = null;
        riderMarkerRef.current = null;
        routeCasingRef.current = null;
        routeLineRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Toggle marker draggability when interactive mode switches
  useEffect(() => {
    if (!mapReady || !destMarkerRef.current) return;
    if (interactive) {
      destMarkerRef.current.dragging?.enable();
    } else {
      destMarkerRef.current.dragging?.disable();
    }
  }, [interactive, mapReady]);

  // Update destination pin, real ORS road polyline, and animated rider position
  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    import("leaflet").then(({ default: L }) => {
      const map = mapRef.current;
      if (!map) return;

      const roadPath: Array<[number, number]> =
        liveRoute && liveRoute.coordinates.length >= 2
          ? liveRoute.coordinates
          : [
              [STORE_COORDS.lat, STORE_COORDS.lng],
              [destLat, destLng],
            ];

      if (destMarkerRef.current) {
        destMarkerRef.current.setLatLng([destLat, destLng]);
      }

      if (routeCasingRef.current) {
        routeCasingRef.current.setLatLngs(roadPath);
      }
      if (routeLineRef.current) {
        routeLineRef.current.setLatLngs(roadPath);
      }

      if (showRider) {
        const t = Math.max(0, Math.min(1, riderProgress));
        const idx = Math.min(
          roadPath.length - 1,
          Math.floor(t * (roadPath.length - 1))
        );
        const [rLat, rLng] = roadPath[idx];

        if (!riderMarkerRef.current) {
          const riderIcon = L.divIcon({
            className: "pagers-rider-pin",
            html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:#10B981;border:3px solid #ffffff;box-shadow:0 0 0 6px rgba(16,185,129,0.25),0 8px 20px rgba(0,0,0,0.35);color:#0B1020;font-weight:800;font-size:14px;">🛵</div>`,
            iconSize: [36, 36],
            iconAnchor: [18, 18],
          });
          riderMarkerRef.current = L.marker([rLat, rLng], {
            icon: riderIcon,
            zIndexOffset: 500,
          }).addTo(map);
        } else {
          riderMarkerRef.current.setLatLng([rLat, rLng]);
        }
      } else if (riderMarkerRef.current) {
        riderMarkerRef.current.remove();
        riderMarkerRef.current = null;
      }

      const bounds = L.latLngBounds(roadPath);
      map.fitBounds(bounds, { padding: [52, 52], maxZoom: 16 });
    });
  }, [destLat, destLng, liveRoute, riderProgress, showRider, riderName, mapReady]);

  const handleRecenter = () => {
    if (!mapRef.current) return;
    import("leaflet").then(({ default: L }) => {
      if (!mapRef.current) return;
      const roadPath: Array<[number, number]> =
        liveRoute && liveRoute.coordinates.length >= 2
          ? liveRoute.coordinates
          : [
              [STORE_COORDS.lat, STORE_COORDS.lng],
              [destLat, destLng],
            ];
      mapRef.current.fitBounds(L.latLngBounds(roadPath), {
        padding: [52, 52],
        maxZoom: 16,
      });
    });
  };

  return (
    <div className="relative isolate space-y-2.5">
      {/* Interactive PH Address Search Bar (Shown only when unlocked / editing location) */}
      {interactive && onPinChange && (
        <div className="relative z-[600]">
          <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search street, condo, or landmark in QC (e.g. SM Fairview, Casa Milan)..."
            className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/15 text-xs text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#F5B800]"
          />
          {isSearching ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2 text-[#2563EB] dark:text-[#F5B800]" />
          ) : searchQuery ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSuggestions([]);
              }}
              aria-label="Clear address search"
              className="p-1 rounded-full text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white absolute right-2.5 top-1/2 -translate-y-1/2 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}

          {isSearching && suggestions.length === 0 && (
            <div className="absolute left-0 right-0 mt-1 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/15 shadow-xl p-3 space-y-2.5 z-[500]">
              <div className="flex items-center gap-2 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB] dark:text-[#F5B800]" />
                <span>Finding matching locations near Lagro &amp; QC...</span>
              </div>
              <div className="space-y-2 animate-pulse">
                <div className="h-8 rounded-xl bg-slate-100 dark:bg-white/5" />
                <div className="h-8 rounded-xl bg-slate-100 dark:bg-white/5 w-4/5" />
              </div>
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="absolute left-0 right-0 mt-1 rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/15 shadow-xl overflow-hidden z-[500]">
              <div className="px-3.5 py-2 border-b border-slate-100 dark:border-white/10 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                <span>{suggestions.length} locations found</span>
                {isSearching && (
                  <span className="inline-flex items-center gap-1 text-[#2563EB] dark:text-[#F5B800]">
                    <Loader2 className="w-3 h-3 animate-spin" /> Updating...
                  </span>
                )}
              </div>
              <div className="max-h-60 overflow-y-auto overscroll-contain divide-y divide-slate-100 dark:divide-white/5">
                {suggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      skipNextSearchRef.current = true;
                      onPinChange(s.lat, s.lng, s.label);
                      setSearchQuery(s.name);
                      setSuggestions([]);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-white/5 flex items-start gap-2 transition"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0F172A] dark:text-white truncate">
                        {s.name}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {s.label}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Unobstructed Street Map Canvas (Zero bottom HUD pills blocking the roads!) */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#080C18]">
        <div
          ref={containerRef}
          className={`w-full ${heightClass} z-0 ${
            theme === "dark"
              ? "[&_.leaflet-tile-pane]:invert [&_.leaflet-tile-pane]:hue-rotate-180 [&_.leaflet-tile-pane]:brightness-95 [&_.leaflet-tile-pane]:contrast-90"
              : ""
          }`}
        />

        {/* Compact Top-Right Map Controls: Recenter + Lock/Edit Status */}
        <div className="absolute top-3 right-3 z-[400] flex items-center gap-1.5">
          {!interactive && onRequestEdit && (
            <button
              type="button"
              onClick={onRequestEdit}
              className="px-3 py-1.5 rounded-full bg-white/95 dark:bg-[#131B2E]/95 backdrop-blur-md border border-slate-200 dark:border-white/15 shadow-md text-[11px] font-semibold text-[#0F172A] dark:text-white hover:border-[#2563EB] dark:hover:border-[#F5B800] flex items-center gap-1.5 transition"
            >
              <Lock className="w-3 h-3 text-[#2563EB] dark:text-[#F5B800]" />
              <span>Pin Locked · Click to Change</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRecenter}
            title="Recenter route on map"
            className="p-2 rounded-full bg-white/95 dark:bg-[#131B2E]/95 backdrop-blur-md border border-slate-200 dark:border-white/15 shadow-md text-[#0F172A] dark:text-white hover:border-[#2563EB] dark:hover:border-[#F5B800] transition"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Dedicated Below-Map Route & Travel Fee Bar (Keeps map 100% clear!) */}
      <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-[#0F172A] dark:text-white">
          {isRouting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB] dark:text-[#F5B800]" />
          ) : (
            <Navigation className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#F5B800]" />
          )}
          <span>Road Route:</span>
          <span className="font-mono font-bold text-[#2563EB] dark:text-[#F5B800]">
            {displayDistanceKm.toFixed(1)} km
          </span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span className="text-[#64748B] dark:text-[#94A3B8]">
            Est. {displayEta}
          </span>
        </div>

        <div className="flex items-center gap-1.5 font-bold">
          <Bike className="w-3.5 h-3.5 text-[#10B981]" />
          <span className="text-[#64748B] dark:text-[#94A3B8]">
            Travel Fee:
          </span>
          <span
            className={`font-mono ${
              displayFee === 0
                ? "text-emerald-600 dark:text-[#10B981]"
                : "text-[#0F172A] dark:text-[#F5B800]"
            }`}
          >
            {displayFee === 0 ? "FREE (₱500+)" : formatPhp(displayFee)}
          </span>
        </div>
      </div>
    </div>
  );
}
