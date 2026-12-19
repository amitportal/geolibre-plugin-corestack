# CoRE Stack Explorer for GeoLibre — Evergreen YouTube Tutorial Script & Storyboard (Indian English & Hindi)

- **Format:** Full HD `1920×1080`, `30 fps`, H.264 + `48 kHz` stereo AAC (`192 kbps`), copyright-free subtle ambient underscore, burned-in translucent rounded-pill subtitles + synced `.srt` tracks
- **Languages & Indian Neural Voices (`edge-tts`):**
  - **Indian English:** `en-IN-PrabhatNeural` (default; optional `en-IN-NeerjaExpressiveNeural`)
  - **Hindi (Devanagari):** `hi-IN-MadhurNeural` (default; optional `hi-IN-SwaraNeural`)
- **Audience:** Watershed practitioners, CSOs, rural planning teams, researchers, GIS analysts, and browser-first GeoLibre users across India
- **Live Demo Landscape:** Masalia Block, Dumka District, Jharkhand (captured live inside **GeoLibre Web** on real open CoRE Stack STAC data — `67` micro-watersheds, `1,311` village ponds, `4,572` drainage segments, and multi-year satellite & hydrological time series)
- **Official Links (Evergreen):**
  - **GeoLibre Plugins Catalog:** `https://plugins.geolibre.app/catalog/geolibre-corestack/`
  - **GeoLibre Web App:** `https://web.geolibre.app`
  - **GitHub Repository & Samples:** `https://github.com/amitportal/geolibre-plugin-corestack`
  - **Open CoRE Stack Platform:** `https://core-stack.org`
- **Reproducible Video Builder:** `scripts/build_youtube_tutorial.py`
- **Ready-to-Use Visual Assets (`docs/tutorial/media/` & `docs/samples/`):**
  - **8 Live WebGL Animation Clips (MP4 + GIF, `1600×900` scaled cleanly to `1920×1080`):**
    1. `anim_01_live_60fps_water_flow` — Live 60 FPS GPU water currents streaming downhill along DEM-oriented streams, rivers & Mayurakshi Canal
    2. `anim_02_raindrop_hover_profile_sync` — Sweeping across the Floating Studio Elevation Profile SVG while the synced yellow map marker glides downhill
    3. `anim_03_fortnightly_water_balance_runoff` — 14-Day Fortnightly Surface Runoff monsoon pulse across all 65 Masalia MWS with live clickable hydrograph
    4. `anim_04_fortnightly_3d_extrusion_cycle` — GeoLibre-exclusive 3D-extruded Fortnightly Runoff rising to `4.8 km` towers across Masalia at `58°` terrain pitch
    5. `anim_05_waterbodies_kharif_rabi_zaid_cycle` — Unobstructed `1,311` village ponds & Massanjor reservoir brimming navy in Kharif and drying to amber in Zaid
    6. `anim_06_lulc_swipe_compare` — Dragging GeoLibre's vertical Layer Swipe divider across 10 m IndiaSAT LULC `2017` vs `2024`
    7. `anim_07_3d_groundwater_deltag_cycle` — 3D-extruded Fortnightly Groundwater `DeltaG`: crimson pumping overdraft walls (`-41.59 mm`) shifting through winter Rabi pumping corridors into cobalt monsoon recharge towers (`+92.14 mm`)
    8. `anim_08_3d_choropleth_orbit` — Smooth 3D orbital turntable flyaround over Masalia's 67-MWS `single_kharif_pct` rainfed vulnerability skyline (5-class `ylorrd`)
  - **15 Crisp Live Screenshots (`01_`–`15_`):** Plugin install dialog, Masalia Explorer & Pre-Flight Bundles, 30 m CLART + Drainage + Ponds, Click-to-Inspect + 2017–2024 LULC Trajectory, 60 FPS Water Flow, Raindrop Floating Studio, MWS `12_309695` Entry/Exit Gates, 3D Monsoon Peak Runoff, Kharif Ponds, LULC Split-Swipe, 67-MWS Stress Diagnostic & Indicator Histogram, Check Dams Suitability + AOI Breakdown, Printable A4 HTML DPR Report, 3D Groundwater `DeltaG` Overdraft Plateau, and 3D `ylorrd` Rainfed Vulnerability Choropleth Skyline.
  - **4 Real Masalia Planning Samples (`docs/samples/`):** `masalia_watershed_dpr_report.html`, `masalia_mws_stress_and_opportunity_scores.csv`, `masalia_nrm_suitability_summary.csv`, `masalia_aoi_landscape_breakdown.csv`.

