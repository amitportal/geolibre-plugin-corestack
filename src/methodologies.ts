/**
 * Guided CoRE Stack NRM Methodology Bundles, Cartographic Z-Order & STACD Pipeline Lineage DAG.
 */

import type { StacLayerSeries } from "./stac-client";

export const CORESTACK_CODE_BASE_URL =
  "https://github.com/core-stack-org/core-stack-backend/tree/main/computing";

export interface MethodologyBundle {
  id: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  rubric: string;
  layerKeys: readonly string[];
  codeUrl: string;
}

export const GUIDED_METHODOLOGY_BUNDLES: readonly MethodologyBundle[] = [
  {
    id: "kyl_diagnostic",
    title: "Know Your Landscape (KYL) Watershed Diagnostic",
    shortTitle: "KYL Diagnostic",
    subtitle: "Baseline hydrological, land-use, cropping, waterbodies & socio-economic overview",
    rubric:
      "Combine micro-watershed water balance (well-depth trend & fortnightly ΔG) with 10 m IndiaSAT seasonal LULC, cropping intensity, mapped surface waterbodies, village boundaries, drainage lines, and Mission Antyodaya indicators.",
    layerKeys: [
      "land_use_land_cover_raster",
      "change_in_well_depth_vector",
      "water_balance_fortnightly_vector",
      "cropping_intensity_vector",
      "surface_water_bodies_vector",
      "admin_boundaries_vector",
      "antyodaya_2020_vector",
      "drainage_lines_vector",
    ],
    codeUrl: `${CORESTACK_CODE_BASE_URL}/mws`,
  },
  {
    id: "clart_water_structures",
    title: "Water Structure & Recharge Planning (CLART)",
    shortTitle: "CLART Structures",
    subtitle: "Check dams, percolation tanks, farm ponds & ridge-to-valley conservation",
    rubric:
      "Overlay 30 m CLART classes (1: Good recharge → 5: High runoff) with Slope %, Natural Depressions, Stream Order, Drainage Lines, Aquifers, SOGE, Waterbody Zone of Influence (ZOI), and existing NREGA works.",
    layerKeys: [
      "clart_raster",
      "slope_percentage_raster",
      "natural_depressions_raster",
      "stream_order_raster",
      "aquifer_vector",
      "stage_of_groundwater_extraction_vector",
      "swb_waterbodies_ZoI_vector",
      "surface_water_bodies_vector",
      "drainage_lines_vector",
      "nrega_vector",
    ],
    codeUrl: `${CORESTACK_CODE_BASE_URL}/clart`,
  },
  {
    id: "drought_cropping_vulnerability",
    title: "Agricultural Drought & Cropping Vulnerability",
    shortTitle: "Drought & Crops",
    subtitle: "Multi-year drought frequency, causality, cropping intensity & degradation",
    rubric:
      "Implements the GoI Manual for Drought Management (CHIRPS + VCI + IndiaSAT): inspect Severe/Moderate/Mild drought years and dryspells alongside Drought Causality, Cropping Intensity, Cropping Area Reduction, and Annual Water Balance.",
    layerKeys: [
      "change_cropping_reduction_raster",
      "change_cropping_intensity_raster",
      "drought_frequency_vector",
      "drought_causality_vector",
      "cropping_intensity_vector",
      "change_in_well_depth_vector",
      "admin_boundaries_vector",
    ],
    codeUrl: `${CORESTACK_CODE_BASE_URL}/drought`,
  },
  {
    id: "tree_health_restoration",
    title: "Tree Health, Forest Fringe & Restoration",
    shortTitle: "Tree Restoration",
    subtitle: "Canopy density/height trajectories, forest fringe loss & plantation suitability",
    rubric:
      "Prioritize ecological restoration by combining WRI Restoration Opportunities and Plantation Site Suitability with 25 m Tree Canopy Cover Density (CCD), Canopy Height (CH), Tree Cover Gain/Loss, Forest Fringe degradation, and Tree-in-Grassland.",
    layerKeys: [
      "wri_restoration_raster",
      "site_suitability_raster",
      "tree_canopy_cover_density_raster",
      "tree_canopy_height_raster",
      "change_tree_cover_gain_raster",
      "change_tree_cover_loss_raster",
      "restoration_vector",
      "forest_fringe_vector",
      "tree_in_grassland_vector",
      "forest_fire_vector",
    ],
    codeUrl: `${CORESTACK_CODE_BASE_URL}/tree_health`,
  },
  {
    id: "soil_agroecology",
    title: "Soil Health & Agro-Ecology Assessment",
    shortTitle: "Soil & Agro-Eco",
    subtitle: "Organic carbon & NPK nutrients with terrain-stratified LULC & agro-ecology",
    rubric:
      "Compare 30 m Soil Health nutrient rasters (OC, N, P, K) and Soil Type against Terrain Classification, LULC on Plains vs Slopes, and Agroecological Service Organizations to guide regenerative farming.",
    layerKeys: [
      "soil_health_raster_OC",
      "soil_health_raster_N",
      "soil_health_raster_P",
      "soil_health_raster_K",
      "terrain_raster",
      "soil_type_vector",
      "lulcXplain_vector",
      "lulcXslope_vector",
      "agroecological_vector",
    ],
    codeUrl: `${CORESTACK_CODE_BASE_URL}/terrain_descriptor`,
  },
  {
    id: "socio_env_shrug",
    title: "Socio-Environmental & SHRUG v2.2 Overlay",
    shortTitle: "Socio-Env & SHRUG",
    subtitle: "Community welfare, facilities proximity, livestock & SHRUG socioeconomic layers",
    rubric:
      "Integrate watershed boundaries with Mission Antyodaya, Facilities Proximity, Livestock Census, and published SHRUG v2.2 STAC layers (PM2.5 Air Pollution, Relative Wealth, VIIRS Nightlights, MODIS VCF Tree Cover, SECC Consumption).",
    layerKeys: [
      "shrug_pm25_vector",
      "shrug_rwi_vector",
      "shrug_viirs_nightlights_vector",
      "shrug_vcf_forest_vector",
      "shrug_secc_consumption_vector",
      "shrug_economic_census_vector",
      "antyodaya_2020_vector",
      "facilities_proximity_vector",
      "livestocks_vector",
      "admin_boundaries_vector",
    ],
    codeUrl: `${CORESTACK_CODE_BASE_URL}/misc`,
  },
];

