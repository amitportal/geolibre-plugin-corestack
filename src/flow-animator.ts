/**
 * Coordinated 60 FPS Water-Flow Particle Animator, Map Highlight & Profile Hover Overlay,
 * Coupled Hydrological Time-Series Playback, Native GeoLibre Time Slider Adapter,
 * and 3D Ridge-to-Valley Watershed Camera Framing.
 */

import {
  getStyleMap,
  type ControlMap,
  type ControlMapClickEvent,
  type GeoJsonFeature,
  type GeoJsonFeatureCollection,
  type GeoJsonGeometry,
  type GeoJsonPoint,
  type GeoLibreAppAPI,
} from "./host-api";
import {
  buildFortnightlyFrameStyleJson,
  buildWaterbodySeasonFrameStyleJson,
} from "./styling";
import {
  extractLinestrings,
  type FortnightlyWbSeries,
  type WaterbodySeasonalSeries,
} from "./water-flow";

const HIGHLIGHT_SOURCE = "gl-corestack-highlight-src";
const HIGHLIGHT_FILL = "gl-corestack-highlight-fill";
const HIGHLIGHT_LINE = "gl-corestack-highlight-line";
const HIGHLIGHT_POINT = "gl-corestack-highlight-pt";
const HOVER_SOURCE = "gl-corestack-hover-src";
const HOVER_HALO = "gl-corestack-hover-halo";
const HOVER_DOT = "gl-corestack-hover-dot";
const FLOW_PARTICLE_SOURCE = "gl-corestack-flow-particles-src";
const FLOW_PARTICLE_HALO = "gl-corestack-flow-particles-halo";
const FLOW_PARTICLE_CORE = "gl-corestack-flow-particles-core";
const FLOW_NATIVE_REG_ID = "gl-corestack-live-water-flow";

const EMPTY_FC: GeoJsonFeatureCollection = { type: "FeatureCollection", features: [] };

export type FlowChannelKind = "stream" | "river" | "canal" | "raindrop" | "mws_link";

interface AnimatedSegment {
  coords: [number, number][];
  cumDist: number[];
  totalDist: number;
  kind: FlowChannelKind;
  order: number;
  dropletCount: number;
  color: string;
  haloColor: string;
  radius: number;
}

export type ActiveTimeSeriesState =
  | { kind: "none" }
  | {
      kind: "fortnightly_wb";
      layerId: string;
      series: FortnightlyWbSeries;
      frameIndex: number;
      extrude3d: boolean;
    }
  | {
      kind: "waterbody_season";
      layerId: string;
      series: WaterbodySeasonalSeries;
      frameIndex: number;
    };

export type MapClickMode = "off" | "inspect" | "raindrop" | "mws_inout";

function interpolateAlongPolyline(
  coords: readonly [number, number][],
  cumDist: readonly number[],
  targetDist: number,
): [number, number] {
  const n = coords.length;
  if (n === 0) return [0, 0];
  if (n === 1 || targetDist <= 0) return coords[0];
  const total = cumDist[n - 1];
  if (targetDist >= total) return coords[n - 1];

  let lo = 0;
  let hi = n - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cumDist[mid] <= targetDist) lo = mid;
    else hi = mid;
  }
  const segLen = Math.max(1e-12, cumDist[hi] - cumDist[lo]);
  const t = (targetDist - cumDist[lo]) / segLen;
  return [
    coords[lo][0] + t * (coords[hi][0] - coords[lo][0]),
    coords[lo][1] + t * (coords[hi][1] - coords[lo][1]),
  ];
}