---

## Chapter Structure (7 Evergreen Chapters · 13 Synchronized Beats)

*(Exact real timestamps are auto-computed during rendering and written into `YOUTUBE_UPLOAD_PACK.md`.)*

1. **Introducing CoRE Stack Explorer for GeoLibre** *(Rapid-Cut 3D/WebGL Opening Hook at `0:00` → Branded Title Card → Live 2×2 Simultaneously Animated Mosaic)*
2. **1-Click Install in GeoLibre Web & Desktop** *(Plugin Manager Catalog, Shareable Web Deep Link & GitHub ZIP)*
3. **Precomputed CoRE Stack Datasets, 9-Script Search & Guided NRM Bundles**
4. **Click-to-Inspect: Universal Location Codes, Site Meaning & 2017–2024 LULC Trajectory**
5. **60 FPS GPU Water Flow, Hover-Synced DEM Raindrop Profile & MWS Entry/Exit Gates**
6. **GeoLibre 3D Superpowers: 3D Water Balance, 3D Orbital Skylines, Village Ponds & LULC Swipe**
7. **Stress Diagnostics, 5-Model NRM Suitability, 8 AI Assistant Tools & A4 Gram Sabha DPR**

---

## Scene-by-Scene Storyboard & Dual-Language Narration Script

### Beat 01 — Opening Hook Reel & Branded Title Reveal (Chapter 1)
- **Visual (`0:00`):** Immediately opens on rapid-cut live WebGL highlights (`anim_08_3d_choropleth_orbit.mp4` → `anim_07_3d_groundwater_deltag_cycle.mp4` → `anim_04_fortnightly_3d_extrusion_cycle.mp4` → `anim_01_live_60fps_water_flow.mp4` → `anim_05_waterbodies_kharif_rabi_zaid_cycle.mp4` → `anim_06_lulc_swipe_compare.mp4`), dissolving cleanly into the evergreen **CoRE Stack Explorer for GeoLibre** title card.
- **Narration (EN):**
  > "Namaste and welcome! What if anyone — a watershed planner, researcher, or Gram Sabha facilitator — could open a web browser with zero GIS installation, zero API keys, and watch an Indian tehsil come alive in 3D: orbiting extruded watershed skylines, watching crimson groundwater overdraft flip into cobalt monsoon recharge, streaming sixty-FPS water currents downhill, swiping ten-meter crop changes across years, and exporting a printable watershed DPR in minutes? Meet CoRE Stack Explorer for GeoLibre — a free, open-source plugin built for browser-first watershed planning across India."
- **Narration (HI):**
  > "नमस्ते और स्वागत है! सोचिए अगर कोई भी वॉटरशेड प्लानर, शोधकर्ता या ग्राम सभा प्रतिनिधि बिना किसी भारी जी-आई-एस सॉफ्टवेयर या ए-पी-आई कुंजी के सीधे अपने वेब ब्राउज़र में पूरे एक भारतीय ब्लॉक को थ्री-डी में लाइव देख सके — उभरे हुए वॉटरशेड स्काईलाइन के चारों ओर घूमना, भूजल गिरावट को मानसूनी रिचार्ज में बदलते देखना, साठ एफ-पी-एस पर बहती जलधाराएँ देखना, कई वर्षों के फसल बदलाव को स्वाइप करना और कुछ ही मिनटों में ग्राम सभा डी-पी-आर रिपोर्ट तैयार करना! मिलिए जियोलिब्रे के लिए कोर स्टैक एक्सप्लोरर से — भारत में ब्राउज़र-आधारित वॉटरशेड प्लानिंग के लिए एक मुफ्त और ओपन-सोर्स प्लगइन।"

---

### Beat 02 — Live 2×2 Simultaneously Animated Masalia Mosaic (Chapter 1)
- **Visual:** 4-panel live animated quad-split running `anim_08_3d_choropleth_orbit.mp4`, `anim_07_3d_groundwater_deltag_cycle.mp4`, `anim_01_live_60fps_water_flow.mp4`, and `anim_06_lulc_swipe_compare.mp4` simultaneously inside a branded frame with dedicated bottom subtitle gutter.
- **Narration (EN):**
  > "Everything you will see in this tutorial is captured live inside GeoLibre Web using real open CoRE Stack data for Masalia Block in Dumka District, Jharkhand — covering sixty-seven micro-watersheds, over thirteen hundred village ponds, and nearly a decade of satellite and hydrological observations, without any tedious setup or writing code."
