/**
 * CoRE Stack Socio-Ecological Domain Meaning & Universal Future-Layer Decoder Engine.
 *
 * Decodes raw CoRE Stack raster values (canonical & future STAC `classification:classes`)
 * and multi-year vector attributes (including serialized JSON water-balance cells,
 * drought frequency/causality, cropping intensity, surface waterbodies, aquifers/SOGE,
 * Mission Antyodaya, Census/ADI, drainage lines, NREGA works, and unseen future layers).
 */

import type { StacClassificationClass } from "./stac-client";

export interface RasterClassDef {
  name: string;
  color: string;
  meaning: string;
}

export const LULC_CLASSES: Readonly<Record<number, RasterClassDef>> = {
  1: {
    name: "Built-up",
    color: "#ff0000",
    meaning: "Settlements, roads, and impervious surfaces (high runoff; avoid excavation).",
  },
  2: {
    name: "Kharif Water (Monsoon Only)",
    color: "#74ccf4",
    meaning: "Seasonal surface water during monsoon only — candidate for silt-trap or bund repair.",
  },
  3: {
    name: "Kharif & Rabi Water",
    color: "#1ca3ec",
    meaning: "Two-season surface water body sustaining monsoon and winter Rabi irrigation.",
  },
  4: {
    name: "Perennial Water (Kharif + Rabi + Zaid)",
    color: "#0f5e9c",
    meaning: "Year-round surface water persistence — high value for drinking security & fisheries.",
  },
  5: {
    name: "Cropland (General)",
    color: "#f1c232",
    meaning: "Active agricultural land during the agricultural year.",
  },
  6: {
    name: "Trees & Forest",
    color: "#38761d",
    meaning: "Tree canopy / forest cover — protect against fringe degradation; favor ANR.",
  },
  7: {
    name: "Barren Land",
    color: "#a9a9a9",
    meaning: "Exposed rock/soil or degraded fallow — check CLART & slope for recharge trenches.",
  },
  8: {
    name: "Single Kharif Cropping",
    color: "#bad93e",
    meaning: "Rainfed single-season monsoon crop — strong candidate for farm-pond / Rabi irrigation.",
  },
  9: {
    name: "Single Non-Kharif Cropping",
    color: "#f59d22",
    meaning: "Cropped only in Rabi or Zaid season (residual moisture, tank-bed, or irrigated winter).",
  },
  10: {
    name: "Double Cropping",
    color: "#ff9371",
    meaning: "Two cropping seasons per year (Kharif + Rabi) sustained by reliable moisture/irrigation.",
  },
  11: {
    name: "Triple / Annual Cropping",
    color: "#c95932",
    meaning: "Intensive year-round cropping — monitor groundwater well-depth balance & SOGE closely.",
  },
  12: {
    name: "Shrubs & Scrubs",
    color: "#c7d49c",
    meaning: "Open scrubland / pastoral commons — evaluate open-ecosystem value before conversion.",
  },
  13: {
    name: "Fallow / Unclassified Scrub",
    color: "#d4d4aa",
    meaning: "Seasonal fallow or sparse open land — verify moisture & soil organic carbon locally.",
  },
};

export const CLART_CLASSES: Readonly<Record<number, RasterClassDef>> = {
  1: {
    name: "Good Recharge",
    color: "#4ee323",
    meaning: "Favorable slope, drainage & lithology — prioritize percolation tanks, recharge shafts & CCTs.",
  },
  2: {
    name: "Moderate Recharge",
    color: "#f3ff33",
    meaning: "Moderate recharge potential — suited for earthen check dams, nala bunds & field bunding.",
  },
  3: {
    name: "Surface Water Harvesting",
    color: "#f21223",
    meaning: "Low-permeability zone best for surface storage — prioritize farm ponds & village tanks.",
  },
  4: {
    name: "Regeneration",
    color: "#b40f7d",
    meaning: "Degraded upland/slope — prioritize ANR, staggered trenches, vegetative barriers & grazing care.",
  },
  5: {
    name: "High Runoff Zone",
    color: "#1774de",
    meaning: "Rapid overland flow & erosion risk — arrest velocity with LBCs, gully plugs & gabions.",
  },
};

export const TERRAIN_CLASSES: Readonly<Record<number, RasterClassDef>> = {
  1: { name: "V-shape River Valleys / Deep Canyons", color: "#1d3557", meaning: "Incised valley — check stream order for check dam / stop-dam siting." },
  2: { name: "Midslope Incised Drainages", color: "#457b9d", meaning: "Drainage convergence zone — strong nala-bund / gully-treatment zone." },
  3: { name: "Upland Incised Drainages / Headwaters", color: "#2a9d8f", meaning: "Upper-catchment headwaters — start ridge-to-valley treatment with LBCs." },
  4: { name: "U-shape Valleys", color: "#4ea8de", meaning: "Alluvial valley bottom — high groundwater recharge & perennial cropping potential." },
  5: { name: "Broad Flat Areas (Plains)", color: "#e9c46a", meaning: "Gentle plains — suited for field bunding, farm ponds & soil-moisture retention." },
  6: { name: "Broad Open Slopes", color: "#f4a261", meaning: "Mid-slope transition — contour bunds, trenches & agroforestry arrest erosion." },
  7: { name: "Mesa Tops / Flat Uplands", color: "#e76f51", meaning: "Elevated flat plateau — capture rainwater locally before escarpment runoff." },
  8: { name: "Upper Slopes", color: "#d62828", meaning: "Steeper upper slopes — avoid heavy excavation; favor vegetative cover & trenches." },
  9: { name: "Local Ridges / Hilltops", color: "#9b5de5", meaning: "Local drainage divide — treat upper margins to recharge surrounding valleys." },
  10: { name: "Midslope Drainage Divides", color: "#7b2cbf", meaning: "Watershed sub-divide — ideal for ridge-line moisture trapping." },
  11: { name: "Mountain Tops / High Ridges", color: "#5a189a", meaning: "Highest watershed ridge — conserve native vegetation & headwater infiltration." },
};

export const TREE_GAIN_CLASSES: Readonly<Record<number, RasterClassDef>> = {
  1: { name: "Trees → Trees (Stable)", color: "#2d6a4f", meaning: "Persistent tree cover across comparison period." },
  2: { name: "Built-up → Trees", color: "#52b788", meaning: "Urban/peri-urban greening." },
  3: { name: "Farm → Trees (Agroforestry Gain)", color: "#74c69d", meaning: "Cropland transition to orchards or agroforestry." },
  4: { name: "Barren → Trees (Restoration Gain)", color: "#40916c", meaning: "Regeneration or plantation on previously barren land." },
  5: { name: "Scrubland → Trees", color: "#1b4332", meaning: "Woody densification over scrub (verify open-ecosystem ecology)." },
};

