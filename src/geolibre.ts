import {
  DEFAULT_CORESTACK_SETTINGS,
  normalizeCoreStackSettings,
  searchCoreStackGazetteer,
  type CoreStackSearchScope,
  type CoreStackSettings,
} from "./api";
import {
  enrichFeatureCollectionWithLocationCodes,
  resolveLocationCode,
} from "./codes-and-fuzzy";
import { CoreStackOverlayController } from "./highlight-overlay";
import type {
  GeoLibreAppAPI,
  GeoLibreControl,
  GeoLibreMapControlPosition,
  GeoLibrePlugin,
} from "./host-api";
import { renderCoreStackPanel } from "./panel";
import "./style.css";

export * from "./api";
export * from "./codes-and-fuzzy";

const PLUGIN_ID = "geolibre-corestack";
const PANEL_ID = "geolibre-corestack-panel";

let settings: CoreStackSettings = { ...DEFAULT_CORESTACK_SETTINGS };
let overlay: CoreStackOverlayController | null = null;
let fallbackControl: GeoLibreControl | null = null;
let controlPosition: GeoLibreMapControlPosition = "top-right";
let disposers: Array<() => void> = [];
let pendingInitialTab: "search" | "layers" | "settings" = "search";
let pendingInitialQuery = "";

function createFallbackControl(app: GeoLibreAppAPI): GeoLibreControl {
  let el: HTMLElement | null = null;
  return {
    onAdd() {
      el = document.createElement("div");
      el.className = "maplibregl-ctrl maplibregl-ctrl-group";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gl-corestack-fallback-btn";
      btn.textContent = "CoRE Stack";
      btn.onclick = () => app.openRightPanel?.(PANEL_ID);
      el.appendChild(btn);
      return el;
    },
    onRemove() {
      el?.remove();
      el = null;
    },
  };
}

function registerAssistantTools(
  app: GeoLibreAppAPI,
  ctrl: CoreStackOverlayController,
): Array<() => void> {
  const out: Array<() => void> = [];

  const t1 = app.registerAssistantToolSpec?.(
    {
      name: "corestack_resolve_location_code",
      description:
        "Resolve an Indian DIGIPIN, Open Location Code (Plus Code), CoRE Stack CS-* entity handle (e.g. CS-MWS:42@7JWV439J+26), or coordinates offline and optionally focus the map on it.",
      inputSchema: {
        type: "object",
        properties: {
          code: { type: "string", description: "CS-* handle, DIGIPIN, Plus Code, or coordinates" },
          focus: { type: "boolean", default: true },
        },
        required: ["code"],
      },
      execute: (input) => {
        const vb = app.getViewBounds?.();
        const ref: [number, number] | null = vb ? [(vb[0] + vb[2]) / 2, (vb[1] + vb[3]) / 2] : null;
        const resolved = resolveLocationCode(String(input.code ?? ""), ref);
        if (!resolved) {
          throw new Error(`Could not resolve spatial code: ${String(input.code ?? "")}`);
        }
        if (input.focus !== false) {
          ctrl.highlightAndFocus(resolved.geometry, resolved.bbox);
        }
        return {
          kind: resolved.kind,
          label: resolved.label,
          center: [resolved.lon, resolved.lat],
          bbox: resolved.bbox,
          olc: resolved.olc,
          digipin: resolved.digipin,
          csHandle: resolved.csHandle,
        };
      },
    },
    PLUGIN_ID,
  );
  if (t1) out.push(t1);

  const t2 = app.registerAssistantToolSpec?.(
    {
      name: "corestack_search_india",
      description:
        "Search the CoRE Stack pan-India gazetteer for villages, micro-watersheds (MWS), tehsils, districts, facilities, or PIN codes with optional map-view scope.",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Search query in English or Indic script" },
          scope: { type: "string", enum: ["auto", "view", "nearby", "india"], default: "auto" },
          limit: { type: "integer", minimum: 1, maximum: 20, default: 6 },
        },
        required: ["query"],
      },
      execute: async (input) => {
        const scope = (
          ["auto", "view", "nearby", "india"].includes(String(input.scope))
            ? String(input.scope)
            : "auto"
        ) as CoreStackSearchScope;
        const viewBounds = app.getViewBounds?.() ?? null;
        const result = await searchCoreStackGazetteer(app, settings, String(input.query ?? ""), {
          scope,
          viewBounds,
          limit: typeof input.limit === "number" ? input.limit : 6,
        });
        return result;
      },
    },
    PLUGIN_ID,
  );
  if (t2) out.push(t2);

  const t3 = app.registerAssistantToolSpec?.(
    {
      name: "corestack_enrich_layer_codes",
      description:
        "Enrich every feature in a loaded GeoJSON vector layer with computed olc (Plus Code), digipin, and cs_handle columns.",
      inputSchema: {
        type: "object",
        properties: {
          layerId: { type: "string", description: "Loaded GeoLibre layer ID" },
        },
        required: ["layerId"],
      },
      execute: (input) => {
        const layerId = String(input.layerId ?? "");
        const summary = (app.listLayers?.() ?? []).find((l) => l.id === layerId);
        const features = app.getLayerFeatures?.(layerId) ?? [];
        const { fc, enrichedCount } = enrichFeatureCollectionWithLocationCodes(
          summary?.name ?? layerId,
          features,
        );
        const updated = app.updateGeoJsonLayer?.(layerId, fc) ?? false;
        return { layerId, updated, enrichedCount };
      },
    },
    PLUGIN_ID,
  );
  if (t3) out.push(t3);

  const dg = app.registerAssistantGuidance?.(
    "When the user works with CoRE Stack watersheds (MWS), Indian villages/tehsils/PINs, DIGIPINs, or CS-* entity handles, prefer the corestack_resolve_location_code, corestack_search_india, and corestack_enrich_layer_codes tools.",
    PLUGIN_ID,
  );
  if (dg) out.push(dg);

  return out;
}

