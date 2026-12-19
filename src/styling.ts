/**
 * Mapbox GL v8 Style-Import JSON builders tailored for GeoLibre's `app.importLayerStyle`.
 *
 * Every expression follows the exact grammar recognized by `@geolibre/map`'s
 * `parseMapboxStyle` (`match` for categorized, `step` for graduated, `fill-extrusion` for 3D)
 * so layers render cleanly across MapLibre, Mapbox, Cesium, and ArcGIS with 0 warnings.
 */

export type StyleGeometryKind = "polygon" | "line" | "point";

export interface StyleStop {
  value: number | string;
  color: string;
  label?: string;
}

export const CHOROPLETH_RAMPS: Readonly<Record<string, readonly string[]>> = {
  viridis: ["#440154", "#3b528b", "#21918c", "#5ec962", "#fde725"],
  blues: ["#eff6ff", "#bfdbfe", "#60a5fa", "#2563eb", "#1e3a8a"],
  ylorrd: ["#fef3c7", "#fdba74", "#f97316", "#dc2626", "#7f1d1d"],
  rdylgn: ["#b91c1c", "#f97316", "#facc15", "#4ade80", "#15803d"],
  diverging: ["#b91c1c", "#f97316", "#e2e8f0", "#38bdf8", "#1d4ed8"],
  waterbody: ["#d97706", "#fbbf24", "#7dd3fc", "#0284c7", "#1e3a8a"],
};

export function buildCategorizedStyleJson(
  kind: StyleGeometryKind,
  property: string,
  stops: readonly StyleStop[],
  options?: { fallbackColor?: string; opacity?: number; strokeColor?: string; width?: number },
): string {
  const fallback = options?.fallbackColor ?? "#64748b";
  const matchExpr: unknown[] = ["match", ["to-string", ["get", property]]];
  for (const s of stops) {
    matchExpr.push(String(s.value), s.color);
  }
  matchExpr.push(fallback);

  const layers: Record<string, unknown>[] = [];
  if (kind === "polygon") {
    layers.push({
      id: "corestack-fill",
      type: "fill",
      paint: {
        "fill-color": matchExpr,
        "fill-opacity": options?.opacity ?? 0.65,
        "fill-outline-color": options?.strokeColor ?? "#1e293b",
      },
    });
  } else if (kind === "line") {
    layers.push({
      id: "corestack-line",
      type: "line",
      paint: {
        "line-color": matchExpr,
        "line-width": options?.width ?? 2.4,
        "line-opacity": options?.opacity ?? 0.92,
      },
    });
  } else {
    layers.push({
      id: "corestack-circle",
      type: "circle",
      paint: {
        "circle-color": matchExpr,
        "circle-radius": options?.width ?? 6,
        "circle-opacity": options?.opacity ?? 0.9,
        "circle-stroke-color": options?.strokeColor ?? "#ffffff",
        "circle-stroke-width": 1.5,
      },
    });
  }
  return JSON.stringify({ version: 8, layers });
}

export function buildGraduatedStyleJson(
  kind: StyleGeometryKind,
  property: string,
  stops: readonly { value: number; color: string }[],
  options?: {
    opacity?: number;
    strokeColor?: string;
    width?: number;
    extrude3d?: boolean;
    extrudeAbs?: boolean;
    extrudeRange?: [number, number];
    minHeightM?: number;
    maxHeightM?: number;
  },
): string {
  const sorted = [...stops].sort((a, b) => a.value - b.value);
  if (sorted.length < 2) {
    return buildSimpleStyleJson(kind, sorted[0]?.color ?? "#2563eb", options);
  }
  const first = sorted[0];
  const stepExpr: unknown[] = ["step", ["to-number", ["get", property], first.value], first.color];
  for (let i = 1; i < sorted.length; i += 1) {
    stepExpr.push(sorted[i].value, sorted[i].color);
  }

  const layers: Record<string, unknown>[] = [];
  if (kind === "polygon" && options?.extrude3d) {
    const minVal = options.extrudeRange ? options.extrudeRange[0] : sorted[0].value;
    const rawMax = options.extrudeRange
      ? options.extrudeRange[1]
      : sorted[sorted.length - 1].value;
    const span = Math.max(1e-6, rawMax - minVal);
    const minH = Math.max(0, options.minHeightM ?? 40);
    const maxH = Math.max(minH + 100, options.maxHeightM ?? 4500);
    const valExpr = options.extrudeAbs
      ? ["abs", ["to-number", ["get", property], 0]]
      : ["to-number", ["get", property], minVal];
    layers.push({
      id: "corestack-extrusion",
      type: "fill-extrusion",
      paint: {
        "fill-extrusion-color": stepExpr,
        "fill-extrusion-opacity": options.opacity ?? 0.9,
        "fill-extrusion-height": [
          "interpolate",
          ["linear"],
          valExpr,
          minVal,
          minH,
          minVal + span,
          maxH,
        ],
        "fill-extrusion-base": 0,
      },
    });
  } else if (kind === "polygon") {
    layers.push({
      id: "corestack-fill",
      type: "fill",
      paint: {
        "fill-color": stepExpr,
        "fill-opacity": options?.opacity ?? 0.68,
        "fill-outline-color": options?.strokeColor ?? "#0f172a",
      },
    });
  } else if (kind === "line") {
    layers.push({
      id: "corestack-line",
      type: "line",
      paint: {
        "line-color": stepExpr,
        "line-width": options?.width ?? 2.4,
        "line-opacity": options?.opacity ?? 0.94,
      },
    });
  } else {
    layers.push({
      id: "corestack-circle",
      type: "circle",
      paint: {
        "circle-color": stepExpr,
        "circle-radius": options?.width ?? 6,
        "circle-opacity": options?.opacity ?? 0.9,
        "circle-stroke-color": options?.strokeColor ?? "#ffffff",
        "circle-stroke-width": 1.4,
      },
    });
  }
  return JSON.stringify({ version: 8, layers });
}

