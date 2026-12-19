/**
 * CoRE Stack Explorer 4-Tab Docked Right Workbench (`registerRightPanel`).
 * 100% pure DOM/SVG construction (zero `innerHTML`, zero external frameworks).
 */

import {
  computeVectorIndicatorStats,
  listNumericVectorFields,
  NRM_SUITABILITY_PRESETS,
  type RasterCriterionRule,
} from "./analytics";
import { createCoreStackLogoSvg } from "./brand";
import {
  renderAnnualBudgetSvg,
  renderElevationProfileSvg,
  renderFortnightlyHydrographSvg,
  renderHistogramSvg,
  renderHorizontalBreakdownSvg,
  renderMiniSparklineSvg,
  renderWaterbodySeasonSvg,
} from "./charts-svg";
import {
  resolveLocationCode,
  searchLoadedLayers,
  type LoadedLayerSearchHit,
  type ResolvedLocationCode,
} from "./codes-and-fuzzy";
import { clearEl, copyToClipboard, el, formatBytes, titleCaseSlug } from "./dom";
import type { CoreStackWorkbenchState, WorkbenchTabId } from "./inspector";
import { inferGeometryKindFromFeatures } from "./layer-loader";
import {
  buildBundlePreflightManifest,
  GUIDED_METHODOLOGY_BUNDLES,
  resolveStacdLineage,
  STACD_PIPELINE_DAGS,
} from "./methodologies";
import {
  searchCoreStackGazetteer,
  type CoreStackSearchScope,
  type GazetteerHit,
  type StacSearchHit,
} from "./stac-client";
import { buildGraduatedStyleJson, CHOROPLETH_RAMPS } from "./styling";
import { geometryBbox } from "./water-flow";

const TABS: readonly { id: WorkbenchTabId; label: string }[] = [
  { id: "explore", label: "Explore" },
  { id: "inspect", label: "Inspect" },
  { id: "flow", label: "Flow & Time" },
  { id: "analyze", label: "Analyze & DPR" },
];

export interface CoreStackWorkbenchPanelHandle {
  focusQuery: (query: string) => void;
  setSearchScope: (scope: CoreStackSearchScope) => void;
  dispose: () => void;
}

