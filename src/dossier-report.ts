/**
 * Standalone Printable A4 / Gram Sabha Watershed Detailed Project Report (DPR)
 * HTML & CSV Exporter (zero external dependencies; exported via `app.exportTextFile`).
 */

import type { AoiRasterBreakdownResult, StressDiagnosticSummary } from "./analytics";
import { CORESTACK_EMBLEM_SVG_MARKUP } from "./brand";
import { escapeHtml } from "./dom";
import type { GeoJsonFeature } from "./host-api";
import type { StacBlockSummary } from "./stac-client";
import type { MwsInflowOutflowResult, RaindropTraceResult } from "./water-flow";

export interface WatershedDprPayload {
  block: StacBlockSummary | null;
  location?: {
    lat: number;
    lon: number;
    olc: string;
    digipin: string | null;
    csHandle: string;
    utmEpsg: number;
  } | null;
  takeaways?: string[];
  stressSummary?: StressDiagnosticSummary | null;
  stressFeatures?: readonly GeoJsonFeature[];
  aoiBreakdowns?: readonly AoiRasterBreakdownResult[];
  raindrop?: RaindropTraceResult | null;
  mwsInOut?: MwsInflowOutflowResult | null;
  overtureCounts?: { buildingCount: number; roadCount: number } | null;
}