export function buildSimpleStyleJson(
  kind: StyleGeometryKind,
  color: string,
  options?: { opacity?: number; strokeColor?: string; width?: number },
): string {
  const layers: Record<string, unknown>[] = [];
  if (kind === "polygon") {
    layers.push({
      id: "corestack-fill",
      type: "fill",
      paint: {
        "fill-color": color,
        "fill-opacity": options?.opacity ?? 0.45,
        "fill-outline-color": options?.strokeColor ?? color,
      },
    });
  } else if (kind === "line") {
    layers.push({
      id: "corestack-line",
      type: "line",
      paint: {
        "line-color": color,
        "line-width": options?.width ?? 2.2,
        "line-opacity": options?.opacity ?? 0.92,
      },
    });
  } else {
    layers.push({
      id: "corestack-circle",
      type: "circle",
      paint: {
        "circle-color": color,
        "circle-radius": options?.width ?? 5.5,
        "circle-opacity": options?.opacity ?? 0.9,
        "circle-stroke-color": options?.strokeColor ?? "#ffffff",
        "circle-stroke-width": 1.3,
      },
    });
  }
  return JSON.stringify({ version: 8, layers });
}

/**
 * Domain-aware fallback Mapbox GL style JSON for canonical CoRE Stack vector layers.
 */
