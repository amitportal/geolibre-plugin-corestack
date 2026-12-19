# CoRE Stack Explorer for GeoLibre (`v0.5.0`) — Complete Practitioner Tutorial & Interactive WebGL/3D Showcase

<p align="center">
  <img src="../../assets/brand/corestack_logo_badge.svg" alt="CoRE Stack Logo" width="96" />
</p>

**CoRE Stack Explorer (`v0.5.0`)** brings India's open socio-ecological, hydrological, and watershed planning datasets from [CoRE Stack](https://core-stack.org/) straight into **GeoLibre (Web & Desktop)** — running directly in the browser with **zero API keys**, **zero backend servers**, and **zero Python/GDAL installation**. Alongside full parity with CoRE Stack's QGIS workflow (643 Indian blocks across 25 states, 6 Guided NRM Methodology Bundles, 9-script Indic fuzzy search, Click-to-Inspect meaning & 2017–2024 LULC trajectories, MWS stress scoring, NRM site suitability, and printable A4 Gram Sabha DPR reports), the GeoLibre plugin unlocks **WebGL/3D superpowers**: **60 FPS GPU flowing water droplets**, a **hover-synced Elevation Profile** in a draggable Floating Studio, **3D-extruded Fortnightly Water Balance** over tilted 3D terrain, **1-click 10 m LULC Split-Swipe comparison**, **Overture Maps rural buildings & roads overlay**, shareable **deep-link URLs**, and **8 built-in GeoLibre AI Assistant tools**.

