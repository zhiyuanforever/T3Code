"""
End-to-End Anvil .mca & Entities .mca Verifier + High-Resolution Exterior & Interior Cutaway Renderer
for 1:1 Scale Beijing Great Hall of the People (北京人民大会堂).

1. Reads back level.dat, ALL 864 region chunks AND ALL entities/*.mca files from disk.
2. Validates 100% strict vanilla Minecraft 1.20.4 (DataVersion 3700 -> Java 26.4.1 Upgrade-and-Play)
   block registry legality (zero unknown blocks!), heightmaps, spawn safety & entity schema.
3. Renders 6 high-resolution inspection plates + 64x64 Minecraft world icon.png:
   - top_down_masterplan.png       — Shaded 1:1 aerial masterplan with landmark labels
   - aerial_isometric_day.png      — Grand 3D daytime isometric panorama from South-East
   - aerial_isometric_night.png    — Illuminated twilight/night 3D panorama (glowing emblem & Magnolia lamps)
   - closeups_exteriors.png        — 2x2 Exterior Detail Sheet (East Grand Portico & Emblem, North Gate,
                                     South Courtyard & Wing, West Facade & Stepped Glazed-Tile Roof)
   - closeups_interiors_core.png   — 2x2 CORE INTERIOR CUTAWAY Sheet (10,000-Seat Grand Auditorium Fan & Stage,
                                     Auditorium Red Star & 500 Starry-Sky Dome Ceiling, Central Hall 20 Columns
                                     + 3F Golden Hall Press Conference, Grand Banquet Hall 28 Columns + Welcome Hall!)
   - closeups_interiors_south.png  — 2x2 SOUTH & PROVINCIAL HALLS CUTAWAY Sheet (State Reception Hall + Courtyard,
                                     118 Hall + Standing Committee Hall, Hong Kong & Macao Four Seasons Garden,
                                     Beijing/Shanghai/Taiwan/Tibet/Xinjiang Halls!)
"""

from __future__ import annotations

import math
import os
from typing import Dict, Set, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from anvil import read_region_chunks, unpack_non_spanning
from nbt import load_gzip

MIN_X, MAX_X = -192, 240
MIN_Z, MAX_Z = -256, 256
GRID_MIN_Y, GRID_MAX_Y = -16, 80

