#!/usr/bin/env python3
"""
Extract HOGWARTS BOOM ONLINE v15.0 Option 5A assets:
- 3 new Hogwarts Bosses (dementor, horntail, voldemort: normal & enraged -> 288x288 bottom-anchored)
- 3 new Classic Pickups (glove, shield, remote -> 80x80 center-anchored)
- 2 PWA App Icons (icon-192.png, icon-512.png)
Updates boom/assets/manifest.json to version 15.0.0 (349 sprites) and generates a verification contact sheet.
"""
import json
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path('/Users/khang/hogwarts-park')
ASSETS = ROOT / 'boom' / 'assets'
BOSS_SHEET = Path('/Users/khang/.gemini/antigravity/brain/e24b5c0c-14aa-40a0-8b8a-b346d3b0e874/sheet_v15_bosses_1796400979580.jpg')
ITEM_SHEET = Path('/Users/khang/.gemini/antigravity/brain/e24b5c0c-14aa-40a0-8b8a-b346d3b0e874/sheet_v15_items_icon_1796400986838.jpg')
CONTACT_OUT = Path('/Users/khang/.gemini/antigravity/brain/e24b5c0c-14aa-40a0-8b8a-b346d3b0e874/v15_extracted_assets_preview.png')


def is_magenta_bg(r, g, b):
    return (r > 165) and (b > 150) and (g < 130) and ((r - g) > 55) and ((b - g) > 45)


