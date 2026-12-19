/**
 * Pure-SVG Data Visualization Library for CoRE Stack Explorer.
 * Zero external charting libraries and zero `innerHTML` usage — every element is
 * constructed via `svgEl` / `el` and adapts cleanly to GeoLibre light & dark themes.
 */

import { el, svgEl } from "./dom";
import type {
  ElevationProfilePoint,
  FortnightlyWbStep,
  WaterbodySeasonStep,
} from "./water-flow";
import type { WaterBalanceBudgetRow } from "./meaning";

export interface HorizontalBarItem {
  label: string;
  valueLabel: string;
  pct: number;
  color: string;
  title?: string;
}

/**
 * Interactive Ridge-to-Valley Elevation Profile SVG:
 *   - Distinguishes overland hillslope runoff (amber) from mapped stream channel (sky blue)
 *   - Mouse hover glides a live crosshair on the chart AND calls `onHoverPoint(pt)` so a
 *     synchronized pulsing cursor tracks the exact lon/lat along the flow line on the map!
 */
export function renderElevationProfileSvg(
  points: readonly ElevationProfilePoint[],
  options?: {
    width?: number;
    height?: number;
    onHoverPoint?: (pt: ElevationProfilePoint | null) => void;
  },
): HTMLElement {
  const wrap = el("div", { className: "gl-corestack-chart-wrap" });
  if (points.length < 2) {
    wrap.append(el("div", { className: "gl-corestack-muted", text: "Insufficient elevation samples." }));
    return wrap;
  }

  const w = options?.width ?? 340;
  const h = options?.height ?? 138;
  const padL = 38;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxDist = Math.max(0.01, points[points.length - 1].distKm);
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    if (p.elevM < minZ) minZ = p.elevM;
    if (p.elevM > maxZ) maxZ = p.elevM;
  }
  const zPad = Math.max(2, (maxZ - minZ) * 0.12);
  const zLo = minZ - zPad;
  const zHi = maxZ + zPad;
  const zSpan = Math.max(1, zHi - zLo);

  const sx = (dist: number) => padL + (dist / maxDist) * plotW;
  const sy = (elev: number) => padT + (1 - (elev - zLo) / zSpan) * plotH;

  const svg = svgEl("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "gl-corestack-svg-chart",
    role: "img",
    "aria-label": "Raindrop elevation profile",
  });

  // Grid lines & Y-axis ticks
  for (let i = 0; i <= 3; i += 1) {
    const frac = i / 3;
    const y = padT + frac * plotH;
    const zVal = Math.round(zHi - frac * zSpan);
    svg.append(
      svgEl("line", {
        x1: padL,
        y1: y.toFixed(1),
        x2: w - padR,
        y2: y.toFixed(1),
        stroke: "currentColor",
        "stroke-opacity": "0.14",
        "stroke-dasharray": "2,2",
      }),
      svgEl(
        "text",
        {
          x: padL - 5,
          y: (y + 3).toFixed(1),
          "text-anchor": "end",
          "font-size": "9",
          fill: "currentColor",
          opacity: "0.72",
        },
        `${zVal}m`,
      ),
    );
  }

  // Split overland vs channel paths for clear visual storytelling
  const overlandPts = points.filter((p) => p.phase === "overland");
  const channelPts = points.filter((p) => p.phase === "channel");

  const makeAreaPath = (pts: readonly ElevationProfilePoint[]): string => {
    if (pts.length < 2) return "";
    const top = pts.map((p, idx) => `${idx === 0 ? "M" : "L"}${sx(p.distKm).toFixed(1)},${sy(p.elevM).toFixed(1)}`).join(" ");
    const base = padT + plotH;
    return `${top} L${sx(pts[pts.length - 1].distKm).toFixed(1)},${base} L${sx(pts[0].distKm).toFixed(1)},${base} Z`;
  };
  const makeLinePath = (pts: readonly ElevationProfilePoint[]): string =>
    pts.map((p, idx) => `${idx === 0 ? "M" : "L"}${sx(p.distKm).toFixed(1)},${sy(p.elevM).toFixed(1)}`).join(" ");

  if (overlandPts.length >= 2) {
    svg.append(
      svgEl("path", { d: makeAreaPath(overlandPts), fill: "#f59e0b", "fill-opacity": "0.22" }),
      svgEl("path", {
        d: makeLinePath(overlandPts),
        fill: "none",
        stroke: "#f59e0b",
        "stroke-width": "2.2",
        "stroke-linecap": "round",
      }),
    );
  }
  if (channelPts.length >= 2) {
    const joined = overlandPts.length > 0 ? [overlandPts[overlandPts.length - 1], ...channelPts] : channelPts;
    svg.append(
      svgEl("path", { d: makeAreaPath(joined), fill: "#0284c7", "fill-opacity": "0.22" }),
      svgEl("path", {
        d: makeLinePath(joined),
        fill: "none",
        stroke: "#0284c7",
        "stroke-width": "2.2",
        "stroke-linecap": "round",
      }),
    );
  } else if (overlandPts.length < 2) {
    svg.append(
      svgEl("path", { d: makeAreaPath(points), fill: "#0ea5e9", "fill-opacity": "0.2" }),
      svgEl("path", {
        d: makeLinePath(points),
        fill: "none",
        stroke: "#0ea5e9",
        "stroke-width": "2.2",
      }),
    );
  }

  // X-axis distance labels
  svg.append(
    svgEl("text", { x: padL, y: h - 5, "font-size": "9", fill: "currentColor", opacity: "0.72" }, "0 km"),
    svgEl(
      "text",
      { x: padL + plotW / 2, y: h - 5, "text-anchor": "middle", "font-size": "9", fill: "currentColor", opacity: "0.72" },
      `${(maxDist / 2).toFixed(2)} km`,
    ),
    svgEl(
      "text",
      { x: w - padR, y: h - 5, "text-anchor": "end", "font-size": "9", fill: "currentColor", opacity: "0.72" },
      `${maxDist.toFixed(2)} km`,
    ),
  );

  // Interactive hover crosshair & readout
  const guideLine = svgEl("line", {
    x1: padL,
    y1: padT,
    x2: padL,
    y2: padT + plotH,
    stroke: "#f59e0b",
    "stroke-width": "1.2",
    "stroke-dasharray": "3,2",
    visibility: "hidden",
  });
  const guideDot = svgEl("circle", {
    cx: padL,
    cy: padT,
    r: "4",
    fill: "#fef08a",
    stroke: "#b45309",
    "stroke-width": "1.6",
    visibility: "hidden",
  });
  const readout = el("div", {
    className: "gl-corestack-chart-caption",
    text: "Hover profile to glide cursor along the flow path on the map · Amber = Overland, Blue = Stream",
  });

  const hitRect = svgEl("rect", {
    x: padL,
    y: padT,
    width: plotW,
    height: plotH,
    fill: "transparent",
    style: "cursor:crosshair",
  });

  const pickAtClientX = (clientX: number) => {
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * w;
    const frac = Math.max(0, Math.min(1, (svgX - padL) / plotW));
    const targetDist = frac * maxDist;
    let best = points[0];
    let bestD = Infinity;
    for (const p of points) {
      const d = Math.abs(p.distKm - targetDist);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    const px = sx(best.distKm);
    const py = sy(best.elevM);
    guideLine.setAttribute("x1", px.toFixed(1));
    guideLine.setAttribute("x2", px.toFixed(1));
    guideLine.setAttribute("visibility", "visible");
    guideDot.setAttribute("cx", px.toFixed(1));
    guideDot.setAttribute("cy", py.toFixed(1));
    guideDot.setAttribute("visibility", "visible");
    readout.textContent = `${best.distKm.toFixed(2)} km · ${best.elevM.toFixed(1)} m (${best.phase === "overland" ? "Hillslope" : "Stream Channel"})`;
    options?.onHoverPoint?.(best);
  };

  hitRect.addEventListener("mousemove", (ev) => pickAtClientX(ev.clientX));
  hitRect.addEventListener("mouseleave", () => {
    guideLine.setAttribute("visibility", "hidden");
    guideDot.setAttribute("visibility", "hidden");
    readout.textContent = "Hover profile to glide cursor along the flow path on the map · Amber = Overland, Blue = Stream";
    options?.onHoverPoint?.(null);
  });

  svg.append(guideLine, guideDot, hitRect);
  wrap.append(svg, readout);
  return wrap;
}

