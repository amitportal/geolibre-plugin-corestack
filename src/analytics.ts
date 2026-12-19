/**
 * CoRE Stack Watershed Analytics:
 *   1. Multi-layer Micro-Watershed Stress & Opportunity Diagnostic (`Critical | High | Moderate | Stable`)
 *   2. Interactive Vector Indicator Explorer (12-bin Histogram, Min/Median/Mean/Max, Top/Bottom-5, 5-Class Quantile Stops)
 *   3. Polygon / GeoEditor-Sketch AOI Landscape & CLART Hectare Breakdown
 *   4. Programmable & Custom Multi-Layer NRM Site Suitability Mapper (Check Dams, Percolation Tanks, Farm Ponds, Contour Trenches + Custom 2-Raster Intersection)
 */

import type { GeoJsonFeature, GeoJsonFeatureCollection, GeoJsonGeometry, GeoJsonPolygon } from "./host-api";
import {
  decodeAquiferAndSogeFeature,
  decodeDroughtFeature,
  decodeLulcAndCroppingFeature,
  decodeWaterBalanceFeature,
  decodeWaterbodyFeature,
  interpretRasterValue,
} from "./meaning";
import { extractMwsUid, geometryBbox, geometryCentroid, pointInGeometry } from "./water-flow";
import type { RasterGrid } from "./wcs-grid";

// ---------------------------------------------------------------------------
// 1. Watershed Socio-Ecological Stress & Opportunity Diagnostic
// ---------------------------------------------------------------------------

export interface StressDiagnosticSummary {
  totalMws: number;
  tierCounts: Record<"Critical" | "High" | "Moderate" | "Stable", number>;
  stressTotals: {
    gwStress: number;
    droughtStress: number;
    irrigationRisk: number;
    waterbodyRejuvMws: number;
  };
  layersEvaluated: string[];
}