- **Narration (HI):**
  > "इस ट्यूटोरियल में आप जो भी देखेंगे, वह सब झारखंड के दुमका ज़िले के मासलिया ब्लॉक के वास्तविक ओपन कोर स्टैक डेटा पर जियोलिब्रे वेब के अंदर लाइव रिकॉर्ड किया गया है — जिसमें सड़सठ माइक्रो-वॉटरशेड, तेरह सौ से ज़्यादा गाँव के तालाब और लगभग एक दशक का सैटेलाइट व जल-संतुलन डेटा शामिल है, बिना किसी झंझट वाले सेटअप या कोडिंग के।"

---

### Beat 03 — 1-Click Install in GeoLibre Web & Desktop (Chapter 2)
- **Visual:** Evergreen 3-option branded Install Card showing **(1) GeoLibre Plugin Manager (`plugins.geolibre.app/catalog/geolibre-corestack/`)**, **(2) Direct Web Deep Link (`web.geolibre.app/?plugin=geolibre-corestack`)**, and **(3) GitHub Release ZIP (`github.com/amitportal/geolibre-plugin-corestack`)**, plus top toolbar preview (`Plugins -> CoRE Stack`).
- **Narration (EN):**
  > "Getting started takes just seconds in GeoLibre Web or GeoLibre Desktop. Open web dot geolibre dot app, go to Settings and Manage Plugins, search for CoRE Stack Explorer in the official GeoLibre Plugins Catalog, and click Install. You can also launch it via a direct shareable web link, or install the latest ZIP anytime from our GitHub repository through Install from file. Once enabled, one click in the Plugins menu opens the CoRE Stack Explorer workbench right beside your map."
- **Narration (HI):**
  > "जियोलिब्रे वेब या डेस्कटॉप में इसे शुरू करने में बस कुछ सेकंड लगते हैं। वेब डॉट जियोलिब्रे डॉट ऐप खोलें, सेटिंग्स में मैनेज प्लगइन्स पर जाएँ, ऑफिशियल जियोलिब्रे प्लगइन कैटलॉग में कोर स्टैक एक्सप्लोरर खोजें और इंस्टॉल पर क्लिक करें। आप इसे सीधे शेयर किए जा सकने वाले वेब लिंक से भी खोल सकते हैं, या हमारी गिटहब रिपॉज़िटरी से लेटेस्ट ज़िप डाउनलोड करके इंस्टॉल फ्रॉम फाइल से जोड़ सकते हैं। एक क्लिक में प्लगइन्स मेन्यू से कोर स्टैक एक्सप्लोरर वर्कबेंच आपके मैप के साथ खुल जाता है।"

---

### Beat 04 — Precomputed CoRE Stack Datasets, 9-Script Search & Guided NRM Bundles (Chapter 3)
- **Visual:** `02_explorer_overview_and_bundles.png` crossfading cleanly to `03_styled_watershed_layers.png`.
- **Narration (EN):**
  > "In the Explore tab, the plugin connects straight to all precomputed, rich geospatial datasets from CoRE Stack across Indian tehsils — with fast nine-script Indian phonetic fuzzy search so you can type place names in English or regional scripts, or click Sync View to snap right to the block on your screen. Pick any of the six Guided NRM Methodology Bundles — from Know Your Landscape and CLART water structures to drought, tree restoration, soil health, and SHRUG socio-environmental overlays — preview exact On-Map, Cached, and Fetch counts, and load vivid thirty-meter CLART recharge maps stacked cleanly underneath drainage lines and village ponds."
- **Narration (HI):**
  > "एक्सप्लोर टैब में यह प्लगइन पूरे भारत के तहसीलों के लिए कोर स्टैक के सभी प्री-कंप्यूटेड और समृद्ध जियोस्पेशियल डेटासेट से सीधे जुड़ जाता है। नौ भारतीय भाषाओं में फज़ी सर्च से आप अंग्रेज़ी या अपनी क्षेत्रीय भाषा में किसी भी ब्लॉक को खोज सकते हैं, या सिंक व्यू दबाकर सीधे मैप पर दिख रहे ब्लॉक पर पहुँच सकते हैं। छह गाइडेड एन-आर-एम बंडल में से चुनें, लोड करने से पहले साफ़ मैनिफेस्ट देखें, और तीस मीटर क्लार्ट भूजल रिचार्ज मैप को जलधाराओं व तालाबों के नीचे बिल्कुल व्यवस्थित रूप में लोड करें।"