export const STACD_DATASET_TO_STAC_LAYER_KEY: Readonly<Record<string, string>> = {
  MWS_Boundaries: "change_in_well_depth_vector",
  Admin_Boundary_Asset: "admin_boundaries_vector",
  NREGA_Layer: "nrega_vector",
  LULC_Raster: "land_use_land_cover_raster",
  LULC_Vector: "land_use_land_cover_vector",
  Terrain_Raster: "terrain_raster",
  Terrain_Vector: "terrain_vector",
  Cropping_Intensity_Asset: "cropping_intensity_vector",
  SWB_Layer_Asset: "surface_water_bodies_vector",
  ZOI_Asset: "swb_waterbodies_ZoI_vector",
  CLART_Raster: "clart_raster",
  Water_Balance_Fortnightly: "water_balance_fortnightly_vector",
  Drought_Frequency_Asset: "drought_frequency_vector",
  Aquifer_Vector_Asset: "aquifer_vector",
  SOGE_Vector_Asset: "stage_of_groundwater_extraction_vector",
  Drainage_Lines_Asset: "drainage_lines_vector",
  River_Asset: "river_vector",
  Canal_Asset: "canal_vector",
  Digital_Elevation_Model_Asset: "dem_raster",
  Slope_Percentage_Asset: "slope_percentage_raster",
  MWS_Connectivity_Asset: "mws_connectivity_vector",
  Natural_Depression_Asset: "natural_depressions_raster",
  Restoration_Opportunity_Asset: "wri_restoration_raster",
  Tree_Health_CCD_Raster_Asset: "tree_canopy_cover_density_raster",
  Tree_Health_CH_Raster_Asset: "tree_canopy_height_raster",
  Antyodaya_Asset: "antyodaya_2020_vector",
};

export interface StacdAlgorithmNode {
  id: string;
  name: string;
  inputs: string[];
  outputs: string[];
  description: string;
}

export interface StacdPipelineDag {
  id: string;
  name: string;
  algorithms: StacdAlgorithmNode[];
}

