/**
 * Pure-TypeScript Hydrological Water-Flow, D8 Raindrop Tracing, DEM Runoff Simulation,
 * MWS Inflow/Outflow Cascade, 14-Day Fortnightly Water Balance & Seasonal Waterbody Engine.
 */

import type {
  GeoJsonFeature,
  GeoJsonFeatureCollection,
  GeoJsonGeometry,
  GeoJsonLineString,
  GeoJsonPoint,
} from "./host-api";
import type { RasterGrid } from "./wcs-grid";

const FORTNIGHT_COL_RE = /^20\d{2}-\d{2}-\d{2}$/;
const SWB_SEASON_COL_RE = /^(k|kr|krz)_(\d{2}-\d{2})$/i;

const D8_OFFSETS: readonly [number, number, number][] = [
  [-1, 0, 1],
  [1, 0, 1],
  [0, -1, 1],
  [0, 1, 1],
  [-1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [1, 1, Math.SQRT2],
];

// ---------------------------------------------------------------------------
// 1. Geodesic & Geometry Helpers
// ---------------------------------------------------------------------------

export function haversineKm(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const rKm = 6371.0088;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dp * 0.5) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl * 0.5) ** 2;
  return 2 * rKm * Math.asin(Math.min(1, Math.sqrt(Math.max(0, a))));
}

export function polylineLengthKm(coords: readonly [number, number][]): number {
  let total = 0;
  for (let i = 0; i < coords.length - 1; i += 1) {
    total += haversineKm(coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1]);
  }
  return total;
}

export function extractMwsUid(props: Record<string, unknown> | null | undefined): string {
  if (!props) return "";
  for (const key of ["uid", "UID", "mws_uid", "MWS_UID", "mws_id", "MWS_ID"]) {
    const v = props[key];
    if (v !== null && v !== undefined && String(v).trim()) return String(v).trim();
  }
  return "";
}

export function extractLinestrings(geom: GeoJsonGeometry | null | undefined): [number, number][][] {
  if (!geom || typeof geom !== "object") return [];
  const g = geom as { type?: string; coordinates?: unknown };
  const out: [number, number][][] = [];
  if (g.type === "LineString" && Array.isArray(g.coordinates)) {
    const pts: [number, number][] = [];
    for (const p of g.coordinates) {
      if (Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1]))) {
        pts.push([Number(p[0]), Number(p[1])]);
      }
    }
    if (pts.length >= 2) out.push(pts);
  } else if (g.type === "MultiLineString" && Array.isArray(g.coordinates)) {
    for (const line of g.coordinates) {
      if (!Array.isArray(line)) continue;
      const pts: [number, number][] = [];
      for (const p of line) {
        if (Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1]))) {
          pts.push([Number(p[0]), Number(p[1])]);
        }
      }
      if (pts.length >= 2) out.push(pts);
    }
  }
  return out;
}

function pointInRing(lon: number, lat: number, ring: readonly unknown[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const pi = ring[i] as number[];
    const pj = ring[j] as number[];
    if (!Array.isArray(pi) || !Array.isArray(pj)) continue;
    const xi = pi[0];
    const yi = pi[1];
    const xj = pj[0];
    const yj = pj[1];
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-18) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonRings(lon: number, lat: number, rings: readonly unknown[]): boolean {
  if (!Array.isArray(rings) || rings.length === 0) return false;
  if (!pointInRing(lon, lat, rings[0] as unknown[])) return false;
  for (let h = 1; h < rings.length; h += 1) {
    if (pointInRing(lon, lat, rings[h] as unknown[])) return false;
  }
  return true;
}

export function pointInGeometry(
  lon: number,
  lat: number,
  geom: GeoJsonGeometry | null | undefined,
): boolean {
  if (!geom || typeof geom !== "object") return false;
  const g = geom as { type?: string; coordinates?: unknown };
  if (g.type === "Polygon" && Array.isArray(g.coordinates)) {
    return pointInPolygonRings(lon, lat, g.coordinates);
  }
  if (g.type === "MultiPolygon" && Array.isArray(g.coordinates)) {
    return g.coordinates.some((poly) => Array.isArray(poly) && pointInPolygonRings(lon, lat, poly));
  }
  return false;
}

export function geometryBbox(
  geom: GeoJsonGeometry | null | undefined,
): [number, number, number, number] | null {
  if (!geom || typeof geom !== "object") return null;
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  const walk = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (node.length >= 2 && typeof node[0] === "number" && typeof node[1] === "number") {
      if (node[0] < w) w = node[0];
      if (node[0] > e) e = node[0];
      if (node[1] < s) s = node[1];
      if (node[1] > n) n = node[1];
      return;
    }
    for (const child of node) walk(child);
  };
  walk((geom as { coordinates?: unknown }).coordinates);
  return Number.isFinite(w) ? [w, s, e, n] : null;
}

export function geometryCentroid(geom: GeoJsonGeometry | null | undefined): [number, number] | null {
  const bb = geometryBbox(geom);
  return bb ? [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2] : null;
}

export function nearestPointOnPolyline(
  lon: number,
  lat: number,
  coords: readonly [number, number][],
): { lon: number; lat: number; segIdx: number; distM: number } {
  const cosLat = Math.max(0.05, Math.cos((lat * Math.PI) / 180));
  let bestDistM = Infinity;
  let bestLon = coords[0][0];
  let bestLat = coords[0][1];
  let bestSeg = 0;

  for (let i = 0; i < coords.length - 1; i += 1) {
    const [ax, ay] = coords[i];
    const [bx, by] = coords[i + 1];
    const dx = (bx - ax) * cosLat;
    const dy = by - ay;
    const px = (lon - ax) * cosLat;
    const py = lat - ay;
    const denom = dx * dx + dy * dy;
    const t = denom <= 1e-18 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / denom));
    const sx = ax + t * (bx - ax);
    const sy = ay + t * (by - ay);
    const distM = haversineKm(lon, lat, sx, sy) * 1000;
    if (distM < bestDistM) {
      bestDistM = distM;
      bestLon = sx;
      bestLat = sy;
      bestSeg = i;
    }
  }
  return { lon: bestLon, lat: bestLat, segIdx: bestSeg, distM: bestDistM };
}

function extractStrahlerOrder(props: Record<string, unknown> | null | undefined): number {
  if (!props) return 1;
  for (const key of ["ORDER", "order", "strahler", "stream_ord", "stream_order", "grid_code"]) {
    const v = props[key];
    if (v !== null && v !== undefined && v !== "") {
      const n = Number(v);
      if (Number.isFinite(n)) return Math.round(n);
    }
  }
  return 1;
}

function nodeKey(rawProp: unknown, pt: [number, number]): { prop: string; coord: string } {
  const coord = `${pt[0].toFixed(4)},${pt[1].toFixed(4)}`;
  const s = rawProp !== null && rawProp !== undefined ? String(rawProp).trim() : "";
  const prop = s && !["none", "null", "nan"].includes(s.toLowerCase()) ? s : "";
  return { prop, coord };
}

// ---------------------------------------------------------------------------
// 2. Downhill Channel Orientation (DEM Elevation + Drainage Alignment)
// ---------------------------------------------------------------------------

