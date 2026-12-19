# CoRE Stack Explorer for GeoLibre (`v0.5.0`)

<p align="center">
  <img src="assets/brand/corestack_logo_badge.svg" alt="CoRE Stack Logo" width="84" />
</p>

A cloud-native, zero-API-key **socio-ecological watershed explorer, hydrological simulator, and pan-India NRM planning workbench** for [GeoLibre](https://geolibre.app), connecting directly to [CoRE Stack](https://core-stack.org) open STAC catalogs (`catalog.stac.core-stack.org`, S3 mirror, and `api.stac.core-stack.org`).

![3D Extruded Watershed Indicator Choropleth Orbital Showcase](docs/tutorial/media/anim_08_3d_choropleth_orbit.gif)

## Key Capabilities

- **Instant Offline Index of 643 Published Indian Blocks (25 States) + 23 Pan-India STAC Collections** — browse by State → District → Block, auto-sync to your map viewport, or search with **9-script Indic-phonetic fuzzy matching** (Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam + English) alongside Plus Codes (`OLC`), India Post `DIGIPIN`, and `CS-*` handles.
- **6 Guided NRM Methodology Bundles + STACD Pipeline Lineage DAG** — 1-click cartographically z-ordered loading (rasters strictly beneath vectors, official CoRE Stack QGIS `.qml` auto-applied via `app.importLayerStyle`) for:
  1. *Know Your Landscape (KYL) Watershed Diagnostic*
  2. *Water Structure & Recharge Planning (CLART)*
  3. *Agricultural Drought & Cropping Vulnerability*
  4. *Tree Health, Forest Fringe & Restoration*
  5. *Soil Health & Agro-Ecology Assessment*
  6. *Socio-Environmental & SHRUG v2.2 Overlay*
- **Click-to-Inspect Socio-Ecological Meaning & 2017–2024 LULC Trajectories** — decodes every CoRE Stack raster class (LULC, CLART, Terrain, Slope, Soil OC/N/P/K, Restoration, plus dynamic STAC `classification:classes`), multi-year vector time series (JSON fortnightly water balance, drought frequency/causality, cropping intensity, surface waterbodies, aquifers/SOGE, Mission Antyodaya, NREGA), and parallel WMS `GetFeatureInfo` multi-year LULC trajectories.
- **60 FPS GPU Water-Flow & Hydrological Time-Series Studio** — real-time flowing water particles across DEM-oriented streams, rivers, and canals; **DEM D8 Raindrop Flow Tracer** with an interactive **hover-synced Elevation Profile** gliding a live marker along the map; **Micro-Watershed Inflow/Outflow Cascade** (entry gates, pour points, headwater detection); **Regional DEM Runoff & Ponding Sinks**; **14-Day Fortnightly Water Balance** (2D & 3D extruded) and **Seasonal Waterbodies (Kharif → Rabi → Zaid)** animations bound to GeoLibre's native Time Slider; plus **1-click Multi-Year Swipe Comparison** and **3D Ridge-to-Valley Terrain Perspective**.
- **Watershed Analytics, Suitability, Overture Context & Gram Sabha DPR Export** — multi-layer Stress & Opportunity Diagnostic (`Critical / High / Moderate / Stable`), Interactive Vector Indicator Explorer with 12-bin histograms and 2D/3D quantile choropleths, AOI/GeoEditor-sketch CLART & LULC hectare breakdowns, 4 built-in + custom 2-raster NRM Site Suitability Mapper, GeoLibre-native **Overture Maps rural buildings & roads overlay**, batch `OLC + DIGIPIN + CS-*` vector enricher, and standalone printable **A4 HTML / CSV Watershed DPR reports**.
- **8 GeoLibre AI Assistant Tools & Shareable Deep Links** — full conversational integration via `?plugin=geolibre-corestack&cs_block=...&cs_bundle=...&cs_code=...&cs_query=...`.

## Quick Install (Use Immediately — No Registry Wait Required!)

1. Download [`geolibre-corestack-0.5.0.zip`](https://github.com/amitportal/geolibre-plugin-corestack/releases/download/v0.5.0/geolibre-corestack-0.5.0.zip) (~432 KB, including 4 catalog screenshots) from the `v0.5.0` GitHub Release (or build locally via `npm run package:geolibre`).
2. Open **[web.geolibre.app](https://web.geolibre.app)** (or **GeoLibre Desktop**).
3. Go to **Settings → Manage Plugins → Settings → Install from file → Choose .zip…** and select `geolibre-corestack-0.5.0.zip` (persisted in IndexedDB on Web, or app-data plugins on Desktop).
4. Close Manage Plugins and click **Plugins → CoRE Stack Explorer** (1 click!).

> **Complete Practitioner Tutorial & Live 3D Showcase:** See [`docs/tutorial/TUTORIAL.md`](docs/tutorial/TUTORIAL.md), [`docs/tutorial/TUTORIAL.html`](docs/tutorial/TUTORIAL.html) (with **15 live HD screenshots & 8 embedded MP4/GIF animations** — including 3D Fortnightly Runoff, 3D Groundwater `DeltaG` Recharge vs Overdraft, and a 3D Indicator Choropleth Orbital Flyaround on Masalia Block, Dumka, Jharkhand), [`docs/tutorial/YOUTUBE_SCRIPT_AND_STORYBOARD.md`](docs/tutorial/YOUTUBE_SCRIPT_AND_STORYBOARD.md), and real exported Masalia planning deliverables in [`docs/samples/`](docs/samples/).

## Development & Packaging

```bash
npm install
npm run codegen:brand      # Regenerate src/brand.ts from assets/brand/corestack_logo_badge.svg
npm run codegen:stac       # Regenerate compact offline STAC index
npm run typecheck          # Strict TypeScript check
npm run package:geolibre   # Build dist/index.js, dist/style.css, and geolibre-plugin/geolibre-corestack-0.5.0.zip
npm test                   # Run unit, hydrology, analytics, and marketplace security-audit suites
```

## Attribution & Governance

CoRE Stack open secondary datasets are licensed under **CC-BY-4.0 / CC-BY-SA-4.0** ([core-stack.org](https://core-stack.org)). Primary community data remain owned and governed by respective Gram Sabhas.