export const TREE_LOSS_CLASSES: Readonly<Record<number, RasterClassDef>> = {
  1: { name: "Trees → Built-up", color: "#dc2626", meaning: "Tree cover cleared for built infrastructure." },
  2: { name: "Trees → Cropland", color: "#f97316", meaning: "Forest/tree cover converted to agriculture." },
  3: { name: "Trees → Barren", color: "#991b1b", meaning: "Severe clearing to bare land — high restoration priority." },
  4: { name: "Trees → Scrubland", color: "#eab308", meaning: "Canopy thinning / forest degradation to scrub." },
};

export const CROP_REDUCTION_CLASSES: Readonly<Record<number, RasterClassDef>> = {
  1: { name: "Farm → Barren", color: "#b91c1c", meaning: "Agricultural abandonment or land degradation to barren." },
  2: { name: "Farm → Scrubland", color: "#f59e0b", meaning: "Cropland reverting to fallow/scrub (check water stress)." },
  3: { name: "Farm → Built-up", color: "#7c3aed", meaning: "Permanent conversion of farmland to built-up." },
};

export const RESTORATION_CLASSES: Readonly<Record<number, RasterClassDef>> = {
  1: { name: "Protection / High Opportunity", color: "#15803d", meaning: "Strong ecological suitability for protection or landscape restoration." },
  2: { name: "Wide-Scale / Moderate Opportunity", color: "#65a30d", meaning: "Suitable for agroforestry, silvipasture, or assisted regeneration." },
  3: { name: "Mosaic / Constrained", color: "#ca8a04", meaning: "Mosaic restoration opportunity — ground-truth tenure & soil moisture." },
};

const FORTNIGHT_DATE_RE = /^(20\d{2})-(\d{2})-(\d{2})$/;
const ANNUAL_PAIR_RE = /^(20\d{2})_(20\d{2})$/;

export function inferCoreStackLayerKey(
  layerName: string,
  fieldNames?: readonly string[],
  customKey = "",
): string {
  if (customKey.trim()) return customKey.trim();
  const ln = (layerName || "").toLowerCase().replace(/[-\s]+/g, "_");
  const fields = new Set((fieldNames ?? []).map((f) => f.toLowerCase()));

  if (fields.size > 0) {
    if (fields.has("upstream") && fields.has("downstream") && fields.has("uid")) {
      return "mws_connectivity_vector";
    }
    if (fields.has("uid") && Array.from(fields).some((f) => FORTNIGHT_DATE_RE.test(f))) {
      return "water_balance_fortnightly_vector";
    }
    if (
      fields.has("uid") &&
      (fields.has("net2017_22") || fields.has("net2020_25") || fields.has("weighted_avg_yeild"))
    ) {
      return "change_in_well_depth_vector";
    }
    if (Array.from(fields).some((f) => f.startsWith("drlb_") || f.startsWith("drysp_") || f.startsWith("w_sev_"))) {
      return "drought_frequency_vector";
    }
    if (
      Array.from(fields).some((f) => f.startsWith("se_mo_")) &&
      Array.from(fields).some((f) => f.startsWith("mild_"))
    ) {
      return "drought_causality_vector";
    }
    if (
      fields.has("ba_id") ||
      Array.from(fields).some((f) => /^(?:k|kr|krz)_\d{2}-\d{2}$/.test(f))
    ) {
      return "surface_water_bodies_vector";
    }
    if (fields.has("built-up_area_2017") || fields.has("tree_forest_area_2017")) {
      return "land_use_land_cover_vector";
    }
    if (
      Array.from(fields).some(
        (f) => f.startsWith("single_kharif_cropped_area_") || f.startsWith("cropping_intensity_"),
      )
    ) {
      return "cropping_intensity_vector";
    }
    if (fields.has("terrainclusters") || (fields.has("plain_area") && fields.has("ridge_area"))) {
      return "terrain_vector";
    }
    if (fields.has("principal_") || fields.has("lithology_") || fields.has("total_weighted_yield")) {
      return "aquifer_vector";
    }
    if (fields.has("sgw_dev_pe") || fields.has("pct_area_soge") || fields.has("agwd_irr")) {
      return "stage_of_groundwater_extraction_vector";
    }
    if (fields.has("work_code") || fields.has("workcategory") || fields.has("total_persondays")) {
      return "nrega_vector";
    }
    if (fields.has("order") && (fields.has("stream_typ") || fields.has("start_node") || fields.has("end_node"))) {
      return "drainage_lines_vector";
    }
    if (
      fields.has("antyodaya_status") ||
      fields.has("institutionalization_cat_cluster") ||
      Array.from(fields).some((f) => f.endsWith("_cat_cluster"))
    ) {
      return "antyodaya_2020_vector";
    }
    if (fields.has("vill_name") || fields.has("village_name") || fields.has("adi_2019") || fields.has("tot_p")) {
      return "admin_boundaries_vector";
    }
  }

  const patterns: readonly [string, string][] = [
    ["clart", "clart_raster"],
    ["land_use_land_cover", "land_use_land_cover_raster"],
    ["lulc", "land_use_land_cover_raster"],
    ["terrain_cluster", "terrain_vector"],
    ["terrain", "terrain_raster"],
    ["slope_percentage", "slope_percentage_raster"],
    ["slope", "slope_percentage_raster"],
    ["natural_depression", "natural_depressions_raster"],
    ["distance_to_upstream_drainage", "distance_to_upstream_drainage_line_raster"],
    ["catchment_area", "catchment_area_singleflow_raster"],
    ["stream_order", "stream_order_raster"],
    ["tree_cover_gain", "change_tree_cover_gain_raster"],
    ["tree_cover_loss", "change_tree_cover_loss_raster"],
    ["cropping_reduction", "change_cropping_reduction_raster"],
    ["tree_canopy_cover_density", "tree_canopy_cover_density_raster"],
    ["tree_canopy_height", "tree_canopy_height_raster"],
    ["site_suitability", "site_suitability_raster"],
    ["restoration", "wri_restoration_raster"],
    ["soil_health_raster_oc", "soil_health_raster_OC"],
    ["soil_health_raster_n", "soil_health_raster_N"],
    ["soil_health_raster_p", "soil_health_raster_P"],
    ["soil_health_raster_k", "soil_health_raster_K"],
    ["dem", "dem_raster"],
    ["drainage", "drainage_lines_vector"],
    ["antyodaya", "antyodaya_2020_vector"],
  ];
  for (const [token, key] of patterns) {
    if (ln.includes(token)) return key;
  }
  return ln;
}

export interface InterpretedRasterPixel {
  layerKey: string;
  rawValue: number;
  displayValue: string;
  className: string;
  color: string;
  unit: string;
  meaning: string;
  categorical: boolean;
}

