/**
 * Cloud-Native CoRE Stack STAC Layer Loader, Cartographic Z-Orderer,
 * Official QML Style Applicator, Multi-Year Swipe Launcher & Overture Context Overlay.
 */

import { enrichFeatureCollectionWithLocationCodes } from "./codes-and-fuzzy";
import type {
  GeoJsonFeature,
  GeoJsonFeatureCollection,
  GeoJsonGeometry,
  GeoLibreAppAPI,
  GeoLibreLayerSummary,
} from "./host-api";
import {
  layerCartographicZRank,
  matchBundleToBlockSeries,
  type MethodologyBundle,
} from "./methodologies";
import {
  CoreStackStacClient,
  type CoreStackSettings,
  type ParsedStacItem,
  type StacBlockSummary,
  type StacItemRef,
  type StacLayerSeries,
} from "./stac-client";
import { buildFallbackCoreStackStyle, buildSimpleStyleJson, type StyleGeometryKind } from "./styling";

export interface LoadedLayerRecord {
  layerId: string;
  layerName: string;
  layerKey: string;
  layerType: "raster" | "vector";
  year: string | null;
  blockSlug: string;
  itemUrl: string;
  dataHref: string;
  wmsInfo: { wmsUrl: string; layers: string } | null;
  parsedItem?: ParsedStacItem;
  reused: boolean;
}

export function inferGeometryKindFromFeatures(
  features: readonly GeoJsonFeature[],
): StyleGeometryKind {
  for (const f of features) {
    const gt = String(f.geometry?.type ?? "").toLowerCase();
    if (gt.includes("polygon")) return "polygon";
    if (gt.includes("line")) return "line";
    if (gt.includes("point")) return "point";
  }
  return "polygon";
}

export function formatStacLayerTitle(
  blockLabel: string,
  displayName: string,
  year: string | null,
): string {
  const base = year ? `${displayName} (${year})` : displayName;
  return blockLabel ? `${base} — ${blockLabel}` : base;
}

/**
 * Find the lowest vector/line layer id so new rasters are inserted strictly beneath
 * polygons and drainage lines (solving raster occlusion of vector layers).
 */
export function findLowestVectorLayerId(app: GeoLibreAppAPI): string | undefined {
  const layers = app.listLayers?.() ?? [];
  const firstVec = layers.find(
    (l) => l.type === "geojson" || l.type === "vector" || l.type === "pmtiles",
  );
  return firstVec?.id;
}

export function ensureCoreStackGroup(app: GeoLibreAppAPI, groupName: string): string | null {
  if (!app.addLayerGroup) return null;
  const existing = (app.listLayerGroups?.() ?? []).find((g) => g.name === groupName);
  if (existing) return existing.id;
  return app.addLayerGroup(groupName);
}

export class CoreStackLayerLoader {
  /** Maps GeoLibre layerId -> CoRE Stack metadata for Inspector, Hydrology & Analytics. */
  private registryByLayerId = new Map<string, LoadedLayerRecord>();

  constructor(
    private client: CoreStackStacClient,
    private getSettings: () => CoreStackSettings,
  ) {}

  getRecord(layerId: string): LoadedLayerRecord | undefined {
    return this.registryByLayerId.get(layerId);
  }

  getAllRecords(app?: GeoLibreAppAPI): LoadedLayerRecord[] {
    if (app?.listLayers) {
      const liveIds = new Set(app.listLayers().map((l) => l.id));
      for (const id of Array.from(this.registryByLayerId.keys())) {
        if (!liveIds.has(id)) this.registryByLayerId.delete(id);
      }
    }
    return Array.from(this.registryByLayerId.values());
  }

  findLoadedLayerForSeries(
    app: GeoLibreAppAPI,
    block: StacBlockSummary | null,
    layerKey: string,
    year: string | null = null,
  ): GeoLibreLayerSummary | null {
    const live = app.listLayers?.() ?? [];
    for (const layer of live) {
      const rec = this.registryByLayerId.get(layer.id);
      if (
        rec &&
        rec.layerKey === layerKey &&
        (!block || rec.blockSlug === block.slug) &&
        (year === null || rec.year === year)
      ) {
        return layer;
      }
    }
    return null;
  }

  registerSyntheticLayer(record: LoadedLayerRecord): void {
    this.registryByLayerId.set(record.layerId, record);
  }

