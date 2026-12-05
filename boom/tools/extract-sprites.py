#!/usr/bin/env python3
"""
HOGWARTS BOOM ONLINE — Option 5A Sprite Extraction Pipeline
===========================================================
Extracts crisp, halo-free RGBA sprites (.png / .webp) from raw AI-generated or
hand-painted sprite sheets using:
  1. Grid slicing (rows x cols + margin), grid-cluster smart matching, or
     automatic connected-cluster detection across a sheet.
  2. Exterior Border 4-Connected BFS Flood-Fill chroma-key removal
     (supports 'magenta' #FF00FF, 'green' #00FF00, 'auto-corner' 4-corner median,
      custom '#RRGGBB', or 'none'), preserving 100% of enclosed white/light
     interior details (eyes, shirts, owl wings, water-balloon specular highlights).
  3. Edge anti-aliasing matte recovery + chroma despill (pushes semi-transparent
     fringe pixels toward neighboring dark ink / interior colors, removing
     magenta/green halos).
  4. Isolated speckle removal (< minComponentPixels, default 12px).
  5. Tight bounding-box crop + premultiplied Lanczos resampling + anchor framing
     ('bottom' for wizards/houses/bricks/boss, 'center' for items/balloons/icons,
      'cover' for square portraits).
  6. Manifest generation (boom/assets/manifest.json) + checkerboard QA contact sheet.

Usage:
  python3 boom/tools/extract-sprites.py --self-test
  python3 boom/tools/extract-sprites.py \\
      --input-dir raw_sheets \\
      --spec sprites-spec.json \\
      --output-dir boom/assets \\
      --contact-out boom/assets/contact-sheet.png
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import tempfile
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont

DEFAULT_VERSION = "11.0.0"
DEFAULT_URL_PREFIX = "/assets/"
DEFAULT_TOLERANCE = 72.0
DEFAULT_SOFT_RANGE = 44.0
DEFAULT_MIN_COMPONENT_PX = 12


# ---------------------------------------------------------------------------
# Color & Chroma-Key Helpers
# ---------------------------------------------------------------------------

def parse_hex_color(value: str) -> tuple[int, int, int]:
    s = value.strip().lstrip("#")
    if len(s) == 3:
        s = "".join(ch * 2 for ch in s)
    if len(s) != 6:
        raise ValueError(f"Invalid hex color: {value!r}")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))


def detect_corner_key(rgb: np.ndarray) -> tuple[float, float, float]:
    """Compute robust per-channel median across the 4 corners of an RGB image."""
    h, w = rgb.shape[:2]
    patch = max(2, min(14, h // 16, w // 16))
    corners = np.concatenate(
        [
            rgb[:patch, :patch].reshape(-1, 3),
            rgb[:patch, w - patch :].reshape(-1, 3),
            rgb[h - patch :, :patch].reshape(-1, 3),
            rgb[h - patch :, w - patch :].reshape(-1, 3),
        ],
        axis=0,
    )
    med = np.median(corners.astype(np.float32), axis=0)
    return (float(med[0]), float(med[1]), float(med[2]))


def resolve_chroma_key(
    chroma: str | list[int] | tuple[int, int, int] | None,
    rgb: np.ndarray,
) -> tuple[str, tuple[float, float, float] | None]:
    """Return (mode_name, key_rgb_or_none)."""
    if chroma is None:
        return ("auto-corner", detect_corner_key(rgb))
    if isinstance(chroma, (list, tuple)) and len(chroma) == 3:
        return ("custom", (float(chroma[0]), float(chroma[1]), float(chroma[2])))
    if not isinstance(chroma, str):
        raise ValueError(f"Unsupported chroma specification: {chroma!r}")

    key = chroma.strip().lower()
    if key in ("none", "off", "false", ""):
        return ("none", None)
    if key == "magenta":
        return ("magenta", (255.0, 0.0, 255.0))
    if key == "green":
        return ("green", (0.0, 255.0, 0.0))
    if key in ("auto-corner", "auto", "corner"):
        return ("auto-corner", detect_corner_key(rgb))
    if key.startswith("#"):
        r, g, b = parse_hex_color(key)
        return ("custom", (float(r), float(g), float(b)))
    raise ValueError(f"Unsupported chroma mode: {chroma!r}")


def compute_chroma_distance(
    rgb_f: np.ndarray,
    key_rgb: tuple[float, float, float],
    chroma_mode: str,
) -> np.ndarray:
    """Compute Euclidean color distance from key_rgb, refined for magenta/green screens."""
    dr = rgb_f[..., 0] - key_rgb[0]
    dg = rgb_f[..., 1] - key_rgb[1]
    db = rgb_f[..., 2] - key_rgb[2]
    dist = np.sqrt(dr * dr + dg * dg + db * db)

    if chroma_mode == "magenta":
        # Allow slightly shaded/noisy magenta backgrounds (high min(R,B) - G, balanced R & B)
        # while avoiding reds, blues, or bright pinks with strong G.
        r = rgb_f[..., 0]
        g = rgb_f[..., 1]
        b = rgb_f[..., 2]
        mag_dom = np.minimum(r, b) - g
        rb_diff = np.abs(r - b)
        shaded_magenta = (mag_dom > 85.0) & (rb_diff < 55.0) & (g < 95.0)
        dist = np.where(shaded_magenta, np.minimum(dist, np.maximum(0.0, 145.0 - mag_dom)), dist)
    elif chroma_mode == "green":
        r = rgb_f[..., 0]
        g = rgb_f[..., 1]
        b = rgb_f[..., 2]
        green_dom = g - np.maximum(r, b)
        rb_diff = np.abs(r - b)
        shaded_green = (green_dom > 85.0) & (rb_diff < 65.0) & (np.maximum(r, b) < 110.0)
        dist = np.where(shaded_green, np.minimum(dist, np.maximum(0.0, 145.0 - green_dom)), dist)

    return dist


# ---------------------------------------------------------------------------
# Fast Run-Length Union-Find (Exact 4-Connected & 8-Connected Components)
# ---------------------------------------------------------------------------

def _extract_runs(mask: np.ndarray) -> tuple[list[list[tuple[int, int, int]]], list[tuple[int, int, int]]]:
    """
    Convert a 2D boolean mask into horizontal runs.
    Returns:
      row_runs[y] = list of (x0, x1, run_id)
      all_runs[run_id] = (y, x0, x1)
    """
    h, w = mask.shape
    padded = np.zeros((h, w + 2), dtype=np.int8)
    padded[:, 1 : w + 1] = mask.astype(np.int8)
    diff = np.diff(padded, axis=1)
    starts_y, starts_x = np.nonzero(diff == 1)
    ends_y, ends_x = np.nonzero(diff == -1)

    row_runs: list[list[tuple[int, int, int]]] = [[] for _ in range(h)]
    all_runs: list[tuple[int, int, int]] = []
    for run_id, (y, x0, x1) in enumerate(zip(starts_y.tolist(), starts_x.tolist(), ends_x.tolist())):
        row_runs[y].append((x0, x1, run_id))
        all_runs.append((y, x0, x1))
    return row_runs, all_runs


def _union_find_runs(
    row_runs: list[list[tuple[int, int, int]]],
    num_runs: int,
    connectivity: int = 4,
) -> list[int]:
    """Connect adjacent horizontal runs with exact 4- or 8-connectivity."""
    parent = list(range(num_runs))

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            if ra < rb:
                parent[rb] = ra
            else:
                parent[ra] = rb

    eight = connectivity == 8
    for y in range(len(row_runs) - 1):
        ra = row_runs[y]
        rb = row_runs[y + 1]
        if not ra or not rb:
            continue
        i = 0
        j = 0
        na = len(ra)
        nb = len(rb)
        while i < na and j < nb:
            a0, a1, ida = ra[i]
            b0, b1, idb = rb[j]
            if eight:
                touches = a0 <= b1 and b0 <= a1
            else:
                touches = a0 < b1 and b0 < a1
            if touches:
                union(ida, idb)
            if a1 < b1:
                i += 1
            else:
                j += 1

    # Flatten paths
    for idx in range(num_runs):
        parent[idx] = find(idx)
    return parent


def exterior_border_flood_fill(bg_candidate: np.ndarray) -> np.ndarray:
    """
    Exact 4-connected BFS / flood-fill from all 4 outer borders of the cell.
    Only pixels connected to the exterior edge via bg_candidate are marked True;
    enclosed interior details (white eyes, shirts, wings, highlights) are never touched.
    """
    h, w = bg_candidate.shape
    row_runs, all_runs = _extract_runs(bg_candidate)
    if not all_runs:
        return np.zeros((h, w), dtype=bool)

    roots = _union_find_runs(row_runs, len(all_runs), connectivity=4)
    exterior_roots: set[int] = set()
    for run_id, (y, x0, x1) in enumerate(all_runs):
        if y == 0 or y == h - 1 or x0 == 0 or x1 == w:
            exterior_roots.add(roots[run_id])

    bg_mask = np.zeros((h, w), dtype=bool)
    if not exterior_roots:
        return bg_mask
    for run_id, (y, x0, x1) in enumerate(all_runs):
        if roots[run_id] in exterior_roots:
            bg_mask[y, x0:x1] = True
    return bg_mask


def connected_components_info(
    fg_mask: np.ndarray,
    connectivity: int = 8,
) -> tuple[list[tuple[int, int, int]], list[int], dict[int, dict[str, int]]]:
    """
    Label 8-connected (or 4-connected) foreground components.
    Returns (all_runs, roots, stats_by_root) where stats has:
      area, x0, y0, x1, y1
    """
    row_runs, all_runs = _extract_runs(fg_mask)
    if not all_runs:
        return all_runs, [], {}

    roots = _union_find_runs(row_runs, len(all_runs), connectivity=connectivity)
    stats: dict[int, dict[str, int]] = {}
    for run_id, (y, x0, x1) in enumerate(all_runs):
        r = roots[run_id]
        length = x1 - x0
        st = stats.get(r)
        if st is None:
            stats[r] = {"area": length, "x0": x0, "y0": y, "x1": x1, "y1": y + 1}
        else:
            st["area"] += length
            if x0 < st["x0"]:
                st["x0"] = x0
            if x1 > st["x1"]:
                st["x1"] = x1
            if y < st["y0"]:
                st["y0"] = y
            if y + 1 > st["y1"]:
                st["y1"] = y + 1
    return all_runs, roots, stats


def remove_small_speckles(rgba: np.ndarray, min_pixels: int = DEFAULT_MIN_COMPONENT_PX) -> np.ndarray:
    """Remove isolated foreground components smaller than min_pixels."""
    if min_pixels <= 1:
        return rgba
    fg = rgba[..., 3] > 16
    all_runs, roots, stats = connected_components_info(fg, connectivity=8)
    if not stats:
        return rgba

    max_area = max(st["area"] for st in stats.values())
    if max_area < min_pixels:
        # Keep the primary sprite if the entire sprite is legitimately tiny.
        return rgba

    drop_roots = {r for r, st in stats.items() if st["area"] < min_pixels}
    if not drop_roots:
        return rgba

    out = rgba.copy()
    for run_id, (y, x0, x1) in enumerate(all_runs):
        if roots[run_id] in drop_roots:
            out[y, x0:x1, :] = 0
    return out


# ---------------------------------------------------------------------------
# Morphology & Chroma Despill
# ---------------------------------------------------------------------------

def _dilate_bool_3x3(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    p = np.pad(mask, 1, mode="constant", constant_values=False)
    return (
        p[0:h, 0:w] | p[0:h, 1 : w + 1] | p[0:h, 2 : w + 2]
        | p[1 : h + 1, 0:w] | p[1 : h + 1, 1 : w + 1] | p[1 : h + 1, 2 : w + 2]
        | p[2 : h + 2, 0:w] | p[2 : h + 2, 1 : w + 1] | p[2 : h + 2, 2 : w + 2]
    )


def _neighbor_clean_color(
    rgb_f: np.ndarray,
    clean_mask: np.ndarray,
    radius: int = 2,
) -> tuple[np.ndarray, np.ndarray]:
    """
    For each pixel, compute a weighted average RGB of nearby clean interior
    foreground pixels, weighting darker ink pixels slightly higher so cartoon
    outlines stay crisp during despill.
    """
    h, w, _ = rgb_f.shape
    # Weight darker ink slightly more (luminance in [0..255] -> weight in [1.0..2.2])
    luma = 0.299 * rgb_f[..., 0] + 0.587 * rgb_f[..., 1] + 0.114 * rgb_f[..., 2]
    pix_w = clean_mask.astype(np.float32) * (1.0 + 1.2 * np.clip(1.0 - luma / 255.0, 0.0, 1.0))

    acc_rgb = np.zeros((h, w, 3), dtype=np.float32)
    acc_w = np.zeros((h, w), dtype=np.float32)

    p_rgb = np.pad(rgb_f * pix_w[..., None], ((radius, radius), (radius, radius), (0, 0)), mode="constant")
    p_w = np.pad(pix_w, ((radius, radius), (radius, radius)), mode="constant")

    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            if dx == 0 and dy == 0:
                continue
            spatial = 1.0 / (1.0 + math.hypot(dx, dy))
            y0 = radius + dy
            x0 = radius + dx
            acc_rgb += p_rgb[y0 : y0 + h, x0 : x0 + w] * spatial
            acc_w += p_w[y0 : y0 + h, x0 : x0 + w] * spatial

    has_ref = acc_w > 1e-4
    ref_rgb = np.where(has_ref[..., None], acc_rgb / np.maximum(acc_w[..., None], 1e-4), rgb_f)
    return ref_rgb, has_ref


def chroma_key_and_despill(
    rgba: np.ndarray,
    chroma: str | list[int] | tuple[int, int, int] | None = "magenta",
    tolerance: float = DEFAULT_TOLERANCE,
    soft_range: float = DEFAULT_SOFT_RANGE,
    despill: bool = True,
    min_component_pixels: int = DEFAULT_MIN_COMPONENT_PX,
) -> tuple[np.ndarray, dict[str, Any]]:
    """
    Remove exterior background via 4-connected border flood-fill, recover smooth
    anti-aliased boundary alpha, despill chroma-tinted halo pixels toward nearby
    clean ink colors, and drop tiny isolated speckles.
    """
    arr = rgba.copy()
    rgb_f = arr[..., :3].astype(np.float32)
    alpha_f = arr[..., 3].astype(np.float32) / 255.0

    chroma_mode, key_rgb = resolve_chroma_key(chroma, arr[..., :3])
    if chroma_mode == "none" or key_rgb is None:
        cleaned = remove_small_speckles(arr, min_component_pixels)
        return cleaned, {"chromaMode": "none", "keyRgb": None, "bgPixels": 0}

    dist = compute_chroma_distance(rgb_f, key_rgb, chroma_mode)
    bg_candidate = (dist <= float(tolerance)) | (arr[..., 3] <= 12)
    bg_mask = exterior_border_flood_fill(bg_candidate)

    # Clear confirmed exterior background
    alpha_f = np.where(bg_mask, 0.0, alpha_f)

    # Identify boundary rings touching exterior background
    ring1 = _dilate_bool_3x3(bg_mask) & (~bg_mask)
    ring2 = _dilate_bool_3x3(ring1 | bg_mask) & (~bg_mask) & (~ring1)
    border_band = ring1 | ring2

    # Clean interior pixels (foreground outside ring1 and free of strong chroma spill)
    if chroma_mode == "magenta":
        not_spilled = (np.minimum(rgb_f[..., 0], rgb_f[..., 2]) - rgb_f[..., 1]) < 32.0
    elif chroma_mode == "green":
        not_spilled = (rgb_f[..., 1] - np.maximum(rgb_f[..., 0], rgb_f[..., 2])) < 32.0
    else:
        not_spilled = dist > float(tolerance + soft_range * 0.5)

    clean_fg = (~bg_mask) & (~ring1) & (arr[..., 3] > 200) & not_spilled
    if not np.any(clean_fg):
        clean_fg = (~bg_mask) & (~ring1) & (arr[..., 3] > 128)
    if not np.any(clean_fg):
        clean_fg = (~bg_mask) & (arr[..., 3] > 64)

    if despill and np.any(border_band):
        ref_rgb, has_ref = _neighbor_clean_color(rgb_f, clean_fg, radius=2)
        key_vec = np.array(key_rgb, dtype=np.float32).reshape(1, 1, 3)

        # Un-blend projection: C = a * F + (1 - a) * K
        v = ref_rgb - key_vec
        u = rgb_f - key_vec
        v_norm2 = np.sum(v * v, axis=-1)
        v_norm = np.sqrt(v_norm2)
        valid_proj = has_ref & (v_norm >= 24.0)

        a_proj = np.where(
            valid_proj,
            np.clip(np.sum(u * v, axis=-1) / np.maximum(v_norm2, 1.0), 0.0, 1.0),
            1.0,
        )
        recon = key_vec + a_proj[..., None] * v
        resid = np.sqrt(np.sum((rgb_f - recon) ** 2, axis=-1))

        # Measure explicit chroma spill for magenta/green screens
        r = rgb_f[..., 0]
        g = rgb_f[..., 1]
        b = rgb_f[..., 2]
        if chroma_mode == "magenta":
            spill = np.maximum(0.0, np.minimum(r, b) - g)
            is_spilled = (spill > 18.0) & (np.abs(r - b) < 75.0)
        elif chroma_mode == "green":
            spill = np.maximum(0.0, g - np.maximum(r, b))
            is_spilled = spill > 18.0
        else:
            spill = np.maximum(0.0, float(tolerance + soft_range) - dist)
            is_spilled = dist < float(tolerance + soft_range)

        # Ring-1: soft alpha recovery for pixels on the blend line or within soft_range
        soft_edge = ring1 & (
            (dist < float(tolerance + soft_range))
            | (valid_proj & (resid < 42.0) & (a_proj < 0.92) & is_spilled)
        )
        # Smooth alpha: use projection alpha when residual is tight, else distance ramp
        ramp_a = np.clip((dist - float(tolerance)) / max(float(soft_range), 1.0), 0.0, 1.0)
        recovered_a = np.where(valid_proj & (resid < 48.0), a_proj, ramp_a)
        alpha_f = np.where(soft_edge, np.minimum(alpha_f, recovered_a), alpha_f)

        # Despill RGB on both ring1 (all soft_edge or spilled pixels) and ring2 (strongly spilled pixels)
        despill_mask = (ring1 & (soft_edge | is_spilled)) | (ring2 & is_spilled & (spill > 28.0))
        if np.any(despill_mask):
            # Push hue directly to clean interior neighbor ink color when available
            pull_strength = np.where(
                ring1 & soft_edge,
                1.0,
                np.clip(spill / 90.0, 0.35, 1.0),
            )
            despilled_rgb = rgb_f * (1.0 - pull_strength[..., None]) + ref_rgb * pull_strength[..., None]

            # Extra channel clamp for magenta/green residual spill if no clean neighbor existed
            if chroma_mode == "magenta":
                avg_no_ref = np.minimum(rgb_f[..., 0], rgb_f[..., 2])
                neutral = np.stack(
                    [
                        np.minimum(rgb_f[..., 0], rgb_f[..., 1] + 18.0),
                        rgb_f[..., 1],
                        np.minimum(rgb_f[..., 2], rgb_f[..., 1] + 18.0),
                    ],
                    axis=-1,
                )
                despilled_rgb = np.where(has_ref[..., None], despilled_rgb, np.where((avg_no_ref - g)[..., None] > 18.0, neutral, rgb_f))
            elif chroma_mode == "green":
                max_rb = np.maximum(rgb_f[..., 0], rgb_f[..., 2])
                neutral = np.stack(
                    [rgb_f[..., 0], np.minimum(rgb_f[..., 1], max_rb + 12.0), rgb_f[..., 2]],
                    axis=-1,
                )
                despilled_rgb = np.where(has_ref[..., None], despilled_rgb, neutral)

            rgb_f = np.where(despill_mask[..., None], despilled_rgb, rgb_f)

    # Zero RGB for fully transparent pixels for better PNG/WebP compression & clean mip/resampling
    alpha_u8 = np.clip(np.round(alpha_f * 255.0), 0, 255).astype(np.uint8)
    alpha_u8 = np.where(alpha_u8 <= 6, 0, alpha_u8)
    rgb_u8 = np.where((alpha_u8 > 0)[..., None], np.clip(np.round(rgb_f), 0, 255).astype(np.uint8), 0)

    out = np.concatenate([rgb_u8, alpha_u8[..., None]], axis=-1)
    out = remove_small_speckles(out, min_component_pixels)

    info = {
        "chromaMode": chroma_mode,
        "keyRgb": [round(c, 1) for c in key_rgb],
        "bgPixels": int(np.count_nonzero(bg_mask)),
    }
    return out, info


# ---------------------------------------------------------------------------
# Cropping, Premultiplied Resizing & Anchor Framing
# ---------------------------------------------------------------------------

def tight_bbox(rgba: np.ndarray, alpha_thresh: int = 8, padding: int = 0) -> tuple[int, int, int, int] | None:
    ys, xs = np.nonzero(rgba[..., 3] > alpha_thresh)
    if ys.size == 0:
        return None
    h, w = rgba.shape[:2]
    x0 = max(0, int(xs.min()) - padding)
    y0 = max(0, int(ys.min()) - padding)
    x1 = min(w, int(xs.max()) + 1 + padding)
    y1 = min(h, int(ys.max()) + 1 + padding)
    return (x0, y0, x1, y1)


def premul_lanczos_resize(rgba: np.ndarray, new_w: int, new_h: int) -> Image.Image:
    """Resize RGBA using premultiplied alpha + Lanczos to eliminate dark edge fringes."""
    new_w = max(1, int(new_w))
    new_h = max(1, int(new_h))
    if rgba.shape[1] == new_w and rgba.shape[0] == new_h:
        return Image.fromarray(rgba, mode="RGBA")

    f = rgba.astype(np.float32)
    a = f[..., 3:4] / 255.0
    premul = np.empty_like(f)
    premul[..., :3] = f[..., :3] * a
    premul[..., 3:4] = f[..., 3:4]

    # Resize each channel with Pillow's high-precision Lanczos filter
    chans = []
    for c in range(4):
        ch_img = Image.fromarray(premul[..., c], mode="F").resize(
            (new_w, new_h), resample=Image.Resampling.LANCZOS
        )
        chans.append(np.asarray(ch_img, dtype=np.float32))
    out_pre = np.stack(chans, axis=-1)

    out_a = np.clip(out_pre[..., 3:4], 0.0, 255.0)
    safe_a = np.maximum(out_a / 255.0, 1e-4)
    out_rgb = np.where(out_a > 1.0, np.clip(out_pre[..., :3] / safe_a, 0.0, 255.0), 0.0)
    out_u8 = np.concatenate(
        [np.round(out_rgb).astype(np.uint8), np.round(out_a).astype(np.uint8)],
        axis=-1,
    )
    return Image.fromarray(out_u8, mode="RGBA")


def frame_sprite(
    rgba: np.ndarray,
    target_w: int,
    target_h: int,
    anchor: str = "bottom",
    fill_ratio: float | None = None,
    crop_padding: int = 0,
    bottom_pad: int = 0,
    focus_y: float = 0.4,
) -> Image.Image:
    """
    Tight-crop real sprite content and place onto a (target_w x target_h) RGBA frame:
      - 'bottom': feet/base flush at bottom edge (characters, buildings, bricks, boss)
      - 'center': centered cleanly inside canvas (items, water balloons, icons)
      - 'cover' : scale-to-cover + crop to fill square/rect frame (portraits, tiles)
    """
    anchor_norm = (anchor or "center").strip().lower()
    bbox = tight_bbox(rgba, alpha_thresh=8, padding=crop_padding)
    if bbox is None:
        return Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))

    x0, y0, x1, y1 = bbox
    cropped = rgba[y0:y1, x0:x1]
    src_h, src_w = cropped.shape[:2]

    if anchor_norm == "cover":
        scale = max(target_w / src_w, target_h / src_h)
        rw = max(target_w, int(round(src_w * scale)))
        rh = max(target_h, int(round(src_h * scale)))
        resized = premul_lanczos_resize(cropped, rw, rh)
        cx = max(0, (rw - target_w) // 2)
        cy = max(0, min(rh - target_h, int(round((rh - target_h) * focus_y))))
        return resized.crop((cx, cy, cx + target_w, cy + target_h))

    if anchor_norm == "stretch":
        return premul_lanczos_resize(cropped, target_w, target_h)

    if fill_ratio is None:
        fill_ratio = 0.96 if anchor_norm == "bottom" else 0.90
    fill_ratio = max(0.1, min(1.0, float(fill_ratio)))

    avail_w = max(1.0, target_w * fill_ratio)
    avail_h = max(1.0, (target_h - bottom_pad) * fill_ratio)
    scale = min(avail_w / src_w, avail_h / src_h)
    new_w = max(1, min(target_w, int(round(src_w * scale))))
    new_h = max(1, min(target_h, int(round(src_h * scale))))

    resized = premul_lanczos_resize(cropped, new_w, new_h)
    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    paste_x = (target_w - new_w) // 2
    if anchor_norm == "bottom":
        paste_y = max(0, target_h - new_h - bottom_pad)
    elif anchor_norm == "top":
        paste_y = 0
    else:
        # center
        paste_y = (target_h - new_h) // 2
    canvas.paste(resized, (paste_x, paste_y))
    return canvas


# ---------------------------------------------------------------------------
# Sheet Slicing & Auto-Cluster Detection
# ---------------------------------------------------------------------------

def _parse_quad(val: int | list[int] | None) -> tuple[int, int, int, int]:
    """Parse int or [top, right, bottom, left] or [v, h] padding/margin."""
    if val is None:
        return (0, 0, 0, 0)
    if isinstance(val, (int, float)):
        v = int(val)
        return (v, v, v, v)
    if isinstance(val, (list, tuple)):
        if len(val) == 2:
            return (int(val[0]), int(val[1]), int(val[0]), int(val[1]))
        if len(val) == 4:
            return (int(val[0]), int(val[1]), int(val[2]), int(val[3]))
    raise ValueError(f"Expected int or 2/4-element list, got {val!r}")


def detect_sheet_clusters(
    sheet_rgba: np.ndarray,
    chroma: str | list[int] | None,
    tolerance: float,
    soft_range: float,
    min_component_pixels: int,
    despill: bool = True,
    cluster_gap: int = 8,
    min_cluster_pixels: int = 64,
) -> tuple[np.ndarray, list[tuple[int, int, int, int]]]:
    """
    Globally remove background on the full sheet and cluster foreground objects
    into reading-order bounding boxes (row bands top->bottom, left->right).
    """
    cleaned, _ = chroma_key_and_despill(
        sheet_rgba,
        chroma=chroma,
        tolerance=tolerance,
        soft_range=soft_range,
        despill=despill,
        min_component_pixels=min_component_pixels,
    )
    fg = cleaned[..., 3] > 16
    if not np.any(fg):
        return cleaned, []

    # Merge nearby sub-parts of the same sprite (e.g. floating wand/sparkle) via dilation
    merged = fg
    for _ in range(max(0, cluster_gap // 2)):
        merged = _dilate_bool_3x3(merged)

    _, _, stats = connected_components_info(merged, connectivity=8)
    boxes: list[tuple[int, int, int, int]] = []
    h, w = fg.shape
    pad = max(2, cluster_gap // 2)
    for st in stats.values():
        x0 = max(0, st["x0"] - pad)
        y0 = max(0, st["y0"] - pad)
        x1 = min(w, st["x1"] + pad)
        y1 = min(h, st["y1"] + pad)
        real_area = int(np.count_nonzero(fg[y0:y1, x0:x1]))
        if real_area >= min_cluster_pixels:
            # Refine to exact real fg bounds inside cluster
            sub_box = tight_bbox(cleaned[y0:y1, x0:x1], alpha_thresh=8, padding=2)
            if sub_box is not None:
                sx0, sy0, sx1, sy1 = sub_box
                boxes.append((x0 + sx0, y0 + sy0, x0 + sx1, y0 + sy1))

    if not boxes:
        return cleaned, []

    # Sort into horizontal bands (top -> bottom), then left -> right within each band
    boxes.sort(key=lambda b: (b[1] + b[3]) * 0.5)
    median_h = float(np.median([b[3] - b[1] for b in boxes]))
    band_thresh = max(12.0, median_h * 0.55)
    bands: list[list[tuple[int, int, int, int]]] = []
    for box in boxes:
        cy = (box[1] + box[3]) * 0.5
        if not bands:
            bands.append([box])
        else:
            band_cy = sum((b[1] + b[3]) * 0.5 for b in bands[-1]) / len(bands[-1])
            if abs(cy - band_cy) <= band_thresh:
                bands[-1].append(box)
            else:
                bands.append([box])

    ordered: list[tuple[int, int, int, int]] = []
    for band in bands:
        band.sort(key=lambda b: b[0])
        ordered.extend(band)
    return cleaned, ordered


# ---------------------------------------------------------------------------
# Checkerboard QA Contact Sheet
# ---------------------------------------------------------------------------

def render_contact_sheet(
    items: list[dict[str, Any]],
    out_path: Path,
    columns: int = 6,
    cell_pad: int = 16,
    check_size: int = 8,
) -> Path:
    """Render all extracted sprites onto a gray-white checkerboard contact sheet."""
    if not items:
        img = Image.new("RGBA", (320, 96), (226, 230, 236, 255))
        draw = ImageDraw.Draw(img)
        draw.text((16, 40), "No sprites extracted", fill=(30, 41, 59, 255))
        out_path.parent.mkdir(parents=True, exist_ok=True)
        img.save(out_path, format="PNG")
        return out_path

    max_w = max(max(it["image"].width, 96) for it in items)
    max_h = max(max(it["image"].height, 84) for it in items)
    cols = max(1, min(columns, len(items)))
    rows = math.ceil(len(items) / cols)

    label_h = 34
    tile_w = max_w + cell_pad * 2
    tile_h = max_h + cell_pad * 2 + label_h
    header_h = 38
    sheet_w = cols * tile_w + 16
    sheet_h = header_h + rows * tile_h + 16

    sheet = Image.new("RGBA", (sheet_w, sheet_h), (28, 36, 52, 255))
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()

    draw.text(
        (12, 12),
        f"HOGWARTS BOOM 5A — Sprite QA Contact Sheet ({len(items)} sprites) | Checkerboard Transparency Audit",
        fill=(241, 245, 249, 255),
        font=font,
    )

    # Pre-build a single checkerboard tile background
    cb_w = tile_w - 8
    cb_h = max_h + cell_pad * 2
    yy, xx = np.indices((cb_h, cb_w))
    even = ((yy // check_size) + (xx // check_size)) % 2 == 0
    cb_arr = np.empty((cb_h, cb_w, 4), dtype=np.uint8)
    cb_arr[even] = (232, 236, 242, 255)
    cb_arr[~even] = (182, 190, 202, 255)
    cb_tile = Image.fromarray(cb_arr, mode="RGBA")

    for idx, it in enumerate(items):
        r = idx // cols
        c = idx % cols
        ox = 8 + c * tile_w
        oy = header_h + 8 + r * tile_h

        # Checkerboard viewport
        sheet.paste(cb_tile, (ox + 4, oy))

        # Sprite placement inside viewport
        spr: Image.Image = it["image"]
        sx = ox + 4 + (cb_w - spr.width) // 2
        if it["anchor"] == "bottom":
            sy = oy + cb_h - cell_pad // 2 - spr.height
            # Faint red baseline guide showing exact ground plane
            baseline_y = sy + spr.height
            draw.line(
                [(ox + 6, baseline_y), (ox + 4 + cb_w - 2, baseline_y)],
                fill=(239, 68, 68, 180),
                width=1,
            )
        else:
            sy = oy + (cb_h - spr.height) // 2

        sheet.alpha_composite(spr, dest=(sx, sy))

        # Border & label strip
        draw.rectangle(
            [ox + 4, oy, ox + 4 + cb_w - 1, oy + cb_h + label_h - 4],
            outline=(71, 85, 105, 255),
            width=1,
        )
        draw.rectangle(
            [ox + 5, oy + cb_h, ox + 4 + cb_w - 2, oy + cb_h + label_h - 5],
            fill=(15, 23, 42, 255),
        )
        key_text = it["key"]
        if len(key_text) > 22:
            key_text = "…" + key_text[-21:]
        meta_text = f"{spr.width}x{spr.height} [{it['anchor']}]"
        draw.text((ox + 9, oy + cb_h + 3), key_text, fill=(248, 250, 252, 255), font=font)
        draw.text((ox + 9, oy + cb_h + 16), meta_text, fill=(148, 163, 184, 255), font=font)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, format="PNG", optimize=True)
    return out_path


# ---------------------------------------------------------------------------
# Spec Runner
# ---------------------------------------------------------------------------

def _save_sprite_image(
    img: Image.Image,
    out_dir: Path,
    subdir: str,
    name: str,
    fmt: str,
    webp_quality: int,
    webp_lossless: bool,
    url_prefix: str,
) -> tuple[str, dict[str, Any]]:
    rel_dir = Path(subdir) if subdir else Path()
    target_dir = out_dir / rel_dir
    target_dir.mkdir(parents=True, exist_ok=True)

    fmt_norm = (fmt or "png").strip().lower()
    prefix = url_prefix if (not url_prefix or url_prefix.endswith("/")) else (url_prefix + "/")
    extra: dict[str, Any] = {}

    if fmt_norm in ("png", "both"):
        png_path = target_dir / f"{name}.png"
        img.save(png_path, format="PNG", optimize=True)
        rel_png = (rel_dir / f"{name}.png").as_posix()

    if fmt_norm in ("webp", "both"):
        webp_path = target_dir / f"{name}.webp"
        img.save(
            webp_path,
            format="WEBP",
            quality=webp_quality,
            lossless=webp_lossless,
            method=6,
        )
        rel_webp = (rel_dir / f"{name}.webp").as_posix()

    if fmt_norm == "webp":
        primary_url = f"{prefix}{rel_webp}"
    elif fmt_norm == "both":
        primary_url = f"{prefix}{rel_png}"
        extra["webp"] = f"{prefix}{rel_webp}"
    else:
        primary_url = f"{prefix}{rel_png}"

    return primary_url, extra


def run_extraction(
    input_dir: Path,
    spec: dict[str, Any],
    output_dir: Path,
    contact_out: Path | None = None,
    default_format: str | None = None,
    webp_quality: int = 92,
    webp_lossless: bool = False,
    url_prefix: str | None = None,
    merge_manifest: bool = False,
) -> dict[str, Any]:
    """Process all sheets in `spec` and write sprites, manifest.json, and optional contact sheet."""
    version = str(spec.get("version") or DEFAULT_VERSION)
    prefix = url_prefix if url_prefix is not None else str(spec.get("urlPrefix", DEFAULT_URL_PREFIX))
    global_fmt = default_format or str(spec.get("format", "png"))
    global_webp_q = int(spec.get("webpQuality", webp_quality))
    global_webp_lossless = bool(spec.get("webpLossless", webp_lossless))

    manifest_sprites: dict[str, dict[str, Any]] = {}
    manifest_path = output_dir / "manifest.json"
    if merge_manifest and manifest_path.is_file():
        existing = json.loads(manifest_path.read_text(encoding="utf-8"))
        if isinstance(existing.get("sprites"), dict):
            manifest_sprites.update(existing["sprites"])
    contact_items: list[dict[str, Any]] = []

    for sheet_cfg in spec.get("sheets", []):
        sheet_file = input_dir / sheet_cfg["file"]
        if not sheet_file.exists():
            raise FileNotFoundError(f"Sprite sheet not found: {sheet_file}")

        raw_img = Image.open(sheet_file).convert("RGBA")
        sheet_arr = np.asarray(raw_img, dtype=np.uint8)
        sh_h, sh_w = sheet_arr.shape[:2]

        mode = str(sheet_cfg.get("mode", "grid")).strip().lower()
        sheet_chroma = sheet_cfg.get("chroma", "magenta")
        sheet_tol = float(sheet_cfg.get("tolerance", DEFAULT_TOLERANCE))
        sheet_soft = float(sheet_cfg.get("softRange", DEFAULT_SOFT_RANGE))
        sheet_despill = bool(sheet_cfg.get("despill", True))
        sheet_min_px = int(sheet_cfg.get("minComponentPixels", DEFAULT_MIN_COMPONENT_PX))
        sheet_subdir = str(sheet_cfg.get("subdir", "")).strip("/")
        sheet_anchor = str(sheet_cfg.get("anchor", "bottom"))
        sheet_fmt = str(sheet_cfg.get("format", global_fmt))
        sheet_crop_pad = int(sheet_cfg.get("cropPadding", 0))
        sheet_bottom_pad = int(sheet_cfg.get("bottomPad", 0))
        sheet_fill = sheet_cfg.get("fillRatio", None)
        sheet_focus_y = float(sheet_cfg.get("focusY", 0.4))
        default_size = sheet_cfg.get("size", [64, 64])
        rows = int(sheet_cfg.get("rows", 1))
        cols = int(sheet_cfg.get("cols", 1))
        inset_t, inset_r, inset_b, inset_l = _parse_quad(sheet_cfg.get("inset", 0))
        margin_t, margin_r, margin_b, margin_l = _parse_quad(sheet_cfg.get("margin", 0))

        # Precompute sheet clusters for auto / grid-cluster modes
        precleaned_sheet: np.ndarray | None = None
        auto_boxes: list[tuple[int, int, int, int]] = []
        if mode in ("auto", "auto-cluster", "grid-cluster"):
            precleaned_sheet, auto_boxes = detect_sheet_clusters(
                sheet_arr,
                chroma=sheet_chroma,
                tolerance=sheet_tol,
                soft_range=sheet_soft,
                min_component_pixels=sheet_min_px,
                despill=sheet_despill,
                cluster_gap=int(sheet_cfg.get("clusterGap", 8)),
                min_cluster_pixels=int(sheet_cfg.get("minClusterPixels", 64)),
            )

        work_x0 = inset_l
        work_y0 = inset_t
        work_w = max(1, sh_w - inset_l - inset_r)
        work_h = max(1, sh_h - inset_t - inset_b)
        cell_w = work_w / max(1, cols)
        cell_h = work_h / max(1, rows)

        sprite_defs = sheet_cfg.get("sprites", [])
        for idx, entry in enumerate(sprite_defs):
            if entry is None:
                continue
            if isinstance(entry, str):
                entry = {"name": entry}
            if entry.get("skip"):
                continue

            name = str(entry.get("name") or Path(entry["key"]).name)
            subdir = str(entry.get("subdir", sheet_subdir)).strip("/")
            key = str(entry.get("key") or (f"{subdir}/{name}" if subdir else name))

            sp_size = entry.get("size", default_size)
            tw = int(entry.get("w", sp_size[0]))
            th = int(entry.get("h", sp_size[1]))
            anchor = str(entry.get("anchor", sheet_anchor))
            fill_ratio = entry.get("fillRatio", sheet_fill)
            crop_pad = int(entry.get("cropPadding", sheet_crop_pad))
            bottom_pad = int(entry.get("bottomPad", sheet_bottom_pad))
            focus_y = float(entry.get("focusY", sheet_focus_y))
            sp_chroma = entry.get("chroma", sheet_chroma)
            sp_tol = float(entry.get("tolerance", sheet_tol))
            sp_soft = float(entry.get("softRange", sheet_soft))
            sp_despill = bool(entry.get("despill", sheet_despill))
            sp_min_px = int(entry.get("minComponentPixels", sheet_min_px))
            sp_fmt = str(entry.get("format", sheet_fmt))

            # Determine source crop rectangle on sheet
            already_cleaned = False
            if "box" in entry:
                bx0, by0, bx1, by1 = entry["box"]
                if entry.get("boxNormalized"):
                    bx0, bx1 = int(round(bx0 * sh_w)), int(round(bx1 * sh_w))
                    by0, by1 = int(round(by0 * sh_h)), int(round(by1 * sh_h))
                else:
                    bx0, by0, bx1, by1 = int(bx0), int(by0), int(bx1), int(by1)
                cell_rgba = sheet_arr[max(0, by0) : min(sh_h, by1), max(0, bx0) : min(sh_w, bx1)]
            elif mode in ("auto", "auto-cluster"):
                if idx >= len(auto_boxes):
                    raise IndexError(
                        f"Sheet {sheet_cfg['file']}: requested sprite index {idx} ({key}), "
                        f"but auto-cluster found only {len(auto_boxes)} clusters."
                    )
                bx0, by0, bx1, by1 = auto_boxes[idx]
                assert precleaned_sheet is not None
                cell_rgba = precleaned_sheet[by0:by1, bx0:bx1]
                already_cleaned = True
            else:
                row = int(entry.get("row", idx // max(1, cols)))
                col = int(entry.get("col", idx % max(1, cols)))
                cx0 = int(round(work_x0 + col * cell_w)) + margin_l
                cy0 = int(round(work_y0 + row * cell_h)) + margin_t
                cx1 = int(round(work_x0 + (col + 1) * cell_w)) - margin_r
                cy1 = int(round(work_y0 + (row + 1) * cell_h)) - margin_b
                cx0, cy0 = max(0, cx0), max(0, cy0)
                cx1, cy1 = min(sh_w, max(cx0 + 1, cx1)), min(sh_h, max(cy0 + 1, cy1))

                if mode == "grid-cluster" and precleaned_sheet is not None and auto_boxes:
                    raw_cx0 = int(round(work_x0 + col * cell_w))
                    raw_cy0 = int(round(work_y0 + row * cell_h))
                    raw_cx1 = int(round(work_x0 + (col + 1) * cell_w))
                    raw_cy1 = int(round(work_y0 + (row + 1) * cell_h))
                    matched = [
                        b
                        for b in auto_boxes
                        if raw_cx0 <= 0.5 * (b[0] + b[2]) <= raw_cx1
                        and raw_cy0 <= 0.5 * (b[1] + b[3]) <= raw_cy1
                    ]
                    if matched:
                        ux0 = min(b[0] for b in matched)
                        uy0 = min(b[1] for b in matched)
                        ux1 = max(b[2] for b in matched)
                        uy1 = max(b[3] for b in matched)
                        cell_rgba = precleaned_sheet[uy0:uy1, ux0:ux1]
                        already_cleaned = True
                    else:
                        # Fallback to cell slice if no cluster center matched
                        cell_rgba = precleaned_sheet[cy0:cy1, cx0:cx1]
                        already_cleaned = True
                else:
                    cell_rgba = sheet_arr[cy0:cy1, cx0:cx1]

            if not already_cleaned:
                cleaned_rgba, _ = chroma_key_and_despill(
                    cell_rgba,
                    chroma=sp_chroma,
                    tolerance=sp_tol,
                    soft_range=sp_soft,
                    despill=sp_despill,
                    min_component_pixels=sp_min_px,
                )
            else:
                cleaned_rgba = cell_rgba

            framed = frame_sprite(
                cleaned_rgba,
                target_w=tw,
                target_h=th,
                anchor=anchor,
                fill_ratio=fill_ratio,
                crop_padding=crop_pad,
                bottom_pad=bottom_pad,
                focus_y=focus_y,
            )

            primary_url, extra = _save_sprite_image(
                framed,
                out_dir=output_dir,
                subdir=subdir,
                name=name,
                fmt=sp_fmt,
                webp_quality=global_webp_q,
                webp_lossless=global_webp_lossless,
                url_prefix=prefix,
            )

            meta: dict[str, Any] = {
                "path": primary_url,
                "w": tw,
                "h": th,
                "anchor": anchor,
            }
            meta.update(extra)
            manifest_sprites[key] = meta
            contact_items.append({"key": key, "image": framed, "anchor": anchor})

    manifest = {
        "version": version,
        "sprites": manifest_sprites,
    }
    output_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = output_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    if contact_out is not None:
        render_contact_sheet(contact_items, contact_out)

    return manifest


# ---------------------------------------------------------------------------
# Built-in Self-Test (--self-test)
# ---------------------------------------------------------------------------

def _make_synthetic_wizard_cell(bg_rgb: tuple[int, int, int], size: int = 128) -> np.ndarray:
    """
    Create a synthetic chibi sprite with:
      - Noisy chroma background (bg_rgb +/- 8)
      - 1px anti-aliased fringe blended 50% between dark outline and bg_rgb
      - Dark cartoon ink outline (#181224)
      - Pure white interior details (#FFFFFF) — eyes & shirt — that MUST survive 100%
      - Isolated 4px stray noise speck outside sprite that MUST be removed
    """
    arr = np.zeros((size, size, 4), dtype=np.uint8)
    arr[..., :3] = bg_rgb
    arr[..., 3] = 255

    # Add realistic slight compression/gradient noise to background
    rng = np.random.default_rng(2026)
    noise = rng.integers(-6, 7, size=(size, size, 3))
    arr[..., :3] = np.clip(arr[..., :3].astype(np.int16) + noise, 0, 255).astype(np.uint8)

    yy, xx = np.indices((size, size))
    cx, cy = size // 2, size // 2 + 4
    dist_c = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)

    ink = np.array([24, 18, 36], dtype=np.uint8)
    fringe = np.round(0.5 * ink.astype(np.float32) + 0.5 * np.array(bg_rgb, dtype=np.float32)).astype(np.uint8)

    # Outer 1px anti-aliased halo ring
    arr[(dist_c >= 36.0) & (dist_c < 37.3), :3] = fringe
    # Dark cartoon ink outline
    arr[(dist_c >= 31.0) & (dist_c < 36.0), :3] = ink
    # Robe body (Gryffindor crimson)
    arr[dist_c < 31.0, :3] = (185, 32, 42)
    # Pure white interior (shirt + eyes + highlight)
    white_shirt = (np.abs(xx - cx) <= 10) & (yy >= cy + 2) & (yy <= cy + 20)
    white_eye_l = ((xx - (cx - 10)) ** 2 + (yy - (cy - 8)) ** 2) <= 25
    white_eye_r = ((xx - (cx + 10)) ** 2 + (yy - (cy - 8)) ** 2) <= 25
    arr[white_shirt | white_eye_l | white_eye_r, :3] = (255, 255, 255)

    # Add isolated 2x2 (4px < 12px) dark noise speck in top-left corner
    arr[8:10, 10:12, :3] = ink
    return arr


def run_self_test() -> None:
    """Verify exterior flood-fill, white-interior preservation, despill, speckle cleanup, anchors, and I/O."""
    # 1. Magenta sheet test: removes magenta exterior, preserves interior white, despills fringe, drops 4px speck
    cell_mag = _make_synthetic_wizard_cell((255, 0, 255), size=128)
    cleaned_mag, info_mag = chroma_key_and_despill(cell_mag, chroma="magenta")
    assert info_mag["chromaMode"] == "magenta"
    assert cleaned_mag[0, 0, 3] == 0, "Top-left magenta corner must be transparent"
    assert cleaned_mag[127, 127, 3] == 0, "Bottom-right magenta corner must be transparent"
    assert cleaned_mag[8:10, 10:12, 3].max() == 0, "Isolated 4px noise speck must be removed"

    # Interior white eyes & shirt must remain 100% opaque pure white!
    cx, cy = 64, 68
    assert tuple(cleaned_mag[cy + 10, cx]) == (255, 255, 255, 255), "White interior shirt must be 100% preserved"
    assert tuple(cleaned_mag[cy - 8, cx - 10]) == (255, 255, 255, 255), "Left white eye must be 100% preserved"
    assert tuple(cleaned_mag[cy - 8, cx + 10]) == (255, 255, 255, 255), "Right white eye must be 100% preserved"

    # Check zero magenta halo on all visible pixels
    vis = cleaned_mag[..., 3] > 20
    vis_r = cleaned_mag[vis, 0].astype(np.int16)
    vis_g = cleaned_mag[vis, 1].astype(np.int16)
    vis_b = cleaned_mag[vis, 2].astype(np.int16)
    max_mag_spill = int(np.max(np.minimum(vis_r, vis_b) - vis_g))
    assert max_mag_spill < 30, f"Despill failed: residual magenta spill={max_mag_spill}"

    # 2. Auto-corner white background test: exterior white removed, enclosed interior white 100% preserved!
    cell_white = _make_synthetic_wizard_cell((248, 248, 248), size=128)
    cleaned_white, info_white = chroma_key_and_despill(cell_white, chroma="auto-corner", tolerance=36.0)
    assert info_white["chromaMode"] == "auto-corner"
    assert cleaned_white[0, 0, 3] == 0, "Exterior white corner must be removed by border flood-fill"
    assert tuple(cleaned_white[cy + 10, cx]) == (255, 255, 255, 255), "Enclosed white shirt must survive white bg flood-fill!"
    assert tuple(cleaned_white[cy - 8, cx - 10]) == (255, 255, 255, 255), "Enclosed white eye must survive white bg flood-fill!"

    # 3. Green chroma-key + despill test
    cell_green = _make_synthetic_wizard_cell((0, 255, 0), size=128)
    cleaned_green, _ = chroma_key_and_despill(cell_green, chroma="green")
    assert cleaned_green[0, 0, 3] == 0, "Exterior green corner must be transparent"
    assert tuple(cleaned_green[cy + 10, cx]) == (255, 255, 255, 255), "Interior white preserved on green screen"
    g_vis = cleaned_green[..., 3] > 20
    max_g_spill = int(
        np.max(
            cleaned_green[g_vis, 1].astype(np.int16)
            - np.maximum(cleaned_green[g_vis, 0].astype(np.int16), cleaned_green[g_vis, 2].astype(np.int16))
        )
    )
    assert max_g_spill < 30, f"Green despill failed: residual green spill={max_g_spill}"

    # 4. Anchor modes: bottom / center / cover
    framed_bottom = np.asarray(frame_sprite(cleaned_mag, 64, 80, anchor="bottom"))
    ys_b, _ = np.nonzero(framed_bottom[..., 3] > 16)
    assert ys_b.max() == 79, f"Bottom anchor should touch y=79, got {ys_b.max()}"

    framed_center = np.asarray(frame_sprite(cleaned_mag, 64, 64, anchor="center"))
    ys_c, xs_c = np.nonzero(framed_center[..., 3] > 16)
    assert abs((ys_c.min() + ys_c.max()) / 2.0 - 31.5) <= 1.5, "Center anchor Y must be centered"
    assert abs((xs_c.min() + xs_c.max()) / 2.0 - 31.5) <= 1.5, "Center anchor X must be centered"

    portrait_raw = np.full((96, 128, 4), (40, 120, 220, 255), dtype=np.uint8)
    framed_cover = np.asarray(frame_sprite(portrait_raw, 64, 64, anchor="cover"))
    assert framed_cover.shape == (64, 64, 4) and int(framed_cover[..., 3].min()) == 255, "Cover fills 64x64 opaquely"

    # 5. End-to-end spec runner: 1x2 magenta sheet -> PNG + WebP + manifest.json + checkerboard contact sheet
    with tempfile.TemporaryDirectory(prefix="boom_sprite_test_") as tmp:
        tmp_path = Path(tmp)
        raw_dir = tmp_path / "raw"
        out_dir = tmp_path / "assets"
        raw_dir.mkdir()
        contact_path = tmp_path / "qa-contact.png"

        sheet = np.concatenate([cell_mag, cell_mag], axis=1)
        Image.fromarray(sheet, mode="RGBA").save(raw_dir / "test_sheet.png")

        spec = {
            "version": "11.0.0",
            "format": "both",
            "sheets": [
                {
                    "file": "test_sheet.png",
                    "chroma": "magenta",
                    "mode": "grid",
                    "rows": 1,
                    "cols": 2,
                    "subdir": "chars",
                    "sprites": [
                        {"key": "chars/harry_down", "name": "harry_down", "row": 0, "col": 0, "w": 64, "h": 80, "anchor": "bottom"},
                        {"key": "items/orb", "name": "orb", "subdir": "items", "row": 0, "col": 1, "w": 48, "h": 48, "anchor": "center"},
                    ],
                }
            ],
        }
        manifest = run_extraction(raw_dir, spec, out_dir, contact_out=contact_path)
        assert manifest["version"] == "11.0.0"
        assert set(manifest["sprites"].keys()) == {"chars/harry_down", "items/orb"}
        assert manifest["sprites"]["chars/harry_down"]["path"] == "/assets/chars/harry_down.png"
        assert (out_dir / "chars" / "harry_down.png").is_file()
        assert (out_dir / "chars" / "harry_down.webp").is_file()
        assert (out_dir / "items" / "orb.png").is_file()
        assert (out_dir / "manifest.json").is_file()
        assert contact_path.is_file()

        # 6. Auto-cluster & grid-cluster modes on slightly off-grid sheet
        auto_spec = {
            "version": "11.0.0",
            "format": "png",
            "sheets": [
                {
                    "file": "test_sheet.png",
                    "chroma": "magenta",
                    "mode": "auto-cluster",
                    "subdir": "auto",
                    "size": [48, 48],
                    "anchor": "center",
                    "sprites": ["spr_a", "spr_b"],
                }
            ],
        }
        auto_manifest = run_extraction(raw_dir, auto_spec, out_dir, merge_manifest=True)
        assert set(auto_manifest["sprites"].keys()) == {
            "chars/harry_down",
            "items/orb",
            "auto/spr_a",
            "auto/spr_b",
        }
        assert (out_dir / "auto" / "spr_a.png").is_file()
        assert (out_dir / "auto" / "spr_b.png").is_file()

    print(
        "[self-test] PASS: exterior border BFS flood-fill (magenta, green, auto-corner white), "
        "100% white-interior preservation, halo despill, speckle removal, anchors (bottom/center/cover), "
        "auto-cluster, PNG/WebP export, manifest.json & checkerboard contact sheet verified."
    )


# ---------------------------------------------------------------------------
# CLI Entrypoint
# ---------------------------------------------------------------------------

def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="HOGWARTS BOOM ONLINE Option 5A Sprite Extraction Pipeline (BFS Flood-Fill + Despill)"
    )
    p.add_argument("--input-dir", type=Path, help="Directory containing raw sprite sheet images")
    p.add_argument("--spec", type=Path, help="JSON spec file defining sheets, grids, chroma keys & output sprites")
    p.add_argument(
        "--output-dir",
        type=Path,
        default=Path("boom/assets"),
        help="Output assets directory (default: boom/assets)",
    )
    p.add_argument(
        "--contact-out",
        type=Path,
        default=None,
        help="Optional output path for checkerboard QA contact sheet PNG",
    )
    p.add_argument(
        "--format",
        choices=["png", "webp", "both"],
        default=None,
        help="Override output format (png, webp, or both)",
    )
    p.add_argument("--webp-quality", type=int, default=92, help="WebP quality (1-100, default: 92)")
    p.add_argument("--webp-lossless", action="store_true", help="Use lossless WebP compression")
    p.add_argument("--url-prefix", type=str, default=None, help="URL prefix recorded in manifest.json (default: /assets/)")
    p.add_argument("--merge-manifest", action="store_true", help="Merge into existing manifest.json instead of overwriting")
    p.add_argument("--self-test", action="store_true", help="Run built-in unit self-test suite and exit")
    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    if args.self_test:
        run_self_test()
        return 0

    if not args.input_dir or not args.spec:
        parser.error("--input-dir and --spec are required unless --self-test is passed.")

    spec_data = json.loads(args.spec.read_text(encoding="utf-8"))
    manifest = run_extraction(
        input_dir=args.input_dir,
        spec=spec_data,
        output_dir=args.output_dir,
        contact_out=args.contact_out,
        default_format=args.format,
        webp_quality=args.webp_quality,
        webp_lossless=args.webp_lossless,
        url_prefix=args.url_prefix,
        merge_manifest=args.merge_manifest,
    )
    count = len(manifest["sprites"])
    print(f"[extract-sprites] Extracted {count} sprite(s) -> {args.output_dir / 'manifest.json'}")
    if args.contact_out:
        print(f"[extract-sprites] QA contact sheet -> {args.contact_out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
