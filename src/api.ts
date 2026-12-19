import { buildCoreStackHandle, type CoreStackEntityType } from "./codes-and-fuzzy";
import type { GeoJsonPoint, GeoJsonPolygon, GeoLibreAppAPI } from "./host-api";

export const DEFAULT_CORESTACK_API_URL = "https://api-doc.core-stack.org";
export const LOCAL_CORESTACK_API_URL = "http://localhost:8000";
export const DEFAULT_CORESTACK_WMS_URL = "https://geoserver.core-stack.org/geoserver/wms";

export const CREDENTIAL_API_KEY_NAME = "api-key";
export const CREDENTIAL_APPROVED_ORIGIN_NAME = "approved-api-origin";

const OFFICIAL_ORIGINS = new Set<string>([
  "https://api-doc.core-stack.org",
  "https://geoserver.core-stack.org",
]);

export type CoreStackSearchScope = "auto" | "view" | "nearby" | "india";

export interface CoreStackSettings {
  apiBaseUrl: string;
  geoserverWmsUrl: string;
  defaultScope: CoreStackSearchScope;
  enrichCodesOnLoad: boolean;
}

export const DEFAULT_CORESTACK_SETTINGS: CoreStackSettings = {
  apiBaseUrl: DEFAULT_CORESTACK_API_URL,
  geoserverWmsUrl: DEFAULT_CORESTACK_WMS_URL,
  defaultScope: "auto",
  enrichCodesOnLoad: true,
};

export function normalizeHttpUrl(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return fallback;
    if (parsed.username || parsed.password) return fallback;
    return trimmed;
  } catch {
    return fallback;
  }
}

export function normalizeCoreStackSettings(raw: unknown): CoreStackSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_CORESTACK_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const scope = obj.defaultScope;
  const validScope: CoreStackSearchScope =
    scope === "view" || scope === "nearby" || scope === "india" ? scope : "auto";
  return {
    apiBaseUrl: normalizeHttpUrl(obj.apiBaseUrl, DEFAULT_CORESTACK_API_URL),
    geoserverWmsUrl: normalizeHttpUrl(obj.geoserverWmsUrl, DEFAULT_CORESTACK_WMS_URL),
    defaultScope: validScope,
    enrichCodesOnLoad:
      typeof obj.enrichCodesOnLoad === "boolean"
        ? obj.enrichCodesOnLoad
        : DEFAULT_CORESTACK_SETTINGS.enrichCodesOnLoad,
  };
}

/**
 * Determine whether the user's saved CoRE Stack API key may be attached to
 * requests targeting `endpointUrl`.
 *
 * Security rule: a loaded `.geolibre.json` project can set `apiBaseUrl` to any
 * host, so saved device credentials are ONLY sent to the official CoRE Stack
 * origins OR to the single origin explicitly approved on this device via
 * `app.credentials.set("approved-api-origin", origin)`.
 */
export function canAttachSavedApiKey(
  endpointUrl: string,
  approvedOrigin?: string | null,
): boolean {
  try {
    const origin = new URL(endpointUrl).origin;
    if (OFFICIAL_ORIGINS.has(origin)) return true;
    if (approvedOrigin && approvedOrigin.trim()) {
      return new URL(approvedOrigin.trim()).origin === origin;
    }
    return false;
  } catch {
    return false;
  }
}

export function buildAuthHeadersForUrl(
  app: Pick<GeoLibreAppAPI, "credentials">,
  endpointUrl: string,
): Record<string, string> {
  const apiKey = app.credentials?.get(CREDENTIAL_API_KEY_NAME)?.trim();
  if (!apiKey) return {};
  const approved = app.credentials?.get(CREDENTIAL_APPROVED_ORIGIN_NAME)?.trim() || null;
  if (!canAttachSavedApiKey(endpointUrl, approved)) return {};
  return { "X-API-Key": apiKey };
}

export interface GazetteerHit {
  displayName: string;
  subtitle: string;
  entityType: string;
  entityId?: string;
  lat: number;
  lon: number;
  bbox: [number, number, number, number];
  inView: boolean;
  olc: string;
  digipin: string | null;
  csHandle: string;
  geometry: GeoJsonPoint | GeoJsonPolygon;
}

const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;