  async loadStacRef(
    app: GeoLibreAppAPI,
    ref: StacItemRef,
    block: StacBlockSummary | null,
    options?: {
      forceReload?: boolean;
      clipBbox?: [number, number, number, number] | null;
      opacity?: number;
      zoomTo?: boolean;
      signal?: AbortSignal;
      fetchImpl?: typeof globalThis.fetch;
    },
  ): Promise<LoadedLayerRecord> {
    const existing = !options?.forceReload
      ? this.findLoadedLayerForSeries(app, block, ref.layerKey, ref.year)
      : null;
    if (existing) {
      const rec = this.registryByLayerId.get(existing.id)!;
      this.client.recordActivity({
        action: "reused_map",
        label: existing.name,
        layerKey: ref.layerKey,
        scope: block?.blockLabel ?? "Pan-India",
        sizeBytes: 0,
        url: ref.href,
      });
      return { ...rec, reused: true };
    }

    const item = await this.client.fetchStacItem(app, ref.href, {
      forceRefresh: options?.forceReload,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    });
    if (!item.dataHref) {
      throw new Error(`STAC item "${ref.title}" has no direct loadable data asset URL.`);
    }

    const layerName = formatStacLayerTitle(
      block?.blockLabel ?? "",
      ref.title.replace(/\s*\(\d{4}(?:-\d{4})?\)$/, ""),
      ref.year,
    );
    const groupName = block ? `CoRE Stack — ${block.blockLabel}` : "CoRE Stack — Pan-India";
    const groupId = ensureCoreStackGroup(app, groupName);

    let layerId = "";
    if (item.isRaster) {
      const beforeLayerId = findLowestVectorLayerId(app);
      const bounds = item.bbox ?? block?.bbox ?? [68.0, 6.5, 97.5, 37.5];
      if (item.wmsInfo) {
        const wmsOriginPort = (() => {
          try {
            return new URL(item.wmsInfo.wmsUrl).port;
          } catch {
            return "";
          }
        })();
        // GeoServer :8443 serves WMS GetMap directly with Access-Control-Allow-Origin: *,
        // whereas GeoLibre's web WMS proxy rejects non-standard ports (502). Using addTileLayer
        // with MapLibre's native {bbox-epsg-3857} template loads tiles directly with zero errors!
        const directWmsUrl =
          `${item.wmsInfo.wmsUrl}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap` +
          `&LAYERS=${encodeURIComponent(item.wmsInfo.layers)}` +
          `&STYLES=&FORMAT=image%2Fpng&TRANSPARENT=true&SRS=EPSG%3A3857` +
          `&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256`;
        if (wmsOriginPort && wmsOriginPort !== "443" && wmsOriginPort !== "80" && app.addTileLayer) {
          layerId = app.addTileLayer(layerName, directWmsUrl, {
            tileSize: 256,
            opacity: options?.opacity ?? 0.78,
            bounds,
            attribution: "CoRE Stack (core-stack.org) · CC-BY-4.0",
            beforeLayerId,
          });
        } else if (app.addWmsLayer) {
          layerId = app.addWmsLayer(layerName, {
            url: item.wmsInfo.wmsUrl,
            layers: item.wmsInfo.layers,
            transparent: true,
            opacity: options?.opacity ?? 0.78,
            bounds,
            attribution: "CoRE Stack (core-stack.org) · CC-BY-4.0",
            beforeLayerId,
          });
        } else if (app.addTileLayer) {
          layerId = app.addTileLayer(layerName, directWmsUrl, {
            tileSize: 256,
            opacity: options?.opacity ?? 0.78,
            bounds,
            attribution: "CoRE Stack (core-stack.org) · CC-BY-4.0",
            beforeLayerId,
          });
        } else {
          throw new Error("This GeoLibre build does not expose addTileLayer or addWmsLayer.");
        }
        this.client.recordActivity({
          action: "downloaded",
          label: layerName,
          layerKey: ref.layerKey,
          scope: block?.blockLabel ?? "Pan-India",
          sizeBytes: 0,
          url: item.wmsInfo.wmsUrl,
        });
      } else if (app.addCogLayer) {
        layerId = await app.addCogLayer(layerName, item.dataHref, {
          opacity: options?.opacity ?? 0.8,
          zoomTo: options?.zoomTo ?? false,
          beforeLayerId,
        });
        this.client.recordActivity({
          action: "downloaded",
          label: layerName,
          layerKey: ref.layerKey,
          scope: block?.blockLabel ?? "Pan-India",
          sizeBytes: 0,
          url: item.dataHref,
        });
      } else {
        throw new Error("This GeoLibre build does not expose addWmsLayer or addCogLayer.");
      }
    } else {
      const fc = await this.fetchVectorFeatureCollection(app, item, ref.layerKey, block, {
        forceReload: options?.forceReload,
        clipBbox: options?.clipBbox,
        signal: options?.signal,
        fetchImpl: options?.fetchImpl,
      });
      layerId = app.addGeoJsonLayer(layerName, fc, item.dataHref);

      // Apply official CoRE Stack QGIS .qml style via GeoLibre's importLayerStyle, with crisp fallback
      let styled = false;
      if (item.styleHref && app.importLayerStyle) {
        const qml = await this.client.fetchQmlStyle(app, item.styleHref, {
          signal: options?.signal,
          fetchImpl: options?.fetchImpl,
        });
        if (qml) {
          const res = app.importLayerStyle(layerId, qml);
          styled = Boolean(res?.ok);
        }
      }
      if (!styled && app.importLayerStyle) {
        const geomKind = inferGeometryKindFromFeatures(fc.features);
        app.importLayerStyle(layerId, buildFallbackCoreStackStyle(ref.layerKey, geomKind));
      }
    }

    if (groupId && layerId) {
      app.moveLayersToGroup?.([layerId], groupId);
    }
    if (options?.zoomTo && (item.bbox ?? block?.bbox)) {
      app.fitBounds?.(item.bbox ?? block!.bbox);
    }

    const record: LoadedLayerRecord = {
      layerId,
      layerName,
      layerKey: ref.layerKey,
      layerType: item.isRaster ? "raster" : "vector",
      year: ref.year,
      blockSlug: block?.slug ?? "",
      itemUrl: ref.href,
      dataHref: item.dataHref,
      wmsInfo: item.wmsInfo,
      parsedItem: item,
      reused: false,
    };
    this.registryByLayerId.set(layerId, record);
    return record;
  }