---

### Beat 05 — Click-to-Inspect: Universal Spatial Identity, Site Meaning & 2017–2024 LULC Trajectory (Chapter 4)
- **Visual:** `04_click_inspect_meaning_and_lulc_trajectory.png`.
- **Narration (EN):**
  > "Switch to the Inspect tab and click anywhere on the map. Instantly you get the site's universal spatial identity — Open Location Plus Code, official India Post DIGIPIN, CoRE Stack entity handle, and local UTM zone — alongside clear CLART groundwater recharge guidance, decoded water budgets, and an eight-year ten-meter IndiaSAT land-use trajectory strip showing how cropping patterns shifted on that exact pixel from twenty-seventeen to twenty-twenty-four — without any cleaning or calculations on your part."
- **Narration (HI):**
  > "इंस्पेक्ट टैब में जाकर मैप पर कहीं भी क्लिक करें। तुरंत आपको उस स्थान की सार्वभौमिक पहचान — प्लस कोड, इंडिया पोस्ट डिजीपिन, कोर स्टैक हैंडल और लोकल यू-टी-एम ज़ोन — के साथ क्लार्ट जल संरचना सुझाव, सरल जल-संतुलन सारांश और दो हज़ार सत्रह से चौबीस तक का आठ-वर्षीय दस-मीटर फसल बदलाव ग्राफ मिल जाता है — बिना किसी डेटा क्लीनिंग या मैनुअल गणना के।"

---

### Beat 06 — Live 60 FPS GPU Water Currents (Chapter 5)
- **Visual:** `anim_01_live_60fps_water_flow.mp4` (smooth loop).
- **Narration (EN):**
  > "Now step into Flow and Time. Load Masalia's drainage network, major rivers, and the violet Mayurakshi Left Bank Canal — automatically oriented strictly downhill against the thirty-meter DEM — and watch sixty-FPS GPU water droplets glide live across the WebGL map with adjustable speed and opacity controls."
- **Narration (HI):**
  > "अब फ्लो एंड टाइम टैब में आइए। तीस मीटर डिजिटल एलिवेशन मॉडल के आधार पर मासलिया की सभी जलधाराएँ, प्रमुख नदियाँ और बैंगनी मयूरक्षी नहर अपने-आप ढलान की दिशा में संरेखित हो जाती हैं — और वेब-जी-एल मैप पर साठ एफ-पी-एस की रफ़्तार से पानी की बूँदें लाइव बहती हुई दिखती हैं, जिन्हें आप अपनी गति के अनुसार नियंत्रित कर सकते हैं।"

---

### Beat 07 — DEM D8 Raindrop Flow Tracer & Hover-Synced Elevation Profile (Chapter 5)
- **Visual:** `anim_02_raindrop_hover_profile_sync.mp4` (smooth loop).
- **Narration (EN):**
  > "Click Drop Raindrop on Map and click any hillslope to trace water downhill over thirty-three kilometers from overland terrain into mapped Strahler streams and river outlets. Even better, sweep your cursor across the SVG elevation profile inside the draggable Floating Studio — and watch the synchronized yellow marker glide in real time along the exact flow path on your map."
- **Narration (HI):**
  > "ड्रॉप रेनड्रॉप चुनें और किसी भी ढलान पर क्लिक करें — यह पानी की एक बूँद का रास्ता तैंतीस किलोमीटर तक पहाड़ी ढलान से नालों और नदी के मुहाने तक ट्रेस कर देता है। और सबसे खास बात: फ्लोटिंग स्टूडियो में ऊँचाई प्रोफ़ाइल चार्ट पर कर्सर घुमाते ही मैप पर पीला मार्कर ठीक उसी बहाव मार्ग पर साथ-साथ चलता हुआ दिखाई देता है।"

---

### Beat 08 — Click-Any-MWS Inflow Entry Gates & Outflow Pour Points (Chapter 5)
- **Visual:** `07_mws_inflow_outflow_cascade_gates.png`.
- **Narration (EN):**
  > "Need ridge-to-valley clarity for a specific village catchment? Click any micro-watershed on the map to map its entire hydrological cascade — showing all upstream feeding micro-watersheds, sixty-four cyan inflow entry gates, internal streams and rivers, sixty-one red outflow pour points, and receiving downstream catchments in one clear view."