export function orientChannelNetworkDownhill(
  channelFeatures: readonly GeoJsonFeature[],
  options?: {
    demSampleFn?: (lon: number, lat: number) => number | null;
    drainageRefFeatures?: readonly GeoJsonFeature[];
  },
): {
  featureCollection: GeoJsonFeatureCollection<GeoJsonLineString>;
  totalSegments: number;
  flippedSegments: number;
  method: string;
} {
  const refVectors: Array<[number, number, number, number]> = [];
  for (const feat of options?.drainageRefFeatures ?? []) {
    for (const line of extractLinestrings(feat.geometry)) {
      const [ax, ay] = line[0];
      const [bx, by] = line[line.length - 1];
      const vx = bx - ax;
      const vy = by - ay;
      const norm = Math.hypot(vx, vy);
      if (norm > 1e-8) {
        refVectors.push([(ax + bx) * 0.5, (ay + by) * 0.5, vx / norm, vy / norm]);
      }
    }
  }

  const outFeatures: GeoJsonFeature<GeoJsonLineString>[] = [];
  let totalSegments = 0;
  let flippedSegments = 0;

  for (const feat of channelFeatures) {
    const props = { ...(feat.properties ?? {}) };
    for (const line of extractLinestrings(feat.geometry)) {
      totalSegments += 1;
      const coords = line.map((p): [number, number] => [p[0], p[1]]);
      let shouldFlip = false;
      let decided = false;

      if (options?.demSampleFn) {
        const z0 = options.demSampleFn(coords[0][0], coords[0][1]);
        const z1 = options.demSampleFn(coords[coords.length - 1][0], coords[coords.length - 1][1]);
        if (z0 !== null && z1 !== null && Number.isFinite(z0) && Number.isFinite(z1)) {
          if (z1 > z0 + 1.0) {
            shouldFlip = true;
            decided = true;
          } else if (z0 > z1 + 1.0) {
            decided = true;
          }
        }
      }

      if (!decided && refVectors.length > 0) {
        const [ax, ay] = coords[0];
        const [bx, by] = coords[coords.length - 1];
        const vx = bx - ax;
        const vy = by - ay;
        const norm = Math.hypot(vx, vy);
        if (norm > 1e-8) {
          const ux = vx / norm;
          const uy = vy / norm;
          const mx = (ax + bx) * 0.5;
          const my = (ay + by) * 0.5;
          let bestD = 0.03;
          let bestDot = 0;
          for (const [rx, ry, rvx, rvy] of refVectors) {
            const d = Math.hypot(rx - mx, ry - my);
            if (d < bestD) {
              bestD = d;
              bestDot = ux * rvx + uy * rvy;
            }
          }
          if (bestDot < -0.25) shouldFlip = true;
        }
      }

      if (shouldFlip) {
        coords.reverse();
        flippedSegments += 1;
      }

      outFeatures.push({
        type: "Feature",
        properties: props,
        geometry: { type: "LineString", coordinates: coords },
      });
    }
  }

  const method =
    options?.demSampleFn && refVectors.length > 0
      ? "DEM elevation + drainage alignment"
      : options?.demSampleFn
        ? "DEM elevation"
        : refVectors.length > 0
          ? "drainage alignment"
          : "source order";

  return {
    featureCollection: { type: "FeatureCollection", features: outFeatures },
    totalSegments,
    flippedSegments,
    method,
  };
}

// ---------------------------------------------------------------------------
// 3. Directed Drainage Stream Network Tracer (Downstream + Upstream Tree)
// ---------------------------------------------------------------------------

export interface StreamNetworkTraceResult {
  found: boolean;
  featureCollection: GeoJsonFeatureCollection<GeoJsonLineString>;
  downstreamCoords: [number, number][];
  downstreamKm: number;
  upstreamChannelKm: number;
  upstreamTributaryCount: number;
  downstreamSegmentCount: number;
  ordersTraversed: number[];
  confluenceCount: number;
  snapPoint: [number, number] | null;
  snapDistanceM: number | null;
  outletPoint: [number, number] | null;
}

export function traceDrainageStreamNetwork(
  drainageFeatures: readonly GeoJsonFeature[],
  clickLon: number,
  clickLat: number,
  options?: { maxDownstreamHops?: number; maxUpstreamHops?: number },
): StreamNetworkTraceResult {
  const maxDown = options?.maxDownstreamHops ?? 300;
  const maxUp = options?.maxUpstreamHops ?? 200;

  interface Seg {
    idx: number;
    coords: [number, number][];
    bbox: [number, number, number, number];
    order: number;
    sp: string;
    sc: string;
    ep: string;
    ec: string;
  }

  const segments: Seg[] = [];
  const byStartProp = new Map<string, number[]>();
  const byStartCoord = new Map<string, number[]>();
  const byEndProp = new Map<string, number[]>();
  const byEndCoord = new Map<string, number[]>();

  const pushMap = (map: Map<string, number[]>, k: string, v: number) => {
    const arr = map.get(k);
    if (arr) arr.push(v);
    else map.set(k, [v]);
  };

  for (const feat of drainageFeatures) {
    const props = feat.properties ?? {};
    const order = extractStrahlerOrder(props);
    for (const line of extractLinestrings(feat.geometry)) {
      const idx = segments.length;
      let w = Infinity;
      let s = Infinity;
      let e = -Infinity;
      let n = -Infinity;
      for (const [x, y] of line) {
        if (x < w) w = x;
        if (x > e) e = x;
        if (y < s) s = y;
        if (y > n) n = y;
      }
      const sn = nodeKey(props.start_node, line[0]);
      const en = nodeKey(props.end_node, line[line.length - 1]);
      segments.push({ idx, coords: line, bbox: [w, s, e, n], order, sp: sn.prop, sc: sn.coord, ep: en.prop, ec: en.coord });
      if (sn.prop) pushMap(byStartProp, sn.prop, idx);
      pushMap(byStartCoord, sn.coord, idx);
      if (en.prop) pushMap(byEndProp, en.prop, idx);
      pushMap(byEndCoord, en.coord, idx);
    }
  }

  if (segments.length === 0) {
    return {
      found: false,
      featureCollection: { type: "FeatureCollection", features: [] },
      downstreamCoords: [],
      downstreamKm: 0,
      upstreamChannelKm: 0,
      upstreamTributaryCount: 0,
      downstreamSegmentCount: 0,
      ordersTraversed: [],
      confluenceCount: 0,
      snapPoint: null,
      snapDistanceM: null,
      outletPoint: null,
    };
  }

  const cosLat = Math.max(0.05, Math.cos((clickLat * Math.PI) / 180));
  let bestIdx = 0;
  let bestSnap = { lon: clickLon, lat: clickLat, segIdx: 0, distM: Infinity };
  for (const seg of segments) {
    const [x0, y0, x1, y1] = seg.bbox;
    const dx = clickLon >= x0 && clickLon <= x1 ? 0 : Math.min(Math.abs(clickLon - x0), Math.abs(clickLon - x1));
    const dy = clickLat >= y0 && clickLat <= y1 ? 0 : Math.min(Math.abs(clickLat - y0), Math.abs(clickLat - y1));
    if (Math.hypot(dx * cosLat, dy) * 111195 >= bestSnap.distM) continue;
    const cand = nearestPointOnPolyline(clickLon, clickLat, seg.coords);
    if (cand.distM < bestSnap.distM) {
      bestSnap = cand;
      bestIdx = seg.idx;
    }
  }

  const entry = segments[bestIdx];
  const snapPt: [number, number] = [bestSnap.lon, bestSnap.lat];
  const upHalf: [number, number][] = entry.coords.slice(0, bestSnap.segIdx + 1);
  if (upHalf[upHalf.length - 1][0] !== snapPt[0] || upHalf[upHalf.length - 1][1] !== snapPt[1]) {
    upHalf.push(snapPt);
  }
  const downHalf: [number, number][] = [snapPt, ...entry.coords.slice(bestSnap.segIdx + 1)];
  if (downHalf.length === 1) downHalf.push(entry.coords[entry.coords.length - 1]);

  const downNeighbors = (s: Seg): number[] => {
    const cands = (s.ep ? byStartProp.get(s.ep) : undefined) ?? byStartCoord.get(s.ec) ?? [];
    return cands.filter((c) => c !== s.idx);
  };
  const upNeighbors = (s: Seg): number[] => {
    const cands = (s.sp ? byEndProp.get(s.sp) : undefined) ?? byEndCoord.get(s.sc) ?? [];
    return cands.filter((c) => c !== s.idx);
  };

  const outFeatures: GeoJsonFeature<GeoJsonLineString>[] = [];
  const downstreamCoords: [number, number][] = [...downHalf];
  const ordersTraversed: number[] = [entry.order];
  const visitedDown = new Set<number>([entry.idx]);
  let confluenceCount = 0;

  if (downHalf.length >= 2) {
    outFeatures.push({
      type: "Feature",
      properties: {
        flow_role: "Downstream Flow Path to Outlet",
        hop: 0,
        stream_order: entry.order,
        length_km: Math.round(polylineLengthKm(downHalf) * 1000) / 1000,
      },
      geometry: { type: "LineString", coordinates: downHalf },
    });
  }

  let cur = entry;
  for (let hop = 1; hop <= maxDown; hop += 1) {
    const nxts = downNeighbors(cur)
      .filter((c) => !visitedDown.has(c))
      .sort((a, b) => segments[b].order - segments[a].order || a - b);
    if (nxts.length === 0) break;
    const nxt = segments[nxts[0]];
    visitedDown.add(nxt.idx);
    if (upNeighbors(nxt).length > 1) confluenceCount += 1;
    if (nxt.order !== ordersTraversed[ordersTraversed.length - 1]) ordersTraversed.push(nxt.order);
    const pts = nxt.coords;
    const last = downstreamCoords[downstreamCoords.length - 1];
    if (last && pts[0][0] === last[0] && pts[0][1] === last[1]) downstreamCoords.push(...pts.slice(1));
    else downstreamCoords.push(...pts);
    outFeatures.push({
      type: "Feature",
      properties: {
        flow_role: "Downstream Flow Path to Outlet",
        hop,
        stream_order: nxt.order,
        length_km: Math.round(polylineLengthKm(pts) * 1000) / 1000,
      },
      geometry: { type: "LineString", coordinates: pts },
    });
    cur = nxt;
  }

  // Reverse BFS for upstream contributing tributaries
  let upstreamKm = 0;
  let upstreamCount = 0;
  const visitedUp = new Set<number>([entry.idx]);
  if (upHalf.length >= 2 && polylineLengthKm(upHalf) > 0.001) {
    const segLen = polylineLengthKm(upHalf);
    upstreamKm += segLen;
    upstreamCount += 1;
    outFeatures.push({
      type: "Feature",
      properties: {
        flow_role: "Upstream Contributing Tributaries",
        hop: 0,
        stream_order: entry.order,
        length_km: Math.round(segLen * 1000) / 1000,
      },
      geometry: { type: "LineString", coordinates: upHalf },
    });
  }

  const queue: Array<[number, number]> = [[entry.idx, 0]];
  while (queue.length > 0) {
    const [curIdx, depth] = queue.shift()!;
    if (depth >= maxUp || upstreamCount >= 1200) continue;
    for (const upIdx of upNeighbors(segments[curIdx])) {
      if (visitedUp.has(upIdx) || visitedDown.has(upIdx)) continue;
      visitedUp.add(upIdx);
      const upSeg = segments[upIdx];
      const segLen = polylineLengthKm(upSeg.coords);
      upstreamKm += segLen;
      upstreamCount += 1;
      outFeatures.push({
        type: "Feature",
        properties: {
          flow_role: "Upstream Contributing Tributaries",
          hop: depth + 1,
          stream_order: upSeg.order,
          length_km: Math.round(segLen * 1000) / 1000,
        },
        geometry: { type: "LineString", coordinates: upSeg.coords },
      });
      queue.push([upIdx, depth + 1]);
    }
  }

  return {
    found: true,
    featureCollection: { type: "FeatureCollection", features: outFeatures },
    downstreamCoords,
    downstreamKm: Math.round(polylineLengthKm(downstreamCoords) * 100) / 100,
    upstreamChannelKm: Math.round(upstreamKm * 100) / 100,
    upstreamTributaryCount: upstreamCount,
    downstreamSegmentCount: visitedDown.size,
    ordersTraversed,
    confluenceCount,
    snapPoint: snapPt,
    snapDistanceM: Math.round(bestSnap.distM * 10) / 10,
    outletPoint: downstreamCoords[downstreamCoords.length - 1] ?? snapPt,
  };
}