export const STACD_PIPELINE_DAGS: readonly StacdPipelineDag[] = [
  {
    id: "hydrology_clart",
    name: "Hydrology, Water Balance & CLART Pipeline",
    algorithms: [
      {
        id: "dem_hydrology",
        name: "DEM Hydrology & Stream Extraction",
        inputs: ["Digital_Elevation_Model_Asset"],
        outputs: [
          "Slope_Percentage_Asset",
          "Drainage_Lines_Asset",
          "Natural_Depression_Asset",
          "MWS_Connectivity_Asset",
        ],
        description: "GRASS r.stream.extract & r.fill.dir over 30 m bare-earth DEM.",
      },
      {
        id: "indiasat_lulc",
        name: "IndiaSAT 10 m Seasonal LULC",
        inputs: ["Admin_Boundary_Asset"],
        outputs: ["LULC_Raster", "LULC_Vector", "Cropping_Intensity_Asset", "SWB_Layer_Asset"],
        description: "Multi-sensor Sentinel-1/2 + Landsat + Dynamic World seasonal cropping & water classification.",
      },
      {
        id: "clart_scoring",
        name: "CLART Recharge & Runoff Suitability",
        inputs: ["Slope_Percentage_Asset", "Drainage_Lines_Asset", "Aquifer_Vector_Asset", "LULC_Raster"],
        outputs: ["CLART_Raster"],
        description: "Weighted hydrogeological overlay classifying recharge, surface harvesting, and high runoff zones.",
      },
      {
        id: "mws_water_balance",
        name: "Fortnightly & Annual MWS Water Balance",
        inputs: ["LULC_Raster", "Slope_Percentage_Asset", "Aquifer_Vector_Asset", "MWS_Connectivity_Asset"],
        outputs: ["Water_Balance_Fortnightly", "MWS_Boundaries"],
        description: "Computes ΔG = Precipitation (GSMaP) - Runoff (CN) - ET (FLDAS) and net well-depth trend.",
      },
      {
        id: "drought_monitor",
        name: "GoI Drought Frequency & Causality",
        inputs: ["LULC_Raster", "Water_Balance_Fortnightly"],
        outputs: ["Drought_Frequency_Asset"],
        description: "CHIRPS rainfall deficit + VCI + MAI weekly monsoon drought classification.",
      },
    ],
  },
  {
    id: "ecology_welfare",
    name: "Tree Health, Terrain & Welfare Overlay",
    algorithms: [
      {
        id: "terrain_tpi",
        name: "TPI Landform & Terrain Clustering",
        inputs: ["Digital_Elevation_Model_Asset", "Slope_Percentage_Asset"],
        outputs: ["Terrain_Raster", "Terrain_Vector"],
        description: "11-class Topographic Position Index landforms aggregated to MWS terrain archetypes.",
      },
      {
        id: "tree_health_gedi",
        name: "Tree Canopy Density & Height (GEDI + Sentinel)",
        inputs: ["LULC_Raster"],
        outputs: ["Tree_Health_CCD_Raster_Asset", "Tree_Health_CH_Raster_Asset", "Restoration_Opportunity_Asset"],
        description: "25 m canopy cover density, height, and WRI landscape restoration opportunities.",
      },
      {
        id: "welfare_overlay",
        name: "Gram Sabha Welfare & Asset Convergence",
        inputs: ["Admin_Boundary_Asset", "SWB_Layer_Asset"],
        outputs: ["Antyodaya_Asset", "NREGA_Layer", "ZOI_Asset"],
        description: "Combines Mission Antyodaya scorecards, NREGA NRM assets, and Waterbody Zone of Influence.",
      },
    ],
  },
];

export function getMethodologyBundle(bundleId: string): MethodologyBundle | undefined {
  return GUIDED_METHODOLOGY_BUNDLES.find((b) => b.id === bundleId);
}

/**
 * GIS stacking z-rank (lower = drawn underneath, higher = drawn on top):
 *   0: Base rasters
 *   1: Analytical MWS/village polygons
 *   2: Admin outlines & Surface Waterbodies
 *   3: Drainage lines, Rivers, Canals
 *   4: Point / Asset overlays (NREGA, Facilities, CSR)
 */
export function layerCartographicZRank(layerKey: string, layerType = ""): number {
  const lk = (layerKey || "").toLowerCase();
  const lt = (layerType || "").toLowerCase();
  if (lt === "raster" || lk.includes("raster")) return 0;
  if (/(nrega|factory_csr|agroecological|green_credit|facilities)/.test(lk)) return 4;
  if (/(drainage_lines|stream_order_vector|river|canal)/.test(lk)) return 3;
  if (/(admin_boundaries|surface_water_bodies|zoi)/.test(lk)) return 2;
  return 1;
}

