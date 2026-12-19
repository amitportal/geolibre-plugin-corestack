/**
 * Structural GeoLibre Host API types aligned with GeoLibre's official
 * `@geolibre/plugins` contract (zero bundled host libraries).
 */

export type GeoLibreMapControlPosition =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export type GeoLibreRendererKind = "maplibre" | "mapbox" | "cesium" | "arcgis";

export type GeoLibreBuiltInMapControl =
  | "navigation"
  | "fullscreen"
  | "geolocate"
  | "globe"
  | "terrain"
  | "scale"
  | "attribution"
  | "logo"
  | "layer-control";

export interface GeoJsonPoint {
  type: "Point";
  coordinates: [number, number];
}

export interface GeoJsonLineString {
  type: "LineString";
  coordinates: [number, number][];
}

export interface GeoJsonMultiLineString {
  type: "MultiLineString";
  coordinates: [number, number][][];
}

export interface GeoJsonPolygon {
  type: "Polygon";
  coordinates: [number, number][][];
}

export interface GeoJsonMultiPolygon {
  type: "MultiPolygon";
  coordinates: [number, number][][][];
}

export type GeoJsonGeometry =
  | GeoJsonPoint
  | GeoJsonLineString
  | GeoJsonMultiLineString
  | GeoJsonPolygon
  | GeoJsonMultiPolygon
  | { type: string; coordinates?: unknown };

export interface GeoJsonFeature<G = GeoJsonGeometry> {
  type: "Feature";
  id?: string | number;
  properties: Record<string, unknown> | null;
  geometry: G | null;
}

