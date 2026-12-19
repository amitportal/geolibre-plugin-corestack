/**
 * Lightweight Cloud-Native Raster Grid Reader & WMS GetFeatureInfo Sampler.
 *
 * Uses GeoServer WCS 2.0.1 `format=ArcGrid` with `SUBSET` & `SCALESIZE` (~5–40 KB ASCII grid
 * with `Access-Control-Allow-Origin: *`) for DEM Raindrop tracing, Regional D8 runoff, AOI
 * hectare breakdown, and Custom NRM Suitability — plus `app.readRasterWindow` fallback for any
 * user-loaded COG raster in GeoLibre, and `WMS 1.1.1 GetFeatureInfo` for <150 ms pixel clicks.
 */

import type { GeoLibreAppAPI } from "./host-api";
import { sanitizeStacUrl } from "./stac-client";

export interface RasterGrid {
  rows: number;
  cols: number;
  /** WGS84 [west, south, east, north] */
  bbox: [number, number, number, number];
  /** Row-major Float64Array (row 0 = north, row rows-1 = south), NaN for NoData */
  values: Float64Array;
  nodata: number | null;
}

/**
 * Parse an ESRI ASCII ArcGrid payload (`NCOLS`, `NROWS`, `XLLCORNER`/`XLLCENTER`,
 * `YLLCORNER`/`YLLCENTER`, `CELLSIZE` or `DX`/`DY`, `NODATA_VALUE`) into a `RasterGrid`.
 */
export function parseArcGrid(text: string): RasterGrid {
  const lines = text.split(/\r?\n/);
  let cols = 0;
  let rows = 0;
  let xll = 0;
  let yll = 0;
  let isCenter = false;
  let dx = 0;
  let dy = 0;
  let nodata: number | null = null;
  let dataStartLine = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    const m = /^([A-Za-z_]+)\s+([+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)$/.exec(trimmed);
    if (!m) {
      dataStartLine = i;
      break;
    }
    const key = m[1].toUpperCase();
    const val = Number(m[2]);
    if (key === "NCOLS") cols = Math.round(val);
    else if (key === "NROWS") rows = Math.round(val);
    else if (key === "XLLCORNER") {
      xll = val;
      isCenter = false;
    } else if (key === "XLLCENTER") {
      xll = val;
      isCenter = true;
    } else if (key === "YLLCORNER") {
      yll = val;
    } else if (key === "YLLCENTER") {
      yll = val;
      isCenter = true;
    } else if (key === "CELLSIZE") {
      dx = val;
      dy = val;
    } else if (key === "DX") {
      dx = val;
    } else if (key === "DY") {
      dy = val;
    } else if (key === "NODATA_VALUE") {
      nodata = val;
    } else {
      dataStartLine = i;
      break;
    }
  }

  if (cols <= 0 || rows <= 0 || dx <= 0 || dy <= 0) {
    throw new Error("Invalid ArcGrid header (missing NCOLS/NROWS/CELLSIZE)");
  }

  const west = isCenter ? xll - dx * 0.5 : xll;
  const south = isCenter ? yll - dy * 0.5 : yll;
  const east = west + cols * dx;
  const north = south + rows * dy;

  const total = rows * cols;
  const values = new Float64Array(total);
  values.fill(Number.NaN);

  let idx = 0;
  for (let li = dataStartLine; li < lines.length && idx < total; li += 1) {
    const tokens = lines[li].trim().split(/\s+/);
    for (let t = 0; t < tokens.length && idx < total; t += 1) {
      if (!tokens[t]) continue;
      const v = Number(tokens[t]);
      if (!Number.isFinite(v) || (nodata !== null && Math.abs(v - nodata) <= 1e-6)) {
        values[idx] = Number.NaN;
      } else {
        values[idx] = v;
      }
      idx += 1;
    }
  }

  return {
    rows,
    cols,
    bbox: [west, south, east, north],
    values,
    nodata,
  };
}

/**
 * Rewrite a CoRE Stack GeoServer WCS 2.0.1 `GetCoverage` URL to request a compact
 * bbox-clipped, downsampled `ArcGrid` ASCII elevation or class grid.
 */
