import {
  buildCoreStackHandle,
  scoreIndicFuzzy,
  type CoreStackEntityType,
} from "./codes-and-fuzzy";
import { titleCaseSlug } from "./dom";
import type {
  GeoJsonFeatureCollection,
  GeoJsonPoint,
  GeoJsonPolygon,
  GeoLibreAppAPI,
} from "./host-api";
import {
  COMPACT_FIELD_ALIASES,
  COMPACT_LAYER_METADATA,
  COMPACT_PAN_INDIA_COLLECTIONS,
  COMPACT_STAC_BLOCKS,
} from "./stac-index-data";

export const DEFAULT_STAC_ROOT_URL = "https://catalog.stac.core-stack.org/catalog.json";
export const MIRROR_STAC_ROOT_URL =
  "https://spatio-temporal-asset-catalog.s3.ap-south-1.amazonaws.com/CorestackCatalogs_merged_collection/catalog.json";
export const DEFAULT_STAC_API_URL = "https://api.stac.core-stack.org";
export const DEFAULT_QML_BASE_URL =
  "https://raw.githubusercontent.com/core-stack-org/QGIS-Styles/main/";
export const DEFAULT_GAZETTEER_API_URL = "https://api-doc.core-stack.org";
export const LOCAL_GAZETTEER_API_URL = "http://localhost:8000";

export type CoreStackSearchScope = "auto" | "view" | "nearby" | "india";

export interface CoreStackSettings {
  stacRootUrl: string;
  stacMirrorUrl: string;
  stacApiUrl: string;
  apiBaseUrl: string;
  defaultScope: CoreStackSearchScope;
  enrichCodesOnLoad: boolean;
  clipVectorsToViewport: boolean;
  includeLiveStacApiUnion: boolean;
  activeBlockSlug: string;
}

export const DEFAULT_CORESTACK_SETTINGS: CoreStackSettings = {
  stacRootUrl: DEFAULT_STAC_ROOT_URL,
  stacMirrorUrl: MIRROR_STAC_ROOT_URL,
  stacApiUrl: DEFAULT_STAC_API_URL,
  apiBaseUrl: DEFAULT_GAZETTEER_API_URL,
  defaultScope: "auto",
  enrichCodesOnLoad: true,
  clipVectorsToViewport: false,
  includeLiveStacApiUnion: false,
  activeBlockSlug: "",
};

const MAX_RESPONSE_BYTES = 45 * 1024 * 1024;
const YEAR_SUFFIX_RE = /^(.+?)_((?:19|20)\d{2})(?:_((?:19|20)\d{2}))?$/;
const DUP_EPSG_RE = /^(?:EPSG:)+(\d+)$/i;
const FIXED_YEAR_VECTOR_STEMS = new Set([
  "antyodaya_2020_vector",
  "ccd_vector_2017_2023",
  "ch_vector_2017_2023",
  "tree_cover_change_vector_2017_2023",
]);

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
    stacRootUrl: normalizeHttpUrl(obj.stacRootUrl, DEFAULT_STAC_ROOT_URL),
    stacMirrorUrl: normalizeHttpUrl(obj.stacMirrorUrl, MIRROR_STAC_ROOT_URL),
    stacApiUrl: normalizeHttpUrl(obj.stacApiUrl, DEFAULT_STAC_API_URL),
    apiBaseUrl: normalizeHttpUrl(obj.apiBaseUrl, DEFAULT_GAZETTEER_API_URL),
    defaultScope: validScope,
    enrichCodesOnLoad:
      typeof obj.enrichCodesOnLoad === "boolean"
        ? obj.enrichCodesOnLoad
        : DEFAULT_CORESTACK_SETTINGS.enrichCodesOnLoad,
    clipVectorsToViewport:
      typeof obj.clipVectorsToViewport === "boolean"
        ? obj.clipVectorsToViewport
        : DEFAULT_CORESTACK_SETTINGS.clipVectorsToViewport,
    includeLiveStacApiUnion:
      typeof obj.includeLiveStacApiUnion === "boolean"
        ? obj.includeLiveStacApiUnion
        : DEFAULT_CORESTACK_SETTINGS.includeLiveStacApiUnion,
    activeBlockSlug:
      typeof obj.activeBlockSlug === "string" ? obj.activeBlockSlug.trim().slice(0, 160) : "",
  };
}

/**
 * Parse JSON tolerating trailing stray bytes (seen on some legacy S3 STAC collections).
 */
export function parseJsonLenient(text: string): Record<string, unknown> {
  const trimmed = text.trimStart();
  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Expected STAC JSON object");
    }
    return parsed as Record<string, unknown>;
  } catch {
    // Walk braces to recover the first complete JSON object
    let depth = 0;
    let inString = false;
    let escaped = false;
    let start = -1;
    for (let i = 0; i < trimmed.length; i += 1) {
      const ch = trimmed[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        if (depth === 0) start = i;
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
        if (depth === 0 && start !== -1) {
          const parsed = JSON.parse(trimmed.slice(start, i + 1));
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            return parsed as Record<string, unknown>;
          }
          break;
        }
      }
    }
    throw new Error("Invalid STAC JSON payload");
  }
}

