/**
 * CoRE Stack Explorer (`geolibre-corestack` v0.5.0) — GeoLibre Plugin Entry Point.
 *
 * Registers:
 *   - Branded 4-Tab Docked Right Workbench (`registerRightPanel` + control fallback)
 *   - Draggable Floating Water-Flow & Chart Studio (`registerFloatingPanel`)
 *   - Top Banner Toolbar Menu (`registerToolbarMenu`)
 *   - 8 GeoLibre AI Assistant Tools (`registerAssistantToolSpec` using `callback`) + Guidance
 *   - Shareable Deep Links (`?plugin=geolibre-corestack&cs_block=...&cs_bundle=...&cs_code=...&cs_query=...`)
 */

import "./style.css";

import { CORESTACK_ICON_DATA_URI } from "./brand";
import {
  resolveLocationCode,
  searchLoadedLayers,
} from "./codes-and-fuzzy";
import { renderCoreStackFloatingStudio } from "./floating-studio";
import { CoreStackMapController } from "./flow-animator";
import type {
  GeoLibreAppAPI,
  GeoLibreControl,
  GeoLibreMapControlPosition,
  GeoLibrePlugin,
} from "./host-api";
import { CoreStackWorkbenchState } from "./inspector";
import { CoreStackLayerLoader } from "./layer-loader";
import { GUIDED_METHODOLOGY_BUNDLES } from "./methodologies";
import { mountCoreStackWorkbench, type CoreStackWorkbenchPanelHandle } from "./panel";
import {
  CoreStackStacClient,
  DEFAULT_CORESTACK_SETTINGS,
  normalizeCoreStackSettings,
  searchCoreStackGazetteer,
  type CoreStackSearchScope,
  type CoreStackSettings,
} from "./stac-client";

export const CORESTACK_PLUGIN_ID = "geolibre-corestack";
export const CORESTACK_PLUGIN_NAME = "CoRE Stack Explorer";
export const CORESTACK_PLUGIN_VERSION = "0.5.0";
export const CORESTACK_PANEL_ID = "geolibre-corestack-panel";
export const CORESTACK_STUDIO_ID = "geolibre-corestack-studio";
export const CORESTACK_MENU_ID = "geolibre-corestack-menu";

interface PluginRuntime {
  app: GeoLibreAppAPI;
  client: CoreStackStacClient;
  loader: CoreStackLayerLoader;
  mapController: CoreStackMapController;
  state: CoreStackWorkbenchState;
  panelHandle: CoreStackWorkbenchPanelHandle | null;
  fallbackControl: GeoLibreControl | null;
  disposers: Array<() => void>;
}

let settings: CoreStackSettings = { ...DEFAULT_CORESTACK_SETTINGS };
let controlPosition: GeoLibreMapControlPosition = "top-right";
let runtime: PluginRuntime | null = null;

function getSettings(): CoreStackSettings {
  return settings;
}

function updateSettings(patch: Partial<CoreStackSettings>): void {
  settings = normalizeCoreStackSettings({ ...settings, ...patch });
  runtime?.state.notify();
}

function asObj(input: unknown): Record<string, unknown> {
  return input && typeof input === "object" && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
}

