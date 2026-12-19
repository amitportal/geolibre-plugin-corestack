/**
 * Focused clean re-capture of 3D Showcase 2 (DeltaG, zero RunOff overlap)
 * and 3D Showcase 3 (Watershed Stress Diagnostic 3D Choropleth + Ctrl+Drag smooth
 * orbital turntable flyaround, zero context menu, zero Time-Series overlap).
 */

import { mkdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const mediaDir = join(rootDir, "docs/tutorial/media");
const framesDir =
  process.env.TUTORIAL_FRAMES_DIR ||
  "/home/kamit/.gemini/antigravity/brain/c9cdf937-03b9-489d-b224-1fafeae4a6c1/scratch/tutorial-frames";
const geolibreUrl = process.env.GEOLIBRE_URL || "http://127.0.0.1:4179/";
const zipPath = join(rootDir, "geolibre-plugin/geolibre-corestack-0.5.0.zip");

const req = createRequire("/home/kamit/core-stack/GeoLibre/package.json");
const { chromium } = req("playwright-core");

for (const seq of ["anim_07_3d_groundwater_deltag_cycle", "anim_08_3d_choropleth_orbit"]) {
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

async function setScrubValue(scrub, idx) {
  await scrub.evaluate((el, val) => {
    el.value = String(val);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, idx);
}

async function openFreshMasaliaPage(browser) {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await page.goto(geolibreUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.getByTestId("map-canvas").waitFor({ state: "visible", timeout: 35000 });
  await page.getByRole("button", { name: "Settings", exact: true }).waitFor({ state: "visible", timeout: 25000 });
  await page.waitForTimeout(1000);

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
  await page.waitForTimeout(250);

  await page.getByRole("button", { name: "Plugins", exact: true }).click();
  await page.getByRole("menuitem", { name: /CoRE Stack Explorer/ }).click();
  await page.locator(".gl-corestack-root").waitFor({ state: "visible", timeout: 20000 });
  await page.waitForTimeout(400);

  await page.locator('input[data-cs-search="1"]').fill("Masalia");
  await page.waitForTimeout(300);
  await page.locator(".gl-corestack-hit-btn").first().click();
  await page.locator(".gl-corestack-banner.is-ok").waitFor({ state: "visible", timeout: 30000 });
  await page.waitForTimeout(1000);
  return { context, page };
}

async function orbitMapCtrlDrag(page, dxPx) {
  const box = await page.getByTestId("map-canvas").boundingBox();
  if (!box) return;
  const cx = box.x + box.width * 0.48;
  const cy = box.y + box.height * 0.52;
  await page.keyboard.down("Control");
  await page.mouse.move(cx, cy);
  await page.mouse.down({ button: "left" });
  await page.mouse.move(cx + dxPx, cy, { steps: 6 });
  await page.mouse.up({ button: "left" });
  await page.keyboard.up("Control");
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

try {
  // =========================================================================
  // CLEAN SHOWCASE 2: Fortnightly Groundwater DeltaG (3D Overdraft vs Recharge)
  // =========================================================================
  console.log("1. Opening fresh GeoLibre page for clean 3D DeltaG showcase...");
  {
    const { context, page } = await openFreshMasaliaPage(browser);
    await page.locator(".gl-corestack-tab", { hasText: "Flow & Time" }).click();
    await page.waitForTimeout(300);

    const tsCard = page.locator(".gl-corestack-card").filter({ hasText: "Hydrological Time-Series Animation" }).first();
    const metricSelect = tsCard.locator("select").first();
    const chk3d = tsCard.locator("input[type='checkbox']").first();
    await metricSelect.selectOption("DeltaG");
    if (!(await chk3d.isChecked())) await chk3d.check();
    await tsCard.locator("button", { hasText: /14-Day Water Balance/ }).click();
    await waitNotBusy(page, 60000);

    const pauseBtn = page.locator(".gl-corestack-studio button", { hasText: "|| Pause" }).first();
    if ((await pauseBtn.count()) > 0) await pauseBtn.click();
    await page.waitForTimeout(1600);

    const scrub = page.locator(".gl-corestack-studio input.gl-corestack-range").first();
    const maxDg = Number((await scrub.getAttribute("max")) || "20");

    let minDgIdx = 7;
    let minDgVal = Infinity;
    let maxDgIdx = 23;
    let maxDgVal = -Infinity;
    for (let idx = 0; idx <= maxDg; idx += 1) {
      await setScrubValue(scrub, idx);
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

    // Hero shot at deep crimson overdraft frame (#7)
    await setScrubValue(scrub, minDgIdx);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(mediaDir, "14_3d_groundwater_deltag_recharge_vs_draft.png"), type: "png" });
    console.log("  [SHOT] 14_3d_groundwater_deltag_recharge_vs_draft.png");

    // 20 frames spanning crimson overdraft -> winter Rabi -> cobalt monsoon recharge!
    const dgStart = Math.max(0, Math.min(minDgIdx, maxDgIdx) - 2);
    const dgEnd = Math.min(maxDg, dgStart + 19);
    let fdg = 0;
    for (let idx = dgStart; idx <= dgEnd; idx += 1) {
      await setScrubValue(scrub, idx);
      await page.waitForTimeout(420);
      await page.screenshot({
        path: join(framesDir, "anim_07_3d_groundwater_deltag_cycle", `frame_${String(fdg).padStart(3, "0")}.png`),
        type: "png",
      });
      fdg += 1;
    }
    await context.close();
  }

  // =========================================================================
  // CLEAN SHOWCASE 3: 3D Extruded Watershed Stress Indicator + Smooth Orbital Flyaround
  // =========================================================================
  console.log("2. Opening fresh GeoLibre page for clean 3D Indicator Choropleth Orbital Flyaround...");
  {
    const { context, page } = await openFreshMasaliaPage(browser);
    await page.locator(".gl-corestack-tab", { hasText: "Analyze & DPR" }).click();
    await page.waitForTimeout(300);
    await page.locator("button", { hasText: /Run Multi-Layer Stress Diagnostic/ }).click();
    await waitNotBusy(page, 60000);
    await page.waitForTimeout(1000);

    const indCard = page.locator(".gl-corestack-card").filter({ hasText: "Vector Indicator Explorer" }).first();
    await indCard.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);

    const selects = indCard.locator("select");
    // Only 1 vector layer exists (Watershed Stress Diagnostic) -> select single_kharif_pct + ylorrd + 3D Extrude!
    await selects.nth(1).selectOption("single_kharif_pct").catch(async () => {
      await selects.nth(1).selectOption("area_in_ha").catch(() => {});
    });
    await page.waitForTimeout(250);
    await selects.nth(2).selectOption("ylorrd").catch(() => {});
    await page.waitForTimeout(250);
    const chk3d = indCard.locator("input[type='checkbox']").first();
    if (!(await chk3d.isChecked())) await chk3d.check();
    await indCard.locator("button", { hasText: "Apply Style" }).click();
    await page.waitForTimeout(2000);

    const canvasBox = await page.getByTestId("map-canvas").boundingBox();
    if (canvasBox) {
      await page.mouse.move(canvasBox.x + canvasBox.width * 0.48, canvasBox.y + canvasBox.height * 0.5);
      await page.mouse.wheel(0, -180);
      await page.waitForTimeout(1000);
    }
    await page.screenshot({ path: join(mediaDir, "15_3d_indicator_choropleth_orbit.png"), type: "png" });
    console.log("  [SHOT] 15_3d_indicator_choropleth_orbit.png");

    // 24-frame smooth orbital turntable flyaround via Ctrl+Left-Drag (ZERO context menu!)
    for (let i = 0; i < 24; i += 1) {
      await page.screenshot({
        path: join(framesDir, "anim_08_3d_choropleth_orbit", `frame_${String(i).padStart(3, "0")}.png`),
        type: "png",
      });
      await orbitMapCtrlDrag(page, 34);
      await page.waitForTimeout(260);
    }
    const diag = await page.getByText(/Diagnostics: \d+/).textContent().catch(() => "n/a");
    console.log(`3. Clean 3D showcases completed (${diag}).`);
    await context.close();
  }
} finally {
  await browser.close();
}