  async fetchVectorFeatureCollection(
    app: GeoLibreAppAPI,
    item: ParsedStacItem,
    layerKey: string,
    block: StacBlockSummary | null,
    options?: {
      forceReload?: boolean;
      clipBbox?: [number, number, number, number] | null;
      signal?: AbortSignal;
      fetchImpl?: typeof globalThis.fetch;
    },
  ): Promise<GeoJsonFeatureCollection> {
    let fetchUrl = item.dataHref;
    const settings = this.getSettings();
    const bbox = options?.clipBbox ?? (settings.clipVectorsToViewport ? app.getViewBounds?.() : null);
    if (bbox && fetchUrl.toLowerCase().includes("service=wfs")) {
      const u = new URL(fetchUrl);
      u.searchParams.set(
        "bbox",
        `${bbox[0].toFixed(4)},${bbox[1].toFixed(4)},${bbox[2].toFixed(4)},${bbox[3].toFixed(4)},EPSG:4326`,
      );
      u.searchParams.set("srsName", "EPSG:4326");
      fetchUrl = u.toString();
    }

    const cached = !options?.forceReload
      ? this.client.getCachedVector(fetchUrl) ?? this.client.getCachedVector(item.dataHref)
      : undefined;
    if (cached) {
      this.client.recordActivity({
        action: "memory_cache",
        label: item.title || layerKey,
        layerKey,
        scope: block?.blockLabel ?? "Pan-India",
        sizeBytes: cached.bytes,
        url: fetchUrl,
      });
      return cached.fc;
    }

    const { text, bytes } = await this.client.fetchText(app, fetchUrl, {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    });
    const raw = JSON.parse(text) as GeoJsonFeatureCollection;
    const features = Array.isArray(raw?.features) ? raw.features : [];
    const fc: GeoJsonFeatureCollection = settings.enrichCodesOnLoad
      ? enrichFeatureCollectionWithLocationCodes(layerKey, features).fc
      : { type: "FeatureCollection", features };

    this.client.setCachedVector(fetchUrl, fc, bytes);
    this.client.recordActivity({
      action: "downloaded",
      label: item.title || layerKey,
      layerKey,
      scope: block?.blockLabel ?? "Pan-India",
      sizeBytes: bytes,
      url: fetchUrl,
    });
    return fc;
  }