function channelPalette(kind: FlowChannelKind, order: number): { color: string; halo: string; radius: number } {
  if (kind === "raindrop") return { color: "#fef08a", halo: "#f59e0b", radius: 4.8 };
  if (kind === "river") return { color: "#e0f2fe", halo: "#1d4ed8", radius: 4.4 };
  if (kind === "canal") return { color: "#f3e8ff", halo: "#7c3aed", radius: 4.0 };
  if (kind === "mws_link") return { color: "#a5f3fc", halo: "#0891b2", radius: 4.4 };
  if (order >= 5) return { color: "#e0f2fe", halo: "#1e3a8a", radius: 4.2 };
  if (order >= 3) return { color: "#bae6fd", halo: "#0284c7", radius: 3.6 };
  return { color: "#7dd3fc", halo: "#0369a1", radius: 2.8 };
}

export class CoreStackMapController {
  private map: ControlMap | null = null;
  private unsubBasemap: (() => void) | null = null;
  private activeHighlight: GeoJsonGeometry | null = null;
  private hoverPoint: { lon: number; lat: number; label: string } | null = null;
  private clickMode: MapClickMode = "off";
  private clickHandlers = new Set<(lng: number, lat: number, mode: MapClickMode) => void>();
  private stateListeners = new Set<() => void>();

  // 60 FPS flowing water particles
  private flowTracks = new Map<string, AnimatedSegment[]>();
  private playing = false;
  private speedMultiplier = 1.25;
  private pulseFactor = 1.0;
  private phase = 0;
  private flowOpacity = 0.94;
  private flowVisible = true;
  private rafId: number | null = null;
  private lastTickMs = 0;
  private seriesAccumMs = 0;
  private externalLayerRegistered = false;

  // Coupled Hydrological Time-Series state
  private timeSeries: ActiveTimeSeriesState = { kind: "none" };
  private unbindTemporal: (() => void) | null = null;

  constructor(private app: GeoLibreAppAPI) {}

  subscribe(listener: () => void): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  private notify(): void {
    for (const fn of this.stateListeners) fn();
  }

  onMapClick(handler: (lng: number, lat: number, mode: MapClickMode) => void): () => void {
    this.clickHandlers.add(handler);
    return () => this.clickHandlers.delete(handler);
  }

  getClickMode(): MapClickMode {
    return this.clickMode;
  }

  setClickMode(mode: MapClickMode): void {
    this.clickMode = mode;
    this.notify();
  }

  isPlaying(): boolean {
    return this.playing;
  }

  getSpeed(): number {
    return this.speedMultiplier;
  }

  setSpeed(mult: number): void {
    this.speedMultiplier = Math.max(0.25, Math.min(5, mult));
    this.notify();
  }

  getPulseFactor(): number {
    return this.pulseFactor;
  }

  getFlowTrackCount(): number {
    let n = 0;
    for (const segs of this.flowTracks.values()) n += segs.length;
    return n;
  }

  getTimeSeriesState(): ActiveTimeSeriesState {
    return this.timeSeries;
  }

  mount(): void {
    this.attachToCurrentMap();
    this.unsubBasemap = this.app.onBasemapChange?.(() => {
      this.syncHighlight();
      this.syncHover();
      this.renderParticlesFrame();
    }) ?? null;
  }

  unmount(): void {
    this.stopAnimation();
    this.unbindTimeSlider();
    this.unsubBasemap?.();
    this.unsubBasemap = null;
    this.detachFromMap();
    this.flowTracks.clear();
    this.activeHighlight = null;
    this.hoverPoint = null;
    this.timeSeries = { kind: "none" };
  }

  highlightAndFocus(geometry: GeoJsonGeometry | null, bbox?: [number, number, number, number]): void {
    this.activeHighlight = geometry;
    this.syncHighlight();
    if (bbox) this.app.fitBounds?.(bbox);
  }

  clearHighlight(): void {
    this.activeHighlight = null;
    this.syncHighlight();
  }

  setProfileHoverPoint(lon: number | null, lat: number | null, label = ""): void {
    this.hoverPoint =
      lon !== null && lat !== null && Number.isFinite(lon) && Number.isFinite(lat)
        ? { lon, lat, label }
        : null;
    this.syncHover();
  }