/**
 * Clickable Fortnightly Water Balance Hydrograph (Rainfall bars + Runoff overlay + active frame).
 */
export function renderFortnightlyHydrographSvg(
  steps: readonly FortnightlyWbStep[],
  options?: {
    activeIndex?: number;
    metricLabel?: string;
    width?: number;
    height?: number;
    onSelectStep?: (index: number) => void;
  },
): HTMLElement {
  const wrap = el("div", { className: "gl-corestack-chart-wrap" });
  if (steps.length === 0) {
    wrap.append(el("div", { className: "gl-corestack-muted", text: "No fortnightly water-balance steps." }));
    return wrap;
  }

  const w = options?.width ?? 340;
  const h = options?.height ?? 132;
  const padL = 34;
  const padR = 10;
  const padT = 14;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxRain = Math.max(10, ...steps.map((s) => s.meanRainMm));
  const minVal = Math.min(0, ...steps.map((s) => s.meanValue));
  const maxVal = Math.max(5, ...steps.map((s) => s.meanValue));
  const valSpan = Math.max(1, maxVal - minVal);
  const barW = Math.max(2, plotW / steps.length - 1);

  const svg = svgEl("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "gl-corestack-svg-chart",
    role: "img",
    "aria-label": "Fortnightly water balance hydrograph",
  });

  // Zero baseline
  const zeroY = padT + (1 - (0 - minVal) / valSpan) * plotH;
  svg.append(
    svgEl("line", {
      x1: padL,
      y1: zeroY.toFixed(1),
      x2: w - padR,
      y2: zeroY.toFixed(1),
      stroke: "currentColor",
      "stroke-opacity": "0.24",
    }),
    svgEl("text", { x: padL - 4, y: padT + 7, "text-anchor": "end", "font-size": "9", fill: "currentColor", opacity: "0.7" }, `${Math.round(maxRain)}`),
    svgEl("text", { x: padL - 4, y: padT + plotH, "text-anchor": "end", "font-size": "9", fill: "currentColor", opacity: "0.7" }, "0"),
  );

  // Rain bars + clickable columns
  const linePts: string[] = [];
  steps.forEach((step, idx) => {
    const x = padL + (idx / steps.length) * plotW;
    const isActive = idx === options?.activeIndex;
    const rainH = (step.meanRainMm / maxRain) * plotH;
    const bar = svgEl("rect", {
      x: x.toFixed(1),
      y: (padT + plotH - rainH).toFixed(1),
      width: barW.toFixed(1),
      height: Math.max(1, rainH).toFixed(1),
      fill: isActive ? "#f59e0b" : "#38bdf8",
      "fill-opacity": isActive ? "0.92" : "0.45",
      rx: "1",
    });
    if (options?.onSelectStep) {
      bar.style.cursor = "pointer";
      bar.addEventListener("click", () => options.onSelectStep?.(idx));
    }
    svg.append(bar);

    const cx = x + barW / 2;
    const vy = padT + (1 - (step.meanValue - minVal) / valSpan) * plotH;
    linePts.push(`${idx === 0 ? "M" : "L"}${cx.toFixed(1)},${vy.toFixed(1)}`);

    if (isActive) {
      svg.append(
        svgEl("line", {
          x1: cx.toFixed(1),
          y1: padT,
          x2: cx.toFixed(1),
          y2: padT + plotH,
          stroke: "#f59e0b",
          "stroke-width": "1.5",
        }),
        svgEl("circle", {
          cx: cx.toFixed(1),
          cy: vy.toFixed(1),
          r: "3.8",
          fill: "#f59e0b",
          stroke: "#ffffff",
          "stroke-width": "1.2",
        }),
      );
    }
  });

  if (linePts.length >= 2) {
    svg.append(
      svgEl("path", {
        d: linePts.join(" "),
        fill: "none",
        stroke: "#0f766e",
        "stroke-width": "1.9",
        "stroke-linejoin": "round",
      }),
    );
  }

  svg.append(
    svgEl("text", { x: padL, y: h - 5, "font-size": "9", fill: "currentColor", opacity: "0.72" }, steps[0].date.slice(0, 7)),
    svgEl("text", { x: w - padR, y: h - 5, "text-anchor": "end", "font-size": "9", fill: "currentColor", opacity: "0.72" }, steps[steps.length - 1].date.slice(0, 7)),
  );

  const cur = options?.activeIndex !== undefined ? steps[options.activeIndex] : steps[steps.length - 1];
  wrap.append(
    svg,
    el("div", {
      className: "gl-corestack-chart-caption",
      text: cur
        ? `${cur.label} · ${options?.metricLabel ?? "Metric"}: ${cur.meanValue} mm · Rain: ${cur.meanRainMm} mm (click any bar to jump)`
        : "Blue bars = Rainfall (mm) · Teal curve = Active metric",
    }),
  );
  return wrap;
}