function restoreUrlDecodedPlusCode(raw: string): string {
  const trimmedStart = raw.replace(/^\s+/, "");
  if (!trimmedStart) return "";
  if (trimmedStart.includes("+")) return trimmedStart.trim();
  // URLSearchParams decodes unencoded '+' as a space.
  if (/^(?:CS-[A-Z0-9_-]+(?::[^@\s]+)?@)?[23456789CFGHJMPQRVWX0]{8} $/i.test(trimmedStart)) {
    return `${trimmedStart.slice(0, -1)}+`;
  }
  const trimmed = trimmedStart.trim();
  return trimmed.replace(
    /^((?:CS-[A-Z0-9_-]+(?::[^@\s]+)?@)?)([23456789CFGHJMPQRVWX0]{2,8})\s+([23456789CFGHJMPQRVWX]{2,7})$/i,
    "$1$2+$3",
  );
}

export const plugin: GeoLibrePlugin = {
  id: PLUGIN_ID,
  name: "CoRE Stack Watersheds & Gazetteer",
  version: "0.1.0",
  engines: ["maplibre", "mapbox", "cesium", "arcgis"],
  urlParameterNames: ["cs_code", "cs_query"],

  activate(app) {
    overlay = new CoreStackOverlayController(app);
    overlay.mount();
    disposers = [];

    if (app.registerRightPanel) {
      const unregisterPanel = app.registerRightPanel({
        id: PANEL_ID,
        title: "CoRE Stack",
        defaultWidth: 360,
        render: (container) =>
          renderCoreStackPanel(
            container,
            app,
            overlay!,
            {
              getSettings: () => ({ ...settings }),
              updateSettings: (patch) => {
                settings = normalizeCoreStackSettings({ ...settings, ...patch });
              },
            },
            pendingInitialTab,
            pendingInitialQuery,
          ),
      });
      disposers.push(unregisterPanel);
      app.openRightPanel?.(PANEL_ID);
    } else {
      fallbackControl = createFallbackControl(app);
      app.addMapControl(fallbackControl, controlPosition);
    }

    const uControls = app.registerMenuContribution?.({
      id: `${PLUGIN_ID}-controls`,
      menu: "controls",
      items: [
        {
          id: "open-search",
          label: "CoRE Stack Gazetteer & Codes…",
          onSelect: () => {
            pendingInitialTab = "search";
            app.openRightPanel?.(PANEL_ID);
          },
        },
      ],
    });
    if (uControls) disposers.push(uControls);

    const uAddData = app.registerMenuContribution?.({
      id: `${PLUGIN_ID}-add-data`,
      menu: "addData",
      items: [
        {
          id: "open-layers",
          label: "CoRE Stack Watersheds & Layers…",
          onSelect: () => {
            pendingInitialTab = "layers";
            app.openRightPanel?.(PANEL_ID);
          },
        },
      ],
    });
    if (uAddData) disposers.push(uAddData);

    disposers.push(...registerAssistantTools(app, overlay));
  },

  handleUrlParameters(app, params) {
    const rawCsCode = params.get("cs_code");
    const csCode = rawCsCode ? restoreUrlDecodedPlusCode(rawCsCode) : "";
    const csQuery = params.get("cs_query")?.trim();
    if (csCode && overlay) {
      const vb = app.getViewBounds?.();
      const ref: [number, number] | null = vb ? [(vb[0] + vb[2]) / 2, (vb[1] + vb[3]) / 2] : null;
      const resolved = resolveLocationCode(csCode, ref);
      if (resolved) {
        overlay.highlightAndFocus(resolved.geometry, resolved.bbox);
      }
      pendingInitialQuery = csCode;
      pendingInitialTab = "search";
      app.openRightPanel?.(PANEL_ID);
    } else if (csQuery) {
      pendingInitialQuery = csQuery;
      pendingInitialTab = "search";
      app.openRightPanel?.(PANEL_ID);
    }
  },

  deactivate(app) {
    for (const dispose of disposers) dispose();
    disposers = [];
    app.closeRightPanel?.(PANEL_ID);
    if (fallbackControl) {
      app.removeMapControl(fallbackControl);
      fallbackControl = null;
    }
    if (overlay) {
      overlay.unmount();
      overlay = null;
    }
    pendingInitialQuery = "";
  },

  getMapControlPosition() {
    return controlPosition;
  },

  setMapControlPosition(app, nextPosition) {
    controlPosition = nextPosition;
    if (!fallbackControl) return;
    app.removeMapControl(fallbackControl);
    app.addMapControl(fallbackControl, controlPosition);
  },

  getProjectState() {
    // Only non-secret settings are ever persisted in project files.
    return { ...settings };
  },

  applyProjectState(_app, state) {
    if (!state || typeof state !== "object" || Array.isArray(state)) return false;
    settings = normalizeCoreStackSettings(state);
    return true;
  },
};

export default plugin;
