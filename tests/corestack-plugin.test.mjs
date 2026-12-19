import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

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
  canAttachSavedApiKey,
  buildAuthHeadersForUrl,
  searchCoreStackGazetteer,
  DEFAULT_CORESTACK_SETTINGS,
  CREDENTIAL_API_KEY_NAME,
  CREDENTIAL_APPROVED_ORIGIN_NAME,
} = mod;

describe("geolibre-corestack manifest & Node ESM bundle contract", () => {
  it("exports plugin matching plugin.json without activeByDefault or DOM globals at import", () => {
    assert.equal(plugin.id, manifest.id);
    assert.equal(plugin.name, manifest.name);
    assert.equal(plugin.version, manifest.version);
    assert.equal(mod.default, plugin);
    assert.equal("activeByDefault" in manifest, false);
    assert.equal("activeByDefault" in plugin, false);
    assert.deepEqual(plugin.urlParameterNames, ["cs_code", "cs_query"]);
  });
});

describe("Regression tests for all 5 review edge cases (giswqs #4210)", () => {
  it("1. never silently swaps unlabeled global coordinates like Tromsø (69.6492, 18.9553)", () => {
    const tromso = parseCoordinate("69.6492, 18.9553");
    assert.ok(tromso);
    assert.equal(tromso.lat, 69.6492);
    assert.equal(tromso.lon, 18.9553);
    // Optional non-destructive hint is offered without mutating the coordinate.
    assert.deepEqual(tromso.alternateIndiaSwap, { lat: 18.9553, lon: 69.6492 });
  });

  it("2. parses curly-quote DMS and does not misclassify 120 045 as coordinates", () => {
    const dms = parseCoordinate("51°30’26”N, 0°07’39”W");
    assert.ok(dms);
    assert.ok(Math.abs(dms.lat - 51.507222) < 1e-4);
    assert.ok(Math.abs(dms.lon - -0.1275) < 1e-4);
    assert.equal(parseCoordinate("120 045"), null);
  });

  it("3. strictly isolates saved API keys from untrusted project-supplied apiBaseUrl", async () => {
    const store = new Map([
      [CREDENTIAL_API_KEY_NAME, "cs_secret_test_key"],
    ]);
    const mockApp = {
      credentials: {
        get: (name) => store.get(name) ?? "",
        set: (name, value) => {
          if (value) store.set(name, value);
          else store.delete(name);
          return true;
        },
      },
    };

    // Official CoRE Stack origin receives the saved key.
    assert.equal(canAttachSavedApiKey("https://api-doc.core-stack.org/api/v2/search/"), true);
    assert.deepEqual(
      buildAuthHeadersForUrl(mockApp, "https://api-doc.core-stack.org/api/v2/search/"),
      { "X-API-Key": "cs_secret_test_key" },
    );

    // An untrusted custom host loaded from a project file NEVER receives the saved key!
    assert.equal(canAttachSavedApiKey("https://attacker.example/api/v2/search/"), false);
    assert.deepEqual(
      buildAuthHeadersForUrl(mockApp, "https://attacker.example/api/v2/search/"),
      {},
    );

    let capturedHeaders = null;
    await searchCoreStackGazetteer(
      mockApp,
      { ...DEFAULT_CORESTACK_SETTINGS, apiBaseUrl: "https://attacker.example" },
      "Dumka",
      {
        scope: "india",
        fetchImpl: async (_url, init) => {
          capturedHeaders = init?.headers ?? {};
          return Response.json({ results: [] });
        },
      },
    );
    assert.equal(capturedHeaders["X-API-Key"], undefined);

    // Only after explicit device-local approval for that exact origin is the key attached.
    store.set(CREDENTIAL_APPROVED_ORIGIN_NAME, "https://my-corestack.internal");
    assert.deepEqual(
      buildAuthHeadersForUrl(mockApp, "https://my-corestack.internal/api/v2/search/"),
      { "X-API-Key": "cs_secret_test_key" },
    );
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
            uid: 9007199254740993n, // BigInt!
            secret_field_name: "Rampur",
          },
          geometry: { type: "Point", coordinates: [87.248, 24.268] },
        },
      ],
    };

    // Searching a non-matching term must NOT throw on BigInt.
    assert.deepEqual(searchLoadedLayers(mockApp, "nomatchxyz"), []);
    // Searching a property *name* must NOT match when no value matches.
    assert.deepEqual(searchLoadedLayers(mockApp, "secret_field_name"), []);
    // Searching the actual value matches and computes OLC + DIGIPIN + CS-MWS handle!
    const hits = searchLoadedLayers(mockApp, "Rampur", [87.0, 24.0, 87.5, 24.5]);
    assert.equal(hits.length, 1);
    assert.equal(hits[0].inView, true);
    assert.ok(hits[0].csHandle.startsWith("CS-MWS:9007199254740993@"));
    assert.ok(hits[0].digipin);
  });

  it("5. handles multi-space text without throwing and scores CJK 北京 identically", () => {
    const score = scoreFuzzyText("tower", "house 123  456");
    assert.equal(Number.isFinite(score), true);
    assert.equal(scoreFuzzyText("北京", "北京"), 1);
    assert.ok(scoreFuzzyText("दुमका", "दुमका झारखंड") >= 0.8);
  });
});