All **15 live HD screenshots (`1600×900`)**, **8 animated GIF / H.264 MP4 clips** (including **3 dramatic 3D extruded animated showcases**), and **4 exported planning sample deliverables** below were captured live inside **GeoLibre Web** running the exact packaged [`geolibre-corestack-0.5.0.zip`](https://github.com/amitportal/geolibre-plugin-corestack/releases/download/v0.5.0/geolibre-corestack-0.5.0.zip) wearing the official CoRE Stack emblem on real open datasets for **Masalia Block, Dumka District, Jharkhand**.

---

## Quick Links

- **Packaged Plugin ZIP (Use Immediately — No Registry Wait Required!):** [`geolibre-corestack-0.5.0.zip`](https://github.com/amitportal/geolibre-plugin-corestack/releases/download/v0.5.0/geolibre-corestack-0.5.0.zip) (~432 KB)
- **Interactive HTML Version of This Tutorial (with Embedded Autoplay Videos):** [`TUTORIAL.html`](TUTORIAL.html)
- **YouTube Narration Script & Scene-by-Scene Storyboard:** [`YOUTUBE_SCRIPT_AND_STORYBOARD.md`](YOUTUBE_SCRIPT_AND_STORYBOARD.md)
- **Real Exported Masalia Planning Samples:** [A4 HTML DPR Report](../samples/masalia_watershed_dpr_report.html) · [67-MWS Stress CSV](../samples/masalia_mws_stress_and_opportunity_scores.csv) · [5-Model NRM Suitability CSV](../samples/masalia_nrm_suitability_summary.csv) · [CLART & LULC AOI Breakdown CSV](../samples/masalia_aoi_landscape_breakdown.csv)
- **Source Repository:** [amitportal/geolibre-plugin-corestack](https://github.com/amitportal/geolibre-plugin-corestack) · **Datasets:** CC-BY-4.0 / CC-BY-SA-4.0 ([core-stack.org](https://core-stack.org/))

---

## 1. Using CoRE Stack Explorer Today (No Waiting for the GeoLibre Registry!)

> **You do NOT have to wait for the GeoLibre Plugins Registry PR to use `v0.5.0`!** GeoLibre natively lets you load any packaged `.zip` archive, Manifest URL, or local plugin directory right inside both **GeoLibre Web (`https://web.geolibre.app`)** and **GeoLibre Desktop**.

### Option A — Instant 1-Click ZIP Upload (Works on BOTH `web.geolibre.app` & Desktop — Recommended Now)
1. Open [web.geolibre.app](https://web.geolibre.app) (or **GeoLibre Desktop**).
2. Click **Settings → Manage Plugins** (or press `Ctrl/Cmd + K` and run **Manage Plugins**).
3. Switch to the **Settings** tab in the left sidebar of the dialog.
4. Under **INSTALL FROM FILE**, click **Choose .zip…** and select `geolibre-corestack-0.5.0.zip`.
   - On **GeoLibre Web**, GeoLibre unpacks the archive client-side, registers it immediately, and saves it in your browser's IndexedDB so it automatically reloads on every future visit.
   - On **GeoLibre Desktop**, GeoLibre copies it into its app-data plugins directory permanently.
   - *(Tip: if you previously installed `v0.1.1` from the registry, click **Uninstall** on `v0.1.1` first so there is no plugin ID collision on `geolibre-corestack`.)*
5. Close Manage Plugins, then click **Plugins → CoRE Stack Explorer** in the top bar (1 click!). The branded **CoRE Stack Explorer** workbench opens on the right and a **CoRE Stack** quick-action menu appears in the top toolbar.

![Step 1 — Installing geolibre-corestack-0.5.0.zip directly in GeoLibre Manage Plugins → Settings](media/01_install_from_zip_dialog.png)

### Option B — Live Manifest URL (Web & Desktop, Including `http://localhost` for Development)
1. Serve `geolibre-plugin/` over HTTPS (e.g., GitHub Pages / Raw) or locally via `http://localhost:8787` (with `Access-Control-Allow-Origin: *`).
2. In **Settings → Manage Plugins → Settings → MANIFEST URLS**, paste `http://localhost:8787/plugin.json` (or your HTTPS `plugin.json` URL) and click **+ Add**.

### Option C — Local Directory Drop-In (GeoLibre Desktop Only)
1. In **Settings → Manage Plugins → Settings → LOCAL DIRECTORIES**, add `/path/to/geolibre-plugin-corestack/geolibre-plugin`. Every `npm run build` refreshes your local copy cleanly without re-zipping.

### Option D — Official GeoLibre Plugins Registry (1-Click Marketplace Update)
Once `v0.5.0` is published as a GitHub Release and updated in `opengeos/geolibre-plugins`, every user can install or upgrade **CoRE Stack Explorer** directly from **Settings → Manage Plugins → All / Upgradeable**.

---

## 2. Discovering 643 Indian Blocks, 6 Guided NRM Bundles & STACD Pipeline Lineage

Open the **Explore** tab in the right-docked **CoRE Stack Explorer** workbench:

- **Offline 643-Block Index + 9-Script Indic Fuzzy Search:** Search immediately across 643 published Indian blocks (25 states), 23 Pan-India STAC collections, and 78 thematic layer types — supporting English plus **9 Indian Brahmic scripts** (Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam — e.g., `मसलिया`, `पिंडवाड़ा`, `అనంతపురం`, `दुमका`), Plus Codes (`OLC`), India Post `DIGIPIN`s, `CS-*` entity handles, and coordinates. Or pick **State → District → Block** or click **⟳ Sync View** to snap to the block under your current map viewport.
- **6 Guided NRM Methodology Bundles + Pre-Flight Manifest:** Pick any guided bundle (*Know Your Landscape (KYL)*, *CLART Water Structure & Recharge Planning*, *Agricultural Drought & Cropping Vulnerability*, *Tree Health & Landscape Restoration*, *Soil Health & Agro-Ecology*, or *Socio-Environmental & SHRUG v2.2 Overlay*) to preview exact **`✓ On Map`**, **`● Cached`**, and **`↓ Fetch`** counts before loading.
- **STACD Pipeline Lineage DAG & Zero-Duplicate Activity Ledger:** Inspect upstream/downstream scientific pipeline lineage and click any dataset chip (`+ CLART`, `+ Slope Percentage`, `+ Drainage Lines`, `+ MWS Connectivity`) to add it straight to your map.

![Step 2 — CoRE Stack Explorer Overview: Masalia Block, 6 Guided NRM Bundles & Pre-Flight Manifest](media/02_explorer_overview_and_bundles.png)

Every loaded raster (via direct CORS-enabled GeoServer `:8443` MapLibre tiles) and vector (with official CoRE Stack `.qml` auto-applied via GeoLibre's `importLayerStyle` and cartographic fallbacks) is organized automatically inside a per-block **GeoLibre Layer Group** — with rasters strictly stacked beneath vector polygons, surface waterbodies, and drainage lines:

![Step 3 — Auto-Styled 30m CLART Recharge Raster Beneath Masalia Drainage Lines & 1,311 Surface Waterbodies](media/03_styled_watershed_layers.png)

---

## 3. Click-to-Inspect Site Meaning & 2017–2024 Multi-Year LULC Trajectories

Switch to the **Inspect** tab and click **Enable Map Click Inspect** (or **Inspect Center**):

- **Universal Spatial Identity:** Instantly computes **WGS84 + UTM Zone EPSG**, **Open Location Code (Plus Code)** (`7MP9447R+FG`), **India Post DIGIPIN** (`252-KJCT-35C`), and **CoRE Stack Entity Handle** (`CS-PT@7MP9447R+FG` / `CS-MWS:...`) with 1-click **Copy** and **Copy Deep Link** buttons.
- **Live WMS Pixel Meaning + 2017–2024 LULC Pixel Trajectory Strip:** Queries every loaded CoRE Stack raster in parallel via live WMS `GetFeatureInfo`, decodes CLART recharge recommendations (`Class 2: Moderate Recharge — suited for earthen check dams, nala bunds & field bunding`), and builds an **8-year 10 m IndiaSAT LULC trajectory color strip** (`2017–2024`) showing cropping shifts right at that single pixel.
- **Decoded Vector Verdicts, Inline SVG Charts & Overture Maps Context:** Decodes serialized JSON water-balance fields, drought frequency, cropping intensity, aquifers/SOGE, Mission Antyodaya, and unseen future STAC time-series into inline SVG charts, with quick-action buttons to trace **MWS In/Out**, **Drop Raindrop Here**, or overlay **Overture Maps rural buildings & roads**.

![Step 4 — Live Site Inspector: OLC/DIGIPIN/CS Handle, CLART Meaning & 8-Year 2017-2024 LULC Trajectory Strip](media/04_click_inspect_meaning_and_lulc_trajectory.png)

---

## 4. 60 FPS GPU Water Flow, Hover-Synced Raindrop Profiles & MWS Inflow/Outflow

Switch to the **Flow & Time** tab to explore Masalia's live surface hydrology:

### 4.1 Live 60 FPS GPU Flowing Water Currents (Streams, Rivers & Mayurakshi Canal)
Click **Load & Animate Streams/Rivers/Canals** to fetch Masalia's drainage network (`4,572` segments), rivers (`54` segments), and the violet **Mayurakshi Left Bank Canal**, automatically orient channels downhill against the block's 30 m DEM, and stream **60 FPS GPU water droplets** directly on the WebGL canvas (mirrored into GeoLibre's Layer Panel with live opacity & visibility sliders and `0.5×–4×` speed controls):

![Step 5 — Live 60 FPS GPU Flowing Water Currents Along DEM-Oriented Streams, Rivers & Mayurakshi Canal](media/05_live_60fps_water_flow_streams_rivers_canals.png)

![Animation 1 — Live 60 FPS Flowing Water Particles Along Masalia Streams, Rivers & Canal](media/anim_01_live_60fps_water_flow.gif)

*(HD `1600×900` MP4: [`media/anim_01_live_60fps_water_flow.mp4`](media/anim_01_live_60fps_water_flow.mp4))*

### 4.2 DEM D8 Raindrop Tracer & Hover-Synced Elevation Profile (Floating Studio!)
Click **Drop Raindrop on Map** and click any hillslope point to trace water downhill over Masalia's 30 m DEM (`WCS ArcGrid`) into the mapped Strahler stream network (`33.4 km`, `-44 m` elevation drop, `187 m → 95 m` — or `24.9 km`, `-222 m` from Masalia's western ridge at `24.215°N, 87.225°E`). The draggable **CoRE Stack Flow & Charts Floating Studio** opens automatically — **hover anywhere along the SVG elevation profile to glide a live glowing marker along the exact flow path on the map** (amber = overland hillslope runoff, blue = stream channel):

![Step 6 — DEM D8 Raindrop Trace Over 30m CLART With Hover-Synced Elevation Profile in Floating Studio](media/06_raindrop_trace_and_floating_studio_profile.png)

![Animation 2 — Sweeping the Interactive Elevation Profile Crosshair Synced Live With the Map](media/anim_02_raindrop_hover_profile_sync.gif)

*(HD `1600×900` MP4: [`media/anim_02_raindrop_hover_profile_sync.mp4`](media/anim_02_raindrop_hover_profile_sync.mp4))*

### 4.3 Click Any Micro-Watershed — Exact Inflow Entry Gates & Outflow Pour Points (`MWS In/Out`)
Enter any MWS UID (e.g., `12_309695`) or click **Click MWS Polygon on Map** to trace the complete ridge-to-valley hydrological cascade: **sky-blue upstream feeding catchments** (`6` upstream MWS covering `8,602.6 ha`), **cyan inflow entry gates** (`64`), internal streams (`70.95 km`) & rivers (`25.44 km`), **red outflow pour points** (`61`), and **violet downstream receiving catchments** (`5` MWS):

![Step 7 — MWS 12_309695 Inflow/Outflow Cascade: Upstream Catchments, Entry Gates & Downstream Pour Points](media/07_mws_inflow_outflow_cascade_gates.png)

---

## 5. GeoLibre-Exclusive 3D Extruded Animated Maps, Seasonal Ponds & Split-Swipe LULC

### 5.1 3D Extruded Fortnightly Surface Runoff Monsoon Skyline (`RunOff`)
Choose any of the **5 water-balance components** (`RunOff`, `Precipitation`, `ET`, `DeltaG`, or cumulative storage `G`), tick **3D**, and click **▶ 14-Day Water Balance** to watch all 65 micro-watersheds erupt from flat dry plains (`35 m`) into towering **4.8 km 3D monsoon skyscrapers** across 52 fortnightly cycles (`2024–2026`). Click any bar on the Floating Studio hydrograph to jump directly to a monsoon storm, toggle **3D Bars: ON/OFF**, or click **Bind GeoLibre Time Slider** to drive playback from GeoLibre's native Time Slider dock:

![Step 8 — 3D Extruded Peak-Monsoon Surface Runoff (2024-08-31, Rain 161.4 mm, RunOff 51.37 mm) at 58° Terrain Pitch](media/08_fortnightly_water_balance_3d_extrusion.png)

#### 2D Fortnightly Surface Runoff Pulse (`RunOff`)
![Animation 3 — 14-Day Fortnightly Water Balance Surface Runoff Pulse Across Masalia](media/anim_03_fortnightly_water_balance_runoff.gif)

*(HD `1600×900` MP4: [`media/anim_03_fortnightly_water_balance_runoff.mp4`](media/anim_03_fortnightly_water_balance_runoff.mp4))*

#### 3D-Extruded Monsoon Runoff Towers (`Pitch 58°, Bearing -20°`)
![Animation 4 — GeoLibre-Exclusive 3D Extruded Fortnightly Surface Runoff Monsoon Skyline](media/anim_04_fortnightly_3d_extrusion_cycle.gif)

*(HD `1600×900` MP4: [`media/anim_04_fortnightly_3d_extrusion_cycle.mp4`](media/anim_04_fortnightly_3d_extrusion_cycle.mp4))*

### 5.2 3D Extruded Fortnightly Groundwater `DeltaG`: Pumping Overdraft Spires vs Monsoon Recharge Towers
Select **`Fortnightly DeltaG`** with **3D** enabled to visualize diverging aquifer storage magnitude (`|DeltaG|`): heavy groundwater extraction spikes into **vivid crimson 3D overdraft walls (`-41.59 mm`)**, winter Rabi irrigation highlights active eastern pumping corridors in **glowing orange**, and peak monsoon storms flip the watershed into **towering cobalt 3D aquifer recharge skyscrapers (`+92.14 mm`)**:

![Step 14 — 3D Extruded Fortnightly Groundwater DeltaG Overdraft Plateau (-41.59 mm) at 58° Pitch](media/14_3d_groundwater_deltag_recharge_vs_draft.png)

![Animation 7 — 3D Extruded Fortnightly Groundwater DeltaG: Crimson Overdraft -> Winter Rabi Pumping -> Cobalt Recharge](media/anim_07_3d_groundwater_deltag_cycle.gif)

*(HD `1600×900` MP4: [`media/anim_07_3d_groundwater_deltag_cycle.mp4`](media/anim_07_3d_groundwater_deltag_cycle.mp4))*

### 5.3 3D Extruded Vector Indicator Choropleth & Smooth Orbital Camera Flyaround
In **Analyze & DPR → Vector Indicator Explorer & 3D Choropleth**, pick any numeric watershed attribute (here **Rainfed Single-Kharif Cropping Share `single_kharif_pct`** across Masalia's 67 MWS, `2.1%–31.5%`), choose a ramp (`ylorrd`), check **3D Extrude**, and click **Apply Style**. Then hold `Ctrl + Drag` (or right-drag) to orbit around the 3D watershed skyline from every angle:

![Step 15 — 3D Extruded Vector Indicator Choropleth (Rainfed Single-Kharif %, ylorrd) With Live Histogram & Top-5 MWS](media/15_3d_indicator_choropleth_orbit.png)

![Animation 8 — 3D Extruded Masalia Watershed Indicator Skyline Orbital Flyaround](media/anim_08_3d_choropleth_orbit.gif)

*(HD `1600×900` MP4: [`media/anim_08_3d_choropleth_orbit.mp4`](media/anim_08_3d_choropleth_orbit.mp4))*

### 5.4 Seasonal Surface Waterbodies Cycle (`1,311` Village Ponds: `Kharif → Rabi → Zaid`)
Click **▶ Seasonal Ponds (K/R/Z)** to watch Masalia's **`1,311` surface waterbodies and Massanjor reservoir** fill deep navy in Kharif monsoon (`688` brimming, `900` wet), recede in winter Rabi, and dry to amber beds in summer Zaid — complete with live **Brimming / Wet / Dry** KPI counters and a clickable stacked bar chart:

![Step 9 — Unobstructed 1,311 Masalia Surface Waterbodies in Kharif Monsoon With Live Brimming/Wet/Dry Chart](media/09_waterbodies_kharif_rabi_zaid_cycle.png)

![Animation 5 — Seasonal Surface Waterbodies Fill & Dry Cycle (Kharif → Rabi → Zaid)](media/anim_05_waterbodies_kharif_rabi_zaid_cycle.gif)

*(HD `1600×900` MP4: [`media/anim_05_waterbodies_kharif_rabi_zaid_cycle.mp4`](media/anim_05_waterbodies_kharif_rabi_zaid_cycle.mp4))*

### 5.5 1-Click Multi-Year Split-Swipe Comparison (`10 m IndiaSAT LULC: 2017 vs 2024`)
In the **Explore** tab, click the **`⇄`** button next to any multi-year STAC layer (like `Land Use Land Cover · 8 yrs`) to automatically load the earliest (`2017`) and latest (`2024`) years and activate GeoLibre's built-in **Layer Swipe** divider — revealing seven years of cropping intensification across Masalia in one swipe:

![Step 10 — GeoLibre 1-Click Split-Swipe Comparing 10m IndiaSAT LULC 2017 (Left) vs 2024 (Right)](media/10_multiyear_lulc_swipe_compare.png)

![Animation 6 — Dragging GeoLibre's Split-Swipe Divider Across 10m LULC 2017 vs 2024](media/anim_06_lulc_swipe_compare.gif)

*(HD `1600×900` MP4: [`media/anim_06_lulc_swipe_compare.mp4`](media/anim_06_lulc_swipe_compare.mp4))*

---

## 6. Watershed Stress Diagnostic, 3D Choropleths, 5-Model NRM Suitability & Gram Sabha DPR Export

Switch to the **Analyze & DPR** tab to convert spatial data directly into Gram Sabha planning decisions:

### 6.1 Multi-Layer Watershed Stress & Opportunity Diagnostic + Interactive Indicator Explorer
Click **Run Multi-Layer Stress Diagnostic** to score all **67 Masalia micro-watersheds** across groundwater well depth, fortnightly water balance, drought frequency, cropping intensity, SOGE aquifer status, and seasonal waterbody rejuvenation potential (**`45 High` · `20 Moderate` · `2 Stable`**, flagging `64` drought-stressed MWS and `43` MWS with pond rejuvenation candidates). Immediately below, **Vector Indicator Explorer & 3D Choropleth** computes live 12-bin histograms, quantile markers, Top-5/Bottom-5 clickable leaderboards, and 1-click **2D or 3D-extruded** quantile choropleths on *any* loaded vector layer:

![Step 11 — 67-MWS Watershed Stress Diagnostic & Interactive Vector Indicator Explorer Histogram](media/11_watershed_stress_diagnostic_and_indicator_explorer.png)

### 6.2 AOI / GeoEditor-Sketch Landscape Breakdown & 5-Model NRM Site Suitability Mapper
- **AOI CLART & LULC Breakdown:** Evaluates your GeoEditor drawn polygon, selected MWS polygon, or active block via lightweight WCS `ArcGrid` into crisp horizontal hectare bars (e.g., `CLART Surface Water Harvesting: 25,398.3 ha (37%)`, `Moderate Recharge: 20,207.1 ha (29.5%)`, `Good Recharge: 12,999.5 ha (18.9%)`).
- **4 Built-In + Custom 2-Raster NRM Site Suitability Models** across Masalia (`65,817.6 ha` evaluated):
  - **Check Dams / Nala Bunds:** `31,921.4 ha` (`48.5%`, `457` candidate zones)
  - **Percolation Tanks & Recharge Shafts:** `12,227.5 ha` (`18.6%`, `209` candidate zones)
  - **Farm Ponds (Protective Rabi Irrigation):** `2,407.6 ha` (`3.7%`, `83` candidate zones)
  - **Staggered Contour Trenches & ANR:** `5,708.0 ha` (`8.7%`, `120` candidate zones)
  - **Custom Rule (`CLART [1,2] AND Slope [0–4%]`):** `31,218.0 ha` (`47.4%`, `449` candidate zones)

![Step 12 — Check Dams Suitability Overlay & CLART/LULC Hectare Breakdown in Workbench + Floating Studio](media/12_nrm_suitability_and_aoi_breakdown.png)

### 6.3 Standalone Printable A4 HTML Gram Sabha DPR Report & CSV Deliverables
Click **Export A4 HTML DPR Report** or **Export Stress CSV** to download self-contained Gram Sabha planning documents (print straight to A4 PDF from any browser):

![Step 13 — Real Exported Standalone A4 Gram Sabha Watershed DPR HTML Report for Masalia Block](media/13_gram_sabha_dpr_html_report.png)

Download & inspect all four real Masalia sample files generated directly by CoRE Stack Explorer `v0.5.0`:
- [`../samples/masalia_watershed_dpr_report.html`](../samples/masalia_watershed_dpr_report.html) — Standalone A4 Printable DPR Report
- [`../samples/masalia_mws_stress_and_opportunity_scores.csv`](../samples/masalia_mws_stress_and_opportunity_scores.csv) — All 67 Masalia Micro-Watershed Stress & Opportunity Scores
- [`../samples/masalia_nrm_suitability_summary.csv`](../samples/masalia_nrm_suitability_summary.csv) — 5-Model NRM Site Suitability Hectare Summary
- [`../samples/masalia_aoi_landscape_breakdown.csv`](../samples/masalia_aoi_landscape_breakdown.csv) — CLART & 10 m LULC Landscape Breakdown

---

## 7. Shareable Deep Links & 8 Built-In GeoLibre AI Assistant Tools

### Shareable Deep Links
Share any block, guided methodology bundle, or exact universal spatial code with colleagues via URL parameters:
```text
https://web.geolibre.app/?plugin=geolibre-corestack&cs_block=jharkhand/dumka/masalia&cs_bundle=clart_water_structures
https://web.geolibre.app/?plugin=geolibre-corestack&cs_code=CS-MWS:12_347489@7MP96668+22
https://web.geolibre.app/?plugin=geolibre-corestack&cs_query=Pindwara
```

### 8 Conversational AI Assistant Tools
When GeoLibre's GeoAgent AI assistant is active, it automatically gains 8 CoRE Stack tools:
1. `corestack_resolve_location_code` — Decode OLC, DIGIPIN, `CS-*` handles & coordinates into enclosing STAC blocks.
2. `corestack_search_india` — 9-script Indic fuzzy search across 643 blocks, 78 layers, loaded layers & optional gazetteer.
3. `corestack_list_block_layers` — Select any block and list published STAC raster/vector series & available years.
4. `corestack_load_stac_layers` — Load any of the 6 Guided Methodology Bundles or specific STAC layer keys.
5. `corestack_inspect_point` — Inspect any site for OLC/DIGIPIN/CS handles, WMS pixels, 2017–2024 LULC trajectory & vector verdicts.
6. `corestack_trace_water_flow` — Run DEM D8 Raindrop, MWS Inflow/Outflow cascade, 60 FPS streams, or Regional DEM runoff.
7. `corestack_watershed_diagnostic` — Execute multi-layer MWS stress scoring & optional AOI CLART/LULC breakdown.
8. `corestack_enrich_layer_codes` — Batch-enrich any GeoJSON layer with `olc`, `digipin`, and `cs_handle` attributes.

---

## 8. Attribution & Community Governance

- **Plugin Software:** GNU Affero General Public License v3.0 or later (**AGPL-3.0-or-later**) — Author: **Amit Kumar** (`k.a.m.i.t@protonmail.com`) — [`geolibre-plugin-corestack`](https://github.com/amitportal/geolibre-plugin-corestack) ([LICENSE](../../LICENSE)).
- **CoRE Stack Open Data:** Secondary datasets are licensed under **CC-BY-4.0 / CC-BY-SA-4.0** via [core-stack.org](https://core-stack.org/).
- **Primary Community Data:** Primary village-level datasets remain owned and governed by respective Gram Sabhas; always uphold free, prior, and informed community consent.