function registerAssistantTools(rt: PluginRuntime): void {
  const { app, client, loader, state } = rt;
  if (!app.registerAssistantToolSpec) return;

  const tools = [
    // 1. corestack_resolve_location_code (31 chars)
    {
      name: "corestack_resolve_location_code",
      description:
        "Resolve a Plus Code (OLC), India Post DIGIPIN, CoRE Stack handle (CS-MWS/CS-VIL/CS-PT), or lat/lon coordinate into WGS84 coordinates, bbox, UTM EPSG, and enclosing STAC block; optionally focuses the map.",
      inputSchema: {
        type: "object",
        properties: {
          code: { type: "string", description: "Plus Code, DIGIPIN, CS-* handle, or lat,lon" },
          focusMap: { type: "boolean", description: "Pan/zoom and highlight the resolved location" },
        },
        required: ["code"],
      },
      callback: async (raw: unknown) => {
        const inp = asObj(raw);
        const code = String(inp.code ?? "").trim();
        if (!code) return { found: false, error: "Provide a non-empty location code." };
        const vb = app.getViewBounds?.() ?? null;
        const ref: [number, number] | null = vb ? [(vb[0] + vb[2]) / 2, (vb[1] + vb[3]) / 2] : null;
        const resolved =
          inp.focusMap === false
            ? resolveLocationCode(code, ref)
            : await state.focusLocationCode(code);
        if (!resolved) {
          return { found: false, error: `Could not resolve "${code}".` };
        }
        const blocks = client.findEnclosingBlocks(resolved.lat, resolved.lon, 2);
        return {
          found: true,
          kind: resolved.kind,
          label: resolved.label,
          lat: resolved.lat,
          lon: resolved.lon,
          bbox: resolved.bbox,
          olc: resolved.olc,
          digipin: resolved.digipin,
          csHandle: resolved.csHandle,
          enclosingBlocks: blocks.map((b) => ({
            slug: b.slug,
            label: `${b.blockLabel}, ${b.districtLabel}, ${b.stateLabel}`,
            itemCount: b.itemCount,
          })),
        };
      },
    },
    // 2. corestack_search_india (22 chars)
    {
      name: "corestack_search_india",
      description:
        "9-script Indic-phonetic fuzzy search across all 643 published CoRE Stack STAC blocks, 78 socio-ecological layer types, loaded map layers, and optional pan-India gazetteer.",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Block, district, state, village, or layer name in English or 9 Indian scripts" },
          scope: { type: "string", enum: ["auto", "view", "nearby", "india"] },
          includeRemote: { type: "boolean", description: "Also query optional /api/v2/search/ gazetteer" },
          limit: { type: "number" },
        },
        required: ["query"],
      },
      callback: async (raw: unknown) => {
        const inp = asObj(raw);
        const query = String(inp.query ?? "").trim();
        const limit = Math.max(1, Math.min(20, Number(inp.limit) || 8));
        const vb = app.getViewBounds?.() ?? null;
        const stacHits = client.searchIndex(query, vb, limit);
        const localHits = searchLoadedLayers(app, query, vb, 5);
        let remoteHits: unknown[] = [];
        if (inp.includeRemote) {
          const scope = (
            inp.scope === "view" || inp.scope === "nearby" || inp.scope === "india"
              ? inp.scope
              : settings.defaultScope
          ) as CoreStackSearchScope;
          const res = await searchCoreStackGazetteer(app, settings, query, {
            scope,
            viewBounds: vb,
            limit,
          });
          remoteHits = res.hits;
        }
        return {
          query,
          blocksAndLayers: stacHits.map((h) => ({
            kind: h.kind,
            title: h.title,
            subtitle: h.subtitle,
            inView: h.inView,
            slug: h.block?.slug ?? null,
            layerKey: h.layerKey ?? null,
          })),
          loadedLayerMatches: localHits.map((h) => ({
            title: h.value,
            field: h.field,
            layerName: h.layerName,
            olc: h.olc,
            csHandle: h.csHandle,
          })),
          remoteGazetteerHits: remoteHits,
        };
      },
    },
    // 3. corestack_list_block_layers (27 chars)
    {
      name: "corestack_list_block_layers",
      description:
        "Select a CoRE Stack block (by slug, block name, or current map view) and list all published STAC raster/vector layer series, available years, and matching NRM methodology bundles.",
      inputSchema: {
        type: "object",
        properties: {
          block: { type: "string", description: "Block slug (state/district/block) or block name; omit to auto-detect from map view" },
          zoom: { type: "boolean" },
        },
      },
      callback: async (raw: unknown) => {
        const inp = asObj(raw);
        const q = String(inp.block ?? "").trim();
        let blk = q ? client.getBlockBySlug(q) ?? client.searchIndex(q, null, 1).find((h) => h.block)?.block ?? null : null;
        if (!blk) {
          blk = state.activeBlock ?? client.findBlockForViewport(app.getViewBounds?.() ?? null);
        }
        if (!blk) {
          return { found: false, error: "Could not resolve a CoRE Stack block from input or current map view." };
        }
        const series = await state.selectBlock(blk, { zoom: inp.zoom !== false });
        return {
          found: true,
          block: {
            slug: blk.slug,
            label: `${blk.blockLabel}, ${blk.districtLabel}, ${blk.stateLabel}`,
            bbox: blk.bbox,
            olc: blk.olc,
            digipin: blk.digipin,
            csHandle: blk.csHandle,
          },
          seriesCount: series.length,
          layers: series.map((s) => ({
            layerKey: s.layerKey,
            displayName: s.displayName,
            theme: s.theme,
            layerType: s.layerType,
            years: s.sortedYears,
          })),
          availableBundles: GUIDED_METHODOLOGY_BUNDLES.map((b) => ({ id: b.id, title: b.title })),
        };
      },
    },
    // 4. corestack_load_stac_layers (26 chars)
    {
      name: "corestack_load_stac_layers",
      description:
        "Load a Guided NRM Methodology Bundle (kyl_diagnostic, clart_water_structures, drought_cropping_vulnerability, tree_health_restoration, soil_agroecology, socio_env_shrug) OR specific STAC layer keys for a block.",
      inputSchema: {
        type: "object",
        properties: {
          block: { type: "string", description: "Optional block slug or name (defaults to active block)" },
          bundleId: { type: "string", description: "Optional methodology bundle ID" },
          layerKeys: { type: "array", items: { type: "string" }, description: "Specific STAC layer keys to load" },
          year: { type: "string", description: "Optional year for multi-year series (e.g. 2023)" },
        },
      },
      callback: async (raw: unknown) => {
        const inp = asObj(raw);
        const q = String(inp.block ?? "").trim();
        if (q) {
          const blk = client.getBlockBySlug(q) ?? client.searchIndex(q, null, 1).find((h) => h.block)?.block ?? null;
          if (blk) await state.selectBlock(blk, { zoom: true });
        }
        if (typeof inp.bundleId === "string" && inp.bundleId.trim()) {
          const res = await state.loadBundleById(inp.bundleId.trim());
          return {
            bundle: res.bundle.title,
            loaded: res.loaded.map((r) => ({ layerId: r.layerId, layerName: r.layerName, layerKey: r.layerKey, reused: r.reused })),
            missing: res.missing,
            failed: res.failed,
          };
        }
        const keys = Array.isArray(inp.layerKeys) ? inp.layerKeys.map(String) : [];
        if (keys.length === 0) {
          return { loaded: [], error: "Provide either bundleId or layerKeys." };
        }
        if (state.activeBlock && state.blockSeries.length === 0) {
          await state.selectBlock(state.activeBlock, { zoom: false });
        }
        const loaded: Array<{ layerId: string; layerName: string; layerKey: string }> = [];
        const failed: Array<{ key: string; error: string }> = [];
        const yr = typeof inp.year === "string" ? inp.year.trim() : "";
        for (const lk of keys) {
          const series = state.blockSeries.find((s) => s.layerKey === lk);
          if (!series) {
            failed.push({ key: lk, error: "Not published for active block" });
            continue;
          }
          const ref = (yr && series.itemsByYear[yr]) || series.latestItem;
          try {
            const rec = await loader.loadStacRef(app, ref, state.activeBlock, { zoomTo: true });
            loaded.push({ layerId: rec.layerId, layerName: rec.layerName, layerKey: rec.layerKey });
          } catch (err) {
            failed.push({ key: lk, error: err instanceof Error ? err.message : String(err) });
          }
        }
        return { loaded, failed };
      },
    },
    // 5. corestack_inspect_point (23 chars)
    {
      name: "corestack_inspect_point",
      description:
        "Inspect a site (by lat/lon or location code) across loaded CoRE Stack vectors & rasters: returns OLC, DIGIPIN, CS-* handle, decoded NRM verdicts, WMS pixel values, 2017–2024 LULC trajectory, and takeaways.",
      inputSchema: {
        type: "object",
        properties: {
          lat: { type: "number" },
          lon: { type: "number" },
          code: { type: "string", description: "Optional Plus Code / DIGIPIN / CS-* instead of lat/lon" },
        },
      },
      callback: async (raw: unknown) => {
        const inp = asObj(raw);
        let lat = Number(inp.lat);
        let lon = Number(inp.lon);
        if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && typeof inp.code === "string") {
          const r = resolveLocationCode(inp.code);
          if (r) {
            lat = r.lat;
            lon = r.lon;
          }
        }
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
          return { error: "Provide valid lat & lon or a resolvable location code." };
        }
        const rep = await state.inspectPoint(lon, lat);
        return {
          lat: rep.lat,
          lon: rep.lon,
          olc: rep.olc,
          digipin: rep.digipin,
          csHandle: rep.csHandle,
          utmEpsg: rep.utmEpsg,
          stresses: rep.takeaways.stresses,
          takeaways: rep.takeaways.bullets,
          rasterPixels: rep.rasterHits.map((r) => ({
            layerKey: r.layerKey,
            displayValue: r.displayValue,
            meaning: r.meaning,
          })),
          lulcTrajectory: rep.lulcTrajectory?.summary ?? null,
          vectorVerdicts: rep.vectorHits.map((v) => ({
            layerName: v.layerName,
            mwsUid: v.mwsUid || null,
            verdict: v.decoded?.verdict ?? null,
          })),
        };
      },
    },
    // 6. corestack_trace_water_flow (26 chars)
    {
      name: "corestack_trace_water_flow",
      description:
        "Run CoRE Stack hydrological water-flow analysis: 'raindrop' (DEM D8 + stream trace + elevation profile), 'mws_inout' (upstream inflow / downstream outflow cascade), 'channels' (60 FPS animated streams/rivers/canals), or 'regional_dem' (D8 corridors & ponding sinks).",
      inputSchema: {
        type: "object",
        properties: {
          mode: { type: "string", enum: ["raindrop", "mws_inout", "channels", "regional_dem"] },
          lat: { type: "number" },
          lon: { type: "number" },
          mwsUid: { type: "string" },
        },
        required: ["mode"],
      },
      callback: async (raw: unknown) => {
        const inp = asObj(raw);
        const mode = String(inp.mode ?? "channels");
        if (mode === "raindrop") {
          const lat = Number(inp.lat);
          const lon = Number(inp.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
            return { error: "raindrop mode requires finite lat and lon." };
          }
          const res = await state.runRaindropTrace(lon, lat);
          return {
            found: res.found,
            overlandKm: res.overlandKm,
            channelKm: res.channelKm,
            totalKm: res.totalKm,
            startElevM: res.startElevM,
            endElevM: res.endElevM,
            dropM: res.dropM,
            meanSlopePct: res.meanSlopePct,
            reachedStream: res.reachedStream,
          };
        }
        if (mode === "mws_inout") {
          const uid = String(inp.mwsUid ?? "").trim();
          const res = uid
            ? await state.runMwsInflowOutflow(uid)
            : await state.runMwsInflowOutflowAtPoint(Number(inp.lon), Number(inp.lat));
          return {
            mwsUid: res.mwsUid,
            mwsAreaHa: res.mwsAreaHa,
            isHeadwaterRidge: res.isHeadwaterRidge,
            totalUpstreamMws: res.totalUpstreamMws,
            upstreamAreaHa: res.upstreamAreaHa,
            totalDownstreamMws: res.totalDownstreamMws,
            inflowGateCount: res.inflowGateCount,
            outflowGateCount: res.outflowGateCount,
            internalStreamKm: res.internalStreamKm,
          };
        }
        if (mode === "regional_dem") {
          const res = await state.runRegionalDemFlow();
          return {
            corridorCount: res.corridorCount,
            sinkCount: res.sinkCount,
            maxAccumulationCells: res.maxAccumulationCells,
          };
        }
        return state.loadAndOrientBlockChannels();
      },
    },
    // 7. corestack_watershed_diagnostic (30 chars)
    {
      name: "corestack_watershed_diagnostic",
      description:
        "Run the multi-layer Micro-Watershed Stress & Opportunity Diagnostic (Critical/High/Moderate/Stable) and optional AOI CLART/LULC hectare breakdown for the active CoRE Stack block.",
      inputSchema: {
        type: "object",
        properties: {
          block: { type: "string", description: "Optional block slug or name" },
          includeAoiBreakdown: { type: "boolean" },
        },
      },
      callback: async (raw: unknown) => {
        const inp = asObj(raw);
        const q = String(inp.block ?? "").trim();
        if (q) {
          const blk = client.getBlockBySlug(q) ?? client.searchIndex(q, null, 1).find((h) => h.block)?.block ?? null;
          if (blk) await state.selectBlock(blk, { zoom: true });
        }
        const diag = await state.runStressDiagnostic();
        const aoi = inp.includeAoiBreakdown ? await state.runAoiBreakdown().catch(() => []) : [];
        return {
          block: state.activeBlock?.slug ?? null,
          layerId: diag.layerId,
          summary: diag.summary,
          aoiBreakdowns: aoi.map((b) => ({
            layerKey: b.layerKey,
            totalHectares: b.totalHectares,
            topClasses: b.rows.slice(0, 4).map((r) => `${r.label} (${r.pct}%)`),
          })),
        };
      },
    },
    // 8. corestack_enrich_layer_codes (28 chars)
    {
      name: "corestack_enrich_layer_codes",
      description:
        "Enrich every feature in a loaded GeoJSON vector layer with universal Open Location Codes (olc), India Post DIGIPINs (digipin), and CoRE Stack handles (cs_handle).",
      inputSchema: {
        type: "object",
        properties: {
          layerId: { type: "string", description: "Loaded GeoLibre layer ID (defaults to first vector layer)" },
        },
      },
      callback: (raw: unknown) => {
        const inp = asObj(raw);
        let lid = String(inp.layerId ?? "").trim();
        if (!lid) {
          const vec = (app.listLayers?.() ?? []).find(
            (l) => (app.getLayerFeatures?.(l.id)?.length ?? 0) > 0,
          );
          lid = vec?.id ?? "";
        }
        if (!lid) return { error: "No loaded GeoJSON vector layer found." };
        return state.enrichVectorLayerCodes(lid);
      },
    },
  ];

  for (const spec of tools) {
    const dispose = app.registerAssistantToolSpec(spec);
    if (typeof dispose === "function") rt.disposers.push(dispose);
  }

  if (app.registerAssistantGuidance) {
    const disposeGuidance = app.registerAssistantGuidance(
      "CoRE Stack Explorer provides direct zero-API-key access to 643 published Indian blocks (25 states) on CoRE Stack STAC, 6 Guided NRM Methodology Bundles (KYL, CLART, Drought, Tree Health, Soil, Socio-Env/SHRUG), 9-script Indic fuzzy search, Plus Code/DIGIPIN/CS-* universal handles, site meaning inspection with 2017–2024 LULC trajectories, DEM D8 raindrop & MWS inflow/outflow hydrology with 60 FPS animated flow, and multi-layer watershed stress diagnostics.",
    );
    if (typeof disposeGuidance === "function") rt.disposers.push(disposeGuidance);
  }
}

