# CoRE Stack Explorer for GeoLibre (`v0.5.0`) — YouTube Tutorial Script & Storyboard

- **Target Length:** 5 minutes 00 seconds (Widescreen `1600×900` / Full HD `1920×1080`, crisp WebGL capture)
- **Audience:** Watershed practitioners, CSOs, rural planning teams, researchers, GIS analysts, and browser-first GeoLibre users across India
- **Live Demo Landscape:** Masalia Block, Dumka District, Jharkhand (captured live inside **GeoLibre Web** running `geolibre-corestack-0.5.0.zip`)
- **Ready-to-Edit Visual Assets (in `docs/tutorial/media/` & `docs/samples/`):**
  - **8 Live WebGL Animation Clips (MP4 + GIF):**
    1. `anim_01_live_60fps_water_flow` — Live 60 FPS GPU water currents streaming downhill along DEM-oriented streams, rivers & Mayurakshi Canal
    2. `anim_02_raindrop_hover_profile_sync` — Sweeping across the Floating Studio Elevation Profile SVG while the synced yellow map marker glides downhill
    3. `anim_03_fortnightly_water_balance_runoff` — 14-Day Fortnightly Surface Runoff monsoon pulse across all 65 Masalia MWS with live clickable hydrograph
    4. `anim_04_fortnightly_3d_extrusion_cycle` — GeoLibre-exclusive 3D-extruded Fortnightly Runoff rising to 4.8 km towers across Masalia at `58°` terrain pitch
    5. `anim_05_waterbodies_kharif_rabi_zaid_cycle` — Unobstructed 1,311 village ponds & Massanjor reservoir brimming navy in Kharif and drying to amber in Zaid
    6. `anim_06_lulc_swipe_compare` — Dragging GeoLibre's vertical Layer Swipe divider across 10 m IndiaSAT LULC `2017` vs `2024`
    7. `anim_07_3d_groundwater_deltag_cycle` — 3D-extruded Fortnightly Groundwater `DeltaG`: crimson pumping overdraft walls (`-41.59 mm`) shifting through winter Rabi pumping corridors into cobalt monsoon recharge towers (`+92.14 mm`)
    8. `anim_08_3d_choropleth_orbit` — Smooth 3D orbital turntable flyaround over Masalia's 67-MWS `single_kharif_pct` rainfed vulnerability skyline (5-class `ylorrd`)
  - **15 Crisp Live Screenshots (`01_`–`15_`):** Manage Plugins ZIP install, Masalia Explorer & Pre-Flight Bundles, 30 m CLART + Drainage + Ponds, Click-to-Inspect + 2017–2024 LULC Trajectory, 60 FPS Water Flow, Raindrop Floating Studio, MWS `12_309695` Entry/Exit Gates, 3D Monsoon Peak Runoff, Kharif Ponds, LULC Split-Swipe, 67-MWS Stress Diagnostic & Indicator Histogram, Check Dams Suitability + AOI Breakdown, Printable A4 HTML DPR Report, 3D Groundwater `DeltaG` Overdraft Plateau, and 3D `ylorrd` Rainfed Vulnerability Choropleth Skyline.
  - **4 Real Masalia Planning Samples (`docs/samples/`):** `masalia_watershed_dpr_report.html`, `masalia_mws_stress_and_opportunity_scores.csv`, `masalia_nrm_suitability_summary.csv`, `masalia_aoi_landscape_breakdown.csv`.

---

## YouTube Chapter Markers (Copy-Paste into Video Description)

```text
0:00 Introducing CoRE Stack Explorer for GeoLibre (v0.5.0)
0:28 Instant Zero-Wait Install (Upload .zip Right in web.geolibre.app!)
1:00 643 Blocks, 9-Script Search, 6 Guided NRM Bundles & Live CLART Tiles
1:40 Click-to-Inspect: OLC, DIGIPIN, CS-* Handles & 2017-2024 LULC Trajectory
2:15 60 FPS GPU Water Currents, Hover-Synced Raindrop Profile & MWS In/Out Gates
3:10 GeoLibre Superpowers: 3D Extruded Water Balance, Seasonal Ponds & LULC Split-Swipe
4:10 67-MWS Stress Diagnostic, 5-Model NRM Suitability, AI Tools & A4 Gram Sabha DPR
```

