"""
End-to-End Anvil .mca Verifier & High-Resolution 3D/Orthographic Visual Renderer.

Reads back EVERY generated .mca chunk file from disk, verifies NBT & palette
schema strictly, reconstructs the 3D block volume, and renders:
1. top_down_masterplan.png       — Top-down shaded map with landmark labels
2. skyline_day_bund_view.png     — Iconic Bund-to-Lujiazui daylight skyline elevation
3. skyline_night_bund_view.png   — Iconic Bund-to-Lujiazui illuminated night skyline!
4. aerial_isometric_day.png      — 3D isometric aerial view from SW overlooking Huangpu River & Lujiazui
5. aerial_isometric_night.png    — 3D isometric night aerial view showing glowing skyline & Mingzhu Ring!
6. closeups_landmarks.png        — 2x2 closeup sheet (Shanghai Tower, SWFC, Oriental Pearl, Jin Mao + Mingzhu Ring)
7. icon.png (64x64)              — Custom Minecraft Singleplayer world thumbnail saved inside world folder!
"""

from __future__ import annotations

import math
import os
from typing import Dict, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from anvil import MIN_Y, read_region_chunks, unpack_non_spanning
from nbt import load_gzip

# Accurate Minecraft block RGB colors + emissive brightness flag (0..1)
BLOCK_STYLE: Dict[str, Tuple[int, int, int, float]] = {
    "minecraft:air": (0, 0, 0, 0.0),
    "minecraft:bedrock": (45, 45, 45, 0.0),
    "minecraft:stone": (125, 125, 125, 0.0),
    "minecraft:smooth_stone": (158, 158, 158, 0.0),
    "minecraft:smooth_stone_slab": (162, 162, 162, 0.0),
    "minecraft:deepslate": (72, 72, 76, 0.0),
    "minecraft:polished_deepslate": (68, 68, 74, 0.0),
    "minecraft:deepslate_tiles": (56, 56, 62, 0.0),
    "minecraft:deepslate_tile_wall": (58, 58, 64, 0.0),
    "minecraft:stone_bricks": (122, 122, 124, 0.0),
    "minecraft:stone_brick_wall": (122, 122, 124, 0.0),
    "minecraft:cobblestone": (118, 118, 118, 0.0),
    "minecraft:polished_andesite": (132, 134, 134, 0.0),
    "minecraft:polished_diorite": (196, 196, 198, 0.0),
    "minecraft:polished_granite": (154, 108, 92, 0.0),
    "minecraft:polished_blackstone": (46, 42, 50, 0.0),
    "minecraft:calcite": (224, 224, 218, 0.0),
    "minecraft:smooth_quartz": (236, 232, 224, 0.0),
    "minecraft:smooth_quartz_slab": (236, 232, 224, 0.0),
    "minecraft:smooth_quartz_stairs": (236, 232, 224, 0.0),
    "minecraft:quartz_pillar": (234, 230, 220, 0.0),
    "minecraft:quartz_bricks": (232, 228, 220, 0.0),
    "minecraft:iron_block": (212, 214, 218, 0.0),
    "minecraft:gold_block": (244, 206, 64, 0.15),
    "minecraft:emerald_block": (46, 204, 102, 0.1),
    "minecraft:waxed_oxidized_copper": (82, 162, 132, 0.0),
    "minecraft:sandstone": (218, 204, 158, 0.0),
    "minecraft:smooth_sandstone": (222, 210, 164, 0.0),
    "minecraft:orange_terracotta": (164, 86, 46, 0.0),
    "minecraft:white_concrete": (224, 228, 230, 0.0),
    "minecraft:light_gray_concrete": (140, 142, 144, 0.0),
    "minecraft:gray_concrete": (58, 62, 66, 0.0),
    "minecraft:black_concrete": (22, 24, 28, 0.0),
    "minecraft:yellow_concrete": (238, 192, 34, 0.15),
    "minecraft:red_concrete": (196, 36, 36, 0.25),
    "minecraft:blue_concrete": (42, 58, 164, 0.3),
    "minecraft:cyan_concrete": (24, 152, 178, 0.35),
    "minecraft:light_blue_concrete": (48, 156, 216, 0.2),
    "minecraft:lime_concrete": (96, 186, 36, 0.2),
    "minecraft:pink_concrete": (224, 114, 158, 0.15),
    "minecraft:magenta_concrete": (188, 54, 168, 0.35),
    "minecraft:white_carpet": (238, 238, 238, 0.0),
    "minecraft:glass": (196, 224, 238, 0.0),
    "minecraft:glass_pane": (196, 224, 238, 0.0),
    "minecraft:white_stained_glass": (226, 234, 240, 0.05),
    "minecraft:light_blue_stained_glass": (118, 184, 226, 0.08),
    "minecraft:cyan_stained_glass": (72, 156, 182, 0.08),
    "minecraft:cyan_stained_glass_pane": (78, 172, 198, 0.1),
    "minecraft:blue_stained_glass": (56, 94, 178, 0.08),
    "minecraft:gray_stained_glass": (72, 78, 86, 0.04),
    "minecraft:black_stained_glass": (30, 34, 40, 0.0),
    "minecraft:yellow_stained_glass": (236, 206, 84, 0.32),
    "minecraft:orange_stained_glass": (228, 138, 54, 0.28),
    "minecraft:pink_stained_glass": (238, 132, 184, 0.35),
    "minecraft:magenta_stained_glass": (212, 78, 192, 0.42),
    "minecraft:purple_stained_glass": (146, 68, 196, 0.35),
    "minecraft:lime_stained_glass": (116, 202, 66, 0.12),
    "minecraft:sea_lantern": (182, 248, 255, 1.0),
    "minecraft:ochre_froglight": (255, 224, 128, 1.0),
    "minecraft:pearlescent_froglight": (255, 162, 236, 1.0),
    "minecraft:shroomlight": (255, 168, 68, 0.95),
    "minecraft:glowstone": (255, 214, 108, 0.95),
    "minecraft:end_rod": (245, 248, 255, 0.95),
    "minecraft:lantern": (255, 202, 92, 0.9),
    "minecraft:iron_bars": (132, 138, 144, 0.0),
    "minecraft:water": (38, 92, 168, 0.0),
    "minecraft:grass_block": (88, 154, 62, 0.0),
    "minecraft:short_grass": (92, 162, 64, 0.0),
    "minecraft:dirt": (132, 96, 68, 0.0),
    "minecraft:sand": (218, 206, 158, 0.0),
    "minecraft:gravel": (132, 128, 124, 0.0),
    "minecraft:clay": (158, 164, 178, 0.0),
    "minecraft:lily_pad": (42, 126, 46, 0.0),
    "minecraft:oak_log": (106, 84, 52, 0.0),
    "minecraft:birch_log": (212, 208, 200, 0.0),
    "minecraft:spruce_log": (66, 46, 28, 0.0),
    "minecraft:dark_oak_log": (56, 40, 24, 0.0),
    "minecraft:cherry_log": (74, 46, 52, 0.0),
    "minecraft:oak_planks": (162, 130, 78, 0.0),
    "minecraft:spruce_planks": (114, 84, 48, 0.0),
    "minecraft:mangrove_planks": (124, 52, 48, 0.0),
    "minecraft:oak_fence": (152, 120, 70, 0.0),
    "minecraft:oak_leaves": (54, 128, 42, 0.0),
    "minecraft:birch_leaves": (82, 146, 64, 0.0),
    "minecraft:spruce_leaves": (42, 94, 56, 0.0),
    "minecraft:cherry_leaves": (244, 168, 198, 0.0),
    "minecraft:flowering_azalea_leaves": (118, 156, 74, 0.0),
    "minecraft:red_tulip": (218, 44, 44, 0.0),
    "minecraft:pink_tulip": (238, 142, 186, 0.0),
    "minecraft:white_tulip": (236, 236, 238, 0.0),
    "minecraft:cornflower": (66, 108, 224, 0.0),
    "minecraft:dandelion": (248, 218, 48, 0.0),
}