// ---------------------------------------------------------------------------
// 4. DEM Micro-Pit Smoothing, D8 Overland Raindrop Tracer & Elevation Profile
// ---------------------------------------------------------------------------

function smoothSingleCellPits(
  grid: RasterGrid,
  passes = 2,
  sinkDepthM = 0.75,
): { work: Float64Array; sinks: Array<{ r: number; c: number; depthM: number }> } {
  const { rows, cols } = grid;
  const work = new Float64Array(grid.values);
  for (let p = 0; p < Math.max(1, passes); p += 1) {
    const updates: Array<[number, number]> = [];
    for (let r = 1; r < rows - 1; r += 1) {
      for (let c = 1; c < cols - 1; c += 1) {
        const z = work[r * cols + c];
        if (!Number.isFinite(z)) continue;
        let minNbr = Infinity;
        for (const [dr, dc] of D8_OFFSETS) {
          const nz = work[(r + dr) * cols + (c + dc)];
          if (Number.isFinite(nz) && nz < minNbr) minNbr = nz;
        }
        if (Number.isFinite(minNbr) && minNbr > z && minNbr - z < sinkDepthM) {
          updates.push([r * cols + c, minNbr + 0.01]);
        }
      }
    }
    for (const [idx, nz] of updates) work[idx] = nz;
  }

  const sinks: Array<{ r: number; c: number; depthM: number }> = [];
  for (let r = 1; r < rows - 1; r += 1) {
    for (let c = 1; c < cols - 1; c += 1) {
      const z = work[r * cols + c];
      if (!Number.isFinite(z)) continue;
      let minNbr = Infinity;
      for (const [dr, dc] of D8_OFFSETS) {
        const nz = work[(r + dr) * cols + (c + dc)];
        if (Number.isFinite(nz) && nz < minNbr) minNbr = nz;
      }
      if (Number.isFinite(minNbr) && minNbr - z >= sinkDepthM) {
        sinks.push({ r, c, depthM: minNbr - z });
      }
    }
  }
  return { work, sinks };
}

function cellCenter(
  r: number,
  c: number,
  rows: number,
  cols: number,
  bbox: readonly [number, number, number, number],
): [number, number] {
  const [w, s, e, n] = bbox;
  return [w + ((c + 0.5) * (e - w)) / cols, n - ((r + 0.5) * (n - s)) / rows];
}

function steepestD8Step(
  work: Float64Array,
  rows: number,
  cols: number,
  r: number,
  c: number,
  cellXM: number,
  cellYM: number,
): { r: number; c: number; slopePct: number } | null {
  const z = work[r * cols + c];
  if (!Number.isFinite(z)) return null;
  let bestGrad = 0;
  let best: { r: number; c: number; slopePct: number } | null = null;

  for (const [dr, dc] of D8_OFFSETS) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
    const nz = work[nr * cols + nc];
    if (!Number.isFinite(nz) || nz >= z) continue;
    const grad = (z - nz) / Math.hypot(dc * cellXM, dr * cellYM);
    if (grad > bestGrad) {
      bestGrad = grad;
      best = { r: nr, c: nc, slopePct: grad * 100 };
    }
  }
  if (best) return best;

  // 2-cell ring breach for flat terraces
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      if (Math.abs(dr) <= 1 && Math.abs(dc) <= 1) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nz = work[nr * cols + nc];
      if (!Number.isFinite(nz) || nz >= z) continue;
      const grad = (z - nz) / Math.max(1, Math.hypot(dc * cellXM, dr * cellYM));
      if (grad > bestGrad) {
        bestGrad = grad;
        best = {
          r: r + Math.sign(dr),
          c: c + Math.sign(dc),
          slopePct: grad * 100,
        };
      }
    }
  }
  return best;
}

export interface ElevationProfilePoint {
  distKm: number;
  elevM: number;
  lon: number;
  lat: number;
  phase: "overland" | "channel";
}

export interface RaindropTraceResult {
  found: boolean;
  overlandCoords: [number, number][];
  overlandKm: number;
  channelKm: number;
  totalKm: number;
  startElevM: number | null;
  endElevM: number | null;
  dropM: number;
  meanSlopePct: number;
  reachedStream: boolean;
  stoppedAtSink: boolean;
  streamEntryPoint: [number, number] | null;
  outletPoint: [number, number] | null;
  elevationProfile: ElevationProfilePoint[];
  featureCollection: GeoJsonFeatureCollection<GeoJsonLineString>;
  streamTrace: StreamNetworkTraceResult | null;
}