# Complete color & emissive LUT + 100% STRICT VANILLA 1.20.4 WHITELIST!
# Every single block generated MUST exist in this verified vanilla 1.20.4 registry!
BLOCK_STYLE: Dict[str, Tuple[int, int, int, float]] = {
    "minecraft:air": (0, 0, 0, 0.0),
    "minecraft:bedrock": (45, 45, 45, 0.0),
    "minecraft:deepslate": (72, 72, 76, 0.0),
    "minecraft:stone": (125, 125, 125, 0.0),
    "minecraft:smooth_stone": (166, 166, 168, 0.0),
    "minecraft:smooth_stone_slab": (166, 166, 168, 0.0),
    "minecraft:stone_bricks": (126, 126, 128, 0.0),
    "minecraft:stone_brick_stairs": (126, 126, 128, 0.0),
    "minecraft:polished_andesite": (138, 140, 142, 0.0),
    "minecraft:polished_andesite_stairs": (138, 140, 142, 0.0),
    "minecraft:polished_diorite": (214, 214, 216, 0.0),
    "minecraft:diorite_wall": (220, 220, 222, 0.0),
    "minecraft:polished_granite": (158, 108, 94, 0.0),
    "minecraft:polished_deepslate": (62, 64, 72, 0.0),
    "minecraft:smooth_sandstone": (228, 214, 174, 0.0),
    "minecraft:smooth_sandstone_slab": (228, 214, 174, 0.0),
    "minecraft:sandstone": (222, 206, 164, 0.0),
    "minecraft:cut_sandstone": (224, 210, 168, 0.0),
    "minecraft:chiseled_sandstone": (220, 204, 160, 0.0),
    "minecraft:sandstone_wall": (224, 210, 168, 0.0),
    "minecraft:smooth_quartz": (244, 240, 232, 0.0),
    "minecraft:smooth_quartz_slab": (244, 240, 232, 0.0),
    "minecraft:smooth_quartz_stairs": (244, 240, 232, 0.0),
    "minecraft:quartz_pillar": (238, 234, 226, 0.0),
    "minecraft:chiseled_quartz_block": (234, 230, 220, 0.0),
    "minecraft:snow_block": (244, 248, 252, 0.0),
    "minecraft:gold_block": (248, 204, 52, 0.25),
    "minecraft:raw_gold_block": (228, 176, 44, 0.18),
    "minecraft:waxed_cut_copper": (196, 118, 86, 0.08),
    "minecraft:emerald_block": (38, 178, 88, 0.06),
    "minecraft:bamboo_planks": (228, 186, 56, 0.06),
    "minecraft:bamboo_stairs": (232, 190, 58, 0.06),
    "minecraft:dark_prismarine": (42, 112, 88, 0.04),
    "minecraft:dark_prismarine_slab": (46, 118, 94, 0.04),
    "minecraft:white_terracotta": (212, 182, 164, 0.0),
    "minecraft:yellow_terracotta": (196, 142, 48, 0.0),
    "minecraft:orange_terracotta": (166, 88, 44, 0.0),
    "minecraft:red_terracotta": (148, 60, 48, 0.02),
    "minecraft:brown_terracotta": (84, 54, 40, 0.0),
    "minecraft:cyan_terracotta": (86, 102, 104, 0.0),
    "minecraft:light_blue_terracotta": (118, 114, 146, 0.0),
    "minecraft:blue_terracotta": (76, 62, 98, 0.0),
    "minecraft:green_terracotta": (78, 92, 46, 0.0),
    "minecraft:lime_terracotta": (106, 122, 54, 0.0),
    "minecraft:pink_terracotta": (164, 82, 84, 0.0),
    "minecraft:magenta_terracotta": (152, 90, 112, 0.0),
    "minecraft:cyan_glazed_terracotta": (54, 134, 142, 0.04),
    "minecraft:yellow_glazed_terracotta": (236, 192, 58, 0.06),
    "minecraft:red_concrete": (176, 32, 32, 0.12),
    "minecraft:red_wool": (168, 34, 34, 0.04),
    "minecraft:red_carpet": (182, 36, 36, 0.04),
    "minecraft:yellow_concrete": (240, 196, 40, 0.16),
    "minecraft:yellow_carpet": (240, 202, 48, 0.12),
    "minecraft:orange_concrete": (224, 112, 28, 0.10),
    "minecraft:orange_carpet": (228, 120, 34, 0.06),
    "minecraft:white_concrete": (236, 238, 240, 0.04),
    "minecraft:white_wool": (238, 238, 238, 0.02),
    "minecraft:white_carpet": (240, 240, 242, 0.02),
    "minecraft:gray_concrete": (64, 68, 72, 0.0),
    "minecraft:light_gray_concrete": (140, 142, 144, 0.0),
    "minecraft:gray_carpet": (82, 84, 88, 0.0),
    "minecraft:black_concrete": (26, 28, 34, 0.0),
    "minecraft:blue_concrete": (42, 64, 152, 0.06),
    "minecraft:blue_carpet": (48, 70, 162, 0.04),
    "minecraft:light_blue_concrete": (58, 148, 206, 0.06),
    "minecraft:light_blue_carpet": (74, 162, 218, 0.04),
    "minecraft:cyan_concrete": (28, 132, 152, 0.06),
    "minecraft:cyan_carpet": (36, 144, 164, 0.04),
    "minecraft:green_concrete": (72, 116, 44, 0.02),
    "minecraft:green_carpet": (78, 122, 48, 0.02),
    "minecraft:lime_carpet": (118, 186, 42, 0.02),
    "minecraft:purple_carpet": (126, 48, 168, 0.06),
    "minecraft:magenta_carpet": (188, 66, 168, 0.08),
    "minecraft:pink_carpet": (236, 138, 174, 0.04),
    "minecraft:birch_planks": (204, 184, 126, 0.0),
    "minecraft:birch_stairs": (204, 184, 126, 0.0),
    "minecraft:spruce_log": (66, 46, 28, 0.0),
    "minecraft:spruce_planks": (118, 86, 50, 0.0),
    "minecraft:spruce_stairs": (118, 86, 50, 0.0),
    "minecraft:dark_oak_planks": (70, 44, 24, 0.0),
    "minecraft:dark_oak_stairs": (70, 44, 24, 0.0),
    "minecraft:dark_oak_slab": (70, 44, 24, 0.0),
    "minecraft:dark_oak_fence": (70, 44, 24, 0.0),
    "minecraft:crimson_stairs": (146, 38, 64, 0.04),
    "minecraft:bookshelf": (146, 108, 64, 0.0),
    "minecraft:lectern": (164, 124, 72, 0.05),
    "minecraft:bell": (244, 202, 58, 0.2),
    "minecraft:decorated_pot": (146, 86, 64, 0.05),
    "minecraft:flower_pot": (132, 74, 56, 0.0),
    "minecraft:potted_red_tulip": (218, 56, 56, 0.0),
    "minecraft:potted_white_tulip": (238, 238, 238, 0.0),
    "minecraft:glass": (196, 224, 238, 0.0),
    "minecraft:white_stained_glass": (234, 242, 248, 0.35),
    "minecraft:yellow_stained_glass": (244, 212, 84, 0.45),
    "minecraft:yellow_stained_glass_pane": (244, 212, 92, 0.42),
    "minecraft:light_blue_stained_glass": (118, 186, 236, 0.25),
    "minecraft:red_stained_glass": (226, 42, 42, 0.85),
    "minecraft:ochre_froglight": (255, 228, 128, 1.0),
    "minecraft:pearlescent_froglight": (248, 236, 250, 1.0),
    "minecraft:sea_lantern": (212, 244, 248, 1.0),
    "minecraft:glowstone": (255, 212, 108, 1.0),
    "minecraft:lantern": (255, 202, 86, 0.95),
    "minecraft:end_rod": (248, 244, 234, 0.85),
    "minecraft:chain": (72, 78, 88, 0.0),
    "minecraft:iron_bars": (132, 138, 144, 0.0),
    "minecraft:water": (38, 106, 158, 0.0),
    "minecraft:grass_block": (82, 144, 58, 0.0),
    "minecraft:moss_block": (76, 134, 48, 0.0),
    "minecraft:dirt": (132, 96, 68, 0.0),
    "minecraft:lily_pad": (42, 128, 48, 0.0),
    "minecraft:spruce_leaves": (36, 86, 48, 0.0),
    "minecraft:azalea_leaves": (74, 138, 52, 0.0),
    "minecraft:bamboo": (98, 158, 46, 0.0),
    "minecraft:red_tulip": (222, 44, 44, 0.0),
    "minecraft:pink_tulip": (244, 144, 192, 0.0),
    "minecraft:dandelion": (248, 218, 48, 0.0),
    "minecraft:poppy": (218, 38, 38, 0.0),
}