def chroma_key_magenta(pil_img: Image.Image) -> Image.Image:
    rgba = np.array(pil_img.convert('RGBA'), dtype=np.uint8)
    h, w, _ = rgba.shape
    r = rgba[:, :, 0].astype(np.int16)
    g = rgba[:, :, 1].astype(np.int16)
    b = rgba[:, :, 2].astype(np.int16)

    # Seed floodfill from all 4 border edges for pure magenta exterior + interior enclosed magenta holes
    bg_mask = (r > 155) & (b > 140) & (g < 145) & ((r - g) > 42) & ((b - g) > 35)

    # Floodfill exterior background
    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if bg_mask[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if bg_mask[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and bg_mask[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    # Also remove enclosed bright neon magenta holes (between wings/legs/rings)
    strong_magenta = (r > 205) & (b > 190) & (g < 95) & ((r - g) > 110) & ((b - g) > 95)
    # Grow strong magenta holes slightly into their anti-aliased fringe
    hole_mask = strong_magenta.copy()
    hq = deque(zip(*np.where(strong_magenta)))
    while hq:
        cy, cx = hq.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not hole_mask[ny, nx] and bg_mask[ny, nx]:
                hole_mask[ny, nx] = True
                hq.append((ny, nx))

    clear = visited | hole_mask
    rgba[clear, 3] = 0

    # Despill 2px boundary halo around transparent pixels (remove JPEG magenta fringe cleanly)
    for _ in range(2):
        alpha = rgba[:, :, 3]
        pad = np.pad(alpha == 0, 1, mode='constant', constant_values=True)
        near_trans = (
            pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:] |
            pad[:-2, :-2] | pad[:-2, 2:] | pad[2:, :-2] | pad[2:, 2:]
        )
        rr = rgba[:, :, 0].astype(np.int16)
        gg = rgba[:, :, 1].astype(np.int16)
        bb = rgba[:, :, 2].astype(np.int16)
        fringe = near_trans & (alpha > 0) & ((rr - gg) > 25) & ((bb - gg) > 20) & (rr > 105) & (bb > 95)
        # Strong magenta edge pixels become transparent; softer dark-outline pixels get neutral dark despill
        bright_fringe = fringe & ((rr + bb) > 280) & (gg < 120)
        rgba[bright_fringe, 3] = 0
        soft_fringe = fringe & (~bright_fringe)
        if np.any(soft_fringe):
            avg_rb = ((rr[soft_fringe] + bb[soft_fringe]) // 2)
            # Clamp magenta excess down to green level for dark outlines
            rgba[soft_fringe, 0] = np.minimum(rr[soft_fringe], gg[soft_fringe] + 18).clip(0, 255).astype(np.uint8)
            rgba[soft_fringe, 2] = np.minimum(bb[soft_fringe], gg[soft_fringe] + 18).clip(0, 255).astype(np.uint8)
            # Soft alpha feather
            rgba[soft_fringe, 3] = np.where(avg_rb > 150, np.minimum(alpha[soft_fringe], 160), alpha[soft_fringe])

    # Remove tiny isolated stray speckles (< 20px connected component)
    alpha = rgba[:, :, 3] > 20
    seen = np.zeros((h, w), dtype=bool)
    for y in range(h):
        for x in range(w):
            if alpha[y, x] and not seen[y, x]:
                comp = []
                dq = deque([(y, x)])
                seen[y, x] = True
                while dq:
                    cy, cx = dq.popleft()
                    comp.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and alpha[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True
                            dq.append((ny, nx))
                if len(comp) < 24:
                    for cy, cx in comp:
                        rgba[cy, cx, 3] = 0

    return Image.fromarray(rgba, 'RGBA')


def fit_canvas(img: Image.Image, out_w: int, out_h: int, anchor: str = 'center', pad: int = 8) -> Image.Image:
    arr = np.array(img)
    ys, xs = np.where(arr[:, :, 3] > 16)
    if len(xs) == 0:
        raise RuntimeError('Empty extracted sprite!')
    crop = img.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
    cw, ch = crop.size
    max_w = out_w - pad * 2
    max_h = out_h - pad * 2
    scale = min(max_w / cw, max_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)

    # Final cleanup of any faint semi-transparent magenta pixels created by resizing
    ra = np.array(resized, dtype=np.uint8)
    ra[ra[:, :, 3] < 12, 3] = 0
    # Despill any residual pink/magenta anti-aliasing pixels on edges (none of these sprites use pink/magenta!)
    rr = ra[:, :, 0].astype(np.int16)
    gg = ra[:, :, 1].astype(np.int16)
    bb = ra[:, :, 2].astype(np.int16)
    aa = ra[:, :, 3]
    rem = (aa > 0) & (rr > 135) & (bb > 125) & ((rr - gg) > 40) & ((bb - gg) > 35)
    # Remove semi-transparent magenta glow, despill opaque border magenta toward neutral/cyan-dark
    rem_clear = rem & ((aa < 190) | ((rr > 175) & (bb > 160) & (gg < 120)))
    ra[rem_clear, 3] = 0
    rem_soft = rem & (~rem_clear)
    if np.any(rem_soft):
        ra[rem_soft, 0] = np.minimum(rr[rem_soft], gg[rem_soft] + 16).clip(0, 255).astype(np.uint8)
        ra[rem_soft, 2] = np.minimum(bb[rem_soft], gg[rem_soft] + 24).clip(0, 255).astype(np.uint8)
    resized = Image.fromarray(ra, 'RGBA')

    out = Image.new('RGBA', (out_w, out_h), (0, 0, 0, 0))
    dx = (out_w - nw) // 2
    if anchor == 'bottom':
        dy = out_h - pad - nh
    else:
        dy = (out_h - nh) // 2
    out.paste(resized, (dx, dy), resized)
    return out


def count_magenta_remnants(img: Image.Image) -> int:
    arr = np.array(img)
    a = arr[:, :, 3]
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    m = (a > 24) & (r > 170) & (b > 155) & (g < 110) & ((r - g) > 70) & ((b - g) > 55)
    return int(np.sum(m))


def main():
    boss_img = Image.open(BOSS_SHEET).convert('RGB')
    bw, bh = boss_img.size
    boss_cells = [
        ('dementor', 'normal',  (0, 0, bw // 2, bh // 3)),
        ('dementor', 'enraged', (bw // 2, 0, bw, bh // 3)),
        ('horntail', 'normal',  (0, bh // 3, bw // 2, (2 * bh) // 3)),
        ('horntail', 'enraged', (bw // 2, bh // 3, bw, (2 * bh) // 3)),
        ('voldemort', 'normal',  (0, (2 * bh) // 3, bw // 2, bh)),
        ('voldemort', 'enraged', (bw // 2, (2 * bh) // 3, bw, bh)),
    ]

    (ASSETS / 'boss').mkdir(parents=True, exist_ok=True)
    (ASSETS / 'items').mkdir(parents=True, exist_ok=True)

    extracted = []
    manifest_path = ASSETS / 'manifest.json'
    manifest = json.loads(manifest_path.read_text('utf-8'))

    for bid, pose, box in boss_cells:
        cell = boss_img.crop(box)
        keyed = chroma_key_magenta(cell)
        fitted = fit_canvas(keyed, 288, 288, anchor='bottom', pad=10)
        rel = f'/assets/boss/{bid}_{pose}.png'
        out_path = ASSETS / 'boss' / f'{bid}_{pose}.png'
        fitted.save(out_path, optimize=True)
        rem = count_magenta_remnants(fitted)
        print(f'boss.{bid}.{pose}: saved {out_path.name} ({fitted.size}), magenta_remnants={rem}')
        manifest['sprites'][f'boss.{bid}.{pose}'] = {
            'path': rel, 'w': 288, 'h': 288, 'anchor': 'bottom'
        }
        extracted.append((f'boss.{bid}.{pose}', fitted))

    item_img = Image.open(ITEM_SHEET).convert('RGB')
    iw, ih = item_img.size
    item_cells = [
        ('glove',  (0, 0, iw // 2, ih // 2)),
        ('shield', (iw // 2, 0, iw, ih // 2)),
        ('remote', (0, ih // 2, iw // 2, ih)),
    ]
    for iid, box in item_cells:
        cell = item_img.crop(box)
        keyed = chroma_key_magenta(cell)
        fitted = fit_canvas(keyed, 80, 80, anchor='center', pad=4)
        rel = f'/assets/items/item_{iid}.png'
        out_path = ASSETS / 'items' / f'item_{iid}.png'
        fitted.save(out_path, optimize=True)
        rem = count_magenta_remnants(fitted)
        print(f'item.{iid}: saved {out_path.name} ({fitted.size}), magenta_remnants={rem}')
        manifest['sprites'][f'item.{iid}'] = {
            'path': rel, 'w': 80, 'h': 80, 'anchor': 'center'
        }
        extracted.append((f'item.{iid}', fitted))

    # PWA Icons (192x192 & 512x512) from Bottom-Right quadrant
    icon_cell = item_img.crop((iw // 2, ih // 2, iw, ih))
    icon_keyed = chroma_key_magenta(icon_cell)
    icon_512 = fit_canvas(icon_keyed, 512, 512, anchor='center', pad=12)
    icon_192 = icon_512.resize((192, 192), Image.Resampling.LANCZOS)
    icon_512.save(ASSETS / 'icon-512.png', optimize=True)
    icon_192.save(ASSETS / 'icon-192.png', optimize=True)
    print(f'PWA icons: icon-192.png & icon-512.png saved, magenta_remnants={count_magenta_remnants(icon_512)}')
    extracted.append(('pwa.icon-512', icon_512))

    # Update manifest version to 15.0.0
    manifest['version'] = '15.0.0'
    manifest_path.write_text(json.dumps(manifest, indent=2) + '\n', 'utf-8')
    print(f'Updated manifest.json -> v{manifest["version"]}, total sprites={len(manifest["sprites"])}')

    # Build clean dark-checker verification contact sheet
    cols = 5
    rows = 2
    tile = 220
    sheet = Image.new('RGBA', (cols * tile, rows * tile), (28, 42, 66, 255))
    # Subtle checkerboard to inspect alpha transparency clearly
    s_arr = np.array(sheet)
    yy, xx = np.indices((rows * tile, cols * tile))
    chk = ((yy // 16 + xx // 16) % 2) == 1
    s_arr[chk] = [38, 56, 86, 255]
    sheet = Image.fromarray(s_arr, 'RGBA')

    for idx, (label, sp) in enumerate(extracted):
        r_idx, c_idx = divmod(idx, cols)
        thumb = sp.copy()
        thumb.thumbnail((tile - 28, tile - 28), Image.Resampling.LANCZOS)
        px = c_idx * tile + (tile - thumb.width) // 2
        py = r_idx * tile + (tile - thumb.height) // 2
        sheet.paste(thumb, (px, py), thumb)

    sheet.save(CONTACT_OUT)
    print(f'Contact sheet saved -> {CONTACT_OUT}')


if __name__ == '__main__':
    main()
