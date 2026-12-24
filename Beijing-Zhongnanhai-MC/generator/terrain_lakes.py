"""
1:1 Scale Zhongnanhai Terrain, Lakes (中海 & 南海 & 北海南岸), Yingtai Terraced Island,
Scarlet Imperial Perimeter Walls (红墙黄瓦), Surrounding Historic Beijing Streets
(西长安街, 文津街, 府右街, 南/北长街 + 故宫西护城河), Jin'ao Yudong 9-Arch Bridge,
Imperial Painted Pleasure Boats (皇家画舫) & Ancient Pine/Willow/Crabapple Groves!
"""

from __future__ import annotations

import math
from typing import Tuple

import numpy as np

from world_grid import WorldGrid

GROUND_Y = 0
WATER_Y = -1
LAKE_BED_Y = -5


def compute_water_and_island_masks(g: WorldGrid) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Compute exact 1:1 organic water masks for:
    - Zhonghai (中海, Z = -550..+72)
    - Nanhai (南海, Z = +122..+448) surrounding Yingtai Island
    - Beihai South Basin (北海南岸, Z = -640..-580)
    Returns (water_mask, yingtai_mask, island_elev) of shape (sz, sx).
    """
    xs = np.arange(g.min_x, g.max_x, dtype=np.float32)[None, :]
    zs = np.arange(g.min_z, g.max_z, dtype=np.float32)[:, None]

    # Smooth organic shoreline wave perturbations
    w_west = 14.0 * np.sin(zs * 0.014) + 7.0 * np.cos(zs * 0.031)
    w_east = 12.0 * np.cos(zs * 0.013 + 0.5) + 6.0 * np.sin(zs * 0.029)

    # 1. Beihai South Basin (north of Wenjin St / Jin'ao Yudong Bridge Z < -580)
    beihai = (zs < -580) & (xs >= -140 + 0.4 * w_west) & (xs <= 220 + 0.5 * w_east)

    # 2. Zhonghai (中海, Z in [-552, +74])
    # Slightly wider in middle/north, gracefully curves around Ziguangge on west & Wanshan/Shuiyunxie on east
    zh_x_left = -88.0 + w_west - 18.0 * np.exp(-((zs + 240.0) / 170.0) ** 2)
    zh_x_right = 248.0 + w_east + 16.0 * np.exp(-((zs + 140.0) / 140.0) ** 2)
    # Soft taper near north bridge & south causeway
    zh_z_n = -552.0 + 6.0 * np.sin(xs * 0.03)
    zh_z_s = 74.0 + 8.0 * np.cos(xs * 0.02)
    zhonghai = (zs >= zh_z_n) & (zs <= zh_z_s) & (xs >= zh_x_left) & (xs <= zh_x_right)

    # Cut out Wanshan Peninsula (万善殿 & 千圣殿半岛 jutting from NE shore around (255, -348), wide E-W for authentic West-facing Wanshan -> East Qiansheng!)
    wanshan_pen = (xs >= 210.0 + 4.0 * np.sin((zs + 348.0) * 0.05)) & (zs >= -394.0) & (zs <= -302.0)
    # Cut out Shuiyunxie Islet (水云榭湖心小岛 further out in Zhonghai at (148, -262), radius 17.5!)
    shuiyun_islet = ((xs - 148.0) ** 2 + (zs + 262.0) ** 2) <= (17.5 ** 2)
    # Cut out Shuqing / Liushuiyin shore cove peninsula on east bank
    shuqing_shore = (xs >= 242.0) & (zs >= -185.0) & (zs <= -55.0)
    zhonghai &= (~wanshan_pen) & (~shuiyun_islet) & (~shuqing_shore)

    # Narrow channel under Jin'ao Yudong Bridge connecting Zhonghai & Beihai (Z in [-580, -552], X in [-68, +182])
    bridge_strait = (zs >= -580) & (zs < -550) & (xs >= -68) & (xs <= 182)

    # Central connecting canal under the Marble Causeway Bridge between Zhonghai & Nanhai (Z in [+74, +124], X in [74, 114])
    mid_canal = (zs > 72) & (zs < 126) & (xs >= 74) & (xs <= 114)

    # 3. Nanhai (南海, Z in [+124, +448], X in [-106, +286])
    nh_x_left = -102.0 + 0.7 * w_west - 14.0 * np.exp(-((zs - 310.0) / 110.0) ** 2)
    nh_x_right = 286.0 + 0.8 * w_east
    nh_z_n = 124.0 + 7.0 * np.sin(xs * 0.025)
    nh_z_s = 446.0 - 12.0 * np.exp(-((xs + 20.0) / 95.0) ** 2) + 5.0 * np.cos(xs * 0.03)
    nanhai = (zs >= nh_z_n) & (zs <= nh_z_s) & (xs >= nh_x_left) & (xs <= nh_x_right)
    # Round corners of Nanhai gracefully
    nanhai &= (((xs - 88.0) / 215.0) ** 4 + ((zs - 285.0) / 172.0) ** 4) <= 1.08

    # 4. Yingtai Island (瀛台岛 centered at (88, 300), ~136m E-W x 192m N-S!)
    yx = (xs - 88.0) / 68.0
    yz = (zs - 300.0) / 94.0
    y_shape = (yx ** 2 + yz ** 2) - 0.08 * np.sin(yz * 3.5) + 0.06 * np.cos(yx * 3.0)
    yingtai_mask = y_shape <= 0.96
    nanhai &= (~yingtai_mask)

    # Terraced elevation of Yingtai Island (authentic "屋包山" slope: rises from 0 at shoreline to +4 at Hanyuan Hall (88, 276)!)
    hill_h = 4.3 * np.exp(-(((xs - 88.0) / 56.0) ** 2 + ((zs - 266.0) / 48.0) ** 2))
    # Flat terraced plateau around Hanyuan Hall (88, 276) & Xiangluan Gate (88, 224)
    in_plateau = yingtai_mask & (np.abs(xs - 88.0) <= 28) & (zs >= 252) & (zs <= 282)
    island_elev = np.where(yingtai_mask, np.round(hill_h).astype(np.int32), 0)
    island_elev = np.where(in_plateau, 4, island_elev)
    # Keep southern waterfront of Yingtai (Penglai Pavilion & Yingxun Pavilion Z > 290) lower (Y = 0..1)
    island_elev = np.where(yingtai_mask & (zs > 294), np.minimum(island_elev, 1), island_elev)
    island_elev = np.where(yingtai_mask & (zs > 350), 0, island_elev)
    # Keep northern bridge landing (Z < 216) flat at Y = 0
    island_elev = np.where(yingtai_mask & (zs < 216), 0, island_elev)

    # 5. Chun'ouzhai Square Lotus Moat Pond (春耦斋四面荷花池, authentically NW of Fengzeyuan & North of Jinggu at (-302, 154)!)
    co_moat = (
        (xs >= -332) & (xs <= -272) & (zs >= 124) & (zs <= 184)
        & ~((xs >= -318) & (xs <= -286) & (zs >= 138) & (zs <= 170))
    )

    water_mask = beihai | zhonghai | bridge_strait | mid_canal | nanhai | co_moat
    return water_mask, yingtai_mask, island_elev


def build_terrain_lakes_and_walls(g: WorldGrid) -> Tuple[np.ndarray, np.ndarray]:
    """
    Build 1:1 Zhongnanhai base geology, Zhonghai & Nanhai lakes, carved stone seawalls,
    Yingtai terraced island, scarlet palace perimeter walls, surrounding Beijing avenues,
    Jin'ao Yudong 9-Arch Bridge, internal imperial walkways, and lush lotus blooms!
    """
    print("  [Terrain] Sculpting 1:1 Zhonghai & Nanhai lakes, Yingtai Island & Beijing avenues...")

    # 1. Geological base matching level.dat flat layers (Y = -16..0 inside active grid!)
    g.fill(g.min_x, -16, g.min_z, g.max_x - 1, -12, g.max_z - 1, "deepslate")
    g.fill(g.min_x, -11, g.min_z, g.max_x - 1, -3, g.max_z - 1, "stone")
    g.fill(g.min_x, -2, g.min_z, g.max_x - 1, -1, g.max_z - 1, "dirt")
    g.fill(g.min_x, 0, g.min_z, g.max_x - 1, 0, g.max_z - 1, "grass_block")

    # Lush meadow biome inside Zhongnanhai imperial gardens!
    g.set_biome_rect(-390, -548, 355, 495, "minecraft:meadow")

    water_mask, yingtai_mask, island_elev = compute_water_and_island_masks(g)

    # Paint river biome across lakes for serene imperial jade-blue water color
    river_bid = g.bid("minecraft:river")
    w_sub = water_mask[::4, ::4]
    g.biomes[w_sub] = river_bid

    b_air = g.b("air")
    b_water = g.b("water")
    b_sand = g.b("sand")
    b_clay = g.b("clay")
    b_gravel = g.b("gravel")
    b_sbrick = g.b("stone_bricks")
    b_smooth = g.b("smooth_stone")
    b_quartz = g.b("smooth_quartz")
    b_dirt = g.b("dirt")
    b_grass = g.b("grass_block")
    b_lily = g.b("lily_pad")

    # 2. Carve Lakes (surface Y = -1, bed Y = -5)
    g.blocks[0 - g.min_y, water_mask] = b_air
    for y in range(LAKE_BED_Y + 1, WATER_Y + 1):
        g.blocks[y - g.min_y, water_mask] = b_water
    # Textured sandy/clay lakebed at Y = -5
    xs_i = np.arange(g.min_x, g.max_x, dtype=np.int32)[None, :]
    zs_i = np.arange(g.min_z, g.max_z, dtype=np.int32)[:, None]
    bed_pat = (xs_i * 5 + zs_i * 7) % 11
    bed_blk = np.where(bed_pat < 4, b_sand, np.where(bed_pat < 8, b_clay, b_gravel))
    g.blocks[LAKE_BED_Y - g.min_y, water_mask] = bed_blk[water_mask]

    # 3. Carved Stone & White Marble Lake Embankments (青石驳岸 / 汉白玉岸堤) along all shorelines!
    # Detect shoreline land blocks immediately adjacent to water (dilate water by 2 blocks)
    w_pad = np.pad(water_mask, 2, mode="constant", constant_values=False)
    near_w1 = (
        w_pad[1:-3, 2:-2] | w_pad[3:-1, 2:-2] | w_pad[2:-2, 1:-3] | w_pad[2:-2, 3:-1]
    ) & (~water_mask)
    near_w2 = (
        w_pad[:-4, 2:-2] | w_pad[4:, 2:-2] | w_pad[2:-2, :-4] | w_pad[2:-2, 4:]
        | w_pad[1:-3, 1:-3] | w_pad[1:-3, 3:-1] | w_pad[3:-1, 1:-3] | w_pad[3:-1, 3:-1]
    ) & (~water_mask) & (~near_w1)

    for y in range(-4, 0):
        g.blocks[y - g.min_y, near_w1] = b_sbrick
    g.blocks[0 - g.min_y, near_w1] = b_quartz
    g.blocks[0 - g.min_y, near_w2] = b_smooth

    # 4. Raise Yingtai Island Terraced Hilltop (Y = 0..+4)
    for elev_lv in range(1, 5):
        m = yingtai_mask & (island_elev >= elev_lv)
        if np.any(m):
            g.blocks[(elev_lv - 1) - g.min_y, m] = b_dirt
            g.blocks[elev_lv - g.min_y, m] = b_grass

    # 5. Lotus Gardens & Water Lilies (太液荷风) in scenic coves & Chun'ouzhai moat!
    # Water cells within 18 blocks of shore in quiet coves get lush lotus clusters
    rng = np.random.default_rng(1949)
    lotus_zones = [
        (-331, 125, -273, 183),  # Chun'ouzhai Lotus Moat!
        (-105, 130, -35, 220),   # Nanhai NW Cove
        (170, 220, 275, 415),    # Nanhai East Lotus Bay
        (-85, -490, -15, -360),  # Zhonghai NW Cove
        (160, -180, 235, -70),   # Shuqing Waterfront Cove
    ]
    for lx0, lz0, lx1, lz1 in lotus_zones:
        for _ in range(95):
            px = int(rng.integers(lx0, lx1))
            pz = int(rng.integers(lz0, lz1))
            if water_mask[pz - g.min_z, px - g.min_x]:
                g.set_block(px, WATER_Y + 1, pz, b_lily)
                if rng.random() < 0.25:
                    # Stylized blooming pink/white lotus floating on mossy lily pad
                    g.set_block(px, WATER_Y, pz, "moss_block")
                    g.set_block(px, WATER_Y + 1, pz, "pink_tulip" if rng.random() < 0.7 else "white_tulip")

    # 6. Surrounding Beijing Grand Avenues & Scarlet Imperial Perimeter Walls (红墙黄瓦!)
    _build_beijing_perimeter_and_walls(g)

    # 7. Jin'ao Yudong 9-Arch White Marble Bridge (金鳌玉蝀桥 / 北海大桥) + Beihai Tuancheng Silhouette!
    _build_jinao_yudong_bridge_and_beihai(g)

    # 8. Central Causeway 3-Arch Marble Water-Gate Bridge (中南海分界堤汉白玉桥)
    _build_marble_arch_bridge(g, 72, 116, 97, axis="x", width=12, arches=3, y_deck=2)

    # 9. Internal Scenic Stone & Brick Imperial Garden Roads (园内御道石板路)
    _build_internal_garden_paths(g, water_mask)

    # 10. Three Ornate Imperial Painted Pleasure Boats (皇家画舫) floating on Zhonghai & Nanhai!
    _build_imperial_pleasure_boat(g, 25, -245, axis="z")   # Zhonghai center-west facing Ziguangge
    _build_imperial_pleasure_boat(g, 195, 290, axis="z")   # Nanhai east bay overlooking Yingtai
    _build_imperial_pleasure_boat(g, -35, 360, axis="x")   # Nanhai south cove between Xinhuamen & Yingtai

    return water_mask, yingtai_mask


def _build_red_palace_wall_segment(g: WorldGrid, x0: int, z0: int, x1: int, z1: int, y0: int = 0) -> None:
    """Authentic Beijing Imperial Red Palace Wall (红墙黄琉璃瓦顶, 6m tall, 3m thick)."""
    if abs(x1 - x0) >= abs(z1 - z0):
        xa, xb = min(x0, x1), max(x0, x1)
        cz = (z0 + z1) // 2
        g.fill(xa, y0, cz - 1, xb, y0 + 1, cz + 1, "stone_bricks")
        g.fill(xa, y0 + 2, cz - 1, xb, y0 + 5, cz + 1, "red_terracotta")
        g.fill(xa, y0 + 6, cz - 2, xb, y0 + 6, cz - 2, "bamboo_stairs[facing=south]")
        g.fill(xa, y0 + 6, cz + 2, xb, y0 + 6, cz + 2, "bamboo_stairs[facing=north]")
        g.fill(xa, y0 + 6, cz - 1, xb, y0 + 6, cz + 1, "bamboo_planks")
        g.fill(xa, y0 + 7, cz, xb, y0 + 7, cz, "yellow_concrete")
    else:
        za, zb = min(z0, z1), max(z0, z1)
        cx = (x0 + x1) // 2
        g.fill(cx - 1, y0, za, cx + 1, y0 + 1, zb, "stone_bricks")
        g.fill(cx - 1, y0 + 2, za, cx + 1, y0 + 5, zb, "red_terracotta")
        g.fill(cx - 2, y0 + 6, za, cx - 2, y0 + 6, zb, "bamboo_stairs[facing=east]")
        g.fill(cx + 2, y0 + 6, za, cx + 2, y0 + 6, zb, "bamboo_stairs[facing=west]")
        g.fill(cx - 1, y0 + 6, za, cx + 1, y0 + 6, zb, "bamboo_planks")
        g.fill(cx, y0 + 7, za, cx, y0 + 7, zb, "yellow_concrete")


def _draw_magnolia_streetlamp(g: WorldGrid, x: int, z: int, y0: int = 1) -> None:
    """Beijing Chang'an Avenue Iconic Chinese Magnolia Streetlamp (中华玉兰灯!)."""
    g.set_block(x, y0, z, "smooth_quartz")
    g.fill(x, y0 + 1, z, x, y0 + 6, z, "iron_bars")
    g.set_block(x, y0 + 7, z, "ochre_froglight")
    for dx, dz in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
        g.set_block(x + dx, y0 + 6, z + dz, "ochre_froglight")
        g.set_block(x + dx, y0 + 5, z + dz, "iron_bars")