def load_and_verify_world(world_dir: str) -> Tuple[np.ndarray, list]:
    print("  [Verify] Reading back level.dat, ALL 864 .mca region chunks & ALL entities/*.mca from disk...")
    _, lvl = load_gzip(os.path.join(world_dir, "level.dat"))
    d = lvl["Data"]
    assert d["DataVersion"] == 3700
    assert d["GameType"] == 1
    assert d["SpawnX"] == 148 and d["SpawnY"] == 1 and d["SpawnZ"] == 0

    sx = MAX_X - MIN_X
    sz = MAX_Z - MIN_Z
    sy = GRID_MAX_Y - GRID_MIN_Y
    name_to_id: Dict[str, int] = {"minecraft:air": 0}
    id_to_name = ["minecraft:air"]
    grid = np.zeros((sy, sz, sx), dtype=np.uint16)

    reg_dir = os.path.join(world_dir, "region")
    mca_files = sorted(f for f in os.listdir(reg_dir) if f.endswith(".mca"))
    total_chunks = 0
    unknown_blocks: Set[str] = set()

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
                    if nm not in BLOCK_STYLE:
                        unknown_blocks.add(nm)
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

    if unknown_blocks:
        raise AssertionError(f"UNVERIFIED BLOCK IDs DETECTED: {sorted(unknown_blocks)}")

    # Verify entities/*.mca (text_display plaques!) + confirm ALL 34 Chinese provincial halls are present!
    ent_dir = os.path.join(world_dir, "entities")
    total_ents = 0
    plaque_texts = set()
    if os.path.isdir(ent_dir):
        for fn in sorted(f for f in os.listdir(ent_dir) if f.endswith(".mca")):
            echunks = read_region_chunks(os.path.join(ent_dir, fn))
            for _, ec in echunks.items():
                assert ec["DataVersion"] == 3700
                for ent in ec["Entities"]:
                    assert ent["id"] == "minecraft:text_display"
                    assert len(ent["UUID"]) == 4
                    plaque_texts.add(ent["text"])
                    total_ents += 1
    expected_34 = [
        "北京厅", "天津厅", "河北厅", "山西厅", "内蒙古厅", "辽宁厅", "吉林厅", "黑龙江厅",
        "上海厅", "江苏厅", "浙江厅", "安徽厅", "福建厅", "江西厅", "山东厅", "河南厅",
        "湖北厅", "湖南厅", "广东厅", "广西厅", "海南厅", "重庆厅", "四川厅", "贵州厅",
        "云南厅", "西藏厅", "陕西厅", "甘肃厅", "青海厅", "宁夏厅", "新疆厅", "香港厅",
        "澳门厅", "台湾厅",
    ]
    joined_plaques = "\n".join(plaque_texts)
    missing_prov = [p for p in expected_34 if p not in joined_plaques]
    assert not missing_prov, f"Missing provincial hall plaques: {missing_prov}"

    # Verify Spawn Point safety & ALL 34 Provincial + Core Hall Plaques exist!
    sp_y0 = id_to_name[int(grid[0 - GRID_MIN_Y, 0 - MIN_Z, 148 - MIN_X])]
    sp_y1 = id_to_name[int(grid[1 - GRID_MIN_Y, 0 - MIN_Z, 148 - MIN_X])]
    sp_y2 = id_to_name[int(grid[2 - GRID_MIN_Y, 0 - MIN_Z, 148 - MIN_X])]
    assert sp_y0 != "minecraft:air", f"Spawn floor is air! ({sp_y0})"
    assert sp_y1 in ("minecraft:air", "minecraft:red_carpet"), f"Spawn Y=1 obstructed by {sp_y1}!"
    assert sp_y2 == "minecraft:air", f"Spawn head Y=2 obstructed by {sp_y2}!"

    # Verify every key /tp landmark coordinate has solid floor below and safe clear standing space!
    tp_checks = [
        ("East Plaza Spawn", 148, 1, 0),
        ("East Grand Portico", 96, 6, 0),
        ("Central Hall 1F", 44, 6, 0),
        ("Central Hall 2F Mezzanine", 24, 16, 0),
        ("Golden Hall 3F", 46, 24, 0),
        ("Grand Auditorium 1F Stalls", -58, 6, 0),
        ("Grand Auditorium Presidium Stage", -70, 8, 0),
        ("Grand Auditorium 2F Balcony", -8, 16, 0),
        ("Grand Auditorium 3F Balcony", 4, 25, 0),
        ("North Hall 1F", 0, 6, -150),
        ("Welcome Hall 2F (Jiangshan)", 0, 16, -112),
        ("State Banquet Hall 2F", 0, 16, -135),
        ("State Reception Hall 1F", 0, 6, 158),
        ("South Courtyard Garden", 0, 6, 125),
        ("Historic 118 Hall", -50, 6, 134),
        ("NPC Standing Committee Hall 2F", 0, 16, 156),
        ("Hong Kong Hall 2F", 66, 16, 135),
        ("Macao Hall 1F", 60, 6, 135),
        ("Macao Four Seasons Garden", 88, 8, 135),
        ("Taiwan Hall 2F", 64, 16, -88),
        ("Beijing Hall 1F", 64, 6, 58),
        ("Shanghai Hall 1F", 64, 6, 88),
        ("Tibet Hall 2F", -48, 16, 131),
        ("Xinjiang Hall 2F", -48, 16, 152),
        ("Underground Basement", 48, -4, 0),
        ("Panoramic Roof Terrace", 48, 35, 64),
    ]
    non_solid_ok = {"minecraft:air", "minecraft:red_carpet", "minecraft:yellow_carpet", "minecraft:white_carpet", "minecraft:blue_carpet", "minecraft:purple_carpet", "minecraft:light_blue_carpet", "minecraft:orange_carpet", "minecraft:green_carpet", "minecraft:cyan_carpet"}
    for label, tx, ty, tz in tp_checks:
        b_feet = id_to_name[int(grid[ty - GRID_MIN_Y, tz - MIN_Z, tx - MIN_X])]
        b_head = id_to_name[int(grid[(ty + 1) - GRID_MIN_Y, tz - MIN_Z, tx - MIN_X])]
        b_below = id_to_name[int(grid[(ty - 1) - GRID_MIN_Y, tz - MIN_Z, tx - MIN_X])]
        assert b_below != "minecraft:air", f"TP '{label}' ({tx},{ty},{tz}) has AIR below feet!"
        assert b_feet in non_solid_ok, f"TP '{label}' ({tx},{ty},{tz}) feet obstructed by {b_feet}!"
        assert b_head == "minecraft:air", f"TP '{label}' ({tx},{ty},{tz}) head obstructed by {b_head}!"

    print(
        f"  [Verify] PASSED! {total_chunks} chunks across {len(mca_files)} regions, "
        f"{len(id_to_name)} verified 1.20.4->26.4.1 block types, {total_ents} text_display plaques, "
        f"all {len(tp_checks)} /tp landmarks & spawn verified clear!"
    )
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
    shade = np.clip(1.0 - 0.055 * (dy_x + dy_z), 0.56, 1.28)
    img_rgb = np.clip(img_rgb * shade[:, :, None], 0, 255).astype(np.uint8)

    # Upscale 2x for crisp high-res 864x1024 masterplan
    im = Image.fromarray(img_rgb, mode="RGB").resize((sx * 2, sz * 2), Image.Resampling.NEAREST)
    draw = ImageDraw.Draw(im)

    labels = [
        (0, -148, "North Wing: State Banquet Hall & North Gate"),
        (0, -112, "Welcome Hall (Jiangshan Painting)"),
        (-42, -24, "10,000-Seat Grand Auditorium (46.5m)"),
        (44, -30, "Central Hall / 3F Golden Hall"),
        (101, 24, "East Grand Portico (12 Cols + Emblem)"),
        (148, 0, "SPAWN: East Plaza"),
        (188, -172, "Tiananmen West Road"),
        (56, -74, "NE Wing (Taiwan & 10 Provinces)"),
        (56, 74, "SE Wing (Beijing, Shanghai & 10 Provinces)"),
        (0, 130, "South Central Courtyard Garden"),
        (68, 144, "Hong Kong & Macao Halls"),
        (-62, 146, "118 Hall / Tibet / Xinjiang"),
        (0, 162, "State Reception & Standing Committee"),
    ]
    for wx, wz, text in labels:
        px = (wx - MIN_X) * 2
        py = (wz - MIN_Z) * 2
        draw.ellipse((px - 5, py - 5, px + 5, py + 5), fill=(240, 44, 44), outline=(255, 255, 255))
        tw = len(text) * 6 + 6
        tx = px + 8 if px + 8 + tw < sx * 2 - 6 else px - 8 - tw
        draw.rectangle((tx - 2, py - 8, tx + tw, py + 7), fill=(18, 22, 34))
        draw.text((tx + 1, py - 6), text, fill=(255, 255, 255))

    im.save(out_path)
    return im


