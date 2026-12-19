#!/usr/bin/env python3
"""Build upload-ready, evergreen Full-HD (1920x1080, 30fps) YouTube Tutorial videos
for CoRE Stack Explorer for GeoLibre in BOTH Indian English and Hindi.

Features:
- High-retention 3D/WebGL animated opening hook right at 0:00 dissolving into the
  branded CoRE Stack for GeoLibre Title Card + live 2x2 animated quad-split mosaic
- Natural Indian neural voices via edge-tts (with automatic retry & backoff):
    * Indian English: en-IN-PrabhatNeural (default) or en-IN-NeerjaExpressiveNeural
    * Indian Hindi:   hi-IN-MadhurNeural (default) or hi-IN-SwaraNeural
- Burned-in translucent rounded-pill subtitles (Pillow + HarfBuzz/raqm + Segoe UI /
  Nirmala UI with zero missing glyphs) + companion millisecond-accurate .srt tracks
- Evergreen copy, cards, thumbnails & upload metadata (assumes live GeoLibre Plugin
  Manager / Catalog at plugins.geolibre.app/catalog/geolibre-corestack/ + GitHub,
  no version numbers or hardcoded block/state counts)
- All 8 live WebGL animations + crisp HD UI/DPR plates + copyright-free ambient bed
- Auto-generated YOUTUBE_UPLOAD_PACK.md with exact real chapter timestamps

Usage:
  uv run --with edge-tts --with imageio-ffmpeg --with pillow --with cairosvg --with numpy \
      python3 scripts/build_youtube_tutorial.py \
      --out-dir /home/kamit/core-stack/core-stack-backend/outputs/youtube_tutorial_geolibre
"""

from __future__ import annotations

import argparse
import asyncio
import io
import math
import re
import shutil
import subprocess
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cairosvg
import edge_tts
import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent
MEDIA_DIR = REPO_ROOT / "docs" / "tutorial" / "media"
BRAND_BADGE_SVG = REPO_ROOT / "assets" / "brand" / "corestack_logo_badge.svg"

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

WIDTH = 1920
HEIGHT = 1080
FPS = 30


# ---------------------------------------------------------------------------
# Fonts (Latin + Devanagari with HarfBuzz/raqm shaping)
# ---------------------------------------------------------------------------
def _find_font(candidates: List[Tuple[str, int]], size: int) -> ImageFont.FreeTypeFont:
    for path_str, idx in candidates:
        p = Path(path_str)
        if p.is_file():
            try:
                return ImageFont.truetype(str(p), size=size, index=idx)
            except Exception:
                continue
    return ImageFont.load_default()


def get_font(lang: str, size: int, bold: bool = False, mono: bool = False) -> ImageFont.FreeTypeFont:
    if mono:
        return _find_font(
            [
                ("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf", 0),
                ("/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf", 0),
            ],
            size,
        )
    if lang == "hi":
        return _find_font(
            [
                ("/mnt/c/Windows/Fonts/Nirmala.ttc", 1 if bold else 0),
                ("/mnt/c/Windows/Fonts/mangalb.ttf" if bold else "/mnt/c/Windows/Fonts/mangal.ttf", 0),
                ("/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf" if bold else "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf", 0),
            ],
            size,
        )
    return _find_font(
        [
            ("/mnt/c/Windows/Fonts/segoeuib.ttf" if bold else "/mnt/c/Windows/Fonts/segoeui.ttf", 0),
            ("/usr/share/fonts/truetype/ubuntu/Ubuntu-B.ttf" if bold else "/usr/share/fonts/truetype/ubuntu/Ubuntu-R.ttf", 0),
            ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 0),
        ],
        size,
    )


def _render_svg_rgba(svg_path: Path, size: int) -> Image.Image:
    raw = cairosvg.svg2png(url=str(svg_path), output_width=size, output_height=size)
    return Image.open(io.BytesIO(raw)).convert("RGBA")


# ---------------------------------------------------------------------------
# Evergreen Dual-Language Storyboard (13 Beats -> 7 YouTube Chapters)
# Note: Avoid U+2192 (→) and U+0394 (Δ) in pill_hi strings because Nirmala UI lacks those glyphs.
# ---------------------------------------------------------------------------
@dataclass
class BeatSpec:
    beat_id: str
    chapter_idx: int
    chapter_en: str
    chapter_hi: str
    pill_en: str
    pill_hi: str
    visual_kind: str  # "hook_reel_then_intro", "animated_mosaic", "card_install", "still_pair", "still_single", "clip", "clip_pair", "still_then_outro"
    sources: List[str]
    loop_clip: bool
    narration_en: str
    narration_hi: str