- **Narration (HI):**
  > "किसी खास गाँव के जलग्रहण क्षेत्र को रिज-टू-वैली समझना है? मैप पर किसी भी माइक्रो-वॉटरशेड पर क्लिक करें — तुरंत उसके ऊपरी जलग्रहण क्षेत्र, चौंसठ सियान प्रवेश द्वार, भीतरी नदियाँ व नाले, इकसठ लाल निकास बिंदु और निचले प्रभावित क्षेत्र एक साफ़ नक्शे पर दिखाई दे जाते हैं।"

---

### Beat 09 — 2D & 3D Extruded Fortnightly Surface Runoff Monsoon Skyline (Chapter 6)
- **Visual:** `anim_03_fortnightly_water_balance_runoff.mp4` crossfading into `anim_04_fortnightly_3d_extrusion_cycle.mp4`.
- **Narration (EN):**
  > "Now see where GeoLibre's WebGL 3D engine truly shines. Animate fortnightly Surface Runoff across all sixty-five micro-watersheds in crisp 2D, then switch 3D Bars ON at a fifty-eight-degree pitch — and watch flat dry catchments erupt into towering cobalt monsoon runoff skyscrapers synced directly to the clickable Floating Studio hydrograph and GeoLibre's native Time Slider."
- **Narration (HI):**
  > "अब देखिए जियोलिब्रे का थ्री-डी वेब-जी-एल इंजन क्या कमाल करता है। पहले पैंसठ माइक्रो-वॉटरशेड में पाक्षिक सतही बहाव को साफ़ टू-डी में चलते हुए देखें, फिर थ्री-डी बार्स चालू करें — और अट्टावन डिग्री के कोण पर सूखे मैदानों को मानसूनी बहाव के ऊँचे नीले टावरों में उभरते हुए देखें, जो फ्लोटिंग स्टूडियो के क्लिकेबल ग्राफ और टाइम स्लाइडर से सीधे जुड़े रहते हैं।"

---

### Beat 10 — 3D Groundwater DeltaG (Overdraft vs Recharge) & 3D Orbital Choropleth Skyline (Chapter 6)
- **Visual:** `anim_07_3d_groundwater_deltag_cycle.mp4` crossfading into `anim_08_3d_choropleth_orbit.mp4`.
- **Narration (EN):**
  > "Switch to Fortnightly Groundwater Delta-G in 3D to witness aquifer balance come alive: heavy dry-season pumping spikes into vivid crimson overdraft walls, winter Rabi irrigation glows amber along active corridors, and peak monsoon rains transform the entire tehsil into towering cobalt groundwater recharge peaks. You can also extrude any watershed indicator — like rainfed single-Kharif vulnerability — and orbit smoothly around the entire 3D block skyline."
- **Narration (HI):**
  > "थ्री-डी में पाक्षिक भूजल डेल्टा-जी चुनते ही भूजल संतुलन जीवंत हो उठता है: गर्मियों में अधिक दोहन गहरी लाल दीवारों की तरह उभरता है, सर्दियों की रबी सिंचाई नारंगी रंग में दिखती है, और मानसूनी बारिश में पूरा ब्लॉक नीले रिचार्ज टावरों में बदल जाता है। इसी तरह आप किसी भी इंडिकेटर — जैसे एकल-खरीफ़ फसल संवेदनशीलता — को थ्री-डी में उभारकर पूरे ब्लॉक के चारों ओर घुमाकर देख सकते हैं।"

---

### Beat 11 — 1,311 Seasonal Village Ponds & 1-Click 10 m LULC Split-Swipe (Chapter 6)
- **Visual:** `anim_05_waterbodies_kharif_rabi_zaid_cycle.mp4` crossfading into `anim_06_lulc_swipe_compare.mp4`.
- **Narration (EN):**
  > "Next, watch over thirteen hundred village ponds and the Massanjor reservoir fill deep navy during Kharif monsoon, recede in winter Rabi, and dry to amber beds in summer Zaid — paired with live brimming, wet, and dry pond counters. Then hit one single button — Split-Swipe — to drag GeoLibre's vertical comparison curtain directly across ten-meter IndiaSAT land use from twenty-seventeen versus twenty-twenty-four, revealing seven years of cropping shifts in one smooth gesture."