def load_and_verify_world(world_dir: str) -> Tuple[np.ndarray, list]:
    """
    Strictly read & verify level.dat and EVERY chunk in region/*.mca,
    reconstructing a (H, 640, 640) uint16 block ID array for rendering.
    """
    print("  [Verify] Reading back level.dat & all .mca chunks from disk...")
    _, lvl = load_gzip(os.path.join(world_dir, "level.dat"))
    d = lvl["Data"]
    assert d["DataVersion"] == 3700, f"Unexpected DataVersion {d['DataVersion']}"
    assert d["Version"]["Id"] == 3700
    assert d["GameType"] == 1
    assert "minecraft:overworld" in d["WorldGenSettings"]["dimensions"]
    assert "minecraft:the_nether" in d["WorldGenSettings"]["dimensions"]
    assert "minecraft:the_end" in d["WorldGenSettings"]["dimensions"]

    min_x, max_x = -320, 320
    min_z, max_z = -320, 320
    max_y = 304
    sy = max_y - MIN_Y

    name_to_id: Dict[str, int] = {"minecraft:air": 0}
    id_to_name = ["minecraft:air"]
    grid = np.zeros((sy, max_z - min_z, max_x - min_x), dtype=np.uint16)

    reg_dir = os.path.join(world_dir, "region")
    mca_files = sorted(f for f in os.listdir(reg_dir) if f.endswith(".mca"))
    assert len(mca_files) == 4, f"Expected 4 region files, got {mca_files}"

    total_chunks = 0
    for fn in mca_files:
        parts = fn.split(".")
        rx, rz = int(parts[1]), int(parts[2])
        chunks = read_region_chunks(os.path.join(reg_dir, fn))
        for (lx, lz), chunk in chunks.items():
            cx = rx * 32 + lx
            cz = rz * 32 + lz
            assert chunk["xPos"] == cx and chunk["zPos"] == cz
            assert chunk["DataVersion"] == 3700
            assert chunk["Status"] == "minecraft:full"
            assert chunk["isLightOn"] == 0
            assert len(chunk["Heightmaps"]["WORLD_SURFACE"]) == 37
            total_chunks += 1

            x_off = cx * 16 - min_x
            z_off = cz * 16 - min_z
            if not (0 <= x_off < 640 and 0 <= z_off < 640):
                continue

            for sec in chunk["sections"]:
                sy_idx = sec["Y"]
                y0 = (sy_idx + 4) * 16
                if y0 >= sy:
                    continue
                bs = sec["block_states"]
                pal = bs["palette"]
                local_ids = np.empty(len(pal), dtype=np.uint16)
                for i, entry in enumerate(pal):
                    nm = entry["Name"]
                    gid = name_to_id.get(nm)
                    if gid is None:
                        gid = len(id_to_name)
                        name_to_id[nm] = gid
                        id_to_name.append(nm)
                    local_ids[i] = gid

                if len(pal) == 1:
                    if local_ids[0] != 0:
                        y1 = min(y0 + 16, sy)
                        grid[y0:y1, z_off : z_off + 16, x_off : x_off + 16] = local_ids[0]
                else:
                    bits = max(4, (len(pal) - 1).bit_length())
                    raw_idx = unpack_non_spanning(bs["data"], bits, 4096)
                    mapped = local_ids[raw_idx].reshape(16, 16, 16)
                    y_take = min(16, sy - y0)
                    grid[y0 : y0 + y_take, z_off : z_off + 16, x_off : x_off + 16] = mapped[:y_take]

    print(f"  [Verify] PASSED! Verified {total_chunks} chunks & {len(id_to_name)} unique block types cleanly.")
    return grid, id_to_name


