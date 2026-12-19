import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const bundleUrl = pathToFileURL(join(rootDir, "geolibre-plugin/dist/index.js")).href;
const mod = await import(bundleUrl);

const {
  parseArcGrid,
  buildWcsArcGridUrl,
  buildWmsGetFeatureInfoUrl,
  sampleGridAtLonLat,
  orientChannelNetworkDownhill,
  traceDrainageStreamNetwork,
  traceDemRaindropPath,
  simulateDemSurfaceFlowField,
  analyzeMwsInflowOutflow,
  extractFortnightlyWaterBalanceSeries,
  extractWaterbodySeasonalSeries,
  evaluateMwsStressAndOpportunities,
  computeVectorIndicatorStats,
  computeAoiLandscapeBreakdown,
  computeNrmSiteSuitability,
  NRM_SUITABILITY_PRESETS,
  buildGraduatedStyleJson,
  buildFortnightlyFrameStyleJson,
  buildWatershedDprHtml,
  buildWatershedDprCsv,
  CORESTACK_EMBLEM_SVG_MARKUP,
  CORESTACK_ICON_DATA_URI,
} = mod;

function makeTiltedDemGrid(rows = 24, cols = 24) {
  // West (higher ~500m) slopes smoothly eastwards & southwards into a central valley + 1 natural sink
  const values = new Float64Array(rows * cols);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const valleyDip = Math.abs(r - rows / 2) * 3.5;
      values[r * cols + c] = 500 - c * 4.2 + valleyDip;
    }
  }
  // Carve a genuine local depression sink on the southern flank (away from northern raindrop test)
  values[18 * cols + 4] = 430;
  return {
    rows,
    cols,
    bbox: [78.0, 14.0, 78.12, 14.12],
    values,
    nodata: -9999,
  };
}