export function evaluateMwsStressAndOpportunities(
  mwsCollectionsByKey: Record<string, GeoJsonFeatureCollection>,
): { featureCollection: GeoJsonFeatureCollection; summary: StressDiagnosticSummary } {
  const mwsGeoms = new Map<string, GeoJsonGeometry>();
  const mwsArea = new Map<string, number>();
  const perUidProps = new Map<string, Record<string, Record<string, unknown>>>();
  const waterbodyFeatures: GeoJsonFeature[] = [];

  for (const [lkey, fc] of Object.entries(mwsCollectionsByKey)) {
    const feats = fc?.features ?? [];
    if (lkey === "surface_water_bodies_vector") {
      waterbodyFeatures.push(...feats);
      continue;
    }
    for (const feat of feats) {
      const props = feat.properties ?? {};
      const uid = extractMwsUid(props);
      if (!uid) continue;
      if (!mwsGeoms.has(uid) && feat.geometry) mwsGeoms.set(uid, feat.geometry);
      if (!mwsArea.has(uid) && props.area_in_ha !== undefined && props.area_in_ha !== null) {
        const av = Number(props.area_in_ha);
        if (Number.isFinite(av)) mwsArea.set(uid, av);
      }
      const bucket = perUidProps.get(uid) ?? {};
      bucket[lkey] = props;
      perUidProps.set(uid, bucket);
    }
  }

  // Fast bbox-indexed spatial join of seasonal rejuvenation waterbodies to MWS polygons
  const rejuvCountByUid = new Map<string, number>();
  const totalWbByUid = new Map<string, number>();
  if (waterbodyFeatures.length > 0 && mwsGeoms.size > 0) {
    const indexedMws: Array<{ uid: string; bb: [number, number, number, number]; geom: GeoJsonGeometry }> = [];
    for (const [uid, geom] of mwsGeoms) {
      const bb = geometryBbox(geom);
      if (bb) indexedMws.push({ uid, bb, geom });
    }
    for (const wf of waterbodyFeatures) {
      const c = geometryCentroid(wf.geometry);
      if (!c) continue;
      const [cx, cy] = c;
      const wbDec = decodeWaterbodyFeature(wf.properties ?? {});
      for (const m of indexedMws) {
        if (cx >= m.bb[0] && cx <= m.bb[2] && cy >= m.bb[1] && cy <= m.bb[3]) {
          if (pointInGeometry(cx, cy, m.geom)) {
            totalWbByUid.set(m.uid, (totalWbByUid.get(m.uid) ?? 0) + 1);
            if (wbDec.rejuvenationPriority) {
              rejuvCountByUid.set(m.uid, (rejuvCountByUid.get(m.uid) ?? 0) + 1);
            }
            break;
          }
        }
      }
    }
  }

  const tierCounts: Record<"Critical" | "High" | "Moderate" | "Stable", number> = {
    Critical: 0,
    High: 0,
    Moderate: 0,
    Stable: 0,
  };
  const stressTotals = {
    gwStress: 0,
    droughtStress: 0,
    irrigationRisk: 0,
    waterbodyRejuvMws: 0,
  };

  const featuresOut: GeoJsonFeature[] = [];
  for (const uid of Array.from(perUidProps.keys()).sort()) {
    const lmap = perUidProps.get(uid)!;
    const wbProps = lmap.change_in_well_depth_vector ?? lmap.water_balance_fortnightly_vector;
    const drProps = lmap.drought_frequency_vector ?? lmap.drought_causality_vector;
    const ciProps = lmap.cropping_intensity_vector ?? lmap.land_use_land_cover_vector;
    const aqProps = lmap.stage_of_groundwater_extraction_vector ?? lmap.aquifer_vector;

    const wbDec = wbProps ? decodeWaterBalanceFeature(wbProps) : null;
    const drDec = drProps ? decodeDroughtFeature(drProps) : null;
    const ciDec = ciProps ? decodeLulcAndCroppingFeature(ciProps) : null;
    const aqDec = aqProps ? decodeAquiferAndSogeFeature(aqProps) : null;

    const gwStress = Number(Boolean(wbDec?.stressFlag || aqDec?.stressFlag));
    const droughtStress = Number(Boolean(drDec?.stressFlag));
    const skPct = ciDec?.singleKharifSharePct ?? null;
    const irrigationRisk = Number(skPct !== null && skPct >= 65);
    const wbRejuvN = rejuvCountByUid.get(uid) ?? 0;
    const wbTotalN = totalWbByUid.get(uid) ?? 0;
    const wbRejuvFlag = Number(wbRejuvN > 0);

    const activeLabels: string[] = [];
    const recs: string[] = [];
    if (gwStress) {
      activeLabels.push("Groundwater Stress");
      recs.push("Recharge structures (percolation tanks/check dams) & demand governance");
      stressTotals.gwStress += 1;
    }
    if (droughtStress) {
      activeLabels.push("High Drought Incidence");
      recs.push("In-situ soil moisture conservation & protective irrigation");
      stressTotals.droughtStress += 1;
    }
    if (irrigationRisk) {
      activeLabels.push("Rainfed Single-Kharif Risk");
      recs.push("Farm ponds / surface harvesting to unlock Rabi second cropping");
      stressTotals.irrigationRisk += 1;
    }
    if (wbRejuvFlag) {
      activeLabels.push(`Waterbody Rejuvenation (${wbRejuvN})`);
      recs.push("Desilt & strengthen seasonal ponds to extend Rabi retention");
      stressTotals.waterbodyRejuvMws += 1;
    }

    const score = gwStress + droughtStress + irrigationRisk + wbRejuvFlag;
    const tier: "Critical" | "High" | "Moderate" | "Stable" =
      score >= 3 ? "Critical" : score === 2 ? "High" : score === 1 ? "Moderate" : "Stable";
    tierCounts[tier] += 1;

    featuresOut.push({
      type: "Feature",
      id: uid,
      properties: {
        uid,
        area_in_ha: Math.round((mwsArea.get(uid) ?? 0) * 100) / 100,
        stress_count: score,
        priority_tier: tier,
        gw_stress: gwStress,
        drought_stress: droughtStress,
        irrigation_risk: irrigationRisk,
        wb_rejuv_candidates: wbRejuvN,
        wb_total_count: wbTotalN,
        net_well_depth_m: wbDec?.netValue ?? null,
        drought_mod_sev_yrs: drDec?.severeModYears ?? null,
        cropping_intensity: ciDec?.ciSeries.length ? ciDec.ciSeries[ciDec.ciSeries.length - 1][1] : null,
        single_kharif_pct: skPct,
        soge_class: aqDec?.sogeClass ?? "",
        active_stresses: activeLabels.length ? activeLabels.join("; ") : "None detected",
        primary_nrm_focus: recs[0] ?? "Maintain watershed health & monitor seasonal balance",
      },
      geometry: mwsGeoms.get(uid) ?? null,
    });
  }

  return {
    featureCollection: { type: "FeatureCollection", features: featuresOut },
    summary: {
      totalMws: featuresOut.length,
      tierCounts,
      stressTotals,
      layersEvaluated: Object.keys(mwsCollectionsByKey).sort(),
    },
  };
}