/**
 * Annual Water Balance Budget Bar Chart (Precipitation / Runoff / ET + ΔG).
 */
export function renderAnnualBudgetSvg(rows: readonly WaterBalanceBudgetRow[]): HTMLElement {
  const wrap = el("div", { className: "gl-corestack-chart-wrap" });
  if (rows.length === 0) return wrap;

  const w = 340;
  const h = 112;
  const padL = 32;
  const padR = 8;
  const padT = 12;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxMm = Math.max(
    100,
    ...rows.flatMap((r) => [r.precipMm ?? 0, r.runoffMm ?? 0, r.etMm ?? 0]),
  );

  const svg = svgEl("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "gl-corestack-svg-chart",
    role: "img",
    "aria-label": "Annual water balance budget",
  });

  svg.append(
    svgEl("text", { x: padL - 4, y: padT + 7, "text-anchor": "end", "font-size": "9", fill: "currentColor", opacity: "0.7" }, `${Math.round(maxMm)}`),
    svgEl("text", { x: padL - 4, y: padT + plotH, "text-anchor": "end", "font-size": "9", fill: "currentColor", opacity: "0.7" }, "0"),
  );

  const groupW = plotW / rows.length;
  const bw = Math.max(3, Math.min(12, groupW / 4.2));
  rows.forEach((row, idx) => {
    const gx = padL + idx * groupW + groupW * 0.12;
    const vals: Array<[number, string]> = [
      [row.precipMm ?? 0, "#0284c7"],
      [row.runoffMm ?? 0, "#f59e0b"],
      [row.etMm ?? 0, "#10b981"],
    ];
    vals.forEach(([v, color], bi) => {
      const bh = (Math.max(0, v) / maxMm) * plotH;
      svg.append(
        svgEl("rect", {
          x: (gx + bi * (bw + 1)).toFixed(1),
          y: (padT + plotH - bh).toFixed(1),
          width: bw.toFixed(1),
          height: Math.max(1, bh).toFixed(1),
          fill: color,
          rx: "1",
        }),
      );
    });
    svg.append(
      svgEl(
        "text",
        {
          x: (gx + bw * 1.5).toFixed(1),
          y: h - 5,
          "text-anchor": "middle",
          "font-size": "8.5",
          fill: "currentColor",
          opacity: "0.75",
        },
        row.year.slice(2, 7),
      ),
    );
  });

  wrap.append(
    svg,
    el("div", {
      className: "gl-corestack-chart-caption",
      text: "Blue = Rainfall · Amber = Runoff · Green = ET (mm/yr)",
    }),
  );
  return wrap;
}

