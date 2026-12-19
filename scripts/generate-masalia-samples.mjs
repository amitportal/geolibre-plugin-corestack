/**
 * Generates real, live CoRE Stack Explorer (v0.5.0) watershed planning sample deliverables
 * for Masalia Block, Dumka District, Jharkhand by invoking the built ESM plugin bundle
 * directly against live CoRE Stack STAC & GeoServer (:8443) endpoints.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const samplesDir = join(rootDir, "docs/samples");
const bundleUrl = pathToFileURL(join(rootDir, "geolibre-plugin/dist/index.js")).href;

const mod = await import(bundleUrl);
const {
  CoreStackStacClient,
  DEFAULT_CORESTACK_SETTINGS,
  deriveSlopePercentGridFromDem,
  fetchWcsArcGrid,
  fetchWmsPixelValue,
  interpretRasterValue,
  buildPixelTrajectory,
  decodeVectorFeature,
  synthesizeSiteTakeaways,
  evaluateMwsStressAndOpportunities,
  computeAoiLandscapeBreakdown,
  computeNrmSiteSuitability,
  NRM_SUITABILITY_PRESETS,
  traceDemRaindropPath,
  analyzeMwsInflowOutflow,
  buildWatershedDprHtml,
  buildWatershedDprCsv,
  buildCoreStackHandle,
  utmEpsgForLatLon,
  pointInGeometry,
  extractMwsUid,
} = mod;

await mkdir(samplesDir, { recursive: true });

const client = new CoreStackStacClient(() => ({ ...DEFAULT_CORESTACK_SETTINGS }));
const block = client.getBlockBySlug("jharkhand/dumka/masalia");
if (!block) throw new Error("Masalia block not found in offline STAC index.");

console.log(`1. Fetching live STAC catalog for ${block.blockLabel} (${block.slug})...`);
const series = await client.fetchBlockSeries({}, block);
console.log(`   Found ${series.length} STAC layer series.`);

const byKey = new Map(series.map((s) => [s.layerKey, s]));

async function fetchVector(layerKey) {
  const s = byKey.get(layerKey);
  if (!s) return null;
  const item = await client.fetchStacItem({}, s.latestItem.href);
  if (!item.dataHref) return null;
  const { text } = await client.fetchText({}, item.dataHref);
  return JSON.parse(text);
}

async function fetchGrid(layerKey, bbox, cols, rows) {
  const s = byKey.get(layerKey);
  if (!s) return null;
  const item = await client.fetchStacItem({}, s.latestItem.href);
  if (!item.dataHref) return null;
  return fetchWcsArcGrid({}, item.dataHref, bbox, cols, rows);
}

console.log("2. Fetching live Masalia MWS stress, waterbody & hydrological vectors...");
const [wbAnnual, wbFortnightly, drought, cropping, soge, swb, mwsConn, drainage, rivers, canals] =
  await Promise.all([
    fetchVector("change_in_well_depth_vector").catch(() => null),
    fetchVector("water_balance_fortnightly_vector").catch(() => null),
    fetchVector("drought_frequency_vector").catch(() => null),
    fetchVector("cropping_intensity_vector").catch(() => null),
    fetchVector("stage_of_groundwater_extraction_vector").catch(() => null),
    fetchVector("surface_water_bodies_vector").catch(() => null),
    fetchVector("mws_connectivity_vector").catch(() => null),
    fetchVector("drainage_lines_vector").catch(() => null),
    fetchVector("river_vector").catch(() => null),
    fetchVector("canal_vector").catch(() => null),
  ]);

const mwsMap = {};
if (wbAnnual) mwsMap.change_in_well_depth_vector = wbAnnual;
if (wbFortnightly) mwsMap.water_balance_fortnightly_vector = wbFortnightly;
if (drought) mwsMap.drought_frequency_vector = drought;
if (cropping) mwsMap.cropping_intensity_vector = cropping;
if (soge) mwsMap.stage_of_groundwater_extraction_vector = soge;
if (swb) mwsMap.surface_water_bodies_vector = swb;

const stressRes = evaluateMwsStressAndOpportunities(mwsMap);
console.log("   Stress diagnostic:", JSON.stringify(stressRes.summary.tierCounts), "total:", stressRes.summary.totalMws);

// Site inspection point inside Masalia (near center & drainage corridor)
const sampleLon = 87.225;
const sampleLat = 24.215;
const codes = buildCoreStackHandle("MWS", sampleLat, sampleLon, "12_347489");

const clickedVectorHits = [];
for (const [lk, fc] of Object.entries(mwsMap)) {
  const hit = (fc.features ?? []).find((f) => pointInGeometry(sampleLon, sampleLat, f.geometry));
  if (hit) {
    clickedVectorHits.push({ decoded: decodeVectorFeature(lk, hit.properties ?? {}) });
  }
}

// Live WMS pixel values + multi-year LULC trajectory
const clartSeries = byKey.get("clart_raster");
const lulcSeries = byKey.get("land_use_land_cover_raster");
const slopeSeries = byKey.get("slope_percentage_raster");
const rasterHits = [];
for (const s of [clartSeries, lulcSeries, slopeSeries].filter(Boolean)) {
  const item = await client.fetchStacItem({}, s.latestItem.href);
  if (item.wmsInfo) {
    const v = await fetchWmsPixelValue({}, item.wmsInfo.wmsUrl, item.wmsInfo.layers, sampleLon, sampleLat);
    if (v !== null) {
      rasterHits.push(interpretRasterValue(s.layerKey, v, { stacClasses: item.classificationClasses }));
    }
  }
}

let lulcTrajSummary = "";
if (lulcSeries && lulcSeries.sortedYears.length >= 2) {
  const byYr = {};
  for (const yr of [...lulcSeries.sortedYears].sort()) {
    const item = await client.fetchStacItem({}, lulcSeries.itemsByYear[yr].href);
    if (item.wmsInfo) {
      const v = await fetchWmsPixelValue({}, item.wmsInfo.wmsUrl, item.wmsInfo.layers, sampleLon, sampleLat);
      if (v !== null) byYr[yr] = interpretRasterValue("land_use_land_cover_raster", v);
    }
  }
  const traj = buildPixelTrajectory(byYr);
  if (traj.hasTrajectory) lulcTrajSummary = traj.summary;
}

const takeaways = synthesizeSiteTakeaways(rasterHits, clickedVectorHits);
if (lulcTrajSummary) takeaways.bullets.push(`Multi-year 10 m LULC trajectory: ${lulcTrajSummary}`);

console.log("3. Fetching live Masalia WCS ArcGrid rasters (DEM, CLART, Slope, LULC)...");
const [demGrid, clartGrid, rawSlopeGrid, lulcGrid] = await Promise.all([
  fetchGrid("dem_raster", block.bbox, 110, 110).catch(() => null),
  fetchGrid("clart_raster", block.bbox, 90, 90).catch(() => null),
  fetchGrid("slope_percentage_raster", block.bbox, 90, 90).catch(() => null),
  fetchGrid("land_use_land_cover_raster", block.bbox, 90, 90).catch(() => null),
]);
const slopeGrid = rawSlopeGrid ?? (demGrid ? deriveSlopePercentGridFromDem(demGrid) : null);

const raindrop = demGrid
  ? traceDemRaindropPath(demGrid, sampleLon, sampleLat, {
      drainageFeatures: drainage?.features ?? [],
    })
  : null;
console.log("   Raindrop:", raindrop?.found ? `${raindrop.totalKm} km, drop ${raindrop.dropM} m` : "not found");

// MWS Inflow / Outflow for clicked MWS (or first MWS with upstream/downstream)
const mwsPolys = wbAnnual?.features ?? mwsConn?.features ?? [];
const clickedMwsFeat = mwsPolys.find((f) => pointInGeometry(sampleLon, sampleLat, f.geometry)) ?? mwsPolys[0];
const targetMwsUid = clickedMwsFeat ? extractMwsUid(clickedMwsFeat.properties) : "";
let mwsInOut = null;
if (targetMwsUid) {
  mwsInOut = analyzeMwsInflowOutflow(targetMwsUid, mwsPolys, {
    connectivityFeatures: mwsConn?.features ?? mwsPolys,
    drainageFeatures: drainage?.features ?? [],
    riverFeatures: rivers?.features ?? [],
    canalFeatures: canals?.features ?? [],
  });
  console.log(
    `   MWS ${targetMwsUid} In/Out: ${mwsInOut.totalUpstreamMws} upstream (${mwsInOut.upstreamAreaHa} ha) -> ${mwsInOut.totalDownstreamMws} downstream`,
  );
}

console.log("4. Computing AOI CLART/LULC Hectare Breakdown & 5 NRM Site Suitability Models...");
const aoiBreakdowns = [];
if (clartGrid) aoiBreakdowns.push(computeAoiLandscapeBreakdown(clartGrid, "clart_raster"));
if (lulcGrid) aoiBreakdowns.push(computeAoiLandscapeBreakdown(lulcGrid, "land_use_land_cover_raster"));

const gridsByKey = {
  clart_raster: clartGrid,
  slope_percentage_raster: slopeGrid,
  land_use_land_cover_raster: lulcGrid,
};

const customSpec = {
  id: "custom_clart12_slope04",
  title: "Custom Rule: CLART Recharge (1,2) AND Gentle Slope (0–4%)",
  description: "CLART Good/Moderate Recharge (1,2) on 0–4% gentle slopes",
  rules: [
    { layerKey: "clart_raster", mode: "classes", classes: [1, 2] },
    { layerKey: "slope_percentage_raster", mode: "range", minVal: 0, maxVal: 4 },
  ],
};

const suitabilityRows = [];
for (const spec of [...NRM_SUITABILITY_PRESETS, customSpec]) {
  const inputs = spec.rules.map((r) => ({ grid: gridsByKey[r.layerKey], rule: r })).filter((x) => x.grid);
  if (inputs.length === spec.rules.length) {
    const res = computeNrmSiteSuitability(spec.title, inputs);
    suitabilityRows.push({
      id: spec.id,
      title: spec.title,
      suitableHectares: res.suitableHectares,
      evaluatedHectares: res.evaluatedHectares,
      suitablePct: res.suitablePct,
      zoneCount: res.zoneCount,
    });
  }
}
console.log("   Suitability results:", JSON.stringify(suitabilityRows, null, 2));

// Write all 4 real exported deliverables
const dprHtml = buildWatershedDprHtml({
  block,
  location: {
    lat: sampleLat,
    lon: sampleLon,
    olc: codes.olc,
    digipin: codes.digipin,
    csHandle: codes.csHandle,
    utmEpsg: utmEpsgForLatLon(sampleLat, sampleLon),
  },
  takeaways: takeaways.bullets,
  stressSummary: stressRes.summary,
  stressFeatures: stressRes.featureCollection.features,
  aoiBreakdowns,
  raindrop,
  mwsInOut,
});

const stressCsv = buildWatershedDprCsv(stressRes.featureCollection.features);

const suitCsvLines = [
  "model_id,intervention_model,suitable_ha,evaluated_ha,suitable_pct,candidate_zone_strips",
  ...suitabilityRows.map(
    (r) =>
      `${r.id},"${r.title.replace(/"/g, '""')}",${r.suitableHectares},${r.evaluatedHectares},${r.suitablePct},${r.zoneCount}`,
  ),
];

const aoiCsvLines = ["layer_key,class_value,class_label,hectares,share_pct,nrm_guidance"];
for (const bd of aoiBreakdowns) {
  for (const row of bd.rows) {
    aoiCsvLines.push(
      `${bd.layerKey},${row.rawValue},"${row.label.replace(/"/g, '""')}",${row.hectares},${row.pct},"${row.meaning.replace(/"/g, '""')}"`,
    );
  }
}

await writeFile(join(samplesDir, "masalia_watershed_dpr_report.html"), dprHtml, "utf8");
await writeFile(join(samplesDir, "masalia_mws_stress_and_opportunity_scores.csv"), stressCsv, "utf8");
await writeFile(join(samplesDir, "masalia_nrm_suitability_summary.csv"), `${suitCsvLines.join("\n")}\n`, "utf8");
await writeFile(join(samplesDir, "masalia_aoi_landscape_breakdown.csv"), `${aoiCsvLines.join("\n")}\n`, "utf8");

console.log(
  "DONE_SAMPLES:",
  JSON.stringify({
    block: block.slug,
    seriesCount: series.length,
    swbCount: swb?.features?.length ?? 0,
    drainageCount: drainage?.features?.length ?? 0,
    riverCount: rivers?.features?.length ?? 0,
    canalCount: canals?.features?.length ?? 0,
    stress: stressRes.summary,
    targetMwsUid,
    mwsInOut: mwsInOut
      ? {
          mwsUid: mwsInOut.mwsUid,
          mwsAreaHa: mwsInOut.mwsAreaHa,
          totalUpstreamMws: mwsInOut.totalUpstreamMws,
          upstreamAreaHa: mwsInOut.upstreamAreaHa,
          totalDownstreamMws: mwsInOut.totalDownstreamMws,
          inflowGateCount: mwsInOut.inflowGateCount,
          outflowGateCount: mwsInOut.outflowGateCount,
          internalStreamKm: mwsInOut.internalStreamKm,
          riverKm: mwsInOut.riverKm,
          canalKm: mwsInOut.canalKm,
        }
      : null,
    raindrop: raindrop
      ? {
          overlandKm: raindrop.overlandKm,
          channelKm: raindrop.channelKm,
          totalKm: raindrop.totalKm,
          startElevM: raindrop.startElevM,
          endElevM: raindrop.endElevM,
          dropM: raindrop.dropM,
          meanSlopePct: raindrop.meanSlopePct,
        }
      : null,
    suitabilityRows,
  }, null, 2),
);