export function buildWatershedDprHtml(payload: WatershedDprPayload): string {
  const title = payload.block
    ? `CoRE Stack Watershed DPR — ${payload.block.blockLabel} (${payload.block.districtLabel}, ${payload.block.stateLabel})`
    : "CoRE Stack Socio-Ecological Watershed DPR Report";
  const generatedAt = new Date().toISOString().slice(0, 19).replace("T", " ") + " UTC";

  const sections: string[] = [];

  if (payload.block || payload.location) {
    const loc = payload.location;
    const b = payload.block;
    sections.push(`<section class="card">
      <h2>1. Landscape &amp; Universal Spatial Identity</h2>
      <table>
        <tbody>
          ${b ? `<tr><th>CoRE Stack STAC Block</th><td>${escapeHtml(b.blockLabel)}, ${escapeHtml(b.districtLabel)}, ${escapeHtml(b.stateLabel)} (${b.itemCount} published STAC layers)</td></tr>` : ""}
          ${b ? `<tr><th>Block Entity Handle</th><td><code>${escapeHtml(b.csHandle)}</code></td></tr>` : ""}
          ${loc ? `<tr><th>Inspected Point (WGS84 / UTM)</th><td>${loc.lat.toFixed(6)}°N, ${loc.lon.toFixed(6)}°E (EPSG:${loc.utmEpsg})</td></tr>` : ""}
          ${loc ? `<tr><th>Open Location Code (Plus Code)</th><td><code>${escapeHtml(loc.olc)}</code></td></tr>` : ""}
          ${loc?.digipin ? `<tr><th>India Post DIGIPIN</th><td><code>${escapeHtml(loc.digipin)}</code></td></tr>` : ""}
          ${loc ? `<tr><th>CoRE Stack Handle</th><td><code>${escapeHtml(loc.csHandle)}</code></td></tr>` : ""}
          ${payload.overtureCounts ? `<tr><th>Overture Maps Settlement Context</th><td>${payload.overtureCounts.buildingCount.toLocaleString()} building footprints · ${payload.overtureCounts.roadCount.toLocaleString()} road segments</td></tr>` : ""}
        </tbody>
      </table>
    </section>`);
  }

  if (payload.takeaways && payload.takeaways.length > 0) {
    sections.push(`<section class="card">
      <h2>2. Site Socio-Ecological Meaning &amp; NRM Recommendations</h2>
      <ul>${payload.takeaways.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>
    </section>`);
  }

  if (payload.stressSummary) {
    const st = payload.stressSummary;
    const topCritical = (payload.stressFeatures ?? [])
      .filter((f) => ["Critical", "High"].includes(String(f.properties?.priority_tier ?? "")))
      .slice(0, 15);
    sections.push(`<section class="card">
      <h2>3. Micro-Watershed Stress &amp; Opportunity Diagnostic (${st.totalMws} MWS)</h2>
      <div class="kpi-row">
        <div class="kpi crit"><strong>${st.tierCounts.Critical}</strong><span>Critical</span></div>
        <div class="kpi high"><strong>${st.tierCounts.High}</strong><span>High</span></div>
        <div class="kpi mod"><strong>${st.tierCounts.Moderate}</strong><span>Moderate</span></div>
        <div class="kpi ok"><strong>${st.tierCounts.Stable}</strong><span>Stable</span></div>
      </div>
      <p>Groundwater stress: <strong>${st.stressTotals.gwStress}</strong> · Drought stress: <strong>${st.stressTotals.droughtStress}</strong> · Rainfed Single-Kharif risk: <strong>${st.stressTotals.irrigationRisk}</strong> · Waterbody rejuvenation MWS: <strong>${st.stressTotals.waterbodyRejuvMws}</strong>.</p>
      ${
        topCritical.length > 0
          ? `<table><thead><tr><th>MWS UID</th><th>Tier</th><th>Area (ha)</th><th>Active Stresses</th><th>Recommended NRM Focus</th></tr></thead><tbody>
            ${topCritical
              .map((f) => {
                const p = f.properties ?? {};
                return `<tr><td><code>${escapeHtml(String(p.uid ?? ""))}</code></td><td>${escapeHtml(String(p.priority_tier ?? ""))}</td><td>${escapeHtml(String(p.area_in_ha ?? ""))}</td><td>${escapeHtml(String(p.active_stresses ?? ""))}</td><td>${escapeHtml(String(p.primary_nrm_focus ?? ""))}</td></tr>`;
              })
              .join("")}
            </tbody></table>`
          : ""
      }
    </section>`);
  }

  if (payload.mwsInOut || payload.raindrop) {
    const io = payload.mwsInOut;
    const rd = payload.raindrop;
    sections.push(`<section class="card">
      <h2>4. Hydrological Connectivity &amp; Water Flow Analysis</h2>
      ${
        io
          ? `<p><strong>MWS ${escapeHtml(io.mwsUid)}</strong> (${io.mwsAreaHa} ha) — ${
              io.isHeadwaterRidge
                ? "Headwater Ridge Catchment (100% local rainfall catchment)"
                : `Receives inflow from ${io.totalUpstreamMws} upstream MWS (${io.upstreamAreaHa} ha) via ${io.inflowGateCount} entry gate(s)`
            }; exits via ${io.outflowGateCount} pour point(s) into ${io.totalDownstreamMws} downstream MWS. Channels inside: ${io.internalStreamKm} km streams, ${io.riverKm} km rivers, ${io.canalKm} km canals.</p>`
          : ""
      }
      ${
        rd?.found
          ? `<p><strong>Raindrop Flow Trace:</strong> ${rd.overlandKm} km overland DEM hillslope + ${rd.channelKm} km mapped stream channel = <strong>${rd.totalKm} km</strong> total flow path, dropping <strong>${rd.dropM} m</strong> (${rd.startElevM ?? "?"} m → ${rd.endElevM ?? "?"} m, mean slope ${rd.meanSlopePct}%).</p>`
          : ""
      }
    </section>`);
  }

  if (payload.aoiBreakdowns && payload.aoiBreakdowns.length > 0) {
    const tables = payload.aoiBreakdowns
      .map((bd) => {
        if (!bd.categorical && bd.continuousStats) {
          return `<h3>${escapeHtml(bd.layerKey)}</h3><p>Min ${bd.continuousStats.min} ${escapeHtml(bd.continuousStats.unit)} · Mean ${bd.continuousStats.mean} ${escapeHtml(bd.continuousStats.unit)} · Max ${bd.continuousStats.max} ${escapeHtml(bd.continuousStats.unit)} (${bd.totalHectares} ha)</p>`;
        }
        return `<h3>${escapeHtml(bd.layerKey)} (${bd.totalHectares} ha evaluated)</h3>
          <table><thead><tr><th>Class</th><th>Area (ha)</th><th>Share (%)</th><th>NRM Guidance</th></tr></thead><tbody>
          ${bd.rows
            .slice(0, 12)
            .map(
              (r) =>
                `<tr><td><span class="swatch" style="background:${escapeHtml(r.color)}"></span>${escapeHtml(r.label)}</td><td>${r.hectares}</td><td>${r.pct}%</td><td>${escapeHtml(r.meaning)}</td></tr>`,
            )
            .join("")}
          </tbody></table>`;
      })
      .join("");
    sections.push(`<section class="card"><h2>5. AOI Landscape &amp; CLART Area Breakdown</h2>${tables}</section>`);
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; line-height: 1.5; }
  .sheet { max-width: 960px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; box-shadow: 0 4px 20px rgba(15,23,42,0.06); }
  header { display: flex; align-items: center; gap: 16px; border-bottom: 2px solid #0f766e; padding-bottom: 14px; margin-bottom: 20px; }
  header svg { width: 64px; height: 64px; display: block; flex-shrink: 0; border-radius: 10px; }
  header h1 { margin: 0; font-size: 20px; color: #0f172a; }
  header p { margin: 4px 0 0; font-size: 12px; color: #475569; }
  .card { margin-bottom: 20px; }
  h2 { font-size: 15px; color: #0f766e; margin: 0 0 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
  h3 { font-size: 13px; margin: 12px 0 6px; color: #334155; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 6px; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  th { background: #f1f5f9; font-weight: 600; color: #334155; }
  code { background: #f1f5f9; padding: 1px 5px; border-radius: 4px; font-size: 11px; }
  .kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 10px; }
  .kpi { padding: 10px; border-radius: 8px; text-align: center; border: 1px solid #e2e8f0; }
  .kpi strong { display: block; font-size: 20px; }
  .kpi span { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
  .kpi.crit { background: #fef2f2; color: #b91c1c; }
  .kpi.high { background: #fff7ed; color: #c2410c; }
  .kpi.mod { background: #fefce8; color: #a16207; }
  .kpi.ok { background: #f0fdf4; color: #15803d; }
  .swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: middle; border: 1px solid rgba(0,0,0,0.2); }
  footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; }
  @media print { body { background: #fff; padding: 0; } .sheet { box-shadow: none; border: none; } }
</style>
</head>
<body>
<div class="sheet">
  <header>
    <div>${CORESTACK_EMBLEM_SVG_MARKUP}</div>
    <div>
      <h1>${escapeHtml(title)}</h1>
      <p>Generated by CoRE Stack Explorer for GeoLibre (v0.5.0) · ${escapeHtml(generatedAt)}</p>
    </div>
  </header>
  ${sections.join("\n")}
  <footer>
    <strong>Data Attribution &amp; Community Governance:</strong> CoRE Stack open secondary datasets are licensed under CC-BY-4.0 / CC-BY-SA-4.0 (<a href="https://core-stack.org">core-stack.org</a>). Primary community datasets remain owned and governed by respective village Gram Sabhas; always respect free, prior, and informed community consent.
  </footer>
</div>
</body>
</html>`;
}

function csvCell(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildWatershedDprCsv(features: readonly GeoJsonFeature[]): string {
  if (features.length === 0) return "uid,priority_tier,area_in_ha,stress_count,active_stresses,primary_nrm_focus\n";
  const cols = [
    "uid",
    "priority_tier",
    "area_in_ha",
    "stress_count",
    "gw_stress",
    "drought_stress",
    "irrigation_risk",
    "wb_rejuv_candidates",
    "net_well_depth_m",
    "drought_mod_sev_yrs",
    "cropping_intensity",
    "single_kharif_pct",
    "soge_class",
    "active_stresses",
    "primary_nrm_focus",
  ];
  const lines = [cols.join(",")];
  for (const f of features) {
    const p = f.properties ?? {};
    lines.push(cols.map((c) => csvCell(p[c])).join(","));
  }
  return `${lines.join("\n")}\n`;
}
