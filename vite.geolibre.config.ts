import { defineConfig } from "vite";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const FORBIDDEN_HOST_LIBRARIES = [
  "@deck.gl/",
  "@luma.gl/",
  "maplibre-gl",
  "mapbox-gl",
  "cesium",
  "maplibre-gl-raster",
  "maplibre-gl-lidar",
];

export default defineConfig({
  build: {
    lib: {
      entry: resolve(__dirname, "src/geolibre.ts"),
      formats: ["es"],
      fileName: () => "index.js",
    },
    outDir: "geolibre-plugin/dist",
    emptyOutDir: true,
    rollupOptions: {
      external: [],
      output: {
        assetFileNames: (assetInfo) =>
          assetInfo.names?.some((n) => n.endsWith(".css")) ? "style.css" : "[name][extname]",
      },
    },
    cssCodeSplit: false,
    sourcemap: false,
    minify: true,
  },
  plugins: [
    {
      name: "forbid-bundled-host-libraries",
      resolveId(source) {
        if (FORBIDDEN_HOST_LIBRARIES.some((prefix) => source === prefix || source.startsWith(prefix))) {
          throw new Error(`Plugin must not bundle host library "${source}".`);
        }
        return null;
      },
    },
  ],
});