export interface GeoJsonFeatureCollection<G = GeoJsonGeometry> {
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

export interface GeoLibreLayerGroupSummary {
  id: string;
  name: string;
  parentId: string | null;
  visible: boolean;
  opacity: number;
  collapsed: boolean;
}

export interface GeoLibreSelection {
  layerId: string | null;
  features: GeoJsonFeature[];
}

export interface GeoLibreRasterWindowOptions {
  bounds: [number, number, number, number];
  width?: number;
  height?: number;
  band?: number;
  signal?: AbortSignal;
}

export interface GeoLibreRasterWindowReading {
  values: number[];
  width: number;
  height: number;
  band: number;
  nodata: number | null;
  overviewLevel: number;
}

export type GeoLibreImportLayerStyleResult =
  | { ok: true; warnings: string[] }
  | { ok: false; reason: "invalid" | "no-match" | "unsupported-layer"; warnings: string[] };

export interface GeoLibreTileLayerOptions {
  tileSize?: number;
  attribution?: string;
  bounds?: [number, number, number, number];
  minzoom?: number;
  maxzoom?: number;
  scheme?: "xyz" | "tms";
  visible?: boolean;
  opacity?: number;
  beforeLayerId?: string;
}

export interface GeoLibreWmsLayerOptions extends GeoLibreTileLayerOptions {
  url: string;
  layers: string;
  styles?: string;
  format?: string;
  transparent?: boolean;
  version?: string;
  crs?: string;
}

export interface GeoLibreCogLayerOptions {
  engine?: "maplibre-gl-raster" | "cog-tiler-wasm" | "titiler" | "auto";
  bands?: string;
  colormap?: string;
  rescaleMin?: number;
  rescaleMax?: number;
  nodata?: number;
  opacity?: number;
  beforeLayerId?: string;
  zoomTo?: boolean;
}

export interface GeoLibreTemporalLayerAdapter {
  getTimeValues: () => ReadonlyArray<Date | number | string>;
  setTime: (date: Date) => void | Promise<void>;
  dimension?: string;
}

export interface GeoLibreExternalNativeLayerRegistration {
  id: string;
  name: string;
  groupId?: string;
  type?: string;
  source?: Record<string, unknown>;
  geojson?: GeoJsonFeatureCollection;
  nativeLayerIds: string[];
  sourceIds?: string[];
  sourceId?: string;
  beforeId?: string;
  opacity?: number;
  style?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  sourcePath?: string;
  paintMode?: "geolibre" | "plugin";
  paintBridge?: {
    setOpacity?: (opacity: number) => void;
    setVisibility?: (visible: boolean) => void;
  };
}

export interface GeoLibreOvertureQuery {
  theme: string;
  sourceLayer: string;
  bbox: [number, number, number, number];
  zoom?: number;
  maxTiles?: number;
  maxFeatures?: number;
  filterGeometry?: GeoJsonGeometry | GeoJsonFeatureCollection;
  filterMode?: "centroid-within" | "intersects";
  signal?: AbortSignal;
}

export interface GeoLibreOvertureQueryResult {
  data: GeoJsonFeatureCollection;
  release: string;
  theme: string;
  sourceLayer: string;
  zoom: number;
  tilesRead: number;
  matchedFeatureCount: number;
  truncated: boolean;
}

export interface ControlMapSource {
  setData?: (data: GeoJsonFeatureCollection) => void;
}

export interface ControlMapClickEvent {
  lngLat?: { lng: number; lat: number };
  point?: { x: number; y: number };
}

export interface ControlMap {
  isStyleLoaded?: () => boolean;
  getZoom?: () => number;
  getPitch?: () => number;
  getBearing?: () => number;
  getCenter?: () => { lng: number; lat: number };
  easeTo?: (options: {
    center?: [number, number];
    zoom?: number;
    pitch?: number;
    bearing?: number;
    duration?: number;
  }) => void;
  flyTo?: (options: {
    center?: [number, number];
    zoom?: number;
    pitch?: number;
    bearing?: number;
    duration?: number;
  }) => void;
  getSource?: (id: string) => ControlMapSource | undefined;
  addSource?: (id: string, source: Record<string, unknown>) => void;
  removeSource?: (id: string) => void;
  getLayer?: (id: string) => unknown;
  addLayer?: (layer: Record<string, unknown>, beforeId?: string) => void;
  removeLayer?: (id: string) => void;
  setPaintProperty?: (layerId: string, name: string, value: unknown) => void;
  setLayoutProperty?: (layerId: string, name: string, value: unknown) => void;
  on?: (event: string, listener: (event: ControlMapClickEvent) => void) => void;
  off?: (event: string, listener: (event: ControlMapClickEvent) => void) => void;
}

export interface GeoLibreControl {
  onAdd(map: unknown): HTMLElement;
  onRemove(): void;
}

export type GeoLibreRightPanelDock =
  | "left-of-layers"
  | "right-of-layers"
  | "left-of-style"
  | "right-of-style"
  | "replace-style"
  | "replace-layers";

export interface GeoLibreRightPanelRegistration {
  id: string;
  title: string | (() => string);
  dock?: GeoLibreRightPanelDock;
  icon?: string;
  defaultWidth?: number;
  deactivatePluginOnClose?: boolean;
  render: (container: HTMLElement) => void | (() => void);
  onOpen?: () => void;
  onCollapse?: () => void;
  onClose?: () => void;
  onExplicitClose?: () => void;
}

export interface GeoLibreFloatingPanelRegistration {
  id: string;
  title: string | (() => string);
  icon?: string;
  defaultWidth?: number;
  defaultHeight?: number;
  position?: GeoLibreMapControlPosition;
  render: (container: HTMLElement) => void | (() => void);
  onOpen?: () => void;
  onClose?: () => void;
}

export type GeoLibreToolbarMenuItem =
  | {
      type?: "action";
      id: string;
      label: string | (() => string);
      icon?: string;
      disabled?: boolean;
      onSelect: () => void;
    }
  | {
      type: "submenu";
      id: string;
      label: string | (() => string);
      icon?: string;
      items: GeoLibreToolbarMenuItem[];
    }
  | { type: "separator"; id?: string };

export interface GeoLibreToolbarMenu {
  id: string;
  label: string | (() => string);
  icon?: string;
  items: GeoLibreToolbarMenuItem[];
}

export interface GeoLibreAssistantToolSpec {
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
  callback: (input: unknown) => unknown | Promise<unknown>;
}

export interface GeoLibreFileDialogOptions {
  description?: string;
  extensions?: string[];
  mimeType?: string;
  promptName?: boolean;
}

export interface GeoLibreAppAPI {
  setBasemap?: (styleUrl: string) => void;
  getActiveBasemap?: () => string;
  onBasemapChange?: (callback: (styleUrl: string) => void) => () => void;
  addGeoJsonLayer: (name: string, data: GeoJsonFeatureCollection, sourcePath?: string) => string;
  updateGeoJsonLayer?: (layerId: string, data: GeoJsonFeatureCollection) => boolean;
  addTileLayer?: (name: string, url: string, options?: GeoLibreTileLayerOptions) => string;
  addWmtsLayer?: (name: string, url: string, options?: GeoLibreTileLayerOptions) => string;
  addWmsLayer?: (name: string, options: GeoLibreWmsLayerOptions) => string;
  addCogLayer?: (name: string, url: string, options?: GeoLibreCogLayerOptions) => Promise<string>;
  importLayerStyle?: (layerId: string, text: string) => GeoLibreImportLayerStyleResult;
  readRasterWindow?: (
    layerId: string,
    options: GeoLibreRasterWindowOptions,
  ) => Promise<GeoLibreRasterWindowReading | null>;
  listLayers?: () => GeoLibreLayerSummary[];
  getLayers?: () => string[];
  onLayersChanged?: (callback: (layerIds: string[]) => void) => () => void;
  getLayerFeatures?: (layerId: string) => GeoJsonFeature[];
  getSelectedFeatures?: () => GeoJsonFeature[];
  getSelectedLayerId?: () => string | null;
  getDrawnFeatures?: () => GeoJsonFeature[];
  onSelectionChange?: (callback: (selection: GeoLibreSelection) => void) => () => void;
  addLayerGroup?: (name?: string, layerIds?: string[]) => string;
  listLayerGroups?: () => GeoLibreLayerGroupSummary[];
  moveLayersToGroup?: (layerIds: string[], groupId: string | null) => void;
  moveLayerGroupToGroup?: (id: string, parentId: string | null) => void;
  removeLayerGroup?: (id: string) => void;
  registerExternalNativeLayer?: (layer: GeoLibreExternalNativeLayerRegistration) => void;
  unregisterExternalNativeLayer?: (id: string) => void;
  registerTemporalLayer?: (
    layerId: string,
    adapter: GeoLibreTemporalLayerAdapter,
    options?: { bind?: boolean },
  ) => () => void;
  unregisterTemporalLayer?: (layerId: string) => void;
  activatePlugin?: (pluginId: string, state?: unknown) => Promise<boolean>;
  deactivatePlugin?: (pluginId: string) => boolean;
  queryOvertureFeatures?: (query: GeoLibreOvertureQuery) => Promise<GeoLibreOvertureQueryResult>;
  fitBounds?: (bounds: [number, number, number, number]) => void;
  getViewBounds?: () => [number, number, number, number] | null;
  getMap?: () => ControlMap | null;
  getMapboxMap?: () => ControlMap | null;
  getArcgisControlMap?: () => ControlMap | null;
  getCesiumScene?: () => unknown | null;
  getMapRenderer?: () => GeoLibreRendererKind;
  getActiveMapTool?: () => string | null;
  setTerrainEnabled?: (enabled: boolean) => boolean;
  isTerrainEnabled?: () => boolean;
  setBuiltInMapControlVisible?: (control: GeoLibreBuiltInMapControl, visible: boolean) => boolean;
  fetchArrayBuffer?: (url: string) => Promise<ArrayBuffer>;
  exportTextFile?: (filename: string, content: string, options?: GeoLibreFileDialogOptions) => void;
  openExternalUrl?: (url: string) => void;
  addMapControl: (control: GeoLibreControl, position?: GeoLibreMapControlPosition) => boolean;
  removeMapControl: (control: GeoLibreControl) => void;
  registerRightPanel?: (panel: GeoLibreRightPanelRegistration) => () => void;
  unregisterRightPanel?: (id: string) => void;
  openRightPanel?: (id: string) => boolean;
  collapseRightPanel?: (id: string) => void;
  closeRightPanel?: (id: string) => void;
  getActiveRightPanel?: () => string | null;
  registerFloatingPanel?: (panel: GeoLibreFloatingPanelRegistration) => () => void;
  unregisterFloatingPanel?: (id: string) => void;
  openFloatingPanel?: (id: string) => boolean;
  closeFloatingPanel?: (id: string) => void;
  getOpenFloatingPanels?: () => string[];
  registerToolbarMenu?: (menu: GeoLibreToolbarMenu) => () => void;
  unregisterToolbarMenu?: (id: string) => void;
  registerAssistantToolSpec?: (spec: GeoLibreAssistantToolSpec) => () => void;
  registerAssistantGuidance?: (text: string) => () => void;
  getLocale?: () => string;
  onLocaleChange?: (listener: (locale: string) => void) => () => void;
  translate?: (
    key: string,
    defaultValue: string,
    params?: Record<string, string | number>,
  ) => string;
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

/**
 * Resolve the active 2D Style-Spec map instance across MapLibre, Mapbox, and
 * ArcGIS renderers (returns `null` on Cesium globe so callers gracefully degrade).
 */
export function getStyleMap(app: GeoLibreAppAPI | null | undefined): ControlMap | null {
  if (!app) return null;
  return app.getMap?.() ?? app.getMapboxMap?.() ?? app.getArcgisControlMap?.() ?? null;
}
