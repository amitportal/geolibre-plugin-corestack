# CoRE Stack Explorer for GeoLibre (`geolibre-corestack`)

<p align="center">
  <img src="assets/brand/corestack_logo.svg" alt="CoRE Stack Logo" width="110" />
</p>

<p align="center">
  <a href="https://plugins.geolibre.app/catalog/geolibre-corestack/"><strong>GeoLibre Plugins Catalog</strong></a> ·
  <a href="https://github.com/opengeos/geolibre-plugins/pull/164"><strong>v0.5.0 Upgrade PR #164</strong></a> ·
  <a href="https://github.com/amitportal/geolibre-plugin-corestack/releases/download/v0.5.0/geolibre-corestack-0.5.0.zip"><strong>Download v0.5.0 ZIP</strong></a> ·
  <a href="https://web.geolibre.app"><strong>Open GeoLibre Web</strong></a> ·
  <a href="docs/tutorial/TUTORIAL.md"><strong>Illustrated Tutorial</strong></a> ·
  <a href="docs/samples/masalia_watershed_dpr_report.html"><strong>Sample DPR Report</strong></a> ·
  <a href="docs/tutorial/YOUTUBE_SCRIPT_AND_STORYBOARD.md"><strong>YouTube Storyboard</strong></a>
</p>