- **Narration (HI):**
  > "इसके बाद तेरह सौ से अधिक गाँव के तालाबों और मसानजोर जलाशय को खरीफ़ में गहरे नीले भरते, रबी में घटते और ज़ायद में सूखते हुए देखें — नीचे लाइव तालाब गिनती चार्ट के साथ। फिर बस एक बटन — स्प्लिट-स्वाइप — दबाएँ और जियोलिब्रे के वर्टिकल पर्दे को खींचकर दो हज़ार सत्रह और चौबीस के दस-मीटर इंडियासैट फसल मानचित्र की सीधी तुलना करें।"

---

### Beat 12 — 67-MWS Stress Diagnostic, Indicator Explorer & 5-Model NRM Site Suitability (Chapter 7)
- **Visual:** `11_watershed_stress_diagnostic_and_indicator_explorer.png` crossfading into `12_nrm_suitability_and_aoi_breakdown.png`.
- **Narration (EN):**
  > "Finally, open Analyze and DPR to move seamlessly from insight to action. Score every micro-watershed across groundwater decline, drought, single-Kharif risk, and pond rejuvenation, explore twelve-bin histograms and Top-Five leaderboards on any indicator, compute exact CLART and LULC hectare breakdowns, and map candidate zones across all five NRM suitability models — Check Dams, Percolation Tanks, Farm Ponds, Contour Trenches, and Custom two-raster CLART-by-Slope rules."
- **Narration (HI):**
  > "अब एनालाइज़ एंड डी-पी-आर टैब में इन जानकारियों को सीधे कार्य-योजना में बदलें। सभी सड़सठ माइक्रो-वॉटरशेड को भूजल गिरावट, सूखे और तालाब जीर्णोद्धार के आधार पर स्कोर करें, किसी भी इंडिकेटर पर हिस्टोग्राम और टॉप-फाइव तालिका देखें, क्लार्ट व फसल क्षेत्रफल का सटीक हेक्टेयर ब्योरा निकालें, और चेक डैम, परकोलेशन टैंक, फार्म पॉन्ड, कंटूर ट्रेंच व कस्टम क्लार्ट-ढलान नियमों के लिए उपयुक्त स्थल मैप करें।"

---

### Beat 13 — A4 Gram Sabha DPR Export, 8 AI Assistant Tools, Deep Links & Outro (Chapter 7)
- **Visual:** `13_gram_sabha_dpr_html_report.png` crossfading cleanly into the evergreen **CoRE Stack Explorer for GeoLibre** Outro Card (`plugins.geolibre.app/catalog/geolibre-corestack/`, `web.geolibre.app`, `github.com/amitportal/geolibre-plugin-corestack`, `core-stack.org`).
- **Narration (EN):**
  > "With one click, export a clean printable A4 Gram Sabha DPR HTML report and spreadsheet-ready CSV tables — complete with universal Plus Codes, DIGIPINs, and CoRE Stack handles. GeoLibre's AI Assistant also unlocks eight built-in CoRE Stack tools, and you can share any live watershed view with colleagues using a single deep-link URL. All links and real Masalia sample reports are in the description below — open GeoLibre Web today, install CoRE Stack Explorer free, and tell us in the comments which watershed you explored!"
- **Narration (HI):**
  > "सिर्फ़ एक क्लिक में ग्राम सभा बैठकों के लिए तैयार प्रिंटेबल ए-फोर एच-टी-एम-एल डी-पी-आर रिपोर्ट और सी-एस-वी तालिकाएँ एक्सपोर्ट करें — प्लस कोड, डिजीपिन और कोर स्टैक हैंडल के साथ। साथ ही जियोलिब्रे ए-आई असिस्टेंट में आठ कोर स्टैक टूल मिल जाते हैं, और आप एक ही डीप-लिंक यू-आर-एल से पूरा लाइव मैप किसी भी साथी के साथ शेयर कर सकते हैं। सभी लिंक और मासलिया के सैंपल रिपोर्ट नीचे डिस्क्रिप्शन में हैं — आज ही जियोलिब्रे वेब खोलें, कोर स्टैक एक्सप्लोरर मुफ्त इंस्टॉल करें और कमेंट में बताएँ कि आपने किस ब्लॉक का अध्ययन किया!"