describe("WCS ArcGrid parser, WMS URL builder & DEM/Stream hydrology engine", () => {
  it("parses ESRI ArcGrid ASCII and constructs clean WCS 2.0.1 & WMS 1.1.1 URLs", () => {
    const ascii = [
      "NCOLS 3",
      "NROWS 2",
      "XLLCORNER 78.0",
      "YLLCORNER 14.0",
      "CELLSIZE 0.01",
      "NODATA_VALUE -9999",
      "500.5 495.0 -9999",
      "490.0 485.0 480.0",
    ].join("\n");
    const grid = parseArcGrid(ascii);
    assert.equal(grid.cols, 3);
    assert.equal(grid.rows, 2);
    assert.equal(sampleGridAtLonLat(grid, 78.005, 14.015), 500.5);
    assert.equal(sampleGridAtLonLat(grid, 78.025, 14.015), null);

    const wcsUrl = buildWcsArcGridUrl(
      "https://geoserver.core-stack.org:8443/geoserver/DEM/wcs?service=WCS&version=2.0.1&request=GetCoverage&CoverageId=DEM:dem_amadagur&format=image/geotiff",
      [78.0, 14.0, 78.1, 14.1],
      64,
      64,
    );
    assert.ok(wcsUrl.includes("format=ArcGrid"));
    assert.ok(wcsUrl.includes("SCALESIZE=i(64),j(64)"));

    const wmsUrl = buildWmsGetFeatureInfoUrl(
      "https://geoserver.core-stack.org:8443/geoserver/CLART/wms",
      "CLART:clart_amadagur",
      78.05,
      14.05,
    );
    assert.ok(wmsUrl.includes("REQUEST=GetFeatureInfo"));
    assert.ok(wmsUrl.includes("INFO_FORMAT=application%2Fjson"));
  });

  it("orients reversed streams downhill using DEM and traces stream & raindrop elevation profiles", () => {
    const dem = makeTiltedDemGrid(24, 24);
    const reversedStreams = [
      {
        type: "Feature",
        properties: { ORDER: 2 },
        // Deliberately reversed uphill (east 78.11 -> west 78.04)
        geometry: {
          type: "LineString",
          coordinates: [
            [78.11, 14.06],
            [78.07, 14.06],
            [78.04, 14.06],
          ],
        },
      },
    ];
    const oriented = orientChannelNetworkDownhill(reversedStreams, {
      demSampleFn: (lon, lat) => sampleGridAtLonLat(dem, lon, lat),
    });
    assert.equal(oriented.flippedSegments, 1);
    assert.equal(oriented.featureCollection.features[0].geometry.coordinates[0][0], 78.04);

    const streamTrace = traceDrainageStreamNetwork(oriented.featureCollection.features, 78.07, 14.06);
    assert.equal(streamTrace.found, true);
    assert.ok(streamTrace.downstreamKm > 0);

    const raindrop = traceDemRaindropPath(dem, 78.02, 14.09, {
      drainageFeatures: oriented.featureCollection.features,
      streamSnapM: 600,
    });
    assert.equal(raindrop.found, true);
    assert.ok(raindrop.totalKm > 0);
    assert.ok(raindrop.dropM > 0);
    assert.ok(raindrop.elevationProfile.length >= 3);
    assert.equal(raindrop.reachedStream, true);

    const field = simulateDemSurfaceFlowField(dem);
    assert.ok(field.corridorCount > 0);
    assert.ok(field.sinkCount >= 1);
  });

  it("computes MWS Inflow/Outflow cascades, Fortnightly Water Balance & Seasonal Waterbodies series", () => {
    const poly = (x0, x1) => ({
      type: "Polygon",
      coordinates: [
        [
          [x0, 14.0],
          [x1, 14.0],
          [x1, 14.04],
          [x0, 14.04],
          [x0, 14.0],
        ],
      ],
    });
    const mwsPolys = [
      { type: "Feature", properties: { uid: "U1", area_in_ha: 300, downstream: "M1" }, geometry: poly(78.0, 78.03) },
      { type: "Feature", properties: { uid: "M1", area_in_ha: 420, upstream: "U1", downstream: "D1" }, geometry: poly(78.03, 78.06) },
      { type: "Feature", properties: { uid: "D1", area_in_ha: 510, upstream: "M1" }, geometry: poly(78.06, 78.09) },
    ];
    const streams = [
      {
        type: "Feature",
        properties: { ORDER: 2 },
        geometry: {
          type: "LineString",
          coordinates: [
            [78.01, 14.02],
            [78.045, 14.02],
            [78.08, 14.02],
          ],
        },
      },
    ];

    const io = analyzeMwsInflowOutflow("M1", mwsPolys, {
      connectivityFeatures: mwsPolys,
      drainageFeatures: streams,
    });
    assert.equal(io.isHeadwaterRidge, false);
    assert.equal(io.totalUpstreamMws, 1);
    assert.equal(io.totalDownstreamMws, 1);
    assert.ok(io.inflowGateCount >= 1);
    assert.ok(io.outflowGateCount >= 1);

    const headwater = analyzeMwsInflowOutflow("U1", mwsPolys, {
      connectivityFeatures: mwsPolys,
      drainageFeatures: streams,
    });
    assert.equal(headwater.isHeadwaterRidge, true);

    const wbSeries = extractFortnightlyWaterBalanceSeries(
      [
        {
          type: "Feature",
          properties: {
            uid: "M1",
            "2023-07-01": JSON.stringify({ Precipitation: 120, RunOff: 32, ET: 50, DeltaG: 38 }),
            "2023-07-15": JSON.stringify({ Precipitation: 45, RunOff: 8, ET: 48, DeltaG: -11 }),
          },
          geometry: poly(78.03, 78.06),
        },
      ],
      "RunOff",
    );
    assert.equal(wbSeries.steps.length, 2);
    assert.equal(wbSeries.steps[0].meanRunoffMm, 32);

    const swbSeries = extractWaterbodySeasonalSeries([
      {
        type: "Feature",
        properties: { ba_id: "P1", "k_22-23": 75, "kr_22-23": 25, "krz_22-23": 0 },
        geometry: poly(78.04, 78.045),
      },
    ]);
    assert.equal(swbSeries.steps.length, 3);
    assert.equal(swbSeries.steps[0].brimmingCount, 1);
    assert.equal(swbSeries.steps[2].dryCount, 1);
  });
});