BEATS: List[BeatSpec] = [
    BeatSpec(
        beat_id="01_intro",
        chapter_idx=1,
        chapter_en="Introducing CoRE Stack Explorer for GeoLibre",
        chapter_hi="परिचय: जियोलिब्रे में कोर स्टैक एक्सप्लोरर",
        pill_en="GEOLIBRE · LIVE 3D WATERSHED PREVIEW",
        pill_hi="जियोलिब्रे · लाइव 3D वॉटरशेड झलक",
        visual_kind="hook_reel_then_intro",
        sources=[
            "anim_08_3d_choropleth_orbit.mp4",
            "anim_07_3d_groundwater_deltag_cycle.mp4",
            "anim_04_fortnightly_3d_extrusion_cycle.mp4",
            "anim_01_live_60fps_water_flow.mp4",
            "anim_05_waterbodies_kharif_rabi_zaid_cycle.mp4",
            "anim_06_lulc_swipe_compare.mp4",
        ],
        loop_clip=False,
        narration_en=(
            "Namaste and welcome! What if anyone — a watershed planner, researcher, or Gram Sabha facilitator — "
            "could open a web browser with zero GIS installation, zero API keys, and watch an Indian tehsil come alive in 3D: "
            "orbiting extruded watershed skylines, watching crimson groundwater overdraft flip into cobalt monsoon recharge, "
            "streaming sixty-FPS water currents downhill, swiping ten-meter crop changes across years, and exporting a printable watershed DPR in minutes? "
            "Meet CoRE Stack Explorer for GeoLibre — a free, open-source plugin built for browser-first watershed planning across India."
        ),
        narration_hi=(
            "नमस्ते और स्वागत है! सोचिए अगर कोई भी वॉटरशेड प्लानर, शोधकर्ता या ग्राम सभा प्रतिनिधि बिना किसी भारी जी-आई-एस सॉफ्टवेयर "
            "या ए-पी-आई कुंजी के सीधे अपने वेब ब्राउज़र में पूरे एक भारतीय ब्लॉक को थ्री-डी में लाइव देख सके — "
            "उभरे हुए वॉटरशेड स्काईलाइन के चारों ओर घूमना, भूजल गिरावट को मानसूनी रिचार्ज में बदलते देखना, "
            "साठ एफ-पी-एस पर बहती जलधाराएँ देखना, कई वर्षों के फसल बदलाव को स्वाइप करना और कुछ ही मिनटों में ग्राम सभा डी-पी-आर रिपोर्ट तैयार करना! "
            "मिलिए जियोलिब्रे के लिए कोर स्टैक एक्सप्लोरर से — भारत में ब्राउज़र-आधारित वॉटरशेड प्लानिंग के लिए एक मुफ्त और ओपन-सोर्स प्लगइन।"
        ),
    ),
    BeatSpec(
        beat_id="02_highlights_mosaic",
        chapter_idx=1,
        chapter_en="Introducing CoRE Stack Explorer for GeoLibre",
        chapter_hi="परिचय: जियोलिब्रे में कोर स्टैक एक्सप्लोरर",
        pill_en="",
        pill_hi="",
        visual_kind="animated_mosaic",
        sources=[
            "anim_08_3d_choropleth_orbit.mp4",
            "anim_07_3d_groundwater_deltag_cycle.mp4",
            "anim_01_live_60fps_water_flow.mp4",
            "anim_06_lulc_swipe_compare.mp4",
        ],
        loop_clip=True,
        narration_en=(
            "Everything you will see in this tutorial is captured live inside GeoLibre Web using real open CoRE Stack data "
            "for Masalia Block in Dumka District, Jharkhand — covering sixty-seven micro-watersheds, over thirteen hundred village ponds, "
            "and nearly a decade of satellite and hydrological observations, without any tedious setup or writing code."
        ),
        narration_hi=(
            "इस ट्यूटोरियल में आप जो भी देखेंगे, वह सब झारखंड के दुमका ज़िले के मासलिया ब्लॉक के वास्तविक ओपन कोर स्टैक डेटा पर "
            "जियोलिब्रे वेब के अंदर लाइव रिकॉर्ड किया गया है — जिसमें सड़सठ माइक्रो-वॉटरशेड, तेरह सौ से ज़्यादा गाँव के तालाब "
            "और लगभग एक दशक का सैटेलाइट व जल-संतुलन डेटा शामिल है, बिना किसी झंझट वाले सेटअप या कोडिंग के।"
        ),
    ),
    BeatSpec(
        beat_id="03_install",
        chapter_idx=2,
        chapter_en="1-Click Install in GeoLibre Web & Desktop",
        chapter_hi="जियोलिब्रे वेब और डेस्कटॉप में 1-क्लिक इंस्टॉलेशन",
        pill_en="",
        pill_hi="",
        visual_kind="card_install",
        sources=["02_explorer_overview_and_bundles.png"],
        loop_clip=False,
        narration_en=(
            "Getting started takes just seconds in GeoLibre Web or GeoLibre Desktop. "
            "Open web dot geolibre dot app, go to Settings and Manage Plugins, search for CoRE Stack Explorer "
            "in the official GeoLibre Plugins Catalog, and click Install. "
            "You can also launch it via a direct shareable web link, or install the latest ZIP anytime from our GitHub repository "
            "through Install from file. Once enabled, one click in the Plugins menu opens the CoRE Stack Explorer workbench right beside your map."
        ),
        narration_hi=(
            "जियोलिब्रे वेब या डेस्कटॉप में इसे शुरू करने में बस कुछ सेकंड लगते हैं। "
            "वेब डॉट जियोलिब्रे डॉट ऐप खोलें, सेटिंग्स में मैनेज प्लगइन्स पर जाएँ, ऑफिशियल जियोलिब्रे प्लगइन कैटलॉग में कोर स्टैक एक्सप्लोरर खोजें "
            "और इंस्टॉल पर क्लिक करें। आप इसे सीधे शेयर किए जा सकने वाले वेब लिंक से भी खोल सकते हैं, "
            "या हमारी गिटहब रिपॉज़िटरी से लेटेस्ट ज़िप डाउनलोड करके इंस्टॉल फ्रॉम फाइल से जोड़ सकते हैं। "
            "एक क्लिक में प्लगइन्स मेन्यू से कोर स्टैक एक्सप्लोरर वर्कबेंच आपके मैप के साथ खुल जाता है।"
        ),
    ),
    BeatSpec(
        beat_id="04_explore_bundles",
        chapter_idx=3,
        chapter_en="Precomputed CoRE Stack Datasets, 9-Script Search & Guided NRM Bundles",
        chapter_hi="कोर स्टैक प्री-कंप्यूटेड डेटासेट, 9-लिपि सर्च और गाइडेड एनआरएम बंडल",
        pill_en="CH 3 · CORE STACK DATASETS & GUIDED NRM BUNDLES",
        pill_hi="अध्याय 3 · कोर स्टैक डेटासेट और गाइडेड एनआरएम बंडल",
        visual_kind="still_pair",
        sources=[
            "02_explorer_overview_and_bundles.png",
            "03_styled_watershed_layers.png",
        ],
        loop_clip=False,
        narration_en=(
            "In the Explore tab, the plugin connects straight to all precomputed, rich geospatial datasets from CoRE Stack across Indian tehsils — "
            "with fast nine-script Indian phonetic fuzzy search so you can type place names in English or regional scripts, "
            "or click Sync View to snap right to the block on your screen. "
            "Pick any of the six Guided NRM Methodology Bundles — from Know Your Landscape and CLART water structures to drought, tree restoration, "
            "soil health, and SHRUG socio-environmental overlays — preview exact On-Map, Cached, and Fetch counts, "
            "and load vivid thirty-meter CLART recharge maps stacked cleanly underneath drainage lines and village ponds."
        ),
        narration_hi=(
            "एक्सप्लोर टैब में यह प्लगइन पूरे भारत के तहसीलों के लिए कोर स्टैक के सभी प्री-कंप्यूटेड और समृद्ध जियोस्पेशियल डेटासेट से सीधे जुड़ जाता है। "
            "नौ भारतीय भाषाओं में फज़ी सर्च से आप अंग्रेज़ी या अपनी क्षेत्रीय भाषा में किसी भी ब्लॉक को खोज सकते हैं, "
            "या सिंक व्यू दबाकर सीधे मैप पर दिख रहे ब्लॉक पर पहुँच सकते हैं। "
            "छह गाइडेड एन-आर-एम बंडल में से चुनें, लोड करने से पहले साफ़ मैनिफेस्ट देखें, "
            "और तीस मीटर क्लार्ट भूजल रिचार्ज मैप को जलधाराओं व तालाबों के नीचे बिल्कुल व्यवस्थित रूप में लोड करें।"
        ),
    ),
    BeatSpec(
        beat_id="05_inspect",
        chapter_idx=4,
        chapter_en="Click-to-Inspect: Universal Codes, Site Meaning & 2017–2024 LULC Trajectory",
        chapter_hi="क्लिक-टू-इंस्पेक्ट: प्लस कोड, डिजीपिन, साइट अर्थ और फसल बदलाव",
        pill_en="CH 4 · CLICK-TO-INSPECT & 2017–2024 LULC TRAJECTORY",
        pill_hi="अध्याय 4 · क्लिक-टू-इंस्पेक्ट और 2017-2024 फसल बदलाव",
        visual_kind="still_single",
        sources=["04_click_inspect_meaning_and_lulc_trajectory.png"],
        loop_clip=False,
        narration_en=(
            "Switch to the Inspect tab and click anywhere on the map. "
            "Instantly you get the site's universal spatial identity — Open Location Plus Code, official India Post DIGIPIN, "
            "CoRE Stack entity handle, and local UTM zone — alongside clear CLART groundwater recharge guidance, decoded water budgets, "
            "and an eight-year ten-meter IndiaSAT land-use trajectory strip showing how cropping patterns shifted on that exact pixel "
            "from twenty-seventeen to twenty-twenty-four — without any cleaning or calculations on your part."
        ),
        narration_hi=(
            "इंस्पेक्ट टैब में जाकर मैप पर कहीं भी क्लिक करें। "
            "तुरंत आपको उस स्थान की सार्वभौमिक पहचान — प्लस कोड, इंडिया पोस्ट डिजीपिन, कोर स्टैक हैंडल और लोकल यू-टी-एम ज़ोन — "
            "के साथ क्लार्ट जल संरचना सुझाव, सरल जल-संतुलन सारांश और दो हज़ार सत्रह से चौबीस तक का आठ-वर्षीय दस-मीटर फसल बदलाव ग्राफ मिल जाता है — "
            "बिना किसी डेटा क्लीनिंग या मैनुअल गणना के।"
        ),
    ),
    BeatSpec(
        beat_id="06_live_60fps_flow",
        chapter_idx=5,
        chapter_en="60 FPS GPU Water Flow, Hover-Synced Raindrop Profile & MWS Gates",
        chapter_hi="60 FPS जल प्रवाह, होवर-सिंक रेनड्रॉप प्रोफ़ाइल और MWS द्वार",
        pill_en="CH 5 · 60 FPS GPU WATER CURRENTS (STREAMS, RIVERS & CANAL)",
        pill_hi="अध्याय 5 · 60 FPS लाइव जल प्रवाह (नदियाँ, नाले और नहर)",
        visual_kind="clip",
        sources=["anim_01_live_60fps_water_flow.mp4"],
        loop_clip=True,
        narration_en=(
            "Now step into Flow and Time. Load Masalia's drainage network, major rivers, and the violet Mayurakshi Left Bank Canal — "
            "automatically oriented strictly downhill against the thirty-meter DEM — and watch sixty-FPS GPU water droplets glide live "
            "across the WebGL map with adjustable speed and opacity controls."
        ),
        narration_hi=(
            "अब फ्लो एंड टाइम टैब में आइए। तीस मीटर डिजिटल एलिवेशन मॉडल के आधार पर मासलिया की सभी जलधाराएँ, प्रमुख नदियाँ "
            "और बैंगनी मयूरक्षी नहर अपने-आप ढलान की दिशा में संरेखित हो जाती हैं — "
            "और वेब-जी-एल मैप पर साठ एफ-पी-एस की रफ़्तार से पानी की बूँदें लाइव बहती हुई दिखती हैं, जिन्हें आप अपनी गति के अनुसार नियंत्रित कर सकते हैं।"
        ),
    ),
    BeatSpec(
        beat_id="07_raindrop_profile",
        chapter_idx=5,
        chapter_en="60 FPS GPU Water Flow, Hover-Synced Raindrop Profile & MWS Gates",
        chapter_hi="60 FPS जल प्रवाह, होवर-सिंक रेनड्रॉप प्रोफ़ाइल और MWS द्वार",
        pill_en="CH 5 · DEM RAINDROP TRACER & HOVER-SYNCED ELEVATION PROFILE",
        pill_hi="अध्याय 5 · रेनड्रॉप ट्रेसर और होवर-सिंक ऊँचाई प्रोफ़ाइल",
        visual_kind="clip",
        sources=["anim_02_raindrop_hover_profile_sync.mp4"],
        loop_clip=True,
        narration_en=(
            "Click Drop Raindrop on Map and click any hillslope to trace water downhill over thirty-three kilometers "
            "from overland terrain into mapped Strahler streams and river outlets. "
            "Even better, sweep your cursor across the SVG elevation profile inside the draggable Floating Studio — "
            "and watch the synchronized yellow marker glide in real time along the exact flow path on your map."
        ),
        narration_hi=(
            "ड्रॉप रेनड्रॉप चुनें और किसी भी ढलान पर क्लिक करें — यह पानी की एक बूँद का रास्ता तैंतीस किलोमीटर तक "
            "पहाड़ी ढलान से नालों और नदी के मुहाने तक ट्रेस कर देता है। "
            "और सबसे खास बात: फ्लोटिंग स्टूडियो में ऊँचाई प्रोफ़ाइल चार्ट पर कर्सर घुमाते ही मैप पर पीला मार्कर ठीक उसी बहाव मार्ग पर साथ-साथ चलता हुआ दिखाई देता है।"
        ),
    ),
    BeatSpec(
        beat_id="08_mws_gates",
        chapter_idx=5,
        chapter_en="60 FPS GPU Water Flow, Hover-Synced Raindrop Profile & MWS Gates",
        chapter_hi="60 FPS जल प्रवाह, होवर-सिंक रेनड्रॉप प्रोफ़ाइल और MWS द्वार",
        pill_en="CH 5 · CLICK ANY MWS — ENTRY & EXIT POUR GATES",
        pill_hi="अध्याय 5 · किसी भी MWS के प्रवेश व निकास द्वार",
        visual_kind="still_single",
        sources=["07_mws_inflow_outflow_cascade_gates.png"],
        loop_clip=False,
        narration_en=(
            "Need ridge-to-valley clarity for a specific village catchment? Click any micro-watershed on the map to map its entire hydrological cascade — "
            "showing all upstream feeding micro-watersheds, sixty-four cyan inflow entry gates, internal streams and rivers, "
            "sixty-one red outflow pour points, and receiving downstream catchments in one clear view."
        ),
        narration_hi=(
            "किसी खास गाँव के जलग्रहण क्षेत्र को रिज-टू-वैली समझना है? मैप पर किसी भी माइक्रो-वॉटरशेड पर क्लिक करें — "
            "तुरंत उसके ऊपरी जलग्रहण क्षेत्र, चौंसठ सियान प्रवेश द्वार, भीतरी नदियाँ व नाले, "
            "इकसठ लाल निकास बिंदु और निचले प्रभावित क्षेत्र एक साफ़ नक्शे पर दिखाई दे जाते हैं।"
        ),
    ),
    BeatSpec(
        beat_id="09_runoff_2d_to_3d",
        chapter_idx=6,
        chapter_en="3D Water Balance, 3D Orbital Skylines, Village Ponds & LULC Swipe",
        chapter_hi="3D जल संतुलन, 3D ऑर्बिटल स्काईलाइन, गाँव के तालाब और LULC स्वाइप",
        pill_en="CH 6 · 2D & 3D EXTRUDED FORTNIGHTLY MONSOON RUNOFF",
        pill_hi="अध्याय 6 · 2D व 3D पाक्षिक मानसूनी सतही बहाव",
        visual_kind="clip_pair",
        sources=[
            "anim_03_fortnightly_water_balance_runoff.mp4",
            "anim_04_fortnightly_3d_extrusion_cycle.mp4",
        ],
        loop_clip=True,
        narration_en=(
            "Now see where GeoLibre's WebGL 3D engine truly shines. Animate fortnightly Surface Runoff across all sixty-five micro-watersheds in crisp 2D, "
            "then switch 3D Bars ON at a fifty-eight-degree pitch — and watch flat dry catchments erupt into towering cobalt monsoon runoff skyscrapers "
            "synced directly to the clickable Floating Studio hydrograph and GeoLibre's native Time Slider."
        ),
        narration_hi=(
            "अब देखिए जियोलिब्रे का थ्री-डी वेब-जी-एल इंजन क्या कमाल करता है। पहले पैंसठ माइक्रो-वॉटरशेड में पाक्षिक सतही बहाव को साफ़ टू-डी में चलते हुए देखें, "
            "फिर थ्री-डी बार्स चालू करें — और अट्टावन डिग्री के कोण पर सूखे मैदानों को मानसूनी बहाव के ऊँचे नीले टावरों में उभरते हुए देखें, "
            "जो फ्लोटिंग स्टूडियो के क्लिकेबल ग्राफ और टाइम स्लाइडर से सीधे जुड़े रहते हैं।"
        ),
    ),
    BeatSpec(
        beat_id="10_3d_deltag_and_orbit",
        chapter_idx=6,
        chapter_en="3D Water Balance, 3D Orbital Skylines, Village Ponds & LULC Swipe",
        chapter_hi="3D जल संतुलन, 3D ऑर्बिटल स्काईलाइन, गाँव के तालाब और LULC स्वाइप",
        pill_en="CH 6 · 3D GROUNDWATER DELTAG & 3D CHOROPLETH ORBIT",
        pill_hi="अध्याय 6 · 3D भूजल DeltaG और 3D ऑर्बिटल स्काईलाइन",
        visual_kind="clip_pair",
        sources=[
            "anim_07_3d_groundwater_deltag_cycle.mp4",
            "anim_08_3d_choropleth_orbit.mp4",
        ],
        loop_clip=True,
        narration_en=(
            "Switch to Fortnightly Groundwater Delta-G in 3D to witness aquifer balance come alive: "
            "heavy dry-season pumping spikes into vivid crimson overdraft walls, winter Rabi irrigation glows amber along active corridors, "
            "and peak monsoon rains transform the entire tehsil into towering cobalt groundwater recharge peaks. "
            "You can also extrude any watershed indicator — like rainfed single-Kharif vulnerability — and orbit smoothly around the entire 3D block skyline."
        ),
        narration_hi=(
            "थ्री-डी में पाक्षिक भूजल डेल्टा-जी चुनते ही भूजल संतुलन जीवंत हो उठता है: "
            "गर्मियों में अधिक दोहन गहरी लाल दीवारों की तरह उभरता है, सर्दियों की रबी सिंचाई नारंगी रंग में दिखती है, "
            "और मानसूनी बारिश में पूरा ब्लॉक नीले रिचार्ज टावरों में बदल जाता है। "
            "इसी तरह आप किसी भी इंडिकेटर — जैसे एकल-खरीफ़ फसल संवेदनशीलता — को थ्री-डी में उभारकर पूरे ब्लॉक के चारों ओर घुमाकर देख सकते हैं।"
        ),
    ),
    BeatSpec(
        beat_id="11_ponds_and_lulc_swipe",
        chapter_idx=6,
        chapter_en="3D Water Balance, 3D Orbital Skylines, Village Ponds & LULC Swipe",
        chapter_hi="3D जल संतुलन, 3D ऑर्बिटल स्काईलाइन, गाँव के तालाब और LULC स्वाइप",
        pill_en="CH 6 · 1,311 SEASONAL PONDS & 1-CLICK LULC SPLIT-SWIPE",
        pill_hi="अध्याय 6 · 1,311 गाँव के तालाब और 1-क्लिक LULC स्प्लिट-स्वाइप",
        visual_kind="clip_pair",
        sources=[
            "anim_05_waterbodies_kharif_rabi_zaid_cycle.mp4",
            "anim_06_lulc_swipe_compare.mp4",
        ],
        loop_clip=True,
        narration_en=(
            "Next, watch over thirteen hundred village ponds and the Massanjor reservoir fill deep navy during Kharif monsoon, "
            "recede in winter Rabi, and dry to amber beds in summer Zaid — paired with live brimming, wet, and dry pond counters. "
            "Then hit one single button — Split-Swipe — to drag GeoLibre's vertical comparison curtain directly across ten-meter IndiaSAT land use "
            "from twenty-seventeen versus twenty-twenty-four, revealing seven years of cropping shifts in one smooth gesture."
        ),
        narration_hi=(
            "इसके बाद तेरह सौ से अधिक गाँव के तालाबों और मसानजोर जलाशय को खरीफ़ में गहरे नीले भरते, रबी में घटते और ज़ायद में सूखते हुए देखें — "
            "नीचे लाइव तालाब गिनती चार्ट के साथ। फिर बस एक बटन — स्प्लिट-स्वाइप — दबाएँ और जियोलिब्रे के वर्टिकल पर्दे को खींचकर "
            "दो हज़ार सत्रह और चौबीस के दस-मीटर इंडियासैट फसल मानचित्र की सीधी तुलना करें।"
        ),
    ),
    BeatSpec(
        beat_id="12_stress_nrm_suitability",
        chapter_idx=7,
        chapter_en="Stress Diagnostics, 5-Model NRM Suitability, AI Tools & A4 DPR",
        chapter_hi="स्ट्रेस डायग्नोस्टिक, 5-मॉडल एनआरएम उपयुक्तता, AI टूल और ग्राम सभा DPR",
        pill_en="CH 7 · STRESS SCORING, HISTOGRAMS & 5-MODEL NRM SUITABILITY",
        pill_hi="अध्याय 7 · स्ट्रेस स्कोरिंग, हिस्टोग्राम और 5-मॉडल एनआरएम उपयुक्तता",
        visual_kind="still_pair",
        sources=[
            "11_watershed_stress_diagnostic_and_indicator_explorer.png",
            "12_nrm_suitability_and_aoi_breakdown.png",
        ],
        loop_clip=False,
        narration_en=(
            "Finally, open Analyze and DPR to move seamlessly from insight to action. "
            "Score every micro-watershed across groundwater decline, drought, single-Kharif risk, and pond rejuvenation, "
            "explore twelve-bin histograms and Top-Five leaderboards on any indicator, compute exact CLART and LULC hectare breakdowns, "
            "and map candidate zones across all five NRM suitability models — Check Dams, Percolation Tanks, Farm Ponds, "
            "Contour Trenches, and Custom two-raster CLART-by-Slope rules."
        ),
        narration_hi=(
            "अब एनालाइज़ एंड डी-पी-आर टैब में इन जानकारियों को सीधे कार्य-योजना में बदलें। "
            "सभी सड़सठ माइक्रो-वॉटरशेड को भूजल गिरावट, सूखे और तालाब जीर्णोद्धार के आधार पर स्कोर करें, "
            "किसी भी इंडिकेटर पर हिस्टोग्राम और टॉप-फाइव तालिका देखें, क्लार्ट व फसल क्षेत्रफल का सटीक हेक्टेयर ब्योरा निकालें, "
            "और चेक डैम, परकोलेशन टैंक, फार्म पॉन्ड, कंटूर ट्रेंच व कस्टम क्लार्ट-ढलान नियमों के लिए उपयुक्त स्थल मैप करें।"
        ),
    ),
    BeatSpec(
        beat_id="13_dpr_ai_deeplinks_outro",
        chapter_idx=7,
        chapter_en="Stress Diagnostics, 5-Model NRM Suitability, AI Tools & A4 DPR",
        chapter_hi="स्ट्रेस डायग्नोस्टिक, 5-मॉडल एनआरएम उपयुक्तता, AI टूल और ग्राम सभा DPR",
        pill_en="CH 7 · A4 GRAM SABHA DPR, 8 AI TOOLS & SHAREABLE DEEP LINKS",
        pill_hi="अध्याय 7 · ग्राम सभा A4 DPR, 8 AI टूल और डीप लिंक",
        visual_kind="still_then_outro",
        sources=["13_gram_sabha_dpr_html_report.png"],
        loop_clip=False,
        narration_en=(
            "With one click, export a clean printable A4 Gram Sabha DPR HTML report and spreadsheet-ready CSV tables — "
            "complete with universal Plus Codes, DIGIPINs, and CoRE Stack handles. "
            "GeoLibre's AI Assistant also unlocks eight built-in CoRE Stack tools, and you can share any live watershed view "
            "with colleagues using a single deep-link URL. All links and real Masalia sample reports are in the description below — "
            "open GeoLibre Web today, install CoRE Stack Explorer free, and tell us in the comments which watershed you explored!"
        ),
        narration_hi=(
            "सिर्फ़ एक क्लिक में ग्राम सभा बैठकों के लिए तैयार प्रिंटेबल ए-फोर एच-टी-एम-एल डी-पी-आर रिपोर्ट और सी-एस-वी तालिकाएँ एक्सपोर्ट करें — "
            "प्लस कोड, डिजीपिन और कोर स्टैक हैंडल के साथ। साथ ही जियोलिब्रे ए-आई असिस्टेंट में आठ कोर स्टैक टूल मिल जाते हैं, "
            "और आप एक ही डीप-लिंक यू-आर-एल से पूरा लाइव मैप किसी भी साथी के साथ शेयर कर सकते हैं। "
            "सभी लिंक और मासलिया के सैंपल रिपोर्ट नीचे डिस्क्रिप्शन में हैं — आज ही जियोलिब्रे वेब खोलें, "
            "कोर स्टैक एक्सप्लोरर मुफ्त इंस्टॉल करें और कमेंट में बताएँ कि आपने किस ब्लॉक का अध्ययन किया!"
        ),
    ),
]