**CoRE Stack Explorer (`v0.5.0`)** is a zero-API-key, 100% STAC-direct socio-ecological watershed explorer, hydrological simulator, and pan-India Natural Resource Management (NRM) planning workbench for **[GeoLibre](https://geolibre.app) (Web & Desktop)** — bringing **[CoRE Stack](https://core-stack.org/)** open datasets straight into any web browser with **zero GIS installation**, **zero Python/GDAL setup**, and **zero backend servers**.

Built alongside the official [CoRE Stack QGIS Plugin](https://github.com/amitportal/qgis-plugin-corestack), it ships an offline index of **643 published Indian blocks across 25 states + 23 Pan-India STAC collections**, **9-script Indic phonetic fuzzy search**, **6 Guided NRM Methodology Bundles**, **Click-to-Inspect site meaning & 2017–2024 LULC trajectories**, **5-model NRM suitability**, and **A4 Gram Sabha DPR reports** — supercharged with GeoLibre's **WebGL/3D engine** (**3D extruded animated water-balance & indicator skylines**, **60 FPS GPU flowing water currents**, **hover-synced elevation profiles**, **1-click LULC Split-Swipe**, **Overture Maps rural buildings & roads**, **shareable deep links**, and **8 GeoLibre AI Assistant tools**).

---

## Watch an Indian Tehsil Come Alive in 3D Inside Your Browser

Every screenshot and animation below was captured live inside **GeoLibre Web** running the packaged [`geolibre-corestack-0.5.0.zip`](https://github.com/amitportal/geolibre-plugin-corestack/releases/download/v0.5.0/geolibre-corestack-0.5.0.zip) on real open CoRE Stack STAC data for **Masalia Block, Dumka District, Jharkhand** (`67` micro-watersheds, `1,311` village ponds, `4,572` drainage segments, `8–9` years of LULC & water-balance time series).

---

### Act 1 — GeoLibre-Exclusive 3D Extruded Animated Maps (`Pitch: 58°`)

#### 1. 3D Extruded Watershed Indicator Skyline & Orbital Flyaround (`single_kharif_pct`, 5-Class `ylorrd`)
Extrude *any* numeric micro-watershed attribute in **Analyze & DPR → Vector Indicator Explorer & 3D Choropleth** and orbit smoothly around the entire block. Here Masalia's 67 micro-watersheds rise by **Rainfed Single-Kharif Cropping Share (`2.1% → 31.5%`)** — spotlighting high rainfed-vulnerability basins in deep maroon skyscrapers alongside live 12-bin histograms and Top-5/Bottom-5 leaderboards:

![3D Extruded Masalia Watershed Indicator Skyline Orbital Flyaround](docs/tutorial/media/anim_08_3d_choropleth_orbit.gif)

*(HD `1600×900` MP4: [`anim_08_3d_choropleth_orbit.mp4`](docs/tutorial/media/anim_08_3d_choropleth_orbit.mp4) · High-res plate: [`15_3d_indicator_choropleth_orbit.png`](docs/tutorial/media/15_3d_indicator_choropleth_orbit.png))*

#### 2. 3D Fortnightly Groundwater `DeltaG`: Crimson Pumping Overdraft Spires vs Cobalt Monsoon Recharge Towers
Select **`Fortnightly DeltaG`** with **3D** enabled to visualize diverging aquifer storage magnitude (`|DeltaG|`): heavy groundwater extraction spikes into **vivid crimson 3D overdraft walls (`-41.59 mm`)**, winter Rabi irrigation isolates active eastern pumping corridors in **glowing amber-orange**, and peak monsoon storms flip the tehsil into **towering cobalt 3D aquifer recharge skyscrapers (`+92.14 mm`)**:

![3D Extruded Fortnightly Groundwater DeltaG: Crimson Overdraft to Winter Rabi Pumping to Cobalt Recharge](docs/tutorial/media/anim_07_3d_groundwater_deltag_cycle.gif)

*(HD `1600×900` MP4: [`anim_07_3d_groundwater_deltag_cycle.mp4`](docs/tutorial/media/anim_07_3d_groundwater_deltag_cycle.mp4) · High-res plate: [`14_3d_groundwater_deltag_recharge_vs_draft.png`](docs/tutorial/media/14_3d_groundwater_deltag_recharge_vs_draft.png))*

#### 3. 3D Fortnightly Surface Runoff Monsoon Skyline (`RunOff`, up to `4.8 km` Towers) & 2D Pulse
Watch all 65 micro-watersheds erupt from flat dry plains (`35 m`) into towering deep-cobalt **3D monsoon runoff skyscrapers** (`2024-08-31 · Rain 161.4 mm · RunOff 51.37 mm`) synced to the clickable Floating Studio hydrograph and GeoLibre's native Time Slider:

![3D Extruded Fortnightly Surface Runoff Monsoon Skyline](docs/tutorial/media/anim_04_fortnightly_3d_extrusion_cycle.gif)

*(HD `1600×900` MP4: [`anim_04_fortnightly_3d_extrusion_cycle.mp4`](docs/tutorial/media/anim_04_fortnightly_3d_extrusion_cycle.mp4) · High-res plate: [`08_fortnightly_water_balance_3d_extrusion.png`](docs/tutorial/media/08_fortnightly_water_balance_3d_extrusion.png) · Clean 2D Runoff Pulse: [`anim_03_fortnightly_water_balance_runoff.gif`](docs/tutorial/media/anim_03_fortnightly_water_balance_runoff.gif))*

---

### Act 2 — 60 FPS GPU Water Currents, Hover-Synced DEM Raindrop & MWS Gates

#### 4. Live 60 FPS GPU Flowing Water Currents (Streams, Rivers & Mayurakshi Canal)
Automatically orients Masalia's **`4,572` drainage segments**, **`54` river reaches**, and the violet **Mayurakshi Left Bank Canal** downhill against the 30 m DEM and streams **60 FPS GPU water droplets** directly on the WebGL map with `0.5×–4×` speed controls and live layer opacity sliders:

![Live 60 FPS GPU Flowing Water Particles Along Masalia Streams, Rivers & Canal](docs/tutorial/media/anim_01_live_60fps_water_flow.gif)

*(HD `1600×900` MP4: [`anim_01_live_60fps_water_flow.mp4`](docs/tutorial/media/anim_01_live_60fps_water_flow.mp4) · High-res plate: [`05_live_60fps_water_flow_streams_rivers_canals.png`](docs/tutorial/media/05_live_60fps_water_flow_streams_rivers_canals.png))*

#### 5. DEM D8 Raindrop Flow Tracer & Hover-Synced Elevation Profile (Floating Studio)
Click any hillslope point to trace water downhill over Masalia's 30 m DEM (`WCS ArcGrid`) into the mapped Strahler stream network (`33.4 km`, `-44 m` elevation drop over 30 m CLART). **Hover anywhere along the SVG elevation profile** inside the draggable **CoRE Stack Flow & Charts Floating Studio** to glide a synchronized live marker along the exact flow path on the map:

![Hover-Synced DEM Raindrop Elevation Profile in Floating Studio](docs/tutorial/media/anim_02_raindrop_hover_profile_sync.gif)

*(HD `1600×900` MP4: [`anim_02_raindrop_hover_profile_sync.mp4`](docs/tutorial/media/anim_02_raindrop_hover_profile_sync.mp4) · High-res plate: [`06_raindrop_trace_and_floating_studio_profile.png`](docs/tutorial/media/06_raindrop_trace_and_floating_studio_profile.png))*

#### 6. Click Any Micro-Watershed (`12_309695`) — Exact Inflow Entry Gates & Outflow Pour Points
Instantly map any micro-watershed's full ridge-to-valley cascade: upstream feeding catchments (`6` MWS covering `8,602.6 ha`), **`64` cyan inflow entry gates**, internal channels (`70.95 km` streams + `25.44 km` rivers), **`61` red outflow pour points**, and `5` downstream receiving catchments:

![MWS 12_309695 Inflow and Outflow Cascade with Cyan Entry Gates and Red Pour Points](docs/tutorial/media/07_mws_inflow_outflow_cascade_gates.png)

---

### Act 3 — 1,311 Seasonal Village Ponds & 1-Click 10 m LULC Split-Swipe (`2017 vs 2024`)

#### 7. Seasonal Surface Waterbodies Cycle (`1,311` Village Ponds: `Kharif → Rabi → Zaid`)
Watch Masalia's `1,311` village tanks and Massanjor reservoir fill deep navy in Kharif monsoon (`688` brimming, `900` wet), recede through winter Rabi, and dry to amber beds in summer Zaid — complete with live Brimming/Wet/Dry KPIs and a clickable stacked chart:

![Seasonal Surface Waterbodies Fill & Dry Cycle (Kharif to Rabi to Zaid)](docs/tutorial/media/anim_05_waterbodies_kharif_rabi_zaid_cycle.gif)

*(HD `1600×900` MP4: [`anim_05_waterbodies_kharif_rabi_zaid_cycle.mp4`](docs/tutorial/media/anim_05_waterbodies_kharif_rabi_zaid_cycle.mp4) · High-res plate: [`09_waterbodies_kharif_rabi_zaid_cycle.png`](docs/tutorial/media/09_waterbodies_kharif_rabi_zaid_cycle.png))*

#### 8. 1-Click Multi-Year 10 m IndiaSAT LULC Split-Swipe (`2017 vs 2024`)
Click the **`⇄`** button beside any multi-year STAC layer to automatically load the earliest (`2017`) and latest (`2024`) years and launch GeoLibre's vertical **Layer Swipe** curtain — revealing seven years of cropping intensification across Masalia in one gesture:

![1-Click GeoLibre Split-Swipe Comparing 10m IndiaSAT LULC 2017 vs 2024](docs/tutorial/media/anim_06_lulc_swipe_compare.gif)

*(HD `1600×900` MP4: [`anim_06_lulc_swipe_compare.mp4`](docs/tutorial/media/anim_06_lulc_swipe_compare.mp4) · High-res plate: [`10_multiyear_lulc_swipe_compare.png`](docs/tutorial/media/10_multiyear_lulc_swipe_compare.png))*

---

### Act 4 — Auto-Styled CLART, Live Site Meaning, 5-Model Suitability & Gram Sabha A4 DPR

#### 9. Auto-Styled 30 m CLART Recharge Map & Click-to-Inspect 2017–2024 LULC Trajectory
Direct-CORS GeoServer tiles stack vivid 30 m CLART recharge classes strictly beneath Strahler drainage lines and `1,311` surface waterbodies, while clicking any pixel reveals universal spatial identity (**OLC Plus Code**, **India Post DIGIPIN**, **CS-* Handle**, **UTM EPSG**), CLART NRM recommendations, and an **8-year 10 m LULC pixel trajectory strip (`2017–2024`)**:

![Auto-Styled 30m CLART Raster Beneath Masalia Drainage Lines & 1,311 Waterbodies](docs/tutorial/media/03_styled_watershed_layers.png)

![Live Site Meaning Inspector with OLC, DIGIPIN, CLART Meaning & 2017-2024 LULC Trajectory](docs/tutorial/media/04_click_inspect_meaning_and_lulc_trajectory.png)

#### 10. 67-MWS Stress Diagnostic, 5-Model NRM Site Suitability & Printable A4 Gram Sabha DPR
Score all 67 micro-watersheds (`45 High` · `20 Moderate` · `2 Stable`), compute CLART/LULC hectare breakdowns, map **5 NRM site suitability models** across `65,817.6 ha` (*Check Dams*, *Percolation Tanks*, *Farm Ponds*, *Contour Trenches*, and custom 2-raster rules), and export a standalone printable A4 HTML Gram Sabha DPR report in one click:

![67-MWS Watershed Stress Diagnostic & Interactive Indicator Explorer](docs/tutorial/media/11_watershed_stress_diagnostic_and_indicator_explorer.png)

![Check Dams Suitability Overlay & CLART/LULC AOI Hectare Breakdown](docs/tutorial/media/12_nrm_suitability_and_aoi_breakdown.png)

![Exported Standalone A4 Gram Sabha Watershed DPR HTML Report](docs/tutorial/media/13_gram_sabha_dpr_html_report.png)

---

## Real Exported Watershed Planning Sample Deliverables (Masalia Block, Dumka, Jharkhand)

Every planning output below was generated directly by **CoRE Stack Explorer (`v0.5.0`)** on live CoRE Stack STAC data — click any file to inspect:

| Sample Deliverable | File in Repo | What It Demonstrates |
| :--- | :--- | :--- |
| **Standalone Gram Sabha / DPR Landscape Planning Report (HTML)** | [`docs/samples/masalia_watershed_dpr_report.html`](docs/samples/masalia_watershed_dpr_report.html) | Complete print-to-A4-PDF report with official CoRE Stack emblem, OLC/DIGIPIN/`CS-*` spatial identity, 67-MWS Stress KPIs, MWS `12_309695` Inflow/Outflow budget, `24.9 km` Raindrop profile summary, and CLART/LULC area tables |
| **67-MWS Stress & Opportunity Prioritization Table (CSV)** | [`docs/samples/masalia_mws_stress_and_opportunity_scores.csv`](docs/samples/masalia_mws_stress_and_opportunity_scores.csv) | Spreadsheet-ready scoring across all 67 Masalia micro-watersheds (`priority_tier`, `gw_stress`, `drought_stress`, `wb_rejuv_candidates`, `net_well_depth_m`, `cropping_intensity`, `single_kharif_pct`, and `primary_nrm_focus`) |
| **5-Model NRM Site Suitability Hectare Summary (CSV)** | [`docs/samples/masalia_nrm_suitability_summary.csv`](docs/samples/masalia_nrm_suitability_summary.csv) | Candidate zones across `65,817.6 ha`: **Check Dams** (`31,921.4 ha`, `457` zones), **Percolation Tanks** (`12,227.5 ha`, `209` zones), **Farm Ponds** (`2,407.6 ha`, `83` zones), **Contour Trenches** (`5,708.0 ha`, `120` zones), and **Custom CLART 1–2 × Slope 0–4%** (`31,218.0 ha`, `449` zones) |
| **CLART & 10 m LULC AOI Breakdown (CSV)** | [`docs/samples/masalia_aoi_landscape_breakdown.csv`](docs/samples/masalia_aoi_landscape_breakdown.csv) | Exact block/AOI hectare and percentage shares across every CLART recharge class and 10 m IndiaSAT LULC category |

---

## Quick Install (Use Immediately Today — Zero Registry Wait!)

### Option A — 1-Click ZIP Upload in GeoLibre Web (`web.geolibre.app`) or Desktop (Live Now)
1. Download [`geolibre-corestack-0.5.0.zip`](https://github.com/amitportal/geolibre-plugin-corestack/releases/download/v0.5.0/geolibre-corestack-0.5.0.zip) (`432 KB`, including 4 catalog screenshots).
2. Open **[web.geolibre.app](https://web.geolibre.app)** (or **GeoLibre Desktop**).
3. Go to **Settings → Manage Plugins → Settings → Install from file → Choose .zip…** and select `geolibre-corestack-0.5.0.zip`. *(Persisted in IndexedDB on Web, or app-data plugins on Desktop; if `v0.1.1` is installed, click Uninstall on `v0.1.1` first.)*
4. Close Manage Plugins and click **Plugins → CoRE Stack Explorer** (1 click!).

![Installing geolibre-corestack-0.5.0.zip directly in GeoLibre Manage Plugins](docs/tutorial/media/01_install_from_zip_dialog.png)

### Option B — Official GeoLibre Plugins Registry (`opengeos/geolibre-plugins`)
- **Catalog Page:** [https://plugins.geolibre.app/catalog/geolibre-corestack/](https://plugins.geolibre.app/catalog/geolibre-corestack/)
- **v0.5.0 In-Place Upgrade PR:** [opengeos/geolibre-plugins#164](https://github.com/opengeos/geolibre-plugins/pull/164) *(once merged, install or click **Update** directly from GeoLibre's Plugin Manager with zero manual upload).*

### Complete Guides, Video Storyboard & Brand Assets
- **Complete Practitioner Tutorial (15 HD screenshots + 8 MP4/GIF animations):** [`docs/tutorial/TUTORIAL.md`](docs/tutorial/TUTORIAL.md) & interactive autoplay HTML [`docs/tutorial/TUTORIAL.html`](docs/tutorial/TUTORIAL.html)
- **YouTube Narration Script & Scene-by-Scene Storyboard:** [`docs/tutorial/YOUTUBE_SCRIPT_AND_STORYBOARD.md`](docs/tutorial/YOUTUBE_SCRIPT_AND_STORYBOARD.md)
- **Official Vectorized CoRE Stack Brand Assets:** [`assets/brand/corestack_logo.svg`](assets/brand/corestack_logo.svg) · [`assets/brand/corestack_logo_badge.svg`](assets/brand/corestack_logo_badge.svg)

---

## 6 Guided NRM Methodology Bundles (1-Click Auto-Styled & Z-Ordered)

Select any planning workflow in the **Explore** tab to preview exact pre-flight counts (`✓ On Map` · `● Cached` · `↓ Fetch`) and load rasters cleanly underneath vectors inside a per-block GeoLibre layer group:

| Guided Methodology Bundle | Planning Goal | Key Auto-Styled Layers Included |
| :--- | :--- | :--- |
| **1. Know Your Landscape (KYL) Watershed Diagnostic** | Baseline hydrological, land-use, cropping & socio-economic overview | 10 m IndiaSAT LULC, Annual Well Depth / Water Balance, 14-Day Water Balance, Cropping Intensity, Surface Waterbodies, Admin Boundaries, Mission Antyodaya, Drainage Lines |
| **2. Water Structure & Recharge Planning (CLART)** | Siting recharge structures, check dams, percolation tanks & SWC | 30 m CLART (Classes 1–5), Slope %, Natural Depressions, Stream Order, Aquifers, SOGE, Waterbody Zone of Influence (ZOI), Surface Waterbodies, Drainage Lines, NREGA Works |
| **3. Agricultural Drought & Cropping Vulnerability** | GoI Drought Manual vulnerability & cropping degradation tracking | Cropping Area Reduction & Intensity Change rasters, Drought Frequency & Causality, Cropping Intensity, Well Depth Change, Admin Boundaries |
| **4. Tree Health, Forest Fringe & Landscape Restoration** | Prioritizing ecological restoration & plantation suitability | WRI Restoration Opportunities, Plantation Site Suitability, 25 m Canopy Cover Density (CCD) & Height (CH), Tree Gain/Loss, Forest Fringe, Tree-in-Grassland, Forest Fire |
| **5. Soil Health & Agro-Ecology Assessment** | Regenerative agriculture & soil-nutrient intervention targeting | 30 m Soil Organic Carbon (OC) & NPK rasters, Terrain Classification, Soil Type, LULC on Plains vs Slopes |
| **6. Socio-Environmental & SHRUG v2.2 Overlay** | Equitable targeting with welfare, air, wealth, lights & economic data | Mission Antyodaya, Facilities Proximity, Livestock Census, Admin Boundaries + published SHRUG v2.2 STAC layers |

---

## Shareable Deep Links & 8 Built-In GeoLibre AI Assistant Tools

Share live watershed states directly via URL parameters:
```text
https://web.geolibre.app/?plugin=geolibre-corestack&cs_block=jharkhand/dumka/masalia&cs_bundle=clart_water_structures
https://web.geolibre.app/?plugin=geolibre-corestack&cs_code=CS-MWS:12_347489@7MP96668+22
https://web.geolibre.app/?plugin=geolibre-corestack&cs_query=Pindwara
```

GeoLibre's AI Assistant automatically unlocks **8 CoRE Stack tools**:
1. `corestack_resolve_location_code` — Decode OLC Plus Codes, India Post DIGIPIN, `CS-*` handles & coordinates into enclosing STAC blocks
2. `corestack_search_india` — 9-script Indic fuzzy search across 643 blocks, 78 layers, loaded layers & optional gazetteer
3. `corestack_list_block_layers` — Select any block and list published STAC raster/vector series & available years
4. `corestack_load_stac_layers` — Load any of the 6 Guided Methodology Bundles or specific STAC layer keys
5. `corestack_inspect_point` — Inspect any site for OLC/DIGIPIN/`CS-*` handles, WMS pixels, 2017–2024 LULC trajectory & vector verdicts
6. `corestack_trace_water_flow` — Run DEM D8 Raindrop, MWS Inflow/Outflow cascade, 60 FPS streams, or Regional DEM runoff
7. `corestack_watershed_diagnostic` — Execute multi-layer MWS stress scoring & optional AOI CLART/LULC breakdown
8. `corestack_enrich_layer_codes` — Batch-enrich any GeoJSON layer with `olc`, `digipin`, and `cs_handle` attributes

---

## Development & Packaging

```bash
npm install
npm run codegen:brand      # Regenerate src/brand.ts from assets/brand/corestack_logo_badge.svg
npm run codegen:stac       # Regenerate compact offline 643-block STAC index
npm run typecheck          # Strict TypeScript check
npm run package:geolibre   # Build dist/index.js, dist/style.css & geolibre-corestack-0.5.0.zip
npm test                   # Run 23 unit, hydrology, analytics & marketplace security-audit tests
```

## Author, License & Community Data Governance

- **Author:** Amit Kumar (`k.a.m.i.t@protonmail.com`)
- **Plugin code:** GNU Affero General Public License v3.0 or later (**AGPL-3.0-or-later**) — see [LICENSE](LICENSE).
- **CoRE Stack secondary datasets:** **CC-BY-4.0 / CC-BY-SA-4.0** ([core-stack.org](https://core-stack.org))
- **Community data governance:** Primary village-level community datasets remain owned and governed by respective Gram Sabhas; always respect free, prior, and informed community consent.