  /**
   * Register polyline features into the 60 FPS GPU droplet animator.
   */
  setFlowTrack(
    trackId: string,
    features: readonly GeoJsonFeature[],
    kind: FlowChannelKind,
  ): number {
    const segs: AnimatedSegment[] = [];
    // Cap total animated segments to keep 60 FPS butter-smooth even on dense blocks
    const maxSegs = kind === "stream" ? 650 : 250;
    for (const feat of features) {
      if (segs.length >= maxSegs) break;
      const props = feat.properties ?? {};
      const orderRaw = Number(props.ORDER ?? props.order ?? props.stream_order ?? 1);
      const order = Number.isFinite(orderRaw) ? Math.round(orderRaw) : 1;
      const pal = channelPalette(kind, order);
      for (const line of extractLinestrings(feat.geometry)) {
        if (segs.length >= maxSegs) break;
        const cumDist: number[] = [0];
        let acc = 0;
        for (let i = 1; i < line.length; i += 1) {
          acc += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
          cumDist.push(acc);
        }
        if (acc < 1e-6) continue;
        const dropletCount = Math.max(1, Math.min(8, Math.ceil(acc / 0.008)));
        segs.push({
          coords: line,
          cumDist,
          totalDist: acc,
          kind,
          order,
          dropletCount,
          color: pal.color,
          haloColor: pal.halo,
          radius: pal.radius,
        });
      }
    }
    if (segs.length > 0) this.flowTracks.set(trackId, segs);
    else this.flowTracks.delete(trackId);

    this.ensureFlowRegistration();
    this.renderParticlesFrame();
    this.notify();
    return segs.length;
  }

  clearFlowTrack(trackId: string): void {
    this.flowTracks.delete(trackId);
    this.renderParticlesFrame();
    this.notify();
  }

  clearAllFlowTracks(): void {
    this.flowTracks.clear();
    this.renderParticlesFrame();
    this.notify();
  }

  configureFortnightlySeries(layerId: string, series: FortnightlyWbSeries, extrude3d = false): void {
    this.unbindTimeSlider();
    this.timeSeries = {
      kind: "fortnightly_wb",
      layerId,
      series,
      frameIndex: 0,
      extrude3d,
    };
    this.setTimeSeriesFrame(0);
    this.notify();
  }

  configureWaterbodySeasonSeries(layerId: string, series: WaterbodySeasonalSeries): void {
    this.unbindTimeSlider();
    this.timeSeries = {
      kind: "waterbody_season",
      layerId,
      series,
      frameIndex: 0,
    };
    this.setTimeSeriesFrame(0);
    this.notify();
  }

  setFortnightlyExtrude3d(enabled: boolean): void {
    if (this.timeSeries.kind !== "fortnightly_wb") return;
    this.timeSeries.extrude3d = enabled;
    this.setTimeSeriesFrame(this.timeSeries.frameIndex);
  }

  setTimeSeriesFrame(index: number): void {
    if (this.timeSeries.kind === "fortnightly_wb") {
      const steps = this.timeSeries.series.steps;
      if (steps.length === 0) return;
      const clamped = Math.max(0, Math.min(steps.length - 1, Math.round(index)));
      this.timeSeries.frameIndex = clamped;
      const step = steps[clamped];
      this.pulseFactor = step.pulseFactor;
      const styleJson = buildFortnightlyFrameStyleJson(
        step.colName,
        this.timeSeries.series.breaks,
        this.timeSeries.series.diverging,
        this.timeSeries.extrude3d,
      );
      this.app.importLayerStyle?.(this.timeSeries.layerId, styleJson);
      this.notify();
    } else if (this.timeSeries.kind === "waterbody_season") {
      const steps = this.timeSeries.series.steps;
      if (steps.length === 0) return;
      const clamped = Math.max(0, Math.min(steps.length - 1, Math.round(index)));
      this.timeSeries.frameIndex = clamped;
      const step = steps[clamped];
      this.pulseFactor = step.pulseFactor;
      const styleJson = buildWaterbodySeasonFrameStyleJson(step.colName);
      this.app.importLayerStyle?.(this.timeSeries.layerId, styleJson);
      this.notify();
    }
  }