function registerToolbarMenu(rt: PluginRuntime): void {
  const { app, state, mapController } = rt;
  if (!app.registerToolbarMenu) return;

  const dispose = app.registerToolbarMenu({
    id: CORESTACK_MENU_ID,
    label: "CoRE Stack",
    icon: CORESTACK_ICON_DATA_URI,
    items: [
      {
        id: "cs-open-explorer",
        label: "Open CoRE Stack Explorer",
        onSelect: () => {
          app.openRightPanel?.(CORESTACK_PANEL_ID);
        },
      },
      {
        id: "cs-sync-block",
        label: "Sync Active Block to Map View",
        onSelect: () => {
          app.openRightPanel?.(CORESTACK_PANEL_ID);
          void state.syncBlockToView();
        },
      },
      { type: "separator" },
      {
        type: "submenu",
        id: "cs-bundles-sub",
        label: "Load Methodology Bundle",
        items: GUIDED_METHODOLOGY_BUNDLES.map((b) => ({
          id: `cs-bundle-${b.id}`,
          label: b.title,
          onSelect: () => {
            app.openRightPanel?.(CORESTACK_PANEL_ID);
            void state.loadBundleById(b.id).catch((err) =>
              state.setStatus(err instanceof Error ? err.message : String(err), true),
            );
          },
        })),
      },
      { type: "separator" },
      {
        id: "cs-toggle-inspect",
        label: "Toggle Click-to-Inspect Site Meaning",
        onSelect: () => {
          const cur = mapController.getClickMode();
          mapController.setClickMode(cur === "inspect" ? "off" : "inspect");
          state.setTab("inspect");
          app.openRightPanel?.(CORESTACK_PANEL_ID);
        },
      },
      {
        id: "cs-drop-raindrop",
        label: "Drop Raindrop Flow Tracer (DEM + Streams)",
        onSelect: () => {
          mapController.setClickMode("raindrop");
          state.setTab("flow");
          app.openRightPanel?.(CORESTACK_PANEL_ID);
          state.setStatus("Click anywhere on the map to drop a raindrop and trace flow downhill.");
        },
      },
      {
        id: "cs-animate-channels",
        label: "Animate 60 FPS Streams, Rivers & Canals",
        onSelect: () => {
          state.setTab("flow");
          app.openRightPanel?.(CORESTACK_PANEL_ID);
          void state.loadAndOrientBlockChannels().catch((err) =>
            state.setStatus(err instanceof Error ? err.message : String(err), true),
          );
        },
      },
      {
        id: "cs-stress-diag",
        label: "Run Watershed Stress Diagnostic",
        onSelect: () => {
          state.setTab("analyze");
          app.openRightPanel?.(CORESTACK_PANEL_ID);
          void state.runStressDiagnostic().catch((err) =>
            state.setStatus(err instanceof Error ? err.message : String(err), true),
          );
        },
      },
      { type: "separator" },
      {
        id: "cs-toggle-3d",
        label: "Toggle 3D Ridge-to-Valley View",
        onSelect: () => {
          mapController.flyTo3dWatershedView({ bbox: state.activeBlock?.bbox });
        },
      },
      {
        id: "cs-open-studio",
        label: "Open Floating Flow & Chart Studio",
        onSelect: () => {
          app.openFloatingPanel?.(CORESTACK_STUDIO_ID);
        },
      },
      {
        id: "cs-export-dpr",
        label: "Export A4 Gram Sabha DPR Report (HTML)",
        onSelect: () => {
          state.exportDprHtml();
        },
      },
    ],
  });
  if (typeof dispose === "function") rt.disposers.push(dispose);
}

