#!/usr/bin/env python3
"""
Extract the 14 new Option 5A Hogwarts wizards (7 sheets x 2 rows x 5 cols) into:
- Pristine master PNGs in char_masters_backup/ (front 120x144, back 120x144, side 132x144)
- Final trapped (140x144), victory (136x152), and crisp high-res head+collar portrait (128x128) in boom/assets/chars/
- Visual verification sheet + measured anatomy metrics for rebuild-char-anims.py!
"""

import json
import os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

ROOT = "/Users/khang/hogwarts-park/boom"
CHARS_DIR = os.path.join(ROOT, "assets/chars")
BACKUP_DIR = "/Users/khang/.gemini/antigravity/brain/e24b5c0c-14aa-40a0-8b8a-b346d3b0e874/scratch/char_masters_backup"
BRAIN_DIR = "/Users/khang/.gemini/antigravity/brain/e24b5c0c-14aa-40a0-8b8a-b346d3b0e874"

SHEETS = [
    ("sheet_chars_neville_ginny_1796361221997.jpg", "magenta", ["neville", "ginny"]),
    ("sheet_chars_cedric_cho_v3_1796361267872.jpg", "magenta", ["cedric", "cho"]),
    ("sheet_chars_fred_george_1796361220536.jpg", "magenta", ["fred", "george"]),
    ("sheet_chars_dumbledore_snape_1796361226657.jpg", "magenta", ["dumbledore", "snape"]),
    ("sheet_chars_mcgonagall_dobby_v2_1796361345533.jpg", "magenta", ["mcgonagall", "dobby"]),
    ("sheet_chars_sirius_tonks_1796361310840.jpg", "green", ["sirius", "tonks"]),
    ("sheet_chars_bellatrix_newt_1796361314388.jpg", "magenta", ["bellatrix", "newt"]),
]

# Target master sizes matching existing Harry/Hermione/Ron/Draco/Luna masters
POSE_SIZES = {
    "front": (120, 144, 135),
    "back": (120, 144, 135),
    "side": (132, 144, 135),
    "trapped": (140, 144, 135),
    "victory": (136, 152, 143),
}

# Portrait head-crop fraction of opaque height (tall hats get slightly taller bust crop so face stays large!)
PORTRAIT_CROP_FRAC = {
    "neville": 0.59,
    "dumbledore": 0.68,
    "mcgonagall": 0.69,
    "bellatrix": 0.65,
    "dobby": 0.68,
}


def chroma_mask(rgb: np.ndarray, bg_type: str, strict=False):
    r = rgb[:, :, 0].astype(np.int16)
    g = rgb[:, :, 1].astype(np.int16)
    b = rgb[:, :, 2].astype(np.int16)
    if bg_type == "magenta":
        if strict:
            return (r > 175) & (b > 175) & (g < 85) & ((r - g) > 95) & ((b - g) > 95)
        return (r > 135) & (b > 135) & (g < 120) & ((r - g) > 55) & ((b - g) > 55)
    else:  # green (#00FF00)
        if strict:
            return (g > 175) & (r < 95) & (b < 95) & ((g - r) > 95) & ((g - b) > 95)
        return (g > 135) & (r < 125) & (b < 125) & ((g - r) > 55) & ((g - b) > 55)