export function sanitizeProjCode(raw: unknown): string {
  if (raw === null || raw === undefined || raw === "") return "EPSG:4326";
  const s = String(raw).trim();
  const m = DUP_EPSG_RE.exec(s);
  if (m) return `EPSG:${m[1]}`;
  if (/^\d+$/.test(s)) return `EPSG:${s}`;
  return s;
}

export function sanitizeStacUrl(url: string): string {
  const raw = (url || "").trim();
  if (!raw) return "";
  return raw.replace(/\s+([/:])/g, "$1").replace(/ /g, "%20");
}

export function resolveStacHref(fetchedUrl: string, linkHref: string): string {
  const href = (linkHref || "").trim();
  if (!href) return "";
  if (/^https?:\/\//i.test(href)) return sanitizeStacUrl(href);
  try {
    return sanitizeStacUrl(new URL(href, fetchedUrl).href);
  } catch {
    return sanitizeStacUrl(href);
  }
}

export function normalizeQmlUrl(rawUrl: string): string {
  const url = (rawUrl || "").trim();
  if (!/^https?:\/\//i.test(url)) return "";
  return url.replace(
    "raw.githubusercontent.com/core-stack-org/QGIS-Styles/refs/heads/main/",
    "raw.githubusercontent.com/core-stack-org/QGIS-Styles/main/",
  );
}

export function validateWgs84Bbox(raw: unknown): [number, number, number, number] | null {
  if (!Array.isArray(raw) || raw.length < 4) return null;
  const w = Number(raw[0]);
  const s = Number(raw[1]);
  const e = Number(raw[2]);
  const n = Number(raw[3]);
  if (![w, s, e, n].every(Number.isFinite)) return null;
  if (w < -180 || e > 180 || s < -90 || n > 90 || w >= e || s >= n) return null;
  if (w === 0 && s === 0) return null;
  return [w, s, e, n];
}

export function deriveWmsFromWcsOrWfs(dataHref: string): { wmsUrl: string; layers: string } | null {
  const clean = sanitizeStacUrl(dataHref);
  if (!clean) return null;
  try {
    const parsed = new URL(clean);
    if (!parsed.pathname.includes("/geoserver/")) return null;
    const layers =
      parsed.searchParams.get("CoverageId") ??
      parsed.searchParams.get("coverage") ??
      parsed.searchParams.get("typeName") ??
      parsed.searchParams.get("TYPENAME") ??
      "";
    if (!layers) return null;
    const wmsPath = parsed.pathname.replace(/\/(?:wcs|wfs|ows)$/i, "/wms");
    return {
      wmsUrl: `${parsed.origin}${wmsPath}`,
      layers: layers.trim(),
    };
  } catch {
    return null;
  }
}

export function stripBlockPrefix(
  itemId: string,
  state = "",
  district = "",
  block = "",
): string {
  const clean = itemId || "";
  if (state && district && block) {
    const prefix = `${state}_${district}_${block}_`.toLowerCase();
    if (clean.toLowerCase().startsWith(prefix)) return clean.slice(prefix.length);
  }
  const parts = [state, district, block].filter(Boolean);
  if (parts.length === 3) {
    const alt = `${parts.map((p) => p.replace(/[^a-zA-Z0-9_-]/g, "")).join("_")}_`.toLowerCase();
    if (clean.toLowerCase().startsWith(alt)) return clean.slice(alt.length);
  }
  return clean;
}

export function parseLayerKeyAndYear(stem: string): { layerKey: string; year: string | null } {
  const low = (stem || "").toLowerCase();
  if (FIXED_YEAR_VECTOR_STEMS.has(low) || low.endsWith("_vector")) {
    return { layerKey: stem, year: null };
  }
  if (low.includes("_vector_")) {
    const mv = YEAR_SUFFIX_RE.exec(stem);
    if (mv && mv[3]) return { layerKey: stem, year: null };
    if (mv) return { layerKey: mv[1], year: mv[2] };
    return { layerKey: stem, year: null };
  }
  const m = YEAR_SUFFIX_RE.exec(stem);
  if (m) {
    return {
      layerKey: m[1],
      year: m[3] ? `${m[2]}-${m[3]}` : m[2],
    };
  }
  return { layerKey: stem, year: null };
}

export function inferThemeAndDisplayName(
  layerKey: string,
  itemTitle = "",
  keywords: readonly string[] = [],
): { displayName: string; theme: string; layerType: "raster" | "vector"; qmlUrl: string } {
  const meta = COMPACT_LAYER_METADATA[layerKey];
  const lk = (layerKey || "").toLowerCase();
  let displayName = meta?.n || "";
  if (!displayName && itemTitle) {
    displayName = itemTitle.replace(/\s*\(?(?:19|20)\d{2}\)?\s*$/, "").trim() || itemTitle;
  }
  if (!displayName) {
    displayName = titleCaseSlug(layerKey.replace(/_(?:raster|vector)$/i, "")) || layerKey;
  }
  const layerType: "raster" | "vector" = meta
    ? meta.t === "r"
      ? "raster"
      : "vector"
    : lk.includes("raster")
      ? "raster"
      : "vector";
  let theme = meta?.th || "";
  if (!theme) {
    const blob = `${lk} ${displayName.toLowerCase()} ${keywords.join(" ").toLowerCase()}`;
    if (
      /(clart|water|well|aquifer|groundwater|soge|drainage|stream|river|canal|mws_connectivity|depression|catchment|recharge)/.test(
        blob,
      )
    ) {
      theme = "Hydrology";
    } else if (/(lulc|land_use|crop|farm|agri|kharif|rabi|ndvi)/.test(blob)) {
      theme = "Land Use & Cropping";
    } else if (/(tree|forest|canopy|restoration|afforest|deforest|biomass|carbon|grassland|fire)/.test(blob)) {
      theme = "Tree & Forest";
    } else if (/(drought|rain|climate|heat|dryspell|flood|precip)/.test(blob)) {
      theme = "Climate & Drought";
    } else if (/(soil|terrain|slope|dem|elev|litholog|geolog)/.test(blob)) {
      theme = "Terrain & Soil";
    } else if (/(shrug|antyodaya|nrega|village|admin|census|pop|wealth|livestock|facilit|poverty|csr|conflict|credit)/.test(blob)) {
      theme = "Socio-Economic & Welfare";
    } else {
      theme = "Emerging CoRE Stack Layers";
    }
  }
  const qmlUrl = meta?.s
    ? /^https?:\/\//i.test(meta.s)
      ? meta.s
      : `${DEFAULT_QML_BASE_URL}${meta.s}`
    : "";
  return { displayName, theme, layerType, qmlUrl };
}

export function resolveFieldAlias(
  fieldName: string,
  tableColumns?: readonly Record<string, unknown>[],
): string {
  if (tableColumns && tableColumns.length > 0) {
    const target = fieldName.toLowerCase();
    for (const col of tableColumns) {
      const cname = String(col.name ?? "").toLowerCase();
      if (cname === target) {
        const desc = String(col.description ?? col.title ?? "").trim();
        const unit = String(col.unit ?? "").trim();
        if (desc && desc !== fieldName) {
          return unit ? `${desc} [${unit}]` : desc;
        }
      }
    }
  }
  return COMPACT_FIELD_ALIASES[fieldName] ?? fieldName;
}

export interface StacBlockSummary {
  slug: string; // state/district/block
  state: string;
  district: string;
  block: string;
  stateLabel: string;
  districtLabel: string;
  blockLabel: string;
  bbox: [number, number, number, number];
  lat: number;
  lon: number;
  itemCount: number;
  collectionUrl: string;
  olc: string;
  digipin: string | null;
  csHandle: string;
}

export interface PanIndiaCollectionSummary {
  id: string;
  title: string;
  collectionUrl: string;
  items: Array<{ id: string; title: string; href: string; layerType: "raster" | "vector" }>;
}

export interface StacItemRef {
  itemId: string;
  layerKey: string;
  year: string | null;
  href: string;
  title: string;
  layerType: "raster" | "vector";
  theme: string;
}

export interface StacLayerSeries {
  layerKey: string;
  displayName: string;
  theme: string;
  layerType: "raster" | "vector";
  itemsByYear: Record<string, StacItemRef>;
  sortedYears: string[];
  latestItem: StacItemRef;
}

export interface StacClassificationClass {
  value: number;
  name?: string;
  description?: string;
  color_hint?: string;
}

export interface ParsedStacItem {
  itemId: string;
  itemUrl: string;
  title: string;
  description: string;
  bbox: [number, number, number, number] | null;
  projCode: string;
  gsd: number | null;
  startDatetime: string;
  endDatetime: string;
  keywords: string[];
  dataHref: string;
  dataMediaType: string;
  styleHref: string;
  thumbnailHref: string;
  tableColumns: Record<string, unknown>[];
  classificationClasses: StacClassificationClass[];
  isRaster: boolean;
  wmsInfo: { wmsUrl: string; layers: string } | null;
}

export interface ActivityLedgerEntry {
  time: string;
  action: "reused_map" | "memory_cache" | "downloaded";
  label: string;
  layerKey: string;
  scope: string;
  sizeBytes: number;
  url: string;
}

export interface StacSearchHit {
  kind: "block" | "layer" | "pan_india";
  title: string;
  subtitle: string;
  score: number;
  inView: boolean;
  block?: StacBlockSummary;
  layerKey?: string;
  panIndiaItem?: { collectionId: string; itemId: string; href: string };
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

export function parseStacItemDoc(doc: Record<string, unknown>, itemUrl: string): ParsedStacItem {
  const props = (doc.properties && typeof doc.properties === "object"
    ? doc.properties
    : {}) as Record<string, unknown>;
  const assets = (doc.assets && typeof doc.assets === "object"
    ? doc.assets
    : {}) as Record<string, Record<string, unknown>>;
  const dataAsset = assets.data ?? {};
  const styleAsset = assets.style ?? {};
  const thumbAsset = assets.thumbnail ?? {};
  const geeAsset = assets.gee_asset ?? {};

  const rawClasses =
    dataAsset["classification:classes"] ??
    geeAsset["classification:classes"] ??
    props["classification:classes"] ??
    [];
  const classes: StacClassificationClass[] = Array.isArray(rawClasses)
    ? rawClasses
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
        .map((c) => ({
          value: Number(c.value),
          name: typeof c.name === "string" ? c.name : undefined,
          description: typeof c.description === "string" ? c.description : undefined,
          color_hint: typeof c.color_hint === "string" ? c.color_hint : undefined,
        }))
        .filter((c) => Number.isFinite(c.value))
    : [];

  const rawCols = props["table:columns"] ?? dataAsset["table:columns"] ?? [];
  const tableColumns = Array.isArray(rawCols)
    ? rawCols.filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
    : [];

  const rawKw = props.keywords;
  const keywords = Array.isArray(rawKw)
    ? rawKw.map(String)
    : typeof rawKw === "string"
      ? rawKw.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

  const itemId = String(doc.id ?? "");
  const dataHref = sanitizeStacUrl(String(dataAsset.href ?? ""));
  const dataMediaType = String(dataAsset.type ?? "");
  const mt = dataMediaType.toLowerCase();
  const idLow = itemId.toLowerCase();
  const isRaster =
    mt.includes("tiff") ||
    dataHref.toLowerCase().includes("wcs") ||
    classes.length > 0 ||
    idLow.endsWith("_raster") ||
    idLow.includes("_raster_");

  return {
    itemId,
    itemUrl,
    title: String(props.title ?? itemId),
    description: String(props.description ?? ""),
    bbox: validateWgs84Bbox(doc.bbox),
    projCode: sanitizeProjCode(
      props["proj:code"] ?? (props["proj:epsg"] ? `EPSG:${String(props["proj:epsg"])}` : null),
    ),
    gsd: props.gsd !== undefined && props.gsd !== null && props.gsd !== "" ? Number(props.gsd) : null,
    startDatetime: String(props.start_datetime ?? ""),
    endDatetime: String(props.end_datetime ?? ""),
    keywords,
    dataHref,
    dataMediaType,
    styleHref: normalizeQmlUrl(String(styleAsset.href ?? "")),
    thumbnailHref: sanitizeStacUrl(String(thumbAsset.href ?? "")),
    tableColumns,
    classificationClasses: classes,
    isRaster,
    wmsInfo: deriveWmsFromWcsOrWfs(dataHref),
  };
}

function nowTimeString(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

export class CoreStackStacClient {
  private blocksCache: StacBlockSummary[] | null = null;
  private panIndiaCache: PanIndiaCollectionSummary[] | null = null;
  private jsonCache = new Map<string, Record<string, unknown>>();
  private itemCache = new Map<string, ParsedStacItem>();
  private seriesCache = new Map<string, StacLayerSeries[]>();
  private vectorCache = new Map<string, { fc: GeoJsonFeatureCollection; bytes: number }>();
  private qmlCache = new Map<string, string>();
  private activityLog: ActivityLedgerEntry[] = [];
  private listeners = new Set<() => void>();

  constructor(private getSettings: () => CoreStackSettings) {}

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  private getRootBase(): string {
    return this.getSettings().stacRootUrl.replace(/\/catalog\.json$/i, "").replace(/\/+$/, "");
  }

  private getMirrorBase(): string {
    return this.getSettings().stacMirrorUrl.replace(/\/catalog\.json$/i, "").replace(/\/+$/, "");
  }

  getAllBlocks(): StacBlockSummary[] {
    if (this.blocksCache) return this.blocksCache;
    const base = this.getRootBase();
    this.blocksCache = COMPACT_STAC_BLOCKS.map(([state, district, block, bbox, itemCount]) => {
      const [w, s, e, n] = bbox;
      const lat = (s + n) / 2;
      const lon = (w + e) / 2;
      const slug = `${state}/${district}/${block}`;
      const codes = buildCoreStackHandle("TEH", lat, lon, `${state}.${district}.${block}`);
      return {
        slug,
        state,
        district,
        block,
        stateLabel: titleCaseSlug(state),
        districtLabel: titleCaseSlug(district),
        blockLabel: titleCaseSlug(block),
        bbox: [w, s, e, n],
        lat,
        lon,
        itemCount,
        collectionUrl: `${base}/tehsil_wise/${state}/${district}/${block}/collection.json`,
        olc: codes.olc,
        digipin: codes.digipin,
        csHandle: codes.csHandle,
      };
    });
    return this.blocksCache;
  }

  getPanIndiaCollections(): PanIndiaCollectionSummary[] {
    if (this.panIndiaCache) return this.panIndiaCache;
    const base = `${this.getRootBase()}/PanIndiaCatalogs`;
    this.panIndiaCache = COMPACT_PAN_INDIA_COLLECTIONS.map(([id, title, items]) => ({
      id,
      title,
      collectionUrl: `${base}/${id}/collection.json`,
      items: items.map(([itemId, relHref]) => ({
        id: itemId,
        title: titleCaseSlug(itemId.replace(/_(?:raster|vector)$/i, "")),
        href: /^https?:\/\//i.test(relHref) ? relHref : `${base}/${relHref}`,
        layerType: itemId.toLowerCase().includes("raster") ? "raster" : "vector",
      })),
    }));
    return this.panIndiaCache;
  }

  getBlockBySlug(slug: string): StacBlockSummary | null {
    const clean = slug.trim().toLowerCase().replace(/^\/+|\/+$/g, "");
    if (!clean) return null;
    const blocks = this.getAllBlocks();
    const exact = blocks.find((b) => b.slug.toLowerCase() === clean);
    if (exact) return exact;
    return blocks.find((b) => b.block.toLowerCase() === clean) ?? null;
  }

  getStates(): string[] {
    return Array.from(new Set(this.getAllBlocks().map((b) => b.state))).sort();
  }

  getDistricts(state: string): string[] {
    return Array.from(
      new Set(this.getAllBlocks().filter((b) => b.state === state).map((b) => b.district)),
    ).sort();
  }

  getBlocksInDistrict(state: string, district: string): StacBlockSummary[] {
    return this.getAllBlocks()
      .filter((b) => b.state === state && b.district === district)
      .sort((a, b) => a.blockLabel.localeCompare(b.blockLabel));
  }

  findEnclosingBlocks(lat: number, lon: number, maxResults = 3): StacBlockSummary[] {
    const containing: Array<{ d2: number; b: StacBlockSummary }> = [];
    const nearest: Array<{ d2: number; b: StacBlockSummary }> = [];
    for (const b of this.getAllBlocks()) {
      const [w, s, e, n] = b.bbox;
      const d2 = (b.lon - lon) ** 2 + (b.lat - lat) ** 2;
      if (lon >= w && lon <= e && lat >= s && lat <= n) {
        containing.push({ d2, b });
      } else {
        nearest.push({ d2, b });
      }
    }
    if (containing.length > 0) {
      containing.sort((a, b) => a.d2 - b.d2);
      return containing.slice(0, maxResults).map((x) => x.b);
    }
    nearest.sort((a, b) => a.d2 - b.d2);
    return nearest
      .filter((x) => x.d2 <= 0.45 * 0.45)
      .slice(0, maxResults)
      .map((x) => x.b);
  }

  findBlockForViewport(viewBounds: readonly [number, number, number, number] | null): StacBlockSummary | null {
    if (!viewBounds) return null;
    const [w, s, e, n] = viewBounds;
    const cx = (w + e) / 2;
    const cy = (s + n) / 2;
    return this.findEnclosingBlocks(cy, cx, 1)[0] ?? null;
  }

  searchIndex(
    query: string,
    viewBounds?: readonly [number, number, number, number] | null,
    limit = 12,
  ): StacSearchHit[] {
    const q = query.trim();
    if (q.length < 2) return [];
    const hits: StacSearchHit[] = [];
    const overlapsView = (bb: readonly [number, number, number, number]): boolean =>
      Boolean(
        viewBounds &&
          bb[0] <= viewBounds[2] &&
          bb[2] >= viewBounds[0] &&
          bb[1] <= viewBounds[3] &&
          bb[3] >= viewBounds[1],
      );

    for (const b of this.getAllBlocks()) {
      const blockScore = scoreIndicFuzzy(q, b.blockLabel);
      const distScore = scoreIndicFuzzy(q, `${b.blockLabel} ${b.districtLabel} ${b.stateLabel}`);
      const score = Math.max(blockScore, distScore * 0.94);
      if (score < 0.52) continue;
      const inView = overlapsView(b.bbox);
      hits.push({
        kind: "block",
        title: `${b.blockLabel} Block`,
        subtitle: `${b.districtLabel}, ${b.stateLabel} · ${b.itemCount} STAC layers`,
        score: score + (inView ? 0.12 : 0),
        inView,
        block: b,
      });
    }

    for (const [layerKey, meta] of Object.entries(COMPACT_LAYER_METADATA)) {
      const s1 = scoreIndicFuzzy(q, meta.n);
      const s2 = scoreIndicFuzzy(q, `${meta.n} ${meta.th} ${layerKey}`);
      const score = Math.max(s1, s2 * 0.88);
      if (score < 0.62) continue;
      hits.push({
        kind: "layer",
        title: meta.n,
        subtitle: `${meta.th} · ${meta.t === "r" ? "Raster" : "Vector"} STAC Layer (${layerKey})`,
        score: score - 0.05,
        inView: false,
        layerKey,
      });
    }

    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, limit);
  }

  recordActivity(entry: Omit<ActivityLedgerEntry, "time">): void {
    this.activityLog.unshift({ ...entry, time: nowTimeString() });
    if (this.activityLog.length > 120) this.activityLog.length = 120;
    this.emit();
  }

  getActivityLog(): readonly ActivityLedgerEntry[] {
    return this.activityLog;
  }

  clearCaches(): void {
    this.jsonCache.clear();
    this.itemCache.clear();
    this.seriesCache.clear();
    this.vectorCache.clear();
    this.qmlCache.clear();
    this.emit();
  }

  getCachedVector(cacheKey: string): { fc: GeoJsonFeatureCollection; bytes: number } | undefined {
    return this.vectorCache.get(cacheKey);
  }

  setCachedVector(cacheKey: string, fc: GeoJsonFeatureCollection, bytes: number): void {
    if (this.vectorCache.size > 40) {
      const oldest = this.vectorCache.keys().next().value;
      if (oldest) this.vectorCache.delete(oldest);
    }
    this.vectorCache.set(cacheKey, { fc, bytes });
    this.emit();
  }

  isItemCachedInMemory(itemHref: string): boolean {
    const parsed = this.itemCache.get(itemHref);
    if (!parsed) return false;
    return this.vectorCache.has(parsed.dataHref) || this.jsonCache.has(itemHref);
  }

  getCachedItem(itemHref: string): ParsedStacItem | undefined {
    return this.itemCache.get(itemHref);
  }

  async fetchText(
    app: Pick<GeoLibreAppAPI, "fetchArrayBuffer">,
    rawUrl: string,
    options?: { signal?: AbortSignal; fetchImpl?: typeof globalThis.fetch },
  ): Promise<{ text: string; bytes: number }> {
    const url = sanitizeStacUrl(rawUrl);
    if (!/^https?:\/\//i.test(url)) {
      throw new Error(`Refusing non-HTTP(S) URL: ${url}`);
    }
    if (!options?.fetchImpl && !options?.signal && app.fetchArrayBuffer) {
      try {
        const buf = await app.fetchArrayBuffer(url);
        if (buf.byteLength > MAX_RESPONSE_BYTES) {
          throw new Error(`Asset exceeded ${MAX_RESPONSE_BYTES} byte limit`);
        }
        return { text: new TextDecoder("utf-8").decode(buf), bytes: buf.byteLength };
      } catch {
        // Fallback to standard fetch below
      }
    }
    const http = options?.fetchImpl ?? globalThis.fetch;
    const resp = await http(url, {
      method: "GET",
      headers: { Accept: "application/json, application/geo+json, text/plain, */*" },
      signal: options?.signal,
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} while fetching ${url}`);
    }
    const text = await resp.text();
    const bytes = new TextEncoder().encode(text).byteLength;
    if (bytes > MAX_RESPONSE_BYTES) {
      throw new Error(`Response exceeded ${MAX_RESPONSE_BYTES} byte safety limit`);
    }
    return { text, bytes };
  }

  async fetchJsonWithFailover(
    app: Pick<GeoLibreAppAPI, "fetchArrayBuffer">,
    url: string,
    options?: { useCache?: boolean; signal?: AbortSignal; fetchImpl?: typeof globalThis.fetch },
  ): Promise<{ resolvedUrl: string; doc: Record<string, unknown> }> {
    const clean = sanitizeStacUrl(url);
    if (options?.useCache !== false && this.jsonCache.has(clean)) {
      return { resolvedUrl: clean, doc: this.jsonCache.get(clean)! };
    }
    try {
      const { text } = await this.fetchText(app, clean, options);
      const doc = parseJsonLenient(text);
      this.jsonCache.set(clean, doc);
      return { resolvedUrl: clean, doc };
    } catch (primaryErr) {
      const primaryBase = this.getRootBase();
      const mirrorBase = this.getMirrorBase();
      if (primaryBase !== mirrorBase && clean.startsWith(primaryBase)) {
        const altUrl = `${mirrorBase}${clean.slice(primaryBase.length)}`;
        const { text } = await this.fetchText(app, altUrl, options);
        const doc = parseJsonLenient(text);
        this.jsonCache.set(clean, doc);
        return { resolvedUrl: altUrl, doc };
      }
      throw primaryErr;
    }
  }

  async fetchBlockSeries(
    app: Pick<GeoLibreAppAPI, "fetchArrayBuffer">,
    block: StacBlockSummary,
    options?: {
      forceRefresh?: boolean;
      includeApiUnion?: boolean;
      signal?: AbortSignal;
      fetchImpl?: typeof globalThis.fetch;
    },
  ): Promise<StacLayerSeries[]> {
    const cacheKey = `${block.slug}:${options?.includeApiUnion ? "union" : "static"}`;
    if (!options?.forceRefresh && this.seriesCache.has(cacheKey)) {
      return this.seriesCache.get(cacheKey)!;
    }

    const byKey = new Map<
      string,
      {
        layerKey: string;
        displayName: string;
        theme: string;
        layerType: "raster" | "vector";
        itemsByYear: Record<string, StacItemRef>;
      }
    >();

    const addRef = (
      itemId: string,
      itemUrl: string,
      itemTitle = "",
      keywords: readonly string[] = [],
      parsedItem?: ParsedStacItem,
    ) => {
      const stripped = stripBlockPrefix(itemId, block.state, block.district, block.block);
      const { layerKey, year } = parseLayerKeyAndYear(stripped);
      const inferred = inferThemeAndDisplayName(layerKey, itemTitle, keywords);
      const layerType = parsedItem ? (parsedItem.isRaster ? "raster" : "vector") : inferred.layerType;
      if (parsedItem) this.itemCache.set(itemUrl, parsedItem);

      let group = byKey.get(layerKey);
      if (!group) {
        group = {
          layerKey,
          displayName: inferred.displayName,
          theme: inferred.theme,
          layerType,
          itemsByYear: {},
        };
        byKey.set(layerKey, group);
      }
      const yrKey = year ?? "default";
      if (!group.itemsByYear[yrKey]) {
        group.itemsByYear[yrKey] = {
          itemId,
          layerKey,
          year,
          href: itemUrl,
          title: year ? `${inferred.displayName} (${year})` : inferred.displayName,
          layerType,
          theme: inferred.theme,
        };
      }
    };

    let staticErr: unknown = null;
    try {
      const { resolvedUrl, doc } = await this.fetchJsonWithFailover(app, block.collectionUrl, {
        useCache: !options?.forceRefresh,
        signal: options?.signal,
        fetchImpl: options?.fetchImpl,
      });
      const links = Array.isArray(doc.links) ? doc.links : [];
      for (const lnk of links) {
        if (!lnk || typeof lnk !== "object" || (lnk as Record<string, unknown>).rel !== "item") {
          continue;
        }
        const rawHref = String((lnk as Record<string, unknown>).href ?? "");
        const itemUrl = resolveStacHref(resolvedUrl, rawHref);
        if (!itemUrl) continue;
        const parts = itemUrl.split("?")[0].split("/").filter(Boolean);
        let stem = (parts.pop() ?? "").replace(/\.json$/i, "");
        if ((!stem || stem.toLowerCase() === "item") && parts.length > 0) {
          stem = parts[parts.length - 1];
        }
        if (stem) addRef(stem, itemUrl);
      }
    } catch (err) {
      staticErr = err;
    }

    const wantApi = Boolean(
      options?.includeApiUnion || this.getSettings().includeLiveStacApiUnion || staticErr,
    );
    const apiBase = this.getSettings().stacApiUrl.replace(/\/+$/, "");
    if (wantApi && apiBase) {
      const apiUrl = `${apiBase}/collections/${encodeURIComponent(block.block)}/items?limit=250`;
      try {
        const { doc } = await this.fetchJsonWithFailover(app, apiUrl, {
          useCache: !options?.forceRefresh,
          signal: options?.signal,
          fetchImpl: options?.fetchImpl,
        });
        const features = Array.isArray(doc.features) ? doc.features : [];
        for (const feat of features) {
          if (!feat || typeof feat !== "object") continue;
          const rec = feat as Record<string, unknown>;
          const fid = String(rec.id ?? "");
          if (!fid) continue;
          const selfLink = Array.isArray(rec.links)
            ? rec.links.find((l) => l && typeof l === "object" && (l as Record<string, unknown>).rel === "self")
            : undefined;
          const selfHref = selfLink
            ? resolveStacHref(apiUrl, String((selfLink as Record<string, unknown>).href ?? ""))
            : `${apiBase}/collections/${encodeURIComponent(block.block)}/items/${encodeURIComponent(fid)}`;
          const parsed = parseStacItemDoc(rec, selfHref);
          addRef(fid, selfHref, parsed.title, parsed.keywords, parsed);
        }
      } catch {
        if (staticErr && byKey.size === 0) throw staticErr;
      }
    }

    if (staticErr && byKey.size === 0) throw staticErr;

    const result: StacLayerSeries[] = Array.from(byKey.values())
      .map((g) => {
        const sortedYears = Object.keys(g.itemsByYear)
          .filter((y) => y !== "default")
          .sort((a, b) => b.localeCompare(a));
        const latestItem = sortedYears.length > 0
          ? g.itemsByYear[sortedYears[0]]
          : Object.values(g.itemsByYear)[0];
        return {
          ...g,
          sortedYears,
          latestItem,
        };
      })
      .sort((a, b) =>
        a.theme.toLowerCase().localeCompare(b.theme.toLowerCase()) ||
        a.displayName.toLowerCase().localeCompare(b.displayName.toLowerCase()),
      );

    this.seriesCache.set(cacheKey, result);
    return result;
  }

  async fetchStacItem(
    app: Pick<GeoLibreAppAPI, "fetchArrayBuffer">,
    itemUrl: string,
    options?: { forceRefresh?: boolean; signal?: AbortSignal; fetchImpl?: typeof globalThis.fetch },
  ): Promise<ParsedStacItem> {
    const clean = sanitizeStacUrl(itemUrl);
    if (!options?.forceRefresh && this.itemCache.has(clean)) {
      return this.itemCache.get(clean)!;
    }
    const { resolvedUrl, doc } = await this.fetchJsonWithFailover(app, clean, {
      useCache: !options?.forceRefresh,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    });
    const parsed = parseStacItemDoc(doc, resolvedUrl);
    this.itemCache.set(clean, parsed);
    return parsed;
  }

  async fetchQmlStyle(
    app: Pick<GeoLibreAppAPI, "fetchArrayBuffer">,
    qmlUrl: string,
    options?: { signal?: AbortSignal; fetchImpl?: typeof globalThis.fetch },
  ): Promise<string | null> {
    const clean = normalizeQmlUrl(qmlUrl);
    if (!clean) return null;
    if (this.qmlCache.has(clean)) return this.qmlCache.get(clean)!;
    try {
      const { text } = await this.fetchText(app, clean, options);
      if (text.trim().startsWith("<")) {
        this.qmlCache.set(clean, text);
        return text;
      }
      return null;
    } catch {
      return null;
    }
  }
}

// ---------------------------------------------------------------------------
// Optional Remote CoRE Stack Gazetteer (`/api/v2/search/`) — Public, No Secrets
// ---------------------------------------------------------------------------

function toEntityType(raw: string): CoreStackEntityType {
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
  const bbox = validateWgs84Bbox(rec.bbox) ?? validateWgs84Bbox(props.bbox);
  const center = Array.isArray(rec.center)
    ? rec.center
    : Array.isArray(props.center)
      ? props.center
      : null;
  const lat = Number(
    rec.lat ?? rec.latitude ?? props.lat ?? (center ? center[1] : bbox ? (bbox[1] + bbox[3]) / 2 : NaN),
  );
  const lon = Number(
    rec.lon ?? rec.lng ?? rec.longitude ?? props.lon ?? (center ? center[0] : bbox ? (bbox[0] + bbox[2]) / 2 : NaN),
  );
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return null;
  }
  const finalBbox: [number, number, number, number] = bbox ?? [lon, lat, lon, lat];
  const entityType = String(rec.entity_type ?? rec.entityType ?? props.entity_type ?? "place");
  const entityId = rec.entity_id ?? rec.entityId ?? props.mws_uid ?? props.uid ?? rec.id ?? undefined;
  const displayName = String(
    rec.display_name ?? rec.displayName ?? rec.name ?? props.name ?? `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
  );
  const parts = [props.tehsil_name ?? rec.tehsil, props.district_name ?? rec.district, props.state_name ?? rec.state]
    .filter((v) => typeof v === "string" && v.trim())
    .map(String);
  const subtitle = parts.length ? `${entityType} · ${parts.join(", ")}` : entityType;
  const codes = buildCoreStackHandle(
    toEntityType(entityType),
    lat,
    lon,
    entityId as string | number | undefined,
  );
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
    olc: codes.olc,
    digipin: codes.digipin,
    csHandle: codes.csHandle,
    geometry,
  };
}

export async function searchCoreStackGazetteer(
  app: Pick<GeoLibreAppAPI, "fetchArrayBuffer">,
  settings: CoreStackSettings,
  query: string,
  options: {
    scope: CoreStackSearchScope;
    viewBounds?: [number, number, number, number] | null;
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

  try {
    const http = options.fetchImpl ?? globalThis.fetch;
    let text = "";
    if (!options.fetchImpl && !options.signal && app.fetchArrayBuffer) {
      const buf = await app.fetchArrayBuffer(url.toString());
      text = new TextDecoder("utf-8").decode(buf);
    } else {
      const resp = await http(url.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: options.signal,
      });
      if (!resp.ok) {
        return { hits: [], error: `Gazetteer API returned HTTP ${resp.status}` };
      }
      text = await resp.text();
    }
    const payload = parseJsonLenient(text);
    const container =
      payload.data && typeof payload.data === "object"
        ? (payload.data as Record<string, unknown>)
        : payload;
    const rawItems =
      [container.results, container.items, container.hits, container.features].find(Array.isArray) ??
      [];
    const hits = (rawItems as unknown[])
      .map(normalizeGazetteerItem)
      .filter((h): h is GazetteerHit => h !== null);
    return { hits };
  } catch (err) {
    if (options.signal?.aborted) return { hits: [] };
    return {
      hits: [],
      error: err instanceof Error ? err.message : "Could not reach optional gazetteer API",
    };
  }
}