export function mountCoreStackWorkbench(
  container: HTMLElement,
  state: CoreStackWorkbenchState,
): CoreStackWorkbenchPanelHandle {
  const { app, client, loader, mapController } = state.deps;

  let searchQuery = "";
  let searchScope: CoreStackSearchScope = state.deps.getSettings().defaultScope;
  let resolvedCodeHit: ResolvedLocationCode | null = null;
  let stacSearchHits: StacSearchHit[] = [];
  let loadedLayerHits: LoadedLayerSearchHit[] = [];
  let remoteHits: GazetteerHit[] = [];
  let remoteLoading = false;
  let remoteError = "";
  let searchAbort: AbortController | null = null;

  // Explore tab local UI state
  let selectedState = state.activeBlock?.state ?? "";
  let selectedDistrict = state.activeBlock?.district ?? "";
  let selectedTheme = "All";
  let selectedBundleId = GUIDED_METHODOLOGY_BUNDLES[0].id;
  let selectedYearByLayerKey = new Map<string, string>();
  let selectedStacdAlgoId = "clart_scoring";
  let showPanIndia = false;
  let showLedger = false;

  // Flow tab local UI state
  let wbMetric = "RunOff";
  let wbExtrude3d = false;
  let manualMwsUid = "";

  // Analyze tab local UI state
  let stressTierFilter: string = "All";
  let indicatorLayerId = "";
  let indicatorField = "";
  let indicatorRamp = "viridis";
  let indicator3d = false;
  let enrichLayerId = "";
  let customRule1Key = "clart_raster";
  let customRule1Classes = "1,2";
  let customRule2Key = "slope_percentage_raster";
  let customRule2Min = "0";
  let customRule2Max = "8";
  let showSettings = false;

  const root = el("div", { className: "gl-corestack-root" });
  container.append(root);

  const runSearch = async (query: string, includeRemote = false) => {
    searchQuery = query;
    const trimmed = query.trim();
    const vb = app.getViewBounds?.() ?? null;
    const ref: [number, number] | null = vb ? [(vb[0] + vb[2]) / 2, (vb[1] + vb[3]) / 2] : null;

    resolvedCodeHit = trimmed ? resolveLocationCode(trimmed, ref) : null;
    stacSearchHits = trimmed.length >= 2 ? client.searchIndex(trimmed, vb, 10) : [];
    loadedLayerHits = trimmed.length >= 2 ? searchLoadedLayers(app, trimmed, vb, 6) : [];

    if (!includeRemote || trimmed.length < 2 || resolvedCodeHit) {
      remoteHits = [];
      remoteError = "";
      remoteLoading = false;
      render();
      return;
    }

    searchAbort?.abort();
    searchAbort = new AbortController();
    remoteLoading = true;
    remoteError = "";
    render();

    const res = await searchCoreStackGazetteer(app, state.deps.getSettings(), trimmed, {
      scope: searchScope,
      viewBounds: vb,
      limit: 8,
      signal: searchAbort.signal,
    });
    if (searchAbort.signal.aborted) return;
    remoteHits = res.hits;
    remoteError = res.error ?? "";
    remoteLoading = false;
    render();
  };

  const makeDeepLink = (params: Record<string, string>): string => {
    const base =
      typeof window !== "undefined" && window.location?.href
        ? window.location.href.split("?")[0]
        : "https://web.geolibre.app/";
    const qs = new URLSearchParams({ plugin: "geolibre-corestack", ...params });
    return `${base}?${qs.toString()}`;
  };

  const renderHeader = (): HTMLElement => {
    const clickMode = mapController.getClickMode();
    const is3d = app.isTerrainEnabled?.() ?? false;
    const blk = state.activeBlock;

    return el(
      "div",
      { className: "gl-corestack-header" },
      el(
        "div",
        { className: "gl-corestack-header-top" },
        el(
          "div",
          { className: "gl-corestack-brand" },
          createCoreStackLogoSvg(26),
          el(
            "div",
            { className: "gl-corestack-brand-text" },
            el("div", { className: "gl-corestack-title", text: "CoRE Stack Explorer" }),
            el("div", {
              className: "gl-corestack-subtitle",
              text: blk
                ? `${blk.blockLabel} · ${blk.districtLabel}, ${blk.stateLabel}`
                : "643 Indian Blocks · Direct STAC · Hydrology",
            }),
          ),
        ),
        el(
          "div",
          { className: "gl-corestack-header-actions" },
          el("button", {
            type: "button",
            className: "gl-corestack-icon-btn",
            title: "Sync Active Block to Current Map View",
            text: "⟳",
            onClick: () => {
              void state.syncBlockToView();
            },
          }),
          el("button", {
            type: "button",
            className: `gl-corestack-icon-btn${clickMode === "inspect" ? " is-active" : ""}`,
            title: "Toggle Map Click Site Inspector",
            text: "+",
            onClick: () => {
              mapController.setClickMode(clickMode === "inspect" ? "off" : "inspect");
            },
          }),
          el("button", {
            type: "button",
            className: `gl-corestack-icon-btn${is3d ? " is-active" : ""}`,
            title: "Toggle 3D Ridge-to-Valley Terrain View",
            text: "3D",
            onClick: () => {
              mapController.flyTo3dWatershedView({ bbox: blk?.bbox });
            },
          }),
          el("button", {
            type: "button",
            className: "gl-corestack-icon-btn",
            title: "Open Floating Water-Flow & Chart Studio",
            text: "▣",
            onClick: () => state.deps.openFloatingStudio(),
          }),
        ),
      ),
      el(
        "div",
        { className: "gl-corestack-tabs", attrs: { role: "tablist" } },
        ...TABS.map((t) =>
          el("button", {
            type: "button",
            className: `gl-corestack-tab${state.activeTab === t.id ? " is-active" : ""}`,
            text: t.label,
            attrs: { role: "tab", "aria-selected": state.activeTab === t.id ? "true" : "false" },
            onClick: () => state.setTab(t.id),
          }),
        ),
      ),
    );
  };

  const renderStatusStrip = (): HTMLElement | null => {
    if (state.busyMessage) {
      return el("div", { className: "gl-corestack-banner is-busy", text: `Loading: ${state.busyMessage}` });
    }
    if (state.errorMessage) {
      return el("div", { className: "gl-corestack-banner is-error", text: `! ${state.errorMessage}` });
    }
    if (state.statusMessage) {
      return el("div", { className: "gl-corestack-banner is-ok", text: state.statusMessage });
    }
    return null;
  };

  // -------------------------------------------------------------------------
  // TAB 1: EXPLORE & METHODOLOGY BUNDLES
  // -------------------------------------------------------------------------
  const renderExploreTab = (): HTMLElement => {
    const frag = el("div", { className: "gl-corestack-section-stack" });

    // 1. Unified 9-Script Indic + Spatial Code Search
    const searchInput = el("input", {
      type: "text",
      className: "gl-corestack-input",
      value: searchQuery,
      attrs: { "data-cs-search": "1" },
      placeholder: "Search block (हिन्दी/தமிழ்/తెలుగు/English), Plus Code, DIGIPIN, CS-*…",
      onInput: (ev) => {
        const val = (ev.target as HTMLInputElement).value;
        void runSearch(val, false);
      },
    });
    const searchForm = el(
      "form",
      {
        className: "gl-corestack-search-row",
        onSubmit: (ev) => {
          ev.preventDefault();
          void runSearch(searchInput.value, true);
        },
      },
      searchInput,
      el("button", {
        type: "submit",
        className: "gl-corestack-btn gl-corestack-btn-primary gl-corestack-btn-sm",
        text: "Search",
      }),
    );

    const scopes: readonly [CoreStackSearchScope, string][] = [
      ["auto", "Smart"],
      ["view", "In View"],
      ["nearby", "Nearby"],
      ["india", "All India"],
    ];
    const scopeRow = el(
      "div",
      { className: "gl-corestack-chip-row" },
      ...scopes.map(([sc, label]) =>
        el("button", {
          type: "button",
          className: `gl-corestack-chip${searchScope === sc ? " is-active" : ""}`,
          text: label,
          onClick: () => {
            searchScope = sc;
            state.deps.updateSettings({ defaultScope: sc });
            if (searchQuery.trim().length >= 2) void runSearch(searchQuery, true);
            else render();
          },
        }),
      ),
    );

    const searchCard = el("div", { className: "gl-corestack-card" }, searchForm, scopeRow);

    if (resolvedCodeHit) {
      const hit = resolvedCodeHit;
      searchCard.append(
        el(
          "div",
          { className: "gl-corestack-hit is-accent" },
          el("div", { className: "gl-corestack-hit-title", text: `${hit.label} (${hit.kind.toUpperCase()})` }),
          el("div", { className: "gl-corestack-hit-sub", text: `${hit.olc}${hit.digipin ? ` · ${hit.digipin}` : ""} · ${hit.csHandle}` }),
          el(
            "div",
            { className: "gl-corestack-btn-row" },
            el("button", {
              type: "button",
              className: "gl-corestack-btn gl-corestack-btn-sm gl-corestack-btn-primary",
              text: "Focus & Inspect",
              onClick: () => {
                mapController.highlightAndFocus(hit.geometry, hit.bbox);
                void state.inspectPoint(hit.lon, hit.lat);
              },
            }),
            el("button", {
              type: "button",
              className: "gl-corestack-btn gl-corestack-btn-sm",
              text: "Copy Link",
              onClick: () => {
                void copyToClipboard(makeDeepLink({ cs_code: hit.olc })).then((ok) =>
                  state.setStatus(ok ? "Copied deep link to clipboard." : "Clipboard unavailable."),
                );
              },
            }),
          ),
        ),
      );
    }

    if (stacSearchHits.length > 0) {
      const list = el("div", { className: "gl-corestack-hit-list" });
      for (const hit of stacSearchHits.slice(0, 6)) {
        list.append(
          el(
            "button",
            {
              type: "button",
              className: "gl-corestack-hit-btn",
              onClick: () => {
                if (hit.kind === "block" && hit.block) {
                  selectedState = hit.block.state;
                  selectedDistrict = hit.block.district;
                  void state.selectBlock(hit.block, { zoom: true });
                } else if (hit.kind === "layer" && hit.layerKey) {
                  const series = state.blockSeries.find((s) => s.layerKey === hit.layerKey);
                  if (series) void state.loadStacItemRef(series.latestItem, state.activeBlock);
                  else state.setStatus(`Select a block first to load "${hit.title}".`, true);
                }
              },
            },
            el(
              "div",
              { className: "gl-corestack-hit-title" },
              hit.title,
              hit.inView ? el("span", { className: "gl-corestack-badge is-ok", text: "In View" }) : null,
            ),
            el("div", { className: "gl-corestack-hit-sub", text: hit.subtitle }),
          ),
        );
      }
      searchCard.append(list);
    }

    if (loadedLayerHits.length > 0) {
      const list = el("div", { className: "gl-corestack-hit-list" });
      for (const lh of loadedLayerHits.slice(0, 4)) {
        list.append(
          el(
            "button",
            {
              type: "button",
              className: "gl-corestack-hit-btn",
              onClick: () => {
                mapController.highlightAndFocus(lh.geometry, lh.bbox);
                void state.inspectPoint(lh.lon, lh.lat);
              },
            },
            el("div", { className: "gl-corestack-hit-title", text: `Map Feature: ${lh.value}` }),
            el("div", { className: "gl-corestack-hit-sub", text: `${lh.layerName} (${lh.field}) · ${lh.olc}` }),
          ),
        );
      }
      searchCard.append(list);
    }

    if (remoteLoading) {
      searchCard.append(el("div", { className: "gl-corestack-muted", text: "Querying remote pan-India gazetteer…" }));
    } else if (remoteHits.length > 0) {
      const list = el("div", { className: "gl-corestack-hit-list" });
      for (const rh of remoteHits.slice(0, 5)) {
        list.append(
          el(
            "button",
            {
              type: "button",
              className: "gl-corestack-hit-btn",
              onClick: () => {
                mapController.highlightAndFocus(rh.geometry, rh.bbox);
                void state.inspectPoint(rh.lon, rh.lat);
              },
            },
            el("div", { className: "gl-corestack-hit-title", text: rh.displayName }),
            el("div", { className: "gl-corestack-hit-sub", text: `${rh.subtitle} · ${rh.olc}` }),
          ),
        );
      }
      searchCard.append(list);
    } else if (remoteError) {
      searchCard.append(el("div", { className: "gl-corestack-muted", text: `Remote gazetteer note: ${remoteError}` }));
    }
    frag.append(searchCard);

    // 2. State -> District -> Block Cascading Selector
    const states = client.getStates();
    if (!selectedState && state.activeBlock) selectedState = state.activeBlock.state;
    const districts = selectedState ? client.getDistricts(selectedState) : [];
    if (selectedState && !districts.includes(selectedDistrict)) {
      selectedDistrict = state.activeBlock?.state === selectedState ? state.activeBlock.district : districts[0] ?? "";
    }
    const blocks = selectedState && selectedDistrict ? client.getBlocksInDistrict(selectedState, selectedDistrict) : [];

    const stateSel = el(
      "select",
      {
        className: "gl-corestack-select",
        onChange: (ev) => {
          selectedState = (ev.target as HTMLSelectElement).value;
          selectedDistrict = "";
          render();
        },
      },
      el("option", { value: "", text: `State (${states.length})…` }),
      ...states.map((st) =>
        el("option", { value: st, text: titleCaseSlug(st), attrs: { selected: st === selectedState } }),
      ),
    );
    const distSel = el(
      "select",
      {
        className: "gl-corestack-select",
        disabled: !selectedState,
        onChange: (ev) => {
          selectedDistrict = (ev.target as HTMLSelectElement).value;
          render();
        },
      },
      el("option", { value: "", text: districts.length ? `District (${districts.length})…` : "District…" }),
      ...districts.map((d) =>
        el("option", { value: d, text: titleCaseSlug(d), attrs: { selected: d === selectedDistrict } }),
      ),
    );
    const blockSel = el(
      "select",
      {
        className: "gl-corestack-select",
        disabled: blocks.length === 0,
        onChange: (ev) => {
          const slug = (ev.target as HTMLSelectElement).value;
          const b = blocks.find((x) => x.slug === slug);
          if (b) void state.selectBlock(b, { zoom: true });
        },
      },
      el("option", { value: "", text: blocks.length ? `Block (${blocks.length})…` : "Block…" }),
      ...blocks.map((b) =>
        el("option", {
          value: b.slug,
          text: `${b.blockLabel} (${b.itemCount})`,
          attrs: { selected: b.slug === state.activeBlock?.slug },
        }),
      ),
    );

    const blkCard = el(
      "div",
      { className: "gl-corestack-card" },
      el(
        "div",
        { className: "gl-corestack-card-head" },
        el("span", { className: "gl-corestack-card-title", text: "Active CoRE Stack Block" }),
        el(
          "div",
          { className: "gl-corestack-btn-row" },
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-xs",
            text: "⟳ Sync View",
            onClick: () => void state.syncBlockToView(),
          }),
          state.activeBlock
            ? el("button", {
                type: "button",
                className: "gl-corestack-btn gl-corestack-btn-xs",
                text: "Share",
                onClick: () => {
                  void copyToClipboard(makeDeepLink({ cs_block: state.activeBlock!.slug })).then((ok) =>
                    state.setStatus(ok ? "Copied block deep link." : "Clipboard unavailable."),
                  );
                },
              })
            : null,
        ),
      ),
      el("div", { className: "gl-corestack-select-grid" }, stateSel, distSel, blockSel),
    );
    frag.append(blkCard);

    // 3. Guided NRM Methodology Bundles + Pre-Flight Manifest
    const activeBundle =
      GUIDED_METHODOLOGY_BUNDLES.find((b) => b.id === selectedBundleId) ?? GUIDED_METHODOLOGY_BUNDLES[0];
    const bundleSelect = el(
      "select",
      {
        className: "gl-corestack-select",
        onChange: (ev) => {
          selectedBundleId = (ev.target as HTMLSelectElement).value;
          render();
        },
      },
      ...GUIDED_METHODOLOGY_BUNDLES.map((b) =>
        el("option", { value: b.id, text: b.title, attrs: { selected: b.id === activeBundle.id } }),
      ),
    );

    const bundleCard = el(
      "div",
      { className: "gl-corestack-card" },
      el("div", { className: "gl-corestack-card-title", text: "Guided NRM Methodology Bundles (6)" }),
      bundleSelect,
      el("div", { className: "gl-corestack-muted", text: activeBundle.rubric }),
    );

    if (state.activeBlock && state.blockSeries.length > 0) {
      const preflight = buildBundlePreflightManifest(
        activeBundle,
        state.blockSeries,
        (s) => Boolean(loader.findLoadedLayerForSeries(app, state.activeBlock, s.layerKey, s.latestItem.year)),
        (s) => client.isItemCachedInMemory(s.latestItem.href),
      );
      bundleCard.append(
        el(
          "div",
          { className: "gl-corestack-chip-row" },
          el("span", { className: "gl-corestack-badge is-ok", text: `✓ On Map: ${preflight.onMapCount}` }),
          el("span", { className: "gl-corestack-badge is-info", text: `● Cached: ${preflight.cachedCount}` }),
          el("span", { className: "gl-corestack-badge", text: `↓ Fetch: ${preflight.fetchCount}` }),
          preflight.missing.length > 0
            ? el("span", { className: "gl-corestack-badge is-muted", text: `Not published: ${preflight.missing.length}` })
            : null,
        ),
      );
    }

    bundleCard.append(
      el(
        "div",
        { className: "gl-corestack-btn-row" },
        el("button", {
          type: "button",
          className: "gl-corestack-btn gl-corestack-btn-primary",
          text: `Load ${activeBundle.shortTitle} Bundle`,
          disabled: !state.activeBlock || state.blockLoading,
          onClick: () => {
            void state.loadBundleById(activeBundle.id).catch((err) =>
              state.setStatus(err instanceof Error ? err.message : String(err), true),
            );
          },
        }),
        el("button", {
          type: "button",
          className: "gl-corestack-btn gl-corestack-btn-sm",
          text: "Code ↗",
          title: "Open CoRE Stack computing methodology source",
          onClick: () => app.openExternalUrl?.(activeBundle.codeUrl),
        }),
      ),
    );
    frag.append(bundleCard);

    // 4. Block STAC Layer Catalog (Theme Filter, Year Picker, Swipe Compare)
    const catalogCard = el("div", { className: "gl-corestack-card" });
    catalogCard.append(
      el(
        "div",
        { className: "gl-corestack-card-head" },
        el("span", {
          className: "gl-corestack-card-title",
          text: state.activeBlock
            ? `STAC Layer Catalog (${state.blockSeries.length})`
            : "STAC Layer Catalog",
        }),
        state.activeBlock
          ? el("button", {
              type: "button",
              className: "gl-corestack-btn gl-corestack-btn-xs",
              text: "Refresh",
              onClick: () => void state.selectBlock(state.activeBlock!, { zoom: false, forceRefresh: true }),
            })
          : null,
      ),
    );

    if (!state.activeBlock) {
      catalogCard.append(
        el("div", {
          className: "gl-corestack-empty",
          text: "Search or select any of the 643 published Indian blocks above (e.g. Amadagur, Pindwara, Masalia, Mohanpur) or click Sync View.",
        }),
      );
    } else if (state.blockLoading) {
      catalogCard.append(el("div", { className: "gl-corestack-muted", text: "Fetching STAC collection items…" }));
    } else {
      const themes = ["All", ...Array.from(new Set(state.blockSeries.map((s) => s.theme))).sort()];
      if (!themes.includes(selectedTheme)) selectedTheme = "All";
      catalogCard.append(
        el(
          "div",
          { className: "gl-corestack-chip-row" },
          ...themes.map((th) =>
            el("button", {
              type: "button",
              className: `gl-corestack-chip${selectedTheme === th ? " is-active" : ""}`,
              text: th,
              onClick: () => {
                selectedTheme = th;
                render();
              },
            }),
          ),
        ),
      );

      const visibleSeries =
        selectedTheme === "All"
          ? state.blockSeries
          : state.blockSeries.filter((s) => s.theme === selectedTheme);

      const list = el("div", { className: "gl-corestack-layer-list" });
      for (const series of visibleSeries) {
        const chosenYr = selectedYearByLayerKey.get(series.layerKey) ?? series.sortedYears[0] ?? "default";
        const ref = series.itemsByYear[chosenYr] ?? series.latestItem;
        const onMap = Boolean(loader.findLoadedLayerForSeries(app, state.activeBlock, series.layerKey, ref.year));
        const cached = client.isItemCachedInMemory(ref.href);

        const row = el("div", { className: "gl-corestack-layer-row" });
        const meta = el(
          "div",
          { className: "gl-corestack-layer-info" },
          el(
            "div",
            { className: "gl-corestack-layer-name" },
            series.displayName,
            onMap ? el("span", { className: "gl-corestack-badge is-ok", text: "✓" }) : null,
            !onMap && cached ? el("span", { className: "gl-corestack-badge is-info", text: "●" }) : null,
          ),
          el("div", {
            className: "gl-corestack-layer-meta",
            text: `${series.theme} · ${series.layerType === "raster" ? "Raster" : "Vector"}${series.sortedYears.length > 1 ? ` · ${series.sortedYears.length} yrs` : ""}`,
          }),
        );

        const ctrls = el("div", { className: "gl-corestack-layer-ctrls" });
        if (series.sortedYears.length > 1) {
          const yrSel = el(
            "select",
            {
              className: "gl-corestack-select-xs",
              onChange: (ev) => {
                selectedYearByLayerKey.set(series.layerKey, (ev.target as HTMLSelectElement).value);
                render();
              },
            },
            ...series.sortedYears.map((y) =>
              el("option", { value: y, text: y, attrs: { selected: y === chosenYr } }),
            ),
          );
          ctrls.append(yrSel);
          ctrls.append(
            el("button", {
              type: "button",
              className: "gl-corestack-btn gl-corestack-btn-xs",
              title: `Swipe compare ${series.sortedYears[series.sortedYears.length - 1]} vs ${series.sortedYears[0]}`,
              text: "⇄",
              onClick: () => {
                const earliest = series.itemsByYear[series.sortedYears[series.sortedYears.length - 1]];
                const latest = series.itemsByYear[series.sortedYears[0]];
                if (earliest && latest) {
                  void loader
                    .launchSwipeComparison(app, earliest, latest, state.activeBlock)
                    .then((res) =>
                      state.setStatus(
                        res.swipeActivated
                          ? `Swipe comparison active: ${earliest.year} vs ${latest.year}.`
                          : `Loaded ${earliest.year} & ${latest.year} for comparison.`,
                      ),
                    )
                    .catch((err) => state.setStatus(err instanceof Error ? err.message : String(err), true));
                }
              },
            }),
          );
        }

        ctrls.append(
          el("button", {
            type: "button",
            className: `gl-corestack-btn gl-corestack-btn-xs${onMap ? "" : " gl-corestack-btn-primary"}`,
            text: onMap ? "Focus" : "Add",
            onClick: () => {
              void state.loadStacItemRef(ref, state.activeBlock).catch((err) =>
                state.setStatus(err instanceof Error ? err.message : String(err), true),
              );
            },
          }),
        );
        row.append(meta, ctrls);
        list.append(row);
      }
      catalogCard.append(list);
    }
    frag.append(catalogCard);

    // 5. STACD Pipeline Lineage Explorer
    const allAlgos = STACD_PIPELINE_DAGS.flatMap((d) => d.algorithms);
    const lineage = resolveStacdLineage(selectedStacdAlgoId);
    const stacdCard = el(
      "div",
      { className: "gl-corestack-card" },
      el("div", { className: "gl-corestack-card-title", text: "STACD Pipeline Lineage DAG" }),
      el(
        "select",
        {
          className: "gl-corestack-select",
          onChange: (ev) => {
            selectedStacdAlgoId = (ev.target as HTMLSelectElement).value;
            render();
          },
        },
        ...allAlgos.map((a) =>
          el("option", { value: a.id, text: a.name, attrs: { selected: a.id === selectedStacdAlgoId } }),
        ),
      ),
      lineage.found
        ? el(
            "div",
            { className: "gl-corestack-muted", text: lineage.upstreamChain[0]?.description ?? "" },
          )
        : null,
      lineage.found
        ? el(
            "div",
            { className: "gl-corestack-chip-row" },
            ...lineage.stacLayerKeys.map((lk) => {
              const matched = state.blockSeries.find((s) => s.layerKey === lk);
              return el("button", {
                type: "button",
                className: `gl-corestack-chip${matched ? "" : " is-disabled"}`,
                title: matched ? `Load ${matched.displayName}` : `${lk} (not in active block)`,
                text: matched ? `+ ${matched.displayName}` : lk,
                disabled: !matched,
                onClick: () => {
                  if (matched) void state.loadStacItemRef(matched.latestItem, state.activeBlock);
                },
              });
            }),
          )
        : null,
    );
    frag.append(stacdCard);

    // 6. Pan-India STAC Collections & Activity Ledger (Collapsible)
    const panIndia = client.getPanIndiaCollections();
    const panCard = el(
      "div",
      { className: "gl-corestack-card" },
      el(
        "button",
        {
          type: "button",
          className: "gl-corestack-collapse-btn",
          text: `${showPanIndia ? "▾" : "▸"} Pan-India STAC Collections (${panIndia.length})`,
          onClick: () => {
            showPanIndia = !showPanIndia;
            render();
          },
        }),
    );
    if (showPanIndia) {
      const pList = el("div", { className: "gl-corestack-layer-list" });
      for (const col of panIndia) {
        for (const item of col.items.slice(0, 3)) {
          pList.append(
            el(
              "div",
              { className: "gl-corestack-layer-row" },
              el(
                "div",
                { className: "gl-corestack-layer-info" },
                el("div", { className: "gl-corestack-layer-name", text: `${col.title}: ${item.title}` }),
                el("div", { className: "gl-corestack-layer-meta", text: `Pan-India · ${item.layerType}` }),
              ),
              el("button", {
                type: "button",
                className: "gl-corestack-btn gl-corestack-btn-xs",
                text: "Add",
                onClick: () => {
                  void state
                    .loadStacItemRef(
                      {
                        itemId: item.id,
                        layerKey: item.id,
                        year: null,
                        href: item.href,
                        title: item.title,
                        layerType: item.layerType,
                        theme: "Pan-India",
                      },
                      null,
                    )
                    .catch((err) => state.setStatus(err instanceof Error ? err.message : String(err), true));
                },
              }),
            ),
          );
        }
      }
      panCard.append(pList);
    }
    frag.append(panCard);

    const logEntries = client.getActivityLog();
    const ledgerCard = el(
      "div",
      { className: "gl-corestack-card" },
      el(
        "div",
        { className: "gl-corestack-card-head" },
        el("button", {
          type: "button",
          className: "gl-corestack-collapse-btn",
          text: `${showLedger ? "▾" : "▸"} Data Activity Ledger (${logEntries.length})`,
          onClick: () => {
            showLedger = !showLedger;
            render();
          },
        }),
        el("button", {
          type: "button",
          className: "gl-corestack-btn gl-corestack-btn-xs",
          text: "Clear Cache",
          onClick: () => {
            client.clearCaches();
            state.setStatus("Cleared session STAC & vector caches.");
          },
        }),
      ),
    );
    if (showLedger) {
      if (logEntries.length === 0) {
        ledgerCard.append(el("div", { className: "gl-corestack-muted", text: "No STAC transfers recorded yet." }));
      } else {
        const list = el("div", { className: "gl-corestack-ledger" });
        for (const e of logEntries.slice(0, 14)) {
          list.append(
            el(
              "div",
              { className: "gl-corestack-ledger-row" },
              el("span", { className: "gl-corestack-muted", text: e.time }),
              el("span", { className: "gl-corestack-badge", text: e.action }),
              el("span", { text: `${e.label}${e.sizeBytes > 0 ? ` (${formatBytes(e.sizeBytes)})` : ""}` }),
            ),
          );
        }
        ledgerCard.append(list);
      }
    }
    frag.append(ledgerCard);

    return frag;
  };

  // -------------------------------------------------------------------------
  // TAB 2: INSPECT & MEANING
  // -------------------------------------------------------------------------
  const renderInspectTab = (): HTMLElement => {
    const frag = el("div", { className: "gl-corestack-section-stack" });
    const clickMode = mapController.getClickMode();

    frag.append(
      el(
        "div",
        { className: "gl-corestack-card" },
        el(
          "div",
          { className: "gl-corestack-btn-row" },
          el("button", {
            type: "button",
            className: `gl-corestack-btn ${clickMode === "inspect" ? "gl-corestack-btn-warn" : "gl-corestack-btn-primary"}`,
            text: clickMode === "inspect" ? "Click-Inspect: ACTIVE (Click Map)" : "Enable Map Click Inspect",
            onClick: () => mapController.setClickMode(clickMode === "inspect" ? "off" : "inspect"),
          }),
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-sm",
            text: "Inspect Center",
            onClick: () => {
              const vb = app.getViewBounds?.();
              if (vb) void state.inspectPoint((vb[0] + vb[2]) / 2, (vb[1] + vb[3]) / 2);
              else if (state.activeBlock) void state.inspectPoint(state.activeBlock.lon, state.activeBlock.lat);
            },
          }),
        ),
      ),
    );

    const rep = state.latestInspection;
    if (!rep) {
      frag.append(
        el("div", {
          className: "gl-corestack-empty",
          text: "Enable Map Click Inspect (or click 'Inspect Center') to reveal universal spatial codes (OLC, DIGIPIN, CS-*), decoded micro-watershed indicators, live WMS raster pixels, and 2017–2024 LULC history.",
        }),
      );
      return frag;
    }

    // Spatial Identity Card
    frag.append(
      el(
        "div",
        { className: "gl-corestack-card" },
        el("div", { className: "gl-corestack-card-title", text: "Universal Spatial Identity" }),
        el(
          "div",
          { className: "gl-corestack-kv-list" },
          el("div", { className: "gl-corestack-kv" }, el("span", { text: "WGS84 / UTM" }), el("code", { text: `${rep.lat.toFixed(5)}°N, ${rep.lon.toFixed(5)}°E · EPSG:${rep.utmEpsg}` })),
          el("div", { className: "gl-corestack-kv" }, el("span", { text: "Plus Code (OLC)" }), el("code", { text: rep.olc })),
          rep.digipin
            ? el("div", { className: "gl-corestack-kv" }, el("span", { text: "India DIGIPIN" }), el("code", { text: rep.digipin }))
            : null,
          el("div", { className: "gl-corestack-kv" }, el("span", { text: "CoRE Handle" }), el("code", { text: rep.csHandle })),
        ),
        el(
          "div",
          { className: "gl-corestack-btn-row" },
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-xs",
            text: "Copy OLC",
            onClick: () => void copyToClipboard(rep.olc).then(() => state.setStatus(`Copied ${rep.olc}.`)),
          }),
          rep.digipin
            ? el("button", {
                type: "button",
                className: "gl-corestack-btn gl-corestack-btn-xs",
                text: "Copy DIGIPIN",
                onClick: () => void copyToClipboard(rep.digipin!).then(() => state.setStatus(`Copied ${rep.digipin}.`)),
              })
            : null,
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-xs",
            text: "Copy Deep Link",
            onClick: () =>
              void copyToClipboard(makeDeepLink({ cs_code: rep.olc })).then(() =>
                state.setStatus("Copied shareable GeoLibre deep link."),
              ),
          }),
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-xs gl-corestack-btn-primary",
            text: "Drop Raindrop Here",
            onClick: () =>
              void state.runRaindropTrace(rep.lon, rep.lat).catch((err) =>
                state.setStatus(err instanceof Error ? err.message : String(err), true),
              ),
          }),
        ),
      ),
    );

    // Site Takeaways
    if (rep.takeaways.bullets.length > 0 || rep.takeaways.stresses.length > 0) {
      const card = el(
        "div",
        { className: "gl-corestack-card" },
        el("div", { className: "gl-corestack-card-title", text: "Socio-Ecological Site Meaning" }),
      );
      if (rep.takeaways.stresses.length > 0) {
        card.append(
          el(
            "div",
            { className: "gl-corestack-chip-row" },
            ...rep.takeaways.stresses.map((s) => el("span", { className: "gl-corestack-badge is-warn", text: s })),
          ),
        );
      }
      const ul = el("ul", { className: "gl-corestack-bullets" });
      for (const b of rep.takeaways.bullets) ul.append(el("li", { text: b }));
      card.append(ul);
      frag.append(card);
    }

    // Multi-Year LULC Pixel Trajectory Strip (2017 -> 2024)
    if (rep.lulcTrajectory && rep.lulcTrajectory.steps.length > 0) {
      const strip = el("div", { className: "gl-corestack-traj-strip" });
      for (const s of rep.lulcTrajectory.steps) {
        strip.append(
          el("span", {
            className: "gl-corestack-traj-pill",
            style: { backgroundColor: s.color },
            title: `${s.year}: ${s.className}`,
            text: `${s.year}: ${s.className.slice(0, 12)}`,
          }),
        );
      }
      frag.append(
        el(
          "div",
          { className: "gl-corestack-card" },
          el("div", { className: "gl-corestack-card-title", text: "Multi-Year LULC Pixel Trajectory" }),
          strip,
          el("div", { className: "gl-corestack-muted", text: rep.lulcTrajectory.summary }),
        ),
      );
    }

    // Loaded Raster Pixels
    if (rep.rasterHits.length > 0) {
      const rCard = el(
        "div",
        { className: "gl-corestack-card" },
        el("div", { className: "gl-corestack-card-title", text: `Raster Pixels (${rep.rasterHits.length})` }),
      );
      for (const rh of rep.rasterHits) {
        rCard.append(
          el(
            "div",
            { className: "gl-corestack-pixel-row" },
            el(
              "div",
              { className: "gl-corestack-hbar-head" },
              el(
                "span",
                { className: "gl-corestack-hbar-label" },
                el("span", { className: "gl-corestack-swatch", style: { backgroundColor: rh.color } }),
                `${titleCaseSlug(rh.layerKey.replace(/_raster$/i, ""))}: ${rh.displayValue}`,
              ),
            ),
            el("div", { className: "gl-corestack-muted", text: rh.meaning }),
          ),
        );
      }
      frag.append(rCard);
    }

    // Clicked Vector Features + Decoded Meaning + Inline SVG Charts
    for (const vh of rep.vectorHits) {
      const vCard = el(
        "div",
        { className: "gl-corestack-card" },
        el("div", { className: "gl-corestack-card-title", text: vh.layerName }),
      );
      if (vh.decoded) {
        vCard.append(el("div", { className: "gl-corestack-verdict", text: vh.decoded.verdict }));
        if (vh.decoded.kind === "water_balance" && vh.decoded.annualBudgetRows.length > 0) {
          vCard.append(renderAnnualBudgetSvg(vh.decoded.annualBudgetRows));
        } else if (vh.decoded.kind === "water_balance" && vh.decoded.annualSeries.length >= 2) {
          vCard.append(renderMiniSparklineSvg(vh.decoded.annualSeries, "#0284c7"));
        } else if (vh.decoded.kind === "lulc_cropping") {
          if (vh.decoded.ciSeries.length >= 2) {
            vCard.append(renderMiniSparklineSvg(vh.decoded.ciSeries, "#15803d"));
          }
          if (vh.decoded.latestBreakdown.length > 0) {
            vCard.append(
              renderHorizontalBreakdownSvg(
                vh.decoded.latestBreakdown.slice(0, 6).map((b) => ({
                  label: b.label,
                  valueLabel: `${b.ha} ha (${b.pct}%)`,
                  pct: b.pct,
                  color: b.color,
                })),
              ),
            );
          }
        } else if (vh.decoded.kind === "terrain" && vh.decoded.bars && vh.decoded.bars.length > 0) {
          vCard.append(
            renderHorizontalBreakdownSvg(
              vh.decoded.bars.map((b) => ({
                label: b.label,
                valueLabel: `${b.pct}%`,
                pct: b.pct,
                color: b.color,
              })),
            ),
          );
        } else if (vh.decoded.kind === "antyodaya" && vh.decoded.bars && vh.decoded.bars.length > 0) {
          vCard.append(
            renderHorizontalBreakdownSvg(
              vh.decoded.bars.slice(0, 6).map((b) => ({
                label: b.label,
                valueLabel: `${b.pct}%`,
                pct: b.pct,
                color: b.color,
              })),
            ),
          );
        } else if (
          (vh.decoded.kind === "village" || vh.decoded.kind === "generic_timeseries") &&
          vh.decoded.series &&
          vh.decoded.series.length >= 2
        ) {
          vCard.append(renderMiniSparklineSvg(vh.decoded.series, "#0f766e"));
        }
      }

      const actions = el("div", { className: "gl-corestack-btn-row" });
      if (vh.bbox) {
        actions.append(
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-xs",
            text: "Zoom",
            onClick: () => mapController.highlightAndFocus(vh.feature.geometry, vh.bbox!),
          }),
        );
      }
      if (vh.mwsUid) {
        actions.append(
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-xs gl-corestack-btn-primary",
            text: `MWS ${vh.mwsUid} In/Out`,
            onClick: () =>
              void state.runMwsInflowOutflow(vh.mwsUid).catch((err) =>
                state.setStatus(err instanceof Error ? err.message : String(err), true),
              ),
          }),
        );
      }
      if (vh.feature.geometry && vh.bbox && app.queryOvertureFeatures) {
        actions.append(
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-xs",
            text: "Overture Buildings & Roads",
            onClick: () =>
              void state
                .runOvertureOverlay(vh.feature.geometry!, vh.bbox!, vh.mwsUid || vh.layerName)
                .catch((err) => state.setStatus(err instanceof Error ? err.message : String(err), true)),
          }),
        );
      }
      vCard.append(actions);
      frag.append(vCard);
    }

    return frag;
  };

  // -------------------------------------------------------------------------
  // TAB 3: WATER FLOW & TIME-SERIES ANIMATOR
  // -------------------------------------------------------------------------
  const renderFlowTab = (): HTMLElement => {
    const frag = el("div", { className: "gl-corestack-section-stack" });
    const clickMode = mapController.getClickMode();
    const playing = mapController.isPlaying();
    const ts = mapController.getTimeSeriesState();

    // 1. Live 60 FPS Streams / Rivers / Canals
    frag.append(
      el(
        "div",
        { className: "gl-corestack-card" },
        el("div", { className: "gl-corestack-card-title", text: "60 FPS Live Water Flow Network" }),
        el(
          "div",
          { className: "gl-corestack-btn-row" },
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-primary",
            text: "Load & Animate Streams/Rivers/Canals",
            onClick: () =>
              void state.loadAndOrientBlockChannels().catch((err) =>
                state.setStatus(err instanceof Error ? err.message : String(err), true),
              ),
          }),
        ),
        el(
          "div",
          { className: "gl-corestack-btn-row" },
          el("button", {
            type: "button",
            className: `gl-corestack-btn gl-corestack-btn-sm ${playing ? "gl-corestack-btn-warn" : ""}`,
            text: playing ? "|| Pause" : "▶ Play",
            onClick: () => mapController.toggleAnimation(),
          }),
          ...[0.5, 1, 2, 4].map((sp) =>
            el("button", {
              type: "button",
              className: `gl-corestack-chip${Math.abs(mapController.getSpeed() - sp) < 0.15 ? " is-active" : ""}`,
              text: `${sp}×`,
              onClick: () => mapController.setSpeed(sp),
            }),
          ),
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-sm",
            text: "Clear Flow",
            onClick: () => {
              mapController.stopAnimation();
              mapController.clearAllFlowTracks();
            },
          }),
        ),
      ),
    );

    // 2. Interactive Raindrop Tracer & Hover-Synced Elevation Profile
    const rdCard = el(
      "div",
      { className: "gl-corestack-card" },
      el("div", { className: "gl-corestack-card-title", text: "DEM Raindrop Tracer & Elevation Profile" }),
      el(
        "div",
        { className: "gl-corestack-btn-row" },
        el("button", {
          type: "button",
          className: `gl-corestack-btn ${clickMode === "raindrop" ? "gl-corestack-btn-warn" : "gl-corestack-btn-primary"}`,
          text: clickMode === "raindrop" ? "Click Map to Drop Raindrop (ACTIVE)" : "Drop Raindrop on Map",
          onClick: () => mapController.setClickMode(clickMode === "raindrop" ? "off" : "raindrop"),
        }),
        el("button", {
          type: "button",
          className: "gl-corestack-btn gl-corestack-btn-sm",
          text: "Simulate Block Runoff",
          onClick: () =>
            void state.runRegionalDemFlow().catch((err) =>
              state.setStatus(err instanceof Error ? err.message : String(err), true),
            ),
        }),
      ),
    );

    if (state.latestRaindrop?.found) {
      const rd = state.latestRaindrop;
      rdCard.append(
        el("div", {
          className: "gl-corestack-muted",
          text: `Overland ${rd.overlandKm} km + Stream ${rd.channelKm} km = ${rd.totalKm} km · Drop ${rd.dropM} m (${rd.meanSlopePct}% slope)`,
        }),
        renderElevationProfileSvg(rd.elevationProfile, {
          width: 344,
          height: 128,
          onHoverPoint: (pt) => {
            if (pt) mapController.setProfileHoverPoint(pt.lon, pt.lat, `${pt.elevM}m`);
            else mapController.setProfileHoverPoint(null, null);
          },
        }),
      );
    }
    if (state.latestDemFlow) {
      rdCard.append(
        el("div", {
          className: "gl-corestack-muted",
          text: `Regional D8 Field: ${state.latestDemFlow.corridorCount} corridors · ${state.latestDemFlow.sinkCount} ponding sinks`,
        }),
      );
    }
    frag.append(rdCard);

    // 3. MWS Inflow / Outflow Connectivity Cascade
    const mwsInput = el("input", {
      type: "text",
      className: "gl-corestack-input",
      placeholder: "MWS UID (e.g. 12_4567) or click map…",
      value: manualMwsUid,
      onInput: (ev) => {
        manualMwsUid = (ev.target as HTMLInputElement).value;
      },
    });
    const mwsCard = el(
      "div",
      { className: "gl-corestack-card" },
      el("div", { className: "gl-corestack-card-title", text: "Micro-Watershed Inflow / Outflow Cascade" }),
      el(
        "div",
        { className: "gl-corestack-search-row" },
        mwsInput,
        el("button", {
          type: "button",
          className: "gl-corestack-btn gl-corestack-btn-sm gl-corestack-btn-primary",
          text: "Trace UID",
          onClick: () => {
            if (manualMwsUid.trim()) {
              void state.runMwsInflowOutflow(manualMwsUid.trim()).catch((err) =>
                state.setStatus(err instanceof Error ? err.message : String(err), true),
              );
            }
          },
        }),
      ),
      el(
        "div",
        { className: "gl-corestack-btn-row" },
        el("button", {
          type: "button",
          className: `gl-corestack-btn gl-corestack-btn-sm ${clickMode === "mws_inout" ? "gl-corestack-btn-warn" : ""}`,
          text: clickMode === "mws_inout" ? "Click MWS on Map (ACTIVE)" : "Click MWS Polygon on Map",
          onClick: () => mapController.setClickMode(clickMode === "mws_inout" ? "off" : "mws_inout"),
        }),
      ),
    );
    if (state.latestMwsInOut) {
      const io = state.latestMwsInOut;
      mwsCard.append(
        el("div", {
          className: "gl-corestack-verdict",
          text: io.isHeadwaterRidge
            ? `MWS ${io.mwsUid} (${io.mwsAreaHa} ha) — Headwater Ridge Catchment → ${io.totalDownstreamMws} downstream MWS.`
            : `MWS ${io.mwsUid} (${io.mwsAreaHa} ha) ← ${io.totalUpstreamMws} upstream MWS (${io.upstreamAreaHa} ha, ${io.inflowGateCount} entry gates) → ${io.outflowGateCount} pour points → ${io.totalDownstreamMws} downstream MWS.`,
        }),
      );
    }
    frag.append(mwsCard);

    // 4. Coupled 14-Day Fortnightly Water Balance & Seasonal Waterbodies Time-Series
    const tsCard = el(
      "div",
      { className: "gl-corestack-card" },
      el("div", { className: "gl-corestack-card-title", text: "Hydrological Time-Series Animation" }),
      el(
        "div",
        { className: "gl-corestack-search-row" },
        el(
          "select",
          {
            className: "gl-corestack-select",
            onChange: (ev) => {
              wbMetric = (ev.target as HTMLSelectElement).value;
            },
          },
          ...["RunOff", "Precipitation", "ET", "DeltaG", "G"].map((m) =>
            el("option", { value: m, text: `Fortnightly ${m}`, attrs: { selected: m === wbMetric } }),
          ),
        ),
        el(
          "label",
          { className: "gl-corestack-checkbox" },
          el("input", {
            type: "checkbox",
            checked: wbExtrude3d,
            onChange: (ev) => {
              wbExtrude3d = (ev.target as HTMLInputElement).checked;
            },
          }),
          "3D",
        ),
      ),
      el(
        "div",
        { className: "gl-corestack-btn-row" },
        el("button", {
          type: "button",
          className: "gl-corestack-btn gl-corestack-btn-primary gl-corestack-btn-sm",
          text: "▶ 14-Day Water Balance",
          onClick: () =>
            void state.startFortnightlyWbAnimation(wbMetric, wbExtrude3d).catch((err) =>
              state.setStatus(err instanceof Error ? err.message : String(err), true),
            ),
        }),
        el("button", {
          type: "button",
          className: "gl-corestack-btn gl-corestack-btn-sm",
          text: "▶ Seasonal Ponds (K/R/Z)",
          onClick: () =>
            void state.startWaterbodySeasonAnimation().catch((err) =>
              state.setStatus(err instanceof Error ? err.message : String(err), true),
            ),
        }),
      ),
    );

    if (ts.kind === "fortnightly_wb") {
      tsCard.append(
        renderFortnightlyHydrographSvg(ts.series.steps, {
          activeIndex: ts.frameIndex,
          metricLabel: ts.series.metric,
          width: 344,
          height: 120,
          onSelectStep: (idx) => mapController.setTimeSeriesFrame(idx),
        }),
      );
    } else if (ts.kind === "waterbody_season") {
      tsCard.append(
        renderWaterbodySeasonSvg(ts.series.steps, {
          activeIndex: ts.frameIndex,
          width: 344,
          height: 118,
          onSelectStep: (idx) => mapController.setTimeSeriesFrame(idx),
        }),
      );
    }
    if (ts.kind !== "none") {
      tsCard.append(
        el(
          "div",
          { className: "gl-corestack-btn-row" },
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-xs",
            text: "Bind GeoLibre Time Slider",
            onClick: () => {
              const ok = mapController.bindToGeoLibreTimeSlider();
              state.setStatus(ok ? "Bound to GeoLibre Time Slider." : "Time Slider API unavailable.", !ok);
            },
          }),
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-xs",
            text: "Open Floating Studio",
            onClick: () => state.deps.openFloatingStudio(),
          }),
        ),
      );
    }
    frag.append(tsCard);

    return frag;
  };

  // -------------------------------------------------------------------------
  // TAB 4: ANALYZE, SUITABILITY & DPR EXPORT
  // -------------------------------------------------------------------------
  const renderAnalyzeTab = (): HTMLElement => {
    const frag = el("div", { className: "gl-corestack-section-stack" });

    // 1. Watershed Stress & Opportunity Diagnostic
    const stressCard = el(
      "div",
      { className: "gl-corestack-card" },
      el("div", { className: "gl-corestack-card-title", text: "Watershed Stress & Opportunity Diagnostic" }),
      el(
        "div",
        { className: "gl-corestack-btn-row" },
        el("button", {
          type: "button",
          className: "gl-corestack-btn gl-corestack-btn-primary",
          text: "Run Multi-Layer Stress Diagnostic",
          onClick: () =>
            void state.runStressDiagnostic().catch((err) =>
              state.setStatus(err instanceof Error ? err.message : String(err), true),
            ),
        }),
      ),
    );
    if (state.latestStress) {
      const st = state.latestStress.summary;
      stressCard.append(
        el(
          "div",
          { className: "gl-corestack-kpi-grid is-4" },
          el("div", { className: "gl-corestack-kpi is-crit" }, el("strong", { text: String(st.tierCounts.Critical) }), el("span", { text: "Critical" })),
          el("div", { className: "gl-corestack-kpi is-high" }, el("strong", { text: String(st.tierCounts.High) }), el("span", { text: "High" })),
          el("div", { className: "gl-corestack-kpi is-mod" }, el("strong", { text: String(st.tierCounts.Moderate) }), el("span", { text: "Moderate" })),
          el("div", { className: "gl-corestack-kpi is-ok" }, el("strong", { text: String(st.tierCounts.Stable) }), el("span", { text: "Stable" })),
        ),
        el(
          "div",
          { className: "gl-corestack-chip-row" },
          ...["All", "Critical", "High", "Moderate", "Stable"].map((tier) =>
            el("button", {
              type: "button",
              className: `gl-corestack-chip${stressTierFilter === tier ? " is-active" : ""}`,
              text: tier,
              onClick: () => {
                stressTierFilter = tier;
                render();
              },
            }),
          ),
        ),
      );
      const matching = state.latestStress.featureCollection.features
        .filter((f) => stressTierFilter === "All" || String(f.properties?.priority_tier ?? "") === stressTierFilter)
        .slice(0, 5);
      if (matching.length > 0) {
        const list = el("div", { className: "gl-corestack-hit-list" });
        for (const f of matching) {
          const p = f.properties ?? {};
          const uid = String(p.uid ?? "");
          list.append(
            el(
              "button",
              {
                type: "button",
                className: "gl-corestack-hit-btn",
                onClick: () => {
                  const bb = geometryBbox(f.geometry);
                  if (bb) mapController.highlightAndFocus(f.geometry, bb);
                },
              },
              el("div", { className: "gl-corestack-hit-title", text: `MWS ${uid} · ${String(p.priority_tier ?? "")}` }),
              el("div", { className: "gl-corestack-hit-sub", text: String(p.active_stresses ?? "") }),
            ),
          );
        }
        stressCard.append(list);
      }
    }
    frag.append(stressCard);

    // 2. Interactive Vector Indicator Explorer (2D & 3D Extruded Quantile Choropleth)
    const vectorLayers = (app.listLayers?.() ?? []).filter(
      (l) => (app.getLayerFeatures?.(l.id)?.length ?? 0) > 0,
    );
    if (!vectorLayers.some((l) => l.id === indicatorLayerId)) {
      indicatorLayerId = vectorLayers[0]?.id ?? "";
    }
    const indFeatures = indicatorLayerId ? app.getLayerFeatures?.(indicatorLayerId) ?? [] : [];
    const numFields = listNumericVectorFields(indFeatures);
    if (!numFields.includes(indicatorField)) {
      indicatorField = numFields[0] ?? "";
    }
    const stats = indicatorField ? computeVectorIndicatorStats(indFeatures, indicatorField, 5) : null;

    const indCard = el(
      "div",
      { className: "gl-corestack-card" },
      el("div", { className: "gl-corestack-card-title", text: "Vector Indicator Explorer & 3D Choropleth" }),
    );
    if (vectorLayers.length === 0) {
      indCard.append(el("div", { className: "gl-corestack-muted", text: "Load any CoRE Stack vector layer to chart histograms and style 2D/3D quantile choropleths." }));
    } else {
      indCard.append(
        el(
          "div",
          { className: "gl-corestack-select-grid is-2" },
          el(
            "select",
            {
              className: "gl-corestack-select",
              onChange: (ev) => {
                indicatorLayerId = (ev.target as HTMLSelectElement).value;
                indicatorField = "";
                render();
              },
            },
            ...vectorLayers.map((l) =>
              el("option", { value: l.id, text: l.name, attrs: { selected: l.id === indicatorLayerId } }),
            ),
          ),
          el(
            "select",
            {
              className: "gl-corestack-select",
              onChange: (ev) => {
                indicatorField = (ev.target as HTMLSelectElement).value;
                render();
              },
            },
            ...numFields.map((f) =>
              el("option", { value: f, text: f, attrs: { selected: f === indicatorField } }),
            ),
          ),
        ),
      );
      if (stats) {
        indCard.append(
          el(
            "div",
            { className: "gl-corestack-kpi-grid is-4" },
            el("div", { className: "gl-corestack-kpi" }, el("strong", { text: String(stats.min) }), el("span", { text: "Min" })),
            el("div", { className: "gl-corestack-kpi" }, el("strong", { text: String(stats.median) }), el("span", { text: "Median" })),
            el("div", { className: "gl-corestack-kpi" }, el("strong", { text: String(stats.mean) }), el("span", { text: "Mean" })),
            el("div", { className: "gl-corestack-kpi" }, el("strong", { text: String(stats.max) }), el("span", { text: "Max" })),
          ),
          renderHistogramSvg(stats.histogramBins, stats.quantileBreaks),
          el(
            "div",
            { className: "gl-corestack-btn-row" },
            el(
              "select",
              {
                className: "gl-corestack-select-xs",
                onChange: (ev) => {
                  indicatorRamp = (ev.target as HTMLSelectElement).value;
                },
              },
              ...Object.keys(CHOROPLETH_RAMPS).map((rk) =>
                el("option", { value: rk, text: rk, attrs: { selected: rk === indicatorRamp } }),
              ),
            ),
            el(
              "label",
              { className: "gl-corestack-checkbox" },
              el("input", {
                type: "checkbox",
                checked: indicator3d,
                onChange: (ev) => {
                  indicator3d = (ev.target as HTMLInputElement).checked;
                },
              }),
              "3D Extrude",
            ),
            el("button", {
              type: "button",
              className: "gl-corestack-btn gl-corestack-btn-xs gl-corestack-btn-primary",
              text: "Apply Style",
              onClick: () => {
                const ramp = CHOROPLETH_RAMPS[indicatorRamp] ?? CHOROPLETH_RAMPS.viridis;
                const stops = stats.quantileBreaks.map((v, i) => ({
                  value: v,
                  color: ramp[Math.min(ramp.length - 1, i)],
                }));
                const kind = inferGeometryKindFromFeatures(indFeatures);
                const styleJson = buildGraduatedStyleJson(kind, stats.field, stops, {
                  extrude3d: indicator3d && kind === "polygon",
                  extrudeRange: [stats.min, stats.max],
                  minHeightM: 40,
                  maxHeightM: 4500,
                  opacity: indicator3d ? 0.9 : 0.7,
                });
                const res = app.importLayerStyle?.(indicatorLayerId, styleJson);
                if (indicator3d && kind === "polygon") {
                  mapController.flyTo3dWatershedView({ bbox: state.activeBlock?.bbox, enable3d: true });
                }
                state.setStatus(
                  res?.ok
                    ? `Styled "${stats.field}" (${indicator3d ? "3D extruded" : "2D"} 5-class quantiles).`
                    : "Could not apply quantile style to this layer.",
                  !res?.ok,
                );
              },
            }),
          ),
          el(
            "div",
            { className: "gl-corestack-rank-grid" },
            el(
              "div",
              {},
              el("div", { className: "gl-corestack-subhead", text: "Top 5" }),
              ...stats.top5.map((r) =>
                el("button", {
                  type: "button",
                  className: "gl-corestack-rank-btn",
                  text: `${r.label}: ${r.value}`,
                  onClick: () => r.bbox && mapController.highlightAndFocus(r.feature.geometry, r.bbox),
                }),
              ),
            ),
            el(
              "div",
              {},
              el("div", { className: "gl-corestack-subhead", text: "Bottom 5" }),
              ...stats.bottom5.map((r) =>
                el("button", {
                  type: "button",
                  className: "gl-corestack-rank-btn",
                  text: `${r.label}: ${r.value}`,
                  onClick: () => r.bbox && mapController.highlightAndFocus(r.feature.geometry, r.bbox),
                }),
              ),
            ),
          ),
        );
      }
    }
    frag.append(indCard);

    // 3. AOI Landscape & CLART Hectare Breakdown
    const aoiCard = el(
      "div",
      { className: "gl-corestack-card" },
      el("div", { className: "gl-corestack-card-title", text: "AOI / Sketch CLART & LULC Breakdown" }),
      el("div", { className: "gl-corestack-muted", text: "Evaluates your GeoEditor drawn polygon, selected MWS, or active block via lightweight WCS ArcGrid." }),
      el("button", {
        type: "button",
        className: "gl-corestack-btn gl-corestack-btn-primary gl-corestack-btn-sm",
        text: "Compute Hectare Breakdown",
        onClick: () =>
          void state.runAoiBreakdown().catch((err) =>
            state.setStatus(err instanceof Error ? err.message : String(err), true),
          ),
      }),
    );
    for (const bd of state.latestAoiBreakdowns) {
      aoiCard.append(el("div", { className: "gl-corestack-subhead", text: `${bd.layerKey} (${bd.totalHectares} ha)` }));
      if (bd.categorical) {
        aoiCard.append(
          renderHorizontalBreakdownSvg(
            bd.rows.slice(0, 6).map((r) => ({
              label: r.label,
              valueLabel: `${r.hectares} ha (${r.pct}%)`,
              pct: r.pct,
              color: r.color,
            })),
          ),
        );
      }
    }
    frag.append(aoiCard);

    // 4. NRM Site Suitability Mapper (4 Presets + Custom 2-Raster Builder)
    const suitCard = el(
      "div",
      { className: "gl-corestack-card" },
      el("div", { className: "gl-corestack-card-title", text: "NRM Site Suitability Mapper" }),
      el(
        "div",
        { className: "gl-corestack-chip-row" },
        ...NRM_SUITABILITY_PRESETS.map((preset) =>
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-xs",
            title: preset.description,
            text: preset.title.split("(")[0].trim(),
            onClick: () =>
              void state.runNrmSuitability(preset).catch((err) =>
                state.setStatus(err instanceof Error ? err.message : String(err), true),
              ),
          }),
        ),
      ),
      el(
        "div",
        { className: "gl-corestack-custom-suit" },
        el("div", { className: "gl-corestack-subhead", text: "Custom 2-Raster Intersection" }),
        el(
          "div",
          { className: "gl-corestack-select-grid is-2" },
          el("input", {
            type: "text",
            className: "gl-corestack-input",
            value: customRule1Key,
            title: "Raster 1 layer key",
            onInput: (ev) => {
              customRule1Key = (ev.target as HTMLInputElement).value;
            },
          }),
          el("input", {
            type: "text",
            className: "gl-corestack-input",
            value: customRule1Classes,
            placeholder: "Classes e.g. 1,2",
            onInput: (ev) => {
              customRule1Classes = (ev.target as HTMLInputElement).value;
            },
          }),
        ),
        el(
          "div",
          { className: "gl-corestack-select-grid is-3" },
          el("input", {
            type: "text",
            className: "gl-corestack-input",
            value: customRule2Key,
            title: "Raster 2 layer key",
            onInput: (ev) => {
              customRule2Key = (ev.target as HTMLInputElement).value;
            },
          }),
          el("input", {
            type: "text",
            className: "gl-corestack-input",
            value: customRule2Min,
            placeholder: "Min",
            onInput: (ev) => {
              customRule2Min = (ev.target as HTMLInputElement).value;
            },
          }),
          el("input", {
            type: "text",
            className: "gl-corestack-input",
            value: customRule2Max,
            placeholder: "Max",
            onInput: (ev) => {
              customRule2Max = (ev.target as HTMLInputElement).value;
            },
          }),
        ),
        el("button", {
          type: "button",
          className: "gl-corestack-btn gl-corestack-btn-xs gl-corestack-btn-primary",
          text: "Run Custom Suitability",
          onClick: () => {
            const cls = customRule1Classes
              .split(",")
              .map((s) => Number(s.trim()))
              .filter(Number.isFinite);
            const rules: RasterCriterionRule[] = [
              { layerKey: customRule1Key.trim(), mode: "classes", classes: cls.length ? cls : [1, 2] },
            ];
            if (customRule2Key.trim()) {
              rules.push({
                layerKey: customRule2Key.trim(),
                mode: "range",
                minVal: Number(customRule2Min) || 0,
                maxVal: Number(customRule2Max) || 10,
              });
            }
            void state
              .runNrmSuitability({ title: "Custom NRM Zone", rules })
              .catch((err) => state.setStatus(err instanceof Error ? err.message : String(err), true));
          },
        }),
      ),
    );
    if (state.latestSuitability) {
      suitCard.append(
        el("div", {
          className: "gl-corestack-verdict",
          text: `${state.latestSuitability.title}: ${state.latestSuitability.suitableHectares} ha suitable (${state.latestSuitability.suitablePct}% · ${state.latestSuitability.zoneCount} polygon strips).`,
        }),
      );
    }
    frag.append(suitCard);

    // 5. Batch Vector Location Code Enricher + Gram Sabha DPR Export
    if (!vectorLayers.some((l) => l.id === enrichLayerId)) {
      enrichLayerId = vectorLayers[0]?.id ?? "";
    }
    frag.append(
      el(
        "div",
        { className: "gl-corestack-card" },
        el("div", { className: "gl-corestack-card-title", text: "Spatial Code Enricher & Gram Sabha DPR" }),
        vectorLayers.length > 0
          ? el(
              "div",
              { className: "gl-corestack-search-row" },
              el(
                "select",
                {
                  className: "gl-corestack-select",
                  onChange: (ev) => {
                    enrichLayerId = (ev.target as HTMLSelectElement).value;
                  },
                },
                ...vectorLayers.map((l) =>
                  el("option", { value: l.id, text: l.name, attrs: { selected: l.id === enrichLayerId } }),
                ),
              ),
              el("button", {
                type: "button",
                className: "gl-corestack-btn gl-corestack-btn-sm",
                text: "Enrich Codes",
                onClick: () => {
                  try {
                    state.enrichVectorLayerCodes(enrichLayerId);
                  } catch (err) {
                    state.setStatus(err instanceof Error ? err.message : String(err), true);
                  }
                },
              }),
            )
          : null,
        el(
          "div",
          { className: "gl-corestack-btn-row" },
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-primary gl-corestack-btn-sm",
            text: "Export A4 HTML DPR Report",
            onClick: () => state.exportDprHtml(),
          }),
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-sm",
            text: "Export Stress CSV",
            disabled: !state.latestStress,
            onClick: () => state.exportDprCsv(),
          }),
        ),
      ),
    );

    // 6. Settings (STAC / Gazetteer URLs & Behavior)
    const settings = state.deps.getSettings();
    const setCard = el(
      "div",
      { className: "gl-corestack-card" },
      el("button", {
        type: "button",
        className: "gl-corestack-collapse-btn",
        text: `${showSettings ? "▾" : "▸"} STAC & Plugin Settings`,
        onClick: () => {
          showSettings = !showSettings;
          render();
        },
      }),
    );
    if (showSettings) {
      setCard.append(
        el(
          "label",
          { className: "gl-corestack-field" },
          el("span", { text: "STAC Root URL" }),
          el("input", {
            type: "text",
            className: "gl-corestack-input",
            value: settings.stacRootUrl,
            onChange: (ev) => state.deps.updateSettings({ stacRootUrl: (ev.target as HTMLInputElement).value }),
          }),
        ),
        el(
          "label",
          { className: "gl-corestack-field" },
          el("span", { text: "Optional Gazetteer API URL" }),
          el("input", {
            type: "text",
            className: "gl-corestack-input",
            value: settings.apiBaseUrl,
            onChange: (ev) => state.deps.updateSettings({ apiBaseUrl: (ev.target as HTMLInputElement).value }),
          }),
        ),
        el(
          "label",
          { className: "gl-corestack-checkbox" },
          el("input", {
            type: "checkbox",
            checked: settings.enrichCodesOnLoad,
            onChange: (ev) =>
              state.deps.updateSettings({ enrichCodesOnLoad: (ev.target as HTMLInputElement).checked }),
          }),
          "Auto-enrich STAC vectors with OLC + DIGIPIN + CS-* handles",
        ),
        el(
          "label",
          { className: "gl-corestack-checkbox" },
          el("input", {
            type: "checkbox",
            checked: settings.clipVectorsToViewport,
            onChange: (ev) =>
              state.deps.updateSettings({ clipVectorsToViewport: (ev.target as HTMLInputElement).checked }),
          }),
          "Clip WFS vector fetches to current map viewport",
        ),
        el(
          "label",
          { className: "gl-corestack-checkbox" },
          el("input", {
            type: "checkbox",
            checked: settings.includeLiveStacApiUnion,
            onChange: (ev) =>
              state.deps.updateSettings({ includeLiveStacApiUnion: (ev.target as HTMLInputElement).checked }),
          }),
          "Union live api.stac.core-stack.org items with static STAC catalog",
        ),
      );
    }
    frag.append(setCard);

    return frag;
  };

  const render = () => {
    const prevScroll = root.scrollTop;
    const activeEl = typeof document !== "undefined" ? document.activeElement : null;
    const wasSearchFocused =
      activeEl instanceof HTMLInputElement && activeEl.getAttribute("data-cs-search") === "1";
    const selStart = wasSearchFocused ? activeEl.selectionStart : null;
    const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;

    clearEl(root);
    root.append(renderHeader());
    const banner = renderStatusStrip();
    if (banner) root.append(banner);

    const body = el("div", { className: "gl-corestack-body" });
    if (state.activeTab === "explore") body.append(renderExploreTab());
    else if (state.activeTab === "inspect") body.append(renderInspectTab());
    else if (state.activeTab === "flow") body.append(renderFlowTab());
    else body.append(renderAnalyzeTab());
    root.append(body);

    root.scrollTop = prevScroll;
    if (wasSearchFocused) {
      const nextInput = root.querySelector('input[data-cs-search="1"]');
      if (nextInput instanceof HTMLInputElement) {
        nextInput.focus();
        if (selStart !== null && selEnd !== null) {
          nextInput.setSelectionRange(selStart, selEnd);
        }
      }
    }
  };

  const unsubState = state.subscribe(render);
  const unsubClient = client.subscribe(render);
  const unsubMap = mapController.subscribe(render);
  const unsubLayers = app.onLayersChanged?.(() => render()) ?? null;
  render();

  return {
    focusQuery(query: string) {
      state.setTab("explore");
      void runSearch(query, true);
    },
    setSearchScope(scope: CoreStackSearchScope) {
      searchScope = scope;
      state.deps.updateSettings({ defaultScope: scope });
      render();
    },
    dispose() {
      searchAbort?.abort();
      unsubState();
      unsubClient();
      unsubMap();
      unsubLayers?.();
      clearEl(container);
    },
  };
}