export function interpretRasterValue(
  layerKey: string,
  rawValue: number,
  options?: {
    stacClasses?: readonly StacClassificationClass[];
    stacDescription?: string;
  },
): InterpretedRasterPixel {
  const val = Number(rawValue);
  const ival = Math.round(val);
  const lk = (layerKey || "").toLowerCase();

  const fromDict = (table: Readonly<Record<number, RasterClassDef>>): InterpretedRasterPixel | null => {
    const entry = table[ival];
    if (!entry) return null;
    return {
      layerKey,
      rawValue: ival,
      displayValue: `Class ${ival}: ${entry.name}`,
      className: entry.name,
      color: entry.color,
      unit: "",
      meaning: entry.meaning,
      categorical: true,
    };
  };

  if (lk.includes("clart")) {
    const hit = fromDict(CLART_CLASSES);
    if (hit) return hit;
  } else if (lk.includes("land_use_land_cover") || lk.includes("lulc")) {
    const hit = fromDict(LULC_CLASSES);
    if (hit) return hit;
  } else if (lk.includes("terrain")) {
    const hit = fromDict(TERRAIN_CLASSES);
    if (hit) return hit;
  } else if (lk.includes("tree_cover_gain")) {
    const hit = fromDict(TREE_GAIN_CLASSES);
    if (hit) return hit;
  } else if (lk.includes("tree_cover_loss")) {
    const hit = fromDict(TREE_LOSS_CLASSES);
    if (hit) return hit;
  } else if (lk.includes("cropping_reduction")) {
    const hit = fromDict(CROP_REDUCTION_CLASSES);
    if (hit) return hit;
  } else if (lk.includes("restoration") || lk.includes("site_suitability")) {
    const hit = fromDict(RESTORATION_CLASSES);
    if (hit) return hit;
  }

  if (lk.includes("slope")) {
    const [band, color, meaning] =
      val < 3
        ? ["Very Gentle (<3%)", "#22c55e", "Ideal for farm ponds, percolation tanks, and field bunds."]
        : val < 8
          ? ["Gentle (3–8%)", "#84cc16", "Suitable for contour bunds, farm ponds, and earthen check dams."]
          : val < 15
            ? ["Moderate (8–15%)", "#f59e0b", "Use staggered contour trenches, vegetative barriers & LBCs."]
            : val < 30
              ? ["Steep (15–30%)", "#ea580c", "High erosion risk — favor gully plugs and assisted regeneration."]
              : ["Very Steep (>30%)", "#dc2626", "Protect natural vegetation and headwater stability."];
    return {
      layerKey,
      rawValue: Math.round(val * 100) / 100,
      displayValue: `${val.toFixed(1)}% (${band})`,
      className: band,
      color,
      unit: "%",
      meaning,
      categorical: false,
    };
  }

  if (lk.includes("stream_order")) {
    const meaning =
      ival <= 2
        ? "Headwater 1st–2nd order stream — suited for LBCs, gully plugs & small recharge structures."
        : ival <= 4
          ? "Mid-order stream (3rd–4th) — prime candidate for check dams / nala bunds."
          : "Major stream/river (5th+ order) — high peak discharge; requires hydraulic engineering.";
    return {
      layerKey,
      rawValue: ival,
      displayValue: `Strahler Order ${ival}`,
      className: `Order ${ival}`,
      color: "#0284c7",
      unit: "order",
      meaning,
      categorical: true,
    };
  }

  if (lk.includes("distance_to_upstream_drainage")) {
    return {
      layerKey,
      rawValue: Math.round(val * 10) / 10,
      displayValue: `${val.toFixed(1)} m`,
      className: `${Math.round(val)} m`,
      color: "#0ea5e9",
      unit: "m",
      meaning:
        val < 150
          ? "Close to drainage line (<150 m) — strong runoff access for check dams or off-stream recharge."
          : "Upland distance from drainage — favor in-situ moisture conservation (bunding/trenches).",
      categorical: false,
    };
  }

  if (lk.includes("soil_health_raster_oc")) {
    const rating = val < 0.5 ? "Low (<0.5%)" : val <= 0.75 ? "Medium (0.5–0.75%)" : "High (>0.75%)";
    return {
      layerKey,
      rawValue: Math.round(val * 1000) / 1000,
      displayValue: `${val.toFixed(2)}% SOC (${rating})`,
      className: rating,
      color: "#854d0e",
      unit: "%",
      meaning: "Soil Organic Carbon governs moisture retention and fertility.",
      categorical: false,
    };
  }
  if (lk.includes("soil_health_raster_n")) {
    const rating = val < 280 ? "Low (<280)" : val <= 560 ? "Medium (280–560)" : "High (>560)";
    return {
      layerKey,
      rawValue: Math.round(val * 10) / 10,
      displayValue: `${val.toFixed(1)} kg/ha N (${rating})`,
      className: rating,
      color: "#15803d",
      unit: "kg/ha",
      meaning: "Available soil Nitrogen rating per Indian Soil Health Card thresholds.",
      categorical: false,
    };
  }
  if (lk.includes("soil_health_raster_p")) {
    const rating = val < 10 ? "Low (<10)" : val <= 25 ? "Medium (10–25)" : "High (>25)";
    return {
      layerKey,
      rawValue: Math.round(val * 10) / 10,
      displayValue: `${val.toFixed(1)} kg/ha P (${rating})`,
      className: rating,
      color: "#7c3aed",
      unit: "kg/ha",
      meaning: "Available soil Phosphorus rating per Indian Soil Health Card thresholds.",
      categorical: false,
    };
  }
  if (lk.includes("soil_health_raster_k")) {
    const rating = val < 108 ? "Low (<108)" : val <= 280 ? "Medium (108–280)" : "High (>280)";
    return {
      layerKey,
      rawValue: Math.round(val * 10) / 10,
      displayValue: `${val.toFixed(1)} kg/ha K (${rating})`,
      className: rating,
      color: "#b45309",
      unit: "kg/ha",
      meaning: "Available soil Potassium rating per Indian Soil Health Card thresholds.",
      categorical: false,
    };
  }
  if (lk.includes("tree_canopy_cover_density") || lk.includes("ccd")) {
    return {
      layerKey,
      rawValue: Math.round(val * 10) / 10,
      displayValue: `${val.toFixed(1)}% Canopy Cover`,
      className: `${Math.round(val)}%`,
      color: "#166534",
      unit: "%",
      meaning: "Estimated woody tree canopy cover density (25 m).",
      categorical: false,
    };
  }
  if (lk.includes("tree_canopy_height") || lk.includes("ch_raster")) {
    return {
      layerKey,
      rawValue: Math.round(val * 10) / 10,
      displayValue: `${val.toFixed(1)} m Canopy Height`,
      className: `${val.toFixed(1)} m`,
      color: "#15803d",
      unit: "m",
      meaning: "Estimated vertical tree canopy height (25 m).",
      categorical: false,
    };
  }
  if (lk.includes("dem")) {
    return {
      layerKey,
      rawValue: Math.round(val * 10) / 10,
      displayValue: `${val.toFixed(1)} m elevation`,
      className: `${val.toFixed(1)} m`,
      color: "#64748b",
      unit: "m",
      meaning: "Bare-earth terrain elevation above sea level.",
      categorical: false,
    };
  }

  // Dynamic future STAC raster support via STAC classification:classes
  if (options?.stacClasses && options.stacClasses.length > 0) {
    for (const c of options.stacClasses) {
      if (Math.round(Number(c.value)) === ival) {
        const rawName = String(c.name ?? "").replace(/_/g, " ").trim();
        const rawDesc = String(c.description ?? "").replace(/_/g, " ").trim();
        const hasTitleName = Boolean(rawName && !/^[+-]?\d+(?:\.\d+)?$/.test(rawName));
        const cname = hasTitleName ? rawName : rawDesc || rawName || `Class ${ival}`;
        const cmeaning =
          hasTitleName && rawDesc && rawDesc !== rawName
            ? rawDesc
            : (options.stacDescription ?? "").split("\n")[0].slice(0, 180);
        const hexRaw = String(c.color_hint ?? "").replace(/^#/, "");
        const color = /^[0-9a-fA-F]{3,6}$/.test(hexRaw) ? `#${hexRaw}` : "#475569";
        return {
          layerKey,
          rawValue: ival,
          displayValue: `Class ${ival}: ${cname}`,
          className: cname,
          color,
          unit: "",
          meaning: cmeaning,
          categorical: true,
        };
      }
    }
  }

  return {
    layerKey,
    rawValue: Math.round(val * 1000) / 1000,
    displayValue: String(Math.round(val * 1000) / 1000),
    className: String(Math.round(val * 1000) / 1000),
    color: "#475569",
    unit: "",
    meaning: (options?.stacDescription ?? "").split("\n")[0].slice(0, 180),
    categorical: false,
  };
}

export interface PixelTrajectory {
  hasTrajectory: boolean;
  years: string[];
  steps: Array<{ year: string; className: string; color: string; rawValue: number }>;
  changed: boolean;
  summary: string;
}

export function buildPixelTrajectory(
  samplesByYear: Record<string, InterpretedRasterPixel>,
): PixelTrajectory {
  const years = Object.keys(samplesByYear).sort();
  if (years.length < 2) {
    return { hasTrajectory: false, years, steps: [], changed: false, summary: "" };
  }
  const steps = years.map((yr) => ({
    year: yr,
    className: samplesByYear[yr].className,
    color: samplesByYear[yr].color,
    rawValue: samplesByYear[yr].rawValue,
  }));
  const first = steps[0].className;
  const last = steps[steps.length - 1].className;
  const changed = steps.some((s) => s.className !== first);
  const distinctOthers = Array.from(new Set(steps.map((s) => s.className).filter((c) => c !== first)));
  const summary = !changed
    ? `Stable as ${first} across ${years[0]}–${years[years.length - 1]}`
    : first === last
      ? `Shifted across ${years[0]}–${years[years.length - 1]} (${first} with ${distinctOthers.slice(0, 2).join(", ")})`
      : `Changed from ${first} (${years[0]}) → ${last} (${years[years.length - 1]})`;
  return { hasTrajectory: true, years, steps, changed, summary };
}

// ---------------------------------------------------------------------------
// 2. Vector Feature Decoders
// ---------------------------------------------------------------------------

function toFinite(val: unknown): number | null {
  if (val === null || val === undefined || val === "" || typeof val === "boolean") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export interface WaterBalanceBudgetRow {
  year: string;
  precipMm: number | null;
  runoffMm: number | null;
  etMm: number | null;
  deltaGMm: number | null;
  wellDepthM: number | null;
}

export interface DecodedWaterBalance {
  kind: "water_balance";
  uid: string;
  areaHa: number | null;
  specificYield: number | null;
  annualSeries: Array<[string, number]>;
  annualMetricUnit: string;
  annualBudgetRows: WaterBalanceBudgetRow[];
  netLabel: string;
  netValue: number | null;
  fortnightlySeries: Array<[string, number]>;
  cumulativeGSeries: Array<[string, number]>;
  stressFlag: boolean;
  verdict: string;
}

function parseWbPeriodCell(val: unknown): {
  Precipitation: number | null;
  RunOff: number | null;
  ET: number | null;
  DeltaG: number | null;
  G: number | null;
  WellDepth: number | null;
} | null {
  if (val === null || val === undefined || typeof val === "boolean") return null;
  if (typeof val === "number") {
    return Number.isFinite(val)
      ? { Precipitation: null, RunOff: null, ET: null, DeltaG: val, G: null, WellDepth: val }
      : null;
  }
  let obj: Record<string, unknown> | null = null;
  if (typeof val === "object" && !Array.isArray(val)) {
    obj = val as Record<string, unknown>;
  } else if (typeof val === "string") {
    const s = val.trim();
    if (!s) return null;
    if (s.startsWith("{") && s.endsWith("}")) {
      try {
        const parsed = JSON.parse(s);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          obj = parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    } else {
      const fv = toFinite(s);
      return fv !== null
        ? { Precipitation: null, RunOff: null, ET: null, DeltaG: fv, G: null, WellDepth: fv }
        : null;
    }
  }
  if (!obj) return null;
  const out = {
    Precipitation: toFinite(obj.Precipitation ?? obj.precipitation),
    RunOff: toFinite(obj.RunOff ?? obj.runoff ?? obj.Runoff),
    ET: toFinite(obj.ET ?? obj.et),
    DeltaG: toFinite(obj.DeltaG ?? obj.delta_g),
    G: toFinite(obj.G ?? obj.g),
    WellDepth: toFinite(obj.WellDepth ?? obj.well_depth),
  };
  return Object.values(out).every((v) => v === null) ? null : out;
}

export function decodeWaterBalanceFeature(props: Record<string, unknown>): DecodedWaterBalance {
  const uid = String(props.uid ?? props.UID ?? props.mws_id ?? "");
  const areaHa = toFinite(props.area_in_ha);
  const specificYield = toFinite(props.weighted_avg_yeild);

  const annualSeries: Array<[string, number]> = [];
  const annualBudgetRows: WaterBalanceBudgetRow[] = [];
  let annualMetricUnit = "m";

  for (const [k, v] of Object.entries(props)) {
    if (!ANNUAL_PAIR_RE.test(k)) continue;
    const parsed = parseWbPeriodCell(v);
    if (!parsed) continue;
    const metricVal = parsed.WellDepth ?? parsed.DeltaG;
    if (parsed.WellDepth === null && parsed.DeltaG !== null) annualMetricUnit = "mm";
    if (metricVal !== null) annualSeries.push([k, Math.round(metricVal * 1000) / 1000]);
    if (parsed.Precipitation !== null || parsed.RunOff !== null || parsed.ET !== null) {
      annualBudgetRows.push({
        year: k.replace("_", "-"),
        precipMm: parsed.Precipitation,
        runoffMm: parsed.RunOff,
        etMm: parsed.ET,
        deltaGMm: parsed.DeltaG,
        wellDepthM: parsed.WellDepth,
      });
    }
  }
  annualSeries.sort((a, b) => a[0].localeCompare(b[0]));
  annualBudgetRows.sort((a, b) => a.year.localeCompare(b.year));

  let netLabel = "";
  let netValue: number | null = null;
  const netCols = Object.keys(props)
    .filter((k) => /^Net20\d{2}_\d{2}$/.test(k))
    .sort((a, b) => b.localeCompare(a));
  for (const nk of netCols.length > 0 ? netCols : ["Net2020_25", "Net2019_24", "Net2018_23", "Net2017_22"]) {
    const fv = toFinite(props[nk]);
    if (fv !== null) {
      netLabel = nk;
      netValue = fv;
      break;
    }
  }

  const fortnightlySeries: Array<[string, number]> = [];
  const cumulativeGSeries: Array<[string, number]> = [];
  const monsoonVals: number[] = [];
  const dryVals: number[] = [];
  for (const [k, v] of Object.entries(props)) {
    const m = FORTNIGHT_DATE_RE.exec(k);
    if (!m) continue;
    const parsed = parseWbPeriodCell(v);
    if (!parsed) continue;
    if (parsed.DeltaG !== null) {
      fortnightlySeries.push([k, Math.round(parsed.DeltaG * 100) / 100]);
      const month = Number(m[2]);
      if (month >= 6 && month <= 10) monsoonVals.push(parsed.DeltaG);
      else dryVals.push(parsed.DeltaG);
    }
    if (parsed.G !== null) {
      cumulativeGSeries.push([k, Math.round(parsed.G * 100) / 100]);
    }
  }
  fortnightlySeries.sort((a, b) => a[0].localeCompare(b[0]));
  cumulativeGSeries.sort((a, b) => a[0].localeCompare(b[0]));

  let verdict = "Balanced groundwater storage.";
  let stressFlag = false;
  if (netValue !== null) {
    if (netValue < -5) {
      verdict = `Severe groundwater decline (${netLabel}: ${netValue.toFixed(2)} m) — extraction far exceeds monsoon recharge; prioritize percolation tanks & demand governance.`;
      stressFlag = true;
    } else if (netValue < -1) {
      verdict = `Moderate groundwater decline (${netLabel}: ${netValue.toFixed(2)} m) — declining well depth; prioritize recharge structures & water-efficient crops.`;
      stressFlag = true;
    } else if (netValue > 1) {
      verdict = `Positive net storage trend (${netLabel}: +${netValue.toFixed(2)} m) — recovering aquifer balance.`;
    } else {
      verdict = `Near-neutral storage (${netLabel}: ${netValue >= 0 ? "+" : ""}${netValue.toFixed(2)} m) — sensitive to dry monsoon years.`;
    }
  } else if (fortnightlySeries.length > 0) {
    const meanMonsoon = monsoonVals.length
      ? monsoonVals.reduce((a, b) => a + b, 0) / monsoonVals.length
      : 0;
    const meanDry = dryVals.length ? dryVals.reduce((a, b) => a + b, 0) / dryVals.length : 0;
    const latestCumG =
      cumulativeGSeries.length > 0
        ? cumulativeGSeries[cumulativeGSeries.length - 1][1]
        : fortnightlySeries.reduce((s, p) => s + p[1], 0);
    verdict = `Fortnightly water balance (${fortnightlySeries[0][0].slice(0, 4)}–${fortnightlySeries[fortnightlySeries.length - 1][0].slice(0, 4)}, ${fortnightlySeries.length} cycles): monsoon ΔG ${meanMonsoon >= 0 ? "+" : ""}${meanMonsoon.toFixed(1)} mm, dry ΔG ${meanDry >= 0 ? "+" : ""}${meanDry.toFixed(1)} mm, cum. G ${latestCumG >= 0 ? "+" : ""}${latestCumG.toFixed(1)} mm.`;
    stressFlag = latestCumG < -50;
  }

  return {
    kind: "water_balance",
    uid,
    areaHa,
    specificYield,
    annualSeries,
    annualMetricUnit,
    annualBudgetRows,
    netLabel,
    netValue,
    fortnightlySeries,
    cumulativeGSeries,
    stressFlag,
    verdict,
  };
}

export interface DecodedLulcCropping {
  kind: "lulc_cropping";
  years: string[];
  latestYear: string;
  ciSeries: Array<[string, number]>;
  singleKharifSharePct: number | null;
  latestBreakdown: Array<{ label: string; ha: number; pct: number; color: string }>;
  verdict: string;
}

export function decodeLulcAndCroppingFeature(props: Record<string, unknown>): DecodedLulcCropping {
  const yearSet = new Set<string>();
  for (const k of Object.keys(props)) {
    const m = /_(20\d{2})$/.exec(k);
    if (m) yearSet.add(m[1]);
  }
  const years = Array.from(yearSet).sort();
  const areaHa = toFinite(props.area_in_ha) ?? 0;
  const latestYear = years[years.length - 1] ?? "";
  const ciSeries: Array<[string, number]> = [];
  let singleKharifSharePct: number | null = null;

  for (const yr of years) {
    const sk = toFinite(props[`single_kharif_cropped_area_${yr}`]) ?? 0;
    const snk = toFinite(props[`single_non_kharif_cropped_area_${yr}`]) ?? 0;
    const dbl = toFinite(props[`doubly_cropped_area_${yr}`]) ?? 0;
    const trp = toFinite(props[`triply_cropped_area_${yr}`]) ?? 0;
    const totalCrop = sk + snk + dbl + trp;
    const preCi = toFinite(props[`cropping_intensity_${yr}`]);
    if (preCi !== null && preCi >= 0) {
      ciSeries.push([yr, Math.round(preCi * 100) / 100]);
    } else if (totalCrop > 0) {
      ciSeries.push([yr, Math.round(((sk + snk + 2 * dbl + 3 * trp) / totalCrop) * 100) / 100]);
    }
    if (yr === latestYear && totalCrop > 0) {
      singleKharifSharePct = Math.round((100 * sk) / totalCrop * 10) / 10;
    }
  }

  const latestBreakdown: Array<{ label: string; ha: number; pct: number; color: string }> = [];
  if (latestYear) {
    const specs: readonly [string, string, string][] = [
      ["Single Kharif", `single_kharif_cropped_area_${latestYear}`, "#bad93e"],
      ["Double Cropped", `doubly_cropped_area_${latestYear}`, "#ff9371"],
      ["Triple Cropped", `triply_cropped_area_${latestYear}`, "#c95932"],
      ["Single Non-Kharif", `single_non_kharif_cropped_area_${latestYear}`, "#f59d22"],
      ["Trees & Forest", `tree_forest_area_${latestYear}`, "#38761d"],
      ["Shrubs & Scrubs", `shrub_scrub_area_${latestYear}`, "#c7d49c"],
      ["Barren Land", `barrenlands_area_${latestYear}`, "#a9a9a9"],
      ["Built-up", `built-up_area_${latestYear}`, "#ef4444"],
      ["Perennial Water", `krz_water_area_${latestYear}`, "#0f5e9c"],
      ["Kharif+Rabi Water", `kr_water_area_${latestYear}`, "#1ca3ec"],
    ];
    const rows = specs
      .filter(([, col]) => col in props)
      .map(([label, col, color]) => ({ label, ha: toFinite(props[col]) ?? 0, color }));
    const denom = areaHa > 0 ? areaHa : rows.reduce((s, r) => s + r.ha, 0);
    if (denom > 0) {
      for (const r of rows.sort((a, b) => b.ha - a.ha)) {
        if (r.ha > 0.05) {
          latestBreakdown.push({
            label: r.label,
            ha: Math.round(r.ha * 10) / 10,
            pct: Math.round((100 * r.ha) / denom * 10) / 10,
            color: r.color,
          });
        }
      }
    }
  }

  let verdict = "";
  if (ciSeries.length > 0) {
    const s0 = ciSeries[0];
    const s1 = ciSeries[ciSeries.length - 1];
    const delta = s1[1] - s0[1];
    verdict = `Cropping Intensity ${s1[0]}: ${s1[1].toFixed(2)} (Δ since ${s0[0]}: ${delta >= 0 ? "+" : ""}${delta.toFixed(2)}).`;
    if (singleKharifSharePct !== null && singleKharifSharePct >= 65) {
      verdict += ` ${singleKharifSharePct.toFixed(0)}% rainfed Single-Kharif — high potential for farm ponds / Rabi irrigation.`;
    }
  }

  return {
    kind: "lulc_cropping",
    years,
    latestYear,
    ciSeries,
    singleKharifSharePct,
    latestBreakdown: latestBreakdown.slice(0, 8),
    verdict,
  };
}

export interface DecodedDrought {
  kind: "drought";
  timeline: Array<[string, string]>;
  severeModYears: number;
  maxDryspell: number;
  stressFlag: boolean;
  verdict: string;
}

export function decodeDroughtFeature(props: Record<string, unknown>): DecodedDrought {
  const yearSet = new Set<string>();
  for (const k of Object.keys(props)) {
    const m = /_(20\d{2})$/.exec(k);
    if (m) yearSet.add(m[1]);
  }
  const years = Array.from(yearSet).sort();
  const timeline: Array<[string, string]> = [];
  let severeModYears = 0;
  let maxDryspell = 0;

  for (const yr of years) {
    const lbl = props[`drlb_${yr}`];
    const dry = toFinite(props[`drysp_${yr}`]);
    const sevWks = toFinite(props[`w_sev_${yr}`]);
    const seMo = toFinite(props[`se_mo_${yr}`]);
    const mild = toFinite(props[`mild_${yr}`]);
    if (dry !== null) maxDryspell = Math.max(maxDryspell, Math.round(dry));

    let status = "";
    if (lbl !== null && lbl !== undefined && String(lbl).trim()) status = String(lbl).trim();
    else if (sevWks !== null && sevWks > 0) status = `Severe (${Math.round(sevWks)}w)`;
    else if (seMo !== null && seMo > 0) status = "Mod/Severe";
    else if (mild !== null && mild > 0) status = "Mild";
    else if (`drlb_${yr}` in props || `se_mo_${yr}` in props) status = "Normal";

    if (status) {
      timeline.push([yr, status]);
      const low = status.toLowerCase();
      if (low.includes("sev") || low.includes("mod")) severeModYears += 1;
    }
  }

  const stressFlag = severeModYears >= 2 || maxDryspell >= 4;
  const verdict = stressFlag
    ? `Recurring drought stress: ${severeModYears} Mod/Severe year(s)${maxDryspell ? `, max dryspell ${maxDryspell} wks.` : "."}`
    : `Low-to-moderate drought incidence (${severeModYears} Mod/Severe year(s)).`;
  return { kind: "drought", timeline, severeModYears, maxDryspell, stressFlag, verdict };
}

export interface DecodedWaterbody {
  kind: "waterbody";
  wbId: string;
  areaCategory: string;
  seasons: Array<{ year: string; kharif: number; rabi: number; zaid: number }>;
  rejuvenationPriority: boolean;
  verdict: string;
}

export function decodeWaterbodyFeature(props: Record<string, unknown>): DecodedWaterbody {
  const wbId = String(props.ba_id ?? props.unique_id ?? props.id ?? "");
  const areaCategory =
    props.category_sq_m !== null && props.category_sq_m !== undefined && String(props.category_sq_m) !== "NA"
      ? String(props.category_sq_m).trim()
      : "";
  const tags = new Set<string>();
  for (const k of Object.keys(props)) {
    const m = /^(?:k|kr|krz|area)_(\d{2}-\d{2})$/i.exec(k);
    if (m) tags.add(m[1]);
  }
  const seasons = Array.from(tags)
    .sort()
    .map((tag) => ({
      year: `20${tag}`,
      kharif: toFinite(props[`k_${tag}`]) ?? 0,
      rabi: toFinite(props[`kr_${tag}`]) ?? 0,
      zaid: toFinite(props[`krz_${tag}`]) ?? 0,
    }));

  let rejuvenationPriority = false;
  const bits: string[] = [];
  if (areaCategory) bits.push(`Size: ${areaCategory} m²`);
  const nature = String(props.water_body_nature_name ?? "").trim();
  const owner = String(props.water_body_ownership_name ?? "").trim();
  if (nature && nature.toUpperCase() !== "NA") bits.push(`Type: ${nature}`);
  if (owner && owner.toUpperCase() !== "NA") bits.push(`Owner: ${owner}`);

  let statusNote = "Surface waterbody mapped.";
  if (seasons.length > 0) {
    const avgK = seasons.reduce((s, r) => s + r.kharif, 0) / seasons.length;
    const avgKr = seasons.reduce((s, r) => s + r.rabi, 0) / seasons.length;
    const avgKrz = seasons.reduce((s, r) => s + r.zaid, 0) / seasons.length;
    if (avgK === 0 && avgKr === 0 && avgKrz === 0) {
      rejuvenationPriority = true;
      statusNote = "Dry/silted across recent monitoring years — verify encroachment/siltation.";
    } else if (avgKrz > 0.2 * Math.max(avgK, 0.01)) {
      statusNote = `Perennial / near-perennial waterbody (${seasons.length} yrs) — strong year-round community asset.`;
    } else if (avgK > 0 && avgKr < 0.35 * avgK) {
      rejuvenationPriority = true;
      statusNote = "Seasonal monsoon pond drying before Rabi (<35% persistence) — high rejuvenation & desiltation priority.";
    } else {
      statusNote = "Two-season waterbody (Kharif + Rabi) — valuable for protective winter irrigation.";
    }
  }
  bits.push(statusNote);
  return { kind: "waterbody", wbId, areaCategory, seasons, rejuvenationPriority, verdict: bits.join(" · ") };
}

export interface DecodedAquiferSoge {
  kind: "aquifer_soge";
  principal: string;
  lithology: string;
  sogeClass: string;
  sogePct: number | null;
  specificYield: number | null;
  stressFlag: boolean;
  verdict: string;
}

export function decodeAquiferAndSogeFeature(props: Record<string, unknown>): DecodedAquiferSoge {
  const principal = String(props.Principal_ ?? props.Major_Aqui ?? props.Major_Aq_1 ?? "").trim();
  const lithology = String(props.Lithology_ ?? "").trim();
  const specificYield = toFinite(props.total_weighted_yield ?? props.yeild__);
  const sogeClass = String(props.class ?? props.class_name ?? "").trim();
  const sogePct = toFinite(props.sgw_dev_pe);
  const bits: string[] = [];
  if (principal) bits.push(`Aquifer: ${principal}`);
  if (lithology) bits.push(`Lithology: ${lithology}`);
  if (specificYield !== null) bits.push(`Specific yield: ${specificYield.toFixed(2)}%`);
  if (sogeClass) {
    bits.push(`SOGE: ${sogeClass}${sogePct !== null ? ` (${sogePct.toFixed(1)}%)` : ""}`);
  }
  const stressFlag = Boolean(sogeClass && sogeClass.toLowerCase() !== "safe");
  return {
    kind: "aquifer_soge",
    principal,
    lithology,
    sogeClass,
    sogePct,
    specificYield,
    stressFlag,
    verdict: bits.length ? bits.join(" · ") : "Hydrogeological layer matched.",
  };
}

export interface DecodedGenericVector {
  kind: "terrain" | "antyodaya" | "village" | "drainage" | "nrega" | "generic_timeseries";
  verdict: string;
  bars?: Array<{ label: string; value: number; pct: number; color: string }>;
  series?: Array<[string, number]>;
  metricName?: string;
  lowDimensions?: string[];
  streamOrder?: number | null;
}

export type DecodedVectorFeature =
  | DecodedWaterBalance
  | DecodedLulcCropping
  | DecodedDrought
  | DecodedWaterbody
  | DecodedAquiferSoge
  | DecodedGenericVector;

export function decodeVectorFeature(
  layerKey: string,
  props: Record<string, unknown>,
): DecodedVectorFeature | null {
  const lk = (layerKey || "").toLowerCase();
  if (lk === "change_in_well_depth_vector" || lk === "water_balance_fortnightly_vector") {
    return decodeWaterBalanceFeature(props);
  }
  if (lk === "land_use_land_cover_vector" || lk === "cropping_intensity_vector") {
    return decodeLulcAndCroppingFeature(props);
  }
  if (lk === "drought_frequency_vector" || lk === "drought_causality_vector") {
    return decodeDroughtFeature(props);
  }
  if (lk === "surface_water_bodies_vector" || lk === "swb_waterbodies_zoi_vector") {
    return decodeWaterbodyFeature(props);
  }
  if (lk === "aquifer_vector" || lk === "stage_of_groundwater_extraction_vector") {
    return decodeAquiferAndSogeFeature(props);
  }
  if (lk === "terrain_vector") {
    const cluster = String(props.terrainClusters ?? "").trim();
    const area = toFinite(props.area_in_ha) ?? 0;
    const rawParts: readonly [string, number, string][] = [
      ["Plains", toFinite(props.plain_area) ?? 0, "#e9c46a"],
      ["Valleys", toFinite(props.valley_area) ?? 0, "#457b9d"],
      ["Slopy", toFinite(props.slopy_area) ?? 0, "#f4a261"],
      ["Hill Slopes", toFinite(props.hill_slopes_area) ?? 0, "#e76f51"],
      ["Ridges", toFinite(props.ridge_area) ?? 0, "#7b2cbf"],
    ];
    const denom = area > 0 ? area : rawParts.reduce((s, r) => s + r[1], 0);
    const bars = rawParts
      .filter(([, v]) => denom > 0 && v > 0.05)
      .map(([label, value, color]) => ({
        label,
        value: Math.round(value * 10) / 10,
        pct: Math.round((100 * value) / denom * 10) / 10,
        color,
      }));
    return {
      kind: "terrain",
      bars,
      verdict: cluster ? `Terrain archetype: ${cluster}.` : "Terrain cluster breakdown.",
    };
  }
  if (lk === "antyodaya_2020_vector") {
    const vname = String(props.village_name ?? props.vill_name ?? props.gp_name ?? "").trim();
    const clusterColors: Record<string, string> = { high: "#16a34a", medium: "#f59e0b", low: "#dc2626" };
    const bars: Array<{ label: string; value: number; pct: number; color: string }> = [];
    const lowDimensions: string[] = [];
    for (const [k, v] of Object.entries(props)) {
      const kl = k.toLowerCase();
      if (!kl.endsWith("_cat_value")) continue;
      const fv = toFinite(v);
      if (fv === null) continue;
      const prefix = kl.slice(0, -"_cat_value".length);
      const cl = String(props[`${prefix}_cat_cluster`] ?? "").trim();
      const pct = fv >= 0 && fv <= 1 ? fv * 100 : Math.max(0, Math.min(100, fv));
      const nice = prefix.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      if (cl.toLowerCase() === "low") lowDimensions.push(nice);
      bars.push({
        label: cl ? `${nice} (${cl})` : nice,
        value: Math.round(pct * 10) / 10,
        pct: Math.round(pct * 10) / 10,
        color: clusterColors[cl.toLowerCase()] ?? "#0f766e",
      });
    }
    bars.sort((a, b) => a.pct - b.pct);
    const hhd = toFinite(props.total_hhd);
    const shg = toFinite(props.total_shg);
    const bits = [
      vname ? `Village: ${vname}` : "",
      hhd !== null ? `Households: ${Math.round(hhd).toLocaleString()}` : "",
      shg !== null ? `SHGs: ${Math.round(shg).toLocaleString()}` : "",
      lowDimensions.length ? `Priority gaps (Low): ${lowDimensions.slice(0, 4).join(", ")}` : "",
    ].filter(Boolean);
    return {
      kind: "antyodaya",
      bars: bars.slice(0, 10),
      lowDimensions,
      verdict: bits.join(" · ") || "Mission Antyodaya 2020 village record.",
    };
  }
  if (lk === "admin_boundaries_vector") {
    const vname = String(props.vill_name ?? props.village_name ?? props.gp_name ?? "").trim();
    const pop = toFinite(props.TOT_P ?? props.tot_p);
    const hh = toFinite(props.No_HH ?? props.no_hh);
    const adiSeries: Array<[string, number]> = [];
    for (const yr of ["2001", "2011", "2019"]) {
      const av = toFinite(props[`ADI_${yr}`] ?? props[`adi_${yr}`]);
      if (av !== null) adiSeries.push([yr, av]);
    }
    const bits = [
      vname ? `Village: ${vname}` : "",
      pop !== null ? `Pop: ${Math.round(pop).toLocaleString()}` : "",
      hh !== null ? `HH: ${Math.round(hh).toLocaleString()}` : "",
      adiSeries.length ? `ADI: ${adiSeries.map(([y, v]) => `${y}: ${v}`).join(" → ")}` : "",
    ].filter(Boolean);
    return {
      kind: "village",
      series: adiSeries,
      verdict: bits.join(" · ") || "Administrative boundary matched.",
    };
  }
  if (lk === "drainage_lines_vector") {
    const orderV = toFinite(props.ORDER ?? props.order);
    const oi = orderV !== null ? Math.round(orderV) : null;
    const advice =
      oi === null
        ? "Drainage channel segment."
        : oi <= 2
          ? `Strahler Order ${oi} (Headwater) — suited for LBCs & gully plugs.`
          : oi <= 4
            ? `Strahler Order ${oi} (Mid-order nala) — candidate for check dams / stop-dams.`
            : `Strahler Order ${oi} (Major channel) — requires engineered hydraulic design.`;
    return { kind: "drainage", streamOrder: oi, verdict: advice };
  }
  if (lk === "nrega_vector") {
    const wname = String(props.Work_Name ?? props.Asset_Name ?? "NREGA Asset").trim();
    const cat = String(props.WorkCategory ?? props.Work_Type ?? "").trim();
    const exp = toFinite(props.Total_Expenditure ?? props.Estimated_Cost);
    const bits = [
      wname,
      cat ? `Category: ${cat}` : "",
      exp !== null ? `Cost: Rs. ${Math.round(exp).toLocaleString()}` : "",
    ].filter(Boolean);
    return { kind: "nrega", verdict: bits.join(" · ") };
  }

  // Universal future-layer time-series detector
  const grouped = new Map<string, Array<[string, number]>>();
  for (const [k, v] of Object.entries(props)) {
    const fv = toFinite(v);
    if (fv === null) continue;
    const mp = /^(.+?)_((?:19|20)\d{2})$/.exec(k);
    const mb = /^((?:19|20)\d{2})$/.exec(k);
    if (mp) {
      const list = grouped.get(mp[1]) ?? [];
      list.push([mp[2], fv]);
      grouped.set(mp[1], list);
    } else if (mb) {
      const list = grouped.get("value") ?? [];
      list.push([mb[1], fv]);
      grouped.set("value", list);
    }
  }
  let bestMetric = "";
  let bestSeries: Array<[string, number]> = [];
  for (const [metric, pairs] of grouped) {
    if (pairs.length >= 2 && pairs.length > bestSeries.length) {
      bestMetric = metric;
      bestSeries = pairs.sort((a, b) => a[0].localeCompare(b[0]));
    }
  }
  if (bestSeries.length < 2) return null;
  const nice = bestMetric.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const [y0, v0] = bestSeries[0];
  const [y1, v1] = bestSeries[bestSeries.length - 1];
  const d = v1 - v0;
  return {
    kind: "generic_timeseries",
    metricName: nice,
    series: bestSeries,
    verdict: `Auto-detected ${nice} (${y0}–${y1}): ${v0.toFixed(2)} → ${v1.toFixed(2)} (${d >= 0 ? "+" : ""}${d.toFixed(2)}).`,
  };
}

export function synthesizeSiteTakeaways(
  rasterHits: readonly InterpretedRasterPixel[],
  vectorHits: readonly { decoded: DecodedVectorFeature | null }[],
): { stresses: string[]; bullets: string[] } {
  const bullets: string[] = [];
  const stresses: string[] = [];
  const byKey = new Map(rasterHits.map((r) => [r.layerKey, r]));
  const clart = byKey.get("clart_raster");
  const lulc = byKey.get("land_use_land_cover_raster");
  const slope = byKey.get("slope_percentage_raster");
  const stream = byKey.get("stream_order_raster");

  if (clart && CLART_CLASSES[Math.round(clart.rawValue)]) {
    const slopeNote = slope ? ` on ${slope.displayValue}` : "";
    const lulcNote = lulc && LULC_CLASSES[Math.round(lulc.rawValue)] ? ` (${lulc.className})` : "";
    bullets.push(`CLART ${clart.displayValue}${slopeNote}${lulcNote}: ${clart.meaning}`);
  }
  if (stream && clart && [1, 2, 5].includes(clart.rawValue) && stream.rawValue >= 2 && stream.rawValue <= 4) {
    bullets.push(
      `Intersects Order ${stream.rawValue} stream in a CLART conservation zone — strong candidate for a check dam / nala bund.`,
    );
  }
  if (lulc && lulc.rawValue === 8) {
    bullets.push("Single-Kharif rainfed cropland — evaluate farm ponds / check dams to unlock winter Rabi cropping.");
  }

  for (const vh of vectorHits) {
    const dec = vh.decoded;
    if (!dec) continue;
    if (dec.kind === "water_balance" && dec.stressFlag) {
      stresses.push("Groundwater Decline");
      bullets.push(dec.verdict);
    } else if (dec.kind === "drought" && dec.stressFlag) {
      stresses.push("Recurring Drought");
      bullets.push(dec.verdict);
    } else if (dec.kind === "aquifer_soge" && dec.stressFlag) {
      stresses.push(`SOGE: ${dec.sogeClass}`);
    } else if (dec.kind === "waterbody" && dec.rejuvenationPriority) {
      stresses.push("Waterbody Rejuvenation Candidate");
      bullets.push(dec.verdict);
    } else if (dec.kind === "lulc_cropping" && (dec.singleKharifSharePct ?? 0) >= 65) {
      stresses.push("Rainfed Single-Kharif Risk");
    } else if (dec.kind === "antyodaya" && dec.lowDimensions && dec.lowDimensions.length > 0) {
      stresses.push(`Welfare Gap: ${dec.lowDimensions[0]}`);
    }
  }

  if (bullets.length === 0 && (rasterHits.length > 0 || vectorHits.length > 0)) {
    bullets.push(
      `Inspected ${rasterHits.length} raster layer(s) and ${vectorHits.length} vector feature(s) at this site.`,
    );
  }

  return {
    stresses: Array.from(new Set(stresses)),
    bullets: bullets.slice(0, 6),
  };
}
