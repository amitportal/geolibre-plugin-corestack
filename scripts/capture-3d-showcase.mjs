/**
 * Captures 3 cinematic live 3D Extruded Animated Map showcases + refreshes the A4 DPR
 * report screenshot inside a live GeoLibre Web instance wearing the official CoRE Stack emblem:
 *
 *  1. 08_fortnightly_water_balance_3d_extrusion.png + anim_04_fortnightly_3d_extrusion_cycle
 *     (3D Fortnightly Surface Runoff monsoon skyline erupting from flat dry plains to 4.8 km towers)
 *  2. 14_3d_groundwater_deltag_recharge_vs_draft.png + anim_07_3d_groundwater_deltag_cycle
 *     (3D Fortnightly Groundwater DeltaG: crimson pumping overdraft spires vs cobalt monsoon recharge towers)
 *  3. 15_3d_indicator_choropleth_orbit.png + anim_08_3d_choropleth_orbit
 *     (3D Extruded Vector Indicator Choropleth — Rainfed Single-Kharif % — with smooth orbital 3D flyaround)
 *  4. 13_gram_sabha_dpr_html_report.png
 *     (Re-captured A4 Gram Sabha DPR HTML Report with the official CoRE Stack emblem)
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
for (const seq of [
  "anim_04_fortnightly_3d_extrusion_cycle",
  "anim_07_3d_groundwater_deltag_cycle",
  "anim_08_3d_choropleth_orbit",
]) {
  await rm(join(framesDir, seq), { recursive: true, force: true });
  await mkdir(join(framesDir, seq), { recursive: true });
}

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
  const fname = `frame_${String(idx).padStart(3, "0")}.png`;
  await page.screenshot({ path: join(dir, fname), type: "png" });
}

async function setScrubValue(scrub, idx) {
  await scrub.evaluate((el, val) => {
    el.value = String(val);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, idx);
}

async function hideLayerExact(page, needle) {
  const clicked = await page.evaluate((part) => {
    const aside = document.querySelector("aside");
    if (!aside) return false;
    const buttons = aside.querySelectorAll(
      "button[title='Hide layer'], button[aria-label='Hide layer'], button[title='Hide group'], button[aria-label='Hide group'], button[title*='Hide'], button[aria-label*='Hide']",
    );
    for (const btn of buttons) {
      const container = btn.parentElement;
      if (container && container.textContent && container.textContent.includes(part)) {
        btn.click();
        return true;
      }
    }
    return false;
  }, needle);
  console.log(`   [HIDE "${needle}"] -> ${clicked}`);
  await page.waitForTimeout(350);
}

async function closeFloatingStudio(page) {
  const closed = await page.evaluate(() => {
    const studio = document.querySelector(".gl-corestack-studio");
    if (!studio) return false;
    // Walk up 2-4 levels to find the floating window container containing the titlebar X button
    let node = studio.parentElement;
    for (let i = 0; i < 4 && node; i += 1) {
      if (node.textContent && node.textContent.includes("CoRE Stack Flow & Charts")) {
        const btns = Array.from(node.querySelectorAll("button")).filter(
          (b) => !studio.contains(b),
        );
        const closeBtn = btns[btns.length - 1];
        if (closeBtn) {
          closeBtn.click();
          return true;
        }
      }
      node = node.parentElement;
    }
    return false;
  });
  console.log(`   [CLOSE STUDIO] -> ${closed}`);
  await page.waitForTimeout(350);
}

async function orbitMapRightDrag(page, dxPx, dyPx = 0) {
  const box = await page.getByTestId("map-canvas").boundingBox();
  if (!box) return;
  const cx = box.x + box.width * 0.48;
  const cy = box.y + box.height * 0.52;
  await page.mouse.move(cx, cy);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(cx + dxPx, cy + dyPx, { steps: 5 });
  await page.mouse.up({ button: "right" });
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
  console.log(`1. Opening GeoLibre at ${geolibreUrl} & installing updated v0.5.0 zip...`);
  await page.goto(geolibreUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.getByTestId("map-canvas").waitFor({ state: "visible", timeout: 35000 });
  await page.getByRole("button", { name: "Settings", exact: true }).waitFor({ state: "visible", timeout: 25000 });
  await page.waitForTimeout(1200);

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
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  await page.getByRole("button", { name: "Plugins", exact: true }).click();
  await page.getByRole("menuitem", { name: /CoRE Stack Explorer/ }).click();
  await page.locator(".gl-corestack-root").waitFor({ state: "visible", timeout: 20000 });
  await page.waitForTimeout(500);

  console.log("2. Selecting Masalia Block (Dumka, Jharkhand)...");
  const searchInput = page.locator('input[data-cs-search="1"]');
  await searchInput.fill("Masalia");
  await page.waitForTimeout(350);
  await page.locator(".gl-corestack-hit-btn").first().click();
  await page.locator(".gl-corestack-banner.is-ok").waitFor({ state: "visible", timeout: 30000 });
  await page.waitForTimeout(1200);

  // =========================================================================
  // 3D SHOWCASE 1: Fortnightly Surface Runoff 3D Extruded Monsoon Skyline
  // =========================================================================
  console.log("3. Capturing 3D Showcase 1: Fortnightly Surface Runoff 3D Extruded Monsoon Skyline...");
  await page.locator(".gl-corestack-tab", { hasText: "Flow & Time" }).click();
  await page.waitForTimeout(300);

  const tsCard = page.locator(".gl-corestack-card").filter({ hasText: "Hydrological Time-Series Animation" }).first();
  const metricSelect = tsCard.locator("select").first();
  const chk3d = tsCard.locator("input[type='checkbox']").first();
  if (!(await chk3d.isChecked())) await chk3d.check();
  await metricSelect.selectOption("RunOff");
  await tsCard.locator("button", { hasText: /14-Day Water Balance/ }).click();
  await waitNotBusy(page, 60000);

  const pauseBtn = page.locator(".gl-corestack-studio button", { hasText: "|| Pause" }).first();
  if ((await pauseBtn.count()) > 0) await pauseBtn.click();
  await page.waitForTimeout(1600);

  const scrub = page.locator(".gl-corestack-studio input.gl-corestack-range").first();
  const maxIdx = Number((await scrub.getAttribute("max")) || "20");

  // Find peak monsoon Runoff frame across the series
  let peakRunoffIdx = Math.floor(maxIdx / 2);
  let peakRunoffVal = -1;
  for (let idx = 0; idx <= maxIdx; idx += 1) {
    await setScrubValue(scrub, idx);
    const cap =
      (await page.locator(".gl-corestack-studio .gl-corestack-chart-caption").first().textContent().catch(() => "")) ||
      "";
    const m = /RunOff:\s*([0-9.]+)\s*mm/i.exec(cap);
    if (m && Number(m[1]) > peakRunoffVal) {
      peakRunoffVal = Number(m[1]);
      peakRunoffIdx = idx;
    }
  }
  console.log(`   Peak RunOff frame = #${peakRunoffIdx} (${peakRunoffVal} mm mean)`);

  await setScrubValue(scrub, peakRunoffIdx);
  await page.waitForTimeout(1400);
  await saveShot(page, "08_fortnightly_water_balance_3d_extrusion.png");

  // Capture 18-frame monsoon surge & recession in 3D (dry -> rising -> peak 4.8km towers -> recession)
  const roStart = Math.max(0, peakRunoffIdx - 7);
  const roEnd = Math.min(maxIdx, roStart + 17);
  let f = 0;
  for (let idx = roStart; idx <= roEnd; idx += 1) {
    await setScrubValue(scrub, idx);
    await page.waitForTimeout(420);
    await captureFrame(page, "anim_04_fortnightly_3d_extrusion_cycle", f);
    f += 1;
  }

  // =========================================================================
  // 3D SHOWCASE 2: Fortnightly Groundwater DeltaG 3D (Crimson Overdraft vs Cobalt Recharge)
  // =========================================================================
  console.log("4. Capturing 3D Showcase 2: Fortnightly Groundwater DeltaG (3D Overdraft vs Recharge)...");
  await hideLayerExact(page, "Fortnightly RunOff");
  await metricSelect.selectOption("DeltaG");
  if (!(await chk3d.isChecked())) await chk3d.check();
  await tsCard.locator("button", { hasText: /14-Day Water Balance/ }).click();
  await waitNotBusy(page, 60000);

  const pauseDg = page.locator(".gl-corestack-studio button", { hasText: "|| Pause" }).first();
  if ((await pauseDg.count()) > 0) await pauseDg.click();
  await page.waitForTimeout(1600);

  const scrubDg = page.locator(".gl-corestack-studio input.gl-corestack-range").first();
  const maxDg = Number((await scrubDg.getAttribute("max")) || "20");

  // Scan DeltaG frames via the chart caption ("... · DeltaG: -18.42 mm · ...")
  let minDgIdx = 0;
  let minDgVal = Infinity;
  let maxDgIdx = 0;
  let maxDgVal = -Infinity;
  for (let idx = 0; idx <= maxDg; idx += 1) {
    await setScrubValue(scrubDg, idx);
    const cap =
      (await page.locator(".gl-corestack-studio .gl-corestack-chart-caption").first().textContent().catch(() => "")) ||
      "";
    const m = /DeltaG:\s*(-?[0-9.]+)\s*mm/i.exec(cap);
    if (m) {
      const v = Number(m[1]);
      if (v < minDgVal) {
        minDgVal = v;
        minDgIdx = idx;
      }
      if (v > maxDgVal) {
        maxDgVal = v;
        maxDgIdx = idx;
      }
    }
  }
  console.log(`   DeltaG extremes: min=#${minDgIdx} (${minDgVal} mm), max=#${maxDgIdx} (${maxDgVal} mm)`);

  // Pick a 20-frame window spanning both strong overdraft & peak recharge
  let dgStart = Math.max(0, Math.min(minDgIdx, maxDgIdx) - 2);
  let dgEnd = Math.min(maxDg, dgStart + 19);
  if (Math.max(minDgIdx, maxDgIdx) > dgEnd) {
    dgStart = Math.max(0, maxDgIdx - 8);
    dgEnd = Math.min(maxDg, dgStart + 19);
  }

  // Hero shot at the most dramatic high-contrast DeltaG frame (prefer deep negative overdraft vs recharge)
  const heroDgIdx = Number.isFinite(minDgVal) && minDgVal < -5 ? minDgIdx : maxDgIdx;
  await setScrubValue(scrubDg, heroDgIdx);
  await page.waitForTimeout(1400);
  await saveShot(page, "14_3d_groundwater_deltag_recharge_vs_draft.png");

  let fdg = 0;
  for (let idx = dgStart; idx <= dgEnd; idx += 1) {
    await setScrubValue(scrubDg, idx);
    await page.waitForTimeout(420);
    await captureFrame(page, "anim_07_3d_groundwater_deltag_cycle", fdg);
    fdg += 1;
  }

  // =========================================================================
  // 3D SHOWCASE 3: 3D Extruded Vector Indicator Choropleth + Smooth Orbital Flyaround
  // =========================================================================
  console.log("5. Capturing 3D Showcase 3: 3D Extruded Indicator Choropleth + Smooth Orbital Flyaround...");
  await closeFloatingStudio(page);
  await hideLayerExact(page, "Fortnightly DeltaG");
  await hideLayerExact(page, "CoRE Stack — Time-Series");
  await page.waitForTimeout(400);

  await page.locator(".gl-corestack-tab", { hasText: "Analyze & DPR" }).click();
  await page.waitForTimeout(300);
  await page.locator("button", { hasText: /Run Multi-Layer Stress Diagnostic/ }).click();
  await waitNotBusy(page, 60000);
  await page.waitForTimeout(1000);

  const indCard = page
    .locator(".gl-corestack-card")
    .filter({ hasText: "Vector Indicator Explorer" })
    .first();
  await indCard.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);

  const indSelects = indCard.locator("select");
  if ((await indSelects.count()) >= 3) {
    // Select field = single_kharif_pct (Rainfed Single-Kharif Cropping %) and ramp = ylorrd
    await indSelects.nth(1).selectOption("single_kharif_pct").catch(async () => {
      await indSelects.nth(1).selectOption("area_in_ha").catch(() => {});
    });
    await page.waitForTimeout(250);
    await indSelects.nth(2).selectOption("ylorrd").catch(() => {});
    await page.waitForTimeout(200);
  }
  const indChk3d = indCard.locator("input[type='checkbox']").first();
  if (!(await indChk3d.isChecked())) await indChk3d.check();
  await indCard.locator("button", { hasText: "Apply Style" }).click();
  await page.waitForTimeout(2000);

  // Subtle zoom-in on center so the 3D watershed blocks look monumental
  const canvasBox = await page.getByTestId("map-canvas").boundingBox();
  if (canvasBox) {
    await page.mouse.move(canvasBox.x + canvasBox.width * 0.48, canvasBox.y + canvasBox.height * 0.5);
    await page.mouse.wheel(0, -180);
    await page.waitForTimeout(900);
  }
  await saveShot(page, "15_3d_indicator_choropleth_orbit.png");

  // Smooth 24-frame 3D turntable orbital flyaround via MapLibre right-click drag
  for (let i = 0; i < 24; i += 1) {
    await captureFrame(page, "anim_08_3d_choropleth_orbit", i);
    await orbitMapRightDrag(page, 28, 0);
    await page.waitForTimeout(280);
  }

  const diagFinal = await page.getByText(/Diagnostics: \d+/).textContent().catch(() => "n/a");
  console.log(`6. Live 3D Showcase capture finished cleanly (${diagFinal}).`);

  // =========================================================================
  // Refresh Shot 13: Printable A4 Gram Sabha DPR HTML Report (official logo!)
  // =========================================================================
  console.log("7. Re-capturing Gram Sabha A4 DPR HTML Report with official CoRE Stack emblem...");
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