export function buildWcsArcGridUrl(
  wcsHref: string,
  bbox: readonly [number, number, number, number],
  cols: number,
  rows: number,
): string {
  const clean = sanitizeStacUrl(wcsHref);
  const parsed = new URL(clean);
  parsed.searchParams.set("service", "WCS");
  parsed.searchParams.set("version", "2.0.1");
  parsed.searchParams.set("request", "GetCoverage");
  parsed.searchParams.set("format", "ArcGrid");
  parsed.searchParams.delete("compression");
  parsed.searchParams.delete("SUBSET");
  parsed.searchParams.delete("subset");
  parsed.searchParams.delete("SCALESIZE");
  parsed.searchParams.delete("scalesize");

  const [w, s, e, n] = bbox;
  const base = parsed.toString();
  const sep = base.includes("?") ? "&" : "?";
  return (
    `${base}${sep}SUBSET=Long(${w.toFixed(6)},${e.toFixed(6)})` +
    `&SUBSET=Lat(${s.toFixed(6)},${n.toFixed(6)})` +
    `&SCALESIZE=i(${Math.max(4, Math.round(cols))}),j(${Math.max(4, Math.round(rows))})`
  );
}

export async function fetchWcsArcGrid(
  app: Pick<GeoLibreAppAPI, "fetchArrayBuffer">,
  wcsHref: string,
  bbox: readonly [number, number, number, number],
  cols: number,
  rows: number,
  options?: { signal?: AbortSignal; fetchImpl?: typeof globalThis.fetch },
): Promise<RasterGrid> {
  const url = buildWcsArcGridUrl(wcsHref, bbox, cols, rows);
  let text = "";
  if (!options?.fetchImpl && !options?.signal && app.fetchArrayBuffer) {
    try {
      const buf = await app.fetchArrayBuffer(url);
      text = new TextDecoder("utf-8").decode(buf);
    } catch {
      // fallback below
    }
  }
  if (!text) {
    const http = options?.fetchImpl ?? globalThis.fetch;
    const resp = await http(url, { signal: options?.signal });
    if (!resp.ok) {
      throw new Error(`WCS ArcGrid request failed (HTTP ${resp.status})`);
    }
    text = await resp.text();
  }
  return parseArcGrid(text);
}

export async function readGeoLibreRasterGrid(
  app: Pick<GeoLibreAppAPI, "readRasterWindow">,
  layerId: string,
  bbox: [number, number, number, number],
  cols: number,
  rows: number,
  signal?: AbortSignal,
): Promise<RasterGrid | null> {
  if (!app.readRasterWindow) return null;
  const reading = await app.readRasterWindow(layerId, {
    bounds: bbox,
    width: cols,
    height: rows,
    band: 1,
    signal,
  });
  if (!reading || reading.values.length === 0) return null;
  const values = new Float64Array(reading.width * reading.height);
  for (let i = 0; i < values.length; i += 1) {
    const v = reading.values[i];
    values[i] =
      Number.isFinite(v) && (reading.nodata === null || v !== reading.nodata) ? v : Number.NaN;
  }
  return {
    rows: reading.height,
    cols: reading.width,
    bbox,
    values,
    nodata: reading.nodata,
  };
}

export function sampleGridAtLonLat(grid: RasterGrid, lon: number, lat: number): number | null {
  const [w, s, e, n] = grid.bbox;
  if (lon < w || lon > e || lat < s || lat > n) return null;
  const c = Math.min(grid.cols - 1, Math.max(0, Math.floor(((lon - w) / (e - w)) * grid.cols)));
  const r = Math.min(grid.rows - 1, Math.max(0, Math.floor(((n - lat) / (n - s)) * grid.rows)));
  const v = grid.values[r * grid.cols + c];
  return Number.isFinite(v) ? v : null;
}

/**
 * Derive a Slope Percentage (%) RasterGrid directly from a bare-earth DEM grid
 * using central finite differences (`100 * hypot(dz/dx, dz/dy)`). Used as an
 * automatic fallback whenever a block's `slope_percentage_raster` WCS coverage
 * is unavailable.
 */
export function deriveSlopePercentGridFromDem(demGrid: RasterGrid): RasterGrid {
  const { rows, cols, bbox, values } = demGrid;
  const [w, s, e, n] = bbox;
  const midLat = (s + n) * 0.5;
  const cellXM = Math.max(1, ((e - w) / cols) * 111320 * Math.max(0.05, Math.cos((midLat * Math.PI) / 180)));
  const cellYM = Math.max(1, ((n - s) / rows) * 111320);
  const out = new Float64Array(rows * cols);
  out.fill(Number.NaN);

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const zc = values[r * cols + c];
      if (!Number.isFinite(zc)) continue;
      const zl = c > 0 && Number.isFinite(values[r * cols + (c - 1)]) ? values[r * cols + (c - 1)] : zc;
      const zr = c + 1 < cols && Number.isFinite(values[r * cols + (c + 1)]) ? values[r * cols + (c + 1)] : zc;
      const zu = r > 0 && Number.isFinite(values[(r - 1) * cols + c]) ? values[(r - 1) * cols + c] : zc;
      const zd = r + 1 < rows && Number.isFinite(values[(r + 1) * cols + c]) ? values[(r + 1) * cols + c] : zc;
      const dxSpan = c > 0 && c + 1 < cols ? 2 * cellXM : cellXM;
      const dySpan = r > 0 && r + 1 < rows ? 2 * cellYM : cellYM;
      const dzdx = (zr - zl) / dxSpan;
      const dzdy = (zd - zu) / dySpan;
      out[r * cols + c] = Math.round(Math.hypot(dzdx, dzdy) * 10000) / 100;
    }
  }
  return { rows, cols, bbox: [...bbox], values: out, nodata: null };
}

