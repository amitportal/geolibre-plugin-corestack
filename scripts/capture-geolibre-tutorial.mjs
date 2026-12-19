/**
 * Automated Live GeoLibre Tutorial Screenshot & Animation Frame Capturer.
 *
 * Drives a running GeoLibre Web instance (default http://127.0.0.1:4179/) via Playwright +
 * Chrome WebGL, uploads the actual packaged `geolibre-corestack-0.5.0.zip`, and captures
 * 13 live Full-HD screenshots + 6 live animated GIF/MP4 sequences on Masalia Block,
 * Dumka District, Jharkhand.
 */

import { mkdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const mediaDir = join(rootDir, "docs/tutorial/media");
const framesDir =
  process.env.TUTORIAL_FRAMES_DIR ||
  "/home/kamit/.gemini/antigravity/brain/c9cdf937-03b9-489d-b224-1fafeae4a6c1/scratch/tutorial-frames";
const geolibreUrl = process.env.GEOLIBRE_URL || "http://127.0.0.1:4179/";
const zipPath = join(rootDir, "geolibre-plugin/geolibre-corestack-0.5.0.zip");
const dprHtmlPath = join(rootDir, "docs/samples/masalia_watershed_dpr_report.html");

const req = createRequire("/home/kamit/core-stack/GeoLibre/package.json");
const { chromium } = req("playwright-core");

await mkdir(mediaDir, { recursive: true });
await rm(framesDir, { recursive: true, force: true });
await mkdir(framesDir, { recursive: true });

async function waitNotBusy(page, timeoutMs = 45000) {
  await page.waitForTimeout(250);
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const busyCount = await page.locator(".gl-corestack-banner.is-busy").count();
    if (busyCount === 0) break;
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(700);
}

async function saveShot(page, name) {
  const out = join(mediaDir, name);
  await page.screenshot({ path: out, type: "png" });
  console.log(`  [SHOT] ${name}`);
}

async function captureFrame(page, seqName, idx) {
  const dir = join(framesDir, seqName);
  await mkdir(dir, { recursive: true });
  const fname = `frame_${String(idx).padStart(3, "0")}.png`;
  await page.screenshot({ path: join(dir, fname), type: "png" });
}

async function hideLayerGroupByText(page, textPart) {
  const grp = page.locator("aside").first().locator("div").filter({ hasText: textPart }).first();
  const eyeBtn = grp.locator("button[aria-label*='Hide'], button[title*='Hide']").first();
  if ((await eyeBtn.count()) > 0) {
    await eyeBtn.click().catch(() => {});
    await page.waitForTimeout(250);
  }
}

async function hideLayerByName(page, namePart) {
  // Click the visibility toggle icon button in the left Layers panel for a matching layer card
  const cards = page.locator("aside").first().locator("div[class*='rounded']").filter({ hasText: namePart });
  const count = await cards.count();
  for (let i = 0; i < count; i += 1) {
    const btn = cards.nth(i).locator("button[aria-label*='visibility'], button[title*='Hide'], button[aria-label*='Hide']").first();
    if ((await btn.count()) > 0) {
      await btn.click().catch(() => {});
      await page.waitForTimeout(200);
      return;
    }
  }
}

async function setScrubValue(scrub, idx) {
  await scrub.evaluate((el, val) => {
    el.value = String(val);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, idx);
}

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--no-sandbox",
  ],
});