def key_out_cell(cell_img: Image.Image, bg_type: str) -> Image.Image:
    """Clean border flood-fill + enclosed chroma hole removal + edge despill."""
    rgba = np.array(cell_img.convert("RGBA"))
    rgb = rgba[:, :, :3]
    H, W = rgb.shape[:2]

    cand = chroma_mask(rgb, bg_type, strict=False)
    strict = chroma_mask(rgb, bg_type, strict=True)

    # 1. Flood-fill from all 4 borders on candidate chroma pixels
    bg = np.zeros((H, W), dtype=bool)
    q = deque()
    for x in range(W):
        if cand[0, x]:
            bg[0, x] = True
            q.append((0, x))
        if cand[H - 1, x]:
            bg[H - 1, x] = True
            q.append((H - 1, x))
    for y in range(H):
        if cand[y, 0] and not bg[y, 0]:
            bg[y, 0] = True
            q.append((y, 0))
        if cand[y, W - 1] and not bg[y, W - 1]:
            bg[y, W - 1] = True
            q.append((y, W - 1))

    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < H and 0 <= nx < W and not bg[ny, nx] and cand[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))

    # 2. Also knock out enclosed pure chroma holes (between arms, legs, wand handles, hair curls!)
    bg |= strict

    # 3. Expand 1px onto soft JPEG chroma-blended pixels touching bg
    pad = np.pad(bg, 1, mode="constant", constant_values=True)
    adj_bg = pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
    r = rgb[:, :, 0].astype(np.int16)
    g = rgb[:, :, 1].astype(np.int16)
    b = rgb[:, :, 2].astype(np.int16)
    if bg_type == "magenta":
        soft_fringe = adj_bg & (~bg) & ((r - g) > 35) & ((b - g) > 35) & (r > 105) & (b > 105)
    else:
        soft_fringe = adj_bg & (~bg) & ((g - r) > 35) & ((g - b) > 35) & (g > 105)

    rgba[bg, 3] = 0
    rgba[bg, :3] = 0

    # Soften & despill 1px fringe pixels touching transparent background (gives clean dark ink AA!)
    out_r = rgba[:, :, 0].astype(np.float32)
    out_g = rgba[:, :, 1].astype(np.float32)
    out_b = rgba[:, :, 2].astype(np.float32)
    out_a = rgba[:, :, 3].astype(np.float32)

    if bg_type == "magenta":
        spill = np.maximum(0.0, np.minimum(out_r, out_b) - out_g)
        # Fully erase strong bright fringe, softly despill dark outline fringe
        erase_mask = soft_fringe & (spill > 60)
        despill_mask = soft_fringe & (~erase_mask)
        out_a[erase_mask] = 0
        out_r[despill_mask] = np.minimum(out_r[despill_mask], out_g[despill_mask] + 14)
        out_b[despill_mask] = np.minimum(out_b[despill_mask], out_g[despill_mask] + 14)
        out_a[despill_mask] = np.clip(out_a[despill_mask] * 0.72, 0, 255)
        # Second-pass global magenta despill on remaining anti-aliased edge pixels
        pad2 = np.pad(out_a < 20, 1, mode="constant", constant_values=True)
        edge2 = (out_a >= 20) & (pad2[:-2, 1:-1] | pad2[2:, 1:-1] | pad2[1:-1, :-2] | pad2[1:-1, 2:])
        sp2 = edge2 & ((out_r - out_g) > 28) & ((out_b - out_g) > 28)
        out_r[sp2] = np.minimum(out_r[sp2], out_g[sp2] + 10)
        out_b[sp2] = np.minimum(out_b[sp2], out_g[sp2] + 10)
    else:
        spill = np.maximum(0.0, out_g - np.maximum(out_r, out_b))
        erase_mask = soft_fringe & (spill > 60)
        despill_mask = soft_fringe & (~erase_mask)
        out_a[erase_mask] = 0
        max_rb = np.maximum(out_r, out_b)
        out_g[despill_mask] = np.minimum(out_g[despill_mask], max_rb[despill_mask] + 12)
        out_a[despill_mask] = np.clip(out_a[despill_mask] * 0.72, 0, 255)
        # Also remove small enclosed green holes (e.g. Sirius victory wrist / Tonks back hand)
        enclosed_grn = (out_a > 0) & ((out_g - out_r) > 35) & ((out_g - out_b) > 35) & (out_g > 105)
        out_a[enclosed_grn] = 0
        # Full green despill on remaining pixels (clamping olive yellow star edges back to pure gold!)
        max_rb = np.maximum(out_r, out_b)
        has_g_spill = (out_a > 0) & (out_g > max_rb)
        star_edge = has_g_spill & (out_r >= 75) & (out_b <= 48)
        other_edge = has_g_spill & (~star_edge)
        out_g[star_edge] = np.minimum(out_g[star_edge], out_r[star_edge] * 0.92)
        out_g[other_edge] = np.minimum(out_g[other_edge], max_rb[other_edge])

    rgba[:, :, 0] = np.clip(out_r, 0, 255).astype(np.uint8)
    rgba[:, :, 1] = np.clip(out_g, 0, 255).astype(np.uint8)
    rgba[:, :, 2] = np.clip(out_b, 0, 255).astype(np.uint8)
    rgba[:, :, 3] = np.clip(out_a, 0, 255).astype(np.uint8)
    # Zero RGB on fully transparent pixels
    zero = rgba[:, :, 3] == 0
    rgba[zero, :3] = 0

    # Remove tiny isolated JPEG dust flecks (< 12px area) far from main body
    im_clean = Image.fromarray(rgba, "RGBA")
    return remove_tiny_specks(im_clean, min_pixels=12)


def remove_tiny_specks(im: Image.Image, min_pixels=12) -> Image.Image:
    arr = np.array(im)
    solid = arr[:, :, 3] > 20
    H, W = solid.shape
    visited = np.zeros_like(solid)
    for y in range(H):
        for x in range(W):
            if solid[y, x] and not visited[y, x]:
                comp = []
                q = deque([(y, x)])
                visited[y, x] = True
                while q:
                    cy, cx = q.popleft()
                    comp.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < H and 0 <= nx < W and solid[ny, nx] and not visited[ny, nx]:
                            visited[ny, nx] = True
                            q.append((ny, nx))
                if len(comp) < min_pixels:
                    for cy, cx in comp:
                        arr[cy, cx, :] = 0
    return Image.fromarray(arr, "RGBA")