export function buildFallbackCoreStackStyle(
  layerKey: string,
  geometryKind: StyleGeometryKind,
): string {
  const lk = (layerKey || "").toLowerCase();

  if (lk.includes("drainage_lines") || lk.includes("stream_order_vector")) {
    return buildGraduatedStyleJson(
      "line",
      "ORDER",
      [
        { value: 1, color: "#38bdf8" },
        { value: 2, color: "#0284c7" },
        { value: 4, color: "#1d4ed8" },
        { value: 6, color: "#1e3a8a" },
      ],
      { width: 2.3, opacity: 0.94 },
    );
  }
  if (lk.includes("river")) {
    return buildSimpleStyleJson("line", "#1d4ed8", { width: 3.4, opacity: 0.95 });
  }
  if (lk.includes("canal")) {
    return buildSimpleStyleJson("line", "#7c3aed", { width: 2.8, opacity: 0.94 });
  }
  if (lk.includes("surface_water_bodies")) {
    return buildSimpleStyleJson("polygon", "#0284c7", {
      opacity: 0.72,
      strokeColor: "#0c4a6e",
    });
  }
  if (lk.includes("admin_boundaries")) {
    return buildSimpleStyleJson("polygon", "#0f766e", {
      opacity: 0.12,
      strokeColor: "#0f766e",
    });
  }
  if (lk.includes("nrega")) {
    return buildSimpleStyleJson("point", "#ea580c", { width: 5.5, strokeColor: "#ffffff" });
  }
  if (lk.includes("stress_diagnostic")) {
    return buildCategorizedStyleJson(
      "polygon",
      "priority_tier",
      [
        { value: "Critical", color: "#dc2626" },
        { value: "High", color: "#f97316" },
        { value: "Moderate", color: "#eab308" },
        { value: "Stable", color: "#16a34a" },
      ],
      { opacity: 0.64, strokeColor: "#0f172a" },
    );
  }
  if (lk.includes("mws_inflow_outflow_catchments")) {
    return buildCategorizedStyleJson(
      "polygon",
      "mws_flow_role",
      [
        { value: "Selected Micro-Watershed", color: "#f59e0b" },
        { value: "Direct Inflow MWS (Enters Here)", color: "#06b6d4" },
        { value: "Upstream Ridge Catchment", color: "#10b981" },
        { value: "Direct Receiving MWS (Exits Here)", color: "#f97316" },
        { value: "Downstream Valley Cascade", color: "#ef4444" },
      ],
      { opacity: 0.56, strokeColor: "#0f172a" },
    );
  }
  if (lk.includes("mws_inflow_outflow_gates")) {
    return buildCategorizedStyleJson(
      "point",
      "gate_role",
      [
        { value: "Inflow Entry (Water Enters MWS)", color: "#06b6d4" },
        { value: "Outflow Exit (Water Leaves MWS)", color: "#ef4444" },
      ],
      { width: 7.5, strokeColor: "#ffffff", opacity: 0.96 },
    );
  }
  if (lk.includes("raindrop_flow_trace")) {
    return buildCategorizedStyleJson(
      "line",
      "flow_role",
      [
        { value: "Overland Hillslope Runoff (DEM)", color: "#f59e0b" },
        { value: "Downstream Flow Path to Outlet", color: "#0284c7" },
        { value: "Upstream Contributing Tributaries", color: "#10b981" },
      ],
      { width: 3.2, opacity: 0.96 },
    );
  }
  if (lk.includes("dem_surface_flow")) {
    return buildCategorizedStyleJson(
      "line",
      "corridor_class",
      [
        { value: "Major Valley Flow Corridor", color: "#1d4ed8" },
        { value: "Collector Nala Corridor", color: "#0284c7" },
        { value: "Hillslope Overland Flow", color: "#38bdf8" },
      ],
      { width: 2.6, opacity: 0.9 },
    );
  }
  if (lk.includes("nrm_suitability")) {
    return buildSimpleStyleJson("polygon", "#16a34a", {
      opacity: 0.62,
      strokeColor: "#14532d",
    });
  }
  if (lk.includes("change_in_well_depth") || lk.includes("water_balance")) {
    return buildSimpleStyleJson("polygon", "#0ea5e9", {
      opacity: 0.35,
      strokeColor: "#0369a1",
    });
  }

  return buildSimpleStyleJson(
    geometryKind,
    geometryKind === "line" ? "#0284c7" : geometryKind === "point" ? "#f97316" : "#0f766e",
    { opacity: geometryKind === "polygon" ? 0.42 : 0.9, strokeColor: "#1e293b" },
  );
}

export function buildFortnightlyFrameStyleJson(
  colName: string,
  breaks: readonly [number, number][],
  diverging: boolean,
  extrude3d = false,
): string {
  const palette = diverging ? CHOROPLETH_RAMPS.diverging : CHOROPLETH_RAMPS.blues;
  const stops = breaks.map((pair, idx) => ({
    value: pair[0],
    color: palette[Math.min(idx, palette.length - 1)],
  }));
  let extrudeRange: [number, number] | undefined;
  if (extrude3d) {
    if (diverging) {
      const negEdge = Math.abs(breaks[0]?.[1] ?? 15);
      const posEdge = Math.abs(breaks[Math.max(0, breaks.length - 2)]?.[1] ?? 25);
      extrudeRange = [0, Math.max(1, Math.max(negEdge, posEdge) * 2.2)];
    } else {
      const upper = breaks[breaks.length - 1]?.[1] ?? 100;
      extrudeRange = [0, Math.max(1, upper)];
    }
  }
  return buildGraduatedStyleJson("polygon", colName, stops, {
    opacity: extrude3d ? 0.9 : 0.72,
    strokeColor: "#0f172a",
    extrude3d,
    extrudeAbs: diverging,
    extrudeRange,
    minHeightM: 35,
    maxHeightM: 4800,
  });
}

export function buildWaterbodySeasonFrameStyleJson(colName: string): string {
  const stops = [
    { value: 0, color: "#d97706" }, // Dry parched bed (golden-amber)
    { value: 5, color: "#7dd3fc" }, // Shallow seasonal film
    { value: 25, color: "#38bdf8" }, // Partial fill
    { value: 55, color: "#0284c7" }, // Good water storage
    { value: 80, color: "#1e3a8a" }, // Brimming full navy
  ];
  return buildGraduatedStyleJson("polygon", colName, stops, {
    opacity: 0.85,
    strokeColor: "#0f172a",
  });
}
