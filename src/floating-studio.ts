/**
 * Draggable Floating Water-Flow & Analytics Studio (`registerFloatingPanel`).
 * Keeps interactive Elevation Profiles, Fortnightly Hydrographs, Seasonal Waterbody Charts,
 * AOI Breakdowns, and 60 FPS Animation Transport Controls floating cleanly over the map.
 */

import {
  renderFortnightlyHydrographSvg,
  renderElevationProfileSvg,
  renderHorizontalBreakdownSvg,
  renderWaterbodySeasonSvg,
} from "./charts-svg";
import { clearEl, el } from "./dom";
import type { CoreStackWorkbenchState, StudioViewMode } from "./inspector";

const STUDIO_TABS: readonly { id: StudioViewMode; label: string }[] = [
  { id: "profile", label: "Profile" },
  { id: "hydrograph", label: "Water Bal." },
  { id: "waterbodies", label: "Ponds" },
  { id: "breakdown", label: "AOI" },
  { id: "inspect", label: "Site" },
];

export function renderCoreStackFloatingStudio(
  container: HTMLElement,
  state: CoreStackWorkbenchState,
): () => void {
  const root = el("div", { className: "gl-corestack-studio" });
  container.append(root);

  const render = () => {
    clearEl(root);
    const mc = state.deps.mapController;
    const ts = mc.getTimeSeriesState();
    const hasFlow = mc.getFlowTrackCount() > 0 || ts.kind !== "none";

    // Mode tabs
    const tabBar = el("div", { className: "gl-corestack-studio-tabs" });
    for (const tab of STUDIO_TABS) {
      tabBar.append(
        el("button", {
          type: "button",
          className: `gl-corestack-studio-tab${state.studioMode === tab.id ? " is-active" : ""}`,
          text: tab.label,
          onClick: () => state.setStudioMode(tab.id),
        }),
      );
    }
    root.append(tabBar);

    // Unified Live Transport Bar (whenever flow particles or time series are loaded)
    if (hasFlow) {
      const playing = mc.isPlaying();
      const speed = mc.getSpeed();
      const transport = el("div", { className: "gl-corestack-transport" });

      const topRow = el(
        "div",
        { className: "gl-corestack-btn-row" },
        el("button", {
          type: "button",
          className: `gl-corestack-btn gl-corestack-btn-sm ${playing ? "gl-corestack-btn-warn" : "gl-corestack-btn-primary"}`,
          text: playing ? "|| Pause" : "▶ Play",
          onClick: () => mc.toggleAnimation(),
        }),
        el("button", {
          type: "button",
          className: "gl-corestack-btn gl-corestack-btn-sm",
          text: "◀",
          title: "Step backward",
          onClick: () => mc.stepTimeSeries(-1),
        }),
        el("button", {
          type: "button",
          className: "gl-corestack-btn gl-corestack-btn-sm",
          text: "▶",
          title: "Step forward",
          onClick: () => mc.stepTimeSeries(1),
        }),
        ...[0.5, 1, 2, 4].map((sp) =>
          el("button", {
            type: "button",
            className: `gl-corestack-chip${Math.abs(speed - sp) < 0.15 ? " is-active" : ""}`,
            text: `${sp}×`,
            onClick: () => mc.setSpeed(sp),
          }),
        ),
        el("button", {
          type: "button",
          className: "gl-corestack-btn gl-corestack-btn-sm",
          text: "3D",
          title: "Toggle 3D Ridge-to-Valley perspective",
          onClick: () => mc.flyTo3dWatershedView({ bbox: state.activeBlock?.bbox }),
        }),
      );
      transport.append(topRow);

      if (ts.kind === "fortnightly_wb" || ts.kind === "waterbody_season") {
        const total = ts.series.steps.length;
        const curLabel = ts.series.steps[ts.frameIndex]?.label ?? "";
        const scrubRow = el(
          "div",
          { className: "gl-corestack-scrub-row" },
          el("input", {
            type: "range",
            className: "gl-corestack-range",
            min: 0,
            max: Math.max(0, total - 1),
            step: 1,
            value: String(ts.frameIndex),
            onInput: (ev) => {
              const idx = Number((ev.target as HTMLInputElement).value);
              mc.setTimeSeriesFrame(idx);
            },
          }),
          el("div", {
            className: "gl-corestack-scrub-meta",
            text: `${ts.frameIndex + 1}/${total} · ${curLabel}`,
          }),
        );
        transport.append(scrubRow);

        const extraRow = el(
          "div",
          { className: "gl-corestack-btn-row" },
          el("button", {
            type: "button",
            className: "gl-corestack-btn gl-corestack-btn-sm",
            text: "Bind GeoLibre Time Slider",
            onClick: () => {
              const ok = mc.bindToGeoLibreTimeSlider();
              state.setStatus(
                ok
                  ? "Bound hydrological time series to GeoLibre's native Time Slider."
                  : "GeoLibre Time Slider API unavailable in this host.",
                !ok,
              );
            },
          }),
        );
        if (ts.kind === "fortnightly_wb") {
          extraRow.append(
            el("button", {
              type: "button",
              className: `gl-corestack-btn gl-corestack-btn-sm${ts.extrude3d ? " gl-corestack-btn-primary" : ""}`,
              text: ts.extrude3d ? "3D Bars: ON" : "3D Bars: OFF",
              onClick: () => {
                const next3d = !ts.extrude3d;
                mc.setFortnightlyExtrude3d(next3d);
                mc.flyTo3dWatershedView({ bbox: state.activeBlock?.bbox, enable3d: next3d });
              },
            }),
          );
        }
        transport.append(extraRow);
      }
      root.append(transport);
    }

    // Active Studio Body
    const body = el("div", { className: "gl-corestack-studio-body" });

    if (state.studioMode === "profile") {
      const rd = state.latestRaindrop;
      if (!rd || !rd.found) {
        body.append(
          el("div", {
            className: "gl-corestack-empty",
            text: "Click 'Drop Raindrop' in Flow & Time, then click anywhere on the map to view a live hover-synced Ridge-to-Valley elevation profile.",
          }),
        );
      } else {
        body.append(
          el(
            "div",
            { className: "gl-corestack-kpi-grid" },
            el("div", { className: "gl-corestack-kpi" }, el("strong", { text: `${rd.totalKm} km` }), el("span", { text: "Total Path" })),
            el("div", { className: "gl-corestack-kpi" }, el("strong", { text: `-${rd.dropM} m` }), el("span", { text: "Elev. Drop" })),
            el("div", { className: "gl-corestack-kpi" }, el("strong", { text: `${rd.meanSlopePct}%` }), el("span", { text: "Mean Slope" })),
          ),
          renderElevationProfileSvg(rd.elevationProfile, {
            width: 344,
            height: 142,
            onHoverPoint: (pt) => {
              if (pt) {
                mc.setProfileHoverPoint(pt.lon, pt.lat, `${pt.elevM}m @ ${pt.distKm}km`);
              } else {
                mc.setProfileHoverPoint(null, null);
              }
            },
          }),
          el(
            "div",
            { className: "gl-corestack-btn-row" },
            el("button", {
              type: "button",
              className: "gl-corestack-btn gl-corestack-btn-sm gl-corestack-btn-primary",
              text: "Fly 3D Along Raindrop",
              onClick: () =>
                mc.flyTo3dWatershedView({
                  fromPoint: rd.overlandCoords[0],
                  toPoint: rd.outletPoint ?? rd.overlandCoords[rd.overlandCoords.length - 1],
                  enable3d: true,
                }),
            }),
          ),
        );
      }
    } else if (state.studioMode === "hydrograph") {
      if (ts.kind === "fortnightly_wb") {
        body.append(
          renderFortnightlyHydrographSvg(ts.series.steps, {
            activeIndex: ts.frameIndex,
            metricLabel: ts.series.metric,
            width: 344,
            height: 142,
            onSelectStep: (idx) => mc.setTimeSeriesFrame(idx),
          }),
        );
      } else {
        body.append(
          el("div", {
            className: "gl-corestack-empty",
            text: "Start a 14-Day Fortnightly Water Balance animation from the Flow & Time tab to view and scrub the coupled rainfall-runoff hydrograph.",
          }),
        );
      }
    } else if (state.studioMode === "waterbodies") {
      if (ts.kind === "waterbody_season") {
        const cur = ts.series.steps[ts.frameIndex];
        if (cur) {
          body.append(
            el(
              "div",
              { className: "gl-corestack-kpi-grid" },
              el("div", { className: "gl-corestack-kpi" }, el("strong", { text: String(cur.brimmingCount) }), el("span", { text: "Brimming" })),
              el("div", { className: "gl-corestack-kpi" }, el("strong", { text: String(cur.wetCount) }), el("span", { text: "Wet Ponds" })),
              el("div", { className: "gl-corestack-kpi" }, el("strong", { text: String(cur.dryCount) }), el("span", { text: "Dry Ponds" })),
            ),
          );
        }
        body.append(
          renderWaterbodySeasonSvg(ts.series.steps, {
            activeIndex: ts.frameIndex,
            width: 344,
            height: 136,
            onSelectStep: (idx) => mc.setTimeSeriesFrame(idx),
          }),
        );
      } else {
        body.append(
          el("div", {
            className: "gl-corestack-empty",
            text: "Launch Seasonal Waterbodies animation (Kharif → Rabi → Zaid) from Flow & Time to track surface storage.",
          }),
        );
      }
    } else if (state.studioMode === "breakdown") {
      if (state.latestAoiBreakdowns.length === 0) {
        body.append(
          el("div", {
            className: "gl-corestack-empty",
            text: "Run AOI Landscape & CLART Breakdown in the Analyze & DPR tab (using a drawn GeoEditor polygon, selected MWS, or active block).",
          }),
        );
      } else {
        for (const bd of state.latestAoiBreakdowns) {
          body.append(
            el("div", { className: "gl-corestack-subhead", text: `${bd.layerKey} · ${bd.totalHectares} ha` }),
          );
          if (bd.categorical) {
            body.append(
              renderHorizontalBreakdownSvg(
                bd.rows.slice(0, 7).map((r) => ({
                  label: r.label,
                  valueLabel: `${r.hectares} ha (${r.pct}%)`,
                  pct: r.pct,
                  color: r.color,
                  title: r.meaning,
                })),
              ),
            );
          } else if (bd.continuousStats) {
            body.append(
              el("div", {
                className: "gl-corestack-muted",
                text: `Min ${bd.continuousStats.min} · Mean ${bd.continuousStats.mean} · Max ${bd.continuousStats.max} ${bd.continuousStats.unit}`,
              }),
            );
          }
        }
      }
    } else {
      const rep = state.latestInspection;
      if (!rep) {
        body.append(
          el("div", {
            className: "gl-corestack-empty",
            text: "Enable 'Inspect' and click anywhere on the map to decode OLC/DIGIPIN/CS-* handles, vector indicators, raster pixels & 2017–2024 LULC history.",
          }),
        );
      } else {
        body.append(
          el(
            "div",
            { className: "gl-corestack-code-strip" },
            el("code", { text: rep.olc }),
            rep.digipin ? el("code", { text: rep.digipin }) : null,
            el("code", { text: `EPSG:${rep.utmEpsg}` }),
          ),
        );
        if (rep.lulcTrajectory && rep.lulcTrajectory.steps.length > 0) {
          const strip = el("div", { className: "gl-corestack-traj-strip" });
          for (const st of rep.lulcTrajectory.steps) {
            strip.append(
              el("span", {
                className: "gl-corestack-traj-pill",
                style: { backgroundColor: st.color },
                title: `${st.year}: ${st.className}`,
                text: st.year.slice(2),
              }),
            );
          }
          body.append(strip, el("div", { className: "gl-corestack-muted", text: rep.lulcTrajectory.summary }));
        }
        if (rep.takeaways.bullets.length > 0) {
          const ul = el("ul", { className: "gl-corestack-bullets" });
          for (const b of rep.takeaways.bullets.slice(0, 4)) ul.append(el("li", { text: b }));
          body.append(ul);
        }
      }
    }

    root.append(body);
  };

  const unsubState = state.subscribe(render);
  const unsubMap = state.deps.mapController.subscribe(render);
  render();

  return () => {
    unsubState();
    unsubMap();
    clearEl(container);
  };
}