export function matchBundleToBlockSeries(
  bundle: MethodologyBundle,
  blockSeries: readonly StacLayerSeries[],
): { matched: StacLayerSeries[]; missing: string[] } {
  const byKey = new Map(blockSeries.map((s) => [s.layerKey, s]));
  const matched: StacLayerSeries[] = [];
  const missing: string[] = [];
  for (const key of bundle.layerKeys) {
    const found = byKey.get(key);
    if (found) matched.push(found);
    else missing.push(key);
  }
  matched.sort(
    (a, b) =>
      layerCartographicZRank(a.layerKey, a.layerType) -
        layerCartographicZRank(b.layerKey, b.layerType) ||
      a.displayName.localeCompare(b.displayName),
  );
  return { matched, missing };
}

export interface BundlePreflightRow {
  series: StacLayerSeries;
  status: "on_map" | "cached" | "fetch";
  zRank: number;
}

export function buildBundlePreflightManifest(
  bundle: MethodologyBundle,
  blockSeries: readonly StacLayerSeries[],
  isOnMap: (series: StacLayerSeries) => boolean,
  isCached: (series: StacLayerSeries) => boolean,
): { rows: BundlePreflightRow[]; missing: string[]; onMapCount: number; cachedCount: number; fetchCount: number } {
  const { matched, missing } = matchBundleToBlockSeries(bundle, blockSeries);
  let onMapCount = 0;
  let cachedCount = 0;
  let fetchCount = 0;
  const rows: BundlePreflightRow[] = matched.map((series) => {
    let status: "on_map" | "cached" | "fetch";
    if (isOnMap(series)) {
      status = "on_map";
      onMapCount += 1;
    } else if (isCached(series)) {
      status = "cached";
      cachedCount += 1;
    } else {
      status = "fetch";
      fetchCount += 1;
    }
    return {
      series,
      status,
      zRank: layerCartographicZRank(series.layerKey, series.layerType),
    };
  });
  return { rows, missing, onMapCount, cachedCount, fetchCount };
}

export interface StacdLineageResult {
  found: boolean;
  query: string;
  upstreamChain: Array<StacdAlgorithmNode & { dagName: string }>;
  downstreamAlgorithms: Array<StacdAlgorithmNode & { dagName: string }>;
  stacLayerKeys: string[];
}

export function resolveStacdLineage(
  targetId: string,
  dags: readonly StacdPipelineDag[] = STACD_PIPELINE_DAGS,
): StacdLineageResult {
  const target = (targetId || "").trim();
  const producers = new Map<string, StacdAlgorithmNode & { dagName: string }>();
  const consumers = new Map<string, Array<StacdAlgorithmNode & { dagName: string }>>();
  const allAlgos = new Map<string, StacdAlgorithmNode & { dagName: string }>();

  for (const dag of dags) {
    for (const algo of dag.algorithms) {
      const enriched = { ...algo, dagName: dag.name };
      allAlgos.set(algo.id, enriched);
      for (const outDs of algo.outputs) producers.set(outDs, enriched);
      for (const inDs of algo.inputs) {
        const list = consumers.get(inDs) ?? [];
        list.push(enriched);
        consumers.set(inDs, list);
      }
    }
  }

  const start = allAlgos.get(target) ?? producers.get(target);
  if (!start) {
    return { found: false, query: target, upstreamChain: [], downstreamAlgorithms: [], stacLayerKeys: [] };
  }

  const upstreamChain: Array<StacdAlgorithmNode & { dagName: string }> = [];
  const visited = new Set<string>();
  const queue = [start];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur.id)) continue;
    visited.add(cur.id);
    upstreamChain.push(cur);
    for (const inp of cur.inputs) {
      const prod = producers.get(inp);
      if (prod && !visited.has(prod.id)) queue.push(prod);
    }
  }

  const downstreamAlgorithms: Array<StacdAlgorithmNode & { dagName: string }> = [];
  const downSeen = new Set<string>([start.id]);
  for (const outDs of start.outputs) {
    for (const cons of consumers.get(outDs) ?? []) {
      if (!downSeen.has(cons.id)) {
        downSeen.add(cons.id);
        downstreamAlgorithms.push(cons);
      }
    }
  }

  const keySet = new Set<string>();
  for (const algo of [...upstreamChain, ...downstreamAlgorithms]) {
    for (const ds of [...algo.inputs, ...algo.outputs]) {
      const lk = STACD_DATASET_TO_STAC_LAYER_KEY[ds];
      if (lk) keySet.add(lk);
    }
  }

  return {
    found: true,
    query: target,
    upstreamChain,
    downstreamAlgorithms,
    stacLayerKeys: Array.from(keySet),
  };
}