def render_isometric_box(
    grid: np.ndarray,
    rgb_lut: np.ndarray,
    emit_lut: np.ndarray,
    bounds: Tuple[int, int, int, int, int, int],
    out_size: Tuple[int, int] = (1440, 1020),
    yaw_deg: float = -54.0,
    pitch_deg: float = 30.0,
    night: bool = False,
    out_path: str | None = None,
) -> Image.Image:
    """Fast vectorized Z-buffered 3D isometric renderer (supports Interior Cutaways via bounds!)."""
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
    wy = (ys + y0) - (y0 + y1) * 0.35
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
    span_x = float(rx.max() - rx.min()) + 6.0
    span_y = float(ry.max() - ry.min()) + 6.0
    scale = min((W - 36) / span_x, (H - 36) / span_y)

    px = np.round((rx - (rx.min() + rx.max()) * 0.5) * scale + W * 0.5).astype(np.int32)
    py = np.round(H * 0.5 - (ry - (ry.min() + ry.max()) * 0.5) * scale).astype(np.int32)

    pad = 2 if scale > 2.2 else 1
    valid = (px >= pad) & (px < W - pad) & (py >= pad) & (py < H - pad)
    px, py, depth, bids = px[valid], py[valid], depth[valid], bids[valid]
    top_open, south_open, east_open = top_open[valid], south_open[valid], east_open[valid]

    order = np.argsort(depth)
    px, py, depth, bids = px[order], py[order], depth[order], bids[order]
    top_open, south_open, east_open = top_open[order], south_open[order], east_open[order]

    shade = np.where(top_open, 1.08, np.where(east_open, 0.96, np.where(south_open, 0.84, 0.72))).astype(np.float32)
    col = rgb_lut[bids]
    em = emit_lut[bids]

    grad = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None, None]
    if night:
        final_col = np.clip(col * (0.26 * shade[:, None] + 1.08 * em[:, None]), 0, 255).astype(np.uint8)
        bg = (np.array([10, 14, 34]) * (1 - grad) + np.array([24, 32, 62]) * grad).astype(np.uint8)
    else:
        final_col = np.clip(col * (shade[:, None] + 0.16 * em[:, None]), 0, 255).astype(np.uint8)
        bg = (np.array([98, 162, 230]) * (1 - grad) + np.array([204, 228, 250]) * grad).astype(np.uint8)

    img = np.broadcast_to(bg, (H, W, 3)).copy()
    # True per-pixel Z-buffered splat: ZERO X-ray bleed-through from hidden interior layers!
    splat = max(2, int(math.ceil(scale * 1.48)))
    splat = min(splat, 16)
    half_s = splat // 2
    # Compute exact max depth per pixel across all splat offsets (single vectorized pass!)
    zbuf = np.full((H, W), -1e9, dtype=np.float32)
    for dy_s in range(-half_s, splat - half_s):
        for dx_s in range(-half_s, splat - half_s):
            yy = np.clip(py + dy_s, 0, H - 1)
            xx = np.clip(px + dx_s, 0, W - 1)
            np.maximum.at(zbuf, (yy, xx), depth)
    # Paint only frontmost visible voxels (depth >= zbuf - eps) in back-to-front order!
    for dy_s in range(-half_s, splat - half_s):
        for dx_s in range(-half_s, splat - half_s):
            yy = np.clip(py + dy_s, 0, H - 1)
            xx = np.clip(px + dx_s, 0, W - 1)
            vis = depth >= (zbuf[yy, xx] - 1e-4)
            img[yy[vis], xx[vis]] = final_col[vis]

    im = Image.fromarray(img, mode="RGB")
    if night:
        glow_buf = np.zeros((H, W, 3), dtype=np.uint8)
        vis_center = (depth >= (zbuf[py, px] - 1e-4)) & (em > 0.5)
        glow_buf[py[vis_center], px[vis_center]] = final_col[vis_center]
        glow_im = Image.fromarray(glow_buf, mode="RGB").filter(ImageFilter.GaussianBlur(radius=3.2))
        blended = np.clip(img.astype(np.float32) + np.asarray(glow_im, dtype=np.float32) * 0.65, 0, 255).astype(np.uint8)
        im = Image.fromarray(blended, mode="RGB")

    if out_path:
        im.save(out_path)
    return im