  async loadMethodologyBundle(
    app: GeoLibreAppAPI,
    bundle: MethodologyBundle,
    block: StacBlockSummary,
    blockSeries: readonly StacLayerSeries[],
    options?: {
      forceReload?: boolean;
      onProgress?: (step: number, total: number, label: string) => void;
      signal?: AbortSignal;
      fetchImpl?: typeof globalThis.fetch;
    },
  ): Promise<{ loaded: LoadedLayerRecord[]; missing: string[]; failed: Array<{ key: string; error: string }> }> {
    const { matched, missing } = matchBundleToBlockSeries(bundle, blockSeries);
    // Ensure rasters load bottom-up first, then polygons, then lines, then points
    const ordered = [...matched].sort(
      (a, b) =>
        layerCartographicZRank(a.layerKey, a.layerType) -
        layerCartographicZRank(b.layerKey, b.layerType),
    );
    const loaded: LoadedLayerRecord[] = [];
    const failed: Array<{ key: string; error: string }> = [];

    for (let i = 0; i < ordered.length; i += 1) {
      const series = ordered[i];
      options?.onProgress?.(i + 1, ordered.length, series.displayName);
      try {
        const rec = await this.loadStacRef(app, series.latestItem, block, {
          forceReload: options?.forceReload,
          zoomTo: false,
          signal: options?.signal,
          fetchImpl: options?.fetchImpl,
        });
        loaded.push(rec);
      } catch (err) {
        failed.push({
          key: series.layerKey,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    app.fitBounds?.(block.bbox);
    return { loaded, missing, failed };
  }

  /**
   * GeoLibre-native 1-click Split Swipe comparison (e.g. LULC 2017 vs LULC 2023).
   */
  async launchSwipeComparison(
    app: GeoLibreAppAPI,
    leftRef: StacItemRef,
    rightRef: StacItemRef,
    block: StacBlockSummary | null,
    options?: { signal?: AbortSignal; fetchImpl?: typeof globalThis.fetch },
  ): Promise<{ left: LoadedLayerRecord; right: LoadedLayerRecord; swipeActivated: boolean }> {
    const left = await this.loadStacRef(app, leftRef, block, {
      opacity: 0.92,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    });
    const right = await this.loadStacRef(app, rightRef, block, {
      opacity: 0.92,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    });
    if (block) app.fitBounds?.(block.bbox);
    const swipeActivated =
      (await app.activatePlugin?.("maplibre-gl-swipe", {
        orientation: "vertical",
        position: 50,
        collapsed: false,
        active: true,
        leftLayers: [left.layerId],
        rightLayers: [right.layerId],
      })) ?? false;
    return { left, right, swipeActivated };
  }

  /**
   * GeoLibre-native Overture Maps rural homesteads & roads overlay clipped to a Micro-Watershed
   * or village polygon — instant community infrastructure context for NRM planning.
   */
  async overlayOvertureContext(
    app: GeoLibreAppAPI,
    bbox: [number, number, number, number],
    filterGeometry: GeoJsonGeometry,
    label: string,
    signal?: AbortSignal,
  ): Promise<{
    buildingCount: number;
    roadCount: number;
    buildingsLayerId: string | null;
    roadsLayerId: string | null;
  }> {
    if (!app.queryOvertureFeatures) {
      throw new Error("Overture Maps query API is not available in this GeoLibre build.");
    }
    const groupId = ensureCoreStackGroup(app, `CoRE Stack — Overture Context`);
    const [bRes, rRes] = await Promise.all([
      app
        .queryOvertureFeatures({
          theme: "buildings",
          sourceLayer: "building",
          bbox,
          zoom: 14,
          maxFeatures: 5000,
          filterGeometry,
          filterMode: "centroid-within",
          signal,
        })
        .catch(() => null),
      app
        .queryOvertureFeatures({
          theme: "transportation",
          sourceLayer: "segment",
          bbox,
          zoom: 14,
          maxFeatures: 4000,
          filterGeometry,
          filterMode: "intersects",
          signal,
        })
        .catch(() => null),
    ]);

    let buildingsLayerId: string | null = null;
    let roadsLayerId: string | null = null;
    const buildingCount = bRes?.data?.features?.length ?? 0;
    const roadCount = rRes?.data?.features?.length ?? 0;

    if (bRes && buildingCount > 0) {
      buildingsLayerId = app.addGeoJsonLayer(`Overture Buildings — ${label}`, bRes.data);
      app.importLayerStyle?.(
        buildingsLayerId,
        buildSimpleStyleJson("polygon", "#f59e0b", { opacity: 0.78, strokeColor: "#78350f" }),
      );
      if (groupId) app.moveLayersToGroup?.([buildingsLayerId], groupId);
    }
    if (rRes && roadCount > 0) {
      roadsLayerId = app.addGeoJsonLayer(`Overture Roads — ${label}`, rRes.data);
      app.importLayerStyle?.(
        roadsLayerId,
        buildSimpleStyleJson("line", "#e11d48", { width: 2.0, opacity: 0.88 }),
      );
      if (groupId) app.moveLayersToGroup?.([roadsLayerId], groupId);
    }
    return { buildingCount, roadCount, buildingsLayerId, roadsLayerId };
  }
}