  stepTimeSeries(delta: number): void {
    if (this.timeSeries.kind === "fortnightly_wb") {
      const n = this.timeSeries.series.steps.length;
      if (n > 0) this.setTimeSeriesFrame((this.timeSeries.frameIndex + delta + n) % n);
    } else if (this.timeSeries.kind === "waterbody_season") {
      const n = this.timeSeries.series.steps.length;
      if (n > 0) this.setTimeSeriesFrame((this.timeSeries.frameIndex + delta + n) % n);
    } else {
      this.phase = (this.phase + 0.12 * Math.sign(delta || 1) + 1) % 1;
      this.renderParticlesFrame();
    }
  }

  /**
   * Bind the active hydrological time series directly to GeoLibre's native Time Slider dock.
   */
  bindToGeoLibreTimeSlider(): boolean {
    if (!this.app.registerTemporalLayer) return false;
    this.unbindTimeSlider();

    if (this.timeSeries.kind === "fortnightly_wb") {
      const { layerId, series } = this.timeSeries;
      const dates = series.steps.map((s) => s.date);
      const timestamps = dates.map((d) => new Date(d).getTime());
      this.unbindTemporal = this.app.registerTemporalLayer(
        layerId,
        {
          dimension: "fortnight",
          getTimeValues: () => dates,
          setTime: (date) => {
            const target = date.getTime();
            let best = 0;
            let bestD = Infinity;
            for (let i = 0; i < timestamps.length; i += 1) {
              const d = Math.abs(timestamps[i] - target);
              if (d < bestD) {
                bestD = d;
                best = i;
              }
            }
            this.setTimeSeriesFrame(best);
          },
        },
        { bind: true },
      );
      return true;
    }

    if (this.timeSeries.kind === "waterbody_season") {
      const { layerId, series } = this.timeSeries;
      const dates = series.steps.map((s) => s.isoDate);
      const timestamps = dates.map((d) => new Date(d).getTime());
      this.unbindTemporal = this.app.registerTemporalLayer(
        layerId,
        {
          dimension: "season",
          getTimeValues: () => dates,
          setTime: (date) => {
            const target = date.getTime();
            let best = 0;
            let bestD = Infinity;
            for (let i = 0; i < timestamps.length; i += 1) {
              const d = Math.abs(timestamps[i] - target);
              if (d < bestD) {
                bestD = d;
                best = i;
              }
            }
            this.setTimeSeriesFrame(best);
          },
        },
        { bind: true },
      );
      return true;
    }

    return false;
  }

  unbindTimeSlider(): void {
    this.unbindTemporal?.();
    this.unbindTemporal = null;
  }

  startAnimation(): void {
    if (this.playing) return;
    this.playing = true;
    this.lastTickMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    this.seriesAccumMs = 0;
    this.scheduleNextFrame();
    this.notify();
  }

