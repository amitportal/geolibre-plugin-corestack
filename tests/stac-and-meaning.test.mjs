import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const bundleUrl = pathToFileURL(join(rootDir, "geolibre-plugin/dist/index.js")).href;
const mod = await import(bundleUrl);

const {
  CoreStackStacClient,
  DEFAULT_CORESTACK_SETTINGS,
  parseJsonLenient,
  sanitizeProjCode,
  deriveWmsFromWcsOrWfs,
  normalizeQmlUrl,
  transliterateIndic,
  scoreIndicFuzzy,
  GUIDED_METHODOLOGY_BUNDLES,
  layerCartographicZRank,
  buildBundlePreflightManifest,
  resolveStacdLineage,
  interpretRasterValue,
  buildPixelTrajectory,
  decodeVectorFeature,
  synthesizeSiteTakeaways,
} = mod;

describe("Offline STAC index, 9-script Indic search & STAC failover client", () => {
  const client = new CoreStackStacClient(() => ({ ...DEFAULT_CORESTACK_SETTINGS }));

  it("embeds 643 Indian blocks across 25 states and 23 Pan-India collections", () => {
    const blocks = client.getAllBlocks();
    const states = client.getStates();
    const panIndia = client.getPanIndiaCollections();
    assert.ok(blocks.length >= 640, `Expected >= 640 blocks, got ${blocks.length}`);
    assert.ok(states.length >= 24, `Expected >= 24 states, got ${states.length}`);
    assert.ok(panIndia.length >= 20, `Expected >= 20 Pan-India collections, got ${panIndia.length}`);

    const amadagur = client.getBlockBySlug("andhra_pradesh/ananthapur/amadagur");
    assert.ok(amadagur);
    assert.equal(amadagur.blockLabel, "Amadagur");
    assert.ok(amadagur.olc.includes("+"));
    assert.ok(amadagur.digipin);
  });

  it("matches Indian place names across 9 Brahmic scripts and protects numeric ordinals", () => {
    assert.ok(transliterateIndic("पिंडवाड़ा").length > 0);
    assert.ok(scoreIndicFuzzy("पिंडवाड़ा", "Pindwara") >= 0.78);
    assert.ok(scoreIndicFuzzy("दुमका", "Dumka") >= 0.8);
    assert.ok(scoreIndicFuzzy("అనంతపురం", "Ananthapur") >= 0.7);
    // Numeric ordinal protection: Ward 1 must NEVER match Ward 2
    assert.equal(scoreIndicFuzzy("Ward 1", "Ward 2"), 0);

    const hits = client.searchIndex("पिंडवाड़ा");
    assert.ok(hits.length > 0);
    assert.equal(hits[0].kind, "block");
    assert.equal(hits[0].block.block, "pindwara");
  });

  it("sanitizes legacy STAC quirks: trailing bytes, duplicate EPSG, GeoServer :8443 WMS, and QML URLs", () => {
    const doc = parseJsonLenient('{"id":"ok","type":"Feature"} trailing garbage');
    assert.equal(doc.id, "ok");

    assert.equal(sanitizeProjCode("EPSG:EPSG:4326"), "EPSG:4326");
    assert.equal(sanitizeProjCode(32643), "EPSG:32643");

    const wms = deriveWmsFromWcsOrWfs(
      "https://geoserver.core-stack.org:8443/geoserver/LULC_level_3/wcs?service=WCS&version=2.0.1&request=GetCoverage&CoverageId=LULC_level_3:LULC_23_24_amadagur",
    );
    assert.deepEqual(wms, {
      wmsUrl: "https://geoserver.core-stack.org:8443/geoserver/LULC_level_3/wms",
      layers: "LULC_level_3:LULC_23_24_amadagur",
    });

    assert.equal(
      normalizeQmlUrl(
        "https://raw.githubusercontent.com/core-stack-org/QGIS-Styles/refs/heads/main/CLART/clart.qml",
      ),
      "https://raw.githubusercontent.com/core-stack-org/QGIS-Styles/main/CLART/clart.qml",
    );
  });

  it("fails over automatically from primary STAC root to S3 mirror when primary fails", async () => {
    const calls = [];
    const fakeFetch = async (url) => {
      calls.push(url);
      if (url.startsWith("https://catalog.stac.core-stack.org")) {
        return new Response("down", { status: 503 });
      }
      return Response.json({
        id: "amadagur",
        links: [
          { rel: "item", href: "./andhra_pradesh_ananthapur_amadagur_clart_raster/item.json" },
          { rel: "item", href: "./andhra_pradesh_ananthapur_amadagur_land_use_land_cover_raster_2023/item.json" },
          { rel: "item", href: "./andhra_pradesh_ananthapur_amadagur_land_use_land_cover_raster_2017/item.json" },
        ],
      });
    };

    const blk = client.getBlockBySlug("andhra_pradesh/ananthapur/amadagur");
    const series = await client.fetchBlockSeries({}, blk, { forceRefresh: true, fetchImpl: fakeFetch });
    assert.ok(calls[0].startsWith("https://catalog.stac.core-stack.org"));
    assert.ok(calls[1].startsWith("https://spatio-temporal-asset-catalog.s3.ap-south-1.amazonaws.com"));

    const lulc = series.find((s) => s.layerKey === "land_use_land_cover_raster");
    assert.ok(lulc);
    assert.deepEqual(lulc.sortedYears, ["2023", "2017"]);
  });
});