/**
 * Clickable Seasonal Surface Waterbodies Stacked Bar Chart (Brimming / Wet / Dry ponds).
 */
export function renderWaterbodySeasonSvg(
  steps: readonly WaterbodySeasonStep[],
  options?: {
    activeIndex?: number;
    width?: number;
    height?: number;
    onSelectStep?: (index: number) => void;
  },
): HTMLElement {
  const wrap = el("div", { className: "gl-corestack-chart-wrap" });
  if (steps.length === 0) return wrap;

  const w = options?.width ?? 340;
  const h = options?.height ?? 124;
  const padL = 32;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxTotal = Math.max(1, ...steps.map((s) => s.wetCount + s.dryCount));
  const barW = Math.max(4, plotW / steps.length - 2);

  const svg = svgEl("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "gl-corestack-svg-chart",
    role: "img",
    "aria-label": "Seasonal surface waterbody fill counts",
  });

  svg.append(
    svgEl("text", { x: padL - 4, y: padT + 7, "text-anchor": "end", "font-size": "9", fill: "currentColor", opacity: "0.7" }, String(maxTotal)),
    svgEl("text", { x: padL - 4, y: padT + plotH, "text-anchor": "end", "font-size": "9", fill: "currentColor", opacity: "0.7" }, "0"),
  );

  steps.forEach((step, idx) => {
    const x = padL + (idx / steps.length) * plotW;
    const partialWet = Math.max(0, step.wetCount - step.brimmingCount);
    const hBrim = (step.brimmingCount / maxTotal) * plotH;
    const hPart = (partialWet / maxTotal) * plotH;
    const hDry = (step.dryCount / maxTotal) * plotH;
    const isActive = idx === options?.activeIndex;

    const g = svgEl("g", {});
    if (options?.onSelectStep) {
      g.style.cursor = "pointer";
      g.addEventListener("click", () => options.onSelectStep?.(idx));
    }

    const yBrim = padT + plotH - hBrim;
    const yPart = yBrim - hPart;
    const yDry = yPart - hDry;

    g.append(
      svgEl("rect", { x: x.toFixed(1), y: yDry.toFixed(1), width: barW.toFixed(1), height: Math.max(0.5, hDry).toFixed(1), fill: "#d97706", "fill-opacity": "0.45" }),
      svgEl("rect", { x: x.toFixed(1), y: yPart.toFixed(1), width: barW.toFixed(1), height: Math.max(0.5, hPart).toFixed(1), fill: "#38bdf8", "fill-opacity": "0.8" }),
      svgEl("rect", { x: x.toFixed(1), y: yBrim.toFixed(1), width: barW.toFixed(1), height: Math.max(0.5, hBrim).toFixed(1), fill: "#1e3a8a", "fill-opacity": "0.95" }),
    );
    if (isActive) {
      g.append(
        svgEl("rect", {
          x: (x - 1).toFixed(1),
          y: padT,
          width: (barW + 2).toFixed(1),
          height: plotH,
          fill: "none",
          stroke: "#f59e0b",
          "stroke-width": "1.6",
          rx: "2",
        }),
      );
    }
    svg.append(g);
  });

  svg.append(
    svgEl("text", { x: padL, y: h - 5, "font-size": "9", fill: "currentColor", opacity: "0.72" }, steps[0].isoDate.slice(0, 7)),
    svgEl("text", { x: w - padR, y: h - 5, "text-anchor": "end", "font-size": "9", fill: "currentColor", opacity: "0.72" }, steps[steps.length - 1].isoDate.slice(0, 7)),
  );

  const cur = options?.activeIndex !== undefined ? steps[options.activeIndex] : steps[0];
  wrap.append(
    svg,
    el("div", {
      className: "gl-corestack-chart-caption",
      text: cur
        ? `${cur.label} · Brimming: ${cur.brimmingCount} · Wet: ${cur.wetCount} · Dry: ${cur.dryCount}`
        : "Dark blue = Brimming (≥55%) · Sky = Wet · Amber = Dry",
    }),
  );
  return wrap;
}

