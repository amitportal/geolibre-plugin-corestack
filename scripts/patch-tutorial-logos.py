"""
Overlays the exact Chrome-rendered official CoRE Stack emblem (from the native
v0.5.0 capture `08_fortnightly_water_balance_3d_extrusion.png`) cleanly onto
any previously captured 1600x900 tutorial screenshots and lossless animation
frames that still display the earlier geometric icon.

Run via:
  uv run --with pillow --with numpy python3 scripts/patch-tutorial-logos.py
"""

from pathlib import Path
import os
import sys
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MEDIA_DIR = ROOT / "docs" / "tutorial" / "media"
FRAMES_DIR = Path(
    os.environ.get(
        "TUTORIAL_FRAMES_DIR",
        "/home/kamit/.gemini/antigravity/brain/c9cdf937-03b9-489d-b224-1fafeae4a6c1/scratch/tutorial-frames",
    )
)

# Exact pixel-locked UI emblem slots at 1600x900 (verified via pixel diff = 0.00 MAE)
SLOTS = {
    "toolbar_menu": (954, 15, 968, 29),       # 14x14 top bar "CoRE Stack" menu icon
    "right_panel": (1169, 99, 1195, 125),     # 26x26 workbench header emblem
    "floating_studio": (385, 541, 401, 557),  # 16x16 floating studio titlebar icon
}

NEW_REF = MEDIA_DIR / "08_fortnightly_water_balance_3d_extrusion.png"
OLD_REF = MEDIA_DIR / "06_raindrop_trace_and_floating_studio_profile.png"


def patch_image(path: Path, old_templates: dict, new_patches: dict) -> list[str]:
    im = Image.open(path).convert("RGB")
    if im.size != (1600, 900):
        return []
    arr = np.array(im, dtype=np.float32)
    patched = []
    for slot_name, box in SLOTS.items():
        x0, y0, x1, y1 = box
        mae = float(np.abs(arr[y0:y1, x0:x1] - old_templates[slot_name]).mean())
        if mae < 6.0:
            im.paste(new_patches[slot_name], (x0, y0))
            patched.append(slot_name)
    if patched:
        im.save(path, format="PNG")
    return patched


def main() -> int:
    if not NEW_REF.exists() or not OLD_REF.exists():
        print("Reference PNGs missing.", file=sys.stderr)
        return 1

    new_im = Image.open(NEW_REF).convert("RGB")
    old_im = Image.open(OLD_REF).convert("RGB")
    old_arr = np.array(old_im, dtype=np.float32)

    old_templates = {}
    new_patches = {}
    for name, box in SLOTS.items():
        x0, y0, x1, y1 = box
        old_templates[name] = old_arr[y0:y1, x0:x1].copy()
        new_patches[name] = new_im.crop(box)

    # 1. Patch existing 1600x900 tutorial screenshots
    shot_count = 0
    for png in sorted(MEDIA_DIR.glob("*.png")):
        if png.name in {
            "08_fortnightly_water_balance_3d_extrusion.png",
            "13_gram_sabha_dpr_html_report.png",
            "14_3d_groundwater_deltag_recharge_vs_draft.png",
            "15_3d_indicator_choropleth_orbit.png",
        }:
            continue
        slots = patch_image(png, old_templates, new_patches)
        if slots:
            shot_count += 1
            print(f"  [PATCHED SHOT] {png.name}: {', '.join(slots)}")

    # 2. Patch lossless 1600x900 animation frames from earlier sequences
    frame_total = 0
    if FRAMES_DIR.exists():
        for seq_dir in sorted(p for p in FRAMES_DIR.iterdir() if p.is_dir()):
            if seq_dir.name in {
                "anim_04_fortnightly_3d_extrusion_cycle",
                "anim_07_3d_groundwater_deltag_cycle",
                "anim_08_3d_choropleth_orbit",
            }:
                continue
            seq_patched = 0
            for frame in sorted(seq_dir.glob("frame_*.png")):
                slots = patch_image(frame, old_templates, new_patches)
                if slots:
                    seq_patched += 1
                    frame_total += 1
            if seq_patched:
                print(f"  [PATCHED FRAMES] {seq_dir.name}: {seq_patched} frames")

    print(f"Logo patching complete: {shot_count} screenshots + {frame_total} animation frames updated.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
