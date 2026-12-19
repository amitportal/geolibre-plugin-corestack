/**
 * Shared CoRE Stack Explorer Workbench Controller:
 * Coordinates Active STAC Block, Point Inspection (Codes + Vector Decoders + Parallel WMS
 * GetFeatureInfo + 2017–2024 LULC Trajectory), Hydrological Water Flow & Time-Series Playback,
 * Watershed Stress Diagnostic, AOI Breakdown, NRM Site Suitability, Overture Context, and DPR Export.
 *
 * Shared cleanly across the Right Workbench Panel, Floating Studio, Top Toolbar Menu,
 * URL Deep Links, and all 8 GeoLibre AI Assistant Tools.
 */

import {
  computeAoiLandscapeBreakdown,
  computeNrmSiteSuitability,
  evaluateMwsStressAndOpportunities,
  type AoiRasterBreakdownResult,
  type NrmSuitabilityPreset,
  type NrmSuitabilityResult,
  type RasterCriterionRule,
  type StressDiagnosticSummary,
} from "./analytics";
import {
  buildCoreStackHandle,
  enrichFeatureCollectionWithLocationCodes,
  resolveLocationCode,
  utmEpsgForLatLon,
  type ResolvedLocationCode,
} from "./codes-and-fuzzy";
import { buildWatershedDprCsv, buildWatershedDprHtml } from "./dossier-report";
import type { CoreStackMapController } from "./flow-animator";
import type {
  GeoJsonFeature,
  GeoJsonFeatureCollection,
  GeoJsonGeometry,
  GeoLibreAppAPI,
} from "./host-api";
import {
  ensureCoreStackGroup,
  type CoreStackLayerLoader,
  type LoadedLayerRecord,
} from "./layer-loader";
import {
  buildPixelTrajectory,
  decodeVectorFeature,
  inferCoreStackLayerKey,
  interpretRasterValue,
  synthesizeSiteTakeaways,
  type DecodedVectorFeature,
  type InterpretedRasterPixel,
  type PixelTrajectory,
} from "./meaning";
import { getMethodologyBundle, type MethodologyBundle } from "./methodologies";
import type {
  CoreStackSettings,
  CoreStackStacClient,
  StacBlockSummary,
  StacItemRef,
  StacLayerSeries,
} from "./stac-client";
import {
  buildCategorizedStyleJson,
  buildFallbackCoreStackStyle,
  buildSimpleStyleJson,
} from "./styling";
import {
  analyzeMwsInflowOutflow,
  extractLinestrings,
  extractMwsUid,
  extractFortnightlyWaterBalanceSeries,
  extractWaterbodySeasonalSeries,
  geometryBbox,
  nearestPointOnPolyline,
  orientChannelNetworkDownhill,
  pointInGeometry,
  simulateDemSurfaceFlowField,
  traceDemRaindropPath,
  type DemSurfaceFlowResult,
  type MwsInflowOutflowResult,
  type RaindropTraceResult,
} from "./water-flow";
import {
  deriveSlopePercentGridFromDem,
  fetchWcsArcGrid,
  fetchWmsPixelValue,
  readGeoLibreRasterGrid,
  sampleGridAtLonLat,
  type RasterGrid,
} from "./wcs-grid";

export type WorkbenchTabId = "explore" | "inspect" | "flow" | "analyze";
export type StudioViewMode = "profile" | "hydrograph" | "waterbodies" | "breakdown" | "inspect";

export interface InspectedVectorHit {
  layerId: string;
  layerName: string;
  layerKey: string;
  feature: GeoJsonFeature;
  bbox: [number, number, number, number] | null;
  mwsUid: string;
  decoded: DecodedVectorFeature | null;
}

export interface SiteInspectionReport {
  lon: number;
  lat: number;
  olc: string;
  digipin: string | null;
  csHandle: string;
  utmEpsg: number;
  enclosingBlocks: StacBlockSummary[];
  vectorHits: InspectedVectorHit[];
  rasterHits: InterpretedRasterPixel[];
  lulcTrajectory: PixelTrajectory | null;
  takeaways: { stresses: string[]; bullets: string[] };
  timestampIso: string;
}

export interface StressDiagnosticState {
  layerId: string;
  summary: StressDiagnosticSummary;
  featureCollection: GeoJsonFeatureCollection;
}

export interface CoreStackWorkbenchDeps {
  app: GeoLibreAppAPI;
  client: CoreStackStacClient;
  loader: CoreStackLayerLoader;
  mapController: CoreStackMapController;
  getSettings: () => CoreStackSettings;
  updateSettings: (patch: Partial<CoreStackSettings>) => void;
  openRightPanel: () => void;
  openFloatingStudio: () => void;
}

export class CoreStackWorkbenchState {
  activeTab: WorkbenchTabId = "explore";
  studioMode: StudioViewMode = "inspect";
  activeBlock: StacBlockSummary | null = null;
  blockSeries: StacLayerSeries[] = [];
  blockLoading = false;
  busyMessage = "";
  statusMessage = "";
  errorMessage = "";

  latestInspection: SiteInspectionReport | null = null;
  latestRaindrop: RaindropTraceResult | null = null;
  latestMwsInOut: MwsInflowOutflowResult | null = null;
  latestDemFlow: DemSurfaceFlowResult | null = null;
  latestStress: StressDiagnosticState | null = null;
  latestAoiBreakdowns: AoiRasterBreakdownResult[] = [];
  latestSuitability: NrmSuitabilityResult | null = null;
  latestOvertureCounts: { buildingCount: number; roadCount: number; label: string } | null = null;

  private listeners = new Set<() => void>();
  private unsubMapClick: (() => void) | null = null;

  constructor(public readonly deps: CoreStackWorkbenchDeps) {
    this.unsubMapClick = deps.mapController.onMapClick((lng, lat, mode) => {
      if (mode === "inspect") {
        void this.inspectPoint(lng, lat);
      } else if (mode === "raindrop") {
        void this.runRaindropTrace(lng, lat);
      } else if (mode === "mws_inout") {
        void this.runMwsInflowOutflowAtPoint(lng, lat);
      }
    });
  }

