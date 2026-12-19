import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const bundleUrl = pathToFileURL(join(rootDir, "geolibre-plugin/dist/index.js")).href;
const manifest = JSON.parse(
  await readFile(join(rootDir, "geolibre-plugin/plugin.json"), "utf8"),
);

// Plain Node.js ESM import check (mirrors opengeos/geolibre-plugins validate_plugins.mjs).
const mod = await import(bundleUrl);
const {
  plugin,
  resolveLocationCode,
  parseCoordinate,
  scoreFuzzyText,
  searchLoadedLayers,
  enrichFeatureCollectionWithLocationCodes,
  searchCoreStackGazetteer,
  DEFAULT_CORESTACK_SETTINGS,
  utmEpsgForLatLon,
} = mod;

describe("geolibre-corestack manifest & Node ESM bundle contract", () => {
  it("exports plugin matching plugin.json without activeByDefault or DOM globals at import", () => {
    assert.equal(plugin.id, manifest.id);
    assert.equal(plugin.name, manifest.name);
    assert.equal(plugin.version, manifest.version);
    assert.equal(mod.default, plugin);
    assert.equal("activeByDefault" in manifest, false);
    assert.equal("activeByDefault" in plugin, false);
    assert.deepEqual(plugin.engines, ["maplibre", "mapbox", "cesium", "arcgis"]);
    assert.deepEqual(plugin.urlParameterNames, ["cs_code", "cs_query", "cs_block", "cs_bundle"]);
  });
});

describe("Spatial code & coordinate edge-case regressions", () => {
  it("1. never silently swaps unlabeled global coordinates like Tromsø (69.6492, 18.9553)", () => {
    const tromso = parseCoordinate("69.6492, 18.9553");
    assert.ok(tromso);
    assert.equal(tromso.lat, 69.6492);
    assert.equal(tromso.lon, 18.9553);
    assert.deepEqual(tromso.alternateIndiaSwap, { lat: 18.9553, lon: 69.6492 });
  });

  it("2. parses curly-quote DMS and does not misclassify 120 045 as coordinates", () => {
    const dms = parseCoordinate("51°30’26”N, 0°07’39”W");
    assert.ok(dms);
    assert.ok(Math.abs(dms.lat - 51.507222) < 1e-4);
    assert.ok(Math.abs(dms.lon - -0.1275) < 1e-4);
    assert.equal(parseCoordinate("120 045"), null);
  });

  it("3. makes zero-API-key gazetteer requests without ever attaching X-API-Key headers", async () => {
    let capturedHeaders = null;
    const res = await searchCoreStackGazetteer(
      {},
      { ...DEFAULT_CORESTACK_SETTINGS, apiBaseUrl: "https://api-doc.core-stack.org" },
      "Dumka",
      {
        scope: "india",
        fetchImpl: async (_url, init) => {
          capturedHeaders = init?.headers ?? {};
          return Response.json({
            results: [{ name: "Dumka", entity_type: "district", lat: 24.268, lon: 87.248 }],
          });
        },
      },
    );
    assert.equal(capturedHeaders["X-API-Key"], undefined);
    assert.equal(res.hits.length, 1);
    assert.equal(res.hits[0].displayName, "Dumka");
  });

  it("4. safely searches loaded layers containing BigInt values and never matches property names", () => {
    const mockApp = {
      listLayers: () => [
        { id: "mws", name: "MWS Boundaries", type: "geojson", visible: true, opacity: 1 },
      ],
      getLayerFeatures: () => [
        {
          type: "Feature",
          id: "f1",
          properties: {
            uid: 9007199254740993n,
            secret_field_name: "Rampur",
          },
          geometry: { type: "Point", coordinates: [87.248, 24.268] },
        },
      ],
    };

    assert.deepEqual(searchLoadedLayers(mockApp, "nomatchxyz"), []);
    assert.deepEqual(searchLoadedLayers(mockApp, "secret_field_name"), []);
    const hits = searchLoadedLayers(mockApp, "Rampur", [87.0, 24.0, 87.5, 24.5]);
    assert.equal(hits.length, 1);
    assert.equal(hits[0].inView, true);
    assert.ok(hits[0].csHandle.startsWith("CS-MWS:9007199254740993@"));
    assert.ok(hits[0].digipin);
  });

  it("5. handles multi-space text without throwing and scores CJK/Indic cleanly", () => {
    const score = scoreFuzzyText("tower", "house 123  456");
    assert.equal(Number.isFinite(score), true);
    assert.equal(scoreFuzzyText("北京", "北京"), 1);
    assert.ok(scoreFuzzyText("दुमका", "दुमका झारखंड") >= 0.8);
  });
});

