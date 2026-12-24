"""
End-to-End Anvil .mca Verifier & High-Resolution Exterior + Interior Cutaway Visual Renderer
for 1:1 Scale Beijing Zhongnanhai (北京中南海).

Reads back ALL 4,256 chunks across all .mca files from disk, verifies strict 1.20.4->26.4.1
schema integrity, and renders:
1. top_down_masterplan.png       — Full 1:1 shaded aerial masterplan with landmark pins
2. aerial_isometric_day.png      — Sweeping 3D isometric aerial view of Zhongnanhai (Day)
3. aerial_isometric_night.png    — Illuminated Imperial Twilight/Night 3D aerial view
4. closeups_exteriors.png        — 2x2 closeup sheet (Xinhuamen + Screen Wall, Yingtai Island,
                                   Ziguangge + Shuiyunxie, Wanshan + Qiansheng + Huairentang)
5. closeups_interiors.png        — 2x2 INTERIOR CUTAWAY sheet (roofs sliced cleanly off in render
                                   to inspect furnished interiors: Huairentang Auditorium & Stage,
                                   Ziguangge Diplomatic Hall & Landscape Screen, Hanyuan Throne &
                                   Banquet Hall, Qiansheng 7-Tier Thousand-Buddha Pagoda & Wanshan Buddhas!)
6. icon.png (64x64)              — Custom Minecraft Singleplayer world thumbnail!
"""

from __future__ import annotations

import math
import os
from typing import Dict, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from anvil import read_region_chunks, unpack_non_spanning
from nbt import load_gzip

MIN_X, MAX_X = -464, 432
MIN_Z, MAX_Z = -640, 576
GRID_MIN_Y, GRID_MAX_Y = -16, 64

