import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { describe, it } from "node:test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const bundleDir = join(rootDir, "geolibre-plugin");

// Security patterns mirroring opengeos/geolibre-plugins/scripts/inspect_release_zips.mjs
const FORBIDDEN_SECURITY_PATTERNS = [
  ["dynamic code: eval", /\beval\s*\(/g],
  ["dynamic code: Function constructor", /\bnew\s+Function\s*\(|\bFunction\s*\(\s*["'`]/g],
  ["dynamic code: string timer", /\bset(?:Timeout|Interval)\s*\(\s*["'`]/g],
  ["dynamic import / script loading", /\bimport\s*\(|\bimportScripts\s*\(|createElement\s*\(\s*["'`]script["'`]/g],
  ["Tauri IPC", /__TAURI(?:_INTERNALS)?__|\binvoke\s*\(\s*["'`][a-z_]+["'`]/g],
  ["credential store commands", /secure_store_[a-z_]+|start_jupyter_server|aws_resolve_credentials|read_env_vars|plugin_http_request/g],
  ["app credentials API", /\.credentials\s*\.\s*(?:get|set)\s*\(|getMapboxAccessToken/g],
  ["browser storage / cookies", /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|document\.cookie/g],
  ["HTML injection", /\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write\s*\(/g],
  ["cross-window messaging", /\.postMessage\s*\(|addEventListener\s*\(\s*["'`]message["'`]/g],
  ["obfuscation hints", /\batob\s*\(|String\.fromCharCode|(?:\\x[0-9a-fA-F]{2}){8,}/g],
  ["WebAssembly / workers", /\bWebAssembly\.|new\s+(?:Shared)?Worker\s*\(/g],
  ["crypto mining/subtle", /crypto\.subtle|\bCoinHive\b|\bcryptonight\b/gi],
  ["multi-engine violation: getMap().getBounds()", /getMap\s*\(\s*\)\s*\??\.\s*getBounds\s*\(/g],
];

const ALLOWED_MANIFEST_KEYS = new Set([
  "id",
  "name",
  "version",
  "entry",
  "style",
  "description",
  "author",
  "homepage",
  "engines",
]);

describe("GeoLibre Marketplace manifest, size budget & zero-finding security audit", () => {
  it("validates geolibre-plugin/plugin.json against the strict GeoLibre manifest schema", async () => {
    const manifest = JSON.parse(await readFile(join(bundleDir, "plugin.json"), "utf8"));
    for (const key of Object.keys(manifest)) {
      assert.ok(ALLOWED_MANIFEST_KEYS.has(key), `Unexpected manifest property: ${key}`);
    }
    assert.match(manifest.id, /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/);
    assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
    assert.equal(manifest.entry, "dist/index.js");
    assert.equal(manifest.style, "dist/style.css");
    assert.ok(manifest.description.length > 20 && manifest.description.length <= 600);
    assert.deepEqual(manifest.engines, ["maplibre", "mapbox", "cesium", "arcgis"]);
  });

  it("keeps packaged zip cleanly under 500 KB", async () => {
    const manifest = JSON.parse(await readFile(join(bundleDir, "plugin.json"), "utf8"));
    const zipPath = join(bundleDir, `${manifest.id}-${manifest.version}.zip`);
    const info = await stat(zipPath);
    assert.ok(info.size > 10_000, "Zip appears unexpectedly empty");
    assert.ok(info.size <= 500 * 1024, `Zip size ${info.size} bytes exceeds 500 KB budget`);
  });

  it("has ZERO forbidden security / HTML-injection / storage / credential / obfuscation patterns in dist/index.js & dist/style.css", async () => {
    const js = await readFile(join(bundleDir, "dist/index.js"), "utf8");
    const css = await readFile(join(bundleDir, "dist/style.css"), "utf8");

    for (const [label, regex] of FORBIDDEN_SECURITY_PATTERNS) {
      regex.lastIndex = 0;
      const jsMatch = regex.exec(js);
      assert.equal(
        jsMatch,
        null,
        `Forbidden pattern "${label}" found in dist/index.js near: ${jsMatch ? js.slice(Math.max(0, jsMatch.index - 40), jsMatch.index + 60) : ""}`,
      );
      regex.lastIndex = 0;
      const cssMatch = regex.exec(css);
      assert.equal(cssMatch, null, `Forbidden pattern "${label}" found in dist/style.css`);
    }

    // CSS hygiene: no @import or remote url()
    assert.equal(/@import\b/i.test(css), false, "dist/style.css must not contain @import");
    assert.equal(/\burl\s*\(/i.test(css), false, "dist/style.css must not contain external url()");
  });
});