def _build_color_luts(id_to_name: list) -> Tuple[np.ndarray, np.ndarray]:
    n = len(id_to_name)
    rgb = np.zeros((n, 3), dtype=np.float32)
    emit = np.zeros(n, dtype=np.float32)
    for i, nm in enumerate(id_to_name):
        r, g, b, e = BLOCK_STYLE.get(nm, (180, 180, 185, 0.0))
        rgb[i] = (r, g, b)
        emit[i] = e
    return rgb, emit


def render_top_down(grid: np.ndarray, rgb_lut: np.ndarray, out_path: str) -> None:
    """Render high-res shaded top-down masterplan map (2x upscaled = 1280x1280)."""
    # Find highest non-air voxel in each (z, x) column
    non_air = grid != 0
    rev = non_air[::-1]
    has = rev.any(axis=0)
    top_idx = (grid.shape[0] - 1) - np.argmax(rev, axis=0)
    zz, xx = np.indices((640, 640))
    top_bid = np.where(has, grid[top_idx, zz, xx], 0)
    top_y = np.where(has, top_idx + MIN_Y, -64).astype(np.float32)

    img_rgb = rgb_lut[top_bid].copy()

    # Directional hillshade from NW + height glow highlight
    dy_x = np.zeros_like(top_y)
    dy_z = np.zeros_like(top_y)
    dy_x[:, 1:] = top_y[:, 1:] - top_y[:, :-1]
    dy_z[1:, :] = top_y[1:, :] - top_y[:-1, :]
    shade = np.clip(1.0 - 0.045 * (dy_x + dy_z), 0.62, 1.25)
    # Subtle elevation boost for supertalls
    elev_boost = 1.0 + np.clip((top_y + 39.0) / 360.0, 0.0, 0.25)
    img_rgb = np.clip(img_rgb * shade[:, :, None] * elev_boost[:, :, None], 0, 255).astype(np.uint8)

    im = Image.fromarray(img_rgb, mode="RGB").resize((1280, 1280), Image.Resampling.NEAREST)
    draw = ImageDraw.Draw(im)

    # Landmark callout pins (world x, z -> pixel (x+320)*2, (z+320)*2)
    labels = [
        (-295, -35, "Bund: Peace Hotel"),
        (-295, 32, "Bund: Customs Clock"),
        (-295, 110, "Bund: HSBC Dome"),
        (-155, -26, "SPAWN Viewing Deck"),
        (-104, -144, "Int'l Conv. Center"),
        (-68, -88, "Oriental Pearl (234b)"),
        (-6, -152, "Ocean Aquarium"),
        (0, 0, "Mingzhu Ring Overpass"),
        (-78, 12, "Super Brand Mall"),
        (-14, 46, "Apple Store"),
        (35, 90, "IFC Twin Towers"),
        (98, -56, "Lujiazui Central Green"),
        (125, 92, "Jin Mao (210b)"),
        (205, 125, "SWFC (246b)"),
        (122, 196, "Shanghai Tower (316b)"),
        (152, 146, "3-Piece Photo Spot"),
        (-90, 128, "Aurora Plaza"),
        (-84, 198, "Citigroup Tower"),
        (202, -26, "Bank of China"),
        (204, -96, "Bank of Comm."),
        (132, -162, "Bank of Shanghai"),
    ]
    for wx, wz, text in labels:
        px = (wx + 320) * 2
        py = (wz + 320) * 2
        draw.ellipse((px - 4, py - 4, px + 4, py + 4), fill=(255, 60, 60), outline=(255, 255, 255))
        draw.rectangle((px + 6, py - 9, px + 8 + len(text) * 6, py + 5), fill=(15, 20, 32))
        draw.text((px + 8, py - 8), text, fill=(255, 255, 255))

    im.save(out_path)