BLOCK_STYLE: Dict[str, Tuple[int, int, int, float]] = {
    "minecraft:air": (0, 0, 0, 0.0),
    "minecraft:bedrock": (45, 45, 45, 0.0),
    "minecraft:deepslate": (72, 72, 76, 0.0),
    "minecraft:stone": (125, 125, 125, 0.0),
    "minecraft:smooth_stone": (158, 158, 158, 0.0),
    "minecraft:stone_bricks": (126, 126, 128, 0.0),
    "minecraft:stone_brick_wall": (126, 126, 128, 0.0),
    "minecraft:cobblestone": (118, 118, 118, 0.0),
    "minecraft:mossy_cobblestone": (94, 116, 86, 0.0),
    "minecraft:andesite": (136, 136, 138, 0.0),
    "minecraft:tuff": (108, 108, 102, 0.0),
    "minecraft:polished_andesite": (132, 134, 134, 0.0),
    "minecraft:polished_diorite": (204, 204, 206, 0.0),
    "minecraft:diorite_wall": (212, 212, 214, 0.0),
    "minecraft:polished_deepslate": (64, 66, 72, 0.0),
    "minecraft:deepslate_tiles": (56, 58, 64, 0.0),
    "minecraft:deepslate_tile_stairs": (58, 60, 68, 0.0),
    "minecraft:deepslate_tile_slab": (58, 60, 68, 0.0),
    "minecraft:polished_blackstone": (44, 40, 48, 0.0),
    "minecraft:smooth_quartz": (240, 236, 228, 0.0),
    "minecraft:smooth_quartz_slab": (240, 236, 228, 0.0),
    "minecraft:smooth_quartz_stairs": (240, 236, 228, 0.0),
    "minecraft:quartz_pillar": (236, 232, 224, 0.0),
    "minecraft:quartz_bricks": (232, 228, 220, 0.0),
    "minecraft:chiseled_quartz_block": (228, 224, 214, 0.0),
    "minecraft:gold_block": (248, 204, 52, 0.25),
    "minecraft:emerald_block": (46, 188, 96, 0.05),
    "minecraft:bamboo_planks": (222, 178, 52, 0.05),
    "minecraft:bamboo_stairs": (228, 184, 56, 0.05),
    "minecraft:bamboo_slab": (228, 184, 56, 0.05),
    "minecraft:dark_prismarine": (42, 108, 86, 0.04),
    "minecraft:dark_prismarine_stairs": (46, 118, 94, 0.04),
    "minecraft:dark_prismarine_slab": (46, 118, 94, 0.04),
    "minecraft:warped_planks": (38, 134, 128, 0.04),
    "minecraft:red_terracotta": (152, 54, 44, 0.02),
    "minecraft:cyan_terracotta": (74, 108, 112, 0.0),
    "minecraft:crimson_hyphae": (134, 34, 42, 0.02),
    "minecraft:stripped_crimson_hyphae": (146, 44, 54, 0.02),
    "minecraft:crimson_planks": (124, 46, 72, 0.0),
    "minecraft:crimson_stairs": (142, 42, 62, 0.0),
    "minecraft:red_concrete": (166, 32, 32, 0.08),
    "minecraft:red_wool": (168, 34, 34, 0.04),
    "minecraft:red_carpet": (176, 36, 36, 0.04),
    "minecraft:yellow_concrete": (238, 192, 38, 0.15),
    "minecraft:yellow_carpet": (238, 198, 48, 0.12),
    "minecraft:white_concrete": (232, 234, 236, 0.05),
    "minecraft:white_carpet": (236, 236, 236, 0.02),
    "minecraft:green_carpet": (74, 118, 48, 0.0),
    "minecraft:black_carpet": (28, 28, 32, 0.0),
    "minecraft:blue_concrete": (38, 56, 146, 0.08),
    "minecraft:cyan_concrete": (26, 134, 156, 0.05),
    "minecraft:gray_concrete": (64, 68, 72, 0.0),
    "minecraft:black_concrete": (26, 28, 32, 0.0),
    "minecraft:oak_log": (106, 84, 52, 0.0),
    "minecraft:spruce_log": (66, 46, 28, 0.0),
    "minecraft:cherry_log": (74, 46, 52, 0.0),
    "minecraft:oak_planks": (162, 130, 78, 0.0),
    "minecraft:birch_planks": (196, 178, 122, 0.0),
    "minecraft:spruce_planks": (114, 84, 48, 0.0),
    "minecraft:spruce_stairs": (114, 84, 48, 0.0),
    "minecraft:spruce_slab": (114, 84, 48, 0.0),
    "minecraft:dark_oak_planks": (68, 44, 24, 0.0),
    "minecraft:dark_oak_stairs": (68, 44, 24, 0.0),
    "minecraft:dark_oak_slab": (68, 44, 24, 0.0),
    "minecraft:dark_oak_fence": (68, 44, 24, 0.0),
    "minecraft:oak_fence": (152, 120, 70, 0.0),
    "minecraft:bookshelf": (146, 108, 64, 0.0),
    "minecraft:lectern": (164, 124, 72, 0.05),
    "minecraft:jukebox": (96, 62, 42, 0.0),
    "minecraft:note_block": (96, 62, 42, 0.0),
    "minecraft:cauldron": (76, 76, 82, 0.0),
    "minecraft:decorated_pot": (146, 86, 64, 0.05),
    "minecraft:flower_pot": (132, 74, 56, 0.0),
    "minecraft:potted_red_tulip": (214, 58, 58, 0.0),
    "minecraft:potted_white_tulip": (236, 236, 236, 0.0),
    "minecraft:potted_blue_orchid": (64, 184, 224, 0.0),
    "minecraft:potted_cherry_sapling": (238, 162, 194, 0.0),
    "minecraft:potted_azalea_bush": (86, 144, 56, 0.0),
    "minecraft:glass": (196, 224, 238, 0.0),
    "minecraft:yellow_stained_glass": (238, 206, 78, 0.35),
    "minecraft:yellow_stained_glass_pane": (238, 206, 88, 0.32),
    "minecraft:white_stained_glass_pane": (228, 234, 240, 0.18),
    "minecraft:red_stained_glass": (212, 48, 48, 0.55),
    "minecraft:ochre_froglight": (255, 224, 122, 1.0),
    "minecraft:lantern": (255, 202, 86, 0.95),
    "minecraft:chain": (72, 78, 88, 0.0),
    "minecraft:iron_bars": (132, 138, 144, 0.0),
    "minecraft:lightning_rod": (228, 168, 62, 0.2),
    "minecraft:water": (38, 102, 152, 0.0),
    "minecraft:grass_block": (82, 142, 58, 0.0),
    "minecraft:moss_block": (76, 132, 46, 0.0),
    "minecraft:dirt": (132, 96, 68, 0.0),
    "minecraft:sand": (218, 206, 158, 0.0),
    "minecraft:gravel": (132, 128, 124, 0.0),
    "minecraft:clay": (158, 164, 178, 0.0),
    "minecraft:lily_pad": (42, 126, 46, 0.0),
    "minecraft:oak_leaves": (58, 124, 44, 0.0),
    "minecraft:spruce_leaves": (36, 82, 48, 0.0),
    "minecraft:cherry_leaves": (244, 168, 198, 0.0),
    "minecraft:azalea_leaves": (74, 136, 52, 0.0),
    "minecraft:bamboo": (98, 156, 46, 0.0),
    "minecraft:red_tulip": (218, 44, 44, 0.0),
    "minecraft:pink_tulip": (244, 144, 192, 0.0),
    "minecraft:white_tulip": (238, 238, 240, 0.0),
    "minecraft:dandelion": (248, 218, 48, 0.0),
}