const context = await browser.newContext({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();
page.on("pageerror", (e) => console.warn("  [PAGEERROR]", e.message));

try {
  console.log(`1. Opening GeoLibre at ${geolibreUrl}...`);
  await page.goto(geolibreUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.getByTestId("map-canvas").waitFor({ state: "visible", timeout: 35000 });
  await page.getByRole("button", { name: "Settings", exact: true }).waitFor({ state: "visible", timeout: 25000 });
  await page.waitForTimeout(1500);

  // SHOT 1: Upload geolibre-corestack-0.5.0.zip via Settings -> Manage Plugins -> Settings -> Choose .zip
  console.log("2. Installing geolibre-corestack-0.5.0.zip via Manage Plugins...");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("menuitem", { name: "Manage Plugins" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Manage Plugins").waitFor({ state: "visible" });
  await dialog.getByRole("button", { name: "Settings", exact: true }).click();
  const [fc] = await Promise.all([
    page.waitForEvent("filechooser"),
    dialog.getByRole("button", { name: /Choose \.zip/ }).click(),
  ]);
  await fc.setFiles(zipPath);
  await dialog.getByText(/Installed plugin "geolibre-corestack"/).waitFor({ state: "visible", timeout: 25000 });
  await page.waitForTimeout(400);
  await saveShot(page, "01_install_from_zip_dialog.png");

  // Close Manage Plugins and 1-click activate CoRE Stack Explorer
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Plugins", exact: true }).click();
  await page.getByRole("menuitem", { name: /CoRE Stack Explorer/ }).click();
  await page.locator(".gl-corestack-root").waitFor({ state: "visible", timeout: 20000 });
  await page.waitForTimeout(600);

  // SHOT 2: Search & Select Masalia + Guided NRM Bundles & Pre-Flight Manifest
  console.log("3. Selecting Masalia Block (Dumka, Jharkhand)...");
  const searchInput = page.locator('input[data-cs-search="1"]');
  await searchInput.fill("Masalia");
  await page.waitForTimeout(350);
  await page.locator(".gl-corestack-hit-btn").first().click();
  await page.locator(".gl-corestack-banner.is-ok").waitFor({ state: "visible", timeout: 30000 });
  await page.waitForTimeout(1800);
  const bundleSelect = page.locator(".gl-corestack-card select").nth(3);
  if ((await bundleSelect.count()) > 0) {
    await bundleSelect.selectOption("clart_water_structures").catch(() => {});
  }
  await page.waitForTimeout(500);
  await saveShot(page, "02_explorer_overview_and_bundles.png");

  // SHOT 3: Load Vivid Direct-CORS 30m CLART Raster + Annual Well Depth (MWS) + Surface Waterbodies + Drainage Lines
  console.log("4. Loading auto-styled Masalia watershed layers (CLART WMS, MWS Well Depth, Waterbodies, Drainage)...");
  const clickAddLayer = async (themeChip, displayNamePart) => {
    if (themeChip) {
      const chip = page.locator(".gl-corestack-chip", { hasText: themeChip }).first();
      if ((await chip.count()) > 0) {
        await chip.click();
        await page.waitForTimeout(200);
      }
    }
    const row = page.locator(".gl-corestack-layer-row").filter({ hasText: displayNamePart }).first();
    if ((await row.count()) === 0) return false;
    await row.locator("button", { hasText: /^(Add|Focus)$/ }).click();
    await waitNotBusy(page, 45000);
    return true;
  };
  await clickAddLayer("Water Structure Planning", "CLART");
  await clickAddLayer("Hydrology", "Well Depth");
  await clickAddLayer("Hydrology", "Surface Water Bodies");
  await clickAddLayer("Hydrology", "Drainage Lines");
  await page.waitForTimeout(3000);
  await saveShot(page, "03_styled_watershed_layers.png");

  // SHOT 4: Click-to-Inspect Socio-Ecological Meaning, 2017-2024 LULC Trajectory & Annual Water Balance Chart
  console.log("5. Running Live Site Meaning Inspector (Codes + WMS CLART + 2017-2024 LULC Trajectory + Water Balance Chart)...");
  await page.locator(".gl-corestack-tab", { hasText: "Inspect" }).click();
  await page.waitForTimeout(300);
  await page.locator("button", { hasText: "Inspect Center" }).click();
  await waitNotBusy(page, 45000);
  await page.waitForTimeout(1200);
  await saveShot(page, "04_click_inspect_meaning_and_lulc_trajectory.png");

  // SHOT 5 + ANIM 01: Live 60 FPS GPU Water-Flow Particles along DEM-oriented Streams, Rivers & Mayurakshi Canal
  console.log("6. Loading & animating 60 FPS Streams, Rivers & Mayurakshi Canal...");
  await page.locator(".gl-corestack-tab", { hasText: "Flow & Time" }).click();
  await page.waitForTimeout(300);
  await page.locator("button", { hasText: /Load & Animate Streams/ }).click();
  await waitNotBusy(page, 60000);
  await page.waitForTimeout(1400);
  await saveShot(page, "05_live_60fps_water_flow_streams_rivers_canals.png");
  for (let i = 0; i < 20; i += 1) {
    await captureFrame(page, "anim_01_live_60fps_water_flow", i);
    await page.waitForTimeout(140);
  }

  // SHOT 6 + ANIM 02: DEM D8 Raindrop Tracer + Full-Block Hover-Synced Elevation Profile in Floating Studio
  console.log("7. Dropping DEM Raindrop & sweeping Hover-Synced Elevation Profile...");
  await page.locator("button", { hasText: /Drop Raindrop on Map/ }).click();
  await page.waitForTimeout(300);
  const canvasBox = await page.getByTestId("map-canvas").boundingBox();
  if (canvasBox) {
    await page.mouse.click(canvasBox.x + canvasBox.width * 0.44, canvasBox.y + canvasBox.height * 0.42);
    await waitNotBusy(page, 45000);
    await page.waitForTimeout(1200);
  }
  const studioSvg = page.locator(".gl-corestack-studio svg.gl-corestack-svg-chart").first();
  if ((await studioSvg.count()) > 0) {
    const svgBox = await studioSvg.boundingBox();
    if (svgBox) {
      await page.mouse.move(svgBox.x + svgBox.width * 0.42, svgBox.y + svgBox.height * 0.5);
      await page.waitForTimeout(350);
      await saveShot(page, "06_raindrop_trace_and_floating_studio_profile.png");
      for (let i = 0; i < 18; i += 1) {
        const frac = 0.14 + (i / 17) * 0.8;
        await page.mouse.move(svgBox.x + svgBox.width * frac, svgBox.y + svgBox.height * 0.5);
        await page.waitForTimeout(160);
        await captureFrame(page, "anim_02_raindrop_hover_profile_sync", i);
      }
      await page.mouse.move(10, 10);
    }
  } else {
    await saveShot(page, "06_raindrop_trace_and_floating_studio_profile.png");
  }

  // SHOT 7: MWS 12_309695 Inflow / Outflow Cascade (Now styled with mws_flow_role & auto-zoomed!)
  console.log("8. Tracing MWS 12_309695 Inflow/Outflow Cascade...");
  const mwsInput = page.locator(".gl-corestack-card input[placeholder*='MWS UID']").first();
  if ((await mwsInput.count()) > 0) {
    await mwsInput.fill("12_309695");
    await page.locator("button", { hasText: "Trace UID" }).click();
    await waitNotBusy(page, 45000);
    await page.waitForTimeout(1800);
  }
  await saveShot(page, "07_mws_inflow_outflow_cascade_gates.png");

  // Clean up base clutter before single-focus Time-Series & 3D Extrusion animations
  await page.locator("button", { hasText: "Clear Flow" }).click().catch(() => {});
  await hideLayerGroupByText(page, "CoRE Stack — MWS 12_309695");
  await hideLayerGroupByText(page, "CoRE Stack — Water Flow");
  await hideLayerGroupByText(page, "CoRE Stack — Masalia");

  // ANIM 03: 14-Day Fortnightly Water Balance (RunOff, 2D)
  console.log("9. Animating 14-Day Fortnightly Water Balance (RunOff 2D & 3D Extruded Monsoon Peak)...");
  await page.locator("button", { hasText: /14-Day Water Balance/ }).click();
  await waitNotBusy(page, 50000);
  const pauseBtn = page.locator(".gl-corestack-studio button", { hasText: "|| Pause" }).first();
  if ((await pauseBtn.count()) > 0) await pauseBtn.click();
  await page.waitForTimeout(400);

  const scrub = page.locator(".gl-corestack-studio input.gl-corestack-range").first();
  if ((await scrub.count()) > 0) {
    const maxIdx = Number((await scrub.getAttribute("max")) || "20");
    // Find monsoon indices (July-Oct) or step across 16 frames
    const startIdx = Math.max(0, maxIdx - 28);
    let fIdx = 0;
    for (let idx = startIdx; idx <= maxIdx && fIdx < 16; idx += Math.max(1, Math.floor((maxIdx - startIdx) / 15))) {
      await setScrubValue(scrub, idx);
      await page.waitForTimeout(320);
      await captureFrame(page, "anim_03_fortnightly_water_balance_runoff", fIdx);
      fIdx += 1;
    }

    // SHOT 8 + ANIM 04: GeoLibre-Exclusive 3D Extruded Fortnightly Water Balance at Peak Monsoon + Pitch 56 deg!
    const toggle3dBars = page.locator(".gl-corestack-studio button", { hasText: /3D Bars:/ }).first();
    if ((await toggle3dBars.count()) > 0) {
      await toggle3dBars.click();
      await page.waitForTimeout(1600);
    }
    // Scan for the peak monsoon step (highest mean RunOff bar -> tallest 3D bars!)
    let peakIdx = Math.min(maxIdx, startIdx + 6);
    let peakVal = -1;
    for (let idx = 0; idx <= maxIdx; idx += 1) {
      await setScrubValue(scrub, idx);
      const cap = (await page.locator(".gl-corestack-studio .gl-corestack-chart-caption").first().textContent().catch(() => "")) || "";
      const m = /RunOff:\s*([0-9.]+)\s*mm/i.exec(cap);
      if (m && Number(m[1]) > peakVal) {
        peakVal = Number(m[1]);
        peakIdx = idx;
      }
    }
    await setScrubValue(scrub, peakIdx);
    await page.waitForTimeout(1200);
    await saveShot(page, "08_fortnightly_water_balance_3d_extrusion.png");

    // Capture 14-frame 3D extrusion monsoon cycle centered around the peak
    const seqStart = Math.max(0, peakIdx - 6);
    const seqEnd = Math.min(maxIdx, seqStart + 13);
    let f3d = 0;
    for (let idx = seqStart; idx <= seqEnd; idx += 1) {
      await setScrubValue(scrub, idx);
      await page.waitForTimeout(350);
      await captureFrame(page, "anim_04_fortnightly_3d_extrusion_cycle", f3d);
      f3d += 1;
    }
  } else {
    await saveShot(page, "08_fortnightly_water_balance_3d_extrusion.png");
  }

  // Return cleanly to crisp 2D top-down & hide Fortnightly 3D layer so Waterbodies / Swipe / Stress are unobstructed
  const header3dBtn = page.locator(".gl-corestack-header-actions button[title*='3D']").first();
  if ((await header3dBtn.count()) > 0) {
    await header3dBtn.click();
    await page.waitForTimeout(1400);
  }
  await hideLayerByName(page, "Fortnightly RunOff");

  // SHOT 9 + ANIM 05: Unobstructed Seasonal Surface Waterbodies (Kharif -> Rabi -> Zaid)
  console.log("10. Animating unobstructed Seasonal Surface Waterbodies (Kharif -> Rabi -> Zaid)...");
  await page.locator("button", { hasText: /Seasonal Ponds/ }).click();
  await waitNotBusy(page, 45000);
  const pauseSwb = page.locator(".gl-corestack-studio button", { hasText: "|| Pause" }).first();
  if ((await pauseSwb.count()) > 0) await pauseSwb.click();
  await page.waitForTimeout(400);
  const scrubSwb = page.locator(".gl-corestack-studio input.gl-corestack-range").first();
  if ((await scrubSwb.count()) > 0) {
    const maxSwb = Number((await scrubSwb.getAttribute("max")) || "10");
    await setScrubValue(scrubSwb, 0);
    await page.waitForTimeout(800);
    await saveShot(page, "09_waterbodies_kharif_rabi_zaid_cycle.png");

    const countFrames = Math.min(maxSwb + 1, 15);
    for (let idx = 0; idx < countFrames; idx += 1) {
      await setScrubValue(scrubSwb, idx);
      await page.waitForTimeout(350);
      await captureFrame(page, "anim_05_waterbodies_kharif_rabi_zaid_cycle", idx);
    }
  } else {
    await saveShot(page, "09_waterbodies_kharif_rabi_zaid_cycle.png");
  }

  // Close floating studio & hide Time-Series group for clean Split Swipe & Stress Diagnostic
  const closeStudioBtn = page.locator("button[aria-label*='Close']").filter({ has: page.locator("svg") });
  const studioClose = page.locator("div").filter({ hasText: "CoRE Stack Flow & Charts" }).locator("button").first();
  await studioClose.click().catch(() => {});
  await hideLayerGroupByText(page, "CoRE Stack — Time-Series");

  // SHOT 10 + ANIM 06: 1-Click GeoLibre Split Swipe Comparison (10m IndiaSAT LULC 2017 vs 2024)
  console.log("11. Launching GeoLibre 1-Click Split Swipe (10m IndiaSAT LULC 2017 vs 2024)...");
  await page.locator(".gl-corestack-tab", { hasText: "Explore" }).click();
  await page.waitForTimeout(300);
  const lulcChip = page.locator(".gl-corestack-chip", { hasText: "Land Use Land Cover" }).first();
  if ((await lulcChip.count()) > 0) {
    await lulcChip.click();
    await page.waitForTimeout(250);
  }
  const swipeBtn = page.locator(".gl-corestack-layer-row button", { hasText: "⇄" }).first();
  if ((await swipeBtn.count()) > 0) {
    await swipeBtn.click();
    await page.waitForTimeout(4000);
    await saveShot(page, "10_multiyear_lulc_swipe_compare.png");
    const mapBox = await page.getByTestId("map-canvas").boundingBox();
    const swiper = page.locator(".compare-swiper-vertical, .swipe-divider, [class*='swipe'] input[type='range']").first();
    if (mapBox) {
      const positions = [0.22, 0.30, 0.38, 0.46, 0.54, 0.62, 0.70, 0.78, 0.70, 0.60, 0.50, 0.40, 0.30, 0.22];
      for (let i = 0; i < positions.length; i += 1) {
        const hb = await swiper.boundingBox().catch(() => null);
        if (hb) {
          await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
          await page.mouse.down();
          await page.mouse.move(mapBox.x + mapBox.width * positions[i], hb.y + hb.height / 2, { steps: 3 });
          await page.mouse.up();
        }
        await page.waitForTimeout(280);
        await captureFrame(page, "anim_06_lulc_swipe_compare", i);
      }
    }
    // Deactivate swipe before Stress Diagnostic
    await page.getByRole("button", { name: "Plugins", exact: true }).click();
    await page.getByRole("menuitem", { name: /Layer Swipe/ }).click().catch(() => {});
    await page.keyboard.press("Escape");
  } else {
    await saveShot(page, "10_multiyear_lulc_swipe_compare.png");
  }

  // SHOT 11 & 12: Unobstructed Watershed Stress Diagnostic + Indicator Explorer + AOI Breakdown + NRM Suitability
  console.log("12. Running Watershed Stress Diagnostic, AOI Breakdown & Check Dams Suitability...");
  await page.locator(".gl-corestack-tab", { hasText: "Analyze & DPR" }).click();
  await page.waitForTimeout(300);
  await page.locator("button", { hasText: /Run Multi-Layer Stress Diagnostic/ }).click();
  await waitNotBusy(page, 60000);
  await page.waitForTimeout(1200);
  await saveShot(page, "11_watershed_stress_diagnostic_and_indicator_explorer.png");

  await page.locator("button", { hasText: /Compute Hectare Breakdown/ }).click();
  await waitNotBusy(page, 45000);
  await page.locator("button", { hasText: /Check Dams/ }).first().click();
  await waitNotBusy(page, 45000);
  await page.waitForTimeout(1200);
  await saveShot(page, "12_nrm_suitability_and_aoi_breakdown.png");

  const diagFinal = await page.getByText(/Diagnostics: \d+/).textContent().catch(() => "n/a");
  console.log(`13. Live GeoLibre session completed cleanly (${diagFinal}).`);

  // SHOT 13: Render our actual exported A4 Gram Sabha DPR HTML Report
  console.log("14. Capturing real exported Gram Sabha A4 DPR HTML report...");
  const dprPage = await context.newPage();
  await dprPage.setViewportSize({ width: 1280, height: 960 });
  await dprPage.goto(pathToFileURL(dprHtmlPath).href, { waitUntil: "load" });
  await dprPage.waitForTimeout(400);
  await dprPage.screenshot({ path: join(mediaDir, "13_gram_sabha_dpr_html_report.png"), type: "png" });
  console.log("  [SHOT] 13_gram_sabha_dpr_html_report.png");
  await dprPage.close();
} finally {
  await browser.close();
}