export const plugin: GeoLibrePlugin = {
  id: CORESTACK_PLUGIN_ID,
  name: CORESTACK_PLUGIN_NAME,
  version: CORESTACK_PLUGIN_VERSION,
  engines: ["maplibre", "mapbox", "cesium", "arcgis"],
  urlParameterNames: ["cs_code", "cs_query", "cs_block", "cs_bundle"],

  activate(app: GeoLibreAppAPI): boolean {
    if (runtime) this.deactivate(app);

    const client = new CoreStackStacClient(getSettings);
    const loader = new CoreStackLayerLoader(client, getSettings);
    const mapController = new CoreStackMapController(app);
    mapController.mount();

    const state = new CoreStackWorkbenchState({
      app,
      client,
      loader,
      mapController,
      getSettings,
      updateSettings,
      openRightPanel: () => {
        app.openRightPanel?.(CORESTACK_PANEL_ID);
      },
      openFloatingStudio: () => {
        app.openFloatingPanel?.(CORESTACK_STUDIO_ID);
      },
    });

    const rt: PluginRuntime = {
      app,
      client,
      loader,
      mapController,
      state,
      panelHandle: null,
      fallbackControl: null,
      disposers: [],
    };
    runtime = rt;

    // 1. Register Docked Right Workbench (or fallback map control if host lacks registerRightPanel)
    if (app.registerRightPanel) {
      const disposePanel = app.registerRightPanel({
        id: CORESTACK_PANEL_ID,
        title: CORESTACK_PLUGIN_NAME,
        dock: "left-of-style",
        icon: CORESTACK_ICON_DATA_URI,
        defaultWidth: 400,
        render: (container) => {
          rt.panelHandle?.dispose();
          rt.panelHandle = mountCoreStackWorkbench(container, state);
          return () => {
            rt.panelHandle?.dispose();
            rt.panelHandle = null;
          };
        },
      });
      if (typeof disposePanel === "function") rt.disposers.push(disposePanel);
      app.openRightPanel?.(CORESTACK_PANEL_ID);
    } else if (app.addMapControl) {
      const control: GeoLibreControl = {
        onAdd: () => {
          const elNode = document.createElement("div");
          elNode.className = "maplibregl-ctrl gl-corestack-fallback-ctrl";
          rt.panelHandle = mountCoreStackWorkbench(elNode, state);
          return elNode;
        },
        onRemove: () => {
          rt.panelHandle?.dispose();
          rt.panelHandle = null;
        },
      };
      rt.fallbackControl = control;
      app.addMapControl(control, controlPosition);
    }

    // 2. Register Draggable Floating Studio
    if (app.registerFloatingPanel) {
      const disposeStudio = app.registerFloatingPanel({
        id: CORESTACK_STUDIO_ID,
        title: "CoRE Stack Flow & Charts",
        icon: CORESTACK_ICON_DATA_URI,
        defaultWidth: 380,
        defaultHeight: 330,
        position: "bottom-left",
        render: (container) => renderCoreStackFloatingStudio(container, state),
      });
      if (typeof disposeStudio === "function") rt.disposers.push(disposeStudio);
    }

    // 3. Register Top Banner Toolbar Menu & 8 AI Assistant Tools
    registerToolbarMenu(rt);
    registerAssistantTools(rt);

    // 4. Restore persisted active block if configured
    if (settings.activeBlockSlug) {
      const blk = client.getBlockBySlug(settings.activeBlockSlug);
      if (blk) void state.selectBlock(blk, { zoom: false });
    }

    return true;
  },

  deactivate(app: GeoLibreAppAPI): void {
    const rt = runtime;
    runtime = null;
    if (!rt) return;

    rt.panelHandle?.dispose();
    rt.panelHandle = null;
    if (rt.fallbackControl) {
      app.removeMapControl?.(rt.fallbackControl);
      rt.fallbackControl = null;
    }
    for (const d of rt.disposers.splice(0)) {
      try {
        d();
      } catch {
        // Ignore teardown exceptions
      }
    }
    app.unregisterRightPanel?.(CORESTACK_PANEL_ID);
    app.unregisterFloatingPanel?.(CORESTACK_STUDIO_ID);
    app.unregisterToolbarMenu?.(CORESTACK_MENU_ID);
    rt.state.dispose();
    rt.mapController.unmount();
  },

  async handleUrlParameters(app: GeoLibreAppAPI, params: URLSearchParams): Promise<void> {
    if (!runtime) this.activate(app);
    const rt = runtime;
    if (!rt) return;

    const csBlock = params.get("cs_block")?.trim();
    const csBundle = params.get("cs_bundle")?.trim();
    const csCode = params.get("cs_code")?.trim();
    const csQuery = params.get("cs_query")?.trim();

    app.openRightPanel?.(CORESTACK_PANEL_ID);

    if (csBlock) {
      const blk =
        rt.client.getBlockBySlug(csBlock) ??
        rt.client.searchIndex(csBlock, null, 1).find((h) => h.block)?.block ??
        null;
      if (blk) {
        await rt.state.selectBlock(blk, { zoom: true });
        if (csBundle) {
          await rt.state.loadBundleById(csBundle).catch(() => undefined);
        }
      }
    }
    if (csCode) {
      let resolved = await rt.state.focusLocationCode(csCode);
      if (!resolved && csCode.includes(" ")) {
        resolved = await rt.state.focusLocationCode(csCode.replace(/ /g, "+"));
      }
      if (resolved) {
        await rt.state.inspectPoint(resolved.lon, resolved.lat);
      }
    } else if (csQuery) {
      rt.panelHandle?.focusQuery(csQuery);
    }
  },

  getProjectState(): CoreStackSettings {
    return { ...settings };
  },

  applyProjectState(_app: GeoLibreAppAPI, rawState: unknown): boolean {
    settings = normalizeCoreStackSettings(rawState);
    if (runtime && settings.activeBlockSlug) {
      const blk = runtime.client.getBlockBySlug(settings.activeBlockSlug);
      if (blk) void runtime.state.selectBlock(blk, { zoom: false });
    }
    runtime?.state.notify();
    return true;
  },
};

export default plugin;

export * from "./analytics";
export * from "./brand";
export * from "./charts-svg";
export * from "./codes-and-fuzzy";
export * from "./dom";
export * from "./dossier-report";
export * from "./flow-animator";
export * from "./layer-loader";
export * from "./meaning";
export * from "./methodologies";
export * from "./stac-client";
export * from "./styling";
export * from "./water-flow";
export * from "./wcs-grid";