describe("Watershed Stress Diagnostic, 2D/3D Quantile Styles, AOI Breakdown, Suitability & DPR", () => {
  it("computes multi-layer stress tiers, indicator stats, 3D extrusion style, AOI breakdown, suitability & DPR", () => {
    const sq = {
      type: "Polygon",
      coordinates: [
        [
          [78.0, 14.0],
          [78.05, 14.0],
          [78.05, 14.05],
          [78.0, 14.05],
          [78.0, 14.0],
        ],
      ],
    };

    const diag = evaluateMwsStressAndOpportunities({
      change_in_well_depth_vector: {
        type: "FeatureCollection",
        features: [{ type: "Feature", properties: { uid: "M1", area_in_ha: 500, Net2017_22: -6.2 }, geometry: sq }],
      },
      drought_frequency_vector: {
        type: "FeatureCollection",
        features: [{ type: "Feature", properties: { uid: "M1", drlb_2018: "Severe", drlb_2019: "Moderate" }, geometry: sq }],
      },
      cropping_intensity_vector: {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { uid: "M1", single_kharif_cropped_area_2023: 85, doubly_cropped_area_2023: 15 },
            geometry: sq,
          },
        ],
      },
    });
    assert.equal(diag.summary.tierCounts.Critical, 1);

    const stats = computeVectorIndicatorStats(
      Array.from({ length: 10 }, (_, i) => ({
        type: "Feature",
        properties: { uid: `M${i}`, score: (i + 1) * 10 },
        geometry: sq,
      })),
      "score",
      5,
    );
    assert.ok(stats);
    assert.equal(stats.min, 10);
    assert.equal(stats.max, 100);
    assert.equal(stats.top5[0].value, 100);

    const style3d = JSON.parse(
      buildGraduatedStyleJson(
        "polygon",
        "score",
        stats.quantileBreaks.map((v) => ({ value: v, color: "#0f766e" })),
        { extrude3d: true, extrudeRange: [stats.min, stats.max] },
      ),
    );
    assert.equal(style3d.layers[0].type, "fill-extrusion");
    assert.equal(style3d.layers[0].paint["fill-extrusion-height"][3], 10);
    assert.equal(style3d.layers[0].paint["fill-extrusion-height"][5], 100);

    // Fortnightly 3D sequential (RunOff) ignores -9999 sentinel; diverging (DeltaG) extrudes abs magnitude
    const runoff3d = JSON.parse(
      buildFortnightlyFrameStyleJson(
        "f_001",
        [[-9999, 0.001], [0.001, 10], [10, 30], [30, 60], [60, 120]],
        false,
        true,
      ),
    );
    assert.equal(runoff3d.layers[0].type, "fill-extrusion");
    assert.equal(runoff3d.layers[0].paint["fill-extrusion-height"][3], 0);
    assert.equal(runoff3d.layers[0].paint["fill-extrusion-height"][5], 120);

    const deltag3d = JSON.parse(
      buildFortnightlyFrameStyleJson(
        "f_001",
        [[-999, -15], [-15, -2], [-2, 2], [2, 25], [25, 9999]],
        true,
        true,
      ),
    );
    assert.equal(deltag3d.layers[0].type, "fill-extrusion");
    assert.equal(deltag3d.layers[0].paint["fill-extrusion-height"][2][0], "abs");
    assert.equal(deltag3d.layers[0].paint["fill-extrusion-height"][3], 0);

    // Official QGIS CoRE Stack emblem is embedded with viewBox 0 0 718 716 and zero base64
    assert.ok(CORESTACK_EMBLEM_SVG_MARKUP.includes('viewBox="0 0 718 716"'));
    assert.ok(CORESTACK_ICON_DATA_URI.startsWith("data:image/svg+xml;utf8,"));

    const clartGrid = {
      rows: 4,
      cols: 4,
      bbox: [78.0, 14.0, 78.04, 14.04],
      values: new Float64Array([1, 1, 2, 3, 1, 1, 2, 3, 4, 4, 5, 5, 1, 2, 3, 4]),
      nodata: -9999,
    };
    const slopeGrid = {
      rows: 4,
      cols: 4,
      bbox: [78.0, 14.0, 78.04, 14.04],
      values: new Float64Array([2, 3, 4, 12, 1, 2, 3, 14, 10, 15, 20, 22, 3, 4, 11, 18]),
      nodata: -9999,
    };

    const bd = computeAoiLandscapeBreakdown(clartGrid, "clart_raster");
    assert.equal(bd.categorical, true);
    assert.ok(bd.totalHectares > 0);
    assert.equal(bd.rows[0].label, "Good Recharge");

    const suit = computeNrmSiteSuitability(NRM_SUITABILITY_PRESETS[0].title, [
      { grid: clartGrid, rule: NRM_SUITABILITY_PRESETS[0].rules[0] },
      { grid: slopeGrid, rule: NRM_SUITABILITY_PRESETS[0].rules[1] },
    ]);
    assert.ok(suit.suitableHectares > 0);
    assert.ok(suit.featureCollection.features.length > 0);

    const html = buildWatershedDprHtml({
      block: {
        slug: "andhra_pradesh/ananthapur/amadagur",
        state: "andhra_pradesh",
        district: "ananthapur",
        block: "amadagur",
        stateLabel: "Andhra Pradesh",
        districtLabel: "Ananthapur",
        blockLabel: "Amadagur",
        bbox: [78.0, 14.0, 78.1, 14.1],
        lat: 14.05,
        lon: 78.05,
        itemCount: 44,
        collectionUrl: "https://catalog.stac.core-stack.org/tehsil_wise/andhra_pradesh/ananthapur/amadagur/collection.json",
        olc: "7J6W3322+22",
        digipin: "52P-222-2222",
        csHandle: "CS-TEH:amadagur@7J6W3322+22",
      },
      stressSummary: diag.summary,
      stressFeatures: diag.featureCollection.features,
      aoiBreakdowns: [bd],
    });
    assert.ok(html.includes("<!DOCTYPE html>"));
    assert.ok(html.includes("Amadagur"));
    assert.ok(html.includes("Good Recharge"));

    const csv = buildWatershedDprCsv(diag.featureCollection.features);
    assert.ok(csv.startsWith("uid,priority_tier,"));
    assert.ok(csv.includes("M1,Critical"));
  });
});