/**
 * 12-Bin Distribution Histogram SVG with 5-Class Quantile Markers.
 */
export function renderHistogramSvg(
  bins: readonly { lo: number; hi: number; count: number }[],
  quantileBreaks: readonly number[],
): HTMLElement {
  const wrap = el("div", { className: "gl-corestack-chart-wrap" });
  if (bins.length === 0) return wrap;

  const w = 340;
  const h = 96;
  const padL = 10;
  const padR = 10;
  const padT = 10;
  const padB = 20;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxCount = Math.max(1, ...bins.map((b) => b.count));
  const minV = bins[0].lo;
  const maxV = bins[bins.length - 1].hi;
  const span = Math.max(1e-9, maxV - minV);
  const bw = plotW / bins.length - 2;

  const svg = svgEl("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "gl-corestack-svg-chart",
    role: "img",
    "aria-label": "Indicator distribution histogram",
  });

  bins.forEach((b, i) => {
    const bh = (b.count / maxCount) * plotH;
    svg.append(
      svgEl("rect", {
        x: (padL + i * (plotW / bins.length) + 1).toFixed(1),
        y: (padT + plotH - bh).toFixed(1),
        width: Math.max(2, bw).toFixed(1),
        height: Math.max(1, bh).toFixed(1),
        fill: "#0f766e",
        "fill-opacity": "0.78",
        rx: "2",
      }),
    );
  });

  for (const qb of quantileBreaks.slice(1)) {
    const x = padL + Math.max(0, Math.min(1, (qb - minV) / span)) * plotW;
    svg.append(
      svgEl("line", {
        x1: x.toFixed(1),
        y1: padT,
        x2: x.toFixed(1),
        y2: padT + plotH,
        stroke: "#f59e0b",
        "stroke-width": "1.2",
        "stroke-dasharray": "2,2",
      }),
    );
  }

  svg.append(
    svgEl("text", { x: padL, y: h - 4, "font-size": "9", fill: "currentColor", opacity: "0.75" }, minV.toFixed(2)),
    svgEl("text", { x: w - padR, y: h - 4, "text-anchor": "end", "font-size": "9", fill: "currentColor", opacity: "0.75" }, maxV.toFixed(2)),
  );
  wrap.append(svg);
  return wrap;
}