---

## Scene-by-Scene Storyboard & Narration Script

### Scene 1 — Opening Hook (0:00 – 0:28)
- **Visual:** CoRE Stack badge intro card (`assets/brand/corestack_logo_badge.svg`) -> quick 3-second sizzle cuts of `anim_08_3d_choropleth_orbit.mp4`, `anim_07_3d_groundwater_deltag_cycle.mp4`, `anim_01_live_60fps_water_flow.mp4`, and `anim_06_lulc_swipe_compare.mp4`.
- **Lower Third:** `CoRE Stack Explorer for GeoLibre (v0.5.0) — Runs 100% in Your Browser`
- **Narration:**
  > "What if anyone — a watershed planner, researcher, or Gram Sabha facilitator — could open a web browser with zero GIS installation, zero API keys, and explore 643 Indian blocks in live 3D: orbiting extruded watershed skylines, watching crimson groundwater overdraft flip into cobalt monsoon recharge, streaming 60-FPS water currents downhill, swiping 10-meter cropping changes from 2017 to 2024, and exporting a print-ready watershed DPR in minutes? Meet **CoRE Stack Explorer for GeoLibre**."

### Scene 2 — Zero-Wait 1-Click Install in GeoLibre Web & Desktop (0:28 – 1:00)
- **Visual:** `01_install_from_zip_dialog.png` -> zoom on **Settings → Manage Plugins → Settings → Choose .zip…** -> **Plugins → CoRE Stack Explorer** (1-click activation).
- **Narration:**
  > "You don't even have to wait for a plugin store review to try it today. Open `web.geolibre.app` or GeoLibre Desktop, head to **Settings → Manage Plugins → Settings**, click **Choose .zip…**, and upload our compact `geolibre-corestack-0.5.0.zip`. GeoLibre stores it right in your browser so it reloads automatically next time. One click in the **Plugins** menu opens the right-hand CoRE Stack Explorer workbench and top toolbar menu."

### Scene 3 — 643 Blocks, 6 Guided NRM Bundles & Vivid Direct STAC Layers (1:00 – 1:40)
- **Visual:** `02_explorer_overview_and_bundles.png` -> `03_styled_watershed_layers.png`.
- **Narration:**
  > "All 643 published CoRE Stack blocks across 25 states are indexed offline with nine-script Indian phonetic fuzzy search — type Masalia in English or Devanagari, or hit **Sync View** to snap to the block under your map. Choose from six Guided NRM Methodology Bundles, inspect exact Pre-Flight manifests and STACD lineage chips, and load vivid 30-meter CLART recharge rasters cleanly stacked underneath Strahler drainage lines and 1,311 surface waterbodies."

### Scene 4 — Click-to-Inspect Site Meaning & 2017–2024 LULC Trajectory (1:40 – 2:15)
- **Visual:** `04_click_inspect_meaning_and_lulc_trajectory.png`.
- **Narration:**
  > "Switch to **Inspect** and click anywhere on the map. Instantly get the universal spatial identity — Plus Code, India Post DIGIPIN, CoRE Stack handle, and UTM zone — alongside CLART NRM structure guidance, decoded JSON water budgets, and an eight-year 10-meter LULC trajectory color strip showing how cropping intensity shifted on that exact pixel from 2017 to 2024."

### Scene 5 — 60 FPS GPU Water Currents, Hover-Synced Raindrop & MWS Gates (2:15 – 3:10)
- **Visual:** Roll **`anim_01_live_60fps_water_flow.mp4`** -> **`anim_02_raindrop_hover_profile_sync.mp4`** -> pause on `07_mws_inflow_outflow_cascade_gates.png`.
- **Lower Third:** `60 FPS GPU Flow · Hover-Synced DEM Raindrop Profile · MWS Inflow & Pour Gates`
- **Narration:**
  > "Now step into **Flow & Time**. Load Masalia's streams, rivers, and violet Mayurakshi Canal — automatically oriented downhill from the 30-meter DEM — and watch 60-FPS GPU droplets trace live currents across the watershed. Drop a **Raindrop** anywhere to trace over 33 kilometers from hillslope to river outlet, then sweep your cursor across the draggable **Floating Studio** elevation profile to watch the marker glide in real time along the map. Or click any micro-watershed like `12_309695` to map all upstream catchments, 64 cyan inflow entry gates, and 61 red outflow pour points."