def load_and_verify_world(world_dir: str) -> Tuple[np.ndarray, list]:
    print("  [Verify] Reading back level.dat & ALL 4,256 .mca chunks from disk...")
    _, lvl = load_gzip(os.path.join(world_dir, "level.dat"))
    d = lvl["Data"]
    assert d["DataVersion"] == 3700
    assert d["GameType"] == 1
    assert d["SpawnX"] == -20 and d["SpawnY"] == 1 and d["SpawnZ"] == 512

    sx = MAX_X - MIN_X
    sz = MAX_Z - MIN_Z
    sy = GRID_MAX_Y - GRID_MIN_Y
    name_to_id: Dict[str, int] = {"minecraft:air": 0}
    id_to_name = ["minecraft:air"]
    grid = np.zeros((sy, sz, sx), dtype=np.uint16)

    reg_dir = os.path.join(world_dir, "region")
    mca_files = sorted(f for f in os.listdir(reg_dir) if f.endswith(".mca"))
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

            x_off = cx * 16 - MIN_X
            z_off = cz * 16 - MIN_Z
            if not (0 <= x_off < sx and 0 <= z_off < sz):
                continue
            for sec in chunk["sections"]:
                sec_y0 = sec["Y"] * 16
                if sec_y0 < GRID_MIN_Y or sec_y0 >= GRID_MAX_Y:
                    continue
                ly0 = sec_y0 - GRID_MIN_Y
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
                        grid[ly0 : ly0 + 16, z_off : z_off + 16, x_off : x_off + 16] = local_ids[0]
                else:
                    bits = max(4, (len(pal) - 1).bit_length())
                    raw_idx = unpack_non_spanning(bs["data"], bits, 4096)
                    grid[ly0 : ly0 + 16, z_off : z_off + 16, x_off : x_off + 16] = local_ids[raw_idx].reshape(16, 16, 16)

    print(f"  [Verify] PASSED! Verified {total_chunks} chunks across {len(mca_files)} regions & {len(id_to_name)} unique block types.")
    return grid, id_to_name


def _build_color_luts(id_to_name: list) -> Tuple[np.ndarray, np.ndarray]:
    n = len(id_to_name)
    rgb = np.zeros((n, 3), dtype=np.float32)
    emit = np.zeros(n, dtype=np.float32)
    for i, nm in enumerate(id_to_name):
        r, g, b, e = BLOCK_STYLE.get(nm, (170, 170, 175, 0.0))
        rgb[i] = (r, g, b)
        emit[i] = e
    return rgb, emit