export function traceDemRaindropPath(
  demGrid: RasterGrid,
  startLon: number,
  startLat: number,
  options?: {
    drainageFeatures?: readonly GeoJsonFeature[];
    maxSteps?: number;
    streamSnapM?: number;
  },
): RaindropTraceResult {
  const { rows, cols, bbox } = demGrid;
  const maxSteps = options?.maxSteps ?? 450;
  const streamSnapM = options?.streamSnapM ?? 65;

  const [w, s, e, n] = bbox;
  const dxDeg = Math.max(1e-9, (e - w) / cols);
  const dyDeg = Math.max(1e-9, (n - s) / rows);
  const midLat = (s + n) * 0.5;
  const cellXM = Math.max(1, dxDeg * 111320 * Math.max(0.05, Math.cos((midLat * Math.PI) / 180)));
  const cellYM = Math.max(1, dyDeg * 111320);

  const c0 = Math.floor((startLon - w) / dxDeg);
  const r0 = Math.floor((n - startLat) / dyDeg);
  if (rows < 3 || cols < 3 || r0 < 0 || r0 >= rows || c0 < 0 || c0 >= cols) {
    return {
      found: false,
      overlandCoords: [],
      overlandKm: 0,
      channelKm: 0,
      totalKm: 0,
      startElevM: null,
      endElevM: null,
      dropM: 0,
      meanSlopePct: 0,
      reachedStream: false,
      stoppedAtSink: false,
      streamEntryPoint: null,
      outletPoint: null,
      elevationProfile: [],
      featureCollection: { type: "FeatureCollection", features: [] },
      streamTrace: null,
    };
  }

  const { work } = smoothSingleCellPits(demGrid, 2);
  const z0 = work[r0 * cols + c0];
  if (!Number.isFinite(z0)) {
    return {
      found: false,
      overlandCoords: [],
      overlandKm: 0,
      channelKm: 0,
      totalKm: 0,
      startElevM: null,
      endElevM: null,
      dropM: 0,
      meanSlopePct: 0,
      reachedStream: false,
      stoppedAtSink: false,
      streamEntryPoint: null,
      outletPoint: null,
      elevationProfile: [],
      featureCollection: { type: "FeatureCollection", features: [] },
      streamTrace: null,
    };
  }

  // Spatial buckets for fast stream intersection check
  const bucketDeg = 0.01;
  const streamBuckets = new Map<string, [number, number][][]>();
  for (const feat of options?.drainageFeatures ?? []) {
    for (const line of extractLinestrings(feat.geometry)) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const [x, y] of line) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      for (let bx = Math.floor(minX / bucketDeg); bx <= Math.floor(maxX / bucketDeg); bx += 1) {
        for (let by = Math.floor(minY / bucketDeg); by <= Math.floor(maxY / bucketDeg); by += 1) {
          const k = `${bx},${by}`;
          const list = streamBuckets.get(k);
          if (list) list.push(line);
          else streamBuckets.set(k, [line]);
        }
      }
    }
  }

  const nearStream = (lon: number, lat: number): [number, number] | null => {
    if (streamBuckets.size === 0) return null;
    const bx = Math.floor(lon / bucketDeg);
    const by = Math.floor(lat / bucketDeg);
    let bestPt: [number, number] | null = null;
    let bestD = streamSnapM;
    for (let ox = -1; ox <= 1; ox += 1) {
      for (let oy = -1; oy <= 1; oy += 1) {
        for (const line of streamBuckets.get(`${bx + ox},${by + oy}`) ?? []) {
          const hit = nearestPointOnPolyline(lon, lat, line);
          if (hit.distM <= bestD) {
            bestD = hit.distM;
            bestPt = [hit.lon, hit.lat];
          }
        }
      }
    }
    return bestPt;
  };

  const sampleWork = (lon: number, lat: number): number | null => {
    if (lon < w || lon > e || lat < s || lat > n) return null;
    const cc = Math.min(cols - 1, Math.max(0, Math.floor((lon - w) / dxDeg)));
    const rr = Math.min(rows - 1, Math.max(0, Math.floor((n - lat) / dyDeg)));
    const v = work[rr * cols + cc];
    return Number.isFinite(v) ? v : null;
  };

  const overlandCoords: [number, number][] = [[startLon, startLat]];
  const profile: ElevationProfilePoint[] = [
    { distKm: 0, elevM: Math.round(z0 * 100) / 100, lon: startLon, lat: startLat, phase: "overland" },
  ];
  let cumKm = 0;
  let r = r0;
  let c = c0;
  const visited = new Set<number>([r * cols + c]);
  let reachedStream = false;
  let stoppedAtSink = false;
  let streamEntryPoint: [number, number] | null = null;

  const initHit = nearStream(startLon, startLat);
  if (initHit) {
    reachedStream = true;
    streamEntryPoint = initHit;
    if (initHit[0] !== startLon || initHit[1] !== startLat) {
      cumKm += haversineKm(startLon, startLat, initHit[0], initHit[1]);
      overlandCoords.push(initHit);
      profile.push({
        distKm: Math.round(cumKm * 1000) / 1000,
        elevM: Math.round(z0 * 100) / 100,
        lon: initHit[0],
        lat: initHit[1],
        phase: "overland",
      });
    }
  } else {
    for (let step = 0; step < maxSteps; step += 1) {
      const nxt = steepestD8Step(work, rows, cols, r, c, cellXM, cellYM);
      if (!nxt) {
        stoppedAtSink = true;
        break;
      }
      const key = nxt.r * cols + nxt.c;
      if (visited.has(key)) {
        stoppedAtSink = true;
        break;
      }
      visited.add(key);
      const [nx, ny] = cellCenter(nxt.r, nxt.c, rows, cols, bbox);
      const prev = overlandCoords[overlandCoords.length - 1];
      cumKm += haversineKm(prev[0], prev[1], nx, ny);
      overlandCoords.push([nx, ny]);
      const nz = work[key];
      if (Number.isFinite(nz)) {
        profile.push({
          distKm: Math.round(cumKm * 1000) / 1000,
          elevM: Math.round(nz * 100) / 100,
          lon: nx,
          lat: ny,
          phase: "overland",
        });
      }
      r = nxt.r;
      c = nxt.c;
      const hit = nearStream(nx, ny);
      if (hit) {
        reachedStream = true;
        streamEntryPoint = hit;
        cumKm += haversineKm(nx, ny, hit[0], hit[1]);
        overlandCoords.push(hit);
        if (Number.isFinite(nz)) {
          profile.push({
            distKm: Math.round(cumKm * 1000) / 1000,
            elevM: Math.round(nz * 100) / 100,
            lon: hit[0],
            lat: hit[1],
            phase: "overland",
          });
        }
        break;
      }
      if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) break;
    }
  }

  const outFeatures: GeoJsonFeature<GeoJsonLineString>[] = [];
  if (overlandCoords.length >= 2) {
    outFeatures.push({
      type: "Feature",
      properties: {
        flow_role: "Overland Hillslope Runoff (DEM)",
        length_km: Math.round(cumKm * 1000) / 1000,
        stream_order: 0,
      },
      geometry: { type: "LineString", coordinates: overlandCoords },
    });
  }

  let streamTrace: StreamNetworkTraceResult | null = null;
  let channelKm = 0;
  let outletPoint: [number, number] | null = overlandCoords[overlandCoords.length - 1] ?? null;

  if (reachedStream && streamEntryPoint && options?.drainageFeatures?.length) {
    streamTrace = traceDrainageStreamNetwork(
      options.drainageFeatures,
      streamEntryPoint[0],
      streamEntryPoint[1],
    );
    if (streamTrace.found) {
      channelKm = streamTrace.downstreamKm;
      outletPoint = streamTrace.outletPoint;
      outFeatures.push(...streamTrace.featureCollection.features);

      // Append channel elevation profile points (sampled smoothly along downstream path)
      const dCoords = streamTrace.downstreamCoords;
      const stride = Math.max(1, Math.floor(dCoords.length / 60));
      let chDist = cumKm;
      for (let i = 1; i < dCoords.length; i += 1) {
        chDist += haversineKm(dCoords[i - 1][0], dCoords[i - 1][1], dCoords[i][0], dCoords[i][1]);
        if (i % stride === 0 || i === dCoords.length - 1) {
          const ez = sampleWork(dCoords[i][0], dCoords[i][1]);
          if (ez !== null) {
            profile.push({
              distKm: Math.round(chDist * 1000) / 1000,
              elevM: Math.round(ez * 100) / 100,
              lon: dCoords[i][0],
              lat: dCoords[i][1],
              phase: "channel",
            });
          }
        }
      }
    }
  }

  const totalKm = Math.round((cumKm + channelKm) * 100) / 100;
  const startElevM = profile.length ? profile[0].elevM : null;
  const endElevM = profile.length ? profile[profile.length - 1].elevM : null;
  const dropM =
    startElevM !== null && endElevM !== null ? Math.round(Math.max(0, startElevM - endElevM) * 10) / 10 : 0;
  const meanSlopePct =
    totalKm > 0 ? Math.round((dropM / Math.max(1, totalKm * 1000)) * 10000) / 100 : 0;

  return {
    found: true,
    overlandCoords,
    overlandKm: Math.round(cumKm * 100) / 100,
    channelKm: Math.round(channelKm * 100) / 100,
    totalKm,
    startElevM,
    endElevM,
    dropM,
    meanSlopePct,
    reachedStream,
    stoppedAtSink,
    streamEntryPoint,
    outletPoint,
    elevationProfile: profile,
    featureCollection: { type: "FeatureCollection", features: outFeatures },
    streamTrace,
  };
}