# ---------------------------------------------------------------------------
# Branded Evergreen Graphic Card, Overlay & Thumbnail Renderers (EN & HI)
# ---------------------------------------------------------------------------
def _draw_gradient_bg(w: int, h: int, top_rgb=(11, 27, 45), bot_rgb=(15, 76, 92)) -> Image.Image:
    y = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, w, dtype=np.float32)[None, :]
    t = np.clip(0.75 * y + 0.25 * x, 0.0, 1.0)
    arr = np.zeros((h, w, 3), dtype=np.uint8)
    for c in range(3):
        arr[:, :, c] = np.clip(top_rgb[c] * (1.0 - t) + bot_rgb[c] * t, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, mode="RGB")


def _draw_rounded_box(
    draw: ImageDraw.ImageDraw,
    xy: Tuple[int, int, int, int],
    radius: int,
    fill: Optional[Tuple[int, ...]],
    outline: Optional[Tuple[int, ...]] = None,
    width: int = 2,
) -> None:
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)


def _wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_w: int) -> List[str]:
    words = text.split()
    lines: List[str] = []
    cur = ""
    for w in words:
        cand = f"{cur} {w}".strip()
        bbox = draw.textbbox((0, 0), cand, font=font)
        if bbox[2] - bbox[0] <= max_w or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def _wrap_balanced(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_w: int) -> List[str]:
    bb = draw.textbbox((0, 0), text, font=font)
    if (bb[2] - bb[0]) <= max_w:
        return [text]
    words = text.split()
    if len(words) <= 2:
        return _wrap_text(draw, text, font, max_w)
    best_split = None
    best_score = 10**9
    for k in range(1, len(words)):
        l1 = " ".join(words[:k])
        l2 = " ".join(words[k:])
        w1 = draw.textbbox((0, 0), l1, font=font)[2]
        w2 = draw.textbbox((0, 0), l2, font=font)[2]
        if w1 <= max_w and w2 <= max_w:
            score = abs(w1 - w2)
            if score < best_score:
                best_score = score
                best_split = [l1, l2]
    return best_split if best_split is not None else _wrap_text(draw, text, font, max_w)


def render_intro_card(lang: str, out_path: Path) -> None:
    bg = _draw_gradient_bg(WIDTH, HEIGHT, (10, 22, 40), (13, 82, 92)).convert("RGBA")
    # Subtle faded 3D watershed skyline behind right side of card
    plate = Image.open(MEDIA_DIR / "15_3d_indicator_choropleth_orbit.png").convert("RGBA")
    pw_s, ph_s = plate.size
    plate = plate.crop((int(pw_s * 0.23), int(ph_s * 0.12), int(pw_s * 0.72), int(ph_s * 0.92))).resize((840, 680), Image.Resampling.LANCZOS)
    mask = Image.new("L", plate.size, 50)
    bg.paste(plate, (WIDTH - 930, 195), mask)

    ov = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    _draw_rounded_box(od, (90, 95, WIDTH - 90, HEIGHT - 95), 34, fill=(10, 20, 36, 215), outline=(20, 184, 166, 175), width=3)
    od.rounded_rectangle((90, HEIGHT - 109, WIDTH - 90, HEIGHT - 95), radius=8, fill=(217, 119, 6, 255))
    bg = Image.alpha_composite(bg, ov)

    logo = _render_svg_rgba(BRAND_BADGE_SVG, 210)
    bg.alpha_composite(logo, (165, 165))

    d = ImageDraw.Draw(bg)
    f_pill = get_font(lang, 26, bold=True)
    f_title = get_font(lang, 68 if lang == "en" else 60, bold=True)
    f_sub = get_font(lang, 34 if lang == "en" else 31, bold=False)
    f_chip = get_font(lang, 23, bold=True)

    pill_txt = "FREE & OPEN-SOURCE GEOLIBRE PLUGIN" if lang == "en" else "निःशुल्क ओपन-सोर्स जियोलिब्रे प्लगइन"
    bb_p = d.textbbox((0, 0), pill_txt, font=f_pill)
    pw = (bb_p[2] - bb_p[0]) + 56
    _draw_rounded_box(d, (415, 185, 415 + pw, 240), 26, fill=(15, 118, 110, 245))
    d.text((443, 196), pill_txt, font=f_pill, fill=(255, 255, 255))

    title = "CoRE Stack Explorer for GeoLibre" if lang == "en" else "जियोलिब्रे में कोर स्टैक एक्सप्लोरर"
    d.text((415, 262), title, font=f_title, fill=(248, 250, 252))

    subtitle = (
        "3D Extruded Water Balance, 60 FPS GPU Flowing Currents, Hover-Synced Raindrop Profiles, "
        "10m LULC Split-Swipe, 8 AI Tools & A4 Gram Sabha DPRs — 100% Inside Your Browser"
        if lang == "en"
        else "3D जल संतुलन, 60 FPS लाइव जल प्रवाह, होवर-सिंक रेनड्रॉप प्रोफ़ाइल, 10m फसल स्प्लिट-स्वाइप, "
        "8 AI टूल और ग्राम सभा A4 DPR रिपोर्ट — सीधे आपके वेब ब्राउज़र में!"
    )
    y_cur = 420
    for ln in _wrap_text(d, subtitle, f_sub, 1520):
        d.text((170, y_cur), ln, font=f_sub, fill=(203, 213, 225))
        y_cur += 54

    chips = (
        ["Zero GIS Install", "WebGL 3D & 60 FPS Flow", "Precomputed India Data", "8 AI Assistant Tools", "AGPL-3.0 · CC-BY-4.0"]
        if lang == "en"
        else ["बिना GIS इंस्टॉल", "WebGL 3D व 60 FPS प्रवाह", "प्री-कंप्यूटेड भारतीय डेटा", "8 AI असिस्टेंट टूल", "AGPL-3.0 · CC-BY-4.0"]
    )
    cx, cy = 170, 625
    for ch in chips:
        bb = d.textbbox((0, 0), ch, font=f_chip)
        tw = (bb[2] - bb[0]) + 40
        if cx + tw > WIDTH - 160:
            cx = 170
            cy += 64
        _draw_rounded_box(d, (cx, cy, cx + tw, cy + 50), 24, fill=(30, 41, 59, 245), outline=(56, 189, 248, 175), width=2)
        d.text((cx + 20, cy + 10), ch, font=f_chip, fill=(224, 242, 254))
        cx += tw + 16

    foot_txt = (
        "Live Demo: Masalia Block, Dumka, Jharkhand   |   plugins.geolibre.app/catalog/geolibre-corestack/   |   core-stack.org"
        if lang == "en"
        else "लाइव डेमो: मासलिया ब्लॉक, दुमका, झारखंड   |   plugins.geolibre.app/catalog/geolibre-corestack/   |   core-stack.org"
    )
    d.text((170, 880), foot_txt, font=get_font(lang, 22, bold=False), fill=(148, 163, 184))
    bg.convert("RGB").save(str(out_path))