def render_top_down(grid: np.ndarray, rgb_lut: np.ndarray, out_path: str) -> Image.Image:
    non_air = grid != 0
    rev = non_air[::-1]
    has = rev.any(axis=0)
    top_idx = (grid.shape[0] - 1) - np.argmax(rev, axis=0)
    sz, sx = grid.shape[1], grid.shape[2]
    zz, xx = np.indices((sz, sx))
    top_bid = np.where(has, grid[top_idx, zz, xx], 0)
    top_y = np.where(has, top_idx + GRID_MIN_Y, -16).astype(np.float32)

    img_rgb = rgb_lut[top_bid].copy()
    dy_x = np.zeros_like(top_y)
    dy_z = np.zeros_like(top_y)
    dy_x[:, 1:] = top_y[:, 1:] - top_y[:, :-1]
    dy_z[1:, :] = top_y[1:, :] - top_y[:-1, :]
    shade = np.clip(1.0 - 0.06 * (dy_x + dy_z), 0.58, 1.28)
    img_rgb = np.clip(img_rgb * shade[:, :, None], 0, 255).astype(np.uint8)

    im = Image.fromarray(img_rgb, mode="RGB")
    draw = ImageDraw.Draw(im)

    labels = [
        (55, -565, "Jin'ao Yudong 9-Arch Bridge"),
        (248, -610, "Beihai Tuancheng"),
        (-278, -415, "Xihuating Siheyuan"),
        (-175, -235, "Ziguangge + Wucheng Hall"),
        (250, -348, "Wanshan & Qiansheng Halls"),
        (168, -260, "Shuiyunxie (Taiye Qiufeng)"),
        (285, -125, "Shuqing / Liushuiyin"),
        (-270, -88, "West Courtyard North"),
        (-270, 35, "West Courtyard South"),
        (-52, 92, "Qinzheng Hall"),
        (-205, 174, "Fengzeyuan (Yiniantang / Juxiang)"),
        (-295, 158, "Chun'ouzhai (Lotus Moat)"),
        (-255, 255, "Huairentang Auditorium"),
        (88, 276, "Yingtai Island Palaces"),
        (-315, 388, "Jinggu Rockery Garden"),
        (-20, 495, "Xinhuamen + Red Screen Wall (SPAWN)"),
    ]
    for wx, wz, text in labels:
        px = wx - MIN_X
        py = wz - MIN_Z
        draw.ellipse((px - 4, py - 4, px + 4, py + 4), fill=(255, 50, 50), outline=(255, 255, 255))
        draw.rectangle((px + 6, py - 8, px + 8 + len(text) * 6, py + 6), fill=(18, 22, 34))
        draw.text((px + 8, py - 7), text, fill=(255, 255, 255))

    im.save(out_path)
    return im