// ---------------------------------------------------------------------------
// 2. Interactive Vector Indicator Explorer & Quantile Choropleth Breaks
// ---------------------------------------------------------------------------

export interface IndicatorRankRow {
  label: string;
  value: number;
  feature: GeoJsonFeature;
  bbox: [number, number, number, number] | null;
}

export interface VectorIndicatorStats {
  field: string;
  count: number;
  min: number;
  q20: number;
  median: number;
  mean: number;
  q80: number;
  max: number;
  quantileBreaks: number[];
  histogramBins: Array<{ lo: number; hi: number; count: number }>;
  top5: IndicatorRankRow[];
  bottom5: IndicatorRankRow[];
}

const SKIP_INDICATOR_FIELDS = new Set([
  "id",
  "fid",
  "uid",
  "objectid",
  "mws_uid",
  "mws_id",
  "ba_id",
  "unique_id",
  "wb_id",
]);

export function listNumericVectorFields(features: readonly GeoJsonFeature[]): string[] {
  const counts = new Map<string, number>();
  const sample = features.slice(0, 40);
  for (const feat of sample) {
    for (const [k, v] of Object.entries(feat.properties ?? {})) {
      if (SKIP_INDICATOR_FIELDS.has(k.toLowerCase())) continue;
      if (typeof v === "boolean" || v === null || v === undefined || v === "") continue;
      const n = Number(v);
      if (Number.isFinite(n)) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .filter(([, c]) => c >= Math.max(1, Math.floor(sample.length * 0.25)))
    .map(([k]) => k)
    .sort();
}

export function computeVectorIndicatorStats(
  features: readonly GeoJsonFeature[],
  field: string,
  numClasses = 5,
): VectorIndicatorStats | null {
  const rows: IndicatorRankRow[] = [];
  for (const feat of features) {
    const props = feat.properties ?? {};
    const raw = props[field];
    if (raw === null || raw === undefined || raw === "" || typeof raw === "boolean") continue;
    const val = Number(raw);
    if (!Number.isFinite(val)) continue;
    const label = String(
      props.vill_name ?? props.village_name ?? props.uid ?? props.UID ?? props.ba_id ?? props.name ?? feat.id ?? "Feature",
    );
    rows.push({ label, value: val, feature: feat, bbox: geometryBbox(feat.geometry) });
  }
  if (rows.length === 0) return null;

  rows.sort((a, b) => a.value - b.value);
  const n = rows.length;
  const vals = rows.map((r) => r.value);
  const atQ = (q: number) => vals[Math.min(n - 1, Math.max(0, Math.floor(q * (n - 1))))];
  const min = vals[0];
  const max = vals[n - 1];
  const mean = vals.reduce((s, v) => s + v, 0) / n;

  const quantileBreaks: number[] = [];
  for (let c = 0; c < numClasses; c += 1) {
    quantileBreaks.push(Math.round(atQ(c / numClasses) * 1000) / 1000);
  }
  // Ensure strictly ascending class starts for Mapbox `step` expressions
  for (let i = 1; i < quantileBreaks.length; i += 1) {
    if (quantileBreaks[i] <= quantileBreaks[i - 1]) {
      quantileBreaks[i] = Math.round((quantileBreaks[i - 1] + Math.max(0.001, (max - min) / 100)) * 1000) / 1000;
    }
  }

  const binCount = 12;
  const span = Math.max(1e-9, max - min);
  const histogramBins = Array.from({ length: binCount }, (_, i) => ({
    lo: min + (i * span) / binCount,
    hi: min + ((i + 1) * span) / binCount,
    count: 0,
  }));
  for (const v of vals) {
    const idx = Math.min(binCount - 1, Math.max(0, Math.floor(((v - min) / span) * binCount)));
    histogramBins[idx].count += 1;
  }

  return {
    field,
    count: n,
    min: Math.round(min * 1000) / 1000,
    q20: Math.round(atQ(0.2) * 1000) / 1000,
    median: Math.round(atQ(0.5) * 1000) / 1000,
    mean: Math.round(mean * 1000) / 1000,
    q80: Math.round(atQ(0.8) * 1000) / 1000,
    max: Math.round(max * 1000) / 1000,
    quantileBreaks,
    histogramBins,
    bottom5: rows.slice(0, 5),
    top5: rows.slice(-5).reverse(),
  };
}

// ---------------------------------------------------------------------------
// 3. Custom AOI / GeoEditor-Sketch Landscape & CLART Hectare Breakdown
// ---------------------------------------------------------------------------

export interface AoiClassBreakdownRow {
  rawValue: number;
  label: string;
  color: string;
  hectares: number;
  pct: number;
  meaning: string;
}

export interface AoiRasterBreakdownResult {
  layerKey: string;
  totalHectares: number;
  validPixels: number;
  categorical: boolean;
  rows: AoiClassBreakdownRow[];
  continuousStats?: { min: number; mean: number; max: number; unit: string };
}

export function computeAoiLandscapeBreakdown(
  grid: RasterGrid,
  layerKey: string,
  aoiGeometry?: GeoJsonGeometry | null,
): AoiRasterBreakdownResult {
  const { rows, cols, bbox, values } = grid;
  const [w, s, e, n] = bbox;
  const dx = (e - w) / cols;
  const dy = (n - s) / rows;
  const midLat = (s + n) * 0.5;
  const cellAreaHa =
    (dx * 111320 * Math.max(0.05, Math.cos((midLat * Math.PI) / 180)) * (dy * 111320)) / 10000;

  const isContinuous = /(slope|dem|soil_health|distance_to|catchment|tree_canopy)/i.test(layerKey);
  const classCounts = new Map<number, number>();
  let validPixels = 0;
  let minV = Infinity;
  let maxV = -Infinity;
  let sumV = 0;

  for (let r = 0; r < rows; r += 1) {
    const lat = n - (r + 0.5) * dy;
    for (let c = 0; c < cols; c += 1) {
      const v = values[r * cols + c];
      if (!Number.isFinite(v)) continue;
      const lon = w + (c + 0.5) * dx;
      if (aoiGeometry && !pointInGeometry(lon, lat, aoiGeometry)) continue;
      validPixels += 1;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
      sumV += v;
      if (!isContinuous) {
        const iv = Math.round(v);
        classCounts.set(iv, (classCounts.get(iv) ?? 0) + 1);
      }
    }
  }

  const totalHectares = Math.round(validPixels * cellAreaHa * 10) / 10;
  if (isContinuous) {
    const sampleInterp = validPixels > 0 ? interpretRasterValue(layerKey, sumV / validPixels) : null;
    return {
      layerKey,
      totalHectares,
      validPixels,
      categorical: false,
      rows: [],
      continuousStats:
        validPixels > 0
          ? {
              min: Math.round(minV * 100) / 100,
              mean: Math.round((sumV / validPixels) * 100) / 100,
              max: Math.round(maxV * 100) / 100,
              unit: sampleInterp?.unit ?? "",
            }
          : undefined,
    };
  }

  const outRows: AoiClassBreakdownRow[] = Array.from(classCounts.entries())
    .map(([val, cnt]) => {
      const dec = interpretRasterValue(layerKey, val);
      const ha = Math.round(cnt * cellAreaHa * 10) / 10;
      const pct = validPixels > 0 ? Math.round((100 * cnt) / validPixels * 10) / 10 : 0;
      return {
        rawValue: val,
        label: dec.className,
        color: dec.color,
        hectares: ha,
        pct,
        meaning: dec.meaning,
      };
    })
    .sort((a, b) => b.hectares - a.hectares);

  return {
    layerKey,
    totalHectares,
    validPixels,
    categorical: true,
    rows: outRows,
  };
}

// ---------------------------------------------------------------------------
// 4. NRM Site Suitability Mapper (4 Built-In Presets + Custom 2-Raster Rules)
// ---------------------------------------------------------------------------

export interface RasterCriterionRule {
  layerKey: string;
  mode: "classes" | "range";
  classes?: number[];
  minVal?: number;
  maxVal?: number;
}

export interface NrmSuitabilityPreset {
  id: string;
  title: string;
  description: string;
  rules: RasterCriterionRule[];
}

export const NRM_SUITABILITY_PRESETS: readonly NrmSuitabilityPreset[] = [
  {
    id: "check_dams",
    title: "Check Dams / Nala Bunds",
    description: "CLART Good/Moderate Recharge or High Runoff (1, 2, 5) on gentle-to-moderate slope (0–8%)",
    rules: [
      { layerKey: "clart_raster", mode: "classes", classes: [1, 2, 5] },
      { layerKey: "slope_percentage_raster", mode: "range", minVal: 0, maxVal: 8 },
    ],
  },
  {
    id: "percolation_tanks",
    title: "Percolation Tanks & Recharge Shafts",
    description: "CLART Good Recharge (1) on flat-to-gentle slopes (0–5%)",
    rules: [
      { layerKey: "clart_raster", mode: "classes", classes: [1] },
      { layerKey: "slope_percentage_raster", mode: "range", minVal: 0, maxVal: 5 },
    ],
  },
  {
    id: "farm_ponds",
    title: "Farm Ponds (Protective Rabi Irrigation)",
    description: "CLART Surface Water Harvesting / Moderate Recharge (2, 3) on Single-Kharif Cropland (LULC 8)",
    rules: [
      { layerKey: "clart_raster", mode: "classes", classes: [2, 3] },
      { layerKey: "land_use_land_cover_raster", mode: "classes", classes: [8, 5] },
    ],
  },
  {
    id: "contour_trenches",
    title: "Staggered Contour Trenches & ANR",
    description: "CLART Regeneration / High Runoff (4, 5) on moderate-to-steep slopes (6–25%)",
    rules: [
      { layerKey: "clart_raster", mode: "classes", classes: [4, 5] },
      { layerKey: "slope_percentage_raster", mode: "range", minVal: 6, maxVal: 25 },
    ],
  },
];

function matchesRule(value: number, rule: RasterCriterionRule): boolean {
  if (!Number.isFinite(value)) return false;
  if (rule.mode === "classes") {
    return (rule.classes ?? []).includes(Math.round(value));
  }
  const minOk = rule.minVal === undefined || value >= rule.minVal;
  const maxOk = rule.maxVal === undefined || value <= rule.maxVal;
  return minOk && maxOk;
}

export interface NrmSuitabilityResult {
  title: string;
  suitableHectares: number;
  evaluatedHectares: number;
  suitablePct: number;
  zoneCount: number;
  featureCollection: GeoJsonFeatureCollection<GeoJsonPolygon>;
}

/**
 * Evaluate 1 or 2 co-registered WCS/COG grids pixel-by-pixel, merging adjacent horizontal
 * suitable runs into clean, lightweight GeoJSON polygon strips for instant map rendering.
 */
export function computeNrmSiteSuitability(
  title: string,
  gridsByRuleIndex: readonly { grid: RasterGrid; rule: RasterCriterionRule }[],
  aoiGeometry?: GeoJsonGeometry | null,
): NrmSuitabilityResult {
  if (gridsByRuleIndex.length === 0) {
    return {
      title,
      suitableHectares: 0,
      evaluatedHectares: 0,
      suitablePct: 0,
      zoneCount: 0,
      featureCollection: { type: "FeatureCollection", features: [] },
    };
  }
  const base = gridsByRuleIndex[0].grid;
  const { rows, cols, bbox } = base;
  const [w, s, e, n] = bbox;
  const dx = (e - w) / cols;
  const dy = (n - s) / rows;
  const midLat = (s + n) * 0.5;
  const cellAreaHa =
    (dx * 111320 * Math.max(0.05, Math.cos((midLat * Math.PI) / 180)) * (dy * 111320)) / 10000;

  let evaluatedCells = 0;
  let suitableCells = 0;
  const features: GeoJsonFeature<GeoJsonPolygon>[] = [];

  for (let r = 0; r < rows; r += 1) {
    const latTop = n - r * dy;
    const latBot = n - (r + 1) * dy;
    const latMid = (latTop + latBot) * 0.5;
    let runStart = -1;

    const flushRun = (endCol: number) => {
      if (runStart < 0) return;
      const x0 = w + runStart * dx;
      const x1 = w + endCol * dx;
      const cells = endCol - runStart;
      features.push({
        type: "Feature",
        properties: {
          suitability: title,
          area_ha: Math.round(cells * cellAreaHa * 100) / 100,
        },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [x0, latBot],
              [x1, latBot],
              [x1, latTop],
              [x0, latTop],
              [x0, latBot],
            ],
          ],
        },
      });
      runStart = -1;
    };

    for (let c = 0; c < cols; c += 1) {
      const lonMid = w + (c + 0.5) * dx;
      if (aoiGeometry && !pointInGeometry(lonMid, latMid, aoiGeometry)) {
        flushRun(c);
        continue;
      }
      let validAll = true;
      let matchAll = true;
      for (const item of gridsByRuleIndex) {
        const g = item.grid;
        const gr = Math.min(g.rows - 1, Math.max(0, Math.floor(((g.bbox[3] - latMid) / (g.bbox[3] - g.bbox[1])) * g.rows)));
        const gc = Math.min(g.cols - 1, Math.max(0, Math.floor(((lonMid - g.bbox[0]) / (g.bbox[2] - g.bbox[0])) * g.cols)));
        const v = g.values[gr * g.cols + gc];
        if (!Number.isFinite(v)) {
          validAll = false;
          matchAll = false;
          break;
        }
        if (!matchesRule(v, item.rule)) matchAll = false;
      }
      if (validAll) evaluatedCells += 1;
      if (matchAll) {
        suitableCells += 1;
        if (runStart < 0) runStart = c;
      } else {
        flushRun(c);
      }
    }
    flushRun(cols);
  }

  const suitableHectares = Math.round(suitableCells * cellAreaHa * 10) / 10;
  const evaluatedHectares = Math.round(evaluatedCells * cellAreaHa * 10) / 10;
  const suitablePct =
    evaluatedCells > 0 ? Math.round((100 * suitableCells) / evaluatedCells * 10) / 10 : 0;

  return {
    title,
    suitableHectares,
    evaluatedHectares,
    suitablePct,
    zoneCount: features.length,
    featureCollection: { type: "FeatureCollection", features },
  };
}