describe("CS-* handles, OLC/DIGIPIN resolution, UTM EPSG, layer enrichment & plugin lifecycle", () => {
  it("resolves CS-MWS handles, Plus Codes, DIGIPINs, and computes UTM EPSG", () => {
    const handle = resolveLocationCode("CS-MWS:42_7@7JWV439J+26");
    assert.ok(handle);
    assert.equal(handle.kind, "cs-handle");
    assert.equal(handle.entityType, "MWS");
    assert.equal(handle.entityId, "42_7");
    assert.equal(handle.olc, "7JWV439J+26");
    assert.equal(utmEpsgForLatLon(28.62, 77.21), 32643);
    assert.equal(utmEpsgForLatLon(14.0, 78.1), 32644);

    const digi = resolveLocationCode("39J-49LL-8T4");
    assert.ok(digi);
    assert.equal(digi.kind, "digipin");
    assert.equal(digi.digipin, "39J-49LL-8T4");

    const shortOlc = resolveLocationCode("439J+26", [77.21, 28.62]);
    assert.ok(shortOlc);
    assert.equal(shortOlc.kind, "olc-short");

    const decSpace = resolveLocationCode("28.6239 77.23");
    assert.equal(decSpace?.kind, "coords");
    assert.equal(decSpace?.lat, 28.6239);
    assert.equal(decSpace?.lon, 77.23);

    const explicitDigi = resolveLocationCode("DIGIPIN: 28 77");
    assert.equal(explicitDigi?.kind, "digipin");
    assert.equal(explicitDigi?.code, "287-7");
  });

  it("enriches GeoJSON features with olc, digipin, and cs_handle columns", () => {
    const { fc, enrichedCount } = enrichFeatureCollectionWithLocationCodes("MWS Layer", [
      {
        type: "Feature",
        id: "101",
        properties: { uid: "12_345", name: "Watershed A" },
        geometry: { type: "Point", coordinates: [77.213033, 28.622788] },
      },
    ]);
    assert.equal(enrichedCount, 1);
    assert.equal(fc.features[0].properties.digipin, "39J-49LL-8T4");
    assert.ok(String(fc.features[0].properties.cs_handle).startsWith("CS-MWS:12_345@"));
  });

  it("activates, registers right panel, floating studio, toolbar menu & 8 AI tools with callback, handles deep links, and deactivates cleanly", async () => {
    const fitted = [];
    const toolbarMenus = [];
    const registeredTools = new Map();
    const rightPanels = [];
    const floatingPanels = [];
    let guidance = "";

    const mockApp = {
      addGeoJsonLayer: () => "l1",
      listLayers: () => [
        { id: "l1", name: "MWS Boundaries", type: "geojson", visible: true, opacity: 1 },
      ],
      getLayerFeatures: () => [
        {
          type: "Feature",
          id: "m1",
          properties: { uid: "12_99", area_in_ha: 420 },
          geometry: { type: "Point", coordinates: [78.08, 14.0] },
        },
      ],
      addMapControl: () => true,
      removeMapControl: () => {},
      fitBounds: (b) => fitted.push(b),
      getViewBounds: () => [77.9, 13.8, 78.3, 14.2],
      registerRightPanel: (p) => {
        rightPanels.push(p.id);
        return () => {};
      },
      openRightPanel: () => true,
      registerFloatingPanel: (p) => {
        floatingPanels.push(p.id);
        return () => {};
      },
      openFloatingPanel: () => true,
      registerToolbarMenu: (m) => {
        toolbarMenus.push(m.id);
        return () => {};
      },
      registerAssistantToolSpec: (s) => {
        registeredTools.set(s.name, s);
        return () => {};
      },
      registerAssistantGuidance: (txt) => {
        guidance = txt;
        return () => {};
      },
    };

    plugin.activate(mockApp);
    assert.deepEqual(rightPanels, ["geolibre-corestack-panel"]);
    assert.deepEqual(floatingPanels, ["geolibre-corestack-studio"]);
    assert.deepEqual(toolbarMenus, ["geolibre-corestack-menu"]);
    assert.ok(guidance.includes("643"));

    const expectedTools = [
      "corestack_enrich_layer_codes",
      "corestack_inspect_point",
      "corestack_list_block_layers",
      "corestack_load_stac_layers",
      "corestack_resolve_location_code",
      "corestack_search_india",
      "corestack_trace_water_flow",
      "corestack_watershed_diagnostic",
    ];
    assert.deepEqual(Array.from(registeredTools.keys()).sort(), expectedTools);

    for (const [name, spec] of registeredTools) {
      assert.equal(typeof spec.callback, "function", `Tool ${name} must define callback()`);
      assert.ok(
        `plugin_18_geolibre-corestack_${name}`.length <= 64,
        `Model-facing name for ${name} exceeds 64 chars`,
      );
    }

    // Execute live AI tool callbacks offline
    const resolvedTool = await registeredTools
      .get("corestack_resolve_location_code")
      .callback({ code: "CS-MWS:42@7JWV439J+26", focusMap: false });
    assert.equal(resolvedTool.found, true);
    assert.equal(resolvedTool.olc, "7JWV439J+26");

    const searchTool = await registeredTools
      .get("corestack_search_india")
      .callback({ query: "पिंडवाड़ा" });
    assert.ok(searchTool.blocksAndLayers.some((h) => String(h.title).toLowerCase().includes("pindwara")));

    const enrichTool = registeredTools
      .get("corestack_enrich_layer_codes")
      .callback({ layerId: "l1" });
    assert.equal(enrichTool.enrichedCount, 1);

    // Deep link handling (both unencoded '+' and percent-encoded '%2B')
    await plugin.handleUrlParameters(mockApp, new URLSearchParams("cs_code=CS-MWS:42@7JWV439J+26"));
    assert.equal(fitted.length, 1);
    await plugin.handleUrlParameters(
      mockApp,
      new URLSearchParams("cs_code=CS-MWS%3A42%407JWV439J%2B26"),
    );
    assert.equal(fitted.length, 2);

    const state = plugin.getProjectState();
    assert.equal("apiKey" in state, false);
    assert.equal(state.stacRootUrl, "https://catalog.stac.core-stack.org/catalog.json");

    plugin.deactivate(mockApp);
  });
});