def render_skyline_elevation(
    grid: np.ndarray,
    rgb_lut: np.ndarray,
    emit_lut: np.ndarray,
    out_path: str,
    night: bool = False,
) -> Image.Image:
    """
    Render orthographic West-to-East Bund Skyline Elevation looking across Huangpu River
    directly at Lujiazui (showing Oriental Pearl, IFC, Jin Mao, SWFC, Shanghai Tower, Aurora, Citigroup)!
    """
    # Slice Y from -44 (idx 20) to +286 (idx 350) -> height 330, Z from -210 to +250 -> width 460
    y0_i, y1_i = 20, 350
    z0_i, z1_i = 110, 570  # world Z = -210 .. +250
    # Scan from X = -170 (idx 150, river front) eastward to X = +285 (idx 605)
    sub = grid[y0_i:y1_i, z0_i:z1_i, 150:605]  # (H, W, D)
    h, w, d = sub.shape

    # Find first non-air block along depth D (West -> East)
    non_air = sub != 0
    has = non_air.any(axis=2)
    first_d = np.argmax(non_air, axis=2)  # (H, W)
    yy, zz = np.indices((h, w))
    hit_bid = np.where(has, sub[yy, zz, first_d], 0)

    # Sky gradient (top = row 0 after vertical flip)
    grad = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None, None]
    if night:
        sky_top = np.array([8, 12, 32], dtype=np.float32)
        sky_bot = np.array([22, 34, 68], dtype=np.float32)
        fog_col = np.array([18, 28, 56], dtype=np.float32)
    else:
        sky_top = np.array([76, 148, 228], dtype=np.float32)
        sky_bot = np.array([186, 222, 248], dtype=np.float32)
        fog_col = np.array([172, 208, 236], dtype=np.float32)

    canvas = sky_bot * (1.0 - grad) + sky_top * grad
    canvas = np.broadcast_to(canvas, (h, w, 3)).copy()

    col = rgb_lut[hit_bid]
    em = emit_lut[hit_bid][:, :, None]
    depth_t = (first_d.astype(np.float32) / float(d))[:, :, None]

    # Simple edge normal shading from depth gradient
    dd_z = np.zeros_like(first_d, dtype=np.float32)
    dd_z[:, 1:] = np.clip(first_d[:, 1:] - first_d[:, :-1], -4, 4)
    shade = np.clip(1.0 - 0.05 * dd_z, 0.72, 1.18)[:, :, None]

    if night:
        # Dramatic illuminated night skyline: emissive blocks shine bright, non-emissive darkened
        lit = col * (0.20 * shade + 1.05 * em)
        fog_amt = 0.28 * (depth_t ** 1.2) * (1.0 - 0.85 * em)
        shaded = lit * (1.0 - fog_amt) + fog_col * fog_amt
    else:
        lit = col * (0.95 * shade + 0.22 * em)
        fog_amt = 0.32 * (depth_t ** 1.35)
        shaded = lit * (1.0 - fog_amt) + fog_col * fog_amt

    canvas[has] = np.clip(shaded[has], 0, 255)
    # Flip vertically so high Y is at top
    img_arr = canvas[::-1, :, :].astype(np.uint8)
    # Subtle bloom glow pass for night lights!
    im = Image.fromarray(img_arr, mode="RGB")
    if night:
        em_img = np.zeros((h, w, 3), dtype=np.float32)
        em_mask = has & (emit_lut[hit_bid] > 0.5)
        em_img[em_mask] = col[em_mask] * emit_lut[hit_bid][em_mask, None]
        from PIL import ImageFilter
        glow = Image.fromarray(np.clip(em_img[::-1], 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=3.5))
        im_arr = np.clip(img_arr.astype(np.float32) + np.asarray(glow, dtype=np.float32) * 0.55, 0, 255).astype(np.uint8)
        im = Image.fromarray(im_arr, mode="RGB")

    im_out = im.resize((w * 3, h * 3), Image.Resampling.LANCZOS)
    im_out.save(out_path)
    return im_out


