import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const qgisResourcesDir = join(
  dirname(rootDir),
  "qgis-plugin-corestack",
  "corestack_qgis",
  "resources",
);

const indexRaw = JSON.parse(
  await readFile(join(qgisResourcesDir, "stac_catalog_index.json"), "utf8"),
);
const metaRaw = JSON.parse(
  await readFile(join(qgisResourcesDir, "stac_metadata_registry.json"), "utf8"),
);

// Compact block tuple: [state, district, block, [west, south, east, north], itemCount]
const compactBlocks = (indexRaw.blocks || [])
  .filter((b) => Array.isArray(b.bbox) && b.bbox.length === 4)
  .map((b) => [
    String(b.state),
    String(b.district),
    String(b.block),
    b.bbox.map((n) => Math.round(Number(n) * 1e5) / 1e5),
    Number(b.item_count || 0),
  ]);

// Compact Pan-India collection tuples: [id, title, [[itemId, relHref], ...]]
const panPrefix = "https://catalog.stac.core-stack.org/PanIndiaCatalogs/";
const compactPanIndia = (indexRaw.pan_india_collections || []).map((c) => [
  String(c.id),
  String(c.title || c.id),
  (c.items || []).map((it) => [
    String(it.id),
    String(it.href || "").startsWith(panPrefix)
      ? String(it.href).slice(panPrefix.length)
      : String(it.href || ""),
  ]),
]);

// Compact layer metadata dictionary
const qmlPrefix = "https://raw.githubusercontent.com/core-stack-org/QGIS-Styles/main/";
const compactLayers = {};
for (const [key, val] of Object.entries(metaRaw.layers || {})) {
  const rawStyle = String(val.style_file_url || "").replace(
    "raw.githubusercontent.com/core-stack-org/QGIS-Styles/refs/heads/main/",
    "raw.githubusercontent.com/core-stack-org/QGIS-Styles/main/",
  );
  const firstPara = String(val.description || "")
    .split(/\n+/)
    .map((s) => s.trim())
    .find(Boolean) || "";
  compactLayers[key] = {
    n: String(val.display_name || key),
    t: val.layer_type === "raster" ? "r" : "v",
    th: String(val.theme || "General"),
    ...(typeof val.spatial_resolution_m === "number" ? { r: val.spatial_resolution_m } : {}),
    ...(rawStyle
      ? { s: rawStyle.startsWith(qmlPrefix) ? rawStyle.slice(qmlPrefix.length) : rawStyle }
      : {}),
    ...(val.default_indicator ? { i: String(val.default_indicator) } : {}),
    ...(firstPara ? { d: firstPara.slice(0, 240) } : {}),
  };
}

// Curated compact aliases from metadata columns (keeps bundle lean while covering core indicators)
const rawColumns = metaRaw.columns || {};
const PRIORITY_COL_PATTERNS = [
  /^uid$/i,
  /^area_in_ha$/i,
  /^weighted_avg_yeild$/i,
  /^Net20\d{2}_\d{2}$/,
  /^ci_mean$/i,
  /^cropping_intensity_/i,
  /^single_kharif_cropped_area_/i,
  /^doubly_cropped_area_/i,
  /^triply_cropped_area_/i,
  /^drlb_/i,
  /^drysp_/i,
  /^w_sev_/i,
  /^sgw_dev_pe$/i,
  /^Principal_$/i,
  /^Lithology_$/i,
  /^total_weighted_yield$/i,
  /^TOT_P$/i,
  /^No_HH$/i,
  /^P_SC$/i,
  /^P_ST$/i,
  /^P_LIT$/i,
  /^ADI_\d{4}$/i,
  /^ORDER$/i,
  /^stream_typ$/i,
  /^ba_id$/i,
  /^category_sq_m$/i,
  /^total_hhd$/i,
  /^total_shg$/i,
  /^pm25/i,
  /^rwi/i,
  /^viirs/i,
];
const compactAliases = {};
for (const [colName, colMeta] of Object.entries(rawColumns)) {
  if (!PRIORITY_COL_PATTERNS.some((re) => re.test(colName))) continue;
  const label = String(colMeta?.alias || colMeta?.description || "").trim();
  const unit = String(colMeta?.unit || "").trim();
  if (label && label !== colName) {
    compactAliases[colName] = unit ? `${label} [${unit}]` : label;
  }
}

const outContent = `/**
 * Auto-generated compact CoRE Stack Pan-India STAC index & metadata registry.
 * Source: qgis-plugin-corestack/corestack_qgis/resources/ (run \`npm run codegen:stac\`).
 * Blocks: ${compactBlocks.length} | Pan-India Collections: ${compactPanIndia.length} | Layers: ${Object.keys(compactLayers).length}
 */

export type CompactStacBlockTuple = readonly [
  state: string,
  district: string,
  block: string,
  bbox: readonly [number, number, number, number],
  itemCount: number,
];

export type CompactPanIndiaCollectionTuple = readonly [
  id: string,
  title: string,
  items: readonly (readonly [itemId: string, relHref: string])[],
];

export interface CompactLayerMeta {
  /** Display name */
  readonly n: string;
  /** Layer type: "r" = raster, "v" = vector */
  readonly t: "r" | "v";
  /** Theme */
  readonly th: string;
  /** Spatial resolution in meters */
  readonly r?: number;
  /** Relative path under raw.githubusercontent.com/core-stack-org/QGIS-Styles/main/ (or full URL) */
  readonly s?: string;
  /** Default indicator column */
  readonly i?: string;
  /** Concise description */
  readonly d?: string;
}

export const COMPACT_STAC_BLOCKS: readonly CompactStacBlockTuple[] = ${JSON.stringify(compactBlocks)};

export const COMPACT_PAN_INDIA_COLLECTIONS: readonly CompactPanIndiaCollectionTuple[] = ${JSON.stringify(compactPanIndia)};

export const COMPACT_LAYER_METADATA: Readonly<Record<string, CompactLayerMeta>> = ${JSON.stringify(compactLayers)};

export const COMPACT_FIELD_ALIASES: Readonly<Record<string, string>> = ${JSON.stringify(compactAliases)};
`;

const outPath = join(rootDir, "src", "stac-index-data.ts");
await writeFile(outPath, outContent, "utf8");
console.log(
  `Generated ${outPath}: ${compactBlocks.length} blocks, ${compactPanIndia.length} Pan-India collections, ${Object.keys(compactLayers).length} layers, ${Object.keys(compactAliases).length} aliases (${outContent.length} bytes)`,
);