// ---------------------------------------------------------------------------
// 5. Regional O(N log N) D8 Surface Runoff Corridors & Natural Ponding Sinks
// ---------------------------------------------------------------------------

export interface DemSurfaceFlowResult {
  flowLines: GeoJsonFeatureCollection<GeoJsonLineString>;
  sinks: GeoJsonFeatureCollection<GeoJsonPoint>;
  corridorCount: number;
  sinkCount: number;
  maxAccumulationCells: number;
}

export function simulateDemSurfaceFlowField(demGrid: RasterGrid): DemSurfaceFlowResult {
  const { rows, cols, bbox } = demGrid;
  const [w, s, e, n] = bbox;
  const dxDeg = Math.max(1e-9, (e - w) / cols);
  const dyDeg = Math.max(1e-9, (n - s) / rows);
  const midLat = (s + n) * 0.5;
  const cellXM = Math.max(1, dxDeg * 111320 * Math.max(0.05, Math.cos((midLat * Math.PI) / 180)));
  const cellYM = Math.max(1, dyDeg * 111320);

  const { work, sinks: rawSinks } = smoothSingleCellPits(demGrid, 2, 0.8);
  const total = rows * cols;
  const receiver = new Int32Array(total).fill(-1);
  const orderIdx: number[] = [];

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const idx = r * cols + c;
      if (!Number.isFinite(work[idx])) continue;
      orderIdx.push(idx);
      const nxt = steepestD8Step(work, rows, cols, r, c, cellXM, cellYM);
      if (nxt) receiver[idx] = nxt.r * cols + nxt.c;
    }
  }

  // Sort strictly descending by elevation -> O(N log N) single-pass topological accumulation
  orderIdx.sort((a, b) => work[b] - work[a]);
  const accum = new Float64Array(total).fill(1);
  for (const idx of orderIdx) {
    const rec = receiver[idx];
    if (rec >= 0) accum[rec] += accum[idx];
  }

  let maxAccum = 1;
  for (const idx of orderIdx) {
    if (accum[idx] > maxAccum) maxAccum = accum[idx];
  }

  const majorThresh = Math.max(18, Math.round(total * 0.015));
  const collectorThresh = Math.max(8, Math.round(total * 0.005));
  const visitedEdge = new Set<number>();
  const flowFeatures: GeoJsonFeature<GeoJsonLineString>[] = [];

  for (const startIdx of orderIdx) {
    if (accum[startIdx] < collectorThresh || visitedEdge.has(startIdx)) continue;
    const pathPts: [number, number][] = [];
    let cur = startIdx;
    let peakAcc = accum[cur];
    let steps = 0;
    while (cur >= 0 && steps < 180) {
      const rr = Math.floor(cur / cols);
      const cc = cur % cols;
      pathPts.push(cellCenter(rr, cc, rows, cols, bbox));
      if (accum[cur] > peakAcc) peakAcc = accum[cur];
      if (visitedEdge.has(cur) && pathPts.length > 1) break;
      visitedEdge.add(cur);
      cur = receiver[cur];
      steps += 1;
    }
    if (pathPts.length >= 2) {
      const corridorClass =
        peakAcc >= majorThresh
          ? "Major Valley Flow Corridor"
          : peakAcc >= collectorThresh * 1.4
            ? "Collector Nala Corridor"
            : "Hillslope Overland Flow";
      flowFeatures.push({
        type: "Feature",
        properties: {
          corridor_class: corridorClass,
          flow_accum_cells: Math.round(peakAcc),
          length_km: Math.round(polylineLengthKm(pathPts) * 1000) / 1000,
        },
        geometry: { type: "LineString", coordinates: pathPts },
      });
    }
  }

  const sinkFeatures: GeoJsonFeature<GeoJsonPoint>[] = rawSinks
    .sort((a, b) => b.depthM - a.depthM)
    .slice(0, 60)
    .map((sk) => {
      const [lon, lat] = cellCenter(sk.r, sk.c, rows, cols, bbox);
      return {
        type: "Feature",
        properties: {
          sink_depth_m: Math.round(sk.depthM * 100) / 100,
          flow_accum_cells: Math.round(accum[sk.r * cols + sk.c]),
          nrm_hint: "Natural depression / ponding sink — evaluate for percolation tank or farm pond",
        },
        geometry: { type: "Point", coordinates: [lon, lat] },
      };
    });

  return {
    flowLines: { type: "FeatureCollection", features: flowFeatures },
    sinks: { type: "FeatureCollection", features: sinkFeatures },
    corridorCount: flowFeatures.length,
    sinkCount: sinkFeatures.length,
    maxAccumulationCells: Math.round(maxAccum),
  };
}

// ---------------------------------------------------------------------------
// 6. MWS Ridge-to-Valley Connectivity & Click-an-MWS Inflow / Outflow Cascade
// ---------------------------------------------------------------------------