### Scene 6 — GeoLibre Superpowers: 3D Extruded Water Balance, 3D Orbital Choropleths, Ponds & LULC Swipe (3:10 – 4:10)
- **Visual:** Roll **`anim_04_fortnightly_3d_extrusion_cycle.mp4`** (`08_fortnightly_water_balance_3d_extrusion.png`) -> **`anim_07_3d_groundwater_deltag_cycle.mp4`** (`14_3d_groundwater_deltag_recharge_vs_draft.png`) -> **`anim_08_3d_choropleth_orbit.mp4`** (`15_3d_indicator_choropleth_orbit.png`) -> **`anim_05_waterbodies_kharif_rabi_zaid_cycle.mp4`** -> **`anim_06_lulc_swipe_compare.mp4`**.
- **Lower Third:** `3D Monsoon Runoff & Groundwater DeltaG · 3D Orbital Choropleths · 1,311 Ponds · LULC Swipe`
- **Narration:**
  > "Here's where GeoLibre's WebGL 3D engine really shines. Animate all five components of the 14-day Fortnightly Water Balance in 2D or flip **3D Bars ON** to watch micro-watershed runoff erupt into 4.8-kilometer monsoon skyscrapers at a 58-degree pitch. Switch to **Groundwater DeltaG** and watch crimson pumping overdraft walls collapse through winter Rabi irrigation before surging into towering cobalt monsoon recharge peaks. Or extrude any watershed indicator — like rainfed single-Kharif vulnerability — and orbit smoothly around the entire 3D skyline. Next, watch 1,311 village ponds brim deep navy in Kharif and recede to amber beds in Zaid, then hit one button — **Split-Swipe** — to compare 10-meter IndiaSAT LULC from 2017 against 2024."

### Scene 7 — Stress Diagnostics, 5-Model Suitability, AI Tools, Deep Links & A4 DPR (4:10 – 5:00)
- **Visual:** `11_watershed_stress_diagnostic_and_indicator_explorer.png` -> `12_nrm_suitability_and_aoi_breakdown.png` -> `13_gram_sabha_dpr_html_report.png` -> end card with `assets/brand/corestack_logo_badge.svg`.
- **Narration:**
  > "Finally, open **Analyze & DPR** to score all 67 Masalia micro-watersheds for stress, explore 12-bin histograms and 3D quantile choropleths on any indicator, compute CLART and LULC hectare breakdowns, map five NRM site suitability models from Check Dams to Custom CLART-by-Slope rules, or ask GeoLibre's AI assistant using eight built-in CoRE Stack tools. Export a clean printable A4 Gram Sabha DPR HTML report and CSVs in one click — and share the live map with any colleague using a single deep-link URL. Download the ZIP free in the description below!"

---

## Suggested YouTube Metadata
- **Title:** `CoRE Stack Explorer for GeoLibre — 3D Water Balance, 60 FPS Flow, LULC Swipe & Browser Watershed Planning`
- **Tags:** `GeoLibre, CoRE Stack, MapLibre, WebGL GIS, 3D Watershed, India GIS, CLART, IndiaSAT, LULC Swipe, Hydrology Animation, Raindrop Tracer, DIGIPIN, Plus Code, STAC, NRM, Open Source GIS`
- **Thumbnail Composition:** 4-panel split of `15_3d_indicator_choropleth_orbit.png`, `14_3d_groundwater_deltag_recharge_vs_draft.png`, `10_multiyear_lulc_swipe_compare.png`, and `06_raindrop_trace_and_floating_studio_profile.png` + `assets/brand/corestack_logo_badge.svg` + bold title *"3D Indian Watersheds in Your Browser"*.