def render_isometric_aerial(
    grid: np.ndarray,
    rgb_lut: np.ndarray,
    emit_lut: np.ndarray,
    out_path: str,
    night: bool = False,
    bounds: Tuple[int, int, int, int, int, int] = (-280, 285, -44, 285, -210, 260),
    out_size: Tuple[int, int] = (1400, 1050),
    yaw_deg: float = -38.0,
    pitch_deg: float = 28.0,
) -> Image.Image:
    """
    Fast vectorized Z-buffered 3D orthographic/isometric renderer of the actual voxel grid!
    Draws all exposed surface voxels cleanly sorted back-to-front via Z-buffer.
    """
    x0, x1, y0, y1, z0, z1 = bounds
    ix0, ix1 = x0 + 320, x1 + 320
    iy0, iy1 = y0 - MIN_Y, y1 - MIN_Y
    iz0, iz1 = z0 + 320, z1 + 320

    sub = grid[iy0:iy1, iz0:iz1, ix0:ix1]  # (Y, Z, X)
    # Extract ONLY exposed surface voxels (fast 6-neighbor air check!)
    solid = sub != 0
    exposed = np.zeros_like(solid)
    exposed[0, :, :] = solid[0, :, :]
    exposed[-1, :, :] = solid[-1, :, :]
    exposed[:, 0, :] |= solid[:, 0, :]
    exposed[:, -1, :] |= solid[:, -1, :]
    exposed[:, :, 0] |= solid[:, :, 0]
    exposed[:, :, -1] |= solid[:, :, -1]
    exposed[1:-1, 1:-1, 1:-1] = solid[1:-1, 1:-1, 1:-1] & (
        (~solid[:-2, 1:-1, 1:-1])
        | (~solid[2:, 1:-1, 1:-1])
        | (~solid[1:-1, :-2, 1:-1])
        | (~solid[1:-1, 2:, 1:-1])
        | (~solid[1:-1, 1:-1, :-2])
        | (~solid[1:-1, 1:-1, 2:])
    )

    ys, zs, xs = np.nonzero(exposed)
    bids = sub[ys, zs, xs]

    # Compute simple face shading based on which neighbors are open
    top_open = np.ones(ys.size, dtype=bool)
    m = ys < sub.shape[0] - 1
    top_open[m] = ~solid[ys[m] + 1, zs[m], xs[m]]
    west_open = np.ones(ys.size, dtype=bool)
    m = xs > 0
    west_open[m] = ~solid[ys[m], zs[m], xs[m] - 1]
    south_open = np.ones(ys.size, dtype=bool)
    m = zs < sub.shape[1] - 1
    south_open[m] = ~solid[ys[m], zs[m] + 1, xs[m]]

    # World coordinates centered around bounding box center
    wx = (xs + x0) - (x0 + x1) * 0.5
    wy = (ys + y0) - (y0 + y1) * 0.25
    wz = (zs + z0) - (z0 + z1) * 0.5

    yaw = math.radians(yaw_deg)
    pitch = math.radians(pitch_deg)
    cy, sy_r = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)

    # Rotate around Y (yaw), then around X (pitch)
    rx = wx * cy - wz * sy_r
    rz = wx * sy_r + wz * cy
    ry = wy * cp - rz * sp
    depth = wy * sp + rz * cp  # larger depth = closer to camera (or farther? let's sort ascending -> draw farthest first)

    W, H = out_size
    # Auto-fit scale to viewport cleanly
    span_x = float(rx.max() - rx.min()) + 20.0
    span_y = float(ry.max() - ry.min()) + 20.0
    scale = min((W - 40) / span_x, (H - 40) / span_y)

    px = np.round((rx - (rx.min() + rx.max()) * 0.5) * scale + W * 0.5).astype(np.int32)
    py = np.round(H * 0.5 - (ry - (ry.min() + ry.max()) * 0.5) * scale).astype(np.int32)

    valid = (px >= 1) & (px < W - 1) & (py >= 1) & (py < H - 1)
    px, py, depth, bids = px[valid], py[valid], depth[valid], bids[valid]
    top_open, west_open, south_open = top_open[valid], west_open[valid], south_open[valid]

    # Sort back-to-front (smallest depth first -> largest depth overwrites in front!)
    order = np.argsort(depth)
    px, py, bids = px[order], py[order], bids[order]
    top_open, west_open, south_open = top_open[order], west_open[order], south_open[order]

    # Directional sunlight/ambient shading
    shade = np.where(top_open, 1.08, np.where(west_open, 0.92, np.where(south_open, 0.80, 0.72))).astype(np.float32)
    col = rgb_lut[bids]
    em = emit_lut[bids]

    if night:
        final_col = np.clip(col * (0.20 * shade[:, None] + 1.05 * em[:, None]), 0, 255).astype(np.uint8)
        grad = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None, None]
        bg = (np.array([10, 14, 34]) * (1 - grad) + np.array([22, 32, 62]) * grad).astype(np.uint8)
    else:
        final_col = np.clip(col * (shade[:, None] + 0.18 * em[:, None]), 0, 255).astype(np.uint8)
        grad = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None, None]
        bg = (np.array([92, 160, 232]) * (1 - grad) + np.array([196, 226, 248]) * grad).astype(np.uint8)

    img = np.broadcast_to(bg, (H, W, 3)).copy()
    # Splat 2x2 pixels when scale > 1.3 so there are zero pinhole gaps!
    img[py, px] = final_col
    if scale > 1.25:
        img[py, px + 1] = final_col
        img[py + 1, px] = final_col
        if scale > 1.9:
            img[py + 1, px + 1] = final_col

    im = Image.fromarray(img, mode="RGB")
    if night:
        from PIL import ImageFilter
        # Subtle glow pass on bright emissives
        glow_buf = np.zeros((H, W, 3), dtype=np.uint8)
        em_m = em > 0.55
        glow_buf[py[em_m], px[em_m]] = final_col[em_m]
        glow_im = Image.fromarray(glow_buf, mode="RGB").filter(ImageFilter.GaussianBlur(radius=2.5))
        blended = np.clip(img.astype(np.float32) + np.asarray(glow_im, dtype=np.float32) * 0.55, 0, 255).astype(np.uint8)
        im = Image.fromarray(blended, mode="RGB")

    im.save(out_path)
    return im