function parseUidList(raw: unknown): string[] {
  if (raw === null || raw === undefined) return [];
  if (Array.isArray(raw)) return raw.map((v) => String(v).trim()).filter(Boolean);
  const text = String(raw).trim();
  if (!text || ["none", "null", "nan", "[]"].includes(text.toLowerCase())) return [];
  return text
    .replace(/^[\[\](){}]+|[\[\](){}]+$/g, "")
    .split(/[,;\s]+/)
    .map((t) => t.replace(/^['"]+|['"]+$/g, "").trim())
    .filter((t) => t && !["none", "null", "nan"].includes(t.toLowerCase()));
}

export interface MwsNetworkTrace {
  featureCollection: GeoJsonFeatureCollection;
  flowLinesCollection: GeoJsonFeatureCollection<GeoJsonLineString>;
  upstreamUids: string[];
  downstreamUids: string[];
}

export function traceMwsHydrologicalNetwork(
  connectivityFeatures: readonly GeoJsonFeature[],
  seedUids: readonly string[],
  options?: { maxHops?: number; mwsPolygonFeatures?: readonly GeoJsonFeature[] },
): MwsNetworkTrace {
  const maxHops = options?.maxHops ?? 25;
  const upstreamAdj = new Map<string, Set<string>>();
  const downstreamAdj = new Map<string, Set<string>>();
  const polyGeomByUid = new Map<string, GeoJsonGeometry>();
  const connGeomByUid = new Map<string, GeoJsonGeometry>();
  const centroidByUid = new Map<string, [number, number]>();

  const addEdge = (map: Map<string, Set<string>>, a: string, b: string) => {
    let set = map.get(a);
    if (!set) {
      set = new Set<string>();
      map.set(a, set);
    }
    set.add(b);
  };

  for (const feat of options?.mwsPolygonFeatures ?? []) {
    const uid = extractMwsUid(feat.properties);
    if (uid && feat.geometry) {
      polyGeomByUid.set(uid, feat.geometry);
      const c = geometryCentroid(feat.geometry);
      if (c) centroidByUid.set(uid, c);
    }
  }

  for (const feat of connectivityFeatures) {
    const uid = extractMwsUid(feat.properties);
    if (!uid) continue;
    if (feat.geometry) {
      connGeomByUid.set(uid, feat.geometry);
      if (!centroidByUid.has(uid)) {
        const c = geometryCentroid(feat.geometry);
        if (c) centroidByUid.set(uid, c);
      }
    }
    const props = feat.properties ?? {};
    for (const u of parseUidList(props.upstream)) {
      if (u !== uid) {
        addEdge(upstreamAdj, uid, u);
        addEdge(downstreamAdj, u, uid);
      }
    }
    for (const d of parseUidList(props.downstream)) {
      if (d !== uid) {
        addEdge(downstreamAdj, uid, d);
        addEdge(upstreamAdj, d, uid);
      }
    }
  }

  const seeds = seedUids.map((s) => String(s).trim()).filter(Boolean);
  const bfs = (adj: Map<string, Set<string>>): Map<string, number> => {
    const dist = new Map<string, number>();
    const visited = new Set<string>(seeds);
    const q: Array<[string, number]> = seeds.map((s) => [s, 0]);
    while (q.length > 0) {
      const [cur, hop] = q.shift()!;
      if (hop >= maxHops) continue;
      for (const nxt of Array.from(adj.get(cur) ?? []).sort()) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          dist.set(nxt, hop + 1);
          q.push([nxt, hop + 1]);
        }
      }
    }
    return dist;
  };

  const upDists = bfs(upstreamAdj);
  const downDists = bfs(downstreamAdj);

  const features: GeoJsonFeature[] = [];
  const pushUid = (uid: string, role: string, hop: number) => {
    const geom = polyGeomByUid.get(uid) ?? connGeomByUid.get(uid) ?? null;
    if (!geom) return;
    features.push({
      type: "Feature",
      properties: { uid, flow_role: role, hop_distance: hop },
      geometry: geom,
    });
  };

  for (const s of seeds) pushUid(s, "Seed MWS", 0);
  for (const [u, h] of upDists) pushUid(u, "Upstream Ridge Catchment", h);
  for (const [d, h] of downDists) pushUid(d, "Downstream Valley Cascade", h);

  const flowLines: GeoJsonFeature<GeoJsonLineString>[] = [];
  const allTraced = new Set<string>([...seeds, ...upDists.keys(), ...downDists.keys()]);
  for (const fromUid of allTraced) {
    const c1 = centroidByUid.get(fromUid);
    if (!c1) continue;
    for (const toUid of downstreamAdj.get(fromUid) ?? []) {
      if (!allTraced.has(toUid)) continue;
      const c2 = centroidByUid.get(toUid);
      if (!c2) continue;
      const isUp = upDists.has(fromUid);
      const hop = Math.min(upDists.get(fromUid) ?? 0, downDists.get(toUid) ?? 1);
      flowLines.push({
        type: "Feature",
        properties: {
          from_uid: fromUid,
          to_uid: toUid,
          flow_role: isUp ? "Upstream Inflow Link" : "Downstream Outflow Link",
          hop_distance: hop,
        },
        geometry: { type: "LineString", coordinates: [c1, c2] },
      });
    }
  }

  return {
    featureCollection: { type: "FeatureCollection", features },
    flowLinesCollection: { type: "FeatureCollection", features: flowLines },
    upstreamUids: Array.from(upDists.keys()),
    downstreamUids: Array.from(downDists.keys()),
  };
}

export interface MwsInflowOutflowResult {
  mwsUid: string;
  mwsAreaHa: number;
  upstreamAreaHa: number;
  isHeadwaterRidge: boolean;
  inflowGateCount: number;
  outflowGateCount: number;
  immediateUpstreamUids: string[];
  immediateDownstreamUids: string[];
  totalUpstreamMws: number;
  totalDownstreamMws: number;
  internalStreamKm: number;
  riverKm: number;
  canalKm: number;
  canalNames: string[];
  riverNames: string[];
  catchmentsCollection: GeoJsonFeatureCollection;
  channelsCollection: GeoJsonFeatureCollection<GeoJsonLineString>;
  gatesCollection: GeoJsonFeatureCollection<GeoJsonPoint>;
}

function bboxesOverlapPad(
  a: readonly [number, number, number, number],
  b: readonly [number, number, number, number],
  pad = 0.002,
): boolean {
  return !(a[2] + pad < b[0] || b[2] + pad < a[0] || a[3] + pad < b[1] || b[3] + pad < a[1]);
}

export function analyzeMwsInflowOutflow(
  mwsUid: string,
  mwsPolygonFeatures: readonly GeoJsonFeature[],
  options?: {
    connectivityFeatures?: readonly GeoJsonFeature[];
    drainageFeatures?: readonly GeoJsonFeature[];
    riverFeatures?: readonly GeoJsonFeature[];
    canalFeatures?: readonly GeoJsonFeature[];
  },
): MwsInflowOutflowResult {
  const seed = String(mwsUid).trim();
  const polyByUid = new Map<string, GeoJsonGeometry>();
  const bboxByUid = new Map<string, [number, number, number, number]>();
  const areaByUid = new Map<string, number>();

  for (const feat of mwsPolygonFeatures) {
    const uid = extractMwsUid(feat.properties);
    if (!uid || !feat.geometry) continue;
    polyByUid.set(uid, feat.geometry);
    const bb = geometryBbox(feat.geometry);
    if (bb) bboxByUid.set(uid, bb);
    const props = feat.properties ?? {};
    for (const ak of ["area_in_ha", "area_ha", "AREA_HA"]) {
      const av = Number(props[ak]);
      if (Number.isFinite(av) && av > 0) {
        areaByUid.set(uid, av);
        break;
      }
    }
  }

  const targetGeom = polyByUid.get(seed);
  const targetBbox = bboxByUid.get(seed);
  if (!targetGeom || !targetBbox) {
    throw new Error(`Micro-Watershed polygon '${seed}' not found in loaded MWS layers.`);
  }

  const traced = traceMwsHydrologicalNetwork(options?.connectivityFeatures ?? [], [seed], {
    mwsPolygonFeatures,
  });
  const immediateUp: string[] = [];
  const furtherUp: string[] = [];
  const immediateDown: string[] = [];
  const furtherDown: string[] = [];
  const catchmentFeats: GeoJsonFeature[] = [];

  for (const cf of traced.featureCollection.features) {
    const cprops = { ...(cf.properties ?? {}) };
    const cid = String(cprops.uid ?? "");
    const roleRaw = String(cprops.flow_role ?? "");
    const hop = Number(cprops.hop_distance ?? 0);
    let mwsRole = "Selected Micro-Watershed";
    if (cid === seed) {
      mwsRole = "Selected Micro-Watershed";
    } else if (roleRaw.includes("Upstream")) {
      if (hop <= 1) {
        mwsRole = "Direct Inflow MWS (Enters Here)";
        immediateUp.push(cid);
      } else {
        mwsRole = "Upstream Ridge Catchment";
        furtherUp.push(cid);
      }
    } else if (hop <= 1) {
      mwsRole = "Direct Receiving MWS (Exits Here)";
      immediateDown.push(cid);
    } else {
      mwsRole = "Downstream Valley Cascade";
      furtherDown.push(cid);
    }
    cprops.mws_flow_role = mwsRole;
    catchmentFeats.push({ type: "Feature", properties: cprops, geometry: cf.geometry });
  }

  if (!catchmentFeats.some((f) => f.properties?.uid === seed)) {
    catchmentFeats.unshift({
      type: "Feature",
      properties: { uid: seed, mws_flow_role: "Selected Micro-Watershed", hop_distance: 0 },
      geometry: targetGeom,
    });
  }

  const enclosingNeighbor = (lon: number, lat: number): string => {
    for (const [oUid, oBb] of bboxByUid) {
      if (oUid === seed) continue;
      if (lon >= oBb[0] && lon <= oBb[2] && lat >= oBb[1] && lat <= oBb[3]) {
        if (pointInGeometry(lon, lat, polyByUid.get(oUid))) return oUid;
      }
    }
    return "";
  };

  const channelFeats: GeoJsonFeature<GeoJsonLineString>[] = [];
  const gateFeats: GeoJsonFeature<GeoJsonPoint>[] = [];
  let inflowGates = 0;
  let outflowGates = 0;
  let internalStreamKm = 0;
  let riverKm = 0;
  let canalKm = 0;
  const canalNames = new Set<string>();
  const riverNames = new Set<string>();
  const enteringSources = new Set<string>(immediateUp);
  const exitingTargets = new Set<string>(immediateDown);

  const sources: readonly [string, readonly GeoJsonFeature[]][] = [
    ["Stream", options?.drainageFeatures ?? []],
    ["River", options?.riverFeatures ?? []],
    ["Canal", options?.canalFeatures ?? []],
  ];

  for (const [chKind, srcFeats] of sources) {
    for (const feat of srcFeats) {
      const props = feat.properties ?? {};
      const orderVal = chKind === "Stream" ? extractStrahlerOrder(props) : 0;
      const chName = String(props.canname ?? props.prjname ?? props.rivname ?? chKind).trim();
      for (const line of extractLinestrings(feat.geometry)) {
        const lbb = geometryBbox({ type: "LineString", coordinates: line });
        if (!lbb || !bboxesOverlapPad(lbb, targetBbox, 0.0015)) continue;
        const inside = line.map((p) => pointInGeometry(p[0], p[1], targetGeom));
        if (!inside.some(Boolean)) continue;

        const segKm = polylineLengthKm(line);
        if (chKind === "Canal") {
          canalKm += segKm;
          if (chName && chName !== "Canal") canalNames.add(chName);
        } else if (chKind === "River") {
          riverKm += segKm;
          if (chName && chName !== "River") riverNames.add(chName);
        } else {
          internalStreamKm += segKm;
        }

        const entered = !inside[0] && inside.slice(1).some(Boolean);
        const exited = inside.slice(0, -1).some(Boolean) && !inside[inside.length - 1];

        if (entered) {
          const ci = inside.findIndex((f, i) => i > 0 && f && !inside[i - 1]);
          const gx = (line[ci - 1][0] + line[ci][0]) * 0.5;
          const gy = (line[ci - 1][1] + line[ci][1]) * 0.5;
          const srcUid = enclosingNeighbor(line[0][0], line[0][1]);
          if (srcUid) enteringSources.add(srcUid);
          inflowGates += 1;
          gateFeats.push({
            type: "Feature",
            properties: {
              gate_role: "Inflow Entry (Water Enters MWS)",
              channel_kind: chKind,
              channel_name: chName,
              stream_order: orderVal,
              neighbor_mws: srcUid,
            },
            geometry: { type: "Point", coordinates: [Math.round(gx * 1e6) / 1e6, Math.round(gy * 1e6) / 1e6] },
          });
        }

        if (exited) {
          let ci = inside.length - 1;
          for (let i = inside.length - 1; i > 0; i -= 1) {
            if (!inside[i] && inside[i - 1]) {
              ci = i;
              break;
            }
          }
          const gx = (line[ci - 1][0] + line[ci][0]) * 0.5;
          const gy = (line[ci - 1][1] + line[ci][1]) * 0.5;
          const dstUid = enclosingNeighbor(line[line.length - 1][0], line[line.length - 1][1]);
          if (dstUid) exitingTargets.add(dstUid);
          outflowGates += 1;
          gateFeats.push({
            type: "Feature",
            properties: {
              gate_role: "Outflow Exit (Water Leaves MWS)",
              channel_kind: chKind,
              channel_name: chName,
              stream_order: orderVal,
              neighbor_mws: dstUid,
            },
            geometry: { type: "Point", coordinates: [Math.round(gx * 1e6) / 1e6, Math.round(gy * 1e6) / 1e6] },
          });
        }

        const role =
          chKind === "Canal"
            ? "Canal Flow"
            : entered && !exited
              ? "Inflow Channel (Entering MWS)"
              : exited
                ? "Outflow Channel (Leaving MWS)"
                : "Internal MWS Drainage";
        channelFeats.push({
          type: "Feature",
          properties: {
            flow_role: role,
            channel_kind: chKind,
            channel_name: chName,
            stream_order: orderVal,
            length_km: Math.round(segKm * 1000) / 1000,
          },
          geometry: { type: "LineString", coordinates: line },
        });
      }
    }
  }

  for (const fl of traced.flowLinesCollection.features) {
    if (Number(fl.properties?.hop_distance ?? 0) <= 2) {
      const frole = String(fl.properties?.flow_role ?? "").includes("Upstream")
        ? "Inflow Channel (Entering MWS)"
        : "Outflow Channel (Leaving MWS)";
      channelFeats.push({
        type: "Feature",
        properties: {
          flow_role: frole,
          channel_kind: "MWS Link",
          channel_name: `${String(fl.properties?.from_uid ?? "")} → ${String(fl.properties?.to_uid ?? "")}`,
          stream_order: 0,
          length_km: 0,
        },
        geometry: fl.geometry,
      });
    }
  }

  const upstreamAreaHa = [...immediateUp, ...furtherUp].reduce((s, u) => s + (areaByUid.get(u) ?? 0), 0);

  return {
    mwsUid: seed,
    mwsAreaHa: Math.round((areaByUid.get(seed) ?? 0) * 10) / 10,
    upstreamAreaHa: Math.round(upstreamAreaHa * 10) / 10,
    isHeadwaterRidge: inflowGates === 0 && enteringSources.size === 0,
    inflowGateCount: inflowGates,
    outflowGateCount: outflowGates,
    immediateUpstreamUids: Array.from(enteringSources).sort(),
    immediateDownstreamUids: Array.from(exitingTargets).sort(),
    totalUpstreamMws: immediateUp.length + furtherUp.length,
    totalDownstreamMws: immediateDown.length + furtherDown.length,
    internalStreamKm: Math.round(internalStreamKm * 100) / 100,
    riverKm: Math.round(riverKm * 100) / 100,
    canalKm: Math.round(canalKm * 100) / 100,
    canalNames: Array.from(canalNames).sort(),
    riverNames: Array.from(riverNames).sort(),
    catchmentsCollection: { type: "FeatureCollection", features: catchmentFeats },
    channelsCollection: { type: "FeatureCollection", features: channelFeats },
    gatesCollection: { type: "FeatureCollection", features: gateFeats },
  };
}

// ---------------------------------------------------------------------------
// 7. 14-Day Fortnightly Water Balance & Seasonal Waterbodies Series Extractors
// ---------------------------------------------------------------------------

function seasonTagForMonth(month: number): string {
  if (month >= 6 && month <= 10) return "Monsoon (Kharif)";
  if (month === 11 || month === 12 || month <= 2) return "Winter (Rabi)";
  return "Summer (Zaid)";
}

function parseWbJsonMetric(raw: unknown, metric: string): number | null {
  if (raw === null || raw === undefined || typeof raw === "boolean") return null;
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === "object" && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  } else if (typeof raw === "string") {
    const s = raw.trim();
    if (!s.startsWith("{") || !s.endsWith("}")) return null;
    try {
      const parsed = JSON.parse(s);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  if (!obj) return null;
  const v = obj[metric];
  if (v === null || v === undefined || typeof v === "boolean") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export interface FortnightlyWbStep {
  index: number;
  colName: string;
  date: string;
  season: string;
  label: string;
  meanValue: number;
  meanRainMm: number;
  meanRunoffMm: number;
  pulseFactor: number;
}

export interface FortnightlyWbSeries {
  metric: string;
  diverging: boolean;
  breaks: [number, number][];
  steps: FortnightlyWbStep[];
  featureCollection: GeoJsonFeatureCollection;
  featureCount: number;
}

export function extractFortnightlyWaterBalanceSeries(
  wbFeatures: readonly GeoJsonFeature[],
  metric = "RunOff",
  maxSteps = 52,
): FortnightlyWbSeries {
  if (wbFeatures.length === 0) {
    throw new Error("No features found in Water Balance fortnightly layer.");
  }
  const dateColSet = new Set<string>();
  for (const feat of wbFeatures.slice(0, 10)) {
    for (const key of Object.keys(feat.properties ?? {})) {
      if (FORTNIGHT_COL_RE.test(key)) dateColSet.add(key);
    }
  }
  let dateCols = Array.from(dateColSet).sort();
  if (dateCols.length === 0) {
    throw new Error("No 14-day fortnightly YYYY-MM-DD columns found in Water Balance layer.");
  }
  if (maxSteps > 0 && dateCols.length > maxSteps) {
    dateCols = dateCols.slice(-maxSteps);
  }

  const allVals: number[] = [];
  const stepSums = new Float64Array(dateCols.length);
  const stepCounts = new Uint32Array(dateCols.length);
  const rainSums = new Float64Array(dateCols.length);
  const rainCounts = new Uint32Array(dateCols.length);
  const roSums = new Float64Array(dateCols.length);
  const roCounts = new Uint32Array(dateCols.length);

  const outFeatures: GeoJsonFeature[] = wbFeatures.map((feat) => {
    const props = feat.properties ?? {};
    const uid = extractMwsUid(props) || String(props.id ?? "");
    const nextProps: Record<string, unknown> = { uid };
    for (let i = 0; i < dateCols.length; i += 1) {
      const cell = props[dateCols[i]];
      const fv = parseWbJsonMetric(cell, metric);
      const colName = `f_${String(i).padStart(3, "0")}`;
      nextProps[colName] = fv !== null ? Math.round(fv * 1000) / 1000 : null;
      if (fv !== null) {
        allVals.push(fv);
        stepSums[i] += fv;
        stepCounts[i] += 1;
      }
      const pr = parseWbJsonMetric(cell, "Precipitation");
      if (pr !== null) {
        rainSums[i] += pr;
        rainCounts[i] += 1;
      }
      const ro = parseWbJsonMetric(cell, "RunOff");
      if (ro !== null) {
        roSums[i] += ro;
        roCounts[i] += 1;
      }
    }
    return { type: "Feature", id: uid || feat.id, properties: nextProps, geometry: feat.geometry };
  });

  let maxRoMean = 0.05;
  let maxRainMean = 1.0;
  for (let i = 0; i < dateCols.length; i += 1) {
    const mRo = roCounts[i] ? roSums[i] / roCounts[i] : 0;
    const mRain = rainCounts[i] ? rainSums[i] / rainCounts[i] : 0;
    if (mRo > maxRoMean) maxRoMean = mRo;
    if (mRain > maxRainMean) maxRainMean = mRain;
  }

  const steps: FortnightlyWbStep[] = dateCols.map((dcol, i) => {
    const month = Number(dcol.split("-")[1]);
    const season = seasonTagForMonth(month);
    const meanValue = stepCounts[i] ? Math.round((stepSums[i] / stepCounts[i]) * 100) / 100 : 0;
    const meanRainMm = rainCounts[i] ? Math.round((rainSums[i] / rainCounts[i]) * 10) / 10 : 0;
    const meanRunoffMm = roCounts[i] ? Math.round((roSums[i] / roCounts[i]) * 100) / 100 : 0;
    const pulseFactor =
      Math.round(
        (0.45 + 1.65 * Math.min(1, Math.max(meanRunoffMm / maxRoMean, (meanRainMm / maxRainMean) * 0.85))) *
          100,
      ) / 100;
    return {
      index: i,
      colName: `f_${String(i).padStart(3, "0")}`,
      date: dcol,
      season,
      label: `${dcol} · ${season}`,
      meanValue,
      meanRainMm,
      meanRunoffMm,
      pulseFactor,
    };
  });

  let breaks: [number, number][];
  let diverging = false;
  if (metric === "DeltaG") {
    breaks = [
      [-999, -15],
      [-15, -2],
      [-2, 2],
      [2, 25],
      [25, 9999],
    ];
    diverging = true;
  } else if (metric === "G") {
    breaks = [
      [-9999, -180],
      [-180, -35],
      [-35, 35],
      [35, 180],
      [180, 9999],
    ];
    diverging = true;
  } else {
    const pos = allVals.filter((v) => v > 0).sort((a, b) => a - b);
    if (pos.length >= 8) {
      const q25 = Math.max(0.02, Math.round(pos[Math.floor(pos.length * 0.25)] * 100) / 100);
      const q50 = Math.max(q25 + 0.03, Math.round(pos[Math.floor(pos.length * 0.5)] * 100) / 100);
      const q75 = Math.max(q50 + 0.05, Math.round(pos[Math.floor(pos.length * 0.75)] * 100) / 100);
      const q95 = Math.max(q75 + 0.5, Math.round(pos[pos.length - 1] * 100) / 100 + 1);
      breaks = [
        [-9999, 0.001],
        [0.001, q25],
        [q25, q50],
        [q50, q75],
        [q75, q95],
      ];
    } else {
      const vmax = allVals.length ? Math.max(...allVals) : 10;
      const stepV = Math.max(0.5, vmax / 4);
      breaks = [
        [-9999, 0.001],
        [0.001, Math.round(stepV * 100) / 100],
        [Math.round(stepV * 100) / 100, Math.round(stepV * 200) / 100],
        [Math.round(stepV * 200) / 100, Math.round(stepV * 300) / 100],
        [Math.round(stepV * 300) / 100, Math.round((vmax + 1) * 100) / 100],
      ];
    }
  }

  return {
    metric,
    diverging,
    breaks,
    steps,
    featureCollection: { type: "FeatureCollection", features: outFeatures },
    featureCount: outFeatures.length,
  };
}

export interface WaterbodySeasonStep {
  index: number;
  colName: string;
  sourceCol: string;
  label: string;
  isoDate: string;
  wetCount: number;
  brimmingCount: number;
  dryCount: number;
  pulseFactor: number;
}

export interface WaterbodySeasonalSeries {
  steps: WaterbodySeasonStep[];
  featureCollection: GeoJsonFeatureCollection;
  featureCount: number;
}

export function extractWaterbodySeasonalSeries(
  swbFeatures: readonly GeoJsonFeature[],
): WaterbodySeasonalSeries {
  if (swbFeatures.length === 0) {
    throw new Error("No features found in Surface Water Bodies layer.");
  }
  const yearsFound = new Set<string>();
  const colsAvailable = new Set<string>();
  for (const feat of swbFeatures.slice(0, 20)) {
    for (const key of Object.keys(feat.properties ?? {})) {
      const m = SWB_SEASON_COL_RE.exec(key);
      if (m) {
        yearsFound.add(m[2]);
        colsAvailable.add(key);
      }
    }
  }
  if (yearsFound.size === 0) {
    throw new Error("No seasonal k_/kr_/krz_ columns found in Surface Water Bodies layer.");
  }

  const seasonMeta: readonly [string, string, string, number][] = [
    ["k", "Kharif (Monsoon Fill)", "08-15", 1.9],
    ["kr", "Rabi (Winter Retention)", "12-15", 1.05],
    ["krz", "Zaid (Summer Dry-Out)", "04-15", 0.45],
  ];

  const stepDefs: Array<{
    colName: string;
    label: string;
    sourceCol: string;
    isoDate: string;
    pulseFactor: number;
  }> = [];
  for (const yr of Array.from(yearsFound).sort()) {
    const [y1, y2] = yr.split("-");
    for (const [pref, sLabel, mmdd, pulseFactor] of seasonMeta) {
      const rawCol = `${pref}_${yr}`;
      if (colsAvailable.has(rawCol)) {
        const idx = stepDefs.length;
        const isoYear = pref === "krz" ? `20${y2}` : `20${y1}`;
        stepDefs.push({
          colName: `s_${String(idx).padStart(3, "0")}`,
          label: `20${y1}–${y2} · ${sLabel}`,
          sourceCol: rawCol,
          isoDate: `${isoYear}-${mmdd}`,
          pulseFactor,
        });
      }
    }
  }

  const wetCounts = new Uint32Array(stepDefs.length);
  const brimmingCounts = new Uint32Array(stepDefs.length);
  const dryCounts = new Uint32Array(stepDefs.length);

  const outFeatures: GeoJsonFeature[] = swbFeatures.map((feat) => {
    const props = feat.properties ?? {};
    const wbId = String(props.ba_id ?? props.unique_id ?? props.uid ?? "");
    const nextProps: Record<string, unknown> = {
      wb_id: wbId,
      category_sq_m: String(props.category_sq_m ?? ""),
    };
    for (let i = 0; i < stepDefs.length; i += 1) {
      const rawV = props[stepDefs[i].sourceCol];
      let fv = 0;
      if (rawV !== null && rawV !== undefined && rawV !== "" && rawV !== "NA") {
        const parsed = Number(rawV);
        if (Number.isFinite(parsed)) fv = Math.max(0, Math.min(100, parsed));
      }
      nextProps[stepDefs[i].colName] = Math.round(fv * 10) / 10;
      if (fv >= 55) {
        brimmingCounts[i] += 1;
        wetCounts[i] += 1;
      } else if (fv >= 5) {
        wetCounts[i] += 1;
      } else {
        dryCounts[i] += 1;
      }
    }
    return { type: "Feature", id: wbId || feat.id, properties: nextProps, geometry: feat.geometry };
  });

  const steps: WaterbodySeasonStep[] = stepDefs.map((sd, i) => ({
    index: i,
    colName: sd.colName,
    sourceCol: sd.sourceCol,
    label: sd.label,
    isoDate: sd.isoDate,
    wetCount: wetCounts[i],
    brimmingCount: brimmingCounts[i],
    dryCount: dryCounts[i],
    pulseFactor: sd.pulseFactor,
  }));

  return {
    steps,
    featureCollection: { type: "FeatureCollection", features: outFeatures },
    featureCount: outFeatures.length,
  };
}