def find_row_col_splits(img: Image.Image, bg_type: str):
    """Find cleanest vertical & horizontal pure-chroma valleys splitting the 2x5 grid."""
    rgb = np.array(img.convert("RGB"))
    H, W = rgb.shape[:2]
    is_bg = chroma_mask(rgb, bg_type, strict=False)
    fg = ~is_bg

    # Row split near H/2 (search 42%..58%)
    row_dens = fg.sum(axis=1)
    y_lo, y_hi = int(H * 0.42), int(H * 0.58)
    row_split = y_lo + int(np.argmin(row_dens[y_lo:y_hi]))

    # 4 col splits near 20%, 40%, 60%, 80% per row (independent per row for extra precision!)
    row_bounds = [(0, row_split), (row_split, H)]
    splits = []
    for (ry0, ry1) in row_bounds:
        col_dens = fg[ry0:ry1, :].sum(axis=0)
        xs = [0]
        for k in range(1, 5):
            center = int(W * (k / 5.0))
            lo = max(0, center - int(W * 0.055))
            hi = min(W, center + int(W * 0.055))
            best = lo + int(np.argmin(col_dens[lo:hi]))
            xs.append(best)
        xs.append(W)
        splits.append((ry0, ry1, xs))
    return splits


def fit_to_master_canvas(cutout: Image.Image, target_w: int, target_h: int, target_opaque_h: int, bottom_pad=0) -> Image.Image:
    bbox = cutout.getbbox()
    if not bbox:
        return Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    cropped = cutout.crop(bbox)
    cw, ch = cropped.size
    # Fit within target_opaque_h height and (target_w - 8) width
    scale = min(target_opaque_h / ch, (target_w - 8) / cw)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    ox = (target_w - nw) // 2
    oy = target_h - bottom_pad - nh
    out.alpha_composite(resized, (ox, oy))
    return out