  stopAnimation(): void {
    this.playing = false;
    if (this.rafId !== null && typeof cancelAnimationFrame !== "undefined") {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.notify();
  }

  toggleAnimation(): boolean {
    if (this.playing) this.stopAnimation();
    else this.startAnimation();
    return this.playing;
  }

  /**
   * GeoLibre 3D Ridge-to-Valley Watershed Perspective:
   * Enables 3D DEM terrain and tilts the camera toward the watershed / flow vector.
   */
  flyTo3dWatershedView(options?: {
    bbox?: [number, number, number, number];
    fromPoint?: [number, number];
    toPoint?: [number, number];
    enable3d?: boolean;
    pitch?: number;
    bearing?: number;
  }): boolean {
    const map = getStyleMap(this.app);
    const currently3d = (map?.getPitch?.() ?? 0) > 10 || (this.app.isTerrainEnabled?.() ?? false);
    const enable = options?.enable3d ?? !currently3d;
    this.app.setTerrainEnabled?.(enable);
    this.app.setBuiltInMapControlVisible?.("terrain", enable);

    if (options?.bbox) this.app.fitBounds?.(options.bbox);

    let bearing = options?.bearing ?? -20;
    if (options?.bearing === undefined && options?.fromPoint && options?.toPoint) {
      const dx = options.toPoint[0] - options.fromPoint[0];
      const dy = options.toPoint[1] - options.fromPoint[1];
      if (Math.hypot(dx, dy) > 1e-6) {
        bearing = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
      }
    }
    map?.easeTo?.({
      pitch: enable ? (options?.pitch ?? 58) : 0,
      bearing: enable ? bearing : 0,
      duration: 900,
    });
    this.notify();
    return enable;
  }

  private scheduleNextFrame(): void {
    if (!this.playing || typeof requestAnimationFrame === "undefined") return;
    this.rafId = requestAnimationFrame((now) => {
      this.rafId = null;
      if (!this.playing) return;
      const dtMs = Math.min(120, Math.max(0, now - this.lastTickMs));
      this.lastTickMs = now;

      // Advance droplet flow phase smoothly at ~30-60 FPS
      const deltaPhase = (dtMs / 1000) * 0.28 * this.speedMultiplier * this.pulseFactor;
      this.phase = (this.phase + deltaPhase) % 1;
      if (this.flowTracks.size > 0 && this.flowVisible) {
        this.renderParticlesFrame();
      }

      // Advance coupled hydrological time-series frame cleanly every ~850 ms / speed
      if (this.timeSeries.kind !== "none") {
        this.seriesAccumMs += dtMs;
        const stepIntervalMs = Math.max(240, 850 / this.speedMultiplier);
        if (this.seriesAccumMs >= stepIntervalMs) {
          this.seriesAccumMs = 0;
          this.stepTimeSeries(1);
        }
      }
      this.scheduleNextFrame();
    });
  }

  private onStyleLoad = (): void => {
    this.syncHighlight();
    this.syncHover();
    this.renderParticlesFrame();
  };

  private onClick = (event: ControlMapClickEvent): void => {
    if (this.clickMode === "off" || !event?.lngLat) return;
    if (this.app.getActiveMapTool?.()) return;
    const { lng, lat } = event.lngLat;
    for (const fn of this.clickHandlers) {
      fn(lng, lat, this.clickMode);
    }
  };

  private attachToCurrentMap(): void {
    const next = getStyleMap(this.app);
    if (next === this.map) return;
    this.detachFromMap();
    this.map = next;
    if (!this.map) return;
    this.map.on?.("style.load", this.onStyleLoad);
    this.map.on?.("click", this.onClick);
    this.syncHighlight();
    this.syncHover();
    this.renderParticlesFrame();
  }

  private detachFromMap(): void {
    if (this.externalLayerRegistered) {
      this.app.unregisterExternalNativeLayer?.(FLOW_NATIVE_REG_ID);
      this.externalLayerRegistered = false;
    }
    if (!this.map) return;
    this.map.off?.("style.load", this.onStyleLoad);
    this.map.off?.("click", this.onClick);
    for (const id of [
      FLOW_PARTICLE_CORE,
      FLOW_PARTICLE_HALO,
      HOVER_DOT,
      HOVER_HALO,
      HIGHLIGHT_POINT,
      HIGHLIGHT_LINE,
      HIGHLIGHT_FILL,
    ]) {
      try {
        if (this.map.getLayer?.(id)) this.map.removeLayer?.(id);
      } catch {
        // Ignore teardown errors
      }
    }
    for (const src of [FLOW_PARTICLE_SOURCE, HOVER_SOURCE, HIGHLIGHT_SOURCE]) {
      try {
        if (this.map.getSource?.(src)) this.map.removeSource?.(src);
      } catch {
        // Ignore teardown errors
      }
    }
    this.map = null;
  }

  private ensureHighlightLayers(map: ControlMap): boolean {
    if (map.isStyleLoaded && !map.isStyleLoaded()) return false;
    try {
      if (!map.getSource?.(HIGHLIGHT_SOURCE)) {
        map.addSource?.(HIGHLIGHT_SOURCE, { type: "geojson", data: EMPTY_FC });
      }
      if (!map.getLayer?.(HIGHLIGHT_FILL)) {
        map.addLayer?.({
          id: HIGHLIGHT_FILL,
          type: "fill",
          source: HIGHLIGHT_SOURCE,
          filter: ["in", ["geometry-type"], ["literal", ["Polygon", "MultiPolygon"]]],
          paint: { "fill-color": "#0ea5e9", "fill-opacity": 0.18 },
        });
      }
      if (!map.getLayer?.(HIGHLIGHT_LINE)) {
        map.addLayer?.({
          id: HIGHLIGHT_LINE,
          type: "line",
          source: HIGHLIGHT_SOURCE,
          filter: [
            "in",
            ["geometry-type"],
            ["literal", ["Polygon", "MultiPolygon", "LineString", "MultiLineString"]],
          ],
          paint: { "line-color": "#f59e0b", "line-width": 2.8 },
        });
      }
      if (!map.getLayer?.(HIGHLIGHT_POINT)) {
        map.addLayer?.({
          id: HIGHLIGHT_POINT,
          type: "circle",
          source: HIGHLIGHT_SOURCE,
          filter: ["==", ["geometry-type"], "Point"],
          paint: {
            "circle-radius": 7,
            "circle-color": "#0ea5e9",
            "circle-stroke-color": "#ffffff",
            "circle-stroke-width": 2.2,
          },
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  private ensureHoverLayers(map: ControlMap): boolean {
    if (map.isStyleLoaded && !map.isStyleLoaded()) return false;
    try {
      if (!map.getSource?.(HOVER_SOURCE)) {
        map.addSource?.(HOVER_SOURCE, { type: "geojson", data: EMPTY_FC });
      }
      if (!map.getLayer?.(HOVER_HALO)) {
        map.addLayer?.({
          id: HOVER_HALO,
          type: "circle",
          source: HOVER_SOURCE,
          paint: { "circle-radius": 11, "circle-color": "#f59e0b", "circle-opacity": 0.35 },
        });
      }
      if (!map.getLayer?.(HOVER_DOT)) {
        map.addLayer?.({
          id: HOVER_DOT,
          type: "circle",
          source: HOVER_SOURCE,
          paint: {
            "circle-radius": 5.5,
            "circle-color": "#fef08a",
            "circle-stroke-color": "#b45309",
            "circle-stroke-width": 2,
          },
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  private ensureParticleLayers(map: ControlMap): boolean {
    if (map.isStyleLoaded && !map.isStyleLoaded()) return false;
    try {
      if (!map.getSource?.(FLOW_PARTICLE_SOURCE)) {
        map.addSource?.(FLOW_PARTICLE_SOURCE, { type: "geojson", data: EMPTY_FC });
      }
      if (!map.getLayer?.(FLOW_PARTICLE_HALO)) {
        map.addLayer?.({
          id: FLOW_PARTICLE_HALO,
          type: "circle",
          source: FLOW_PARTICLE_SOURCE,
          paint: {
            "circle-radius": ["+", ["get", "r"], 2.4],
            "circle-color": ["get", "halo"],
            "circle-opacity": this.flowVisible ? this.flowOpacity * 0.45 : 0,
            "circle-blur": 0.4,
          },
        });
      }
      if (!map.getLayer?.(FLOW_PARTICLE_CORE)) {
        map.addLayer?.({
          id: FLOW_PARTICLE_CORE,
          type: "circle",
          source: FLOW_PARTICLE_SOURCE,
          paint: {
            "circle-radius": ["get", "r"],
            "circle-color": ["get", "color"],
            "circle-opacity": this.flowVisible ? this.flowOpacity : 0,
            "circle-stroke-color": ["get", "halo"],
            "circle-stroke-width": 0.8,
          },
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  private ensureFlowRegistration(): void {
    if (this.externalLayerRegistered || this.flowTracks.size === 0) return;
    if (!this.app.registerExternalNativeLayer) return;
    this.app.registerExternalNativeLayer({
      id: FLOW_NATIVE_REG_ID,
      name: "CoRE Stack — Live Water Flow Currents",
      type: "geojson",
      nativeLayerIds: [FLOW_PARTICLE_HALO, FLOW_PARTICLE_CORE],
      sourceId: FLOW_PARTICLE_SOURCE,
      paintMode: "plugin",
      paintBridge: {
        setOpacity: (opacity) => {
          this.flowOpacity = Math.max(0, Math.min(1, opacity));
          this.map?.setPaintProperty?.(
            FLOW_PARTICLE_CORE,
            "circle-opacity",
            this.flowVisible ? this.flowOpacity : 0,
          );
          this.map?.setPaintProperty?.(
            FLOW_PARTICLE_HALO,
            "circle-opacity",
            this.flowVisible ? this.flowOpacity * 0.45 : 0,
          );
        },
        setVisibility: (visible) => {
          this.flowVisible = visible;
          this.map?.setLayoutProperty?.(FLOW_PARTICLE_CORE, "visibility", visible ? "visible" : "none");
          this.map?.setLayoutProperty?.(FLOW_PARTICLE_HALO, "visibility", visible ? "visible" : "none");
        },
      },
    });
    this.externalLayerRegistered = true;
  }

  syncHighlight(): void {
    this.attachToCurrentMap();
    const map = this.map;
    if (!map || !this.ensureHighlightLayers(map)) return;
    const data: GeoJsonFeatureCollection = this.activeHighlight
      ? {
          type: "FeatureCollection",
          features: [{ type: "Feature", properties: {}, geometry: this.activeHighlight }],
        }
      : EMPTY_FC;
    map.getSource?.(HIGHLIGHT_SOURCE)?.setData?.(data);
  }

  private syncHover(): void {
    this.attachToCurrentMap();
    const map = this.map;
    if (!map || !this.ensureHoverLayers(map)) return;
    const data: GeoJsonFeatureCollection<GeoJsonPoint> = this.hoverPoint
      ? {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: { label: this.hoverPoint.label },
              geometry: { type: "Point", coordinates: [this.hoverPoint.lon, this.hoverPoint.lat] },
            },
          ],
        }
      : (EMPTY_FC as GeoJsonFeatureCollection<GeoJsonPoint>);
    map.getSource?.(HOVER_SOURCE)?.setData?.(data);
  }

  renderParticlesFrame(): void {
    this.attachToCurrentMap();
    const map = this.map;
    if (!map || !this.ensureParticleLayers(map)) return;
    if (this.flowTracks.size === 0) {
      map.getSource?.(FLOW_PARTICLE_SOURCE)?.setData?.(EMPTY_FC);
      return;
    }

    const features: GeoJsonFeature<GeoJsonPoint>[] = [];
    for (const segs of this.flowTracks.values()) {
      for (const seg of segs) {
        const orderBoost = seg.kind === "raindrop" ? 1.35 : 0.75 + Math.min(5, seg.order) * 0.14;
        const localPhase = (this.phase * orderBoost) % 1;
        for (let k = 0; k < seg.dropletCount; k += 1) {
          const frac = (k + localPhase) / seg.dropletCount;
          const pt = interpolateAlongPolyline(seg.coords, seg.cumDist, frac * seg.totalDist);
          features.push({
            type: "Feature",
            properties: { color: seg.color, halo: seg.haloColor, r: seg.radius },
            geometry: { type: "Point", coordinates: pt },
          });
        }
      }
    }
    map.getSource?.(FLOW_PARTICLE_SOURCE)?.setData?.({
      type: "FeatureCollection",
      features,
    });
  }
}