def render_ceiling_plan(grid: np.ndarray, rgb_lut: np.ndarray, emit_lut: np.ndarray, out_size: Tuple[int, int] = (720, 620)) -> Image.Image:
    """Upward-looking reflected ceiling plan of the 10,000-Seat Grand Auditorium Dome (Red Star & 500 Lights!)."""
    x0, x1, y0, y1, z0, z1 = -94, 15, 30, 40, -44, 45
    sub = grid[y0 - GRID_MIN_Y : y1 - GRID_MIN_Y, z0 - MIN_Z : z1 - MIN_Z, x0 - MIN_X : x1 - MIN_X]
    solid = sub != 0
    has = solid.any(axis=0)
    first_from_bottom = np.argmax(solid, axis=0)
    sz, sx = solid.shape[1], solid.shape[2]
    zz, xx = np.indices((sz, sx))
    bot_bid = np.where(has, sub[first_from_bottom, zz, xx], 0)

    col = rgb_lut[bot_bid]
    em = emit_lut[bot_bid]
    img_rgb = np.clip(col * (0.82 + 0.35 * em[:, :, None]), 0, 255).astype(np.uint8)
    im = Image.fromarray(img_rgb, mode="RGB").resize(out_size, Image.Resampling.NEAREST)
    return im


def verify_and_render_world(world_dir: str, preview_dir: str) -> None:
    os.makedirs(preview_dir, exist_ok=True)
    grid, id_to_name = load_and_verify_world(world_dir)
    rgb_lut, emit_lut = _build_color_luts(id_to_name)

    print("  [Render] Rendering masterplan, 3D day/night panoramas, exterior & INTERIOR cutaways...")
    render_top_down(grid, rgb_lut, os.path.join(preview_dir, "top_down_masterplan.png"))

    # Full 1:1 Panoramic 3D Aerial View from SOUTH-EAST facing the iconic East Grand Portico (Day & Night)!
    render_isometric_box(
        grid, rgb_lut, emit_lut,
        bounds=(-148, 224, -1, 50, -214, 214),
        out_size=(1560, 1100),
        yaw_deg=54.0, pitch_deg=30.0, night=False,
        out_path=os.path.join(preview_dir, "aerial_isometric_day.png"),
    )
    render_isometric_box(
        grid, rgb_lut, emit_lut,
        bounds=(-148, 224, -1, 50, -214, 214),
        out_size=(1560, 1100),
        yaw_deg=54.0, pitch_deg=30.0, night=True,
        out_path=os.path.join(preview_dir, "aerial_isometric_night.png"),
    )

    # 2x2 Exterior Closeups Sheet (all viewed cleanly from the OUTSIDE!)
    e1 = render_isometric_box(grid, rgb_lut, emit_lut, (86, 138, 0, 46, -54, 54), (720, 620), yaw_deg=74.0, pitch_deg=18.0)
    e2 = render_isometric_box(grid, rgb_lut, emit_lut, (-90, 112, 0, 42, -186, -98), (720, 620), yaw_deg=152.0, pitch_deg=26.0)
    e3 = render_isometric_box(grid, rgb_lut, emit_lut, (-90, 112, 0, 40, 98, 186), (720, 620), yaw_deg=28.0, pitch_deg=32.0)
    e4 = render_isometric_box(grid, rgb_lut, emit_lut, (-126, 26, 0, 50, -64, 64), (720, 620), yaw_deg=-54.0, pitch_deg=28.0)
    ext_sheet = Image.new("RGB", (1440, 1240), (18, 22, 32))
    ext_sheet.paste(e1, (0, 0))
    ext_sheet.paste(e2, (720, 0))
    ext_sheet.paste(e3, (0, 620))
    ext_sheet.paste(e4, (720, 620))
    draw = ImageDraw.Draw(ext_sheet)
    for tx, ty, lbl in [
        (16, 14, "East Grand Portico: 12 Columns, 5 Bronze Doors & Giant National Emblem"),
        (736, 14, "North Gate Portico, Canopy & State Banquet Wing"),
        (16, 634, "South Wing, State Reception Gate & Central Courtyard Garden"),
        (736, 634, "West Facade & Stepped Setback Yellow-Green Glazed-Tile Roof (46.5m)"),
    ]:
        draw.rectangle((tx - 4, ty - 2, tx + len(lbl) * 6 + 10, ty + 14), fill=(16, 20, 32))
        draw.text((tx, ty), lbl, fill=(255, 255, 255))
    ext_sheet.save(os.path.join(preview_dir, "closeups_exteriors.png"))

    # 2x2 CORE INTERIOR CUTAWAY Sheet (Grand Auditorium, Star Dome, Central/Golden Hall, Banquet + Welcome Hall!)
    c1 = render_isometric_box(grid, rgb_lut, emit_lut, (-94, 14, 5, 26, -44, 44), (720, 620), yaw_deg=-42.0, pitch_deg=42.0)
    c2 = render_ceiling_plan(grid, rgb_lut, emit_lut, (720, 620))
    c3 = render_isometric_box(grid, rgb_lut, emit_lut, (18, 68, 23, 33, -40, 40), (720, 620), yaw_deg=-48.0, pitch_deg=44.0)
    c4 = render_isometric_box(grid, rgb_lut, emit_lut, (-76, 76, 15, 28, -163, -105), (720, 620), yaw_deg=-35.0, pitch_deg=44.0)
    core_sheet = Image.new("RGB", (1440, 1240), (18, 22, 32))
    core_sheet.paste(c1, (0, 0))
    core_sheet.paste(c2, (720, 0))
    core_sheet.paste(c3, (0, 620))
    core_sheet.paste(c4, (720, 620))
    draw2 = ImageDraw.Draw(core_sheet)
    for tx, ty, lbl in [
        (16, 14, "INTERIOR CUTAWAY: 10,000-Seat Grand Auditorium (3 Tiers, Stage, 10 Flags, Emblem)"),
        (736, 14, "CEILING REFLECTED PLAN: 12m Glowing Red Star, Sunflower Ring & 500 Starry Lights"),
        (16, 634, "INTERIOR CUTAWAY: 3F Golden Hall (20 Gilded Columns & Premier Press Conference)"),
        (736, 634, "INTERIOR CUTAWAY: State Banquet Hall (28 Cols, Round Tables) & Welcome Hall"),
    ]:
        draw2.rectangle((tx - 4, ty - 2, tx + len(lbl) * 6 + 10, ty + 14), fill=(16, 20, 32))
        draw2.text((tx, ty), lbl, fill=(255, 255, 255))
    core_sheet.save(os.path.join(preview_dir, "closeups_interiors_core.png"))

    # 2x2 SOUTH & PROVINCIAL HALLS CUTAWAY Sheet
    s1 = render_isometric_box(grid, rgb_lut, emit_lut, (-42, 42, 5, 14, 120, 166), (720, 620), yaw_deg=-32.0, pitch_deg=46.0)
    s2 = render_isometric_box(grid, rgb_lut, emit_lut, (-80, 38, 15, 22, 120, 166), (720, 620), yaw_deg=-38.0, pitch_deg=46.0)
    s3 = render_isometric_box(grid, rgb_lut, emit_lut, (55, 99, 5, 13, 107, 163), (720, 620), yaw_deg=-45.0, pitch_deg=48.0)
    s4 = render_isometric_box(grid, rgb_lut, emit_lut, (17, 94, 5, 13, 42, 104), (720, 620), yaw_deg=-42.0, pitch_deg=48.0)
    south_sheet = Image.new("RGB", (1440, 1240), (18, 22, 32))
    south_sheet.paste(s1, (0, 0))
    south_sheet.paste(s2, (720, 0))
    south_sheet.paste(s3, (0, 620))
    south_sheet.paste(s4, (720, 620))
    draw3 = ImageDraw.Draw(south_sheet)
    for tx, ty, lbl in [
        (16, 14, "INTERIOR CUTAWAY: 1F State Reception Hall & South Courtyard Lotus Garden"),
        (736, 14, "INTERIOR CUTAWAY: 2F NPC Standing Committee Hall + Tibet & Xinjiang Halls"),
        (16, 634, "INTERIOR CUTAWAY: 1F Macao Hall + Indoor Chinese Four Seasons Garden & Bridge"),
        (736, 634, "INTERIOR CUTAWAY: 1F SE Provincial Halls (Beijing, Shanghai, Guangdong, Hunan)"),
    ]:
        draw3.rectangle((tx - 4, ty - 2, tx + len(lbl) * 6 + 10, ty + 14), fill=(16, 20, 32))
        draw3.text((tx, ty), lbl, fill=(255, 255, 255))
    south_sheet.save(os.path.join(preview_dir, "closeups_interiors_south.png"))

    # Crisp 64x64 Minecraft world icon.png from East Grand Portico closeup!
    w_e, h_e = e1.size
    side = min(w_e, h_e)
    left = (w_e - side) // 2
    e1.crop((left, 0, left + side, side)).resize((64, 64), Image.Resampling.LANCZOS).save(os.path.join(world_dir, "icon.png"))
    print("  [Render] Saved all 6 high-res preview sheets + custom 64x64 world icon.png!")
