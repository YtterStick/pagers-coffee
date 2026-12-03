import { NextRequest, NextResponse } from "next/server";
import { STORE_COORDS } from "@/lib/delivery";

interface GeoResult {
  id: string;
  name: string;
  label: string;
  lat: number;
  lng: number;
}

// High-accuracy QC / Fairview / Lagro / Novaliches local landmarks so popular spots always resolve cleanly
const LOCAL_QC_LANDMARKS: GeoResult[] = [
  {
    id: "lm-sm-fairview",
    name: "SM City Fairview",
    label: "SM City Fairview, Quirino Hwy cor. Regalado Ave, Novaliches, Quezon City",
    lat: 14.734,
    lng: 121.0574,
  },
  {
    id: "lm-fairview-terraces",
    name: "Ayala Malls Fairview Terraces",
    label: "Ayala Malls Fairview Terraces, Quirino Hwy, Novaliches, Quezon City",
    lat: 14.7347,
    lng: 121.0604,
  },
  {
    id: "lm-robinsons-novaliches",
    name: "Robinsons Novaliches",
    label: "Robinsons Novaliches, Quirino Hwy, Brgy. Pasong Putik, Quezon City",
    lat: 14.7367,
    lng: 121.0585,
  },
  {
    id: "lm-casa-milan",
    name: "Casa Milan Subdivision",
    label: "Casa Milan Subdivision, Commonwealth Ave, Brgy. Greater Lagro, Quezon City",
    lat: 14.7288,
    lng: 121.0668,
  },
  {
    id: "lm-gv-square",
    name: "GV Square, Lagro",
    label: "GV Square, Casa Milan Subd., Commonwealth Ave, Brgy. Lagro, Quezon City",
    lat: 14.7259,
    lng: 121.0645,
  },
  {
    id: "lm-feu-nrmf",
    name: "FEU-NRMF Medical Center",
    label: "FEU-NRMF Medical Center, Regalado Ave, West Fairview, Quezon City",
    lat: 14.7068,
    lng: 121.0679,
  },
  {
    id: "lm-olfu-lagro",
    name: "Our Lady of Fatima University (Lagro)",
    label: "Our Lady of Fatima University, Regalado Ave, Brgy. Greater Lagro, Quezon City",
    lat: 14.7277,
    lng: 121.0617,
  },
  {
    id: "lm-neopolitan",
    name: "Neopolitan Business Park",
    label: "Neopolitan Business Park, Belfast St., Brgy. Greater Lagro, Quezon City",
    lat: 14.7315,
    lng: 121.0619,
  },
  {
    id: "lm-litex",
    name: "Litex Market / Commonwealth",
    label: "Litex Market, Commonwealth Ave, Brgy. Commonwealth, Quezon City",
    lat: 14.6964,
    lng: 121.0846,
  },
  {
    id: "lm-zabarte",
    name: "Zabarte Town Center",
    label: "Zabarte Town Center, Zabarte Rd., Novaliches, Quezon City",
    lat: 14.7495,
    lng: 121.0448,
  },
];

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();

  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const qLower = q.toLowerCase();
  const results: GeoResult[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: GeoResult) => {
    const key = `${item.name.toLowerCase()}-${item.lat.toFixed(3)}-${item.lng.toFixed(3)}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push(item);
  };

  // 1. Instant local QC landmark matches (token-based so "sm fairview" / "fairview sm" matches "SM City Fairview")
  const qTokens = qLower
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  for (const lm of LOCAL_QC_LANDMARKS) {
    const haystack = `${lm.name} ${lm.label}`.toLowerCase();
    if (
      qTokens.length > 0 &&
      qTokens.every((tok) => haystack.includes(tok))
    ) {
      pushUnique(lm);
    }
  }

  // 2. OpenStreetMap Nominatim (great PH streets, subdivisions, condos & malls)
  try {
    const nomUrl = new URL("https://nominatim.openstreetmap.org/search");
    nomUrl.searchParams.set("format", "json");
    nomUrl.searchParams.set("countrycodes", "ph");
    nomUrl.searchParams.set("viewbox", "120.96,14.82,121.16,14.60");
    nomUrl.searchParams.set("limit", "5");
    nomUrl.searchParams.set("q", q);

    const nomRes = await fetch(nomUrl.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": "PagersCoffeeHouse/1.0 (Lagro QC)",
      },
      cache: "no-store",
    });

    if (nomRes.ok) {
      const nomData: Array<{
        place_id?: number;
        display_name?: string;
        name?: string;
        lat?: string;
        lon?: string;
      }> = await nomRes.json();

      for (const item of nomData) {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const display = item.display_name || item.name || q;
        const shortName = item.name || display.split(",")[0] || q;
        pushUnique({
          id: `nom-${item.place_id || `${lat}-${lng}`}`,
          name: shortName,
          label: display,
          lat,
          lng,
        });
      }
    }
  } catch {
    // fall through to ORS
  }

  // 3. OpenRouteService Geocode fallback if we still have < 4 results
  const apiKey = process.env.ORS_API_KEY;
  if (apiKey && results.length < 4) {
    try {
      const url = new URL("https://api.openrouteservice.org/geocode/search");
      url.searchParams.set("api_key", apiKey);
      url.searchParams.set("text", q);
      url.searchParams.set("boundary.country", "PH");
      url.searchParams.set("focus.point.lat", String(STORE_COORDS.lat));
      url.searchParams.set("focus.point.lon", String(STORE_COORDS.lng));
      url.searchParams.set("size", "5");

      const res = await fetch(url.toString(), {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });

      if (res.ok) {
        const data = await res.json();
        const features: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: { id?: string; label?: string; name?: string };
        }> = data?.features || [];

        for (const f of features) {
          if (!Array.isArray(f.geometry?.coordinates)) continue;
          const [lng, lat] = f.geometry.coordinates;
          pushUnique({
            id: f.properties?.id || `ors-${lat}-${lng}`,
            name: f.properties?.name || f.properties?.label || q,
            label: f.properties?.label || f.properties?.name || q,
            lat,
            lng,
          });
        }
      }
    } catch {
      // ignore
    }
  }

  return NextResponse.json({ results: results.slice(0, 10) });
}