  dispose(): void {
    this.unsubMapClick?.();
    this.unsubMapClick = null;
    this.listeners.clear();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(): void {
    for (const fn of this.listeners) fn();
  }

  setTab(tab: WorkbenchTabId): void {
    this.activeTab = tab;
    this.notify();
  }

  setStudioMode(mode: StudioViewMode): void {
    this.studioMode = mode;
    this.notify();
  }

  setStatus(msg: string, isError = false): void {
    if (isError) {
      this.errorMessage = msg;
      this.statusMessage = "";
    } else {
      this.statusMessage = msg;
      this.errorMessage = "";
    }
    this.notify();
  }

  private setBusy(msg: string): void {
    this.busyMessage = msg;
    this.errorMessage = "";
    this.notify();
  }

  /**
   * Select a CoRE Stack STAC block, zoom the map to it (optional), and fetch its STAC item series.
   */
  async selectBlock(
    block: StacBlockSummary,
    options?: { zoom?: boolean; forceRefresh?: boolean; includeApiUnion?: boolean },
  ): Promise<StacLayerSeries[]> {
    this.activeBlock = block;
    this.deps.updateSettings({ activeBlockSlug: block.slug });
    this.blockLoading = true;
    this.errorMessage = "";
    this.statusMessage = `Loading STAC catalog for ${block.blockLabel} (${block.districtLabel}, ${block.stateLabel})…`;
    this.notify();

    if (options?.zoom !== false) {
      this.deps.app.fitBounds?.(block.bbox);
    }

    try {
      const series = await this.deps.client.fetchBlockSeries(this.deps.app, block, {
        forceRefresh: options?.forceRefresh,
        includeApiUnion: options?.includeApiUnion,
      });
      this.blockSeries = series;
      this.statusMessage = `${block.blockLabel}: ${series.length} layer series ready (${block.itemCount} STAC items).`;
      return series;
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.blockSeries = [];
      return [];
    } finally {
      this.blockLoading = false;
      this.notify();
    }
  }

  /**
   * Sync the active block automatically to the current GeoLibre viewport center.
   */
  async syncBlockToView(): Promise<StacBlockSummary | null> {
    const vb = this.deps.app.getViewBounds?.() ?? null;
    const hit = this.deps.client.findBlockForViewport(vb);
    if (!hit) {
      this.setStatus("No CoRE Stack STAC block encloses the current map viewport.", true);
      return null;
    }
    await this.selectBlock(hit, { zoom: false });
    return hit;
  }

  async loadBundleById(bundleId: string): Promise<{
    bundle: MethodologyBundle;
    loaded: LoadedLayerRecord[];
    missing: string[];
    failed: Array<{ key: string; error: string }>;
  }> {
    const bundle = getMethodologyBundle(bundleId);
    if (!bundle) throw new Error(`Unknown methodology bundle: ${bundleId}`);
    if (!this.activeBlock) {
      const synced = await this.syncBlockToView();
      if (!synced) throw new Error("Select a CoRE Stack block first before loading a bundle.");
    }
    const block = this.activeBlock!;
    if (this.blockSeries.length === 0) {
      await this.selectBlock(block, { zoom: false });
    }
    this.setBusy(`Loading ${bundle.shortTitle} for ${block.blockLabel}…`);
    try {
      const res = await this.deps.loader.loadMethodologyBundle(
        this.deps.app,
        bundle,
        block,
        this.blockSeries,
        {
          onProgress: (step, total, label) => {
            this.setBusy(`${bundle.shortTitle} (${step}/${total}): ${label}…`);
          },
        },
      );
      this.setStatus(
        `${bundle.shortTitle}: ${res.loaded.length} layer(s) ready${res.missing.length ? `, ${res.missing.length} not published for this block` : ""}${res.failed.length ? `, ${res.failed.length} failed` : ""}.`,
      );
      return { bundle, ...res };
    } finally {
      this.busyMessage = "";
      this.notify();
    }
  }

  /**
   * Find or fetch a specific layer key for the active block (and optionally add it to the map).
   */
  async ensureBlockVectorFeatures(
    layerKey: string,
    options?: { addToMap?: boolean },
  ): Promise<{ layerId: string | null; features: GeoJsonFeature[] }> {
    // 1. Check already loaded layers on the map
    const records = this.deps.loader.getAllRecords(this.deps.app);
    for (const rec of records) {
      if (rec.layerKey === layerKey && rec.layerType === "vector") {
        const feats = this.deps.app.getLayerFeatures?.(rec.layerId) ?? [];
        if (feats.length > 0) return { layerId: rec.layerId, features: feats };
      }
    }
    // Also inspect any user-loaded GeoJSON layers matching the key heuristically
    for (const layer of this.deps.app.listLayers?.() ?? []) {
      const feats = this.deps.app.getLayerFeatures?.(layer.id) ?? [];
      if (feats.length === 0) continue;
      const sampleKeys = Object.keys(feats[0].properties ?? {});
      if (inferCoreStackLayerKey(layer.name, sampleKeys) === layerKey) {
        return { layerId: layer.id, features: feats };
      }
    }

    // 2. Load from active block STAC series
    if (!this.activeBlock) return { layerId: null, features: [] };
    if (this.blockSeries.length === 0) {
      await this.selectBlock(this.activeBlock, { zoom: false });
    }
    const series = this.blockSeries.find((s) => s.layerKey === layerKey);
    if (!series) return { layerId: null, features: [] };

    if (options?.addToMap !== false) {
      const rec = await this.deps.loader.loadStacRef(
        this.deps.app,
        series.latestItem,
        this.activeBlock,
        { zoomTo: false },
      );
      const feats = this.deps.app.getLayerFeatures?.(rec.layerId) ?? [];
      return { layerId: rec.layerId, features: feats };
    }

    const item = await this.deps.client.fetchStacItem(this.deps.app, series.latestItem.href);
    const fc = await this.deps.loader.fetchVectorFeatureCollection(
      this.deps.app,
      item,
      layerKey,
      this.activeBlock,
    );
    return { layerId: null, features: fc.features };
  }

  /**
   * Fetch a compact WCS `ArcGrid` (or local GeoLibre COG window) for a raster layer key.
   */
  async fetchRasterGridForKey(
    layerKey: string,
    bbox: [number, number, number, number],
    cols: number,
    rows: number,
  ): Promise<RasterGrid | null> {
    // 1. Check loaded records first
    const recs = this.deps.loader.getAllRecords(this.deps.app);
    const loadedRec = recs.find((r) => r.layerKey === layerKey && r.layerType === "raster");
    if (loadedRec) {
      if (loadedRec.dataHref.toLowerCase().includes("service=wcs")) {
        try {
          return await fetchWcsArcGrid(this.deps.app, loadedRec.dataHref, bbox, cols, rows);
        } catch {
          // Try GeoLibre native COG window below
        }
      }
      const cog = await readGeoLibreRasterGrid(this.deps.app, loadedRec.layerId, bbox, cols, rows);
      if (cog) return cog;
    }

    // 2. Look up in active block STAC series
    if (this.activeBlock && this.blockSeries.length === 0) {
      await this.selectBlock(this.activeBlock, { zoom: false });
    }
    const series = this.blockSeries.find((s) => s.layerKey === layerKey);
    if (series) {
      const item = await this.deps.client.fetchStacItem(this.deps.app, series.latestItem.href);
      if (item.dataHref.toLowerCase().includes("service=wcs")) {
        try {
          return await fetchWcsArcGrid(this.deps.app, item.dataHref, bbox, cols, rows);
        } catch {
          // Fall through to DEM-derived slope fallback if applicable
        }
      }
    }
    if (layerKey === "slope_percentage_raster") {
      const dem = await this.fetchRasterGridForKey("dem_raster", bbox, cols, rows);
      if (dem) return deriveSlopePercentGridFromDem(dem);
    }
    return null;
  }

  /**
   * Deep Site Meaning Inspection at `(lon, lat)`:
   *   - Spatial codes (OLC, DIGIPIN, CS-*, UTM EPSG)
   *   - Point-in-polygon / nearest-line matching across all loaded GeoJSON layers + Domain Meaning Decoders
   *   - Parallel WMS `GetFeatureInfo` pixel clicks across all loaded CoRE Stack rasters
   *   - Parallel 2017–2024 multi-year LULC pixel trajectory when active block has multi-year LULC
   */
  async inspectPoint(lon: number, lat: number): Promise<SiteInspectionReport> {
    this.setBusy(`Inspecting ${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E…`);
    this.deps.mapController.highlightAndFocus({ type: "Point", coordinates: [lon, lat] });

    const enclosingBlocks = this.deps.client.findEnclosingBlocks(lat, lon, 3);
    if (!this.activeBlock && enclosingBlocks.length > 0) {
      await this.selectBlock(enclosingBlocks[0], { zoom: false });
    }

    const vectorHits: InspectedVectorHit[] = [];
    const liveLayers = this.deps.app.listLayers?.() ?? [];
    for (const layer of liveLayers) {
      const feats = this.deps.app.getLayerFeatures?.(layer.id) ?? [];
      if (feats.length === 0) continue;
      const rec = this.deps.loader.getRecord(layer.id);
      const sampleKeys = Object.keys(feats[0].properties ?? {});
      const layerKey = rec?.layerKey ?? inferCoreStackLayerKey(layer.name, sampleKeys);

      let matched: GeoJsonFeature | null = null;
      let bestLineDistM = 120;
      for (const feat of feats) {
        if (!feat.geometry) continue;
        const gt = String(feat.geometry.type ?? "");
        if (gt === "Polygon" || gt === "MultiPolygon") {
          const bb = geometryBbox(feat.geometry);
          if (bb && lon >= bb[0] && lon <= bb[2] && lat >= bb[1] && lat <= bb[3]) {
            if (pointInGeometry(lon, lat, feat.geometry)) {
              matched = feat;
              break;
            }
          }
        } else if (gt === "LineString" || gt === "MultiLineString") {
          for (const line of extractLinestrings(feat.geometry)) {
            const hit = nearestPointOnPolyline(lon, lat, line);
            if (hit.distM < bestLineDistM) {
              bestLineDistM = hit.distM;
              matched = feat;
            }
          }
        } else if (gt === "Point") {
          const c = (feat.geometry as { coordinates?: number[] }).coordinates;
          if (Array.isArray(c) && Math.hypot(c[0] - lon, c[1] - lat) < 0.002) {
            matched = feat;
            break;
          }
        }
      }

      if (matched) {
        const props = matched.properties ?? {};
        vectorHits.push({
          layerId: layer.id,
          layerName: layer.name,
          layerKey,
          feature: matched,
          bbox: geometryBbox(matched.geometry),
          mwsUid: extractMwsUid(props),
          decoded: decodeVectorFeature(layerKey, props),
        });
      }
    }

    // Parallel WMS GetFeatureInfo clicks across loaded CoRE Stack rasters
    const loadedRasters = this.deps.loader
      .getAllRecords(this.deps.app)
      .filter((r) => r.layerType === "raster");

    const rasterPromises = loadedRasters.map(async (rec): Promise<InterpretedRasterPixel | null> => {
      let val: number | null = null;
      if (rec.wmsInfo) {
        val = await fetchWmsPixelValue(
          this.deps.app,
          rec.wmsInfo.wmsUrl,
          rec.wmsInfo.layers,
          lon,
          lat,
        );
      }
      if (val === null && this.deps.app.readRasterWindow) {
        const eps = 0.0008;
        const g = await readGeoLibreRasterGrid(
          this.deps.app,
          rec.layerId,
          [lon - eps, lat - eps, lon + eps, lat + eps],
          3,
          3,
        );
        if (g) val = sampleGridAtLonLat(g, lon, lat);
      }
      if (val === null) return null;
      return interpretRasterValue(
        rec.layerKey,
        val,
        { stacClasses: rec.parsedItem?.classificationClasses },
      );
    });

    // Multi-year LULC 2017–2024 pixel trajectory in parallel
    const lulcSeries = this.blockSeries.find((s) => s.layerKey === "land_use_land_cover_raster");
    const trajectoryPromise: Promise<PixelTrajectory | null> = (async () => {
      if (!lulcSeries || lulcSeries.sortedYears.length < 2) return null;
      const years = [...lulcSeries.sortedYears].sort();
      const entries = await Promise.all(
        years.map(async (yr): Promise<[string, InterpretedRasterPixel] | null> => {
          const ref = lulcSeries.itemsByYear[yr];
          if (!ref) return null;
          try {
            const item = await this.deps.client.fetchStacItem(this.deps.app, ref.href);
            if (!item.wmsInfo) return null;
            const v = await fetchWmsPixelValue(
              this.deps.app,
              item.wmsInfo.wmsUrl,
              item.wmsInfo.layers,
              lon,
              lat,
            );
            return v !== null
              ? [
                  yr,
                  interpretRasterValue("land_use_land_cover_raster", v, {
                    stacClasses: item.classificationClasses,
                  }),
                ]
              : null;
          } catch {
            return null;
          }
        }),
      );
      const byYear: Record<string, InterpretedRasterPixel> = {};
      for (const pair of entries) {
        if (pair) byYear[pair[0]] = pair[1];
      }
      return Object.keys(byYear).length >= 2 ? buildPixelTrajectory(byYear) : null;
    })();

    const [rawRasterHits, lulcTrajectory] = await Promise.all([
      Promise.all(rasterPromises),
      trajectoryPromise,
    ]);
    const rasterHits = rawRasterHits.filter(
      (r: InterpretedRasterPixel | null): r is InterpretedRasterPixel => r !== null,
    );

    const primaryMws = vectorHits.find((h) => h.mwsUid)?.mwsUid;
    const codes = buildCoreStackHandle(primaryMws ? "MWS" : "PT", lat, lon, primaryMws);
    const takeaways = synthesizeSiteTakeaways(rasterHits, vectorHits);

    const report: SiteInspectionReport = {
      lon,
      lat,
      olc: codes.olc,
      digipin: codes.digipin,
      csHandle: codes.csHandle,
      utmEpsg: utmEpsgForLatLon(lat, lon),
      enclosingBlocks,
      vectorHits,
      rasterHits,
      lulcTrajectory,
      takeaways,
      timestampIso: new Date().toISOString(),
    };

    this.latestInspection = report;
    this.activeTab = "inspect";
    this.studioMode = "inspect";
    this.busyMessage = "";
    this.statusMessage = `Inspected ${codes.olc} · ${vectorHits.length} vector hit(s), ${rasterHits.length} raster pixel(s).`;
    this.notify();
    return report;
  }

  /**
   * Load block drainage/rivers/canals, orient downhill using DEM if available,
   * and start 60 FPS animated GPU water droplets.
   */
  async loadAndOrientBlockChannels(): Promise<{ streams: number; rivers: number; canals: number }> {
    if (!this.activeBlock) {
      const synced = await this.syncBlockToView();
      if (!synced) throw new Error("Select a CoRE Stack block first.");
    }
    const block = this.activeBlock!;
    this.setBusy(`Loading drainage, rivers & canals for ${block.blockLabel}…`);
    try {
      const [streamsRes, riversRes, canalsRes, demGrid] = await Promise.all([
        this.ensureBlockVectorFeatures("drainage_lines_vector", { addToMap: true }),
        this.ensureBlockVectorFeatures("river_vector", { addToMap: true }),
        this.ensureBlockVectorFeatures("canal_vector", { addToMap: true }),
        this.fetchRasterGridForKey("dem_raster", block.bbox, 64, 64).catch(() => null),
      ]);

      const orientOpts = demGrid
        ? { demSampleFn: (lon: number, lat: number) => sampleGridAtLonLat(demGrid, lon, lat) }
        : undefined;
      const orientedStreams = streamsRes.features.length
        ? orientChannelNetworkDownhill(streamsRes.features, orientOpts).featureCollection.features
        : [];
      const orientedRivers = riversRes.features.length
        ? orientChannelNetworkDownhill(riversRes.features, orientOpts).featureCollection.features
        : [];
      const orientedCanals = canalsRes.features.length
        ? orientChannelNetworkDownhill(canalsRes.features, orientOpts).featureCollection.features
        : [];

      const sCount = this.deps.mapController.setFlowTrack("streams", orientedStreams, "stream");
      const rCount = this.deps.mapController.setFlowTrack("rivers", orientedRivers, "river");
      const cCount = this.deps.mapController.setFlowTrack("canals", orientedCanals, "canal");

      if (sCount + rCount + cCount > 0) {
        this.deps.mapController.startAnimation();
        this.setStatus(
          `60 FPS Water Flow live: ${sCount} stream, ${rCount} river, ${cCount} canal segments${demGrid ? " (DEM downhill-oriented)" : ""}.`,
        );
      } else {
        this.setStatus("No drainage/river/canal vectors found for this block.", true);
      }
      return { streams: sCount, rivers: rCount, canals: cCount };
    } finally {
      this.busyMessage = "";
      this.notify();
    }
  }

  /**
   * Trace a single raindrop from `(lon, lat)` down the DEM hillslope into mapped stream channels,
   * add the stylized trace layer, launch animated golden droplets, and open the Elevation Profile!
   */
  async runRaindropTrace(lon: number, lat: number): Promise<RaindropTraceResult> {
    if (!this.activeBlock) {
      const enclosing = this.deps.client.findEnclosingBlocks(lat, lon, 1)[0];
      if (enclosing) await this.selectBlock(enclosing, { zoom: false });
    }
    this.setBusy(`Tracing DEM raindrop downhill from ${lat.toFixed(4)}°N, ${lon.toFixed(4)}°E…`);
    try {
      const pad = 0.055;
      let winBbox: [number, number, number, number] = [lon - pad, lat - pad, lon + pad, lat + pad];
      if (this.activeBlock) {
        const [bw, bs, be, bn] = this.activeBlock.bbox;
        if (lon >= bw && lon <= be && lat >= bs && lat <= bn) {
          winBbox = [bw, bs, be, bn];
        }
      }
      const [demGrid, drainage] = await Promise.all([
        this.fetchRasterGridForKey("dem_raster", winBbox, 136, 136),
        this.ensureBlockVectorFeatures("drainage_lines_vector", { addToMap: false }),
      ]);
      if (!demGrid) {
        throw new Error("DEM raster is not available for this block via WCS or loaded COG.");
      }

      const trace = traceDemRaindropPath(demGrid, lon, lat, {
        drainageFeatures: drainage.features,
      });
      if (!trace.found) {
        throw new Error("Could not trace raindrop path (point may be outside DEM coverage or NoData).");
      }

      const groupId = ensureCoreStackGroup(this.deps.app, "CoRE Stack — Water Flow");
      const lid = this.deps.app.addGeoJsonLayer(
        `Raindrop Trace (${trace.totalKm} km, -${trace.dropM} m)`,
        trace.featureCollection,
      );
      this.deps.app.importLayerStyle?.(
        lid,
        buildCategorizedStyleJson(
          "line",
          "flow_role",
          [
            { value: "Overland Hillslope Runoff (DEM)", color: "#f59e0b" },
            { value: "Downstream Outflow Path", color: "#0284c7" },
            { value: "Upstream Tributary Feeding Point", color: "#38bdf8" },
          ],
          { fallbackColor: "#0ea5e9", width: 3.4 },
        ),
      );
      if (groupId) this.deps.app.moveLayersToGroup?.([lid], groupId);

      this.deps.mapController.setFlowTrack("raindrop", trace.featureCollection.features, "raindrop");
      this.deps.mapController.startAnimation();

      const bb = geometryBbox(trace.featureCollection.features[0]?.geometry);
      if (bb) this.deps.app.fitBounds?.([bb[0] - 0.01, bb[1] - 0.01, bb[2] + 0.01, bb[3] + 0.01]);

      this.latestRaindrop = trace;
      this.studioMode = "profile";
      this.activeTab = "flow";
      this.deps.openFloatingStudio();
      this.setStatus(
        `Raindrop traced: ${trace.overlandKm} km overland + ${trace.channelKm} km stream = ${trace.totalKm} km (drop ${trace.dropM} m, ${trace.meanSlopePct}% slope).`,
      );
      return trace;
    } finally {
      this.busyMessage = "";
      this.notify();
    }
  }

  /**
   * Analyze MWS Inflow / Outflow cascade for a specific MWS UID (or point click).
   */
  async runMwsInflowOutflow(mwsUid: string): Promise<MwsInflowOutflowResult> {
    this.setBusy(`Tracing upstream inflow & downstream outflow for MWS ${mwsUid}…`);
    try {
      const [conn, streams, rivers, canals] = await Promise.all([
        this.ensureBlockVectorFeatures("mws_connectivity_vector", { addToMap: false }),
        this.ensureBlockVectorFeatures("drainage_lines_vector", { addToMap: false }),
        this.ensureBlockVectorFeatures("river_vector", { addToMap: false }),
        this.ensureBlockVectorFeatures("canal_vector", { addToMap: false }),
      ]);
      const mwsPolyFeats = (
        await this.ensureBlockVectorFeatures("change_in_well_depth_vector", { addToMap: false })
      ).features;
      const mwsFeats = mwsPolyFeats.length > 0 ? mwsPolyFeats : conn.features;
      if (mwsFeats.length === 0) {
        throw new Error("No MWS connectivity / micro-watershed polygon layer found for this block.");
      }

      const result = analyzeMwsInflowOutflow(mwsUid, mwsFeats, {
        connectivityFeatures: conn.features.length > 0 ? conn.features : mwsFeats,
        drainageFeatures: streams.features,
        riverFeatures: rivers.features,
        canalFeatures: canals.features,
      });
      if (!result) {
        throw new Error(`MWS UID "${mwsUid}" was not found in the active block's micro-watershed layer.`);
      }

      const groupId = ensureCoreStackGroup(this.deps.app, `CoRE Stack — MWS ${mwsUid} Flow`);
      const cId = this.deps.app.addGeoJsonLayer(
        `MWS ${mwsUid} Catchments (${result.totalUpstreamMws} Up / ${result.totalDownstreamMws} Down)`,
        result.catchmentsCollection,
      );
      this.deps.app.importLayerStyle?.(
        cId,
        buildCategorizedStyleJson(
          "polygon",
          "mws_flow_role",
          [
            { value: "Selected Micro-Watershed", color: "#f59e0b" },
            { value: "Direct Inflow MWS (Enters Here)", color: "#0284c7" },
            { value: "Upstream Ridge Catchment", color: "#7dd3fc" },
            { value: "Direct Receiving MWS (Exits Here)", color: "#7c3aed" },
            { value: "Downstream Valley Cascade", color: "#c4b5fd" },
          ],
          { opacity: 0.45, strokeColor: "#0f172a" },
        ),
      );
      const lId = this.deps.app.addGeoJsonLayer(`MWS ${mwsUid} Inflow/Outflow Channels`, result.channelsCollection);
      this.deps.app.importLayerStyle?.(
        lId,
        buildCategorizedStyleJson(
          "line",
          "flow_role",
          [
            { value: "Inflow Channel (Entering MWS)", color: "#0ea5e9" },
            { value: "Outflow Channel (Leaving MWS)", color: "#9333ea" },
            { value: "Internal Stream", color: "#0284c7" },
            { value: "Canal", color: "#a855f7" },
            { value: "River", color: "#1d4ed8" },
          ],
          { width: 2.8 },
        ),
      );
      const gId = this.deps.app.addGeoJsonLayer(`MWS ${mwsUid} Entry & Pour Gates`, result.gatesCollection);
      this.deps.app.importLayerStyle?.(
        gId,
        buildCategorizedStyleJson(
          "point",
          "gate_type",
          [
            { value: "Water Entry Gate (Inflow)", color: "#0284c7" },
            { value: "Water Exit Pour Point (Outflow)", color: "#dc2626" },
          ],
          { width: 7, strokeColor: "#ffffff" },
        ),
      );
      if (groupId) this.deps.app.moveLayersToGroup?.([cId, lId, gId], groupId);

      this.deps.mapController.setFlowTrack("mws_inout", result.channelsCollection.features, "mws_link");
      this.deps.mapController.startAnimation();

      const targetFeat = result.catchmentsCollection.features.find(
        (f) => f.properties?.mws_flow_role === "Selected Micro-Watershed",
      );
      const bb = geometryBbox(targetFeat?.geometry);
      if (bb) this.deps.app.fitBounds?.([bb[0] - 0.04, bb[1] - 0.03, bb[2] + 0.04, bb[3] + 0.03]);

      this.latestMwsInOut = result;
      this.activeTab = "flow";
      this.setStatus(
        result.isHeadwaterRidge
          ? `MWS ${mwsUid} is a Headwater Ridge catchment (${result.mwsAreaHa} ha) exiting into ${result.totalDownstreamMws} downstream MWS.`
          : `MWS ${mwsUid}: ${result.totalUpstreamMws} upstream MWS (${result.upstreamAreaHa} ha) → ${result.inflowGateCount} entry gate(s) → ${result.outflowGateCount} pour point(s) → ${result.totalDownstreamMws} downstream MWS.`,
      );
      return result;
    } finally {
      this.busyMessage = "";
      this.notify();
    }
  }

  async runMwsInflowOutflowAtPoint(lon: number, lat: number): Promise<MwsInflowOutflowResult> {
    const conn = await this.ensureBlockVectorFeatures("mws_connectivity_vector", { addToMap: false });
    const feats =
      conn.features.length > 0
        ? conn.features
        : (await this.ensureBlockVectorFeatures("change_in_well_depth_vector", { addToMap: false })).features;
    const hit = feats.find((f) => pointInGeometry(lon, lat, f.geometry));
    const uid = hit ? extractMwsUid(hit.properties) : "";
    if (!uid) {
      throw new Error("Clicked point did not fall inside a micro-watershed polygon.");
    }
    return this.runMwsInflowOutflow(uid);
  }

  /**
   * Simulate Regional DEM Surface Runoff Corridors & Ponding Sinks over the active block.
   */
  async runRegionalDemFlow(): Promise<DemSurfaceFlowResult> {
    if (!this.activeBlock) {
      const synced = await this.syncBlockToView();
      if (!synced) throw new Error("Select a CoRE Stack block first.");
    }
    const block = this.activeBlock!;
    this.setBusy(`Simulating D8 DEM surface runoff & ponding sinks for ${block.blockLabel}…`);
    try {
      const grid = await this.fetchRasterGridForKey("dem_raster", block.bbox, 92, 92);
      if (!grid) throw new Error("DEM raster is not available for this block.");
      const result = simulateDemSurfaceFlowField(grid);
      const groupId = ensureCoreStackGroup(this.deps.app, "CoRE Stack — Water Flow");
      const rId = this.deps.app.addGeoJsonLayer(
        `DEM Runoff Corridors — ${block.blockLabel}`,
        result.flowLines,
      );
      this.deps.app.importLayerStyle?.(
        rId,
        buildSimpleStyleJson("line", "#0ea5e9", { width: 2.5, opacity: 0.9 }),
      );
      const sId = this.deps.app.addGeoJsonLayer(
        `Natural Ponding Sinks — ${block.blockLabel}`,
        result.sinks,
      );
      this.deps.app.importLayerStyle?.(
        sId,
        buildSimpleStyleJson("point", "#7c3aed", { width: 6, strokeColor: "#ffffff" }),
      );
      if (groupId) this.deps.app.moveLayersToGroup?.([rId, sId], groupId);

      this.deps.mapController.setFlowTrack("dem_runoff", result.flowLines.features, "stream");
      this.deps.mapController.startAnimation();

      this.latestDemFlow = result;
      this.setStatus(
        `DEM Runoff Simulation: ${result.corridorCount} runoff corridors & ${result.sinkCount} natural ponding sinks (max acc. ${result.maxAccumulationCells} cells).`,
      );
      return result;
    } finally {
      this.busyMessage = "";
      this.notify();
    }
  }

  /**
   * Launch Coupled 14-Day Fortnightly Water Balance Animation (2D or 3D-extruded MWS!).
   */
  async startFortnightlyWbAnimation(metric = "RunOff", extrude3d = false): Promise<void> {
    if (!this.activeBlock) {
      const synced = await this.syncBlockToView();
      if (!synced) throw new Error("Select a CoRE Stack block first.");
    }
    this.setBusy(`Extracting 14-day fortnightly ${metric} time series…`);
    try {
      const { features } = await this.ensureBlockVectorFeatures("water_balance_fortnightly_vector", {
        addToMap: false,
      });
      if (features.length === 0) {
        throw new Error("Fortnightly Water Balance layer is not published for this block.");
      }
      const series = extractFortnightlyWaterBalanceSeries(features, metric, 52);
      const groupId = ensureCoreStackGroup(this.deps.app, "CoRE Stack — Time-Series");
      const layerId = this.deps.app.addGeoJsonLayer(
        `Fortnightly ${metric} (${series.steps[0]?.date.slice(0, 4)}–${series.steps[series.steps.length - 1]?.date.slice(0, 4)})`,
        series.featureCollection,
      );
      if (groupId) this.deps.app.moveLayersToGroup?.([layerId], groupId);

      this.deps.mapController.configureFortnightlySeries(layerId, series, extrude3d);
      this.deps.mapController.startAnimation();
      if (extrude3d) {
        this.deps.mapController.flyTo3dWatershedView({ bbox: this.activeBlock?.bbox, enable3d: true });
      } else if (this.activeBlock) {
        this.deps.app.fitBounds?.(this.activeBlock.bbox);
      }
      this.studioMode = "hydrograph";
      this.deps.openFloatingStudio();
      this.setStatus(
        `Playing ${series.steps.length} fortnightly ${metric} frames across ${series.featureCount} MWS (${extrude3d ? "3D extruded" : "2D"}).`,
      );
    } finally {
      this.busyMessage = "";
      this.notify();
    }
  }

  /**
   * Launch Seasonal Surface Waterbodies Animation (Kharif → Rabi → Zaid).
   */
  async startWaterbodySeasonAnimation(): Promise<void> {
    if (!this.activeBlock) {
      const synced = await this.syncBlockToView();
      if (!synced) throw new Error("Select a CoRE Stack block first.");
    }
    this.setBusy("Extracting Kharif → Rabi → Zaid surface waterbody seasonal states…");
    try {
      const { features } = await this.ensureBlockVectorFeatures("surface_water_bodies_vector", {
        addToMap: false,
      });
      if (features.length === 0) {
        throw new Error("Surface Water Bodies layer is not published for this block.");
      }
      const series = extractWaterbodySeasonalSeries(features);
      const groupId = ensureCoreStackGroup(this.deps.app, "CoRE Stack — Time-Series");
      const layerId = this.deps.app.addGeoJsonLayer(
        `Seasonal Waterbodies (${series.featureCount} ponds)`,
        series.featureCollection,
      );
      if (groupId) this.deps.app.moveLayersToGroup?.([layerId], groupId);

      this.deps.mapController.configureWaterbodySeasonSeries(layerId, series);
      this.deps.mapController.startAnimation();
      this.studioMode = "waterbodies";
      this.deps.openFloatingStudio();
      this.setStatus(
        `Playing ${series.steps.length} seasonal Kharif/Rabi/Zaid frames across ${series.featureCount} surface waterbodies.`,
      );
    } finally {
      this.busyMessage = "";
      this.notify();
    }
  }

  /**
   * Compute & map the Multi-Layer Micro-Watershed Stress & Opportunity Diagnostic.
   */
  async runStressDiagnostic(): Promise<StressDiagnosticState> {
    if (!this.activeBlock) {
      const synced = await this.syncBlockToView();
      if (!synced) throw new Error("Select a CoRE Stack block first.");
    }
    const block = this.activeBlock!;
    this.setBusy(`Evaluating multi-layer MWS stress & opportunities for ${block.blockLabel}…`);
    try {
      const keys = [
        "change_in_well_depth_vector",
        "water_balance_fortnightly_vector",
        "drought_frequency_vector",
        "cropping_intensity_vector",
        "stage_of_groundwater_extraction_vector",
        "surface_water_bodies_vector",
      ];
      const fetched = await Promise.all(
        keys.map(async (k) => {
          const res = await this.ensureBlockVectorFeatures(k, { addToMap: false }).catch(() => ({
            layerId: null,
            features: [],
          }));
          return [k, res.features] as const;
        }),
      );
      const mapByKey: Record<string, GeoJsonFeatureCollection> = {};
      for (const [k, feats] of fetched) {
        if (feats.length > 0) mapByKey[k] = { type: "FeatureCollection", features: feats };
      }
      if (Object.keys(mapByKey).length === 0) {
        throw new Error("No micro-watershed vector datasets are published for this block.");
      }

      const { featureCollection, summary } = evaluateMwsStressAndOpportunities(mapByKey);
      const groupId = ensureCoreStackGroup(this.deps.app, `CoRE Stack — Analytics`);
      const layerId = this.deps.app.addGeoJsonLayer(
        `Watershed Stress Diagnostic — ${block.blockLabel}`,
        featureCollection,
      );
      this.deps.app.importLayerStyle?.(
        layerId,
        buildFallbackCoreStackStyle("stress_diagnostic", "polygon"),
      );
      if (groupId) this.deps.app.moveLayersToGroup?.([layerId], groupId);
      this.deps.loader.registerSyntheticLayer({
        layerId,
        layerName: `Watershed Stress Diagnostic — ${block.blockLabel}`,
        layerKey: "stress_diagnostic",
        layerType: "vector",
        year: null,
        blockSlug: block.slug,
        itemUrl: "",
        dataHref: "",
        wmsInfo: null,
        reused: false,
      });
      this.deps.app.fitBounds?.(block.bbox);

      this.latestStress = { layerId, summary, featureCollection };
      this.activeTab = "analyze";
      this.setStatus(
        `Stress Diagnostic (${summary.totalMws} MWS): ${summary.tierCounts.Critical} Critical · ${summary.tierCounts.High} High · ${summary.tierCounts.Moderate} Moderate · ${summary.tierCounts.Stable} Stable.`,
      );
      return this.latestStress;
    } finally {
      this.busyMessage = "";
      this.notify();
    }
  }

  /**
   * Compute AOI / GeoEditor-Sketch / Selected-Polygon Landscape & CLART Hectare Breakdown.
   */
  async runAoiBreakdown(
    layerKeys: readonly string[] = ["clart_raster", "land_use_land_cover_raster"],
  ): Promise<AoiRasterBreakdownResult[]> {
    const drawn = this.deps.app.getDrawnFeatures?.() ?? [];
    const selected = this.deps.app.getSelectedFeatures?.() ?? [];
    const aoiFeat =
      drawn.find((f) => f.geometry && (f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon")) ??
      selected.find((f) => f.geometry && (f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon")) ??
      null;
    const aoiGeom: GeoJsonGeometry | null = aoiFeat?.geometry ?? null;
    const bbox =
      (aoiGeom ? geometryBbox(aoiGeom) : null) ??
      this.activeBlock?.bbox ??
      this.deps.app.getViewBounds?.() ??
      null;
    if (!bbox) {
      throw new Error("Select a block, draw an AOI polygon, or select an MWS polygon first.");
    }
    if (!this.activeBlock) {
      const hit = this.deps.client.findEnclosingBlocks((bbox[1] + bbox[3]) / 2, (bbox[0] + bbox[2]) / 2, 1)[0];
      if (hit) await this.selectBlock(hit, { zoom: false });
    }

    this.setBusy("Computing AOI landscape & CLART hectare breakdown via WCS ArcGrid…");
    try {
      const results: AoiRasterBreakdownResult[] = [];
      for (const lk of layerKeys) {
        const grid = await this.fetchRasterGridForKey(lk, bbox, 72, 72).catch(() => null);
        if (!grid) continue;
        results.push(computeAoiLandscapeBreakdown(grid, lk, aoiGeom));
      }
      if (results.length === 0) {
        throw new Error("Could not fetch CLART or LULC rasters for this AOI.");
      }
      this.latestAoiBreakdowns = results;
      this.studioMode = "breakdown";
      this.deps.openFloatingStudio();
      this.setStatus(
        `AOI Breakdown ready across ${results.length} raster layer(s) (${results[0].totalHectares} ha evaluated).`,
      );
      return results;
    } finally {
      this.busyMessage = "";
      this.notify();
    }
  }

  /**
   * Run Programmable or Custom 2-Raster NRM Site Suitability Mapper.
   */
  async runNrmSuitability(
    spec: NrmSuitabilityPreset | { title: string; rules: RasterCriterionRule[] },
  ): Promise<NrmSuitabilityResult> {
    if (!this.activeBlock) {
      const synced = await this.syncBlockToView();
      if (!synced) throw new Error("Select a CoRE Stack block first.");
    }
    const drawn = this.deps.app.getDrawnFeatures?.() ?? [];
    const aoiGeom =
      drawn.find((f) => f.geometry && (f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon"))
        ?.geometry ?? null;
    const bbox = (aoiGeom ? geometryBbox(aoiGeom) : null) ?? this.activeBlock!.bbox;

    this.setBusy(`Mapping NRM suitability: ${spec.title}…`);
    try {
      const gridsByRule: Array<{ grid: RasterGrid; rule: RasterCriterionRule }> = [];
      for (const rule of spec.rules) {
        const grid = await this.fetchRasterGridForKey(rule.layerKey, bbox, 72, 72);
        if (!grid) {
          throw new Error(`Required raster "${rule.layerKey}" is not published for this block.`);
        }
        gridsByRule.push({ grid, rule });
      }

      const res = computeNrmSiteSuitability(spec.title, gridsByRule, aoiGeom);
      const groupId = ensureCoreStackGroup(this.deps.app, "CoRE Stack — Analytics");
      const layerId = this.deps.app.addGeoJsonLayer(
        `NRM Suitability: ${spec.title} (${res.suitableHectares} ha)`,
        res.featureCollection,
      );
      this.deps.app.importLayerStyle?.(
        layerId,
        buildSimpleStyleJson("polygon", "#10b981", { opacity: 0.65, strokeColor: "#065f46" }),
      );
      if (groupId) this.deps.app.moveLayersToGroup?.([layerId], groupId);
      this.deps.app.fitBounds?.(bbox);

      this.latestSuitability = res;
      this.setStatus(
        `${spec.title}: ${res.suitableHectares} ha suitable (${res.suitablePct}% of ${res.evaluatedHectares} ha evaluated).`,
      );
      return res;
    } finally {
      this.busyMessage = "";
      this.notify();
    }
  }

  /**
   * GeoLibre-native Overture Maps rural buildings & roads overlay clipped to an MWS or block.
   */
  async runOvertureOverlay(
    geom: GeoJsonGeometry,
    bbox: [number, number, number, number],
    label: string,
  ): Promise<{ buildingCount: number; roadCount: number }> {
    this.setBusy(`Querying Overture Maps buildings & roads for ${label}…`);
    try {
      const res = await this.deps.loader.overlayOvertureContext(this.deps.app, bbox, geom, label);
      this.latestOvertureCounts = {
        buildingCount: res.buildingCount,
        roadCount: res.roadCount,
        label,
      };
      this.setStatus(
        `Overture Context (${label}): ${res.buildingCount.toLocaleString()} buildings & ${res.roadCount.toLocaleString()} road segments overlaid.`,
      );
      return { buildingCount: res.buildingCount, roadCount: res.roadCount };
    } finally {
      this.busyMessage = "";
      this.notify();
    }
  }

  /**
   * Batch-enrich any loaded GeoJSON vector layer with OLC + DIGIPIN + CS-* codes.
   */
  enrichVectorLayerCodes(layerId: string): {
    targetLayerId: string;
    enrichedCount: number;
    updatedInPlace: boolean;
  } {
    const layers = this.deps.app.listLayers?.() ?? [];
    const target = layers.find((l) => l.id === layerId);
    const features = this.deps.app.getLayerFeatures?.(layerId) ?? [];
    if (!target || features.length === 0) {
      throw new Error("Selected vector layer has no readable GeoJSON features.");
    }
    const { fc, enrichedCount } = enrichFeatureCollectionWithLocationCodes(target.name, features);
    if (this.deps.app.updateGeoJsonLayer && this.deps.app.updateGeoJsonLayer(layerId, fc)) {
      this.setStatus(`Enriched ${enrichedCount} feature(s) in "${target.name}" with OLC, DIGIPIN & CS-* handles.`);
      return { targetLayerId: layerId, enrichedCount, updatedInPlace: true };
    }
    const newId = this.deps.app.addGeoJsonLayer(`${target.name} (CoRE Codes)`, fc);
    this.setStatus(`Created "${target.name} (CoRE Codes)" with ${enrichedCount} enriched feature(s).`);
    return { targetLayerId: newId, enrichedCount, updatedInPlace: false };
  }

  /**
   * Export Printable A4 Gram Sabha Watershed DPR Report (HTML) or Stress CSV.
   */
  exportDprHtml(): string {
    const html = buildWatershedDprHtml({
      block: this.activeBlock,
      location: this.latestInspection
        ? {
            lat: this.latestInspection.lat,
            lon: this.latestInspection.lon,
            olc: this.latestInspection.olc,
            digipin: this.latestInspection.digipin,
            csHandle: this.latestInspection.csHandle,
            utmEpsg: this.latestInspection.utmEpsg,
          }
        : null,
      takeaways: this.latestInspection?.takeaways.bullets,
      stressSummary: this.latestStress?.summary,
      stressFeatures: this.latestStress?.featureCollection.features,
      aoiBreakdowns: this.latestAoiBreakdowns,
      raindrop: this.latestRaindrop,
      mwsInOut: this.latestMwsInOut,
      overtureCounts: this.latestOvertureCounts,
    });
    const slug = this.activeBlock?.block ?? "watershed";
    const filename = `corestack-dpr-${slug}.html`;
    if (this.deps.app.exportTextFile) {
      this.deps.app.exportTextFile(filename, html, {
        description: "CoRE Stack Watershed DPR HTML Report",
        extensions: [".html"],
        mimeType: "text/html",
      });
    } else if (typeof document !== "undefined" && typeof URL !== "undefined") {
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(href);
    }
    this.setStatus(`Exported Watershed DPR report (${filename}).`);
    return filename;
  }

  exportDprCsv(): string {
    const feats = this.latestStress?.featureCollection.features ?? [];
    const csv = buildWatershedDprCsv(feats);
    const slug = this.activeBlock?.block ?? "watershed";
    const filename = `corestack-stress-${slug}.csv`;
    if (this.deps.app.exportTextFile) {
      this.deps.app.exportTextFile(filename, csv, {
        description: "CoRE Stack Watershed Stress Diagnostic CSV",
        extensions: [".csv"],
        mimeType: "text/csv",
      });
    }
    this.setStatus(`Exported Stress Diagnostic CSV (${filename}, ${feats.length} MWS).`);
    return filename;
  }

  /**
   * Resolve a code/coordinate string, focus map, highlight geometry, and sync enclosing block.
   */
  async focusLocationCode(rawInput: string): Promise<ResolvedLocationCode | null> {
    const vb = this.deps.app.getViewBounds?.() ?? null;
    const ref: [number, number] | null = vb ? [(vb[0] + vb[2]) / 2, (vb[1] + vb[3]) / 2] : null;
    const resolved = resolveLocationCode(rawInput, ref);
    if (!resolved) return null;
    this.deps.mapController.highlightAndFocus(resolved.geometry, resolved.bbox);
    const enclosing = this.deps.client.findEnclosingBlocks(resolved.lat, resolved.lon, 1)[0];
    if (enclosing && enclosing.slug !== this.activeBlock?.slug) {
      await this.selectBlock(enclosing, { zoom: false });
    }
    return resolved;
  }

  async loadStacItemRef(ref: StacItemRef, block: StacBlockSummary | null): Promise<LoadedLayerRecord> {
    this.setBusy(`Loading ${ref.title}…`);
    try {
      const rec = await this.deps.loader.loadStacRef(this.deps.app, ref, block, { zoomTo: true });
      this.setStatus(rec.reused ? `Focused existing layer "${rec.layerName}".` : `Loaded "${rec.layerName}".`);
      return rec;
    } finally {
      this.busyMessage = "";
      this.notify();
    }
  }
}
