"""
Encodes captured live GeoLibre frame sequences into crisp web-optimized GIFs
and 16:9 H.264 MP4 videos inside `docs/tutorial/media/`.
Run via:
  uv run --with pillow --with imageio --with imageio-ffmpeg python3 scripts/encode-tutorial-media.py
"""

from pathlib import Path
import os
import subprocess
import sys
from PIL import Image
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent.parent
MEDIA_DIR = ROOT / "docs" / "tutorial" / "media"
FRAMES_DIR = Path(
    os.environ.get(
        "TUTORIAL_FRAMES_DIR",
        "/home/kamit/.gemini/antigravity/brain/c9cdf937-03b9-489d-b224-1fafeae4a6c1/scratch/tutorial-frames",
    )
)
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

SEQ_FPS = {
    "anim_01_live_60fps_water_flow": 6,
    "anim_02_raindrop_hover_profile_sync": 5,
    "anim_03_fortnightly_water_balance_runoff": 3,
    "anim_04_fortnightly_3d_extrusion_cycle": 3,
    "anim_05_waterbodies_kharif_rabi_zaid_cycle": 2.5,
    "anim_06_lulc_swipe_compare": 5,
    "anim_07_3d_groundwater_deltag_cycle": 3,
    "anim_08_3d_choropleth_orbit": 6,
}


def encode_sequence(seq_dir: Path) -> None:
    name = seq_dir.name
    frames = sorted(seq_dir.glob("frame_*.png"))
    if len(frames) < 2:
        print(f"Skipping {name}: only {len(frames)} frame(s)")
        return

    fps = SEQ_FPS.get(name, 4)
    mp4_out = MEDIA_DIR / f"{name}.mp4"
    gif_out = MEDIA_DIR / f"{name}.gif"

    # 1. Crisp 1600x900 H.264 MP4 (universally playable in browsers, QuickTime & YouTube)
    cmd = [
        FFMPEG,
        "-y",
        "-framerate",
        str(fps),
        "-i",
        str(seq_dir / "frame_%03d.png"),
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-crf",
        "21",
        "-movflags",
        "+faststart",
        str(mp4_out),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    # 2. Compact crisp 960x540 adaptive-palette GIF for GitHub Markdown README/TUTORIAL.md
    pil_frames = []
    for f in frames:
        im = Image.open(f).convert("RGB").resize((960, 540), Image.Resampling.LANCZOS)
        pil_frames.append(im.convert("P", palette=Image.Palette.ADAPTIVE, colors=192))

    duration_ms = int(round(1000 / fps))
    pil_frames[0].save(
        gif_out,
        save_all=True,
        append_images=pil_frames[1:],
        duration=duration_ms,
        loop=0,
        optimize=True,
    )
    print(
        f"  [ENCODED] {name}: MP4={mp4_out.stat().st_size // 1024} KB, "
        f"GIF={gif_out.stat().st_size // 1024} KB ({len(frames)} frames @ {fps} fps)"
    )


def main() -> int:
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    if not FRAMES_DIR.exists():
        print(f"Frames directory not found: {FRAMES_DIR}", file=sys.stderr)
        return 1
    for seq_dir in sorted(p for p in FRAMES_DIR.iterdir() if p.is_dir()):
        encode_sequence(seq_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