export function sampleGridNeighborhood3x3(
  grid: RasterGrid,
  lon: number,
  lat: number,
): { center: number; min: number; mean: number; max: number; count: number } | null {
  const [w, s, e, n] = grid.bbox;
  if (lon < w || lon > e || lat < s || lat > n) return null;
  const c0 = Math.min(grid.cols - 1, Math.max(0, Math.floor(((lon - w) / (e - w)) * grid.cols)));
  const r0 = Math.min(grid.rows - 1, Math.max(0, Math.floor(((n - lat) / (n - s)) * grid.rows)));
  const center = grid.values[r0 * grid.cols + c0];
  if (!Number.isFinite(center)) return null;
  let min = center;
  let max = center;
  let sum = 0;
  let count = 0;
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      const rr = r0 + dr;
      const cc = c0 + dc;
      if (rr < 0 || rr >= grid.rows || cc < 0 || cc >= grid.cols) continue;
      const v = grid.values[rr * grid.cols + cc];
      if (!Number.isFinite(v)) continue;
      min = Math.min(min, v);
      max = Math.max(max, v);
      sum += v;
      count += 1;
    }
  }
  return {
    center,
    min: Math.round(min * 100) / 100,
    mean: Math.round((sum / Math.max(1, count)) * 100) / 100,
    max: Math.round(max * 100) / 100,
    count,
  };
}

export function buildWmsGetFeatureInfoUrl(
  wmsUrl: string,
  layers: string,
  lon: number,
  lat: number,
  halfDeg = 0.0025,
): string {
  const parsed = new URL(sanitizeStacUrl(wmsUrl));
  parsed.searchParams.set("SERVICE", "WMS");
  parsed.searchParams.set("VERSION", "1.1.1");
  parsed.searchParams.set("REQUEST", "GetFeatureInfo");
  parsed.searchParams.set("LAYERS", layers);
  parsed.searchParams.set("QUERY_LAYERS", layers);
  parsed.searchParams.set("SRS", "EPSG:4326");
  parsed.searchParams.set(
    "BBOX",
    `${(lon - halfDeg).toFixed(6)},${(lat - halfDeg).toFixed(6)},${(lon + halfDeg).toFixed(6)},${(lat + halfDeg).toFixed(6)}`,
  );
  parsed.searchParams.set("WIDTH", "101");
  parsed.searchParams.set("HEIGHT", "101");
  parsed.searchParams.set("X", "50");
  parsed.searchParams.set("Y", "50");
  parsed.searchParams.set("INFO_FORMAT", "application/json");
  return parsed.toString();
}

export async function fetchWmsPixelValue(
  app: Pick<GeoLibreAppAPI, "fetchArrayBuffer">,
  wmsUrl: string,
  layers: string,
  lon: number,
  lat: number,
  options?: { signal?: AbortSignal; fetchImpl?: typeof globalThis.fetch },
): Promise<number | null> {
  const url = buildWmsGetFeatureInfoUrl(wmsUrl, layers, lon, lat);
  try {
    let text = "";
    if (!options?.fetchImpl && !options?.signal && app.fetchArrayBuffer) {
      const buf = await app.fetchArrayBuffer(url);
      text = new TextDecoder("utf-8").decode(buf);
    } else {
      const http = options?.fetchImpl ?? globalThis.fetch;
      const resp = await http(url, { signal: options?.signal });
      if (!resp.ok) return null;
      text = await resp.text();
    }
    const doc = JSON.parse(text) as {
      features?: Array<{ properties?: Record<string, unknown> }>;
    };
    const props = doc.features?.[0]?.properties;
    if (!props) return null;
    for (const val of Object.values(props)) {
      const n = Number(val);
      if (Number.isFinite(n) && n !== -9999 && n !== -32768) return n;
    }
    return null;
  } catch {
    return null;
  }
}