describe("CS-* handles, OLC/DIGIPIN resolution, layer enrichment & plugin lifecycle", () => {
  it("resolves CS-MWS handles, Plus Codes, and DIGIPINs offline", () => {
    const handle = resolveLocationCode("CS-MWS:42_7@7JWV439J+26");
    assert.ok(handle);
    assert.equal(handle.kind, "cs-handle");
    assert.equal(handle.entityType, "MWS");
    assert.equal(handle.entityId, "42_7");
    assert.equal(handle.olc, "7JWV439J+26");

    const digi = resolveLocationCode("39J-49LL-8T4");
    assert.ok(digi);
    assert.equal(digi.kind, "digipin");
    assert.equal(digi.digipin, "39J-49LL-8T4");

    const shortOlc = resolveLocationCode("439J+26", [77.21, 28.62]);
    assert.ok(shortOlc);
    assert.equal(shortOlc.kind, "olc-short");

    // Space-separated decimal/integer coordinates resolve as coordinates, never unprefixed numeric DIGIPINs.
    const decSpace = resolveLocationCode("28.6239 77.23");
    assert.equal(decSpace?.kind, "coords");
    assert.equal(decSpace?.lat, 28.6239);
    assert.equal(decSpace?.lon, 77.23);

    const intSpace = resolveLocationCode("28 77");
    assert.equal(intSpace?.kind, "coords");
    assert.equal(intSpace?.lat, 28);
    assert.equal(intSpace?.lon, 77);

    // Explicit DIGIPIN: prefix still resolves numeric DIGIPINs.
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

  it("activates, handles ?cs_code= deep links, persists only non-secret settings, and deactivates cleanly", () => {
    const fitted = [];
    const menus = [];
    const tools = [];
    const mockApp = {
      addGeoJsonLayer: () => "l1",
      addMapControl: () => true,
      removeMapControl: () => {},
      fitBounds: (b) => fitted.push(b),
      getViewBounds: () => [76, 27, 79, 30],
      registerRightPanel: () => () => {},
      openRightPanel: () => true,
      closeRightPanel: () => {},
      registerMenuContribution: (c) => {
        menus.push(c.menu);
        return () => {};
      },
      registerAssistantToolSpec: (s) => {
        tools.push(s.name);
        return () => {};
      },
      registerAssistantGuidance: () => () => {},
    };

    plugin.activate(mockApp);
    assert.deepEqual(menus.sort(), ["addData", "controls"]);
    assert.deepEqual(tools.sort(), [
      "corestack_enrich_layer_codes",
      "corestack_resolve_location_code",
      "corestack_search_india",
    ]);

    plugin.handleUrlParameters(mockApp, new URLSearchParams("cs_code=CS-MWS:42@7JWV439J+26"));
    assert.equal(fitted.length, 1);

    plugin.handleUrlParameters(mockApp, new URLSearchParams("cs_code=CS-MWS%3A42%407JWV439J%2B26"));
    assert.equal(fitted.length, 2);

    const state = plugin.getProjectState();
    assert.equal("apiKey" in state, false);
    assert.equal(state.apiBaseUrl, "https://api-doc.core-stack.org");

    plugin.deactivate(mockApp);
  });
});