/**
 * Horizontal Bar Breakdown Chart (AOI CLART/LULC Hectares, Antyodaya, Terrain).
 */
export function renderHorizontalBreakdownSvg(items: readonly HorizontalBarItem[]): HTMLElement {
  const list = el("div", { className: "gl-corestack-hbar-list" });
  for (const item of items) {
    const clampedPct = Math.max(0, Math.min(100, item.pct));
    list.append(
      el(
        "div",
        { className: "gl-corestack-hbar-row", title: item.title ?? item.label },
        el(
          "div",
          { className: "gl-corestack-hbar-head" },
          el(
            "span",
            { className: "gl-corestack-hbar-label" },
            el("span", { className: "gl-corestack-swatch", style: { backgroundColor: item.color } }),
            item.label,
          ),
          el("span", { className: "gl-corestack-hbar-val", text: item.valueLabel }),
        ),
        el(
          "div",
          { className: "gl-corestack-hbar-track" },
          el("div", {
            className: "gl-corestack-hbar-fill",
            style: { width: `${clampedPct.toFixed(1)}%`, backgroundColor: item.color },
          }),
        ),
      ),
    );
  }
  return list;
}

/**
 * Compact Multi-Year Sparkline SVG (Cropping Intensity, ADI, Well Depth, Future Layers).
 */
export function renderMiniSparklineSvg(
  series: readonly [string, number][],
  strokeColor = "#0f766e",
): HTMLElement {
  const wrap = el("div", { className: "gl-corestack-chart-wrap" });
  if (series.length < 2) return wrap;

  const w = 300;
  const h = 64;
  const padL = 28;
  const padR = 10;
  const padT = 8;
  const padB = 18;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const vals = series.map((s) => s[1]);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = Math.max(1e-6, hi - lo);

  const svg = svgEl("svg", {
    viewBox: `0 0 ${w} ${h}`,
    class: "gl-corestack-svg-chart",
  });

  const d = series
    .map(([, v], idx) => {
      const x = padL + (idx / Math.max(1, series.length - 1)) * plotW;
      const y = padT + (1 - (v - lo) / span) * plotH;
      return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  svg.append(
    svgEl("path", { d, fill: "none", stroke: strokeColor, "stroke-width": "2", "stroke-linecap": "round" }),
    svgEl("text", { x: padL - 3, y: padT + 7, "text-anchor": "end", "font-size": "8.5", fill: "currentColor", opacity: "0.7" }, hi.toFixed(1)),
    svgEl("text", { x: padL - 3, y: padT + plotH, "text-anchor": "end", "font-size": "8.5", fill: "currentColor", opacity: "0.7" }, lo.toFixed(1)),
    svgEl("text", { x: padL, y: h - 3, "font-size": "8.5", fill: "currentColor", opacity: "0.7" }, series[0][0]),
    svgEl("text", { x: w - padR, y: h - 3, "text-anchor": "end", "font-size": "8.5", fill: "currentColor", opacity: "0.7" }, series[series.length - 1][0]),
  );

  series.forEach(([, v], idx) => {
    const x = padL + (idx / Math.max(1, series.length - 1)) * plotW;
    const y = padT + (1 - (v - lo) / span) * plotH;
    svg.append(svgEl("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: "2.6", fill: strokeColor }));
  });

  wrap.append(svg);
  return wrap;
}
