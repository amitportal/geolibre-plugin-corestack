/**
 * Minimal structural GeoLibre Host API types (zero bundled host libraries).
 */

export type GeoLibreMapControlPosition =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export type GeoLibreRendererKind = "maplibre" | "mapbox" | "cesium" | "arcgis";

export interface GeoJsonPoint {
  type: "Point";
  coordinates: [number, number];
}

export interface GeoJsonPolygon {
  type: "Polygon";
  coordinates: [number, number][][];
}

export interface GeoJsonFeature<G = GeoJsonPolygon | GeoJsonPoint | unknown> {
  type: "Feature";
  id?: string | number;
  properties: Record<string, unknown> | null;
  geometry: G | null;
}

export interface GeoJsonFeatureCollection<G = GeoJsonPolygon | GeoJsonPoint | unknown> {
  type: "FeatureCollection";
  features: GeoJsonFeature<G>[];
}

export interface GeoLibreLayerSummary {
  id: string;
  name: string;
  type: string;
  visible: boolean;
  opacity: number;
}

export interface GeoLibrePluginCredentials {
  get: (name: string) => string;
  set: (name: string, value: string) => boolean;
  location?: () => "keychain" | "browser";
}

export interface ControlMapSource {
  setData?: (data: GeoJsonFeatureCollection) => void;
}

export interface ControlMapBounds {
  getWest(): number;
  getSouth(): number;
  getEast(): number;
  getNorth(): number;
}

export interface ControlMapClickEvent {
  lngLat?: { lng: number; lat: number };
}

export interface ControlMap {
  isStyleLoaded?: () => boolean;
  getBounds?: () => ControlMapBounds;
  getZoom?: () => number;
  getSource?: (id: string) => ControlMapSource | undefined;
  addSource?: (id: string, source: Record<string, unknown>) => void;
  removeSource?: (id: string) => void;
  getLayer?: (id: string) => unknown;
  addLayer?: (layer: Record<string, unknown>, beforeId?: string) => void;
  removeLayer?: (id: string) => void;
  on?: (event: string, listener: (event: ControlMapClickEvent) => void) => void;
  off?: (event: string, listener: (event: ControlMapClickEvent) => void) => void;
}

export interface GeoLibreControl {
  onAdd(map: unknown): HTMLElement;
  onRemove(): void;
}

export interface GeoLibreRightPanelRegistration {
  id: string;
  title: string | (() => string);
  defaultWidth?: number;
  render: (container: HTMLElement) => void | (() => void);
  onOpen?: () => void;
  onCollapse?: () => void;
  onClose?: () => void;
}

export interface GeoLibreMenuItem {
  id: string;
  label: string | (() => string);
  onSelect?: () => void;
  disabled?: boolean;
  type?: "action" | "separator" | "submenu";
  items?: GeoLibreMenuItem[];
}

export interface GeoLibreMenuContribution {
  id: string;
  menu: "addData" | "processing" | "controls";
  items: GeoLibreMenuItem[];
}

export interface GeoLibreAssistantToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (input: Record<string, unknown>) => unknown | Promise<unknown>;
}

export interface GeoLibreWmsLayerOptions {
  url: string;
  layers: string;
  styles?: string;
  format?: string;
  transparent?: boolean;
  version?: string;
  attribution?: string;
  bounds?: [number, number, number, number];
  visible?: boolean;
  opacity?: number;
  metadata?: Record<string, unknown>;
}

export interface GeoLibreAppAPI {
  getPluginApiVersion?: () => string;
  setUrlParameters?: (params: URLSearchParams) => void;
  addGeoJsonLayer: (name: string, data: GeoJsonFeatureCollection, sourcePath?: string) => string;
  updateGeoJsonLayer?: (layerId: string, data: GeoJsonFeatureCollection) => boolean;
  addWmsLayer?: (name: string, options: GeoLibreWmsLayerOptions) => string;
  addLayerGroup?: (name?: string, layerIds?: string[]) => string;
  moveLayersToGroup?: (layerIds: string[], groupId: string | null, beforeLayerId?: string) => void;
  listLayers?: () => GeoLibreLayerSummary[];
  getLayerFeatures?: (layerId: string) => GeoJsonFeature[];
  fitBounds?: (bounds: [number, number, number, number]) => void;
  getViewBounds?: () => [number, number, number, number] | null;
  getMap?: () => ControlMap | null;
  getMapboxMap?: () => ControlMap | null;
  getArcgisControlMap?: () => ControlMap | null;
  getCesiumControlMap?: () => ControlMap | null;
  getActiveMapTool?: () => string | null;
  onBasemapChange?: (callback: (styleUrl: string) => void) => () => void;
  nativeFetch?: typeof globalThis.fetch;
  credentials?: GeoLibrePluginCredentials;
  exportTextFile?: (
    filename: string,
    content: string,
    options?: { description?: string; extensions?: string[]; mimeType?: string },
  ) => void;
  addMapControl: (control: GeoLibreControl, position?: GeoLibreMapControlPosition) => boolean;
  removeMapControl: (control: GeoLibreControl) => void;
  registerRightPanel?: (panel: GeoLibreRightPanelRegistration) => () => void;
  openRightPanel?: (id: string) => boolean;
  closeRightPanel?: (id: string) => void;
  registerMenuContribution?: (contribution: GeoLibreMenuContribution) => () => void;
  registerAssistantToolSpec?: (
    spec: GeoLibreAssistantToolSpec,
    ownerPluginId?: string,
  ) => () => void;
  registerAssistantGuidance?: (text: string, ownerPluginId?: string) => () => void;
}

export interface GeoLibrePlugin {
  id: string;
  name: string;
  version: string;
  engines?: GeoLibreRendererKind[];
  urlParameterNames?: string[];
  activate: (app: GeoLibreAppAPI) => boolean | void | Promise<boolean | void>;
  deactivate: (app: GeoLibreAppAPI) => void;
  handleUrlParameters?: (app: GeoLibreAppAPI, params: URLSearchParams) => void | Promise<void>;
  getMapControlPosition?: () => GeoLibreMapControlPosition;
  setMapControlPosition?: (
    app: GeoLibreAppAPI,
    position: GeoLibreMapControlPosition,
  ) => boolean | void;
  getProjectState?: () => unknown;
  applyProjectState?: (app: GeoLibreAppAPI, state: unknown) => boolean | void;
}

export function getControlMap(app: GeoLibreAppAPI | null | undefined): ControlMap | null {
  if (!app) return null;
  return (
    app.getMap?.() ??
    app.getMapboxMap?.() ??
    app.getArcgisControlMap?.() ??
    app.getCesiumControlMap?.() ??
    null
  );
}
