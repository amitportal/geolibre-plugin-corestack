import {
  CREDENTIAL_API_KEY_NAME,
  CREDENTIAL_APPROVED_ORIGIN_NAME,
  CURATED_CORESTACK_LAYERS,
  DEFAULT_CORESTACK_API_URL,
  LOCAL_CORESTACK_API_URL,
  canAttachSavedApiKey,
  normalizeCoreStackSettings,
  searchCoreStackGazetteer,
  type CoreStackSearchScope,
  type CoreStackSettings,
  type GazetteerHit,
} from "./api";
import {
  enrichFeatureCollectionWithLocationCodes,
  normalizeIndianPin,
  resolveLocationCode,
  searchLoadedLayers,
  type LoadedLayerSearchHit,
  type ResolvedLocationCode,
} from "./codes-and-fuzzy";
import type { CoreStackOverlayController } from "./highlight-overlay";
import { getControlMap, type GeoLibreAppAPI } from "./host-api";

export interface CoreStackPanelCallbacks {
  getSettings: () => CoreStackSettings;
  updateSettings: (patch: Partial<CoreStackSettings>) => void;
  setActiveTab?: (tab: "search" | "layers" | "settings") => void;
}

function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => false,
    );
  }
  return Promise.resolve(false);
}

function shareUrlForCode(code: string): string {
  if (typeof window === "undefined") {
    return `?cs_code=${encodeURIComponent(code)}&plugin=geolibre-corestack`;
  }
  const url = new URL(window.location.href);
  url.searchParams.set("cs_code", code);
  url.searchParams.set("plugin", "geolibre-corestack");
  return url.toString();
}