MOSAIC_SLOTS = [
    (70, 98, 865, 412),
    (985, 98, 865, 412),
    (70, 528, 865, 412),
    (985, 528, 865, 412),
]


def render_mosaic_frame_overlay(lang: str, out_path: Path) -> None:
    """Create a 1920x1080 RGBA frame with 4 transparent windows + dedicated bottom subtitle gutter."""
    bg = _draw_gradient_bg(WIDTH, HEIGHT, (15, 23, 42), (17, 56, 68)).convert("RGBA")
    arr = np.array(bg)
    for sx, sy, sw, sh in MOSAIC_SLOTS:
        arr[sy : sy + sh, sx : sx + sw, 3] = 0
    bg = Image.fromarray(arr, mode="RGBA")
    d = ImageDraw.Draw(bg, "RGBA")

    f_hdr = get_font(lang, 34 if lang == "en" else 31, bold=True)
    f_lbl = get_font(lang, 23, bold=True)
    hdr = (
        "Live Inside GeoLibre Web — Masalia Block, Dumka, Jharkhand (67 Micro-Watersheds · 1,311 Ponds)"
        if lang == "en"
        else "जियोलिब्रे वेब में लाइव — मासलिया ब्लॉक, दुमका, झारखंड (67 माइक्रो-वॉटरशेड · 1,311 तालाब)"
    )
    d.text((70, 34), hdr, font=f_hdr, fill=(248, 250, 252, 255))

    labels = (
        [
            "1. 3D Extruded Indicator Skyline & Orbit",
            "2. 3D Groundwater DeltaG (Overdraft to Recharge)",
            "3. Live 60 FPS GPU Flowing Water Currents",
            "4. 1-Click 10m LULC Split-Swipe (2017 vs 2024)",
        ]
        if lang == "en"
        else [
            "1. 3D उभरा हुआ इंडिकेटर स्काईलाइन और ऑर्बिट",
            "2. 3D भूजल DeltaG (दोहन से मानसून रिचार्ज)",
            "3. 60 FPS लाइव बहती जलधाराएँ व मयूरक्षी नहर",
            "4. 1-क्लिक 10m फसल स्प्लिट-स्वाइप (2017 बनाम 2024)",
        ]
    )
    accents = [(220, 38, 38), (37, 99, 235), (8, 145, 178), (22, 163, 74)]
    for (sx, sy, sw, sh), lbl, acc in zip(MOSAIC_SLOTS, labels, accents):
        d.rounded_rectangle((sx, sy, sx + sw, sy + sh), radius=12, fill=None, outline=(*acc, 255), width=5)
        d.rounded_rectangle((sx + 14, sy + sh - 52, sx + sw - 14, sy + sh - 10), radius=10, fill=(15, 23, 42, 232), outline=(*acc, 225), width=2)
        d.text((sx + 28, sy + sh - 45), lbl, font=f_lbl, fill=(248, 250, 252, 255))
    bg.save(str(out_path))


def render_install_card(lang: str, out_path: Path) -> None:
    bg = _draw_gradient_bg(WIDTH, HEIGHT, (11, 25, 44), (15, 72, 88)).convert("RGBA")
    logo = _render_svg_rgba(BRAND_BADGE_SVG, 110)
    bg.alpha_composite(logo, (85, 58))
    d = ImageDraw.Draw(bg)

    f_title = get_font(lang, 54 if lang == "en" else 48, bold=True)
    f_sub = get_font(lang, 27, bold=False)
    f_card_t = get_font(lang, 27 if lang == "en" else 26, bold=True)
    f_body = get_font(lang, 23, bold=False)
    f_mono = get_font("en", 16, bold=True, mono=True)
    f_badge = get_font(lang, 20, bold=True)

    title = "Install CoRE Stack Explorer in GeoLibre" if lang == "en" else "जियोलिब्रे में कोर स्टैक एक्सप्लोरर इंस्टॉल करें"
    sub = "Runs 100% in GeoLibre Web & Desktop · Zero GIS Install · Zero API Keys · No Code" if lang == "en" else "जियोलिब्रे वेब व डेस्कटॉप पर तैयार · कोई भारी GIS इंस्टॉल नहीं · कोई API कुंजी नहीं"
    d.text((220, 62), title, font=f_title, fill=(248, 250, 252))
    d.text((220, 134), sub, font=f_sub, fill=(186, 230, 253))

    cards = (
        [
            (
                "RECOMMENDED · 1-CLICK",
                (15, 118, 110),
                "Option 1: GeoLibre Plugin Manager",
                "Open web.geolibre.app (or Desktop) -> Settings -> Manage Plugins -> Search 'CoRE Stack Explorer' -> Click Install.",
                "plugins.geolibre.app/catalog/\ngeolibre-corestack/",
            ),
            (
                "INSTANT · BROWSER URL",
                (2, 132, 199),
                "Option 2: Shareable Web Deep Link",
                "Open CoRE Stack Explorer directly in any modern browser tab or share a live block & bundle state with one link.",
                "web.geolibre.app/\n?plugin=geolibre-corestack",
            ),
            (
                "GITHUB · OFFLINE ZIP",
                (217, 119, 6),
                "Option 3: Install ZIP from GitHub",
                "Download the latest ZIP from GitHub Releases -> Settings -> Manage Plugins -> Install from file -> Choose .zip.",
                "github.com/amitportal/\ngeolibre-plugin-corestack/releases/latest",
            ),
        ]
        if lang == "en"
        else [
            (
                "सबसे आसान · 1-क्लिक",
                (15, 118, 110),
                "विकल्प 1: जियोलिब्रे प्लगइन मैनेजर",
                "web.geolibre.app (या डेस्कटॉप) खोलें -> Settings -> Manage Plugins -> 'CoRE Stack Explorer' खोजें -> Install पर क्लिक करें।",
                "plugins.geolibre.app/catalog/\ngeolibre-corestack/",
            ),
            (
                "तुरंत · वेब डीप लिंक",
                (2, 132, 199),
                "विकल्प 2: डायरेक्ट ब्राउज़र लिंक",
                "किसी भी वेब ब्राउज़र में एक ही URL से सीधे कोर स्टैक एक्सप्लोरर और लाइव ब्लॉक शेयर करें — बिना किसी सेटअप के!",
                "web.geolibre.app/\n?plugin=geolibre-corestack",
            ),
            (
                "गिटहब · डायरेक्ट ZIP",
                (217, 119, 6),
                "विकल्प 3: गिटहब से ZIP इंस्टॉल",
                "GitHub Releases से लेटेस्ट ZIP डाउनलोड करें -> Settings -> Manage Plugins -> Install from file चुनकर अपलोड करें।",
                "github.com/amitportal/\ngeolibre-plugin-corestack/releases/latest",
            ),
        ]
    )

    cw, ch = 550, 540
    start_x, start_y, gap = 85, 220, 50
    for i, (b_txt, b_col, ct, body, url_txt) in enumerate(cards):
        x0 = start_x + i * (cw + gap)
        y0 = start_y
        _draw_rounded_box(d, (x0, y0, x0 + cw, y0 + ch), 24, fill=(15, 23, 42, 235), outline=(*b_col, 230), width=3)
        bb_b = d.textbbox((0, 0), b_txt, font=f_badge)
        bw_b = min(cw - 56, (bb_b[2] - bb_b[0]) + 36)
        _draw_rounded_box(d, (x0 + 28, y0 + 28, x0 + 28 + bw_b, y0 + 70), 18, fill=(*b_col, 255))
        d.text((x0 + 46, y0 + 36), b_txt, font=f_badge, fill=(255, 255, 255))
        d.text((x0 + 28, y0 + 98), ct, font=f_card_t, fill=(248, 250, 252))
        yb = y0 + 158
        for ln in _wrap_text(d, body, f_body, cw - 56):
            d.text((x0 + 28, yb), ln, font=f_body, fill=(203, 213, 225))
            yb += 36
        _draw_rounded_box(d, (x0 + 22, y0 + ch - 108, x0 + cw - 22, y0 + ch - 24), 12, fill=(30, 41, 59, 255), outline=(71, 85, 105, 220), width=1)
        d.multiline_text((x0 + 34, y0 + ch - 90), url_txt, font=f_mono, fill=(125, 211, 252), spacing=8)

    # Bottom GeoLibre top-bar callout strip cropped cleanly from 02_explorer_overview_and_bundles.png
    bar_src = Image.open(MEDIA_DIR / "02_explorer_overview_and_bundles.png").convert("RGB")
    bw_s, bh_s = bar_src.size
    tb = bar_src.crop((int(bw_s * 0.35), 0, int(bw_s * 0.70), int(bh_s * 0.048))).resize((580, 56), Image.Resampling.LANCZOS)
    _draw_rounded_box(d, (85, 800, WIDTH - 85, 938), 22, fill=(15, 23, 42, 235), outline=(56, 189, 248, 175), width=2)
    bg.paste(tb, (120, 842))
    tb_cap = (
        "1-Click Activation Inside GeoLibre:\nClick Plugins -> CoRE Stack Explorer to open the 4-Tab Workbench & Floating Studio"
        if lang == "en"
        else "जियोलिब्रे में 1-क्लिक शुरुआत:\nPlugins -> CoRE Stack Explorer दबाएँ और 4-टैब वर्कबेंच व फ्लोटिंग स्टूडियो खोलें"
    )
    f_tb = get_font(lang, 23, bold=True)
    y_tb = 824
    for ln in tb_cap.splitlines():
        d.text((735, y_tb), ln, font=f_tb, fill=(248, 250, 252) if y_tb == 824 else (186, 230, 253))
        y_tb += 42
    bg.convert("RGB").save(str(out_path))


def render_outro_card(lang: str, out_path: Path) -> None:
    bg = _draw_gradient_bg(WIDTH, HEIGHT, (10, 22, 40), (13, 82, 92)).convert("RGBA")
    d = ImageDraw.Draw(bg)
    _draw_rounded_box(d, (95, 78, WIDTH - 95, HEIGHT - 118), 34, fill=(15, 23, 42, 238), outline=(20, 184, 166, 200), width=3)
    logo = _render_svg_rgba(BRAND_BADGE_SVG, 175)
    bg.alpha_composite(logo, (160, 130))

    f_t = get_font(lang, 56 if lang == "en" else 50, bold=True)
    f_s = get_font(lang, 29, bold=False)
    f_k = get_font(lang, 25, bold=True)
    f_v = get_font("en", 24, bold=False, mono=True)
    f_ft = get_font(lang, 21, bold=False)

    t = "Explore 3D Indian Watersheds Today!" if lang == "en" else "आज ही ब्राउज़र में 3D वॉटरशेड देखें!"
    s = (
        "Free, Open-Source & Browser-First — All Links & Masalia Samples in Description"
        if lang == "en"
        else "मुफ्त, ओपन-सोर्स और ब्राउज़र-आधारित — सभी लिंक व मासलिया सैंपल नीचे डिस्क्रिप्शन में"
    )
    d.text((375, 148), t, font=f_t, fill=(248, 250, 252))
    d.text((375, 230), s, font=f_s, fill=(186, 230, 253))

    rows = (
        [
            ("Official GeoLibre Plugins Catalog:", "https://plugins.geolibre.app/catalog/geolibre-corestack/"),
            ("Launch GeoLibre Web (Zero Install):", "https://web.geolibre.app"),
            ("GitHub Repository, Tutorial & Masalia Samples:", "https://github.com/amitportal/geolibre-plugin-corestack"),
            ("Open CoRE Stack Platform & STAC Catalog:", "https://core-stack.org"),
        ]
        if lang == "en"
        else [
            ("ऑफिशियल जियोलिब्रे प्लगइन कैटलॉग:", "https://plugins.geolibre.app/catalog/geolibre-corestack/"),
            ("जियोलिब्रे वेब खोलें (बिना इंस्टॉल):", "https://web.geolibre.app"),
            ("गिटहब रिपॉज़िटरी, ट्यूटोरियल व मासलिया सैंपल:", "https://github.com/amitportal/geolibre-plugin-corestack"),
            ("ओपन कोर स्टैक प्लेटफ़ॉर्म व स्टैक कैटलॉग:", "https://core-stack.org"),
        ]
    )
    y = 355
    for k, v in rows:
        _draw_rounded_box(d, (160, y, WIDTH - 160, y + 92), 16, fill=(30, 41, 59, 230), outline=(51, 65, 85, 220), width=1)
        d.text((195, y + 12), k, font=f_k, fill=(251, 191, 36))
        d.text((195, y + 48), v, font=f_v, fill=(224, 242, 254))
        y += 108

    gov = (
        "Plugin: GNU AGPL-3.0-or-later (Author: Amit Kumar) · CoRE Stack Datasets: CC-BY-4.0 / CC-BY-SA-4.0 · Respect Village Gram Sabha Data Governance"
        if lang == "en"
        else "प्लगइन: GNU AGPL-3.0 (लेखक: अमित कुमार) · कोर स्टैक डेटा: CC-BY-4.0 / CC-BY-SA-4.0 · ग्राम सभा प्राथमिक डेटा स्वामित्व का सम्मान करें"
    )
    d.text((160, 825), gov, font=f_ft, fill=(148, 163, 184))
    bg.convert("RGB").save(str(out_path))