def _build_beijing_perimeter_and_walls(g: WorldGrid) -> None:
    """
    Build the 4 Iconic Beijing Perimeter Streets & Scarlet Palace Walls:
    - South: West Chang'an Ave (西长安街) + Magnolia Lamps + South Red Wall (opening at Xinhuamen!)
    - West: Fuyou Street (府右街) + West Red Wall + Classical Beijing West Gate
    - East: Nanchang / Beichang Street (南/北长街) + East Red Wall + Forbidden City West Moat Hint
    - North: Wenjin Street (文津街) + North Red Wall flanking Jin'ao Yudong Bridge
    """
    # --- 1. South: West Chang'an Avenue (Z = 505..565) ---
    g.fill(g.min_x, 0, 496, g.max_x - 1, 0, 505, "smooth_stone")  # Wide granite sidewalk in front of red wall
    g.fill(g.min_x, 0, 506, g.max_x - 1, 0, 564, "gray_concrete")  # Grand 10-lane asphalt avenue
    g.fill(g.min_x, 0, 565, g.max_x - 1, 0, 575, "smooth_stone")   # South sidewalk
    # Central landscaped Chang'an Avenue floral median (Z = 534..536)
    g.fill(g.min_x, 0, 534, g.max_x - 1, 0, 536, "polished_andesite")
    g.fill(g.min_x, 0, 535, g.max_x - 1, 0, 535, "grass_block")
    for x in range(g.min_x + 4, g.max_x - 4):
        if x % 8 < 4:
            g.set_block(x, 0, 520, "white_concrete")
            g.set_block(x, 0, 550, "white_concrete")
        if x % 3 == 0:
            g.set_block(x, 1, 535, "red_tulip" if (x // 3) % 2 == 0 else "dandelion")
        if x % 28 == 0:
            _draw_magnolia_streetlamp(g, x, 504, y0=1)
            _draw_magnolia_streetlamp(g, x, 566, y0=1)
            _draw_magnolia_streetlamp(g, x, 535, y0=1)

    # Historic grey-brick Republican-era wall across West Chang'an Ave opposite Xinhuamen (Z = 572)!
    g.fill(-260, 1, 572, 220, 4, 573, "polished_andesite")
    g.fill(-260, 5, 571, 220, 5, 574, "stone_bricks")
    for wx in range(-256, 220, 12):
        g.fill(wx, 1, 571, wx + 1, 5, 574, "stone_bricks")
        g.set_block(wx, 6, 572, "smooth_stone_slab[type=bottom]")

    # South Red Palace Wall along Z = 495 (leave grand opening X = -68..+28 for Xinhuamen & Eight-Character Walls!)
    _build_red_palace_wall_segment(g, -390, 495, -69, 495)
    _build_red_palace_wall_segment(g, 29, 495, 355, 495)

    # --- 2. West: Fuyou Street (X = -434..-398) & West Red Palace Wall (X = -390) ---
    g.fill(-434, 0, -580, -398, 0, 505, "gray_concrete")
    g.fill(-397, 0, -548, -392, 0, 495, "smooth_stone")
    g.fill(-442, 0, -580, -435, 0, 505, "smooth_stone")
    for z in range(-560, 500, 6):
        g.set_block(-416, 0, z, "yellow_concrete")
        g.set_block(-416, 0, z + 1, "yellow_concrete")
    for z in range(-530, 480, 24):
        _draw_magnolia_streetlamp(g, -396, z, y0=1)
        _plant_pine_or_willow(g, -438, 1, z, kind="oak")
    # West Red Wall (with dignified West Gate arch at Z = -32 leading straight past Huairentang!)
    _build_red_palace_wall_segment(g, -390, -548, -390, -42)
    _build_red_palace_wall_segment(g, -390, -22, -390, 495)
    # West Gatehouse (中南海西门)
    g.fill(-394, 0, -41, -386, 6, -23, "red_terracotta")
    g.fill(-394, 1, -35, -386, 4, -29, "air")
    g.fill(-395, 7, -42, -385, 7, -22, "bamboo_planks")
    g.fill(-393, 8, -40, -387, 8, -24, "yellow_concrete")
    g.add_text_display(-394.08, 5.2, -31.5, 90.0, "中南海西门", "#FFD700", True, 2.8, 2.8, background=-535551404)
    # Traditional Beijing grey-brick Siheyuan streetfront west of Fuyou Street (X = -462..-444)
    for z_b in range(-520, 460, 48):
        g.fill(-460, 1, z_b, -445, 5, z_b + 36, "polished_andesite")
        g.fill(-461, 6, z_b - 1, -444, 6, z_b + 37, "deepslate_tiles")
        g.fill(-458, 7, z_b + 2, -447, 7, z_b + 34, "polished_deepslate")

    # --- 3. East: Nanchang / Beichang Street (X = 363..388) + East Red Wall (X = 355) + Forbidden City West Moat ---
    _build_red_palace_wall_segment(g, 355, -548, 355, 495)
    g.fill(357, 0, -548, 362, 0, 495, "smooth_stone")
    g.fill(363, 0, -580, 388, 0, 505, "gray_concrete")
    g.fill(389, 0, -580, 396, 0, 505, "smooth_stone")
    for z in range(-560, 500, 6):
        g.set_block(375, 0, z, "yellow_concrete")
        g.set_block(375, 0, z + 1, "yellow_concrete")
    for z in range(-530, 480, 26):
        _draw_magnolia_streetlamp(g, 360, z, y0=1)
        _plant_pine_or_willow(g, 393, 1, z, kind="willow")
    # Forbidden City West Moat (故宫西护城河 / 筒子河) along far east edge (X = 398..431)!
    g.fill(398, -4, -540, 431, -1, 490, "water")
    g.fill(398, 0, -540, 431, 0, 490, "air")
    g.fill(397, -4, -540, 397, 0, 490, "stone_bricks")

    # --- 4. North: Wenjin Street (Z = -580..-550) & North Red Wall ---
    g.fill(g.min_x, 0, -580, -76, 0, -552, "gray_concrete")
    g.fill(190, 0, -580, g.max_x - 1, 0, -552, "gray_concrete")
    _build_red_palace_wall_segment(g, -390, -548, -82, -548)
    _build_red_palace_wall_segment(g, 194, -548, 355, -548)


def _build_marble_arch_bridge(
    g: WorldGrid,
    a0: int,
    a1: int,
    center_perp: int,
    axis: str = "x",
    width: int = 10,
    arches: int = 5,
    y_deck: int = 2,
) -> None:
    """
    Build a classic Beijing Imperial White-Marble Multi-Arch Bridge (汉白玉多孔石拱桥)
    with semicircular stone water arches, carved marble balustrades, Wangzhu posts & lotus lamps!
    """
    hw = width // 2
    span = a1 - a0
    arch_len = span / float(arches)

    for pos in range(a0, a1 + 1):
        t = (pos - a0) / float(max(1, span))
        # Graceful humpback camber highest at bridge center
        camber = int(round(1.8 * math.sin(t * math.pi)))
        dy_top = y_deck + camber

        # Local phase inside arch [0, 1]
        local_t = ((pos - a0) % arch_len) / arch_len
        arch_clear = math.sin(local_t * math.pi)  # 0 at pier, 1 at arch crown
        is_pier = (local_t < 0.14) or (local_t > 0.86) or (pos <= a0 + 2) or (pos >= a1 - 2)
        y_arch_under = int(round(WATER_Y + 0.5 + arch_clear * (dy_top - WATER_Y - 1.2)))

        for w_off in range(-hw, hw + 1):
            is_side = abs(w_off) == hw
            if axis == "x":
                bx, bz = pos, center_perp + w_off
            else:
                bx, bz = center_perp + w_off, pos

            # Support stone pier down to lake bed or arched stone vault above water!
            if is_pier:
                g.fill(bx, LAKE_BED_Y, bz, bx, dy_top - 1, bz, "stone_bricks")
            else:
                g.fill(bx, max(WATER_Y + 1, y_arch_under), bz, bx, dy_top - 1, bz, "smooth_quartz" if is_side else "stone_bricks")
                # Clear arch waterway underneath!
                g.fill(bx, WATER_Y + 1, bz, bx, y_arch_under - 1, bz, "air")

            # Bridge deck surface & white-marble carved railings
            if is_side:
                g.set_block(bx, dy_top, bz, "smooth_quartz")
                is_post = ((pos - a0) % 5 == 0)
                g.set_block(bx, dy_top + 1, bz, "quartz_pillar" if is_post else "diorite_wall")
                if is_post:
                    g.set_block(bx, dy_top + 2, bz, "smooth_quartz_slab[type=bottom]")
                    if ((pos - a0) % 15 == 0):
                        g.set_block(bx, dy_top + 2, bz, "ochre_froglight")
                        g.set_block(bx, dy_top + 3, bz, "smooth_quartz_slab[type=bottom]")
            else:
                g.set_block(bx, dy_top, bz, "polished_diorite" if abs(w_off) == hw - 1 else "smooth_stone")
                g.fill(bx, dy_top + 1, bz, bx, dy_top + 5, bz, "air")

    # Approach ramps at both ends down to GROUND_Y (0)
    for end_sign, end_p in [(-1, a0), (1, a1)]:
        for step in range(1, y_deck + 1):
            p_r = end_p + end_sign * step
            ry = y_deck - step
            for w_off in range(-hw, hw + 1):
                if axis == "x":
                    bx, bz = p_r, center_perp + w_off
                else:
                    bx, bz = center_perp + w_off, p_r
                g.fill(bx, 0, bz, bx, ry, bz, "smooth_quartz" if abs(w_off) == hw else "smooth_stone")
                g.fill(bx, ry + 1, bz, bx, ry + 4, bz, "air")


def _build_jinao_yudong_bridge_and_beihai(g: WorldGrid) -> None:
    """
    Build the famous 9-Arch Jin'ao Yudong Bridge (金鳌玉蝀桥 / 北海大桥) spanning
    X = -82..+194 along Wenjin Street (Z = -565), plus the Beihai Tuancheng Round Fort
    (北海团城) silhouette on the NE shore!
    """
    _build_marble_arch_bridge(g, -82, 194, -565, axis="x", width=26, arches=9, y_deck=3)
    # Paint Wenjin Street asphalt roadway across the center of the bridge!
    for x in range(-80, 193):
        t = (x + 82) / 276.0
        dy = 3 + int(round(1.8 * math.sin(t * math.pi)))
        g.fill(x, dy, -574, x, dy, -556, "gray_concrete")
        if x % 8 < 4:
            g.set_block(x, dy, -565, "yellow_concrete")
    # Crisp Bridge Name Plaque facing South toward Zhonghai
    g.add_text_display(55.5, 7.2, -551.8, 0.0, "金 鳌 玉 蝀 桥", "#FFD700", True, 4.2, 4.2, background=-535551404)

    # Iconic Beihai Tuancheng Round Fort (北海团城) elevated circular bastion north of east bridgehead (248, -610)!
    cx, cz = 248, -610
    g.draw_cylinder(cx, cz, 0, 5, 24.0, "stone_bricks")
    g.draw_cylinder(cx, cz, 5, 5, 22.0, "smooth_stone")
    g.draw_cylinder(cx, cz, 6, 6, 24.0, "stone_brick_wall", r_inner=23.0)
    # Yellow-glazed Chengguang Hall (承光殿) silhouette atop Tuancheng!
    from palace_arch import build_imperial_hall
    build_imperial_hall(
        g, cx, cz, y_ground=5, half_w=9, half_d=9, wall_h=5, platform_h=1,
        roof_style="cuanjian", roof_color="yellow", double_eave=True,
        wall_style="imperial_red", stair_sides=("south",), has_dragon_ramp=False,
        plaque_text="团城 · 承光殿",
    )


def _build_internal_garden_paths(g: WorldGrid, water_mask: np.ndarray) -> None:
    """Connect every palace & garden zone inside Zhongnanhai with paved stone/brick walkways."""
    b_path1 = g.b("stone_bricks")
    b_path2 = g.b("smooth_stone")
    b_curb = g.b("smooth_quartz")
    b_air = g.b("air")

    paths = [
        # Xinhuamen -> Screen Wall -> South & West Nanhai Lakeside Drives
        (-20, 488, -20, 472, 10),
        (-20, 462, -135, 458, 8),
        (-135, 458, -135, 92, 8),       # Main West Nanhai Shore Drive!
        (-135, 318, -255, 318, 7),      # Swimming Pool Hall & South Courtyard Link
        (-255, 458, -255, 298, 7),      # SW Historic Courtyard Avenue
        (-135, 458, -320, 458, 7),
        (-135, 195, -260, 195, 6),      # Fengzeyuan (Yiniantang + Juxiang Study) Front Drive
        (-135, 92, 298, 97, 8),         # Central Dividing Embankment Avenue (Qinzheng Hall -> Yingtai Bridge -> East Bank!)
        (-135, 92, -268, 92, 8),        # Boulevard linking Qinzheng Hall, Huairentang South Plaza & Chun'ouzhai!
        # West Zhonghai Imperial Boulevard (North from Qinzheng/Huairentang past Ziguangge & Xihuating!)
        (-126, 92, -120, -235, 8),
        (-120, -235, -120, -530, 8),
        (-120, -415, -240, -415, 7),    # Xihuating Entry Drive
        (-122, -32, -385, -32, 8),      # Main Avenue to West Gate (西门) passing right north of Huairentang!
        (-268, 92, -268, -200, 7),      # Western Courtyard Connector
        # East Shore Imperial Promenade (North-South along East Lake Shore!)
        (312, 460, 312, -530, 7),
        (312, -348, 295, -348, 6),      # Wanshan & Qiansheng Peninsula Path
        (312, -262, 240, -262, 6),      # Shuiyunxie Bridge Approach
        (312, -125, 260, -125, 5),      # Shuqing / Liushuiyin Entry
        (-135, 462, 312, 462, 6),       # South Shore Path behind Red Wall
        (-120, -532, 312, -532, 6),     # North Shore Path
    ]

    for x0, z0, x1, z1, width in paths:
        half = width / 2.0
        vx, vz = x1 - x0, z1 - z0
        length = math.hypot(vx, vz)
        if length < 1.0:
            continue
        ux, uz = vx / length, vz / length
        nx, nz = -uz, ux
        steps = int(length) + 1
        for i in range(steps):
            px = x0 + ux * i
            pz = z0 + uz * i
            for w in np.linspace(-half, half, int(width) + 2):
                gx = int(round(px + nx * w))
                gz = int(round(pz + nz * w))
                if not (g.min_x <= gx < g.max_x and g.min_z <= gz < g.max_z):
                    continue
                if water_mask[gz - g.min_z, gx - g.min_x]:
                    continue
                is_edge = abs(w) > half - 0.7
                g.set_block(gx, 0, gz, b_curb if is_edge else (b_path1 if (gx + gz) % 3 == 0 else b_path2))
                g.set_block(gx, 1, gz, b_air)
            # Warm imperial garden lamp posts every 22m along roads
            if i % 22 == 10:
                lx = int(round(px + nx * (half + 1.2)))
                lz = int(round(pz + nz * (half + 1.2)))
                if g.min_x < lx < g.max_x - 1 and g.min_z < lz < g.max_z - 1:
                    if not water_mask[lz - g.min_z, lx - g.min_x]:
                        g.set_block(lx, 1, lz, "stone_brick_wall")
                        g.fill(lx, 2, lz, lx, 4, lz, "dark_oak_fence")
                        g.set_block(lx, 5, lz, "ochre_froglight")
                        g.set_block(lx, 6, lz, "deepslate_tile_slab[type=bottom]")


def _build_imperial_pleasure_boat(g: WorldGrid, cx: int, cz: int, axis: str = "z") -> None:
    """
    Build a walkable 1:1 Ming/Qing Imperial Painted Pleasure Boat (皇家画舫)
    floating on Zhonghai or Nanhai: upturned wooden prow, open tea cabin with table & benches,
    scarlet pillars, yellow glazed curved pavilion roof, and hanging red lanterns!
    """
    y = WATER_Y
    for d in range(-11, 12):
        w = int(round(3.6 * (1.0 - max(0.0, (abs(d) - 6.0) / 6.0) ** 1.4)))
        if w < 1:
            continue
        for s in range(-w, w + 1):
            bx, bz = (cx + s, cz + d) if axis == "z" else (cx + d, cz + s)
            # Boat hull & deck
            g.set_block(bx, y - 1, bz, "dark_oak_planks")
            g.set_block(bx, y, bz, "crimson_planks" if abs(s) == w else "spruce_planks")
            if abs(s) == w and -7 <= d <= 7:
                g.set_block(bx, y + 1, bz, "dark_oak_fence")
        # Pavilion cabin in center (-6..+6)
        if -5 <= d <= 5:
            is_col = d in (-5, 0, 5)
            for s in (-2, 2):
                bx, bz = (cx + s, cz + d) if axis == "z" else (cx + d, cz + s)
                if is_col:
                    g.fill(bx, y + 1, bz, bx, y + 4, bz, "red_terracotta")
                else:
                    g.set_block(bx, y + 1, bz, "spruce_slab[type=bottom]")  # Side viewing benches!
            # Curved golden roof over boat cabin
            for s in range(-3, 4):
                bx, bz = (cx + s, cz + d) if axis == "z" else (cx + d, cz + s)
                ry = y + 5 + (1 if abs(s) <= 1 else 0)
                g.set_block(bx, ry, bz, "gold_block" if s == 0 else "bamboo_planks")
        # Hanging bow & stern red lanterns!
        if d in (-8, 8):
            bx, bz = (cx, cz + d) if axis == "z" else (cx + d, cz)
            g.fill(bx, y + 1, bz, bx, y + 3, bz, "red_terracotta")
            g.set_block(bx, y + 4, bz, "ochre_froglight")
    # Tea table & teapot inside boat cabin!
    g.set_block(cx, y + 1, cz, "dark_oak_slab[type=top]")
    g.set_block(cx, y + 2, cz, "flower_pot")


def _plant_pine_or_willow(g: WorldGrid, x: int, y0: int, z: int, kind: str = "pine") -> None:
    """Plant authentic imperial garden trees: Ancient Pines/Cypresses, Weeping Willows, or Crabapple Blossoms!"""
    if kind == "willow":
        h = 6
        for dy in range(h):
            g.set_block(x, y0 + dy, z, "oak_log")
        cy = y0 + h
        for oy in range(-1, 3):
            r = 3 if oy <= 0 else (2 if oy == 1 else 1)
            for oz in range(-r, r + 1):
                for ox in range(-r, r + 1):
                    if ox * ox + oz * oz <= r * r + 1:
                        g.set_block(x + ox, cy + oy, z + oz, "oak_leaves")
        # Graceful hanging willow curtains cascading down toward lake!
        for oz in range(-3, 4):
            for ox in range(-3, 4):
                d2 = ox * ox + oz * oz
                if 7 <= d2 <= 10:
                    hang = 3 + (abs(ox * 3 + oz * 5) % 3)
                    for hy in range(1, hang + 1):
                        g.set_block(x + ox, cy - 1 - hy, z + oz, "oak_leaves")
    elif kind == "pine":
        # Ancient Imperial Beijing Cypress / Pine (古松古柏)
        h = 8
        for dy in range(h):
            g.set_block(x, y0 + dy, z, "spruce_log")
        for layer_y, r in [(y0 + 3, 3), (y0 + 5, 3), (y0 + 7, 2), (y0 + 8, 2), (y0 + 9, 1)]:
            for oz in range(-r, r + 1):
                for ox in range(-r, r + 1):
                    if ox * ox + oz * oz <= r * r + 1:
                        g.set_block(x + ox, layer_y, z + oz, "spruce_leaves")
    elif kind == "crabapple":
        # Blooming Sea-Crabapple (西花厅海棠花!)
        h = 5
        for dy in range(h):
            g.set_block(x, y0 + dy, z, "cherry_log")
        cy = y0 + h
        for oy in range(-1, 3):
            r = 3 if oy <= 0 else max(1, 3 - oy)
            for oz in range(-r, r + 1):
                for ox in range(-r, r + 1):
                    if ox * ox + oz * oz <= r * r + 1:
                        g.set_block(x + ox, cy + oy, z + oz, "cherry_leaves")
    else:
        # Scholar Tree / Ginkgo / Oak (国槐)
        h = 6
        for dy in range(h):
            g.set_block(x, y0 + dy, z, "oak_log")
        cy = y0 + h
        for oy in range(-1, 3):
            r = 3 if oy <= 0 else max(1, 3 - oy)
            for oz in range(-r, r + 1):
                for ox in range(-r, r + 1):
                    if ox * ox + oz * oz <= r * r + 1:
                        g.set_block(x + ox, cy + oy, z + oz, "oak_leaves")


def plant_imperial_garden_forests(g: WorldGrid, water_mask: np.ndarray, yingtai_mask: np.ndarray) -> None:
    """
    Populate all open shorelines, gardens, and avenues of Zhongnanhai with weeping willows
    along the water, ancient cypresses/pines around palaces, and blooming crabapple trees
    around Xihuating & Yingtai! Only plants on open grass with clear air above (never hits roofs).
    """
    print("  [Flora] Planting weeping willows, ancient cypresses & blooming crabapples...")
    b_grass = g.b("grass_block")
    b_air = g.b("air")

    # 1. Weeping Willows lining the scenic lakefronts of Zhonghai, Nanhai & Yingtai!
    w_pad = np.pad(water_mask, 4, mode="constant", constant_values=False)
    shore_band = (
        w_pad[:-8, 4:-4] | w_pad[8:, 4:-4] | w_pad[4:-4, :-8] | w_pad[4:-4, 8:]
    ) & (~water_mask)

    for z in range(-535, 455, 9):
        for x in range(-375, 340, 9):
            if not shore_band[z - g.min_z, x - g.min_x]:
                continue
            # Find open grass surface (Y = 0..4) with 9 blocks clear air above
            for sy in range(4, -1, -1):
                if g.get_block(x, sy, z) == b_grass:
                    # Check 3x3 headroom is completely clear (avoids clipping eaves/bridges)
                    clear = True
                    for oz in (-2, 0, 2):
                        for ox in (-2, 0, 2):
                            if g.get_block(x + ox, sy + 2, z + oz) != b_air or g.get_block(x + ox, sy + 6, z + oz) != b_air:
                                clear = False
                                break
                        if not clear:
                            break
                    if clear:
                        _plant_pine_or_willow(g, x, sy + 1, z, kind="willow")
                    break

    # 2. Lush 600-year-old Imperial Cypress/Pine Woods, Scholar Trees & Crabapple Orchards!
    rng = np.random.default_rng(202612)
    for _ in range(1800):
        tx = int(rng.integers(-382, 348))
        tz = int(rng.integers(-540, 488))
        if water_mask[tz - g.min_z, tx - g.min_x]:
            continue
        # Keep ceremonial plazas around Xinhuamen (-20, 455..500) & Huairentang south (-215, 45..88) crisp
        if -68 <= tx <= 28 and 452 <= tz <= 500:
            continue
        if -255 <= tx <= -175 and 46 <= tz <= 88:
            continue
        for sy in range(4, -1, -1):
            if g.get_block(tx, sy, tz) == b_grass:
                clear = True
                for oz in (-3, 0, 3):
                    for ox in (-3, 0, 3):
                        if (
                            g.get_block(tx + ox, sy + 2, tz + oz) != b_air
                            or g.get_block(tx + ox, sy + 6, tz + oz) != b_air
                            or g.get_block(tx + ox, sy + 9, tz + oz) != b_air
                        ):
                            clear = False
                            break
                    if not clear:
                        break
                if clear:
                    if (tx < -190 and tz < -310) or (yingtai_mask[tz - g.min_z, tx - g.min_x] and rng.random() < 0.42):
                        kind = "crabapple"
                    elif rng.random() < 0.56:
                        kind = "pine"
                    elif rng.random() < 0.22:
                        kind = "crabapple"
                    else:
                        kind = "oak"
                    _plant_pine_or_willow(g, tx, sy + 1, tz, kind=kind)
                break