export function renderCoreStackPanel(
  container: HTMLElement,
  app: GeoLibreAppAPI,
  overlay: CoreStackOverlayController,
  callbacks: CoreStackPanelCallbacks,
  initialTab: "search" | "layers" | "settings" = "search",
  initialQuery = "",
): () => void {
  const root = document.createElement("div");
  root.className = "gl-corestack-panel";

  let activeTab: "search" | "layers" | "settings" = initialTab;
  let activeScope: CoreStackSearchScope = callbacks.getSettings().defaultScope;
  let searchAbort: AbortController | null = null;
  let codeMatch: ResolvedLocationCode | null = null;
  let layerHits: LoadedLayerSearchHit[] = [];
  let remoteHits: GazetteerHit[] = [];
  let remoteStatus = "";

  // --- Tabs Bar ---
  const tabBar = document.createElement("div");
  tabBar.className = "gl-corestack-tabs";
  const tabDefs: Array<{ id: "search" | "layers" | "settings"; label: string }> = [
    { id: "search", label: "Search & Codes" },
    { id: "layers", label: "Watersheds & Layers" },
    { id: "settings", label: "API & Keys" },
  ];
  const tabButtons = new Map<string, HTMLButtonElement>();
  for (const def of tabDefs) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gl-corestack-tab";
    btn.textContent = def.label;
    btn.onclick = () => {
      activeTab = def.id;
      renderTabs();
    };
    tabButtons.set(def.id, btn);
    tabBar.appendChild(btn);
  }

  const body = document.createElement("div");
  body.className = "gl-corestack-body";

  // --- TAB 1: SEARCH & CODES ---
  const searchPane = document.createElement("div");
  searchPane.className = "gl-corestack-pane";

  const searchForm = document.createElement("form");
  searchForm.className = "gl-corestack-row";
  const searchInput = document.createElement("input");
  searchInput.type = "text";
  searchInput.className = "gl-corestack-input";
  searchInput.placeholder = "Village, MWS, PIN, Plus Code, DIGIPIN, or CS-MWS:…";
  searchInput.value = initialQuery;
  const searchBtn = document.createElement("button");
  searchBtn.type = "submit";
  searchBtn.className = "gl-corestack-btn gl-corestack-btn-primary";
  searchBtn.textContent = "Search";
  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "gl-corestack-btn";
  clearBtn.textContent = "Clear";
  searchForm.append(searchInput, searchBtn, clearBtn);

  const scopeRow = document.createElement("div");
  scopeRow.className = "gl-corestack-scopes";
  const scopeDefs: Array<{ id: CoreStackSearchScope; label: string }> = [
    { id: "auto", label: "Smart" },
    { id: "view", label: "In View" },
    { id: "nearby", label: "Nearby" },
    { id: "india", label: "All India" },
  ];
  const scopeBtns = new Map<CoreStackSearchScope, HTMLButtonElement>();
  for (const sc of scopeDefs) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gl-corestack-pill";
    b.textContent = sc.label;
    b.onclick = () => {
      activeScope = sc.id;
      callbacks.updateSettings({ defaultScope: sc.id });
      updateScopePills();
      if (searchInput.value.trim().length >= 2) void runQuery(searchInput.value.trim());
    };
    scopeBtns.set(sc.id, b);
    scopeRow.appendChild(b);
  }

  const statusLine = document.createElement("div");
  statusLine.className = "gl-corestack-status";
  const resultsEl = document.createElement("div");
  resultsEl.className = "gl-corestack-results";

  searchPane.append(searchForm, scopeRow, statusLine, resultsEl);

  // --- TAB 2: WATERSHEDS & LAYERS ---
  const layersPane = document.createElement("div");
  layersPane.className = "gl-corestack-pane";

  const inspectCard = document.createElement("section");
  inspectCard.className = "gl-corestack-card";
  const inspectHeading = document.createElement("h4");
  inspectHeading.className = "gl-corestack-heading";
  inspectHeading.textContent = "Map-Click Location Code Inspector";
  const inspectToggleLabel = document.createElement("label");
  inspectToggleLabel.className = "gl-corestack-check";
  const inspectToggle = document.createElement("input");
  inspectToggle.type = "checkbox";
  inspectToggle.checked = overlay.isClickInspectEnabled();
  inspectToggle.onchange = () => overlay.setClickInspectEnabled(inspectToggle.checked);
  const inspectToggleText = document.createElement("span");
  inspectToggleText.textContent = "Click map to generate OLC, DIGIPIN & CS-PT handle";
  inspectToggleLabel.append(inspectToggle, inspectToggleText);
  const inspectedBox = document.createElement("div");
  inspectedBox.className = "gl-corestack-inspected";
  inspectCard.append(inspectHeading, inspectToggleLabel, inspectedBox);

  const enrichCard = document.createElement("section");
  enrichCard.className = "gl-corestack-card";
  const enrichHeading = document.createElement("h4");
  enrichHeading.className = "gl-corestack-heading";
  enrichHeading.textContent = "Enrich Loaded Vector Layer";
  const enrichHint = document.createElement("p");
  enrichHint.className = "gl-corestack-hint";
  enrichHint.textContent =
    "Adds OLC (Plus Code), DIGIPIN, and CS-* entity handle columns to every feature in a loaded vector layer.";
  const enrichRow = document.createElement("div");
  enrichRow.className = "gl-corestack-row";
  const layerSelect = document.createElement("select");
  layerSelect.className = "gl-corestack-select";
  const enrichBtn = document.createElement("button");
  enrichBtn.type = "button";
  enrichBtn.className = "gl-corestack-btn gl-corestack-btn-primary";
  enrichBtn.textContent = "Enrich";
  const enrichStatus = document.createElement("div");
  enrichStatus.className = "gl-corestack-status";
  enrichRow.append(layerSelect, enrichBtn);
  enrichCard.append(enrichHeading, enrichHint, enrichRow, enrichStatus);

  const wmsCard = document.createElement("section");
  wmsCard.className = "gl-corestack-card";
  const wmsHeading = document.createElement("h4");
  wmsHeading.className = "gl-corestack-heading";
  wmsHeading.textContent = "CoRE Stack GeoServer Layers (WMS)";
  const wmsList = document.createElement("div");
  wmsList.className = "gl-corestack-wms-list";
  const wmsStatus = document.createElement("div");
  wmsStatus.className = "gl-corestack-status";

  for (const preset of CURATED_CORESTACK_LAYERS) {
    const item = document.createElement("div");
    item.className = "gl-corestack-wms-item";
    const info = document.createElement("div");
    info.className = "gl-corestack-wms-info";
    const title = document.createElement("strong");
    title.textContent = preset.name.replace(/^CoRE Stack — /, "");
    const desc = document.createElement("span");
    desc.textContent = `${preset.category} · ${preset.description}`;
    info.append(title, desc);
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "gl-corestack-btn";
    addBtn.textContent = "Add";
    addBtn.onclick = () => {
      if (!app.addWmsLayer) {
        wmsStatus.textContent = "This host build does not expose addWmsLayer.";
        return;
      }
      const wmsUrl = callbacks.getSettings().geoserverWmsUrl;
      const layerId = app.addWmsLayer(preset.name, {
        url: wmsUrl,
        layers: preset.wmsLayer,
        transparent: true,
        opacity: preset.opacity,
        bounds: [68.0, 6.5, 97.5, 37.5],
        attribution: "CoRE Stack (core-stack.org)",
        metadata: { source: "geolibre-corestack", presetId: preset.id },
      });
      const groupId = app.addLayerGroup?.("CoRE Stack");
      if (groupId) app.moveLayersToGroup?.([layerId], groupId);
      wmsStatus.textContent = `Added "${preset.name}".`;
    };
    item.append(info, addBtn);
    wmsList.appendChild(item);
  }
  wmsCard.append(wmsHeading, wmsList, wmsStatus);

  layersPane.append(inspectCard, enrichCard, wmsCard);

  // --- TAB 3: SETTINGS & API KEYS ---
  const settingsPane = document.createElement("div");
  settingsPane.className = "gl-corestack-pane";

  const apiCard = document.createElement("section");
  apiCard.className = "gl-corestack-card";
  const apiHeading = document.createElement("h4");
  apiHeading.className = "gl-corestack-heading";
  apiHeading.textContent = "CoRE Stack Backend Endpoint";

  const presetBtns = document.createElement("div");
  presetBtns.className = "gl-corestack-actions";
  const officialBtn = document.createElement("button");
  officialBtn.type = "button";
  officialBtn.className = "gl-corestack-btn";
  officialBtn.textContent = "Official API";
  const localBtn = document.createElement("button");
  localBtn.type = "button";
  localBtn.className = "gl-corestack-btn";
  localBtn.textContent = "Local Dev (:8000)";
  presetBtns.append(officialBtn, localBtn);

  const apiUrlInput = document.createElement("input");
  apiUrlInput.type = "url";
  apiUrlInput.className = "gl-corestack-input";
  apiUrlInput.value = callbacks.getSettings().apiBaseUrl;

  const wmsUrlInput = document.createElement("input");
  wmsUrlInput.type = "url";
  wmsUrlInput.className = "gl-corestack-input";
  wmsUrlInput.value = callbacks.getSettings().geoserverWmsUrl;

  const saveEndpointsBtn = document.createElement("button");
  saveEndpointsBtn.type = "button";
  saveEndpointsBtn.className = "gl-corestack-btn gl-corestack-btn-primary";
  saveEndpointsBtn.textContent = "Save Endpoints";

  const endpointNotice = document.createElement("div");
  endpointNotice.className = "gl-corestack-status";

  apiCard.append(
    apiHeading,
    presetBtns,
    makeLabeledField("Gazetteer API Base URL", apiUrlInput),
    makeLabeledField("GeoServer WMS URL", wmsUrlInput),
    saveEndpointsBtn,
    endpointNotice,
  );

  const keyCard = document.createElement("section");
  keyCard.className = "gl-corestack-card";
  const keyHeading = document.createElement("h4");
  keyHeading.className = "gl-corestack-heading";
  keyHeading.textContent = "Device-Stored API Key (Optional)";
  const keyHint = document.createElement("p");
  keyHint.className = "gl-corestack-hint";
  const storageWhere = app.credentials?.location?.() === "keychain" ? "OS Keychain" : "device browser storage";
  keyHint.textContent = `Stored in ${storageWhere} (never saved in project files). Sent only to official CoRE Stack origins or an origin you explicitly approve below.`;

  const apiKeyInput = document.createElement("input");
  apiKeyInput.type = "password";
  apiKeyInput.className = "gl-corestack-input";
  apiKeyInput.placeholder = app.credentials?.get(CREDENTIAL_API_KEY_NAME)
    ? "•••••••• (saved on device)"
    : "Paste X-API-Key (optional)…";

  const keyActions = document.createElement("div");
  keyActions.className = "gl-corestack-actions";
  const saveKeyBtn = document.createElement("button");
  saveKeyBtn.type = "button";
  saveKeyBtn.className = "gl-corestack-btn gl-corestack-btn-primary";
  saveKeyBtn.textContent = "Save Key";
  const clearKeyBtn = document.createElement("button");
  clearKeyBtn.type = "button";
  clearKeyBtn.className = "gl-corestack-btn";
  clearKeyBtn.textContent = "Remove Key";
  const approveHostBtn = document.createElement("button");
  approveHostBtn.type = "button";
  approveHostBtn.className = "gl-corestack-btn";
  approveHostBtn.textContent = "Trust Current Custom Host";
  keyActions.append(saveKeyBtn, clearKeyBtn, approveHostBtn);

  const keyStatus = document.createElement("div");
  keyStatus.className = "gl-corestack-status";
  keyCard.append(keyHeading, keyHint, apiKeyInput, keyActions, keyStatus);

  settingsPane.append(apiCard, keyCard);

  body.append(searchPane, layersPane, settingsPane);
  root.append(tabBar, body);
  container.appendChild(root);

  // --- Helpers & Event Wiring ---
  function updateScopePills(): void {
    for (const [id, btn] of scopeBtns) {
      btn.classList.toggle("is-active", id === activeScope);
    }
  }

  function refreshLayerDropdown(): void {
    layerSelect.replaceChildren();
    const layers = app.listLayers?.() ?? [];
    if (layers.length === 0) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "No vector layers loaded";
      layerSelect.appendChild(opt);
      enrichBtn.disabled = true;
      return;
    }
    enrichBtn.disabled = false;
    for (const layer of layers) {
      const opt = document.createElement("option");
      opt.value = layer.id;
      opt.textContent = `${layer.name} (${layer.type})`;
      layerSelect.appendChild(opt);
    }
  }

  function updateTrustNotice(): void {
    const curUrl = callbacks.getSettings().apiBaseUrl;
    const approved = app.credentials?.get(CREDENTIAL_APPROVED_ORIGIN_NAME) || null;
    const hasKey = Boolean(app.credentials?.get(CREDENTIAL_API_KEY_NAME));
    if (!hasKey) {
      keyStatus.textContent = "No API key saved (public search works without a key where enabled).";
      approveHostBtn.style.display = "none";
      return;
    }
    if (canAttachSavedApiKey(curUrl, approved)) {
      keyStatus.textContent = `Saved key is trusted for ${new URL(curUrl).origin}.`;
      approveHostBtn.style.display = "none";
    } else {
      keyStatus.textContent = `Security guard: saved key will NOT be sent to untrusted host ${new URL(curUrl).origin} until approved.`;
      approveHostBtn.style.display = "";
    }
  }

  function renderTabs(): void {
    for (const [id, btn] of tabButtons) {
      btn.classList.toggle("is-active", id === activeTab);
    }
    searchPane.style.display = activeTab === "search" ? "flex" : "none";
    layersPane.style.display = activeTab === "layers" ? "flex" : "none";
    settingsPane.style.display = activeTab === "settings" ? "flex" : "none";
    if (activeTab === "layers") refreshLayerDropdown();
    if (activeTab === "settings") {
      apiUrlInput.value = callbacks.getSettings().apiBaseUrl;
      wmsUrlInput.value = callbacks.getSettings().geoserverWmsUrl;
      updateTrustNotice();
    }
  }

  function renderInspected(): void {
    const pt = overlay.getInspectedPoint();
    inspectedBox.replaceChildren();
    if (!pt) {
      inspectedBox.textContent = "Enable click inspector above and click anywhere on the map.";
      return;
    }
    const line1 = document.createElement("div");
    line1.textContent = `Coords: ${pt.lat.toFixed(6)}, ${pt.lon.toFixed(6)}`;
    const chips = document.createElement("div");
    chips.className = "gl-corestack-actions";
    const items: Array<[string, string]> = [
      ["OLC", pt.olc],
      ...(pt.digipin ? ([["DIGIPIN", pt.digipin]] as Array<[string, string]>) : []),
      ["CS Handle", pt.csHandle],
    ];
    for (const [label, val] of items) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "gl-corestack-chip";
      b.textContent = `${label}: ${val}`;
      b.onclick = () => void copyText(val);
      chips.appendChild(b);
    }
    inspectedBox.append(line1, chips);
  }

  function makeCodeChips(olc: string, digipin: string | null, csHandle: string): HTMLElement {
    const row = document.createElement("div");
    row.className = "gl-corestack-actions";
    const pairs: Array<[string, string]> = [
      ["OLC", olc],
      ...(digipin ? ([["DIGIPIN", digipin]] as Array<[string, string]>) : []),
      ["Copy CS-*", csHandle],
    ];
    for (const [label, value] of pairs) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gl-corestack-chip";
      btn.textContent = label === "Copy CS-*" ? value : `${label}: ${value}`;
      btn.onclick = (e) => {
        e.stopPropagation();
        void copyText(value).then((ok) => {
          statusLine.textContent = ok ? `Copied ${value}.` : value;
        });
      };
      row.appendChild(btn);
    }
    const linkBtn = document.createElement("button");
    linkBtn.type = "button";
    linkBtn.className = "gl-corestack-chip";
    linkBtn.textContent = "Copy Link";
    linkBtn.onclick = (e) => {
      e.stopPropagation();
      const link = shareUrlForCode(csHandle);
      void copyText(link).then((ok) => {
        statusLine.textContent = ok ? "Copied shareable ?cs_code= link." : link;
      });
    };
    row.appendChild(linkBtn);
    return row;
  }

  function renderResults(): void {
    resultsEl.replaceChildren();
    if (codeMatch) {
      const m = codeMatch;
      const card = document.createElement("div");
      card.className = "gl-corestack-hit gl-corestack-hit-code";
      const header = document.createElement("div");
      header.className = "gl-corestack-hit-head";
      const title = document.createElement("strong");
      title.textContent = m.label;
      const badge = document.createElement("span");
      badge.className = "gl-corestack-badge";
      badge.textContent = m.kind.toUpperCase();
      header.append(title, badge);

      const coords = document.createElement("div");
      coords.className = "gl-corestack-sub";
      coords.textContent = `${m.lat.toFixed(6)}, ${m.lon.toFixed(6)}`;

      const zoomBtn = document.createElement("button");
      zoomBtn.type = "button";
      zoomBtn.className = "gl-corestack-btn gl-corestack-btn-primary";
      zoomBtn.textContent = "Focus on Map";
      zoomBtn.onclick = () => {
        overlay.highlightAndFocus(m.geometry, m.bbox);
        app.setUrlParameters?.(new URLSearchParams({ cs_code: m.csHandle }));
      };

      card.append(header, coords, makeCodeChips(m.olc, m.digipin, m.csHandle), zoomBtn);

      if (m.alternateIndiaSwap) {
        const swap = m.alternateIndiaSwap;
        const swapBtn = document.createElement("button");
        swapBtn.type = "button";
        swapBtn.className = "gl-corestack-btn";
        swapBtn.textContent = `Did you mean India (${swap.lat.toFixed(4)}°N, ${swap.lon.toFixed(4)}°E)?`;
        swapBtn.onclick = () => {
          searchInput.value = `${swap.lat}, ${swap.lon}`;
          void runQuery(searchInput.value);
        };
        card.appendChild(swapBtn);
      }
      resultsEl.appendChild(card);
    }

    if (layerHits.length > 0) {
      const h = document.createElement("div");
      h.className = "gl-corestack-group-label";
      h.textContent = `Loaded Map Layers (${layerHits.length})`;
      resultsEl.appendChild(h);
      for (const hit of layerHits) {
        const card = document.createElement("div");
        card.className = "gl-corestack-hit";
        card.onclick = () => {
          overlay.highlightAndFocus(hit.geometry, hit.bbox);
          app.setUrlParameters?.(new URLSearchParams({ cs_code: hit.csHandle }));
        };
        const head = document.createElement("div");
        head.className = "gl-corestack-hit-head";
        const title = document.createElement("strong");
        title.textContent = hit.value;
        head.appendChild(title);
        if (hit.inView) {
          const b = document.createElement("span");
          b.className = "gl-corestack-badge";
          b.textContent = "IN VIEW";
          head.appendChild(b);
        }
        const sub = document.createElement("div");
        sub.className = "gl-corestack-sub";
        sub.textContent = `${hit.layerName} · ${hit.field}`;
        card.append(head, sub, makeCodeChips(hit.olc, hit.digipin, hit.csHandle));
        resultsEl.appendChild(card);
      }
    }

    if (remoteHits.length > 0) {
      const h = document.createElement("div");
      h.className = "gl-corestack-group-label";
      h.textContent = `CoRE Stack Gazetteer (${remoteHits.length})`;
      resultsEl.appendChild(h);
      for (const hit of remoteHits) {
        const card = document.createElement("div");
        card.className = "gl-corestack-hit";
        card.onclick = () => {
          overlay.highlightAndFocus(hit.geometry, hit.bbox);
          app.setUrlParameters?.(new URLSearchParams({ cs_code: hit.csHandle }));
        };
        const head = document.createElement("div");
        head.className = "gl-corestack-hit-head";
        const title = document.createElement("strong");
        title.textContent = hit.displayName;
        head.appendChild(title);
        if (hit.inView) {
          const b = document.createElement("span");
          b.className = "gl-corestack-badge";
          b.textContent = "IN VIEW";
          head.appendChild(b);
        }
        const sub = document.createElement("div");
        sub.className = "gl-corestack-sub";
        sub.textContent = hit.subtitle;
        card.append(head, sub, makeCodeChips(hit.olc, hit.digipin, hit.csHandle));
        resultsEl.appendChild(card);
      }
    }

    if (!codeMatch && layerHits.length === 0 && remoteHits.length === 0 && remoteStatus) {
      const empty = document.createElement("p");
      empty.className = "gl-corestack-hint";
      empty.textContent = remoteStatus;
      resultsEl.appendChild(empty);
    }
  }

  async function runQuery(rawQuery: string): Promise<void> {
    searchAbort?.abort();
    const q = rawQuery.trim();
    if (!q) return;

    const viewBounds = app.getViewBounds?.() ?? null;
    const refCenter: [number, number] | null = viewBounds
      ? [(viewBounds[0] + viewBounds[2]) / 2, (viewBounds[1] + viewBounds[3]) / 2]
      : null;

    codeMatch = resolveLocationCode(q, refCenter);
    layerHits = searchLoadedLayers(app, q, viewBounds, 8);
    remoteHits = [];
    remoteStatus = "";

    if (codeMatch) {
      statusLine.textContent = `Resolved locally: ${codeMatch.label}`;
      overlay.highlightAndFocus(codeMatch.geometry, codeMatch.bbox);
      renderResults();
      return;
    }

    const pin = normalizeIndianPin(q);
    statusLine.textContent = pin
      ? `Searching CoRE Stack gazetteer for PIN ${pin}…`
      : `Searching CoRE Stack gazetteer (${activeScope})…`;
    renderResults();

    const controller = new AbortController();
    searchAbort = controller;
    const map = getControlMap(app);
    const zoom = map?.getZoom?.();
    const { hits, error } = await searchCoreStackGazetteer(app, callbacks.getSettings(), pin ?? q, {
      scope: activeScope,
      viewBounds,
      zoom,
      limit: 8,
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;
    remoteHits = hits;
    if (error) {
      remoteStatus =
        layerHits.length > 0
          ? `Showing ${layerHits.length} local layer match(es). Remote gazetteer unavailable (${error}).`
          : `Remote gazetteer unavailable (${error}). Offline Plus Codes, DIGIPIN, CS-* handles, and loaded layers still work.`;
      statusLine.textContent = remoteStatus;
    } else if (hits.length === 0) {
      remoteStatus = "No gazetteer results found for this query.";
      statusLine.textContent = layerHits.length
        ? `${layerHits.length} loaded-layer match(es).`
        : remoteStatus;
    } else {
      statusLine.textContent = `Found ${hits.length} gazetteer result(s).`;
    }
    renderResults();
  }

  searchForm.onsubmit = (e) => {
    e.preventDefault();
    void runQuery(searchInput.value);
  };

  clearBtn.onclick = () => {
    searchAbort?.abort();
    searchInput.value = "";
    codeMatch = null;
    layerHits = [];
    remoteHits = [];
    remoteStatus = "";
    statusLine.textContent = "";
    overlay.clearHighlight();
    app.setUrlParameters?.(new URLSearchParams());
    renderResults();
  };

  enrichBtn.onclick = () => {
    const layerId = layerSelect.value;
    if (!layerId || !app.getLayerFeatures || !app.updateGeoJsonLayer) {
      enrichStatus.textContent = "Select a loaded vector layer to enrich.";
      return;
    }
    const summary = (app.listLayers?.() ?? []).find((l) => l.id === layerId);
    const features = app.getLayerFeatures(layerId);
    const { fc, enrichedCount } = enrichFeatureCollectionWithLocationCodes(
      summary?.name ?? layerId,
      features,
    );
    const ok = app.updateGeoJsonLayer(layerId, fc);
    enrichStatus.textContent = ok
      ? `Enriched ${enrichedCount} feature(s) in "${summary?.name ?? layerId}" with olc, digipin, and cs_handle.`
      : "Could not update layer (it may be read-only or currently in GeoEditor).";
  };

  officialBtn.onclick = () => {
    apiUrlInput.value = DEFAULT_CORESTACK_API_URL;
    callbacks.updateSettings({ apiBaseUrl: DEFAULT_CORESTACK_API_URL });
    endpointNotice.textContent = "Switched to official CoRE Stack API.";
    updateTrustNotice();
  };

  localBtn.onclick = () => {
    apiUrlInput.value = LOCAL_CORESTACK_API_URL;
    callbacks.updateSettings({ apiBaseUrl: LOCAL_CORESTACK_API_URL });
    endpointNotice.textContent = "Switched to local backend (http://localhost:8000).";
    updateTrustNotice();
  };

  saveEndpointsBtn.onclick = () => {
    const next = normalizeCoreStackSettings({
      ...callbacks.getSettings(),
      apiBaseUrl: apiUrlInput.value,
      geoserverWmsUrl: wmsUrlInput.value,
    });
    callbacks.updateSettings(next);
    apiUrlInput.value = next.apiBaseUrl;
    wmsUrlInput.value = next.geoserverWmsUrl;
    endpointNotice.textContent = "Saved endpoint URLs.";
    updateTrustNotice();
  };

  saveKeyBtn.onclick = () => {
    const raw = apiKeyInput.value.trim();
    if (!raw) return;
    app.credentials?.set(CREDENTIAL_API_KEY_NAME, raw);
    apiKeyInput.value = "";
    apiKeyInput.placeholder = "•••••••• (saved on device)";
    updateTrustNotice();
  };

  clearKeyBtn.onclick = () => {
    app.credentials?.set(CREDENTIAL_API_KEY_NAME, "");
    app.credentials?.set(CREDENTIAL_APPROVED_ORIGIN_NAME, "");
    apiKeyInput.value = "";
    apiKeyInput.placeholder = "Paste X-API-Key (optional)…";
    updateTrustNotice();
  };

  approveHostBtn.onclick = () => {
    try {
      const origin = new URL(callbacks.getSettings().apiBaseUrl).origin;
      app.credentials?.set(CREDENTIAL_APPROVED_ORIGIN_NAME, origin);
      updateTrustNotice();
    } catch {
      keyStatus.textContent = "Invalid API URL.";
    }
  };

  updateScopePills();
  renderTabs();
  renderInspected();
  const unsubOverlay = overlay.subscribe(renderInspected);

  if (initialQuery.trim()) {
    void runQuery(initialQuery.trim());
  }

  return () => {
    searchAbort?.abort();
    unsubOverlay();
    root.remove();
  };
}

function makeLabeledField(labelText: string, control: HTMLElement): HTMLLabelElement {
  const label = document.createElement("label");
  label.className = "gl-corestack-field";
  const span = document.createElement("span");
  span.textContent = labelText;
  label.append(span, control);
  return label;
}