def verify_and_render_world(world_dir: str, preview_dir: str) -> None:
    os.makedirs(preview_dir, exist_ok=True)
    grid, id_to_name = load_and_verify_world(world_dir)
    rgb_lut, emit_lut = _build_color_luts(id_to_name)

    print("  [Render] Generating visual inspection previews...")
    render_top_down(grid, rgb_lut, os.path.join(preview_dir, "top_down_masterplan.png"))
    render_skyline_elevation(grid, rgb_lut, emit_lut, os.path.join(preview_dir, "skyline_day_bund_view.png"), night=False)
    night_sky = render_skyline_elevation(grid, rgb_lut, emit_lut, os.path.join(preview_dir, "skyline_night_bund_view.png"), night=True)

    # Full Lujiazui + Bund 3D Isometric Aerial (Day & Night)
    render_isometric_aerial(
        grid, rgb_lut, emit_lut,
        os.path.join(preview_dir, "aerial_isometric_day.png"),
        night=False,
        bounds=(-318, 295, -44, 285, -190, 265),
        out_size=(1500, 1060),
        yaw_deg=-52.0,
        pitch_deg=26.0,
    )
    render_isometric_aerial(
        grid, rgb_lut, emit_lut,
        os.path.join(preview_dir, "aerial_isometric_night.png"),
        night=True,
        bounds=(-318, 295, -44, 285, -190, 265),
        out_size=(1500, 1060),
        yaw_deg=-52.0,
        pitch_deg=26.0,
    )

    # 2x2 Closeups Sheet for detailed architectural QA!
    c1 = render_isometric_aerial(
        grid, rgb_lut, emit_lut,
        os.path.join(preview_dir, "_tmp_c1.png"),
        night=False,
        bounds=(75, 240, -42, 285, 65, 235),
        out_size=(700, 700),
        yaw_deg=-42.0,
        pitch_deg=20.0,
    )
    c2 = render_isometric_aerial(
        grid, rgb_lut, emit_lut,
        os.path.join(preview_dir, "_tmp_c2.png"),
        night=True,
        bounds=(-125, -15, -42, 205, -155, -35),
        out_size=(700, 700),
        yaw_deg=-45.0,
        pitch_deg=18.0,
    )
    c3 = render_isometric_aerial(
        grid, rgb_lut, emit_lut,
        os.path.join(preview_dir, "_tmp_c3.png"),
        night=False,
        bounds=(-55, 72, -42, 100, -42, 128),
        out_size=(700, 700),
        yaw_deg=-40.0,
        pitch_deg=32.0,
    )
    c4 = render_isometric_aerial(
        grid, rgb_lut, emit_lut,
        os.path.join(preview_dir, "_tmp_c4.png"),
        night=False,
        bounds=(32, 168, -42, 12, -118, 10),
        out_size=(700, 700),
        yaw_deg=-35.0,
        pitch_deg=42.0,
    )
    sheet = Image.new("RGB", (1400, 1400), (20, 24, 34))
    sheet.paste(c1, (0, 0))
    sheet.paste(c2, (700, 0))
    sheet.paste(c3, (0, 700))
    sheet.paste(c4, (700, 700))
    draw = ImageDraw.Draw(sheet)
    for x_t, y_t, lbl in [
        (16, 14, "Three-Piece Suite: Shanghai Tower + SWFC + Jin Mao"),
        (716, 14, "Oriental Pearl Tower (Night) + Int'l Conv. Center"),
        (16, 714, "Mingzhu Ring Overpass + IFC Twin Towers + Apple Store"),
        (716, 714, "Lujiazui Central Green (Lake + Sail Pavilion + Heritage House)"),
    ]:
        draw.rectangle((x_t - 4, y_t - 2, x_t + len(lbl) * 6 + 10, y_t + 14), fill=(15, 20, 32))
        draw.text((x_t, y_t), lbl, fill=(255, 255, 255))
    sheet.save(os.path.join(preview_dir, "closeups_landmarks.png"))
    for tmp in ("_tmp_c1.png", "_tmp_c2.png", "_tmp_c3.png", "_tmp_c4.png"):
        os.remove(os.path.join(preview_dir, tmp))

    # Generate crisp 64x64 custom world icon.png from the night skyline!
    nw, nh = night_sky.size
    side = min(nw, nh)
    left = (nw - side) // 2
    crop = night_sky.crop((left, 0, left + side, side)).resize((64, 64), Image.Resampling.LANCZOS)
    crop.save(os.path.join(world_dir, "icon.png"))
    print("  [Render] Saved all preview renders + custom 64x64 world icon.png!")
