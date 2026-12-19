import { buildCoreStackHandle } from "./codes-and-fuzzy";
import {
  getControlMap,
  type ControlMap,
  type ControlMapClickEvent,
  type GeoJsonFeatureCollection,
  type GeoJsonPoint,
  type GeoJsonPolygon,
  type GeoLibreAppAPI,
} from "./host-api";

const HIGHLIGHT_SOURCE = "geolibre-corestack-highlight-source";
const HIGHLIGHT_FILL = "geolibre-corestack-highlight-fill";
const HIGHLIGHT_LINE = "geolibre-corestack-highlight-line";
const HIGHLIGHT_POINT = "geolibre-corestack-highlight-point";

const EMPTY_FC: GeoJsonFeatureCollection = { type: "FeatureCollection", features: [] };

export interface InspectedPoint {
  lat: number;
  lon: number;
  olc: string;
  digipin: string | null;
  csHandle: string;
}

export class CoreStackOverlayController {
  private app: GeoLibreAppAPI;
  private map: ControlMap | null = null;
  private unsubBasemap: (() => void) | null = null;
  private activeGeometry: GeoJsonPoint | GeoJsonPolygon | null = null;
  private clickInspectEnabled = false;
  private inspected: InspectedPoint | null = null;
  private listeners = new Set<() => void>();

  constructor(app: GeoLibreAppAPI) {
    this.app = app;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  setClickInspectEnabled(enabled: boolean): void {
    this.clickInspectEnabled = enabled;
    this.notify();
  }

  isClickInspectEnabled(): boolean {
    return this.clickInspectEnabled;
  }

  getInspectedPoint(): InspectedPoint | null {
    return this.inspected;
  }

  mount(): void {
    this.attachToCurrentMap();
    this.unsubBasemap = this.app.onBasemapChange?.(() => this.syncHighlight()) ?? null;
  }

  unmount(): void {
    this.unsubBasemap?.();
    this.unsubBasemap = null;
    this.detachFromMap();
    this.activeGeometry = null;
  }

  highlightAndFocus(
    geometry: GeoJsonPoint | GeoJsonPolygon,
    bbox: [number, number, number, number],
  ): void {
    this.activeGeometry = geometry;
    this.syncHighlight();
    this.app.fitBounds?.(bbox);
  }

  clearHighlight(): void {
    this.activeGeometry = null;
    this.syncHighlight();
  }

  private onStyleLoad = (): void => {
    this.syncHighlight();
  };

  private onClick = (event: ControlMapClickEvent): void => {
    if (!this.clickInspectEnabled || !event?.lngLat) return;
    if (this.app.getActiveMapTool?.()) return;
    const { lng, lat } = event.lngLat;
    const codes = buildCoreStackHandle("PT", lat, lng);
    this.inspected = { lat, lon: lng, ...codes };
    this.activeGeometry = { type: "Point", coordinates: [lng, lat] };
    this.syncHighlight();
    this.notify();
  };

  private attachToCurrentMap(): void {
    const nextMap = getControlMap(this.app);
    if (nextMap === this.map) return;
    this.detachFromMap();
    this.map = nextMap;
    if (!this.map) return;
    this.map.on?.("style.load", this.onStyleLoad);
    this.map.on?.("click", this.onClick);
    this.syncHighlight();
  }

  private detachFromMap(): void {
    if (!this.map) return;
    this.map.off?.("style.load", this.onStyleLoad);
    this.map.off?.("click", this.onClick);
    for (const id of [HIGHLIGHT_POINT, HIGHLIGHT_LINE, HIGHLIGHT_FILL]) {
      try {
        if (this.map.getLayer?.(id)) this.map.removeLayer?.(id);
      } catch {
        // Ignore teardown errors
      }
    }
    try {
      if (this.map.getSource?.(HIGHLIGHT_SOURCE)) this.map.removeSource?.(HIGHLIGHT_SOURCE);
    } catch {
      // Ignore teardown errors
    }
    this.map = null;
  }

  private ensureLayers(map: ControlMap): boolean {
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
          filter: ["==", ["geometry-type"], "Polygon"],
          paint: { "fill-color": "#2563eb", "fill-opacity": 0.16 },
        });
      }
      if (!map.getLayer?.(HIGHLIGHT_LINE)) {
        map.addLayer?.({
          id: HIGHLIGHT_LINE,
          type: "line",
          source: HIGHLIGHT_SOURCE,
          filter: ["==", ["geometry-type"], "Polygon"],
          paint: { "line-color": "#2563eb", "line-width": 2.5 },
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
            "circle-color": "#2563eb",
            "circle-stroke-color": "#ffffff",
            "circle-stroke-width": 2,
          },
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  syncHighlight(): void {
    this.attachToCurrentMap();
    const map = this.map;
    if (!map || !this.ensureLayers(map)) return;
    const data: GeoJsonFeatureCollection = this.activeGeometry
      ? {
          type: "FeatureCollection",
          features: [{ type: "Feature", properties: {}, geometry: this.activeGeometry }],
        }
      : EMPTY_FC;
    map.getSource?.(HIGHLIGHT_SOURCE)?.setData?.(data);
  }
}