describe("Guided NRM Methodology Bundles, Cartographic Z-Order & STACD Pipeline DAG", () => {
  it("exposes all 6 bundles, strict raster-below-vector z-order, preflight manifest, and lineage DAG", () => {
    assert.equal(GUIDED_METHODOLOGY_BUNDLES.length, 6);
    assert.ok(
      layerCartographicZRank("clart_raster", "raster") <
        layerCartographicZRank("change_in_well_depth_vector", "vector"),
    );
    assert.ok(
      layerCartographicZRank("change_in_well_depth_vector", "vector") <
        layerCartographicZRank("drainage_lines_vector", "vector"),
    );
    assert.ok(
      layerCartographicZRank("drainage_lines_vector", "vector") <
        layerCartographicZRank("nrega_vector", "vector"),
    );

    const mockSeries = [
      {
        layerKey: "clart_raster",
        displayName: "CLART",
        theme: "Water",
        layerType: "raster",
        sortedYears: [],
        itemsByYear: {},
        latestItem: { href: "https://example.org/clart.json" },
      },
      {
        layerKey: "drainage_lines_vector",
        displayName: "Drainage Lines",
        theme: "Water",
        layerType: "vector",
        sortedYears: [],
        itemsByYear: {},
        latestItem: { href: "https://example.org/drain.json" },
      },
    ];
    const clartBundle = GUIDED_METHODOLOGY_BUNDLES.find((b) => b.id === "clart_water_structures");
    const preflight = buildBundlePreflightManifest(
      clartBundle,
      mockSeries,
      (s) => s.layerKey === "clart_raster",
      () => false,
    );
    assert.equal(preflight.onMapCount, 1);
    assert.equal(preflight.fetchCount, 1);
    assert.equal(preflight.rows[0].series.layerKey, "clart_raster");

    const lineage = resolveStacdLineage("clart_scoring");
    assert.equal(lineage.found, true);
    assert.ok(lineage.stacLayerKeys.includes("clart_raster"));
    assert.ok(lineage.stacLayerKeys.includes("slope_percentage_raster"));
  });
});

describe("Socio-Ecological Meaning Engine (Rasters, Trajectories, Vectors & Future Layers)", () => {
  it("decodes LULC, CLART, Soil OC, dynamic STAC classification:classes, and multi-year trajectories", () => {
    const lulc8 = interpretRasterValue("land_use_land_cover_raster", 8);
    assert.equal(lulc8.className, "Single Kharif Cropping");
    const clart1 = interpretRasterValue("clart_raster", 1);
    assert.equal(clart1.className, "Good Recharge");
    const oc = interpretRasterValue("soil_health_raster_OC", 0.35);
    assert.ok(oc.className.includes("Low"));

    const custom = interpretRasterValue("future_wetland_raster", 42, {
      stacClasses: [{ value: 42, name: "Restored Wetland", color_hint: "00aabb", description: "Community wetland" }],
    });
    assert.equal(custom.className, "Restored Wetland");
    assert.equal(custom.color, "#00aabb");

    const traj = buildPixelTrajectory({
      "2017": interpretRasterValue("land_use_land_cover_raster", 8),
      "2023": interpretRasterValue("land_use_land_cover_raster", 10),
    });
    assert.equal(traj.changed, true);
    assert.ok(traj.summary.includes("Single Kharif"));
    assert.ok(traj.summary.includes("Double Cropping"));
  });

  it("decodes serialized JSON water balance, drought, cropping, waterbodies, Antyodaya, and unseen future time-series", () => {
    const wb = decodeVectorFeature("change_in_well_depth_vector", {
      uid: "12_101",
      area_in_ha: 510,
      Net2017_22: -6.4,
      "2020_2021": JSON.stringify({ Precipitation: 720, RunOff: 95, ET: 580, DeltaG: -45, WellDepth: -1.8 }),
      "2021_2022": JSON.stringify({ Precipitation: 680, RunOff: 80, ET: 560, DeltaG: -30, WellDepth: -1.4 }),
    });
    assert.equal(wb?.kind, "water_balance");
    assert.equal(wb?.stressFlag, true);
    assert.equal(wb?.annualBudgetRows.length, 2);

    const drought = decodeVectorFeature("drought_frequency_vector", {
      drlb_2018: "Severe",
      drlb_2019: "Moderate",
      drlb_2020: "No Drought",
    });
    assert.equal(drought?.kind, "drought");
    assert.equal(drought?.stressFlag, true);

    const wbPoly = decodeVectorFeature("surface_water_bodies_vector", {
      ba_id: "WB_7",
      "k_22-23": 80,
      "kr_22-23": 10,
      "krz_22-23": 0,
    });
    assert.equal(wbPoly?.kind, "waterbody");
    assert.equal(wbPoly?.rejuvenationPriority, true);

    const future = decodeVectorFeature("brand_new_future_layer_vector", {
      biomass_index_2020: 1.2,
      biomass_index_2021: 1.45,
      biomass_index_2022: 1.75,
    });
    assert.equal(future?.kind, "generic_timeseries");
    assert.equal(future?.series.length, 3);

    const synth = synthesizeSiteTakeaways(
      [
        interpretRasterValue("clart_raster", 1),
        interpretRasterValue("stream_order_raster", 3),
        interpretRasterValue("land_use_land_cover_raster", 8),
      ],
      [{ decoded: wb }, { decoded: drought }],
    );
    assert.ok(synth.stresses.includes("Groundwater Decline"));
    assert.ok(synth.bullets.some((b) => b.includes("check dam")));
  });
});
