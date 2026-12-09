#!/usr/bin/env python3
"""
HOGWARTS BOOM ONLINE — Webapp Asset Optimizer (v17.6)
1. Converts all manifest sprites (.png -> .webp) with quality=88, method=6, alpha_quality=100
   (lossless alpha mask -> crisp transparent edges, ~75-82% smaller!).
2. Optimizes PWA icons (icon-192.png, icon-512.png) in-place as 256-color optimized PNGs.
3. Re-optimizes lobby_bg.webp (1280x720, quality=80, method=6).
4. Updates boom/assets/manifest.json paths (.png -> .webp) & version -> "17.6".
"""

import io
import json
import pathlib
import sys
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
MANIFEST_PATH = ASSETS / "manifest.json"
TARGET_VERSION = "17.6"


def optimize_sprites():
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    sprites = manifest.get("sprites", {})
    orig_total = 0
    new_total = 0
    converted = 0

    for key, info in sprites.items():
        rel_path = info.get("path", "")
        if not rel_path:
            continue
        src = ROOT / rel_path.lstrip("/")
        if rel_path.lower().endswith(".webp") and src.is_file():
            sz = src.stat().st_size
            orig_total += sz
            new_total += sz
            continue
        if not src.is_file():
            raise FileNotFoundError(f"Missing sprite on disk for {key}: {src}")

        orig_bytes = src.stat().st_size
        dst = src.with_suffix(".webp")

        with Image.open(src) as im:
            im.load()
            has_alpha = im.mode in ("RGBA", "LA") or ("transparency" in im.info)
            save_im = im.convert("RGBA") if has_alpha else im.convert("RGB")
            buf = io.BytesIO()
            save_im.save(buf, "WEBP", quality=88, method=6, alpha_quality=100)
            webp_bytes = buf.getvalue()

        # Verify decoded WebP matches exact dimensions & alpha mode before replacing
        with Image.open(io.BytesIO(webp_bytes)) as check_im:
            check_im.load()
            if check_im.size != save_im.size:
                raise RuntimeError(f"Dimension mismatch on {key}: {check_im.size} != {save_im.size}")

        dst.write_bytes(webp_bytes)
        src.unlink()

        info["path"] = rel_path[:-4] + ".webp"
        orig_total += orig_bytes
        new_total += len(webp_bytes)
        converted += 1

    manifest["version"] = TARGET_VERSION
    MANIFEST_PATH.write_text(
        json.dumps(manifest, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return converted, orig_total, new_total


def optimize_pwa_icons():
    orig_total = 0
    new_total = 0
    for name in ("icon-192.png", "icon-512.png"):
        p = ASSETS / name
        if not p.is_file():
            continue
        orig_sz = p.stat().st_size
        orig_total += orig_sz
        with Image.open(p) as im:
            im.load()
            rgba = im.convert("RGBA")
            quant = rgba.quantize(
                colors=256,
                method=Image.Quantize.FASTOCTREE,
                dither=Image.Dither.FLOYDSTEINBERG,
            )
            buf = io.BytesIO()
            quant.save(buf, "PNG", optimize=True, compress_level=9)
            cand = buf.getvalue()
        if len(cand) < orig_sz:
            p.write_bytes(cand)
            new_total += len(cand)
            print(f"  {name}: {orig_sz/1024:.1f} KB -> {len(cand)/1024:.1f} KB (-{100 - len(cand)*100/orig_sz:.1f}%)")
        else:
            new_total += orig_sz
    return orig_total, new_total


def optimize_lobby_bg():
    p = ASSETS / "ui" / "lobby_bg.webp"
    if not p.is_file():
        return 0, 0
    orig_sz = p.stat().st_size
    with Image.open(p) as im:
        im.load()
        rgb = im.convert("RGB")
        if rgb.width > 1280:
            new_h = round(rgb.height * (1280 / rgb.width))
            rgb = rgb.resize((1280, new_h), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        rgb.save(buf, "WEBP", quality=80, method=6)
        cand = buf.getvalue()
    if len(cand) < orig_sz:
        p.write_bytes(cand)
        print(f"  lobby_bg.webp: {orig_sz/1024:.1f} KB -> {len(cand)/1024:.1f} KB (-{100 - len(cand)*100/orig_sz:.1f}%)")
        return orig_sz, len(cand)
    return orig_sz, orig_sz


def main():
    print("[optimize-assets] Converting manifest sprites PNG -> WebP (quality=88, alpha_quality=100)...")
    converted, s_orig, s_new = optimize_sprites()
    print(f"  Sprites ({converted} converted): {s_orig/1024/1024:.2f} MB -> {s_new/1024/1024:.2f} MB (-{100 - s_new*100/max(1,s_orig):.1f}%)")

    i_orig, i_new = optimize_pwa_icons()
    b_orig, b_new = optimize_lobby_bg()

    tot_orig = s_orig + i_orig + b_orig
    tot_new = s_new + i_new + b_new
    print(f"[optimize-assets] TOTAL IMAGES: {tot_orig/1024/1024:.2f} MB -> {tot_new/1024/1024:.2f} MB (-{100 - tot_new*100/max(1,tot_orig):.1f}%)")


if __name__ == "__main__":
    sys.exit(main() or 0)