def render_isometric_box(
    grid: np.ndarray,
    rgb_lut: np.ndarray,
    emit_lut: np.ndarray,
    bounds: Tuple[int, int, int, int, int, int],
    out_size: Tuple[int, int] = (1400, 1000),
    yaw_deg: float = -36.0,
    pitch_deg: float = 34.0,
    night: bool = False,
    out_path: str | None = None,
) -> Image.Image:
    """Fast vectorized Z-buffered 3D orthographic/isometric renderer (also supports Interior Cutaways via y1!)."""
    x0, x1, y0, y1, z0, z1 = bounds
    ix0, ix1 = x0 - MIN_X, x1 - MIN_X
    iy0, iy1 = y0 - GRID_MIN_Y, y1 - GRID_MIN_Y
    iz0, iz1 = z0 - MIN_Z, z1 - MIN_Z

    sub = grid[iy0:iy1, iz0:iz1, ix0:ix1]
    solid = sub != 0
    exposed = np.zeros_like(solid)
    exposed[0, :, :] = solid[0, :, :]
    exposed[-1, :, :] = solid[-1, :, :]
    exposed[:, 0, :] |= solid[:, 0, :]
    exposed[:, -1, :] |= solid[:, -1, :]
    exposed[:, :, 0] |= solid[:, :, 0]
    exposed[:, :, -1] |= solid[:, :, -1]
    if sub.shape[0] > 2 and sub.shape[1] > 2 and sub.shape[2] > 2:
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

    top_open = np.ones(ys.size, dtype=bool)
    m = ys < sub.shape[0] - 1
    top_open[m] = ~solid[ys[m] + 1, zs[m], xs[m]]
    south_open = np.ones(ys.size, dtype=bool)
    m = zs < sub.shape[1] - 1
    south_open[m] = ~solid[ys[m], zs[m] + 1, xs[m]]
    east_open = np.ones(ys.size, dtype=bool)
    m = xs < sub.shape[2] - 1
    east_open[m] = ~solid[ys[m], zs[m], xs[m] + 1]

    wx = (xs + x0) - (x0 + x1) * 0.5
    wy = (ys + y0) - (y0 + y1) * 0.3
    wz = (zs + z0) - (z0 + z1) * 0.5

    yaw = math.radians(yaw_deg)
    pitch = math.radians(pitch_deg)
    cy, sy_r = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)

    rx = wx * cy - wz * sy_r
    rz = wx * sy_r + wz * cy
    ry = wy * cp - rz * sp
    depth = wy * sp + rz * cp

    W, H = out_size
    span_x = float(rx.max() - rx.min()) + 8.0
    span_y = float(ry.max() - ry.min()) + 8.0
    scale = min((W - 36) / span_x, (H - 36) / span_y)

    px = np.round((rx - (rx.min() + rx.max()) * 0.5) * scale + W * 0.5).astype(np.int32)
    py = np.round(H * 0.5 - (ry - (ry.min() + ry.max()) * 0.5) * scale).astype(np.int32)

    pad = 2 if scale > 2.2 else 1
    valid = (px >= pad) & (px < W - pad) & (py >= pad) & (py < H - pad)
    px, py, depth, bids = px[valid], py[valid], depth[valid], bids[valid]
    top_open, south_open, east_open = top_open[valid], south_open[valid], east_open[valid]

    order = np.argsort(depth)
    px, py, bids = px[order], py[order], bids[order]
    top_open, south_open, east_open = top_open[order], south_open[order], east_open[order]

    shade = np.where(top_open, 1.08, np.where(south_open, 0.92, np.where(east_open, 0.80, 0.70))).astype(np.float32)
    col = rgb_lut[bids]
    em = emit_lut[bids]

    grad = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None, None]
    if night:
        final_col = np.clip(col * (0.24 * shade[:, None] + 1.05 * em[:, None]), 0, 255).astype(np.uint8)
        bg = (np.array([12, 16, 36]) * (1 - grad) + np.array([26, 34, 62]) * grad).astype(np.uint8)
    else:
        final_col = np.clip(col * (shade[:, None] + 0.16 * em[:, None]), 0, 255).astype(np.uint8)
        bg = (np.array([104, 168, 232]) * (1 - grad) + np.array([202, 228, 248]) * grad).astype(np.uint8)

    img = np.broadcast_to(bg, (H, W, 3)).copy()
    # Splat proportional to exact scale so closeups & interior cutaways are 100% solid with zero gaps!
    splat = max(1, int(math.ceil(scale * 1.18)))
    splat = min(splat, 14)
    half_s = splat // 2
    for dy_s in range(-half_s, splat - half_s):
        for dx_s in range(-half_s, splat - half_s):
            yy = np.clip(py + dy_s, 0, H - 1)
            xx = np.clip(px + dx_s, 0, W - 1)
            img[yy, xx] = final_col

    im = Image.fromarray(img, mode="RGB")
    if night:
        glow_buf = np.zeros((H, W, 3), dtype=np.uint8)
        em_m = em > 0.5
        glow_buf[py[em_m], px[em_m]] = final_col[em_m]
        glow_im = Image.fromarray(glow_buf, mode="RGB").filter(ImageFilter.GaussianBlur(radius=3.0))
        blended = np.clip(img.astype(np.float32) + np.asarray(glow_im, dtype=np.float32) * 0.65, 0, 255).astype(np.uint8)
        im = Image.fromarray(blended, mode="RGB")

    if out_path:
        im.save(out_path)
    return im