function parseBbox(raw: unknown): [number, number, number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const nums = raw.map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const [w, s, e, n] = nums;
  if (Math.abs(w) > 180 || Math.abs(e) > 180 || Math.abs(s) > 90 || Math.abs(n) > 90) return null;
  return [w, s, e, n];
}

function toCoreStackEntityType(raw: string): CoreStackEntityType {
  const upper = raw.toUpperCase();
  if (upper.includes("MWS") || upper.includes("WATERSHED")) return "MWS";
  if (upper.includes("VIL")) return "VIL";
  if (upper.includes("TEH") || upper.includes("BLOCK")) return "TEH";
  if (upper.includes("DIST")) return "DIST";
  if (upper.includes("STATE")) return "STATE";
  if (upper.includes("WB") || upper.includes("WATER")) return "WB";
  return "PT";
}

function normalizeGazetteerItem(raw: unknown): GazetteerHit | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  const props =
    rec.properties && typeof rec.properties === "object"
      ? (rec.properties as Record<string, unknown>)
      : rec;
  const bbox = parseBbox(rec.bbox) ?? parseBbox(props.bbox);
  const center = Array.isArray(rec.center) ? rec.center : Array.isArray(props.center) ? props.center : null;
  const lat = Number(rec.lat ?? rec.latitude ?? props.lat ?? (center ? center[1] : bbox ? (bbox[1] + bbox[3]) / 2 : NaN));
  const lon = Number(rec.lon ?? rec.lng ?? rec.longitude ?? props.lon ?? (center ? center[0] : bbox ? (bbox[0] + bbox[2]) / 2 : NaN));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return null;
  }
  const finalBbox: [number, number, number, number] = bbox ?? [lon, lat, lon, lat];
  const entityType = String(rec.entity_type ?? rec.entityType ?? props.entity_type ?? "place");
  const entityId =
    rec.entity_id ?? rec.entityId ?? props.mws_uid ?? props.uid ?? rec.id ?? undefined;
  const displayName = String(
    rec.display_name ?? rec.displayName ?? rec.name ?? props.name ?? `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
  );
  const hierarchyParts = [props.tehsil_name ?? rec.tehsil, props.district_name ?? rec.district, props.state_name ?? rec.state]
    .filter((v) => typeof v === "string" && v.trim())
    .map(String);
  const subtitle = hierarchyParts.length ? `${entityType} · ${hierarchyParts.join(", ")}` : entityType;
  const codes = buildCoreStackHandle(
    toCoreStackEntityType(entityType),
    lat,
    lon,
    entityId as string | number | undefined,
  );
  const locCodes =
    rec.location_codes && typeof rec.location_codes === "object"
      ? (rec.location_codes as Record<string, unknown>)
      : {};
  const olc = typeof locCodes.olc === "string" && locCodes.olc ? locCodes.olc : codes.olc;
  const digipin =
    typeof locCodes.digipin === "string" && locCodes.digipin ? locCodes.digipin : codes.digipin;
  const csHandle =
    typeof locCodes.core_stack_code === "string" && locCodes.core_stack_code
      ? locCodes.core_stack_code
      : codes.csHandle;

  const isArea = finalBbox[2] > finalBbox[0] && finalBbox[3] > finalBbox[1];
  const geometry: GeoJsonPoint | GeoJsonPolygon = isArea
    ? {
        type: "Polygon",
        coordinates: [
          [
            [finalBbox[0], finalBbox[1]],
            [finalBbox[2], finalBbox[1]],
            [finalBbox[2], finalBbox[3]],
            [finalBbox[0], finalBbox[3]],
            [finalBbox[0], finalBbox[1]],
          ],
        ],
      }
    : { type: "Point", coordinates: [lon, lat] };

  return {
    displayName,
    subtitle,
    entityType,
    entityId: entityId !== undefined ? String(entityId) : undefined,
    lat,
    lon,
    bbox: finalBbox,
    inView: Boolean(rec.in_view ?? rec.inView ?? false),
    olc,
    digipin,
    csHandle,
    geometry,
  };
}

export async function searchCoreStackGazetteer(
  app: Pick<GeoLibreAppAPI, "credentials" | "nativeFetch">,
  settings: CoreStackSettings,
  query: string,
  options: {
    scope: CoreStackSearchScope;
    viewBounds?: [number, number, number, number] | null;
    zoom?: number;
    limit?: number;
    signal?: AbortSignal;
    fetchImpl?: typeof globalThis.fetch;
  },
): Promise<{ hits: GazetteerHit[]; error?: string }> {
  const base = settings.apiBaseUrl.replace(/\/+$/, "");
  const url = new URL(`${base}/api/v2/search/`);
  url.searchParams.set("q", query);
  url.searchParams.set("limit", String(options.limit ?? 8));
  url.searchParams.set("search_scope", options.scope);
  url.searchParams.set("soft_scope", "true");
  if (options.viewBounds) {
    const [w, s, e, n] = options.viewBounds;
    url.searchParams.set("view_bbox", `${w.toFixed(6)},${s.toFixed(6)},${e.toFixed(6)},${n.toFixed(6)}`);
    url.searchParams.set("bias_lat", ((s + n) / 2).toFixed(6));
    url.searchParams.set("bias_lon", ((w + e) / 2).toFixed(6));
  }
  if (typeof options.zoom === "number" && Number.isFinite(options.zoom)) {
    url.searchParams.set("zoom", options.zoom.toFixed(2));
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...buildAuthHeadersForUrl(app, url.toString()),
  };
  const http = options.fetchImpl ?? app.nativeFetch ?? globalThis.fetch;

  try {
    const response = await http(url.toString(), {
      method: "GET",
      headers,
      signal: options.signal,
      redirect: "error",
    });
    if (!response.ok) {
      return { hits: [], error: `CoRE Stack API returned HTTP ${response.status}` };
    }
    const text = await response.text();
    if (text.length > MAX_RESPONSE_BYTES) {
      return { hits: [], error: "Response exceeded 5 MB safety limit" };
    }
    const payload = JSON.parse(text) as Record<string, unknown>;
    const container =
      payload.data && typeof payload.data === "object"
        ? (payload.data as Record<string, unknown>)
        : payload;
    const rawItems =
      [container.results, container.items, container.hits, container.features].find(Array.isArray) ?? [];
    const hits = (rawItems as unknown[])
      .map(normalizeGazetteerItem)
      .filter((h): h is GazetteerHit => h !== null);
    return { hits };
  } catch (err) {
    if (options.signal?.aborted) return { hits: [] };
    return {
      hits: [],
      error: err instanceof Error ? err.message : "Could not reach CoRE Stack API",
    };
  }
}

export interface CoreStackLayerPreset {
  id: string;
  name: string;
  wmsLayer: string;
  category: string;
  description: string;
  opacity: number;
}

/** Curated CoRE Stack WMS layers hosted on GeoServer (`geoserver.core-stack.org`). */
export const CURATED_CORESTACK_LAYERS: readonly CoreStackLayerPreset[] = [
  {
    id: "mws-boundaries",
    name: "CoRE Stack — Micro-Watershed Boundaries",
    wmsLayer: "corestack:mws_boundaries",
    category: "Hydrology",
    description: "Micro-watershed (MWS) hydrological polygons across CoRE Stack blocks.",
    opacity: 0.75,
  },
  {
    id: "surface-waterbodies",
    name: "CoRE Stack — Surface Waterbodies",
    wmsLayer: "corestack:surface_waterbodies",
    category: "Hydrology",
    description: "Remote-sensed surface waterbodies & seasonal tanks.",
    opacity: 0.8,
  },
  {
    id: "lulc-latest",
    name: "CoRE Stack — Land Use / Land Cover (LULC)",
    wmsLayer: "corestack:lulc_latest",
    category: "Ecology",
    description: "Multi-class cropping, forest, scrub, built-up, and water classification.",
    opacity: 0.75,
  },
  {
    id: "drainage-lines",
    name: "CoRE Stack — Drainage Network",
    wmsLayer: "corestack:drainage_lines",
    category: "Hydrology",
    description: "Stream order drainage network derived from DEM hydrology.",
    opacity: 0.85,
  },
  {
    id: "terrain-slope",
    name: "CoRE Stack — Terrain & Slope",
    wmsLayer: "corestack:terrain_slope",
    category: "Terrain",
    description: "Elevation & slope classes for watershed conservation planning.",
    opacity: 0.7,
  },
  {
    id: "admin-boundaries",
    name: "CoRE Stack — Administrative Boundaries",
    wmsLayer: "corestack:admin_boundaries",
    category: "Data",
    description: "State, district, tehsil/block, and village administrative boundaries.",
    opacity: 0.75,
  },
];