def render_top_pill_overlay(lang: str, pill_text: str, out_path: Path) -> None:
    """Transparent 1920x1080 RGBA overlay with a sleek top-right chapter badge."""
    img = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    if not pill_text:
        img.save(str(out_path))
        return
    d = ImageDraw.Draw(img)
    # Auto-fit cleanly inside the blank top-right strip of GeoLibre's toolbar (x >= 1285)
    fsize = 21
    while fsize > 16:
        f = get_font(lang, fsize, bold=True)
        bb = d.textbbox((0, 0), pill_text, font=f)
        tw = bb[2] - bb[0]
        if tw + 40 <= 605:
            break
        fsize -= 1
    th = bb[3] - bb[1]
    bw = tw + 40
    bh = 42
    bx = WIDTH - bw - 22
    by = 9
    _draw_rounded_box(d, (bx, by, bx + bw, by + bh), 21, fill=(15, 23, 42, 232), outline=(20, 184, 166, 235), width=2)
    ty = by + max(4, (bh - th) // 2 - bb[1])
    d.text((bx + 20, ty), pill_text, font=f, fill=(248, 250, 252))
    img.save(str(out_path))


def render_thumbnail(lang: str, out_path: Path) -> None:
    """High-CTR evergreen 1280x720 YouTube thumbnail from 4 vivid GeoLibre 3D/WebGL plates."""
    tw, th = 1280, 720
    canvas = Image.new("RGBA", (tw, th), (10, 22, 40, 255))
    tiles = [
        ("15_3d_indicator_choropleth_orbit.png", (0, 0, 640, 360), (0.23, 0.14, 0.72, 0.90)),
        ("14_3d_groundwater_deltag_recharge_vs_draft.png", (640, 0, 640, 360), (0.23, 0.12, 0.72, 0.86)),
        ("05_live_60fps_water_flow_streams_rivers_canals.png", (0, 360, 640, 360), (0.23, 0.14, 0.72, 0.88)),
        ("10_multiyear_lulc_swipe_compare.png", (640, 360, 640, 360), (0.425, 0.14, 0.718, 0.88)),
    ]
    for fn, (dx, dy, dw, dh), (fx0, fy0, fx1, fy1) in tiles:
        im = Image.open(MEDIA_DIR / fn).convert("RGB")
        iw, ih = im.size
        c = im.crop((int(iw * fx0), int(ih * fy0), int(iw * fx1), int(ih * fy1))).resize((dw, dh), Image.Resampling.LANCZOS)
        canvas.paste(c, (dx, dy))

    ov = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    od.line([(640, 0), (640, th)], fill=(15, 23, 42, 235), width=6)
    od.line([(0, 360), (tw, 360)], fill=(15, 23, 42, 235), width=6)
    _draw_rounded_box(od, (66, 174, tw - 66, 546), 34, fill=(10, 20, 36, 232), outline=(245, 158, 11, 255), width=6)
    canvas = Image.alpha_composite(canvas, ov)

    logo = _render_svg_rgba(BRAND_BADGE_SVG, 190)
    canvas.alpha_composite(logo, (108, 252))

    d = ImageDraw.Draw(canvas)
    f_kicker = get_font(lang, 29, bold=True)
    f_big = get_font(lang, 70 if lang == "en" else 62, bold=True)
    f_sub = get_font(lang, 32 if lang == "en" else 30, bold=True)

    kicker = "FREE BROWSER GIS PLUGIN · FULL TUTORIAL" if lang == "en" else "मुफ्त ब्राउज़र GIS प्लगइन · हिंदी ट्यूटोरियल"
    bb_k = d.textbbox((0, 0), kicker, font=f_kicker)
    kw = (bb_k[2] - bb_k[0]) + 52
    _draw_rounded_box(d, (330, 208, 330 + kw, 262), 24, fill=(15, 118, 110, 255))
    d.text((356, 216), kicker, font=f_kicker, fill=(255, 255, 255))

    headline = "CoRE Stack in GeoLibre" if lang == "en" else "GeoLibre में CoRE Stack"
    d.text((330, 282), headline, font=f_big, fill=(255, 255, 255))

    subline = (
        "3D Water Balance · 60 FPS Flow · LULC Swipe"
        if lang == "en"
        else "3D जल संतुलन · 60 FPS प्रवाह · फसल स्वाइप"
    )
    d.text((330, 405), subline, font=f_sub, fill=(253, 224, 71))

    tag = (
        "Zero GIS Install · 8 AI Tools · A4 Gram Sabha DPR"
        if lang == "en"
        else "बिना GIS इंस्टॉल · 8 AI टूल · ग्राम सभा A4 DPR"
    )
    d.text((330, 466), tag, font=get_font(lang, 27, bold=False), fill=(224, 242, 254))
    canvas.convert("RGB").save(str(out_path))


# ---------------------------------------------------------------------------
# Audio Synthesis, Balanced Burned-In Translucent Subtitles & Ambient Bed
# ---------------------------------------------------------------------------
def _media_duration(path: Path) -> float:
    res = subprocess.run([FFMPEG, "-i", str(path)], stderr=subprocess.PIPE, text=True)
    m = re.search(r"Duration:\s*(\d+):(\d+):([\d.]+)", res.stderr)
    if not m:
        return 0.0
    return float(m.group(1)) * 3600.0 + float(m.group(2)) * 60.0 + float(m.group(3))


async def synthesize_beat_audio(
    text: str,
    voice: str,
    rate: str,
    mp3_path: Path,
) -> Tuple[float, List[Tuple[float, float, str]]]:
    word_events: List[Tuple[float, float, str]] = []
    last_err: Optional[Exception] = None
    for attempt in range(1, 6):
        word_events = []
        try:
            comm = edge_tts.Communicate(text, voice=voice, rate=rate)
            with open(mp3_path, "wb") as f:
                async for chunk in comm.stream():
                    ctype = chunk.get("type")
                    if ctype == "audio":
                        f.write(chunk["data"])
                    elif ctype in ("WordBoundary", "SentenceBoundary"):
                        start_s = float(chunk.get("offset", 0)) / 10_000_000.0
                        dur_s = float(chunk.get("duration", 0)) / 10_000_000.0
                        txt = str(chunk.get("text") or "").strip()
                        if txt:
                            word_events.append((start_s, start_s + max(0.08, dur_s), txt))
            if mp3_path.is_file() and mp3_path.stat().st_size > 1000:
                last_err = None
                break
        except Exception as exc:
            last_err = exc
            wait_s = 2.0 * attempt
            print(f"    edge-tts retry {attempt}/5 after {wait_s:.0f}s ({type(exc).__name__})")
            await asyncio.sleep(wait_s)
    if last_err is not None:
        raise last_err
    await asyncio.sleep(0.35)

    dur = _media_duration(mp3_path)
    raw_cues: List[Tuple[float, float, str]] = []
    if word_events:
        buf_words: List[str] = []
        seg_start = word_events[0][0]
        seg_end = word_events[0][1]
        for ws, we, wt in word_events:
            if not buf_words:
                seg_start = ws
            buf_words.append(wt)
            seg_end = we
            joined = " ".join(buf_words)
            if len(buf_words) >= 11 or len(joined) >= 68 or wt.endswith((".", "!", "?", "।", "—")):
                raw_cues.append((seg_start, seg_end, joined))
                buf_words = []
        if buf_words:
            raw_cues.append((seg_start, seg_end, " ".join(buf_words)))
    else:
        sents = [s.strip() for s in re.split(r"(?<=[.!?।])\s+", text) if s.strip()]
        total_chars = max(1, sum(len(s) for s in sents))
        t_cur = 0.0
        for s in sents:
            sd = dur * (len(s) / total_chars)
            raw_cues.append((t_cur, t_cur + sd, s))
            t_cur += sd

    captions: List[Tuple[float, float, str]] = []
    for cs, ce, ctxt in raw_cues:
        words = ctxt.split()
        if len(ctxt) <= 96 and len(words) <= 16:
            captions.append((cs, ce, ctxt))
            continue
        chunks: List[str] = []
        cur: List[str] = []
        for w in words:
            cand = " ".join(cur + [w])
            if cur and (len(cand) > 90 or len(cur) >= 14):
                chunks.append(" ".join(cur))
                cur = [w]
            else:
                cur.append(w)
        if cur:
            if len(cur) < 4 and chunks and len(chunks[-1]) + len(" ".join(cur)) < 112:
                chunks[-1] = chunks[-1] + " " + " ".join(cur)
            else:
                chunks.append(" ".join(cur))
        tot_len = max(1, sum(len(ch) for ch in chunks))
        span = max(0.3, ce - cs)
        t_p = cs
        for ch in chunks:
            ch_d = span * (len(ch) / float(tot_len))
            captions.append((t_p, t_p + ch_d, ch))
            t_p += ch_d

    cleaned: List[Tuple[float, float, str]] = []
    for idx_c, (cs, ce, ctxt) in enumerate(captions):
        if cleaned and cs < cleaned[-1][1]:
            cs = cleaned[-1][1]
        if idx_c + 1 < len(captions) and ce > captions[idx_c + 1][0]:
            ce = max(cs + 0.15, captions[idx_c + 1][0] - 0.02)
        if ce <= cs + 0.08:
            ce = cs + 0.25
        cleaned.append((cs, ce, ctxt))
    return dur, cleaned


def render_subtitle_strip_png(lang: str, text: str, out_path: Path) -> Tuple[int, int]:
    f = get_font(lang, 29 if lang == "en" else 28, bold=True)
    max_text_w = 1460
    tmp = Image.new("RGBA", (WIDTH, 220), (0, 0, 0, 0))
    d = ImageDraw.Draw(tmp, "RGBA")
    lines = _wrap_balanced(d, text, f, max_text_w)
    if len(lines) > 2:
        f = get_font(lang, 25, bold=True)
        lines = _wrap_balanced(d, text, f, 1540)
    line_heights: List[int] = []
    line_widths: List[int] = []
    for ln in lines:
        bb = d.textbbox((0, 0), ln, font=f)
        line_widths.append(bb[2] - bb[0])
        line_heights.append(bb[3] - bb[1])

    pad_x = 34
    pad_y = 12
    line_gap = 8
    box_w = min(WIDTH - 100, max(line_widths) + 2 * pad_x)
    content_h = sum(line_heights) + line_gap * max(0, len(lines) - 1)
    box_h = content_h + 2 * pad_y + 6

    strip = Image.new("RGBA", (WIDTH, box_h + 8), (0, 0, 0, 0))
    sd = ImageDraw.Draw(strip, "RGBA")
    bx0 = (WIDTH - box_w) // 2
    by0 = 4
    sd.rounded_rectangle(
        (bx0, by0, bx0 + box_w, by0 + box_h),
        radius=16,
        fill=(10, 18, 32, 208),
        outline=(255, 255, 255, 58),
        width=2,
    )
    y_cur = by0 + pad_y
    for ln, lw, lh in zip(lines, line_widths, line_heights):
        lx = (WIDTH - lw) // 2
        sd.text((lx + 1, y_cur + 2), ln, font=f, fill=(0, 0, 0, 180))
        sd.text((lx, y_cur), ln, font=f, fill=(248, 250, 252, 255))
        y_cur += lh + line_gap
    strip.save(str(out_path))
    return strip.size


def _burn_subtitles_onto_segment(
    src_mp4: Path,
    cues: List[Tuple[float, float, str]],
    lang: str,
    work_dir: Path,
    prefix: str,
    bottom_y: int,
    out_mp4: Path,
) -> None:
    if not cues:
        shutil.copy2(src_mp4, out_mp4)
        return
    inputs: List[str] = ["-i", str(src_mp4)]
    f_parts: List[str] = []
    prev = "0:v"
    for i, (cs, ce, ctxt) in enumerate(cues):
        spng = work_dir / f"{prefix}_sub_{i:02d}.png"
        _, sh = render_subtitle_strip_png(lang, ctxt, spng)
        y_pos = max(20, bottom_y - sh)
        inputs += ["-i", str(spng)]
        nxt = f"s{i}"
        f_parts.append(
            f"[{prev}][{i + 1}:v]overlay=0:{y_pos}:enable='between(t,{cs:.3f},{ce:.3f})'[{nxt}]"
        )
        prev = nxt
    f_parts.append(f"[{prev}]format=yuv420p[vout]")
    _run_ffmpeg([
        *inputs,
        "-filter_complex", ";".join(f_parts),
        "-map", "[vout]",
        "-r", str(FPS),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-an",
        str(out_mp4),
    ])


def _generate_ambient_bed(wav_path: Path, total_sec: float, sr: int = 48000) -> None:
    n_samples = int(math.ceil(total_sec * sr))
    t = np.arange(n_samples, dtype=np.float32) / float(sr)
    chords = [
        (130.81, 196.00, 293.66, 329.63),
        (146.83, 220.00, 293.66, 369.99),
        (110.00, 164.81, 246.94, 329.63),
        (130.81, 196.00, 261.63, 392.00),
    ]
    sig = np.zeros(n_samples, dtype=np.float32)
    bar_len = 8.0
    n_bars = int(math.ceil(total_sec / bar_len))
    for b in range(n_bars):
        i0 = int(b * bar_len * sr)
        i1 = min(n_samples, int((b + 1) * bar_len * sr))
        tb = t[i0:i1] - (b * bar_len)
        env = np.maximum(0.0, np.sin(np.pi * np.clip(tb / bar_len, 0.0, 1.0))) ** 0.45
        freqs = chords[b % len(chords)]
        pad = np.zeros_like(tb)
        for k, fr in enumerate(freqs):
            w = 0.30 if k < 2 else 0.16
            pad += w * np.sin(2.0 * np.pi * fr * tb) + (w * 0.25) * np.sin(2.0 * np.pi * (fr * 2.0) * tb)
        lfo = 0.85 + 0.15 * np.sin(2.0 * np.pi * 0.125 * tb)
        sig[i0:i1] = pad * env * lfo

    fi = min(n_samples, int(2.0 * sr))
    fo = min(n_samples, int(3.0 * sr))
    sig[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)
    sig[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)

    peak = float(np.max(np.abs(sig))) or 1.0
    sig = (sig / peak) * 0.055
    pcm = np.clip(sig * 32767.0, -32767, 32767).astype(np.int16)
    stereo = np.column_stack([pcm, pcm]).ravel()
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(stereo.tobytes())


def _fmt_srt_ts(sec: float) -> str:
    ms = max(0, int(round(sec * 1000.0)))
    h = ms // 3_600_000
    ms %= 3_600_000
    m = ms // 60_000
    ms %= 60_000
    s = ms // 1000
    ms %= 1000
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def _fmt_chapter_ts(sec: float) -> str:
    tot = max(0, int(round(sec)))
    m, s = divmod(tot, 60)
    return f"{m}:{s:02d}"


# ---------------------------------------------------------------------------
# Video Segment Renderers (Hook Reel, Live 2x2 Mosaic & Timed WebGL Clips)
# ---------------------------------------------------------------------------
def _run_ffmpeg(args: List[str]) -> None:
    res = subprocess.run([FFMPEG, "-y", *args], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg failed:\n{' '.join(args)}\n{res.stderr[-1500:]}")


def _fade_clause(dur: float, fade_in: float, fade_out: float) -> str:
    parts = []
    if fade_in > 0.0:
        parts.append(f"fade=t=in:st=0:d={fade_in:.2f}")
    if fade_out > 0.0:
        st_out = max(0.0, dur - fade_out)
        parts.append(f"fade=t=out:st={st_out:.3f}:d={fade_out:.2f}")
    return ("," + ",".join(parts)) if parts else ""


def _render_still_video(
    img_path: Path,
    dur: float,
    out_mp4: Path,
    pill_png: Optional[Path] = None,
    fade_in: float = 0.0,
    fade_out: float = 0.0,
) -> None:
    inputs = ["-loop", "1", "-t", f"{dur:.3f}", "-i", str(img_path)]
    vcore = (
        f"[0:v]scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=decrease,"
        f"pad={WIDTH}:{HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=#0f172a,fps={FPS}[base]"
    )
    f_str = _fade_clause(dur, fade_in, fade_out)
    if pill_png is not None:
        inputs += ["-loop", "1", "-t", f"{dur:.3f}", "-i", str(pill_png)]
        fc = f"{vcore};[base][1:v]overlay=0:0:shortest=1{f_str},format=yuv420p[vout]"
    else:
        fc = f"{vcore};[base]null{f_str},format=yuv420p[vout]"
    _run_ffmpeg([
        *inputs,
        "-filter_complex", fc,
        "-map", "[vout]",
        "-t", f"{dur:.3f}", "-r", str(FPS),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-an",
        str(out_mp4),
    ])


def _render_timed_clip(
    src_mp4: Path,
    target_dur: float,
    out_mp4: Path,
    loop_clip: bool,
    pill_png: Optional[Path],
    fade_in: float = 0.0,
    fade_out: float = 0.0,
) -> None:
    src_dur = max(0.5, _media_duration(src_mp4))
    scale_pad = (
        f"scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=decrease:flags=lanczos,"
        f"pad={WIDTH}:{HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=white"
    )
    if loop_clip or target_dur > src_dur * 1.48:
        inputs = ["-stream_loop", "-1", "-i", str(src_mp4)]
        vcore = f"[0:v]{scale_pad},fps={FPS},trim=0:{target_dur:.3f},setpts=PTS-STARTPTS[base]"
    else:
        pts_factor = target_dur / src_dur
        inputs = ["-i", str(src_mp4)]
        vcore = f"[0:v]{scale_pad},setpts=(PTS-STARTPTS)*{pts_factor:.5f},fps={FPS},trim=0:{target_dur:.3f},setpts=PTS-STARTPTS[base]"

    f_str = _fade_clause(target_dur, fade_in, fade_out)
    if pill_png is not None:
        inputs += ["-loop", "1", "-t", f"{target_dur:.3f}", "-i", str(pill_png)]
        fc = f"{vcore};[base][1:v]overlay=0:0:shortest=1{f_str},format=yuv420p[vout]"
    else:
        fc = f"{vcore};[base]null{f_str},format=yuv420p[vout]"

    _run_ffmpeg([
        *inputs,
        "-filter_complex", fc,
        "-map", "[vout]",
        "-t", f"{target_dur:.3f}", "-r", str(FPS),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-an",
        str(out_mp4),
    ])


def _concat_two_videos(
    v1: Path,
    v2: Path,
    out_mp4: Path,
    xfade: float = 0.35,
    fade_in: float = 0.0,
    fade_out: float = 0.0,
) -> None:
    d1 = _media_duration(v1)
    d2 = _media_duration(v2)
    offset = max(0.1, d1 - xfade)
    tot = max(0.5, d1 + d2 - xfade)
    f_str = _fade_clause(tot, fade_in, fade_out)
    _run_ffmpeg([
        "-i", str(v1), "-i", str(v2),
        "-filter_complex",
        f"[0:v]fps={FPS},settb=1/30000,format=yuv420p[a];"
        f"[1:v]fps={FPS},settb=1/30000,format=yuv420p[b];"
        f"[a][b]xfade=transition=fade:duration={xfade:.2f}:offset={offset:.3f}{f_str},format=yuv420p[v]",
        "-map", "[v]", "-r", str(FPS),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-an",
        str(out_mp4),
    ])


def _render_hook_reel_then_intro(
    clip_names: List[str],
    intro_png: Path,
    pill_png: Optional[Path],
    target_dur: float,
    out_mp4: Path,
    fade_in: float = 0.30,
    fade_out: float = 0.22,
) -> None:
    """Open right at 0:00 with rapid-cut 3D WebGL highlights, then dissolve into the Title Card."""
    intro_hold = min(11.0, max(8.0, target_dur * 0.30))
    n_clips = len(clip_names)
    xf = 0.28
    total_clips_budget = (target_dur - intro_hold) + n_clips * xf
    per_clip = max(2.4, total_clips_budget / float(n_clips))

    inputs: List[str] = []
    f_parts: List[str] = []
    for i, cname in enumerate(clip_names):
        src = MEDIA_DIR / cname
        inputs += ["-stream_loop", "-1", "-i", str(src)]
        f_parts.append(
            f"[{i}:v]scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=decrease:flags=lanczos,"
            f"pad={WIDTH}:{HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=white,"
            f"setpts=PTS-STARTPTS,fps={FPS},tpad=stop_mode=clone:stop_duration=4,"
            f"trim=0:{per_clip:.3f},setpts=PTS-STARTPTS,settb=1/30000,format=yuv420p[c{i}]"
        )

    prev = "c0"
    cur_len = per_clip
    for i in range(1, n_clips):
        nxt = f"m{i}"
        off = max(0.1, cur_len - xf)
        f_parts.append(f"[{prev}][c{i}]xfade=transition=fade:duration={xf:.2f}:offset={off:.3f}[{nxt}]")
        prev = nxt
        cur_len = off + per_clip

    intro_idx = n_clips
    inputs += ["-loop", "1", "-t", f"{intro_hold + 0.5:.3f}", "-i", str(intro_png)]
    f_parts.append(
        f"[{intro_idx}:v]scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=decrease,"
        f"pad={WIDTH}:{HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=#0f172a,fps={FPS},"
        f"trim=0:{intro_hold:.3f},setpts=PTS-STARTPTS,settb=1/30000,format=yuv420p[intro]"
    )

    if pill_png is not None:
        pill_idx = n_clips + 1
        inputs += ["-loop", "1", "-t", f"{cur_len + 0.5:.3f}", "-i", str(pill_png)]
        f_parts.append(
            f"[{prev}][{pill_idx}:v]overlay=0:0:shortest=1,fps={FPS},settb=1/30000,format=yuv420p[reel]"
        )
        reel_lbl = "reel"
    else:
        reel_lbl = prev

    final_off = max(0.1, cur_len - xf)
    f_str = _fade_clause(target_dur, fade_in, fade_out)
    f_parts.append(
        f"[{reel_lbl}][intro]xfade=transition=fade:duration={xf:.2f}:offset={final_off:.3f},"
        f"trim=0:{target_dur:.3f},setpts=PTS-STARTPTS{f_str},format=yuv420p[vout]"
    )

    _run_ffmpeg([
        *inputs,
        "-filter_complex", ";".join(f_parts),
        "-map", "[vout]",
        "-t", f"{target_dur:.3f}", "-r", str(FPS),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-an",
        str(out_mp4),
    ])
    got = _media_duration(out_mp4)
    if abs(got - target_dur) > 0.6:
        raise RuntimeError(f"Hook reel duration mismatch: expected {target_dur:.2f}s, got {got:.2f}s")


def _render_animated_mosaic(
    clip_names: List[str],
    frame_overlay_png: Path,
    target_dur: float,
    out_mp4: Path,
    fade_in: float = 0.22,
    fade_out: float = 0.22,
) -> None:
    """Animate ALL FOUR GeoLibre WebGL showcase clips LIVE simultaneously in a 2x2 grid."""
    # Crop boxes calibrated cleanly to GeoLibre's central 1600x900 map viewport (aspect ~1.9:1 -> 865x412)
    crop_fracs = [
        (0.232, 0.20, 0.486, 0.65),  # anim_08 3D Choropleth Orbit
        (0.232, 0.16, 0.486, 0.65),  # anim_07 3D Groundwater DeltaG
        (0.232, 0.16, 0.486, 0.65),  # anim_01 60 FPS GPU Water Flow
        (0.385, 0.14, 0.335, 0.68),  # anim_06 10m LULC Split-Swipe (skip Swipe sidebar on left)
    ]
    inputs: List[str] = []
    f_parts: List[str] = [f"color=c=#0f172a:s={WIDTH}x{HEIGHT}:r={FPS}:d={target_dur:.3f}[bg0]"]

    prev = "bg0"
    for i, (cname, (sx, sy, sw, sh), (fx, fy, fw, fh)) in enumerate(zip(clip_names, MOSAIC_SLOTS, crop_fracs)):
        inputs += ["-stream_loop", "-1", "-i", str(MEDIA_DIR / cname)]
        f_parts.append(
            f"[{i}:v]crop=iw*{fw:.3f}:ih*{fh:.3f}:iw*{fx:.3f}:ih*{fy:.3f},"
            f"scale={sw}:{sh}:flags=lanczos,fps={FPS},trim=0:{target_dur:.3f},setpts=PTS-STARTPTS[t{i}]"
        )
        nxt = f"bg{i + 1}"
        f_parts.append(f"[{prev}][t{i}]overlay={sx}:{sy}:shortest=1[{nxt}]")
        prev = nxt

    ov_idx = len(clip_names)
    inputs += ["-loop", "1", "-t", f"{target_dur:.3f}", "-i", str(frame_overlay_png)]
    f_str = _fade_clause(target_dur, fade_in, fade_out)
    f_parts.append(f"[{prev}][{ov_idx}:v]overlay=0:0:shortest=1{f_str},format=yuv420p[vout]")

    _run_ffmpeg([
        *inputs,
        "-filter_complex", ";".join(f_parts),
        "-map", "[vout]",
        "-t", f"{target_dur:.3f}", "-r", str(FPS),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-an",
        str(out_mp4),
    ])


# ---------------------------------------------------------------------------
# Full Language Build Pipeline
# ---------------------------------------------------------------------------
async def build_language_video(
    lang: str,
    voice: str,
    rate: str,
    out_dir: Path,
    work_dir: Path,
) -> Dict[str, object]:
    lang_work = work_dir / lang
    lang_work.mkdir(parents=True, exist_ok=True)

    intro_png = lang_work / "card_intro.png"
    mosaic_ov_png = lang_work / "mosaic_frame_overlay.png"
    install_png = lang_work / "card_install.png"
    outro_png = lang_work / "card_outro.png"
    thumb_png = out_dir / f"thumbnail_GeoLibre_{lang.upper()}_1280x720.png"

    render_intro_card(lang, intro_png)
    render_mosaic_frame_overlay(lang, mosaic_ov_png)
    render_install_card(lang, install_png)
    render_outro_card(lang, outro_png)
    render_thumbnail(lang, thumb_png)

    beat_videos: List[Path] = []
    beat_audios: List[Path] = []
    beat_durs: List[float] = []
    beat_captions: List[List[Tuple[float, float, str]]] = []
    beat_audio_lead = 0.25
    beat_audio_tail = 0.50

    print(f"\n=== Building [{lang.upper()}] Evergreen GeoLibre YouTube Tutorial with voice '{voice}' ===")
    n_beats = len(BEATS)
    for idx, beat in enumerate(BEATS):
        text = beat.narration_en if lang == "en" else beat.narration_hi
        pill_txt = beat.pill_en if lang == "en" else beat.pill_hi
        raw_mp3 = lang_work / f"{beat.beat_id}_voice.mp3"
        audio_dur, caps = await synthesize_beat_audio(text, voice=voice, rate=rate, mp3_path=raw_mp3)

        extra_tail = 3.2 if beat.beat_id == "13_dpr_ai_deeplinks_outro" else beat_audio_tail
        seg_dur = round(beat_audio_lead + audio_dur + extra_tail, 3)

        padded_wav = lang_work / f"{beat.beat_id}_padded.wav"
        _run_ffmpeg([
            "-i", str(raw_mp3),
            "-af", f"adelay={int(beat_audio_lead*1000)}|{int(beat_audio_lead*1000)},apad=whole_dur={seg_dur:.3f},aresample=48000",
            "-ac", "2", "-ar", "48000", "-t", f"{seg_dur:.3f}",
            str(padded_wav),
        ])

        pill_png = None
        if pill_txt:
            pill_png = lang_work / f"{beat.beat_id}_pill.png"
            render_top_pill_overlay(lang, pill_txt, pill_png)

        fi = 0.30 if idx == 0 else 0.20
        fo = 0.55 if idx == n_beats - 1 else 0.20
        shifted_caps = [(s + beat_audio_lead, e + beat_audio_lead, t) for s, e, t in caps]

        # Position burned-in translucent subtitles cleanly:
        #   - Dedicated bottom gutter (y=1068) on animated_mosaic, install card & outro
        #   - Just above GeoLibre's thin 28px bottom status bar (y=1036) on GeoLibre UI captures
        sub_bottom_y = (
            1068
            if beat.visual_kind in ("card_install", "animated_mosaic", "still_then_outro")
            else 1036
        )

        raw_seg_mp4 = lang_work / f"{beat.beat_id}_raw.mp4"
        seg_mp4 = lang_work / f"{beat.beat_id}_seg.mp4"
        if beat.visual_kind == "hook_reel_then_intro":
            _render_hook_reel_then_intro(
                beat.sources, intro_png, pill_png, seg_dur, raw_seg_mp4, fade_in=fi, fade_out=fo
            )
        elif beat.visual_kind == "animated_mosaic":
            _render_animated_mosaic(
                beat.sources, mosaic_ov_png, seg_dur, raw_seg_mp4, fade_in=fi, fade_out=fo
            )
        elif beat.visual_kind == "card_install":
            _render_still_video(install_png, seg_dur, raw_seg_mp4, fade_in=fi, fade_out=fo)
        elif beat.visual_kind == "still_single":
            _render_still_video(MEDIA_DIR / beat.sources[0], seg_dur, raw_seg_mp4, pill_png=pill_png, fade_in=fi, fade_out=fo)
        elif beat.visual_kind == "still_pair":
            d_a = seg_dur * 0.52
            d_b = seg_dur - d_a + 0.35
            tmp_a = lang_work / f"{beat.beat_id}_a.mp4"
            tmp_b = lang_work / f"{beat.beat_id}_b.mp4"
            _render_still_video(MEDIA_DIR / beat.sources[0], d_a, tmp_a, pill_png=pill_png)
            _render_still_video(MEDIA_DIR / beat.sources[1], d_b, tmp_b, pill_png=pill_png)
            _concat_two_videos(tmp_a, tmp_b, raw_seg_mp4, xfade=0.35, fade_in=fi, fade_out=fo)
        elif beat.visual_kind == "clip":
            _render_timed_clip(MEDIA_DIR / beat.sources[0], seg_dur, raw_seg_mp4, loop_clip=beat.loop_clip, pill_png=pill_png, fade_in=fi, fade_out=fo)
        elif beat.visual_kind == "clip_pair":
            d_a = seg_dur * 0.50
            d_b = seg_dur - d_a + 0.35
            tmp_a = lang_work / f"{beat.beat_id}_a.mp4"
            tmp_b = lang_work / f"{beat.beat_id}_b.mp4"
            _render_timed_clip(MEDIA_DIR / beat.sources[0], d_a, tmp_a, loop_clip=beat.loop_clip, pill_png=pill_png)
            _render_timed_clip(MEDIA_DIR / beat.sources[1], d_b, tmp_b, loop_clip=beat.loop_clip, pill_png=pill_png)
            _concat_two_videos(tmp_a, tmp_b, raw_seg_mp4, xfade=0.35, fade_in=fi, fade_out=fo)
        elif beat.visual_kind == "still_then_outro":
            outro_hold = 11.0
            d_still = max(8.0, seg_dur - outro_hold + 0.40)
            tmp_a = lang_work / f"{beat.beat_id}_a.mp4"
            tmp_b = lang_work / f"{beat.beat_id}_b.mp4"
            _render_still_video(MEDIA_DIR / beat.sources[0], d_still, tmp_a, pill_png=pill_png)
            _render_still_video(outro_png, outro_hold, tmp_b)
            _concat_two_videos(tmp_a, tmp_b, raw_seg_mp4, xfade=0.40, fade_in=fi, fade_out=fo)
        else:
            raise ValueError(f"Unknown visual_kind: {beat.visual_kind}")

        _burn_subtitles_onto_segment(
            raw_seg_mp4,
            shifted_caps,
            lang=lang,
            work_dir=lang_work,
            prefix=beat.beat_id,
            bottom_y=sub_bottom_y,
            out_mp4=seg_mp4,
        )

        actual_v_dur = _media_duration(seg_mp4)
        beat_videos.append(seg_mp4)
        beat_audios.append(padded_wav)
        beat_durs.append(actual_v_dur)
        beat_captions.append(shifted_caps)
        print(f"  [{idx + 1:02d}/{n_beats}] {beat.beat_id:28s} voice={audio_dur:5.2f}s  seg={actual_v_dur:5.2f}s  cues={len(shifted_caps)}")

    v_list = lang_work / "v_concat.txt"
    v_list.write_text("\n".join(f"file '{p.as_posix()}'" for p in beat_videos) + "\n", encoding="utf-8")
    merged_video = lang_work / "merged_video.mp4"
    _run_ffmpeg(["-f", "concat", "-safe", "0", "-i", str(v_list), "-c", "copy", str(merged_video)])

    a_list = lang_work / "a_concat.txt"
    a_list.write_text("\n".join(f"file '{p.as_posix()}'" for p in beat_audios) + "\n", encoding="utf-8")
    merged_voice = lang_work / "merged_voice.wav"
    _run_ffmpeg(["-f", "concat", "-safe", "0", "-i", str(a_list), "-c:a", "pcm_s16le", str(merged_voice)])

    total_dur = _media_duration(merged_video)
    ambient_wav = lang_work / "ambient_bed.wav"
    _generate_ambient_bed(ambient_wav, total_dur + 0.5)

    final_name = (
        "CoRE_Stack_GeoLibre_Tutorial_EN_India_1080p.mp4"
        if lang == "en"
        else "CoRE_Stack_GeoLibre_Tutorial_HI_India_1080p.mp4"
    )
    final_mp4 = out_dir / final_name
    _run_ffmpeg([
        "-i", str(merged_video),
        "-i", str(merged_voice),
        "-i", str(ambient_wav),
        "-filter_complex",
        "[1:a]loudnorm=I=-15:TP=-1.5:LRA=9[vnorm];"
        "[2:a]volume=0.85[bed];"
        "[vnorm][bed]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]",
        "-map", "0:v", "-map", "[aout]",
        "-c:v", "copy",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-movflags", "+faststart",
        "-shortest",
        str(final_mp4),
    ])

    srt_path = out_dir / (
        "CoRE_Stack_GeoLibre_Tutorial_EN_India.srt" if lang == "en" else "CoRE_Stack_GeoLibre_Tutorial_HI_India.srt"
    )
    srt_lines: List[str] = []
    cue_num = 1
    chapters: List[Tuple[str, str]] = []
    seen_ch = set()
    t_offset = 0.0
    for beat, vd, caps in zip(BEATS, beat_durs, beat_captions):
        if beat.chapter_idx not in seen_ch:
            seen_ch.add(beat.chapter_idx)
            ch_title = beat.chapter_en if lang == "en" else beat.chapter_hi
            chapters.append((_fmt_chapter_ts(t_offset), ch_title))
        for cs, ce, ctxt in caps:
            srt_lines.append(f"{cue_num}\n{_fmt_srt_ts(t_offset + cs)} --> {_fmt_srt_ts(t_offset + ce)}\n{ctxt}\n")
            cue_num += 1
        t_offset += vd
    srt_path.write_text("\n".join(srt_lines), encoding="utf-8")

    qa_dir = lang_work / "qa_frames"
    qa_dir.mkdir(exist_ok=True)
    qa_points = [
        ("hook", 2.0),
        ("title", max(1.0, beat_durs[0] - 3.5)),
        ("mosaic", beat_durs[0] + 4.5),
        ("install", beat_durs[0] + beat_durs[1] + 3.0),
        ("mid3d", sum(beat_durs[:9]) + 6.0),
        ("outro", max(1.0, total_dur - 2.5)),
    ]
    for label, ts in qa_points:
        _run_ffmpeg(["-ss", f"{ts:.2f}", "-i", str(final_mp4), "-frames:v", "1", str(qa_dir / f"{lang}_{label}.png")])

    final_dur = _media_duration(final_mp4)
    print(f"DONE [{lang.upper()}]: {final_mp4.name} ({final_mp4.stat().st_size / (1024*1024):.1f} MB, {final_dur:.1f} s, {cue_num - 1} SRT cues)")
    return {
        "lang": lang,
        "voice": voice,
        "mp4": final_mp4,
        "srt": srt_path,
        "thumb": thumb_png,
        "duration_s": final_dur,
        "chapters": chapters,
        "qa_dir": qa_dir,
    }


def write_upload_pack(results: Dict[str, Dict[str, object]], out_dir: Path) -> Path:
    en = results["en"]
    hi = results["hi"]
    en_ch_block = "\n".join(f"{ts} {title}" for ts, title in en["chapters"])
    hi_ch_block = "\n".join(f"{ts} {title}" for ts, title in hi["chapters"])

    md = f"""# CoRE Stack Explorer for GeoLibre — Ready-to-Upload YouTube Pack (Indian English & Hindi)

All files in this folder are evergreen and ready to upload directly to YouTube Studio (`1920×1080`, `30 fps`, H.264 + `48 kHz` AAC stereo audio normalized to YouTube loudness, copyright-free procedural ambient underscore, burned-in translucent subtitles + companion `.srt` captions, and `1280×720` thumbnails):

| Deliverable | File | Details |
| :--- | :--- | :--- |
| **Indian English Full Tutorial (1080p MP4)** | `CoRE_Stack_GeoLibre_Tutorial_EN_India_1080p.mp4` | Voice: `{en['voice']}` · Duration: `{_fmt_chapter_ts(en['duration_s'])}` ({en['duration_s']:.1f} s) |
| **Indian English Subtitles (SRT)** | `CoRE_Stack_GeoLibre_Tutorial_EN_India.srt` | Companion CC upload for YouTube search & auto-translate |
| **Indian English Thumbnail (1280×720)** | `thumbnail_GeoLibre_EN_1280x720.png` | 4-panel GeoLibre 3D/WebGL Masalia mosaic + CoRE Stack badge |
| **Hindi Full Tutorial (1080p MP4)** | `CoRE_Stack_GeoLibre_Tutorial_HI_India_1080p.mp4` | Voice: `{hi['voice']}` · Duration: `{_fmt_chapter_ts(hi['duration_s'])}` ({hi['duration_s']:.1f} s) |
| **Hindi Subtitles (Devanagari SRT)** | `CoRE_Stack_GeoLibre_Tutorial_HI_India.srt` | Companion Hindi CC upload |
| **Hindi Thumbnail (1280×720)** | `thumbnail_GeoLibre_HI_1280x720.png` | Crisp Devanagari + 4-panel GeoLibre 3D/WebGL Masalia mosaic |

---

## Upload 1 — Indian English Video Metadata (Copy-Paste into YouTube Studio)

### Title
```text
CoRE Stack GeoLibre Plugin — Watch Water Fill & Dry, Track Flow & Plan Watersheds in Browser
```

### Description
```text
Watch ponds, streams, and groundwater fill up and dry out across seasons, track how rain and water move downhill across a landscape, compare multi-year crop and land-use changes, and plan Indian watersheds — all in live 3D right inside your web browser, without installing any GIS software, writing code, or painstakingly gathering and cleaning data!

Using the free, open-source CoRE Stack Explorer plugin for GeoLibre on real CoRE Stack data for Masalia Block (Dumka, Jharkhand), this guide shows how to:
• Watch water arrive, move & change over time: 60 FPS GPU flowing streams/rivers/canals, hover-synced DEM Raindrop elevation profiles, and micro-watershed (MWS) entry/exit pour gates
• See landscapes fill up & dry out in 3D: fortnightly 3D Runoff & Groundwater DeltaG (overdraft to monsoon recharge), 3D orbital indicator skylines, and 1,311 seasonal village ponds (Kharif, Rabi & Zaid)
• Compare land & crop shifts: 1-click 10m IndiaSAT LULC Split-Swipe (2017 vs 2024) and click-to-inspect Plus Code / DIGIPIN socio-ecological meaning
• Plan & share in minutes: stress diagnostics, 5-model NRM site suitability, 8 built-in AI Assistant tools, shareable browser deep links, and printable A4 Gram Sabha DPR reports

Install & Links:
• Official GeoLibre Plugins Catalog (search "CoRE Stack Explorer" in GeoLibre Manage Plugins): https://plugins.geolibre.app/catalog/geolibre-corestack/
• Open GeoLibre Web (No Installation Required): https://web.geolibre.app
• GitHub Repository, Illustrated Tutorial & Real Masalia DPR/CSV Samples: https://github.com/amitportal/geolibre-plugin-corestack
• Latest Release ZIP: https://github.com/amitportal/geolibre-plugin-corestack/releases/latest
• CoRE Stack Open Platform: https://core-stack.org
• Companion CoRE Stack Explorer QGIS Plugin Tutorials: https://youtu.be/G5NcRLMTEKs (EN) | https://youtu.be/7KT8Ih-ug1g (HI)

Chapters:
{en_ch_block}

Open-Source & Governance:
• Plugin Code: GNU AGPL-3.0-or-later (Author: Amit Kumar)
• CoRE Stack Datasets: CC-BY-4.0 / CC-BY-SA-4.0
• Community Data Governance: Primary village datasets remain owned and governed by respective Gram Sabhas.
```

### Tags
```text
GeoLibre, CoRE Stack, MapLibre, WebGL GIS, 3D Watershed, India GIS, Water Balance 3D, CLART, IndiaSAT, LULC Swipe, Hydrology Animation, Raindrop Tracer, DIGIPIN, Plus Code, STAC, NRM, MGNREGA, Open Source GIS
```

---

## Upload 2 — Hindi Video Metadata (Copy-Paste into YouTube Studio)

### Title
```text
CoRE Stack GeoLibre प्लगइन — पानी भरते-सूखते देखें, प्रवाह ट्रैक करें और वॉटरशेड प्लान करें
```

### Description
```text
सीधे अपने वेब ब्राउज़र में — बिना कोई GIS सॉफ्टवेयर इंस्टॉल किए, बिना कोडिंग और बिना डेटा इकट्ठा व साफ़ करने की झंझट के — देखें कि किसी भारतीय ब्लॉक में तालाब, नाले और भूजल मौसम के साथ कैसे भरते व सूखते हैं, बारिश की बूँद ढलान पर किस रास्ते बहती है, और 3D में ग्राम सभा के लिए वॉटरशेड प्लानिंग कैसे करें!

मुफ्त और ओपन-सोर्स CoRE Stack Explorer GeoLibre प्लगइन के साथ मासलिया ब्लॉक (दुमका, झारखंड) के वास्तविक ओपन कोर स्टैक डेटा पर इस गाइड में सीखें:
• पानी के बहाव और रास्ते को लाइव ट्रैक करें: 60 FPS GPU बहती जलधाराएँ (नदियाँ, नाले और नहर), होवर-सिंक DEM रेनड्रॉप ऊँचाई प्रोफ़ाइल और माइक्रो-वॉटरशेड (MWS) प्रवेश व निकास द्वार
• 3D में जल का भरना और सूखना देखें: पाक्षिक 3D सतही बहाव व भूजल DeltaG (दोहन से मानसूनी रिचार्ज), 3D ऑर्बिटल स्काईलाइन और 1,311 गाँव के तालाबों का खरीफ़-रबी-ज़ायद चक्र
• भूमि और फसल बदलाव की तुलना करें: 1-क्लिक 10m IndiaSAT LULC स्प्लिट-स्वाइप (2017 बनाम 2024) और क्लिक-टू-इंस्पेक्ट (Plus Code, DIGIPIN व साइट अर्थ)
• मिनटों में प्लान बनाएं और शेयर करें: स्ट्रेस डायग्नोस्टिक, 5-मॉडल एनआरएम साइट उपयुक्तता, 8 AI असिस्टेंट टूल, शेयर करने योग्य ब्राउज़र डीप लिंक और प्रिंटेबल A4 ग्राम सभा DPR रिपोर्ट

इंस्टॉल और महत्वपूर्ण लिंक:
• ऑफिशियल जियोलिब्रे प्लगइन कैटलॉग (GeoLibre Manage Plugins में "CoRE Stack Explorer" खोजें): https://plugins.geolibre.app/catalog/geolibre-corestack/
• जियोलिब्रे वेब खोलें (इंस्टॉलेशन की ज़रूरत नहीं): https://web.geolibre.app
• गिटहब रिपॉज़िटरी, ट्यूटोरियल और मासलिया सैंपल रिपोर्ट (HTML/CSV): https://github.com/amitportal/geolibre-plugin-corestack
• लेटेस्ट रिलीज़ ज़िप डाउनलोड: https://github.com/amitportal/geolibre-plugin-corestack/releases/latest
• कोर स्टैक ओपन प्लेटफ़ॉर्म: https://core-stack.org
• QGIS प्लगइन के लिए CoRE Stack Explorer ट्यूटोरियल: https://youtu.be/7KT8Ih-ug1g (हिंदी) | https://youtu.be/G5NcRLMTEKs (EN)

अध्याय (Chapters):
{hi_ch_block}

ओपन-सोर्स और समुदाय डेटा गवर्नेंस:
• प्लगइन कोड: GNU AGPL-3.0-or-later (लेखक: अमित कुमार)
• कोर स्टैक डेटासेट: CC-BY-4.0 / CC-BY-SA-4.0
• प्राथमिक ग्राम स्तरीय डेटा पर संबंधित ग्राम सभाओं का अधिकार है।
```

### Tags
```text
GeoLibre Hindi Tutorial, CoRE Stack, 3D वॉटरशेड प्लानिंग, जल संतुलन, भूजल रिचार्ज, ग्राम सभा DPR, CLART, IndiaSAT, LULC Swipe, NRM, MGNREGA, WebGL GIS Hindi, Open Source GIS India
```
"""
    pack_path = out_dir / "YOUTUBE_UPLOAD_PACK.md"
    pack_path.write_text(md, encoding="utf-8")
    return pack_path


async def _amain(args: argparse.Namespace) -> None:
    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    work_dir = out_dir / "_build_tmp"
    if work_dir.exists():
        shutil.rmtree(work_dir)
    work_dir.mkdir(parents=True, exist_ok=True)

    results: Dict[str, Dict[str, object]] = {}
    langs = [args.only_lang] if args.only_lang else ["en", "hi"]
    if "en" in langs:
        results["en"] = await build_language_video("en", args.voice_en, args.rate, out_dir, work_dir)
    if "hi" in langs:
        results["hi"] = await build_language_video("hi", args.voice_hi, args.rate, out_dir, work_dir)
    if "en" in results and "hi" in results:
        pack_path = write_upload_pack(results, out_dir)
        print(f"\nWrote YouTube Upload Pack: {pack_path}")
    if not args.keep_tmp:
        qa_out = out_dir / "_qa_frames"
        qa_out.mkdir(exist_ok=True)
        for lg in langs:
            for fp in Path(results[lg]["qa_dir"]).glob("*.png"):
                shutil.copy2(fp, qa_out / fp.name)
        shutil.rmtree(work_dir)
        print(f"Cleaned temporary build intermediates; saved QA frames in {qa_out}")


def main() -> None:
    ap = argparse.ArgumentParser(description="Build evergreen Indian English & Hindi 1080p YouTube tutorials for CoRE Stack GeoLibre.")
    ap.add_argument(
        "--out-dir",
        default="/home/kamit/core-stack/core-stack-backend/outputs/youtube_tutorial_geolibre",
        help="Destination folder for upload-ready MP4s, SRTs, thumbnails, and metadata pack.",
    )
    ap.add_argument("--voice-en", default="en-IN-PrabhatNeural", help="Indian English edge-tts voice.")
    ap.add_argument("--voice-hi", default="hi-IN-MadhurNeural", help="Indian Hindi edge-tts voice.")
    ap.add_argument("--rate", default="+5%", help="Speech rate adjustment (e.g. +5%, +0%).")
    ap.add_argument("--only-lang", choices=["en", "hi"], default=None, help="Build only one language (en or hi).")
    ap.add_argument("--keep-tmp", action="store_true", help="Keep intermediate build files.")
    args = ap.parse_args()
    asyncio.run(_amain(args))


if __name__ == "__main__":
    main()