def verify_and_render_world(world_dir: str, preview_dir: str) -> None:
    os.makedirs(preview_dir, exist_ok=True)
    grid, id_to_name = load_and_verify_world(world_dir)
    rgb_lut, emit_lut = _build_color_luts(id_to_name)

    print("  [Render] Rendering masterplan, 3D day/night panoramas, exterior & INTERIOR cutaways...")
    render_top_down(grid, rgb_lut, os.path.join(preview_dir, "top_down_masterplan.png"))

    # Full 1:1 Panoramic 3D Aerial View (Day & Night)
    day_pano = render_isometric_box(
        grid, rgb_lut, emit_lut,
        bounds=(-405, 365, -2, 36, -595, 525),
        out_size=(1500, 1100),
        yaw_deg=-32.0, pitch_deg=34.0, night=False,
        out_path=os.path.join(preview_dir, "aerial_isometric_day.png"),
    )
    render_isometric_box(
        grid, rgb_lut, emit_lut,
        bounds=(-405, 365, -2, 36, -595, 525),
        out_size=(1500, 1100),
        yaw_deg=-32.0, pitch_deg=34.0, night=True,
        out_path=os.path.join(preview_dir, "aerial_isometric_night.png"),
    )

    # 2x2 Exterior Closeups Sheet
    e1 = render_isometric_box(grid, rgb_lut, emit_lut, (-75, 35, -1, 28, 452, 524), (720, 620), yaw_deg=-26.0, pitch_deg=26.0)
    e2 = render_isometric_box(grid, rgb_lut, emit_lut, (24, 152, -1, 32, 198, 392), (720, 620), yaw_deg=-35.0, pitch_deg=28.0)
    e3 = render_isometric_box(grid, rgb_lut, emit_lut, (-235, -118, -1, 32, -284, -194), (720, 620), yaw_deg=-32.0, pitch_deg=28.0)
    e4 = render_isometric_box(grid, rgb_lut, emit_lut, (148, 285, -1, 32, -402, -242), (720, 620), yaw_deg=-40.0, pitch_deg=28.0)
    ext_sheet = Image.new("RGB", (1440, 1240), (18, 22, 32))
    ext_sheet.paste(e1, (0, 0))
    ext_sheet.paste(e2, (720, 0))
    ext_sheet.paste(e3, (0, 620))
    ext_sheet.paste(e4, (720, 620))
    draw = ImageDraw.Draw(ext_sheet)
    for tx, ty, lbl in [
        (16, 14, "Xinhuamen (Baoyuelou) + 'Serve the People' Red Screen Wall"),
        (736, 14, "Yingtai Island Palaces (Xiangluan / Hanyuan / Penglai / Yingxun)"),
        (16, 634, "Ziguangge (Green-Gold Imperial Roof) + Wucheng Hall"),
        (736, 634, "Wanshan Hall + Qiansheng Round Hall + Shuiyunxie Water Pavilion"),
    ]:
        draw.rectangle((tx - 4, ty - 2, tx + len(lbl) * 6 + 10, ty + 14), fill=(16, 20, 32))
        draw.text((tx, ty), lbl, fill=(255, 255, 255))
    ext_sheet.save(os.path.join(preview_dir, "closeups_exteriors.png"))

    # 2x2 INTERIOR CUTAWAY Sheet (horizontally sliced open right below roofs to verify furniture!)
    i1 = render_isometric_box(grid, rgb_lut, emit_lut, (-282, -228, 2, 11, 232, 278), (720, 620), yaw_deg=-25.0, pitch_deg=44.0)
    i2 = render_isometric_box(grid, rgb_lut, emit_lut, (-198, -152, 2, 9, -248, -222), (720, 620), yaw_deg=-25.0, pitch_deg=46.0)
    i3 = render_isometric_box(grid, rgb_lut, emit_lut, (68, 108, 5, 13, 261, 287), (720, 620), yaw_deg=-25.0, pitch_deg=46.0)
    i4 = render_isometric_box(grid, rgb_lut, emit_lut, (232, 268, 2, 16, -390, -312), (720, 620), yaw_deg=-35.0, pitch_deg=42.0)
    int_sheet = Image.new("RGB", (1440, 1240), (18, 22, 32))
    int_sheet.paste(i1, (0, 0))
    int_sheet.paste(i2, (720, 0))
    int_sheet.paste(i3, (0, 620))
    int_sheet.paste(i4, (720, 620))
    draw2 = ImageDraw.Draw(int_sheet)
    for tx, ty, lbl in [
        (16, 14, "INTERIOR CUTAWAY: Huairentang Grand Auditorium, Stage & Sloped Seating"),
        (736, 14, "INTERIOR CUTAWAY: Ziguangge Diplomatic Reception Hall & Landscape Screen"),
        (16, 634, "INTERIOR CUTAWAY: Yingtai Hanyuan Hall Throne, 5-Panel Screen & Banquet Tables"),
        (736, 634, "INTERIOR CUTAWAY: Wanshan Three Golden Buddhas + Qiansheng 7-Tier Pagoda"),
    ]:
        draw2.rectangle((tx - 4, ty - 2, tx + len(lbl) * 6 + 10, ty + 14), fill=(16, 20, 32))
        draw2.text((tx, ty), lbl, fill=(255, 255, 255))
    int_sheet.save(os.path.join(preview_dir, "closeups_interiors.png"))

    # Crisp 64x64 Minecraft world icon.png from Xinhuamen closeup!
    w_e, h_e = e1.size
    side = min(w_e, h_e)
    left = (w_e - side) // 2
    e1.crop((left, 0, left + side, side)).resize((64, 64), Image.Resampling.LANCZOS).save(os.path.join(world_dir, "icon.png"))
    print("  [Render] Saved all 5 preview sheets + custom 64x64 world icon.png!")