def make_portrait_from_front(cutout: Image.Image, char_id: str) -> Image.Image:
    """Extract razor-sharp 128x128 square bust portrait from high-res front cutout."""
    bbox = cutout.getbbox()
    cropped = cutout.crop(bbox)
    cw, ch = cropped.size
    frac = PORTRAIT_CROP_FRAC.get(char_id, 0.63)
    bust_h = max(1, int(round(ch * frac)))
    # Trim far-right accessory (Neville's glowing Remembrall) from bust crop so face is dead-centered!
    x_right = int(round(cw * 0.87)) if char_id == "neville" else cw
    bust = cropped.crop((0, 0, x_right, bust_h))
    # For Neville, keep only the main head/collar connected component so no detached Remembrall corner peeks in!
    if char_id == "neville":
        barr = np.array(bust)
        solid = barr[:, :, 3] > 12
        bH, bW = solid.shape
        vis = np.zeros_like(solid)
        comps = []
        for y in range(bH):
            for x in range(bW):
                if solid[y, x] and not vis[y, x]:
                    comp = []
                    q = deque([(y, x)])
                    vis[y, x] = True
                    while q:
                        cy, cx = q.popleft()
                        comp.append((cy, cx))
                        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                            if 0 <= ny < bH and 0 <= nx < bW and solid[ny, nx] and not vis[ny, nx]:
                                vis[ny, nx] = True
                                q.append((ny, nx))
                    comps.append(comp)
        if comps:
            comps.sort(key=len, reverse=True)
            keep_main = np.zeros_like(solid)
            for cy, cx in comps[0]:
                keep_main[cy, cx] = True
            pad = np.pad(keep_main, 1, mode="constant", constant_values=False)
            adj = keep_main | pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
            barr[~adj, :] = 0
            bust = Image.fromarray(barr, "RGBA")
    # Trim transparent side margins of bust
    bb = bust.getbbox()
    if bb:
        bust = bust.crop(bb)
    bw, bh = bust.size
    max_w = 126.0 if char_id == "dobby" else 118.0
    scale = min(max_w / bw, 120.0 / bh)
    nw = max(1, int(round(bw * scale)))
    nh = max(1, int(round(bh * scale)))
    resized = bust.resize((nw, nh), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    ox = (128 - nw) // 2
    oy = 128 - nh
    out.alpha_composite(resized, (ox, oy))
    return out


def measure_character_metrics(char_id: str):
    """Measure head_cx, leg/shoe colors, hem lines from extracted pristine masters."""
    info = {}
    for pose in ["front", "back", "side"]:
        im = Image.open(os.path.join(BACKUP_DIR, f"{char_id}_{pose}.png")).convert("RGBA")
        arr = np.array(im)
        a = arr[:, :, 3] > 20
        ys, xs = np.where(a)
        y0, y1 = int(ys.min()), int(ys.max())
        h = y1 - y0 + 1
        hy0, hy1 = y0 + int(h * 0.24), y0 + int(h * 0.52)
        _, hxs = np.where(a[hy0:hy1, :])
        info[f"{pose}_hcx"] = round(float(hxs.mean()), 1) if len(hxs) else im.width / 2
    # Sample bottom trouser & shoe colors from front/side
    im_s = Image.open(os.path.join(BACKUP_DIR, f"{char_id}_side.png")).convert("RGBA")
    arr = np.array(im_s)
    H = im_s.height
    leg = arr[H - 25:H - 11, :, :]
    shoe = arr[H - 11:H - 2, :, :]
    l_rgb = leg[leg[:, :, 3] > 200][:, :3]
    s_rgb = shoe[shoe[:, :, 3] > 200][:, :3]
    all_rgb = np.vstack([l_rgb, s_rgb]) if len(l_rgb) and len(s_rgb) else l_rgb
    lum = all_rgb.mean(axis=1)
    ink = np.median(all_rgb[lum < 65], axis=0).astype(int).tolist() if (lum < 65).any() else [38, 28, 32]
    l_non = l_rgb[l_rgb.mean(axis=1) > 60]
    s_non = s_rgb[s_rgb.mean(axis=1) > 55]
    info["ink"] = ink
    info["leg"] = np.median(l_non, axis=0).astype(int).tolist() if len(l_non) else [72, 68, 76]
    info["shoe"] = np.median(s_non, axis=0).astype(int).tolist() if len(s_non) else [66, 52, 50]
    return info


def main():
    os.makedirs(BACKUP_DIR, exist_ok=True)
    poses_cols = ["front", "back", "side", "trapped", "victory"]
    all_chars = []
    metrics = {}

    for fname, bg_type, row_chars in SHEETS:
        sheet_path = os.path.join(BRAIN_DIR, fname)
        sheet = Image.open(sheet_path).convert("RGB")
        splits = find_row_col_splits(sheet, bg_type)
        for row_idx, char_id in enumerate(row_chars):
            all_chars.append(char_id)
            ry0, ry1, xs = splits[row_idx]
            for col_idx, pose in enumerate(poses_cols):
                cell = sheet.crop((xs[col_idx], ry0, xs[col_idx + 1], ry1))
                cutout = key_out_cell(cell, bg_type)

                if pose == "front":
                    portrait = make_portrait_from_front(cutout, char_id)
                    portrait.save(os.path.join(CHARS_DIR, f"{char_id}_portrait.png"))
                    portrait.save(os.path.join(BACKUP_DIR, f"{char_id}_portrait.png"))

                tw, th, toph = POSE_SIZES[pose]
                bpad = 6 if pose == "trapped" else 0
                master = fit_to_master_canvas(cutout, tw, th, toph, bottom_pad=bpad)
                master.save(os.path.join(BACKUP_DIR, f"{char_id}_{pose}.png"))
                if pose in ("trapped", "victory"):
                    master.save(os.path.join(CHARS_DIR, f"{char_id}_{pose}.png"))

            metrics[char_id] = measure_character_metrics(char_id)

    # Build visual contact sheet of ALL 14 new wizards x 6 master poses!
    audit_poses = ["front", "back", "side", "trapped", "victory", "portrait"]
    cw, ch = 148, 168
    sheet_out = Image.new("RGBA", (len(audit_poses) * cw + 110, len(all_chars) * ch + 36), (26, 33, 46, 255))
    dr = ImageDraw.Draw(sheet_out)
    for ci, pose in enumerate(audit_poses):
        dr.text((110 + ci * cw + 14, 10), pose, fill=(255, 232, 128, 255))

    for ri, cid in enumerate(all_chars):
        y0 = 36 + ri * ch
        dr.text((10, y0 + 68), cid.upper(), fill=(255, 255, 255, 255))
        for ci, pose in enumerate(audit_poses):
            x0 = 110 + ci * cw
            dr.rectangle([x0 + 2, y0 + 2, x0 + cw - 3, y0 + ch - 4], fill=(48, 58, 76, 255), outline=(84, 98, 122, 255))
            im = Image.open(os.path.join(BACKUP_DIR, f"{cid}_{pose}.png")).convert("RGBA")
            s = min((cw - 10) / im.width, (ch - 14) / im.height, 1.0)
            rim = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.Resampling.LANCZOS)
            sheet_out.alpha_composite(rim, (x0 + (cw - rim.width) // 2, y0 + ch - 8 - rim.height))

    audit_path = os.path.join(BRAIN_DIR, "scratch/extracted_14_masters_audit.png")
    sheet_out.save(audit_path)
    print("EXTRACTED 14 WIZARDS ->", audit_path)
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
